import env from '../../config/env.js';
import { generateJSON, uploadFile, deleteFile, createPartFromUri, createPartFromBase64 } from './gemini.js';

const SUPPORTED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif']);
const MIN_IMAGE_BYTES = 6 * 1024;
const MAX_IMAGE_BYTES = 7 * 1024 * 1024;
const MAX_IMAGES = 40;
const IMAGES_PER_CALL = 8;
const OCR_PAGES_PER_CALL = 12;
const MAX_OCR_PAGES = 300;

const VISUAL_SYSTEM = `You analyse visuals inside a student's study material so they can later be searched and quizzed on.
Describe ONLY what is actually visible. Never add outside knowledge or guess beyond what is shown.
For each meaningful visual (diagram, chart, graph, table, figure, flowchart, labelled illustration, formula image, screenshot with content):
- say what kind of visual it is,
- transcribe its title, labels, axis names, legend entries, key values and any text inside it,
- explain the relationships, trends, steps or structure it conveys.
Skip purely decorative content: logos, icons, backgrounds, borders, stock photos without information, repeated headers/footers.`;

const pdfVisualSchema = {
  type: 'object',
  properties: {
    visuals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          page: { type: 'integer', description: '1-based page number' },
          kind: { type: 'string', description: 'diagram, chart, table, figure, ...' },
          description: { type: 'string' },
        },
        required: ['page', 'kind', 'description'],
      },
    },
  },
  required: ['visuals'],
};

const ocrSchema = {
  type: 'object',
  properties: {
    pages: {
      type: 'array',
      items: {
        type: 'object',
        properties: { page: { type: 'integer' }, text: { type: 'string' } },
        required: ['page', 'text'],
      },
    },
  },
  required: ['pages'],
};

const imageSchema = {
  type: 'object',
  properties: {
    images: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer' },
          meaningful: { type: 'boolean' },
          kind: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['index', 'meaningful', 'kind', 'description'],
      },
    },
  },
  required: ['images'],
};

// Sends the whole PDF to Gemini (it natively sees both text and rendered pages) to
// capture diagrams, charts and tables, and optionally OCR scanned pages.
export const analyzePdf = async (filePath, { pageCount, needOcr }) => {
  const file = await uploadFile(filePath, 'application/pdf');
  const filePart = createPartFromUri(file.uri, file.mimeType);
  try {
    const result = { visuals: [], pages: [] };

    if (needOcr) {
      const lastPage = Math.min(pageCount || OCR_PAGES_PER_CALL, MAX_OCR_PAGES);
      for (let start = 1; start <= lastPage; start += OCR_PAGES_PER_CALL) {
        const end = Math.min(start + OCR_PAGES_PER_CALL - 1, lastPage);
        const data = await generateJSON({
          model: env.geminiVisionModel,
          system: 'You transcribe documents exactly. Output the readable text of each requested page in reading order. Do not summarise, translate or add anything.',
          contents: [filePart, `Transcribe the full text of pages ${start} to ${end} of this document.`],
          schema: ocrSchema,
        });
        for (const p of data?.pages || []) {
          if (p.text?.trim() && p.page >= start && p.page <= end) result.pages.push({ page: p.page, text: p.text });
        }
      }
    }

    const data = await generateJSON({
      model: env.geminiVisionModel,
      system: VISUAL_SYSTEM,
      contents: [
        filePart,
        'List every meaningful visual element in this document with its page number and a thorough, self-contained description. Return an empty list if there are none.',
      ],
      schema: pdfVisualSchema,
    });
    result.visuals = (data?.visuals || [])
      .filter((v) => v.description?.trim().length > 20)
      .map((v) => ({ page: Math.max(0, v.page || 0), kind: v.kind || 'figure', description: v.description.trim() }));

    return result;
  } finally {
    await deleteFile(file.name);
  }
};

const photoSchema = {
  type: 'object',
  properties: {
    text: { type: 'string', description: 'All readable text in the photo, in reading order' },
    visuals: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', description: 'diagram, chart, table, figure, ...' },
          description: { type: 'string' },
        },
        required: ['kind', 'description'],
      },
    },
  },
  required: ['text', 'visuals'],
};

// Reads a photo the user uploaded (notes, a textbook page, a whiteboard, a diagram): transcribes its
// text and describes its visuals in one request. The photo goes through the Files API like PDFs do.
export const analyzeImage = async (filePath, mimeType, { documentTitle = '' } = {}) => {
  const file = await uploadFile(filePath, mimeType);
  try {
    const data = await generateJSON({
      model: env.geminiVisionModel,
      system: `${VISUAL_SYSTEM}
You also transcribe text exactly: printed or handwritten, in reading order, keeping headings, lists and formulas. Do not summarise, translate or add anything.`,
      contents: [
        createPartFromUri(file.uri, file.mimeType),
        `This photo is the study material "${documentTitle}". Put all of its readable text in "text" (empty if there is none). List every meaningful visual (diagram, chart, table, figure) in "visuals" with a thorough, self-contained description; return an empty list if there are none.`,
      ],
      schema: photoSchema,
    });
    return {
      text: (data?.text || '').trim(),
      visuals: (data?.visuals || [])
        .filter((v) => v.description?.trim().length > 20)
        .map((v) => ({ page: 1, kind: v.kind || 'figure', description: v.description.trim() })),
    };
  } finally {
    await deleteFile(file.name);
  }
};

// Caption images pulled out of DOCX/PPTX packages.
export const describeImages = async (images, { pageLabel = 'Slide', documentTitle = '' } = {}) => {
  const candidates = images
    .filter((img) => SUPPORTED_IMAGE_TYPES.has(img.mimeType))
    .filter((img) => img.data.length >= MIN_IMAGE_BYTES && img.data.length <= MAX_IMAGE_BYTES)
    .slice(0, MAX_IMAGES);

  const visuals = [];
  for (let i = 0; i < candidates.length; i += IMAGES_PER_CALL) {
    const batch = candidates.slice(i, i + IMAGES_PER_CALL);
    const parts = [];
    batch.forEach((img, idx) => {
      const where = img.page ? ` (from ${pageLabel} ${img.page})` : '';
      parts.push(`Image ${idx}${where}${img.context ? ` — nearby text: "${img.context.slice(0, 300)}"` : ''}:`);
      parts.push(createPartFromBase64(img.data.toString('base64'), img.mimeType));
    });
    parts.push(
      `These images come from the study material "${documentTitle}". For each image index, decide whether it carries learning-relevant information and describe it thoroughly if it does.`
    );

    const data = await generateJSON({ model: env.geminiVisionModel, system: VISUAL_SYSTEM, contents: parts, schema: imageSchema });
    for (const item of data?.images || []) {
      const img = batch[item.index];
      if (!img || !item.meaningful || !item.description?.trim()) continue;
      visuals.push({ page: img.page || 0, kind: item.kind || 'image', description: item.description.trim() });
    }
  }
  return visuals;
};
