import Flashcard from '../models/flashcard.js';
import Quiz from '../models/quiz.js';
import ChatHistory from '../models/chatHistory.js';
import env from '../config/env.js';
import * as ai from '../services/aiService.js';
import { retrieve, buildCoverageContext } from '../utils/retrieval.js';
import { findOwnedDocument } from './documentController.js';
import { logActivity } from '../utils/activity.js';
import { AppError } from '../utils/appError.js';
import { populateFlashcardSet } from './flashcardController.js';

const HISTORY_TURNS = 8;

const clampInt = (value, min, max, fallback) => {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

// @route POST /api/ai/generate-flashcards  { documentId, count? }
export const generateFlashcards = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.body.documentId, { ready: true });
    const count = clampInt(req.body.count, 5, 30, 10);

    const existing = await Flashcard.find({ userId: req.user._id, documentId: doc._id }).select('cards.question title').lean();
    if (existing.length >= env.maxFlashcardSetsPerDocument) {
      throw new AppError(
        `You can create up to ${env.maxFlashcardSetsPerDocument} flashcard sets per document. Delete a set to generate a new one.`,
        400
      );
    }

    const context = await buildCoverageContext(doc._id, { budgetChars: 80000, pageLabel: doc.pageLabel });
    const avoidQuestions = existing.flatMap((s) => s.cards.map((c) => c.question)).slice(-150);
    const cards = await ai.generateFlashcards({ title: doc.title, context, count, avoidQuestions });
    if (!cards.length) throw new AppError('The AI could not create flashcards from this document. Please try again.', 502);

    const usedNumbers = existing.map((s) => Number(s.title?.match(/Set (\d+)/)?.[1] || 0));
    const setNumber = Math.max(0, ...usedNumbers) + 1;

    const set = await Flashcard.create({
      userId: req.user._id,
      documentId: doc._id,
      title: `Set ${setNumber}`,
      cards,
    });

    await logActivity(req.user._id, 'flashcards_generated', {
      title: `Generated ${cards.length} flashcards for "${doc.title}"`,
      documentId: doc._id,
      flashcardSetId: set._id,
    });

    res.status(201).json({
      success: true,
      data: await populateFlashcardSet(Flashcard.findById(set._id)),
      message: `${cards.length} flashcards created`,
    });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/ai/generate-quiz  { documentIds | documentId, title?, numQuestions? }
export const generateQuiz = async (req, res, next) => {
  try {
    const rawIds = Array.isArray(req.body.documentIds) ? req.body.documentIds : [req.body.documentId].filter(Boolean);
    const ids = [...new Set(rawIds.map(String))];
    if (!ids.length) throw new AppError('Select at least one document', 400);
    if (ids.length > env.maxDocumentsPerQuiz) throw new AppError(`Select up to ${env.maxDocumentsPerQuiz} documents`, 400);

    const numQuestions = clampInt(req.body.numQuestions, 1, env.maxQuizQuestions, 5);
    // Chosen levels (any of easy/medium/hard); "mix" or nothing keeps the usual blend of all three.
    const picked = Array.isArray(req.body.difficulty) ? req.body.difficulty : [];
    const difficulties = picked.includes('mix') ? [] : ['easy', 'medium', 'hard'].filter((d) => picked.includes(d));
    const docs = [];
    for (const id of ids) docs.push(await findOwnedDocument(req.user._id, id, { ready: true }));

    const perDocBudget = Math.floor(120000 / docs.length);
    const materials = [];
    for (const doc of docs) {
      materials.push({ title: doc.title, context: await buildCoverageContext(doc._id, { budgetChars: perDocBudget, pageLabel: doc.pageLabel }) });
    }

    const questions = await ai.generateQuiz({ materials, numQuestions, difficulties });
    if (!questions.length) throw new AppError('The AI could not create quiz questions from this material. Please try again.', 502);

    const defaultTitle = docs.length === 1 ? `${docs[0].title} — Quiz` : `Mixed quiz: ${docs.map((d) => d.title).join(', ')}`;
    const title = ((req.body.title || '').trim() || defaultTitle).slice(0, 150);

    const quiz = await Quiz.create({
      userId: req.user._id,
      documentId: docs[0]._id,
      documentIds: docs.map((d) => d._id),
      title,
      questions,
      totalQuestions: questions.length,
    });

    await logActivity(req.user._id, 'quiz_generated', {
      title: `Created quiz "${title}"`,
      documentId: docs[0]._id,
      quizId: quiz._id,
    });

    res.status(201).json({
      success: true,
      data: { _id: quiz._id, title: quiz.title, totalQuestions: quiz.totalQuestions, createdAt: quiz.createdAt },
      message:
        questions.length < numQuestions
          ? `Quiz created with ${questions.length} questions (the material supported fewer than ${numQuestions}).`
          : 'Quiz created',
    });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/ai/summary  { documentId, regenerate? }
export const generateSummary = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.body.documentId, { ready: true });
    if (doc.summary && !req.body.regenerate) {
      return res.status(200).json({
        success: true,
        data: { documentId: doc._id, title: doc.title, summary: doc.summary, generatedAt: doc.summaryGeneratedAt, cached: true },
      });
    }

    const context = await buildCoverageContext(doc._id, { budgetChars: 150000, pageLabel: doc.pageLabel });
    const summary = await ai.generateSummary({ title: doc.title, context, pageLabel: doc.pageLabel });

    doc.summary = summary;
    doc.summaryGeneratedAt = new Date();
    await doc.save();
    await logActivity(req.user._id, 'summary_generated', { title: `Summarised "${doc.title}"`, documentId: doc._id });

    res.status(200).json({
      success: true,
      data: { documentId: doc._id, title: doc.title, summary, generatedAt: doc.summaryGeneratedAt, cached: false },
      message: 'Summary generated',
    });
  } catch (error) {
    next(error);
  }
};

const toSources = (passages) =>
  passages.map((p) => ({ chunkIndex: p.chunkIndex, pageNumber: p.pageNumber, kind: p.kind }));

// @route POST /api/ai/chat  { documentId, question }
export const chat = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.body.documentId, { ready: true });
    const question = req.body.question.trim();

    let history = await ChatHistory.findOne({ userId: req.user._id, documentId: doc._id });
    if (!history) history = new ChatHistory({ userId: req.user._id, documentId: doc._id, messages: [] });

    const recent = history.messages.slice(-HISTORY_TURNS).map((m) => ({ role: m.role, content: m.content }));
    // Short follow-ups ("why?", "give an example") need the previous question to retrieve well.
    const lastUser = [...recent].reverse().find((m) => m.role === 'user');
    const retrievalQuery = question.split(/\s+/).length < 8 && lastUser ? `${lastUser.content}\n${question}` : question;

    const { passages } = await retrieve({ documentIds: [doc._id], query: retrievalQuery, k: 8 });
    const { answer, grounded } = await ai.answerQuestion({
      title: doc.title,
      pageLabel: doc.pageLabel,
      question,
      history: recent,
      passages,
    });

    const userMessage = { role: 'user', content: question, timestamp: new Date() };
    const assistantMessage = {
      role: 'assistant',
      content: answer,
      timestamp: new Date(),
      sources: grounded ? toSources(passages.slice(0, 5)) : [],
      grounded,
    };
    history.messages.push(userMessage, assistantMessage);
    if (history.messages.length > 400) history.messages = history.messages.slice(-400);
    await history.save();

    await logActivity(
      req.user._id,
      'chat',
      { title: `Chatted with "${doc.title}"`, documentId: doc._id },
      { throttle: true }
    );

    const saved = history.messages.slice(-2);
    res.status(200).json({ success: true, data: { userMessage: saved[0], assistantMessage: saved[1], pageLabel: doc.pageLabel } });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/ai/chat/:documentId
export const getChatHistory = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.documentId);
    const history = await ChatHistory.findOne({ userId: req.user._id, documentId: doc._id }).select('messages').lean();
    res.status(200).json({ success: true, data: history?.messages || [] });
  } catch (error) {
    next(error);
  }
};

// @route DELETE /api/ai/chat/:documentId
export const clearChatHistory = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.documentId);
    await ChatHistory.deleteOne({ userId: req.user._id, documentId: doc._id });
    res.status(200).json({ success: true, message: 'Chat cleared' });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/ai/explain  { documentId, concept }
export const explainConcept = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.body.documentId, { ready: true });
    const concept = req.body.concept.trim();
    const { passages } = await retrieve({ documentIds: [doc._id], query: concept, k: 8 });
    const { answer, grounded } = await ai.explainConcept({
      title: doc.title,
      pageLabel: doc.pageLabel,
      concept,
      passages,
    });

    if (grounded) {
      await logActivity(req.user._id, 'concept_explained', { title: `Explored "${concept}" in "${doc.title}"`, documentId: doc._id });
    }

    res.status(200).json({
      success: true,
      data: { concept, explanation: answer, grounded, sources: grounded ? toSources(passages.slice(0, 5)) : [], pageLabel: doc.pageLabel },
    });
  } catch (error) {
    next(error);
  }
};
