import mongoose from 'mongoose';

// Retrieval unit for RAG. Kept out of the Document so large books never
// approach MongoDB's 16MB document limit.
const chunkSchema = new mongoose.Schema({
  documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  chunkIndex: { type: Number, required: true },
  kind: { type: String, enum: ['text', 'visual'], default: 'text' },
  content: { type: String, required: true },
  pageNumber: { type: Number, default: 0 },
  pageEnd: { type: Number, default: 0 },
  // Compact int8 vector (see utils/vectors.js); older chunks may still hold a plain array.
  embedding: { type: mongoose.Schema.Types.Mixed, default: undefined, select: false },
  embeddingScale: { type: Number, default: undefined, select: false },
});

chunkSchema.index({ documentId: 1, chunkIndex: 1 });

const Chunk = mongoose.model('Chunk', chunkSchema);

export default Chunk;
