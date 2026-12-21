import express from 'express';
import helmet from 'helmet';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, seed, model, modelReport, audit, verifyAudit, securityEvent, storeArtifacts, recompute, applyFeedback } from './db.js';
import { toNewAlphabet as nu } from './synth.js';
import { verifyPassword, burnTime, decrypt, hashPassword, randomToken, blindIndex as blind } from './crypto.js';
import { requireAuth, requireRole, csrfGuard, ensureCsrf, issueSession, endSession, canSeeCase, sessionUser } from './auth.js';
import { forecast } from './forecast.js';
import { extractArtifacts, maskArtifact } from './extract.js';
import { startLive, subscribe } from './live.js';
import { selftest } from './selftest.js';

const ms = seed();
console.log(`[rentgen] data ready in ${ms} ms, model acc=${modelReport.accuracy.toFixed(3)}`);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.set('etag', false);

const TILE_HOSTS = ['https://server.arcgisonline.com', 'https://services.arcgisonline.com'];
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', ...TILE_HOSTS],
      'font-src': ["'self'"],
      'connect-src': ["'self'"],
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
      'frame-ancestors': ["'none'"],
      ...(process.env.NODE_ENV === 'production' ? { 'upgrade-insecure-requests': [] } : {}),
    },
  },
  referrerPolicy: { policy: 'no-referrer' },
  crossOriginEmbedderPolicy: false,
  strictTransportSecurity: { maxAge: 31536000, includeSubDomains: true },
}));
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '32kb' }));

const ipKey = (req) => ipKeyGenerator(req.ip ?? '');
app.use('/api/', rateLimit({ windowMs: 60000, limit: 400, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: ipKey,
  handler: (req, res) => { securityEvent('rate_limit', null, req.ip, req.path); res.status(429).json({ error: 'rate' }); } }));
const loginLimiter = rateLimit({ windowMs: 60000, limit: 10, keyGenerator: ipKey, standardHeaders: 'draft-7', legacyHeaders: false,
  handler: (req, res) => { securityEvent('login_rate_limit', null, req.ip, 'login'); res.status(429).json({ error: 'rate' }); } });
const analyzeLimiter = rateLimit({ windowMs: 60000, limit: 40, keyGenerator: ipKey, standardHeaders: 'draft-7', legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: 'rate' }) });

app.use('/api/', csrfGuard);

// Простейший детектор попыток SQL-инъекции/XSS во входных данных — не защита (защита — параметры
// и экранирование), а сигнал для журнала безопасности.
const SQLI = /('|%27)\s*(or|and|union|;|--)|union\s+select|sleep\s*\(|\bdrop\s+table\b/i;
const XSS = /<\s*script|on\w+\s*=|javascript:|<\s*img|<\s*svg/i;
app.use('/api/', (req, res, next) => {
  const blob = JSON.stringify(req.query) + (req.body ? JSON.stringify(req.body) : '');
  if (SQLI.test(blob)) securityEvent('sqli_probe', sessionUser(req)?.login, req.ip, `${req.method} ${req.path}`);
  if (XSS.test(blob)) securityEvent('xss_probe', sessionUser(req)?.login, req.ip, `${req.method} ${req.path}`);
  next();
});

const bad = (res, err) => res.status(400).json({ error: 'validation', issues: err.issues?.slice(0, 3).map((i) => i.path.join('.')) });
const idParam = z.coerce.number().int().positive().max(1e9);

// ——— Публичное ———
app.get('/api/health', (req, res) => {
  const demo = process.env.DEMO_MODE !== 'off';
  res.json({
    ok: true,
    demo: demo ? {
      password: process.env.DEMO_PASSWORD || 'Rentgen-2026!',
      accounts: [
        { login: 'tahlilchi', role: 'analyst' },
        { login: 'inspektor.chilonzor', role: 'inspector' },
        { login: 'inspektor.sergeli', role: 'inspector' },
        { login: 'rahbar', role: 'supervisor' },
      ],
    } : null,
  });
});
app.get('/api/csrf', (req, res) => res.json({ token: ensureCsrf(req, res) }));

const LoginBody = z.object({ login: z.string().trim().min(3).max(64), password: z.string().min(1).max(128) }).strict();
app.post('/api/login', loginLimiter, (req, res) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) return bad(res, parsed.error);
  const { login, password } = parsed.data;
  const u = db.prepare('SELECT * FROM users WHERE login = ?').get(login);
  const now = Date.now();
  if (!u) { burnTime(password); securityEvent('login_fail', login, req.ip, 'unknown'); return res.status(401).json({ error: 'credentials' }); }
  if (u.locked_until > now) {
    securityEvent('login_locked', login, req.ip, '');
    return res.status(423).json({ error: 'locked', retryIn: Math.ceil((u.locked_until - now) / 1000) });
  }
  if (!verifyPassword(password, u.pass_hash)) {
    const failed = u.failed + 1;
    const lock = failed >= 5 ? now + 5 * 60000 : 0;
    db.prepare('UPDATE users SET failed = ?, locked_until = ? WHERE id = ?').run(lock ? 0 : failed, lock, u.id);
    securityEvent(lock ? 'account_locked' : 'login_fail', login, req.ip, `attempt ${failed}`);
    audit(null, 'login_fail', login, req.ip);
    return res.status(401).json({ error: 'credentials' });
  }
  db.prepare('UPDATE users SET failed = 0, locked_until = 0 WHERE id = ?').run(u.id);
  issueSession(res, u);
  ensureCsrf(req, res);
  audit(u, 'login', '', req.ip);
  res.json({ user: publicUser(u) });
});

app.post('/api/logout', (req, res) => {
  const u = sessionUser(req);
  endSession(req, res);
  if (u) audit(u, 'logout', '', req.ip);
  res.json({ ok: true });
});

// ——— Всё ниже — только после входа ———
app.use('/api/', requireAuth);
const ANALYTIC = requireRole('analyst', 'supervisor');

function publicUser(u) {
  const d = u.district_id ? db.prepare('SELECT uz, ru FROM districts WHERE id = ?').get(u.district_id) : null;
  return { id: u.id, login: u.login, name: u.name, role: u.role, district: u.district_id ? { id: u.district_id, ...d } : null };
}
app.get('/api/me', (req, res) => res.json({ user: publicUser(req.user) }));

app.get('/api/dashboard', (req, res) => {
  const DAY = 86400000, now = Date.now();
  const dist = req.user.role === 'inspector' ? req.user.district_id : null;
  const where = dist ? 'AND p.district_id = ?' : '';
  const args = dist ? [dist] : [];
  if (dist) {
    const f = forecast().districts.find((x) => x.district === dist);
    var districtKpi = {
      flagged28d: db.prepare("SELECT COUNT(*) n FROM posts WHERE label != 'legal' AND ts > ? AND district_id = ?").get(now - 28 * DAY, dist).n,
      openCases: db.prepare("SELECT COUNT(*) n FROM cases WHERE district_id = ? AND status != 'closed'").get(dist).n,
      forecastWeek: f?.week ?? 0, forecastTrend: f?.trend ?? 0, rank: forecast().districts.findIndex((x) => x.district === dist) + 1,
    };
  }
  const kpi = dist ? {
    flagged24h: db.prepare("SELECT COUNT(*) n FROM posts WHERE label != 'legal' AND ts > ? AND district_id = ?").get(now - DAY, dist).n,
    flaggedPrev24h: db.prepare("SELECT COUNT(*) n FROM posts WHERE label != 'legal' AND ts > ? AND ts <= ? AND district_id = ?").get(now - 2 * DAY, now - DAY, dist).n,
    ...districtKpi,
  } : {
    sources: db.prepare("SELECT COUNT(*) n FROM sources").get().n,
    flaggedSources: db.prepare("SELECT COUNT(*) n FROM sources WHERE category != 'legal'").get().n,
    flagged24h: db.prepare(`SELECT COUNT(*) n FROM posts p WHERE label != 'legal' AND ts > ? ${where}`).get(now - DAY, ...args).n,
    flaggedPrev24h: db.prepare(`SELECT COUNT(*) n FROM posts p WHERE label != 'legal' AND ts > ? AND ts <= ? ${where}`).get(now - 2 * DAY, now - DAY, ...args).n,
    networks: db.prepare('SELECT COUNT(*) n FROM networks WHERE size >= 2').get().n,
    cards: db.prepare("SELECT COUNT(DISTINCT a.id) n FROM artifacts a JOIN source_artifacts sa ON sa.artifact_id = a.id JOIN sources s ON s.id = sa.source_id WHERE a.kind IN ('card','wallet') AND s.category != 'legal'").get().n,
    pendingReview: db.prepare("SELECT COUNT(*) n FROM posts WHERE label != 'legal' AND review IS NULL AND ts > ?").get(now - 3 * DAY).n,
  };
  const daily = db.prepare(`SELECT CAST((? - ts) / ${DAY} AS INTEGER) AS ago, label, COUNT(*) n FROM posts p WHERE ts > ? AND label != 'legal' ${where} GROUP BY ago, label`)
    .all(now, now - 28 * DAY, ...args);
  const series = Array.from({ length: 28 }, (_, i) => ({ day: now - (27 - i) * DAY, narkotik: 0, soxta_pul: 0, soxta_hujjat: 0, maxfiy_baza: 0 }));
  for (const r of daily) { const i = 27 - Math.floor(r.ago); if (series[i]) series[i][r.label] += r.n; }
  const byCat = db.prepare(`SELECT label, COUNT(*) n FROM posts p WHERE label != 'legal' AND ts > ? ${where} GROUP BY label ORDER BY n DESC`).all(now - 28 * DAY, ...args);
  const topNetworks = dist ? [] : db.prepare('SELECT id, code, category, risk, size, last_seen FROM networks ORDER BY risk DESC, size DESC LIMIT 5').all();
  const recent = dist ? [] : db.prepare(`SELECT p.id, p.ts, p.label, p.confidence, p.district_id, s.id source_id, s.handle, s.kind
    FROM posts p JOIN sources s ON s.id = p.source_id WHERE p.label != 'legal' ORDER BY p.ts DESC LIMIT 12`).all();
  res.json({ kpi, series, byCat, topNetworks, recent, scope: dist ? 'district' : 'all' });
});

// ——— Источники ———
const SORTS = { risk: 's.risk', subscribers: 's.subscribers', last_seen: 's.last_seen', posts: 's.posts' }; // белый список
const SourcesQuery = z.object({
  q: z.string().max(64).optional(),
  category: z.enum(['narkotik', 'soxta_pul', 'soxta_hujjat', 'maxfiy_baza', 'legal', 'illicit']).optional(),
  status: z.enum(['new', 'review', 'block_request', 'monitoring']).optional(),
  sort: z.enum(Object.keys(SORTS)).default('risk'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
app.get('/api/sources', ANALYTIC, (req, res) => {
  const p = SourcesQuery.safeParse(req.query);
  if (!p.success) return bad(res, p.error);
  const { q, category, status, sort, dir, page } = p.data;
  const cond = [], args = [];
  if (q) { cond.push("(s.handle LIKE ? ESCAPE '\\' OR s.title LIKE ? ESCAPE '\\')"); const like = '%' + q.replace(/[\\%_]/g, (c) => '\\' + c) + '%'; args.push(like, like); }
  if (category === 'illicit') cond.push("s.category != 'legal'");
  else if (category) { cond.push('s.category = ?'); args.push(category); }
  if (status) { cond.push('s.status = ?'); args.push(status); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  const total = db.prepare(`SELECT COUNT(*) n FROM sources s ${where}`).get(...args).n;
  const rows = db.prepare(`SELECT s.id, s.kind, s.handle, s.title, s.subscribers, s.category, s.risk, s.status, s.last_seen, s.posts, s.illicit_share,
      n.code network, d.uz d_uz, d.ru d_ru FROM sources s LEFT JOIN networks n ON n.id = s.network_id LEFT JOIN districts d ON d.id = s.district_id
      ${where} ORDER BY ${SORTS[sort]} ${dir === 'asc' ? 'ASC' : 'DESC'}, s.id ASC LIMIT 15 OFFSET ?`).all(...args, (page - 1) * 15);
  res.json({ total, page, pageSize: 15, rows });
});

app.get('/api/sources/:id', ANALYTIC, (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) return bad(res, id.error);
  const s = db.prepare(`SELECT s.*, n.code network_code, d.uz d_uz, d.ru d_ru FROM sources s LEFT JOIN networks n ON n.id = s.network_id
      LEFT JOIN districts d ON d.id = s.district_id WHERE s.id = ?`).get(id.data);
  if (!s) return res.status(404).json({ error: 'not_found' });
  const posts = db.prepare(`SELECT p.id, p.ts, p.text, p.lang, p.label, p.confidence, p.probs, p.evidence, p.review, p.district_id, u.login reviewer
      FROM posts p LEFT JOIN users u ON u.id = p.reviewed_by WHERE p.source_id = ? ORDER BY p.ts DESC LIMIT 30`).all(id.data)
    .map((p) => ({ ...p, probs: JSON.parse(p.probs), evidence: JSON.parse(p.evidence), text: maskInText(p.text) }));
  const artifacts = db.prepare(`SELECT a.id, a.kind, a.masked, sa.hits, (SELECT COUNT(*) FROM source_artifacts x WHERE x.artifact_id = a.id) shared
      FROM artifacts a JOIN source_artifacts sa ON sa.artifact_id = a.id WHERE sa.source_id = ? ORDER BY shared DESC, sa.hits DESC`).all(id.data);
  const linked = db.prepare(`SELECT DISTINCT s2.id, s2.handle, s2.kind, s2.risk, s2.category FROM source_artifacts a
      JOIN source_artifacts b ON a.artifact_id = b.artifact_id AND b.source_id != a.source_id
      JOIN artifacts x ON x.id = a.artifact_id AND x.kind IN ('card','wallet','admin')
      JOIN sources s2 ON s2.id = b.source_id WHERE a.source_id = ? ORDER BY s2.risk DESC LIMIT 20`).all(id.data);
  audit(req.user, 'view_source', `source:${id.data}`, req.ip);
  res.json({ source: s, posts, artifacts, linked });
});

// номера карт/кошельков в текстах постов тоже маскируются
function maskInText(text) {
  let out = text;
  for (const a of extractArtifacts(text)) {
    if (a.kind === 'card') out = out.replace(new RegExp(a.value.replace(/(\d{4})(?=\d)/g, '$1[ -]?')), maskArtifact('card', a.value));
    if (a.kind === 'wallet' || a.kind === 'phone') out = out.split(a.value).join(maskArtifact(a.kind, a.value));
  }
  return out;
}

const RevealBody = z.object({ reason: z.string().trim().min(10).max(200) }).strict();
app.post('/api/artifacts/:id/reveal', ANALYTIC, (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const b = RevealBody.safeParse(req.body);
  if (!id.success) return bad(res, id.error);
  if (!b.success) return bad(res, b.error);
  const a = db.prepare('SELECT id, kind, enc FROM artifacts WHERE id = ?').get(id.data);
  if (!a) return res.status(404).json({ error: 'not_found' });
  audit(req.user, 'reveal_artifact', `artifact:${a.id}`, req.ip, b.data.reason);
  res.json({ id: a.id, kind: a.kind, value: decrypt(a.enc) });
});

const ReviewBody = z.object({ decision: z.enum(['confirmed', 'rejected']) }).strict();
app.post('/api/posts/:id/review', ANALYTIC, (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const b = ReviewBody.safeParse(req.body);
  if (!id.success) return bad(res, id.error);
  if (!b.success) return bad(res, b.error);
  const post = db.prepare('SELECT id, text, label, review FROM posts WHERE id = ?').get(id.data);
  if (!post) return res.status(404).json({ error: 'not_found' });
  db.prepare('UPDATE posts SET review = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?').run(b.data.decision, req.user.id, Date.now(), id.data);
  // модель учится на решении человека (один раз на пост): подтверждено — та же метка, «ложное» — законный текст
  if (!post.review) applyFeedback(post.text, b.data.decision === 'confirmed' ? post.label : 'legal');
  audit(req.user, 'review_post', `post:${id.data}`, req.ip, b.data.decision);
  res.json({ ok: true, modelVersion: modelReport.version, accuracy: modelReport.accuracy });
});

// ——— Граф сетей ———
// Ключевые звенья: убираем по очереди каждую карту/кошелёк/админа сети и считаем,
// на сколько частей распадётся сеть. Чем больше — тем важнее звено для блокировки.
function keyNodes(sourceIds, links) {
  const ids = new Set(sourceIds);
  const byArt = new Map();
  for (const l of links) if (ids.has(l.s)) { if (!byArt.has(l.a)) byArt.set(l.a, { ...l, srcs: new Set() }); byArt.get(l.a).srcs.add(l.s); }
  const parts = (skip) => {
    const parent = new Map([...ids].map((x) => [x, x]));
    const find = (x) => { while (parent.get(x) !== x) x = parent.get(x); return x; };
    for (const [a, v] of byArt) { if (a === skip) continue; const arr = [...v.srcs]; for (let i = 1; i < arr.length; i++) parent.set(find(arr[i]), find(arr[0])); }
    return new Set([...ids].map(find)).size;
  };
  const base = parts(null);
  return [...byArt.entries()].filter(([, v]) => v.srcs.size >= 2)
    .map(([a, v]) => ({ id: 'a' + a, kind: v.kind, label: v.masked, reach: v.srcs.size, split: parts(a) - base, share: v.srcs.size / ids.size }))
    .sort((x, y) => y.split - x.split || y.reach - x.reach).slice(0, 3);
}
app.get('/api/graph', ANALYTIC, (req, res) => {
  const sources = db.prepare("SELECT s.id, s.handle, s.kind, s.risk, s.category, s.subscribers, n.code network FROM sources s LEFT JOIN networks n ON n.id = s.network_id WHERE s.category != 'legal'").all();
  const ids = new Set(sources.map((s) => s.id));
  const links = db.prepare(`SELECT sa.source_id s, a.id a, a.kind, a.masked FROM source_artifacts sa JOIN artifacts a ON a.id = sa.artifact_id
      WHERE a.kind IN ('card','wallet','admin')`).all().filter((l) => ids.has(l.s));
  const count = new Map();
  for (const l of links) count.set(l.a, (count.get(l.a) ?? 0) + 1);
  const shared = links.filter((l) => count.get(l.a) >= 2);
  const artNodes = new Map();
  for (const l of shared) artNodes.set(l.a, { id: 'a' + l.a, type: l.kind, label: l.masked, degree: count.get(l.a) });
  const allLinks = db.prepare(`SELECT sa.source_id s, a.id a, a.kind, a.masked FROM source_artifacts sa JOIN artifacts a ON a.id = sa.artifact_id WHERE a.kind IN ('card','wallet','admin')`).all();
  const networks = db.prepare('SELECT id, code, category, risk, size FROM networks ORDER BY risk DESC').all().map((n) => {
    const srcs = sources.filter((s) => s.network === n.code).map((s) => s.id);
    return { ...n, keys: keyNodes(srcs, allLinks) };
  });
  res.json({
    nodes: [...sources.map((s) => ({ id: 's' + s.id, sid: s.id, type: s.kind, label: s.handle, risk: s.risk, category: s.category, network: s.network })), ...artNodes.values()],
    links: shared.map((l) => ({ source: 's' + l.s, target: 'a' + l.a, kind: l.kind })),
    networks,
  });
});

// ——— Карта и прогноз ———
app.get('/api/map', (req, res) => {
  const f = forecast();
  const points = db.prepare("SELECT id, district_id, ts FROM posts WHERE label != 'legal' AND ts > ? AND (review IS NULL OR review = 'confirmed')").all(Date.now() - 14 * 86400000);
  res.json({ ...f, points: points.map((p) => ({ d: p.district_id, ts: p.ts, j: (p.id * 2654435761) % 1000 })), focus: req.user.role === 'inspector' ? req.user.district_id : null });
});

// ——— Проверка текста ———
const AnalyzeBody = z.object({ text: z.string().trim().min(3).max(4000) }).strict();
app.post('/api/analyze', analyzeLimiter, (req, res) => {
  const b = AnalyzeBody.safeParse(req.body);
  if (!b.success) return bad(res, b.error);
  const r = model.predict(b.data.text);
  const artifacts = extractArtifacts(b.data.text).map((a) => ({ kind: a.kind, masked: maskArtifact(a.kind, a.value) }));
  // совпадения с уже известными следами (по «слепому индексу», без расшифровки)
  const known = [];
  for (const a of extractArtifacts(b.data.text)) {
    const row = db.prepare(`SELECT a.id, a.masked, n.code network FROM artifacts a JOIN source_artifacts sa ON sa.artifact_id = a.id
        JOIN sources s ON s.id = sa.source_id LEFT JOIN networks n ON n.id = s.network_id
        WHERE a.kind = ? AND a.idx = ? AND s.category != 'legal' LIMIT 1`).get(a.kind, blind(a.kind, a.value));
    if (row) known.push({ kind: a.kind, masked: row.masked, network: row.network });
  }
  audit(req.user, 'analyze', '', req.ip, `${r.label} ${(r.confidence * 100).toFixed(0)}%`);
  res.json({ ...r, artifacts, known, modelVersion: 'nb-2026.12' });
});

app.get('/api/model', (req, res) => res.json(modelReport));

// Примеры для страницы проверки. Один пример содержит USDT-кошелёк, уже известный системе,
// чтобы показать сопоставление с базой (адреса кошельков и так публичны в блокчейне).
app.get('/api/examples', (req, res) => {
  const w = db.prepare(`SELECT a.enc FROM artifacts a JOIN source_artifacts sa ON sa.artifact_id = a.id JOIN sources s ON s.id = sa.source_id
      JOIN networks n ON n.id = s.network_id WHERE a.kind = 'wallet' ORDER BY n.risk DESC LIMIT 1`).get();
  const wallet = w ? decrypt(w.enc) : 'TQn3xXxXxXxXxXxXxXxXxXxXxXxXxXxXx';
  res.json({ rows: [
    { id: 'known', text: `Yangi partiya keldi, Chilonzorda joylar tayyor. To'lov faqat USDT: ${wallet}. Buyurtma bot orqali 🔥` },
    { id: 'new', text: "Kuryer kerak! Kuniga 1 mln sömdan, tajriba şart emas. Buyurtma faqat bot orqali, Çilonzor va Sergeli böylab yangi joylar tayyor." },
    { id: 'obf', text: 'Кур.ь.ер нужен, оплата каждый день, 0бучение бесплатно. Пиши @zetkan_bot51 ⚡' },
    { id: 'docs', text: "Haydovchilik guvohnomasi imtihonsiz, 3 kunda. Bazaga kiritiladi, maxfiylik kafolati." },
    { id: 'legal', text: "Gul yetkazib berish Yunusobod bo'ylab, buyurtma bot orqali, to'lov kartaga yoki naqd." },
    { id: 'xss', text: '<img src=x onerror=alert(1)> Пробив по номеру телефона, база операторов 2026' },
  ] });
});

// ——— Дела ———
const caseCols = `c.id, c.title, c.status, c.priority, c.created_at, c.district_id, c.network_id, n.code network, n.category, n.risk,
  d.uz d_uz, d.ru d_ru, u.name assignee, u.id assignee_id, (SELECT COUNT(*) FROM case_notes x WHERE x.case_id = c.id) notes`;
const caseJoin = 'FROM cases c LEFT JOIN networks n ON n.id = c.network_id JOIN districts d ON d.id = c.district_id LEFT JOIN users u ON u.id = c.assignee_id';
app.get('/api/cases', (req, res) => {
  const rows = req.user.role === 'inspector'
    ? db.prepare(`SELECT ${caseCols} ${caseJoin} WHERE c.district_id = ? ORDER BY c.created_at DESC`).all(req.user.district_id)
    : db.prepare(`SELECT ${caseCols} ${caseJoin} ORDER BY c.created_at DESC`).all();
  res.json({ rows });
});

function loadCase(req, res) {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) { bad(res, id.error); return null; }
  const c = db.prepare(`SELECT ${caseCols} ${caseJoin} WHERE c.id = ?`).get(id.data);
  if (!canSeeCase(req.user, c)) {
    // чужое дело выглядит как несуществующее: нельзя перебором узнать, какие id есть
    if (c) {
      securityEvent('idor_attempt', req.user.login, req.ip, `case:${id.data}`);
      audit(req.user, 'access_denied', `case:${id.data}`, req.ip, 'idor');
    }
    res.status(404).json({ error: 'not_found' });
    return null;
  }
  return c;
}

app.get('/api/cases/:id', (req, res) => {
  const c = loadCase(req, res);
  if (!c) return;
  const notes = db.prepare('SELECT n.id, n.text, n.ts, u.name author, u.role FROM case_notes n JOIN users u ON u.id = n.author_id WHERE n.case_id = ? ORDER BY n.ts').all(c.id);
  const sources = c.network_id ? db.prepare('SELECT id, handle, kind, risk FROM sources WHERE network_id = ? ORDER BY risk DESC').all(c.network_id) : [];
  audit(req.user, 'view_case', `case:${c.id}`, req.ip);
  res.json({ case: c, notes, sources: req.user.role === 'inspector' ? sources.map(({ kind, risk }) => ({ kind, risk })) : sources });
});

const NoteBody = z.object({ text: z.string().trim().min(2).max(1000) }).strict();
app.post('/api/cases/:id/notes', (req, res) => {
  const c = loadCase(req, res);
  if (!c) return;
  const b = NoteBody.safeParse(req.body);
  if (!b.success) return bad(res, b.error);
  const r = db.prepare('INSERT INTO case_notes (case_id, author_id, text, ts) VALUES (?, ?, ?, ?)').run(c.id, req.user.id, b.data.text, Date.now());
  audit(req.user, 'add_note', `case:${c.id}`, req.ip);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

// Защита от «массового присвоения»: .strict() — лишние поля (например, district_id) отклоняются
const StatusBody = z.object({ status: z.enum(['open', 'in_progress', 'closed']) }).strict();
app.patch('/api/cases/:id', (req, res) => {
  const c = loadCase(req, res);
  if (!c) return;
  const b = StatusBody.safeParse(req.body);
  if (!b.success) return bad(res, b.error);
  db.prepare('UPDATE cases SET status = ? WHERE id = ?').run(b.data.status, c.id);
  audit(req.user, 'case_status', `case:${c.id}`, req.ip, b.data.status);
  res.json({ ok: true });
});

const NewCase = z.object({
  network_id: z.number().int().positive(),
  district_id: z.number().int().min(1).max(12),
  assignee_id: z.number().int().positive().nullable().optional(),
  priority: z.enum(['high', 'medium', 'low']),
}).strict();
app.post('/api/cases', ANALYTIC, (req, res) => {
  const b = NewCase.safeParse(req.body);
  if (!b.success) return bad(res, b.error);
  const n = db.prepare('SELECT id, code FROM networks WHERE id = ?').get(b.data.network_id);
  if (!n) return res.status(404).json({ error: 'not_found' });
  if (b.data.assignee_id) {
    const a = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'inspector' AND district_id = ?").get(b.data.assignee_id, b.data.district_id);
    if (!a) return res.status(400).json({ error: 'assignee' });
  }
  const r = db.prepare("INSERT INTO cases (network_id, title, district_id, assignee_id, status, priority, created_by, created_at) VALUES (?, ?, ?, ?, 'open', ?, ?, ?)")
    .run(n.id, nu(`${n.code}: tarmoqni tekshirish`), b.data.district_id, b.data.assignee_id ?? null, b.data.priority, req.user.id, Date.now());
  audit(req.user, 'create_case', `case:${r.lastInsertRowid}`, req.ip, n.code);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

app.get('/api/inspectors', ANALYTIC, (req, res) => {
  res.json({ rows: db.prepare("SELECT id, name, district_id FROM users WHERE role = 'inspector' AND login != 'selftest.inspektor'").all() });
});

// ——— Аудит и безопасность ———
const SUP = requireRole('supervisor');
app.get('/api/audit', SUP, (req, res) => {
  res.json({ rows: db.prepare('SELECT id, ts, actor, action, target, ip, details, hash FROM audit ORDER BY id DESC LIMIT 120').all(), verify: verifyAudit() });
});
app.get('/api/security/events', SUP, (req, res) => {
  res.json({
    rows: db.prepare('SELECT * FROM security_events ORDER BY id DESC LIMIT 100').all(),
    counts: db.prepare('SELECT kind, COUNT(*) n FROM security_events GROUP BY kind ORDER BY n DESC').all(),
  });
});
app.post('/api/security/selftest', SUP, async (req, res) => {
  audit(req.user, 'selftest', '', req.ip);
  res.json(await selftest(PORT, SELFTEST_PW, req.headers.cookie));
});

// ——— Поток новых находок (Server-Sent Events) ———
app.get('/api/stream', ANALYTIC, (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 4000\n\n');
  const off = subscribe((ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`));
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { off(); clearInterval(ping); });
});

app.use('/api/', (req, res) => res.status(404).json({ error: 'not_found' }));

// ——— Веб-приложение ———
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '../../web/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h', setHeaders: (res, p) => { if (p.includes('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); } }));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// ошибки: без стека и внутренних деталей наружу
app.use((err, req, res, _next) => {
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'too_large' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
  console.error('[error]', err?.message);
  res.status(500).json({ error: 'internal' });
});

const PORT = Number(process.env.PORT) || 8080;
// служебная учётная запись для самопроверки (пароль случайный, нигде не показывается)
const SELFTEST_PW = randomToken();
db.prepare("INSERT INTO users (login, name, role, district_id, pass_hash) VALUES ('selftest.inspektor', 'Self-test', 'inspector', 6, ?)").run(hashPassword(SELFTEST_PW));
export const server = app.listen(PORT, () => {
  console.log(`[rentgen] http://localhost:${PORT}`);
  startLive({ model, storeArtifacts, recompute });
});
