import RankReward from "../models/rankreward.model.js";
import UserModel from "../models/user.model.js";
import { TEAM_REWARDS, matchingVolume, round } from "./planConfig.js";
import { loadNetwork } from "./network.js";
import { allocateCapped, applyCredits } from "./capping.js";

// Team business rewards: each milestone once, on the 40:60 matching volume.
// Cash rewards (5% of the milestone) are credited through the 3× cap;
// tours are saved as "pending" for the admin to deliver.
export const checkAndDistributeTeamRewards = async () => {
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

  const cash = pending
    .filter((p) => p.r.percent > 0)
    .map((p) => ({
      p,
      userId: p.user._id,
      amount: round((p.r.business * p.r.percent) / 100),
      field: "rewardIncome",
    }));
  const plan = await allocateCapped(cash);
  const paidOf = new Map(plan.credits.map((c) => [c.p, c.paid]));

  await RankReward.insertMany(
    pending.map((p) => {
      const isCash = p.r.percent > 0;
      return {
        userId: p.user._id,
        rankTitle: p.r.title,
        rewardName: p.r.reward,
        rewardAmount: isCash ? paidOf.get(p) : 0,
        rewardWorth: isCash ? round((p.r.business * p.r.percent) / 100) : 0,
        status: isCash ? "delivered" : "pending",
        strongLegBusiness: p.power,
        otherLegsBusiness: p.weak,
        totalBusiness: p.volume,
        requiredTotalBusiness: p.r.business,
        achievedAt: new Date(),
      };
    }),
  );
  await applyCredits(plan);

  // Latest milestone as the member's current award
  const latest = new Map();
  for (const p of pending) latest.set(String(p.user._id), p.r.reward);
  await UserModel.bulkWrite(
    [...latest].map(([id, reward]) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { currentRank: reward, rankAchievedDate: new Date() } },
      },
    })),
  );

  return { awarded: pending.length };
};
