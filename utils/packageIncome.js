import ReferralBonus from "../models/referalbonus.model.js";
import UserModel from "../models/user.model.js";
import { DIRECT_INCOME_PERCENT, round } from "./planConfig.js";
import { allocateCapped, applyCredits } from "./capping.js";

// Income paid once on every package purchase and every Retopup:
//  - direct: 5% to the sponsor (only if the sponsor is active).
// There is no level income on packages: level income is paid on ROI
// (see roiLevelIncome.js). Goes through the 2× cap.
// Runs inside the caller's transaction (pass `session`).
export const distributePackageIncome = async ({
  fromUserId,
  investmentId,
  amount,
  session = null,
}) => {
  const value = Number(amount);
  if (!fromUserId || !value || value <= 0) return { direct: [] };

  const fromUser = await UserModel.findById(fromUserId, "sponserId").session(session);
  const sponsor = fromUser?.sponserId
    ? await UserModel.findById(fromUser.sponserId, "isVerified").session(session)
    : null;
  if (!sponsor?.isVerified || String(sponsor._id) === String(fromUserId)) return { direct: [] };

  const plan = await allocateCapped(
    [
      {
        userId: sponsor._id,
        percent: DIRECT_INCOME_PERCENT,
        amount: round((value * DIRECT_INCOME_PERCENT) / 100),
        field: "directReferalAmount",
      },
    ],
    session,
  );

  const direct = plan.credits
    .filter((c) => c.paid > 0)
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

  if (direct.length) await ReferralBonus.insertMany(direct, { session });
  await applyCredits(plan, session);

  return { direct };
};
