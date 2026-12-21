# EazyLearn AI

> **New to this project, or coming back after a long time?** Read [`THE-KNOWLEDGE-BOOK.md`](THE-KNOWLEDGE-BOOK.md): every part, setting and decision in one place. Hosting: [`DEPLOYING.md`](DEPLOYING.md).

Turn your study material into a personal AI tutor. Upload PDFs, Word documents and PowerPoints, then:

- **Chat** with a document. Answers come **only from your material**, with page/slide citations.
- **Summaries** and **Explain a concept**, grounded in the document.
- **Flashcards**: AI-generated sets with difficulty levels, a flip carousel, favourites and review progress. Up to 5 sets per document.
- **Quizzes**: multiple choice from one document or a mix of up to 5, up to 30 questions, detailed results with explanations, and retakes.
- **Folders** with colour coding that carries through to every card, flashcard set and quiz from that folder.
- **Images understood**: diagrams, charts and tables inside PDFs/PPTX/DOCX are described by Gemini vision and become searchable. Scanned PDFs are OCR'd.
- **Photos**: upload a photo of notes, a textbook page or a whiteboard (JPG, PNG, WEBP). Gemini vision reads its text and diagrams; the photo opens in a zoomable viewer.
- Dashboard with stats, study streak, weekly activity and a clickable recent-activity feed.
- Light (cream) and dark (deep navy) themes.

| Layer | Tech |
| --- | --- |
| Frontend | React 19, Vite 7, Tailwind CSS 4, React Router 7 |
| Backend | Node.js 20+, Express 5, Mongoose 9 |
| Database | MongoDB (Atlas recommended) for all data and file metadata |
| File storage | Cloudflare R2 (private bucket, S3-compatible) for uploaded documents |
| AI | Google Gemini (`gemini-3.5-flash-lite` for generation, `gemini-embedding-001` for embeddings) |

---

## Quick start (local)

You need **Node.js 20 or newer**.

### 1. Create the database (MongoDB Atlas, about 5 minutes)

1. Sign in at <https://cloud.mongodb.com> and create a **Project** (e.g. "EazyLearn").
2. **Create a cluster.** The *Free* tier is fine for local testing. Pick a region close to you or your users.
3. **Database Access → Add New Database User**
   - Authentication: *Password*. Choose a username and generate a strong password (avoid `@ : / ?` or URL-encode them).
   - Role: *Read and write to any database* (or, stricter, `readWrite` on the `eazylearn` database).
4. **Network Access → Add IP Address**
   - For local testing: *Add Current IP Address*.
   - For production: add your server's static outbound IP(s) (see "Keeping the database always on" below).
5. **Connect → Drivers → Node.js** and copy the connection string. **Add the database name `eazylearn` before the `?`**:
   ```
   mongodb+srv://<user>:<password>@<cluster-host>/eazylearn?retryWrites=true&w=majority&appName=EazyLearn
   ```

### 2. Get a Gemini API key

Create one at <https://aistudio.google.com/apikey>.

### 3. Create the file storage bucket (Cloudflare R2)

1. In the Cloudflare dashboard go to **Storage & databases → R2 → Overview** and enable R2 (the free tier covers 10 GB).
2. **Create bucket**: lowercase name (e.g. `eazylearn-docs-dev`), location hint near your Atlas cluster (e.g. *Asia-Pacific*), Standard storage class. Keep it **private** (no public r2.dev URL or custom domain).
3. **Manage API tokens → Create API token**: permission *Object Read & Write*, *Apply to specific buckets only* → your bucket. Copy the Access Key ID and Secret Access Key (shown once) and your Account ID.

### 4. Fill in `backend/.env`

Required values:

```env
MONGODB_URI=mongodb+srv://...your string from step 1...
GEMINI_API_KEY=...your key from step 2...
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=...your bucket name...
```

Everything else has sensible defaults. `backend/.env.example` documents all options.

### 5. Install, verify, run

From the project root:

```bash
npm run setup   # installs root, backend and frontend dependencies
npm run check   # verifies MongoDB, Gemini credentials/models and the R2 bucket
npm run dev     # starts API (http://localhost:8000) + web app (http://localhost:5173)
```

Open **http://localhost:5173**, register an account and upload a document.

---

## Keeping the database always on (production)

| Atlas tier | Good for | Always on? |
| --- | --- | --- |
| **Free (M0)** | Development and demos | **No.** Atlas pauses it after 30 days with no connections. It has no backups and no SLA, is capped at 512 MB and about 100 ops/s, and runs on shared hardware. |
| **Flex** | Early launch / small user base | Never auto-paused. 5 GB, up to 500 ops/s, daily snapshot. Costs about $8–30/month. |
| **Dedicated M10+** | Real production | Never auto-paused (unless *you* pause it). Each cluster is a 3-node replica set with automatic failover, continuous backups with point-in-time restore, and a 99.995% uptime SLA. Starts at about $57/month. Scale up (M20/M30…) or enable auto-scaling as you grow. |

**Recommendation:** develop on Free, launch on **Flex**, and move to **M10** once you have paying or regular users. Upgrading is in-place from the Atlas UI and the connection string stays the same.

Checklist for production reliability:

1. **Replica set + retryable writes.** Every Atlas tier is a replica set, and the connection string uses `retryWrites=true`, so a primary failover is invisible to users. The app's MongoDB driver reconnects automatically, and on startup the server retries until the DB is reachable.
2. **Network access.** Allow only your server's static egress IPs. Avoid `0.0.0.0/0` in production. On hosts without static IPs, use Atlas Private Endpoints/VPC peering or a static-IP add-on.
3. **Backups.** Enable *Continuous Cloud Backup* (M10+) and test a restore once.
4. **Alerts.** In Atlas → Alerts, enable notifications for: host down, replication lag, connections > 80%, disk > 80%, and query targeting.
5. **Least-privilege user.** Give the app user `readWrite` on the `eazylearn` database only.
6. **Uptime monitoring.** Point a monitor (UptimeRobot, Better Stack, etc.) at `GET /api/health`. It returns `503` if the database connection drops.
7. **Process manager.** Run the API under something that restarts it automatically (Render/Railway/Fly do this for you; on a VPS use `pm2` or systemd).

---

## How the AI stays grounded

1. **Ingestion.** Each upload is parsed page by page (PDF), slide by slide with speaker notes (PPTX), or section by section (DOCX/TXT). It is split into ~320-word overlapping chunks that remember their page/slide.
2. **Vision.** PDFs are sent to Gemini, which describes every meaningful diagram, chart and table and OCRs scanned pages. Images embedded in PPTX/DOCX are captioned. These descriptions become searchable "visual" chunks.
3. **Embeddings.** All chunks are embedded with `gemini-embedding-001` (768-dim) and stored in MongoDB as compact int8 vectors (about 4x smaller than plain number arrays).
   Uploading a file that was already processed (same exact bytes, e.g. classmates sharing lecture slides) copies the earlier result instead of calling Gemini again.
4. **Retrieval.** Questions use hybrid search: semantic similarity blended with BM25 keyword scoring.
5. **Strict prompting.** The model is instructed to use only the retrieved excerpts, cite `[Page N]`, and reply "not covered in your material" instead of guessing. The UI flags those answers.
6. **Generation.** Summaries, flashcards and quizzes sample evenly across the *whole* document, not just the start. They use structured JSON output, and quiz answers are validated and shuffled server-side.

Change models in `backend/.env` (`GEMINI_MODEL`, `GEMINI_VISION_MODEL`). For higher-quality answers try `gemini-4-hydrogen`. Keep `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`, because it supports batching one vector per chunk.

### Backup models when a quota runs out

Each Gemini model has its own quota. List backup models (comma-separated) and the app switches to the next one automatically when a model's per-minute or daily limit is reached, then goes back once that limit resets:

```env
GEMINI_FALLBACK_MODELS=<model-id-1>,<model-id-2>
```

Pick models shown for your project in AI Studio → Rate limits; they must support images/PDFs and JSON output. `npm run check` tests each one. The embedding model has no fallback (search data from different embedding models can't be mixed).

### Compacting search data from older installs

```bash
npm run migrate:embeddings              # dry run: counts chunks still in the old format
npm run migrate:embeddings -- --apply   # converts them (safe to re-run)
```

---

## AI credits (fair daily use)

Gemini's free tier gives the whole app a fixed number of AI requests per day (per model, resetting at midnight Pacific time). With the current models that's about **1,040 requests a day**, shared by everyone: the *pool*. AI credits make sure one person can't use it all.

- **1 credit = 1 request to a text model.** A chat message or "explain" is 1; a summary, flashcard set or quiz is usually 1; an upload costs whatever processing really used (a short text PDF ≈ 1, a slide deck with many pictures ≈ 4, a long scanned PDF more). Anything that doesn't call Gemini is free: opening a saved summary, viewing flashcards and quizzes, chat history, or an identical upload that reuses earlier work. Failed requests aren't charged. Search requests (embeddings) are logged but free.
- **Allowance:** each user gets `AI_USER_DAILY_CREDITS` (50) a day.
- **Quiet / busy:** while the app has used less than `AI_QUIET_PERCENT` (50%) of the pool, anyone may keep going past their allowance. After that, users past their allowance wait for the reset; everyone else carries on.
- **Reserve:** the last `AI_RESERVE_PERCENT` (20%) of the pool is kept for chat: new uploads, summaries, flashcards and quizzes pause until the reset.
- **Gemini out for the day:** if Google reports every model's daily quota used up, AI actions are refused at once with a clear message instead of waiting on Gemini.
- **What users see:** nothing until they've used 80% of their allowance; then a small "AI credits left today" bar near the AI buttons and on the profile page. Paused buttons are disabled with a friendly note that gives the reset time in the user's own time zone. An action that has started always finishes.
- **Fair uploads:** documents are processed in turns, so one person's batch of uploads doesn't make everyone else wait.
- **Pool size:** `AI_MODEL_DAILY_LIMITS` lists each model's requests per day from Google AI Studio's rate-limit page. Models not listed (like the Gemma overflow model, which has a high request limit but only 16K tokens a minute) still cost users credits but don't count toward the pool. `AI_LIMITS_ENABLED=false` turns refusals off (usage is still recorded).

**Monitoring:** every AI request is recorded in MongoDB (collection `aicalls`, kept 60 days). Accounts listed in `ADMIN_EMAILS` get an **AI usage** link on their profile page (`/admin/usage`): today's pool and zone, each model against its daily limit, top users, credits by action, refusals, and the last 7/14/30 days. The server log also prints one line per AI action, e.g. `[ai] chat by ankit: 1 credit(s), 2 request(s)`.

## Security

- **Server-side sessions instead of JWTs.** Login creates a random 256-bit token stored in an `httpOnly`, `SameSite=Lax` cookie (and `Secure` in production). The database only stores its SHA-256 hash. Nothing readable lives in the browser, sessions can be revoked instantly ("Log out of all devices"), and changing your password signs out every other device.
- Passwords are hashed with bcrypt (cost 12). Login is constant-time for unknown accounts.
- **Forgot password:** emails a single-use link that expires after 30 minutes. Only a SHA-256 hash of the link is stored; the reply is the same whether or not the email has an account; at most one email per account per minute and 5 requests per visitor per 15 minutes; links always point at `APP_URL` (never a host taken from the request); a reset signs the account out everywhere. Uses the same email settings as the contact form.
- CSRF defence: SameSite cookies plus an Origin check on every state-changing request.
- Rate limits: auth 20 failed attempts / 15 min, AI 20 requests/min/user, API 300 requests/min (per visitor IP; behind a CDN set `CLIENT_IP_HEADER` so users don't share one limit).
- In production, unexpected server errors show a generic message (details go to the server log); the app's own messages, such as "File storage is unavailable", are shown as written.
- Logins are cached in memory for 30 seconds to save database reads; logout, "log out of all devices", password and profile changes take effect immediately.
- Uploads: extension allow-list, magic-byte verification, random storage names, a 25 MB limit, a private R2 bucket, and files are only served to their owner through the API. Nothing is publicly listed.
- Helmet security headers and CSP. Quiz answers are hidden from the client until submission.

---

## Customising the look

All colours live in one place: **`frontend/src/index.css`**, in the `THEME COLOURS` block at the top.

- `:root, [data-theme='light']` is the light (cream) theme.
- `[data-theme='dark']` is the dark (navy `#000025`) theme.

| Variable | Controls |
| --- | --- |
| `--bg` | Page background |
| `--surface`, `--surface-2`, `--surface-3` | Cards and nested panels, lightest to darkest |
| `--ink`, `--muted`, `--subtle` | Main, secondary and faint text |
| `--primary` / `--primary-hover` / `--on-primary` | Buttons, active tabs and highlights, plus the text drawn on them |
| `--accent` | Secondary highlight (citations, chart accents, the "AI" in the logo in light mode) |
| `--dock`, `--dock-ink`, `--dock-active`, `--dock-active-ink` | Navigation bar colours |
| `--tone-mustard`, `--tone-lavender`, `--tone-lime`, `--tone-coral` (dark theme only) | Matte accent colours used sparingly in dark mode (dashboard stat cards, profile banner, a few icons) |
| `--glass-*` | The translucent login card |
| `--walker-line`, `--walker-fill` | The walking figures on the login page (default: `--primary` lines on `--bg`) |

Fonts are set in the same file (`--font-sans` for body text, `--font-display` for headings and the logo) and loaded in `frontend/index.html`. Change a value, save, and the dev server updates instantly.

---

## Deploying

**Step-by-step free hosting (Render + Atlas + R2 + Resend): see [DEPLOYING.md](DEPLOYING.md).** The repository includes a `render.yaml` Blueprint with the build, start and health-check settings.

The simplest setup is **one Node server** that serves both the API and the built frontend (same origin, so cookies just work):

```bash
npm run setup
npm run build            # builds frontend/dist
NODE_ENV=production npm start
```

Production environment variables (in addition to the required ones):

```env
NODE_ENV=production
CLIENT_URL=https://your-domain.com
TRUST_PROXY=true           # behind Render/Railway/Nginx/Cloudflare
CLIENT_IP_HEADER=cf-connecting-ip   # Render: rate limits use the visitor's real IP, not Cloudflare's
```

`npm run setup` installs the frontend's build tools even when `NODE_ENV=production` is already set, so hosts that set it during the build still work.

> **Uploaded files** are stored in the private R2 bucket, not on the server, so no persistent disk is needed. The server only keeps short-lived copies in the OS temp folder while processing or previewing. The live site uses the same bucket, token and database as local development (the owner's choice), so local and live share the same data; see `DEPLOYING.md` steps 2–3.

### "Reach out to us" emails

The profile page has a contact form. Messages are saved in MongoDB and emailed to `CONTACT_TO` (default `dixieonkit@gmail.com`) with the sender's name, reply-to email, account username and account email. Replying to the email answers the user directly. To send them, the server signs in to a mail account:

1. Use a Gmail account for sending (it can be the same `dixieonkit@gmail.com`). Turn on **2-Step Verification** in Google Account → Security.
2. Open **App passwords** (search "App passwords" in your Google Account), create one named "EazyLearn", and copy the 16-character code.
3. In `backend/.env` set `SMTP_USER=<that gmail address>` and `SMTP_PASS=<the 16-character code>`, restart, and run `npm run check`.

Gmail allows roughly 500 emails a day; each user can send 5 messages an hour. Changing the Google account password revokes the app password (create a new one). For another provider set `SMTP_HOST` / `SMTP_PORT`.

**Hosts that block SMTP** (Render's free plan blocks ports 25/465/587): set `BREVO_API_KEY` (recommended: it can email any user, which password reset needs, without owning a domain; add `CONTACT_TO` or `MAIL_FROM` as a verified sender in Brevo), or `RESEND_API_KEY` and the server sends through Resend's HTTPS API. Sign up to Resend with the `CONTACT_TO` address: until you verify a domain, Resend's shared sender only delivers to that address. After verifying a domain you can set `MAIL_FROM`. When `RESEND_API_KEY` is set, the SMTP settings are ignored.

### Staying inside the free storage

R2's free tier includes 10 GB per Cloudflare account (shared by all its buckets). Before each upload the app checks how much is stored; above 90% it removes the files of the least recently opened documents until usage is below 80%. Only the file goes: the document, its chat, flashcards and quizzes stay, and its Content tab asks the user to re-upload the file (the original file only — same type and contents). Documents opened in the last 7 days are never touched; if nothing can be freed, uploads are paused with a clear message. Tune it with `STORAGE_LIMIT_GB`, `STORAGE_CLEANUP_AT_PERCENT`, `STORAGE_CLEANUP_TO_PERCENT` and `STORAGE_KEEP_RECENT_DAYS` (lower `STORAGE_LIMIT_GB` if dev and production buckets share one account).

### Moving files from an older local install

Earlier versions kept uploads in `backend/uploads/documents/`. To copy them to R2:

```bash
npm run migrate:r2              # dry run: lists what would be copied and any missing files
npm run migrate:r2 -- --apply   # copies them (files already in R2 are skipped)
```

Local files are never deleted; remove `backend/uploads/` yourself once everything previews correctly.

If you host the frontend on a different domain from the API, set `VITE_API_URL=https://api.your-domain.com` when building the frontend. On the API, set `COOKIE_SAMESITE=none` (HTTPS required) and list the frontend origin in `CLIENT_URL`.

### Optional: legacy `.doc` / `.ppt`

Modern `.docx`/`.pptx` work out of the box. To accept old `.doc`/`.ppt` files (and show Word/PowerPoint files as pixel-perfect PDFs), install LibreOffice on the server (`brew install --cask libreoffice`, or `apt install libreoffice`) and restart the server. It is detected automatically. Without it, PowerPoint and Word files are drawn from the original file in the browser (their own layout, fonts and colours).

---

## Project structure

```
backend/
  config/        env, db connection, upload config
  controllers/   auth, documents, folders, ai, flashcards, quizzes, progress
  middleware/    session auth, security (origin guard, rate limits), errors
  models/        User, Session, Folder, Document, Chunk, Flashcard, Quiz, ChatHistory, Activity
  services/      documentProcessor (ingestion queue), aiService (grounded prompts)
  utils/         extractors (pdf/docx/pptx/txt), ai (gemini, embeddings, vision), retrieval, chunker, storage (R2)
  scripts/       checkSetup.js (npm run check), migrateUploadsToR2.js (npm run migrate:r2)
frontend/src/
  components/    layout (dock, app shell), common UI, documents, flashcards, quizzes
  pages/         auth, dashboard, documents, flashcards, quizzes, profile
  services/      API clients
  context/       auth + theme
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `MONGODB_URI is not set` | Fill `backend/.env` (the placeholder value is ignored). |
| `bad auth` / `Authentication failed` | Wrong DB username/password, or special characters not URL-encoded. |
| `querySrv ENOTFOUND` / timeouts | Your IP isn't in Atlas Network Access, or the cluster host is wrong. |
| "Gemini API key was rejected" | Check `GEMINI_API_KEY`. Run `npm run check`. |
| "AI usage limit was reached" | You hit Gemini's per-minute/day quota. Wait, or enable billing in AI Studio. |
| A document shows **Failed** | Open its menu → *Try again*. Password-protected PDFs must be unlocked first. |
| "File storage is not configured" | Fill the four `R2_*` values in `backend/.env` and restart. Run `npm run check`. |
| R2 check fails with `AccessDenied` / `InvalidAccessKeyId` | Wrong key pair, or the token lacks *Object Read & Write* on this bucket. |
| R2 check fails with `NoSuchBucket` | `R2_BUCKET` must match the bucket name exactly; check `R2_ACCOUNT_ID`. |
| Preview says "The original file is missing from storage" | The file isn't in the bucket. Re-upload it, or restore it with `npm run migrate:r2`. |
