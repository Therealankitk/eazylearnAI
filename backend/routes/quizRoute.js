import express from 'express';
import { body } from 'express-validator';
import {
  getAllQuizzes,
  getDocumentQuizzes,
  getQuizById,
  submitQuiz,
  getQuizResults,
  retakeQuiz,
  deleteQuiz,
} from '../controllers/quizController.js';
import protect from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = express.Router();
router.use(protect);

router.get('/', getAllQuizzes);
router.get('/document/:documentId', getDocumentQuizzes);
router.get('/:id', getQuizById);
router.post('/:id/submit', [body('answers').isArray().withMessage('Answers must be a list')], validate, submitQuiz);
router.get('/:id/results', getQuizResults);
router.post('/:id/retake', retakeQuiz);
router.delete('/:id', deleteQuiz);

export default router;
