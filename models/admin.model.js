import mongoose from "mongoose";

const adminSchema = new mongoose.Schema(
  {
    // 🔹 Admin email (unique)
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    // 🔹 Password (hashed)
    password: {
      type: String,
      required: true,
    },

    // 🔹 Role (default admin)
    role: {
      type: String,
      enum: ["admin"],
      default: "admin",
    },
  },
  { timestamps: true }
);

// ✅ Indexes
adminSchema.index({ email: 1 }, { unique: true });

const Admin = mongoose.model("Admin", adminSchema);
export default Admin;
