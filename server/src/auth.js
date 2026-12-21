import { db, audit, securityEvent } from './db.js';
import { signSession, verifySession, randomToken } from './crypto.js';

export const SESSION_COOKIE = 'rg_sess';
export const CSRF_COOKIE = 'rg_csrf';
const TTL = 8 * 3600 * 1000;
const revoked = new Map(); // sid → exp (после выхода токен больше не принимается)

const secure = () => process.env.NODE_ENV === 'production';

export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function issueSession(res, user) {
  const sid = randomToken();
  const token = signSession({ uid: user.id, sid, exp: Date.now() + TTL });
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, secure: secure(), sameSite: 'strict', path: '/', maxAge: TTL });
  return sid;
}

export function endSession(req, res) {
  const p = verifySession(parseCookies(req)[SESSION_COOKIE]);
  if (p) revoked.set(p.sid, p.exp);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function ensureCsrf(req, res) {
  let t = parseCookies(req)[CSRF_COOKIE];
  if (!t || !/^[A-Za-z0-9_-]{32}$/.test(t)) {
    t = randomToken();
    res.cookie(CSRF_COOKIE, t, { httpOnly: false, secure: secure(), sameSite: 'strict', path: '/' });
  }
  return t;
}

const getUser = db.prepare('SELECT id, login, name, role, district_id FROM users WHERE id = ?');

// Загружаем пользователя из базы на каждом запросе: смена роли действует сразу
export function sessionUser(req) {
  const p = verifySession(parseCookies(req)[SESSION_COOKIE]);
  if (!p || revoked.has(p.sid)) return null;
  return getUser.get(p.uid) ?? null;
}

export function requireAuth(req, res, next) {
  const u = sessionUser(req);
  if (!u) return res.status(401).json({ error: 'auth' });
  req.user = u;
  next();
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    securityEvent('forbidden_role', req.user.login, req.ip, `${req.method} ${req.path}`);
    audit(req.user, 'access_denied', req.path, req.ip, `role=${req.user.role}`);
    return res.status(403).json({ error: 'forbidden' });
  }
  next();
};

// CSRF: двойная отправка (cookie + заголовок) и проверка Origin для всех изменяющих запросов
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin) {
    const host = req.headers['x-forwarded-host'] ?? req.headers.host;
    let ok = false;
    try { ok = new URL(origin).host === host; } catch { ok = false; }
    if (!ok) {
      securityEvent('csrf_origin', null, req.ip, origin);
      return res.status(403).json({ error: 'csrf' });
    }
  }
  const c = parseCookies(req)[CSRF_COOKIE];
  const h = req.headers['x-csrf-token'];
  if (!c || !h || c !== h) {
    securityEvent('csrf_token', null, req.ip, `${req.method} ${req.path}`);
    return res.status(403).json({ error: 'csrf' });
  }
  next();
}

// ——— Объектный доступ (защита от IDOR) — в одном месте для всех маршрутов ———
export function canSeeCase(user, c) {
  if (!c) return false;
  if (user.role === 'analyst' || user.role === 'supervisor') return true;
  return user.role === 'inspector' && c.district_id === user.district_id;
}

setInterval(() => { const now = Date.now(); for (const [k, exp] of revoked) if (exp < now) revoked.delete(k); }, 600000).unref();
