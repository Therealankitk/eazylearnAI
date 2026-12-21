import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import env from '../config/env.js';
import Document from '../models/document.js';
import Chunk from '../models/chunk.js';
import { extractPdf } from '../utils/extractors/pdf.js';
import { extractDocx } from '../utils/extractors/docx.js';
import { extractPptx } from '../utils/extractors/pptx.js';
import { extractTxt } from '../utils/extractors/txt.js';
import { convertToPdf, findSoffice } from '../utils/extractors/libreoffice.js';
import { chunkSegments, cleanText } from '../utils/textChunker.js';
import { isAIConfigured } from '../utils/ai/gemini.js';
import { analyzePdf, analyzeImage, describeImages } from '../utils/ai/vision.js';
import { embedTexts } from '../utils/ai/embeddings.js';
import { invalidateChunkCache } from '../utils/retrieval.js';
import { packEmbedding } from '../utils/vectors.js';
import { runWithAiContext } from '../utils/ai/usageContext.js';
import { keyFor, putFile, deleteObject, acquireLocalCopy, seedLocalCopy, evictLocalCopy } from '../utils/storage.js';

const CONCURRENCY = 2;
// Waiting documents per user, served in turns so one person's big batch doesn't hold up everyone else.
const queues = new Map(); // user -> [{ id, userId, action }]
const turns = []; // users with waiting documents, in turn order
const queued = new Set();
let active = 0;

// Legacy local location of uploads (files now live in R2; used by the migration script).
export const filePathFor = (storedName) => path.join(env.uploadDir, storedName);

const setStage = (id, processingStage) => Document.updateOne({ _id: id }, { processingStage });

// Identifies the embedding model and size, so search data is only shared between compatible documents.
export const embeddingSignature = () => `${env.embeddingModel}:${env.embeddingDimensions}`;

// Legacy .doc/.ppt need their own converted preview file, so they are always processed normally.
const REUSABLE_TYPES = new Set(['pdf', 'docx', 'pptx', 'txt', 'image']);

/**
 * If someone already uploaded the exact same file and it was processed with the
 * current embedding model, copy that result instead of calling Gemini again.
 * Only derived data is copied; each user keeps their own file and records.
 * Returns false (normal processing) whenever reuse isn't possible.
 */
const reuseIdenticalUpload = async (doc) => {
  if (!doc.contentHash || !REUSABLE_TYPES.has(doc.fileType)) return false;
  try {
    const source = await Document.findOne({
      _id: { $ne: doc._id },
      contentHash: doc.contentHash,
      fileType: doc.fileType,
      status: 'ready',
      embedded: true,
      embeddingModel: embeddingSignature(),
    })
      .select('+extractedText')
      .sort({ updatedAt: -1 });
    if (!source) return false;

    const chunks = await Chunk.find({ documentId: source._id }).select('+embedding +embeddingScale').sort({ chunkIndex: 1 }).lean();
    if (!chunks.length || chunks.length !== source.chunkCount) return false;

    await Chunk.deleteMany({ documentId: doc._id });
    await Chunk.insertMany(
      chunks.map(({ _id, __v, ...chunk }) => ({ ...chunk, documentId: doc._id, userId: doc.userId })),
      { ordered: false }
    );
    invalidateChunkCache(doc._id);

    await Document.updateOne(
      { _id: doc._id },
      {
        status: 'ready',
        processingStage: 'done',
        processingError: '',
        extractedText: source.extractedText,
        pageCount: source.pageCount,
        pageLabel: source.pageLabel,
        chunkCount: chunks.length,
        visualCount: source.visualCount,
        embedded: true,
        embeddingModel: source.embeddingModel,
        warnings: source.warnings,
        ...(source.summary && !doc.summary && { summary: source.summary, summaryGeneratedAt: new Date() }),
      }
    );
    console.log(`[process] document ${doc._id} ready — reused the result of an identical upload (${chunks.length} chunks, no AI calls)`);
    return true;
  } catch (err) {
    console.warn(`[process] could not reuse an identical upload for ${doc._id}, processing normally:`, err.message);
    await Chunk.deleteMany({ documentId: doc._id }).catch(() => {});
    return false;
  }
};

// Converts the original file to PDF with LibreOffice and stores it next to it as the document's preview.
const createPdfPreview = async (doc, filePath) => {
  const previewName = `${path.parse(doc.storedName).name}.preview.pdf`;
  const converted = path.join(env.tempDir, `${crypto.randomBytes(8).toString('hex')}.preview.pdf`);
  await fs.mkdir(env.tempDir, { recursive: true });
  try {
    await convertToPdf(filePath, converted);
    const previewKey = keyFor(doc.userId, previewName);
    await putFile(previewKey, converted, 'application/pdf');
    await seedLocalCopy(previewKey, converted);
  } finally {
    await fs.unlink(converted).catch(() => {});
  }
  await Document.updateOne({ _id: doc._id }, { previewName });
  return previewName;
};

// .docx/.pptx can be read without LibreOffice, so their PDF preview is optional: without it the
// Content tab shows the original file rendered in the browser (PowerPoint) or as a web page (Word).
const OPTIONAL_PREVIEW_TYPES = new Set(['docx', 'pptx']);
const previewJobs = new Map(); // document id -> conversion in progress (shared by processing and the Content tab)
const previewFailures = new Map(); // "<document id>:<stored name>" -> time of the last failed conversion
const PREVIEW_RETRY_MS = 10 * 60 * 1000;

/**
 * Makes sure a .docx/.pptx document has its PDF preview, converting it now if needed (also for documents
 * uploaded before previews existed). Returns the preview's stored name, or null when LibreOffice isn't
 * installed or the conversion failed (a failed file isn't retried for 10 minutes).
 */
export const ensurePdfPreview = async (doc) => {
  if (!OPTIONAL_PREVIEW_TYPES.has(doc.fileType) || doc.fileRemoved) return null;
  if (doc.previewName) return doc.previewName;
  if (!(await findSoffice())) return null;
  const id = String(doc._id);
  const failureKey = `${id}:${doc.storedName}`;
  if (Date.now() - (previewFailures.get(failureKey) || 0) < PREVIEW_RETRY_MS) return null;
  if (!previewJobs.has(id)) {
    const job = (async () => {
      let copy;
      try {
        copy = await acquireLocalCopy(keyFor(doc.userId, doc.storedName));
        const previewName = await createPdfPreview(doc, copy.path);
        console.log(`[process] PDF preview created for ${id}`);
        return previewName;
      } catch (err) {
        previewFailures.set(failureKey, Date.now());
        console.warn(`[process] could not create a PDF preview for ${id}:`, err.message);
        return null;
      } finally {
        copy?.release();
        previewJobs.delete(id);
      }
    })();
    previewJobs.set(id, job);
  }
  const previewName = await previewJobs.get(id);
  if (previewName) doc.previewName = previewName;
  return previewName;
};

const addOptionalPreview = async (doc) => {
  if (!OPTIONAL_PREVIEW_TYPES.has(doc.fileType) || doc.previewName || !(await findSoffice())) return;
  await setStage(doc._id, 'extracting');
  await ensurePdfPreview(doc);
};

// `localPath(name)` returns a local copy of one of the document's files (downloaded from R2 if needed).
const extract = async (doc, localPath) => {
  const filePath = await localPath(doc.storedName);
  switch (doc.fileType) {
    case 'pdf':
      return extractPdf(filePath);
    case 'docx':
      return extractDocx(filePath);
    case 'pptx':
      return extractPptx(filePath);
    case 'txt':
      return extractTxt(filePath);
    case 'image':
      // A photo has no text layer: Gemini reads it (text + diagrams) in the visual-analysis step.
      return { segments: [], pageCount: 1, pageLabel: 'Page', images: [], visionImage: { path: filePath, mimeType: doc.mimeType } };
    case 'doc':
    case 'ppt': {
      const previewName = doc.previewName || (await createPdfPreview(doc, filePath));
      const result = await extractPdf(await localPath(previewName));
      return { ...result, pageLabel: doc.fileType === 'ppt' ? 'Slide' : 'Page' };
    }
    default:
      throw new Error('Unsupported file type');
  }
};

const processDocument = async (id) => {
  const doc = await Document.findById(id);
  if (!doc || doc.status !== 'processing') return;
  await addOptionalPreview(doc);
  if (await reuseIdenticalUpload(doc)) return;
  const warnings = [];
  const copies = [];
  const localPath = async (name) => {
    const copy = await acquireLocalCopy(keyFor(doc.userId, name));
    copies.push(copy);
    return copy.path;
  };

  try {
    await setStage(id, 'extracting');
    const extraction = await extract(doc, localPath);
    let { segments } = extraction;
    const { pageCount, pageLabel, images } = extraction;

    const textChars = segments.reduce((s, seg) => s + cleanText(seg.text).length, 0);
    let visuals = [];

    if (extraction.visionImage && !(isAIConfigured() && env.enableVision)) {
      throw new Error('Photos are read with AI image analysis, which is turned off on this server. Upload a PDF, Word or PowerPoint file instead.');
    }

    if (isAIConfigured() && env.enableVision) {
      await setStage(id, 'analyzing visuals');
      try {
        // PDFs and legacy .doc/.ppt (read from their converted PDF) set visionPdfPath; .docx/.pptx
        // keep describing their embedded images even when they also have a PDF preview.
        if (extraction.visionImage) {
          // Photos: Gemini transcribes the text and describes diagrams in one request.
          const result = await analyzeImage(extraction.visionImage.path, extraction.visionImage.mimeType, { documentTitle: doc.title });
          visuals = result.visuals;
          if (result.text) segments = [{ page: 1, text: result.text }];
        } else if (extraction.visionPdfPath) {
          const pdfPath = extraction.visionPdfPath;
          // Scanned PDFs have little or no embedded text — OCR them with Gemini.
          const needOcr = textChars < Math.max(200, pageCount * 80);
          const result = await analyzePdf(pdfPath, { pageCount, needOcr });
          visuals = result.visuals;
          if (needOcr && result.pages.length) {
            segments = result.pages;
            warnings.push('Text was recognised from scanned pages (OCR).');
          }
        } else if (images?.length) {
          visuals = await describeImages(images, { pageLabel, documentTitle: doc.title });
        }
      } catch (err) {
        console.warn(`[process] visual analysis failed for ${id}:`, err.message);
        // A photo has nothing else to read, so its failure is the document's failure.
        // The app's own errors (e.g. "AI limit reached") are shown as they are.
        if (extraction.visionImage) throw err.statusCode ? err : new Error('This photo could not be read. Please try again, or upload a clearer photo.');
        warnings.push('Images in this document could not be analysed; only its text is used.');
      }
    } else if (!isAIConfigured()) {
      warnings.push('AI is not configured, so images were not analysed.');
    }

    const textChunks = chunkSegments(segments);
    const visualChunks = visuals.map((v, i) => ({
      content: `Visual (${v.kind}) on ${pageLabel.toLowerCase()} ${v.page || '?'}: ${v.description}`,
      pageNumber: v.page || 0,
      pageEnd: v.page || 0,
      chunkIndex: textChunks.length + i,
      kind: 'visual',
    }));
    const chunks = [...textChunks, ...visualChunks];

    if (!chunks.length) {
      throw new Error('No readable content was found in this file. If it is a scanned document, make sure AI is configured so it can be read with OCR.');
    }

    let embedded = false;
    if (isAIConfigured()) {
      await setStage(id, 'embedding');
      try {
        const vectors = await embedTexts(
          chunks.map((c) => c.content),
          'RETRIEVAL_DOCUMENT',
          { title: doc.title }
        );
        chunks.forEach((c, i) => Object.assign(c, packEmbedding(vectors[i])));
        embedded = true;
      } catch (err) {
        console.warn(`[process] embedding failed for ${id}:`, err.message);
        warnings.push('Semantic search is unavailable for this document; keyword search is used instead.');
      }
    }

    await Chunk.deleteMany({ documentId: id });
    await Chunk.insertMany(chunks.map((c) => ({ ...c, documentId: id, userId: doc.userId })), { ordered: false });
    invalidateChunkCache(id);

    const extractedText = segments
      .map((s) => cleanText(s.text))
      .filter(Boolean)
      .join('\n\n');

    await Document.updateOne(
      { _id: id },
      {
        status: 'ready',
        processingStage: 'done',
        processingError: '',
        extractedText,
        pageCount,
        pageLabel,
        chunkCount: chunks.length,
        visualCount: visualChunks.length,
        embedded,
        embeddingModel: embedded ? embeddingSignature() : null,
        warnings,
      }
    );
    console.log(`[process] document ${id} ready (${chunks.length} chunks, ${visualChunks.length} visuals, embedded=${embedded})`);
  } catch (err) {
    console.error(`[process] document ${id} failed:`, err.message);
    const fileMissing = err.statusCode === 404 && /missing from storage/i.test(err.message || '');
    await Document.updateOne(
      { _id: id },
      {
        status: 'failed',
        processingStage: 'failed',
        processingError: fileMissing ? 'The original file is no longer stored. Please re-upload it.' : err.message || 'Processing failed',
        warnings,
        ...(fileMissing && { fileRemoved: true, fileRemovedReason: 'missing', fileRemovedAt: new Date() }),
      }
    );
  } finally {
    copies.forEach((copy) => copy.release());
  }
};

const activeByUser = new Map();

// Next document: from the waiting user with the fewest documents already processing
// (ties go to whoever has waited longest), then that user goes to the back of the line.
const nextJob = () => {
  let best = -1;
  turns.forEach((user, i) => {
    if (best === -1 || (activeByUser.get(user) || 0) < (activeByUser.get(turns[best]) || 0)) best = i;
  });
  if (best === -1) return null;
  const [user] = turns.splice(best, 1);
  const list = queues.get(user);
  const job = list.shift();
  if (list.length) turns.push(user);
  else queues.delete(user);
  return { ...job, user };
};

const pump = () => {
  while (active < CONCURRENCY) {
    const job = nextJob();
    if (!job) break;
    active++;
    activeByUser.set(job.user, (activeByUser.get(job.user) || 0) + 1);
    // The upload was already checked against the user's AI credits when it was sent.
    runWithAiContext({ userId: job.userId, action: job.action, documentId: job.id, approved: true }, () => processDocument(job.id))
      .catch((err) => console.error('[process] unexpected error:', err))
      .finally(() => {
        queued.delete(job.id);
        active--;
        const left = (activeByUser.get(job.user) || 1) - 1;
        if (left) activeByUser.set(job.user, left);
        else activeByUser.delete(job.user);
        pump();
      });
  }
};

export const enqueueDocument = (id, { userId = null, action = 'upload' } = {}) => {
  const key = String(id);
  if (queued.has(key)) return;
  queued.add(key);
  const user = userId ? String(userId) : 'unknown';
  if (!queues.has(user)) {
    queues.set(user, []);
    turns.push(user);
  }
  queues.get(user).push({ id: key, userId, action });
  pump();
};

// Picks up documents interrupted by a restart.
export const resumePendingDocuments = async () => {
  const pending = await Document.find({ status: 'processing' }).select('_id userId').lean();
  if (pending.length) console.log(`[process] resuming ${pending.length} pending document(s)`);
  pending.forEach((d) => enqueueDocument(d._id, { userId: d.userId }));
};

export const removeDocumentFiles = async (doc) => {
  for (const name of [doc.storedName, doc.previewName].filter(Boolean)) {
    const key = keyFor(doc.userId, name);
    evictLocalCopy(key);
    await deleteObject(key).catch((err) => console.warn(`[storage] could not delete ${key}:`, err.message));
  }
};

export const canConvertLegacy = async () => Boolean(await findSoffice());
