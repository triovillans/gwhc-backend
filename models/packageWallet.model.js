import mongoose from "mongoose";

const packageWalletSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },

    amount: {
      type: Number,
      required: true,
    },
  },
  { timestamps: true }
);

const PackageWallet = mongoose.model("PackageWallet", packageWalletSchema);
export default PackageWallet;
