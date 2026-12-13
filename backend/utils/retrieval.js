import Chunk from '../models/chunk.js';
import { embedQuery, dot } from './ai/embeddings.js';
import { isAIConfigured } from './ai/gemini.js';
import { unpackEmbedding } from './vectors.js';

const STOP_WORDS = new Set(
  'a an and are as at be but by can do does for from has have how i in into is it its of on or that the their them then there these this those to was were what when where which who why will with you your about explain tell me describe define give list between'.split(
    ' '
  )
);

const tokenize = (text) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((t) => t.length > 1 && !STOP_WORDS.has(t));

// Small LRU so repeated questions on the same document don't reload every vector.
const CACHE_LIMIT = 25;
const cache = new Map();

const loadChunks = async (documentId) => {
  const key = String(documentId);
  if (cache.has(key)) {
    const value = cache.get(key);
    cache.delete(key);
    cache.set(key, value);
    return value;
  }
  const chunks = await Chunk.find({ documentId }).select('+embedding +embeddingScale').sort({ chunkIndex: 1 }).lean();
  const prepared = chunks.map((c) => ({
    ...c,
    embedding: unpackEmbedding(c.embedding, c.embeddingScale),
    tokens: tokenize(c.content),
  }));
  cache.set(key, prepared);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return prepared;
};

export const invalidateChunkCache = (documentId) => cache.delete(String(documentId));

const keywordScores = (chunks, queryTokens) => {
  if (!queryTokens.length) return chunks.map(() => 0);
  const N = chunks.length;
  const avgLen = chunks.reduce((s, c) => s + c.tokens.length, 0) / Math.max(N, 1) || 1;
  const df = new Map();
  for (const c of chunks) {
    for (const t of new Set(c.tokens)) df.set(t, (df.get(t) || 0) + 1);
  }
  const k1 = 1.4;
  const b = 0.75;
  const scores = chunks.map((c) => {
    const tf = new Map();
    for (const t of c.tokens) tf.set(t, (tf.get(t) || 0) + 1);
    let score = 0;
    for (const q of queryTokens) {
      const f = tf.get(q);
      if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(q) || 0) + 0.5) / ((df.get(q) || 0) + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * c.tokens.length) / avgLen)));
    }
    return score;
  });
  const max = Math.max(...scores, 0);
  return max > 0 ? scores.map((s) => s / max) : scores;
};

/**
 * Hybrid retrieval: semantic similarity (Gemini embeddings) blended with BM25
 * keyword scoring. Falls back to keyword-only when embeddings are unavailable.
 */
export const retrieve = async ({ documentIds, query, k = 6 }) => {
  const all = (await Promise.all(documentIds.map(loadChunks))).flat();
  if (!all.length || !query?.trim()) return { passages: [], topSimilarity: 0, semantic: false };

  let queryVector = null;
  if (isAIConfigured() && all.some((c) => c.embedding?.length)) {
    try {
      queryVector = await embedQuery(query);
    } catch (err) {
      console.warn('[retrieval] query embedding failed, using keyword search:', err.message);
    }
  }

  const kw = keywordScores(all, tokenize(query));
  const scored = all.map((c, i) => {
    const similarity = queryVector && c.embedding?.length ? dot(queryVector, c.embedding) : 0;
    const score = queryVector ? 0.8 * similarity + 0.2 * kw[i] : kw[i];
    return { c, similarity, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, k).filter((s) => s.score > 0);

  return {
    passages: top.map(({ c, similarity, score }) => ({
      documentId: c.documentId,
      chunkIndex: c.chunkIndex,
      content: c.content,
      pageNumber: c.pageNumber,
      pageEnd: c.pageEnd,
      kind: c.kind,
      similarity,
      score,
    })),
    topSimilarity: top[0]?.similarity || 0,
    semantic: Boolean(queryVector),
  };
};

/**
 * Builds a context that covers the whole document evenly within a character
 * budget — used for summaries, flashcards and quizzes so generation draws from
 * every part of the material, not only the beginning.
 */
export const buildCoverageContext = async (documentId, { budgetChars = 60000, pageLabel = 'Page' } = {}) => {
  const chunks = await Chunk.find({ documentId }).sort({ chunkIndex: 1 }).lean();
  if (!chunks.length) return '';
  const fmt = (c) => {
    const where = c.pageNumber ? `${pageLabel} ${c.pageNumber}` : 'Document';
    return c.kind === 'visual' ? `[${where} — visual]\n${c.content}` : `[${where}]\n${c.content}`;
  };

  const total = chunks.reduce((s, c) => s + c.content.length + 20, 0);
  if (total <= budgetChars) return chunks.map(fmt).join('\n\n');

  const avg = total / chunks.length;
  const take = Math.max(1, Math.floor(budgetChars / avg));
  const step = chunks.length / take;
  const picked = [];
  for (let i = 0; i < take; i++) picked.push(chunks[Math.floor(i * step)]);
  return picked.map(fmt).join('\n\n');
};
