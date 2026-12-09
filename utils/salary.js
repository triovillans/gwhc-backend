import { SalaryCycle, SalaryPayout, SalaryRun } from "../models/salary.model.js";
import UserModel from "../models/user.model.js";
import {
  SALARY_MONTHS,
  SALARY_TIERS,
  rankLevelOf,
  matchingVolume,
  round,
  salaryMaintainVolume,
  salaryTierFor,
} from "./planConfig.js";
import { loadNetwork } from "./network.js";
import { payCredits } from "./capping.js";
import { withJobLock } from "./jobLock.js";
import { withTxn } from "./txn.js";

// ---------- IST month keys ("YYYY-MM") ----------
const IST = 5.5 * 60 * 60 * 1000;
const key = (y, m) => `${y}-${String(m + 1).padStart(2, "0")}`; // m: 0-based
const parse = (k) => k.split("-").map(Number); // [y, m 1-based]

export const monthKey = (date = new Date()) => {
  const t = new Date(date.getTime() + IST);
  return key(t.getUTCFullYear(), t.getUTCMonth());
};
export const addMonths = (k, n) => {
  const [y, m] = parse(k);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return key(d.getUTCFullYear(), d.getUTCMonth());
};
export const monthsBetween = (a, b) => {
  const [ya, ma] = parse(a);
  const [yb, mb] = parse(b);
  return (yb - ya) * 12 + (mb - ma);
};
// Start of an IST month as a Date
export const monthStart = (k) => {
  const [y, m] = parse(k);
  return new Date(Date.UTC(y, m - 1, 1) - IST);
};

const volumeOf = (network, userId) => {
  const { power, weak } = network.stats(userId);
  return matchingVolume(power, weak);
};

// Monthly salary on the 40:60 matching volume, for the IST month before `now`.
// Safe to run every day: a processed month is skipped, and payouts / cycles
// have unique keys so a re-run after a crash never pays twice.
//   1. pay every active cycle for the month if the month's new matching
//      volume is at least 30% of its target (else the month is "missed")
//   2. close cycles whose 12th month has passed (their volume is the
//      baseline of the next year)
//   3. start a cycle for members who reached a target since their baseline
//      (first year: since zero), or upgrade to a higher target
// One run at a time (job lock); each salary is paid with its record in one
// transaction.
export const distributeSalary = (now = new Date()) => withJobLock("salary", () => runSalary(now));

const runSalary = async (now) => {
  const month = addMonths(monthKey(now), -1);
  if (await SalaryRun.exists({ month })) return { month, skipped: "done" };

  const [atStart, atEnd] = await Promise.all([
    loadNetwork({ asOf: monthStart(month) }),
    loadNetwork({ asOf: monthStart(addMonths(month, 1)) }),
  ]);

  // ---- 1. salaries of the month ----
  const [running, donePayouts] = await Promise.all([
    SalaryCycle.find({ status: "active", startMonth: { $lte: month }, endMonth: { $gte: month } }).lean(),
    SalaryPayout.find({ month }, "userId").lean(),
  ]);
  const alreadyPaid = new Set(donePayouts.map((p) => String(p.userId)));
  const rows = running
    .filter((c) => !alreadyPaid.has(String(c.userId)))
    .map((c) => {
      const monthVolume = round(volumeOf(atEnd, c.userId) - volumeOf(atStart, c.userId));
      return { c, monthVolume, ok: monthVolume >= c.maintainVolume };
    });

  // Payout record + cycle counters (+ wallet) of a row, in one transaction
  const saveRows = async (list, paidOf, session) => {
    if (!list.length) return;
    await SalaryPayout.insertMany(
      list.map((r) => ({
        userId: r.c.userId,
        cycleId: r.c._id,
        title: r.c.title,
        month,
        monthNo: monthsBetween(r.c.startMonth, month) + 1,
        salary: r.c.salary,
        amount: paidOf(r),
        monthVolume: r.monthVolume,
        requiredVolume: r.c.maintainVolume,
        status: r.ok ? "credited" : "missed",
      })),
      { session },
    );
    await SalaryCycle.bulkWrite(
      list.map((r) => ({
        updateOne: {
          filter: { _id: r.c._id },
          update: { $inc: { monthsPaid: r.ok ? 1 : 0, monthsMissed: r.ok ? 0 : 1, totalPaid: paidOf(r) } },
        },
      })),
      { session },
    );
  };

  const missed = rows.filter((r) => !r.ok);
  if (missed.length) await withTxn((session) => saveRows(missed, () => 0, session));

  const plan = await payCredits(
    rows.filter((r) => r.ok).map((r) => ({ r, userId: r.c.userId, amount: r.c.salary, field: "salaryIncome" })),
    {
      size: 500,
      writeHistory: (paidNow, session, all) => {
        const paidOf = new Map(all.map((cr) => [cr.r, cr.paid]));
        return saveRows(all.map((cr) => cr.r), (r) => paidOf.get(r) ?? 0, session);
      },
    },
  );

  // ---- 2. close finished years ----
  const ending = await SalaryCycle.find({ status: "active", endMonth: { $lte: month } }, "userId").lean();
  if (ending.length)
    await SalaryCycle.bulkWrite(
      ending.map((c) => ({
        updateOne: {
          filter: { _id: c._id },
          update: { $set: { status: "completed", endVolume: volumeOf(atEnd, c.userId) } },
        },
      })),
    );

  // ---- 3. new and upgraded salaries ----
  const last = new Map(); // latest cycle per member
  for (const c of await SalaryCycle.find({}, "userId status target year baseline endVolume qualifiedMonth")
    .sort({ createdAt: 1, _id: 1 })
    .lean())
    last.set(String(c.userId), c);

  const created = [];
  const upgraded = [];
  for (const user of atEnd.byId.values()) {
    if (!user.isVerified) continue;
    const prev = last.get(String(user._id));
    if (prev?.qualifiedMonth === month) continue; // re-run
    const active = prev?.status === "active" ? prev : null;
    const baseline = active ? active.baseline : (prev?.endVolume ?? 0);
    const volume = volumeOf(atEnd, user._id);
    const tier = salaryTierFor(round(volume - baseline));
    if (!tier || (active && tier.business <= active.target)) continue;

    if (active) upgraded.push(active._id);
    created.push({
      userId: user._id,
      title: tier.title,
      target: tier.business,
      salary: tier.salary,
      maintainVolume: salaryMaintainVolume(tier.business),
      year: active ? active.year : prev ? prev.year + 1 : 1,
      baseline,
      qualifyingVolume: volume,
      qualifiedMonth: month,
      startMonth: addMonths(month, 1),
      endMonth: addMonths(month, SALARY_MONTHS),
    });
  }
  if (created.length) await SalaryCycle.insertMany(created);

  // Rank of the reached target, only if higher than the member's rank
  if (created.length)
    await UserModel.bulkWrite(
      created.map((c) => {
        const tier = SALARY_TIERS.find((t) => t.title === c.title);
        const level = rankLevelOf(c.title);
        return {
          updateOne: {
            filter: { _id: c.userId, rankLevel: { $not: { $gte: level } } },
            update: { $set: { currentRank: tier.rank, rankLevel: level, rankAchievedDate: new Date() } },
          },
        };
      }),
    );
  if (upgraded.length)
    await SalaryCycle.updateMany({ _id: { $in: upgraded } }, { $set: { status: "upgraded" } });

  const result = {
    month,
    paid: rows.filter((r) => r.ok).length,
    missed: rows.filter((r) => !r.ok).length,
    total: round(plan.credits.reduce((s, c) => s + c.paid, 0)),
    qualified: created.length,
    upgraded: upgraded.length,
    completed: ending.length,
  };
  await SalaryRun.create(result);
  return result;
};
