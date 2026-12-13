> Session snapshot (12 Dec 2026). For the complete, current picture read `THE-KNOWLEDGE-BOOK.md` in the project root.

# Cloudflare R2 file storage (metadata stays in MongoDB)

Status: **implemented 12 Dec 2026**. Dev bucket: `eazylearnai-uploaded-docs`. Keys in `backend/.env`: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.

## Decisions
- Preview/download are streamed from R2 **through the server** (owner check, Range support). No frontend or CSP change. Signed direct links deferred.
- Extractors unchanged: the server uses short-lived local copies of R2 objects (shared, 5-minute reuse, pinned while in use). A fresh upload becomes the local copy, so processing right after upload never re-downloads.
- No schema change: key = `documents/<userId>/<storedName>`.
- Upload order: R2 first, then DB record; object removed if the record fails.

## Files changed
New: `backend/utils/storage.js`, `backend/scripts/migrateUploadsToR2.js`.
Modified: `backend/package.json` + lockfile (`@aws-sdk/client-s3` ^3.1189.0, `migrate:r2` script), root `package.json` (`migrate:r2`), `backend/config/env.js`, `backend/config/multer.js`, `backend/controllers/documentController.js`, `backend/services/documentProcessor.js`, `backend/scripts/checkSetup.js`, `backend/.env.example`, `README.md`.
Unchanged at the time: frontend, security middleware, models, AI code, routes.

## Verified (in a scratch copy against a mock S3 server)
Upload + processing for PDF/DOCX/PPTX/TXT; streaming, Range 206, invalid range 416, download; DOCX/PPTX/TXT previews and slide images served from local copies; re-download once after eviction; reprocess downloads once; missing file → JSON 404 (later changed to 410 + re-upload panel); delete removes R2 objects; DB failure rolls back the R2 object; invalid files never reach R2; staging always cleaned; `npm run check` R2 pass/fail messages; migration dry run / apply / missing-file report. Not testable there: real R2 credentials, Gemini vision path, LibreOffice legacy conversion.

## Steps the owner had to take at the time
1. `npm --prefix backend install`.
2. `npm run check` — R2 line must pass.
3. Restore missing PDFs into `backend/uploads/documents/` under their exact `storedName` if available (the migration dry run lists them).
4. `npm run migrate:r2`, then `npm run migrate:r2 -- --apply`.
5. Test in the app; afterwards delete `backend/uploads/` manually.
6. Later: separate production bucket + token.
