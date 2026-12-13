> Session snapshot (13–14 Dec 2026). For the complete, current picture read `THE-KNOWLEDGE-BOOK.md` in the project root.

# AI limits, database load and scaling — plan and status (updated 14 Dec 2026)

Constraint from the owner: change only what's needed, don't alter existing logic.

## Status
- DONE 13 Dec: model fallback (1), identical-upload reuse (2), login cache (4), compact int8 search data (5).
- DONE 14 Dec: AI credits / per-user daily allowance with quiet-busy-reserve zones, fair upload queue, usage log + admin usage page (3). Enforced from day one (owner chose no watch-only week). Tested with mocked Gemini/DB (8 scenarios) + all earlier suites; not yet run against real services.
- Owner still has to: set `ADMIN_EMAILS` (placeholder in backend/.env; also on Render), run `npm run check`, `npm run migrate:embeddings` if not done.
- NOT DONE (may do later): "keep chat working when search quota runs out" (6), Groq overflow provider, BYOK, registration limit per IP.

## Gemini free limits seen by the owner (AI Studio, 14 Dec 2026)
- gemini-3.5-flash-lite: 15 RPM, 250K TPM, 500 RPD (main model)
- gemini-3.1-flash-lite: 15 RPM, 250K TPM, 500 RPD
- gemini-3.8-flash / gemini-3.6-flash: 5 RPM, 250K TPM, 20 RPD each (often "high demand")
- gemma-4-31b-it: 30 RPM, 16K TPM, 14.4K RPD (last fallback; TPM makes it a slow overflow lane, so not counted in the pool)
- `.env`: GEMINI_MODEL=gemini-3.5-flash-lite, GEMINI_FALLBACK_MODELS=gemini-3.1-flash-lite,gemini-3.8-flash,gemini-3.6-flash,gemma-4-31b-it. Embedding gemini-embedding-001 limit not captured.
- Daily pool = 500+500+20+20 = **1,040** text requests/day.

## 3. AI credits — DONE (14 Dec)
- 1 credit = 1 successful request to a text model (any model, incl. Gemma). Embeddings logged, not charged. Failed requests not charged. Anything without a Gemini call is free (cached summary, identical-upload reuse, viewing).
- Settings (env): `AI_LIMITS_ENABLED` (true), `AI_USER_DAILY_CREDITS` (50 ≈ 5% of pool), `AI_QUIET_PERCENT` (50), `AI_RESERVE_PERCENT` (20), `AI_MODEL_DAILY_LIMITS` (model:RPD list; sum = pool; unlisted models not in pool), `ADMIN_EMAILS`.
- Rules (`services/aiUsage.js`): Gemini reports all models out for the day → `day-over` (everything refused); credits ≥ allowance AND pool ≥ quiet line → `allowance` (refused); pool ≥ reserve line → `reserve` (big jobs refused: upload, reprocess, flashcards, quiz, summary; chat/explain allowed). Day = Pacific date (Gemini reset).
- Mechanism: `utils/ai/usageContext.js` (AsyncLocalStorage). `gemini.js` generateText/generateJSON and `embeddings.js` call `beforeAiCall` (check only at the first call of an action; refusal remembered for later calls) and `afterAiCall` (record). AI routes wrapped by `aiAction(action)` via a path map in `aiRoute.js`; uploads/reprocess use `aiGate` before multer; processing jobs run with `approved: true` under the uploader's userId. `gemini.js` exports `aiOutForToday()` (daily-quota pauses tracked per model).
- Storage: `models/aiCall.js` → collection `aicalls` {day, userId, action, documentId, kind gen|embed|blocked, model, pool, reason}, TTL 60 days. Today's pool count and per-user credits cached in memory, loaded with countDocuments after restart/new day.
- API: `GET /api/ai/usage` (user: credits, allowance, remaining, canChat, canCreate, reason, showMeter from 80%, resetsAt, isAdmin; no pool numbers). `GET /api/admin/ai-usage?days=7|14|30` (ADMIN_EMAILS only): pool/zone, per-model vs limit, by action, refusals by reason, top 10 users, history.
- Frontend: `context/AiUsageContext.jsx` (provider in AppLayout; refresh after AI POSTs via api.js event, on focus, every 2 min, at reset), `components/ai/AiCreditsNotice.jsx` (hidden until 80%; 4 messages; local reset time), buttons disabled (chat send + suggestions, explain, summary if not cached, regenerate, flashcards, quiz modal, upload modal), profile notice + "AI usage (admin)" link, `pages/admin/AiUsagePage.jsx` at `/admin/usage`. Refusals are 429 with details.code AI_ALLOWANCE | AI_RESERVE | AI_DAY_OVER and relative reset time in the message.
- Fair upload queue (`documentProcessor.js`): per-user queues; next slot goes to the waiting user with the fewest documents processing (ties: longest waiting). Test: Rahul 5 files + Priya 1 → A1 A2 B1 A3 A4 A5. `enqueueDocument(id, { userId, action })`.
- Monitoring: admin page; Atlas `aicalls`; Render logs line `[ai] <action> by <user>: N credit(s), M request(s)`.
- Known minor: when a refusal happens on a chat's first (search) call, retrieval logs a "query embedding failed" warning before the 429.

## Decided against
- Rotating several Gemini API keys from different Google projects/accounts to combine free quotas: limits are per project, and Google APIs Terms §2(d) forbids circumventing documented limits. Bring-your-own-key is the compliant alternative.
- Watch-only week before enforcing: app not launched yet, quiet-day extra protects early users, settings adjustable on Render.

## Free AI providers checked (13 Dec 2026)
- Gemini free: per-project, per-model limits; production use of free API clients allowed; only option with native PDF input. Free-tier prompts may be used by Google.
- Groq free: ~30 RPM / 1,000 RPD / 200K tokens/day; reported cut to 10 RPM / 100 RPD per model from 14 Dec 2026. Text only.
- Cerebras: trial credit only. OpenRouter `:free`: 20 RPM, 50 req/day. Mistral free: evaluation only. GitHub Models: not for production. Cloudflare Workers AI: 10,000 Neurons/day. Voyage embeddings: 200M one-time tokens.
- Conclusion: keep Gemini; optional text-only overflow provider later.

## 1. Model fallback — DONE
- `GEMINI_FALLBACK_MODELS`; quota 429 → next model immediately; paused for retryDelay/~1 min, or until midnight Pacific for daily; 404 → skipped 10 min; 503 → skipped 30 s. Daily-quota errors never retried. Embeddings have no fallback.

## 2. Identical-upload reuse — DONE
- SHA-256 `contentHash` + `embeddingModel` signature → copies chunks/summary, zero Gemini calls (and zero credits).

## 4. Login cache — DONE
- 30 s cache, cleared on logout/password/profile changes.

## 5. Compact search data — DONE
- int8 vectors, 3.9x smaller; `npm run migrate:embeddings`.

## 6. Keep chat working when the search quota runs out — proposed
- Remember "embedding quota exhausted until reset" and go keyword-only instantly.

## Hosting notes
- See hosting-and-production.md. Single instance assumed (in-memory queue, caches, credit counters). Before >1 instance: Mongo-claimed jobs, shared rate-limit store, credit counters read from DB.
