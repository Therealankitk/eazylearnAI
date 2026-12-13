> Session snapshot (13 Dec 2026, before the 14 Dec additions: forgot password, mobile walkers strip, Terms & Conditions, Brevo email, AI credits, fair upload turns, admin usage page). For the complete, current picture read `THE-KNOWLEDGE-BOOK.md` in the project root.

# EazyLearn AI — codebase overview

Snapshot from the local folder `~/Desktop/eazylearnAI` (not a git repo; no tests). Last updated 13 Dec 2026 (UI: walking-figures login background (desktop only), dark-mode recolour, "Reach out to us" contact form; page frame tried and removed at the user's request).

## What it is
A study app: users upload PDF / DOCX / PPTX / TXT (legacy .doc/.ppt only when LibreOffice is installed on the server), then chat with the document (RAG, page-cited, refuses when not in material), get summaries / concept explanations, generate flashcard sets (max 5 per doc) and multiple-choice quizzes (1–5 docs, up to 30 Qs). Folders with colours, dashboard with streak/activity, light (cream + navy) and dark (near-black + gold, matte accents) themes.

## Stack
- Frontend: React 19, Vite 7, Tailwind 4, React Router 7, axios, react-markdown + KaTeX, lucide icons. Phone testing: `npm --prefix frontend run dev -- --host` (root `npm run dev` doesn't expose the network address).
- Backend: Node 20+, Express 5 (ESM), Mongoose 9, MongoDB Atlas (all data + file metadata).
- File storage: Cloudflare R2, private bucket `eazylearnai-uploaded-docs`, via `@aws-sdk/client-s3`. Keys `documents/<userId>/<storedName>`.
- AI: Google Gemini via `@google/genai` — `gemini-3.5-flash-lite` (text + vision), `gemini-embedding-001` (768-dim). `GEMINI_FALLBACK_MODELS` set by the user (gemini-3.1-flash-lite works; 3.6/3.8 Flash were "high demand" at setup).
- Email: `nodemailer` over SMTP (Gmail + app password) for the contact form; `CONTACT_TO=dixieonkit@gmail.com`.
- Root scripts: `npm run setup | check | dev | build | start | migrate:r2 | migrate:embeddings`. In prod Express serves `frontend/dist` (single origin).

## Backend layout (`backend/`)
- `server.js` — helmet/CSP, CORS, rate limit + origin guard on `/api`, `/api/health`, routes, static frontend, resumes pending docs on boot, logs whether LibreOffice was found.
- `config/` env (defaults + placeholder detection, R2, fallback models, storage limits, SMTP), db, multer (stages uploads in OS temp folder).
- `middleware/auth.js` — session cookie auth with a 30 s in-memory login cache. `middleware/security.js` — limiters incl. `contactLimiter` (5/hour/user).
- Routes: `/api/auth`, `/folders`, `/documents` (incl. `POST /:id/file` re-upload), `/flashcards`, `/ai`, `/quizzes`, `/progress/dashboard`, `/support/contact`.
- Models: User, Session, Folder, Document (+ `contentHash`, `embeddingModel`, `fileRemoved*`), Chunk (int8 vector + scale), Flashcard, Quiz, ChatHistory, Activity, ContactMessage (saved before emailing; `emailed`, `emailError`).
- `controllers/supportController.js` — validates (name ≤80, email, message 10–5000), saves, emails CONTACT_TO with Reply-To = entered email, account username + email, plain text + escaped HTML; 503 if email not configured (message still saved), 502 on send failure.
- `utils/storage.js`, `utils/vectors.js`, `utils/mailer.js`, `services/storageManager.js`, `services/documentProcessor.js`, `utils/retrieval.js`, `services/aiService.js`, `utils/ai/gemini.js`, `utils/extractors/libreoffice.js` (optional soffice for .doc/.ppt).
- `scripts/` — `checkSetup.js` (Mongo, Gemini models, R2, email), `migrateUploadsToR2.js`, `compactEmbeddings.js`.

## Frontend layout (`frontend/src/`)
- Pages: auth, dashboard, documents (list + detail tabs), flashcards, quizzes, profile.
- `components/auth/AuthBackground.jsx` — six original line-drawn students walking left→right behind the login card (CSS-only animation, `--walker-line/--walker-fill`, static with reduced motion; at this snapshot hidden below 768px — a phone strip was added on 14 Dec).
- `components/layout/AppLayout.jsx` + `Dock.jsx` — navbar at the top on desktop, bottom on mobile (no page frame).
- `components/profile/ContactModal.jsx` + `services/supportService.js` — "Reach out to us" (profile page "Need help?" card).
- `components/documents/FileMissing.jsx` — re-upload panel.
- Theme in `index.css`. Dark theme: bg `#07070f`, surfaces `#0f0f1b/#161626/#1f1f33`, gold primary/dock unchanged, accent lavender `#b9a5f5`, matte tones `--tone-mustard/lavender/lime/coral` used only via dark-scoped rules (dashboard stat panels, mobile stat tints, flashcard ring, profile banner, contact icon, modal backdrop). Light theme verified pixel-identical after the recolour.

## Security
Server-side sessions in httpOnly SameSite cookie (SHA-256 hash stored), bcrypt 12, Origin check for CSRF, rate limits (auth 20/15 min, AI 20/min/user, contact 5/h/user, API 300/min per IP), upload allow-list + magic bytes + 25 MB, private R2 bucket, owner-only file serving, quiz answers hidden until submit, contact emails header-injection-safe and HTML-escaped.

## Notable constraints at this snapshot
- Processing queue, chunk cache and login cache live in process memory (single instance).
- R2 10 GB free allowance is per Cloudflare account across buckets. Usage tracked from MongoDB.
- Document list cards don't yet show a "re-upload needed" badge.
- Not yet done at the time: "keep chat working when search quota runs out", per-user daily allowance (done 14 Dec as AI credits), faster switching on "high demand" (503) for backup models.
