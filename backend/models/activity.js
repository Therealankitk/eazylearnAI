import mongoose from 'mongoose';

export const ACTIVITY_TYPES = [
  'document_uploaded',
  'flashcards_generated',
  'flashcards_studied',
  'quiz_generated',
  'quiz_completed',
  'summary_generated',
  'concept_explained',
  'chat',
  'folder_created',
];

const activitySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    title: { type: String, required: true },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', default: null },
    flashcardSetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Flashcard', default: null },
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', default: null },
    folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

activitySchema.index({ userId: 1, updatedAt: -1 });

const Activity = mongoose.model('Activity', activitySchema);

export default Activity;
