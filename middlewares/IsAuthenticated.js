import jwt from "jsonwebtoken";
import UserModel from "../models/user.model.js";
import Admin from "../models/admin.model.js";

const IsAuthenticated = async (req, res, next) => {
  try {
    const token =
      req?.headers?.authorization?.split(" ")[1] || req?.cookies?.token;
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication token missing. Please log in again.",
      });
    }

    const decode = jwt.verify(token, process.env.JWT_SECRET);
    if (!decode) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired token. Please log in again.",
      });
    }

    const user =
      (await UserModel.findById(decode.id)) || Admin.findById(decode._id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User not found. Please log in again.",
      });
    }

    req.user = user;
    if (user.role === "admin") {
      const adminFind = await Admin.findById(user._id);
      req.admin = adminFind;
    }
    next();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export default IsAuthenticated;
