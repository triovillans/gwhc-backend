// Salary (replaces the Royalty) on the 40:60 matching volume: run with npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import { SalaryCycle, SalaryPayout } from "../models/salary.model.js";
import { distributeSalary, monthKey, addMonths, monthStart } from "../utils/salary.js";
import { salaryTierFor, SALARY_TIERS } from "../utils/planConfig.js";
import * as P from "../controllers/panel.controller.js";

const DB = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27017/clt_salary_test";
let n = 0;

before(async () => {
  await mongoose.connect(DB);
  assert.match(mongoose.connection.name, /test/, "refusing to run on a non-test DB");
});
beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await Promise.all([UserModel, SalaryCycle, SalaryPayout].map((m) => m.syncIndexes()));
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// ---------- helpers ----------
const user = async (sponsor, { pkg = 100, capEarned = 0 } = {}) => {
  n++;
  return UserModel.create({
    referralCode: `S${n}`, username: `s${n}`, email: `s${n}@t.io`,
    sponserId: sponsor?._id ?? null, isVerified: pkg > 0, totalInvestment: pkg, capEarned,
  });
};
const fresh = (u) => UserModel.findById(u._id).lean();

// leader → A (power leg) + B, C (weaker legs). Big package = room under the cap.
const salaryTree = async (leaderOpts = { pkg: 100000 }) => {
  const leader = await user(null, leaderOpts);
  const legs = [await user(leader), await user(leader), await user(leader)];
  return { leader, legs };
};
// Adds `volume` of 40:60 matching volume in the IST month `month` ("YYYY-MM")
const addVolume = async ({ legs: [a, b, c] }, volume, month) => {
  const createdAt = new Date(monthStart(month).getTime() + 5 * 24 * 3600 * 1000);
  await Investment.create([
    { userId: a._id, investmentAmount: volume * 0.4, createdAt },
    { userId: b._id, investmentAmount: volume * 0.3, createdAt },
    { userId: c._id, investmentAmount: volume * 0.3, createdAt },
  ]);
};
// Monthly run for `month` (runs on the 1st of the next month, 06:30 IST)
const runFor = (month) => distributeSalary(new Date(monthStart(addMonths(month, 1)).getTime() + 6 * 3600 * 1000));

// ---------- rules ----------
test("salary: 7 ranks, 10K→$200 ... 10L→$11,000 (highest reached)", () => {
  assert.equal(salaryTierFor(9999), null);
  assert.equal(salaryTierFor(10000).salary, 200);
  assert.equal(salaryTierFor(35000).salary, 400);
  assert.equal(salaryTierFor(50000).salary, 700);
  assert.equal(salaryTierFor(150000).salary, 1200);
  assert.equal(salaryTierFor(250000).salary, 2200);
  assert.equal(salaryTierFor(500000).salary, 5500);
  assert.equal(salaryTierFor(5000000).salary, 11000);
  assert.deepEqual(
    SALARY_TIERS.map((t) => t.rank),
    ["Silver", "Gold", "Star 01", "Star 02", "Diamond", "Blue Diamond", "Royal Diamond"],
  );
});

test("salary rank: reaching a target gives its rank, a higher target upgrades it", async () => {
  const t = await salaryTree();
  assert.equal((await fresh(t.leader)).currentRank, "None");
  await addVolume(t, 10000, "2026-10");
  await runFor("2026-10");
  let u = await fresh(t.leader);
  assert.deepEqual([u.currentRank, u.rankLevel], ["Silver", 1]);
  assert.ok(u.rankAchievedDate);

  await addVolume(t, 200000, "2026-11"); // 2.1L → Diamond
  await runFor("2026-11");
  u = await fresh(t.leader);
  assert.deepEqual([u.currentRank, u.rankLevel], ["Diamond", 5]);
});

test("salary: month keys are IST", () => {
  assert.equal(monthKey(new Date("2026-10-31T19:00:00Z")), "2026-11"); // 00:30 IST Nov 1
  assert.equal(addMonths("2026-11", 12), "2027-11");
  assert.equal(monthStart("2026-11").toISOString(), "2026-10-31T18:30:00.000Z");
});

// ---------- engine ----------
test("salary: 10K qualifies, then $200 a month only when 30% ($3K) is added that month", async () => {
  const t = await salaryTree();
  await addVolume(t, 10000, "2026-10");

  let r = await runFor("2026-10");
  assert.equal(r.qualified, 1);
  assert.equal(r.paid, 0); // salary starts the month after qualifying
  const cycle = await SalaryCycle.findOne({ userId: t.leader._id }).lean();
  assert.deepEqual(
    [cycle.title, cycle.salary, cycle.maintainVolume, cycle.startMonth, cycle.endMonth, cycle.year],
    ["SALARY_10K", 200, 3000, "2026-11", "2027-10", 1],
  );

  await addVolume(t, 3000, "2026-11"); // 30% kept
  r = await runFor("2026-11");
  assert.equal(r.paid, 1);
  let u = await fresh(t.leader);
  assert.deepEqual([u.salaryIncome, u.incomeWallet, u.mainWallet, u.capEarned, u.totalEarnings], [200, 200, 0, 200, 200]);

  await addVolume(t, 2999, "2026-12"); // below 30%
  r = await runFor("2026-12");
  assert.deepEqual([r.paid, r.missed], [0, 1]);
  u = await fresh(t.leader);
  assert.equal(u.salaryIncome, 200);

  const payouts = await SalaryPayout.find({ userId: t.leader._id }).sort({ month: 1 }).lean();
  assert.deepEqual(
    payouts.map((p) => [p.month, p.monthNo, p.status, p.amount, p.monthVolume]),
    [["2026-11", 1, "credited", 200, 3000], ["2026-12", 2, "missed", 0, 2999]],
  );
});

test("salary: a month is processed once (re-run skipped)", async () => {
  const t = await salaryTree();
  await addVolume(t, 10000, "2026-10");
  await runFor("2026-10");
  await addVolume(t, 3000, "2026-11");
  await runFor("2026-11");
  assert.equal((await runFor("2026-11")).skipped, "done");
  assert.equal((await fresh(t.leader)).salaryIncome, 200);
  assert.equal(await SalaryPayout.countDocuments(), 1);
});

test("salary: power leg alone does not qualify (needs 60% from weaker legs)", async () => {
  const leader = await user(null, { pkg: 100000 });
  await Investment.create({ userId: (await user(leader))._id, investmentAmount: 50000, createdAt: monthStart("2026-10") });
  await Investment.create({ userId: (await user(leader))._id, investmentAmount: 100, createdAt: monthStart("2026-10") });
  assert.equal((await runFor("2026-10")).qualified, 0);
});

test("salary: reaching 20K during the year upgrades to $400 for a new 12 months", async () => {
  const t = await salaryTree();
  await addVolume(t, 10000, "2026-10");
  await runFor("2026-10");
  await addVolume(t, 10000, "2026-11"); // total 20K, also keeps the 30%
  const r = await runFor("2026-11");
  assert.deepEqual([r.paid, r.upgraded], [1, 1]);

  const cycles = await SalaryCycle.find({ userId: t.leader._id }).sort({ createdAt: 1 }).lean();
  assert.deepEqual(
    cycles.map((c) => [c.title, c.status, c.startMonth, c.endMonth]),
    [["SALARY_10K", "upgraded", "2026-11", "2027-10"], ["SALARY_20K", "active", "2026-12", "2027-11"]],
  );

  await addVolume(t, 6000, "2026-12"); // 30% of 20K
  await runFor("2026-12");
  assert.equal((await fresh(t.leader)).salaryIncome, 600); // 200 + 400
});

test("salary: monthly 30% business also counts towards the next target", async () => {
  const t = await salaryTree();
  await addVolume(t, 10000, "2026-10");
  await runFor("2026-10");
  let month = "2026-11";
  for (let i = 0; i < 4; i++) {
    await addVolume(t, 3000, month); // 10K + 4 × 3K = 22K → 20K reached in 2027-02
    await runFor(month);
    month = addMonths(month, 1);
  }
  const first = await SalaryCycle.findOne({ userId: t.leader._id, title: "SALARY_10K" }).lean();
  assert.deepEqual([first.status, first.monthsPaid], ["upgraded", 4]);
  const second = await SalaryCycle.findOne({ userId: t.leader._id, title: "SALARY_20K" }).lean();
  assert.deepEqual([second.status, second.startMonth, second.endMonth], ["active", "2027-03", "2028-02"]);
});

test("salary: stops after 12 months; the target must be reached again with new business", async () => {
  const t = await salaryTree();
  await addVolume(t, 1000000, "2026-10"); // 10L tier (Royal Diamond): $11,000, maintenance 3L
  await runFor("2026-10");

  let month = "2026-11";
  for (let i = 0; i < 12; i++) {
    await addVolume(t, 300000, month);
    await runFor(month);
    month = addMonths(month, 1);
  }
  let cycle = await SalaryCycle.findOne({ userId: t.leader._id }).lean();
  assert.deepEqual([cycle.status, cycle.monthsPaid, cycle.endMonth], ["completed", 12, "2027-10"]);
  assert.equal(cycle.endVolume, 4600000); // baseline of year 2
  assert.equal((await fresh(t.leader)).salaryIncome, 132000); // 12 × 11,000

  // 2027-11: no salary and no new cycle without new business
  const quiet = await runFor(month);
  assert.deepEqual([quiet.paid, quiet.qualified], [0, 0]);
  assert.equal(await SalaryCycle.countDocuments({ userId: t.leader._id }), 1);

  // 10K of new business → year 2 on the 10K tier
  month = addMonths(month, 1);
  await addVolume(t, 10000, month);
  await runFor(month);
  const next = await SalaryCycle.findOne({ userId: t.leader._id, status: "active" }).lean();
  assert.deepEqual([next.title, next.year, next.baseline], ["SALARY_10K", 2, 4600000]);
  // The rank stays at the highest ever reached
  assert.equal((await fresh(t.leader)).currentRank, "Royal Diamond");
});

test("salary: credited through the 2× cap", async () => {
  const t = await salaryTree({ pkg: 100, capEarned: 150 }); // cap 200, room $50
  await addVolume(t, 10000, "2026-10");
  await runFor("2026-10");
  await addVolume(t, 3000, "2026-11");
  await runFor("2026-11");
  const u = await fresh(t.leader);
  assert.deepEqual([u.salaryIncome, u.capEarned], [50, 200]);
  const p = await SalaryPayout.findOne({ userId: t.leader._id }).lean();
  assert.deepEqual([p.status, p.amount, p.salary], ["credited", 50, 200]);
});

// ---------- dashboard / ledger / admin ----------
const call = (handler, req = {}) =>
  new Promise((done, fail) =>
    handler({ query: {}, params: {}, ...req }, { status: () => ({ json: done }) }, fail),
  );

test("dashboard: running salary, this month's 30% progress, ledger and admin rows", async () => {
  const now = new Date();
  const thisMonth = monthKey(now);
  const prev = addMonths(thisMonth, -1);
  const t = await salaryTree();
  await addVolume(t, 10000, prev);
  await distributeSalary(now); // processes last month → qualifies, starts this month
  await Investment.create([
    { userId: t.legs[0]._id, investmentAmount: 400 },
    { userId: t.legs[1]._id, investmentAmount: 300 },
    { userId: t.legs[2]._id, investmentAmount: 300 },
  ]); // +1000 this month

  const { data } = await call(P.getDashboard, { user: { _id: t.leader._id } });
  const s = data.salary;
  assert.equal(s.current.title, "SALARY_10K");
  assert.equal(s.current.startMonth, thisMonth);
  assert.equal(s.current.monthsLeft, 12);
  assert.deepEqual(
    [s.thisMonth.monthNo, s.thisMonth.volume, s.thisMonth.required, s.thisMonth.remaining, s.thisMonth.maintained],
    [1, 1000, 3000, 2000, false],
  );
  assert.deepEqual(s.tiers.map((x) => x.state), ["running", "locked", "locked", "locked", "locked", "locked", "locked"]);
  assert.equal(s.current.rank, "Silver");
  assert.equal(s.nextTarget.title, "SALARY_20K");
  assert.equal(data.incomes.salary, 0);

  // A paid month shows in the ledger and the admin list
  await SalaryPayout.create({
    userId: t.leader._id, cycleId: new mongoose.Types.ObjectId(), title: "SALARY_10K",
    month: prev, monthNo: 1, salary: 200, amount: 200, monthVolume: 3000, requiredVolume: 3000, status: "credited",
  });
  const ledger = await call(P.getMyLedger, { user: { _id: t.leader._id }, query: { types: "salary" } });
  assert.deepEqual(ledger.data.map((r) => [r.type, r.amount, r.status]), [["Salary", 200, "credited"]]);

  const admin = await call(P.adminSalary);
  assert.equal(admin.data.tiers[0].active, 1);
  assert.equal(admin.data.cycles[0].username, (await fresh(t.leader)).username);
  assert.equal(admin.data.payouts.length, 1);
});
