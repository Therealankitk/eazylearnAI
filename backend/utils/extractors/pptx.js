import fs from 'fs/promises';
import path from 'path';
import JSZip from 'jszip';
import { decodeEntities, mimeFromName } from './common.js';

const slideNumber = (name) => Number(name.match(/slide(\d+)\.xml$/)?.[1] || 0);

const paragraphsFromXml = (xml) => {
  const paragraphs = [];
  for (const p of xml.match(/<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g) || []) {
    const runs = [...p.matchAll(/<a:t>([\s\S]*?)<\/a:t>|<a:t [^>]*>([\s\S]*?)<\/a:t>/g)].map((m) => m[1] ?? m[2] ?? '');
    const line = decodeEntities(runs.join('')).trim();
    if (line) paragraphs.push(line);
  }
  return paragraphs;
};

const parseRels = (xml) => {
  const rels = {};
  for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const tag = m[0];
    const id = tag.match(/Id="([^"]+)"/)?.[1];
    const target = tag.match(/Target="([^"]+)"/)?.[1];
    const type = tag.match(/Type="([^"]+)"/)?.[1] || '';
    if (id && target) rels[id] = { target, type };
  }
  return rels;
};

const resolveTarget = (target) => path.posix.normalize(path.posix.join('ppt/slides', target));

// Reads slides in order with their text, speaker notes and embedded pictures.
export const readPptx = async (filePath, { withImageData = true } = {}) => {
  const zip = await JSZip.loadAsync(await fs.readFile(filePath));
  const slideFiles = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => slideNumber(a) - slideNumber(b));

  const slides = [];
  for (const [i, name] of slideFiles.entries()) {
    const number = i + 1;
    const xml = await zip.file(name).async('string');
    const paragraphs = paragraphsFromXml(xml);
    const relsFile = zip.file(name.replace('slides/', 'slides/_rels/') + '.rels');
    const rels = relsFile ? parseRels(await relsFile.async('string')) : {};

    let notes = [];
    const images = [];
    for (const [id, rel] of Object.entries(rels)) {
      if (rel.type.endsWith('/notesSlide')) {
        const notesFile = zip.file(resolveTarget(rel.target));
        if (notesFile) {
          notes = paragraphsFromXml(await notesFile.async('string')).filter((t) => !/^\d+$/.test(t));
        }
      } else if (rel.type.endsWith('/image') && xml.includes(`r:embed="${id}"`)) {
        const mediaPath = resolveTarget(rel.target);
        const file = zip.file(mediaPath);
        if (!file) continue;
        images.push({
          mediaPath,
          mimeType: mimeFromName(mediaPath),
          ...(withImageData && { data: await file.async('nodebuffer') }),
        });
      }
    }
    slides.push({ number, paragraphs, notes, images });
  }
  return { zip, slides };
};

export const extractPptx = async (filePath) => {
  const { slides } = await readPptx(filePath);
  const segments = slides.map((s) => ({
    page: s.number,
    text: [...s.paragraphs, ...(s.notes.length ? ['Speaker notes: ' + s.notes.join(' ')] : [])].join('\n'),
  }));
  const seen = new Set();
  const images = [];
  for (const s of slides) {
    for (const img of s.images) {
      // Logos/backgrounds are usually the same media file reused on every slide.
      if (seen.has(img.mediaPath)) continue;
      seen.add(img.mediaPath);
      images.push({ data: img.data, mimeType: img.mimeType, page: s.number, context: s.paragraphs.slice(0, 3).join(' ') });
    }
  }
  return { segments, pageCount: slides.length, pageLabel: 'Slide', images };
};

export const readPptxMedia = async (filePath, mediaPath) => {
  if (!/^ppt\/media\/[\w.-]+$/.test(mediaPath)) return null;
  const zip = await JSZip.loadAsync(await fs.readFile(filePath));
  const file = zip.file(mediaPath);
  if (!file) return null;
  return { data: await file.async('nodebuffer'), mimeType: mimeFromName(mediaPath) };
};
