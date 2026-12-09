import mongoose from "mongoose";

const roiSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },

    investmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Investment",
      required: true,
    },

    roiAmount: { type: Number, required: true },
    roiPercent: { type: Number, required: true },

    creditedDate: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ["credited", "pending", "failed"],
      default: "credited",
    },

    remarks: { type: String, default: null },
    transactionType: {
      type: String,
      enum: ["daily", "manual", "bonus"],
      default: "daily",
    },
  },
  { timestamps: true }
);

roiSchema.index({ userId: 1 });
// Daily ROI run: today's records (skip paid packages, ROI level income)
roiSchema.index({ createdAt: 1, investmentId: 1 });
roiSchema.index({ userId: 1, createdAt: -1 });

const RoiModel = mongoose.model("RoiModel", roiSchema);
export default RoiModel;
