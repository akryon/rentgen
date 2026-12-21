// Прогноз активности по районам на 7 дней.
// Метод: линейный тренд за 21 день + недельная сезонность (по дням недели),
// интервал — по разбросу остатков. Честно показываем: окно, источник данных и уверенность.
import { db } from './db.js';
import { DISTRICTS } from './synth.js';

const DAY = 86400000;

export function forecast(now = Date.now()) {
  const start = now - 28 * DAY;
  const rows = db.prepare(`SELECT district_id d, ts FROM posts WHERE label != 'legal' AND ts >= ? AND (review IS NULL OR review = 'confirmed')`).all(start);
  const series = new Map(DISTRICTS.map((d) => [d.id, new Array(28).fill(0)]));
  for (const r of rows) {
    const i = Math.min(27, Math.floor((r.ts - start) / DAY));
    series.get(r.d)[i]++;
  }
  const out = [];
  for (const d of DISTRICTS) {
    const y = series.get(d.id);
    const last = y.slice(7);
    const n = last.length;
    const xm = (n - 1) / 2;
    const ym = last.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    last.forEach((v, i) => { num += (i - xm) * (v - ym); den += (i - xm) ** 2; });
    const slope = den ? num / den : 0;
    // недельный профиль
    const dow = new Array(7).fill(0), dc = new Array(7).fill(0);
    y.forEach((v, i) => { const k = new Date(start + i * DAY).getDay(); dow[k] += v; dc[k]++; });
    const mean = y.reduce((a, b) => a + b, 0) / 28 || 0.0001;
    const season = dow.map((v, k) => (dc[k] ? v / dc[k] / mean : 1));
    const fit = last.map((_, i) => Math.max(0, ym + slope * (i - xm)));
    const resid = last.map((v, i) => v - fit[i]);
    const sd = Math.sqrt(resid.reduce((a, b) => a + b * b, 0) / Math.max(1, n - 2));
    const next = [];
    for (let h = 1; h <= 7; h++) {
      const base = Math.max(0, ym + slope * (n - 1 + h - xm));
      const k = new Date(now + h * DAY).getDay();
      const v = base * (mean > 0.3 ? season[k] : 1);
      next.push({ day: now + h * DAY, value: +v.toFixed(2), lo: +Math.max(0, v - 1.28 * sd).toFixed(2), hi: +(v + 1.28 * sd).toFixed(2) });
    }
    const week = next.reduce((a, b) => a + b.value, 0);
    const prevWeek = y.slice(21).reduce((a, b) => a + b, 0);
    out.push({
      district: d.id, uz: d.uz, ru: d.ru, lat: d.lat, lng: d.lng,
      history: y, next, week: +week.toFixed(1), prevWeek,
      trend: prevWeek ? (week - prevWeek) / prevWeek : week > 0 ? 1 : 0,
      confidence: Math.max(0.35, Math.min(0.92, 1 - sd / (ym + 1) / 2)),
    });
  }
  const maxW = Math.max(...out.map((o) => o.week), 1);
  for (const o of out) o.risk = Math.round((o.week / maxW) * 100);
  out.sort((a, b) => b.risk - a.risk);
  return { generatedAt: now, window: { historyDays: 28, horizonDays: 7 }, method: 'trend+weekly', districts: out };
}
