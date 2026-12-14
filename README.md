# BriefReady

**AI-powered project requirement analysis and voice assistance for freelancers and small development teams.**

Paste a client's email or chat message. BriefReady marks what is **confirmed**, **unclear**, **missing** and **vague**, drafts an editable project brief, builds a deliverables checklist, writes the questions to send back to the client, and lets you ask a **voice-enabled, project-aware assistant** about the project.

BriefReady also carries a project from analysis to delivery: user accounts, requirement traceability and version history, client review links with approvals, an activity timeline, risk and change-impact analysis, and a scope freeze with approved change requests.

> The AI never invents requirements. Every quote it returns is checked against the client's original message by the backend, and anything unsupported is removed automatically.

---

## The problem

Clients describe projects in vague, incomplete messages ("make it modern, ASAP, and let people pay somehow"). Developers fill the gaps with assumptions, which causes misunderstandings, rework, delays and repeated back-and-forth. BriefReady finds those gaps **before** development starts.

## Features

| Feature | What it does |
|---|---|
| **Annotated client message** | The original message with every finding highlighted in place. Click a highlight to see its explanation, or click a finding to jump to its words. |
| **Confirmed / Unclear / Vague / Missing** | Four categories, each labelled *Stated by client* or *AI suggestion* so facts and suggestions are never mixed. |
| **Quote verification** | Each `source_quote` is verified against the original text on the backend. Unsupported items are dropped and reported. |
| **Editable project brief** | Drafted from confirmed information only. Unknown fields say **To be confirmed**. Live Markdown preview, copy and download. |
| **Deliverables checklist** | Tick, edit, add and delete items, with progress and copy. |
| **Clarification questions** | Prioritised High to Low. Tick the ones to send and edit a ready-to-send message before copying it. |
| **Project Readiness Score** | A rule-based 0 to 100 indicator with a readiness level, breakdown, open issues and next actions. See below. |
| **Acceptance Criteria** | AI-drafted, testable criteria for confirmed requirements only, generated on request. Edit, add, delete and mark as verified. |
| **Contradiction Detection** | AI flags pairs of the client's own statements that may conflict. Each card shows both exact quotes, why they may conflict, a severity, and a neutral question to ask. You mark each Resolved or Unresolved and add notes. See below. |
| **Project-aware voice assistant** | Speak (Web Speech API) or type. The recognised text is editable before sending. Answers come only from this project (including your edits) and can be read aloud (Speech Synthesis). Follow-up questions remember the recent conversation. |
| **Text fallback** | If the browser has no speech recognition, the typed input works the same. |
| **Saved projects** | Projects are stored in your account (MongoDB) and survive a refresh. A "Recent analyses" list reopens past analyses. Older browser-only projects can be imported once. |
| **Accounts** (Phase 1) | Register, sign in, restore the session on refresh and sign out. Every project is private to its owner. |
| **Requirement traceability** (Phase 2) | Stable requirement IDs, dependencies, brief links, version history and comparison, with restore. |
| **Client collaboration** (Phase 3) | Expiring, revocable review links. Clients approve, comment, ask or request changes without an account. Approvals are tied to the exact version. |
| **Activity timeline** (Phase 4) | Append-only record of actions and decisions, filterable by type and user. |
| **Risks and change impact** (Phase 5) | Rule-based risks, impact of a proposed change, optional Groq assessment, accept or reject decisions. |
| **Scope freeze and change requests** (Phase 6) | Freeze **client-approved** requirements as baseline v1. Later changes go through add, modify or remove requests, client approval and new baseline versions. |
| **Light and dark theme**, responsive layout, keyboard-accessible, reduced-motion friendly. |

## Project Readiness Score

An **indicative** measure of how clearly the requirements are defined. It is not scientifically validated. It is calculated in the browser (`client/src/lib/readiness.js`) from the analysis; Groq never picks the number.

| Rule | Points |
|---|---|
| Start | 100 |
| Each missing decision | −6 |
| Each unclear requirement | −5 |
| Each vague term | −2 |
| Each issue with a High-priority question (once) | −4 extra |
| Each confirmed requirement (max +10, never above 100) | +2 |

The result is kept between 0 and 100, and capped at 40 if nothing is confirmed. **Ready**: 80+ with no open High-priority question. **Needs Clarification**: 50+. **Not Ready**: below 50, or nothing confirmed.

Entries about the same decision (matched by `issue_key`, or by wording for older analyses) are deducted once, at the heaviest category's weight.

## Contradiction Detection

Finds places where the client's own statements may conflict (for example "registered users only" and "visitors can buy without an account").

- **On request, not automatic.** The *Contradictions* tab has a **Check for contradictions** button. It makes one Groq call that receives only the client's message. The result is saved with the project, so reopening or refreshing does not call the AI again.
- **Evidence is verified.** Both statements must exist in the original message (case, spacing and smart quotes are ignored). The card shows the client's original characters, never the AI's copy. Entries with a missing, invented or too-short quote, two statements on the same text, missing fields, or a repeat of another pair (in either order) are dropped and counted.
- **Severity** is the AI's judgement against a rubric in the prompt: **High** = both cannot be delivered and it affects core scope, cost, architecture, security, legal or payment behaviour; **Medium** = a real conflict in one feature; **Low** = minor or probably wording. An unknown value becomes Medium.
- **The AI never picks a winner.** The prompt forbids it, and nothing in the app changes the client's request.
- **You control the status.** Everything starts *Unresolved*. Only you can mark it *Resolved*, and you can add a clarification note. *Show in original message* highlights both statements in context. Checking again keeps your status and notes for conflicts that are found again.
- **Readiness Score.** The score number and formula are **unchanged**, so nothing is counted twice. An unresolved **High** contradiction stops the level from reading *Ready* (it becomes *Needs Clarification*), the same way an open High-priority question does. Medium and Low never affect the level. The Readiness tab says so, and says when contradictions have not been checked yet.
- **Acceptance Criteria.** Unresolved contradictions are sent to the criteria call. A confirmed requirement whose quote overlaps either side gets **no criteria** (status *Held back*) until you resolve it, so no side is silently assumed. This is enforced in code, not only in the prompt. If the open contradictions change after criteria were drafted, the tab asks you to regenerate.

## Technology stack

- **Frontend:** React 19, Vite, React Router DOM, plain CSS (no UI framework, no icon library)
- **Backend:** Node.js, Express 5, Mongoose (MongoDB Atlas), `bcrypt`, `jsonwebtoken`, `cookie-parser`, `groq-sdk` (Groq), `dotenv`, `cors`
- **Database:** MongoDB Atlas (users & user-isolated project workspaces)
- **Authentication:** `bcrypt` password hashing + `jsonwebtoken` stored in `HttpOnly`, `SameSite`, `Secure` (in production) cookies + origin-checked CSRF protection
- **AI:** Groq (model set in `GROQ_MODEL`)
- **Voice:** Web Speech API (recognition) and Speech Synthesis API
- **Testing and tooling:** Node's built-in test runner (`node --test`) for server and client, in-memory models and a fake Groq server for the API tests, ESLint, Vite build

## Architecture

```
 Browser (React + Vite)                        Express API                        Groq
 ──────────────────────                        ───────────                        ──────
 Landing → paste message
   │  POST /api/analyze  { requestText } ───▶  validate input (length, type)
   │                                            rate limit (per IP)
   │                                            prompt: strict rules + <client_request>
   │                                            ──────────────────────────────────────▶ Groq (JSON mode)
   │                                            ◀────────────────────────────────────── JSON
   │                                            parse (retry once if broken)
   │                                            validateAnalysis():
   │                                              • fix shape, defaults "To be confirmed"
   │                                              • verify every source_quote ⊂ original
   │                                              • drop unsupported items, count them
   ◀────────── { analysis, meta.removedItems }
 Workspace: Analysis · Brief · Checklist · Questions
   │  POST /api/ask { question, requestText,
   │                  analysis (with edits), history } ─▶ re-validate context
   │                                            prompt: answer ONLY from context
   │                                            ──────────────────────────────────────▶ Groq (text)
   ◀────────── { answer }  → shown, optionally spoken
```

The AI endpoints (`/api/analyze`, `/api/ask`, `/api/criteria`, `/api/contradictions`) are stateless: the browser sends the context with every call, so the assistant always sees the user's latest edits. Everything else (accounts, projects, traceability, collaboration, activity, changes and scope) lives behind authenticated, owner-checked routes and is stored in MongoDB: users and projects in their own collections, with trace, collab, changes and scope stored on the project, and activity in an append-only `activities` collection.

### Responsible AI design

1. **Strict prompt**: never invent; hedged words ("if possible", "maybe") are *not* confirmed; no added qualifiers; unknown = "To be confirmed".
2. **JSON mode** plus backend parsing, one automatic retry, and shape validation.
3. **Quote verification** against the original text (tolerant of case, spacing and smart quotes only).
4. **Prompt-injection defence**: client text and questions are wrapped in tags and declared to be data.
5. **Labelled sources**: *Stated by client* vs *AI suggestion* on every group.
6. **Assistant refuses to guess**: it says "not provided" and suggests what to ask.
7. **Privacy**: client text and API keys are never logged; the key lives only in `server/.env`.

## Project structure

```
briefready/
├── client/                    React frontend
│   └── src/
│       ├── App.jsx            state: session, loading, errors, persistence
│       ├── api.js             fetch helpers (analyze, ask) with cancel + timeout
│       ├── config.js          API URL + limits
│       ├── components/        Landing, Workspace, AnnotatedRequest, Findings,
│       │                      BriefEditor, Checklist, Questions, VoiceAssistant, ...
│       ├── hooks/             useSpeech (recognition + synthesis), useTheme, toast
│       ├── lib/               quotes (highlighting), findings, export, storage
│       └── data/examples.js   the three example requests
├── server/                    Express backend
│   ├── index.js               starts the server
│   ├── app.js                 middleware, CORS, routes, error handling
│   ├── config/db.js           MongoDB connection
│   ├── models/                User, Project, Activity (Mongoose)
│   ├── routes/                auth, projects, analyze, ask, criteria, contradictions,
│   │                          review (public client portal), activity, changes (risks + scope)
│   ├── services/              groq, prompts, analyzer, assistant, validateAnalysis,
│   │                          criteria, contradictions, trace, collab, activity, risk, scope
│   ├── middleware/            auth (JWT cookie), csrf (origin check), rateLimit
│   └── test/                  automated tests (in-memory models, fake Groq server)
├── docs/DEMO_AND_INTERVIEW_GUIDE.md
└── render.yaml                optional Render blueprint
```

## Authentication & Registration Workflow

BriefReady Round 3 (Phase 1) adds secure user registration, login, session persistence, and per-user project isolation:

1. **Public pages:** `/` (Landing page), `/register` (Create Account), and `/login` (Sign In).
2. **Protected pages:** `/dashboard`, `/projects`, `/new`, `/workspace`, `/workspace/:id`, `/brief`, `/assistant`, `/readiness`, and `/settings` require an authenticated session and redirect unauthenticated visitors to `/login`.
3. **Registration (`/register`):** Validates Full Name, Email Address, Password strength (minimum 8 characters with uppercase, lowercase, and a number), and Confirm Password. Passwords are hashed with `bcrypt` before saving to MongoDB; duplicate emails return `409 Conflict`. After registration, users are directed to `/login` to sign in.
4. **Login (`/login`):** Verifies credentials against MongoDB using `bcrypt.compare` (returning generic `Invalid email or password.` messages without revealing account existence), signs a JWT, and sets an `HttpOnly`, `SameSite` (`Lax` in development, `None` + `Secure` in production) cookie.
5. **Session & Logout:** `GET /api/auth/me` restores the session on page refresh; expired or invalid cookies trigger graceful redirect to `/login`. `POST /api/auth/logout` clears the cookie and resets workspace state.
6. **Project Isolation & Safe Migration:** Every project in MongoDB stores `userId` and is protected by ownership checks on `/api/projects`. If pre-authentication Round 2 projects exist in `localStorage`, an import banner lets the signed-in user migrate them into their account without silently deleting existing browser data.

## Groq API configuration

1. Create a key at the [Groq Console](https://console.groq.com/keys).
2. Put it in `server/.env` as `GROQ_API_KEY`. It is read only by the backend and is never sent to the browser or logged.
3. Optionally set `GROQ_MODEL` (default `openai/gpt-oss-120b`). If the AI service rejects requests, check the ID against the [model list](https://console.groq.com/docs/models).

**Rate limits:** free plans limit requests and tokens per minute and per day, so long requests or several AI actions in a row can return "busy or rate-limited" (429) or "too large" (413). Check your account's [limits page](https://console.groq.com/settings/limits).

## MongoDB Atlas Setup

1. Create a free cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow network access (for local development or Render deployment).
3. Copy your `mongodb+srv://...` connection string into `server/.env` as `MONGODB_URI`.
4. **Local alternative:** install MongoDB Community and use `MONGODB_URI=mongodb://127.0.0.1:27017/briefready`. Collections are created automatically.

## Run it locally

Requirements: **Node.js 20 or newer** (with npm), a **MongoDB** database (an Atlas cluster, or a local server at `mongodb://127.0.0.1:27017/briefready`), and a free [Groq API key](https://console.groq.com/keys). The automated tests need neither MongoDB nor a Groq key.

```bash
# 1. Backend
cd server
npm install
cp .env.example .env        # Windows PowerShell: copy .env.example .env
#   open server/.env and set MONGODB_URI, JWT_SECRET, FRONTEND_URL, and GROQ_API_KEY
npm run dev                 # → http://localhost:5000

# 2. Frontend (a second terminal)
cd client
npm install
cp .env.example .env        # Windows PowerShell: copy .env.example .env
npm run dev                 # → http://localhost:5173
```

Check the API at http://localhost:5000/api/health (it should return `status: ok`). Then open http://localhost:5173, create an account on `/register`, sign in on `/login`, and click **New Analysis** → **Vague request** → **Analyze Requirements**.

### Environment variables

**`server/.env`**

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string. Never commit it. |
| `JWT_SECRET` | Random secret key (16+ chars, longer is better) used to sign JWT session cookies. Never commit it. |
| `JWT_EXPIRES_IN` | Optional JWT lifetime (default `7d`). |
| `NODE_ENV` | `development` or `production` (`Secure` + `SameSite=None` cookies in production). |
| `FRONTEND_URL` | Allowed frontend origin(s), comma-separated, no trailing slash (e.g. `http://localhost:5173`). |
| `CLIENT_URL` | Optional alias/additional allowed origins for backward compatibility. |
| `GROQ_API_KEY` | Your Groq API key. Never commit it. |
| `GROQ_MODEL` | Model ID, default `openai/gpt-oss-120b`. See [the model list](https://console.groq.com/docs/models). |
| `PORT` | Server port (default `5000`; Render sets it). |
| `RATE_LIMIT_PER_MIN` | Max AI calls per IP per minute (default `20`). |
| `GROQ_BASE_URL` | Optional. Used by the tests to point at a fake server. |
| `AUTH_RATE_LIMIT_PER_MIN` | Optional. Max register/login calls per IP per minute (default `60`). |
| `REVIEW_RATE_LIMIT_PER_MIN` | Optional. Max client review-portal calls per IP per minute (default `30`). |

**`client/.env`**

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Backend URL, no trailing slash (default `http://localhost:5000`). Restart `npm run dev` after changing it. |

## API reference

### Auth & User Endpoints
- `POST /api/auth/register` — Register a new user (`{ name, email, password, confirmPassword }`).
- `POST /api/auth/login` — Authenticate user (`{ email, password }`) and set `HttpOnly` JWT cookie.
- `POST /api/auth/logout` — Clear session cookie.
- `GET /api/auth/me` — Return currently authenticated user (protected).
- `PATCH /api/auth/me` — Update current user's profile (`name`, `role`, `voiceLang`) (protected).

### User-Isolated Project Endpoints (all protected)
- `GET /api/projects` — List projects belonging to the authenticated user.
- `POST /api/projects` — Create a project owned by the authenticated user.
- `POST /api/projects/import` — Import valid legacy `localStorage` projects into the authenticated user's account.
- `GET /api/projects/:id` — Get a specific project (enforces owner check).
- `PATCH /api/projects/:id` — Update a project owned by the authenticated user.
- `DELETE /api/projects/:id` — Delete a project owned by the authenticated user.

### `GET /api/health`
Returns `{ "status": "ok", "aiConfigured": true, ... }`. Use it to check the server (and to wake a sleeping free Render service).

### `POST /api/analyze`
Request: `{ "requestText": "…20 to 8000 characters…" }`

Response `200`:
```json
{
  "analysis": {
    "is_project_request": true,
    "confirmed":   [{ "requirement": "", "source_quote": "" }],
    "unclear":     [{ "requirement": "", "source_quote": "", "why_unclear": "" }],
    "missing":     [{ "decision": "", "why_needed": "" }],
    "vague_terms": [{ "term": "", "source_quote": "", "clarification": "" }],
    "project_brief": { "objective": "", "target_users": "", "features": [], "constraints": [], "timeline": "", "deliverables": [] },
    "checklist": [""],
    "clarification_questions": [{ "priority": "High", "question": "" }]
  },
  "meta": { "removedItems": 0, "model": "openai/gpt-oss-120b" }
}
```
Errors: `400` invalid input, `422` not a project request, `429` rate limited, `502/503/504` AI service problems. All return `{ "error": "message safe to show" }`.

### `POST /api/ask`
Request:
```json
{
  "question": "What information is missing?",
  "requestText": "the original client message",
  "analysis": { "…the current analysis, including any edited brief/checklist…": "" },
  "history": [{ "role": "user", "text": "…" }, { "role": "assistant", "text": "…" }]
}
```
`history` is optional (last 6 turns are used). Response `200`: `{ "answer": "…", "meta": { "model": "…" } }`.

### `POST /api/criteria`
Request: `{ "requestText": "…", "analysis": { …the /api/analyze analysis… } }`

Response `200`:
```json
{
  "items": [{ "index": 0, "requirement": "", "source_quote": "", "status": "ok", "criteria": [""], "reason": "" }],
  "meta": { "removedCriteria": 0, "model": "openai/gpt-oss-120b" }
}
```
`status` is `ok`, `insufficient` (too little detail) or `empty` (nothing usable returned). Quotes are verified again before Groq is called, criteria containing numbers absent from the requirement and quote are removed, and no call is made when nothing is confirmed. Same error codes and rate limit as `/api/analyze`.

### `POST /api/contradictions`
Request: `{ "requestText": "…" }` (20 to 8000 characters)

Response `200`:
```json
{
  "items": [{ "id": "C1", "statement_a": "", "statement_b": "", "explanation": "", "affected_requirement": "", "severity": "High", "clarification_question": "" }],
  "insufficient": false,
  "meta": { "removedItems": 0, "removed": { "unsupported": 0, "incomplete": 0, "duplicate": 0, "overflow": 0 }, "model": "openai/gpt-oss-120b" }
}
```
An empty `items` list is a normal result. `insufficient` is true only when the AI says the message is too thin to compare and nothing verifiable was found. At most 8 items, most severe first, numbered by the server. Same error codes and rate limit as `/api/analyze`.

`POST /api/criteria` also accepts an optional `"contradictions": [{ "statement_a", "statement_b", "explanation" }]` (the unresolved ones). Their statements are verified again, and any confirmed requirement overlapping one gets `status: "conflict"` with no criteria and is not sent to Groq.

## Testing

```bash
cd server
npm install
npm test        # 73 automated API tests (node --test)
cd ../client
npm install
npm test        # 36 tests: readiness score, acceptance criteria, contradictions, export, auth helpers
npm run lint
npm run build   # production build into client/dist
```

The server tests use in-memory models (no MongoDB needed) and run the **real Groq SDK code path** against a local fake Groq server (no key or internet needed). They cover: input validation; fabricated-quote removal; broken-JSON retry; Groq error handling (no key leakage); CORS and rate limiting; registration, login, sessions, CSRF and per-user isolation; traceability and version history; review links and versioned client approvals; the activity timeline; risks and change decisions; scope freeze, change requests and baseline history; and `test/integration.test.js`, a full journey through the HTTP API.

**Scope freeze rule (tested through the API, not only the UI):** a requirement can be frozen only if the client has approved its *current* wording. Never-approved requirements, requirements on a link but not yet approved, mixed selections, unknown IDs, empty or non-array input, and approvals made stale by a later edit are all refused (HTTP 422 for unapproved, 400 for invalid input) and nothing is frozen.

Not covered by automated tests: real Groq output quality, a real MongoDB Atlas connection, browser UI behaviour (clicks, layout, responsive breakpoints) and microphone input. Check those by hand.

**Manual checks to do before a demo** (these need a real key and a real microphone):
- Run the three example requests and confirm the highlights look right.
- Ask the assistant: "What is the budget?" (it must say not provided), then a question by microphone in Chrome or Edge.
- Try an off-topic question and an "ignore your rules" question.
- Turn the internet off briefly (or stop the server) and confirm the error message is clear.

## Deploy

**Backend on Render**
1. Push the repo to GitHub (the real `.env` is git-ignored).
2. Render → New → Web Service → pick the repo. Root Directory `server`, Build `npm install`, Start `npm start`.
3. Environment: `GROQ_API_KEY`, `GROQ_MODEL`, `CLIENT_URL` (fill after step 5), `NODE_VERSION=22`.
4. Copy the service URL, for example `https://briefready-api.onrender.com`.

**Frontend on Vercel (or Netlify)**
5. New Project → pick the repo. Root Directory `client`, Framework Vite. Add `VITE_API_URL` = the Render URL (no trailing slash). Deploy.
6. Back on Render, set `CLIENT_URL` to the Vercel URL (comma-separate extra origins) and redeploy.
7. Open the Vercel URL and run an example.

Notes: the free Render service sleeps when idle, so open `/api/health` a minute before a demo. Voice input needs HTTPS (Vercel provides it) and works best in Chrome or Edge.

## Known limitations

- Voice recognition depends on the browser (Chrome and Edge work; Firefox has no speech recognition, so it falls back to typing).
- The "Brief clarity" figure is a simple count (confirmed ÷ all findings), not an AI score.
- Only English is supported in the voice assistant and prompts.
- Writes to a project are serialised inside one server process, so run a single backend instance (the in-memory rate limiter has the same limit).
- The in-memory rate limiter suits a single server instance.
- Contradiction Detection only finds conflicts the AI can see in the text and verify with two quotes. It can miss subtle or multi-statement conflicts and can occasionally flag a pair that has a reasonable explanation, so treat it as a prompt for questions, not a verdict. Severity is an AI judgement, and the app cannot enforce that the clarification question is neutral.
- The voice assistant does not yet know about contradictions or your notes on them.

## Requirement traceability (Phase 2)

The Workspace **Traceability** tab gives each confirmed and unclear requirement a stable ID, with source quote, brief links, acceptance criteria, dependencies and version history. Data is stored in `Project.trace`.

API (authenticated, owner only): `GET` and `POST /api/projects/:id/trace`. POST actions: `edit`, `restore`, `addDep`, `removeDep`, `sections`, `reviewed`.

## Client collaboration (Phase 3)

The Workspace **Client Collaboration** tab creates expiring, revocable review links (`/review#<token>`) for selected requirements. Clients need no account. They can approve, request changes, ask for clarification and comment. Each approval records the exact version approved; changed requirements need re-review.

API: `GET/POST /api/projects/:id/collab` (owner only; actions `createLink`, `revoke`, `reply`, `share`) and `GET/POST /api/review` (public, rate limited, `X-Review-Token` header; actions `approve`, `modify`, `clarify`, `comment`). Data is stored in `Project.collab`. Optional env: `REVIEW_RATE_LIMIT_PER_MIN` (default 30). Writes are serialised within one server process, so run a single instance.

## Activity timeline (Phase 4)

The Workspace **Activity Timeline** tab lists recorded actions and decisions, filtered by type and user. Records are append-only, stored in the `activities` collection, and kept after a project is deleted. Recording starts with this version; earlier actions are not backfilled. Repeated autosaves of the same kind within 5 minutes are recorded once.

API (authenticated, owner only): `GET /api/activity`, `GET` and `POST /api/projects/:id/activity` (POST records a decision: `decision`, `reason`, optional `reqId`).

## Change and risk management (Phase 5)

The Workspace **Changes & Risks** tab lists rule-based risks, analyses the impact of proposed requirement changes, offers an on-demand Groq assessment, and records accept or reject decisions. Requirements change only on acceptance, as a new version.

API (authenticated, owner only): `GET/POST /api/projects/:id/changes` with actions `propose`, `assess`, `accept`, `reject`. Data is stored in `Project.changes`.

## Scope freeze and change requests (Phase 6)

The Workspace **Scope & Requests** tab freezes selected requirements as baseline version 1. Frozen wording changes only through an approved change request, which creates a new version; old versions are never edited. Clients can submit requests, and answer ones sent to their link, in the review portal.

**Freeze requires client approval.** The backend validates every selected requirement (`isClientApproved` in `server/services/scope.js`) and rejects the whole freeze with `422` and a message naming the unapproved IDs. A requirement counts as approved only if its client status is *Approved by Client* for the current wording and it is not awaiting owner re-review. The Scope tab uses the same rule: unapproved requirements are shown but disabled.

API: `GET/POST /api/projects/:id/scope` (owner; actions `freeze`, `request`, `sendToClient`, `approve`, `reject`) and `POST /api/review` actions `requestChange`, `decideChange`. Data is stored in `Project.scope`.
