import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema({
  withdrawalLimit: {
    type: Number,
    default: 3,
  },
  // Company USDT (BEP20) address users pay to — set by admin, shown as QR
  depositAddress: {
    type: String,
    default: null,
  },
});

const Settings = mongoose.model("Settings", settingsSchema);
export default Settings;
