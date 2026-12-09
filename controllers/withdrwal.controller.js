// import {
//   JsonRpcProvider,
//   Wallet,
//   Contract,
//   parseUnits,
//   isAddress,
// } from "ethers";
// import dotenv from "dotenv";
// import Withdrawal from "../models/withdrwal.model.js";
// import Settings from "../models/settings.model.js";
// import UserModel from "../models/user.model.js";
// import MinMaxTransaction from "../models/minMaxTransaction.model.js";

// dotenv.config();

// const provider = new JsonRpcProvider("https://bsc-dataseed.binance.org/");

// // const wallet = new Wallet(process.env.PRIVATE_KEY, provider);

// const usdtAddress = "0x55d398326f99059fF775485246999027B3197955";
// const usdtABI = [
//   "function transfer(address to, uint256 amount) public returns (bool)",
//   "function balanceOf(address) view returns (uint256)",
// ];

// export const processWithdrawal = async (req, res) => {
//   const userId = req.user._id;

//   try {
//     const user = await UserModel.findById(userId);
//     if (!user) {
//       return res
//         .status(404)
//         .json({ message: "User not found", success: false });
//     }
//     if (user.withdrawalBlock) {
//       return res.status(403).json({
//         message: "Server is currently busy. Please try again after some time.",
//         success: false,
//       });
//     }

//     const { userWalletAddress, amount, otp } = req.body;

//     if (!userWalletAddress || !amount || !otp) {
//       return res.status(400).json({ error: "All feilds are required" });
//     }

//     if (user.otp !== otp) {
//       return res.status(400).json({
//         message: "OTP is invalid. Please enter the correct OTP.",
//         success: false,
//       });
//     }

//     if (Date.now() > user.otpExpiresAt) {
//       return res.status(400).json({
//         message: "OTP has expired. Please request a new one.",
//         success: false,
//       });
//     }

//     if (!isAddress(userWalletAddress)) {
//       return res.status(400).json({ error: "Invalid wallet address" });
//     }

//     const numericAmount = Number(amount);
//     if (isNaN(numericAmount) || numericAmount <= 0) {
//       return res.status(400).json({ error: "Invalid amount" });
//     }
//     const minMaxTransaction = await MinMaxTransaction.findOne();
//     const minWithdraw = minMaxTransaction?.minTransaction || 10;
//     const maxWithdraw = minMaxTransaction?.maxTransaction || 100;

//     if (numericAmount < minWithdraw || numericAmount > maxWithdraw) {
//       return res.status(400).json({
//         message: `Withdrawal amount must be between $${minWithdraw} and $${maxWithdraw}`,
//         success: false,
//       });
//     }

//     if (user.currentEarnings < numericAmount) {
//       return res.status(400).json({
//         message: "You have insufficient balance",
//         success: false,
//       });
//     }

//     const settings = await Settings.findOne();
//     const withdrawalLimit = settings?.withdrawalLimit || 1;
//     const startOfDay = new Date();
//     startOfDay.setHours(0, 0, 0, 0);
//     const endOfDay = new Date();
//     endOfDay.setHours(23, 59, 59, 999);
//     const todayWithdrawals = await Withdrawal.find({
//       userWalletAddress,
//       createdAt: { $gte: startOfDay, $lte: endOfDay },
//     });

//     if (todayWithdrawals.length >= withdrawalLimit) {
//       return res.status(400).json({
//         message: "Daily withdrawal limit reached",
//         success: false,
//       });
//     }

//     const todayTotalWithdrawn = todayWithdrawals.reduce(
//       (total, tx) => total + tx.amount,
//       0
//     );

//     const totalIncludingCurrent = todayTotalWithdrawn + numericAmount;

//     // if (totalIncludingCurrent > 50) {
//     //   return res.status(400).json({
//     //     message: "Minimum $50 total withdrawal per day required to withdraw.",
//     //     success: false,
//     //   });
//     // }
//     const dailyLimit = user.dailyWithdrawalLimit ?? 50;

//     if (totalIncludingCurrent > dailyLimit) {
//       return res.status(400).json({
//         message: `Your daily withdrawal limit is $${dailyLimit}. You’ve exceeded the limit.`,
//         success: false,
//       });
//     }

//     const feePercentage = 10;
//     const feeAmount = (numericAmount * feePercentage) / 100;
//     const netAmount = numericAmount - feeAmount;
//     user.currentEarnings -= numericAmount;
//     user.totalPayouts += numericAmount;
//     await user.save();
//     await Withdrawal.create({
//       userId,
//       userWalletAddress,
//       amount: numericAmount,
//       feeAmount,
//       netAmountSent: netAmount,
//       // transactionHash: receipt.hash,
//       status: "pending",
//     });

//     return res.status(200).json({
//       message: "Withdrawal request received. It will be processed shortly.",
//       success: true,
//     });
//   } catch (error) {
//     console.error("Withdrawal error:", error.message);
//     return res.status(500).json({
//       error: error.message || "Failed to process withdrawal",
//       success: false,
//     });
//   }
// };

// export const approveWithdrawal = async (req, res) => {
//   const { withdrawalId } = req.body;

//   if (!withdrawalId) {
//     return res
//       .status(400)
//       .json({ message: "Withdrawal ID is required", success: false });
//   }

//   try {
//     const withdrawal = await Withdrawal.findById(withdrawalId);

//     if (!withdrawal) {
//       return res
//         .status(404)
//         .json({ message: "Withdrawal not found", success: false });
//     }

//     if (withdrawal.status !== "pending") {
//       return res
//         .status(400)
//         .json({
//           message: `Withdrawal is already ${withdrawal.status}`,
//           success: false,
//         });
//     }

//     withdrawal.status = "approved";
//     withdrawal.transactionHash = "";
//     await withdrawal.save();

//     return res.status(200).json({
//       message: "Withdrawal approved successfully",
//       success: true,
//     });
//   } catch (error) {
//     console.error("Approval error:", error.message);
//     return res.status(500).json({
//       message: "Server error during approval",
//       success: false,
//     });
//   }
// };

// export const rejectWithdrawal = async (req, res) => {
//   const { withdrawalId } = req.body;

//   if (!withdrawalId) {
//     return res
//       .status(400)
//       .json({ message: "Withdrawal ID is required", success: false });
//   }

//   try {
//     const withdrawal = await Withdrawal.findById(withdrawalId);

//     if (!withdrawal) {
//       return res
//         .status(404)
//         .json({ message: "Withdrawal not found", success: false });
//     }

//     if (withdrawal.status !== "pending") {
//       return res
//         .status(400)
//         .json({
//           message: `Withdrawal is already ${withdrawal.status}`,
//           success: false,
//         });
//     }

//     withdrawal.status = "rejected";

//     const user = await UserModel.findById(withdrawal.userId);
//     if (user) {
//       user.currentEarnings += withdrawal.amount;
//       user.totalPayouts -= withdrawal.amount;
//       await user.save();
//     }

//     await withdrawal.save();

//     return res.status(200).json({
//       message: "Withdrawal rejected successfully",
//       success: true,
//     });
//   } catch (error) {
//     console.error("Rejection error:", error.message);
//     return res.status(500).json({
//       message: "Server error during rejection",
//       success: false,
//     });
//   }
// };

// const usdtContract = new Contract(usdtAddress, usdtABI, wallet);

// export const processWithdrawal = async (req, res) => {
//   const userId = req.user._id;

//   try {
//     const user = await UserModel.findById(userId);
//     if (!user) {
//       return res.status(404).json({ message: "User not found", success: false });
//     }
//     if (user.withdrawalBlock) {
//       return res.status(403).json({
//         message: "Server is currently busy. Please try again after some time.",
//         success: false,
//       });
//     }

//     const { userWalletAddress, amount, otp } = req.body;

//     if (!userWalletAddress || !amount || !otp) {
//       return res.status(400).json({ error: "All feilds are required" });
//     }

//     if (user.otp !== otp) {
//       return res.status(400).json({
//         message: "OTP is invalid. Please enter the correct OTP.",
//         success: false,
//       });
//     }

//     if (Date.now() > user.otpExpiresAt) {
//       return res.status(400).json({
//         message: "OTP has expired. Please request a new one.",
//         success: false,
//       });
//     }

//     if (!isAddress(userWalletAddress)) {
//       return res.status(400).json({ error: "Invalid wallet address" });
//     }

//     const numericAmount = Number(amount);
//     if (isNaN(numericAmount) || numericAmount <= 0) {
//       return res.status(400).json({ error: "Invalid amount" });
//     }
//     const minMaxTransaction = await MinMaxTransaction.findOne();
//     const minWithdraw = minMaxTransaction?.minTransaction || 10;
//     const maxWithdraw = minMaxTransaction?.maxTransaction || 100;

//     if (numericAmount < minWithdraw || numericAmount > maxWithdraw) {
//       return res.status(400).json({
//         message: `Withdrawal amount must be between $${minWithdraw} and $${maxWithdraw}`,
//         success: false,
//       });
//     }

//     if (user.currentEarnings < numericAmount) {
//       return res.status(400).json({
//         message: "You have insufficient balance",
//         success: false,
//       });
//     }

//     const settings = await Settings.findOne();
//     const withdrawalLimit = settings?.withdrawalLimit || 1;
//     const startOfDay = new Date();
//     startOfDay.setHours(0, 0, 0, 0);
//     const endOfDay = new Date();
//     endOfDay.setHours(23, 59, 59, 999);
//     const todayWithdrawals = await Withdrawal.find({
//       userWalletAddress,
//       createdAt: { $gte: startOfDay, $lte: endOfDay },
//     });

//     if (todayWithdrawals.length >= withdrawalLimit) {
//       return res.status(400).json({
//         message: "Daily withdrawal limit reached",
//         success: false,
//       });
//     }

//     const todayTotalWithdrawn = todayWithdrawals.reduce(
//       (total, tx) => total + tx.amount,
//       0
//     );

//     const totalIncludingCurrent = todayTotalWithdrawn + numericAmount;

//     // if (totalIncludingCurrent > 50) {
//     //   return res.status(400).json({
//     //     message: "Minimum $50 total withdrawal per day required to withdraw.",
//     //     success: false,
//     //   });
//     // }
//     const dailyLimit = user.dailyWithdrawalLimit ?? 50;

//     if (totalIncludingCurrent > dailyLimit) {
//       return res.status(400).json({
//         message: `Your daily withdrawal limit is $${dailyLimit}. You’ve exceeded the limit.`,
//         success: false,
//       });
//     }

//     const feePercentage = 10;
//     const feeAmount = (numericAmount * feePercentage) / 100;
//     const netAmount = numericAmount - feeAmount;

//     const amountWei = parseUnits(netAmount.toString(), 18);

//     const serverBalance = await usdtContract.balanceOf(wallet.address);
//     if (serverBalance < amountWei) {
//       return res.status(400).json({
//         success: false,
//         message: "Transaction could not be processed at the moment. Please try again later",
//       });
//     }

//     const tx = await usdtContract.transfer(userWalletAddress, amountWei, {
//       gasLimit: 210000,
//     });
//     const receipt = await tx.wait();
//     const txStatus = receipt.status ? "success" : "failed";

//     await Withdrawal.create({
//       userId,
//       userWalletAddress,
//       amount: numericAmount,
//       feeAmount,
//       netAmountSent: netAmount,
//       transactionHash: receipt.hash,
//       status: txStatus,
//     });

//     if (txStatus === "success") {
//       user.currentEarnings -= numericAmount;
//       user.totalPayouts += numericAmount;
//       await user.save();
//     }

//     return res.status(200).json({
//       message: `Withdrawal ${txStatus}`,
//       transactionHash: receipt.hash,
//       success: txStatus === "success",
//     });

//   } catch (error) {
//     console.error("Withdrawal error:", error.message);
//     return res.status(500).json({
//       error: error.message || "Failed to process withdrawal",
//       success: false,
//     });
//   }
// };
import {
  JsonRpcProvider,
  Wallet,
  Contract,
  parseUnits,
  isAddress,
} from "ethers";
import dotenv from "dotenv";
import Withdrawal from "../models/withdrwal.model.js";
import Settings from "../models/settings.model.js";
import UserModel from "../models/user.model.js";
import MinMaxTransaction from "../models/minMaxTransaction.model.js";
import { MIN_WITHDRAWAL, WITHDRAWAL_FEE_PERCENT, CAP_MULTIPLIER, isCapped, walletByName, WALLETS } from "../utils/planConfig.js";
import bcrypt from "bcrypt";
import { withdrawalStatus } from "../utils/withdrawalDays.js";
import { slipUrlOf, removeSlip } from "../utils/slipUpload.js";

dotenv.config();

// ✅ Blockchain provider (BSC Mainnet)
const provider = new JsonRpcProvider("https://bsc-dataseed.binance.org/");

// Optional auto wallet (if AUTO_WITHDRAWAL=true)
const wallet =
  process.env.AUTO_WITHDRAWAL === "true"
    ? new Wallet(process.env.PRIVATE_KEY, provider)
    : null;

// ✅ USDT Contract Info
const usdtAddress = "0x55d398326f99059fF775485246999027B3197955";
const usdtABI = [
  "function transfer(address to, uint256 amount) public returns (bool)",
  "function balanceOf(address) view returns (uint256)",
];

// export const processWithdrawal = async (req, res) => {
//   const userId = req.user._id;

//   try {
//     const { userWalletAddress, amount, otp, walletType = "profit" } = req.body;

//     // ------------------ Input validation ------------------
//     if (!userWalletAddress || !amount || !otp) {
//       return res
//         .status(400)
//         .json({ message: "All fields are required", success: false });
//     }

//     const user = await UserModel.findById(userId);
//     if (!user)
//       return res
//         .status(404)
//         .json({ message: "User not found", success: false });

//     if (user.withdrawalBlock)
//       return res.status(403).json({
//         message:
//           "Withdrawals are temporarily disabled. Please try again later.",
//         success: false,
//       });

//     // ------------------ OTP Verification ------------------
//     if (user.otp !== otp)
//       return res.status(400).json({ message: "Invalid OTP", success: false });

//     if (Date.now() > user.otpExpiresAt)
//       return res.status(400).json({ message: "OTP expired", success: false });

//     if (!isAddress(userWalletAddress))
//       return res
//         .status(400)
//         .json({ message: "Invalid wallet address", success: false });

//     const numericAmount = Number(amount);
//     if (isNaN(numericAmount) || numericAmount <= 0)
//       return res
//         .status(400)
//         .json({ message: "Invalid withdrawal amount", success: false });

//     // ------------------ Limits & Balances ------------------
//     const minMaxTransaction = await MinMaxTransaction.findOne();
//     const minWithdraw = minMaxTransaction?.minTransaction || 10;
//     const maxWithdraw = minMaxTransaction?.maxTransaction || 10000;

//     if (numericAmount < minWithdraw || numericAmount > maxWithdraw) {
//       return res.status(400).json({
//         message: `Withdrawal amount must be between $${minWithdraw} and $${maxWithdraw}`,
//         success: false,
//       });
//     }

//     if (user.wallets?.[walletType] < numericAmount)
//       return res
//         .status(400)
//         .json({ message: "Insufficient balance", success: false });

//     // ------------------ Daily Limit Check ------------------
//     const settings = await Settings.findOne();
//     const dailyLimit =
//       user.dailyWithdrawalLimit || settings?.dailyLimit || 1000;

//     const startOfDay = new Date();
//     startOfDay.setHours(0, 0, 0, 0);
//     const endOfDay = new Date();
//     endOfDay.setHours(23, 59, 59, 999);

//     const todayWithdrawals = await Withdrawal.find({
//       userId,
//       createdAt: { $gte: startOfDay, $lte: endOfDay },
//     });

//     const totalToday = todayWithdrawals.reduce((sum, tx) => sum + tx.amount, 0);
//     if (totalToday + numericAmount > dailyLimit) {
//       return res.status(400).json({
//         message: `Daily withdrawal limit of $${dailyLimit} exceeded`,
//         success: false,
//       });
//     }

//     // ------------------ Fee / Charge Calculation ------------------
//     const settingsFee = settings?.withdrawalCharge || 5;
//     const feeAmount = (numericAmount * settingsFee) / 100;
//     const netAmount = numericAmount - feeAmount;

//     // ------------------ Deduct User Wallet ------------------
//     user.wallets[walletType] -= numericAmount;
//     user.totalPayouts += numericAmount;
//     user.withdrawalCount += 1;
//     user.lastWithdrawalDate = new Date();
//     await user.save();

//     // ------------------ Create Withdrawal Record ------------------
//     const withdrawal = await Withdrawal.create({
//       userId,
//       userWalletAddress,
//       walletType,
//       networkType: "BEP20",
//       amount: numericAmount,
//       feePercent: settingsFee,
//       feeAmount,
//       netAmountSent: netAmount,
//       status: process.env.AUTO_WITHDRAWAL === "true" ? "processing" : "pending",
//     });

//     // ------------------ AUTO WITHDRAWAL (optional) ------------------
//     if (process.env.AUTO_WITHDRAWAL === "true" && wallet) {
//       try {
//         const usdt = new Contract(usdtAddress, usdtABI, wallet);
//         const amountInWei = parseUnits(netAmount.toString(), 18);
//         const tx = await usdt.transfer(userWalletAddress, amountInWei);
//         const receipt = await tx.wait();

//         withdrawal.status = "approved";
//         withdrawal.transactionHash = receipt.transactionHash;
//         withdrawal.processedAt = new Date();
//         await withdrawal.save();

//         return res.status(200).json({
//           message: "Withdrawal processed automatically",
//           txHash: receipt.transactionHash,
//           success: true,
//         });
//       } catch (error) {
//         withdrawal.status = "failed";
//         withdrawal.error = error.message;
//         await withdrawal.save();

//         user.wallets[walletType] += numericAmount; // rollback
//         await user.save();

//         return res.status(500).json({
//           message: "Auto-withdrawal failed, funds reverted.",
//           error: error.message,
//           success: false,
//         });
//       }
//     }

//     // ------------------ MANUAL MODE (default) ------------------
//     return res.status(200).json({
//       message: "Withdrawal request received. Awaiting admin approval.",
//       success: true,
//       withdrawal,
//     });
//   } catch (error) {
//     console.error("Withdrawal error:", error);
//     return res.status(500).json({
//       message: "Internal server error",
//       error: error.message,
//       success: false,
//     });
//   }
// };

export const processWithdrawal = async (req, res) => {
  const userId = req.user._id;

  try {
    const { amount, loginPassword } = req.body;

    // ✅ Required fields (no OTP; the address is the saved withdrawal address)
    if (!amount || !loginPassword) {
      return res.status(400).json({
        success: false,
        message: "All fields are required (amount, password)",
      });
    }

    // ✅ Wallet: "main" (ROI Wallet, monthly) or "income" (Income Wallet,
    // weekly on Sat / Sun). Old clients send nothing → ROI Wallet.
    const w = req.body.wallet === undefined ? WALLETS.main : walletByName(req.body.wallet);
    if (!w) {
      return res.status(400).json({
        success: false,
        message: 'Invalid wallet. Use "main" (ROI Wallet) or "income" (Income Wallet).',
      });
    }

    // ✅ Find User
    const user = await UserModel.findById(userId);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // ✅ Wallet window: day and 1 withdrawal per period
    const status = withdrawalStatus(w, user);
    if (!status.open) {
      return res.status(400).json({ success: false, message: status.message, nextOpenAt: status.nextOpenAt });
    }

    // ✅ Blocked?
    if (user.withdrawalBlock) {
      return res.status(403).json({
        success: false,
        message:
          "Withdrawals are temporarily blocked for your account. Contact support.",
      });
    }

    // ✅ income cap reached: withdrawal opens again only after a Retopup
    if (isCapped(user)) {
      return res.status(403).json({
        success: false,
        message: `Your ${CAP_MULTIPLIER}x income cap is reached. Please Retopup your package to withdraw again.`,
      });
    }

    // ✅ Validate Password
    const isMatch = await bcrypt.compare(loginPassword, user.password);
    if (!isMatch) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid login password" });
    }

    // ✅ Paid only to the saved BEP-20 USDT withdrawal address
    const userWalletAddress = user.withdrawalAddress;
    if (!userWalletAddress || !isAddress(userWalletAddress)) {
      return res.status(400).json({
        success: false,
        message: "Please add your BEP-20 USDT withdrawal address first.",
      });
    }
    if (
      req.body.userWalletAddress &&
      String(req.body.userWalletAddress).toLowerCase() !== userWalletAddress.toLowerCase()
    ) {
      return res.status(400).json({
        success: false,
        message: "Withdrawals are paid only to your saved BEP-20 USDT address.",
      });
    }

    // ✅ Validate Amount
    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount < MIN_WITHDRAWAL) {
      return res.status(400).json({
        success: false,
        message: `Minimum withdrawal is $${MIN_WITHDRAWAL}`,
      });
    }

    // ✅ Balance Check
    if (!user[w.field] || user[w.field] < numericAmount) {
      return res
        .status(400)
        .json({ success: false, message: `Insufficient balance in ${w.label}` });
    }

    // ✅ Deduct Amount — atomic, so parallel requests can't both pass the
    // once-per-period limit or overdraw the wallet
    const now = new Date();
    const updated = await UserModel.findOneAndUpdate(
      {
        _id: userId,
        [w.field]: { $gte: numericAmount },
        $or: [{ [w.lastField]: null }, { [w.lastField]: { $lt: status.periodStart } }],
      },
      {
        $inc: {
          [w.field]: -numericAmount,
          totalPayouts: numericAmount,
          withdrawalCount: 1,
        },
        $set: { [w.lastField]: now, lastWithdrawalDate: now },
      },
      { new: true },
    );

    if (!updated) {
      return res.status(400).json({
        success: false,
        message: `Only 1 ${w.label} withdrawal is allowed per ${w.period}, or balance is insufficient.`,
      });
    }

    // ✅ Fee calculation
    const feePercent = WITHDRAWAL_FEE_PERCENT;
    const feeAmount = (numericAmount * feePercent) / 100;
    const netAmountSent = numericAmount - feeAmount;

    // ✅ Create withdrawal request
    const withdrawal = await Withdrawal.create({
      userId,
      wallet: w.key,
      amount: numericAmount,
      userWalletAddress,
      networkType: "BEP20",
      status: "processing",
      feePercent,
      feeAmount,
      netAmountSent,
    });

    return res.status(200).json({
      success: true,
      message: "Withdrawal request submitted successfully.",
      withdrawal,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// POST /admin/withdrawal-approve: JSON or multipart (optional file "slip" =
// payment slip, shown to the member in their withdrawal history)
export const approveWithdrawal = async (req, res) => {
  const { withdrawalId, txHash } = req.body;
  const slipUrl = slipUrlOf(req.file);
  const fail = (code, message) => {
    removeSlip(slipUrl); // uploaded file is not kept when nothing is approved
    return res.status(code).json({ message, success: false });
  };

  if (!withdrawalId) return fail(400, "Withdrawal ID required");

  try {
    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal) return fail(404, "Withdrawal not found");

    if (withdrawal.status !== "pending" && withdrawal.status !== "processing")
      return fail(400, `Withdrawal is already ${withdrawal.status}`);

    withdrawal.status = "approved";
    withdrawal.transactionHash = txHash || null;
    withdrawal.processedAt = new Date();
    withdrawal.processedBy = req.user?.email || "Admin";
    if (slipUrl) {
      withdrawal.slipUrl = slipUrl;
      withdrawal.slipUploadedAt = new Date();
    }
    await withdrawal.save();

    return res.status(200).json({
      message: "Withdrawal approved successfully",
      withdrawal,
      success: true,
    });
  } catch (error) {
    console.error("Approval error:", error);
    return res.status(500).json({
      message: "Server error during approval",
      success: false,
    });
  }
};

// POST /admin/withdrawals/:id/slip (multipart, file "slip"): add or replace
// the payment slip of an approved withdrawal
export const uploadWithdrawalSlip = async (req, res) => {
  const slipUrl = slipUrlOf(req.file);
  if (!slipUrl) return res.status(400).json({ success: false, message: "Slip file is required (field \"slip\")" });
  try {
    const withdrawal = await Withdrawal.findById(req.params.id);
    if (!withdrawal || withdrawal.status !== "approved") {
      removeSlip(slipUrl);
      return res.status(withdrawal ? 400 : 404).json({
        success: false,
        message: withdrawal ? "Slip can be added only to an approved withdrawal" : "Withdrawal not found",
      });
    }
    const old = withdrawal.slipUrl;
    withdrawal.slipUrl = slipUrl;
    withdrawal.slipUploadedAt = new Date();
    await withdrawal.save();
    if (old && old !== slipUrl) removeSlip(old);
    return res.status(200).json({ success: true, message: "Slip uploaded", data: { slipUrl } });
  } catch (error) {
    removeSlip(slipUrl);
    return res.status(500).json({ success: false, message: "Server error during slip upload" });
  }
};

export const rejectWithdrawal = async (req, res) => {
  const { withdrawalId } = req.body;
  if (!withdrawalId)
    return res
      .status(400)
      .json({ message: "Withdrawal ID required", success: false });

  try {
    const withdrawal = await Withdrawal.findById(withdrawalId);
    if (!withdrawal)
      return res
        .status(404)
        .json({ message: "Withdrawal not found", success: false });

    if (withdrawal.status !== "pending" && withdrawal.status !== "processing")
      return res.status(400).json({
        message: `Withdrawal is already ${withdrawal.status}`,
        success: false,
      });

    withdrawal.status = "rejected";
    withdrawal.error = "Rejected by admin";
    await withdrawal.save();

    // Rollback to the wallet it was paid from
    const w = WALLETS[withdrawal.wallet] || WALLETS.main;
    await UserModel.updateOne(
      { _id: withdrawal.userId },
      {
        $inc: {
          [w.field]: withdrawal.amount,
          totalPayouts: -withdrawal.amount,
          withdrawalCount: -1,
        },
      },
    );

    // A rejected request shouldn't use up the wallet's 1 withdrawal of the
    // month / week
    await UserModel.updateOne(
      {
        _id: withdrawal.userId,
        [w.lastField]: { $lte: withdrawal.createdAt },
      },
      { $set: { [w.lastField]: null } },
    );

    return res.status(200).json({
      message: "Withdrawal rejected and amount reverted",
      success: true,
    });
  } catch (error) {
    console.error("Rejection error:", error);
    return res.status(500).json({
      message: "Server error during rejection",
      success: false,
    });
  }
};
