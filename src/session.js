import crypto from 'node:crypto';
import { config } from './config.js';

/**
 * Stateless sessions: an httpOnly cookie holding `base64url(payload).hmac`.
 * No session table to query on every request, which suits serverless.
 * The browser can't read it (httpOnly) and can't forge it (HMAC-SHA256).
 */
export const SESSION_COOKIE = 'lld_session';
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30; // 30 days

function secret() {
  const s = config.sessionSecret;
  if (!s || s.length < 32) {
    const err = new Error('SESSION_SECRET is not set (needs 32+ characters)');
    err.status = 503;
    throw err;
  }
  return s;
}

function sign(data) {
  return crypto.createHmac('sha256', secret()).update(data).digest('base64url');
}

export function createSessionToken(userId, now = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Math.floor(now / 1000) + SESSION_MAX_AGE_S }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Returns the user id, or null when the token is missing, tampered with or expired. */
export function readSessionToken(token, now = Date.now()) {
  if (typeof token !== 'string') return null;
  const [payload, mac] = token.split('.');
  if (!payload || !mac) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof uid !== 'string' || typeof exp !== 'number' || exp * 1000 < now) return null;
    return uid;
  } catch {
    return null;
  }
}

export function getCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: config.isProd, // https only in production; localhost is http
    sameSite: 'lax', // not sent on cross-site POSTs, which blocks CSRF
    path: '/',
  };
}

export function setSessionCookie(res, userId) {
  res.cookie(SESSION_COOKIE, createSessionToken(userId), {
    ...cookieOptions(),
    maxAge: SESSION_MAX_AGE_S * 1000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}

/** Express middleware: sets req.userId when a valid session cookie is present. */
export function readSession(req, _res, next) {
  try {
    req.userId = readSessionToken(getCookie(req, SESSION_COOKIE)) ?? undefined;
  } catch {
    req.userId = undefined; // no SESSION_SECRET configured: treat as signed out
  }
  next();
}

/** Express middleware: 401 unless signed in. */
export function requireUser(req, res, next) {
  if (!req.userId) return res.status(401).json({ error: 'Not signed in' });
  next();
}
