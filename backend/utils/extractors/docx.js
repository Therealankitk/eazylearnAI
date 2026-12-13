import mammoth from 'mammoth';
import { decodeEntities } from './common.js';

const SECTION_WORDS = 450;

// Convert to HTML (keeps headings, lists and image positions), then derive text
// sections so each embedded image knows which section it belongs to.
export const extractDocx = async (filePath) => {
  const images = [];
  const { value: html } = await mammoth.convertToHtml(
    { path: filePath },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const index = images.length;
        const data = Buffer.from(await image.read('base64'), 'base64');
        images.push({ data, mimeType: image.contentType, page: 0, context: '' });
        return { src: `eazylearn-img-${index}` };
      }),
    }
  );

  const text = decodeEntities(
    html
      .replace(/<img[^>]*src="eazylearn-img-(\d+)"[^>]*>/g, '\n[[IMG:$1]]\n')
      .replace(/<\/(p|h[1-6]|li|tr|table|blockquote)>/g, '\n')
      .replace(/<br\s*\/?>/g, '\n')
      .replace(/<\/t[dh]>/g, ' | ')
      .replace(/<[^>]+>/g, '')
  );

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const segments = [];
  let current = [];
  let words = 0;
  const flush = () => {
    if (current.length) segments.push({ page: segments.length + 1, text: current.join('\n') });
    current = [];
    words = 0;
  };

  for (const line of lines) {
    const imgMatch = line.match(/^\[\[IMG:(\d+)\]\]$/);
    if (imgMatch) {
      const img = images[Number(imgMatch[1])];
      if (img) {
        img.page = segments.length + 1;
        img.context = current.slice(-2).join(' ');
      }
      continue;
    }
    current.push(line);
    words += line.split(/\s+/).length;
    if (words >= SECTION_WORDS) flush();
  }
  flush();

  return { segments, pageCount: segments.length, pageLabel: 'Section', images };
};

export const docxToHtml = async (filePath) => {
  const { value } = await mammoth.convertToHtml({ path: filePath });
  return value;
};
