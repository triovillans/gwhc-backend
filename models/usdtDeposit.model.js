import mongoose from "mongoose";

// USDT (BEP20) paid to the company address and credited to the Package Wallet
const usdtDepositSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "UserModel", required: true, index: true },
    txHash: { type: String, required: true, unique: true },
    amount: { type: Number, required: true },
    fromAddress: { type: String, default: null },
    toAddress: { type: String, required: true },
    status: { type: String, enum: ["pending", "credited"], default: "pending" },
  },
  { timestamps: true },
);

const UsdtDeposit = mongoose.model("UsdtDeposit", usdtDepositSchema);
export default UsdtDeposit;
