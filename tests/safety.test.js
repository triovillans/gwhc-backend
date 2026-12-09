// Safety under load: job lock, cap never passed, atomic wallet debit,
// no double ROI when a job runs twice at once, ledger audit. npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import RoiModel from "../models/roi.model.js";
import { withJobLock, JobLock } from "../utils/jobLock.js";
import { applyCredits } from "../utils/capping.js";
import { distributeDailyROI } from "../utils/distributeDailyROI.js";
import { makeInvestmentByPackageWallet } from "../controllers/user.controller.js";
import { auditIncome } from "../utils/incomeAudit.js";

const DB = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27017/clt_safety_test";
let n = 0;

before(async () => {
  await mongoose.connect(DB);
  assert.match(mongoose.connection.name, /test/, "refusing to run on a non-test DB");
});
beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await Promise.all([UserModel, Investment, RoiModel].map((m) => m.syncIndexes()));
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const MON = new Date("2026-11-30T06:00:00Z");
const user = (extra = {}) => {
  n++;
  return UserModel.create({ referralCode: `Z${n}`, username: `z${n}`, email: `z${n}@t.io`, isVerified: true, ...extra });
};
const fresh = (u) => UserModel.findById(u._id).lean();
const call = (handler, req) =>
  new Promise((done) => {
    const res = { status: (c) => ({ json: (b) => done({ code: c, body: b }) }) };
    handler({ query: {}, params: {}, ...req }, res, (e) => done({ code: e?.statusCode || 500, error: e?.message }));
  });

test("job lock: a second run at the same time is skipped, the next one runs", async () => {
  let release;
  const first = withJobLock("t", () => new Promise((r) => (release = r)));
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(await withJobLock("t", async () => "ran"), { skipped: "locked" });
  release("done");
  assert.equal(await first, "done");
  assert.equal(await withJobLock("t", async () => "ran"), "ran");
});

test("job lock: an expired lock (dead server) is taken over", async () => {
  await JobLock.create({ _id: "t2", owner: "dead", lockedUntil: new Date(Date.now() - 1000) });
  assert.equal(await withJobLock("t2", async () => "ran"), "ran");
});

test("cap: a stale credit is cut inside the update, capEarned never passes the cap", async () => {
  // cap 2 × 100 = 200, already 190; a credit worked out earlier says 50
  const u = await user({ totalInvestment: 100, capEarned: 190, totalEarnings: 190, directReferalAmount: 190 });
  await applyCredits({ credits: [{ userId: u._id, paid: 50, field: "directReferalAmount" }], capped: [] });
  const f = await fresh(u);
  assert.deepEqual([f.capEarned, f.incomeWallet, f.directReferalAmount, f.totalEarnings], [200, 10, 200, 200]);

  // fully capped: nothing more
  await applyCredits({ credits: [{ userId: u._id, paid: 5, field: "totalRoi" }], capped: [] });
  assert.deepEqual([(await fresh(u)).capEarned, (await fresh(u)).mainWallet], [200, 0]);
});

test("purchase: parallel buys never overdraw the Package Wallet", async () => {
  const u = await user({ packageWallet: 250 });
  const results = await Promise.all(
    [1, 2, 3].map(() => call(makeInvestmentByPackageWallet, { user: { _id: u._id }, body: { amount: 100 } })),
  );
  assert.equal(results.filter((r) => r.code === 201).length, 2);
  assert.equal(results.filter((r) => r.code === 400).length, 1);
  const f = await fresh(u);
  assert.deepEqual([f.packageWallet, f.totalInvestment], [50, 200]);
  assert.equal(await Investment.countDocuments({ userId: u._id }), 2);
});

test("purchase: sponsor gets 5% direct income, ledgers stay in step", async () => {
  const sponsor = await user({ totalInvestment: 100 });
  await Investment.create({ userId: sponsor._id, investmentAmount: 100 });
  const buyers = await Promise.all([1, 2, 3, 4].map(() => user({ sponserId: sponsor._id, packageWallet: 100, isVerified: false })));
  const results = await Promise.all(
    buyers.map((b) => call(makeInvestmentByPackageWallet, { user: { _id: b._id }, body: { amount: 100 } })),
  );
  assert.ok(results.every((r) => r.code === 201), JSON.stringify(results.map((r) => r.error)));
  assert.equal((await fresh(sponsor)).directReferalAmount, 20);
  assert.equal((await auditIncome()).ok, true);
});

test("ROI: two runs at the same time pay every package once", async () => {
  for (let i = 0; i < 20; i++) {
    const u = await user({ totalInvestment: 1000 });
    await Investment.create({ userId: u._id, investmentAmount: 1000 });
  }
  const [a, b] = await Promise.all([distributeDailyROI(MON), distributeDailyROI(MON)]);
  assert.ok(a.skipped === "locked" || b.skipped === "locked");
  assert.equal(await RoiModel.countDocuments(), 20);
  assert.equal((await auditIncome()).ok, true);
});
