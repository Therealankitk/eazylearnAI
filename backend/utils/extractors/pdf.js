import fs from 'fs/promises';
import { PDFParse } from 'pdf-parse';

export const extractPdf = async (filePath) => {
  const data = await fs.readFile(filePath);
  const parser = new PDFParse({ data: new Uint8Array(data) });
  try {
    const result = await parser.getText({ pageJoiner: '' });
    const segments = (result.pages || []).map((p) => ({ page: p.num, text: p.text || '' }));
    return {
      segments,
      pageCount: result.total || segments.length,
      pageLabel: 'Page',
      images: [],
      visionPdfPath: filePath,
    };
  } catch (error) {
    console.error('[pdf] parse error:', error.message);
    if (/password/i.test(error.message)) throw new Error('This PDF is password-protected. Remove the password and upload it again.');
    throw new Error('Could not read this PDF. The file may be corrupted.');
  } finally {
    await parser.destroy().catch(() => {});
  }
};
