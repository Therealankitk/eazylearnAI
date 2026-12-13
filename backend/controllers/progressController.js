import mongoose from 'mongoose';
import Document from '../models/document.js';
import Folder from '../models/folder.js';
import Flashcard from '../models/flashcard.js';
import Quiz from '../models/quiz.js';
import Activity from '../models/activity.js';

const validTimeZone = (tz) => {
  try {
    if (!tz) return 'UTC';
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
};

const dayKey = (date, timeZone) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

const computeStreak = (days, timeZone) => {
  const set = new Set(days);
  const DAY = 24 * 60 * 60 * 1000;
  let cursor = Date.now();
  // A streak is still alive if today has no activity yet but yesterday did.
  if (!set.has(dayKey(new Date(cursor), timeZone))) cursor -= DAY;
  let streak = 0;
  while (set.has(dayKey(new Date(cursor), timeZone))) {
    streak++;
    cursor -= DAY;
  }
  return streak;
};

// @route GET /api/progress/dashboard?tz=Asia/Kolkata
export const getDashboard = async (req, res, next) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user._id);
    const timeZone = validTimeZone(req.query.tz);
    const since = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);

    const [docStats, folderCount, cardStats, quizStats, activeDays, recent, recentDocuments, upNext] = await Promise.all([
      Document.aggregate([{ $match: { userId } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      Folder.countDocuments({ userId }),
      Flashcard.aggregate([
        { $match: { userId } },
        { $unwind: '$cards' },
        {
          $group: {
            _id: null,
            sets: { $addToSet: '$_id' },
            total: { $sum: 1 },
            reviewed: { $sum: { $cond: [{ $gt: ['$cards.reviewCount', 0] }, 1, 0] } },
            starred: { $sum: { $cond: ['$cards.isStarred', 1, 0] } },
          },
        },
        { $project: { sets: { $size: '$sets' }, total: 1, reviewed: 1, starred: 1 } },
      ]),
      Quiz.aggregate([
        { $match: { userId } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            completed: { $sum: { $cond: [{ $gt: [{ $size: { $ifNull: ['$attempts', []] } }, 0] }, 1, 0] } },
            avgBest: { $avg: '$bestScore' },
          },
        },
      ]),
      Activity.aggregate([
        { $match: { userId, updatedAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$updatedAt', timezone: timeZone } }, n: { $sum: 1 } } },
      ]),
      Activity.find({ userId })
        .sort({ updatedAt: -1 })
        .limit(12)
        .populate({ path: 'documentId', select: 'title folderId', populate: { path: 'folderId', select: 'name color' } })
        .lean(),
      Document.find({ userId })
        .sort({ lastAccessed: -1 })
        .limit(4)
        .select('title fileType fileSize pageCount pageLabel status lastAccessed folderId')
        .populate('folderId', 'name color')
        .lean(),
      Quiz.find({ userId, completedAt: null })
        .sort({ createdAt: -1 })
        .limit(3)
        .select('title totalQuestions createdAt documentId attempts bestScore')
        .populate({ path: 'documentId', select: 'title folderId', populate: { path: 'folderId', select: 'color' } })
        .lean(),
    ]);

    const byStatus = Object.fromEntries(docStats.map((d) => [d._id, d.n]));
    const totalDocuments = docStats.reduce((s, d) => s + d.n, 0);
    const cards = cardStats[0] || { sets: 0, total: 0, reviewed: 0, starred: 0 };
    const quizzes = quizStats[0] || { total: 0, completed: 0, avgBest: null };
    const flashcardSetCount = await Flashcard.countDocuments({ userId });

    const activityByDay = Object.fromEntries(activeDays.map((d) => [d._id, d.n]));
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const key = dayKey(new Date(Date.now() - i * 24 * 60 * 60 * 1000), timeZone);
      last7.push({ date: key, count: activityByDay[key] || 0 });
    }

    res.status(200).json({
      success: true,
      data: {
        overview: {
          totalDocuments,
          readyDocuments: byStatus.ready || 0,
          processingDocuments: byStatus.processing || 0,
          totalFolders: folderCount,
          totalFlashcardSets: flashcardSetCount,
          totalFlashcards: cards.total,
          reviewedFlashcards: cards.reviewed,
          starredFlashcards: cards.starred,
          totalQuizzes: quizzes.total,
          completedQuizzes: quizzes.completed,
          averageScore: quizzes.avgBest === null ? null : Math.round(quizzes.avgBest),
          studyStreak: computeStreak(Object.keys(activityByDay), timeZone),
        },
        weeklyActivity: last7,
        recentDocuments: recentDocuments.map((d) => ({
          _id: d._id,
          title: d.title,
          fileType: d.fileType,
          fileSize: d.fileSize,
          pageCount: d.pageCount,
          pageLabel: d.pageLabel,
          status: d.status,
          lastAccessed: d.lastAccessed,
          folder: d.folderId ? { _id: d.folderId._id, name: d.folderId.name, color: d.folderId.color } : null,
        })),
        upNextQuizzes: upNext.map((q) => ({
          _id: q._id,
          title: q.title,
          totalQuestions: q.totalQuestions,
          createdAt: q.createdAt,
          attempted: (q.attempts?.length || 0) > 0,
          documentTitle: q.documentId?.title || null,
          folderColor: q.documentId?.folderId?.color || null,
        })),
        recentActivity: recent.map((a) => ({
          _id: a._id,
          type: a.type,
          title: a.title,
          documentId: a.documentId?._id || null,
          documentTitle: a.documentId?.title || null,
          folderColor: a.documentId?.folderId?.color || null,
          flashcardSetId: a.flashcardSetId,
          quizId: a.quizId,
          folderId: a.folderId,
          meta: a.meta,
          timestamp: a.updatedAt,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};
