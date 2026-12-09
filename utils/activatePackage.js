// Package purchase / Retopup, shared by every way of buying a package.
//
// In one transaction (retried on write conflicts, so members of one team can
// buy at the same moment): wallet debit (only if the balance is there),
// package, member activation, direct income to the sponsor.
// After it: the uplines' business counters (display only: incomes are worked
// out from the packages themselves). They are kept out of the transaction
// because every purchase in a team writes the same uplines, which made
// parallel purchases fail with write conflicts.
import mongoose from "mongoose";
import UserModel from "../models/user.model.js";
import Investment from "../models/investment.model.js";
import UserInvestmentHistory from "../models/UserInvestmentHistory.model.js";
import { distributePackageIncome } from "./packageIncome.js";
import { withTxn } from "./txn.js";
import { CustomError } from "./customError.js";

// debit: { userId, field } wallet the package is paid from (null = paid on chain)
// history: extra fields for a UserInvestmentHistory record (buy for another member)
export const activatePackage = async ({ userId, amount, type, txResponse, debit = null, history = null, fundedBy = null }) => {
  const value = Number(amount);
  let debited = false;

  const investment = await withTxn(async (session) => {
    debited = false;
    if (debit) {
      const r = await UserModel.updateOne(
        { _id: debit.userId, [debit.field]: { $gte: value } },
        { $inc: { [debit.field]: -value } },
        { session },
      );
      if (!r.modifiedCount) throw new CustomError("Insufficient package wallet balance", 400);
      debited = !session; // without a transaction a failure below must refund
    }

    const [inv] = await Investment.create(
      [
        {
          userId,
          investmentAmount: value,
          txResponse,
          status: "active",
          type,
          ...(fundedBy && { fundedBy }),
        },
      ],
      { session },
    );

    const updated = await UserModel.updateOne(
      { _id: userId },
      {
        $push: { investments: inv._id },
        $inc: { totalInvestment: value },
        $set: { isVerified: true, status: true, activeItself: true },
      },
      { session },
    );
    if (!updated.matchedCount) throw new CustomError("User not found", 404);

    if (history)
      await UserInvestmentHistory.create([{ ...history, amount: value, investmentId: inv._id, txHash: txResponse }], {
        session,
      });

    await distributePackageIncome({ fromUserId: userId, investmentId: inv._id, amount: value, session });
    return inv;
  }).catch(async (err) => {
    if (debited) await UserModel.updateOne({ _id: debit.userId }, { $inc: { [debit.field]: value } });
    throw err;
  });

  await addUplineBusiness(userId, value).catch((err) =>
    console.error("⚠️ Upline business update failed:", err.message),
  );
  return investment;
};

const businessInc = (position, amount) => {
  const inc = { "business.totalBusiness": amount };
  if (position === "left") {
    inc["business.leftBusiness"] = amount;
    inc["business.monthlyLeft"] = amount;
  } else if (position === "right") {
    inc["business.rightBusiness"] = amount;
    inc["business.monthlyRight"] = amount;
  }
  return inc;
};

// Every upline in one $graphLookup, then one bulk write
export const addUplineBusiness = async (userId, amount) => {
  const [me] = await UserModel.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(String(userId)) } },
    {
      $graphLookup: {
        from: UserModel.collection.name,
        startWith: "$sponserId",
        connectFromField: "sponserId",
        connectToField: "_id",
        as: "up",
        depthField: "d",
      },
    },
    { $project: { position: 1, "up._id": 1, "up.position": 1, "up.d": 1 } },
  ]);
  if (!me?.up?.length) return;
  const ups = me.up.sort((a, b) => a.d - b.d);
  let childPosition = me.position;
  const ops = [];
  for (const u of ups) {
    if (String(u._id) === String(userId)) break; // sponsor loop
    ops.push({ updateOne: { filter: { _id: u._id }, update: { $inc: businessInc((childPosition || "").toLowerCase(), amount) } } });
    childPosition = u.position;
  }
  if (ops.length) await UserModel.bulkWrite(ops, { ordered: false });
};
