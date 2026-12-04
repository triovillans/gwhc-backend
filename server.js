import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import morgan from "morgan";
import expressSession from "express-session";
import path, { join } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";

// Local imports
import connectToDB from "./DB/DB.js";
import UserRouter from "./routes/user.router.js";
import AdminRouter from "./routes/admin.routes.js";
import { errorMiddleware } from "./middlewares/errorMiddleware.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config();

const app = express();
app.use("/uploads", express.static(join(__dirname, "uploads")));

app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ extended: true, limit: "100mb" }));
app.use(morgan("dev"));

app.use(
  expressSession({
    secret: process.env.SESSION_SECRET || "your-secret-key",
    resave: false,
    saveUninitialized: true,
    cookie: {
      secure: process.env.NODE_ENV === "production",
    },
  }),
);

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:6017",
  "http://192.168.1.22:5173",
  "http://192.168.1.22:6017",
  "http://192.168.1.16:6017",
  "http://localhost:6017",
  "http://192.168.1.13:6017",
  "http://localhost:6017",
  "http://192.168.29.128:6017",
  process.env.FRONTEND_URL,
  process.env.ADMIN_URL,
].filter(Boolean);
app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.warn(`❌ CORS blocked for origin: ${origin}`);
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    optionsSuccessStatus: 200,
  }),
);
app.use("/api/users", UserRouter);
app.use("/api/admin", AdminRouter);

app.use(errorMiddleware);

connectToDB()
  .then(() => {
    import("./utils/cronJobs.js");
    const PORT = process.env.PORT || 8000;
    app.listen(PORT, () => {
      console.log(
        `🚀 Server running in ${process.env.NODE_ENV.toUpperCase()} mode on port ${PORT}`,
      );
    });
  })
  .catch((err) => {
    console.error("❌ DB Connection Failed:", err);
    process.exit(1);
  });
