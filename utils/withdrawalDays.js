// Withdrawals are open only on Saturday and Sunday (IST)
const IST_OFFSET = 5.5 * 60 * 60 * 1000;
const WITHDRAWAL_DAYS = [6, 0]; // Saturday, Sunday

export const WITHDRAWAL_DAYS_MESSAGE =
  "Withdrawals are allowed only on Saturday and Sunday (IST).";

export const isWithdrawalDay = (date = new Date()) => {
  const dayIST = new Date(date.getTime() + IST_OFFSET).getUTCDay();
  return WITHDRAWAL_DAYS.includes(dayIST);
};
