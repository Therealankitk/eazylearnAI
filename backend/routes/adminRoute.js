import express from 'express';
import protect from '../middleware/auth.js';
import { isAdmin } from '../services/aiUsage.js';
import { getUsageReport } from '../controllers/aiUsageController.js';

const router = express.Router();
router.use(protect);
// Only accounts whose email is listed in ADMIN_EMAILS.
router.use((req, res, next) =>
  isAdmin(req.user) ? next() : res.status(403).json({ success: false, error: 'Not allowed', statusCode: 403 })
);

router.get('/ai-usage', getUsageReport);

export default router;
