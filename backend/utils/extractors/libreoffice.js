import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const run = promisify(execFile);

const CANDIDATES = [
  process.env.SOFFICE_PATH,
  'soffice',
  'libreoffice',
  '/Applications/LibreOffice.app/Contents/MacOS/soffice',
  'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
].filter(Boolean);

let cached;

// LibreOffice is optional. When present it converts legacy .doc/.ppt files and
// gives Word/PowerPoint uploads a pixel-perfect PDF preview.
export const findSoffice = async () => {
  if (cached !== undefined) return cached;
  for (const bin of CANDIDATES) {
    try {
      await run(bin, ['--version'], { timeout: 15000 });
      cached = bin;
      return cached;
    } catch {
      // try next candidate
    }
  }
  cached = null;
  return cached;
};

export const convertToPdf = async (inputPath, outputPath) => {
  const soffice = await findSoffice();
  if (!soffice) throw new Error('LibreOffice is not installed');
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'eazylearn-'));
  try {
    await run(soffice, ['--headless', '--norestore', '--convert-to', 'pdf', '--outdir', outDir, inputPath], {
      timeout: 180000,
    });
    const produced = path.join(outDir, path.basename(inputPath, path.extname(inputPath)) + '.pdf');
    await fs.copyFile(produced, outputPath);
    return outputPath;
  } finally {
    await fs.rm(outDir, { recursive: true, force: true });
  }
};
