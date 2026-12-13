import express from 'express';
import { body } from 'express-validator';
import { register, login, logout, logoutAll, getProfile, updateProfile, changePassword } from '../controllers/authController.js';
import protect from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { authLimiter, resetLimiter } from '../middleware/security.js';
import { forgotPassword, checkResetToken, resetPassword } from '../controllers/passwordController.js';

const router = express.Router();

const usernameRule = (field) =>
  field
    .trim()
    .isLength({ min: 3, max: 30 })
    .withMessage('Username must be 3–30 characters')
    .matches(/^[a-zA-Z0-9_.-]+$/)
    .withMessage('Username can only contain letters, numbers, dots, dashes and underscores');

const passwordRule = (field) =>
  field
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be at least 8 characters')
    .matches(/[A-Za-z]/)
    .withMessage('Password must contain a letter')
    .matches(/\d/)
    .withMessage('Password must contain a number');

const emailRule = (field) => field.trim().isEmail().withMessage('Please provide a valid email').toLowerCase();

router.post(
  '/register',
  authLimiter,
  [usernameRule(body('username')), emailRule(body('email')), passwordRule(body('password'))],
  validate,
  register
);

router.post(
  '/login',
  authLimiter,
  [
    body('identifier').trim().notEmpty().withMessage('Enter your email or username'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  validate,
  login
);

router.post('/forgot-password', resetLimiter, [emailRule(body('email'))], validate, forgotPassword);
router.post('/reset-password/check', [body('token').isString().withMessage('Invalid link')], validate, checkResetToken);
router.post(
  '/reset-password',
  authLimiter,
  [body('token').isString().notEmpty().withMessage('This reset link is incomplete. Please open it again from the email.'), passwordRule(body('password'))],
  validate,
  resetPassword
);

router.post('/logout', logout);
router.post('/logout-all', protect, logoutAll);
router.get('/me', protect, getProfile);
router.put(
  '/profile',
  protect,
  [usernameRule(body('username').optional()), emailRule(body('email').optional())],
  validate,
  updateProfile
);
router.post(
  '/change-password',
  protect,
  authLimiter,
  [body('currentPassword').notEmpty().withMessage('Enter your current password'), passwordRule(body('newPassword'))],
  validate,
  changePassword
);

export default router;
