import mongoose from 'mongoose';

export const FOLDER_COLORS = [
  '#6366F1', '#3B82F6', '#06B6D4', '#10B981', '#84CC16', '#EAB308',
  '#F97316', '#EF4444', '#EC4899', '#A855F7', '#8B5CF6', '#64748B',
];

const folderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: {
      type: String,
      required: [true, 'Please provide a folder name'],
      trim: true,
      maxlength: [60, 'Folder name must be at most 60 characters'],
    },
    color: {
      type: String,
      default: '#6366F1',
      match: [/^#[0-9A-Fa-f]{6}$/, 'Color must be a hex value like #6366F1'],
    },
  },
  { timestamps: true }
);

folderSchema.index({ userId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

const Folder = mongoose.model('Folder', folderSchema);

export default Folder;
