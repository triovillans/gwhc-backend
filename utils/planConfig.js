// =====================================================================
// Nutritional Health Package: single source of truth for every income rule.
// =====================================================================

// Package: $100. Purchases and retopups are in whole packages ($100, $200 ...)
export const PACKAGE = { name: "Nutritional Health Package", price: 100 };

// 1. Direct referral income: 5% of the package value to the sponsor.
//    Paid on every purchase and every retopup. (There is no level income on
//    packages: level income is paid on ROI, see 3.)
export const DIRECT_INCOME_PERCENT = 5;

// 2. Daily ROI: 0.5% of each active package, Monday to Friday only (IST).
export const DAILY_ROI_PERCENT = 0.5;
export const ROI_DAYS = [1, 2, 3, 4, 5];

// 3. ROI level income (ROI on ROI): 50% of the ROI a member actually gets
//    each day goes to their 10 uplines; levels 9 and 10 get a bit more.
//    Percent of the ROI amount: 4.5% × 8 + 7% × 2 = 50%.
//    Inactive uplines get nothing, everything goes through the 2× cap.
export const ROI_LEVEL_INCOME_PERCENTS = [4.5, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5, 7, 7];
//    Every active direct referral unlocks 2 levels (5 directs = all 10).
//    Income of a locked level is not paid (no roll-up).
export const LEVELS_PER_DIRECT = 2;
export const levelsUnlocked = (activeDirects) =>
  Math.min(ROI_LEVEL_INCOME_PERCENTS.length, activeDirects * LEVELS_PER_DIRECT);

// 4. Capping: total income (ROI + direct + ROI level + rewards + salary) is capped at 2×
//    the member's total packages. Once reached, income stops (not credited),
//    all running packages complete and withdrawal is blocked. A Retopup adds
//    2× its amount to the cap: income, ROI and withdrawal start again.
export const CAP_MULTIPLIER = 2;

// 5. Matching (non-binary, 40:60): the power leg (highest-business direct)
//    makes 40% of the matching volume, all other legs together make 60%.
export const MATCHING_RATIO = { power: 40, weak: 60 };

// 6. Team business rewards on the 40:60 matching volume (each once).
//    Cash rewards are percent of the milestone and count towards the cap;
//    tours are delivered by the admin.
export const TEAM_REWARDS = [
  { title: "TEAM_1K", business: 1000, percent: 5, reward: "5% reward" },
  { title: "TEAM_3K", business: 3000, percent: 5, reward: "5% reward" },
  { title: "TEAM_5K", business: 5000, percent: 0, reward: "Local tour" },
  { title: "TEAM_10K", business: 10000, percent: 0, reward: "Goa tour" },
  { title: "TEAM_20K", business: 20000, percent: 0, reward: "International tour" },
];

// 6b. Salary (replaces the Royalty) on the same 40:60 matching volume.
//     The highest target reached pays its salary every month for 12 months.
//     Each month the member must add new matching volume of at least 30% of
//     that target, otherwise that month's salary is not paid (no carry over).
//     After the 12 months the target must be reached again with new business
//     (volume since the year ended) to get another 12 months.
//     Reaching a higher target during the year upgrades the salary and starts
//     a new 12 months. Salary counts towards the 2× cap.
//     Every target is a rank: reaching it gives the member that rank
//     (user.currentRank). The rank is the highest ever reached: it does not
//     go down when a year ends or a lower target is reached again.
export const SALARY_TIERS = [
  { title: "SALARY_10K", rank: "Silver", business: 10000, salary: 200 },
  { title: "SALARY_20K", rank: "Gold", business: 20000, salary: 400 },
  { title: "SALARY_50K", rank: "Star 01", business: 50000, salary: 700 },
  { title: "SALARY_1L", rank: "Star 02", business: 100000, salary: 1200 },
  { title: "SALARY_2L", rank: "Diamond", business: 200000, salary: 2200 },
  { title: "SALARY_5L", rank: "Blue Diamond", business: 500000, salary: 5500 },
  { title: "SALARY_10L", rank: "Royal Diamond", business: 1000000, salary: 11000 },
];
// Rank number of a tier: 1 = Silver ... 7 = Royal Diamond (0 = no rank)
export const rankLevelOf = (title) => SALARY_TIERS.findIndex((t) => t.title === title) + 1;
export const SALARY_MONTHS = 12;
export const SALARY_MAINTAIN_PERCENT = 30;
export const salaryMaintainVolume = (target) => round((target * SALARY_MAINTAIN_PERCENT) / 100);
// Highest tier a volume reaches (or null)
export const salaryTierFor = (volume) =>
  [...SALARY_TIERS].reverse().find((t) => volume >= t.business) ?? null;

// 6c. Two wallets
//     ROI Wallet (mainWallet): daily ROI only, withdrawal once a month (any day).
//     Income Wallet (incomeWallet): every other income (direct, level, ROI
//     level, team rewards, salary), withdrawal once a week on Saturday / Sunday.
//     period: one withdrawal per IST "month" or "week" (week = Monday to Sunday)
//     days: IST weekdays withdrawals are open (0 = Sunday), null = every day
export const WALLETS = {
  main: {
    key: "main",
    field: "mainWallet",
    lastField: "lastRoiWithdrawalDate",
    label: "ROI Wallet",
    period: "month",
    days: null,
  },
  income: {
    key: "income",
    field: "incomeWallet",
    lastField: "lastIncomeWithdrawalDate",
    label: "Income Wallet",
    period: "week",
    days: [6, 0],
  },
};
// Wallet an income field is credited to
export const walletFieldFor = (incomeField) =>
  incomeField === "totalRoi" ? WALLETS.main.field : WALLETS.income.field;
// "main" / "mainWallet" / "roi" → WALLETS.main, "income" / "incomeWallet" → WALLETS.income
export const walletByName = (name) => {
  const n = String(name ?? "").trim().toLowerCase();
  if (["main", "mainwallet", "roi", "roiwallet"].includes(n)) return WALLETS.main;
  if (["income", "incomewallet"].includes(n)) return WALLETS.income;
  return null;
};

// 7. Terms & Conditions
export const MIN_INVESTMENT = PACKAGE.price;
export const MIN_DEPOSIT = 20; // QR deposit to the Package Wallet
export const MIN_WITHDRAWAL = 10;
export const WITHDRAWAL_FEE_PERCENT = 10; // ecosystem fee
export const WITHDRAWAL_PROCESSING = "24 hours";

export const round = (n) => Math.round(n * 10000) / 10000;

export const isPackageAmount = (amount) =>
  Number.isFinite(amount) && amount >= PACKAGE.price && amount % PACKAGE.price === 0;

// Matching volume the legs can support while keeping the 40:60 ratio
export const matchingVolume = (power, weak) =>
  round(Math.min(power / (MATCHING_RATIO.power / 100), weak / (MATCHING_RATIO.weak / 100)));

export const capLimit = (totalInvestment) => round(CAP_MULTIPLIER * (totalInvestment || 0));

// Capped = has a package and has earned the full 2× of it
export const isCapped = (user) =>
  (user?.totalInvestment || 0) > 0 && (user.capEarned || 0) >= capLimit(user.totalInvestment);
