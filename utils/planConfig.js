// =====================================================================
// Nutritional Health Package: single source of truth for every income rule.
// =====================================================================

// Package: $100. Purchases and retopups are in whole packages ($100, $200 ...)
export const PACKAGE = { name: "Nutritional Health Package", price: 100 };

// 1. Direct referral income: 10% of the package value to the sponsor.
//    Paid on every purchase and every retopup.
export const DIRECT_INCOME_PERCENT = 10;

// 2. Level income: 10 levels on the package value (total 10%), paid once
//    on every purchase / retopup.
export const LEVEL_INCOME_PERCENTS = [3, 2, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1];
//    Every active direct referral unlocks 2 levels (5 directs = all 10).
//    Income of a locked level is not paid (no roll-up).
export const LEVELS_PER_DIRECT = 2;
export const levelsUnlocked = (activeDirects) =>
  Math.min(LEVEL_INCOME_PERCENTS.length, activeDirects * LEVELS_PER_DIRECT);

// 3. Daily ROI: 0.5% of each active package, Monday to Friday only (IST).
export const DAILY_ROI_PERCENT = 0.5;
export const ROI_DAYS = [1, 2, 3, 4, 5];

// 4. Capping: total income (ROI + direct + level + rewards) is capped at 3×
//    the member's total packages. Once reached, income stops (not credited),
//    all running packages complete and withdrawal is blocked. A Retopup adds
//    3× its amount to the cap: income, ROI and withdrawal start again.
export const CAP_MULTIPLIER = 3;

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

// 7. Terms & Conditions
export const MIN_INVESTMENT = PACKAGE.price;
export const MIN_DEPOSIT = 20; // QR deposit to the Package Wallet
export const MIN_WITHDRAWAL = 20;
export const WITHDRAWAL_FEE_PERCENT = 10; // ecosystem fee
export const WITHDRAWAL_PROCESSING = "24 hours";

export const round = (n) => Math.round(n * 10000) / 10000;

export const isPackageAmount = (amount) =>
  Number.isFinite(amount) && amount >= PACKAGE.price && amount % PACKAGE.price === 0;

// Matching volume the legs can support while keeping the 40:60 ratio
export const matchingVolume = (power, weak) =>
  round(Math.min(power / (MATCHING_RATIO.power / 100), weak / (MATCHING_RATIO.weak / 100)));

export const capLimit = (totalInvestment) => round(CAP_MULTIPLIER * (totalInvestment || 0));

// Capped = has a package and has earned the full 3× of it
export const isCapped = (user) =>
  (user?.totalInvestment || 0) > 0 && (user.capEarned || 0) >= capLimit(user.totalInvestment);
