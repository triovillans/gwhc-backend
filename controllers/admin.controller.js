import Admin from "../models/admin.model.js";
import Investment from "../models/investment.model.js";
import LevelIncome from "../models/LevelIncome.model.js";
import ReferalBonus from "../models/referalbonus.model.js";
import Aroi from "../models/roi.model.js";
import Support from "../models/support.model.js";
import UserModel from "../models/user.model.js";
import Withdrawal from "../models/withdrwal.model.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import bcrypt from "bcrypt";

import path, { dirname } from "path";
import fs from "fs";
import Banner from "../models/banner.model.js";
import { fileURLToPath } from "url";
import Settings from "../models/settings.model.js";
import MinMaxTransaction from "../models/minMaxTransaction.model.js";
import Deposit from "../models/deposit.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import mongoose from "mongoose";
import { CustomError } from "../utils/customError.js";
import P2PTransferHistory from "../models/p2pTransferHistory.model.js";
import PackageWallet from "../models/packageWallet.model.js";
import RankReward from "../models/rankreward.model.js";

export const adminRegister = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        message: "All Feild are requireds",
        success: false,
      });
    }

    const hashPassword = await bcrypt.hash(password, 10);

    const newAdmin = await Admin.create({
      email,
      password: hashPassword,
    });
    if (!newAdmin) {
      return res.status(400).json({
        message: "User Not Created",
        success: false,
      });
    }
    const admin = await newAdmin.save();

    return res.status(200).json({
      message: "Register Successfull",
      success: true,
      data: admin,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};
export const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({
        message: "All fields are required",
        success: false,
      });
    }

    const user = await Admin.findOne({ email: email.toLowerCase() }); // Consider case-insensitive search
    if (!user) {
      return res.status(401).json({
        // 401 Unauthorized might be more appropriate
        message: "User not found",
        success: false,
      });
    }

    // Compare passwords
    const matchPassword = await bcrypt.compare(password, user.password);
    if (!matchPassword) {
      return res.status(401).json({
        message: "Invalid credentials",
        success: false,
      });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });

    return res
      .cookie("token", token, {
        expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "none",
      })
      .status(200)
      .json({
        success: true,
        token,
        data: {
          _id: user._id,
          email: user.email,
          walletAddress: user.walletAddress,
          // Only return necessary fields, avoid sending password hash
        },
      });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: error.message || "Server error",
      success: false,
    });
  }
};
export const getProfile = async (req, res) => {
  try {
    const userId = req.admin;
    if (!userId) {
      return res.status(404).json({
        message: "Unauthorized",
      });
    }
    const user = await Admin.findById(userId);
    // const withdrawalLimit = await Settings.findOne();
    // const limit = withdrawalLimit?.withdrawalLimit || 3;

    // const minMaxTransaction = await MinMaxTransaction.findOne();
    // const minWithdraw = minMaxTransaction?.minTransaction || 10;
    // const maxWithdraw = minMaxTransaction?.maxTransaction || 100;
    // const deposit = await Deposit.findOne();
    // if (!deposit) {
    //   return res.status(200).json({
    //     message: "Deposit limit not set",
    //     success: false,
    //   });
    // }
    // const amount = deposit.amount || 100;

    // if (!user) {
    //   return res.status(200).json({
    //     message: "User not found",
    //   });
    // }
    return res.status(200).json({
      message: "User Profile",
      data: user,
      success: true,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};
export const getDailyRoi = async (req, res) => {
  try {
    const userId = req.admin;
    if (!userId) {
      return res.status(404).json({
        message: "Unauthorized",
      });
    }
    const dailyRoi = await Aroi.find({})
      .populate("userId investmentId")
      .sort({ date: -1 });
    return res.status(200).json({
      message: "All User DailyRoi History",
      data: dailyRoi,
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};
export const allUsers = async (req, res) => {
  try {
    const admin = req.admin;
    if (!admin) {
      return res.status(401).json({
        message: "Unauthorized",
        success: false,
      });
    }

    const users = await UserModel.find();
    if (!users || users.length === 0) {
      return res.status(200).json({
        message: "No users found",
        data: [],
        success: true,
      });
    }

    return res.status(200).json({
      message: "All Users",
      data: users,
      success: true,
    });
  } catch (error) {
    console.error("Error in allUsers:", error);
    return res.status(500).json({
      message: "Server Error",
      success: false,
    });
  }
};
export const getAllUsers = async (req, res) => {
  try {
    const users = await UserModel.find({});
    if (!users) {
      return res.status(200).json({
        message: "no users",
        data: [],
      });
    }

    return res.status(200).json({
      message: "All Users",
      data: users,
    });
  } catch (error) {}
};
export const getAllLevelIncome = async (req, res) => {
  try {
    const userId = req.admin;
    if (!userId) {
      return res.status(404).json({
        message: "Unauthorized",
      });
    }
    const levelIncome = await LevelIncome.find({}).populate(
      "userId fromUserId investmentId",
    );
    return res.status(200).json({
      message: "All User Level Income History",
      data: levelIncome,
      success: true,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Server Error",
      success: false,
    });
  }
};

export const getAllReferalBonus = async (req, res) => {
  try {
    const userId = req.admin || req.user;
    if (!userId) {
      return res.status(404).json({
        message: "Unauthorized",
      });
    }
    const referalBonus = await ReferalBonus.find({})
      .populate("userId fromUser investmentId")
      .sort({ createdAt: -1 });
    if (!referalBonus) {
      return res.status(200).json({
        message: "No referal bonus found",
      });
    }
    return res.status(200).json({
      message: "All User Referal Bonus History",
      data: referalBonus,
      success: true,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Server Error",
      success: false,
    });
  }
};

// Start of the current day in IST (crons and the user panel use IST days)
const startOfTodayIST = () => {
  const IST_OFFSET = 5.5 * 60 * 60 * 1000;
  const nowIST = new Date(Date.now() + IST_OFFSET);
  nowIST.setUTCHours(0, 0, 0, 0);
  return new Date(nowIST.getTime() - IST_OFFSET);
};

// { total, today } sum of `field` for a collection, in one aggregation
const sumTotalAndToday = async (model, field, todayStart, match = {}) => {
  const [row] = await model.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        total: { $sum: field },
        today: {
          $sum: { $cond: [{ $gte: ["$createdAt", todayStart] }, field, 0] },
        },
        count: { $sum: 1 },
        todayCount: {
          $sum: { $cond: [{ $gte: ["$createdAt", todayStart] }, 1, 0] },
        },
      },
    },
  ]);
  return {
    total: row?.total || 0,
    today: row?.today || 0,
    count: row?.count || 0,
    todayCount: row?.todayCount || 0,
  };
};

export const getAllIncomes = async (req, res) => {
  try {
    const admin = req.admin;
    if (!admin) {
      return res.status(401).json({
        message: "Unauthorized",
        success: false,
      });
    }

    const todayStart = startOfTodayIST();

    const [
      totalUsers,
      todayUsers,
      activeUsers,
      userTotals,
      investment,
      roi,
      level,
      directReferral,
      teamReward,
      withdrawal,
      pendingWithdrawal,
      packageTopup,
      p2p,
    ] = await Promise.all([
      UserModel.countDocuments(),
      UserModel.countDocuments({ createdAt: { $gte: todayStart } }),
      UserModel.countDocuments({ isVerified: true }),
      UserModel.aggregate([
        {
          $group: {
            _id: null,
            mainWallet: { $sum: "$mainWallet" },
            incomeWallet: { $sum: "$incomeWallet" },
            packageWallet: { $sum: "$packageWallet" },
          },
        },
      ]),
      sumTotalAndToday(Investment, "$investmentAmount", todayStart),
      sumTotalAndToday(Aroi, "$roiAmount", todayStart),
      sumTotalAndToday(LevelIncome, "$amount", todayStart),
      sumTotalAndToday(ReferalBonus, "$amount", todayStart),
      sumTotalAndToday(RankReward, "$rewardAmount", todayStart),
      // Rejected withdrawals are refunded, so they don't count
      sumTotalAndToday(Withdrawal, "$amount", todayStart, {
        status: { $ne: "rejected" },
      }),
      sumTotalAndToday(Withdrawal, "$amount", todayStart, {
        status: { $in: ["pending", "processing"] },
      }),
      sumTotalAndToday(PackageWallet, "$amount", todayStart),
      sumTotalAndToday(P2PTransferHistory, "$amount", todayStart),
    ]);

    const wallets = userTotals[0] || {};

    const totalEarnings =
      roi.total +
      level.total +
      directReferral.total +
      teamReward.total;
    const todayEarnings =
      roi.today +
      level.today +
      directReferral.today +
      teamReward.today;

    return res.status(200).json({
      message: "Platform Income Summary",
      success: true,
      data: {
        totalUsers,
        todayUsers,
        activeUsers,

        totalInvestment: investment.total,
        todayInvestment: investment.today,

        totalRoi: roi.total,
        todayRoi: roi.today,
        totalLevelIncome: level.total,
        todayLevelIncome: level.today,
        totalDirectReferral: directReferral.total,
        todayDirectReferral: directReferral.today,
        totalTeamReward: teamReward.total,
        todayTeamReward: teamReward.today,
        totalEarnings,
        todayEarnings,

        totalWithdrawals: withdrawal.total,
        todayWithdrawal: withdrawal.today,
        pendingWithdrawalAmount: pendingWithdrawal.total,
        pendingWithdrawalCount: pendingWithdrawal.count,

        totalPackageTopup: packageTopup.total,
        todayPackageTopup: packageTopup.today,
        totalP2PTransfer: p2p.total,
        todayP2PTransfer: p2p.today,

        totalMainWalletBalance: wallets.mainWallet || 0, // ROI Wallet
        totalIncomeWalletBalance: wallets.incomeWallet || 0,
        totalPackageWalletBalance: wallets.packageWallet || 0,
      },
    });
  } catch (error) {
    console.error("Error in getAllIncomes:", error);
    return res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
};

export const getTotalInvestedUsers = async (_, res) => {
  try {
    const allInvestUsers = await Investment.find({}).populate("userId");

    if (!allInvestUsers) {
      return res.status(200).json({
        message: "No Invested Users",
        success: false,
      });
    }

    return res.status(200).json({
      message: "All Invested Users",
      success: false,
      data: allInvestUsers,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "server error",
      success: false,
    });
  }
};

export const getLevelIncomeHistory = async (_, res) => {
  try {
    const getAllLevelIncomes = await LevelIncome.find({})
      .sort({ createdAt: -1 })
      .populate({
        path: "userId fromUserId",
        select: "username walletAddress levelIncome",
      })
      .populate({
        path: "investmentId",
        select: "investmentAmount investmentDate",
      });

    if (!getAllLevelIncomes) {
      return res.status(404).json({
        message: "No Level Income History Found",
        success: false,
      });
    }
    return res.status(200).json({
      message: "LevelIncome History",
      success: true,
      data: getAllLevelIncomes,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Server Errro",
    });
  }
};

export const getAllMessage = async (req, res) => {
  try {
    const allTickets = await Support.find({})
      .sort({ createdAt: -1 })
      .populate("userId", "name username");
    if (!allTickets) {
      return res.sta(200).json({
        messae: "No Tickets Founds",
        success: false,
      });
    }
    return res.status(200).json({
      message: "All Tickets Fetched",
      success: false,
      data: allTickets,
    });
  } catch (error) {}
};

export const ticketApprove = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { message } = req.body;

    if (!ticketId || !message) {
      return res.status(400).json({
        message: "Ticket Id && message are required",
        success: false,
      });
    }

    const ticket = await Support.findById(ticketId);

    if (!ticket) {
      return res.status(404).json({
        message: "Ticket not found",
        success: false,
      });
    }

    ticket.status = "Approved";
    ticket.response = message;
    await ticket.save();

    return res.status(200).json({
      message: "Ticket Approved Successfully",
      success: true,
      data: ticket,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};

export const ticketReject = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { message } = req.body;

    if (!ticketId || !message) {
      return res.status(400).json({
        message: "Ticket Id  & message are required",
        success: false,
      });
    }

    const ticket = await Support.findById(ticketId);

    if (!ticket) {
      return res.status(404).json({
        message: "Ticket not found",
        success: false,
      });
    }

    ticket.status = "Rejected";
    ticket.response = message;
    await ticket.save();

    return res.status(200).json({
      message: "Ticket Rejected Successfully",
      success: true,
      data: ticket,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};

export const getRoiHistory = async (req, res) => {
  try {
    const roiHistories = await Aroi.find({}).populate("userId investmentId");
    if (!roiHistories) {
      return res.status(200).json({
        message: "Roi history not found",
        success: false,
      });
    }

    return res.status(200).json({
      message: "ROI History Fetched",
      success: false,
      data: roiHistories,
    });
  } catch (error) {}
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let currentBanner = null;

export const uploadBanner = async (req, res) => {
  try {
    const { title } = req.body;
    if (!title) {
      return res.status(400).json({
        message: "title is required",
        success: false,
      });
    }
    if (!req.file) {
      return res.status(400).json({ message: "No banner uploaded" });
    }

    const newBanner = new Banner({
      imageUrl: `/uploads/banners/${req.file.filename}`,
      title: title,
      uploadBanner: true,
    });

    await newBanner.save();

    res.status(201).json({
      message: "Banner uploaded successfully",
      banner: newBanner,
    });
  } catch (error) {
    // console.log(error);
    res
      .status(500)
      .json({ message: "Banner upload failed", error: error.message });
  }
};

export const getBanners = async (req, res) => {
  try {
    const banners = await Banner.find().sort({ createdAt: -1 });
    res.status(200).json({
      message: "Banners fetched successfully",
      success: true,
      data: banners,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch banners",
      success: false,
      error: error.message,
    });
  }
};

export const deleteBanner = async (req, res) => {
  try {
    const banner = await Banner.findById(req.params.id);
    if (!banner) {
      return res.status(404).json({ message: "Banner not found" });
    }

    const imagePath = path.join(__dirname, ".. ", banner.imageUrl);
    if (fs.existsSync(imagePath)) {
      fs.unlinkSync(imagePath);
    }

    await Banner.findByIdAndDelete(req.params.id);

    res.json({ message: "Banner deleted successfully" });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Failed to delete banner", error: error.message });
  }
};

export const updateGlobalLimit = async (req, res) => {
  const { newLimit } = req.body;

  if (!newLimit || isNaN(newLimit)) {
    return res.status(400).json({ message: "Invalid limit" });
  }

  try {
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({ withdrawalLimit: newLimit });
    } else {
      settings.withdrawalLimit = newLimit;
      await settings.save();
    }

    res.json({ message: "Global withdrawal limit updated", success: true });
  } catch (err) {
    res.status(500).json({ message: "Failed to update", error: err.message });
  }
};

export const allWithdrwal = async (req, res) => {
  try {
    const userId = req.admin._id;
    if (!userId) {
      return res.status(400).json({
        messae: "Please Login First",
        success: false,
      });
    }

    const allWithdrwals = await Withdrawal.find({}).populate("userId");
    if (!allWithdrwals) {
      return res.status(200).json({
        message: "No Withdrwal Founds",
        success: false,
      });
    }
    return res.status(200).json({
      message: "All withdrwal fetched",
      success: true,
      data: allWithdrwals,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.messae || "Server Error",
      success: false,
    });
  }
};
export const toggleUserBlockStatus = async (req, res) => {
  try {
    const { userId, block } = req.body;

    if (!userId || typeof block !== "boolean") {
      return res.status(400).json({
        message: "User ID and block status (true/false) are required",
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

    user.loginBlocked = block;
    user.loginBlockedDate = new Date();
    await user.save();

    return res.status(200).json({
      message: `User ${block ? "blocked" : "unblocked"} successfully`,
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Server Error",
      success: false,
    });
  }
};
export const changeWithdrwallimitCount = async (req, res) => {
  try {
    const { limit } = req.body;

    if (!limit || isNaN(limit)) {
      return res.status(400).json({ message: "Invalid limit" });
    }

    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({ withdrawalLimit: limit });
    } else {
      settings.withdrawalLimit = limit;
      await settings.save();
    }

    res.json({ message: "Global withdrawal limit updated", success: true });
  } catch (err) {
    res.status(500).json({ message: "Failed to update", error: err.message });
  }
};
export const changeMinMaxTransaction = async (req, res) => {
  try {
    const { minInvestment, maxInvestment } = req.body;
    const userId = req.admin?._id;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
        success: false,
      });
    }

    if (minInvestment >= maxInvestment) {
      return res.status(400).json({
        message: "minInvestment must be less than maxInvestment",
        success: false,
      });
    }

    // Find the existing transaction limits
    let minMaxTransaction = await MinMaxTransaction.findOne();

    // If not found, create new document
    if (!minMaxTransaction) {
      minMaxTransaction = new MinMaxTransaction({
        minTransaction: minInvestment,
        maxTransaction: maxInvestment,
      });
    } else {
      // Update existing document
      minMaxTransaction.minTransaction = minInvestment;
      minMaxTransaction.maxTransaction = maxInvestment;
    }

    await minMaxTransaction.save();

    res.json({
      message: "Min and Max Transaction limits updated successfully",
      success: true,
      settings: {
        minInvestment: minMaxTransaction.minTransaction,
        maxInvestment: minMaxTransaction.maxTransaction,
      },
    });
  } catch (err) {
    console.error("Error updating MinMaxTransaction:", err);
    res.status(500).json({ message: "Failed to update", error: err.message });
  }
};
// QR deposit address (company USDT BEP20 wallet)
export const getDepositSettings = asyncHandler(async (req, res) => {
  const settings = await Settings.findOne({}, "depositAddress").lean();
  const deposits = await UsdtDeposit.aggregate([
    { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);
  res.status(200).json({
    success: true,
    data: {
      depositAddress: settings?.depositAddress || null,
      totalDeposits: deposits[0]?.total || 0,
      depositCount: deposits[0]?.count || 0,
    },
  });
});

export const setDepositAddress = asyncHandler(async (req, res) => {
  const address = String(req.body.address || "").trim();
  if (!isAddress(address)) throw new CustomError("Invalid BEP20 address", 400);
  const settings = await Settings.findOneAndUpdate(
    {},
    { $set: { depositAddress: getAddress(address) } },
    { new: true, upsert: true },
  );
  res.status(200).json({ success: true, message: "Deposit address updated", data: { depositAddress: settings.depositAddress } });
});

export const getAllUsdtDeposits = asyncHandler(async (req, res) => {
  const data = await UsdtDeposit.find().populate("userId", "username name").sort({ createdAt: -1 }).lean();
  res.status(200).json({ success: true, data });
});

export const changeDepositLimit = async (req, res) => {
  try {
    const { amount } = req.body;
    const userId = req.admin?._id;

    if (!userId) {
      return res.status(401).json({
        message: "Unauthorized",
        success: false,
      });
    }

    if (!amount || amount <= 0) {
      return res.status(400).json({
        message: "Amount must be greater than zero",
        success: false,
      });
    }

    // Replace existing deposit limit for the user
    const deposit = await Deposit.findOneAndUpdate(
      {},
      {
        amount,
        createdAt: new Date(),
      },
      {
        new: true,
        upsert: true,
      },
    );

    return res.status(200).json({
      message: "Deposit limit updated successfully",
      success: true,
      settings: {
        amount: deposit.amount,
        userId: deposit.userId,
      },
    });
  } catch (err) {
    console.error("Error updating deposit limit:", err);
    return res.status(500).json({
      message: "Failed to update",
      success: false,
      error: err.message,
    });
  }
};
export const blockUserWithdrawal = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(401).json({
        message: "User is required",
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

    user.withdrawalBlock = true;
    await user.save();

    return res.status(200).json({
      message: "User withdrawal blocked successfully",
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Server Error",
      success: false,
    });
  }
};
export const unblockUserWithdrawal = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(401).json({
        message: "User is required",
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

    user.withdrawalBlock = false;
    await user.save();

    return res.status(200).json({
      message: "User withdrawal unblocked successfully",
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Server Error",
      success: false,
    });
  }
};

export const toggleUserWithdrawalBlock = async (req, res) => {
  try {
    const { userId, block } = req.body;

    if (!userId || typeof block !== "boolean") {
      return res.status(400).json({
        message: "User ID and block (true/false) are required",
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

    user.withdrawalBlock = block;
    await user.save();

    return res.status(200).json({
      message: `User withdrawal ${
        block ? "blocked" : "unblocked"
      } successfully`,
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Server Error",
      success: false,
    });
  }
};

export const eachUserWithdrawalLimitAmountSet = async (req, res) => {
  try {
    const { userId, amount } = req.body;

    if (!userId || typeof amount !== "number" || amount <= 0) {
      return res.status(400).json({
        message: "Valid userId and amount are required",
        success: false,
      });
    }

    const user = await UserModel.findOne({ username: userId });
    if (!user) {
      return res.status(404).json({
        message: "User not found",
        success: false,
      });
    }

    user.dailyWithdrawalLimit = amount;
    await user.save();

    return res.status(200).json({
      message: `Daily withdrawal limit for user set to $${amount}`,
      success: true,
    });
  } catch (error) {
    console.error("Set withdrawal limit error:", error.message);
    return res.status(500).json({
      message: "Internal server error",
      success: false,
    });
  }
};

export const getuserInfoByUsername = asyncHandler(async (req, res) => {
  const { username } = req.body;
  if (!username)
    return res.status(400).json({ message: "Username is required" });
  const user = await UserModel.findOne({ username }).populate("username name");
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
  return res.status(200).json({
    message: "User info fetched successfully",
    success: true,
    data: user,
  });
});

export const getMatchingRankAndRewardHistory = asyncHandler(
  async (req, res) => {
    const adminId = req.admin._id;
    if (!adminId) throw new CustomError("Admin not found", 404);

    const matchingIncome = await RankReward.find()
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

import { isAddress, getAddress } from "ethers";
import UsdtDeposit from "../models/usdtDeposit.model.js";

export const updateProfileById = asyncHandler(async (req, res) => {
  const adminId = req.admin?._id;
  if (!adminId) throw new CustomError("Admin not found", 404);

  const {
    userId,
    name,
    email,
    mobile,
    country,
    countryCode,
    dialCode,
    packageWallet,
    mainWallet,
    incomeWallet,
    walletAddress,
    withdrawalAddress,
    password,
  } = req.body;

  if (!userId) throw new CustomError("userId is required", 400);

  const user = await UserModel.findById(userId);
  if (!user) throw new CustomError("User not found", 404);

  // Helper: true only when the field was actually sent in the request
  const isProvided = (value) => value !== undefined && value !== null && value !== "";

  // Name
  if (isProvided(name)) user.name = String(name).trim();

  // Country name
  if (isProvided(country)) user.country = String(country).trim();

  // Country code, e.g. "IN"
  if (isProvided(countryCode)) user.countryCode = String(countryCode).trim().toUpperCase();

  // Dial code, e.g. "+91" (handled before mobile so mobile can be normalized with it)
  if (isProvided(dialCode)) {
    const normalizedDialCode = String(dialCode).trim();
    if (!/^\+\d{1,4}$/.test(normalizedDialCode)) {
      throw new CustomError("Invalid dial code", 400);
    }
    user.dialCode = normalizedDialCode;
  }

  // Email: normalize and make sure no other user already has it
  if (isProvided(email)) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (normalizedEmail !== user.email) {
      const emailTaken = await UserModel.exists({
        email: normalizedEmail,
        _id: { $ne: userId },
      });
      if (emailTaken) throw new CustomError("Email already in use", 409);
      user.email = normalizedEmail;
    }
  }

  // Mobile: strip dial code prefix if present, then check uniqueness
  if (isProvided(mobile)) {
    let normalizedMobile = String(mobile).trim().replace(/\s+/g, "");
    const prefix = (user.dialCode || "").trim();

    if (prefix && normalizedMobile.startsWith(prefix)) {
      normalizedMobile = normalizedMobile.slice(prefix.length);
    }

    if (!/^\d{6,15}$/.test(normalizedMobile)) {
      throw new CustomError("Invalid mobile number", 400);
    }

    if (normalizedMobile !== user.mobile) {
      const mobileTaken = await UserModel.exists({
        mobile: normalizedMobile,
        _id: { $ne: userId },
      });
      if (mobileTaken) throw new CustomError("Mobile number already in use", 409);
      user.mobile = normalizedMobile;
    }
  }

  // Wallets: allow 0, reject negative or non-numeric values
  if (isProvided(packageWallet)) {
    const amount = Number(packageWallet);
    if (Number.isNaN(amount) || amount < 0) {
      throw new CustomError("Invalid packageWallet amount", 400);
    }
    user.packageWallet = amount;
  }

  if (isProvided(mainWallet)) {
    const amount = Number(mainWallet);
    if (Number.isNaN(amount) || amount < 0) {
      throw new CustomError("Invalid mainWallet amount", 400);
    }
    user.mainWallet = amount;
  }

  if (isProvided(incomeWallet)) {
    const amount = Number(incomeWallet);
    if (Number.isNaN(amount) || amount < 0) {
      throw new CustomError("Invalid incomeWallet amount", 400);
    }
    user.incomeWallet = amount;
  }

  // BEP-20 USDT withdrawal address ("none" clears it)
  if (isProvided(withdrawalAddress)) {
    const raw = String(withdrawalAddress).trim();
    if (raw.toLowerCase() === "none") user.withdrawalAddress = null;
    else if (!isAddress(raw)) throw new CustomError("Invalid withdrawal address", 400);
    else user.withdrawalAddress = getAddress(raw);
    user.withdrawalAddressUpdatedAt = new Date();
  }

  // Wallet address: validate EVM format, store lowercase, check uniqueness
  if (isProvided(walletAddress)) {
    const rawAddress = String(walletAddress).trim();
    if (!isAddress(rawAddress)) {
      throw new CustomError("Invalid wallet address", 400);
    }

    const normalizedAddress = rawAddress.toLowerCase();
    if (normalizedAddress !== user.walletAddress?.toLowerCase()) {
      const addressTaken = await UserModel.exists({
        walletAddress: normalizedAddress,
        _id: { $ne: userId },
      });
      if (addressTaken) throw new CustomError("Wallet address already in use", 409);
      user.walletAddress = normalizedAddress;
    }
  }

  // Password: validate length and hash before saving
  // NOTE: remove the bcrypt.hash call if UserModel already hashes in a pre("save") hook
  if (isProvided(password)) {
    if (String(password).length < 6) {
      throw new CustomError("Password must be at least 6 characters", 400);
    }
    user.password = await bcrypt.hash(String(password), 10);
  }

  await user.save();

  return res.status(200).json({
    success: true,
    message: "Profile updated successfully",
  });
});

export const getP2PHistory = asyncHandler(async (req, res) => {
  const adminId = req.admin._id;
  if (!adminId) throw new CustomError("Admin not found", 404);

  const p2pHistory = await P2PTransferHistory.find()
    .populate("senderId", "name username")
    .populate("receiverId", "name username")
    .sort({ createdAt: -1 });

  if (!p2pHistory || p2pHistory.length === 0)
    throw new CustomError("P2P  History not found", 404);

  return res.status(200).json({
    success: true,
    message: "P2P  History fetched",
    data: p2pHistory,
  });
});

export const addPackageWallerAmount = asyncHandler(async (req, res) => {
  const adminId = req.admin._id;
  if (!adminId) throw new CustomError("Admin not found", 404);

  const { username, amount } = req.body;
  if (!username || !amount)
    throw new CustomError("All fields are required", 400);

  const amountInNumber = Number(req.body.amount);
  const user = await UserModel.findOne({ username });
  if (!user) throw new CustomError("User not found", 404);

  user.packageWallet += amountInNumber;
  await user.save();
  await PackageWallet.create({
    userId: user._id,
    amount: amountInNumber,
  });
  return res.status(200).json({
    success: true,
    message: "Package wallet topped up successfully",
  });
});

export const getPackageWalletHistory = asyncHandler(async (req, res) => {
  const adminId = req.admin._id;
  if (!adminId) throw new CustomError("Admin not found", 404);

  const packageWalletHistory = await PackageWallet.find()
    .populate("userId", "name username")
    .sort({ createdAt: -1 });

  if (!packageWalletHistory || packageWalletHistory.length === 0)
    throw new CustomError("Package wallet history not found", 404);

  return res.status(200).json({
    success: true,
    message: "Package wallet history fetched",
    data: packageWalletHistory,
  });
});
