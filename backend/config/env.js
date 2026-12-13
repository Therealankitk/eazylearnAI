import dotenv from 'dotenv';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env'), quiet: true });

const int = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const bool = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

// "model:limit,model:limit" -> [{ model, limit }]
const modelLimits = (value) =>
  String(value || '')
    .split(',')
    .map((pair) => pair.trim().split(':'))
    .map(([model, limit]) => ({ model: (model || '').trim(), limit: parseInt(limit, 10) }))
    .filter((m) => m.model && Number.isFinite(m.limit) && m.limit > 0);

const isPlaceholder = (value) => !value || /^<.*>$/.test(value.trim()) || value.includes('YOUR_');

const nodeEnv = process.env.NODE_ENV || 'development';

const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: int(process.env.PORT, 8000),
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((u) => u.trim().replace(/\/$/, ''))
    .filter(Boolean),
  // Public address of the site, used in emailed links (password reset). Defaults to the first CLIENT_URL.
  appUrl: (isPlaceholder(process.env.APP_URL) ? process.env.CLIENT_URL || 'http://localhost:5173' : process.env.APP_URL)
    .split(',')[0]
    .trim()
    .replace(/\/$/, ''),
  mongoUri: isPlaceholder(process.env.MONGODB_URI) ? '' : process.env.MONGODB_URI.trim(),
  geminiApiKey: isPlaceholder(process.env.GEMINI_API_KEY) ? '' : process.env.GEMINI_API_KEY.trim(),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiVisionModel: process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  // Other models to switch to when a model's free quota is used up (each model has its own quota).
  geminiFallbackModels: (process.env.GEMINI_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter((m) => m && !isPlaceholder(m)),
  embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  embeddingDimensions: int(process.env.EMBEDDING_DIMENSIONS, 768),
  enableVision: bool(process.env.ENABLE_VISION, true),
  maxFileSizeMb: int(process.env.MAX_FILE_SIZE_MB, 25),
  sessionTtlDays: int(process.env.SESSION_TTL_DAYS, 7),
  cookieSecure: bool(process.env.COOKIE_SECURE, nodeEnv === 'production'),
  // Use 'none' only when the frontend is hosted on a different domain than the API (requires HTTPS).
  cookieSameSite: ['lax', 'strict', 'none'].includes((process.env.COOKIE_SAMESITE || '').toLowerCase())
    ? process.env.COOKIE_SAMESITE.toLowerCase()
    : 'lax',
  trustProxy: bool(process.env.TRUST_PROXY, nodeEnv === 'production'),
  // Header carrying the visitor's real IP, set by the CDN in front of the host (Render: cf-connecting-ip).
  // Rate limits use it so users behind the same proxy don't share one limit. Leave empty when self-hosting.
  clientIpHeader: (process.env.CLIENT_IP_HEADER || '').trim().toLowerCase(),
  maxFlashcardSetsPerDocument: int(process.env.MAX_FLASHCARD_SETS_PER_DOCUMENT, 5),
  // AI credits: fair daily use of the shared Gemini quota (see services/aiUsage.js).
  aiLimitsEnabled: bool(process.env.AI_LIMITS_ENABLED, true),
  aiUserDailyCredits: int(process.env.AI_USER_DAILY_CREDITS, 50),
  aiQuietPercent: Math.min(int(process.env.AI_QUIET_PERCENT, 50), 100),
  aiReservePercent: Math.min(int(process.env.AI_RESERVE_PERCENT, 20), 100),
  // Requests per day of each model, from Google AI Studio's rate-limit page. Their sum is the daily pool.
  // Models not listed here (e.g. a Gemma overflow model) still cost users credits but aren't part of the pool.
  aiModelLimits: modelLimits(
    process.env.AI_MODEL_DAILY_LIMITS || 'gemini-3.5-flash-lite:500,gemini-3.1-flash-lite:500,gemini-3.8-flash:20,gemini-3.6-flash:20'
  ),
  // Accounts (by email) that can open the AI usage page.
  adminEmails: (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e && !isPlaceholder(e)),
  maxQuizQuestions: int(process.env.MAX_QUIZ_QUESTIONS, 30),
  maxDocumentsPerQuiz: int(process.env.MAX_DOCUMENTS_PER_QUIZ, 5),
  // Legacy local upload folder (only read by the R2 migration script now).
  uploadDir: path.join(__dirname, '../uploads/documents'),
  // Uploaded files live in Cloudflare R2; the server only keeps short-lived temp copies.
  r2AccountId: isPlaceholder(process.env.R2_ACCOUNT_ID) ? '' : process.env.R2_ACCOUNT_ID.trim(),
  r2AccessKeyId: isPlaceholder(process.env.R2_ACCESS_KEY_ID) ? '' : process.env.R2_ACCESS_KEY_ID.trim(),
  r2SecretAccessKey: isPlaceholder(process.env.R2_SECRET_ACCESS_KEY) ? '' : process.env.R2_SECRET_ACCESS_KEY.trim(),
  r2Bucket: isPlaceholder(process.env.R2_BUCKET) ? '' : process.env.R2_BUCKET.trim(),
  tempDir: path.join(os.tmpdir(), 'eazylearn'),
  // Keeps uploads within the R2 free tier: when stored files pass STORAGE_CLEANUP_AT_PERCENT of
  // STORAGE_LIMIT_GB, files of the least recently opened documents are removed (their study data stays)
  // until usage is back under STORAGE_CLEANUP_TO_PERCENT. Documents opened recently are never touched.
  storageLimitBytes: Math.round((Number(process.env.STORAGE_LIMIT_GB) > 0 ? Number(process.env.STORAGE_LIMIT_GB) : 10) * 1024 ** 3),
  storageCleanupAt: Math.min(int(process.env.STORAGE_CLEANUP_AT_PERCENT, 90), 100) / 100,
  storageCleanupTo: Math.min(int(process.env.STORAGE_CLEANUP_TO_PERCENT, 80), 100) / 100,
  storageKeepRecentDays: int(process.env.STORAGE_KEEP_RECENT_DAYS, 7),
  // "Reach out to us" form on the profile page: messages are emailed through this SMTP account.
  // Hosts that block SMTP (e.g. Render free): set RESEND_API_KEY to send over HTTPS through Resend instead.
  resendApiKey: isPlaceholder(process.env.RESEND_API_KEY) ? '' : process.env.RESEND_API_KEY.trim(),
  // Brevo's HTTPS API can email any address (needed for password reset) without owning a domain.
  brevoApiKey: isPlaceholder(process.env.BREVO_API_KEY) ? '' : process.env.BREVO_API_KEY.trim(),
  mailFrom: isPlaceholder(process.env.MAIL_FROM) ? '' : process.env.MAIL_FROM.trim(),
  smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
  smtpPort: int(process.env.SMTP_PORT, 465),
  smtpUser: isPlaceholder(process.env.SMTP_USER) ? '' : process.env.SMTP_USER.trim(),
  smtpPass: isPlaceholder(process.env.SMTP_PASS) ? '' : process.env.SMTP_PASS.replace(/\s+/g, ''),
  contactTo: isPlaceholder(process.env.CONTACT_TO) ? 'dixieonkit@gmail.com' : process.env.CONTACT_TO.trim(),
};

export default env;
