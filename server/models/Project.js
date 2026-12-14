import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    clientId: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    requestText: {
      type: String,
      required: true,
      maxlength: 8000,
    },
    analysis: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    meta: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    brief: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    checklist: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    answeredQuestions: {
      type: [Number],
      default: [],
    },
    contradictions: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    trace: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    collab: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    changes: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    scope: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    acceptance: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

projectSchema.index({ userId: 1, updatedAt: -1 });
projectSchema.index({ userId: 1, clientId: 1 });

export function toClientProject(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id || doc.id),
    clientId: doc.clientId || undefined,
    title: doc.title || undefined,
    createdAt: doc.createdAt ? new Date(doc.createdAt).getTime() : Date.now(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).getTime() : Date.now(),
    requestText: doc.requestText,
    analysis: doc.analysis,
    meta: doc.meta || {},
    brief: doc.brief,
    checklist: Array.isArray(doc.checklist) ? doc.checklist : [],
    answeredQuestions: Array.isArray(doc.answeredQuestions) ? doc.answeredQuestions : [],
    ...(doc.contradictions ? { contradictions: doc.contradictions } : {}),
    pendingApprovals: Object.values(doc.collab?.items || {}).filter((i) => i.status !== "Approved by Client").length,
    ...(doc.acceptance ? { acceptance: doc.acceptance } : {}),
  };
}

export const Project = mongoose.models.Project || mongoose.model("Project", projectSchema);
