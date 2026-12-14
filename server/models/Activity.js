import mongoose from "mongoose";

// Append-only audit log. Kept apart from Project so records survive project deletion.
const text = { type: String, default: "" };
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  projectId: { type: String, required: true },
  projectTitle: text,
  actor: { type: String, required: true },
  role: { type: String, enum: ["freelancer", "client"], required: true },
  type: { type: String, enum: ["project", "requirement", "brief", "client", "decision", "scope"], required: true },
  action: { type: String, required: true },
  detail: text,
  reqId: text,
  reason: text,
  at: { type: Number, required: true },
});
schema.index({ userId: 1, projectId: 1, at: -1 });

export const Activity = mongoose.models.Activity || mongoose.model("Activity", schema);
