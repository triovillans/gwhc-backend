// Withdrawal windows per wallet (IST), from WALLETS in planConfig:
//   ROI Wallet: once per month, any day
//   Income Wallet: once per week (Monday–Sunday), on Saturday / Sunday only
import { WALLETS } from "./planConfig.js";

const IST_OFFSET = 5.5 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const istWeekday = (date) => new Date(date.getTime() + IST_OFFSET).getUTCDay();
const istDayStart = (date) => {
  const t = new Date(date.getTime() + IST_OFFSET);
  t.setUTCHours(0, 0, 0, 0);
  return new Date(t.getTime() - IST_OFFSET);
};

export const WITHDRAWAL_DAYS_MESSAGE =
  "Income Wallet withdrawals are allowed only on Saturday and Sunday (IST), once a week. ROI Wallet withdrawals are allowed once a month.";

// Is `wallet` open for withdrawals on this IST day? (default: Income Wallet)
export const isWithdrawalDay = (date = new Date(), wallet = WALLETS.income) => {
  const days = (typeof wallet === "string" ? WALLETS[wallet] : wallet).days;
  return !days || days.includes(istWeekday(date));
};

// Start of the IST week (Monday 00:00) or month containing `date`
export const periodStart = (period, date = new Date()) => {
  const t = new Date(istDayStart(date).getTime() + IST_OFFSET);
  if (period === "month") t.setUTCDate(1);
  else if (period === "week") t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return new Date(t.getTime() - IST_OFFSET);
};
export const nextPeriodStart = (period, date = new Date()) => {
  const t = new Date(periodStart(period, date).getTime() + IST_OFFSET);
  if (period === "month") t.setUTCMonth(t.getUTCMonth() + 1);
  else if (period === "week") t.setUTCDate(t.getUTCDate() + 7);
  else t.setUTCDate(t.getUTCDate() + 1);
  return new Date(t.getTime() - IST_OFFSET);
};

const PERIOD_WORD = { month: "month", week: "week" };

// Withdrawal state of one wallet for a user:
// { open, doneThisPeriod, dayOpen, nextOpenAt, periodStart, message }
export const withdrawalStatus = (wallet, user, now = new Date()) => {
  const w = typeof wallet === "string" ? WALLETS[wallet] : wallet;
  const start = periodStart(w.period, now);
  const last = user?.[w.lastField];
  const doneThisPeriod = Boolean(last && new Date(last) >= start);
  const dayOpen = isWithdrawalDay(now, w);
  const open = dayOpen && !doneThisPeriod;

  let nextOpenAt = null;
  if (!open) {
    let at = (doneThisPeriod ? nextPeriodStart(w.period, now) : new Date(istDayStart(now).getTime() + DAY)).getTime();
    while (!isWithdrawalDay(new Date(at + HOUR), w)) at += DAY;
    nextOpenAt = new Date(at);
  }

  let message = null;
  if (doneThisPeriod)
    message = `${w.label}: only 1 withdrawal is allowed per ${PERIOD_WORD[w.period]}. You can withdraw again from ${nextOpenAt.toISOString().slice(0, 10)}.`;
  else if (!dayOpen)
    message = `${w.label} withdrawals are allowed only on Saturday and Sunday (IST).`;

  return {
    wallet: w.key,
    label: w.label,
    period: w.period,
    open,
    dayOpen,
    doneThisPeriod,
    periodStart: start,
    nextOpenAt,
    message,
  };
};
