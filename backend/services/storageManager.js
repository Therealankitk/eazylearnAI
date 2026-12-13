import env from '../config/env.js';
import Document from '../models/document.js';
import { removeDocumentFiles } from './documentProcessor.js';
import { AppError } from '../utils/appError.js';

/**
 * Keeps stored files within the R2 free allowance (STORAGE_LIMIT_GB, default 10 GB).
 *
 * Usage is the total size of documents whose file is still stored. Before each
 * upload, if usage would pass STORAGE_CLEANUP_AT_PERCENT (default 90%), the files
 * of the least recently opened documents are removed until usage is back under
 * STORAGE_CLEANUP_TO_PERCENT (default 80%). Only the file is removed: the document,
 * its chat, flashcards and quizzes stay, and the user is asked to re-upload the
 * file to view it again. Documents opened in the last STORAGE_KEEP_RECENT_DAYS
 * (default 7) and documents still processing are never touched.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const MB = 1024 * 1024;

export const FILE_GONE_MESSAGE = "This document's original file is no longer stored. Please re-upload the file to view it again.";

export const storageUsage = async () => {
  const [row] = await Document.aggregate([
    { $match: { fileRemoved: { $ne: true } } },
    { $group: { _id: null, bytes: { $sum: '$fileSize' } } },
  ]);
  return row?.bytes || 0;
};

export const markFileMissing = (documentId) =>
  Document.updateOne(
    { _id: documentId, fileRemoved: { $ne: true } },
    { fileRemoved: true, fileRemovedReason: 'missing', fileRemovedAt: new Date() }
  );

const cleanUp = async (incomingBytes, protectIds) => {
  const limit = env.storageLimitBytes;
  const used = await storageUsage();
  if (used + incomingBytes <= limit * env.storageCleanupAt) return { removed: 0, freedBytes: 0 };

  let toFree = used + incomingBytes - limit * env.storageCleanupTo;
  const candidates = await Document.find({
    fileRemoved: { $ne: true },
    status: { $in: ['ready', 'failed'] },
    lastAccessed: { $lt: new Date(Date.now() - env.storageKeepRecentDays * DAY_MS) },
    ...(protectIds.length && { _id: { $nin: protectIds } }),
  })
    .sort({ lastAccessed: 1 })
    .select('userId storedName previewName fileSize')
    .limit(1000)
    .lean();

  let removed = 0;
  let freedBytes = 0;
  for (const doc of candidates) {
    if (toFree <= 0) break;
    await removeDocumentFiles(doc);
    await Document.updateOne(
      { _id: doc._id },
      { fileRemoved: true, fileRemovedReason: 'storage-cleanup', fileRemovedAt: new Date() }
    );
    toFree -= doc.fileSize;
    freedBytes += doc.fileSize;
    removed++;
  }
  if (removed) {
    console.log(`[storage] freed ${(freedBytes / MB).toFixed(1)} MB by removing the files of ${removed} least recently opened document(s)`);
  }

  if (used - freedBytes + incomingBytes > limit) {
    throw new AppError('File storage is full right now, so new uploads are paused. Please try again later.', 409);
  }
  return { removed, freedBytes };
};

// Clean-ups run one at a time so two uploads can't remove files for the same space twice.
let queue = Promise.resolve();

/** Makes sure `incomingBytes` fit within the storage allowance, freeing space if needed. */
export const makeSpaceFor = (incomingBytes = 0, { protectIds = [] } = {}) => {
  const run = queue.then(() => cleanUp(incomingBytes, protectIds));
  queue = run.catch(() => {});
  return run;
};
