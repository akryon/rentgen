// «Живой» поток: имитирует, как сборщик находит новые посты в отслеживаемых источниках.
// Каждый новый пост проходит ту же модель и то же извлечение следов, что и основная база.
import { db } from './db.js';
import { generate, makePost, rng } from './synth.js';

const subs = new Set();
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

export function startLive({ model, storeArtifacts, recompute }) {
  const { sources } = generate(2026, Date.now());
  const r = rng(Date.now() & 0xffffffff);
  const ins = db.prepare(`INSERT INTO posts (source_id, ts, text, lang, label, confidence, probs, evidence, district_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  let n = 0;
  const tick = () => {
    const bad = sources.filter((s) => s.category !== 'legal');
    const src = r() < 0.7 ? bad[Math.floor(r() * bad.length)] : sources[Math.floor(r() * sources.length)];
    const district = r() < 0.7 ? src.district : 1 + Math.floor(r() * 12);
    const p = makePost(r, src.category, { ...src.ctx, district }, 'live');
    const pr = model.predict(p.text);
    const ts = Date.now();
    const { lastInsertRowid } = ins.run(src.id, ts, p.text, p.lang, pr.label, pr.confidence, JSON.stringify(pr.probs), JSON.stringify(pr.evidence), district);
    storeArtifacts(src.id, p.text);
    if (++n % 5 === 0) recompute();
    const row = db.prepare('SELECT s.handle, s.kind, n.code network FROM sources s LEFT JOIN networks n ON n.id = s.network_id WHERE s.id = ?').get(src.id);
    const ev = { id: Number(lastInsertRowid), ts, label: pr.label, confidence: pr.confidence, district_id: district, source_id: src.id, handle: row.handle, kind: row.kind, network: row.network };
    for (const fn of subs) { try { fn(ev); } catch { /* клиент ушёл */ } }
    setTimeout(tick, 5000 + r() * 5000);
  };
  setTimeout(tick, 4000);
  // старые посты (старше 30 дней) удаляем раз в час — база не растёт бесконечно
  setInterval(() => {
    const old = Date.now() - 30 * 86400000;
    db.prepare('DELETE FROM posts WHERE ts < ? AND id NOT IN (SELECT id FROM posts WHERE review IS NOT NULL)').run(old);
  }, 3600000).unref();
}
