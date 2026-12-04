import mongoose from "mongoose";
const matchingRewardSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },
    rankTitle: {
      type: String,
      required: true,
    },
    rewardAmount: {
      type: Number,
      required: true,
    },

    strongLegBusiness: {
      type: Number,
      default: 0,
    },
    otherLegsBusiness: {
      type: Number,
      default: 0,
    },
    totalBusiness: {
      type: Number,
      default: 0,
    },

    requiredStrongLeg: {
      type: Number,
      default: 0,
    },
    requiredOtherLegs: {
      type: Number,
      default: 0,
    },
    requiredTotalBusiness: {
      type: Number,
      default: 0,
    },
    // EliteWeb3 rank reward (delivered by admin)
    rewardName: { type: String, default: null },
    rewardWorth: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["pending", "delivered"],
      default: "pending",
    },
    achievedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);
const RankReward =
  mongoose.models.RankReward ||
  mongoose.model("RankReward", matchingRewardSchema);

export default RankReward;
