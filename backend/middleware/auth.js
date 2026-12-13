import crypto from 'crypto';
import Session from '../models/session.js';
import User from '../models/user.js';
import env from '../config/env.js';

export const SESSION_COOKIE = 'el_session';
const DAY_MS = 24 * 60 * 60 * 1000;

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// ------------------------------------------------------------ login cache
// Remembers recent logins for a short time so most requests skip the two database
// reads (session + user). Each request still gets its own fresh document objects,
// and logouts, password changes and profile changes clear the entries right away.
const CACHE_TTL_MS = 30 * 1000;
const CACHE_MAX = 5000;
const loginCache = new Map(); // tokenHash -> { session, user, cachedAt }

const rememberLogin = (tokenHash, session, user) => {
  loginCache.delete(tokenHash);
  loginCache.set(tokenHash, { session: session.toObject(), user: user.toObject(), cachedAt: Date.now() });
  if (loginCache.size > CACHE_MAX) loginCache.delete(loginCache.keys().next().value);
};

const cachedLogin = (tokenHash) => {
  const entry = loginCache.get(tokenHash);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > CACHE_TTL_MS) {
    loginCache.delete(tokenHash);
    return null;
  }
  // The password is never loaded for logins, so the rebuilt user excludes it the same way.
  return { session: Session.hydrate(entry.session), user: User.hydrate(entry.user, { password: 0 }) };
};

/** Drops cached logins for a user (all of them, or all except one session). */
export const forgetUserLogins = (userId, { exceptSessionId } = {}) => {
  for (const [key, entry] of loginCache) {
    if (String(entry.user._id) !== String(userId)) continue;
    if (exceptSessionId && String(entry.session._id) === String(exceptSessionId)) continue;
    loginCache.delete(key);
  }
};

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.cookieSecure || env.cookieSameSite === 'none',
  sameSite: env.cookieSameSite,
  path: '/',
  maxAge: env.sessionTtlDays * DAY_MS,
});

export const createSession = async (res, user, req) => {
  const token = crypto.randomBytes(32).toString('base64url');
  await Session.create({
    userId: user._id,
    tokenHash: hashToken(token),
    userAgent: (req.get('user-agent') || '').slice(0, 300),
    ip: req.ip || '',
    expiresAt: new Date(Date.now() + env.sessionTtlDays * DAY_MS),
  });
  res.cookie(SESSION_COOKIE, token, cookieOptions());
};

export const destroySession = async (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    loginCache.delete(hashToken(token));
    await Session.deleteOne({ tokenHash: hashToken(token) });
  }
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(), maxAge: undefined });
};

export const destroyOtherSessions = (userId, keepSessionId) => {
  forgetUserLogins(userId, { exceptSessionId: keepSessionId });
  return Session.deleteMany({ userId, ...(keepSessionId ? { _id: { $ne: keepSessionId } } : {}) });
};

const unauthorized = (res, error = 'Not authorized. Please log in.') =>
  res.status(401).json({ success: false, error, statusCode: 401 });

const protect = async (req, res, next) => {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) return unauthorized(res);

    const tokenHash = hashToken(token);
    const cached = cachedLogin(tokenHash);
    const session = cached?.session || (await Session.findOne({ tokenHash }));
    if (!session || session.expiresAt < new Date()) {
      loginCache.delete(tokenHash);
      res.clearCookie(SESSION_COOKIE, { ...cookieOptions(), maxAge: undefined });
      return unauthorized(res, 'Your session has expired. Please log in again.');
    }

    const user = cached?.user || (await User.findById(session.userId));
    if (!user) {
      await session.deleteOne();
      return unauthorized(res, 'User not found');
    }

    // Sliding expiry: refresh once the session is past half its lifetime.
    const now = Date.now();
    const halfLife = (env.sessionTtlDays * DAY_MS) / 2;
    let sessionUpdated = false;
    if (session.expiresAt.getTime() - now < halfLife) {
      session.expiresAt = new Date(now + env.sessionTtlDays * DAY_MS);
      session.lastUsedAt = new Date(now);
      await session.save();
      sessionUpdated = true;
      res.cookie(SESSION_COOKIE, token, cookieOptions());
    } else if (now - session.lastUsedAt.getTime() > 5 * 60 * 1000) {
      session.lastUsedAt = new Date(now);
      await session.save();
      sessionUpdated = true;
    }
    // Cache after a database read or a session update; a cache hit keeps the entry's original age.
    if (!cached || sessionUpdated) rememberLogin(tokenHash, session, user);

    req.user = user;
    req.session = session;
    next();
  } catch (error) {
    next(error);
  }
};

export default protect;
