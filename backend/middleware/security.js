import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import env from '../config/env.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Visitor IP for rate limits. Behind a CDN (Render puts Cloudflare in front) req.ip can be the CDN's
// address, which would make many users share one limit; CLIENT_IP_HEADER names the header with the real IP.
const clientIp = (req) => {
  const fromHeader = env.clientIpHeader && String(req.get(env.clientIpHeader) || '').split(',')[0].trim();
  return ipKeyGenerator(fromHeader || req.ip || '');
};

// CSRF defence in depth (on top of SameSite=Lax cookies): reject state-changing
// browser requests that originate from a site we don't trust.
export const originGuard = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next();

  const normalized = origin.replace(/\/$/, '');
  const host = req.get('x-forwarded-host') || req.get('host');
  let sameHost = false;
  try {
    sameHost = new URL(normalized).host === host;
  } catch {
    sameHost = false;
  }

  if (sameHost || env.clientUrls.includes(normalized)) return next();
  return res.status(403).json({ success: false, error: 'Request origin not allowed', statusCode: 403 });
};

const limitMessage = (error) => ({ success: false, error, statusCode: 429 });

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: clientIp,
  message: limitMessage('Too many attempts. Please wait a few minutes and try again.'),
});

// "Forgot password" requests: every request counts, successful or not.
export const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: clientIp,
  message: limitMessage('Too many password reset requests. Please wait a few minutes and try again.'),
});

export const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || clientIp(req),
  message: limitMessage('You are sending AI requests too quickly. Please wait a moment.'),
});

export const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.user?._id?.toString() || clientIp(req),
  message: limitMessage('You have sent several messages recently. Please try again in an hour.'),
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: clientIp,
  message: limitMessage('Too many requests. Please slow down.'),
});
