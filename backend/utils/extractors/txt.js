import fs from 'fs/promises';

const SECTION_WORDS = 450;

export const extractTxt = async (filePath) => {
  const text = (await fs.readFile(filePath, 'utf8')).replace(/^\uFEFF/, '');
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const segments = [];
  let current = [];
  let words = 0;
  for (const p of paragraphs) {
    current.push(p);
    words += p.split(/\s+/).length;
    if (words >= SECTION_WORDS) {
      segments.push({ page: segments.length + 1, text: current.join('\n\n') });
      current = [];
      words = 0;
    }
  }
  if (current.length) segments.push({ page: segments.length + 1, text: current.join('\n\n') });
  return { segments, pageCount: segments.length, pageLabel: 'Section', images: [] };
};
