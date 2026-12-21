import express from 'express';
import { body } from 'express-validator';
import {
  generateFlashcards,
  generateQuiz,
  generateSummary,
  chat,
  getChatHistory,
  clearChatHistory,
  explainConcept,
} from '../controllers/aiController.js';
import protect from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { aiLimiter } from '../middleware/security.js';
import { aiAction } from '../services/aiUsage.js';
import { getMyUsage } from '../controllers/aiUsageController.js';

const router = express.Router();
router.use(protect);

// Each AI request runs as one action, so its Gemini calls are counted as the user's credits.
const ACTIONS = { '/chat': 'chat', '/explain': 'explain', '/summary': 'summary', '/generate-flashcards': 'flashcards', '/generate-quiz': 'quiz' };
router.use((req, res, next) => (req.method === 'POST' && ACTIONS[req.path] ? aiAction(ACTIONS[req.path])(req, res, next) : next()));

router.get('/usage', getMyUsage);

const documentIdRule = body('documentId').isMongoId().withMessage('A valid document is required');

router.post('/generate-flashcards', aiLimiter, [documentIdRule, body('count').optional().isInt({ min: 5, max: 30 })], validate, generateFlashcards);
router.post(
  '/generate-quiz',
  aiLimiter,
  [
    body('documentIds').optional().isArray({ min: 1 }).withMessage('Select at least one document'),
    body('documentIds.*').optional().isMongoId().withMessage('Invalid document selected'),
    body('documentId').optional().isMongoId(),
    body('title').optional().trim().isLength({ max: 150 }).withMessage('Title must be at most 150 characters'),
    body('numQuestions').optional().isInt({ min: 1, max: 30 }).withMessage('Choose between 1 and 30 questions'),
    body('difficulty').optional().isArray({ min: 1, max: 4 }).withMessage('Choose a difficulty'),
    body('difficulty.*').optional().isIn(['easy', 'medium', 'hard', 'mix']).withMessage('Choose easy, medium, hard or mix'),
  ],
  validate,
  generateQuiz
);
router.post('/summary', aiLimiter, [documentIdRule, body('regenerate').optional().isBoolean()], validate, generateSummary);
router.post(
  '/chat',
  aiLimiter,
  [documentIdRule, body('question').isString().trim().isLength({ min: 1, max: 2000 }).withMessage('Questions must be 1–2000 characters')],
  validate,
  chat
);
router.get('/chat/:documentId', getChatHistory);
router.delete('/chat/:documentId', clearChatHistory);
router.post(
  '/explain',
  aiLimiter,
  [documentIdRule, body('concept').isString().trim().isLength({ min: 2, max: 300 }).withMessage('Concept must be 2–300 characters')],
  validate,
  explainConcept
);

export default router;
