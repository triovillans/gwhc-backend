// Day / month windows in IST (all crons run on IST)
const IST_OFFSET = 5.5 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

export const istDayRange = (date = new Date()) => {
  const t = new Date(date.getTime() + IST_OFFSET);
  t.setUTCHours(0, 0, 0, 0);
  const start = new Date(t.getTime() - IST_OFFSET);
  return { start, end: new Date(start.getTime() + DAY) };
};

export const istMonthRange = (date = new Date()) => {
  const t = new Date(date.getTime() + IST_OFFSET);
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth();
  return {
    start: new Date(Date.UTC(y, m, 1) - IST_OFFSET),
    end: new Date(Date.UTC(y, m + 1, 1) - IST_OFFSET),
    key: `${y}-${m + 1}`,
  };
};
