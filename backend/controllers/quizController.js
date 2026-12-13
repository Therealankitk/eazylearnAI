import mongoose from 'mongoose';
import Quiz from '../models/quiz.js';
import { findOwnedDocument } from './documentController.js';
import { logActivity } from '../utils/activity.js';
import { AppError, notFound } from '../utils/appError.js';

const documentsPopulate = {
  path: 'documentIds',
  select: 'title fileType folderId',
  populate: { path: 'folderId', select: 'name color' },
};

const LIST_FIELDS = 'title documentId documentIds totalQuestions score correctCount completedAt bestScore attempts createdAt updatedAt';

const normalizeQuiz = (quiz) => {
  const q = quiz.toObject ? quiz.toObject() : quiz;
  // Legacy quizzes only had a single documentId.
  if (!q.documentIds?.length && q.documentId) q.documentIds = [q.documentId];
  q.documents = (q.documentIds || []).filter((d) => d && d.title);
  q.attemptCount = q.attempts?.length || 0;
  return q;
};

const findOwnedQuiz = async (userId, id) => {
  if (!mongoose.isValidObjectId(id)) throw notFound('Quiz');
  const quiz = await Quiz.findOne({ _id: id, userId });
  if (!quiz) throw notFound('Quiz');
  return quiz;
};

// @route GET /api/quizzes
export const getAllQuizzes = async (req, res, next) => {
  try {
    const quizzes = await Quiz.find({ userId: req.user._id }).select(LIST_FIELDS).populate(documentsPopulate).sort({ createdAt: -1 }).lean();
    res.status(200).json({ success: true, count: quizzes.length, data: quizzes.map(normalizeQuiz) });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/quizzes/document/:documentId
export const getDocumentQuizzes = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.documentId);
    const quizzes = await Quiz.find({ userId: req.user._id, $or: [{ documentIds: doc._id }, { documentId: doc._id }] })
      .select(LIST_FIELDS)
      .populate(documentsPopulate)
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, count: quizzes.length, data: quizzes.map(normalizeQuiz) });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/quizzes/:id — answers are hidden until the quiz is submitted.
export const getQuizById = async (req, res, next) => {
  try {
    const quiz = await findOwnedQuiz(req.user._id, req.params.id);
    await quiz.populate(documentsPopulate);
    const data = normalizeQuiz(quiz);
    if (!quiz.completedAt) {
      data.questions = data.questions.map(({ _id, question, options, difficulty }) => ({ _id, question, options, difficulty }));
      delete data.userAnswers;
    }
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/quizzes/:id/submit  { answers: [{ questionIndex, selectedAnswer }] }
export const submitQuiz = async (req, res, next) => {
  try {
    const { answers } = req.body;
    const quiz = await findOwnedQuiz(req.user._id, req.params.id);
    if (quiz.completedAt) throw new AppError('This quiz has already been submitted. Retake it to try again.', 400);

    const byIndex = new Map();
    for (const a of answers) {
      const idx = Number(a?.questionIndex);
      if (Number.isInteger(idx) && idx >= 0 && idx < quiz.questions.length) byIndex.set(idx, a.selectedAnswer ?? null);
    }

    let correctCount = 0;
    quiz.userAnswers = quiz.questions.map((question, idx) => {
      const selected = byIndex.get(idx);
      const valid = typeof selected === 'string' && question.options.includes(selected) ? selected : null;
      const isCorrect = valid !== null && valid === question.correctAnswer;
      if (isCorrect) correctCount++;
      return { questionIndex: idx, selectedAnswer: valid, isCorrect, answeredAt: new Date() };
    });

    const score = Math.round((correctCount / quiz.questions.length) * 100);
    quiz.score = score;
    quiz.correctCount = correctCount;
    quiz.completedAt = new Date();
    quiz.attempts.push({ score, correctCount, completedAt: quiz.completedAt });
    quiz.bestScore = Math.max(quiz.bestScore ?? 0, score);
    await quiz.save();

    await logActivity(req.user._id, 'quiz_completed', {
      title: `Scored ${score}% on "${quiz.title}"`,
      documentId: quiz.documentId,
      quizId: quiz._id,
      meta: { score },
    });

    res.status(200).json({
      success: true,
      data: { quizId: quiz._id, score, correctCount, totalQuestions: quiz.questions.length },
      message: 'Quiz submitted',
    });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/quizzes/:id/results
export const getQuizResults = async (req, res, next) => {
  try {
    const quiz = await findOwnedQuiz(req.user._id, req.params.id);
    if (!quiz.completedAt) throw new AppError('This quiz has not been completed yet', 400);
    await quiz.populate(documentsPopulate);
    const data = normalizeQuiz(quiz);

    const results = quiz.questions.map((q, index) => {
      const ua = quiz.userAnswers.find((a) => a.questionIndex === index);
      return {
        questionIndex: index,
        question: q.question,
        options: q.options,
        correctAnswer: q.correctAnswer,
        selectedAnswer: ua?.selectedAnswer ?? null,
        isCorrect: Boolean(ua?.isCorrect),
        explanation: q.explanation,
        difficulty: q.difficulty,
        source: q.source,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        quiz: {
          _id: data._id,
          title: data.title,
          documents: data.documents,
          score: data.score,
          correctCount: data.correctCount ?? results.filter((r) => r.isCorrect).length,
          totalQuestions: data.totalQuestions,
          completedAt: data.completedAt,
          bestScore: data.bestScore,
          attempts: data.attempts,
        },
        results,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/quizzes/:id/retake
export const retakeQuiz = async (req, res, next) => {
  try {
    const quiz = await findOwnedQuiz(req.user._id, req.params.id);
    quiz.userAnswers = [];
    quiz.score = 0;
    quiz.correctCount = 0;
    quiz.completedAt = null;
    await quiz.save();
    res.status(200).json({ success: true, message: 'Quiz reset — good luck!' });
  } catch (error) {
    next(error);
  }
};

// @route DELETE /api/quizzes/:id
export const deleteQuiz = async (req, res, next) => {
  try {
    const quiz = await findOwnedQuiz(req.user._id, req.params.id);
    await quiz.deleteOne();
    res.status(200).json({ success: true, message: 'Quiz deleted' });
  } catch (error) {
    next(error);
  }
};
