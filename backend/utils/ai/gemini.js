import { GoogleGenAI, createPartFromUri, createPartFromBase64 } from '@google/genai';
import env from '../../config/env.js';
import { AppError } from '../appError.js';
import { beforeAiCall, afterAiCall } from './usageContext.js';

let client = null;

export const isAIConfigured = () => Boolean(env.geminiApiKey);

export const getClient = () => {
  if (!env.geminiApiKey) {
    throw new AppError('AI is not configured yet. Add GEMINI_API_KEY to backend/.env and restart the server.', 503);
  }
  if (!client) client = new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
};

export { createPartFromUri, createPartFromBase64 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const statusOf = (err) => err?.status ?? err?.code ?? err?.response?.status;

const isRetryable = (err) => {
  const status = statusOf(err);
  if ([408, 429, 500, 502, 503, 504].includes(status)) return true;
  return /RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE|ECONNRESET|ETIMEDOUT|fetch failed|socket hang up/i.test(err?.message || '');
};

export const toAppError = (err, fallback = 'The AI service failed to respond. Please try again.') => {
  if (err instanceof AppError) return err;
  const status = statusOf(err);
  const msg = err?.message || '';
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return new AppError('The AI usage limit was reached. Please wait a minute and try again.', 429);
  }
  if (/API key not valid|API_KEY_INVALID|permission denied|PERMISSION_DENIED/i.test(msg) || status === 403) {
    return new AppError('The Gemini API key was rejected. Check GEMINI_API_KEY in backend/.env.', 502);
  }
  if (status === 404 || /not found for API version|is not found|NOT_FOUND/i.test(msg)) {
    return new AppError('The configured Gemini model is unavailable. Check GEMINI_MODEL in backend/.env.', 502);
  }
  console.error('[ai] error:', msg);
  return new AppError(fallback, 502);
};

const isQuotaError = (err) => statusOf(err) === 429 || /RESOURCE_EXHAUSTED/i.test(err?.message || '');
// A used-up daily quota won't recover within seconds, so retrying it only keeps the user waiting.
const isDailyQuotaError = (err) => isQuotaError(err) && /PerDay|per day|daily/i.test(err?.message || '');
const isOverloaded = (err) => statusOf(err) === 503 || /UNAVAILABLE|overloaded/i.test(err?.message || '');
const isModelMissing = (err) =>
  statusOf(err) === 404 || /not found for API version|is not found|NOT_FOUND/i.test(err?.message || '');

// `retryQuota: false` gives up immediately on a quota error so another model can be tried instead.
export const withRetry = async (fn, { retries = 3, baseDelay = 1500, retryQuota = true } = {}) => {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === retries || !isRetryable(err) || isDailyQuotaError(err) || (!retryQuota && isQuotaError(err))) break;
      const delay = baseDelay * 2 ** attempt + Math.random() * 500;
      console.warn(`[ai] transient error (${statusOf(err) || err.message}); retrying in ${Math.round(delay)}ms`);
      await sleep(delay);
    }
  }
  throw lastError;
};

// ------------------------------------------------------------ model fallback
// Each Gemini model has its own quota. When one is used up, requests move to the
// next model in GEMINI_FALLBACK_MODELS and the exhausted one is skipped until its
// limit resets (about a minute, or midnight Pacific time for daily limits).
const unavailableUntil = new Map();
// Models whose daily quota is used up, until midnight Pacific.
const dailyOutUntil = new Map();

/** True when every configured model has reported its daily quota used up. */
export const aiOutForToday = () =>
  [...new Set([env.geminiModel, ...env.geminiFallbackModels])].every((m) => (dailyOutUntil.get(m) || 0) > Date.now());

const msUntilPacificMidnight = () => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hourCycle: 'h23',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date());
  const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
  const elapsed = ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000;
  return 24 * 60 * 60 * 1000 - elapsed + 60 * 1000;
};

const quotaPause = (err) => {
  const msg = String(err?.message || '');
  if (isDailyQuotaError(err)) return { ms: msUntilPacificMidnight(), daily: true };
  const retryDelay = msg.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
  return { ms: retryDelay ? Math.ceil(Number(retryDelay[1]) * 1000) + 1000 : 60 * 1000, daily: false };
};

const pauseModel = (model, ms, reason) => {
  unavailableUntil.set(model, Date.now() + ms);
  console.warn(`[ai] ${model}: ${reason}; skipping it for ~${Math.max(1, Math.round(ms / 60000))} min`);
};

const modelChain = (preferred) => {
  const models = [...new Set([preferred, ...env.geminiFallbackModels])];
  const available = models.filter((m) => (unavailableUntil.get(m) || 0) <= Date.now());
  return available.length ? available : [preferred];
};

const withModelFallback = async (preferred, run) => {
  const chain = modelChain(preferred);
  let lastError;
  for (const [i, model] of chain.entries()) {
    const isLast = i === chain.length - 1;
    try {
      return await run(model, { retryQuota: isLast });
    } catch (err) {
      lastError = err;
      if (isQuotaError(err)) {
        const { ms, daily } = quotaPause(err);
        if (daily) dailyOutUntil.set(model, Date.now() + ms);
        if (chain.length > 1) pauseModel(model, ms, daily ? 'daily quota used up' : 'per-minute quota reached');
      } else if (isLast) {
        break;
      } else if (isModelMissing(err)) {
        pauseModel(model, 10 * 60 * 1000, 'model not available to this API key');
      } else if (isOverloaded(err)) {
        pauseModel(model, 30 * 1000, 'model overloaded');
      } else {
        throw err;
      }
      if (!isLast) console.warn(`[ai] switching to ${chain[i + 1]}`);
    }
  }
  throw lastError;
};

const extractText = (response) => {
  const text = response?.text;
  if (text && text.trim()) return text.trim();
  const reason = response?.candidates?.[0]?.finishReason || response?.promptFeedback?.blockReason;
  throw new AppError(
    reason && reason !== 'STOP'
      ? `The AI could not produce a response (${reason}). Try rephrasing your request.`
      : 'The AI returned an empty response. Please try again.',
    502
  );
};

export const generateText = async ({ system, contents, model = env.geminiModel, maxOutputTokens, fallbackError }) => {
  try {
    const ai = getClient();
    await beforeAiCall({ kind: 'gen' });
    return await withModelFallback(model, async (activeModel, retryOptions) => {
      const response = await withRetry(
        () =>
          ai.models.generateContent({
            model: activeModel,
            contents,
            config: {
              ...(system && { systemInstruction: system }),
              ...(maxOutputTokens && { maxOutputTokens }),
            },
          }),
        retryOptions
      );
      afterAiCall({ kind: 'gen', model: activeModel });
      return extractText(response);
    });
  } catch (err) {
    throw toAppError(err, fallbackError);
  }
};

const parseJSON = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const start = cleaned.search(/[[{]/);
    const end = Math.max(cleaned.lastIndexOf('}'), cleaned.lastIndexOf(']'));
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error('Invalid JSON from model');
  }
};

export const generateJSON = async ({ system, contents, schema, model = env.geminiModel, fallbackError }) => {
  try {
    const ai = getClient();
    await beforeAiCall({ kind: 'gen' });
    return await withModelFallback(model, async (activeModel, retryOptions) => {
      // One extra attempt on malformed JSON, which occasionally happens on very long outputs.
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await withRetry(
          () =>
            ai.models.generateContent({
              model: activeModel,
              contents,
              config: {
                ...(system && { systemInstruction: system }),
                responseMimeType: 'application/json',
                responseJsonSchema: schema,
              },
            }),
          retryOptions
        );
        afterAiCall({ kind: 'gen', model: activeModel });
        try {
          return parseJSON(extractText(response));
        } catch (err) {
          if (attempt === 1 || err instanceof AppError) throw err;
          console.warn('[ai] malformed JSON response, retrying');
        }
      }
    });
  } catch (err) {
    throw toAppError(err, fallbackError);
  }
};

export const uploadFile = async (filePath, mimeType) => {
  const ai = getClient();
  let file = await withRetry(() => ai.files.upload({ file: filePath, config: { mimeType } }));
  const deadline = Date.now() + 120000;
  while (file.state === 'PROCESSING' && Date.now() < deadline) {
    await sleep(2000);
    file = await ai.files.get({ name: file.name });
  }
  if (file.state === 'FAILED') throw new Error('Gemini could not process the uploaded file');
  return file;
};

export const deleteFile = async (name) => {
  try {
    await getClient().files.delete({ name });
  } catch {
    // Uploaded files expire automatically after 48h.
  }
};
