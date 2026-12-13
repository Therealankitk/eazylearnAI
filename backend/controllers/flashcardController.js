import mongoose from 'mongoose';
import Flashcard from '../models/flashcard.js';
import { findOwnedDocument } from './documentController.js';
import { logActivity } from '../utils/activity.js';
import { notFound } from '../utils/appError.js';

const documentPopulate = {
  path: 'documentId',
  select: 'title fileType folderId',
  populate: { path: 'folderId', select: 'name color' },
};

export const populateFlashcardSet = (query) => query.populate(documentPopulate).lean();

const findSetByCard = async (userId, cardId) => {
  if (!mongoose.isValidObjectId(cardId)) throw notFound('Flashcard');
  const set = await Flashcard.findOne({ 'cards._id': cardId, userId });
  if (!set) throw notFound('Flashcard');
  const card = set.cards.id(cardId);
  return { set, card };
};

// @route GET /api/flashcards
export const getAllFlashcardSets = async (req, res, next) => {
  try {
    const sets = await populateFlashcardSet(Flashcard.find({ userId: req.user._id }).sort({ updatedAt: -1 }));
    res.status(200).json({ success: true, count: sets.length, data: sets });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/flashcards/document/:documentId
export const getDocumentFlashcardSets = async (req, res, next) => {
  try {
    const doc = await findOwnedDocument(req.user._id, req.params.documentId);
    const sets = await populateFlashcardSet(
      Flashcard.find({ userId: req.user._id, documentId: doc._id }).sort({ createdAt: 1 })
    );
    res.status(200).json({ success: true, count: sets.length, data: sets });
  } catch (error) {
    next(error);
  }
};

// @route GET /api/flashcards/:id
export const getFlashcardSet = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Flashcard set');
    const set = await populateFlashcardSet(Flashcard.findOne({ _id: req.params.id, userId: req.user._id }));
    if (!set) throw notFound('Flashcard set');
    res.status(200).json({ success: true, data: set });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/flashcards/cards/:cardId/review
export const reviewFlashcard = async (req, res, next) => {
  try {
    const { set, card } = await findSetByCard(req.user._id, req.params.cardId);
    card.lastReviewed = new Date();
    card.reviewCount += 1;
    await set.save();

    const doc = await set.populate('documentId', 'title');
    await logActivity(
      req.user._id,
      'flashcards_studied',
      {
        title: `Studied flashcards — ${doc.documentId?.title || 'document'} (${set.title})`,
        documentId: set.documentId?._id || set.documentId,
        flashcardSetId: set._id,
      },
      { throttle: true }
    );

    res.status(200).json({ success: true, data: card });
  } catch (error) {
    next(error);
  }
};

// @route PUT /api/flashcards/cards/:cardId/star
export const toggleStarFlashcard = async (req, res, next) => {
  try {
    const { set, card } = await findSetByCard(req.user._id, req.params.cardId);
    card.isStarred = !card.isStarred;
    await set.save();
    res.status(200).json({ success: true, data: card, message: card.isStarred ? 'Added to favourites' : 'Removed from favourites' });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/flashcards/:id/reset
export const resetFlashcardProgress = async (req, res, next) => {
  try {
    const set = await Flashcard.findOne({ _id: req.params.id, userId: req.user._id });
    if (!set) throw notFound('Flashcard set');
    set.cards.forEach((c) => {
      c.reviewCount = 0;
      c.lastReviewed = null;
    });
    await set.save();
    res.status(200).json({ success: true, data: await populateFlashcardSet(Flashcard.findById(set._id)), message: 'Progress reset' });
  } catch (error) {
    next(error);
  }
};

// @route DELETE /api/flashcards/:id
export const deleteFlashcardSet = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Flashcard set');
    const set = await Flashcard.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!set) throw notFound('Flashcard set');
    res.status(200).json({ success: true, message: 'Flashcard set deleted' });
  } catch (error) {
    next(error);
  }
};
