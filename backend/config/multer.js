import multer from 'multer';
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import env from './env.js';
import { detectFileType } from '../utils/fileTypes.js';
import { AppError } from '../utils/appError.js';

// Uploads are staged in the OS temp folder, then stored in R2 by the controller.
const stagingDir = path.join(env.tempDir, 'uploads');
fs.mkdirSync(stagingDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, stagingDir),
  filename: (req, file, cb) => {
    // Never trust the client filename on disk.
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  // multer decodes multipart filenames as latin1; restore UTF-8 names.
  file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
  if (detectFileType(file.originalname)) return cb(null, true);
  cb(new AppError('Unsupported file type. Upload a PDF, Word (.docx), PowerPoint (.pptx), text file or a photo (JPG, PNG, WEBP).', 400));
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.maxFileSizeMb * 1024 * 1024, files: 1 },
});

export default upload;
