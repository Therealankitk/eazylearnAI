import express from 'express';
import { body } from 'express-validator';
import {
  uploadDocument,
  getDocuments,
  getDocument,
  updateDocument,
  deleteDocument,
  reprocessDocument,
  getDocumentFile,
  replaceDocumentFile,
  getDocumentPreview,
  getDocumentMedia,
} from '../controllers/documentController.js';
import protect from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import upload from '../config/multer.js';
import { aiGate } from '../services/aiUsage.js';

const router = express.Router();
router.use(protect);

// Checked against the user's AI credits before the file is received (processing uses the AI).
router.post('/upload', aiGate('upload'), upload.single('file'), uploadDocument);
router.get('/', getDocuments);
router.get('/:id', getDocument);
router.patch(
  '/:id',
  [
    body('title').optional().trim().isLength({ min: 1, max: 150 }).withMessage('Title must be 1–150 characters'),
    body('folderId').optional({ values: 'null' }),
  ],
  validate,
  updateDocument
);
router.delete('/:id', deleteDocument);
router.post('/:id/reprocess', aiGate('reprocess'), reprocessDocument);
router.get('/:id/file', getDocumentFile);
router.post('/:id/file', upload.single('file'), replaceDocumentFile);
router.get('/:id/preview', getDocumentPreview);
router.get('/:id/media', getDocumentMedia);

export default router;
