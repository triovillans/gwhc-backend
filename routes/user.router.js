import express from "express";
import {
  addEmail,
  depositAmount,
  getAllHelpAndSupportHistory,
  getAllPlan,
  getBinaryTree,
  getInvestmentHistoryById,
  getLevelIncomeHistory,
  getProfile,
  getreferalHistoryByID,
  getRoiIncomeHistory,
  getUsersCountByLevel,
  helpAndSupport,
  makeInvestment,
  reset2FAHandler,
  sendOtpForWithdrwal,
  uploadBannerBlink,
  setWalletAddress,
  getWithdrawalAddress,
  saveWithdrawalAddress,
  userLogin,
  userLogout,
  userRegister,
  verify2FAHandler,
  verifyEmail,
  withdrawalHistory,
  updateUserProfile,
  getAllDirectUsers,
  getMatchingRankAndRewardHistory,
  P2PTransfer,
  getUsername,
  getP2PHistory,
  getBinaryTreeByUserId,
  getMyBinaryTree,
  getUserLeftRight,
  myDirectUsers,
  getBusinessDetails,
  getPackageWalletHistory,
  sendOtpForWithdrawal,
  makeInvestmentByPackageWallet,
  swapMainToPackage,
  getActivationDate,
  makeInvestmentByPackageWallettoUser,
  sendOtpForResetPassword,
  resetPassword,
  getIncomeSummary,
  changePassword,
  getPlanConfig,
  getPlanStatus,
  submitUsdtDeposit,
  getUsdtDepositHistory,
} from "../controllers/user.controller.js";
import IsAuthenticated from "../middlewares/IsAuthenticated.js";
import { getDashboard, getMyLedger, getMyTeam } from "../controllers/panel.controller.js";
import { processWithdrawal } from "../controllers/withdrwal.controller.js";
import { getBanners } from "../controllers/admin.controller.js";
// import { sendOTP } from "../utils/otp.js";

const router = express.Router();

router.route("/register").post(userRegister);
router.route("/login").post(userLogin);
router.route("/logout").post(IsAuthenticated, userLogout);
router.route("/get-packages").get(getAllPlan);
router.get("/plan-config", getPlanConfig);
router.get("/plan-status", IsAuthenticated, getPlanStatus);
router.get("/dashboard", IsAuthenticated, getDashboard);
router.get("/ledger", IsAuthenticated, getMyLedger);
router.get("/team", IsAuthenticated, getMyTeam);
router.post("/deposit", IsAuthenticated, submitUsdtDeposit);
router.get("/deposit-history", IsAuthenticated, getUsdtDepositHistory);
router.route("/get-Profile").get(IsAuthenticated, getProfile);
router.route("/getRoi-history").get(IsAuthenticated, getRoiIncomeHistory);
router
  .route("/getLevelIncome-history")
  .get(IsAuthenticated, getLevelIncomeHistory);
router
  .route("/investment-history")
  .get(IsAuthenticated, getInvestmentHistoryById);
router.route("/buy-package").post(IsAuthenticated, makeInvestment);
router.route("/get-binary").get(IsAuthenticated, getBinaryTree);
// router.route("/get-downline").get(IsAuthenticated, getDowunlineUsers);
router.route("/support/create").post(IsAuthenticated, helpAndSupport);
router.route("/getreferal-history").get(IsAuthenticated, getreferalHistoryByID);
router.route("/getLevelUsers").get(IsAuthenticated, getUsersCountByLevel);
router.route("/withdraw-request").post(IsAuthenticated, processWithdrawal);
router
  .route("/support/messages")
  .get(IsAuthenticated, getAllHelpAndSupportHistory);
router.get("/get-banners", getBanners);
router.get("/withdrawals-history", IsAuthenticated, withdrawalHistory);
router.post("/verify-2fa", IsAuthenticated, verify2FAHandler);
router.post("/reset-2fa", IsAuthenticated, reset2FAHandler);
router.get("/get-deposit-amount", IsAuthenticated, depositAmount);
router.get("/change-blink", IsAuthenticated, uploadBannerBlink);
router.post("/verify-email", IsAuthenticated, verifyEmail);
router.post("/add-email", IsAuthenticated, addEmail);
// router.get("/send-otp", IsAuthenticated, sendOtpForWithdrwal);
router.post("/set-wallet", IsAuthenticated, setWalletAddress);
// BEP-20 USDT withdrawal address (login password, no OTP)
router.get("/withdrawal-address", IsAuthenticated, getWithdrawalAddress);
router.post("/withdrawal-address", IsAuthenticated, saveWithdrawalAddress);
router.get("/income-summary", IsAuthenticated, getIncomeSummary);
router.post("/update", IsAuthenticated, updateUserProfile);
router.post("/change-password", IsAuthenticated, changePassword);
router.get("/get-direct-users", IsAuthenticated, getAllDirectUsers);
router.post("/p2p-transfer", IsAuthenticated, P2PTransfer);
router.get("/p2p-history", IsAuthenticated, getP2PHistory);
router.post("/buy-with-profitWallet", IsAuthenticated, getUsername);
router.post("/get-username", IsAuthenticated, getUsername);
router.get(
  "/get-matching-rank-reward-income",
  IsAuthenticated,
  getMatchingRankAndRewardHistory,
);
router.get("/tree/my-binary", IsAuthenticated, getMyBinaryTree);
router.get("/tree/:userId", IsAuthenticated, myDirectUsers);
router.get("/total-business", IsAuthenticated, getBusinessDetails);
router.get("/send-otp", IsAuthenticated, sendOtpForWithdrawal);
router.post("/swap", IsAuthenticated, swapMainToPackage);
router.get("/get-activation-date", IsAuthenticated, getActivationDate);
router.post(
  "/add-investment-to-user",
  IsAuthenticated,
  makeInvestmentByPackageWallettoUser,
);
router.post(
  "/buy-package-by-package-wallet",
  IsAuthenticated,
  makeInvestmentByPackageWallet,
);
router.get(
  "/get-package-wallet-history",
  IsAuthenticated,
  getPackageWalletHistory,
);

router.post("/send-otp-email", sendOtpForResetPassword);
router.post("/reset-password", resetPassword);

export default router;
