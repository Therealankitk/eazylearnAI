> Session snapshot (13–14 Dec 2026). For the complete, current picture read `THE-KNOWLEDGE-BOOK.md` in the project root.

# Hosting & production readiness (Dec 2026)

Full step-by-step guide lives in the repo: `DEPLOYING.md` (plus `render.yaml` Blueprint).

## Chosen setup (all free)
- App: Render free web service (512 MB, 0.1 CPU, 750 h/month, sleeps after 15 min idle, ~1 min wake). One Node server serves API + built frontend (same origin).
- DB: MongoDB Atlas M0, separate production database (e.g. `eazylearn-prod`). Network Access: temporary 0.0.0.0/0 for the first deploy only, then Render's outbound ranges (service → Connect → Outbound; shared by all Render services in the region, so the strong password still matters). DB user with readWrite on the prod database only.
- Files: Cloudflare R2, separate prod bucket (`eazylearnai-prod`) + bucket-scoped Object R/W token (add client-IP filtering if offered). 10 GB free is per account: suggested STORAGE_LIMIT_GB=8 prod / 2 local.
- Email (password reset + contact form): **Brevo** HTTPS API (`BREVO_API_KEY`), 300/day free, no domain needed; sender = CONTACT_TO (dixieonkit@gmail.com) verified in Brevo (Brevo rewrites free-mail senders to its own domain; some first emails may go to spam). Add Render's outbound ranges in Brevo → Security → Authorized IPs (Brevo blocks unknown IPs after 30 days). Resend kept as an option but without a verified domain it only delivers to the account owner, so it can't send reset emails. Render free blocks SMTP 25/465/587; local dev can keep Gmail SMTP. Mail provider priority: Brevo > Resend > SMTP.
- Keep-awake: optional UptimeRobot 5-min monitor on /api/health (~744 of 750 h; personal/non-commercial use only on its free plan). Nothing added to the app code.
- Gemini key: restrict to Generative Language API; optional IP restriction to Render ranges with a separate local key.

Why not Vercel: serverless functions (4.5 MB request bodies by default vs 25 MB uploads, max duration limits, no background processing queue or in-memory caches after a response, Hobby plan non-commercial). Would only fit the frontend, and the backend would still need a host.
Alternatives rejected: Koyeb (card hold, Frankfurt/Washington only, acquired by Mistral), Fly.io (no free allowance), Railway (trial), Oracle Always Free (halved to 2 OCPU/12 GB, idle reclamation, capacity issues), Cloud Run (card; scale-to-zero bad for background queue).

## Production fixes made (tested in scratch first)
- errorHandler: in production hide only unexpected errors; AppError messages are shown as written.
- Rate limits keyed by real visitor IP via `CLIENT_IP_HEADER` (Render: `cf-connecting-ip`). Without it req.ip on Render is a Cloudflare address, so many users would share one auth/API limit.
- Mailer: `BREVO_API_KEY` / `RESEND_API_KEY` (+ optional `MAIL_FROM`) over HTTPS; SMTP unchanged when unset. `npm run check` verifies the key (and, for Brevo, that the sender is verified) without sending.
- Root `setup`: frontend install uses `--include=dev`; root `engines.node = 22.x`. Frontend lockfile cross-spawn bump (audit clean).
- `render.yaml`: free plan, build `npm run setup && npm run build`, start `npm start`, health `/api/health`, NODE_OPTIONS=--max-old-space-size=384, secrets sync:false (incl. BREVO_API_KEY, ADMIN_EMAILS).
- `.gitignore`: added `Claude outputs/`.

## Features added 14 Dec 2026
- **Forgot password**: `/forgot-password` + `/reset-password?token=` pages; API `POST /api/auth/forgot-password`, `/reset-password/check`, `/reset-password`. New `PasswordReset` collection (SHA-256 token hash, 30-min TTL, single use, only newest link valid). Same reply whether or not the email exists (email sent without awaiting), max 1 email/account/minute, `resetLimiter` 5 req/15 min per visitor, links built from `APP_URL` (default first CLIENT_URL), reset revokes all sessions + login cache. Tested (10 cases).
- **Mobile walkers**: `AuthWalkersStrip` (in AuthBackground.jsx) renders a ~58–78 px parade in normal page flow below the card on <768 px (thicker strokes via `.walkers-strip`); desktop parade unchanged. Used by AuthPage and new `AuthShell` (forgot/reset pages). AuthPage main bottom padding is `pb-6 md:pb-[16vh]`.
- **Terms & Conditions**: `components/profile/TermsModal.jsx` (edit text in SECTIONS), opened from a small card on the profile page. States 18+ (Gemini terms), Gemini free-tier data use, storage clean-up, no ads/tracking, contact dixieonkit@gmail.com. Not lawyer-reviewed.
- **AI credits, fair upload turns and the admin usage page** were added later the same day: see `ai-limits-and-scaling-plan.md` and the Knowledge Book §4.6.

## Launch caveats noted to the user
- Gemini free tier: Google may use prompts/content to improve products (human review possible); EEA/CH/UK users require paid tier; apps likely used by under-18s not allowed.
- Atlas M0 512 MB. LibreOffice absent on Render → .doc/.ppt disabled (expected).
