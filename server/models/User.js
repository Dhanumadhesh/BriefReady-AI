import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Full name is required."],
      trim: true,
      minlength: [2, "Full name must be at least 2 characters."],
      maxlength: [80, "Full name cannot exceed 80 characters."],
    },
    email: {
      type: String,
      required: [true, "Email address is required."],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [160, "Email address is too long."],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      trim: true,
      maxlength: 60,
      default: "Freelance Developer",
    },
    voiceLang: {
      type: String,
      enum: ["en-US", "en-GB", "en-IN"],
      default: "en-US",
    },
  },
  { timestamps: true }
);

export function toPublicUser(user) {
  if (!user) return null;
  return {
    id: String(user._id || user.id),
    name: user.name,
    email: user.email,
    role: user.role || "Freelance Developer",
    voiceLang: user.voiceLang || "en-US",
    createdAt: user.createdAt ? new Date(user.createdAt).getTime() : Date.now(),
  };
}

export const User = mongoose.models.User || mongoose.model("User", userSchema);
