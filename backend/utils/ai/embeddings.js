import env from '../../config/env.js';
import { getClient, withRetry, toAppError } from './gemini.js';
import { beforeAiCall, afterAiCall } from './usageContext.js';

const BATCH_SIZE = 100;
const MAX_CHARS = 8000;

const normalize = (vec) => {
  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return vec.map((v) => v / norm);
};

export const embedTexts = async (texts, taskType = 'RETRIEVAL_DOCUMENT', { title } = {}) => {
  const ai = getClient();
  const vectors = [];
  try {
    await beforeAiCall({ kind: 'embed' });
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE).map((t) => (t || ' ').slice(0, MAX_CHARS));
      const response = await withRetry(
        () =>
          ai.models.embedContent({
            model: env.embeddingModel,
            contents: batch,
            config: {
              taskType,
              outputDimensionality: env.embeddingDimensions,
              ...(title && taskType === 'RETRIEVAL_DOCUMENT' && { title }),
            },
          }),
        { retries: 5, baseDelay: 2000 }
      );
      afterAiCall({ kind: 'embed', model: env.embeddingModel });
      const embeddings = response.embeddings || [];
      if (embeddings.length !== batch.length) throw new Error('Embedding count mismatch');
      for (const e of embeddings) vectors.push(normalize(e.values));
    }
    return vectors;
  } catch (err) {
    throw toAppError(err, 'Failed to create embeddings');
  }
};

export const embedQuery = async (text) => (await embedTexts([text], 'RETRIEVAL_QUERY'))[0];

export const dot = (a, b) => {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) sum += a[i] * b[i];
  return sum;
};
