import mongoose from "mongoose";

/**
 * Connects Mongoose to MongoDB Atlas using MONGODB_URI.
 * Never logs the URI itself to avoid leaking credentials.
 */
export async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri || !uri.trim()) {
    throw new Error("MONGODB_URI is not configured in environment variables.");
  }
  await mongoose.connect(uri.trim(), {
    serverSelectionTimeoutMS: 10_000,
  });
  console.log("Connected to MongoDB");
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
