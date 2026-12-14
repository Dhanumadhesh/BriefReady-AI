import crypto from "node:crypto";
import { User as RealUser } from "../models/User.js";
import { Project as RealProject } from "../models/Project.js";

function makeId() {
  return crypto.randomBytes(12).toString("hex");
}

function clone(obj) {
  return obj == null ? obj : structuredClone(obj);
}

export function createInMemoryModels() {
  const users = [];
  const projects = [];

  const stripPassword = (u) => {
    if (!u) return null;
    const copy = clone(u);
    delete copy.passwordHash;
    return copy;
  };

  const User = {
    async create(data) {
      const candidate = {
        _id: makeId(),
        role: "Freelance Developer",
        voiceLang: "en-US",
        ...clone(data),
        email: String(data.email || "").trim().toLowerCase(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      await new RealUser(candidate).validate();
      if (users.some((u) => u.email === candidate.email)) {
        const dup = new Error("Duplicate key");
        dup.code = 11000;
        throw dup;
      }
      users.push(candidate);
      return stripPassword(candidate);
    },

    findOne(query = {}) {
      const email = query.email ? String(query.email).toLowerCase() : null;
      const match = () => users.find((u) => (email ? u.email === email : true)) || null;
      let includePassword = false;

      const exec = async () => {
        const found = match();
        if (!found) return null;
        return includePassword ? clone(found) : stripPassword(found);
      };

      const chain = {
        select(spec) {
          if (typeof spec === "string" && spec.includes("+passwordHash")) {
            includePassword = true;
          }
          return chain;
        },
        then(resolve, reject) {
          return exec().then(resolve, reject);
        },
      };
      return chain;
    },

    async findById(id) {
      const found = users.find((u) => String(u._id) === String(id)) || null;
      return stripPassword(found);
    },

    async findByIdAndUpdate(id, updates) {
      const idx = users.findIndex((u) => String(u._id) === String(id));
      if (idx === -1) return null;
      users[idx] = { ...users[idx], ...clone(updates), updatedAt: new Date() };
      return stripPassword(users[idx]);
    },

    _reset() {
      users.length = 0;
    },
    _rawUsers: users,
  };

  const Project = {
    async create(data) {
      const candidate = {
        _id: makeId(),
        meta: {},
        checklist: [],
        answeredQuestions: [],
        contradictions: null,
        acceptance: null,
        ...clone(data),
        userId: String(data.userId),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      await new RealProject(candidate).validate();
      projects.push(candidate);
      return clone(candidate);
    },

    find(query = {}) {
      let list = projects.filter((p) =>
        query.userId ? String(p.userId) === String(query.userId) : true
      );
      let limitVal = Infinity;

      const exec = async () => list.slice(0, limitVal).map(clone);
      const chain = {
        sort(spec = {}) {
          if (spec.updatedAt === -1) {
            list = [...list].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
          }
          return chain;
        },
        limit(n) {
          limitVal = n;
          return chain;
        },
        then(resolve, reject) {
          return exec().then(resolve, reject);
        },
      };
      return chain;
    },

    async findById(id) {
      if (!/^[a-f0-9]{24}$/i.test(String(id))) {
        const err = new Error("Cast to ObjectId failed");
        err.name = "CastError";
        throw err;
      }
      const found = projects.find((p) => String(p._id) === String(id)) || null;
      return clone(found);
    },

    async findByIdAndUpdate(id, update) {
      const idx = projects.findIndex((p) => String(p._id) === String(id));
      if (idx === -1) return null;
      const patch = update?.$set ? update.$set : update;
      projects[idx] = { ...projects[idx], ...clone(patch), updatedAt: new Date() };
      return clone(projects[idx]);
    },

    async findByIdAndDelete(id) {
      const idx = projects.findIndex((p) => String(p._id) === String(id));
      if (idx === -1) return null;
      const [removed] = projects.splice(idx, 1);
      return clone(removed);
    },

    _reset() {
      projects.length = 0;
    },
    _rawProjects: projects,
  };

  const activities = [];
  const Activity = {
    async create(data) {
      const doc = { _id: crypto.randomBytes(12).toString("hex"), ...structuredClone({ ...data, userId: String(data.userId) }) };
      activities.push(doc);
      return structuredClone(doc);
    },
    find(query) {
      let out = activities.filter((a) => Object.entries(query).every(([k, v]) => String(a[k]) === String(v)));
      const chain = {
        sort: () => ((out = [...out].reverse()), chain), // newest first: records are appended in order
        limit: async (n) => structuredClone(out.slice(0, n)),
      };
      return chain;
    },
    _reset() {
      activities.length = 0;
    },
  };

  return { User, Project, Activity };
}
