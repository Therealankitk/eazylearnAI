import mongoose from 'mongoose';

// One row per AI request (and per refused action), for credits and the usage report.
// `day` is the Pacific-time date, because Gemini's daily limits reset at midnight Pacific.
const aiCallSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    day: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, default: 'system' },
    documentId: { type: mongoose.Schema.Types.ObjectId, default: null },
    kind: { type: String, enum: ['gen', 'embed', 'blocked'], required: true }, // gen = 1 credit
    model: { type: String, default: null },
    pool: { type: Boolean, default: false }, // counts toward the app's daily pool
    reason: { type: String, default: null }, // why an action was refused
  },
  { versionKey: false }
);

aiCallSchema.index({ day: 1, kind: 1 });
aiCallSchema.index({ day: 1, userId: 1, kind: 1 });
// Keep 60 days of history.
aiCallSchema.index({ at: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

const AiCall = mongoose.model('AiCall', aiCallSchema);

export default AiCall;
