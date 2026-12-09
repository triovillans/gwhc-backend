// BEP-20 USDT withdrawal address + admin payment slip: run with npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import express from "express";
import mongoose from "mongoose";
import bcrypt from "bcrypt";

import UserModel from "../models/user.model.js";
import Withdrawal from "../models/withdrwal.model.js";
import { processWithdrawal, approveWithdrawal, uploadWithdrawalSlip } from "../controllers/withdrwal.controller.js";
import { getWithdrawalAddress, saveWithdrawalAddress, withdrawalHistory } from "../controllers/user.controller.js";
import { slipUpload, SLIP_DIR } from "../utils/slipUpload.js";
import { errorMiddleware } from "../middlewares/errorMiddleware.js";

const DB = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27017/clt_slip_test";
let n = 0;
const made = []; // slip files created by tests, removed at the end

before(async () => {
  await mongoose.connect(DB);
  assert.match(mongoose.connection.name, /test/, "refusing to run on a non-test DB");
});
beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await UserModel.syncIndexes();
});
after(async () => {
  for (const f of made) fs.rmSync(path.join(SLIP_DIR, f), { force: true });
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const ADDR = "0x000000000000000000000000000000000000dead";
const ADDR_CHECKSUM = "0x000000000000000000000000000000000000dEaD";
const OTHER = "0x1111111111111111111111111111111111111111";

const user = async (extra = {}) => {
  n++;
  return UserModel.create({
    referralCode: `X${n}`, username: `x${n}`, email: `x${n}@t.io`, isVerified: true, totalInvestment: 1000,
    mainWallet: 100, password: await bcrypt.hash("pw", 4), otp: "1234", otpExpiresAt: Date.now() + 60000,
    ...extra,
  });
};
const fresh = (u) => UserModel.findById(u._id).lean();
const call = (handler, req) =>
  new Promise((done, fail) => {
    let code = 200;
    const res = { status: (c) => ((code = c), res), json: (body) => done({ code, body }) };
    const r = handler({ query: {}, params: {}, body: {}, ...req }, res, (e) => (e ? fail(e) : null));
    if (r?.catch) r.catch(fail);
  });
// A slip file on disk, as multer would have saved it
const fakeSlip = (name = `${Date.now()}-${n++}-test.png`) => {
  fs.mkdirSync(SLIP_DIR, { recursive: true });
  fs.writeFileSync(path.join(SLIP_DIR, name), "png");
  made.push(name);
  return { filename: name };
};
const exists = (name) => fs.existsSync(path.join(SLIP_DIR, name));
const settle = () => new Promise((r) => setTimeout(r, 50)); // async file removal

// ---------- withdrawal address ----------
test("address: saved with login password only (no OTP), stored checksummed", async () => {
  const u = await user({ otp: null, otpExpiresAt: null });
  const save = (body) => call(saveWithdrawalAddress, { user: { _id: u._id }, body });

  await assert.rejects(save({ address: "0x123", loginPassword: "pw" }), /Invalid BEP-20/);
  await assert.rejects(save({ address: ADDR, loginPassword: "bad" }), /password/);
  await assert.rejects(save({ address: ADDR }), /required/);

  const r = await save({ address: ADDR, loginPassword: "pw" });
  assert.equal(r.body.data.address, ADDR_CHECKSUM);
  assert.equal((await fresh(u)).withdrawalAddress, ADDR_CHECKSUM);

  const got = await call(getWithdrawalAddress, { user: { _id: u._id } });
  assert.deepEqual([got.body.data.address, got.body.data.network, got.body.data.token], [ADDR_CHECKSUM, "BEP20", "USDT"]);

  // can be changed again
  await save({ address: OTHER, loginPassword: "pw" });
  assert.equal((await fresh(u)).withdrawalAddress, OTHER);
});

test("withdraw: needs a saved address and is paid only to it", async () => {
  const u = await user({ otp: null, otpExpiresAt: null }); // no OTP requested
  const withdraw = (body) =>
    call(processWithdrawal, { user: { _id: u._id }, body: { wallet: "main", amount: 30, loginPassword: "pw", ...body } });

  let r = await withdraw();
  assert.equal(r.code, 400);
  assert.match(r.body.message, /add your BEP-20 USDT withdrawal address/);

  await UserModel.updateOne({ _id: u._id }, { withdrawalAddress: ADDR_CHECKSUM });
  r = await withdraw({ userWalletAddress: OTHER });
  assert.equal(r.code, 400);
  assert.match(r.body.message, /only to your saved/);

  r = await withdraw({ loginPassword: "bad" });
  assert.equal(r.code, 401); // password still checked

  r = await withdraw(); // works without any OTP
  assert.equal(r.code, 200, r.body.message);
  assert.equal(r.body.withdrawal.userWalletAddress, ADDR_CHECKSUM);
  assert.equal((await fresh(u)).mainWallet, 70);
});

// ---------- payment slip ----------
const pendingWithdrawal = async (u) =>
  Withdrawal.create({ userId: u._id, amount: 50, userWalletAddress: ADDR_CHECKSUM, status: "processing" });

test("slip: approve with a slip, member sees it in their history", async () => {
  const u = await user();
  const w = await pendingWithdrawal(u);
  const file = fakeSlip();

  const r = await call(approveWithdrawal, { body: { withdrawalId: String(w._id), txHash: "0xabc" }, file });
  assert.equal(r.code, 200);
  assert.equal(r.body.withdrawal.slipUrl, `/uploads/slips/${file.filename}`);

  const history = await call(withdrawalHistory, { user: u._id });
  assert.equal(history.body.data[0].slipUrl, `/uploads/slips/${file.filename}`);
  assert.equal(history.body.data[0].status, "approved");
});

test("slip: approve without a slip still works (JSON)", async () => {
  const w = await pendingWithdrawal(await user());
  const r = await call(approveWithdrawal, { body: { withdrawalId: String(w._id) } });
  assert.equal(r.code, 200);
  assert.equal(r.body.withdrawal.slipUrl, null);
});

test("slip: file is removed when nothing is approved", async () => {
  const u = await user();
  const w = await pendingWithdrawal(u);
  await Withdrawal.updateOne({ _id: w._id }, { status: "approved" });
  const file = fakeSlip();
  const r = await call(approveWithdrawal, { body: { withdrawalId: String(w._id) }, file });
  assert.equal(r.code, 400);
  await settle();
  assert.equal(exists(file.filename), false);
});

test("slip: add / replace on an approved withdrawal only, old file removed", async () => {
  const w = await pendingWithdrawal(await user());

  const early = fakeSlip();
  let r = await call(uploadWithdrawalSlip, { params: { id: String(w._id) }, file: early });
  assert.equal(r.code, 400); // still processing
  await settle();
  assert.equal(exists(early.filename), false);

  await Withdrawal.updateOne({ _id: w._id }, { status: "approved" });
  const first = fakeSlip();
  r = await call(uploadWithdrawalSlip, { params: { id: String(w._id) }, file: first });
  assert.equal(r.code, 200);
  const second = fakeSlip();
  r = await call(uploadWithdrawalSlip, { params: { id: String(w._id) }, file: second });
  assert.equal(r.body.data.slipUrl, `/uploads/slips/${second.filename}`);
  await settle();
  assert.equal(exists(first.filename), false);
  assert.equal((await Withdrawal.findById(w._id).lean()).slipUrl, `/uploads/slips/${second.filename}`);

  r = await call(uploadWithdrawalSlip, { params: { id: String(w._id) } });
  assert.equal(r.code, 400); // no file
});

test("slip upload: images / PDF up to 5 MB accepted, other files refused", async () => {
  const app = express();
  app.post("/slip", slipUpload, (req, res) => {
    if (req.file) made.push(req.file.filename);
    res.json({ file: req.file?.filename ?? null });
  });
  app.use(errorMiddleware);
  const server = app.listen(0);
  const url = `http://127.0.0.1:${server.address().port}/slip`;
  const send = (blob, name) => {
    const form = new FormData();
    form.append("slip", blob, name);
    return fetch(url, { method: "POST", body: form });
  };
  try {
    let res = await send(new Blob(["png"], { type: "image/png" }), "slip.png");
    assert.equal(res.status, 200);
    assert.match((await res.json()).file, /\.png$/);

    res = await send(new Blob(["hi"], { type: "text/plain" }), "slip.txt");
    assert.equal(res.status, 400);
    assert.match((await res.json()).message, /JPG, PNG, WEBP or PDF/);

    res = await send(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/jpeg" }), "big.jpg");
    assert.equal(res.status, 400);
    assert.match((await res.json()).message, /5 MB/);
  } finally {
    server.close();
  }
});
