import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import { capLimit, round } from "./planConfig.js";

// 3× capping, in two steps so callers can save their history records between
// them (the history is what makes a re-run skip a payout).
//
// allocateCapped(credits): credits = [{ userId, amount, field }]. Reads the
// receivers and sets `paid` on each credit: what still fits under the cap,
// in order. Nothing is written.
export const allocateCapped = async (credits, session = null) => {
  const ids = [...new Set(credits.map((c) => String(c.userId)))];
  const users = await UserModel.find(
    { _id: { $in: ids } },
    "_id totalInvestment capEarned",
  )
    .session(session)
    .lean();
  const room = new Map(
    users.map((u) => [
      String(u._id),
      { earned: u.capEarned || 0, limit: capLimit(u.totalInvestment) },
    ]),
  );

  for (const c of credits) {
    const r = room.get(String(c.userId));
    const paid = r ? round(Math.max(0, Math.min(c.amount, r.limit - r.earned))) : 0;
    if (r) r.earned = round(r.earned + paid);
    c.paid = paid;
  }

  // Receivers who have now reached the cap
  const capped = [...room].filter(([, r]) => r.limit > 0 && r.earned >= r.limit).map(([id]) => id);
  return { credits, capped };
};

// applyCredits: writes the wallets and completes the running packages of
// capped receivers (ROI restarts only on a Retopup).
export const applyCredits = async ({ credits, capped }, session = null) => {
  const byUser = new Map();
  for (const c of credits) {
    if (!c.paid) continue;
    const id = String(c.userId);
    if (!byUser.has(id)) byUser.set(id, {});
    const inc = byUser.get(id);
    for (const key of ["mainWallet", "totalEarnings", "currentEarnings", "capEarned", c.field])
      inc[key] = round((inc[key] || 0) + c.paid);
  }

  if (byUser.size)
    await UserModel.bulkWrite(
      [...byUser].map(([id, inc]) => ({
        updateOne: { filter: { _id: id }, update: { $inc: inc } },
      })),
      { session },
    );

  if (capped.length)
    await Investment.updateMany(
      { userId: { $in: capped }, status: "active" },
      { $set: { status: "completed" } },
      { session },
    );
};
