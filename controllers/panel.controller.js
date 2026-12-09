// Lean read endpoints for the member and admin panels.
// Every list uses projections + .lean() and a hard limit, and the member
// dashboard is one request instead of many.
import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import RoiModel from "../models/roi.model.js";
import LevelIncome from "../models/LevelIncome.model.js";
import ReferralBonus from "../models/referalbonus.model.js";
import RankReward from "../models/rankreward.model.js";
import { SalaryCycle, SalaryPayout } from "../models/salary.model.js";
import Withdrawal from "../models/withdrwal.model.js";
import UsdtDeposit from "../models/usdtDeposit.model.js";
import PackageWallet from "../models/packageWallet.model.js";
import Settings from "../models/settings.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { CustomError } from "../utils/customError.js";
import * as PLAN from "../utils/planConfig.js";
import { loadNetwork, loadUserTeam } from "../utils/network.js";
import { withdrawalStatus } from "../utils/withdrawalDays.js";
import { isRoiDay } from "../utils/distributeDailyROI.js";
import { istDayRange } from "../utils/istDate.js";
import { addMonths, monthKey, monthStart, monthsBetween } from "../utils/salary.js";

// Rank name of a salary tier title (SALARY_10K → Silver)
const rankOf = (title) => PLAN.SALARY_TIERS.find((t) => t.title === title)?.rank ?? null;

const IST = 5.5 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const oid = (id) => new mongoose.Types.ObjectId(String(id));
const sumBy = (rows, key) => PLAN.round(rows.reduce((s, r) => s + (r[key] || 0), 0));

// ---------- schedules (must match utils/cronJobs.js) ----------
// Daily ROI: 00:10 IST, Monday–Friday
export const nextRoiAt = (now = new Date()) => {
  const t = new Date(now.getTime() + IST);
  t.setUTCHours(0, 10, 0, 0);
  let at = t.getTime() - IST;
  while (at <= now.getTime() || !isRoiDay(new Date(at))) at += DAY;
  return new Date(at);
};
// Team rewards: every hour at :00 IST
export const nextRewardCheckAt = (now = new Date()) => {
  const t = now.getTime() + IST;
  return new Date(Math.floor(t / HOUR) * HOUR + HOUR - IST);
};
// Salary: for the previous month, on the 1st at 00:30 IST
export const nextSalaryAt = (now = new Date()) =>
  new Date(monthStart(addMonths(monthKey(now), 1)).getTime() + 30 * 60 * 1000);

// ---------- unified ledger ----------
const SOURCES = {
  package: {
    model: Investment,
    fields: "userId investmentAmount type txResponse status createdAt",
    map: (d) => ({
      type: "Package",
      amount: d.investmentAmount,
      status: d.status,
      ref: d.type === "packageWallet" ? "Paid from Package Wallet" : "Paid in USDT (BEP-20)",
      txHash: d.type === "usdt" ? d.txResponse : null,
    }),
  },
  roi: {
    model: RoiModel,
    fields: "userId roiAmount roiPercent status createdAt",
    map: (d) => ({ type: "Daily ROI", amount: d.roiAmount, status: d.status, ref: `${d.roiPercent}% of package` }),
  },
  direct: {
    model: ReferralBonus,
    fields: "userId fromUser amount percent planPrice status createdAt",
    from: "fromUser",
    map: (d, from) => ({
      type: "Direct Income",
      amount: d.amount,
      status: "credited",
      ref: `${d.percent}% of $${d.planPrice}${from ? ` · ${from}` : ""}`,
    }),
  },
  level: {
    model: LevelIncome,
    fields: "userId fromUserId type amount level percent createdAt",
    from: "fromUserId",
    map: (d, from) => ({
      type: d.type === "roi" ? "ROI Level Income" : "Level Income",
      amount: d.amount,
      status: "credited",
      ref: `Level ${d.level} · ${d.percent}%${from ? ` · ${from}` : ""}`,
    }),
  },
  reward: {
    model: RankReward,
    fields: "userId rewardName rewardAmount rewardWorth status requiredTotalBusiness createdAt",
    map: (d) => ({
      type: "Team Reward",
      amount: d.rewardAmount || 0,
      status: d.rewardWorth ? "credited" : d.status === "delivered" ? "delivered" : "tour pending",
      ref: `${d.rewardName} · $${PLAN.round(d.requiredTotalBusiness)} milestone`,
    }),
  },
  salary: {
    model: SalaryPayout,
    fields: "userId title month monthNo salary amount monthVolume requiredVolume status createdAt",
    map: (d) => ({
      type: "Salary",
      amount: d.amount || 0,
      status: d.status,
      ref:
        d.status === "missed"
          ? `${d.month} · month ${d.monthNo}/${PLAN.SALARY_MONTHS} · business $${PLAN.round(d.monthVolume)} < $${PLAN.round(d.requiredVolume)} needed`
          : `${d.month} · month ${d.monthNo}/${PLAN.SALARY_MONTHS} · $${d.salary}/month`,
    }),
  },
  withdrawal: {
    model: Withdrawal,
    fields: "userId wallet amount feeAmount netAmountSent status transactionHash slipUrl userWalletAddress createdAt",
    map: (d) => ({
      type: "Withdrawal",
      amount: -d.amount,
      status: d.status,
      wallet: d.wallet || "main",
      ref: `${(PLAN.WALLETS[d.wallet] || PLAN.WALLETS.main).label} · Net ${PLAN.round(d.netAmountSent)} · fee ${PLAN.round(d.feeAmount)}`,
      address: d.userWalletAddress,
      slipUrl: d.slipUrl || null,
      txHash: d.transactionHash,
    }),
  },
  deposit: {
    model: UsdtDeposit,
    fields: "userId amount status txHash createdAt",
    map: (d) => ({ type: "Wallet Deposit", amount: d.amount, status: d.status, ref: "To Package Wallet", txHash: d.txHash }),
  },
  topup: {
    model: PackageWallet,
    fields: "userId amount createdAt",
    map: (d) => ({ type: "Wallet Top-up", amount: d.amount, status: "credited", ref: "Added by admin" }),
  },
};

const buildLedger = async ({ userId, types, limit = 300, withMember = false }) => {
  const keys = (types?.length ? types : Object.keys(SOURCES)).filter((k) => SOURCES[k]);
  const match = userId ? { userId: oid(userId) } : {};

  const lists = await Promise.all(
    keys.map((k) =>
      SOURCES[k].model.find(match, SOURCES[k].fields).sort({ createdAt: -1 }).limit(limit).lean(),
    ),
  );

  // One lookup for every username the rows mention
  const ids = new Set();
  lists.forEach((rows, i) => {
    const fromKey = SOURCES[keys[i]].from;
    rows.forEach((r) => {
      if (fromKey && r[fromKey]) ids.add(String(r[fromKey]));
      if (withMember) ids.add(String(r.userId));
    });
  });
  const names = new Map(
    (await UserModel.find({ _id: { $in: [...ids] } }, "username name").lean()).map((u) => [
      String(u._id),
      u,
    ]),
  );

  const rows = lists.flatMap((list, i) => {
    const src = SOURCES[keys[i]];
    return list.map((d) => {
      const member = names.get(String(d.userId));
      return {
        id: String(d._id),
        key: keys[i],
        date: d.createdAt,
        ...src.map(d, src.from ? names.get(String(d[src.from]))?.username : null),
        ...(withMember && { member: member?.name || member?.username || "-", username: member?.username || "-" }),
      };
    });
  });

  // First package of each member is the activation; later ones are Re-Topups
  const pkgRows = rows.filter((r) => r.key === "package");
  if (pkgRows.length) {
    const firsts = await Investment.aggregate([
      ...(userId ? [{ $match: { userId: oid(userId) } }] : []),
      { $sort: { createdAt: 1 } },
      { $group: { _id: "$userId", first: { $first: "$_id" } } },
    ]);
    const firstIds = new Set(firsts.map((f) => String(f.first)));
    pkgRows.forEach((r) => {
      if (!firstIds.has(r.id)) r.type = "Re-Topup";
    });
  }

  return rows.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, limit);
};

const parseTypes = (q) => (q ? String(q).split(",").map((t) => t.trim()) : null);
const parseLimit = (q, max = 1000) => Math.min(max, Math.max(1, Number(q) || 300));

// =====================================================================
// MEMBER
// =====================================================================

// Salary section of the dashboard: current salary, this month's 30% progress,
// what counts towards the next target, and the latest months.
const salaryState = async ({ userId, me, volume, cycles, payouts, now }) => {
  const month = monthKey(now);
  const latest = cycles.at(-1) ?? null;
  const active = latest?.status === "active" ? latest : null;
  const baseline = active ? active.baseline : (latest?.endVolume ?? 0);
  const counted = PLAN.round(Math.max(0, volume - baseline));

  // Salary running this month (a new one starts the month after qualifying)
  const running = active && active.startMonth <= month && month <= active.endMonth ? active : null;
  let thisMonth = null;
  if (running) {
    const start = await loadUserTeam(userId, { asOf: monthStart(month) });
    const startVolume = PLAN.matchingVolume(start?.stats.power ?? 0, start?.stats.weak ?? 0);
    const added = PLAN.round(Math.max(0, volume - startVolume));
    thisMonth = {
      month,
      monthNo: monthsBetween(running.startMonth, month) + 1,
      volume: added,
      required: running.maintainVolume,
      remaining: PLAN.round(Math.max(0, running.maintainVolume - added)),
      maintained: added >= running.maintainVolume,
    };
  }

  const target = active?.target ?? 0;
  const tiers = PLAN.SALARY_TIERS.map((t) => {
    let state;
    if (active?.title === t.title) state = running ? "running" : "starts_next_month";
    else if (t.business <= target) state = "passed";
    else if (counted >= t.business) state = me.isVerified ? "qualified" : "needs_package";
    else state = "locked";
    return { ...t, maintainVolume: PLAN.salaryMaintainVolume(t.business), state };
  });

  return {
    months: PLAN.SALARY_MONTHS,
    maintainPercent: PLAN.SALARY_MAINTAIN_PERCENT,
    total: me.salaryIncome || 0,
    // Matching volume that counts for a new / higher target (since baseline)
    baseline,
    counted,
    nextTarget: PLAN.SALARY_TIERS.find((t) => t.business > Math.max(target, counted)) ?? null,
    current: active && {
      title: active.title,
      rank: rankOf(active.title),
      target: active.target,
      salary: active.salary,
      year: active.year,
      startMonth: active.startMonth,
      endMonth: active.endMonth,
      monthsPaid: active.monthsPaid,
      monthsMissed: active.monthsMissed,
      monthsLeft: monthsBetween(active.startMonth > month ? active.startMonth : month, active.endMonth) + 1,
      totalPaid: active.totalPaid,
    },
    lastEnded: !active && latest ? { title: latest.title, endMonth: latest.endMonth, year: latest.year } : null,
    thisMonth,
    tiers,
    payouts,
    nextRunAt: nextSalaryAt(now),
  };
};

// GET /users/dashboard: everything the member pages show, in one request
export const getDashboard = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const now = new Date();

  const [me, team, rewardRows, investments, roiDays, salaryCycles, salaryPayouts] = await Promise.all([
    UserModel.findById(
      userId,
      "name username email referralCode walletAddress withdrawalAddress sponserId mainWallet incomeWallet packageWallet lastRoiWithdrawalDate lastIncomeWithdrawalDate totalInvestment capEarned totalRoi dailyRoi directReferalAmount levelIncome roiLevelIncome rewardIncome salaryIncome totalEarnings totalPayouts isVerified withdrawalBlock lastWithdrawalDate currentRank rankLevel rankAchievedDate currentAward createdAt",
    ).lean(),
    loadUserTeam(userId),
    RankReward.find(
      { userId, rankTitle: { $in: PLAN.TEAM_REWARDS.map((r) => r.title) } },
      "rankTitle status rewardAmount rewardWorth achievedAt",
    ).lean(),
    Investment.find({ userId }, "investmentAmount status type createdAt totalRoiGiven").sort({ createdAt: 1 }).lean(),
    RoiModel.aggregate([
      { $match: { userId: oid(userId), createdAt: { $gte: new Date(now.getTime() - 14 * DAY) } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } },
          total: { $sum: "$roiAmount" },
        },
      },
      { $sort: { _id: -1 } },
      { $limit: 5 },
    ]),
    SalaryCycle.find({ userId }).sort({ createdAt: 1, _id: 1 }).lean(),
    SalaryPayout.find({ userId }, "title month monthNo salary amount monthVolume requiredVolume status")
      .sort({ month: -1 })
      .limit(24)
      .lean(),
  ]);
  if (!me) throw new CustomError("User not found", 404);

  const sponsor = me.sponserId
    ? await UserModel.findById(me.sponserId, "username name").lean()
    : null;

  const stats = team.stats;
  const open = PLAN.levelsUnlocked(stats.activeDirects);
  const volume = PLAN.matchingVolume(stats.power, stats.weak);
  const capLimit = PLAN.capLimit(me.totalInvestment);
  const capped = PLAN.isCapped(me);
  const activePkgs = investments.filter((i) => i.status === "active");
  const activeAmount = sumBy(activePkgs, "investmentAmount");

  // Legs for the 40:60 page (each direct = one leg)
  const byId = new Map(team.team.map((u) => [String(u._id), u]));
  const legs = team.network.legsOf(userId).map((l, i) => {
    const u = byId.get(l.id);
    return {
      id: l.id,
      username: u?.username,
      name: u?.name,
      active: Boolean(u?.isVerified),
      business: l.business,
      role: i === 0 && l.business > 0 ? "power" : "weaker",
    };
  });

  // Team rewards with a clear state for every milestone
  const doneBy = new Map(rewardRows.map((r) => [r.rankTitle, r]));
  const nextCheck = nextRewardCheckAt(now);
  let progressSet = false;
  const rewards = PLAN.TEAM_REWARDS.map((r) => {
    const done = doneBy.get(r.title);
    const cash = r.percent > 0;
    const expected = PLAN.round((r.business * r.percent) / 100);
    let state;
    if (done) state = cash ? "credited" : done.status === "delivered" ? "delivered" : "tour_pending";
    else if (volume >= r.business) state = me.isVerified ? "qualified" : "needs_package";
    else if (!progressSet) {
      state = "in_progress";
      progressSet = true;
    } else state = "locked";
    return {
      ...r,
      cash,
      expected,
      state,
      paid: done?.rewardAmount ?? 0,
      lapsed: Boolean(done && cash && (done.rewardAmount || 0) < expected),
      achievedAt: done?.achievedAt ?? null,
      creditAt: state === "qualified" ? nextCheck : null,
    };
  });

  const salary = await salaryState({ userId, me, volume, cycles: salaryCycles, payouts: salaryPayouts, now });

  // Withdrawal window of each wallet (ROI Wallet monthly, Income Wallet weekly)
  const walletState = (w) => {
    const st = withdrawalStatus(w, me, now);
    return { ...st, field: w.field, balance: me[w.field] || 0 };
  };

  res.status(200).json({
    success: true,
    data: {
      profile: { ...me, sponsor: sponsor ? { username: sponsor.username, name: sponsor.name } : null },
      package: {
        price: PLAN.PACKAGE.price,
        name: PLAN.PACKAGE.name,
        total: me.totalInvestment || 0,
        active: activeAmount,
        activeCount: activePkgs.length,
        count: investments.length,
        firstAt: investments[0]?.createdAt ?? null,
        dailyRoi: PLAN.round((activeAmount * PLAN.DAILY_ROI_PERCENT) / 100),
      },
      incomes: {
        roi: me.totalRoi || 0,
        direct: me.directReferalAmount || 0,
        level: me.levelIncome || 0,
        roiLevel: me.roiLevelIncome || 0,
        reward: me.rewardIncome || 0,
        salary: me.salaryIncome || 0,
        total: me.totalEarnings || 0,
      },
      cap: {
        multiplier: PLAN.CAP_MULTIPLIER,
        limit: capLimit,
        earned: me.capEarned || 0,
        remaining: PLAN.round(Math.max(0, capLimit - (me.capEarned || 0))),
        capped,
      },
      team: { ...stats, totalDirects: legs.length, levelsOpen: open },
      levels: PLAN.ROI_LEVEL_INCOME_PERCENTS.map((percent, i) => ({
        level: i + 1,
        percent,
        directsNeeded: Math.ceil((i + 1) / PLAN.LEVELS_PER_DIRECT),
        open: i + 1 <= open,
      })),
      matching: {
        ratio: PLAN.MATCHING_RATIO,
        power: stats.power,
        weak: stats.weak,
        volume,
        powerCounted: PLAN.round((volume * PLAN.MATCHING_RATIO.power) / 100),
        weakCounted: PLAN.round((volume * PLAN.MATCHING_RATIO.weak) / 100),
        legs,
      },
      rewards,
      salary,
      roiDays: roiDays.reverse().map((d) => ({ date: d._id, value: PLAN.round(d.total) })),
      schedule: {
        nextRoiAt: activePkgs.length && !capped ? nextRoiAt(now) : null,
        nextRewardCheckAt: nextCheck,
        nextSalaryAt: nextSalaryAt(now),
        roiTime: "12:10 AM IST, Monday–Friday",
        rewardTime: "every hour (at :00 IST)",
      },
      wallets: {
        main: { label: PLAN.WALLETS.main.label, balance: me.mainWallet || 0, gets: ["roi"] },
        income: {
          label: PLAN.WALLETS.income.label,
          balance: me.incomeWallet || 0,
          gets: ["direct", "level", "roiLevel", "reward", "salary"],
        },
        package: { label: "Package Wallet", balance: me.packageWallet || 0 },
      },
      withdrawal: {
        address: me.withdrawalAddress || null, // BEP-20 USDT, every withdrawal is paid here
        network: "BEP20",
        min: PLAN.MIN_WITHDRAWAL,
        feePercent: PLAN.WITHDRAWAL_FEE_PERCENT,
        capped,
        blocked: Boolean(me.withdrawalBlock),
        main: walletState(PLAN.WALLETS.main),
        income: walletState(PLAN.WALLETS.income),
      },
    },
  });
});

// GET /users/ledger?types=roi,direct&limit=200
export const getMyLedger = asyncHandler(async (req, res) => {
  const data = await buildLedger({
    userId: req.user._id,
    types: parseTypes(req.query.types),
    limit: parseLimit(req.query.limit),
  });
  res.status(200).json({ success: true, data });
});

// GET /users/team: flat downline (for the tree) + level summary
const TEAM_LIMIT = 5000;
export const getMyTeam = asyncHandler(async (req, res) => {
  const result = await loadUserTeam(req.user._id);
  const team = result?.team ?? [];

  const levels = [];
  for (const u of team) {
    const l = (levels[u.depth] ||= { level: u.depth + 1, members: 0, active: 0, business: 0 });
    l.members += 1;
    if (u.isVerified) l.active += 1;
    l.business += u.totalInvestment || 0;
  }

  const members = team
    .sort((a, b) => a.depth - b.depth)
    .slice(0, TEAM_LIMIT)
    .map((u) => ({
      id: String(u._id),
      sponsorId: String(u.sponserId),
      name: u.name,
      username: u.username,
      business: u.totalInvestment || 0,
      active: Boolean(u.isVerified),
      level: u.depth + 1,
      joined: u.createdAt,
    }));

  res.status(200).json({
    success: true,
    data: {
      rootId: String(req.user._id),
      levels: levels.filter(Boolean),
      members,
      total: team.length,
      truncated: team.length > TEAM_LIMIT,
    },
  });
});

// =====================================================================
// ADMIN
// =====================================================================

const cappedMatch = {
  totalInvestment: { $gt: 0 },
  $expr: { $gte: ["$capEarned", { $multiply: ["$totalInvestment", PLAN.CAP_MULTIPLIER] }] },
};

const totalOf = async (Model, field, match = {}) => {
  const [row] = await Model.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: `$${field}` }, count: { $sum: 1 } } },
  ]);
  return { total: PLAN.round(row?.total || 0), count: row?.count || 0 };
};

const roiRuns = (limit) =>
  RoiModel.aggregate([
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Kolkata" } },
        total: { $sum: "$roiAmount" },
        packages: { $sum: 1 },
        members: { $addToSet: "$userId" },
      },
    },
    { $sort: { _id: -1 } },
    { $limit: limit },
    { $project: { _id: 0, date: "$_id", total: 1, packages: 1, members: { $size: "$members" } } },
  ]);

// GET /admin/panel/overview
export const adminOverview = asyncHandler(async (req, res) => {
  const { start } = istDayRange();
  const [
    users,
    usersToday,
    activeUsers,
    cappedUsers,
    packages,
    packagesToday,
    activePackages,
    roi,
    direct,
    level,
    reward,
    salary,
    withdrawn,
    pending,
    runs,
    recent,
    settings,
  ] = await Promise.all([
    UserModel.estimatedDocumentCount(),
    UserModel.countDocuments({ createdAt: { $gte: start } }),
    UserModel.countDocuments({ isVerified: true }),
    UserModel.countDocuments(cappedMatch),
    totalOf(Investment, "investmentAmount"),
    totalOf(Investment, "investmentAmount", { createdAt: { $gte: start } }),
    totalOf(Investment, "investmentAmount", { status: "active" }),
    totalOf(RoiModel, "roiAmount"),
    totalOf(ReferralBonus, "amount"),
    totalOf(LevelIncome, "amount"),
    totalOf(RankReward, "rewardAmount"),
    totalOf(SalaryPayout, "amount", { status: "credited" }),
    totalOf(Withdrawal, "amount", { status: { $ne: "rejected" } }),
    totalOf(Withdrawal, "amount", { status: { $in: ["pending", "processing"] } }),
    roiRuns(5),
    buildLedger({ types: ["package"], limit: 5, withMember: true }),
    Settings.findOne({}, "depositAddress").lean(),
  ]);
  const fees = await totalOf(Withdrawal, "feeAmount", { status: { $ne: "rejected" } });

  res.status(200).json({
    success: true,
    data: {
      users: { total: users, today: usersToday, active: activeUsers, capped: cappedUsers },
      packages: { ...packages, today: packagesToday, active: activePackages },
      incomes: {
        roi,
        direct,
        level,
        reward,
        salary,
        total: PLAN.round(roi.total + direct.total + level.total + reward.total + salary.total),
      },
      withdrawals: { ...withdrawn, fees: fees.total, pending },
      roiRuns: runs.reverse(),
      recentPackages: recent,
      depositAddress: settings?.depositAddress || null,
      plan: {
        price: PLAN.PACKAGE.price,
        dailyRoi: PLAN.DAILY_ROI_PERCENT,
        cap: PLAN.CAP_MULTIPLIER,
        direct: PLAN.DIRECT_INCOME_PERCENT,
        fee: PLAN.WITHDRAWAL_FEE_PERCENT,
        ratio: PLAN.MATCHING_RATIO,
      },
    },
  });
});

// GET /admin/panel/members: members with sponsor, directs, cap usage
export const adminMembers = asyncHandler(async (req, res) => {
  const [users, directs] = await Promise.all([
    UserModel.find(
      {},
      "name username email mobile sponserId totalInvestment capEarned mainWallet incomeWallet packageWallet withdrawalAddress totalEarnings isVerified loginBlocked withdrawalBlock createdAt",
    )
      .sort({ createdAt: -1 })
      .limit(parseLimit(req.query.limit, 20000))
      .lean(),
    UserModel.aggregate([
      { $match: { sponserId: { $ne: null } } },
      {
        $group: {
          _id: "$sponserId",
          directs: { $sum: 1 },
          active: { $sum: { $cond: ["$isVerified", 1, 0] } },
          volume: { $sum: "$totalInvestment" },
        },
      },
    ]),
  ]);
  const usernames = new Map(users.map((u) => [String(u._id), u.username]));
  const dir = new Map(directs.map((d) => [String(d._id), d]));

  const data = users.map((u) => {
    const d = dir.get(String(u._id));
    const limit = PLAN.capLimit(u.totalInvestment);
    const capPct = limit ? Math.min(100, Math.round(((u.capEarned || 0) / limit) * 100)) : 0;
    const capped = PLAN.isCapped(u);
    return {
      id: String(u._id),
      name: u.name || "-",
      username: u.username,
      email: u.email,
      mobile: u.mobile,
      sponsor: usernames.get(String(u.sponserId)) || "-",
      joined: u.createdAt,
      invested: u.totalInvestment || 0,
      earned: u.totalEarnings || 0,
      wallet: u.mainWallet || 0, // ROI Wallet
      incomeWallet: u.incomeWallet || 0,
      packageWallet: u.packageWallet || 0,
      withdrawalAddress: u.withdrawalAddress || null,
      capPct,
      directs: d?.directs || 0,
      activeDirects: d?.active || 0,
      directVolume: d?.volume || 0,
      loginBlocked: Boolean(u.loginBlocked),
      withdrawalBlock: Boolean(u.withdrawalBlock),
      status: u.loginBlocked ? "Blocked" : !u.isVerified ? "Pending" : capped ? "Capped" : "Active",
    };
  });
  res.status(200).json({ success: true, data });
});

// GET /admin/panel/ledger?types=package&limit=500
export const adminLedger = asyncHandler(async (req, res) => {
  const data = await buildLedger({
    types: parseTypes(req.query.types),
    limit: parseLimit(req.query.limit, 2000),
    withMember: true,
  });
  res.status(200).json({ success: true, data });
});

// GET /admin/panel/withdrawals
export const adminWithdrawals = asyncHandler(async (req, res) => {
  const rows = await Withdrawal.find(
    {},
    "userId wallet amount feeAmount netAmountSent userWalletAddress status transactionHash slipUrl createdAt processedAt",
  )
    .sort({ createdAt: -1 })
    .limit(parseLimit(req.query.limit, 5000))
    .lean();
  const names = new Map(
    (
      await UserModel.find({ _id: { $in: [...new Set(rows.map((r) => String(r.userId)))] } }, "username name").lean()
    ).map((u) => [String(u._id), u]),
  );
  res.status(200).json({
    success: true,
    data: rows.map((r) => ({
      id: String(r._id),
      date: r.createdAt,
      member: names.get(String(r.userId))?.name || "-",
      username: names.get(String(r.userId))?.username || "-",
      wallet: r.userWalletAddress,
      gross: r.amount,
      fee: r.feeAmount,
      net: r.netAmountSent,
      status: r.status,
      txHash: r.transactionHash,
      from: (PLAN.WALLETS[r.wallet] || PLAN.WALLETS.main).label,
      slipUrl: r.slipUrl || null,
    })),
  });
});

// GET /admin/panel/roi-runs
export const adminRoiRuns = asyncHandler(async (req, res) => {
  const [runs, active, capped] = await Promise.all([
    roiRuns(60),
    totalOf(Investment, "investmentAmount", { status: "active" }),
    UserModel.countDocuments(cappedMatch),
  ]);
  res.status(200).json({ success: true, data: { runs, active, capped, nextRoiAt: nextRoiAt() } });
});

// GET /admin/panel/level-summary
export const adminLevelSummary = asyncHandler(async (req, res) => {
  const [levels, direct, allOpen] = await Promise.all([
    LevelIncome.aggregate([
      {
        $group: {
          _id: { roi: { $eq: ["$type", "roi"] }, level: "$level" },
          total: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
    ]),
    totalOf(ReferralBonus, "amount"),
    UserModel.aggregate([
      { $match: { sponserId: { $ne: null }, isVerified: true } },
      { $group: { _id: "$sponserId", n: { $sum: 1 } } },
      { $match: { n: { $gte: LEVEL_ALL_DIRECTS } } },
      { $count: "n" },
    ]),
  ]);
  // Level income is paid on ROI only. Old package level income records (from
  // before it was removed) are reported apart as a single total.
  const byLevel = new Map(levels.filter((l) => l._id.roi).map((l) => [l._id.level, l]));
  const roiLevels = PLAN.ROI_LEVEL_INCOME_PERCENTS.map((percent, i) => ({
    level: i + 1,
    percent,
    directsNeeded: Math.ceil((i + 1) / PLAN.LEVELS_PER_DIRECT),
    total: PLAN.round(byLevel.get(i + 1)?.total || 0),
    count: byLevel.get(i + 1)?.count || 0,
  }));
  const sum = (rows) => PLAN.round(rows.reduce((s, l) => s + l.total, 0));
  res.status(200).json({
    success: true,
    data: {
      levels: roiLevels,
      direct,
      levelTotal: sum(roiLevels),
      oldPackageLevelTotal: sum(levels.filter((l) => !l._id.roi)),
      allLevelsOpen: allOpen[0]?.n || 0,
    },
  });
});
const LEVEL_ALL_DIRECTS = Math.ceil(PLAN.ROI_LEVEL_INCOME_PERCENTS.length / PLAN.LEVELS_PER_DIRECT);

// GET /admin/panel/matching: members by 40:60 matching volume
export const adminMatching = asyncHandler(async (req, res) => {
  const network = await loadNetwork();
  const rows = [];
  for (const u of network.byId.values()) {
    const legs = network.legsOf(u._id);
    if (!legs.length) continue;
    const s = network.stats(u._id);
    rows.push({ id: String(u._id), directs: legs.length, power: s.power, weak: s.weak, volume: PLAN.matchingVolume(s.power, s.weak) });
  }
  rows.sort((a, b) => b.volume - a.volume || b.power + b.weak - (a.power + a.weak));
  const top = rows.slice(0, parseLimit(req.query.limit, 2000));
  const names = new Map(
    (await UserModel.find({ _id: { $in: top.map((r) => r.id) } }, "username name").lean()).map((u) => [String(u._id), u]),
  );
  res.status(200).json({
    success: true,
    data: {
      ratio: PLAN.MATCHING_RATIO,
      totalVolume: PLAN.round(rows.reduce((s, r) => s + r.volume, 0)),
      qualified: rows.filter((r) => r.volume >= PLAN.TEAM_REWARDS[0].business).length,
      members: top.map((r) => ({ ...r, member: names.get(r.id)?.name || "-", username: names.get(r.id)?.username || "-" })),
    },
  });
});

// GET /admin/panel/rewards
export const adminRewards = asyncHandler(async (req, res) => {
  const rows = await RankReward.find(
    { rankTitle: { $in: PLAN.TEAM_REWARDS.map((r) => r.title) } },
    "userId rankTitle rewardName rewardAmount rewardWorth status totalBusiness achievedAt createdAt",
  )
    .sort({ createdAt: -1 })
    .limit(5000)
    .lean();
  const names = new Map(
    (
      await UserModel.find({ _id: { $in: [...new Set(rows.map((r) => String(r.userId)))] } }, "username name mobile").lean()
    ).map((u) => [String(u._id), u]),
  );
  const count = (title) => rows.filter((r) => r.rankTitle === title).length;
  res.status(200).json({
    success: true,
    data: {
      tiers: PLAN.TEAM_REWARDS.map((r) => ({ ...r, achievers: count(r.title) })),
      achievers: rows.map((r) => {
        const u = names.get(String(r.userId));
        return {
          id: String(r._id),
          member: u?.name || "-",
          username: u?.username || "-",
          mobile: u?.mobile || "-",
          milestone: r.rewardName,
          title: r.rankTitle,
          volume: r.totalBusiness,
          amount: r.rewardAmount || 0,
          cash: Boolean(r.rewardWorth),
          status: r.rewardWorth ? "credited" : r.status,
          date: r.achievedAt || r.createdAt,
        };
      }),
      nextCheckAt: nextRewardCheckAt(),
    },
  });
});

// GET /admin/panel/salary: salary members (current cycle) and month payouts
export const adminSalary = asyncHandler(async (req, res) => {
  const limit = parseLimit(req.query.limit, 5000);
  const [cycles, payouts, totals] = await Promise.all([
    SalaryCycle.find({}).sort({ createdAt: -1 }).limit(limit).lean(),
    SalaryPayout.find({}).sort({ month: -1, createdAt: -1 }).limit(limit).lean(),
    SalaryPayout.aggregate([
      { $group: { _id: "$month", paid: { $sum: "$amount" }, credited: { $sum: { $cond: [{ $eq: ["$status", "credited"] }, 1, 0] } }, missed: { $sum: { $cond: [{ $eq: ["$status", "missed"] }, 1, 0] } } } },
      { $sort: { _id: -1 } },
      { $limit: 24 },
    ]),
  ]);
  const ids = new Set([...cycles, ...payouts].map((r) => String(r.userId)));
  const names = new Map(
    (await UserModel.find({ _id: { $in: [...ids] } }, "username name mobile").lean()).map((u) => [String(u._id), u]),
  );
  const who = (id) => {
    const u = names.get(String(id));
    return { member: u?.name || "-", username: u?.username || "-", mobile: u?.mobile || "-" };
  };
  res.status(200).json({
    success: true,
    data: {
      tiers: PLAN.SALARY_TIERS.map((t) => ({
        ...t,
        maintainVolume: PLAN.salaryMaintainVolume(t.business),
        active: cycles.filter((c) => c.status === "active" && c.title === t.title).length,
      })),
      months: PLAN.SALARY_MONTHS,
      maintainPercent: PLAN.SALARY_MAINTAIN_PERCENT,
      cycles: cycles.map((c) => ({
        id: String(c._id),
        ...who(c.userId),
        title: c.title,
        rank: rankOf(c.title),
        target: c.target,
        salary: c.salary,
        year: c.year,
        status: c.status,
        qualifiedMonth: c.qualifiedMonth,
        startMonth: c.startMonth,
        endMonth: c.endMonth,
        monthsPaid: c.monthsPaid,
        monthsMissed: c.monthsMissed,
        totalPaid: c.totalPaid,
      })),
      payouts: payouts.map((p) => ({
        id: String(p._id),
        ...who(p.userId),
        title: p.title,
        rank: rankOf(p.title),
        month: p.month,
        monthNo: p.monthNo,
        salary: p.salary,
        amount: p.amount,
        monthVolume: p.monthVolume,
        requiredVolume: p.requiredVolume,
        status: p.status,
      })),
      monthly: totals.map((t) => ({ month: t._id, paid: PLAN.round(t.paid), credited: t.credited, missed: t.missed })),
      nextRunAt: nextSalaryAt(),
    },
  });
});

// POST /admin/panel/rewards/:id/deliver: tour handed over to the member
export const adminDeliverReward = asyncHandler(async (req, res) => {
  const reward = await RankReward.findOneAndUpdate(
    { _id: req.params.id, rewardWorth: 0, status: "pending" },
    { $set: { status: "delivered" } },
    { new: true },
  ).lean();
  if (!reward) throw new CustomError("Pending tour reward not found", 404);
  res.status(200).json({ success: true, message: "Marked as delivered" });
});
