import path from 'path';

export const FILE_TYPES = {
  pdf: { ext: ['.pdf'], mime: ['application/pdf'], label: 'PDF' },
  docx: {
    ext: ['.docx'],
    mime: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    label: 'Word',
  },
  pptx: {
    ext: ['.pptx'],
    mime: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    label: 'PowerPoint',
  },
  doc: { ext: ['.doc'], mime: ['application/msword'], label: 'Word (legacy)', legacy: true },
  ppt: { ext: ['.ppt'], mime: ['application/vnd.ms-powerpoint'], label: 'PowerPoint (legacy)', legacy: true },
  txt: { ext: ['.txt', '.md'], mime: ['text/plain', 'text/markdown'], label: 'Text' },
  image: { ext: ['.png', '.jpg', '.jpeg', '.webp'], mime: ['image/png', 'image/jpeg', 'image/webp'], label: 'Photo' },
};

export const MIME_BY_TYPE = {
  pdf: 'application/pdf',
  docx: FILE_TYPES.docx.mime[0],
  pptx: FILE_TYPES.pptx.mime[0],
  doc: 'application/msword',
  ppt: 'application/vnd.ms-powerpoint',
  txt: 'text/plain; charset=utf-8',
  image: 'image/jpeg',
};

const IMAGE_MIME_BY_EXT = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

const imageMimeFromSignature = (buffer) => {
  if (!buffer || buffer.length < 12) return null;
  const hex = buffer.subarray(0, 8).toString('hex');
  if (hex.startsWith('89504e470d0a1a0a')) return 'image/png';
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
};

// MIME type to store and serve a file with. Photos can be PNG, JPEG or WebP: their real format
// (from the first bytes) wins over the extension, so a renamed photo is still served correctly.
export const mimeForFile = (type, originalName, buffer) =>
  type === 'image'
    ? imageMimeFromSignature(buffer) || IMAGE_MIME_BY_EXT[path.extname(originalName || '').toLowerCase()] || MIME_BY_TYPE.image
    : MIME_BY_TYPE[type];

// Browsers report inconsistent MIME types for Office files, so the extension is authoritative.
export const detectFileType = (originalName) => {
  const ext = path.extname(originalName || '').toLowerCase();
  for (const [type, def] of Object.entries(FILE_TYPES)) {
    if (def.ext.includes(ext)) return type;
  }
  return null;
};

// Magic-byte check so renamed files can't sneak through.
export const verifyFileSignature = (buffer, type) => {
  if (!buffer || buffer.length < 4) return false;
  const hex = buffer.subarray(0, 8).toString('hex');
  switch (type) {
    case 'pdf':
      return buffer.subarray(0, 5).toString() === '%PDF-';
    case 'docx':
    case 'pptx':
      return hex.startsWith('504b0304');
    case 'doc':
    case 'ppt':
      return hex.startsWith('d0cf11e0a1b11ae1');
    case 'txt':
      return !buffer.subarray(0, 1024).includes(0);
    case 'image':
      return Boolean(imageMimeFromSignature(buffer));
    default:
      return false;
  }
};
