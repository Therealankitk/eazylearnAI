# The Knowledge Book — EazyLearn AI

> One document that explains everything about this project: what it does, how every part works, every setting, every decision (and why), every change made while preparing it for launch, what was tested, and what is still open.
>
> Written 14 December 2026, at the end of the build-and-launch-preparation sessions of 12–14 December 2026; updated 21 December 2026 (photos, viewers, PowerPoint originals, quiz difficulty).
> Owner: Ankit (contact address used by the app: dixieonkit@gmail.com). Original location: `~/Desktop/eazylearnAI` on the owner's Mac.
>
> If something in another file disagrees with this book, check the code: the code is the truth, this book is the map. The other notes in `docs/project-notes/` are snapshots written during the sessions; this book supersedes them.

---

## Contents

1. [What EazyLearn AI is](#1-what-eazylearn-ai-is)
2. [The big picture: architecture and stack](#2-the-big-picture-architecture-and-stack)
3. [Repository map](#3-repository-map)
4. [How it works, part by part](#4-how-it-works-part-by-part)
5. [Configuration reference (every setting)](#5-configuration-reference-every-setting)
6. [API reference](#6-api-reference)
7. [Data model (MongoDB collections)](#7-data-model-mongodb-collections)
8. [Running, deploying and operating it](#8-running-deploying-and-operating-it)
9. [External services, accounts and free-tier facts](#9-external-services-accounts-and-free-tier-facts)
10. [Decision log (what was decided and why)](#10-decision-log-what-was-decided-and-why)
11. [Change log of the sessions (12–14 Dec 2026)](#11-change-log-of-the-sessions-1214-dec-2026) (+ 21 Dec)
12. [Testing: what was verified and how](#12-testing-what-was-verified-and-how)
13. [Known limitations, risks and open items](#13-known-limitations-risks-and-open-items)
14. [Working agreements with the owner](#14-working-agreements-with-the-owner)
15. [Glossary](#15-glossary)

---

## 1. What EazyLearn AI is

A study web app. A student uploads their own study material and the AI helps them learn **from that material only**.

**Features**

| Area | What the user can do |
| --- | --- |
| Accounts | Register (username + email + password), log in with email *or* username, change username/email, change password, **forgot password** (email link), log out, log out of all devices. Sessions last 7 days and renew while active. |
| Documents | Upload PDF, DOCX, PPTX, TXT/MD, **photos (JPG, PNG, WEBP; added 21 Dec)** (legacy .doc/.ppt only if LibreOffice is installed on the server), up to 25 MB. Organise into coloured folders, rename, move, delete, re-process a failed document, re-upload a file whose original was removed. |
| Content tab | Preview of the original file: PDFs in the browser's viewer on desktop and in the app's own pdf.js viewer on phones/tablets; DOCX/PPTX as a PDF converted by LibreOffice (when installed), otherwise both drawn from the original file in the browser (their own layout, fonts and colours); photos in a zoomable viewer with full screen; TXT as text. Open in a new tab, download. |
| Chat | Ask questions about one document. Answers come only from the document, cite pages (`[Page N]`), and say "not covered in your material" instead of guessing. History kept per document. |
| AI Actions | Generate a structured summary (saved, can regenerate) and "Explain a concept" from the document. |
| Flashcards | Generate sets of 5/10/15/20 cards (easy/medium/hard), up to 5 sets per document; study mode with review and starring. |
| Quizzes | Multiple-choice quizzes from 1–5 documents, 1–30 questions, difficulty Easy / Medium / Hard (one or more) or Mix; answers hidden until submit; results and retake. |
| Dashboard | Stats, streak, activity, flashcard progress ring. |
| Profile | Account info, theme (light/dark), "Reach out to us" contact form, Terms & Conditions, AI credits notice, admin link to the AI usage page. |
| Admin | `/admin/usage`: the app's daily AI usage, models vs limits, top users, refusals, history. Only for emails in `ADMIN_EMAILS`. |

**Look and feel.** Light theme: cream background, navy primary. Dark theme: near-black blue (`#07070f`) with gold primary and matte accents (lavender, mustard, lime, coral). The navigation "dock" sits at the top on desktop and at the bottom on phones. The login/register pages show original line-drawn students walking across the screen: behind the card on desktop, and as a small strip below the card on phones.

---

## 2. The big picture: architecture and stack

```
Browser (React SPA)
   │  same origin, httpOnly session cookie
   ▼
Express server (Node 22) ── serves the built frontend (frontend/dist) and the /api routes
   ├── MongoDB Atlas (users, sessions, documents metadata, chunks + int8 vectors, flashcards,
   │                  quizzes, chat history, activity, contact messages, password resets, AI usage log)
   ├── Cloudflare R2 (the uploaded files themselves, private bucket; streamed through the server)
   ├── Google Gemini API (text + vision models, embeddings) — with backup models and AI credits
   └── Email: Brevo / Resend (HTTPS) or SMTP (Gmail) — contact form + password reset
```

One server process does everything (API, static frontend, background document processing). Several things live in that process's memory (processing queue, login cache, chunk cache, rate limiters, AI credit counters, R2 local-copy cache), so the app is designed for **a single instance**. See §13 for what would need changing to run more than one.

**Stack and versions (as of Dec 2026)**

- **Frontend:** React 19, Vite 7, Tailwind CSS 4 (`@tailwindcss/vite`), React Router 7, axios, react-markdown + remark-gfm + remark-math + rehype-katex (KaTeX), DOMPurify, lucide-react icons, react-hot-toast, **pdfjs-dist 6** (phone/tablet PDF viewer), **pptx-preview 1** (draws .pptx files in the browser; ISC licence, free for commercial use, closed source), **docx-preview 0.4** (draws .docx files in the browser; Apache-2.0). All three are loaded only when a viewer needs them; the last two are bundled separately into `/vendor/` (§4.10). Dev: **esbuild** (bundles those two). ESLint 9.
- **Backend:** Node 22 (`engines.node = 22.x`; Mongoose 9 needs ≥ 20.19), Express 5 (ES modules), Mongoose 9, `@google/genai`, `@aws-sdk/client-s3` (for R2), multer 2, pdf-parse 2, mammoth (DOCX), jszip (PPTX), bcryptjs, helmet, cors, cookie-parser, express-rate-limit 8, express-validator 7, nodemailer, dotenv. Dev: nodemon.
- **Root:** `concurrently` for `npm run dev`.

---

## 3. Repository map

```
eazylearnAI/
├── package.json            root scripts (setup, check, dev, build, start, migrate:*), engines node 22.x
├── render.yaml             Render "Blueprint": free web service, build/start/health check, env vars
├── README.md               setup guide + feature/security/credits documentation
├── DEPLOYING.md            step-by-step free hosting guide (GitHub → Render, Atlas, R2, Brevo, UptimeRobot)
├── THE-KNOWLEDGE-BOOK.md   this file
├── docs/project-notes/     snapshots written during the sessions (superseded by this book)
├── .gitignore              node_modules, dist, .env, backend/uploads, logs, .DS_Store, "Claude outputs/"
├── backend/
│   ├── server.js           Express app: helmet/CSP, CORS, /api/health, limiter + origin guard, routes,
│   │                       static frontend, start-up (DB connect, resume pending docs, LibreOffice check)
│   ├── .env.example        every setting with comments (copy to .env)
│   ├── config/
│   │   ├── env.js          reads .env; defaults; placeholder detection (<...> values are ignored)
│   │   ├── db.js           Mongo connection with endless retry + helpful error hints
│   │   └── multer.js       uploads staged in the OS temp folder
│   ├── middleware/
│   │   ├── auth.js         session cookie auth, 30 s login cache, create/destroy sessions
│   │   ├── security.js     originGuard (CSRF), rate limiters, real-visitor-IP key
│   │   ├── errorHandler.js consistent JSON errors; hides unexpected 5xx details in production
│   │   └── validate.js     express-validator → 400 with the first message
│   ├── models/             Mongoose schemas (see §7)
│   ├── routes/             auth, folders, documents, flashcards, ai, quizzes, progress, support, admin
│   ├── controllers/        request handlers (auth, password reset, documents, ai, aiUsage, flashcards,
│   │                       quizzes, folders, progress, support)
│   ├── services/
│   │   ├── documentProcessor.js  processing queue (fair turns) + pipeline + identical-upload reuse
│   │   ├── storageManager.js     R2 space accounting + automatic clean-up
│   │   ├── aiService.js          prompts: summary, flashcards, quiz, chat answer, explain
│   │   └── aiUsage.js            AI credits: counting, zones, refusals, usage report, middleware
│   ├── utils/
│   │   ├── ai/gemini.js          Gemini client, retries, model fallback, daily-quota tracking
│   │   ├── ai/embeddings.js      batch embeddings (100 per request)
│   │   ├── ai/vision.js          PDF analysis/OCR and image captions
│   │   ├── ai/usageContext.js    AsyncLocalStorage "which user/action is this AI call for"
│   │   ├── storage.js            R2 client, put/get/delete, Range, local-copy cache
│   │   ├── vectors.js            int8 pack/unpack of embeddings
│   │   ├── retrieval.js          hybrid search (semantic + BM25 keywords), chunk cache
│   │   ├── textChunker.js        ~320-word overlapping chunks
│   │   ├── extractors/           pdf, docx, pptx, txt, libreoffice (optional), common
│   │   ├── mailer.js             Brevo → Resend → SMTP
│   │   ├── fileTypes.js          extension allow-list + magic-byte checks
│   │   ├── activity.js, appError.js
│   └── scripts/
│       ├── checkSetup.js         `npm run check`: Mongo, Gemini models, R2 round-trip, email
│       ├── migrateUploadsToR2.js `npm run migrate:r2` (dry run; `-- --apply`)
│       └── compactEmbeddings.js  `npm run migrate:embeddings` (dry run; `-- --apply`)
└── frontend/
    ├── index.html, vite.config.js (dev proxy /api → :8000), eslint.config.js
    ├── public/theme-init.js      applies saved theme before React loads (no flash)
    └── src/
        ├── main.jsx, App.jsx     providers, routes (lazy-loaded app pages)
        ├── index.css             design tokens (light/dark), components, walkers, dock
        ├── context/              AuthContext, ThemeContext, AiUsageContext
        ├── services/             one file per API area (auth, documents, ai, flashcards, quizzes, …)
        ├── utils/api.js          axios instance, error normalisation, AI-usage refresh events
        ├── pages/                auth (login/register, forgot, reset), dashboard, documents, flashcards,
        │                         quizzes, profile, admin/AiUsagePage, NotFound
        └── components/           auth (AuthBackground walkers + mobile strip, AuthShell), layout
                                  (AppLayout, Dock, ProtectedRoute), documents (tabs, modals, FileMissing),
                                  profile (ContactModal, TermsModal), ai (AiCreditsNotice), common UI
```

---

## 4. How it works, part by part

### 4.1 Accounts, sessions and login

- **Passwords:** bcrypt cost 12. Rules: 8–128 characters, at least one letter and one number. Login takes the same time whether or not the account exists (dummy bcrypt compare).
- **Sessions (not JWTs):** login creates a random 256-bit token. The browser gets it in an `httpOnly`, `SameSite=Lax` cookie named `el_session` (`Secure` in production). The database stores only its SHA-256 hash (collection `sessions`), so a database leak can't be replayed. TTL index removes expired sessions.
- **Sliding expiry:** 7 days (`SESSION_TTL_DAYS`). Renewed when past half its life; `lastUsedAt` updated at most every 5 minutes.
- **Login cache:** to save database reads, `middleware/auth.js` remembers `{session, user}` per token hash for 30 seconds (max 5,000 entries). It's cleared immediately on logout, "log out of all devices", password change, profile change and password reset. Measured: 11 requests → 2 database reads.
- **Change password:** needs the current password; signs out every *other* device.
- **Forgot password (added 14 Dec):**
  1. `/forgot-password` page → `POST /api/auth/forgot-password {email}`.
  2. The reply is always the same ("If an account uses that email, we've sent it a link…"), whether or not the account exists, and it's returned before the email is sent, so neither text nor timing reveals who has an account.
  3. If the account exists: at most **one email per account per minute**; older links are deleted (only the newest works); a random token is created and only its SHA-256 hash is stored in `passwordresets` (TTL: link valid **30 minutes**).
  4. The email links to `APP_URL/reset-password?token=…`. `APP_URL` defaults to the first `CLIENT_URL`. The link is **never** built from the request's Host header (prevents host-header poisoning).
  5. `/reset-password` page checks the link (`POST /reset-password/check`), then `POST /reset-password {token, password}`. The link is claimed (deleted) before use so it can't be used twice; the password is saved; **all sessions are ended** and cached logins dropped.
  6. Limits: 5 reset requests per visitor per 15 minutes (`resetLimiter`); failed reset attempts count toward the auth limiter.
  7. If no email provider is configured: a clear 503 "Password reset by email isn't available right now".
  8. The reset route is not "guest only": a reset link works even if the browser is logged in (the page logs it out after a successful reset).

### 4.2 Uploading and processing documents

1. **Before the file is even read**, `aiGate('upload')` checks the user's AI credits (§4.6). If refused, nothing is uploaded.
2. multer stages the file in the OS temp folder (`<tmp>/eazylearn/uploads`), max `MAX_FILE_SIZE_MB` (25).
3. Validation: extension allow-list **and** magic-byte check (`utils/fileTypes.js`).
4. SHA-256 of the file → `contentHash`.
5. `storageManager.makeSpaceFor(size)` (see §4.3 clean-up). If storage is full even after clean-up → 409 "File storage is full".
6. The file goes to R2 at `documents/<userId>/<storedName>` (random stored name). Then the `Document` record is created; if that fails, the R2 object is deleted again.
7. The staged file becomes the "local copy" (so processing doesn't download it again), then the document is queued.

**Processing queue (`services/documentProcessor.js`)**
- 2 documents processed at a time (`CONCURRENCY = 2`).
- **Fair turns (added 14 Dec):** each user has their own waiting list. When a slot frees up, it goes to the waiting user with the **fewest documents already processing** (ties: whoever has waited longest), then that user goes to the back of the line. Example: Rahul sends 5 files, Priya 1 → order A1 A2 **B1** A3 A4 A5.
- Each job runs as that user's AI action (`action: 'upload'` or `'reprocess'`, `approved: true`, because it was checked at upload time), so its Gemini requests are charged to the uploader.
- On server start, documents still in `processing` are resumed (`resumePendingDocuments`).

**Pipeline**
0. **PDF preview for .docx/.pptx** (when LibreOffice is installed): converted before extraction by `ensurePdfPreview` (see step 2 and §4.10).
1. **Identical-upload reuse:** if another *ready* document has the same `contentHash`, same file type, is embedded, and its `embeddingModel` equals the current `"model:dimensions"` signature, its chunks (with vectors), page info, counts, warnings, extracted text and summary are copied. **Zero Gemini calls, zero credits.** (Not used for .doc/.ppt.) Example: classmates uploading the same lecture slides.
2. **Extraction:** PDF page by page; PPTX slide by slide incl. speaker notes; DOCX/TXT by section; **photos** have no text layer, so they are read entirely in the vision step (1 page, label "Page"). Legacy .doc/.ppt are converted to PDF with LibreOffice (`soffice`) when it is installed (optional; on Render it isn't, so those uploads are refused while .docx/.pptx work). The legacy preview PDF is also uploaded to R2. New .docx/.pptx uploads also get a best-effort PDF preview via LibreOffice (stored the same way as `previewName`, shown in the Content tab's PDF viewer); if LibreOffice is missing or the conversion fails, processing continues and the Content tab draws the original .pptx or .docx in the browser (since 21 Dec; see §4.10).
3. **Vision (if `ENABLE_VISION`):** **Photos** go to Gemini through the Files API in one request (`analyzeImage` in `utils/ai/vision.js`) that returns the transcribed text (printed or handwritten) and descriptions of diagrams; without AI/vision a photo fails with a clear message, and if Gemini can't read it the document fails with "This photo could not be read…" (the app's own errors such as AI-limit refusals are shown as they are). PDFs go to Gemini, which describes diagrams/charts/tables and OCRs scanned pages (up to 300 pages). Images inside PPTX/DOCX are captioned 8 per request, up to 40 images. These become searchable "visual" chunks.
4. **Chunking:** ~320-word overlapping chunks that remember their page/slide.
5. **Embeddings:** `gemini-embedding-001`, 768 dimensions, 100 chunks per request (max 8,000 characters each). Stored as **int8 vectors** (`utils/vectors.js`: BSON int8 + per-chunk scale; ~4× smaller: a chunk went from 12.2 KB to 3.1 KB; similarity error ≈ 0.002). Old float arrays still read fine; `npm run migrate:embeddings` converts them. If embedding fails, the document is still usable with keyword search.
6. Status → `ready` (or `failed` with a reason; the user can "Try again").
7. If the original file is missing in R2 during processing, the document is marked `fileRemoved` (`missing`).

### 4.3 File storage (Cloudflare R2)

- Private bucket **`eazylearnai-uploaded-docs`**, used by both local development and the live site (owner's decision, 14 Dec: no separate production bucket). Metadata stays in MongoDB; R2 only holds the bytes. No schema change was needed: the key is derived from `userId` + `storedName`.
- **Files are streamed through the server** (owner check, HTTP Range support → 206/416), never via public links. Signed direct links were deliberately deferred.
- **Local copies:** extractors and previews need a file on disk, so `utils/storage.js` keeps short-lived local copies: per-process cache folder `<tmp>/eazylearn/cache/<pid>/`, unique file names, reference counts, 5-minute reuse, max 20 entries; folders of dead processes are cleaned lazily. Designed so `npm run check` running alongside the server can't wipe the server's cache.
- **Missing originals:** `GET /:id/file` returns **410** and the preview says `{kind: 'missing'}`; the Content tab shows the **re-upload panel** (`FileMissing.jsx`). Re-upload (`POST /:id/file`) must be the same file type, and the same file (hash) when known; a failed document is reprocessed afterwards. Reprocess is refused while the file is removed.
- **Automatic clean-up to stay in the free 10 GB** (`services/storageManager.js`): usage is the sum of `fileSize` of documents whose file isn't removed. When an upload would push usage past `STORAGE_CLEANUP_AT_PERCENT` (90%) of `STORAGE_LIMIT_GB` (10), the files of the least recently opened ready/failed documents **not opened in the last `STORAGE_KEEP_RECENT_DAYS` (7) days** are removed until usage is below `STORAGE_CLEANUP_TO_PERCENT` (80%). Their chats, flashcards, quizzes and summaries stay; the document shows "re-upload the file to view it again" (`fileRemovedReason: 'storage-cleanup'`). Clean-up runs one at a time (serialised).
- The 10 GB free allowance is **per Cloudflare account across all buckets**. Because local and live share one bucket and one database, the app counts storage once for both; keep `STORAGE_LIMIT_GB` at 10.

### 4.4 The AI layer (Gemini)

- **Models (current `.env`):** main `gemini-3.5-flash-lite` (text + vision); backups `GEMINI_FALLBACK_MODELS=gemini-3.1-flash-lite,gemini-3.8-flash,gemini-3.6-flash,gemma-4-31b-it`; embeddings `gemini-embedding-001`.
- **Retries (`withRetry`):** transient errors (408/429/5xx, network) retried with exponential backoff; **daily-quota errors are never retried** (they won't recover in seconds).
- **Model fallback (`withModelFallback`):** on a quota 429 the request moves to the next model immediately. The exhausted model is skipped for the error's `retryDelay` (≈1 min), or **until midnight Pacific** for daily limits. 404 model → skipped 10 min; overloaded 503 → skipped 30 s after retries; other errors are reported, never masked. Applies to text, JSON and vision calls. Embeddings have **no** fallback (vectors from different models can't be mixed).
- **`aiOutForToday()`:** true when every configured model has reported its daily quota used up; the credit system then refuses AI actions immediately with a clear message instead of making users wait.
- **Grounding (README "How the AI stays grounded"):** hybrid retrieval (semantic similarity blended 0.8 with BM25 keyword score 0.2; keyword-only if the query embedding fails), top 8 passages; strict prompts (use only excerpts, cite `[Page N]`, say "not covered in your material"; the UI flags such answers). Summaries, flashcards and quizzes sample evenly across the whole document, use structured JSON output, and quiz answers are validated and shuffled server-side.
- **Chat details:** last 8 turns sent as history; short follow-ups (< 8 words) are combined with the previous question for retrieval; history capped at 400 messages per document; a message is saved only when the answer succeeds.
- **Limits:** flashcards 5 sets per document (`MAX_FLASHCARD_SETS_PER_DOCUMENT`), 5–30 cards per set; quizzes 1–30 questions (`MAX_QUIZ_QUESTIONS`), up to 5 documents (`MAX_DOCUMENTS_PER_QUIZ`); summary is cached on the document (regenerate on demand).
- **Privacy:** on Gemini's free tier, Google may use prompts/content to improve its products and humans may review it. Free tier is not allowed for apps used by people in the EEA, Switzerland or UK, and Google's terms don't allow apps aimed at or likely used by under-18s. The Terms & Conditions reflect this (18+). A paid Google Cloud key removes the data-use issue.

### 4.5 Gemini free limits (seen in AI Studio, 14 Dec 2026)

| Model | RPM | TPM | RPD | Role |
| --- | --- | --- | --- | --- |
| gemini-3.5-flash-lite | 15 | 250K | 500 | main |
| gemini-3.1-flash-lite | 15 | 250K | 500 | backup 1 |
| gemini-3.8-flash | 5 | 250K | 20 | backup 2 (often "high demand") |
| gemini-3.6-flash | 5 | 250K | 20 | backup 3 (often "high demand") |
| gemma-4-31b-it | 30 | **16K** | 14.4K | last backup; slow overflow lane (16K tokens/min ≈ 1–2 answers/min) |

The **daily pool** = 500 + 500 + 20 + 20 = **1,040 text requests a day** (Gemma deliberately not counted). The embedding model's daily limit wasn't captured. Limits change: re-check AI Studio → Rate limits and update `AI_MODEL_DAILY_LIMITS`.

### 4.6 AI credits (fair daily use) — added 14 Dec

Problem it solves: everyone shares one small daily quota; one heavy (or abusive) user could use it all. Goal: protect others without bothering normal students.

**Rules (`services/aiUsage.js`)**
- **1 credit = 1 successful request to a text model** (any model, Gemma included). Embedding (search) requests are logged but free. Failed requests cost nothing. Anything that doesn't call Gemini is free (saved summary, identical-upload reuse, viewing anything).
- **Allowance:** `AI_USER_DAILY_CREDITS` (50 ≈ 5% of the pool) per user per day. A typical heavy study day (≈35–40 questions, a couple of uploads, a flashcard set and a quiz) fits.
- **Zones of the day's pool:**
  - **Quiet** (pool used < `AI_QUIET_PERCENT`, 50% = 520): everyone may go past their allowance.
  - **Busy** (≥ 50%): users past their allowance are refused until the reset; everyone else continues.
  - **Reserve** (≥ pool − `AI_RESERVE_PERCENT`, i.e. ≥ 832): "big jobs" pause for everyone (upload, reprocess, flashcards, quiz, summary); chat and explain continue.
  - **Day over:** Gemini says every model is out → everything refused with "The app has reached today's AI limit".
- **Day boundary:** Pacific date, reset at midnight Pacific (1:30 PM IST / 2:30 PM in summer time), because that's when Gemini resets.
- **Never cut off mid-action:** the check runs only before an action's *first* Gemini call; once started, an action finishes even if it crosses the line. A refusal is remembered for the rest of that action.
- **Kill switch:** `AI_LIMITS_ENABLED=false` → nobody is refused; usage is still recorded.

**Mechanism**
- `utils/ai/usageContext.js` uses Node's AsyncLocalStorage: each AI action runs inside a context `{userId, action, documentId, approved}`. `gemini.js` (generateText/generateJSON) and `embeddings.js` call `beforeAiCall` (may throw the refusal) and `afterAiCall` (records the request). No circular imports: `aiUsage.js` registers the hooks.
- AI routes are wrapped by `aiAction(action)` via a path map in `routes/aiRoute.js` (`/chat`→chat, `/explain`→explain, `/summary`→summary, `/generate-flashcards`→flashcards, `/generate-quiz`→quiz). Uploads/reprocess use `aiGate` *before* multer.
- Every request is a row in `aicalls` (§7). Today's pool count and per-user credits are cached in memory and re-loaded with `countDocuments` after a restart or a new day.
- Refusals: HTTP 429 with `details.code` = `AI_ALLOWANCE` | `AI_RESERVE` | `AI_DAY_OVER`, a friendly message with a relative reset time ("in about 5 h 20 min"), and `details.resetsAt`. Each refusal is logged as `kind: 'blocked'`.

**What users see (frontend)**
- `AiUsageContext` (provider in `AppLayout`) loads `GET /api/ai/usage`; refreshes after AI requests (axios interceptor fires `ai-usage:changed`), on tab focus, every 2 minutes, and right after the reset.
- `AiCreditsNotice` appears **only** from 80% of the allowance or when something is paused. Messages: "N AI credits left today · refresh at {local time}" (with bar); "You've used today's 50 AI credits — you can keep going while the app is quiet"; "Chat only for the rest of today…"; "You've used today's AI credits…"; "AI is resting for today…". Shown on the document page (non-content tabs), upload modal, quiz modal and profile.
- Buttons disabled when paused: chat send + suggested questions, explain, generate summary (if none saved), regenerate, flashcards, quiz, upload. Users never see app-wide pool numbers.

**Monitoring:** `/admin/usage` (accounts in `ADMIN_EMAILS`): today's pool and zone with 50%/80% markers, each model vs its limit (pool / overflow / search), top 10 users with their biggest use, credits and search requests by action, refusals by reason, history for 7/14/30 days. Also Atlas → `aicalls`, and the server log line `[ai] <action> by <user>: N credit(s), M request(s)`.

**How to tune:** many "Allowance used up" refusals while the pool ends the day with room → raise `AI_USER_DAILY_CREDITS`. Pool regularly reaching the reserve → lower it or get more quota (paid key). Google changes limits → update `AI_MODEL_DAILY_LIMITS`.

### 4.7 Email

- **Provider priority (`utils/mailer.js`):** `BREVO_API_KEY` → Brevo HTTPS API; else `RESEND_API_KEY` → Resend HTTPS API; else SMTP (`SMTP_USER`/`SMTP_PASS`, Gmail defaults `smtp.gmail.com:465`).
- **Why HTTPS providers:** Render's free plan blocks outbound SMTP ports 25/465/587 (since Sept 2025), so Gmail SMTP only works locally.
- **Why Brevo for production:** password-reset emails must reach any user. Resend without a verified domain only delivers to the Resend account's own address (fine for the contact form only). Brevo free = 300 emails/day, no card, no domain needed; the sender (default `CONTACT_TO`, or `MAIL_FROM`) must be verified in Brevo. Because a Gmail address can't be authenticated, Brevo rewrites the sender to its own domain; some first emails may land in spam. Brevo blocks API calls from unknown IPs after 30 days unless authorised (add Render's outbound ranges in Brevo → Security → Authorized IPs). A new account may need transactional email activated.
- **Contact form ("Reach out to us"):** name (1–80), editable email, message (10–5000). Saved to `contactmessages` **first**, then emailed to `CONTACT_TO` (dixieonkit@gmail.com) with Reply-To = the entered email, plus account username and email; plain text + HTML-escaped HTML; newlines stripped from the subject (header-injection safe). 5 messages per hour per user. 503 if email isn't set up (message still saved), 502 if sending fails (reason saved in `emailError`).
- `npm run check` verifies email: SMTP sign-in, Resend key (empty send → 422 means valid), or Brevo key + that the sender is verified.

### 4.8 Security summary

- Server-side sessions (hash stored), httpOnly + SameSite=Lax (+ Secure in prod) cookie.
- CSRF defence: SameSite cookies + `originGuard` (state-changing requests must come from the same host or a `CLIENT_URL`).
- Rate limits: API 300/min per visitor; auth 20 failed attempts/15 min; password reset 5/15 min; AI 20/min per user; contact 5/hour per user; plus AI credits per day.
- **Real visitor IP:** Render puts Cloudflare in front, so `req.ip` would be a Cloudflare address and many users would share one limit. `CLIENT_IP_HEADER=cf-connecting-ip` makes limits use the real IP (Cloudflare overwrites that header).
- Helmet headers + CSP (self, Google Fonts allowed, blob/data for previews), `X-Powered-By` off, Referrer-Policy no-referrer (keeps reset tokens out of referrers).
- Uploads: allow-list + magic bytes, random stored names, 25 MB, private bucket, owner-only serving.
- Quiz answers hidden until submission. Contact emails escaped. Errors: in production, unexpected 5xx show a generic message (details only in the log); the app's own messages (AppError) are shown as written.
- Secrets only in `backend/.env` (never committed; `.gitignore`) and Render's Environment page.
- Hardening recommended in DEPLOYING.md: Atlas IP allowlist = Render outbound ranges + least-privilege DB user; R2 token scoped to one bucket (+ IP filtering if offered); Gemini key restricted to the Generative Language API (optionally IP); Brevo authorised IPs; 2FA on Render, GitHub, Cloudflare, Google, Atlas.

### 4.9 Frontend details

- **Routes:** `/` → dashboard or login; `/login`, `/register`, `/forgot-password` (guest only); `/reset-password` (anyone); protected: `/dashboard`, `/documents`, `/documents/:id` (tabs via `?tab=content|chat|ai|flashcards|quizzes`), `/flashcards`, `/flashcards/:setId`, `/quizzes`, `/quizzes/:id`, `/quizzes/:id/results`, `/profile`, `/admin/usage`; `*` → NotFound.
- **API client (`utils/api.js`):** same origin by default (`VITE_API_URL` optional), credentials included, 180 s timeout; errors normalised to `ApiError(message, status, details)`; 401 fires `auth:expired`; AI requests and AI refusals fire `ai-usage:changed`.
- **Theme:** `ThemeContext`, saved in `localStorage['eazylearn-theme']`, applied early by `public/theme-init.js`. Tokens in `index.css` (light: cream/navy; dark: `--bg #07070f`, surfaces `#0f0f1b/#161626/#1f1f33`, gold primary, accent `#b9a5f5`, matte tones `--tone-mustard #e8c46f`, `--tone-lavender`, `--tone-lime #cfe39a`, `--tone-coral #ee9f82`, `--tone-ink #15131d`, `--ring-flashcards`). Dark-only rules colour dashboard stat panels, mobile stat tints, the flashcard ring, profile banner, contact icon and modal backdrop. In light mode the three dashboard stat cards (Documents, Flashcards, Quizzes) use pale tints of the same colours: rules `:root:not([data-theme='dark']) .stat-art-*` mix mustard 30% / lavender 26% / lime 40% into the card surface and draw the illustrations in deep shades (#86600f / #5a45b0 / #4e6a17); on phones the whole card gets a 16% tint and a 45% border (added 14 Dec at the owner's request). The rest of the light theme is unchanged, and dark mode was verified pixel-identical after this change.
- **Walking figures (`components/auth/AuthBackground.jsx`):** six original SVG students (Reader, LaptopCarrier, CoffeeBackpack, MusicLover, BookStack, Graduate) on a 120×216 canvas, walking left→right with CSS-only animation (legs/arms swing, body bob, nod, page turn, steam, music notes, diploma wave); speed tuned to stride so feet don't slide. Colours `--walker-line`/`--walker-fill` (navy in light, gold in dark). Desktop (≥ 768 px): full-size parade behind the card (160–280 px tall). Phones (< 768 px): `AuthWalkersStrip`, a 58–78 px parade **in the page flow below the card** (never overlapping it) with thicker strokes. Reduced motion: figures stand still.
- **Auth pages:** `AuthPage` (login/register tabs, password strength meter, "Forgot password?" link that pre-fills the email if typed) and `AuthShell` (same frame for forgot/reset pages).
- **Profile page cards:** account, appearance, "Need help? → Reach out to us" (ContactModal), AI credits notice (when relevant), "AI usage (admin)" link (admins), "Terms & Conditions" (TermsModal: 12 sections, edit the `SECTIONS` array; not lawyer-reviewed), log out / log out of all devices, account information, change password.
- **Phone testing during development:** `npm --prefix frontend run dev -- --host` then open the shown network address on the phone (same Wi-Fi). The root `npm run dev` doesn't expose the network address.

### 4.10 Viewing documents (Content tab) — reworked 21 Dec

`GET /api/documents/:id/preview` returns a `kind`; `frontend/src/components/documents/tabs/ContentTab.jsx` picks the viewer:

| kind | When | Viewer |
| --- | --- | --- |
| `pdf` | PDFs; .docx/.pptx/.doc/.ppt with a converted preview | Desktop browsers that can show PDFs inline (`navigator.pdfViewerEnabled` and a mouse/trackpad): the browser's viewer in an `<iframe>` (unchanged). Phones/tablets (touch pointer) or browsers without one: `viewers/PdfViewer.jsx` (pdf.js). |
| `pptx` | .pptx without a converted preview (no LibreOffice, or conversion failed) | `viewers/PptxViewer.jsx`: downloads the original file and draws every slide with pptx-preview (layout, colours, shapes, pictures), max 1000 px wide. |
| `image` | photos | `viewers/ImageViewer.jsx`: fitted to the box, zoom 100–600 % (buttons or double-tap/click), pan by scrolling, full-screen view (Esc closes). |
| `docx` | .docx without a converted preview (since 21 Dec, replacing the app-styled `html` view) | `viewers/DocxViewer.jsx`: downloads the original file and draws its pages with docx-preview — the document's own fonts, colours, headings, lists, tables, pictures, headers/footers and page size. Pages keep their real size and are scaled to fit the screen (CSS `zoom`), with zoom 50–300 % on top; phones see the same layout as desktops. Bullets that Word stores as Symbol/Wingdings font characters (invisible in browsers) are translated to •, ▪, ◆, ✓, ➢ … |
| `text` | .txt/.md | plain text (unchanged). |

- **On-demand conversion:** for .docx/.pptx without `previewName`, the preview endpoint calls `ensurePdfPreview(doc)` (`services/documentProcessor.js`), so documents uploaded before previews existed, re-uploaded files, and files whose earlier conversion failed get their PDF the first time someone opens them (the loader says "Preparing preview…"). Parallel requests and processing share one conversion per document (`previewJobs`); a failed conversion isn't retried for 10 minutes (`previewFailures`, keyed by document + stored file). Without LibreOffice it returns immediately.
- **LibreOffice runs** (`utils/extractors/libreoffice.js`): every conversion uses its own throw-away profile (`-env:UserInstallation=…`) and conversions run one at a time; the output file is checked before use. `--version` detection timeout 30 s. LibreOffice is detected once per server start, so install it, then restart the server.
- **pdf.js details:** worker from `pdfjs-dist/build/pdf.worker.min.mjs`; cmaps, standard fonts, ICC profiles and image decoders are served from `/pdfjs/` (a small plugin in `frontend/vite.config.js` serves them from `node_modules` in development and copies them to `dist/pdfjs/` at build). `isEvalSupported: false` and `useWasm: false` keep the existing CSP (`script-src 'self'`) untouched — JPEG 2000/JBIG2 images use pdf.js's JavaScript decoders. Pages are drawn only within ~1.5 screens of the visible area and cleared further away; canvases are capped at 6 M pixels (phones crash on bigger ones). Toolbar: "Page x / n", zoom 50–300 %, fit to width. If a PDF can't be opened, a friendly panel with Download / Open replaces the viewer (no error icon).
- **Photos are served inline** with their real MIME type (taken from the file's first bytes, so a renamed JPEG is still `image/jpeg`); SVG/HEIC are not accepted. iPhones convert HEIC photos to JPEG when uploading through the browser.
- The mammoth `html` preview kind and the `.doc-paper` styles in `index.css` are no longer used by the Content tab (left in place; `docxToHtml` stays in `utils/extractors/docx.js`). "Open in new tab" is hidden for Word/PowerPoint (browsers can't open those files); Download stays.
- **pptx-preview and docx-preview are bundled outside the main build** (since the first deploy of 21 Dec failed): it pulls in the whole echarts library, and bundling it with the app needed more than the 384 MB heap Render's build gets (`NODE_OPTIONS=--max-old-space-size=384` in `render.yaml` applies to the build too). A plugin in `frontend/vite.config.js` (`viewerVendors`) bundles each with esbuild (a separate, low-memory tool; `esbuild` is a frontend devDependency) into `dist/vendor/<package>-<version>.js` (pptx-preview 1.36 MB, docx-preview 174 KB) after the build, and serves them at the same addresses in development; the viewers load them from there only when such a file is opened (file names via the `__VENDOR_FILES__` build constant). The build passes with a 320 MB heap (it fails at 300 MB — the same headroom the app had before 21 Dec), with both libraries.
- The `/api/documents/:id/media` endpoint (slide pictures for the old app-drawn slide list) is no longer used by the UI; it was left in place.

---

## 5. Configuration reference (every setting)

All in `backend/.env` locally (copy `backend/.env.example`) and in Render → Environment in production. Values that look like `<...>` are treated as "not set".

| Setting | Default | Meaning |
| --- | --- | --- |
| `MONGODB_URI` | — (required) | Atlas connection string with a database name before `?`. |
| `GEMINI_API_KEY` | — (required) | Google AI Studio key. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | — (required) | Cloudflare R2 bucket + token (Object Read & Write on that bucket). |
| `NODE_ENV` | development | `production` on the host (secure cookies, trust proxy, generic 5xx messages). |
| `PORT` | 8000 | Render sets it automatically. |
| `CLIENT_URL` | http://localhost:5173 | Allowed site address(es), comma-separated, no trailing slash. |
| `APP_URL` | first `CLIENT_URL` | Address used in emailed links (password reset). |
| `TRUST_PROXY` | true in production | Express trusts one proxy hop. |
| `CLIENT_IP_HEADER` | (empty) | `cf-connecting-ip` on Render: rate limits use the real visitor IP. |
| `COOKIE_SECURE` | true in production | Secure cookie flag. |
| `COOKIE_SAMESITE` | lax | `none` only if frontend and API are on different domains (needs HTTPS). |
| `SESSION_TTL_DAYS` | 7 | Login lifetime (sliding). |
| `GEMINI_MODEL` | gemini-3.5-flash-lite | Main text model. |
| `GEMINI_VISION_MODEL` | = `GEMINI_MODEL` | Model for PDF/image understanding. |
| `GEMINI_FALLBACK_MODELS` | (empty) | Backup models, comma-separated. Owner's value: `gemini-3.1-flash-lite,gemini-3.8-flash,gemini-3.6-flash,gemma-4-31b-it`. |
| `GEMINI_EMBEDDING_MODEL` | gemini-embedding-001 | Keep it (batching, 768-dim, stored vectors depend on it). |
| `EMBEDDING_DIMENSIONS` | 768 | Changing it means re-embedding everything. |
| `ENABLE_VISION` | true | Analyse images/diagrams/scans. |
| `MAX_FILE_SIZE_MB` | 25 | Upload limit. |
| `MAX_FLASHCARD_SETS_PER_DOCUMENT` | 5 | |
| `MAX_QUIZ_QUESTIONS` | 30 | |
| `MAX_DOCUMENTS_PER_QUIZ` | 5 | |
| `STORAGE_LIMIT_GB` | 10 | Budget for uploaded files (R2 free = 10 GB per account, all buckets). |
| `STORAGE_CLEANUP_AT_PERCENT` | 90 | Clean-up starts above this. |
| `STORAGE_CLEANUP_TO_PERCENT` | 80 | Clean-up stops below this. |
| `STORAGE_KEEP_RECENT_DAYS` | 7 | Documents opened within this many days are never cleaned up. |
| `AI_LIMITS_ENABLED` | true | AI credit refusals on/off (logging always on). |
| `AI_USER_DAILY_CREDITS` | 50 | Credits per user per Pacific day. |
| `AI_QUIET_PERCENT` | 50 | Pool % after which over-allowance users wait. |
| `AI_RESERVE_PERCENT` | 20 | Last % of the pool kept for chat only. |
| `AI_MODEL_DAILY_LIMITS` | `gemini-3.5-flash-lite:500,gemini-3.1-flash-lite:500,gemini-3.8-flash:20,gemini-3.6-flash:20` | model:RPD list; sum = pool. Unlisted models aren't in the pool. |
| `ADMIN_EMAILS` | (empty) | Emails allowed to open `/admin/usage` (case-insensitive). |
| `BREVO_API_KEY` | (empty) | Email via Brevo (recommended in production). |
| `RESEND_API_KEY` | (empty) | Email via Resend (own address only without a domain). |
| `MAIL_FROM` | (empty) | Sender "Name <email>" (Brevo: a verified sender; Resend: needs a verified domain). |
| `SMTP_HOST` / `SMTP_PORT` | smtp.gmail.com / 465 | SMTP server (local only on Render free). |
| `SMTP_USER` / `SMTP_PASS` | (empty) | Gmail address + 16-character app password (spaces stripped). |
| `CONTACT_TO` | dixieonkit@gmail.com | Where contact messages go; default Brevo sender. |
| Render only: `NODE_VERSION=22`, `NODE_OPTIONS=--max-old-space-size=384` | | Set by `render.yaml` (512 MB instance). |

**`render.yaml`:** one web service `eazylearn-ai`, runtime node, plan free, build `npm run setup && npm run build`, start `npm start`, health check `/api/health`, autoDeploy. Fixed values: `NODE_ENV=production`, `NODE_VERSION=22`, `NODE_OPTIONS`, `CLIENT_IP_HEADER=cf-connecting-ip`, `CONTACT_TO`. Prompted secrets (`sync: false`): `CLIENT_URL`, `MONGODB_URI`, `GEMINI_API_KEY`, `GEMINI_FALLBACK_MODELS`, four `R2_*`, `BREVO_API_KEY`, `ADMIN_EMAILS`.

---

## 6. API reference

All under `/api`, JSON, cookie auth (except register/login/forgot/reset/health). Every `/api` request passes the API rate limiter and the origin guard.

| Area | Endpoints |
| --- | --- |
| Health | `GET /api/health` → 200 `{status:'ok', database, ai}` or 503 if the DB is disconnected. |
| Auth `/api/auth` | `POST /register`, `POST /login`, `POST /forgot-password`, `POST /reset-password/check`, `POST /reset-password`, `POST /logout`, `POST /logout-all`, `GET /me` (incl. `activeSessions`), `PUT /profile`, `POST /change-password` |
| Folders `/api/folders` | `GET /`, `POST /`, `PUT /:id`, `DELETE /:id` |
| Documents `/api/documents` | `POST /upload` (credit check → multipart `file`, `title`, `folderId`), `GET /`, `GET /:id`, `PATCH /:id` (title/folder), `DELETE /:id`, `POST /:id/reprocess` (credit check), `GET /:id/file` (stream, Range; 410 if missing), `POST /:id/file` (re-upload), `GET /:id/preview` (kind `pdf`/`pptx`/`docx`/`image`/`text`/`missing`; converts .docx/.pptx on demand), `GET /:id/media` (unused by the UI since 21 Dec) |
| AI `/api/ai` | `GET /usage` (my credits), `POST /generate-flashcards {documentId,count}`, `POST /generate-quiz {documentIds,title,numQuestions,difficulty}` (`difficulty`: optional array of `easy`/`medium`/`hard`, or `["mix"]`), `POST /summary {documentId,regenerate}`, `POST /chat {documentId,question}`, `GET /chat/:documentId`, `DELETE /chat/:documentId`, `POST /explain {documentId,concept}` |
| Flashcards `/api/flashcards` | `GET /`, `GET /document/:documentId`, `POST /cards/:cardId/review`, `PUT /cards/:cardId/star`, `GET /:id`, `POST /:id/reset`, `DELETE /:id` |
| Quizzes `/api/quizzes` | `GET /`, `GET /document/:documentId`, `GET /:id`, `POST /:id/submit`, `GET /:id/results`, `POST /:id/retake`, `DELETE /:id` |
| Progress | `GET /api/progress/dashboard` |
| Support | `POST /api/support/contact {name,email,message}` |
| Admin | `GET /api/admin/ai-usage?days=7|14|30` (ADMIN_EMAILS only, else 403) |

Error shape: `{success:false, error, statusCode, details?}`; validation errors 400 with `details[]`; AI refusals 429 with `details.code` and `details.resetsAt`.

---

## 7. Data model (MongoDB collections)

| Collection | Key fields / notes |
| --- | --- |
| `users` | username (unique, 3–30), email (unique, lowercase), password (bcrypt, `select:false`), profileImage, passwordChangedAt, timestamps. |
| `sessions` | userId, tokenHash (unique), userAgent, ip, lastUsedAt, expiresAt (TTL). |
| `passwordresets` | userId, tokenHash (unique), expiresAt (TTL, 30 min), createdAt. Only the newest per user exists. |
| `folders` | per user, name (unique per user), colour. |
| `documents` | userId, folderId, title, fileType (`pdf`/`docx`/`pptx`/`doc`/`ppt`/`txt`/**`image`**), mimeType (for photos: `image/jpeg`/`image/png`/`image/webp`), fileSize, storedName, previewName, status (processing/ready/failed), processingStage/Error, pageCount, pageLabel, visualCount, summary(+GeneratedAt), lastAccessed, **contentHash**, **embedded**, **embeddingModel** ("model:dims"), **fileRemoved**, **fileRemovedReason** (`storage-cleanup`|`missing`|null), **fileRemovedAt**, warnings. Indexes `{contentHash, status}`, `{fileRemoved, lastAccessed}`. |
| `chunks` | documentId, chunkIndex, content, page info, visual flag, **embedding** (Mixed: int8 BSON vector, `select:false`) + **embeddingScale**. |
| `flashcards` | sets with cards (question/answer/difficulty, review state, starred) per user/document. |
| `quizzes` | questions (answers hidden until submit), attempts/results, documentIds. |
| `chathistories` | per user + document, messages (role, content, timestamp, sources, grounded), max 400. |
| `activities` | dashboard activity/streak events (some throttled). |
| `contactmessages` | userId, name, email, message, accountUsername, accountEmail, emailed, emailError, timestamps. |
| `aicalls` | at, day (Pacific `YYYY-MM-DD`), userId, action (chat/explain/summary/flashcards/quiz/upload/reprocess/system), documentId, kind (`gen`=1 credit, `embed`, `blocked`), model, pool (counts toward pool), reason (for refusals). Indexes `{day,kind}`, `{day,userId,kind}`; TTL 60 days. |

Atlas M0 (free) holds 512 MB and ~100 ops/s; int8 vectors were introduced mainly to stay within that.

---

## 8. Running, deploying and operating it

### 8.1 Local development

```bash
npm run setup          # installs root, backend, frontend (frontend with dev tools even if NODE_ENV=production)
cp backend/.env.example backend/.env   # then fill the required values (or bring your existing .env)
npm run check          # verifies MongoDB, Gemini models (incl. vision + backups), R2 round-trip, email
npm run dev            # API on :8000 + Vite on :5173 (proxy /api)
```
Phone: `npm --prefix frontend run dev -- --host`, open the network URL. Admin page locally: set `ADMIN_EMAILS` to your account email.

### 8.2 Production (free) — summary of DEPLOYING.md

1. Private GitHub repo (check `git status` never lists `.env`).
2. Reuse the existing R2 bucket and token (check the token is Object Read & Write on that bucket only).
3. Reuse the existing Atlas cluster and database, but harden it: autogenerated strong password for the database user (update `backend/.env` and Render), role `readWrite` on the app's database only, Network Access = temporary `0.0.0.0/0` for the first deploy → Render's Connect → Outbound ranges + home IP → delete `0.0.0.0/0`, two-factor on the Atlas login, occasional exports (M0 has no backups).
4. Brevo: verify `dixieonkit@gmail.com` as sender, API key, authorised IPs = Render ranges.
5. Render → New → Blueprint → repo → fill prompted values → Apply. Fix `CLIENT_URL` if Render's address differs.
6. Check `/api/health`, log in with the existing account, upload, chat, flashcards, quiz, contact form, forgot password, phone.
7. Optional UptimeRobot HTTP monitor on `/api/health` every 5 minutes (keeps the free server awake; ~744 of 750 free hours; personal/non-commercial use only).
8. Watch AI usage at `/admin/usage`.

Updating: commit + push → Render rebuilds (≈2–4 min). Users stay logged in; interrupted processing resumes.

### 8.3 Scripts

- `npm run check` — setup check (exit code 1 if something fails).
- `npm run migrate:r2` / `npm run migrate:r2 -- --apply` — copy files from the old local `backend/uploads/documents/` into R2 (clears `fileRemoved` when restored).
- `npm run migrate:embeddings` / `-- --apply` — convert float-array embeddings to int8.
- `npm run build` → `frontend/dist`; `npm start` → production server (serves the build).

### 8.4 Routine tasks

- **Rotate a key:** create the new key, paste on Render (redeploys), delete the old one.
- **Gemini limits changed:** update `AI_MODEL_DAILY_LIMITS` (and `GEMINI_FALLBACK_MODELS`).
- **Users complain credits ran out:** check `/admin/usage`; raise `AI_USER_DAILY_CREDITS`, or `AI_LIMITS_ENABLED=false` temporarily.
- **Storage near full:** clean-up is automatic; raise `STORAGE_LIMIT_GB` only if the R2 account has room.
- **Someone asks for account deletion:** Terms promise it on request; there is no self-service delete yet: remove the user's documents (R2 objects + records), chunks, chats, flashcards, quizzes, activities, sessions, aicalls, then the user.
- **Legacy .doc/.ppt support:** install LibreOffice on the server (`brew install --cask libreoffice` on a Mac); not available on Render's native Node runtime.

### 8.5 Troubleshooting (most common)

| Symptom | Fix |
| --- | --- |
| `/api/health` disconnected / DB retries in log | Atlas Network Access must include Render's outbound ranges (or your IP locally); check user/password in `MONGODB_URI` (URL-encode special characters). |
| "Request origin not allowed" | `CLIENT_URL` must match the address exactly (https, no trailing slash). |
| "File storage is unavailable / not configured" | Check the `R2_*` values and the token's bucket permission. |
| Preview "original file is missing" | Re-upload via the panel, or restore with `migrate:r2`. |
| Emails don't arrive | Brevo key, verified sender, authorised IPs; spam folder; Render log shows the exact error. |
| "AI usage limit was reached" / credits messages | Gemini quota or credits; see `/admin/usage`; resets at midnight Pacific. |
| A document shows Failed | Menu → Try again; password-protected PDFs must be unlocked. |
| Site takes ~1 minute to open | Free Render instance was asleep (15 min idle); UptimeRobot keeps it awake. |
| LibreOffice not found message | Expected without LibreOffice; only legacy .doc/.ppt are affected. |

---

## 9. External services, accounts and free-tier facts

(Facts checked December 2026; free tiers change — re-check before relying on them.)

| Service | Used for | Free-tier facts / caveats |
| --- | --- | --- |
| **MongoDB Atlas M0** | all data | 512 MB, ~100 ops/s, shared, no backups/SLA; pauses after long inactivity (README "Keeping the database always on": Flex ~$8–30/mo, M10 ~$57/mo for real production). |
| **Cloudflare R2** | uploaded files | 10 GB storage free per account (all buckets), private bucket, tokens can be bucket-scoped; bucket `eazylearnai-uploaded-docs` shared by local and live. |
| **Google Gemini API** | AI | Per-project, per-model limits (see §4.5); free-tier data may be used by Google; EEA/CH/UK need paid; no apps for under-18s. Rotating many keys/projects to combine free quotas was rejected (Google APIs Terms forbid circumventing limits; risk of suspension). |
| **Render (free web service)** | hosting | 512 MB RAM, 0.1 CPU, 750 instance hours/month per workspace, sleeps after 15 min without inbound traffic, ~1 min to wake, ephemeral disk, blocks SMTP 25/465/587, may ask for a card to verify; docs say free instances aren't for production. Starter $7/mo removes sleep (0.5 CPU). Outbound IP ranges are shared per region (Connect → Outbound); dedicated IPs need a paid Pro workspace. Cloudflare sits in front (real IP in `CF-Connecting-IP`). |
| **Brevo** | email | 300 emails/day free, no card; free-mail senders rewritten to Brevo's domain; IP blocking after 30 days unless authorised; transactional may need activation. |
| **Resend** (optional) | email | 3,000/month, 100/day; without a verified domain only emails the account owner. |
| **UptimeRobot** | keep-awake + downtime alerts | 50 monitors, 5-minute checks; free plan personal/non-commercial only since Dec 2024. |
| **GitHub** | code hosting | private repo; Render deploys from it. |

**Hosting options considered and rejected (Dec 2026):** Vercel (serverless functions: 4.5 MB request body by default vs 25 MB uploads, max-duration limits, no background processing or in-memory state after a response, Hobby plan non-commercial — would only suit the frontend), Koyeb (card-free plan ended Feb 2026, $29 hold, Frankfurt/Washington only, sleeps after 1 h, acquired by Mistral), Fly.io (free allowances ended Oct 2024), Railway (trial only), Oracle Always Free (Arm halved to 2 OCPU/12 GB in 2026, idle reclamation, capacity shortages, card required), Google Cloud Run (card; scale-to-zero bad for the background queue).

---

## 10. Decision log (what was decided and why)

Each entry: decision → reason → alternatives rejected.

1. **Keep MongoDB for metadata, move files to Cloudflare R2.** Files on the server disk were fragile (two PDFs went missing from disk, which broke their previews) and don't work on hosts with ephemeral disks. R2 is free up to 10 GB with no egress fees. → Rejected: keeping files on disk; storing files in MongoDB (512 MB cap).
2. **Stream files through the server** (not signed public URLs). Keeps the owner check, Range support, and needs no CSP/frontend changes. Signed links deferred.
3. **Short-lived local copies for processing/previews** instead of rewriting extractors to work on streams. Owner asked whether downloading to disk would slow things down: the fresh upload *becomes* the local copy, and copies are reused for 5 minutes, so normally nothing is downloaded twice.
4. **Per-process cache folders** after finding that a shared cache cleared on start-up would break a running server whenever `npm run check` ran.
5. **Gemini model fallback** (switch models when one's quota is used up; each model has its own quota). → Rejected: multiple API keys from different Google accounts to multiply free quota (against Google's terms; all keys could be suspended). Bring-your-own-key noted as the compliant alternative.
6. **Don't retry daily-quota errors** (they can't recover in seconds; retries cost ~11–60 s of waiting).
7. **Identical-upload reuse** by content hash (+ file type + embedding signature): free for repeated lecture files, zero AI cost.
8. **30-second login cache** to cut database reads (~5× fewer), with immediate invalidation on every security-relevant change.
9. **int8 embeddings** (~4× smaller, negligible accuracy loss) to stay within Atlas M0's 512 MB.
10. **Missing-file UX:** show a re-upload panel instead of an error; 410 for missing files.
11. **Automatic R2 clean-up at 90% → 80%, never touching documents opened in the last 7 days**, keeping all study material; asked for by the owner to stay inside the free 10 GB.
12. **Other AI providers researched (Dec 2026), Gemini kept:** only Gemini offers native PDF/vision + JSON + embeddings with a usable free tier and production use allowed. Groq (text only, limits being cut), Cerebras (trial), OpenRouter free (50 req/day), Mistral free (evaluation only, may train), GitHub Models (not for production), Cloudflare Workers AI (small), Voyage (embeddings only).
13. **UI: walking figures** replace the old login background picture; colours follow the theme (navy light / gold dark). **Page frame** around the app was tried and removed ("doesn't look good"). **Dark mode** recoloured to near-black with matte accents; light theme untouched by request.
14. **Walkers on phones:** first hidden (too small/barely visible behind the card), then re-added as a smaller strip below the card with thicker lines, never overlapping the card.
15. **Contact form saves first, then emails** (messages are never lost even if email fails).
16. **Hosting: Render free + Atlas + R2 + Brevo + optional UptimeRobot.** Single Node server serving API + built frontend (same origin, simple cookies). See §9 for rejected hosts, including Vercel.
17. **Production fixes before launch:** generic messages only for unexpected 5xx; real-visitor-IP rate limiting (`CLIENT_IP_HEADER`); `--include=dev` for the frontend install (the build failed otherwise when `NODE_ENV=production` at install time — verified); Node 22 pinned; cross-spawn bumped (npm audit clean); `render.yaml` Blueprint; `NODE_OPTIONS=--max-old-space-size=384` for the 512 MB instance.
18. **Brevo over Resend for production email,** because password reset must email any user without owning a domain. Resend kept as an option.
19. **Atlas security:** owner asked to allow only the hosted site's IP. Render free has no exclusive IP; its outbound ranges are shared per region. Decision: allow Render's ranges (blocks the rest of the internet) + strong least-privilege DB user; temporary `0.0.0.0/0` only for the first deploy. Dedicated IPs / static-IP proxies (QuotaGuard) cost money.
20. **Forgot password design:** email link, 30-minute single-use token, only hash stored, identical reply for unknown emails, 1 email/min/account, 5 requests/15 min per visitor, link from `APP_URL` only, all sessions revoked after reset.
21. **Terms & Conditions written in-house** (plain language, 18+ because of Gemini's terms, data-use disclosure, storage clean-up, no ads/tracking, deletion on request). Not lawyer-reviewed.
22. **AI credits instead of a hard per-user cap:** allowance + "extra when quiet" + chat-only reserve + day-over detection; refusals only before an action's first call; failed calls free. Owner chose **enforcement from day one** (no watch-only week) because the app wasn't live yet, the quiet-day extra protects early users, and every number is a setting.
23. **Pool = the four Gemini models (1,040/day); Gemma not counted** (14.4K RPD but only 16K tokens/min makes it a slow overflow lane).
24. **Allowance 50 credits (~5% of pool).**
25. **Fair upload turns** favouring the user with the fewest documents in progress (plain round-robin still let a heavy uploader's third file go before a newcomer's first).
26. **Monitoring = in-app admin page + `aicalls` collection + log lines** (no extra paid service).
27. **The project zip excludes `backend/.env`** (secrets) and the old `backend/uploads` folder; the `.env` should be moved separately and securely.
28. **Production reuses the existing R2 bucket (`eazylearnai-uploaded-docs`) and the existing Atlas cluster and database** (owner's choice, 14 Dec): no new bucket, cluster or database. Security comes from hardening the existing setup instead (strong autogenerated password, `readWrite`-only role, IP allowlist, Atlas two-factor). Consequence: local development and the live site share the same data, and running both servers at once can double-process an unfinished upload and makes credit counts slightly less exact. A separate test database name/bucket remains an option.
29. **PDF preview for .docx/.pptx** (14 Dec, owner's request: show them in the PDF viewer like PDFs instead of the app-drawn slides). `documentProcessor.js` converts them with LibreOffice before extraction (`addOptionalPreview`, shared `createPdfPreview`). It is optional and never fails processing. Vision stays tied to `extraction.visionPdfPath` (PDF and legacy .doc/.ppt only), so .docx/.pptx keep captioning their embedded images exactly as before and the new preview PDF is not sent to Gemini. Only new/reprocessed uploads get a preview; a re-upload of a removed file (`POST /:id/file`) clears `previewName` but doesn't reprocess, so that document uses the old view.
30. **Light-mode dashboard stat cards tinted** (14 Dec, owner's request: light mode looked bland next to the coloured dark-mode cards). Same three colours as dark mode, but pale and blended into the cream surface, with matching deep-shade drawings; scoped so dark mode and the rest of the light theme don't change.
31. **Photo upload enabled rather than removed** (21 Dec, owner: "either enable photo upload or remove that option"). The upload text promised images; enabling fits a study app (photos of notes, textbook pages, whiteboards) and reuses the existing Gemini vision. JPG/PNG/WEBP only (what every browser can display); one Gemini request per photo (≈1 credit). Rejected: HEIC (most browsers can't show it; iPhones convert to JPEG on upload anyway), SVG (can carry script).
32. **pdf.js viewer only where the browser can't show PDFs** (21 Dec, owner: the PDF viewer showed an error icon on phones). Desktop keeps the browser's own viewer (search, print, text selection); phones/tablets get the pdf.js viewer. CSP left strict (no `wasm-unsafe-eval`; pdf.js uses its JS decoders).
33. **PowerPoint: always show the original, never the app-drawn slide list** (21 Dec, owner). Root causes of "conversion not working": (a) two LibreOffice conversions at once (the queue processes 2 documents in parallel) or the LibreOffice app being open made soffice exit without a PDF — reproduced and fixed with a private profile per run + one conversion at a time; (b) documents uploaded before the feature never got a preview — fixed with on-demand conversion; (c) LibreOffice is not installed on Render (and maybe not on the owner's Mac). For (c) the original .pptx is drawn in the browser with pptx-preview instead of the old slide list. Rejected: Microsoft's online Office viewer (needs public file links; files are private), paid conversion APIs, adding LibreOffice to Render via Docker for now (512 MB instance; possible later — see §13). Word without LibreOffice first kept its web-page view; later the same day it got its own original-style viewer (decision 36).
34. **Quiz difficulty** (21 Dec, owner): chips Easy / Medium / Hard (any combination) or Mix (default; the previous behaviour), placed below the quiz title and above the number of questions. The prompt describes each level and the JSON schema's `difficulty` enum is narrowed to the chosen levels, so the model can only label questions with them. "All three" spreads questions evenly; "Mix" keeps the earlier easy-leaning blend.
35. **Fix for the failed Render build (21 Dec):** the build ran out of memory (384 MB heap) after pptx-preview was added. Chosen: bundle pptx-preview separately with esbuild into `/vendor/` (see §4.10). Rejected: raising the build's heap (the build machine's memory isn't known, and `NODE_OPTIONS` also caps the running server), dropping the PowerPoint viewer.
36. **Word files shown in their original style** (21 Dec, owner: Word files used the app's own styling). Without LibreOffice (Render), .docx files are drawn from the original file in the browser with docx-preview (Apache-2.0, ~174 KB, bundled outside the main build like pptx-preview). It runs entirely in the visitor's browser, so it adds nothing to Render's memory, CPU or storage, and the build's memory use is unchanged. LibreOffice's PDF is still preferred when available. Known differences from Word: some lists get extra space between items (Word's "don't add space between paragraphs of the same style" is ignored), fonts the device doesn't have fall back to similar ones, and very complex layouts (text boxes, some charts) may be simplified.

---

## 11. Change log of the sessions (12–14 Dec 2026)

**12 Dec — understanding and storage**
- Investigated "Failed to load document" in the Content tab after creating a folder and changing the username: the cause was the original files missing from disk (`backend/uploads/documents/`), not the folder or username change. Reported only (owner asked to just report).
- Implemented Cloudflare R2 storage: `utils/storage.js` (new), `scripts/migrateUploadsToR2.js` (new), changes to env, multer, documentController (upload order, streaming with Range, preview, delete), documentProcessor (local copies, legacy preview to R2), checkSetup (R2 round-trip test), `.env.example`, README, package.json (`@aws-sdk/client-s3`, `migrate:r2`).
- Answered capacity questions (limits are Gemini per-minute/per-day quotas, Render's 0.1 CPU, Atlas M0 ops/s) and explained why combining many API keys isn't acceptable; researched other free AI providers.

**13 Dec — AI resilience, data size, UI, production**
- Model fallback + no retry on daily quota (`utils/ai/gemini.js`); identical-upload reuse (`documentProcessor.js`, `Document.contentHash/embeddingModel`); login cache (`middleware/auth.js`, `authController` invalidation); int8 vectors (`utils/vectors.js`, `models/chunk.js`, `scripts/compactEmbeddings.js`); `GEMINI_FALLBACK_MODELS` placeholder added for the owner (owner then set it; `npm run check` passed except 3.6/3.8 Flash "high demand").
- Missing-file re-upload UI (`FileMissing.jsx`, ContentTab, DocumentDetailPage, `documentService.reupload`, `POST /:id/file`, 410 responses) and automatic storage clean-up (`services/storageManager.js`, Document `fileRemoved*` fields).
- UI: walking figures (`AuthBackground.jsx`, CSS), page frame added then removed, dark-mode recolour (CSS tokens + dark-only rules in Dashboard/Profile/Modal), "Reach out to us" (ContactModal, supportService, supportController/Route, ContactMessage model, mailer, contactLimiter, SMTP settings), walkers hidden on phones.
- Hosting research; production fixes: errorHandler (AppError messages kept), `CLIENT_IP_HEADER` rate-limit keys (security.js, env.js), Resend option in mailer + check, root `setup --include=dev`, `engines`, `render.yaml`, `DEPLOYING.md`, `.gitignore` (`Claude outputs/`), README/`.env.example` updates, frontend lockfile cross-spawn bump.

**14 Dec — launch features**
- Forgot password: `models/passwordReset.js`, `controllers/passwordController.js`, routes, `resetLimiter`, `APP_URL`, Brevo support in mailer + check, pages `ForgotPasswordPage`, `ResetPasswordPage`, `components/auth/AuthShell.jsx`, "Forgot password?" link, authService methods.
- Mobile walkers strip (`AuthWalkersStrip`, CSS `.walkers-strip`, AuthPage padding).
- Terms & Conditions (`components/profile/TermsModal.jsx`, profile card).
- Docs: DEPLOYING.md rewritten for Brevo, Atlas IP allowlist flow, key lock-down table, UptimeRobot explanation; README security notes; `render.yaml` `BREVO_API_KEY`.
- AI credits: `utils/ai/usageContext.js`, `models/aiCall.js`, `services/aiUsage.js`, `controllers/aiUsageController.js`, `routes/adminRoute.js`, edits to gemini.js (hooks, `aiOutForToday`), embeddings.js, aiRoute.js, documentRoute.js, documentController.js, documentProcessor.js (fair turns), server.js, env.js; frontend `AiUsageContext`, `AiCreditsNotice`, `AiUsagePage`, api.js events, AppLayout provider, App route, disabled buttons in Chat/AIActions/Flashcards tabs and Quiz/Upload modals, profile notice + admin link; README "AI credits" section, DEPLOYING step 8, `.env.example`, `render.yaml` `ADMIN_EMAILS`; `ADMIN_EMAILS` placeholder appended to the owner's `.env`.
- Project zip for the move to another laptop + this Knowledge Book; session notes copied to `docs/project-notes/`.
- DEPLOYING.md reworked to reuse the existing R2 bucket and Atlas cluster/database, with a MongoDB hardening section (strong password, readWrite-only role, IP list, two-factor, exports).
- Light-mode tints for the dashboard Documents/Flashcards/Quizzes cards (`frontend/src/index.css` new block after the dark-mode accents; comment in `DashboardPage.jsx`).
- PDF preview for .docx/.pptx via LibreOffice (`backend/services/documentProcessor.js` only; see decision 29). Verified with a temporary mocked test (6 cases pass); not tested with real LibreOffice.

**21 Dec — photos, viewers, PowerPoint originals, quiz difficulty** (owner's four requests)
- Photo upload: `backend/utils/fileTypes.js` (`image` type, magic bytes, `mimeForFile`), `models/document.js` (enum), `config/multer.js` (message), `controllers/documentController.js` (MIME on upload/re-upload, inline serving, preview kind `image`), `services/documentProcessor.js` (image extraction + vision step, reuse), `utils/ai/vision.js` (`analyzeImage`); frontend `utils/constants.js`, `UploadModal.jsx`, `FileMissing.jsx`, new `components/documents/viewers/ImageViewer.jsx`.
- Mobile PDF viewer: new `viewers/PdfViewer.jsx`, `ContentTab.jsx`, `frontend/vite.config.js` (pdf.js assets), `pdfjs-dist` dependency.
- PowerPoint originals: `utils/extractors/libreoffice.js` (private profile, one at a time, output check), `documentProcessor.js` (`ensurePdfPreview`, shared with processing), `documentController.js` (on-demand conversion, kind `pptx` instead of `slides`), new `viewers/PptxViewer.jsx`, `pptx-preview` dependency; the app-drawn slide list was removed from `ContentTab.jsx`.
- Quiz difficulty: `CreateQuizModal.jsx`, frontend `services/aiService.js`, `routes/aiRoute.js` (validation), `controllers/aiController.js`, `services/aiService.js` (prompt + schema).
- README: photo feature line and the LibreOffice paragraph.
- Word files in their original style: new `viewers/DocxViewer.jsx`; `ContentTab.jsx` (kind `docx`, mammoth view and in-app "open in new tab" page removed); `documentController.js` (kind `docx` instead of `html`); `vite.config.js` (vendor plugin handles both libraries); `PptxViewer.jsx` (vendor file name constant); `docx-preview` dependency; README LibreOffice paragraph. Tested: backend tests with/without LibreOffice (9/9, 7/7 + 2 skipped), a styled 2-page .docx (title font/colour, coloured runs, bullet + numbered lists, shaded table, picture, header/footer, A4) on phone and desktop in light/dark — compared with LibreOffice's PDF of the same file; zoom/scroll on phone; the other viewers re-checked; build at 384 and 320 MB.
- First deploy failed ("JavaScript heap out of memory" during `vite build`): pptx-preview moved out of the main bundle (`frontend/vite.config.js` plugin, `PptxViewer.jsx`, `esbuild` devDependency). Verified by running Render's exact build (`npm run setup && npm run build`, `NODE_ENV=production`, 384 MB heap) on a clean copy, plus the PowerPoint viewer in dev and production builds.
- Backups of the changed files were kept outside the project on the session's machine.

Backups of every file changed in the 13–14 Dec rounds were kept outside the project on the session's machine (not part of the project).

---

## 12. Testing: what was verified and how

All tests ran in scratch copies (never in the owner's folder), with fakes: a mock S3 server for R2, a fetch override for Gemini, in-memory stand-ins for MongoDB models, and an `smtp-server` mail sink. These test scripts were not added to the project.

- Storage helpers; full upload → processing → preview → Range/416 → delete; DB failure rolls back the R2 object; invalid files never reach R2; staging always cleaned.
- Vectors: max similarity error ~0.002; 12.2 KB → 3.1 KB per chunk.
- Reuse, model fallback (multi- and single-model), login cache (11 requests → 2 reads; all invalidations immediate), migrations, storage clean-up and re-upload.
- Contact form: validation, Reply-To, header injection blocked, HTML escaped, SMTP failure 502, 6th message/hour 429, unconfigured 503.
- Production build: install with `NODE_ENV=production` (old command failed the Vite build; new passes), build, start with stubbed DB: health 200, SPA + deep links, 404/401 JSON, cross-site POST 403, security headers.
- Password reset: 10 cases (generic reply, Host header ignored, hash only, 1/min, check endpoint, weak password, success + all sessions revoked, single use, expiry, email failure logged only, 503 unconfigured, 6th request/15 min refused).
- AI credits: 8 scenarios (quiet over-allowance allowed, busy refusals before any Gemini call, reserve pauses big jobs incl. uploads before reading the file, saved summary free, failed calls free, admin report + 403, day-over refusal without Gemini calls, kill switch, fair queue order).
- Frontend: ESLint clean, Vite build, Playwright screenshots (light theme pixel-identical after dark recolour; dark mode pixel-identical after the light stat-card tints; walkers on desktop/phone; auth pages; terms; credits states; admin page desktop/phone).
- **21 Dec round** (scratch copy; real LibreOffice 26.8, headless Chrome with the app's CSP): 9 backend tests with mocked storage/models/Gemini, run with and without LibreOffice — photo types/signatures/MIME (incl. a renamed JPEG and SVG/PDF rejected), photo upload → processing → ready → `image` preview, unreadable photo and AI-limit errors, inline photo serving, on-demand conversion of old .pptx/.docx (one conversion for parallel requests, none on the next view), broken .pptx falls back to `pptx` and isn't retried, new .pptx gets its preview while processing, quiz prompt/schema/labels for Mix / one / two levels, route validation. LibreOffice: two/three conversions at once and with another LibreOffice running — all succeed (the old code failed the second one). UI (Playwright, phone 390×844 touch and desktop 1280×900, light and dark): pdf.js viewer (12-page PDF, zoom, page counter, scanned JPEG 2000 PDF with no CSP warnings), converted PPTX PDF, browser-drawn PPTX, photo viewer + full screen + Esc, desktop iframe unchanged, quiz difficulty chips (toggle rules and the request body), upload modal accepting a photo. ESLint clean, Vite build passes.
- **Not tested against the real services:** R2, Atlas, Gemini, Gmail/Brevo, Render, LibreOffice. First real deploy = first real test; follow DEPLOYING.md step 6.

---

## 13. Known limitations, risks and open items

- **Local and live share one database and bucket.** Testing locally changes real data; avoid running the local server for long while the live site is busy.
- **Single instance only.** Processing queue, login cache, chunk cache, rate limiters, credit counters and the R2 local-copy cache live in memory. Before running 2+ instances: database-claimed processing jobs, a shared rate-limit store (e.g. Redis), credit counters read from the DB, shorter caches.
- **Free-tier reality:** Render sleeps (UptimeRobot mitigates), 0.1 CPU makes big PDFs slow, Gemini daily pool ~1,040 requests for the whole app, Atlas 512 MB, no backups on M0.
- **Gemini free-tier data use and audience rules** (EEA/CH/UK, under-18s). Consider a paid key before a wider launch.
- **No self-service account deletion** (Terms promise deletion on request).
- **No email verification at sign-up** (deliberately skipped for friction); sign-ups per IP aren't limited yet (could stop allowance farming with multiple accounts).
- **Brevo deliverability** without your own domain (spam risk); buying a domain and authenticating it is the fix.
- **"Keep chat working when the search quota runs out"** not built: remember embedding exhaustion and go keyword-only immediately.
- When a credit refusal happens on a chat's first (search) call, the server logs a harmless "query embedding failed" warning before the 429.
- Document list cards don't show a "re-upload needed" badge.
- **Render has no LibreOffice**, so on the live site PowerPoint and Word files are drawn in the browser by pptx-preview and docx-preview (close to the original, but SmartArt, text boxes, animations or unusual fonts may differ). For pixel-perfect PDFs there: deploy with a Docker image that includes LibreOffice (watch the 512 MB memory limit), or a paid conversion service.
- pptx-preview is closed source (free to use); if it ever breaks, the PowerPoint viewer shows a "Download" panel.
- `npm audit` in `frontend/` reports 3 moderate issues, all from pptx-preview's own dependencies: echarts < 6.1 (only draws charts found inside the user's own .pptx) and uuid < 11.1.1 (the issue needs a caller-supplied buffer, which pptx-preview doesn't pass). Not forced to newer major versions because pptx-preview may not work with them.
- The frontend build needs ~300–320 MB of heap; if more large libraries are added, watch the 384 MB build limit.
- Photos aren't checked for blur/darkness before upload; Gemini decides what it can read.
- No automated test suite in the repo; no git history before the move.
- Terms & Conditions not reviewed by a lawyer.
- The README mentions `gemini-4-hydrogen` as a higher-quality option (pre-existing text, unverified).

---

## 14. Working agreements with the owner

- Don't change the codebase unless explicitly asked; when changing, change only what's needed and don't touch existing logic.
- Investigation requests ("just report") get a report, not code changes.
- Never read or print secret values from `backend/.env`; never ask for keys in chat; leave `<placeholders>` for the owner to fill.
- The light theme stays as it is unless the owner asks for a change (14 Dec: the dashboard stat cards got pale colour tints on request).
- Test changes in a scratch copy first, apply to the real folder only when tests pass, keep backups.

---

## 15. Glossary

- **Pool:** the app's total daily Gemini text requests (sum of `AI_MODEL_DAILY_LIMITS`).
- **Credit:** one successful request to a text model on behalf of a user.
- **Allowance:** credits per user per day.
- **Quiet / busy / reserve / day over:** pool zones that decide who may use AI (§4.6).
- **Big job:** upload, reprocess, flashcards, quiz, summary.
- **Pacific day:** calendar day in Los Angeles time; Gemini quotas and credits reset at its midnight.
- **RPM / TPM / RPD:** requests per minute / tokens per minute / requests per day (Gemini limits).
- **Embedding:** a vector (768 numbers) representing a text's meaning, used for semantic search; stored as int8.
- **RAG:** retrieval-augmented generation — find relevant passages, then answer only from them.
- **Local copy:** a temporary on-disk copy of an R2 object used for processing/previews.
- **Blueprint:** Render's `render.yaml` describing the service.
- **AppError:** the app's own error type whose message is safe to show users.
