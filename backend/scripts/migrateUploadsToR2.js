// Copies files from the old local folder (backend/uploads/documents) to the R2 bucket.
//
//   npm run migrate:r2            dry run: shows what would be copied, changes nothing
//   npm run migrate:r2 -- --apply copies the files
//
// Safe to run more than once: files already in R2 are skipped. Local files are never deleted.
import fs from 'fs';
import env from '../config/env.js';
import mongoose from 'mongoose';
import Document from '../models/document.js';
import { filePathFor } from '../services/documentProcessor.js';
import { isStorageConfigured, keyFor, objectExists, putFile } from '../utils/storage.js';

const apply = process.argv.includes('--apply');

if (!env.mongoUri) {
  console.error('MONGODB_URI is not set in backend/.env');
  process.exit(1);
}
if (!isStorageConfigured()) {
  console.error('R2 is not configured: set the R2_* values in backend/.env (run "npm run check").');
  process.exit(1);
}

await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 15000 });
console.log(`\nEazyLearn AI — move uploads to R2 (${apply ? 'APPLY' : 'dry run'})\n`);

const docs = await Document.find({}).select('userId title storedName previewName mimeType').lean();
const counts = { copied: 0, toCopy: 0, already: 0, missing: 0, failed: 0 };
const missing = [];

for (const doc of docs) {
  const files = [{ name: doc.storedName, type: doc.mimeType }];
  if (doc.previewName) files.push({ name: doc.previewName, type: 'application/pdf' });

  for (const { name, type } of files) {
    const key = keyFor(doc.userId, name);
    const label = `"${doc.title}" (${name})`;
    try {
      if (await objectExists(key)) {
        counts.already++;
        console.log(`  = already in R2   ${label}`);
        continue;
      }
      const local = filePathFor(name);
      if (!fs.existsSync(local)) {
        counts.missing++;
        missing.push({ id: String(doc._id), title: doc.title, name });
        console.log(`  ! missing locally ${label}`);
        continue;
      }
      if (!apply) {
        counts.toCopy++;
        console.log(`  + would copy      ${label}`);
        continue;
      }
      await putFile(key, local, type);
      // The file is back in storage, so the document no longer needs a re-upload.
      await Document.updateOne({ _id: doc._id }, { fileRemoved: false, fileRemovedReason: null, fileRemovedAt: null });
      counts.copied++;
      console.log(`  ✔ copied          ${label}`);
    } catch (err) {
      counts.failed++;
      console.log(`  ✘ failed          ${label}: ${err.message}`);
    }
  }
}

console.log(
  `\n${docs.length} document(s): ${apply ? `${counts.copied} copied` : `${counts.toCopy} to copy`}, ${counts.already} already in R2, ${counts.missing} missing, ${counts.failed} failed.`
);
if (missing.length) {
  console.log('\nThese files are not in backend/uploads/documents. Put the original file there under exactly this name, then run again:');
  for (const m of missing) console.log(`  ${m.name}   ← "${m.title}" (id ${m.id})`);
}
if (!apply && counts.toCopy) console.log('\nNothing was changed. Run "npm run migrate:r2 -- --apply" to copy the files.');
console.log('');

await mongoose.disconnect();
process.exit(counts.failed ? 1 : 0);
