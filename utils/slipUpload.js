// Withdrawal payment slips uploaded by admin: JPG / PNG / WEBP / PDF, max 5 MB,
// saved under uploads/slips with a random name and served at /uploads/slips/...
import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import { fileURLToPath } from "url";
import { CustomError } from "./customError.js";

export const SLIP_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "uploads", "slips");
export const SLIP_URL = "/uploads/slips";
export const SLIP_MAX_BYTES = 5 * 1024 * 1024;

const TYPES = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(SLIP_DIR, { recursive: true });
      cb(null, SLIP_DIR);
    },
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(12).toString("hex")}${TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: SLIP_MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) =>
    TYPES[file.mimetype]
      ? cb(null, true)
      : cb(new CustomError("Slip must be a JPG, PNG, WEBP or PDF file", 400)),
});

// Optional single file in field "slip"; upload errors become 400 responses.
// JSON requests (no file) pass straight through.
export const slipUpload = (req, res, next) =>
  upload.single("slip")(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError)
      return next(
        new CustomError(err.code === "LIMIT_FILE_SIZE" ? "Slip must be 5 MB or smaller" : `Slip upload failed: ${err.message}`, 400),
      );
    next(err);
  });

export const slipUrlOf = (file) => (file ? `${SLIP_URL}/${file.filename}` : null);

// Deletes an earlier slip file when it is replaced (ignores missing files)
export const removeSlip = (url) => {
  if (!url?.startsWith(`${SLIP_URL}/`)) return;
  fs.rm(path.join(SLIP_DIR, path.basename(url)), { force: true }, () => {});
};
