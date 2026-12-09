// Two wallets: ROI Wallet (ROI only, monthly withdrawal) and Income Wallet
// (all other income, weekly withdrawal on Sat / Sun). Run with npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

import UserModel from "../models/user.model.js";
import Withdrawal from "../models/withdrwal.model.js";
import { WALLETS, walletByName, walletFieldFor } from "../utils/planConfig.js";
import { withdrawalStatus, periodStart } from "../utils/withdrawalDays.js";
import { processWithdrawal, rejectWithdrawal } from "../controllers/withdrwal.controller.js";
import { swapMainToPackage } from "../controllers/user.controller.js";

const DB = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27017/clt_wallet_test";
let n = 0;

before(async () => {
  await mongoose.connect(DB);
  assert.match(mongoose.connection.name, /test/, "refusing to run on a non-test DB");
});
beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await UserModel.syncIndexes();
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// IST: Wed 2026-12-09, Sat 2026-12-12, Sun 2026-12-13, Mon 2026-12-14
const WED = new Date("2026-12-09T06:00:00Z");
const SAT = new Date("2026-12-12T06:00:00Z");
const SUN = new Date("2026-12-13T06:00:00Z");
const NEXT_MON = new Date("2026-12-14T06:00:00Z");

const ADDRESS = "0x000000000000000000000000000000000000dEaD";
const user = async (extra = {}) => {
  n++;
  return UserModel.create({
    referralCode: `W${n}`, username: `w${n}`, email: `w${n}@t.io`,
    isVerified: true, totalInvestment: 1000,
    password: await bcrypt.hash("pw", 4), otp: "1234", otpExpiresAt: Date.now() + 60000,
    withdrawalAddress: ADDRESS, // saved BEP-20 USDT payout address
    ...extra,
  });
};
const fresh = (u) => UserModel.findById(u._id).lean();
// Calls an express handler (plain or asyncHandler) and returns { code, body }
const call = (handler, req) =>
  new Promise((done, fail) => {
    let code = 200;
    const res = { status: (c) => ((code = c), res), json: (body) => done({ code, body }) };
    const r = handler({ query: {}, params: {}, ...req }, res, fail);
    if (r?.catch) r.catch(fail);
  });
const withdraw = (u, body) =>
  call(processWithdrawal, {
    user: { _id: u._id },
    body: { loginPassword: "pw", otp: "1234", ...body },
  });
const newOtp = (u) => UserModel.updateOne({ _id: u._id }, { otp: "1234", otpExpiresAt: Date.now() + 60000 });

// ---------- rules ----------
test("wallets: ROI goes to the ROI Wallet, every other income to the Income Wallet", () => {
  assert.equal(walletFieldFor("totalRoi"), "mainWallet");
  for (const f of ["directReferalAmount", "levelIncome", "roiLevelIncome", "rewardIncome", "salaryIncome"])
    assert.equal(walletFieldFor(f), "incomeWallet");
  assert.equal(walletByName("roi"), WALLETS.main);
  assert.equal(walletByName("incomeWallet"), WALLETS.income);
  assert.equal(walletByName("x"), null);
});

test("windows: ROI Wallet once a month (any day), Income Wallet once a week on Sat / Sun", () => {
  // ROI Wallet: open on a Wednesday, closed for the month after a withdrawal
  assert.equal(withdrawalStatus("main", {}, WED).open, true);
  const roiDone = withdrawalStatus("main", { lastRoiWithdrawalDate: new Date("2026-12-02T06:00:00Z") }, WED);
  assert.equal(roiDone.open, false);
  assert.equal(roiDone.nextOpenAt.toISOString(), "2026-12-31T18:30:00.000Z"); // 1 Jan 00:00 IST
  // previous month's withdrawal does not count
  assert.equal(withdrawalStatus("main", { lastRoiWithdrawalDate: new Date("2026-11-30T06:00:00Z") }, WED).open, true);

  // Income Wallet: closed midweek, next window Saturday
  const mid = withdrawalStatus("income", {}, WED);
  assert.equal(mid.open, false);
  assert.equal(mid.nextOpenAt.toISOString(), "2026-12-11T18:30:00.000Z"); // Sat 00:00 IST
  assert.equal(withdrawalStatus("income", {}, SAT).open, true);
  // withdrew on Saturday → Sunday closed, next Saturday
  const sunday = withdrawalStatus("income", { lastIncomeWithdrawalDate: SAT }, SUN);
  assert.equal(sunday.open, false);
  assert.equal(sunday.nextOpenAt.toISOString(), "2026-12-18T18:30:00.000Z");
  // new week (Monday start): last weekend's withdrawal no longer counts
  assert.equal(periodStart("week", NEXT_MON).toISOString(), "2026-12-13T18:30:00.000Z");
});

// ---------- withdrawals ----------
test("withdraw: ROI Wallet once a month, refund + limit reset on reject", async () => {
  const u = await user({ mainWallet: 100, incomeWallet: 100 });

  let r = await withdraw(u, { wallet: "main", amount: 40 });
  assert.equal(r.code, 200, r.body.message);
  assert.equal(r.body.withdrawal.wallet, "main");
  let f = await fresh(u);
  assert.deepEqual([f.mainWallet, f.incomeWallet], [60, 100]);

  await newOtp(u);
  r = await withdraw(u, { wallet: "main", amount: 20 });
  assert.equal(r.code, 400);
  assert.match(r.body.message, /once|1 withdrawal/i);

  const w = await Withdrawal.findOne({ userId: u._id }).lean();
  await call(rejectWithdrawal, { body: { withdrawalId: w._id } });
  f = await fresh(u);
  assert.equal(f.mainWallet, 100); // refunded to the ROI Wallet
  assert.equal(f.lastRoiWithdrawalDate, null);

  await newOtp(u);
  r = await withdraw(u, { wallet: "main", amount: 20 });
  assert.equal(r.code, 200, r.body.message);
});

test("withdraw: Income Wallet follows its weekend window and its own balance", async () => {
  const u = await user({ mainWallet: 100, incomeWallet: 30 });
  const open = withdrawalStatus("income", {}, new Date()).open;

  let r = await withdraw(u, { wallet: "income", amount: 25 });
  if (!open) {
    assert.equal(r.code, 400);
    assert.match(r.body.message, /Saturday and Sunday/);
    return;
  }
  assert.equal(r.code, 200, r.body.message);
  assert.deepEqual([(await fresh(u)).incomeWallet, (await fresh(u)).mainWallet], [5, 100]);
  await newOtp(u);
  r = await withdraw(u, { wallet: "income", amount: 20 });
  assert.equal(r.code, 400); // once a week
});

test("withdraw: minimum is $10", async () => {
  const u = await user({ mainWallet: 100 });
  let r = await withdraw(u, { wallet: "main", amount: 9 });
  assert.equal(r.code, 400);
  assert.match(r.body.message, /Minimum withdrawal is \$10/);
  await newOtp(u);
  r = await withdraw(u, { wallet: "main", amount: 10 });
  assert.equal(r.code, 200, r.body.message);
  assert.equal((await fresh(u)).mainWallet, 90);
});

test("withdraw: insufficient balance and unknown wallet are refused", async () => {
  const u = await user({ mainWallet: 10, incomeWallet: 500 });
  let r = await withdraw(u, { wallet: "main", amount: 50 });
  assert.equal(r.code, 400);
  assert.match(r.body.message, /Insufficient balance in ROI Wallet/);
  r = await withdraw(u, { wallet: "bonus", amount: 50 });
  assert.equal(r.code, 400);
  assert.equal((await fresh(u)).mainWallet, 10);
});

test("swap: Income Wallet or ROI Wallet to Package Wallet", async () => {
  const u = await user({ mainWallet: 50, incomeWallet: 80 });
  let r = await call(swapMainToPackage, { user: { _id: u._id }, body: { amount: 30, from: "income" } });
  assert.equal(r.code, 200);
  r = await call(swapMainToPackage, { user: { _id: u._id }, body: { amount: 20 } });
  assert.equal(r.code, 200);
  const f = await fresh(u);
  assert.deepEqual([f.mainWallet, f.incomeWallet, f.packageWallet], [30, 50, 50]);
  await assert.rejects(call(swapMainToPackage, { user: { _id: u._id }, body: { amount: 999, from: "income" } }), /Insufficient/);
});
