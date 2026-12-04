import mongoose from "mongoose";

const packageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    priceUSD: { type: Number, required: true },
    monthlyRoiPercent: { type: Number, required: true },
    durationMonths: { type: Number, default: 12 },
    directReferralPercent: { type: Number, default: 10 },
    rankPoints: { type: Number, default: 0 },
    matchingBonusPerPairUSD: { type: Number, default: 5 },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
  },
  { timestamps: true }
);

export default mongoose.model("PackageModel", packageSchema);
