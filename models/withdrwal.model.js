import mongoose from "mongoose";

const withdrawalSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },

    userWalletAddress: {
      type: String,
      required: true,
      trim: true,
    },

    // 🔹 Blockchain Network
    networkType: {
      type: String,
      enum: ["BEP20", "TRC20", "ERC20", "POLYGON"],
      default: "BEP20",
    },

    // 🔹 Wallet paid from: "main" = ROI Wallet, "income" = Income Wallet
    wallet: {
      type: String,
      enum: ["main", "income"],
      default: "main",
    },

    // 🔹 Requested Amount (Before deduction)
    amount: {
      type: Number,
      required: true,
    },

    // 🔹 Fee / Admin Charge
    feePercent: {
      type: Number,
      default: 10, // 10% ecosystem fee
    },
    feeAmount: {
      type: Number,
      required: true,
      default: 0,
    },

    // 🔹 Net Amount (after deduction)
    netAmountSent: {
      type: Number,
      required: true,
      default: 0,
    },

    // 🔹 Transaction Hash (once processed)
    transactionHash: {
      type: String,
      default: null,
    },

    // 🔹 Payment slip uploaded by admin (served from /uploads/slips)
    slipUrl: { type: String, default: null },
    slipUploadedAt: { type: Date, default: null },

    // 🔹 Withdrawal Status
    status: {
      type: String,
      enum: ["pending", "processing", "approved", "rejected", "failed"],
      default: "pending",
    },

    // 🔹 Optional error field (for failed TXs)
    error: {
      type: String,
      default: null,
    },

    // 🔹 Admin / Processor Info (optional)
    processedBy: {
      type: String,
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

withdrawalSchema.pre("save", function (next) {
  if (this.isNew) {
    this.feeAmount = (this.amount * this.feePercent) / 100;
    this.netAmountSent = this.amount - this.feeAmount;
  }
  next();
});

// ✅ Indexes for faster queries
withdrawalSchema.index({ userId: 1, status: 1 });
withdrawalSchema.index({ transactionHash: 1 });

const Withdrawal = mongoose.model("Withdrawal", withdrawalSchema);
export default Withdrawal;
