// Panel endpoints (member dashboard, ledger, team, admin reads): run with npm test
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import Withdrawal from "../models/withdrwal.model.js";
import { distributePackageIncome } from "../utils/packageIncome.js";
import { distributeDailyROI } from "../utils/distributeDailyROI.js";
import { checkAndDistributeTeamRewards } from "../utils/teamRewards.js";
import * as P from "../controllers/panel.controller.js";

const DB = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27017/clt_panel_test";
let n = 0;

before(async () => {
  await mongoose.connect(DB);
  assert.match(mongoose.connection.name, /test/);
});
beforeEach(() => mongoose.connection.dropDatabase());
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const user = async (sponsor, pkg = 100) => {
  n++;
  return UserModel.create({
    referralCode: `P${n}`, username: `BTX${n}`, email: `p${n}@t.io`, name: `Member ${n}`,
    sponserId: sponsor?._id ?? null, isVerified: pkg > 0, totalInvestment: pkg,
  });
};
const buy = async (u, amount = 100) => {
  const inv = await Investment.create({ userId: u._id, investmentAmount: amount });
  await distributePackageIncome({ fromUserId: u._id, investmentId: inv._id, amount });
  return inv;
};
// Calls an express handler and returns the JSON body
const call = (handler, req = {}) =>
  new Promise((done, fail) =>
    handler({ query: {}, params: {}, ...req }, { status: () => ({ json: done }) }, fail),
  );

test("schedules: next ROI is 00:10 IST on a weekday, rewards at the next IST hour", () => {
  // Fri 2026-12-04 10:00 IST → Mon 2026-12-07 00:10 IST
  assert.equal(P.nextRoiAt(new Date("2026-12-04T04:30:00Z")).toISOString(), "2026-12-06T18:40:00.000Z");
  // Tue 00:05 IST → same day 00:10 IST
  assert.equal(P.nextRoiAt(new Date("2026-12-07T18:35:00Z")).toISOString(), "2026-12-07T18:40:00.000Z");
  // 10:20 IST → 11:00 IST
  assert.equal(P.nextRewardCheckAt(new Date("2026-12-04T04:50:00Z")).toISOString(), "2026-12-04T05:30:00.000Z");
});

test("dashboard: incomes, cap, levels, legs and reward states in one call", async () => {
  const me = await user(null);
  await Investment.create({ userId: me._id, investmentAmount: 100 });
  const a = await user(me, 0);
  const b = await user(me, 0);
  await UserModel.updateMany({ _id: { $in: [a._id, b._id] } }, { isVerified: true, totalInvestment: 400 });
  await buy(a, 400); // power leg
  await buy(b, 300);
  await buy(await user(b, 300), 300); // b leg = 600
  await checkAndDistributeTeamRewards(); // volume = min(600/.4, 300/.6)... recomputed below

  const { data } = await call(P.getDashboard, { user: { _id: me._id } });
  assert.equal(data.profile.username, me.username);
  assert.equal(data.package.active, 100);
  assert.equal(data.team.activeDirects, 2);
  assert.equal(data.levels.filter((l) => l.open).length, 4);
  assert.deepEqual(data.matching.legs.map((l) => [l.business, l.role]), [[600, "power"], [400, "weaker"]]);
  assert.equal(data.matching.volume, 666.6667);
  assert.equal(data.rewards[0].state, "in_progress");
  assert.equal(data.rewards[1].state, "locked");
  assert.equal(data.incomes.direct, 35); // 5% of 400 + 300
  assert.equal(data.cap.limit, 200); // 2 × $100
  assert.ok(data.schedule.nextRewardCheckAt);
  // Direct + level income sit in the Income Wallet, nothing in the ROI Wallet yet
  assert.equal(data.wallets.income.balance, data.incomes.direct + data.incomes.level);
  assert.equal(data.wallets.main.balance, 0);
  assert.deepEqual([data.withdrawal.main.label, data.withdrawal.main.period], ["ROI Wallet", "month"]);
  assert.deepEqual([data.withdrawal.income.label, data.withdrawal.income.period], ["Income Wallet", "week"]);
});

test("dashboard: qualified reward shows credit time, then credited after the check", async () => {
  const me = await user(null);
  await buy(await user(me, 400), 400); // power 400
  await buy(await user(me, 300), 300); // weaker 300 + 300 → volume 1000
  await buy(await user(me, 300), 300);
  let { data } = await call(P.getDashboard, { user: { _id: me._id } });
  assert.equal(data.rewards[0].state, "qualified");
  assert.ok(data.rewards[0].creditAt);

  await checkAndDistributeTeamRewards();
  ({ data } = await call(P.getDashboard, { user: { _id: me._id } }));
  assert.equal(data.rewards[0].state, "credited");
  assert.equal(data.rewards[0].paid, 50);
  assert.equal(data.incomes.reward, 50);
});

test("ledger: merges sources, labels re-topups, newest first", async () => {
  const me = await user(null);
  const d = await user(me);
  await buy(d, 100);
  await buy(d, 200); // re-topup
  await distributeDailyROI(new Date("2026-11-30T06:00:00Z"));
  await Withdrawal.create({ userId: me._id, amount: 10, userWalletAddress: "0x1" });

  const mine = (await call(P.getMyLedger, { user: { _id: me._id } })).data;
  assert.deepEqual([...new Set(mine.map((r) => r.type))].sort(), ["Direct Income", "ROI Level Income", "Withdrawal"]);
  assert.match(mine.find((r) => r.type === "Direct Income").ref, new RegExp(d.username));

  const theirs = (await call(P.getMyLedger, { user: { _id: d._id }, query: { types: "package,roi" } })).data;
  assert.deepEqual(theirs.filter((r) => r.key === "package").map((r) => r.type).sort(), ["Package", "Re-Topup"]);
  assert.equal(theirs.filter((r) => r.type === "Daily ROI").length, 2);
});

test("team: levels and flat members from one graph lookup", async () => {
  const me = await user(null);
  const a = await user(me);
  await user(me, 0);
  await user(a, 300);
  const { data } = await call(P.getMyTeam, { user: { _id: me._id } });
  assert.deepEqual(data.levels.map((l) => [l.level, l.members, l.active, l.business]), [[1, 2, 1, 100], [2, 1, 1, 300]]);
  assert.equal(data.members.length, 3);
  assert.equal(data.members.find((m) => m.level === 2).sponsorId, String(a._id));
});

test("admin: overview, members, matching, rewards, deliver", async () => {
  const me = await user(null);
  await buy(await user(me, 1000), 1000);
  await buy(await user(me, 1500), 1500);
  await UserModel.updateOne({ _id: me._id }, { capEarned: 200 }); // capped (2 × $100)
  await checkAndDistributeTeamRewards();

  const o = (await call(P.adminOverview)).data;
  assert.equal(o.users.total, 3);
  assert.equal(o.users.capped, 1);
  assert.equal(o.packages.total, 2500);
  assert.equal(o.recentPackages.length, 2);

  const m = (await call(P.adminMembers)).data;
  const root = m.find((x) => x.id === String(me._id));
  assert.deepEqual([root.directs, root.directVolume, root.status], [2, 2500, "Capped"]);

  const mt = (await call(P.adminMatching)).data;
  assert.equal(mt.members[0].volume, 1666.6667); // min(1500/.4, 1000/.6)

  const r = (await call(P.adminRewards)).data;
  const tour = r.achievers.find((x) => x.title === "TEAM_5K");
  assert.equal(tour, undefined); // 2500 volume: only $1K
  assert.equal(r.tiers[0].achievers, 1);
  assert.equal(r.achievers[0].amount, 0); // capped → lapsed
});
