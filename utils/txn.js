// MongoDB transactions where the server supports them (replica set / Atlas),
// plain writes on a standalone server (local dev).
//
// withTxn(fn): runs fn(session) in a transaction that is retried on transient
// errors (write conflicts), so concurrent jobs and purchases never lose or
// double a write. fn must be safe to run again: it is re-run on a retry.
import mongoose from "mongoose";

let supported = null;
export const transactionsSupported = async () => {
  if (supported !== null) return supported;
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    supported = Boolean(hello.setName || hello.msg === "isdbgrid");
  } catch {
    supported = false;
  }
  return supported;
};

export const withTxn = async (fn) => {
  if (!(await transactionsSupported())) return fn(null);
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

// Splits items into chunks of `size` (a group key keeps related items in the
// same chunk, e.g. all levels of one ROI earner).
export const chunked = (items, size, groupKey = null) => {
  if (!groupKey) {
    const out = [];
    for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
    return out;
  }
  const out = [];
  let cur = [];
  let lastKey;
  for (const it of items) {
    const k = groupKey(it);
    if (cur.length >= size && k !== lastKey) {
      out.push(cur);
      cur = [];
    }
    cur.push(it);
    lastKey = k;
  }
  if (cur.length) out.push(cur);
  return out;
};
