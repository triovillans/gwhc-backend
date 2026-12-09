import mongoose from "mongoose";

const p2pTransferHistorySchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      required: true,
    },
    type: {
      type: String,
      enum: ["mainWallet", "incomeWallet", "packageWallet"],
      default: "user",
    },
    senderUsername: { type: String, required: true },
    receiverUsername: { type: String, required: true },

    amount: { type: Number, required: true },
    txHash: { type: String, required: true },

    remarks: { type: String, default: null },
  },
  { timestamps: true }
);

const P2PTransferHistory = mongoose.model(
  "P2PTransferHistory",
  p2pTransferHistorySchema
);
export default P2PTransferHistory;
