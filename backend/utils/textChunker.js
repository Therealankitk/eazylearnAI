/**
 * Page-aware chunker. Input is a list of `{ page, text }` segments (PDF pages,
 * slides, or document sections); output chunks remember which pages they span
 * so answers can cite their source.
 */

export const cleanText = (text) =>
  (text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/([a-z])-\n([a-z])/g, '$1$2')
    .replace(/[ \t\f\v\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const wordCount = (s) => (s.match(/\S+/g) || []).length;

export const chunkSegments = (segments, { chunkWords = 320, overlapWords = 50 } = {}) => {
  const units = [];
  for (const seg of segments) {
    const cleaned = cleanText(seg.text);
    if (!cleaned) continue;
    // Merge very short lines (typical of PDF extraction) into paragraphs.
    const paragraphs = cleaned.split(/\n\s*\n/).flatMap((block) => {
      const lines = block.split('\n');
      const merged = [];
      let buf = '';
      for (const line of lines) {
        buf = buf ? `${buf} ${line}` : line;
        if (/[.!?:;]$/.test(line) || wordCount(buf) > 80) {
          merged.push(buf);
          buf = '';
        }
      }
      if (buf) merged.push(buf);
      return merged;
    });
    for (const p of paragraphs) {
      const words = p.split(/\s+/);
      if (words.length <= chunkWords) {
        units.push({ text: p, words: words.length, page: seg.page });
      } else {
        for (let i = 0; i < words.length; i += chunkWords - overlapWords) {
          const slice = words.slice(i, i + chunkWords);
          units.push({ text: slice.join(' '), words: slice.length, page: seg.page });
          if (i + chunkWords >= words.length) break;
        }
      }
    }
  }

  const chunks = [];
  let current = [];
  let count = 0;

  const emit = () => {
    if (!current.length) return;
    chunks.push({
      content: current.map((u) => u.text).join('\n'),
      pageNumber: current[0].page || 0,
      pageEnd: current[current.length - 1].page || 0,
      chunkIndex: chunks.length,
      kind: 'text',
    });
  };

  for (const unit of units) {
    if (count + unit.words > chunkWords && current.length) {
      emit();
      // Carry the tail of the previous chunk forward so ideas aren't cut mid-thought.
      const tail = [];
      let tailWords = 0;
      for (let i = current.length - 1; i >= 0 && tailWords < overlapWords; i--) {
        tail.unshift(current[i]);
        tailWords += current[i].words;
      }
      current = tailWords < chunkWords / 2 ? tail : [];
      count = current.reduce((s, u) => s + u.words, 0);
    }
    current.push(unit);
    count += unit.words;
  }
  emit();

  return chunks;
};

export const locationLabel = (pageLabel, chunk) => {
  if (!chunk.pageNumber) return chunk.kind === 'visual' ? 'Figure' : 'Document';
  if (chunk.pageEnd && chunk.pageEnd !== chunk.pageNumber) {
    return `${pageLabel}s ${chunk.pageNumber}–${chunk.pageEnd}`;
  }
  return `${pageLabel} ${chunk.pageNumber}`;
};
