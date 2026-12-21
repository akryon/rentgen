import { nu } from '../lib/alphabet';
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { MapContainer, TileLayer, Polygon, CircleMarker, Tooltip, useMap } from 'react-leaflet';
import { Info, TrendingDown, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import { day, riskColor, weekday } from '../lib/format';
import { ErrorBox, PageHead, Panel, Skeleton } from '../components/ui';
import type { User } from '../components/Layout';

type D = { district: number; uz: string; ru: string; lat: number; lng: number; history: number[]; next: { day: number; value: number; lo: number; hi: number }[]; week: number; prevWeek: number; trend: number; confidence: number; risk: number };
type M = { districts: D[]; points: { d: number; ts: number; j: number }[]; focus: number | null; window: { historyDays: number; horizonDays: number }; generatedAt: number };

const R = 0.0042; // радиус шестиугольника в градусах
function hexPath(lat: number, lng: number): [number, number][] {
  const k = 1 / Math.cos((41.3 * Math.PI) / 180);
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return [lat + R * Math.sin(a), lng + R * Math.cos(a) * k] as [number, number];
  });
}

function Fly({ to }: { to: [number, number] | null }) {
  const map = useMap();
  useEffect(() => { if (to) map.flyTo(to, 13, { duration: 0.8 }); }, [to, map]);
  return null;
}

function ForecastSpark({ d }: { d: D }) {
  const hist = d.history.slice(-14);
  const all = [...hist, ...d.next.map((n) => n.hi)];
  const max = Math.max(...all, 1);
  const w = 168, h = 40, n = hist.length + d.next.length;
  const X = (i: number) => (i / (n - 1)) * w, Y = (v: number) => h - 2 - (v / max) * (h - 6);
  const histD = hist.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(' ');
  const off = hist.length - 1;
  const fD = [`M${X(off)},${Y(hist[hist.length - 1])}`, ...d.next.map((p, i) => `L${X(off + i + 1)},${Y(p.value)}`)].join(' ');
  const band = [...d.next.map((p, i) => `${X(off + i + 1)},${Y(p.hi)}`), ...d.next.map((p, i) => `${X(off + i + 1)},${Y(p.lo)}`).reverse()].join(' ');
  return (
    <svg width={w} height={h} className="overflow-visible">
      <polygon points={band} fill={riskColor(d.risk)} opacity={0.15} />
      <path d={histD} fill="none" stroke="var(--color-ink)" strokeWidth={1.5} />
      <motion.path d={fD} fill="none" stroke={riskColor(d.risk)} strokeWidth={2} strokeDasharray="4 3" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
      <line x1={X(off)} x2={X(off)} y1={0} y2={h} stroke="var(--color-line-2)" strokeDasharray="2 2" />
    </svg>
  );
}

export default function MapPage({ user }: { user: User }) {
  const [l, , t] = useLang();
  const [m, setM] = useState<M | null>(null);
  const [err, setErr] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const load = () => { setErr(false); api<M>('/api/map').then((x) => { setM(x); if (x.focus) setSel(x.focus); }).catch(() => setErr(true)); };
  useEffect(load, []);

  const hexes = useMemo(() => {
    if (!m) return [];
    const byId = new Map(m.districts.map((d) => [d.district, d]));
    const cells = new Map<string, { lat: number; lng: number; n: number }>();
    const k = 1 / Math.cos((41.3 * Math.PI) / 180);
    const dx = R * Math.sqrt(3) * k, dy = R * 1.5;
    for (const p of m.points) {
      const d = byId.get(p.d);
      if (!d) continue;
      const a = (p.j / 1000) * Math.PI * 2, r = (((p.j * 7919) % 1000) / 1000) ** 0.7 * 0.022;
      const lat = d.lat + Math.sin(a) * r * 0.8, lng = d.lng + Math.cos(a) * r * k;
      const row = Math.round(lat / dy), col = Math.round((lng - (row % 2 ? dx / 2 : 0)) / dx);
      const key = `${row}:${col}`;
      const c = cells.get(key) ?? { lat: row * dy, lng: col * dx + (row % 2 ? dx / 2 : 0), n: 0 };
      c.n++; cells.set(key, c);
    }
    const max = Math.max(...[...cells.values()].map((c) => c.n), 1);
    return [...cells.values()].map((c) => ({ ...c, v: c.n / max }));
  }, [m]);

  const focusD = m?.districts.find((d) => d.district === sel) ?? null;
  const list = m ? (m.focus ? [...m.districts].sort((a, b) => (a.district === m.focus ? -1 : b.district === m.focus ? 1 : 0)) : m.districts) : [];

  return (
    <div>
      <PageHead title={t('Xavf xaritasi va prognoz', 'Карта рисков и прогноз')}
        sub={t("So'nggi 14 kundagi aniqlashlar zichligi va keyingi 7 kunga tumanlar bo'yicha prognoz — profilaktika inspektorlari qayerga birinchi borishini rejalashtirish uchun.",
          'Плотность находок за 14 дней и прогноз по районам на 7 дней — чтобы инспекторы профилактики знали, куда идти в первую очередь.')} />
      {err && <ErrorBox onRetry={load} />}
      <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
        <Panel className="relative h-[min(72vh,680px)] min-h-[420px]">
          {!m && !err && <Skeleton h={680} className="!rounded-none" />}
          {m && (
            <MapContainer center={[41.295, 69.255]} zoom={12} minZoom={10} maxZoom={16} scrollWheelZoom className="h-full w-full" zoomControl={false} attributionControl>
              <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}" attribution="Esri" maxZoom={16} />
              {hexes.map((h, i) => (
                <Polygon key={i} positions={hexPath(h.lat, h.lng)} pathOptions={{ stroke: false, fillColor: h.v > 0.66 ? '#E5484D' : h.v > 0.33 ? '#F5A524' : '#C8F031', fillOpacity: 0.25 + h.v * 0.5 }} />
              ))}
              {m.districts.map((d) => (
                <CircleMarker key={d.district} center={[d.lat, d.lng]} radius={8 + d.risk / 8}
                  eventHandlers={{ click: () => setSel(d.district) }}
                  pathOptions={{ color: d.district === sel ? '#17181B' : '#ffffff', weight: d.district === sel ? 3 : 2, fillColor: riskColor(d.risk), fillOpacity: 0.95 }}>
                  <Tooltip className="rg-tip" direction="top" offset={[0, -6]}>
                    <b>{l === 'uz' ? nu(d.uz) : d.ru}</b> · {t('xavf', 'риск')} {d.risk}<br />{t('7 kunga prognoz', 'прогноз на 7 дней')}: {d.week}
                  </Tooltip>
                </CircleMarker>
              ))}
              <Fly to={focusD ? [focusD.lat, focusD.lng] : null} />
            </MapContainer>
          )}
          {m && (
            <div className="pointer-events-none absolute bottom-4 left-4 z-[500] rounded-xl bg-surface/95 px-3 py-2 text-[12px] shadow-md">
              <div className="mb-1 font-semibold">{t('Aniqlashlar zichligi', 'Плотность находок')}</div>
              <div className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded bg-lime" /><span className="h-2.5 w-6 rounded bg-risk-md" /><span className="h-2.5 w-6 rounded bg-risk-hi" /><span className="ml-1 text-muted">{t('past → yuqori', 'низкая → высокая')}</span></div>
            </div>
          )}
        </Panel>

        <Panel delay={0.05} className="flex flex-col">
          <div className="border-b border-line px-5 py-4">
            <span className="label">{user.role === 'inspector' ? t('Mening hududim va qo‘shnilar', 'Мой район и соседние') : t('Profilaktika ustuvorligi', 'Приоритет профилактики')}</span>
            <p className="mt-1 text-[12.5px] text-muted">{t('Qora chiziq — o‘tgan 14 kun, rangli — 7 kunlik prognoz va ishonch oralig‘i', 'Чёрная линия — 14 дней факта, цветная — прогноз на 7 дней с интервалом')}</p>
          </div>
          <div className="scroll-thin max-h-[560px] flex-1 overflow-auto">
            {!m && [0, 1, 2, 3, 4].map((i) => <div key={i} className="px-5 py-3"><Skeleton h={40} /></div>)}
            {list.map((d, i) => (
              <motion.button key={d.district} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }}
                onClick={() => setSel(d.district)}
                className={`flex w-full items-center gap-3 border-b border-line px-5 py-3 text-left transition last:border-0 ${sel === d.district ? 'bg-paper' : 'hover:bg-paper/60'}`}>
                <span className="num w-5 text-[12px] text-faint">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[14px] font-medium">{l === 'uz' ? nu(d.uz) : d.ru}</span>
                    {m?.focus === d.district && <span className="rounded bg-lime px-1.5 text-[10.5px] font-bold text-ink">{t('SIZ', 'ВЫ')}</span>}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[12px] text-muted">
                    <span className="num">{d.week}</span> {t('kutilmoqda', 'ожидается')}
                    <span className={`inline-flex items-center gap-0.5 font-medium ${d.trend > 0.05 ? 'text-risk-hi' : 'text-lime-ink'}`}>
                      {d.trend > 0.05 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}<span className="num">{d.trend > 0 ? '+' : ''}{Math.round(d.trend * 100)}%</span>
                    </span>
                  </div>
                </div>
                <span className="hidden shrink-0 sm:block"><ForecastSpark d={d} /></span>
              </motion.button>
            ))}
          </div>
          {m && (
            <div className="flex gap-2 border-t border-line bg-paper/60 px-5 py-3 text-[11.5px] leading-snug text-muted">
              <Info size={14} className="mt-0.5 shrink-0" />
              <span>{t(`Usul: 21 kunlik trend + hafta kunlari mavsumiyligi, 80% ishonch oralig'i. Manba: tasdiqlangan va hali tekshirilmagan aniqlashlar; rad etilganlari hisobga olinmaydi. Yangilangan: ${day(m.generatedAt, l)}.`,
                `Метод: тренд за 21 день + сезонность по дням недели, интервал 80%. Данные: подтверждённые и ещё не проверенные находки; отклонённые не учитываются. Обновлено: ${day(m.generatedAt, l)}.`)}</span>
            </div>
          )}
        </Panel>
      </div>
      {focusD && (
        <div className="mt-4 grid grid-cols-7 gap-2">
          {focusD.next.map((n) => (
            <Panel key={n.day} className="p-3 text-center">
              <div className="text-[11.5px] text-muted">{weekday(n.day, l)}, {day(n.day, l)}</div>
              <div className="num mt-1 text-[20px] font-semibold" style={{ color: riskColor((n.value / Math.max(1, ...focusD.next.map((x) => x.value))) * focusD.risk) }}>{n.value.toFixed(1)}</div>
              <div className="num text-[11px] text-faint">{n.lo.toFixed(1)}–{n.hi.toFixed(1)}</div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
