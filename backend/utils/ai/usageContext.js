import { AsyncLocalStorage } from 'node:async_hooks';

/*
 * Tracks which user and which action every Gemini call belongs to, without passing
 * that information through every function. Each AI action (a chat message, a quiz,
 * processing an upload…) runs inside a context; the Gemini helpers report each real
 * call to the usage service (services/aiUsage.js), which counts credits and can
 * refuse the action before its first call.
 */
const storage = new AsyncLocalStorage();
let hooks = { before: null, after: null };

export const setAiUsageHooks = (next) => {
  hooks = { ...hooks, ...next };
};

/** Runs fn inside an AI usage context: { userId, action, documentId?, approved? }. */
export const runWithAiContext = (ctx, fn) => {
  ctx.calls ??= 0;
  ctx.credits ??= 0;
  return storage.run(ctx, fn);
};

export const currentAiContext = () => storage.getStore() || null;

/** Called right before a request to Gemini. Throws when the action isn't allowed right now. */
export const beforeAiCall = async (info) => {
  if (hooks.before) await hooks.before(currentAiContext(), info);
};

/** Called after Gemini answered (a request Google counts against the daily quota). */
export const afterAiCall = (info) => {
  try {
    hooks.after?.(currentAiContext(), info);
  } catch (err) {
    console.error('[ai-usage] could not record a call:', err.message);
  }
};
