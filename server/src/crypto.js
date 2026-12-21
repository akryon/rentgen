import crypto from 'node:crypto';

// Ключи берутся из переменных окружения. Если их нет (локальный запуск) — генерируются
// случайно при старте: сессии тогда живут до перезапуска, но ключ никогда не лежит в коде.
const fromEnv = (name) => (process.env[name] ? crypto.createHash('sha256').update(process.env[name]).digest() : crypto.randomBytes(32));
const SESSION_KEY = fromEnv('SESSION_SECRET');
const DATA_KEY = fromEnv('DATA_KEY');

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ——— Пароли: scrypt + соль, сравнение за постоянное время ———
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${h.toString('base64')}`;
}
export function verifyPassword(pw, stored) {
  const [, s, h] = String(stored).split('$');
  if (!s || !h) return false;
  const calc = crypto.scryptSync(pw, Buffer.from(s, 'base64'), 32, { N: 16384, r: 8, p: 1 });
  const exp = Buffer.from(h, 'base64');
  return exp.length === calc.length && crypto.timingSafeEqual(calc, exp);
}
// фиктивная проверка, чтобы время ответа не выдавало, существует ли логин
const DUMMY = hashPassword(crypto.randomBytes(8).toString('hex'));
export const burnTime = (pw) => verifyPassword(pw, DUMMY);

// ——— Сессия: подписанный HMAC токен в httpOnly-cookie ———
const b64u = (b) => Buffer.from(b).toString('base64url');
export function signSession(payload) {
  const body = b64u(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', SESSION_KEY).update(body).digest('base64url');
  return `${body}.${mac}`;
}
export function verifySession(token) {
  if (typeof token !== 'string' || token.length > 600) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const exp = crypto.createHmac('sha256', SESSION_KEY).update(body).digest();
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== exp.length || !crypto.timingSafeEqual(got, exp)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch { return null; }
}
export const randomToken = () => crypto.randomBytes(24).toString('base64url');

// ——— Шифрование персональных данных (карты, кошельки, телефоны): AES-256-GCM ———
export function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', DATA_KEY, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `${iv.toString('base64')}.${c.getAuthTag().toString('base64')}.${enc.toString('base64')}`;
}
export function decrypt(blob) {
  const [iv, tag, enc] = blob.split('.').map((x) => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', DATA_KEY, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}
// «слепой индекс»: одинаковые карты связываются без хранения номера в открытом виде
export const blindIndex = (kind, value) => crypto.createHmac('sha256', DATA_KEY).update(kind + ':' + value).digest('hex').slice(0, 32);
