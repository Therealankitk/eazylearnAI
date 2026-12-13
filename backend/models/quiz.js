import mongoose from 'mongoose';

const quizSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Primary document (first selected) — used for colour coding and back-links.
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true },
    documentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Document' }],
    title: { type: String, required: true, trim: true, maxlength: 150 },
    questions: [
      {
        question: { type: String, required: true },
        options: {
          type: [String],
          required: true,
          validate: [(arr) => arr.length === 4, 'Must have exactly 4 options'],
        },
        correctAnswer: { type: String, required: true },
        explanation: { type: String, default: '' },
        difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
        source: { type: String, default: '' },
      },
    ],
    userAnswers: [
      {
        questionIndex: { type: Number, required: true },
        selectedAnswer: { type: String, default: null },
        isCorrect: { type: Boolean, required: true },
        answeredAt: { type: Date, default: Date.now },
      },
    ],
    score: { type: Number, default: 0 },
    correctCount: { type: Number, default: 0 },
    totalQuestions: { type: Number, required: true },
    completedAt: { type: Date, default: null },
    attempts: [
      {
        score: Number,
        correctCount: Number,
        completedAt: Date,
      },
    ],
    bestScore: { type: Number, default: null },
  },
  { timestamps: true }
);

quizSchema.index({ userId: 1, documentIds: 1 });
quizSchema.index({ userId: 1, createdAt: -1 });

const Quiz = mongoose.model('Quiz', quizSchema);

export default Quiz;
