import colors from "colors";

export const handleGlobalError = (error, context = "Application") => {
  console.error(`\n❌ [${context}] ${error.message}`.red.bold);

  if (process.env.NODE_ENV !== "production") {
    console.error(error.stack.yellow);
  }
};
