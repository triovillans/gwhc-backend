// One run of a job at a time across every server / PM2 instance.
// A lock document per job name; it expires on its own if a server dies, and
// is extended while the job runs.
import crypto from "crypto";
import mongoose from "mongoose";

const lockSchema = new mongoose.Schema(
  {
    _id: String, // job name
    owner: String,
    lockedUntil: Date,
  },
  { versionKey: false, timestamps: true },
);
export const JobLock = mongoose.models.JobLock || mongoose.model("JobLock", lockSchema);

const TTL = 15 * 60 * 1000; // lock life, extended every TTL / 3 while running

// Runs fn() if no other run of `name` holds the lock, else returns
// { skipped: "locked" }.
export const withJobLock = async (name, fn) => {
  const owner = `${process.pid}-${crypto.randomBytes(6).toString("hex")}`;
  const now = new Date();
  try {
    await JobLock.findOneAndUpdate(
      { _id: name, $or: [{ lockedUntil: { $lt: now } }, { lockedUntil: null }] },
      { $set: { owner, lockedUntil: new Date(now.getTime() + TTL) } },
      { upsert: true },
    );
  } catch (err) {
    if (err?.code === 11000) return { skipped: "locked" }; // held by another run
    throw err;
  }

  const beat = setInterval(() => {
    JobLock.updateOne({ _id: name, owner }, { $set: { lockedUntil: new Date(Date.now() + TTL) } }).catch(() => {});
  }, TTL / 3);
  beat.unref?.();
  try {
    return await fn();
  } finally {
    clearInterval(beat);
    await JobLock.updateOne({ _id: name, owner }, { $set: { lockedUntil: new Date(0) } }).catch(() => {});
  }
};
