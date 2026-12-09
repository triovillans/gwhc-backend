// Read-only income audit: checks every member's income fields against the
// ledgers and the 2× cap. Nothing is written.
//
//   totalRoi            = Σ ROI records
//   directReferalAmount = Σ direct income records
//   roiLevelIncome      = Σ ROI level income records
//   levelIncome         = Σ package level income records (older plan)
//   rewardIncome        = Σ team reward cash
//   salaryIncome        = Σ salary payouts
//   capEarned           = sum of the six incomes above (= totalEarnings)
//   capEarned           ≤ CAP_MULTIPLIER × totalInvestment
//   totalInvestment     = Σ packages (not cancelled)
//   wallets             ≥ 0
import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import RoiModel from "../models/roi.model.js";
import LevelIncome from "../models/LevelIncome.model.js";
import ReferralBonus from "../models/referalbonus.model.js";
import RankReward from "../models/rankreward.model.js";
import { SalaryPayout } from "../models/salary.model.js";
import { capLimit, round } from "./planConfig.js";

const TOLERANCE = 0.01;

const sumBy = async (Model, field, match = {}) =>
  new Map(
    (
      await Model.aggregate([
        { $match: match },
        { $group: { _id: "$userId", total: { $sum: `$${field}` } } },
      ]).allowDiskUse(true)
    ).map((r) => [String(r._id), r.total]),
  );

export const INCOME_FIELDS = {
  totalRoi: "ROI",
  directReferalAmount: "Direct income",
  roiLevelIncome: "ROI level income",
  levelIncome: "Level income (old plan)",
  rewardIncome: "Team rewards",
  salaryIncome: "Salary",
};

export const auditIncome = async ({ maxIssues = 200 } = {}) => {
  const started = Date.now();
  const [roi, direct, roiLevel, level, reward, salary, packages] = await Promise.all([
    sumBy(RoiModel, "roiAmount"),
    sumBy(ReferralBonus, "amount"),
    sumBy(LevelIncome, "amount", { type: "roi" }),
    sumBy(LevelIncome, "amount", { type: { $ne: "roi" } }),
    sumBy(RankReward, "rewardAmount"),
    sumBy(SalaryPayout, "amount"),
    sumBy(Investment, "investmentAmount", { status: { $ne: "cancelled" } }),
  ]);
  const ledgers = {
    totalRoi: roi,
    directReferalAmount: direct,
    roiLevelIncome: roiLevel,
    levelIncome: level,
    rewardIncome: reward,
    salaryIncome: salary,
  };

  const issues = [];
  const counts = {};
  const totals = Object.fromEntries(Object.keys(INCOME_FIELDS).map((f) => [f, 0]));
  const add = (type, user, detail) => {
    counts[type] = (counts[type] || 0) + 1;
    if (issues.length < maxIssues) issues.push({ type, userId: String(user._id), username: user.username, ...detail });
  };

  let users = 0;
  const cursor = UserModel.find(
    {},
    `username totalInvestment capEarned totalEarnings mainWallet incomeWallet packageWallet ${Object.keys(INCOME_FIELDS).join(" ")}`,
  )
    .lean()
    .cursor({ batchSize: 2000 });

  for await (const u of cursor) {
    users++;
    const id = String(u._id);
    let incomeSum = 0;
    for (const field of Object.keys(INCOME_FIELDS)) {
      const stored = u[field] || 0;
      const ledger = ledgers[field].get(id) || 0;
      totals[field] += stored;
      incomeSum += stored;
      if (Math.abs(stored - ledger) > TOLERANCE)
        add("income_vs_ledger", u, { field, stored: round(stored), ledger: round(ledger) });
    }
    const capEarned = u.capEarned || 0;
    if (Math.abs(capEarned - incomeSum) > TOLERANCE)
      add("cap_earned_vs_incomes", u, { capEarned: round(capEarned), incomes: round(incomeSum) });
    if (Math.abs((u.totalEarnings || 0) - capEarned) > TOLERANCE)
      add("total_earnings_vs_cap_earned", u, { totalEarnings: round(u.totalEarnings || 0), capEarned: round(capEarned) });

    const limit = capLimit(u.totalInvestment);
    if (capEarned > limit + TOLERANCE)
      add("over_cap", u, { capEarned: round(capEarned), limit, over: round(capEarned - limit) });

    const pkg = packages.get(id) || 0;
    if (Math.abs((u.totalInvestment || 0) - pkg) > TOLERANCE)
      add("total_investment_vs_packages", u, { totalInvestment: u.totalInvestment || 0, packages: round(pkg) });

    for (const w of ["mainWallet", "incomeWallet", "packageWallet"])
      if ((u[w] || 0) < -TOLERANCE) add("negative_wallet", u, { wallet: w, balance: round(u[w]) });
  }

  return {
    ok: issues.length === 0,
    users,
    issueCount: Object.values(counts).reduce((a, b) => a + b, 0),
    counts,
    totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, round(v)])),
    issues,
    ms: Date.now() - started,
  };
};
