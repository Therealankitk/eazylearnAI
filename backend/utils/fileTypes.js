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
};

export const MIME_BY_TYPE = {
  pdf: 'application/pdf',
  docx: FILE_TYPES.docx.mime[0],
  pptx: FILE_TYPES.pptx.mime[0],
  doc: 'application/msword',
  ppt: 'application/vnd.ms-powerpoint',
  txt: 'text/plain; charset=utf-8',
};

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
    default:
      return false;
  }
};
