import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import { CAP_MULTIPLIER, capLimit, round, walletFieldFor } from "./planConfig.js";
import { withTxn, chunked } from "./txn.js";

// 2× capping.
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

// applyCredits: writes the wallets (ROI → ROI Wallet, everything else →
// Income Wallet) and completes the running packages of capped receivers
// (ROI restarts only on a Retopup).
//
// The cap is enforced again inside the update itself: if the member's room
// under the cap is smaller than this credit (another write got there first),
// every field is scaled down to fit. So capEarned can never pass the cap,
// whatever runs at the same time.
export const applyCredits = async ({ credits, capped }, session = null) => {
  const byUser = new Map();
  for (const c of credits) {
    if (!c.paid) continue;
    const id = String(c.userId);
    if (!byUser.has(id)) byUser.set(id, {});
    const inc = byUser.get(id);
    for (const key of [walletFieldFor(c.field), "totalEarnings", "currentEarnings", "capEarned", c.field])
      inc[key] = round((inc[key] || 0) + c.paid);
  }

  if (byUser.size)
    await UserModel.bulkWrite(
      [...byUser].map(([id, inc]) => ({
        updateOne: { filter: { _id: id }, update: cappedIncPipeline(inc) },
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

// $inc every field of `inc`, scaled by min(1, room / inc.capEarned)
const cappedIncPipeline = (inc) => {
  const total = inc.capEarned;
  return [
    {
      $set: {
        __ratio: {
          $let: {
            vars: {
              room: {
                $max: [
                  0,
                  {
                    $subtract: [
                      { $multiply: [CAP_MULTIPLIER, { $ifNull: ["$totalInvestment", 0] }] },
                      { $ifNull: ["$capEarned", 0] },
                    ],
                  },
                ],
              },
            },
            in: { $cond: [{ $gte: ["$$room", total - 0.0001] }, 1, { $divide: ["$$room", total] }] },
          },
        },
      },
    },
    {
      $set: Object.fromEntries(
        Object.entries(inc).map(([k, v]) => [
          k,
          { $round: [{ $add: [{ $ifNull: [`$${k}`, 0] }, { $multiply: [v, "$__ratio"] }] }, 4] },
        ]),
      ),
    },
    { $unset: "__ratio" },
  ];
};

// payCredits: allocate + history + wallets in chunks, each chunk in one
// transaction (retried on write conflicts). A crash never leaves a payout
// recorded without its money (or money without its record).
//   writeHistory(paidCredits, session, chunkCredits): saves the records of
//   the chunk (chunkCredits also has the ones the cap cut to 0)
//   groupKey: keeps credits with the same key in one chunk
export const payCredits = async (credits, { writeHistory = async () => {}, size = 1000, groupKey = null } = {}) => {
  const capped = new Set();
  for (const chunk of chunked(credits, size, groupKey)) {
    await withTxn(async (session) => {
      const plan = await allocateCapped(chunk, session);
      await writeHistory(
        plan.credits.filter((c) => c.paid > 0),
        session,
        plan.credits,
      );
      await applyCredits(plan, session);
      plan.capped.forEach((id) => capped.add(id));
    });
  }
  return { credits, capped: [...capped] };
};
