import mongoose from 'mongoose';

const { Binary } = mongoose.mongo;
const DTYPE_INT8 = 0x03;
const DTYPE_FLOAT32 = 0x27;

/**
 * Search embeddings are stored as compact int8 BSON vectors plus a per-chunk
 * scale. A 768-number embedding takes ~0.8 KB instead of ~10 KB as an array of
 * doubles, which makes a whole chunk about 4x smaller. The rounding error is far
 * below the differences that decide which passages rank first.
 */
export const packEmbedding = (values) => {
  let max = 0;
  for (const v of values) max = Math.max(max, Math.abs(v));
  const scale = max || 1;
  const quantized = new Int8Array(values.length);
  for (let i = 0; i < values.length; i++) quantized[i] = Math.round((values[i] / scale) * 127);
  return { embedding: Binary.fromInt8Array(quantized), embeddingScale: scale };
};

/** Returns a Float32Array for any stored format (int8 vector, float32 vector, or a legacy array). */
export const unpackEmbedding = (embedding, scale) => {
  if (!embedding) return null;
  if (Array.isArray(embedding)) return embedding.length ? Float32Array.from(embedding) : null;
  if (embedding._bsontype === 'Binary' && embedding.sub_type === Binary.SUBTYPE_VECTOR) {
    const dtype = embedding.buffer[0];
    if (dtype === DTYPE_INT8) {
      const quantized = embedding.toInt8Array();
      const factor = (scale || 1) / 127;
      const out = new Float32Array(quantized.length);
      for (let i = 0; i < quantized.length; i++) out[i] = quantized[i] * factor;
      return out;
    }
    if (dtype === DTYPE_FLOAT32) return embedding.toFloat32Array();
  }
  return null;
};

export const isLegacyEmbedding = (embedding) => Array.isArray(embedding);
