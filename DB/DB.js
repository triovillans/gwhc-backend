import mongoose from "mongoose";
import dotenv from "dotenv";
import colors from "colors";
dotenv.config();

const connectToDB = async () => {
  try {
    // 🧠 Choose DB based on environment
    const mongoURI =
      process.env.NODE_ENV === "production"
        ? process.env.MONGO_URI_LIVE
        : process.env.MONGO_URI_LOCAL;

    if (!mongoURI) {
      throw new Error("❌ Mongo URI not found in environment variables");
    }

    await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log(
      `✅ MongoDB Connected Successfully (${process.env.NODE_ENV.toUpperCase()})`
        .green.bold,
    );
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`.red.bold);
    process.exit(1);
  }
};

export default connectToDB;
