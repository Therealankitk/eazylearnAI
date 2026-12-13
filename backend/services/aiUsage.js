import env from '../config/env.js';
import AiCall from '../models/aiCall.js';
import User from '../models/user.js';
import { AppError } from '../utils/appError.js';
import { aiOutForToday } from '../utils/ai/gemini.js';
import { setAiUsageHooks, runWithAiContext } from '../utils/ai/usageContext.js';

/*
 * AI credits: fair use of the app's shared daily Gemini quota (the "pool").
 *
 *  - 1 credit = 1 request to a text model. Embedding requests are logged but don't cost credits.
 *  - Every user has a daily allowance (AI_USER_DAILY_CREDITS).
 *  - Quiet: while the app has used less than AI_QUIET_PERCENT of the pool, anyone may go past
 *    their allowance. Busy: after that, users past their allowance wait until the reset.
 *  - Reserve: the last AI_RESERVE_PERCENT of the pool is kept for chat; uploads, summaries,
 *    flashcards and quizzes pause until the reset.
 *  - Days follow Pacific time, because Gemini's daily limits reset at midnight Pacific.
 *
 * Checks happen just before an action's first Gemini call, so anything served without the
 * AI (a saved summary, a reused upload) is free, and an action that has started always finishes.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
export const BIG_ACTIONS = new Set(['upload', 'reprocess', 'flashcards', 'quiz', 'summary']);
const PAUSED_LABEL = {
  upload: 'new uploads',
  reprocess: 'document processing',
  flashcards: 'new flashcard sets',
  quiz: 'new quizzes',
  summary: 'new summaries',
};
const CODES = { allowance: 'AI_ALLOWANCE', reserve: 'AI_RESERVE', 'day-over': 'AI_DAY_OVER' };

// ------------------------------------------------------------------ time
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
export const pacificDay = (date = new Date()) => dayFormat.format(date);

const msUntilReset = () => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hourCycle: 'h23',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date());
  const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
  return DAY_MS - ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000;
};

const inWords = (ms) => {
  const mins = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
};

// ------------------------------------------------------------------ pool
const poolModels = () => new Map(env.aiModelLimits.filter((m) => m.model !== env.embeddingModel).map((m) => [m.model, m.limit]));
export const poolSize = () => [...poolModels().values()].reduce((a, b) => a + b, 0);

// Today's counts, kept in memory and loaded from the database after a restart or a new day.
const today = { day: null, poolUsed: null, users: new Map() };
const freshDay = () => {
  const day = pacificDay();
  if (today.day !== day) Object.assign(today, { day, poolUsed: null, users: new Map() });
  return day;
};

const poolUsedToday = async () => {
  const day = freshDay();
  if (today.poolUsed === null) {
    const count = await AiCall.countDocuments({ day, kind: 'gen', pool: true });
    if (today.day === day && today.poolUsed === null) today.poolUsed = count;
  }
  return today.poolUsed ?? 0;
};

const creditsToday = async (userId) => {
  if (!userId) return 0;
  const day = freshDay();
  const key = String(userId);
  if (!today.users.has(key)) {
    const count = await AiCall.countDocuments({ day, userId, kind: 'gen' });
    if (today.day === day && !today.users.has(key)) today.users.set(key, count);
  }
  return today.users.get(key) ?? 0;
};

const recordCall = (ctx, { kind, model }) => {
  const day = freshDay();
  const inPool = kind === 'gen' && poolModels().has(model);
  if (kind === 'gen') {
    if (inPool && today.poolUsed !== null) today.poolUsed += 1;
    const key = ctx?.userId ? String(ctx.userId) : null;
    if (key && today.users.has(key)) today.users.set(key, today.users.get(key) + 1);
    if (ctx) ctx.credits += 1;
  }
  if (ctx) ctx.calls += 1;
  AiCall.create({
    day,
    userId: ctx?.userId || null,
    action: ctx?.action || 'system',
    documentId: ctx?.documentId || null,
    kind,
    model,
    pool: inPool,
  }).catch((err) => console.error('[ai-usage] could not save a usage record:', err.message));
};

// ------------------------------------------------------------------ rules
export const usageStatus = async (userId) => {
  const [credits, poolUsed] = await Promise.all([creditsToday(userId), poolUsedToday()]);
  const pool = poolSize();
  const allowance = env.aiUserDailyCredits;
  const busy = pool > 0 && poolUsed >= (pool * env.aiQuietPercent) / 100;
  const reserve = pool > 0 && poolUsed >= pool - (pool * env.aiReservePercent) / 100;

  let reason = null;
  if (env.aiLimitsEnabled) {
    if (aiOutForToday()) reason = 'day-over';
    else if (credits >= allowance && busy) reason = 'allowance';
    else if (reserve) reason = 'reserve';
  }
  const canCreate = !reason;
  const canChat = !reason || reason === 'reserve';
  return {
    day: today.day,
    credits,
    allowance,
    remaining: Math.max(0, allowance - credits),
    canChat,
    canCreate,
    reason,
    zone: reserve ? 'reserve' : busy ? 'busy' : 'quiet',
    // The bar shows from 80% of the allowance, or whenever something is paused.
    showMeter: env.aiLimitsEnabled && (credits >= allowance * 0.8 || !canCreate),
    resetsAt: new Date(Date.now() + msUntilReset()).toISOString(),
    enforced: env.aiLimitsEnabled,
    poolUsed,
    pool,
  };
};

const refusalMessage = (reason, action) => {
  const when = inWords(msUntilReset());
  if (reason === 'day-over') return `The app has reached today's AI limit. AI features are back in about ${when}.`;
  if (reason === 'allowance') return `You've used today's AI credits. They refresh in about ${when}.`;
  const what = PAUSED_LABEL[action] || 'this';
  return `Creating ${what} is paused for the rest of today so chat stays available for everyone. It's back in about ${when}; you can still ask questions in chat.`;
};

/** Throws a friendly 429 if this user may not start this action right now. */
export const assertAiAllowed = async (userId, action) => {
  if (!env.aiLimitsEnabled) return;
  const status = await usageStatus(userId);
  if (status.canCreate || (!BIG_ACTIONS.has(action) && status.canChat)) return;
  AiCall.create({ day: freshDay(), userId: userId || null, action, kind: 'blocked', reason: status.reason }).catch(() => {});
  throw new AppError(refusalMessage(status.reason, action), 429, { code: CODES[status.reason], resetsAt: status.resetsAt });
};

setAiUsageHooks({
  before: async (ctx) => {
    if (!ctx || ctx.approved) return;
    if (ctx.refusal) throw ctx.refusal;
    if (ctx.checked) return;
    ctx.checked = true;
    try {
      await assertAiAllowed(ctx.userId, ctx.action);
    } catch (err) {
      ctx.refusal = err; // later calls in the same action are refused too
      throw err;
    }
  },
  after: (ctx, info) => recordCall(ctx, info),
});

// ------------------------------------------------------------------ middleware
/** Runs the rest of the request as one AI action, e.g. aiAction('chat'). */
export const aiAction = (action) => (req, res, next) => {
  const ctx = { userId: req.user?._id || null, action, documentId: req.body?.documentId || null };
  res.on('finish', () => {
    if (ctx.calls) console.log(`[ai] ${action} by ${req.user?.username || 'unknown'}: ${ctx.credits} credit(s), ${ctx.calls} request(s)`);
  });
  runWithAiContext(ctx, () => next());
};

/** Refuses before the request body is read, for actions that are processed later (uploads). */
export const aiGate = (action) => async (req, res, next) => {
  try {
    await assertAiAllowed(req.user?._id, action);
    next();
  } catch (err) {
    next(err);
  }
};

export const isAdmin = (user) => Boolean(user?.email) && env.adminEmails.includes(String(user.email).toLowerCase());

// ------------------------------------------------------------------ report (admin page)
export const usageReport = async (days = 7) => {
  const n = Math.min(Math.max(parseInt(days, 10) || 7, 1), 30);
  const now = Date.now();
  const dayKeys = [...new Set(Array.from({ length: n }, (_, i) => pacificDay(new Date(now - i * DAY_MS))))];
  const calls = await AiCall.find({ day: { $in: dayKeys } }).select('day userId action kind model pool reason -_id').lean();
  const todayKey = dayKeys[0];
  const todays = calls.filter((c) => c.day === todayKey);

  const limits = new Map(env.aiModelLimits.map((m) => [m.model, m.limit]));
  const pool = poolModels();
  const models = new Map();
  for (const [model] of limits) models.set(model, { model, kind: model === env.embeddingModel ? 'embed' : 'gen', calls: 0 });
  const actions = new Map();
  const blocked = {};
  const users = new Map();
  for (const c of todays) {
    if (c.kind === 'blocked') {
      blocked[c.reason || 'other'] = (blocked[c.reason || 'other'] || 0) + 1;
      continue;
    }
    const m = models.get(c.model) || models.set(c.model, { model: c.model, kind: c.kind, calls: 0 }).get(c.model);
    m.calls += 1;
    const a = actions.get(c.action) || actions.set(c.action, { action: c.action, credits: 0, embeds: 0 }).get(c.action);
    if (c.kind === 'gen') a.credits += 1;
    else a.embeds += 1;
    if (c.kind === 'gen' && c.userId) {
      const key = String(c.userId);
      const u = users.get(key) || users.set(key, { userId: key, credits: 0, actions: {} }).get(key);
      u.credits += 1;
      u.actions[c.action] = (u.actions[c.action] || 0) + 1;
    }
  }

  const top = [...users.values()].sort((a, b) => b.credits - a.credits).slice(0, 10);
  const people = await User.find({ _id: { $in: top.map((u) => u.userId) } }).select('username email').lean();
  const byId = new Map(people.map((p) => [String(p._id), p]));

  const history = dayKeys.map((day) => {
    const rows = calls.filter((c) => c.day === day);
    const gen = rows.filter((c) => c.kind === 'gen');
    return {
      day,
      credits: gen.length,
      poolCalls: gen.filter((c) => c.pool).length,
      embeds: rows.filter((c) => c.kind === 'embed').length,
      blocked: rows.filter((c) => c.kind === 'blocked').length,
      activeUsers: new Set(gen.filter((c) => c.userId).map((c) => String(c.userId))).size,
    };
  });

  const poolUsed = history[0].poolCalls;
  const size = poolSize();
  return {
    day: todayKey,
    resetsAt: new Date(now + msUntilReset()).toISOString(),
    pool: size,
    poolUsed,
    zone: size && poolUsed >= size - (size * env.aiReservePercent) / 100 ? 'reserve' : size && poolUsed >= (size * env.aiQuietPercent) / 100 ? 'busy' : 'quiet',
    aiOutForToday: aiOutForToday(),
    settings: {
      enforced: env.aiLimitsEnabled,
      allowance: env.aiUserDailyCredits,
      quietPercent: env.aiQuietPercent,
      reservePercent: env.aiReservePercent,
    },
    models: [...models.values()]
      .map((m) => ({ ...m, limit: limits.get(m.model) ?? null, inPool: pool.has(m.model) }))
      .sort((a, b) => Number(b.inPool) - Number(a.inPool) || (b.limit || 0) - (a.limit || 0) || b.calls - a.calls),
    actions: [...actions.values()].sort((a, b) => b.credits - a.credits || b.embeds - a.embeds),
    blocked,
    topUsers: top.map((u) => ({
      ...u,
      username: byId.get(u.userId)?.username || '(deleted user)',
      email: byId.get(u.userId)?.email || '',
    })),
    history,
  };
};
