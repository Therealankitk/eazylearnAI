import fs from 'fs/promises';
import { createReadStream } from 'fs';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';
import mongoose from 'mongoose';
import Document from '../models/document.js';
import Folder from '../models/folder.js';
import Flashcard from '../models/flashcard.js';
import Quiz from '../models/quiz.js';
import Chunk from '../models/chunk.js';
import ChatHistory from '../models/chatHistory.js';
import Activity from '../models/activity.js';
import { detectFileType, verifyFileSignature, mimeForFile, FILE_TYPES } from '../utils/fileTypes.js';
import { enqueueDocument, removeDocumentFiles, canConvertLegacy, ensurePdfPreview } from '../services/documentProcessor.js';
import {
  keyFor,
  putFile,
  getObject,
  deleteObject,
  objectExists,
  isInvalidRange,
  seedLocalCopy,
  withLocalCopy,
} from '../utils/storage.js';
import { makeSpaceFor, markFileMissing, FILE_GONE_MESSAGE } from '../services/storageManager.js';
import { docxToHtml } from '../utils/extractors/docx.js';
import { readPptxMedia } from '../utils/extractors/pptx.js';
import { invalidateChunkCache } from '../utils/retrieval.js';
import { logActivity } from '../utils/activity.js';
import { AppError, notFound } from '../utils/appError.js';

const oid = (id) => new mongoose.Types.ObjectId(id);

// Shared pipeline: attaches folder + flashcard/quiz counts to documents.
const enrichStages = [
  { $project: { extractedText: 0 } },
  {
    $lookup: {
      from: 'flashcards',
      let: { id: '$_id' },
      pipeline: [{ $match: { $expr: { $eq: ['$documentId', '$$id'] } } }, { $project: { n: { $size: '$cards' } } }],
      as: 'flashcardSets',
    },
  },
  {
    $lookup: {
      from: 'quizzes',
      let: { id: '$_id' },
      pipeline: [
        { $match: { $expr: { $in: ['$$id', { $ifNull: ['$documentIds', ['$documentId']] }] } } },
        { $project: { _id: 1 } },
      ],
      as: 'quizzes',
    },
  },
  { $lookup: { from: 'folders', localField: 'folderId', foreignField: '_id', as: 'folder' } },
  {
    $addFields: {
      flashcardSetCount: { $size: '$flashcardSets' },
      flashcardCount: { $sum: '$flashcardSets.n' },
      quizCount: { $size: '$quizzes' },
      folder: {
        $let: {
          vars: { f: { $arrayElemAt: ['$folder', 0] } },
          in: { $cond: [{ $ifNull: ['$$f', false] }, { _id: '$$f._id', name: '$$f.name', color: '$$f.color' }, null] },
        },
      },
    },
  },
  { $project: { flashcardSets: 0, quizzes: 0 } },
];

const loadEnriched = async (userId, match = {}) =>
  Document.aggregate([{ $match: { userId: oid(userId), ...match } }, ...enrichStages, { $sort: { uploadDate: -1 } }]);

export const findOwnedDocument = async (userId, id, { ready = false, select } = {}) => {
  if (!mongoose.isValidObjectId(id)) throw notFound('Document');
  const query = Document.findOne({ _id: id, userId });
  if (select) query.select(select);
  const doc = await query;
  if (!doc) throw notFound('Document');
  if (ready && doc.status !== 'ready') {
    throw new AppError(
      doc.status === 'failed' ? 'This document failed to process. Try re-processing it.' : 'This document is still being processed. Please wait a moment.',
      409
    );
  }
  return doc;
};

const hashFile = async (filePath) => {
  const hash = crypto.createHash('sha256');
  await pipeline(createReadStream(filePath), hash);
  return hash.digest('hex');
};

const titleFromFileName = (name) =>
  name
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150) || 'Untitled document';

// @route POST /api/documents/upload
export const uploadDocument = async (req, res, next) => {
  const cleanup = () => (req.file ? fs.unlink(req.file.path).catch(() => {}) : null);
  try {
    if (!req.file) throw new AppError('Please choose a file to upload', 400);

    const fileType = detectFileType(req.file.originalname);
    const handle = await fs.open(req.file.path, 'r');
    const { buffer } = await handle.read(Buffer.alloc(16), 0, 16, 0);
    await handle.close();
    if (!fileType || !verifyFileSignature(buffer, fileType)) {
      throw new AppError("This file's contents don't match its extension. Please upload a valid document.", 400);
    }
    if (FILE_TYPES[fileType].legacy && !(await canConvertLegacy())) {
      throw new AppError(
        `Legacy ${fileType === 'ppt' ? '.ppt' : '.doc'} files aren't supported on this server. Open the file and "Save As" ${fileType === 'ppt' ? '.pptx' : '.docx'}, then upload again.`,
        400
      );
    }

    let folderId = null;
    if (req.body.folderId) {
      const folder = mongoose.isValidObjectId(req.body.folderId)
        ? await Folder.findOne({ _id: req.body.folderId, userId: req.user._id })
        : null;
      if (!folder) throw notFound('Folder');
      folderId = folder._id;
    }

    const title = (req.body.title || '').trim() || titleFromFileName(req.file.originalname);

    const contentHash = await hashFile(req.file.path);
    await makeSpaceFor(req.file.size);
    const mimeType = mimeForFile(fileType, req.file.originalname, buffer);

    // Store the file in R2 first; the record is only created once the file is safe.
    const storageKey = keyFor(req.user._id, req.file.filename);
    await putFile(storageKey, req.file.path, mimeType);

    let document;
    try {
      document = await Document.create({
        userId: req.user._id,
        folderId,
        title,
        fileName: req.file.originalname,
        storedName: req.file.filename,
        fileType,
        mimeType,
        fileSize: req.file.size,
        contentHash,
        pageLabel: fileType === 'pptx' || fileType === 'ppt' ? 'Slide' : ['pdf', 'doc', 'image'].includes(fileType) ? 'Page' : 'Section',
        status: 'processing',
      });
    } catch (error) {
      await deleteObject(storageKey).catch(() => {});
      throw error;
    }

    // Keep the uploaded file as the local copy so processing doesn't download it again.
    await seedLocalCopy(storageKey, req.file.path);
    enqueueDocument(document._id, { userId: req.user._id, action: 'upload' });
    await logActivity(req.user._id, 'document_uploaded', { title: `Uploaded "${title}"`, documentId: document._id });

    const [enriched] = await loadEnriched(req.user._id, { _id: document._id });
    res.status(201).json({ success: true, data: enriched, message: 'Upload complete. Analysing your document…' });
  } catch (error) {
    await cleanup();
    next(error);
  }
};

// @route GET /api/documents?folder=<id|root>
export const getDocuments = async (req, res, next) => {
  try {
    const { folder } = req.query;
    const match = {};
    if (folder === 'root') match.folderId = null;
    else if (folder && mongoose.isValidObjectId(folder)) match.folderId = oid(folder);
    const documents = await loadEnriched(req.user._id, match);
    res.status(200).json({ success: true, count: documents.length, data: documents });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/documents/:id
export const getDocument = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.id);
    doc.lastAccessed = new Date();
    await doc.save();
    const [enriched] = await loadEnriched(req.user._id, { _id: doc._id });
    res.status(200).json({ success: true, data: enriched });
  } catch (error) {
    next(error);
  }
};

// @route PATCH /api/documents/:id  { title?, folderId? }
export const updateDocument = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.id);
    if (req.body.title !== undefined) doc.title = req.body.title;
    if (req.body.folderId !== undefined) {
      if (req.body.folderId === null || req.body.folderId === '') {
        doc.folderId = null;
      } else {
        const folder = mongoose.isValidObjectId(req.body.folderId)
          ? await Folder.findOne({ _id: req.body.folderId, userId: req.user._id })
          : null;
        if (!folder) throw notFound('Folder');
        doc.folderId = folder._id;
      }
    }
    await doc.save();
    const [enriched] = await loadEnriched(req.user._id, { _id: doc._id });
    res.status(200).json({ success: true, data: enriched, message: 'Document updated' });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/documents/:id/reprocess
export const reprocessDocument = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.id);
    if (doc.status === 'processing') throw new AppError('This document is already being processed', 409);
    if (doc.fileRemoved) throw new AppError(FILE_GONE_MESSAGE, 409);
    doc.status = 'processing';
    doc.processingStage = 'queued';
    doc.processingError = '';
    await doc.save();
    enqueueDocument(doc._id, { userId: req.user._id, action: 'reprocess' });
    const [enriched] = await loadEnriched(req.user._id, { _id: doc._id });
    res.status(200).json({ success: true, data: enriched, message: 'Re-processing started' });
  } catch (error) {
    next(error);
  }
};

// @route DELETE /api/documents/:id — removes everything generated from it.
export const deleteDocument = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.id);
    const userId = req.user._id;

    await Promise.all([
      Chunk.deleteMany({ documentId: doc._id }),
      Flashcard.deleteMany({ documentId: doc._id, userId }),
      ChatHistory.deleteMany({ documentId: doc._id, userId }),
      Activity.deleteMany({ documentId: doc._id, userId }),
      Quiz.deleteMany({ userId, documentIds: { $size: 1, $all: [doc._id] } }),
      Quiz.deleteMany({ userId, documentId: doc._id, documentIds: { $size: 0 } }),
    ]);
    // Multi-document quizzes keep working with the remaining documents.
    const multi = await Quiz.find({ userId, documentIds: doc._id });
    for (const quiz of multi) {
      quiz.documentIds = quiz.documentIds.filter((d) => !d.equals(doc._id));
      if (quiz.documentId.equals(doc._id)) quiz.documentId = quiz.documentIds[0];
      await quiz.save();
    }

    await removeDocumentFiles(doc);
    invalidateChunkCache(doc._id);
    await doc.deleteOne();

    res.status(200).json({ success: true, message: 'Document deleted' });
  } catch (error) {
    next(error);
  }
};

const contentDisposition = (type, name) =>
  `${type}; filename="${name.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(name)}`;

// @route GET /api/documents/:id/file[?preview=1][&download=1]
export const getDocumentFile = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.id);
    if (doc.fileRemoved) throw new AppError(FILE_GONE_MESSAGE, 410);
    const usePreview = req.query.preview && doc.previewName;
    const storedName = usePreview ? doc.previewName : doc.storedName;
    const mime = usePreview ? 'application/pdf' : doc.mimeType;
    const name = usePreview ? doc.fileName.replace(/\.[^.]+$/, '.pdf') : doc.fileName;
    const inline = !req.query.download && ['pdf', 'txt', 'image'].includes(usePreview ? 'pdf' : doc.fileType);
    const range = /^bytes=/.test(req.headers.range || '') ? req.headers.range : undefined;

    let object;
    try {
      object = await getObject(keyFor(doc.userId, storedName), { range });
    } catch (err) {
      if (!isInvalidRange(err)) throw err;
      return res.status(416).end();
    }
    if (!object) {
      await markFileMissing(doc._id);
      throw new AppError(FILE_GONE_MESSAGE, 410);
    }

    // Headers are only set once the file is found, so errors reach the client as errors.
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', contentDisposition(inline ? 'inline' : 'attachment', name));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('Accept-Ranges', 'bytes');
    if (object.ContentLength !== undefined) res.setHeader('Content-Length', object.ContentLength);
    if (range && object.ContentRange) {
      res.status(206);
      res.setHeader('Content-Range', object.ContentRange);
    }
    await pipeline(object.Body, res);
  } catch (error) {
    // Once streaming has started, the only option is to end the response (e.g. the viewer was closed).
    if (res.headersSent) return res.destroy();
    next(error);
  }
};

// @route GET /api/documents/:id/preview
export const getDocumentPreview = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.id);
    const base = `/api/documents/${doc._id}`;

    // No file to show: the UI asks the user to re-upload it.
    if (doc.fileRemoved) return res.json({ success: true, data: { kind: 'missing', reason: doc.fileRemovedReason || 'missing' } });
    // Word/PowerPoint: show the original as a PDF. Documents uploaded before previews existed (or whose
    // conversion failed) are converted now; without LibreOffice this returns null right away.
    if (!doc.previewName && (doc.fileType === 'docx' || doc.fileType === 'pptx')) await ensurePdfPreview(doc);
    const shownName = doc.fileType === 'pdf' ? doc.storedName : doc.previewName || doc.storedName;
    if (!(await objectExists(keyFor(doc.userId, shownName)))) {
      await markFileMissing(doc._id);
      return res.json({ success: true, data: { kind: 'missing', reason: 'missing' } });
    }

    if (doc.fileType === 'pdf') return res.json({ success: true, data: { kind: 'pdf', url: `${base}/file` } });
    if (doc.previewName) return res.json({ success: true, data: { kind: 'pdf', url: `${base}/file?preview=1` } });

    const storageKey = keyFor(doc.userId, doc.storedName);
    if (doc.fileType === 'docx') {
      return res.json({ success: true, data: { kind: 'html', html: await withLocalCopy(storageKey, docxToHtml) } });
    }
    if (doc.fileType === 'pptx') {
      // No PDF preview (LibreOffice isn't installed on this server): the browser renders the original file.
      return res.json({ success: true, data: { kind: 'pptx', url: `${base}/file` } });
    }
    if (doc.fileType === 'image') return res.json({ success: true, data: { kind: 'image', url: `${base}/file` } });
    if (doc.fileType === 'txt') {
      return res.json({
        success: true,
        data: { kind: 'text', text: await withLocalCopy(storageKey, (filePath) => fs.readFile(filePath, 'utf8')) },
      });
    }
    res.json({ success: true, data: { kind: 'unsupported' } });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/documents/:id/file — puts the original file back (e.g. after it was removed to free space).
// Study data is kept, so the file must be the same document (same type, and same content when known).
export const replaceDocumentFile = async (req, res, next) => {
  const cleanup = () => (req.file ? fs.unlink(req.file.path).catch(() => {}) : null);
  try {
    if (!req.file) throw new AppError('Please choose a file to upload', 400);
    const doc = await findOwnedDocument(req.user._id, req.params.id);
    if (doc.status === 'processing') throw new AppError('This document is still being processed. Please wait a moment.', 409);

    const fileType = detectFileType(req.file.originalname);
    const handle = await fs.open(req.file.path, 'r');
    const { buffer } = await handle.read(Buffer.alloc(16), 0, 16, 0);
    await handle.close();
    if (!fileType || !verifyFileSignature(buffer, fileType)) {
      throw new AppError("This file's contents don't match its extension. Please upload a valid document.", 400);
    }
    if (fileType !== doc.fileType) {
      throw new AppError(`Please upload the original ${FILE_TYPES[doc.fileType].label} file (${doc.fileName}).`, 400);
    }
    const contentHash = await hashFile(req.file.path);
    if (doc.contentHash && doc.contentHash !== contentHash) {
      throw new AppError(
        `This isn't the same file as the original (${doc.fileName}). Upload that file, or add this one as a new document.`,
        400
      );
    }

    await makeSpaceFor(req.file.size, { protectIds: [doc._id] });
    const mimeType = mimeForFile(fileType, req.file.originalname, buffer);
    const storageKey = keyFor(doc.userId, req.file.filename);
    await putFile(storageKey, req.file.path, mimeType);

    // Clear out whatever is left of the old file (usually nothing).
    await removeDocumentFiles(doc);

    doc.storedName = req.file.filename;
    doc.fileName = req.file.originalname;
    doc.fileSize = req.file.size;
    doc.mimeType = mimeType;
    doc.contentHash = contentHash;
    doc.previewName = null; // .doc/.ppt previews are rebuilt when processed; .docx/.pptx ones when next viewed
    doc.fileRemoved = false;
    doc.fileRemovedReason = null;
    doc.fileRemovedAt = null;
    doc.lastAccessed = new Date();
    const retryProcessing = doc.status === 'failed';
    if (retryProcessing) {
      doc.status = 'processing';
      doc.processingStage = 'queued';
      doc.processingError = '';
    }
    try {
      await doc.save();
    } catch (error) {
      await deleteObject(storageKey).catch(() => {});
      throw error;
    }

    await seedLocalCopy(storageKey, req.file.path);
    if (retryProcessing) enqueueDocument(doc._id, { userId: req.user._id, action: 'reprocess' });

    const [enriched] = await loadEnriched(req.user._id, { _id: doc._id });
    res.status(200).json({ success: true, data: enriched, message: 'File re-uploaded' });
  } catch (error) {
    await cleanup();
    next(error);
  }
};

// @route GET /api/documents/:id/media?path=ppt/media/image1.png
export const getDocumentMedia = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.id);
    if (doc.fileType !== 'pptx') throw notFound('Media');
    const media = await withLocalCopy(keyFor(doc.userId, doc.storedName), (filePath) =>
      readPptxMedia(filePath, String(req.query.path || ''))
    );
    if (!media) throw notFound('Media');
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    // Slide media can include SVG; sandbox it so it can never run script.
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.send(media.data);
  } catch (error) {
    next(error);
  }
};
