import express from 'express';
import {
  getAllFlashcardSets,
  getDocumentFlashcardSets,
  getFlashcardSet,
  reviewFlashcard,
  toggleStarFlashcard,
  resetFlashcardProgress,
  deleteFlashcardSet,
} from '../controllers/flashcardController.js';
import protect from '../middleware/auth.js';

const router = express.Router();
router.use(protect);

router.get('/', getAllFlashcardSets);
router.get('/document/:documentId', getDocumentFlashcardSets);
router.post('/cards/:cardId/review', reviewFlashcard);
router.put('/cards/:cardId/star', toggleStarFlashcard);
router.get('/:id', getFlashcardSet);
router.post('/:id/reset', resetFlashcardProgress);
router.delete('/:id', deleteFlashcardSet);

export default router;
