import mongoose from "mongoose";

const investmentSchema = new mongoose.Schema(
  {
    // 🔹 User reference (for finding all investments of a user)
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },

    // 🔹 Plan info
    // planName: { type: String, required: true },

    // 🔹 Amount invested
    investmentAmount: { type: Number, required: true },

    // 🔹 Blockchain transaction hash / response (must be unique)
    txResponse: { type: String, unique: true, sparse: true },

    // 🔹 Investment metadata
    // investmentDate: { type: Date, default: Date.now },
    // roiPercent: { type: Number, default: 0 },
    // directReferralPercent: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["active", "completed", "cancelled"],
      default: "active",
    },
    type: {
      type: String,
      enum: ["usdt", "packageWallet"],
      default: "usdt",
    },
    totalEarngings: { type: Number, default: 0 },
    // ROI credited so far (Growth Plan cap = percent × days)
    totalRoiGiven: { type: Number },
  },
  { timestamps: true }
);

investmentSchema.index({ userId: 1, status: 1 });
investmentSchema.index({ status: 1 }); // daily ROI: all active packages
investmentSchema.index({ investmentAmount: -1 });
investmentSchema.index({ investmentDate: -1 });

const Investment = mongoose.model("Investment", investmentSchema);
export default Investment;
