import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

// One 12-month salary period of a member. Months are IST "YYYY-MM" keys.
const salaryCycleSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: "UserModel", required: true },
    title: { type: String, required: true }, // SALARY_10K ... SALARY_10L (see SALARY_TIERS)
    target: { type: Number, required: true }, // matching volume target
    salary: { type: Number, required: true }, // per month
    maintainVolume: { type: Number, required: true }, // 30% of target, per month
    year: { type: Number, default: 1 }, // 1st, 2nd ... salary year of the member
    // Matching volume this cycle was counted from (0, or the volume when the
    // previous year ended) and the volume reached at qualification
    baseline: { type: Number, default: 0 },
    qualifyingVolume: { type: Number, default: 0 },
    qualifiedMonth: { type: String, required: true }, // month the target was reached
    startMonth: { type: String, required: true }, // first salary month
    endMonth: { type: String, required: true }, // 12th salary month
    status: {
      type: String,
      enum: ["active", "upgraded", "completed"],
      default: "active",
    },
    // Matching volume when the 12 months ended: baseline of the next year
    endVolume: { type: Number, default: null },
    monthsPaid: { type: Number, default: 0 },
    monthsMissed: { type: Number, default: 0 },
    totalPaid: { type: Number, default: 0 },
  },
  { timestamps: true },
);
salaryCycleSchema.index({ userId: 1, qualifiedMonth: 1 }, { unique: true });
salaryCycleSchema.index({ status: 1 });

// One month's salary of a cycle: credited, or missed (30% not maintained)
const salaryPayoutSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: "UserModel", required: true },
    cycleId: { type: ObjectId, ref: "SalaryCycle", required: true },
    title: { type: String, required: true },
    month: { type: String, required: true },
    monthNo: { type: Number, required: true }, // 1..12 within the cycle
    salary: { type: Number, required: true }, // salary of the tier
    amount: { type: Number, default: 0 }, // credited (after the 2× cap)
    monthVolume: { type: Number, default: 0 }, // new matching volume in the month
    requiredVolume: { type: Number, default: 0 },
    status: { type: String, enum: ["credited", "missed"], required: true },
  },
  { timestamps: true },
);
salaryPayoutSchema.index({ userId: 1, month: 1 }, { unique: true });

// Marks a month as fully processed so the daily cron skips it
const salaryRunSchema = new mongoose.Schema(
  {
    month: { type: String, required: true, unique: true },
    paid: { type: Number, default: 0 },
    missed: { type: Number, default: 0 },
    qualified: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const SalaryCycle =
  mongoose.models.SalaryCycle || mongoose.model("SalaryCycle", salaryCycleSchema);
export const SalaryPayout =
  mongoose.models.SalaryPayout || mongoose.model("SalaryPayout", salaryPayoutSchema);
export const SalaryRun =
  mongoose.models.SalaryRun || mongoose.model("SalaryRun", salaryRunSchema);
