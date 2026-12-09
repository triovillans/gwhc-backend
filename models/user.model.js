import mongoose from "mongoose";

// ---------------------------
// Wallets Subschema
// ---------------------------
const walletSchema = new mongoose.Schema(
  {
    profit: { type: Number, default: 0 }, // Monthly ROI / profit share
    income: { type: Number, default: 0 }, // Referral / Matching income
    package: { type: Number, default: 0 }, // Used for purchasing plans
    credit: { type: Number, default: 0 }, // Misc. rewards or bonuses
    livePortfolio: { type: Number, default: 0 }, // Active invested funds
    autopool: { type: Number, default: 0 }, // Autopool system wallet

    // 🆕 NEW
    leadershipBonus: { type: Number, default: 0 }, // For Leadership Bonus Sharing (LB)
    profitShareBonus: { type: Number, default: 0 }, // For monthly profit sharing distribution
    rankReward: { type: Number, default: 0 }, // Rank-based fixed rewards (like Bronze, Gold, etc.)
  },
  { _id: false },
);

// ---------------------------
// Business Tracking Subschema
// ---------------------------
const businessSchema = new mongoose.Schema(
  {
    leftBusiness: { type: Number, default: 0 },
    rightBusiness: { type: Number, default: 0 },
    matchedBusiness: { type: Number, default: 0 },
    totalBusinessMonthly: { type: Number, default: 0 },
    monthlyMatchingVolume: { type: Number, default: 0 },
    totalBusiness: { type: Number, default: 0 },
    monthlyLeft: { type: Number, default: 0 },
    monthlyRight: { type: Number, default: 0 },
    lastUpdatedMonth: { type: Number },
    lastUpdatedYear: { type: Number },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    // ------------------ BASIC INFO ------------------
    referralCode: { type: String, required: true, unique: true },
    twoFASecret: { type: String },
    loginBlocked: { type: Boolean, default: false },
    loginBlockedDate: { type: Date, default: null },

    sponserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      default: null,
    },
    parentReferedCode: { type: String, default: null },

    username: { type: String, unique: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    mobile: { type: String, default: null, trim: true }, // national number, without dial code
    country: { type: String, default: null, trim: true }, // e.g. "India"
    countryCode: { type: String, default: null, uppercase: true, trim: true }, // ISO 3166-1 alpha-2, e.g. "IN"
    dialCode: { type: String, default: null, trim: true }, // e.g. "+91"
    otp: { type: String, default: null },
    otpExpiresAt: { type: Date, default: null },
    isEmailVerified: { type: Boolean, default: false },
    walletAddress: { type: String, unique: true, sparse: true },
    // BEP-20 USDT address every withdrawal is paid to (set by the member with
    // password + OTP, or by admin). Separate from walletAddress (login / 2FA).
    withdrawalAddress: { type: String, default: null },
    withdrawalAddressUpdatedAt: { type: Date, default: null },
    isVerified: { type: Boolean, default: false },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    status: { type: Boolean, default: false },
    activeDate: { type: Date, default: null },
    directLeft: { type: Number, default: 0 },
    directRight: { type: Number, default: 0 },
    directSide: { type: String, enum: ["left", "right"], default: null },
    directLeftUsers: [
      { type: mongoose.Schema.Types.ObjectId, ref: "UserModel" },
    ],
    directRightUsers: [
      { type: mongoose.Schema.Types.ObjectId, ref: "UserModel" },
    ],
    leftCount: { type: Number, default: 0 },
    rightCount: { type: Number, default: 0 },
    totalMatching: { type: Number, default: 0 },
    dailyMatchingIncome: { type: Number, default: 0 },
    totalMatchingIncome: { type: Number, default: 0 },

    rank: { type: String, default: "None" },
    rewardIncome: { type: Number, default: 0 },
    salaryIncome: { type: Number, default: 0 }, // monthly salary (40:60 matching)
    // ------------------ NETWORK & POSITION ------------------
    left: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      default: null,
    },
    clubIncome: { type: Number, default: 0 },
    right: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserModel",
      default: null,
    },
    position: { type: String, enum: ["left", "right", null], default: null },
    referedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "UserModel" }],

    // ------------------ PLAN / PACKAGE INFO ------------------
    currentPlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Package",
      default: null,
    },
    activeItself: {
      type: Boolean,
      default: false,
    },
    name: {
      type: String,
      default: null,
    },
    currentPlanName: { type: String, default: null },
    currentPlanPrice: { type: Number, default: 0 },
    currentPlanROI: { type: Number, default: 0 },
    currentPlanStartDate: { type: Date, default: null },
    currentPlanEndDate: { type: Date, default: null },
    autopoolLevel: { type: Number, default: 0 },
    rankPoints: { type: Number, default: 0 },
    totalServiceLevelIncome: { type: Number, default: 0 },
    todayServiceLevelIncome: { type: Number, default: 0 },
    levelIncome: {
      type: Number,
      default: 0,
    },
    // ------------------ WALLET SYSTEM ------------------
    wallets: { type: walletSchema, default: () => ({}) },

    // ------------------ INVESTMENTS ------------------
    investments: [{ type: mongoose.Schema.Types.ObjectId, ref: "Investment" }],
    totalInvestment: { type: Number, default: 0 },

    // ------------------ EARNINGS / INCOMES ------------------
    dailyRoi: { type: Number, default: 0 },
    totalRoi: { type: Number, default: 0 },
    levelIncome: { type: Number, default: 0 },
    roiLevelIncome: { type: Number, default: 0 }, // ROI on ROI (10 levels)
    directReferalAmount: { type: Number, default: 0 },
    totalEarnings: { type: Number, default: 0 },
    currentEarnings: { type: Number, default: 0 },
    totalPayouts: { type: Number, default: 0 },
    // Income counted towards the 2× cap (cap = 2 × totalInvestment)
    capEarned: { type: Number, default: 0 },

    // ------------------ WITHDRAWALS ------------------
    withdrawalCount: { type: Number, default: 0 },
    lastWithdrawalDate: { type: Date },
    withdrawalBlock: { type: Boolean, default: false },
    dailyWithdrawalLimit: { type: Number, default: 0 },
    password: { type: String, default: null },

    // ------------------ REWARDS ------------------
    businessReward: { type: Number, default: 0 },
    totalbusinessReward: { type: Number, default: 0 },
    monthlyReward: { type: Number, default: 0 },
    totalMonthlyReward: { type: Number, default: 0 },
    qualifiedLevel: { type: Number, default: 0 },

    // ------------------ NEW FIELDS FOR MLM SYSTEM ------------------

    // 💠 BUSINESS TRACKING
    business: { type: businessSchema, default: () => ({}) },

    // 💠 MATCHING SYSTEM
    dailyMatchingEarnings: { type: Number, default: 0 },
    totalMatchingEarnings: { type: Number, default: 0 },
    lastMatchingDate: { type: Date, default: null },
    rankRewardIncome: { type: Number, default: 0 },
    totalPairs: { type: Number, default: 0 },
    // 💠 DIRECT & NETWORK
    totalDirects: { type: Number, default: 0 },
    activeDirects: { type: Number, default: 0 },
    // ROI Wallet: daily ROI only, withdrawal once a month
    mainWallet: {
      type: Number,
      default: 0,
    },
    // Income Wallet: every other income, withdrawal once a week (Sat / Sun)
    incomeWallet: { type: Number, default: 0 },
    lastRoiWithdrawalDate: { type: Date, default: null },
    lastIncomeWithdrawalDate: { type: Date, default: null },
    currentMonthclubIncome: { type: Number, default: 0 },
    packageWallet: {
      type: Number,
      default: 0,
    },
    // Salary rank (Silver ... Royal Diamond), the highest ever reached
    currentRank: {
      type: String,
      default: "None",
    },
    rankLevel: { type: Number, default: 0 }, // 1 = Silver ... 7 = Royal Diamond
    // Latest team business reward (tour / cash milestone)
    currentAward: { type: String, default: "None" },

    rankAchievedDate: { type: Date, default: null },
    aiService: {
      isActive: { type: Boolean, default: false },
      packageId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ServicePackage",
        default: null,
      }, // current active service plan
      packageName: { type: String, default: null },
      packagePrice: { type: Number, default: 0 },
      txHash: { type: String, default: null },
      activatedDate: { type: Date, default: null },
      expiryDate: { type: Date, default: null },
      renewCount: { type: Number, default: 0 },
      renewedLastAt: { type: Date, default: null },
    },
    teamPackages: { type: Number, default: 0 },
    isQualifiedForLB: { type: Boolean, default: false },
    isQualifiedForProfitShare: { type: Boolean, default: false },
    freshMatchingThisMonth: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// ---------------------------
// Indexes
// ---------------------------

userSchema.index({ sponserId: 1 });
userSchema.index({ "aiService.isVerified": 1 });
userSchema.index({ totalInvestment: -1 });
userSchema.index({ rank: 1 });
userSchema.index({ "business.leftBusiness": 1 });
userSchema.index({ "business.rightBusiness": 1 });
userSchema.index({ totalDirects: 1 });

// Never send secrets in API responses (covers res.json(user) and populated
// users). Server code still reads them from the document as usual.
const SENSITIVE_FIELDS = ["password", "otp", "otpExpiresAt", "twoFASecret"];
userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    SENSITIVE_FIELDS.forEach((field) => delete ret[field]);
    return ret;
  },
});

const UserModel = mongoose.model("UserModel", userSchema);
export default UserModel;
