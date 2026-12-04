import jwt from "jsonwebtoken";
import UserModel from "../models/user.model.js";
import { generateReferralCode, randomUsername } from "../utils/Random.js";
import { buildTree, getTree } from "../utils/BinaryTree.js";
import { getBinaryDownline } from "../utils/Downline.js";
import Investment from "../models/investment.model.js";
import bcrypt from "bcrypt";
import Aroi from "../models/roi.model.js";
import crypto from "crypto";
import Plan from "../models/plan.model.js";
import Support from "../models/support.model.js";
import Withdrawal from "../models/withdrwal.model.js";
import LevelIncome from "../models/LevelIncome.model.js";
import ReferalBonus from "../models/referalbonus.model.js";
import { generate2FA, verify2FA } from "../utils/2FA.js";
import Deposit from "../models/deposit.model.js";
import Banner from "../models/banner.model.js";
import InvestmentModel from "../models/investment.model.js";
import {
  generateOTP,
  sendAccountDetailsEmail,
  sendWithdrawOtpEmail,
} from "../utils/otp.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { CustomError } from "../utils/customError.js";
import { generateToken } from "../utils/generateToken.js";
import mongoose from "mongoose";
import P2PTransferHistory from "../models/p2pTransferHistory.model.js";
import PackageWallet from "../models/packageWallet.model.js";
import UserInvestmentHistory from "../models/UserInvestmentHistory.model.js";
import { distributePackageIncome } from "../utils/packageIncome.js";
import * as PLAN from "../utils/planConfig.js";
import {
  verifyUsdtDeposit,
  creditUsdtDeposit,
  isTxHash,
  isTxUsed,
  getDepositAddress,
  USDT_BSC,
  BSC,
  DEPOSIT_CONFIRMATIONS,
} from "../utils/bscDeposit.js";
import UsdtDeposit from "../models/usdtDeposit.model.js";
import { loadUserStats } from "../utils/network.js";
import {
  isWithdrawalDay,
  WITHDRAWAL_DAYS_MESSAGE,
} from "../utils/withdrawalDays.js";
export const findAvailablePositionUnderUser = async (parentId, position) => {
  const queue = [parentId];

  while (queue.length > 0) {
    const currentUserId = queue.shift();
    const currentUser = await UserModel.findById(currentUserId);

    if (!currentUser) continue;
    // Agar position left hai
    if (position === "left") {
      if (!currentUser.left) {
        return { parent: currentUser._id, position: "left" };
      }
      queue.push(currentUser.left);
    }

    // Agar position right hai
    if (position === "right") {
      if (!currentUser.right) {
        return { parent: currentUser._id, position: "right" };
      }
      queue.push(currentUser.right);
    }
  }

  return null; // agar kahin jagah na mile
};

// export const userRegister = asyncHandler(async (req, res, next) => {
//   const { name, email, password, referredBy, position } = req.body;
//   if (!name || !email || !password) {
//     throw new CustomError("All fields are required.", 400);
//   }

//   // 2️⃣ Default to 'left' if position missing or invalid
//   const finalPos =
//     !position || !["left", "right"].includes(position) ? "left" : position;

//   // 3️⃣ Check existing email
//   // 4️⃣ Generate basic info
//   // const referralCode = generateReferralCode();
//   const username = randomUsername();
//   const hashedPassword = await bcrypt.hash(password, 10);

//   // 5️⃣ Determine placement
//   const userCount = await UserModel.countDocuments();
//   let role = "user";
//   let parentId = null;
//   let sponsorId = null;
//   let finalPosition = finalPos;
//   if (userCount === 0) {
//     role = "admin";
//   } else {
//     if (!referredBy) throw new CustomError("Referral ID is required.", 400);

//     const sponsorUser = await UserModel.findOne({ referralCode: referredBy });

//     if (!sponsorUser) throw new CustomError("Invalid referral code.", 400);

//     sponsorId = sponsorUser._id;

//     if ((sponsorUser.referedUsers?.length || 0) >= 10) {
//       throw new CustomError("Direct referral limit reached (max 10).", 400);
//     }
//     sponsorId = sponsorUser._id;
//     const placement = await findAvailablePositionUnderUser(
//       sponsorId,
//       finalPosition,
//     );
//     if (!placement)
//       throw new CustomError(
//         `No available ${finalPosition} position found under this sponsor.`,
//         400,
//       );

//     parentId = placement.parent;
//     finalPosition = placement.position;
//   }
//   const newUser = new UserModel({
//     username,
//     email,
//     name,
//     password: hashedPassword,
//     referralCode: username,
//     sponserId: sponsorId,
//     parentReferedCode: referredBy || null,
//     parentId,
//     position: finalPosition,
//     role,
//   });

//   const savedUser = await newUser.save();

//   if (parentId) {
//     await UserModel.findByIdAndUpdate(parentId, {
//       [finalPosition]: savedUser._id,
//     });
//   }

//   if (sponsorId) {
//     await UserModel.findByIdAndUpdate(sponsorId, {
//       $push: { referedUsers: savedUser._id },
//       $inc: { totalDirects: 1 },
//     });
//   }

//   await sendAccountDetailsEmail(email, username, password, name);
//   const token = jwt.sign(
//     { id: savedUser._id, email: savedUser.email },
//     process.env.JWT_SECRET,
//     { expiresIn: "7d" },
//   );

//   // 9️⃣ Send success response
//   res.status(201).json({
//     success: true,
//     message: `User registered successfully and placed on ${finalPosition} side.`,
//     user: {
//       id: savedUser._id,
//       username: savedUser.username,
//       email: savedUser.email,
//       referralCode: savedUser.referralCode,
//       sponserId: savedUser.sponserId,
//       parentId: savedUser.parentId,
//       position: savedUser.position,
//       role: savedUser.role,
//     },
//     token,
//   });
// });

// export const userRegister = asyncHandler(async (req, res) => {
//   const { name, email, password, referredBy, position } = req.body;

//   if (!name || !email || !password) {
//     throw new CustomError("All fields are required.", 400);
//   }

//   const finalPos =
//     !position || !["left", "right"].includes(position) ? "left" : position;

//   const username = randomUsername();
//   const hashedPassword = await bcrypt.hash(password, 10);

//   const userCount = await UserModel.countDocuments();

//   let role = "user";
//   let parentId = null;
//   let sponsorId = null;
//   let finalPosition = finalPos;

//   if (userCount === 0) {
//     role = "admin";
//   } else {
//     if (!referredBy) throw new CustomError("Referral ID is required.", 400);

//     const sponsorUser = await UserModel.findOne({ referralCode: referredBy })
//       .select("_id left right referedUsers")
//       .lean();

//     if (!sponsorUser) throw new CustomError("Invalid referral code.", 400);

//     sponsorId = sponsorUser._id;

//     // ✅ Direct limit 10 (as you wanted)
//     if ((sponsorUser.referedUsers?.length || 0) >= 10) {
//       throw new CustomError("Direct referral limit reached (max 10).", 400);
//     }

//     // ✅ NO SPILLOVER: only immediate child under sponsor
//     if (sponsorUser[finalPosition]) {
//       throw new CustomError(
//         `${finalPosition.toUpperCase()} position already filled under this sponsor. No spillover allowed.`,
//         400,
//       );
//     }

//     parentId = sponsorId; // ✅ direct parent is sponsor
//   }

//   const newUser = new UserModel({
//     username,
//     email,
//     name,
//     password: hashedPassword,
//     referralCode: username,
//     sponserId: sponsorId,
//     parentReferedCode: referredBy || null,
//     parentId,
//     position: sponsorId ? finalPosition : null,
//     role,
//   });

//   const savedUser = await newUser.save();

//   if (parentId) {
//     await UserModel.findByIdAndUpdate(parentId, {
//       [finalPosition]: savedUser._id,
//     });
//   }

//   if (sponsorId) {
//     await UserModel.findByIdAndUpdate(sponsorId, {
//       $push: { referedUsers: savedUser._id },
//       $inc: { totalDirects: 1 },
//     });
//   }

//   await sendAccountDetailsEmail(email, username, password, name);

//   const token = jwt.sign(
//     { id: savedUser._id, email: savedUser.email },
//     process.env.JWT_SECRET,
//     { expiresIn: "7d" },
//   );

//   res.status(201).json({
//     success: true,
//     message: "",
//     user: {
//       id: savedUser._id,
//       username: savedUser.username,
//       email: savedUser.email,
//       referralCode: savedUser.referralCode,
//       sponserId: savedUser.sponserId,
//       parentId: savedUser.parentId,
//       position: savedUser.position,
//       role: savedUser.role,
//     },
//     token,
//   });
// });
// export const userRegister = asyncHandler(async (req, res) => {
//   const { name, email, password, referredBy, position } = req.body;

//   if (!name || !email || !password) {
//     throw new CustomError("All fields are required.", 400);
//   }

//   const requestedSide =
//     !position || !["left", "right"].includes(position) ? "left" : position;

//   const username = randomUsername();
//   const hashedPassword = await bcrypt.hash(password, 10);

//   const userCount = await UserModel.countDocuments();

//   let role = "user";
//   let sponsorId = null;
//   let finalSide = requestedSide;

//   if (userCount === 0) {
//     role = "admin";
//   } else {
//     if (!referredBy) throw new CustomError("Referral ID is required.", 400);

//     const sponsor = await UserModel.findOne({ referralCode: referredBy })
//       .select("_id")
//       .lean();

//     if (!sponsor) throw new CustomError("Invalid referral code.", 400);
//     sponsorId = sponsor._id;

//     // ✅ try allocate requested side first (atomic)
//     const tryAllocateSide = async (side) => {
//       const sideCountField = side === "left" ? "directLeft" : "directRight";
//       return await UserModel.findOneAndUpdate(
//         {
//           _id: sponsorId,
//           totalDirects: { $lt: 10 },
//           [sideCountField]: { $lt: 5 },
//         },
//         { $inc: { totalDirects: 1, [sideCountField]: 1 } },
//         { new: true },
//       );
//     };

//     let allocated = await tryAllocateSide(requestedSide);

//     if (!allocated) {
//       const otherSide = requestedSide === "left" ? "right" : "left";
//       allocated = await tryAllocateSide(otherSide);

//       if (!allocated) {
//         throw new CustomError(
//           "Direct limit reached (max 10 total, max 5 per side).",
//           400,
//         );
//       }

//       finalSide = otherSide;
//     } else {
//       finalSide = requestedSide;
//     }
//   }

//   // ✅ Create user (position = finalSide)
//   const savedUser = await UserModel.create({
//     username,
//     email,
//     name,
//     password: hashedPassword,
//     referralCode: username,
//     sponserId: sponsorId,
//     parentReferedCode: referredBy || null,
//     position: sponsorId ? finalSide : null,
//     role,
//   });

//   // ✅ Push into correct arrays (directLeftUsers/directRightUsers) + referedUsers
//   if (sponsorId) {
//     const sideUsersField =
//       finalSide === "left" ? "directLeftUsers" : "directRightUsers";

//     await UserModel.findByIdAndUpdate(sponsorId, {
//       $push: {
//         referedUsers: savedUser._id,
//         [sideUsersField]: savedUser._id,
//       },
//     });
//   }

//   await sendAccountDetailsEmail(email, username, password, name);

//   const token = jwt.sign(
//     { id: savedUser._id, email: savedUser.email },
//     process.env.JWT_SECRET,
//     { expiresIn: "7d" },
//   );

//   res.status(201).json({
//     success: true,
//     message: `User registered successfully. Assigned to ${sponsorId ? finalSide : "admin"} side.`,
//     user: {
//       id: savedUser._id,
//       username: savedUser.username,
//       email: savedUser.email,
//       referralCode: savedUser.referralCode,
//       sponserId: savedUser.sponserId,
//       position: savedUser.position,
//       role: savedUser.role,
//     },
//     token,
//   });
// });

const COLLECTION_NAME = "usermodels"; // change to "users" if your collection is users

const getSponsorRealDirectCounts = async (sponsorId) => {
  const agg = await UserModel.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(sponsorId) } },
    {
      $lookup: {
        from: COLLECTION_NAME,
        localField: "referedUsers",
        foreignField: "_id",
        as: "directs",
        pipeline: [{ $project: { position: 1 } }],
      },
    },
    {
      $project: {
        total: { $size: { $ifNull: ["$directs", []] } },
        left: {
          $size: {
            $filter: {
              input: { $ifNull: ["$directs", []] },
              as: "d",
              cond: { $eq: ["$$d.position", "left"] },
            },
          },
        },
        right: {
          $size: {
            $filter: {
              input: { $ifNull: ["$directs", []] },
              as: "d",
              cond: { $eq: ["$$d.position", "right"] },
            },
          },
        },
      },
    },
  ]);

  return agg?.[0] || { total: 0, left: 0, right: 0 };
};

const decideFinalSide = (counts, requestedSide) => {
  const MAX_TOTAL = 10;
  const MAX_SIDE = 5;

  // total direct limit
  if (counts.total >= MAX_TOTAL) {
    throw new CustomError(
      `Direct limit reached: total ${counts.total}/10 (L:${counts.left}/5, R:${counts.right}/5)`,
      400,
    );
  }

  // requested side check
  const requestedCount = requestedSide === "left" ? counts.left : counts.right;
  if (requestedCount < MAX_SIDE) return requestedSide;

  // fallback to other side
  const otherSide = requestedSide === "left" ? "right" : "left";
  const otherCount = otherSide === "left" ? counts.left : counts.right;

  if (otherCount < MAX_SIDE) return otherSide;

  // both full
  throw new CustomError(
    `Both sides full: total ${counts.total}/10 (L:${counts.left}/5, R:${counts.right}/5)`,
    400,
  );
};

// export const userRegister = asyncHandler(async (req, res) => {
//   const session = await mongoose.startSession();

//   try {
//     const { name, email, password, referredBy, position } = req.body;

//     if (!name || !email || !password) {
//       throw new CustomError("All fields are required.", 400);
//     }

//     const requestedSide =
//       !position || !["left", "right"].includes(position) ? "left" : position;

//     const username = randomUsername();
//     const hashedPassword = await bcrypt.hash(password, 10);

//     const userCount = await UserModel.countDocuments();

//     let role = "user";
//     let sponsorId = null;
//     let finalSide = requestedSide;

//     // Use transaction for consistency
//     await session.withTransaction(async () => {
//       if (userCount === 0) {
//         role = "admin";
//       } else {
//         if (!referredBy) throw new CustomError("Referral ID is required.", 400);

//         const sponsor = await UserModel.findOne({ referralCode: referredBy })
//           .select("_id")
//           .lean();

//         if (!sponsor) throw new CustomError("Invalid referral code.", 400);

//         sponsorId = sponsor._id;

//         // ✅ compute REAL counts from referedUsers + position (works for old users)
//         const counts = await getSponsorRealDirectCounts(sponsorId);

//         // ✅ decide final side based on real counts and rules (10 total, 5 per side)
//         finalSide = decideFinalSide(counts, requestedSide);

//         // (Optional) ✅ sync sponsor counters so next time queries are faster/clean
//         // Doesn't override if you don't want it; here we keep it synced always:
//         await UserModel.updateOne(
//           { _id: sponsorId },
//           {
//             $set: {
//               totalDirects: counts.total,
//               directLeft: counts.left,
//               directRight: counts.right,
//             },
//           },
//           { session },
//         );
//       }

//       // ✅ Create user (position = finalSide)
//       const savedUser = await UserModel.create(
//         [
//           {
//             username,
//             email,
//             name,
//             password: hashedPassword,
//             referralCode: username,
//             sponserId: sponsorId,
//             parentReferedCode: referredBy || null,
//             position: sponsorId ? finalSide : null,
//             role,
//           },
//         ],
//         { session },
//       );

//       const createdUser = savedUser?.[0];

//       // ✅ Update sponsor arrays + counters
//       if (sponsorId) {
//         const sideUsersField =
//           finalSide === "left" ? "directLeftUsers" : "directRightUsers";

//         const sideCountField =
//           finalSide === "left" ? "directLeft" : "directRight";

//         await UserModel.updateOne(
//           { _id: sponsorId },
//           {
//             $push: {
//               referedUsers: createdUser._id,
//               [sideUsersField]: createdUser._id,
//             },
//             $inc: {
//               totalDirects: 1,
//               [sideCountField]: 1,
//             },
//           },
//           { session },
//         );
//       }

//       // ✅ send email outside transaction? (best) but ok here if you want
//       // We'll do after transaction commit (below).

//       // ✅ token create + response data prepared
//       const token = jwt.sign(
//         { id: createdUser._id, email: createdUser.email },
//         process.env.JWT_SECRET,
//         { expiresIn: "7d" },
//       );

//       // attach to req for after-commit operations
//       req.__createdUser = createdUser;
//       req.__token = token;
//       req.__finalSide = finalSide;
//       req.__sponsorId = sponsorId;
//     });

//     // ✅ After successful commit: send email
//     const createdUser = req.__createdUser;
//     const token = req.__token;
//     const finalSideResp = req.__finalSide;
//     const sponsorIdResp = req.__sponsorId;

//     await sendAccountDetailsEmail(email, username, password, name);

//     return res.status(201).json({
//       success: true,
//       message: `User registered successfully. Assigned to ${
//         sponsorIdResp ? finalSideResp : "admin"
//       } side.`,
//       user: {
//         id: createdUser._id,
//         username: createdUser.username,
//         email: createdUser.email,
//         referralCode: createdUser.referralCode,
//         sponserId: createdUser.sponserId,
//         position: createdUser.position,
//         role: createdUser.role,
//       },
//       token,
//     });
//   } catch (err) {
//     // If you want cleaner error message
//     throw err;
//   } finally {
//     session.endSession();
//   }
// });

export const userRegister = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const {
      name,
      email,
      password,
      referredBy,
      mobile,
      country,
      countryCode,
      dialCode,
    } = req.body;

    if (
      !name ||
      !email ||
      !password ||
      !mobile ||
      !country ||
      !countryCode ||
      !dialCode
    ) {
      throw new CustomError("All fields are required.", 400);
    }

    const cleanMobile = String(mobile).replace(/[\s-]/g, "");
    if (!/^[0-9]{6,14}$/.test(cleanMobile)) {
      throw new CustomError("Invalid mobile number.", 400);
    }
    if (!/^[A-Za-z]{2}$/.test(countryCode) || !/^\+[0-9]{1,4}$/.test(dialCode)) {
      throw new CustomError("Invalid country code.", 400);
    }

    // ✅ Email already registered hai?
    const existingUser = await UserModel.findOne({ email }).lean();
    if (existingUser) {
      throw new CustomError("This email is already registered.", 400);
    }

    const username = randomUsername();
    const hashedPassword = await bcrypt.hash(password, 10);
    const userCount = await UserModel.countDocuments();

    let role = "user";
    let sponsorId = null;

    await session.withTransaction(async () => {
      if (userCount === 0) {
        role = "admin";
      } else {
        if (!referredBy) throw new CustomError("Referral ID is required.", 400);

        const sponsor = await UserModel.findOne({ referralCode: referredBy })
          .select("_id")
          .lean();

        if (!sponsor) throw new CustomError("Invalid referral code.", 400);

        sponsorId = sponsor._id;
      }

      const savedUser = await UserModel.create(
        [
          {
            username,
            email,
            name,
            mobile: cleanMobile,
            country: String(country).trim(),
            countryCode: countryCode.toUpperCase(),
            dialCode,
            password: hashedPassword,
            referralCode: username,
            sponserId: sponsorId,
            parentReferedCode: referredBy || null,
            role,
          },
        ],
        { session },
      );

      const createdUser = savedUser?.[0];

      if (sponsorId) {
        await UserModel.updateOne(
          { _id: sponsorId },
          {
            $push: { referedUsers: createdUser._id },
            $inc: { totalDirects: 1 },
          },
          { session },
        );
      }

      const token = jwt.sign(
        { id: createdUser._id, email: createdUser.email },
        process.env.JWT_SECRET,
        { expiresIn: "7d" },
      );

      req.__createdUser = createdUser;
      req.__token = token;
    });

    const createdUser = req.__createdUser;
    const token = req.__token;

    await sendAccountDetailsEmail(email, username, password, name);

    return res.status(201).json({
      success: true,
      message: "User registered successfully.",
      user: {
        id: createdUser._id,
        username: createdUser.username,
        email: createdUser.email,
        mobile: createdUser.mobile,
        country: createdUser.country,
        countryCode: createdUser.countryCode,
        dialCode: createdUser.dialCode,
        referralCode: createdUser.referralCode,
        sponserId: createdUser.sponserId,
        _id: createdUser._id,
        name: createdUser.name,
        role: "user", // member panel; the admin panel has its own login
      },
      token,
    });
  } catch (err) {
    throw err;
  } finally {
    session.endSession();
  }
});
export const userLogin = asyncHandler(async (req, res, next) => {
  // Login with User ID or email
  const { password } = req.body;
  const id = String(req.body.username || req.body.email || "").trim();

  // 🔹 Step 1: Validate Input
  if (!id || !password) {
    throw new CustomError("User ID / email and password are required", 400);
  }

  // 🔹 Step 2: Find user
  const user = await UserModel.findOne(
    id.includes("@") ? { email: id.toLowerCase() } : { username: id.toUpperCase() },
  );

  if (!user) {
    throw new CustomError("Invalid username or password", 401);
  }

  // 🔹 Step 3: Check if user is blocked
  if (user.loginBlocked) {
    throw new CustomError(
      "Your account is blocked. Please contact support.",
      403,
    );
  }

  // 🔹 Step 4: Validate Password
  if (!user.password) {
    console.error("❌ user.password is missing in DB for:", username);
    throw new CustomError("Password not set. Please reset your password.", 500);
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);

  if (!isPasswordValid) {
    throw new CustomError("Invalid username or password", 401);
  }

  // 🔹 Step 5: Generate Token
  const token = generateToken(user._id, user.email);

  // 🔹 Step 6: Send Response
  res
    .cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })
    .status(200)
    .json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
        referralCode: user.referralCode,
        role: "user",
        isVerified: user.isVerified,
        status: user.status,
      },
    });
});
export const userLogout = asyncHandler(async (req, res) => {
  res.clearCookie("token", { path: "/" });
  res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
});

// Package: $100, bought / retopped up in whole packages ($100, $200 ...)
const assertMinInvestment = (amount) => {
  if (!PLAN.isPackageAmount(Number(amount)))
    throw new CustomError(
      `Package amount must be $${PLAN.PACKAGE.price} or a multiple of $${PLAN.PACKAGE.price}`,
      400,
    );
};

// Public: the full income plan + deposit details, for the UI
export const getPlanConfig = asyncHandler(async (req, res) => {
  const config = Object.fromEntries(
    Object.entries(PLAN).filter(([, v]) => typeof v !== "function"),
  );
  res.status(200).json({
    success: true,
    data: {
      ...config,
      DEPOSIT: {
        address: await getDepositAddress(),
        token: USDT_BSC,
        network: "BEP20",
        chainId: BSC.chainId,
        testnet: BSC.testnet,
        explorer: BSC.explorer,
        confirmations: DEPOSIT_CONFIRMATIONS,
      },
    },
  });
});

// QR deposit: user pays the company address, then submits the tx hash.
// Verified on BSC and credited to the Package Wallet.
export const submitUsdtDeposit = asyncHandler(async (req, res) => {
  const deposit = await creditUsdtDeposit(req.user._id, req.body.txHash);
  res.status(201).json({
    success: true,
    message: `$${deposit.amount} added to your Package Wallet`,
    data: deposit,
  });
});

export const getUsdtDepositHistory = asyncHandler(async (req, res) => {
  const data = await UsdtDeposit.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
  res.status(200).json({ success: true, data });
});

// Logged-in user's progress: open levels, 3× cap, 40:60 matching, rewards
export const getPlanStatus = asyncHandler(async (req, res) => {
  const [stats, me, achieved] = await Promise.all([
    loadUserStats(req.user._id),
    UserModel.findById(req.user._id, "totalInvestment capEarned").lean(),
    RankReward.find(
      { userId: req.user._id, rankTitle: { $in: PLAN.TEAM_REWARDS.map((r) => r.title) } },
      "rankTitle status achievedAt rewardName rewardAmount",
    ).lean(),
  ]);
  const byTitle = new Map(achieved.map((r) => [r.rankTitle, r]));
  const open = PLAN.levelsUnlocked(stats.activeDirects);
  const volume = PLAN.matchingVolume(stats.power, stats.weak);
  const limit = PLAN.capLimit(me?.totalInvestment);
  const earned = me?.capEarned || 0;

  res.status(200).json({
    success: true,
    data: {
      stats,
      levels: PLAN.LEVEL_INCOME_PERCENTS.map((percent, i) => ({
        level: i + 1,
        percent,
        directsNeeded: Math.ceil((i + 1) / PLAN.LEVELS_PER_DIRECT),
        open: i + 1 <= open,
      })),
      cap: {
        multiplier: PLAN.CAP_MULTIPLIER,
        limit,
        earned,
        remaining: PLAN.round(Math.max(0, limit - earned)),
        capped: PLAN.isCapped(me),
      },
      matching: {
        ratio: PLAN.MATCHING_RATIO,
        powerLeg: stats.power,
        weakerLegs: stats.weak,
        volume,
        powerCounted: PLAN.round((volume * PLAN.MATCHING_RATIO.power) / 100),
        weakerCounted: PLAN.round((volume * PLAN.MATCHING_RATIO.weak) / 100),
      },
      rewards: PLAN.TEAM_REWARDS.map((r) => ({
        ...r,
        achieved: byTitle.has(r.title),
        status: byTitle.get(r.title)?.status ?? null,
        amount: byTitle.get(r.title)?.rewardAmount ?? 0,
        achievedAt: byTitle.get(r.title)?.achievedAt ?? null,
      })),
    },
  });
});

// USDT deposit → investment. Verified on BSC: amount is read from the chain,
// and each tx hash can be used only once.
export const makeInvestment = asyncHandler(async (req, res) => {
  const txHash = String(req.body.txResponse || req.body.txHash || "").toLowerCase();
  const userId = req.user._id;

  if (!isTxHash(txHash)) throw new CustomError("Invalid transaction hash", 400);
  if (await isTxUsed(txHash))
    throw new CustomError("This transaction is already used", 409);

  const { amount } = await verifyUsdtDeposit(txHash);
  assertMinInvestment(amount);

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const user = await UserModel.findById(userId, "sponserId position").session(session);
    if (!user) throw new CustomError("User not found", 404);

    const [investment] = await Investment.create(
      [{ userId, investmentAmount: amount, txResponse: txHash, status: "active", type: "usdt" }],
      { session },
    );

    await UserModel.updateOne(
      { _id: userId },
      {
        $push: { investments: investment._id },
        $inc: { totalInvestment: amount },
        $set: { isVerified: true, status: true, activeItself: true },
      },
      { session },
    );

    // Upline business (one bulk write instead of a save per upline)
    const bulkOps = [];
    const visited = new Set([String(userId)]);
    let childPosition = user.position;
    let uplineId = user.sponserId;
    while (uplineId && !visited.has(String(uplineId))) {
      visited.add(String(uplineId));
      const upline = await UserModel.findById(uplineId, "sponserId position").session(session);
      if (!upline) break;
      bulkOps.push({
        updateOne: {
          filter: { _id: upline._id },
          update: { $inc: buildBusinessUpdate((childPosition || "").toLowerCase(), amount) },
        },
      });
      childPosition = upline.position;
      uplineId = upline.sponserId;
    }
    if (bulkOps.length) await UserModel.bulkWrite(bulkOps, { session });

    await distributePackageIncome({
      fromUserId: userId,
      investmentId: investment._id,
      amount,
      session,
    });

    await session.commitTransaction();
    res.status(201).json({ success: true, message: "Investment successful", investment });
  } catch (err) {
    if (session.inTransaction()) await session.abortTransaction();
    if (err?.code === 11000) throw new CustomError("This transaction is already used", 409);
    throw err;
  } finally {
    session.endSession();
  }
});

const generateTxHash = () => "0x" + crypto.randomBytes(16).toString("hex");

const buildBusinessUpdate = (position, amount) => {
  const inc = {
    "business.totalBusiness": amount,
  };

  if (position === "left") {
    inc["business.leftBusiness"] = amount;
    inc["business.monthlyLeft"] = amount;
  } else if (position === "right") {
    inc["business.rightBusiness"] = amount;
    inc["business.monthlyRight"] = amount;
  }

  return inc;
};
export const makeInvestmentByPackageWallettoUser = asyncHandler(
  async (req, res) => {
    assertMinInvestment(req.body.amount);
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const { amount, username, type } = req.body;
      const walletType = type?.trim();

      if (!["packageWallet"].includes(walletType)) {
        throw new CustomError("Invalid wallet type", 400);
      }

      const senderId = req.user?._id;

      if (!senderId) throw new CustomError("Unauthorized", 401);

      // ✅ WALLET TYPE VALIDATION
      const WALLET_MAP = {
        packageWallet: "packageWallet",
      };

      const senderWalletField = WALLET_MAP[type];
      if (!senderWalletField) {
        throw new CustomError("Invalid wallet type", 400);
      }

      const investAmount = Number(amount);
      if (!investAmount || investAmount <= 0) {
        throw new CustomError("Valid amount is required", 400);
      }

      const sender = await UserModel.findById(
        senderId,
        `${senderWalletField} otp otpExpiresAt tnxPassword`,
      ).session(session);

      if (!sender) throw new CustomError("Sender not found", 404);

      const walletBalance = Number(sender[senderWalletField] || 0);
      if (walletBalance < investAmount) {
        throw new CustomError("Insufficient wallet balance", 400);
      }

      // 🔹 RECEIVER
      const receiver = await UserModel.findOne(
        { username },
        "username sponserId position investments totalInvestment isVerified activeItself",
      ).session(session);

      if (!receiver) {
        throw new CustomError("Receiver user not found", 404);
      }

      const finalTxResponse = generateTxHash();

      // ✅ CREATE INVESTMENT
      const [investment] = await Investment.create(
        [
          {
            userId: receiver._id,
            investmentAmount: investAmount,
            txResponse: finalTxResponse,
            status: "active",
            type,
            investmentDate: new Date(),
            fundedBy: senderId,
          },
        ],
        { session },
      );

      // ✅ USER INVESTMENT HISTORY
      await UserInvestmentHistory.create(
        [
          {
            fromUser: senderId,
            toUser: receiver._id,
            toUsername: receiver.username,
            amount: investAmount,
            type: "investment",
            walletType: type,
            investmentId: investment._id,
            txHash: finalTxResponse,
            status: "success",
          },
        ],
        { session },
      );

      // ✅ SENDER WALLET MINUS (DYNAMIC)
      await UserModel.updateOne(
        { _id: senderId },
        {
          $inc: { [senderWalletField]: -investAmount },
        },
        { session },
      );

      // ✅ RECEIVER UPDATE
      await UserModel.updateOne(
        { _id: receiver._id },
        {
          $push: { investments: investment._id },
          $inc: { totalInvestment: investAmount },
          $set: {
            isVerified: true,
            status: true,
            activeItself: true,
          },
        },
        { session },
      );

      // 🔁 UPLINE BUSINESS
      let childPosition = receiver.position;
      let uplineId = receiver.sponserId;
      const bulkOps = [];
      const visited = new Set();

      while (uplineId) {
        if (visited.has(String(uplineId))) break;
        visited.add(String(uplineId));

        const upline = await UserModel.findById(
          uplineId,
          "sponserId isVerified activeItself position",
        ).session(session);

        if (!upline) break;

        if (upline.isVerified || upline.activeItself) {
          bulkOps.push({
            updateOne: {
              filter: { _id: upline._id },
              update: {
                $inc: buildBusinessUpdate(
                  (childPosition || "").toLowerCase(),
                  investAmount,
                ),
              },
            },
          });
        }

        childPosition = upline.position;
        uplineId = upline.sponserId;
      }

      if (bulkOps.length > 0) {
        await UserModel.bulkWrite(bulkOps, { session });
      }

      await distributePackageIncome({
        fromUserId: receiver._id,
        investmentId: investment._id,
        amount: investAmount,
        session,
      });

      await session.commitTransaction();
      session.endSession();

      return res.status(201).json({
        success: true,
        message: `Investment of $${investAmount} successful for ID ${receiver.username}`,
        tx: finalTxResponse,
        amount: investAmount,
        toUsername: receiver.username,
        investment,
      });
    } catch (err) {
      if (session.inTransaction()) {
        await session.abortTransaction();
      }
      session.endSession();
      throw err;
    }
  },
);

//     const txHash = generateTxHash();
// export const makeInvestmentByPackageWallet = asyncHandler(async (req, res) => {
//   const session = await mongoose.startSession();
//   session.startTransaction();

//   const { amount, type = "packageWallet" } = req.body;
//   const userId = req.user._id;

//   if (!amount) throw new CustomError("Amount is required", 400);

//   if (type !== "packageWallet") {
//     throw new CustomError(
//       "Invalid type. Only packageWallet allowed here.",
//       400
//     );
//   }

//   // ✅ TX GENERATOR
//   const finalTxResponse = generateTxHash();
//   const user = await UserModel.findById(userId).session(session);
//   if (!user) throw new CustomError("User not found", 404);

//   // ✅ Check wallet balance
//   if (user.packageWallet < amount) {
//     throw new CustomError("Insufficient package wallet balance", 400);
//   }

//   // ✅ Create Investment
//   const investment = await Investment.create(
//     [
//       {
//         userId,
//         investmentAmount: amount,
//         txResponse: finalTxResponse,
//         investmentDate: new Date(),
//         status: "active",
//         type: "packageWallet",
//       },
//     ],
//     { session }
//   );

//   // ✅ Update user wallet & investment
//   user.investments.push(investment[0]._id);
//   user.packageWallet -= Number(amount);
//   user.totalInvestment += Number(amount);
//   await user.save({ session });

//   // ✅ Update Upline Business
//   let child = user;
//   let uplineId = user.sponserId;

//   while (uplineId) {
//     const upline = await UserModel.findById(uplineId).session(session);
//     if (!upline) break;

//     const position = (child.position || "").toLowerCase();

//     if (position === "left") {
//       upline.business.leftBusiness =
//         Number(upline.business.leftBusiness || 0) + Number(amount);
//     } else if (position === "right") {
//       upline.business.rightBusiness =
//         Number(upline.business.rightBusiness || 0) + Number(amount);
//     }

//     upline.business.totalBusiness =
//       Number(upline.business.totalBusiness || 0) + Number(amount);

//     upline.teamBusinessUSD =
//       Number(upline.teamBusinessUSD || 0) + Number(amount);

//     await upline.save({ session });

//     child = upline;
//     uplineId = upline.sponserId;
//   }

//   await session.commitTransaction();
//   session.endSession();

//   res.status(201).json({
//     success: true,
//     message: "Investment successful via Package Wallet",
//     tx: finalTxResponse,
//     investment: investment[0],
//   });
// });
export const makeInvestmentByPackageWallet = asyncHandler(async (req, res) => {
  assertMinInvestment(req.body.amount);
  const session = await mongoose.startSession();
  session.startTransaction();

  const { amount, type = "packageWallet" } = req.body;
  const userId = req.user._id;

  if (!amount) throw new CustomError("Amount is required", 400);

  if (type !== "packageWallet") {
    throw new CustomError(
      "Invalid type. Only packageWallet allowed here.",
      400,
    );
  }

  const finalTxResponse = generateTxHash();
  const user = await UserModel.findById(userId).session(session);
  if (!user) throw new CustomError("User not found", 404);

  if (user.packageWallet < amount) {
    throw new CustomError("Insufficient package wallet balance", 400);
  }

  const investment = await Investment.create(
    [
      {
        userId,
        investmentAmount: amount,
        txResponse: finalTxResponse,
        investmentDate: new Date(),
        status: "active",
        type: "packageWallet",
      },
    ],
    { session },
  );

  user.investments.push(investment[0]._id);
  user.packageWallet -= Number(amount);
  user.totalInvestment += Number(amount);
  user.isVerified = true;
  user.status = true;
  user.activeItself = true;
  await user.save({ session });

  // ------------------------------------------
  // UPDATE TEAM (UPLINE)
  // ------------------------------------------
  let child = user;
  let uplineId = user.sponserId;

  while (uplineId) {
    const upline = await UserModel.findById(uplineId).session(session);
    if (!upline) break;

    const position = (child.position || "").toLowerCase();
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    // 🟡 Auto monthly reset if month changed
    if (
      upline.business.lastUpdatedMonth !== currentMonth ||
      upline.business.lastUpdatedYear !== currentYear
    ) {
      upline.business.monthlyLeft = 0;
      upline.business.monthlyRight = 0;
      upline.business.lastUpdatedMonth = currentMonth;
      upline.business.lastUpdatedYear = currentYear;
    }
    if (position === "left") {
      upline.business.leftBusiness =
        Number(upline.business.leftBusiness || 0) + Number(amount);

      upline.business.monthlyLeft =
        Number(upline.business.monthlyLeft || 0) + Number(amount);
    } else if (position === "right") {
      upline.business.rightBusiness =
        Number(upline.business.rightBusiness || 0) + Number(amount);

      upline.business.monthlyRight =
        Number(upline.business.monthlyRight || 0) + Number(amount);
    }

    upline.business.totalBusiness =
      Number(upline.business.totalBusiness || 0) + Number(amount);

    await upline.save({ session });

    child = upline;
    uplineId = upline.sponserId;
  }

  await distributePackageIncome({
    fromUserId: user._id,
    investmentId: investment[0]._id,
    amount,
    session,
  });

  await session.commitTransaction();
  session.endSession();

  res.status(201).json({
    success: true,
    message: "Investment successful via Package Wallet",
    tx: finalTxResponse,
    investment: investment[0],
  });
});

export const getTotalRoi = async (req, res) => {
  try {
    const userId = req.user._id;
    const rois = await Aroi.find({ userId });
    const totalRoi = rois.reduce((acc, item) => acc + item.roiAmount, 0);
    res.status(200).json({ success: true, totalRoi });
  } catch (error) {
    console.error("Error in getTotalRoi:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const getProfile = asyncHandler(async (req, res) => {
  const user = await UserModel.findById(req.user._id)
    .select("-password -otp -otpExpiresAt -twoFASecret")
    .populate("referedUsers", "-password -otp -otpExpiresAt -twoFASecret");
  if (!user) throw new CustomError("User not found", 404);

  res.status(200).json({
    success: true,
    user,
  });
});

export const getBinaryTree = async (req, res) => {
  try {
    const User = req.user;
    const userId = User._id;
    const user = await UserModel.findById(userId);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    const tree = await buildTree(user._id);

    res.json({ success: true, tree });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

export const getDowunlineUsers = async (req, res) => {
  try {
    const User = req.user;
    const userId = User._id;
    const user = await UserModel.findById(userId);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const downline = await getBinaryDownline(user._id);

    res.json({ success: true, downline });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

export const getAllPlan = async (req, res) => {
  try {
    const plans = await Plan.find({});
    res.json({ success: true, data: plans });
  } catch (error) {}
};

export const helpAndSupport = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  if (!userId) throw new CustomError("Unauthorized", 401);

  const { message, subject } = req.body;
  if (!message || !subject) {
    throw new CustomError("All fields are required", 400);
  }

  await Support.create({ userId, message, subject, createdAt: new Date() });

  res.status(201).json({
    success: true,
    message: "Support request sent successfully",
  });
});

export const getAllHelpAndSupportHistory = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const supportHistory = await Support.find({ userId }).sort({
      createdAt: -1,
    });
    res.json({ success: true, data: supportHistory });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

export const getreferalHistoryByID = async (req, res) => {
  try {
    const userId = req.user?._id || req.admin?._id;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const referalHistory = await ReferalBonus.find({ userId })
      .populate([
        { path: "userId", select: "username" }, // only username
        { path: "fromUser", select: "username" }, // optional: if you want only username here too
        { path: "investmentId" }, // full population for investmentId
      ])
      .sort({ createdAt: -1 });

    if (!referalHistory || referalHistory.length === 0) {
      return res.status(200).json({
        success: false,
        message: "No referral history found for this user.",
      });
    }

    res.json({ success: true, data: referalHistory });
  } catch (error) {
    console.error("Error fetching referral history:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

export const getInvestmentHistoryById = async (req, res) => {
  try {
    const userId = req.user?._id || req.admin?._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const investmentsHistory = await Investment.find({
      userId: userId,
    })
      .populate("userId", "name username")
      .sort({ createdAt: -1 });

    if (!investmentsHistory || investmentsHistory.length === 0) {
      return res.status(200).json({
        success: false,
        message: "No investment history found for this user.",
      });
    }

    res.json({ success: true, data: investmentsHistory });
  } catch (error) {
    console.error("Error getting investment history:", error);
    return res.status(500).json({
      message: "Server error",
      success: false,
    });
  }
};

export const getRoiIncomeHistory = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const getRois = await Aroi.find({ userId })
    .populate("userId", "name username")
    .populate("investmentId")
    .sort({ createdAt: -1 });

  if (!getRois || getRois.length === 0)
    throw new CustomError("No ROI history found", 404);

  res.status(200).json({
    success: true,
    message: "ROI History fetched",
    data: getRois,
  });
});

export const getLevelIncomeHistory = async (req, res) => {
  try {
    const userId = req.user._id;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
        success: false,
      });
    }

    const levelIncomesReport = await LevelIncome.find({ userId })
      .populate("fromUserId", "username")
      .populate("investmentId")
      .sort({ createdAt: -1 });

    if (levelIncomesReport.length === 0) {
      return res.status(200).json({
        message: "No Level Income History Found",
        success: false,
      });
    }

    return res.status(200).json({
      message: "Level Income History Reports",
      data: levelIncomesReport,
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};

export const getUsersCountByLevel = async (req, res) => {
  try {
    const userId = req.user._id;

    let levelCounts = [];
    let currentLevelUsers = [userId];
    const visited = new Set();

    for (let level = 1; level <= 30; level++) {
      const users = await UserModel.find(
        { _id: { $in: currentLevelUsers } },
        { referedUsers: 1 },
      );

      let nextLevelUserIds = [];

      users.forEach((user) => {
        if (user.referedUsers && user.referedUsers.length > 0) {
          user.referedUsers.forEach((refId) => {
            const idStr = refId.toString();
            if (!visited.has(idStr)) {
              visited.add(idStr);
              nextLevelUserIds.push(refId);
            }
          });
        }
      });

      const nextLevelUsers = await UserModel.find(
        { _id: { $in: nextLevelUserIds } },
        {
          username: 1,
          referralCode: 1,
          walletAddress: 1,
          totalInvestment: 1,
          position: 1,
          rank: 1,
          name: 1,
          earnings: 1,
          totalEarnings: 1,
          business: 1,
          createdAt: 1,
        },
      );

      levelCounts.push({
        level,
        count: nextLevelUsers.length,
        users: nextLevelUsers,
      });

      currentLevelUsers = nextLevelUserIds;
    }

    res.status(200).json({
      success: true,
      data: levelCounts,
    });
  } catch (error) {
    console.error("Error in getUsersCountByLevel:", error);
    res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
};

export const withdrawalHistory = async (req, res) => {
  try {
    const userId = req.user;
    const allWithdrwal = await Withdrawal.find({ userId: userId })
      .populate("userId", "name username")
      .sort({ createdAt: -1 });
    if (!allWithdrwal) {
      return res.status(200).json({
        message: "No withdrwal History Found",
        data: [],
      });
    }

    return res.status(200).json({
      message: "Withdrwal History Fetched",
      success: true,
      data: allWithdrwal,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};

export const generate2FAHandler = async (req, res) => {
  try {
    const { walletAddress } = req.body;

    if (!walletAddress) {
      return res.status(400).json({ error: "walletAddress is required" });
    }

    const { secret, qrCode } = await generate2FA(walletAddress);

    return res.status(200).json({ secret, qrCode, success: true });
  } catch (error) {
    console.error("2FA Generation Error:", error);
    return res.status(500).json({ error: "Internal Server Error" });
  }
};
export const verify2FAHandler = async (req, res) => {
  try {
    const { otp, walletAddress } = req.body;

    if (!otp || !walletAddress) {
      return res
        .status(400)
        .json({ error: "OTP and walletAddress are required", success: false });
    }

    const verified = await verify2FA(walletAddress, otp);

    if (verified) {
      return res.status(200).json({ verified: true, success: true });
    } else {
      return res
        .status(401)
        .json({ verified: false, success: false, error: "Invalid OTP" });
    }
  } catch (error) {
    console.error("2FA Verification Error:", error);
    return res
      .status(500)
      .json({ error: "Internal Server Error", success: false });
  }
};
export const reset2FAHandler = async (req, res) => {
  try {
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }

    const user = await UserModel.findById(userId);

    if (!user) {
      return res.status(404).json({ success: false, error: "User not found" });
    }

    const { secret, qrCode } = await generate2FA(user.walletAddress, true);

    return res.status(200).json({
      success: true,
      message: "2FA reset successfully. Scan QR code again.",
      qrCode,
      secret,
    });
  } catch (error) {
    console.error("Reset 2FA Error:", error);
    return res
      .status(500)
      .json({ success: false, error: "Internal Server Error" });
  }
};
export const depositAmount = async (req, res) => {
  try {
    const userId = req.user._id;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User are required",
      });
    }

    const amount = await Deposit.findOne();
    const depositAmount = amount?.amount || 100;
    res.status(201).json({
      success: true,
      message: "Get Deposit Amount successful",
      depositAmount,
    });
  } catch (error) {
    console.error("Error in Deposit:", error);
    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
export const uploadBannerBlink = async (req, res) => {
  try {
    const userId = req.user?._id;
    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
        success: false,
      });
    }

    const firstBanner = await Banner.findOne({ uploadBanner: true }).sort({
      createdAt: 1,
    });

    if (!firstBanner) {
      return res.status(404).json({
        message: "No active banner found",
        success: false,
      });
    }

    firstBanner.uploadBanner = false;
    await firstBanner.save();

    return res.status(200).json({
      message: "First active banner deactivated successfully",
      success: true,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Banner upload failed",
      error: error.message,
      success: false,
    });
  }
};

export const addEmail = async (req, res) => {
  try {
    const userId = req.user._id;
    const { email } = req.body;

    if (!userId) {
      return res.status(401).json({
        message: "You are not authorized",
        success: false,
      });
    }

    if (!email) {
      return res.status(400).json({
        message: "Email is required",
        success: false,
      });
    }

    const user = await UserModel.findById(userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
        success: false,
      });
    }
    if (user.isEmailVerified) {
      return res.status(200).json({
        message:
          "This email is already verified. No further action is required.",
      });
    }

    user.email = email;
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    user.otp = otp;
    user.otpExpiresAt = Date.now() + 10 * 60 * 1000;

    await user.save();

    // await sendOTP(email, otp, user.username || user.fullName || "User");

    return res.status(200).json({
      message: "Email added and OTP sent successfully",
      success: true,
      email: user.email,
    });
  } catch (error) {
    console.error("Error in addEmail:", error);
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};

export const verifyEmail = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { otp } = req.body;

  if (!otp) throw new CustomError("OTP is required", 400);

  const user = await UserModel.findById(userId);
  if (!user) throw new CustomError("User not found", 404);

  if (user.isEmailVerified)
    throw new CustomError("Email already verified", 400);

  if (
    user.otp !== otp ||
    !user.otpExpiresAt ||
    user.otpExpiresAt < Date.now()
  ) {
    throw new CustomError("Invalid or expired OTP", 400);
  }

  user.otp = null;
  user.otpExpiresAt = null;
  user.isEmailVerified = true;
  await user.save();

  res.status(200).json({
    success: true,
    message: "Email verified successfully",
  });
});

export const sendOtpForWithdrwal = async (req, res) => {
  try {
    const userId = req.user._id;
    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }
    const user = await UserModel.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }
    if (!user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message:
          "⚠️ You have not attached an email yet. Please add your email first.",
      });
    }
    const otp = generateOTP();
    user.otp = otp;
    user.otpExpiresAt = Date.now() + 2 * 60 * 1000;
    await user.save();

    await sendOTP(user.email, otp, user.username);

    return res.status(200).json({
      success: true,
      message: `✅ OTP has been sent to your registered email (${user.email}).`,
    });
  } catch (error) {
    console.error("Error in sendOtp:", error);
    return res.status(500).json({
      success: false,
      message: "❌ Internal Server Error",
    });
  }
};

export const setWalletAddress = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { walletAddress } = req.body;
  if (!walletAddress) throw new CustomError("Wallet address is required", 400);
  const user = await UserModel.findById(userId);
  if (!user) throw new CustomError("User not found", 404);
  user.walletAddress = walletAddress;
  await user.save();
  return res.status(200).json({
    success: true,
    message: "Wallet address set successfully",
  });
});
export const updateUserProfile = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { name, email } = req.body;
  if (!name || !email)
    throw new CustomError("Name and email are required", 400);
  const user = await UserModel.findById(userId);
  if (!user) throw new CustomError("User not found", 404);
  user.name = name;
  user.email = email;
  await user.save();
  return res.status(200).json({
    success: true,
    message: "User profile updated successfully",
  });
});
export const changePassword = asyncHandler(async (req, res) => {
  const { oldPassword, newPassword, confirmPassword } = req.body;
  if (!oldPassword || !newPassword || !confirmPassword)
    throw new CustomError("All fields are required", 400);
  if (newPassword !== confirmPassword)
    throw new CustomError("New password and confirm password do not match", 400);
  if (String(newPassword).length < 6)
    throw new CustomError("Password must be at least 6 characters", 400);

  const user = await UserModel.findById(req.user._id).select("password");
  if (!user) throw new CustomError("User not found", 404);

  const isMatch = await bcrypt.compare(String(oldPassword), user.password || "");
  if (!isMatch) throw new CustomError("Old password is incorrect", 400);
  if (await bcrypt.compare(String(newPassword), user.password))
    throw new CustomError("New password must be different from old password", 400);

  user.password = await bcrypt.hash(String(newPassword), 10);
  await user.save();

  return res.status(200).json({
    success: true,
    message: "Password changed successfully",
  });
});

export const getAllDirectUsers = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const user = await UserModel.findById(userId)
    .select(
      "name username  isVerified createdAt position referedUsers rank business totalInvestment ",
    )
    .populate({
      path: "referedUsers",
      select:
        "name username isVerified createdAt rank referedUsers business totalInvestment position createdAt",
    })
    .lean();

  if (!user) throw new CustomError("User not found", 404);

  return res.status(200).json({
    success: true,
    message: "Direct users fetched successfully",
    data: user.referedUsers || [],
  });
});

export const getMatchingRankAndRewardHistory = asyncHandler(
  async (req, res) => {
    const userId = req.user._id;

    const user = await UserModel.findById(userId).select("name username");
    if (!user) throw new CustomError("User not found", 404);

    const matchingIncome = await RankReward.find({ userId })
      .populate("userId", "name username")
      .sort({ createdAt: -1 });

    if (!matchingIncome || matchingIncome.length === 0)
      throw new CustomError("No team reward history found", 404);

    return res.status(200).json({
      success: true,
      message: "Team reward history fetched",
      data: matchingIncome,
    });
  },
);

// GET /income-summary?year=2026&month=10  (month optional, 1-12)
// Totals per income type for the selected month (or the whole year),
// plus a month-by-month breakdown of the selected year.
export const getIncomeSummary = asyncHandler(async (req, res) => {
  const userId = new mongoose.Types.ObjectId(req.user._id);
  const now = new Date();
  const year = Number(req.query.year) || now.getFullYear();
  const month = req.query.month ? Number(req.query.month) : null;

  if (month !== null && (month < 1 || month > 12))
    throw new CustomError("Month must be between 1 and 12", 400);

  // Months are bucketed in IST (same as the cron jobs); pad the raw date
  // window by a day so records near the year boundary are not dropped.
  const DAY = 24 * 60 * 60 * 1000;
  const windowStart = new Date(Date.UTC(year, 0, 1) - DAY);
  const windowEnd = new Date(Date.UTC(year + 1, 0, 1) + DAY);

  const sources = [
    { key: "roi", model: Aroi, field: "$roiAmount" },
    { key: "levelIncome", model: LevelIncome, field: "$amount" },
    { key: "referralBonus", model: ReferalBonus, field: "$amount" },
    { key: "teamReward", model: RankReward, field: "$rewardAmount" },
  ];

  const results = await Promise.all(
    sources.map(({ model, field }) =>
      model.aggregate([
        {
          $match: { userId, createdAt: { $gte: windowStart, $lt: windowEnd } },
        },
        {
          $project: {
            amount: field,
            year: { $year: { date: "$createdAt", timezone: "Asia/Kolkata" } },
            month: { $month: { date: "$createdAt", timezone: "Asia/Kolkata" } },
          },
        },
        { $match: { year } },
        { $group: { _id: "$month", total: { $sum: "$amount" } } },
      ]),
    ),
  );

  const monthly = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    total: 0,
    ...Object.fromEntries(sources.map(({ key }) => [key, 0])),
  }));

  results.forEach((rows, i) => {
    const { key } = sources[i];
    rows.forEach(({ _id, total }) => {
      monthly[_id - 1][key] += total;
      monthly[_id - 1].total += total;
    });
  });

  const selected = month ? [monthly[month - 1]] : monthly;
  const breakdown = Object.fromEntries(
    sources.map(({ key }) => [
      key,
      selected.reduce((sum, m) => sum + m[key], 0),
    ]),
  );
  const totalIncome = selected.reduce((sum, m) => sum + m.total, 0);

  return res.status(200).json({
    success: true,
    message: "Income summary fetched",
    data: {
      year,
      month,
      totalIncome,
      breakdown,
      monthly,
    },
  });
});

export const getUsername = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  if (!userId) throw new CustomError("User not logged in", 401);
  const username = req.body.username;
  const user = await UserModel.findOne({ username });
  if (!user) throw new CustomError("User not found", 404);
  res.status(200).json({
    success: true,
    data: { username: user.username, name: user.name },
  });
});

export const getP2PHistory = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  if (!userId) throw new CustomError("User not found", 404);

  // ✅ Find all transactions where user is either sender or receiver
  const p2pHistory = await P2PTransferHistory.find({
    $or: [{ senderId: userId }, { receiverId: userId }],
  }).sort({ createdAt: -1 });

  if (!p2pHistory || p2pHistory.length === 0)
    throw new CustomError("P2P History not found", 404);

  return res.status(200).json({
    success: true,
    message: "P2P History fetched successfully",
    data: p2pHistory,
  });
});

export const getMyBinaryTree = async (req, res) => {
  try {
    const userId = req.user._id;
    const tree = await buildBinaryTree(userId);
    res.status(200).json({
      success: true,
      tree,
    });
  } catch (error) {
    console.error("Error in getMyBinaryTree:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

export const getBinaryTreeByUserId = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res
        .status(400)
        .json({ success: false, message: "userId required" });
    }

    const tree = await buildBinaryTree(userId);

    res.status(200).json({
      success: true,
      parent: userId,
      tree,
    });
  } catch (error) {
    console.error("Error in getBinaryTreeByUserId:", error);
    res.status(500).json({ success: false, message: "Server Error" });
  }
};

const buildBinaryTree = async (userId) => {
  const user = await UserModel.findById(userId).select(
    "username referralCode referedUsers walletAddress totalInvestment position rank left right",
  );

  if (!user) return null;

  // ✅ Recursively build left & right subtree
  const leftChild = user.left ? await buildBinaryTree(user.left) : null;
  const rightChild = user.right ? await buildBinaryTree(user.right) : null;

  return {
    id: user._id,
    username: user.username,
    referralCode: user.referralCode,
    walletAddress: user.walletAddress,
    totalInvestment: user.totalInvestment,
    position: user.position,
    rank: user.rank,
    left: leftChild,
    right: rightChild,
    totalDirectTeam: user.referedUsers.length,
  };
};

export const getUserLeftRight = asyncHandler(async (req, res) => {
  const userId = req.params.userId;

  if (!mongoose.isValidObjectId(userId)) {
    throw new CustomError("Invalid user ID", 400);
  }

  const user = await UserModel.findById(userId).select("left right").populate({
    path: "left right",
    select:
      "username referralCode walletAddress totalInvestment position rank isVerified createdAt",
  });

  // ✅ Not found check
  if (!user) {
    throw new CustomError("User not found", 404);
  }

  // ✅ Return both sides
  return res.status(200).json({
    success: true,
    left: user.left || null,
    right: user.right || null,
  });
});

export const myDirectUsers = asyncHandler(async (req, res) => {
  const userId = req.params.userId;
  if (!userId) throw new CustomError("User not found", 404);
  const users = await UserModel.findById(userId)
    .populate(
      "referedUsers",
      "name username referedUsers  isVerified createdAt position totalInvestment rank business left right",
    )
    .select(
      "name username totalInvestment rank business isVerified createdAt position referedUsers",
    );
  if (!users) throw new CustomError("User not found", 404);

  return res.status(200).json({ success: true, data: users });
});

const getSubtreeUsers = async (rootUserId) => {
  if (!rootUserId) return [];

  const tree = await getTree(rootUserId);
  if (!tree.success) return [];

  const ids = tree.tree.slice(1).map((u) => u._id); // sirf ids
  // ab sab users ka full info fetch karo
  const users = await UserModel.find({ _id: { $in: ids } })
    .select("_id isVerified activeItself")
    .lean();

  return users;
};
// export const getUnilevelTeamWithLeg = async (rootUserId) => {
//   if (!rootUserId) return [];

//   const root = await UserModel.findById(rootUserId)
//     .select("_id referedUsers")
//     .lean();

//   if (!root?.referedUsers?.length) return [];

//   const visited = new Set([rootUserId.toString()]);
//   const team = [];

//   // queue items: { userId, leg }
//   const queue = [];

//   // 🔥 Step-1: root ke directs ko push karo (leg = unka position)
//   const directUsers = await UserModel.find(
//     { _id: { $in: root.referedUsers } },
//     "_id referedUsers position isVerified activeItself totalInvestment leftTeam rightTeam adminLeftBusiness adminRightBusiness activeByPin",
//   ).lean();

//   for (const child of directUsers) {
//     const key = child._id.toString();
//     if (visited.has(key)) continue;
//     visited.add(key);

//     const finalLeg = child.position === "right" ? "right" : "left";

//     team.push({
//       _id: child._id,
//       leg: finalLeg,
//       isVerified: child.isVerified,
//       activeItself: child.activeItself,
//       totalInvestment: child.totalInvestment,
//       leftTeam: child.leftTeam,
//       rightTeam: child.rightTeam,
//       adminLeftBusiness: child.adminLeftBusiness,
//       adminRightBusiness: child.adminRightBusiness,
//       activeByPin: child.activeByPin,
//     });

//     queue.push({ userId: child._id, leg: finalLeg });
//   }

//   // 🔥 Step-2: BFS levels in batches
//   for (let i = 0; i < queue.length; i++) {
//     const { userId, leg } = queue[i];

//     const parent = await UserModel.findById(userId)
//       .select("_id referedUsers")
//       .lean();

//     if (!parent?.referedUsers?.length) continue;

//     // batch fetch children
//     const children = await UserModel.find(
//       { _id: { $in: parent.referedUsers } },
//       "_id referedUsers position isVerified activeItself totalInvestment leftTeam rightTeam adminLeftBusiness adminRightBusiness activeByPin",
//     ).lean();

//     for (const child of children) {
//       const key = child._id.toString();
//       if (visited.has(key)) continue;
//       visited.add(key);

//       // ✅ IMPORTANT: child ka leg inherit hoga (root leg fixed)
//       const finalLeg = leg;

//       team.push({
//         _id: child._id,
//         leg: finalLeg,
//         isVerified: child.isVerified,
//         activeItself: child.activeItself,
//         totalInvestment: child.totalInvestment,
//         leftTeam: child.leftTeam,
//         rightTeam: child.rightTeam,
//         adminLeftBusiness: child.adminLeftBusiness,
//         adminRightBusiness: child.adminRightBusiness,
//         activeByPin: child.activeByPin,
//       });

//       queue.push({ userId: child._id, leg: finalLeg });
//     }
//   }

//   return team;
// };

export const getUnilevelTeamWithLeg = async (rootUserId) => {
  if (!rootUserId) return [];

  // ✅ Step-1: Root fetch karo
  const root = await UserModel.findById(rootUserId)
    .select("_id referedUsers")
    .lean();

  if (!root?.referedUsers?.length) return [];

  const visited = new Set([rootUserId.toString()]);
  const team = [];

  // ✅ Step-2: Pehle level = root ke directs
  // leg track karne ke liye: Map<childId, leg>
  let currentLevelIds = root.referedUsers; // sirf IDs queue mein
  const legMap = new Map(); // userId -> leg (set karo jab direct milta hai)

  // Root ke directs ka leg baad mein position se milega — placeholder
  // (neeche batch fetch mein position se set karenge)

  while (currentLevelIds.length > 0) {
    // ✅ EK QUERY — poore level ke saare users ek saath
    const users = await UserModel.find(
      { _id: { $in: currentLevelIds } },
      "_id referedUsers position isVerified activeItself totalInvestment leftTeam rightTeam adminLeftBusiness adminRightBusiness activeByPin",
    ).lean();

    const nextLevelIds = [];

    for (const user of users) {
      const key = user._id.toString();
      if (visited.has(key)) continue;
      visited.add(key);

      // Leg determine karo:
      // - Agar legMap mein hai = parent se inherit kiya
      // - Nahi hai = root ka direct => position se lo
      const leg = legMap.has(key)
        ? legMap.get(key)
        : user.position === "right"
          ? "right"
          : "left";

      team.push({
        _id: user._id,
        leg,
        isVerified: user.isVerified,
        activeItself: user.activeItself,
        totalInvestment: user.totalInvestment,
        leftTeam: user.leftTeam,
        rightTeam: user.rightTeam,
        adminLeftBusiness: user.adminLeftBusiness,
        adminRightBusiness: user.adminRightBusiness,
        activeByPin: user.activeByPin,
      });

      // Is user ke children ke liye leg inherit karао
      for (const childId of user.referedUsers ?? []) {
        const cid = childId.toString();
        if (visited.has(cid)) continue;
        legMap.set(cid, leg); // ✅ child inherit karega parent ka leg
        nextLevelIds.push(childId);
      }
    }

    currentLevelIds = nextLevelIds;
  }

  return team;
};
const getInvestmentStats = async ({ ids, startOfMonth, endOfMonth }) => {
  if (!ids?.length) {
    return {
      lifetimeTotal: 0,
      monthTotal: 0,
      monthInvestors: [],
    };
  }

  const [r] = await InvestmentModel.aggregate([
    {
      $match: {
        userId: { $in: ids },
        status: "active",
      },
    },
    {
      $group: {
        _id: null,

        // lifetime sum
        lifetimeTotal: { $sum: "$investmentAmount" },

        // current month sum
        monthTotal: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gte: ["$createdAt", startOfMonth] },
                  { $lte: ["$createdAt", endOfMonth] },
                ],
              },
              "$investmentAmount",
              0,
            ],
          },
        },

        // current month investors (unique)
        monthInvestors: {
          $addToSet: {
            $cond: [
              {
                $and: [
                  { $gte: ["$createdAt", startOfMonth] },
                  { $lte: ["$createdAt", endOfMonth] },
                ],
              },
              "$userId",
              "$$REMOVE",
            ],
          },
        },
      },
    },
  ]);

  return {
    lifetimeTotal: r?.lifetimeTotal || 0,
    monthTotal: r?.monthTotal || 0,
    monthInvestors: r?.monthInvestors || [],
  };
};
const getMonthRange = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
  const end = new Date(next.getTime() - 1);
  return { start, end };
};

const sumInvestments = async ({ ids, start, end }) => {
  if (!ids?.length)
    return { lifetimeTotal: 0, monthTotal: 0, monthInvestors: [] };

  const [r] = await InvestmentModel.aggregate([
    { $match: { userId: { $in: ids }, status: "active" } },
    {
      $group: {
        _id: null,
        lifetimeTotal: { $sum: "$investmentAmount" },
        monthTotal: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gte: ["$createdAt", start] },
                  { $lte: ["$createdAt", end] },
                ],
              },
              "$investmentAmount",
              0,
            ],
          },
        },
        monthInvestors: {
          $addToSet: {
            $cond: [
              {
                $and: [
                  { $gte: ["$createdAt", start] },
                  { $lte: ["$createdAt", end] },
                ],
              },
              "$userId",
              "$$REMOVE",
            ],
          },
        },
      },
    },
  ]);

  return {
    lifetimeTotal: r?.lifetimeTotal || 0,
    monthTotal: r?.monthTotal || 0,
    monthInvestors: r?.monthInvestors || [],
  };
};

// ============================================================
// OPTIMIZED: Poori tree ek baar mein fetch karo
// ============================================================
const getFullTreeMap = async (rootUserId) => {
  // Single BFS — saare users ek saath fetch karo batch mein
  const rootStr = rootUserId.toString();

  const allUsersMap = new Map(); // userId -> user doc
  const childrenMap = new Map(); // parentId -> [childIds]

  let currentLevelIds = [rootUserId];
  const visited = new Set([rootStr]);

  while (currentLevelIds.length > 0) {
    // ✅ Ek batch mein saare users fetch karo
    const users = await UserModel.find(
      { _id: { $in: currentLevelIds } },
      "_id referedUsers",
    ).lean();

    const nextLevelIds = [];

    for (const user of users) {
      const uid = user._id.toString();
      allUsersMap.set(uid, user);
      childrenMap.set(uid, []);

      for (const childId of user.referedUsers ?? []) {
        const cid = childId.toString();
        if (visited.has(cid)) continue;
        visited.add(cid);

        // Parent-child mapping
        if (!childrenMap.has(uid)) childrenMap.set(uid, []);
        childrenMap.get(uid).push(cid);

        nextLevelIds.push(childId);
      }
    }

    currentLevelIds = nextLevelIds;
  }

  return { allUsersMap, childrenMap, visited };
};

// ============================================================
// OPTIMIZED: Ek direct ki poori subtree ke IDs nikalo (in-memory)
// ============================================================
const getSubtreeIds = (directId, childrenMap) => {
  const ids = [];
  const stack = [directId.toString()];

  while (stack.length > 0) {
    const curr = stack.pop();
    ids.push(curr);
    const children = childrenMap.get(curr) ?? [];
    for (const child of children) stack.push(child);
  }

  return ids;
};

// ============================================================
// OPTIMIZED: Saare IDs ke investments EK query mein fetch karo
// ============================================================
// ============================================================
// OPTIMIZED sumInvestmentsBulk — sumInvestments se match karta
// ============================================================
const sumInvestmentsBulk = async (allIds, start, end) => {
  if (!allIds?.length) return { lifetimeMap: new Map(), monthMap: new Map() };

  // String IDs → ObjectId
  const objectIds = [...new Set(allIds)].map(
    (id) => new mongoose.Types.ObjectId(id),
  );

  // ✅ Sirf 1 aggregate query — lifetime + month dono ek saath
  const docs = await InvestmentModel.aggregate([
    {
      $match: {
        userId: { $in: objectIds },
        status: "active", // ✅ sumInvestments wala filter
      },
    },
    {
      $group: {
        _id: "$userId",
        lifetimeTotal: { $sum: "$investmentAmount" }, // ✅ sahi field name
        monthTotal: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gte: ["$createdAt", start] },
                  { $lte: ["$createdAt", end] },
                ],
              },
              "$investmentAmount",
              0,
            ],
          },
        },
      },
    },
  ]);

  const lifetimeMap = new Map(
    docs.map((d) => [d._id.toString(), d.lifetimeTotal]),
  );
  const monthMap = new Map(docs.map((d) => [d._id.toString(), d.monthTotal]));

  return { lifetimeMap, monthMap };
};

// ============================================================
// MAIN CONTROLLER — cleaned + stronger/weaker fixed
// ============================================================
export const getBusinessDetails = asyncHandler(async (req, res) => {
  const userId = req.user?._id;
  if (!userId) throw new CustomError("User not found", 404);

  const user = await UserModel.findById(userId)
    .select("referedUsers business")
    .lean();

  if (!user) throw new CustomError("User not found", 404);

  const directIds = user.referedUsers ?? [];
  const { start: startOfMonth, end: endOfMonth } = getMonthRange();

  // ✅ Ek hi BFS — poori tree + left/right dono
  const unilevelTeam = await getUnilevelTeamWithLeg(userId);
  const leftTeam = unilevelTeam.filter((u) => u.leg === "left");
  const rightTeam = unilevelTeam.filter((u) => u.leg === "right");

  // ✅ Left/Right investment — existing sumInvestments (unchanged)
  const [leftInv, rightInv] = await Promise.all([
    sumInvestments({
      ids: leftTeam.map((u) => u._id),
      start: startOfMonth,
      end: endOfMonth,
    }),
    sumInvestments({
      ids: rightTeam.map((u) => u._id),
      start: startOfMonth,
      end: endOfMonth,
    }),
  ]);

  // ✅ Stronger/Weaker — har direct ki subtree build karo in-memory
  // childrenMap banao unilevelTeam + root.referedUsers se
  const childrenMap = new Map();

  // Root ke directs seed karo
  for (const directId of directIds) {
    childrenMap.set(directId.toString(), []);
  }

  // Poori team se parent->children map banao
  // (getUnilevelTeamWithLeg mein referedUsers nahi hai — userId se fetch karna hoga)
  // Instead: unilevelTeam ke _id se subtree assign karo via leg grouping per direct

  // Simpler approach: har direct ke liye unilevelTeam se uski subtree nikalo
  // Direct ke leg se nahi — direct ke _id se track karna hoga
  // So: getFullTreeMap use karo (lightweight — sirf _id + referedUsers)
  const { childrenMap: fullChildrenMap } = await getFullTreeMap(userId);

  const perDirectSubtrees = directIds.map((directId) => ({
    directId: directId.toString(),
    subtreeIds: getSubtreeIds(directId.toString(), fullChildrenMap),
  }));

  // Saare subtree IDs flatten karo
  const allFlatIds = [
    ...new Set(perDirectSubtrees.flatMap((d) => d.subtreeIds)),
  ];

  // ✅ Sirf 1 query — saare IDs ka lifetime + month ek saath
  const { lifetimeMap, monthMap } = await sumInvestmentsBulk(
    allFlatIds,
    startOfMonth,
    endOfMonth,
  );

  // In-memory: har direct ka total
  const perDirectBusiness = perDirectSubtrees.map(
    ({ directId, subtreeIds }) => ({
      directId,
      lifetimeTotal: subtreeIds.reduce(
        (sum, id) => sum + (lifetimeMap.get(id) ?? 0),
        0,
      ),
      monthTotal: subtreeIds.reduce(
        (sum, id) => sum + (monthMap.get(id) ?? 0),
        0,
      ),
    }),
  );

  // Stronger = sabse zyada lifetime wala, Weaker = baaki sab
  let strongerLifetime = 0,
    weakerLifetime = 0;
  let strongerMonth = 0,
    weakerMonth = 0;

  if (perDirectBusiness.length > 0) {
    const strongest = perDirectBusiness.reduce((max, curr) =>
      curr.lifetimeTotal > max.lifetimeTotal ? curr : max,
    );

    strongerLifetime = strongest.lifetimeTotal;
    strongerMonth = strongest.monthTotal;

    perDirectBusiness.forEach((d) => {
      if (d.directId !== strongest.directId) {
        weakerLifetime += d.lifetimeTotal;
        weakerMonth += d.monthTotal;
      }
    });
  }

  const matched = user.business?.matchedBusiness ?? 0;

  return res.status(200).json({
    success: true,
    data: {
      // ── Team counts ──────────────────────────────────
      totalDirect: directIds.length,
      totalLeftTeam: leftTeam.length,
      totalRightTeam: rightTeam.length,
      totalTeams: unilevelTeam.length,
      totalActiveLeft: leftTeam.filter((u) => u.activeItself).length,
      totalActiveRight: rightTeam.filter((u) => u.activeItself).length,

      // ── Left / Right business ────────────────────────
      totalLeftBusiness: leftInv.lifetimeTotal,
      totalRightBusiness: rightInv.lifetimeTotal,
      totalBusiness: leftInv.lifetimeTotal + rightInv.lifetimeTotal,
      currentMonthLeftBusiness: leftInv.monthTotal,
      currentMonthRightBusiness: rightInv.monthTotal,
      currentMonthTotalBusiness: leftInv.monthTotal + rightInv.monthTotal,

      // ── Carry forward ────────────────────────────────
      carryForwardLeft: Math.max(leftInv.lifetimeTotal - matched, 0),
      carryForwardRight: Math.max(rightInv.lifetimeTotal - matched, 0),

      // ── Stronger / Weaker (lifetime) ─────────────────
      strongerBusiness: strongerLifetime,
      weakerBusiness: weakerLifetime,

      // ── Stronger / Weaker (current month) ────────────
      monthlyStrongerBusiness: strongerMonth,
      monthlyWeakerBusiness: weakerMonth,

      range: { startOfMonth, endOfMonth },
    },
  });
});
// export const getBusinessDetails = asyncHandler(async (req, res) => {
//   const userId = req.user?._id;
//   if (!userId) throw new CustomError("User not found", 404);

//   const user = await UserModel.findById(userId)
//     .select("referedUsers business")
//     .lean();

//   if (!user) throw new CustomError("User not found", 404);

//   // ✅ 1) Unilevel traverse (referredUsers)
//   const unilevelTeam = await getUnilevelTeamWithLeg(userId);

//   const leftTeam = unilevelTeam.filter((u) => u.leg === "left");
//   const rightTeam = unilevelTeam.filter((u) => u.leg === "right");

//   const leftIds = leftTeam.map((u) => u._id);
//   const rightIds = rightTeam.map((u) => u._id);

//   // ✅ 2) Month range
//   const { start: startOfMonth, end: endOfMonth } = getMonthRange();

//   // ✅ 3) Investment stats (parallel)
//   const [leftInv, rightInv] = await Promise.all([
//     sumInvestments({ ids: leftIds, start: startOfMonth, end: endOfMonth }),
//     sumInvestments({ ids: rightIds, start: startOfMonth, end: endOfMonth }),
//   ]);

//   // ✅ 4) Active counts (same logic as yours)
//   const totalActiveLeft = leftTeam.filter((u) => u.activeItself).length;

//   const totalActiveRight = rightTeam.filter((u) => u.activeItself).length;

//   const matched = user.business?.matchedBusiness ?? 0;
//   const carryForwardLeft = Math.max(leftInv.lifetimeTotal - matched, 0);
//   const carryForwardRight = Math.max(rightInv.lifetimeTotal - matched, 0);

//   return res.status(200).json({
//     success: true,
//     data: {
//       // Lifetime
//       totalLeftBusiness: leftInv.lifetimeTotal,
//       totalRightBusiness: rightInv.lifetimeTotal,
//       totalBusiness: leftInv.lifetimeTotal + rightInv.lifetimeTotal,

//       // Current Month
//       currentMonthLeftBusiness: leftInv.monthTotal,
//       currentMonthRightBusiness: rightInv.monthTotal,
//       currentMonthTotalBusiness: leftInv.monthTotal + rightInv.monthTotal,

//       // Team counts
//       totalLeftTeam: leftTeam.length,
//       totalRightTeam: rightTeam.length,
//       totalTeams: unilevelTeam.length,

//       // Active team
//       totalActiveLeft,
//       totalActiveRight,

//       // Direct referrals
//       totalDirect: user.referedUsers?.length || 0,

//       // Carry forward (optional)
//       carryForwardLeft,
//       carryForwardRight,

//       // Debug investors list
//       leftInvestors: leftInv.monthInvestors,
//       rightInvestors: rightInv.monthInvestors,

//       range: { startOfMonth, endOfMonth },
//     },
//   });
// });

// export const getBusinessDetails = asyncHandler(async (req, res) => {
//   const userId = req.user?._id;
//   if (!userId) throw new CustomError("User not found", 404);

//   const user = await UserModel.findById(userId)
//     .select("left right referedUsers business")
//     .lean();

//   if (!user) throw new CustomError("User not found", 404);

//   // Month range
//   const startOfMonth = new Date();
//   startOfMonth.setDate(1);
//   startOfMonth.setHours(0, 0, 0, 0);

//   const endOfMonth = new Date(startOfMonth);
//   endOfMonth.setMonth(endOfMonth.getMonth() + 1);
//   endOfMonth.setDate(0);
//   endOfMonth.setHours(23, 59, 59, 999);

//   // Left/Right team meta in parallel
//   const [leftMeta, rightMeta] = await Promise.all([
//     getTeamMeta(user.left),
//     getTeamMeta(user.right),
//   ]);

//   // Investment stats in parallel (1 agg per side)
//   const [leftInv, rightInv] = await Promise.all([
//     getInvestmentStats({ ids: leftMeta.ids, startOfMonth, endOfMonth }),
//     getInvestmentStats({ ids: rightMeta.ids, startOfMonth, endOfMonth }),
//   ]);

//   const matchedBusiness = user.business?.matchedBusiness || 0;

//   const carryForwardLeft = Math.max(leftInv.lifetimeTotal - matchedBusiness, 0);
//   const carryForwardRight = Math.max(
//     rightInv.lifetimeTotal - matchedBusiness,
//     0,
//   );

//   return res.status(200).json({
//     success: true,
//     data: {
//       // Lifetime
//       totalLeftBusiness: leftInv.lifetimeTotal,
//       totalRightBusiness: rightInv.lifetimeTotal,
//       totalBusiness: leftInv.lifetimeTotal + rightInv.lifetimeTotal,

//       // Current month
//       currentMonthLeftBusiness: leftInv.monthTotal,
//       currentMonthRightBusiness: rightInv.monthTotal,
//       currentMonthTotalBusiness: leftInv.monthTotal + rightInv.monthTotal,

//       // Team counts
//       totalLeftTeam: leftMeta.teamSize,
//       totalRightTeam: rightMeta.teamSize,
//       totalTeams: leftMeta.teamSize + rightMeta.teamSize,

//       // Active team
//       totalActiveLeft: leftMeta.activeCount,
//       totalActiveRight: rightMeta.activeCount,

//       // Direct referrals
//       totalDirect: user.referedUsers?.length || 0,

//       // Carry forward
//       carryForwardLeft,
//       carryForwardRight,

//       // Debug investors list
//       leftInvestors: leftInv.monthInvestors,
//       rightInvestors: rightInv.monthInvestors,
//     },
//   });
// });

// export const getBusinessDetails = asyncHandler(async (req, res) => {
//   try {
//     const userId = req.user?._id;
//     if (!userId) {
//       throw new CustomError("User not found", 404);
//     }

//     // ✅ Current user basic details
//     const user = await UserModel.findById(userId)
//       .select(
//         "left right referedUsers business isVerified activeItself createdAt",
//       )
//       .lean();

//     if (!user) {
//       throw new CustomError("User not found", 404);
//     }

//     // -------------------------------------------------
//     // 1️⃣ Build Left & Right Team (ROOT + DESCENDANTS)
//     // -------------------------------------------------

//     // 🔹 Left side
//     let leftTeam = [];
//     if (user.left) {
//       const leftRootUser = await UserModel.findById(user.left)
//         .select("_id isVerified activeItself")
//         .lean();

//       const leftDescendants = await getSubtreeUsers(user.left); // should return only children
//       // include root + descendants
//       leftTeam = [
//         ...(leftRootUser ? [leftRootUser] : []),
//         ...(Array.isArray(leftDescendants) ? leftDescendants : []),
//       ];
//     }

//     // 🔹 Right side
//     let rightTeam = [];
//     if (user.right) {
//       const rightRootUser = await UserModel.findById(user.right)
//         .select("_id isVerified activeItself")
//         .lean();

//       const rightDescendants = await getSubtreeUsers(user.right);
//       rightTeam = [
//         ...(rightRootUser ? [rightRootUser] : []),
//         ...(Array.isArray(rightDescendants) ? rightDescendants : []),
//       ];
//     }

//     // ✅ Exclude self from both teams (safety)
//     const userIdStr = userId.toString();

//     const leftTeamIds = leftTeam
//       .filter((u) => u && u._id && u._id.toString() !== userIdStr)
//       .map((u) => u._id);

//     const rightTeamIds = rightTeam
//       .filter((u) => u && u._id && u._id.toString() !== userIdStr)
//       .map((u) => u._id);

//     // -------------------------------------------------
//     // 2️⃣ Date Range for CURRENT MONTH
//     // -------------------------------------------------
//     const startOfMonth = new Date();
//     startOfMonth.setDate(1);
//     startOfMonth.setHours(0, 0, 0, 0);

//     const endOfMonth = new Date(startOfMonth);
//     endOfMonth.setMonth(endOfMonth.getMonth() + 1);
//     endOfMonth.setDate(0);
//     endOfMonth.setHours(23, 59, 59, 999);

//     // -------------------------------------------------
//     // 3️⃣ Aggregation Helper (Lifetime + Optional Date)
//     // -------------------------------------------------
//     const sumInvestments = async (ids, dateFilter = {}) => {
//       if (!ids || ids.length === 0) {
//         return { total: 0, investors: [] };
//       }

//       const pipeline = [
//         {
//           $match: {
//             userId: { $in: ids },
//             ...dateFilter, // can be empty
//             status: "active", // optional, but usually you only count active investments
//           },
//         },
//         {
//           $group: {
//             _id: null,
//             total: { $sum: "$investmentAmount" },
//             investors: { $addToSet: "$userId" },
//           },
//         },
//       ];

//       const result = await InvestmentModel.aggregate(pipeline);

//       return {
//         total: result[0]?.total || 0,
//         investors: result[0]?.investors || [],
//       };
//     };

//     // -------------------------------------------------
//     // 4️⃣ Lifetime Business (NO DATE FILTER)
//     //     Rule A – count ALL investments of current team users
//     // -------------------------------------------------
//     const leftLifetime = await sumInvestments(leftTeamIds);
//     const rightLifetime = await sumInvestments(rightTeamIds);

//     // -------------------------------------------------
//     // 5️⃣ Current Month Business (DATE FILTERED)
//     // -------------------------------------------------
//     const dateCondition = {
//       createdAt: { $gte: startOfMonth, $lte: endOfMonth },
//     };

//     const leftCurrent = await sumInvestments(leftTeamIds, dateCondition);
//     const rightCurrent = await sumInvestments(rightTeamIds, dateCondition);

//     // -------------------------------------------------
//     // 6️⃣ Active Users Count
//     // -------------------------------------------------
//     const totalActiveLeft = leftTeam.filter((u) => u?.activeItself).length;
//     const totalActiveRight = rightTeam.filter((u) => u?.activeItself).length;

//     // -------------------------------------------------
//     // 7️⃣ Carry Forward Logic
//     //     Using lifetime business - matchedBusiness
//     // -------------------------------------------------
//     const matchedBusiness = user.business?.matchedBusiness || 0;

//     const carryForwardLeft = Math.max(leftLifetime.total - matchedBusiness, 0);
//     const carryForwardRight = Math.max(
//       rightLifetime.total - matchedBusiness,
//       0,
//     );

//     // -------------------------------------------------
//     // 8️⃣ Final Response
//     // -------------------------------------------------
//     return res.status(200).json({
//       success: true,
//       data: {
//         // Lifetime business (A rule – all investments of team)
//         totalLeftBusiness: leftLifetime.total,
//         totalRightBusiness: rightLifetime.total,
//         totalBusiness: leftLifetime.total + rightLifetime.total,

//         // Current month business
//         currentMonthLeftBusiness: leftCurrent.total,
//         currentMonthRightBusiness: rightCurrent.total,
//         currentMonthTotalBusiness: leftCurrent.total + rightCurrent.total,

//         // Team counts
//         totalLeftTeam: leftTeam.length,
//         totalRightTeam: rightTeam.length,
//         totalTeams: leftTeam.length + rightTeam.length,

//         // Active team
//         totalActiveLeft,
//         totalActiveRight,

//         // Direct referrals
//         totalDirect: user.referedUsers?.length || 0,

//         // Carry forward
//         carryForwardLeft,
//         carryForwardRight,

//         // Debug / investors list for current month
//         leftInvestors: leftCurrent.investors,
//         rightInvestors: rightCurrent.investors,
//       },
//     });
//   } catch (err) {
//     console.error("❌ Error in getBusinessDetails:", err);
//     return res
//       .status(500)
//       .json({ success: false, message: err.message || "Server error" });
//   }
// });
export const getPackageWalletHistory = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  if (!userId) throw new CustomError("User not found", 404);

  const packageWalletHistory = await PackageWallet.find({ userId })
    .populate("userId", "name username")
    .sort({ createdAt: -1 });

  if (!packageWalletHistory || packageWalletHistory.length === 0)
    throw new CustomError("No package wallet history found", 404);

  return res.status(200).json({
    success: true,
    message: "Package wallet history fetched",
    data: packageWalletHistory,
  });
});

export const sendOtpForWithdrawal = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  if (!isWithdrawalDay()) throw new CustomError(WITHDRAWAL_DAYS_MESSAGE, 400);

  const user = await UserModel.findById(userId);
  if (!user) throw new CustomError("User not found", 404);

  const otp = Math.floor(1000 + Math.random() * 9000).toString();

  user.otp = otp;
  user.otpExpiresAt = Date.now() + 5 * 60 * 1000;
  await user.save();

  // ✅ Send using clean reusable function
  await sendWithdrawOtpEmail(user.email, user.username, otp);

  return res.status(200).json({
    success: true,
    message: "OTP sent successfully",
  });
});

export const swapMainToPackage = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const amount = req.body.amount;
  if (!userId) throw new CustomError("User not found", 404);

  const user = await UserModel.findById(userId);
  if (!user) throw new CustomError("User not found", 404);

  if (user.mainWallet < Number(amount)) {
    throw new CustomError("Insufficient balance in main wallet", 400);
  }

  user.mainWallet -= Number(amount);
  user.packageWallet += Number(amount);
  await user.save();

  return res.status(200).json({
    success: true,
    message: "Main wallet swapped to package wallet",
  });
});

// export const isInMyUnilevelTeam = async (senderId, receiverId) => {
//   const team = await getUnilevelTeamWithLeg(senderId);
//   if (!team?.length) return false;

//   return team.some((m) => String(m._id) === String(receiverId));
// };
// export const P2PTransfer = asyncHandler(async (req, res) => {
//   const session = await mongoose.startSession();
//   session.startTransaction();

//   try {
//     const senderId = req.user._id;
//     const { receiverUsername, type } = req.body;
//     const amount = Number(req.body.amount);

//     if (!receiverUsername || !amount) {
//       throw new CustomError("Receiver username and amount are required", 400);
//     }

//     if (Number.isNaN(amount))
//       throw new CustomError("Amount must be a number", 400);
//     if (amount <= 0) throw new CustomError("Invalid amount", 400);

//     if (!["mainWallet", "packageWallet"].includes(type)) {
//       throw new CustomError("Invalid wallet type", 400);
//     }

//     // ================= FETCH USERS =================
//     const sender = await UserModel.findById(senderId).session(session);
//     if (!sender) throw new CustomError("Sender not found", 404);

//     const receiver = await UserModel.findOne({
//       username: receiverUsername,
//     }).session(session);
//     if (!receiver) throw new CustomError("Receiver not found", 404);

//     if (String(sender._id) === String(receiver._id)) {
//       throw new CustomError("Cannot send P2P to yourself", 400);
//     }

//     // ================= ✅ UNILEVEL NETWORK VALIDATION =================
//     // ✅ Only allow inside sender's unilevel downline team (left/right legs)
//     const isAllowed = await isInMyUnilevelTeam(sender._id, receiver._id);

//     if (!isAllowed) {
//       throw new CustomError(
//         "You can send P2P only to users in your Unilevel downline (left/right team).",
//         400,
//       );
//     }

//     if (type === "mainWallet") {
//       if (Number(sender.mainWallet || 0) < amount) {
//         throw new CustomError("Insufficient balance in main wallet", 400);
//       }
//       sender.mainWallet = Number(sender.mainWallet || 0) - amount;

//       receiver.packageWallet = Number(receiver.packageWallet || 0) + amount;
//     }

//     if (type === "packageWallet") {
//       if (Number(sender.packageWallet || 0) < amount) {
//         throw new CustomError("Insufficient balance in package wallet", 400);
//       }
//       sender.packageWallet = Number(sender.packageWallet || 0) - amount;

//       receiver.packageWallet = Number(receiver.packageWallet || 0) + amount;
//     }

//     await sender.save({ session });
//     await receiver.save({ session });

//     const txHash = "0x" + crypto.randomBytes(16).toString("hex");

//     await P2PTransferHistory.create(
//       [
//         {
//           senderId: sender._id,
//           receiverId: receiver._id,
//           senderUsername: sender.username,
//           receiverUsername: receiver.username,
//           amount,
//           txHash,
//           type,
//           createdAt: new Date(),
//         },
//       ],
//       { session },
//     );

//     await session.commitTransaction();
//     session.endSession();

//     return res.status(200).json({
//       success: true,
//       message: "P2P transfer completed successfully.",
//       data: {
//         txHash,
//         from: sender.username,
//         to: receiver.username,
//         amount,
//         senderMainWallet: sender.mainWallet,
//         senderPackageWallet: sender.packageWallet,
//         receiverPackageWallet: receiver.packageWallet,
//       },
//     });
//   } catch (error) {
//     await session.abortTransaction();
//     session.endSession();
//     throw new CustomError(
//       error.message || "Error during P2P transfer",
//       error.statusCode || 500,
//     );
//   }
// });

// export const P2PTransfer = asyncHandler(async (req, res) => {
//   const session = await mongoose.startSession();
//   session.startTransaction();

//   try {
//     const senderId = req.user._id;
//     const { receiverUsername, type } = req.body;
//     const amount = Number(req.body.amount);

//     // ================= BASIC VALIDATION =================

//     if (!receiverUsername || !amount)
//       throw new CustomError("Receiver username and amount are required", 400);

//     if (isNaN(amount)) throw new CustomError("Amount must be a number", 400);
//     if (amount <= 0) throw new CustomError("Invalid amount", 400);

//     if (!["mainWallet", "packageWallet"].includes(type)) {
//       throw new CustomError("Invalid wallet type", 400);
//     }

//     // ================= FETCH USERS =================

//     const sender = await UserModel.findById(senderId).session(session);
//     if (!sender) throw new CustomError("Sender not found", 404);

//     const receiver = await UserModel.findOne({
//       username: receiverUsername,
//     }).session(session);

//     if (!receiver) throw new CustomError("Receiver not found", 404);

//     if (String(sender._id) === String(receiver._id)) {
//       throw new CustomError("Cannot send P2P to yourself", 400);
//     }

//     // ================= ✅ NETWORK VALIDATION =================

//     const isValidUpline = await isInUplineSameSide(sender._id, receiver._id);

//     const isValidDownline = await isInDownlineFull(sender._id, receiver._id);

//     if (!isValidUpline && !isValidDownline) {
//       throw new CustomError(
//         "You can send P2P only to same side Upline or anyone in your Downline",
//         400,
//       );
//     }

//     // ================= ✅ WALLET DEDUCTION =================

//     if (type === "mainWallet") {
//       if (sender.mainWallet < amount)
//         throw new CustomError("Insufficient balance in main wallet", 400);

//       sender.mainWallet -= amount;
//       receiver.packageWallet += amount;
//     }

//     if (type === "packageWallet") {
//       if (sender.packageWallet < amount)
//         throw new CustomError("Insufficient balance in package wallet", 400);

//       sender.packageWallet -= amount;
//       receiver.packageWallet += amount;
//     }

//     await sender.save({ session });
//     await receiver.save({ session });

//     // ================= ✅ TX HISTORY =================

//     const txHash = "0x" + crypto.randomBytes(16).toString("hex");

//     await P2PTransferHistory.create(
//       [
//         {
//           senderId: sender._id,
//           receiverId: receiver._id,
//           senderUsername: sender.username,
//           receiverUsername: receiver.username,
//           amount,
//           txHash,
//           type,
//           createdAt: new Date(),
//         },
//       ],
//       { session },
//     );

//     // ================= ✅ COMMIT =================

//     await session.commitTransaction();
//     session.endSession();

//     return res.status(200).json({
//       success: true,
//       message: "P2P transfer completed successfully.",
//       data: {
//         txHash,
//         from: sender.username,
//         to: receiver.username,
//         amount,
//         senderMainWallet: sender.mainWallet,
//         senderPackageWallet: sender.packageWallet,
//         receiverPackageWallet: receiver.packageWallet,
//       },
//     });
//   } catch (error) {
//     await session.abortTransaction();
//     session.endSession();
//     throw new CustomError(error.message || "Error during P2P transfer", 500);
//   }
// });

// export const isInMyUnilevelTeam = async (senderId, receiverId, session) => {
//   const team = await getUnilevelTeamWithLeg(senderId, session);

//   if (!team?.length) return false;

//   return team.some((member) => String(member._id) === String(receiverId));
// };

// export const isInMyUpline = async (senderId, receiverId, session) => {
//   let currentUser = await UserModel.findById(senderId)
//     .select("sponsorId")
//     .session(session);

//   while (currentUser?.sponsorId) {
//     if (String(currentUser.sponsorId) === String(receiverId)) {
//       return true;
//     }

//     currentUser = await UserModel.findById(currentUser.sponsorId)
//       .select("sponsorId")
//       .session(session);
//   }

//   return false;
// };

// export const isInMyNetwork = async (senderId, receiverId, session) => {
//   const isDownline = await isInMyUnilevelTeam(senderId, receiverId, session);
//   if (isDownline) return true;

//   const isUpline = await isInMyUpline(senderId, receiverId, session);
//   if (isUpline) return true;

//   return false;
// };

// export const P2PTransfer = asyncHandler(async (req, res) => {
//   const session = await mongoose.startSession();
//   session.startTransaction();

//   try {
//     const senderId = req.user._id;
//     const { receiverUsername, type } = req.body;

//     // safer amount validation
//     if (!receiverUsername || req.body.amount === undefined) {
//       throw new CustomError("Receiver username and amount are required", 400);
//     }

//     const amount = Number(req.body.amount);

//     if (Number.isNaN(amount)) {
//       throw new CustomError("Amount must be a number", 400);
//     }

//     if (amount <= 0) {
//       throw new CustomError("Invalid amount", 400);
//     }

//     if (!["mainWallet", "packageWallet"].includes(type)) {
//       throw new CustomError("Invalid wallet type", 400);
//     }

//     // ================= FETCH USERS =================
//     const sender = await UserModel.findById(senderId).session(session);
//     if (!sender) throw new CustomError("Sender not found", 404);

//     const receiver = await UserModel.findOne({
//       username: receiverUsername,
//     }).session(session);

//     if (!receiver) throw new CustomError("Receiver not found", 404);

//     if (String(sender._id) === String(receiver._id)) {
//       throw new CustomError("Cannot send P2P to yourself", 400);
//     }

//     // ================= NETWORK VALIDATION =================
//     const isAllowed = await isInMyNetwork(sender._id, receiver._id, session);

//     if (!isAllowed) {
//       throw new CustomError(
//         "You can send P2P only within your Unilevel network (upline/downline).",
//         400,
//       );
//     }

//     // ================= WALLET LOGIC =================
//     if (type === "mainWallet") {
//       if ((sender.mainWallet || 0) < amount) {
//         throw new CustomError("Insufficient balance in main wallet", 400);
//       }

//       sender.mainWallet -= amount;
//       receiver.packageWallet = (receiver.packageWallet || 0) + amount;
//     }

//     if (type === "packageWallet") {
//       if ((sender.packageWallet || 0) < amount) {
//         throw new CustomError("Insufficient balance in package wallet", 400);
//       }

//       sender.packageWallet -= amount;
//       receiver.packageWallet = (receiver.packageWallet || 0) + amount;
//     }

//     await sender.save({ session });
//     await receiver.save({ session });

//     // ================= TRANSACTION HISTORY =================
//     const txHash = "0x" + crypto.randomBytes(16).toString("hex");

//     await P2PTransferHistory.create(
//       [
//         {
//           senderId: sender._id,
//           receiverId: receiver._id,
//           senderUsername: sender.username,
//           receiverUsername: receiver.username,
//           amount,
//           txHash,
//           type,
//           createdAt: new Date(),
//         },
//       ],
//       { session },
//     );

//     await session.commitTransaction();
//     session.endSession();

//     return res.status(200).json({
//       success: true,
//       message: "P2P transfer completed successfully.",
//       data: {
//         txHash,
//         from: sender.username,
//         to: receiver.username,
//         amount,
//         senderMainWallet: sender.mainWallet,
//         senderPackageWallet: sender.packageWallet,
//         receiverPackageWallet: receiver.packageWallet,
//       },
//     });
//   } catch (error) {
//     await session.abortTransaction();
//     session.endSession();

//     throw new CustomError(
//       error.message || "Error during P2P transfer",
//       error.statusCode || 500,
//     );
//   }
// });

// export const isInMyNetwork = async (senderId, receiverId, session) => {
//   if (senderId.toString() === receiverId.toString()) return false;

//   const isUpline = await isInMyUpline(senderId, receiverId, session);
//   if (isUpline) return true;

//   const isDownline = await isInMyDownline(senderId, receiverId, session);
//   if (isDownline) return true;

//   return false;
// };

export const isInMyUpline = async (senderId, receiverId, session) => {
  let currentUser = await UserModel.findById(senderId)
    .select("sponsorId")
    .session(session);

  const visited = new Set();

  while (currentUser && currentUser.sponsorId) {
    const sponsorId = currentUser.sponsorId.toString();

    if (visited.has(sponsorId)) break; // prevent circular loop
    visited.add(sponsorId);

    if (sponsorId === receiverId.toString()) {
      return true;
    }

    currentUser = await UserModel.findById(sponsorId)
      .select("sponsorId")
      .session(session);
  }

  return false;
};
export const isInMyDownline = async (senderId, receiverId, session) => {
  const visited = new Set();

  const checkDownline = async (userId) => {
    if (visited.has(userId.toString())) return false;
    visited.add(userId.toString());

    const directTeam = await UserModel.find({ sponserId: userId })
      .select("_id")
      .session(session);

    for (const member of directTeam) {
      if (member._id.toString() === receiverId.toString()) {
        return true;
      }

      const found = await checkDownline(member._id);
      if (found) return true;
    }

    return false;
  };

  return await checkDownline(senderId);
};

// export const isInMyNetwork = async (senderId, receiverId) => {
//   senderId = senderId.toString();
//   receiverId = receiverId.toString();

//   if (senderId === receiverId) return false;

//   // ================= UPLINE CHECK =================
//   let current = await UserModel.findById(senderId).select("sponserId");

//   while (current && current.sponserId) {
//     const sponsorId = current.sponserId.toString();

//     if (sponsorId === receiverId) {
//       return true; // receiver is upline
//     }

//     current = await UserModel.findById(sponsorId).select("sponserId");
//   }

//   // ================= DOWNLINE CHECK =================
//   const downlines = await UserModel.aggregate([
//     {
//       $match: { _id: new mongoose.Types.ObjectId(senderId) },
//     },
//     {
//       $graphLookup: {
//         from: "users",
//         startWith: "$_id",
//         connectFromField: "_id",
//         connectToField: "sponserId",
//         as: "allDownlines",
//       },
//     },
//   ]);

//   if (!downlines.length) return false;

//   const allDownlineIds = downlines[0].allDownlines.map((d) => d._id.toString());

//   return allDownlineIds.includes(receiverId);
// };

// export const isInMyNetwork = async (senderId, receiverId, session) => {
//   senderId = senderId.toString();
//   receiverId = receiverId.toString();

//   if (senderId === receiverId) return false;

//   // ================= UPLINE CHECK =================
//   let current = await UserModel.findById(senderId)
//     .select("sponserId")
//     .session(session);

//   while (current && current.sponserId) {
//     const sponsorId = current.sponserId.toString();

//     if (sponsorId === receiverId) {
//       return true;
//     }

//     current = await UserModel.findById(sponsorId)
//       .select("sponserId")
//       .session(session);
//   }

//   // ================= DOWNLINE CHECK =================
//   const downlines = await UserModel.aggregate([
//     {
//       $match: { _id: new mongoose.Types.ObjectId(senderId) },
//     },
//     {
//       $graphLookup: {
//         from: "users",
//         startWith: "$_id",
//         connectFromField: "_id",
//         connectToField: "sponserId",
//         as: "allDownlines",
//       },
//     },
//   ]).session(session);

//   if (!downlines.length) return false;

//   const allDownlineIds = downlines[0].allDownlines.map((d) => d._id.toString());

//   return allDownlineIds.includes(receiverId);
// };

export const isInMyNetwork = async (senderId, receiverId, session) => {
  senderId = senderId.toString();
  receiverId = receiverId.toString();

  if (senderId === receiverId) return false;

  // ================= UPLINE CHECK =================
  let current = await UserModel.findById(senderId)
    .select("sponserId")
    .session(session);

  while (current && current.sponserId) {
    const sponsorId = current.sponserId.toString();

    if (sponsorId === receiverId) {
      return true; // receiver is upline
    }

    current = await UserModel.findById(sponsorId)
      .select("sponserId")
      .session(session);
  }

  // ================= DOWNLINE CHECK =================
  const downlines = await UserModel.aggregate([
    {
      $match: { _id: new mongoose.Types.ObjectId(senderId) },
    },
    {
      $graphLookup: {
        from: "usermodels", // ⚠️ CHECK COLLECTION NAME
        startWith: "$_id",
        connectFromField: "_id",
        connectToField: "sponserId",
        as: "allDownlines",
      },
    },
  ]).session(session);

  if (!downlines.length) return false;

  const allDownlineIds = downlines[0].allDownlines.map((d) => d._id.toString());

  return allDownlineIds.includes(receiverId);
};

export const P2PTransfer = asyncHandler(async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const senderId = req.user._id;
    const { receiverUsername, type } = req.body;

    // safer amount validation
    if (!receiverUsername || req.body.amount === undefined) {
      throw new CustomError("Receiver username and amount are required", 400);
    }

    const amount = Number(req.body.amount);

    if (Number.isNaN(amount)) {
      throw new CustomError("Amount must be a number", 400);
    }

    if (amount <= 0) {
      throw new CustomError("Invalid amount", 400);
    }

    if (!["mainWallet", "packageWallet"].includes(type)) {
      throw new CustomError("Invalid wallet type", 400);
    }

    // ================= FETCH USERS =================
    const sender = await UserModel.findById(senderId).session(session);
    if (!sender) throw new CustomError("Sender not found", 404);

    const receiver = await UserModel.findOne({
      username: receiverUsername,
    }).session(session);

    if (!receiver) throw new CustomError("Receiver not found", 404);

    if (String(sender._id) === String(receiver._id)) {
      throw new CustomError("Cannot send P2P to yourself", 400);
    }

    const isAllowed = await isInMyNetwork(sender._id, receiver._id);

    if (!isAllowed) {
      throw new CustomError(
        "You can send P2P only within your Unilevel network (upline/downline).",
        400,
      );
    }

    // ================= WALLET LOGIC =================
    if (type === "mainWallet") {
      if ((sender.mainWallet || 0) < amount) {
        throw new CustomError("Insufficient balance in main wallet", 400);
      }

      sender.mainWallet -= amount;
      receiver.packageWallet = (receiver.packageWallet || 0) + amount;
    }

    if (type === "packageWallet") {
      if ((sender.packageWallet || 0) < amount) {
        throw new CustomError("Insufficient balance in package wallet", 400);
      }

      sender.packageWallet -= amount;
      receiver.packageWallet = (receiver.packageWallet || 0) + amount;
    }

    await sender.save({ session });
    await receiver.save({ session });

    // ================= TRANSACTION HISTORY =================
    const txHash = "0x" + crypto.randomBytes(16).toString("hex");

    await P2PTransferHistory.create(
      [
        {
          senderId: sender._id,
          receiverId: receiver._id,
          senderUsername: sender.username,
          receiverUsername: receiver.username,
          amount,
          txHash,
          type,
          createdAt: new Date(),
        },
      ],
      { session },
    );

    await session.commitTransaction();
    session.endSession();

    return res.status(200).json({
      success: true,
      message: "P2P transfer completed successfully.",
      data: {
        txHash,
        from: sender.username,
        to: receiver.username,
        amount,
        senderMainWallet: sender.mainWallet,
        senderPackageWallet: sender.packageWallet,
        receiverPackageWallet: receiver.packageWallet,
      },
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();

    throw new CustomError(
      error.message || "Error during P2P transfer",
      error.statusCode || 500,
    );
  }
});
// const isInUplineSameSide = async (senderId, receiverId) => {
//   const sender = await UserModel.findById(senderId);
//   if (!sender || !sender.position) return false;

//   const senderSide = sender.position; // "left" or "right"

//   let current = sender;

//   while (current && current.sponserId) {
//     const parent = await UserModel.findById(current.sponserId);

//     if (!parent) break;

//     if (
//       String(parent._id) === String(receiverId) &&
//       current.position === senderSide
//     ) {
//       return true;
//     }

//     current = parent;
//   }

//   return false;
// };

// const isInDownlineFull = async (senderId, receiverId) => {
//   const queue = [senderId];

//   while (queue.length) {
//     const userId = queue.shift();
//     const user = await UserModel.findById(userId);

//     if (!user) continue;

//     if (String(user._id) === String(receiverId)) {
//       return true;
//     }

//     if (user.left) queue.push(user.left);
//     if (user.right) queue.push(user.right);
//   }

//   return false;
// };

// async function validateSameSideDownline(sender, receiver) {
//   if (receiver.position !== sender.position) {
//     throw new CustomError(
//       "Receiver is in the opposite side. Transfer not allowed.",
//       400,
//     );
//   }

//   const isDownline = await isInDownline(sender._id, receiver._id);
//   if (!isDownline) {
//     throw new CustomError("Receiver is not in your same-side downline.", 400);
//   }
// }

export const getActivationDate = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const first = await Investment.findOne({ userId }).sort({ createdAt: 1 }).select("createdAt");
  if (!first) throw new CustomError("No package found", 404);
  return res.status(200).json({
    success: true,
    message: "Activation date fetched successfully",
    data: { startDate: first.createdAt },
  });
});

import nodemailer from "nodemailer";
import RankReward from "../models/rankreward.model.js";

// ── Email Transporter ──
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL,
    pass: process.env.EMAIL_PASSWORD,
  },
});

// ── OTP Generate ──
const generateOtp = () =>
  Math.floor(100000 + Math.random() * 900000).toString();

// ────────────────────────────────────────
// POST /users/sendotpforresetpassword
// ────────────────────────────────────────
export const sendOtpForResetPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await UserModel.findOne({ email });
    if (!user)
      return res
        .status(404)
        .json({ message: "User not found with this email" });

    const otp = generateOtp();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    user.otp = otp;
    user.otpExpiresAt = otpExpiry;
    await user.save();

    // Email bhejo
    await transporter.sendMail({
      from: `"EliteWeb3" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Password Reset OTP",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
          <h2 style="color: #333;">Password Reset Request</h2>
          <p style="color: #555;">Use the OTP below to reset your password. It is valid for <strong>10 minutes</strong>.</p>
          <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #0ea5e9; text-align: center; padding: 20px 0;">
            ${otp}
          </div>
          <p style="color: #999; font-size: 12px;">If you did not request this, please ignore this email.</p>
        </div>
      `,
    });

    res.status(200).json({ message: "OTP sent successfully to your email" });
  } catch (error) {
    console.error("sendOtpForResetPassword error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};

// ────────────────────────────────────────
// POST /users/reset-password
// ────────────────────────────────────────
export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword, confirmPassword } = req.body;

    if (!email || !otp || !newPassword || !confirmPassword)
      return res.status(400).json({ message: "All fields are required" });

    if (newPassword !== confirmPassword)
      return res.status(400).json({ message: "Passwords do not match" });

    if (newPassword.length < 8)
      return res
        .status(400)
        .json({ message: "Password must be at least 8 characters" });

    const user = await UserModel.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    // OTP check
    if (user.otp !== otp)
      return res.status(400).json({ message: "Invalid OTP" });

    // Expiry check
    if (user.otpExpiresAt < new Date())
      return res
        .status(400)
        .json({ message: "OTP has expired, please request a new one" });

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.password = hashedPassword;
    user.otp = null;
    user.otpExpiresAt = null;
    await user.save();

    res.status(200).json({ message: "Password reset successfully" });
  } catch (error) {
    console.error("resetPassword error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
