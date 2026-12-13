import Activity from '../models/activity.js';

const THROTTLE_MS = 60 * 60 * 1000;

/**
 * Records a user activity for the dashboard feed and study streak.
 * `throttle` merges repeated events (e.g. many chat messages) into one entry per hour.
 */
export const logActivity = async (userId, type, data = {}, { throttle = false } = {}) => {
  try {
    if (throttle) {
      const recent = await Activity.findOne({
        userId,
        type,
        ...(data.documentId && { documentId: data.documentId }),
        ...(data.flashcardSetId && { flashcardSetId: data.flashcardSetId }),
        updatedAt: { $gte: new Date(Date.now() - THROTTLE_MS) },
      });
      if (recent) {
        recent.title = data.title || recent.title;
        recent.meta = { ...(recent.meta || {}), ...(data.meta || {}), count: (recent.meta?.count || 1) + 1 };
        recent.markModified('meta');
        await recent.save();
        return;
      }
    }
    await Activity.create({ userId, type, ...data });
  } catch (err) {
    console.warn('[activity] failed to log:', err.message);
  }
};
