import mongoose from "mongoose";

const userInvestmentHistorySchema = new mongoose.Schema(
  {
    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
      index: true,
    },
    toUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
      index: true,
    },

    toUsername: {
      type: String,
      required: true,
    },

    amount: {
      type: Number,
      required: true,
    },
    type: {
      type: String,
      enum: ["investment", "serviceInvestment"],
    },

    walletType: {
      type: String,
      enum: ["mainWallet", "packageWallet"],
      required: true,
    },

    investmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Investment",
    },

    txHash: {
      type: String,
    },

    status: {
      type: String,
      enum: ["success", "failed", "reverted"],
      default: "success",
    },

    remarks: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

userInvestmentHistorySchema.index({ fromUser: 1, createdAt: -1 });
userInvestmentHistorySchema.index({ toUser: 1 });

const UserInvestmentHistory = mongoose.model(
  "UserInvestmentHistory",
  userInvestmentHistorySchema,
);

export default UserInvestmentHistory;
