import RankReward from "../models/rankreward.model.js";
import UserModel from "../models/user.model.js";
import { TEAM_REWARDS, matchingVolume, round } from "./planConfig.js";
import { loadNetwork } from "./network.js";
import { payCredits } from "./capping.js";
import { withJobLock } from "./jobLock.js";

// Team business rewards: each milestone once, on the 40:60 matching volume.
// Cash rewards (5% of the milestone) are credited through the 2× cap;
// tours are saved as "pending" for the admin to deliver.
// One run at a time (job lock); cash rewards are paid with their record in
// one transaction per chunk.
export const checkAndDistributeTeamRewards = () => withJobLock("team-rewards", runTeamRewards);

const runTeamRewards = async () => {
  const network = await loadNetwork();

  const history = await RankReward.find(
    { rankTitle: { $in: TEAM_REWARDS.map((r) => r.title) } },
    "userId rankTitle",
  ).lean();
  const achieved = new Set(history.map((h) => `${h.userId}:${h.rankTitle}`));

  const pending = [];
  for (const user of network.byId.values()) {
    if (!user.isVerified) continue;
    const { power, weak } = network.stats(user._id);
    const volume = matchingVolume(power, weak);

    for (const r of TEAM_REWARDS) {
      if (volume < r.business) break;
      if (achieved.has(`${user._id}:${r.title}`)) continue;
      pending.push({ user, r, power, weak, volume });
    }
  }
  if (!pending.length) return { awarded: 0 };

  const record = (p, paid) => {
    const isCash = p.r.percent > 0;
    return {
      userId: p.user._id,
      rankTitle: p.r.title,
      rewardName: p.r.reward,
      rewardAmount: isCash ? paid : 0,
      rewardWorth: isCash ? round((p.r.business * p.r.percent) / 100) : 0,
      status: isCash ? "delivered" : "pending",
      strongLegBusiness: p.power,
      otherLegsBusiness: p.weak,
      totalBusiness: p.volume,
      requiredTotalBusiness: p.r.business,
      achievedAt: new Date(),
    };
  };

  // Tours: record only (no money)
  const tours = pending.filter((p) => p.r.percent <= 0);
  if (tours.length) await RankReward.insertMany(tours.map((p) => record(p, 0)));

  // Cash: record (also when the cap cuts it to 0) + wallet together
  const cash = pending
    .filter((p) => p.r.percent > 0)
    .map((p) => ({
      p,
      userId: p.user._id,
      amount: round((p.r.business * p.r.percent) / 100),
      field: "rewardIncome",
    }));
  await payCredits(cash, {
    size: 500,
    writeHistory: (paidNow, session, all) =>
      RankReward.insertMany(
        all.map((c) => record(c.p, c.paid)),
        { session },
      ),
  });

  // Latest milestone as the member's current award (the rank comes from salary)
  const latest = new Map();
  for (const p of pending) latest.set(String(p.user._id), p.r.reward);
  await UserModel.bulkWrite(
    [...latest].map(([id, reward]) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { currentAward: reward } },
      },
    })),
  );

  return { awarded: pending.length };
};
