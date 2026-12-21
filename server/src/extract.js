// Извлечение «следов» из текста: карты (с проверкой Луна), USDT-кошельки TRON,
// телефоны, Telegram-ники, ботов и ссылки. Ссылки сервер никогда не открывает (нет SSRF).

import { normalize } from './text.js';

function luhn(num) {
  let sum = 0;
  for (let i = 0; i < num.length; i++) {
    let d = Number(num[num.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

export function extractArtifacts(text) {
  const raw = String(text);
  const out = [];
  const seen = new Set();
  const add = (kind, value) => {
    const key = kind + ':' + value;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ kind, value });
  };
  for (const m of raw.matchAll(/\b(?:\d[ -]?){15}\d\b/g)) {
    const digits = m[0].replace(/\D/g, '');
    if (digits.length === 16 && luhn(digits)) add('card', digits);
  }
  for (const m of raw.matchAll(/\bT[1-9A-HJ-NP-Za-km-z]{33}\b/g)) add('wallet', m[0]);
  for (const m of raw.matchAll(/\+?998[\s-]?\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g)) add('phone', m[0].replace(/\D/g, ''));
  for (const m of raw.matchAll(/(?<![A-Za-z0-9_@.])@([A-Za-z0-9_]{4,32})/g)) {
    const h = '@' + m[1].toLowerCase();
    add(/bot\d*$/.test(h) ? 'bot' : 'admin', h);
  }
  for (const m of raw.matchAll(/t\.me\/([A-Za-z0-9_]{4,32})/g)) add('link', 't.me/' + m[1].toLowerCase());
  return out;
}

export function maskArtifact(kind, value) {
  if (kind === 'card') return value.slice(0, 4) + ' •••• •••• ' + value.slice(-4);
  if (kind === 'wallet') return value.slice(0, 5) + '…' + value.slice(-4);
  if (kind === 'phone') return '+' + value.slice(0, 5) + ' ••• •• ' + value.slice(-2);
  return value;
}

// ключевые слова-подсказки для подсветки в UI (без словаря сленга — только нормализованные токены модели)
export function districtsMentioned(text, districts) {
  const n = normalize(text);
  return districts.filter((d) => n.includes(normalize(d.uz).split(' ')[0]) || n.includes(normalize(d.ru).slice(0, 6))).map((d) => d.id);
}
