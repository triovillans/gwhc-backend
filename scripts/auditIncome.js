// Income audit (read-only): npm run audit:income
// Uses the same DB as the server (MONGO_URI_LIVE in production, else
// MONGO_URI_LOCAL), or AUDIT_MONGO_URI when set. Exit code 1 if issues found.
import dotenv from "dotenv";
import mongoose from "mongoose";
import { auditIncome, INCOME_FIELDS } from "../utils/incomeAudit.js";

dotenv.config();
const uri =
  process.env.AUDIT_MONGO_URI ||
  (process.env.NODE_ENV === "production" ? process.env.MONGO_URI_LIVE : process.env.MONGO_URI_LOCAL);
if (!uri) {
  console.error("No Mongo URI (set AUDIT_MONGO_URI or MONGO_URI_LOCAL / MONGO_URI_LIVE)");
  process.exit(2);
}

await mongoose.connect(uri);
const r = await auditIncome({ maxIssues: 50 });
console.log(`Users checked: ${r.users} (${r.ms} ms)`);
for (const [field, label] of Object.entries(INCOME_FIELDS)) console.log(`  ${label.padEnd(24)} $${r.totals[field]}`);
if (r.ok) console.log("✅ No issues: incomes match the ledgers and nobody is over the cap.");
else {
  console.log(`❌ ${r.issueCount} issue(s):`, r.counts);
  console.table(r.issues);
}
await mongoose.disconnect();
process.exit(r.ok ? 0 : 1);
