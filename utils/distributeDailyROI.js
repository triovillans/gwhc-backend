import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import RoiModel from "../models/roi.model.js";
import { DAILY_ROI_PERCENT, ROI_DAYS, round } from "./planConfig.js";
import { payCredits } from "./capping.js";
import { withJobLock } from "./jobLock.js";
import { istDayRange } from "./istDate.js";
import { distributeRoiLevelIncome } from "./roiLevelIncome.js";

const IST_OFFSET = 5.5 * 60 * 60 * 1000;
export const isRoiDay = (date = new Date()) =>
  ROI_DAYS.includes(new Date(date.getTime() + IST_OFFSET).getUTCDay());

// Daily ROI: 0.5% of every active package, Monday–Friday (IST) only.
// There is no per-package cap: the member's 2× total-income cap stops it,
// and then all running packages complete until the next Retopup.
// Safe to re-run on the same day: already-paid packages are skipped.
// Only one run at a time (job lock, across servers); each chunk of packages
// is paid in one transaction.
// After ROI, 50% of it is shared with the 10 uplines (ROI level income).
export const distributeDailyROI = async (now = new Date()) => {
  if (!isRoiDay(now)) return { roiCount: 0, roiTotal: 0, skipped: "weekend" };
  return withJobLock("daily-roi", async () => {
    const roi = await payDailyROI(now);
    const roiLevel = await distributeRoiLevelIncome(now);
    return { ...roi, roiLevel };
  });
};

const payDailyROI = async (now) => {
  const { start, end } = istDayRange(now);
  const investments = await Investment.find({ status: "active" }, "_id userId investmentAmount").lean();
  if (!investments.length) return { roiCount: 0, roiTotal: 0 };

  const paidToday = new Set(
    (
      await RoiModel.distinct("investmentId", { createdAt: { $gte: start, $lt: end } })
    ).map(String),
  );

  const credits = investments
    .filter((inv) => !paidToday.has(String(inv._id)))
    .map((inv) => ({
      userId: inv.userId,
      investment: inv,
      amount: round((inv.investmentAmount * DAILY_ROI_PERCENT) / 100),
      field: "totalRoi",
    }));
  if (!credits.length) return { roiCount: 0, roiTotal: 0 };

  // ROI record + wallet + package total in the same transaction: the record
  // is what makes a re-run skip a package
  const plan = await payCredits(credits, {
    writeHistory: async (paidNow, session) => {
      if (!paidNow.length) return;
      await RoiModel.insertMany(
        paidNow.map((c) => ({
          userId: c.userId,
          investmentId: c.investment._id,
          roiAmount: c.paid,
          roiPercent: DAILY_ROI_PERCENT,
          status: "credited",
          createdAt: now,
        })),
        { session },
      );
      await Investment.bulkWrite(
        paidNow.map((c) => ({
          updateOne: {
            filter: { _id: c.investment._id },
            update: { $inc: { totalRoiGiven: c.paid } },
          },
        })),
        { session },
      );
    },
  });
  const paid = plan.credits.filter((c) => c.paid > 0);

  if (paid.length) {
    const today = new Map();
    for (const c of paid) today.set(String(c.userId), round((today.get(String(c.userId)) || 0) + c.paid));
    await UserModel.bulkWrite(
      [...today].map(([id, roi]) => ({
        updateOne: { filter: { _id: id }, update: { $set: { dailyRoi: roi } } },
      })),
    );
  }

  const result = {
    roiCount: paid.length,
    roiTotal: round(paid.reduce((s, c) => s + c.paid, 0)),
    capped: plan.capped.length,
  };
  console.log("✅ Daily ROI done:", result);
  return result;
};
