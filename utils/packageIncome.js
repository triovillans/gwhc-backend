import ReferralBonus from "../models/referalbonus.model.js";
import LevelIncome from "../models/LevelIncome.model.js";
import UserModel from "../models/user.model.js";
import {
  DIRECT_INCOME_PERCENT,
  LEVEL_INCOME_PERCENTS,
  levelsUnlocked,
  round,
} from "./planConfig.js";
import { allocateCapped, applyCredits } from "./capping.js";

// Income paid once on every package purchase and every Retopup:
//  - direct: 10% to the sponsor
//  - level: 3/2/0.5×6/1/1% to 10 uplines; level N is paid only when that
//    upline has ceil(N/2) active directs (1 direct = 2 levels). No roll-up.
// Inactive uplines get nothing. Everything goes through the 3× cap.
// Runs inside the caller's transaction (pass `session`).
export const distributePackageIncome = async ({
  fromUserId,
  investmentId,
  amount,
  session = null,
}) => {
  const value = Number(amount);
  if (!fromUserId || !value || value <= 0) return { direct: [], level: [] };

  const fromUser = await UserModel.findById(fromUserId, "sponserId").session(session);

  const credits = [];
  const visited = new Set([String(fromUserId)]);
  let sponsorId = fromUser?.sponserId;

  for (const [i, percent] of LEVEL_INCOME_PERCENTS.entries()) {
    if (!sponsorId || visited.has(String(sponsorId))) break;
    visited.add(String(sponsorId));

    const sponsor = await UserModel.findById(sponsorId, "sponserId isVerified").session(session);
    if (!sponsor) break;
    const level = i + 1;

    if (sponsor.isVerified) {
      if (level === 1)
        credits.push({
          kind: "direct",
          userId: sponsor._id,
          level,
          percent: DIRECT_INCOME_PERCENT,
          amount: round((value * DIRECT_INCOME_PERCENT) / 100),
          field: "directReferalAmount",
        });

      const activeDirects = await UserModel.countDocuments({
        sponserId: sponsor._id,
        isVerified: true,
      }).session(session);

      if (level <= levelsUnlocked(activeDirects))
        credits.push({
          kind: "level",
          userId: sponsor._id,
          level,
          percent,
          amount: round((value * percent) / 100),
          field: "levelIncome",
        });
    }

    sponsorId = sponsor.sponserId;
  }

  const plan = await allocateCapped(credits, session);
  const paid = plan.credits.filter((c) => c.paid > 0);

  const direct = paid
    .filter((c) => c.kind === "direct")
    .map((c) => ({
      userId: c.userId,
      fromUser: fromUserId,
      investmentId,
      type: "direct",
      level: 1,
      planPrice: value,
      percent: c.percent,
      amount: c.paid,
      status: "paid",
    }));
  const level = paid
    .filter((c) => c.kind === "level")
    .map((c) => ({
      userId: c.userId,
      fromUserId,
      investmentId,
      type: "investment",
      level: c.level,
      percent: c.percent,
      amount: c.paid,
    }));

  if (direct.length) await ReferralBonus.insertMany(direct, { session });
  if (level.length) await LevelIncome.insertMany(level, { session });
  await applyCredits(plan, session);

  return { direct, level };
};
