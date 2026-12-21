import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
    title: {
      type: String,
      required: [true, 'Please provide a document title'],
      trim: true,
      maxlength: [150, 'Title must be at most 150 characters'],
    },
    fileName: { type: String, required: true },
    storedName: { type: String, required: true },
    fileType: { type: String, enum: ['pdf', 'docx', 'pptx', 'doc', 'ppt', 'txt', 'image'], required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    // PDF rendition of .doc/.ppt/.docx/.pptx (only when LibreOffice is installed).
    previewName: { type: String, default: null },
    extractedText: { type: String, default: '', select: false },
    pageCount: { type: Number, default: 0 },
    pageLabel: { type: String, enum: ['Page', 'Slide', 'Section'], default: 'Page' },
    chunkCount: { type: Number, default: 0 },
    visualCount: { type: Number, default: 0 },
    embedded: { type: Boolean, default: false },
    // "<embedding model>:<dimensions>" used for this document's search data.
    embeddingModel: { type: String, default: null },
    // SHA-256 of the uploaded file; identical uploads reuse an earlier result.
    contentHash: { type: String, default: null },
    // The original file is no longer in storage ('storage-cleanup' = removed to free space, 'missing' = not found).
    // Study data (chunks, flashcards, quizzes, chat) is kept; the user can re-upload the file.
    fileRemoved: { type: Boolean, default: false },
    fileRemovedReason: { type: String, enum: ['storage-cleanup', 'missing', null], default: null },
    fileRemovedAt: { type: Date, default: null },
    summary: { type: String, default: '' },
    summaryGeneratedAt: { type: Date, default: null },
    uploadDate: { type: Date, default: Date.now },
    lastAccessed: { type: Date, default: Date.now },
    status: { type: String, enum: ['processing', 'ready', 'failed'], default: 'processing' },
    processingStage: { type: String, default: 'queued' },
    processingError: { type: String, default: '' },
    warnings: { type: [String], default: [] },
  },
  { timestamps: true }
);

documentSchema.index({ userId: 1, uploadDate: -1 });
documentSchema.index({ userId: 1, folderId: 1 });
documentSchema.index({ contentHash: 1, status: 1 });
documentSchema.index({ fileRemoved: 1, lastAccessed: 1 });

const Document = mongoose.model('Document', documentSchema);

export default Document;
