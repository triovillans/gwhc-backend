import express from "express";
import {
  addPackageWallerAmount,
  adminLogin,
  adminRegister,
  allUsers,
  allWithdrwal,
  changeDepositLimit,
  getDepositSettings,
  setDepositAddress,
  getAllUsdtDeposits,
  changeMinMaxTransaction,
  changeWithdrwallimitCount,
  deleteBanner,
  eachUserWithdrawalLimitAmountSet,
  getAllIncomes,
  getAllMessage,
  getAllReferalBonus,
  getAllUsers,
  getBanners,
  getDailyRoi,
  getLevelIncomeHistory,
  getMatchingRankAndRewardHistory,
  getP2PHistory,
  getPackageWalletHistory,
  getProfile,
  getRoiHistory,
  getTotalInvestedUsers,
  getuserInfoByUsername,
  ticketApprove,
  ticketReject,
  toggleUserBlockStatus,
  toggleUserWithdrawalBlock,
  updateGlobalLimit,
  updateProfileById,
  uploadBanner,
} from "../controllers/admin.controller.js";
import { createPlan } from "../controllers/plan.controller.js";
import { isAdminAuthenticated } from "../middlewares/adminMiddleware.js";
import {
  adminOverview,
  adminMembers,
  adminLedger,
  adminWithdrawals,
  adminRoiRuns,
  adminLevelSummary,
  adminMatching,
  adminRewards,
  adminDeliverReward,
  adminSalary,
} from "../controllers/panel.controller.js";
import bannerUpload from "../utils/multer.js";
import {
  approveWithdrawal,
  rejectWithdrawal,
  uploadWithdrawalSlip,
} from "../controllers/withdrwal.controller.js";
import { slipUpload } from "../utils/slipUpload.js";

const router = express.Router();
router.route("/register").post(adminRegister);
router.route("/login").post(adminLogin);
// Admin panel (lean, optimized reads)
router.get("/panel/overview", isAdminAuthenticated, adminOverview);
router.get("/panel/members", isAdminAuthenticated, adminMembers);
router.get("/panel/ledger", isAdminAuthenticated, adminLedger);
router.get("/panel/withdrawals", isAdminAuthenticated, adminWithdrawals);
router.get("/panel/roi-runs", isAdminAuthenticated, adminRoiRuns);
router.get("/panel/level-summary", isAdminAuthenticated, adminLevelSummary);
router.get("/panel/matching", isAdminAuthenticated, adminMatching);
router.get("/panel/rewards", isAdminAuthenticated, adminRewards);
router.post("/panel/rewards/:id/deliver", isAdminAuthenticated, adminDeliverReward);
router.get("/panel/salary", isAdminAuthenticated, adminSalary);
router.route("/getProfile").get(isAdminAuthenticated, getProfile);
router.route("/getAllUsers").get(isAdminAuthenticated, allUsers);
router.route("/getAllRoi-history").get(isAdminAuthenticated, getDailyRoi);
router.route("/getAllIncomes").get(isAdminAuthenticated, getAllIncomes);
router.route("/create-plan").post(isAdminAuthenticated, createPlan);
router
  .route("/getAllInvestedUsers")
  .get(isAdminAuthenticated, getTotalInvestedUsers);
router
  .route("/getAllReferalBonus-history")
  .get(isAdminAuthenticated, getAllReferalBonus);
router
  .route("/getAllLevelIncome-history")
  .get(isAdminAuthenticated, getLevelIncomeHistory);
router.route("/support-in-process").get(isAdminAuthenticated, getAllMessage);
router.post(
  "/support/status/approve/:ticketId",
  isAdminAuthenticated,
  ticketApprove
);
router.post(
  "/support/status/reject/:ticketId",
  isAdminAuthenticated,
  ticketReject
);
router.get("/get-roi-history", isAdminAuthenticated, getRoiHistory);
router.post("/upload-banner", bannerUpload.single("banner"), uploadBanner);
router.get("/get-banners", getBanners);
router.get("/delete-banner/:id", deleteBanner);
router.get("/withdrwal-limit", isAdminAuthenticated, updateGlobalLimit);
router.get("/all-users", isAdminAuthenticated, getAllUsers);
router.get("/withdrawal-reports", isAdminAuthenticated, allWithdrwal);
router.post("/toggle-user-block", isAdminAuthenticated, toggleUserBlockStatus);
router.post(
  "/change-per-day-limit-count",
  isAdminAuthenticated,
  changeWithdrwallimitCount
);
router.post(
  "/change-min-max-limit",
  isAdminAuthenticated,
  changeMinMaxTransaction
);
router.post("/change-package-amount", isAdminAuthenticated, changeDepositLimit);
router.get("/deposit-settings", isAdminAuthenticated, getDepositSettings);
router.post("/deposit-address", isAdminAuthenticated, setDepositAddress);
router.get("/usdt-deposits", isAdminAuthenticated, getAllUsdtDeposits);
router.post(
  "/set-withdrawal-limit",
  isAdminAuthenticated,
  eachUserWithdrawalLimitAmountSet
);
router.post(
  "/withdrawal-block",
  isAdminAuthenticated,
  toggleUserWithdrawalBlock
);
// Approve: JSON, or multipart with an optional payment slip (field "slip")
router.post("/withdrawal-approve", isAdminAuthenticated, slipUpload, approveWithdrawal);
router.post("/withdrawals/:id/slip", isAdminAuthenticated, slipUpload, uploadWithdrawalSlip);
router.post("/withdrawal-reject", isAdminAuthenticated, rejectWithdrawal);
router.post("/get-username", isAdminAuthenticated, getuserInfoByUsername);
router.get(
  "/get-matching-rank-reward-income",
  isAdminAuthenticated,
  getMatchingRankAndRewardHistory
);
router.post("/update-profile", isAdminAuthenticated, updateProfileById);
router.get("/get-p2p-history", isAdminAuthenticated, getP2PHistory);
router.post(
  "/topup-packageWallet",
  isAdminAuthenticated,
  addPackageWallerAmount
);
router.get(
  "/get-packageWallet-history",
  isAdminAuthenticated,
  getPackageWalletHistory
);

export default router;
