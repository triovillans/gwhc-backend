import mongoose from "mongoose";

const referralBonusSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
      index: true,
    },

    fromUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
      index: true,
    },

    investmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Investment",
      default: null,
      index: true,
    },

    type: {
      type: String,
      enum: ["direct", "level"],
      default: "direct",
      index: true,
    },

    level: { type: Number, default: null },

    planName: { type: String, default: null },
    planPrice: { type: Number, default: 0 },

    percent: { type: Number, default: 0 },

    amount: { type: Number, required: true },

    status: {
      type: String,
      enum: ["pending", "approved", "paid"],
      default: "approved",
      index: true,
    },
  },
  { timestamps: true }
);

// ✅ Indexes for faster queries & reports
referralBonusSchema.index({ userId: 1, type: 1 });
referralBonusSchema.index({ userId: 1, status: 1 });
referralBonusSchema.index({ fromUser: 1, type: 1 });
referralBonusSchema.index({ planName: 1 });
referralBonusSchema.index({ createdAt: -1 });
referralBonusSchema.index({ userId: 1, level: 1 });

const ReferralBonus = mongoose.model("ReferralBonus", referralBonusSchema);
export default ReferralBonus;
