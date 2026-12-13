import express from 'express';
import { body } from 'express-validator';
import { contactUs } from '../controllers/supportController.js';
import protect from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { contactLimiter } from '../middleware/security.js';

const router = express.Router();
router.use(protect);

router.post(
  '/contact',
  contactLimiter,
  [
    body('name').isString().trim().isLength({ min: 1, max: 80 }).withMessage('Please enter your name (up to 80 characters)'),
    body('email').isString().trim().isEmail().withMessage('Please enter a valid email address').isLength({ max: 254 }),
    body('message').isString().trim().isLength({ min: 10, max: 5000 }).withMessage('Please write a message between 10 and 5000 characters'),
  ],
  validate,
  contactUs
);

export default router;
