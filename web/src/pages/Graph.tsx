import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation } from 'd3-force';
import { ExternalLink, Maximize2, Minus, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import { CAT, catName, kindName, riskColor } from '../lib/format';
import { navigate } from '../lib/router';
import { CatBadge, ErrorBox, PageHead, Panel, Risk, Skeleton } from '../components/ui';

type N = { id: string; sid?: number; type: string; label: string; risk?: number; category?: string; network?: string | null; degree?: number; x?: number; y?: number; vx?: number; vy?: number; fx?: number | null; fy?: number | null };
type Lk = { source: string | N; target: string | N; kind: string };
type G = { nodes: N[]; links: Lk[]; networks: { id: number; code: string; category: string; risk: number; size: number; keys: { id: string; kind: string; label: string; reach: number; split: number; share: number }[] }[] };

const W = 1000, H = 640;
const isSrc = (n: N) => ['bot', 'channel', 'group'].includes(n.type);
const id = (x: string | N) => (typeof x === 'string' ? x : x.id);

export default function Graph() {
  const [l, , t] = useLang();
  const [g, setG] = useState<G | null>(null);
  const [err, setErr] = useState(false);
  const [, setTick] = useState(0);
  const [focus, setFocus] = useState<string | null>(null);
  const [sel, setSel] = useState<N | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const sim = useRef<Simulation<N, undefined> | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ node?: N; pan?: { x: number; y: number; vx: number; vy: number } } | null>(null);

  const load = () => { setErr(false); api<G>('/api/graph').then(setG).catch(() => setErr(true)); };
  useEffect(load, []);

  useEffect(() => {
    if (!g) return;
    const s = forceSimulation<N>(g.nodes)
      .force('link', forceLink<N, any>(g.links).id((d: N) => d.id).distance((lk: any) => (lk.kind === 'admin' ? 46 : 58)).strength(0.7))
      .force('charge', forceManyBody().strength((d: any) => (isSrc(d) ? -230 : -120)))
      .force('collide', forceCollide<N>().radius((d) => (isSrc(d) ? 18 : 12)))
      .force('x', forceX(W / 2).strength(0.045))
      .force('y', forceY(H / 2).strength(0.06))
      .alphaDecay(0.025)
      .on('tick', () => setTick((x) => x + 1));
    sim.current = s;
    return () => { s.stop(); };
  }, [g]);

  const neighbors = useMemo(() => {
    const m = new Map<string, Set<string>>();
    g?.links.forEach((lk) => {
      const a = id(lk.source), b = id(lk.target);
      if (!m.has(a)) m.set(a, new Set()); if (!m.has(b)) m.set(b, new Set());
      m.get(a)!.add(b); m.get(b)!.add(a);
    });
    return m;
  }, [g]);

  const inFocus = (n: N) => {
    if (hover) return n.id === hover || neighbors.get(hover)?.has(n.id);
    if (!focus) return true;
    if (isSrc(n)) return n.network === focus;
    return [...(neighbors.get(n.id) ?? [])].some((x) => g!.nodes.find((y) => y.id === x)?.network === focus);
  };

  const toLocal = (e: React.PointerEvent | React.WheelEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const onDown = (e: React.PointerEvent, node?: N) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = toLocal(e);
    if (node) { drag.current = { node }; node.fx = node.x; node.fy = node.y; sim.current?.alphaTarget(0.25).restart(); }
    else drag.current = { pan: { x: p.x, y: p.y, vx: view.x, vy: view.y } };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const p = toLocal(e);
    if (drag.current.node) { drag.current.node.fx = (p.x - view.x) / view.k; drag.current.node.fy = (p.y - view.y) / view.k; }
    else if (drag.current.pan) { const d = drag.current.pan; setView((v) => ({ ...v, x: d.vx + (p.x - d.x), y: d.vy + (p.y - d.y) })); }
  };
  const onUp = () => {
    if (drag.current?.node) { drag.current.node.fx = null; drag.current.node.fy = null; sim.current?.alphaTarget(0); }
    drag.current = null;
  };
  const zoom = (f: number) => setView((v) => { const k = Math.min(3, Math.max(0.5, v.k * f)); return { k, x: W / 2 - ((W / 2 - v.x) * k) / v.k, y: H / 2 - ((H / 2 - v.y) * k) / v.k }; });

  return (
    <div>
      <PageHead title={t('Tarmoqlar grafi', 'Граф сетей')}
        sub={t("Har xil nomdagi kanal va botlar bitta karta, hamyon yoki administrator orqali bog'langan bo'lsa — bu bitta tarmoq. Tugunlarni sudrab, g'ildirak bilan yaqinlashtiring.", 'Разные каналы и боты с общей картой, кошельком или админом — одна сеть. Узлы можно тянуть, колесо — масштаб.')} />
      {err && <ErrorBox onRetry={load} />}
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Panel className="dark relative !border-ink !bg-ink" scan>
          {!g && !err && <div className="grid h-[560px] place-items-center text-[#8d9099]">{t('Graf yig‘ilmoqda…', 'Собираем граф…')}</div>}
          {g && (
            <>
              <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block h-[min(70vh,640px)] w-full touch-none select-none"
                onPointerDown={(e) => onDown(e)} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}
                onWheel={(e) => zoom(e.deltaY < 0 ? 1.12 : 0.9)} role="img" aria-label="network graph">
                <defs>
                  <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="rgba(255,255,255,.04)" /></pattern>
                  <filter id="glow"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                </defs>
                <rect width={W} height={H} fill="url(#grid)" />
                <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
                  {g.links.map((lk, i) => {
                    const a = lk.source as N, b = lk.target as N;
                    if (a.x == null || b.x == null) return null;
                    const on = inFocus(a) && inFocus(b);
                    return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? 'rgba(200,240,49,.55)' : 'rgba(255,255,255,.06)'} strokeWidth={on && hover ? 1.8 : 1.1} strokeDasharray={lk.kind === 'admin' ? '3 3' : undefined} />;
                  })}
                  {g.nodes.map((n) => {
                    if (n.x == null) return null;
                    const on = inFocus(n);
                    const src = isSrc(n);
                    const r = src ? 7 + ((n.risk ?? 50) / 100) * 7 : 6;
                    const color = src ? CAT[n.category ?? 'legal']?.color : '#ffffff';
                    return (
                      <g key={n.id} transform={`translate(${n.x},${n.y})`} opacity={on ? 1 : 0.14} className="cursor-pointer"
                        onPointerDown={(e) => onDown(e, n)} onPointerEnter={() => setHover(n.id)} onPointerLeave={() => setHover(null)} onClick={() => setSel(n)}>
                        {src && (n.risk ?? 0) >= 80 && on && <circle r={r + 6} fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={1.5}><animate attributeName="r" values={`${r + 2};${r + 10};${r + 2}`} dur="2.4s" repeatCount="indefinite" /><animate attributeName="stroke-opacity" values=".5;0;.5" dur="2.4s" repeatCount="indefinite" /></circle>}
                        {src ? <circle r={r} fill={color} stroke={sel?.id === n.id ? '#C8F031' : '#17181B'} strokeWidth={sel?.id === n.id ? 3 : 2} filter={hover === n.id ? 'url(#glow)' : undefined} />
                          : n.type === 'card' ? <rect x={-6} y={-4.5} width={12} height={9} rx={2} fill="#fff" stroke="#17181B" strokeWidth={1.5} />
                          : n.type === 'wallet' ? <path d="M0,-7 L7,0 L0,7 L-7,0 Z" fill="#C8F031" stroke="#17181B" strokeWidth={1.5} />
                          : <circle r={5} fill="#17181B" stroke="#fff" strokeWidth={2} />}
                        {(hover === n.id || (src && view.k > 1.4) || (!src && (n.degree ?? 0) >= 4 && on)) && (
                          <text y={src ? -r - 6 : -11} textAnchor="middle" className="mono" fontSize={src ? 11 : 10} fill="#e6e7ea" stroke="#17181B" strokeWidth={3} paintOrder="stroke">{n.label}</text>
                        )}
                      </g>
                    );
                  })}
                </g>
              </svg>
              <div className="absolute bottom-4 left-4 flex flex-wrap gap-3 rounded-xl bg-ink-2/90 px-3 py-2 text-[12px] text-[#c9cbd1] backdrop-blur">
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-c-narkotik" />{t('Manba', 'Источник')}</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-[2px] border border-ink bg-white" />{t('Karta', 'Карта')}</span>
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rotate-45 bg-lime" />USDT</span>
                <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-white bg-ink" />{t('Admin', 'Админ')}</span>
              </div>
              <div className="absolute right-4 top-4 flex flex-col gap-1">
                {[[Plus, () => zoom(1.2)], [Minus, () => zoom(0.83)], [Maximize2, () => setView({ k: 1, x: 0, y: 0 })]].map(([I, f], i) => {
                  const Icon = I as any;
                  return <button key={i} onClick={f as any} className="grid h-8 w-8 place-items-center rounded-lg bg-ink-2 text-[#c9cbd1] hover:bg-ink-3 hover:text-white" aria-label="zoom"><Icon size={15} /></button>;
                })}
              </div>
            </>
          )}
        </Panel>

        <div className="space-y-4">
          {sel && (
            <Panel className="p-5">
              <div className="label">{isSrc(sel) ? kindName(sel.type, l) : kindName(sel.type, l)}</div>
              <div className="mono mt-1 break-all text-[16px] font-semibold">{sel.label}</div>
              {isSrc(sel) ? (
                <>
                  <div className="mt-3 flex items-center gap-3"><CatBadge c={sel.category!} /><Risk value={sel.risk!} /></div>
                  <button onClick={() => navigate(`/sources/${sel.sid}`)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-[10px] bg-ink py-2.5 text-[14px] font-medium text-white hover:bg-ink-3"><ExternalLink size={15} />{t('Manbani ochish', 'Открыть источник')}</button>
                </>
              ) : (
                <p className="mt-2 text-[13px] text-muted">{t(`${neighbors.get(sel.id)?.size ?? 0} ta manbada uchraydi — bu manbalar bitta tarmoqqa birlashtirildi.`, `Встречается в ${neighbors.get(sel.id)?.size ?? 0} источниках — они объединены в одну сеть.`)}</p>
              )}
            </Panel>
          )}
          {focus && g && (() => {
            const n = g.networks.find((x) => x.code === focus);
            if (!n || !n.keys.length) return null;
            return (
              <Panel className="!border-ink p-5">
                <span className="label">{t(`${n.code}: asosiy bo'g'inlar`, `${n.code}: ключевые звенья`)}</span>
                <p className="mt-1 text-[12.5px] text-muted">{t("Algoritm har bir izni olib tashlab ko'radi: tarmoq nechta qismga bo'linadi. Shu izni bloklash — tarmoqqa eng katta zarba.", 'Алгоритм по очереди убирает каждое звено и смотрит, на сколько частей распадётся сеть. Блокировка такого звена бьёт по сети сильнее всего.')}</p>
                <div className="mt-3 space-y-1.5">
                  {n.keys.map((k, i) => (
                    <button key={k.id} onMouseEnter={() => setHover(k.id)} onMouseLeave={() => setHover(null)}
                      className="flex w-full items-center gap-3 rounded-[10px] border border-line px-3 py-2.5 text-left hover:border-ink">
                      <span className="num grid h-6 w-6 place-items-center rounded-md bg-ink text-[12px] font-bold text-lime">{i + 1}</span>
                      <span className="min-w-0 flex-1"><span className="mono block truncate text-[13px]">{k.label}</span>
                        <span className="text-[12px] text-muted">{kindName(k.kind, l)} · {t(`${k.reach} ta manbani bog'laydi`, `связывает ${k.reach} источн.`)}</span></span>
                      <span className="text-right"><span className="num block text-[15px] font-semibold text-risk-hi">{Math.round(k.share * 100)}%</span>
                        <span className="text-[11px] text-muted">{k.split > 0 ? t(`+${k.split} bo'lak`, `+${k.split} части`) : t('qamrov', 'охват')}</span></span>
                    </button>
                  ))}
                </div>
              </Panel>
            );
          })()}
          <Panel delay={0.05} className="p-5">
            <div className="flex items-center justify-between"><span className="label">{t('Aniqlangan tarmoqlar', 'Выявленные сети')}</span>
              {focus && <button onClick={() => setFocus(null)} className="text-[12.5px] font-medium text-lime-ink hover:underline">{t('Hammasi', 'Все')}</button>}</div>
            <div className="mt-3 space-y-1.5">
              {!g && [0, 1, 2, 3].map((i) => <Skeleton key={i} h={44} />)}
              {g?.networks.map((n) => (
                <motion.button key={n.id} whileTap={{ scale: 0.98 }} onClick={() => setFocus(focus === n.code ? null : n.code)}
                  className={`flex w-full items-center gap-3 rounded-[10px] border px-3 py-2.5 text-left transition ${focus === n.code ? 'border-ink bg-ink text-white' : 'border-line hover:border-line-2'}`}>
                  <span className="num rounded-md px-1.5 py-0.5 text-[12px] font-bold text-white" style={{ background: riskColor(n.risk) }}>{n.code}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{catName(n.category, l)}</span><span className={`text-[12px] ${focus === n.code ? 'text-[#a7aab2]' : 'text-muted'}`}>{n.size} {t('manba', 'источн.')}</span></span>
                  <span className="num text-[13px] font-semibold" style={{ color: focus === n.code ? '#C8F031' : riskColor(n.risk) }}>{n.risk}</span>
                </motion.button>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
