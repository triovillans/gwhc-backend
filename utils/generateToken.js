import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();

export const generateToken = (userId, email) => {
  try {
    const payload = {
      id: userId,
      email,
    };

    const secret = process.env.JWT_SECRET || "default_secret_key";
    const expiresIn = "7d";

    const token = jwt.sign(payload, secret, { expiresIn });

    return token;
  } catch (error) {
    console.error("❌ Error generating token:", error);
    return null;
  }
};
