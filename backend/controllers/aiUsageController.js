import { usageStatus, usageReport, isAdmin } from '../services/aiUsage.js';

// @route GET /api/ai/usage — the signed-in user's AI credits for today
export const getMyUsage = async (req, res, next) => {
  try {
    const { pool, poolUsed, zone, ...status } = await usageStatus(req.user._id);
    res.status(200).json({ success: true, data: { ...status, isAdmin: isAdmin(req.user) } });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/admin/ai-usage?days=7 — app-wide report (ADMIN_EMAILS only)
export const getUsageReport = async (req, res, next) => {
  try {
    res.status(200).json({ success: true, data: await usageReport(req.query.days) });
  } catch (error) {
    next(error);
  }
};
