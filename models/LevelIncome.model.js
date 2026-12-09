import mongoose from "mongoose";

const levelIncomeSchema = new mongoose.Schema(
  {
    // 🔹 Jis user ko income mil rahi hai
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },

    // 🔹 Jis user ke action se ye income generate hui (downline user)
    fromUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },

    // 🔹 Related investment (jis se income generate hui)
    investmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Investment",
      default: null,
    },
    type: {
      type: String,
      enum: ["investment", "service", "roi"], // roi = ROI level income
      default: "investment",
      index: true,
    },

    // 🔹 Income Details
    amount: { type: Number, required: true },
    dayCount: { type: Number, default: 0 },
    level: { type: Number, required: true },
    percent: { type: Number, default: 0 },

    // 🔹 Created date
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// ✅ Indexes for performance optimization
levelIncomeSchema.index({ userId: 1 });
levelIncomeSchema.index({ fromUserId: 1 });
levelIncomeSchema.index({ investmentId: 1 });
levelIncomeSchema.index({ userId: 1, level: 1 });
levelIncomeSchema.index({ createdAt: -1 });

levelIncomeSchema.index({ userId: 1, dayCount: 1 });

const LevelIncome = mongoose.model("LevelIncome", levelIncomeSchema);
export default LevelIncome;
