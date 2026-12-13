import mongoose from 'mongoose';

const chatHistorySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true },
    messages: [
      {
        role: { type: String, enum: ['user', 'assistant'], required: true },
        content: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        sources: [
          {
            _id: false,
            chunkIndex: Number,
            pageNumber: Number,
            kind: String,
          },
        ],
        grounded: { type: Boolean, default: true },
      },
    ],
  },
  { timestamps: true }
);

chatHistorySchema.index({ userId: 1, documentId: 1 }, { unique: true });

const ChatHistory = mongoose.model('ChatHistory', chatHistorySchema);

export default ChatHistory;
