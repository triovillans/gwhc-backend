import cron from "node-cron";
import { distributeDailyROI } from "./distributeDailyROI.js";
import { checkAndDistributeTeamRewards } from "./teamRewards.js";

let isWorkerRunning = false;
const IST = { timezone: "Asia/Kolkata" };

// ROI is credited Monday to Friday only (no ROI on Saturday / Sunday)
cron.schedule(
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
cron.schedule(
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
