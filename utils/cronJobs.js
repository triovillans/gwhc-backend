import cron from "node-cron";
import { distributeDailyROI } from "./distributeDailyROI.js";
import { checkAndDistributeTeamRewards } from "./teamRewards.js";
import { distributeSalary } from "./salary.js";

let isWorkerRunning = false;
// CRON_ENABLED=false turns the jobs off on this server (e.g. extra PM2
// instances). Jobs also hold a DB lock, so two servers never run one together.
const schedule = (...args) =>
  process.env.CRON_ENABLED === "false" ? null : cron.schedule(...args);
const IST = { timezone: "Asia/Kolkata" };

// ROI is credited Monday to Friday only (no ROI on Saturday / Sunday)
schedule(
  "10 0 * * 1-5",
  async () => {
    if (isWorkerRunning) return console.log("⚠️ ROI already running, skip.");
    isWorkerRunning = true;
    try {
      console.log("⏳ Running Daily ROI Distribution at 12:10 AM IST...");
      await distributeDailyROI();
      console.log("✅ Daily ROI done.");
    } catch (err) {
      console.error("❌ Error in distributeDailyROI:", err.message);
    } finally {
      isWorkerRunning = false;
    }
  },
  IST,
);

// Team business rewards (40:60 matching volume): every hour
schedule(
  "0 * * * *",
  async () => {
    try {
      console.log("✅ Team rewards done:", await checkAndDistributeTeamRewards());
    } catch (err) {
      console.error("❌ Error in checkAndDistributeTeamRewards:", err.message);
    }
  },
  IST,
);

// Monthly salary for the previous month: checked daily at 00:30 IST, so a
// missed 1st is caught up the next day (a processed month is skipped)
schedule(
  "30 0 * * *",
  async () => {
    try {
      console.log("✅ Salary:", await distributeSalary());
    } catch (err) {
      console.error("❌ Error in distributeSalary:", err.message);
    }
  },
  IST,
);
