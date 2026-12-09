import UserModel from "../models/user.model.js";
import RoiModel from "../models/roi.model.js";
import LevelIncome from "../models/LevelIncome.model.js";
import { ROI_LEVEL_INCOME_PERCENTS, levelsUnlocked, round } from "./planConfig.js";
import { payCredits } from "./capping.js";
import { istDayRange } from "./istDate.js";

// ROI level income (ROI on ROI): 50% of the ROI each member actually got
// today goes to their 10 uplines (4.5% × 8, 7% at levels 9 and 10).
// Level N is paid only when that upline is active and has ceil(N/2) active
// directs (same rule as level income). No roll-up. Everything goes through
// the 2× cap.
//
// Works from today's ROI records, so it is safe to re-run on the same day
// (members already distributed today are skipped) and it also catches up
// if an earlier run stopped after crediting ROI.
export const distributeRoiLevelIncome = async (now = new Date()) => {
  const { start, end } = istDayRange(now);
  const today = { createdAt: { $gte: start, $lt: end } };

  const [roiByUser, done] = await Promise.all([
    RoiModel.aggregate([
      { $match: { ...today, status: "credited" } },
      { $group: { _id: "$userId", roi: { $sum: "$roiAmount" } } },
    ]),
    LevelIncome.distinct("fromUserId", { ...today, type: "roi" }),
  ]);
  const doneSet = new Set(done.map(String));
  const sources = roiByUser.filter((r) => r.roi > 0 && !doneSet.has(String(r._id)));
  if (!sources.length) return { count: 0, total: 0 };

  // Whole sponsor tree in one query (no query per upline), with the
  // number of active directs of every member
  const users = new Map();
  const directs = new Map();
  for (const u of await UserModel.find({}, "_id sponserId isVerified").lean()) {
    users.set(String(u._id), u);
    if (u.isVerified && u.sponserId) directs.set(String(u.sponserId), (directs.get(String(u.sponserId)) || 0) + 1);
  }
  const getUser = (id) => users.get(String(id));
  const activeDirects = (id) => directs.get(String(id)) || 0;

  const credits = [];
  for (const { _id: fromUserId, roi } of sources) {
    const visited = new Set([String(fromUserId)]);
    let sponsorId = getUser(fromUserId)?.sponserId;

    for (const [i, percent] of ROI_LEVEL_INCOME_PERCENTS.entries()) {
      if (!sponsorId || visited.has(String(sponsorId))) break;
      visited.add(String(sponsorId));
      const sponsor = getUser(sponsorId);
      if (!sponsor) break;
      const level = i + 1;

      if (sponsor.isVerified && level <= levelsUnlocked(activeDirects(sponsor._id)))
        credits.push({
          userId: sponsor._id,
          fromUserId,
          roi: round(roi),
          level,
          percent,
          amount: round((roi * percent) / 100),
          field: "roiLevelIncome",
        });

      sponsorId = sponsor.sponserId;
    }
  }
  if (!credits.length) return { count: 0, total: 0 };

  // History + wallets per chunk in one transaction. All levels of one ROI
  // earner stay in the same chunk: the history is what makes a re-run skip
  // that earner, so it is never half paid.
  const plan = await payCredits(credits, {
    groupKey: (c) => String(c.fromUserId),
    writeHistory: async (paidNow, session) => {
      if (!paidNow.length) return;
      await LevelIncome.insertMany(
        paidNow.map((c) => ({
          userId: c.userId,
          fromUserId: c.fromUserId,
          type: "roi",
          level: c.level,
          percent: c.percent,
          amount: c.paid,
          createdAt: now,
        })),
        { session },
      );
    },
  });
  const paid = plan.credits.filter((c) => c.paid > 0);

  const result = {
    count: paid.length,
    total: round(paid.reduce((s, c) => s + c.paid, 0)),
    capped: plan.capped.length,
  };
  console.log("✅ ROI level income done:", result);
  return result;
};
