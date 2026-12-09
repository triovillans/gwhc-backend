// Load + safety test of the income engine on a throwaway DB.
//   LOADTEST_MONGO_URI=mongodb://127.0.0.1:27027/gwhc_load_test?replicaSet=rs0 \
//   LOADTEST_USERS=20000 node scripts/loadTest.js
// Refuses any DB whose name does not contain "test" (it drops the DB).
// Checks: run time of every job at N users, no double payout when a job runs
// twice at once, nobody over the cap when jobs and purchases overlap,
// purchases in the same team at the same time, and a full ledger audit.
import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import RoiModel from "../models/roi.model.js";
import RankReward from "../models/rankreward.model.js";
import { distributeDailyROI } from "../utils/distributeDailyROI.js";
import { checkAndDistributeTeamRewards } from "../utils/teamRewards.js";
import { distributeSalary, monthKey, addMonths, monthStart } from "../utils/salary.js";
import { makeInvestmentByPackageWallet } from "../controllers/user.controller.js";
import { auditIncome } from "../utils/incomeAudit.js";
import { capLimit } from "../utils/planConfig.js";

const URI = process.env.LOADTEST_MONGO_URI;
const N = Number(process.env.LOADTEST_USERS) || 20000;
if (!URI) throw new Error("Set LOADTEST_MONGO_URI");
await mongoose.connect(URI);
if (!/test/.test(mongoose.connection.name)) throw new Error(`Refusing to drop non-test DB "${mongoose.connection.name}"`);
await mongoose.connection.dropDatabase();
await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).syncIndexes()));

const results = {};
const time = async (label, fn) => {
  const t = Date.now();
  const out = await fn();
  results[label] = { ms: Date.now() - t, out };
  console.log(`${label}: ${Date.now() - t} ms`, JSON.stringify(out)?.slice(0, 200));
  return out;
};
let seed = 42;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

// ---------- seed: N members, deep and wide team, packages over 3 months ----------
const now = new Date();
const thisMonth = monthKey(now);
const months = [addMonths(thisMonth, -3), addMonths(thisMonth, -2), addMonths(thisMonth, -1)];
await time("seed", async () => {
  const ids = Array.from({ length: N }, () => new mongoose.Types.ObjectId());
  const users = [];
  const invs = [];
  for (let i = 0; i < N; i++) {
    // 60%: sponsor among the last 30 members (deep lines), else anyone earlier
    const sponsor = i === 0 ? null : rand() < 0.6 ? ids[Math.max(0, i - 1 - Math.floor(rand() * 30))] : ids[Math.floor(rand() * i)];
    const active = i < 50 || rand() < 0.9;
    const pkgs = active ? 1 + Math.floor(rand() * 3) : 0;
    let total = 0;
    for (let k = 0; k < pkgs; k++) {
      const amount = 100 * (1 + Math.floor(rand() * 10));
      total += amount;
      const m = months[Math.floor(rand() * months.length)];
      invs.push({ userId: ids[i], investmentAmount: amount, status: "active", createdAt: new Date(monthStart(m).getTime() + rand() * 25 * 864e5) });
    }
    users.push({
      _id: ids[i], referralCode: `L${i}`, username: `load${i}`, email: `load${i}@t.io`,
      sponserId: sponsor, isVerified: active, totalInvestment: total, packageWallet: 1000,
    });
  }
  for (let i = 0; i < users.length; i += 5000) await UserModel.insertMany(users.slice(i, i + 5000), { lean: true });
  for (let i = 0; i < invs.length; i += 5000) await Investment.insertMany(invs.slice(i, i + 5000), { lean: true });
  return { users: N, packages: invs.length };
});

// Next ROI days (Mon–Fri IST) from today
const roiDays = [];
for (let d = new Date(now); roiDays.length < 4; d = new Date(d.getTime() + 864e5)) {
  const wd = new Date(d.getTime() + 5.5 * 36e5).getUTCDay();
  if (wd >= 1 && wd <= 5) roiDays.push(new Date(d));
}

// ---------- 1. job run time ----------
await time("daily ROI + ROI level (1st run)", () => distributeDailyROI(roiDays[0]));
await time("team rewards", () => checkAndDistributeTeamRewards());
await time("salary (last month)", () => distributeSalary(now));

// ---------- 2. same job twice at the same time ----------
const active = await Investment.countDocuments({ status: "active" });
await time("daily ROI run twice at once", () => Promise.all([distributeDailyROI(roiDays[1]), distributeDailyROI(roiDays[1])]));
const day = roiDays[1];
const start = new Date(new Date(day.getTime() + 5.5 * 36e5).setUTCHours(0, 0, 0, 0) - 5.5 * 36e5);
const roiDocs = await RoiModel.countDocuments({ createdAt: { $gte: start, $lt: new Date(start.getTime() + 864e5) } });
const dupRoi = await RoiModel.aggregate([
  { $match: { createdAt: { $gte: start, $lt: new Date(start.getTime() + 864e5) } } },
  { $group: { _id: "$investmentId", n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } },
  { $count: "dups" },
]);
results["double ROI check"] = { activePackagesBefore: active, roiRecordsThatDay: roiDocs, duplicatePackages: dupRoi[0]?.dups || 0 };
console.log("double ROI check:", results["double ROI check"]);

// all three jobs twice at once (second run of each must skip)
await time("every job twice at once", async () => {
  const r = await Promise.all([
    checkAndDistributeTeamRewards(), checkAndDistributeTeamRewards(),
    distributeSalary(now), distributeSalary(now),
  ]);
  return r.map((x) => x.skipped || "ran");
});

// ---------- 3. cap race: jobs + purchases overlapping ----------
// 300 members close to their cap, then ROI + team rewards + purchases by their directs at once
// (a real reward record brings them there, so the ledgers still match)
const near = (
  await UserModel.find({ isVerified: true, totalInvestment: { $gt: 0 } }, "_id totalInvestment capEarned").limit(300).lean()
).filter((u) => capLimit(u.totalInvestment) - 3 > (u.capEarned || 0));
await RankReward.insertMany(
  near.map((u) => ({ userId: u._id, rankTitle: "LOADTEST", rewardAmount: capLimit(u.totalInvestment) - 3 - (u.capEarned || 0), status: "delivered" })),
);
await UserModel.bulkWrite(
  near.map((u) => {
    const x = capLimit(u.totalInvestment) - 3 - (u.capEarned || 0);
    return { updateOne: { filter: { _id: u._id }, update: { $inc: { capEarned: x, rewardIncome: x, totalEarnings: x, incomeWallet: x } } } };
  }),
);
const buyers = await UserModel.find({ sponserId: { $in: near.map((u) => u._id) } }, "_id").limit(60).lean();
const call = (handler, req) =>
  new Promise((done) => {
    const res = { status: (c) => ({ json: (b) => done({ code: c, body: b }) }) };
    handler({ query: {}, params: {}, ...req }, res, (e) => done({ code: e?.statusCode || 500, error: e?.message, codeName: e?.codeName }));
  });
const raceStart = Date.now();
const [, , purchases] = await Promise.all([
  distributeDailyROI(roiDays[2]),
  checkAndDistributeTeamRewards(),
  Promise.all(buyers.map((b) => call(makeInvestmentByPackageWallet, { user: { _id: b._id }, body: { amount: 100 } }))),
]);
const failed = purchases.filter((p) => p.code !== 201);
results["overlap: ROI + rewards + 60 purchases"] = {
  ms: Date.now() - raceStart,
  purchasesOk: purchases.length - failed.length,
  purchasesFailed: failed.length,
  failReasons: [...new Set(failed.map((f) => f.error))].slice(0, 5),
};
console.log("overlap:", results["overlap: ROI + rewards + 60 purchases"]);

// ---------- 4. audit ----------
const audit = await time("audit", () => auditIncome({ maxIssues: 10 }));
results.audit = { ok: audit.ok, counts: audit.counts, sample: audit.issues.slice(0, 5), totals: audit.totals };
console.log("\n===== SUMMARY =====\n" + JSON.stringify(results, (k, v) => (k === "out" && typeof v === "object" && v?.length > 3 ? undefined : v), 2));
await mongoose.disconnect();
