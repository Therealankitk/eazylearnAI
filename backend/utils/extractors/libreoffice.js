import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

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
      await run(bin, ['--version'], { timeout: 30000 });
      cached = bin;
      return cached;
    } catch {
      // try next candidate
    }
  }
  cached = null;
  return cached;
};

// One conversion at a time: LibreOffice is heavy, and small servers run out of memory with several at once.
let conversionChain = Promise.resolve();

const convertNow = async (soffice, inputPath, outputPath) => {
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'eazylearn-'));
  const outDir = path.join(workDir, 'out');
  try {
    await fs.mkdir(outDir);
    // A private, throw-away LibreOffice profile for every run. With the shared default profile a second
    // conversion (or the LibreOffice app being open on the same computer) makes soffice exit without a PDF.
    const profile = pathToFileURL(path.join(workDir, 'profile')).href;
    await run(
      soffice,
      [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--nolockcheck', '--convert-to', 'pdf', '--outdir', outDir, inputPath],
      { timeout: 180000 }
    );
    const produced = path.join(outDir, path.basename(inputPath, path.extname(inputPath)) + '.pdf');
    const stat = await fs.stat(produced).catch(() => null);
    if (!stat?.size) throw new Error('LibreOffice did not produce a PDF');
    await fs.copyFile(produced, outputPath);
    return outputPath;
  } finally {
    await fs.rm(workDir, { recursive: true, force: true });
  }
};

export const convertToPdf = async (inputPath, outputPath) => {
  const soffice = await findSoffice();
  if (!soffice) throw new Error('LibreOffice is not installed');
  const job = conversionChain.then(() => convertNow(soffice, inputPath, outputPath));
  conversionChain = job.catch(() => {});
  return job;
};
