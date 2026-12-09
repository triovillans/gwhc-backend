// Income engine tests (Nutritional Health Package): run with npm test
// Uses a throwaway local DB (dropped before every test), never the real one.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import RoiModel from "../models/roi.model.js";
import LevelIncome from "../models/LevelIncome.model.js";
import ReferralBonus from "../models/referalbonus.model.js";
import RankReward from "../models/rankreward.model.js";

import { levelsUnlocked, matchingVolume, isPackageAmount, isCapped } from "../utils/planConfig.js";
import { distributePackageIncome } from "../utils/packageIncome.js";
import { distributeDailyROI } from "../utils/distributeDailyROI.js";
import { distributeRoiLevelIncome } from "../utils/roiLevelIncome.js";
import { checkAndDistributeTeamRewards } from "../utils/teamRewards.js";
import { makeInvestment, makeInvestmentByPackageWallet, getPlanConfig } from "../controllers/user.controller.js";

const DB = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27017/clt_income_test";
let n = 0;

before(async () => {
  await mongoose.connect(DB);
  assert.match(mongoose.connection.name, /test/, "refusing to run on a non-test DB");
});
beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await Promise.all([UserModel].map((m) => m.syncIndexes()));
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// IST working days / weekend
const MON = new Date("2026-11-30T06:00:00Z");
const TUE = new Date("2026-12-01T06:00:00Z");
const WED = new Date("2026-12-02T06:00:00Z");
const SAT = new Date("2026-12-05T06:00:00Z");

// ---------- helpers ----------
// `pkg` = package already bought (cap room = 3 × pkg)
const user = async (sponsor, { active = true, pkg = active ? 100 : 0, capEarned = 0 } = {}) => {
  n++;
  return UserModel.create({
    referralCode: `R${n}`,
    username: `u${n}`,
    email: `u${n}@t.io`,
    sponserId: sponsor?._id ?? null,
    isVerified: active,
    totalInvestment: pkg,
    capEarned,
  });
};
const invest = (u, amount, extra = {}) =>
  Investment.create({ userId: u._id, investmentAmount: amount, ...extra });
const fresh = (u) => UserModel.findById(u._id).lean();
const chain = async (len) => {
  const users = [await user(null)];
  for (let i = 1; i < len; i++) users.push(await user(users[i - 1]));
  return users;
};
const buy = (u, amount = 100) =>
  distributePackageIncome({ fromUserId: u._id, investmentId: null, amount });

// ---------- 1. Plan rules ----------
test("rules: 1 direct = 2 levels, max 10", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(levelsUnlocked), [0, 2, 4, 6, 8, 10, 10]);
});

test("rules: matching volume 40 power : 60 weaker", () => {
  // power 5000 → 12,500; weaker 4500 → 7,500; lower one wins
  assert.equal(matchingVolume(5000, 4500), 7500);
  assert.equal(matchingVolume(400, 600), 1000);
  assert.equal(matchingVolume(10000, 0), 0);
});

test("rules: package is $100 or multiples", () => {
  assert.deepEqual([100, 200, 1000, 99, 150, 0].map(isPackageAmount), [true, true, true, false, false, false]);
});

// ---------- 2. Daily ROI ----------
test("ROI: 0.5% per working day, once per day", async () => {
  const a = await user(null);
  await invest(a, 100);
  assert.equal((await distributeDailyROI(MON)).roiTotal, 0.5);
  assert.equal((await distributeDailyROI(MON)).roiCount, 0); // same-day re-run
  assert.equal((await distributeDailyROI(TUE)).roiTotal, 0.5);

  const u = await fresh(a);
  assert.equal(u.totalRoi, 1);
  assert.equal(u.mainWallet, 1);
  assert.equal(u.capEarned, 1);
  assert.equal(await RoiModel.countDocuments(), 2);
});

test("ROI: nothing on Saturday / Sunday", async () => {
  const a = await user(null);
  await invest(a, 100);
  assert.equal((await distributeDailyROI(SAT)).skipped, "weekend");
  assert.equal(await RoiModel.countDocuments(), 0);
});

// ---------- 2b. ROI level income (50% of ROI over 10 levels) ----------
test("ROI level: 50% of ROI to 10 uplines, 4.5%×8 then 7% at levels 9 and 10", async () => {
  const users = await chain(11);
  for (const u of users.slice(0, 10)) for (let i = 0; i < 4; i++) await user(u); // 5 directs each
  const earner = users[10];
  await invest(earner, 1000); // ROI 5/day

  const res = await distributeDailyROI(MON);
  assert.equal(res.roiTotal, 5);
  assert.equal(res.roiLevel.total, 2.5); // 50% of 5

  const rows = await LevelIncome.find({ fromUserId: earner._id, type: "roi" }).sort({ level: 1 }).lean();
  assert.deepEqual(rows.map((r) => r.amount), [0.225, 0.225, 0.225, 0.225, 0.225, 0.225, 0.225, 0.225, 0.35, 0.35]);
  assert.deepEqual(rows.map((r) => String(r.userId)), users.slice(0, 10).reverse().map((u) => String(u._id)));

  const sponsor = await fresh(users[9]);
  assert.equal(sponsor.roiLevelIncome, 0.225);
  assert.equal(sponsor.levelIncome, 0); // package level income untouched
  assert.equal(sponsor.incomeWallet, 0.225); // ROI level → Income Wallet
  assert.equal(sponsor.mainWallet, 0);
  assert.equal(sponsor.capEarned, 0.225);
});

test("ROI level: once per day, every working day, nothing on weekend", async () => {
  const sponsor = await user(null);
  const earner = await user(sponsor);
  await invest(earner, 1000);
  await distributeDailyROI(MON);
  assert.equal((await distributeDailyROI(MON)).roiLevel.count, 0); // same-day re-run
  await distributeDailyROI(TUE);
  await distributeDailyROI(SAT);
  assert.equal((await fresh(sponsor)).roiLevelIncome, 0.45); // 2 × 4.5% of 5
});

test("ROI level: 1 direct opens 2 levels, inactive upline gets nothing", async () => {
  const [l3, l2, l1] = await chain(3); // each has 1 direct
  const inactive = await user(l1, { active: false }); // does not unlock l1's levels
  await user(l1); // l1: 1 active direct → 2 levels
  const earner = await user(inactive);
  await invest(earner, 1000);
  await distributeDailyROI(MON);
  assert.equal((await fresh(inactive)).roiLevelIncome, 0); // level 1, inactive
  assert.equal((await fresh(l1)).roiLevelIncome, 0.225); // level 2, 1 direct
  assert.equal((await fresh(l2)).roiLevelIncome, 0); // level 3 locked
  assert.equal((await fresh(l3)).roiLevelIncome, 0);
});

test("ROI level: stops at the upline's 2× cap", async () => {
  const sponsor = await user(null, { capEarned: 199.9 }); // cap = 200
  const earner = await user(sponsor);
  await invest(earner, 1000);
  await distributeDailyROI(MON);
  const s = await fresh(sponsor);
  assert.equal(s.roiLevelIncome, 0.1);
  assert.equal(s.capEarned, 200);
});

test("ROI level: catches up from today's ROI if an earlier run stopped", async () => {
  const sponsor = await user(null);
  const earner = await user(sponsor);
  await RoiModel.create({ userId: earner._id, investmentId: earner._id, roiAmount: 5, roiPercent: 0.5, status: "credited", createdAt: MON });
  assert.equal((await distributeRoiLevelIncome(MON)).total, 0.225);
  assert.equal((await distributeRoiLevelIncome(MON)).count, 0);
});

// ---------- 3. Direct income (no level income on packages) ----------
test("direct: sponsor gets 5%, no level income to anyone on a package", async () => {
  const [top, mid, sponsor] = await chain(3);
  for (const u of [top, mid, sponsor]) for (let i = 0; i < 4; i++) await user(u); // all levels open
  const buyer = await user(sponsor);
  await buy(buyer, 100);

  const s = await fresh(sponsor);
  assert.equal(s.directReferalAmount, 5);
  assert.equal(s.incomeWallet, 5); // direct → Income Wallet
  assert.equal(s.mainWallet, 0);
  assert.equal(s.levelIncome, 0);
  assert.equal((await fresh(mid)).incomeWallet, 0);
  assert.equal((await fresh(top)).incomeWallet, 0);
  assert.equal(await ReferralBonus.countDocuments(), 1);
  assert.equal(await LevelIncome.countDocuments(), 0);
});

test("direct: inactive sponsor gets nothing", async () => {
  const sponsor = await user(null, { active: false });
  await buy(await user(sponsor), 100);
  assert.equal((await fresh(sponsor)).incomeWallet || 0, 0);
  assert.equal(await ReferralBonus.countDocuments(), 0);
});

test("direct: paid on every retopup too, on its amount", async () => {
  const sponsor = await user(null);
  const buyer = await user(sponsor);
  await buy(buyer, 100);
  await buy(buyer, 200); // retopup
  assert.equal((await fresh(sponsor)).directReferalAmount, 15);
});

// ---------- 4. 2× cap & Retopup ----------
test("cap: ROI stops at 2× and the package completes", async () => {
  const a = await user(null, { capEarned: 199.8 }); // cap = 200
  const inv = await invest(a, 100);
  assert.equal((await distributeDailyROI(MON)).roiTotal, 0.2);
  assert.equal((await Investment.findById(inv._id)).status, "completed");
  assert.equal((await distributeDailyROI(TUE)).roiCount, 0);
  assert.ok(isCapped(await fresh(a)));
});

test("cap: all income counts; capped sponsor gets nothing, packages complete", async () => {
  const sponsor = await user(null, { capEarned: 198 }); // cap = 200
  const inv = await invest(sponsor, 100);
  const buyer = await user(sponsor);
  await buy(buyer, 100); // 5 direct, only 2 fits

  const s = await fresh(sponsor);
  assert.equal(s.incomeWallet, 2);
  assert.equal(s.capEarned, 200);
  assert.equal((await Investment.findById(inv._id)).status, "completed");

  await buy(await user(sponsor), 100);
  assert.equal((await fresh(sponsor)).incomeWallet, 2);
});

test("cap: Retopup reopens income and ROI runs on the new package only", async () => {
  const a = await user(null, { capEarned: 200 }); // cap = 200, reached
  await invest(a, 100, { status: "completed" });
  const buyer = await user(a);
  await buy(buyer);
  assert.equal((await fresh(a)).incomeWallet, 0); // capped

  // Retopup $100 → cap becomes 400
  await UserModel.updateOne({ _id: a._id }, { $inc: { totalInvestment: 100 } });
  const top = await invest(a, 100);
  assert.ok(!isCapped(await fresh(a)));

  await distributeDailyROI(WED);
  const roi = await RoiModel.find({ userId: a._id }).lean();
  assert.deepEqual(roi.map((r) => [String(r.investmentId), r.roiAmount]), [[String(top._id), 0.5]]);
  await buy(buyer);
  const after = await fresh(a);
  assert.deepEqual([after.mainWallet, after.incomeWallet], [0.5, 5]); // ROI | direct 5%
});

// ---------- 5. Team business rewards (40:60) ----------
// leader → A (power leg) + B, C (weaker legs)
const rewardTree = async (power, weakLegs, leaderOpts) => {
  const leader = await user(null, leaderOpts);
  await invest(await user(leader), power);
  for (const w of weakLegs) await invest(await user(leader), w);
  return leader;
};

test("rewards: $1K → 5% ($50) once, credited", async () => {
  const leader = await rewardTree(400, [300, 300]);
  assert.equal((await checkAndDistributeTeamRewards()).awarded, 1);
  assert.equal((await checkAndDistributeTeamRewards()).awarded, 0);
  const u = await fresh(leader);
  assert.equal(u.rewardIncome, 50);
  assert.equal(u.incomeWallet, 50);
  assert.equal(u.capEarned, 50);
});

test("rewards: power 5000 / weaker 4500 → volume 7500 = $1K + $3K cash + local tour", async () => {
  const leader = await rewardTree(5000, [2000, 1500, 1000]);
  await checkAndDistributeTeamRewards();
  const rows = await RankReward.find({ userId: leader._id }).sort({ requiredTotalBusiness: 1 }).lean();
  assert.deepEqual(
    rows.map((r) => [r.rankTitle, r.rewardAmount, r.status]),
    [["TEAM_1K", 50, "delivered"], ["TEAM_3K", 150, "delivered"], ["TEAM_5K", 0, "pending"]],
  );
  assert.equal((await fresh(leader)).rewardIncome, 200);
  assert.equal((await fresh(leader)).currentAward, "Local tour");
  assert.equal((await fresh(leader)).currentRank, "None"); // rank comes from salary only
});

test("rewards: power leg alone does not qualify (needs 60% from weaker legs)", async () => {
  await rewardTree(20000, [100]);
  assert.equal((await checkAndDistributeTeamRewards()).awarded, 0);
});

// ---------- 6. Terms & Conditions ----------
test("T&C: package must be $100 or multiples", async () => {
  for (const amount of [99, 150]) {
    const err = await new Promise((done) =>
      makeInvestmentByPackageWallet({ body: { amount }, user: { _id: "x" } }, {}, done),
    );
    assert.equal(err.statusCode, 400);
    assert.match(err.message, /\$100/);
  }
});

test("T&C: plan config exposes the rules", async () => {
  const body = await new Promise((done, fail) =>
    getPlanConfig({}, { status: () => ({ json: done }) }, fail),
  );
  const d = body.data;
  assert.equal(d.PACKAGE.price, 100);
  assert.equal(d.DIRECT_INCOME_PERCENT, 5);
  assert.equal(d.LEVEL_INCOME_PERCENTS, undefined);
  assert.equal(d.ROI_LEVEL_INCOME_PERCENTS.reduce((a, b) => a + b), 50);
  assert.equal(d.CAP_MULTIPLIER, 2);
  assert.deepEqual(d.MATCHING_RATIO, { power: 40, weak: 60 });
  assert.equal(d.WITHDRAWAL_FEE_PERCENT, 10);
  assert.equal(d.isCapped, undefined);
});

// S → A, B ; A → C (used by the plan status test below)
const levelTwoTree = async (bLeg) => {
  const s = await user(null);
  const a = await user(s);
  const b = await user(s);
  const c = await user(a);
  await invest(a, 5000);
  await invest(b, bLeg);
  await invest(c, 100);
  return { s, a, b, c };
};

// ---------- 7. USDT deposit verification (BSC) ----------
import { ethers } from "ethers";
import { verifyUsdtDeposit, USDT_BSC } from "../utils/bscDeposit.js";
import { loadNetwork, loadUserStats } from "../utils/network.js";

const DEPOSIT = "0x1111111111111111111111111111111111111111";
const PAYER = "0x2222222222222222222222222222222222222222";
const HASH = "0x" + "ab".repeat(32);
const topic = (a) => ethers.zeroPadValue(a, 32);
const transferLog = (to, usdt, token = USDT_BSC) => ({
  address: token,
  topics: [ethers.id("Transfer(address,address,uint256)"), topic(PAYER), topic(to)],
  data: ethers.toBeHex(ethers.parseUnits(String(usdt), 18), 32),
});
const fakeChain = (receipt) => ({
  getTransactionReceipt: async () =>
    receipt && { confirmations: async () => 5, status: 1, ...receipt },
});
const rejects = (p, status) => assert.rejects(p, (e) => e.statusCode === status);

test("deposit: reads the USDT amount from the chain", async () => {
  process.env.DEPOSIT_ADDRESS = DEPOSIT;
  const r = await verifyUsdtDeposit(HASH, fakeChain({ logs: [transferLog(DEPOSIT, 150.5)] }));
  assert.deepEqual(r, { amount: 150.5, from: ethers.getAddress(PAYER), to: ethers.getAddress(DEPOSIT) });
});

test("deposit: rejects fake / wrong / unconfirmed transactions", async () => {
  process.env.DEPOSIT_ADDRESS = DEPOSIT;
  await rejects(verifyUsdtDeposit("0x123", fakeChain({ logs: [] })), 400); // bad hash
  await rejects(verifyUsdtDeposit(HASH, fakeChain(null)), 404); // not on chain
  await rejects(verifyUsdtDeposit(HASH, fakeChain({ status: 0, logs: [] })), 400); // failed tx
  await rejects(verifyUsdtDeposit(HASH, fakeChain({ logs: [transferLog(PAYER, 100)] })), 400); // other receiver
  await rejects(
    verifyUsdtDeposit(HASH, fakeChain({ logs: [transferLog(DEPOSIT, 100, PAYER)] })), 400,
  ); // fake token
  await rejects(
    verifyUsdtDeposit(HASH, fakeChain({ confirmations: async () => 1, logs: [transferLog(DEPOSIT, 100)] })), 425,
  );
  delete process.env.DEPOSIT_ADDRESS;
  await rejects(verifyUsdtDeposit(HASH, fakeChain({ logs: [] })), 500); // not configured
});

test("deposit: same tx hash cannot be used twice", async () => {
  const a = await user(null);
  await invest(a, 100, { txResponse: HASH });
  const err = await new Promise((done) =>
    makeInvestment({ body: { txResponse: HASH.toUpperCase().replace("0X", "0x") }, user: { _id: a._id } }, {}, done),
  );
  assert.equal(err.statusCode, 409);
});

test("plan status: per-user stats match the full-network stats", async () => {
  const { s } = await levelTwoTree(5000);
  await user(s, { active: false });
  const expected = (await loadNetwork()).stats(s._id);
  assert.deepEqual(await loadUserStats(s._id), expected);
  assert.deepEqual(expected, { activeDirects: 2, team: 3, total: 10100, power: 5100, weak: 5000 });
});

// ---------- 8. QR deposit → Package Wallet ----------
import { creditUsdtDeposit } from "../utils/bscDeposit.js";
import Settings from "../models/settings.model.js";

const HASH2 = "0x" + "ef".repeat(32);

test("QR deposit: admin address is used, amount credited to Package Wallet", async () => {
  delete process.env.DEPOSIT_ADDRESS;
  await Settings.create({ depositAddress: DEPOSIT }); // set by admin
  const u = await user(null);
  const d = await creditUsdtDeposit(u._id, HASH2, fakeChain({ logs: [transferLog(DEPOSIT, 250)] }));
  assert.equal(d.amount, 250);
  assert.equal(d.status, "credited");
  assert.equal((await fresh(u)).packageWallet, 250);
});

test("QR deposit: no double credit, no reuse of investment tx, min $20", async () => {
  await Settings.create({ depositAddress: DEPOSIT });
  const u = await user(null);
  const chain = fakeChain({ logs: [transferLog(DEPOSIT, 100)] });
  await creditUsdtDeposit(u._id, HASH2, chain);
  await rejects(creditUsdtDeposit(u._id, HASH2, chain), 409); // same tx again
  await rejects(creditUsdtDeposit(u._id, HASH2.toUpperCase().replace("0X", "0x"), chain), 409);
  assert.equal((await fresh(u)).packageWallet, 100);

  await invest(u, 100, { txResponse: HASH });
  await rejects(creditUsdtDeposit(u._id, HASH, chain), 409); // already an investment

  const small = "0x" + "12".repeat(32);
  await rejects(creditUsdtDeposit(u._id, small, fakeChain({ logs: [transferLog(DEPOSIT, 19)] })), 400);
});
