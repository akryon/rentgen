import { DatabaseSync } from 'node:sqlite';
import { DISTRICTS, generate, trainingCorpus, toNewAlphabet as nu } from './synth.js';
import { Model, evaluate } from './model.js';
import { extractArtifacts, maskArtifact } from './extract.js';
import { encrypt, blindIndex, hashPassword, sha256 } from './crypto.js';

// Все запросы — только подготовленные выражения с параметрами (?), без склейки строк.
export const db = new DatabaseSync(':memory:');
db.exec(`
PRAGMA foreign_keys = ON;
CREATE TABLE districts (id INTEGER PRIMARY KEY, uz TEXT NOT NULL, ru TEXT NOT NULL, lat REAL, lng REAL);
CREATE TABLE users (
  id INTEGER PRIMARY KEY, login TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('analyst','inspector','supervisor')),
  district_id INTEGER REFERENCES districts(id), pass_hash TEXT NOT NULL,
  failed INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0);
CREATE TABLE networks (id INTEGER PRIMARY KEY, code TEXT NOT NULL, category TEXT NOT NULL, risk INTEGER NOT NULL, size INTEGER NOT NULL, first_seen INTEGER, last_seen INTEGER);
CREATE TABLE sources (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL, handle TEXT NOT NULL, title TEXT NOT NULL,
  subscribers INTEGER NOT NULL, created INTEGER NOT NULL, category TEXT NOT NULL, risk INTEGER NOT NULL,
  status TEXT NOT NULL, district_id INTEGER REFERENCES districts(id), network_id INTEGER REFERENCES networks(id),
  last_seen INTEGER, posts INTEGER NOT NULL DEFAULT 0, illicit_share REAL NOT NULL DEFAULT 0);
CREATE TABLE posts (
  id INTEGER PRIMARY KEY, source_id INTEGER NOT NULL REFERENCES sources(id), ts INTEGER NOT NULL,
  text TEXT NOT NULL, lang TEXT, label TEXT NOT NULL, confidence REAL NOT NULL, probs TEXT NOT NULL,
  evidence TEXT NOT NULL, district_id INTEGER REFERENCES districts(id),
  review TEXT CHECK (review IN ('confirmed','rejected')), reviewed_by INTEGER, reviewed_at INTEGER);
CREATE INDEX posts_ts ON posts(ts);
CREATE INDEX posts_src ON posts(source_id);
CREATE TABLE artifacts (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, idx TEXT NOT NULL, enc TEXT NOT NULL, masked TEXT NOT NULL, UNIQUE(kind, idx));
CREATE TABLE source_artifacts (source_id INTEGER NOT NULL REFERENCES sources(id), artifact_id INTEGER NOT NULL REFERENCES artifacts(id), hits INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (source_id, artifact_id));
CREATE TABLE cases (
  id INTEGER PRIMARY KEY, network_id INTEGER REFERENCES networks(id), title TEXT NOT NULL,
  district_id INTEGER NOT NULL REFERENCES districts(id), assignee_id INTEGER REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('open','in_progress','closed')), priority TEXT NOT NULL,
  created_by INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL);
CREATE TABLE case_notes (id INTEGER PRIMARY KEY, case_id INTEGER NOT NULL REFERENCES cases(id), author_id INTEGER NOT NULL REFERENCES users(id), text TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE TABLE audit (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, actor_id INTEGER, actor TEXT, action TEXT NOT NULL, target TEXT, ip TEXT, details TEXT, prev TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE security_events (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, kind TEXT NOT NULL, actor TEXT, ip TEXT, detail TEXT);
`);

export let model;
export let modelReport;
let testSet = [];

// Решение аналитика → модель дообучается; метрики пересчитываются на той же проверочной выборке
export function applyFeedback(text, label) {
  model.learn(text, label);
  modelReport.feedback++;
  modelReport.version++;
  const ev = evaluate(model, testSet);
  Object.assign(modelReport, ev);
  modelReport.history.push({ v: modelReport.version, ts: Date.now(), accuracy: ev.accuracy, feedback: modelReport.feedback });
  if (modelReport.history.length > 60) modelReport.history.shift();
}

const insArtifact = db.prepare('INSERT INTO artifacts (kind, idx, enc, masked) VALUES (?, ?, ?, ?) ON CONFLICT(kind, idx) DO UPDATE SET kind = kind RETURNING id');
const linkArt = db.prepare('INSERT INTO source_artifacts (source_id, artifact_id) VALUES (?, ?) ON CONFLICT DO UPDATE SET hits = hits + 1');

export function storeArtifacts(sourceId, text) {
  for (const a of extractArtifacts(text)) {
    const { id } = insArtifact.get(a.kind, blindIndex(a.kind, a.value), encrypt(a.value), maskArtifact(a.kind, a.value));
    if (sourceId) linkArt.run(sourceId, id);
  }
}

export function seed() {
  const t0 = Date.now();
  const insD = db.prepare('INSERT INTO districts VALUES (?, ?, ?, ?, ?)');
  for (const d of DISTRICTS) insD.run(d.id, d.uz, d.ru, d.lat, d.lng);

  // ——— модель: обучаем на одном корпусе, проверяем на перефразах, которых она не видела ———
  model = new Model().train(trainingCorpus(11, 2500, 'train'));
  const test = trainingCorpus(99, 800, 'test');
  modelReport = { ...evaluate(model, test), trainSize: 2500, trainedAt: Date.now(), version: 1, feedback: 0, history: [] };
  modelReport.history.push({ v: 1, ts: Date.now(), accuracy: modelReport.accuracy, feedback: 0 });
  testSet = test;

  // ——— пользователи ———
  const pw = process.env.DEMO_PASSWORD || 'Rentgen-2026!';
  const insU = db.prepare('INSERT INTO users (login, name, role, district_id, pass_hash) VALUES (?, ?, ?, ?, ?)');
  insU.run('tahlilchi', nu('Kiberjinoyatlar tahlilchisi'), 'analyst', null, hashPassword(pw));
  insU.run('inspektor.chilonzor', nu('Profilaktika inspektori · Chilonzor'), 'inspector', 2, hashPassword(pw));
  insU.run('inspektor.sergeli', nu('Profilaktika inspektori · Sergeli'), 'inspector', 6, hashPassword(pw));
  insU.run('rahbar', nu("Bo'lim boshlig'i"), 'supervisor', null, hashPassword(pw));

  // ——— источники и посты ———
  const { sources, posts } = generate(2026, Date.now());
  const insS = db.prepare(`INSERT INTO sources (id, kind, handle, title, subscribers, created, category, risk, status, district_id)
    VALUES (?, ?, ?, ?, ?, ?, 'legal', 0, 'monitoring', ?)`);
  for (const s of sources) insS.run(s.id, s.kind, s.handle, s.title, s.subscribers, s.created, s.district);
  // у бота «ник» источника — это и есть его следы; связываем
  const insP = db.prepare(`INSERT INTO posts (source_id, ts, text, lang, label, confidence, probs, evidence, district_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  db.exec('BEGIN');
  for (const p of posts) {
    const pr = model.predict(p.text);
    insP.run(p.source, p.ts, p.text, p.lang, pr.label, pr.confidence, JSON.stringify(pr.probs), JSON.stringify(pr.evidence), p.district);
    storeArtifacts(p.source, p.text);
  }
  db.exec('COMMIT');
  recompute();

  // ——— несколько ручных проверок, чтобы было видно «человек в контуре» ———
  const someP = db.prepare("SELECT id, label FROM posts WHERE label != 'legal' ORDER BY ts DESC LIMIT 40").all();
  const rev = db.prepare('UPDATE posts SET review = ?, reviewed_by = 1, reviewed_at = ? WHERE id = ?');
  someP.forEach((p, i) => { if (i % 3 === 0) rev.run(i === 9 ? 'rejected' : 'confirmed', Date.now() - i * 3600000, p.id); });

  // ——— дела ———
  const nets = db.prepare('SELECT id, code, category FROM networks ORDER BY risk DESC').all();
  const insC = db.prepare('INSERT INTO cases (network_id, title, district_id, assignee_id, status, priority, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)');
  const insN = db.prepare('INSERT INTO case_notes (case_id, author_id, text, ts) VALUES (?, ?, ?, ?)');
  const plan = [[0, 2, 2, 'in_progress', 'high'], [1, 6, 3, 'open', 'high'], [2, 2, 2, 'open', 'medium'], [3, 6, 3, 'in_progress', 'medium'], [4, 8, null, 'open', 'low']];
  for (const [ni, dist, who, st, pri] of plan) {
    const n = nets[ni];
    if (!n) continue;
    const { lastInsertRowid } = insC.run(n.id, nu(`${n.code}: tarmoqni tekshirish`), dist, who, st, pri, Date.now() - (ni + 1) * 86400000);
    insN.run(lastInsertRowid, 1, nu("Tarmoq RENTGEN tomonidan aniqlandi, umumiy karta va administrator bo'yicha bog'langan."), Date.now() - (ni + 1) * 86400000);
    if (who) insN.run(lastInsertRowid, who, nu("Hududda profilaktik suhbatlar rejalashtirildi."), Date.now() - ni * 43200000);
  }
  return Date.now() - t0;
}

// ——— Сети: объединяем источники, у которых общая карта, кошелёк или администратор ———
export function recompute() {
  const srcStats = db.prepare(`SELECT source_id, COUNT(*) n,
      SUM(CASE WHEN label != 'legal' THEN 1 ELSE 0 END) bad, MAX(ts) last, AVG(CASE WHEN label != 'legal' THEN confidence END) conf,
      SUM(CASE WHEN ts > ? THEN 1 ELSE 0 END) recent
    FROM posts GROUP BY source_id`).all(Date.now() - 7 * 86400000);
  const cats = db.prepare(`SELECT source_id, label, COUNT(*) n FROM posts WHERE label != 'legal' GROUP BY source_id, label ORDER BY n DESC`).all();
  const topCat = new Map();
  for (const c of cats) if (!topCat.has(c.source_id)) topCat.set(c.source_id, c.label);

  const upd = db.prepare('UPDATE sources SET category = ?, risk = ?, posts = ?, last_seen = ?, illicit_share = ?, status = ? WHERE id = ?');
  const illicit = new Set();
  for (const s of srcStats) {
    const share = s.bad / s.n;
    const isBad = share >= 0.5;
    if (isBad) illicit.add(s.source_id);
    const sub = db.prepare('SELECT subscribers FROM sources WHERE id = ?').get(s.source_id).subscribers;
    const risk = isBad ? Math.round(Math.min(97, 26 + share * 22 + Math.min(38, s.recent * 5) + Math.min(13, Math.log10(sub + 1) * 3.2))) : Math.round(share * 30);
    const status = isBad ? (risk >= 79 ? 'block_request' : risk >= 68 ? 'review' : 'new') : 'monitoring';
    upd.run(isBad ? topCat.get(s.source_id) : 'legal', risk, s.n, s.last, share, status, s.source_id);
  }

  // union-find по общим следам
  const parent = new Map();
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const id of illicit) parent.set(id, id);
  const shared = db.prepare(`SELECT a.source_id s1, b.source_id s2 FROM source_artifacts a JOIN source_artifacts b
      ON a.artifact_id = b.artifact_id AND a.source_id < b.source_id
      JOIN artifacts x ON x.id = a.artifact_id WHERE x.kind IN ('card','wallet','admin')`).all();
  for (const { s1, s2 } of shared) if (illicit.has(s1) && illicit.has(s2)) parent.set(find(s1), find(s2));
  const groups = new Map();
  for (const id of illicit) { const r = find(id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(id); }

  db.exec('UPDATE sources SET network_id = NULL; DELETE FROM networks WHERE id NOT IN (SELECT network_id FROM cases WHERE network_id IS NOT NULL)');
  const insN = db.prepare('INSERT INTO networks (code, category, risk, size, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?)');
  const setNet = db.prepare('UPDATE sources SET network_id = ? WHERE id = ?');
  const info = db.prepare('SELECT category, risk, created, last_seen FROM sources WHERE id = ?');
  const list = [...groups.values()].filter((g) => g.length >= 2).sort((a, b) => b.length - a.length);
  let k = 0;
  for (const g of list) {
    k++;
    const rows = g.map((id) => info.get(id));
    const cat = mode(rows.map((r) => r.category));
    const risk = Math.round(Math.min(99, rows.reduce((a, r) => a + r.risk, 0) / rows.length + Math.min(12, g.length * 1.5)));
    const code = `R-${String(k).padStart(2, '0')}`;
    const existing = db.prepare('SELECT id FROM networks WHERE code = ?').get(code);
    let nid;
    if (existing) {
      db.prepare('UPDATE networks SET category = ?, risk = ?, size = ?, first_seen = ?, last_seen = ? WHERE id = ?')
        .run(cat, risk, g.length, Math.min(...rows.map((r) => r.created)), Math.max(...rows.map((r) => r.last_seen)), existing.id);
      nid = existing.id;
    } else {
      nid = insN.run(code, cat, risk, g.length, Math.min(...rows.map((r) => r.created)), Math.max(...rows.map((r) => r.last_seen))).lastInsertRowid;
    }
    for (const id of g) setNet.run(nid, id);
  }
}

function mode(arr) {
  const m = new Map();
  for (const x of arr) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

// ——— Журнал аудита: каждая запись содержит хэш предыдущей (цепочка, подделка видна) ———
const lastHash = db.prepare('SELECT hash FROM audit ORDER BY id DESC LIMIT 1');
const insAudit = db.prepare('INSERT INTO audit (ts, actor_id, actor, action, target, ip, details, prev, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
export function audit(user, action, target = '', ip = '', details = '') {
  const prev = lastHash.get()?.hash ?? '0'.repeat(64);
  const ts = Date.now();
  const actor = user ? user.login : 'anonim';
  const hash = sha256([prev, ts, user?.id ?? '', actor, action, target, ip, details].join('|'));
  insAudit.run(ts, user?.id ?? null, actor, action, String(target), ip, String(details).slice(0, 300), prev, hash);
}
export function verifyAudit() {
  let prev = '0'.repeat(64);
  const rows = db.prepare('SELECT * FROM audit ORDER BY id').all();
  for (const r of rows) {
    const h = sha256([prev, r.ts, r.actor_id ?? '', r.actor, r.action, r.target, r.ip, r.details].join('|'));
    if (r.prev !== prev || r.hash !== h) return { ok: false, brokenAt: r.id, total: rows.length };
    prev = r.hash;
  }
  return { ok: true, total: rows.length, head: prev };
}

export function securityEvent(kind, actor, ip, detail) {
  db.prepare('INSERT INTO security_events (ts, kind, actor, ip, detail) VALUES (?, ?, ?, ?, ?)').run(Date.now(), kind, actor ?? 'anonim', ip ?? '', String(detail ?? '').slice(0, 300));
}
