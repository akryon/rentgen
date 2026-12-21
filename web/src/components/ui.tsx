import { animate, motion, useInView, useMotionValue, useTransform } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { AlertTriangle, Inbox, RotateCw } from 'lucide-react';
import { CAT, riskColor } from '../lib/format';
import { useLang } from '../lib/i18n';

export function Logo({ dark = false, size = 28 }: { dark?: boolean; size?: number }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill={dark ? '#C8F031' : '#17181B'} />
        <circle cx="16" cy="16" r="8.5" fill="none" stroke={dark ? '#17181B' : '#C8F031'} strokeWidth="2.4" />
        <circle cx="16" cy="16" r="2.6" fill={dark ? '#17181B' : '#C8F031'} />
        <path d="M4 16h5M23 16h5" stroke={dark ? '#17181B' : '#C8F031'} strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <span className={`font-bold tracking-[0.14em] text-[15px] ${dark ? 'text-white' : 'text-ink'}`}>RENTGEN</span>
    </div>
  );
}

export function CountUp({ value, decimals = 0, className = '' }: { value: number; decimals?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const txt = useTransform(mv, (v) => v.toLocaleString('ru-RU', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  useEffect(() => {
    if (!inView) return;
    const c = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [inView, value, mv]);
  return <motion.span ref={ref} className={`num ${className}`}>{txt}</motion.span>;
}

export function Panel({ children, className = '', scan = false, delay = 0 }: { children: ReactNode; className?: string; scan?: boolean; delay?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
      className={`card relative overflow-hidden ${className}`}
    >
      {scan && <div className="scanline" style={{ animationDelay: `${delay + 0.15}s` }} />}
      {children}
    </motion.section>
  );
}

export function PageHead({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[26px] leading-tight font-semibold tracking-tight text-ink">{title}</h1>
        {sub && <p className="text-muted text-[14px] mt-1 max-w-2xl">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function CatBadge({ c }: { c: string }) {
  const [l] = useLang();
  const meta = CAT[c] ?? CAT.legal;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-[3px] text-[12px] font-medium text-text whitespace-nowrap">
      <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />
      {meta[l]}
    </span>
  );
}

export function Pill({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-[3px] text-[12px] font-medium whitespace-nowrap ${tone}`}>{children}</span>;
}

export function Risk({ value, wide = false }: { value: number; wide?: boolean }) {
  return (
    <div className={`flex items-center gap-2 ${wide ? 'w-40' : 'w-28'}`}>
      <div className="h-1.5 flex-1 rounded-full bg-sunk overflow-hidden">
        <motion.div initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="h-full rounded-full" style={{ background: riskColor(value) }} />
      </div>
      <span className="num text-[12px] w-6 text-right font-semibold" style={{ color: riskColor(value) }}>{value}</span>
    </div>
  );
}

export function Skeleton({ h = 16, w = '100%', className = '' }: { h?: number; w?: number | string; className?: string }) {
  return <div className={`skeleton ${className}`} style={{ height: h, width: w }} />;
}

export function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center text-muted">
      <Inbox size={28} strokeWidth={1.5} className="mb-2 text-faint" />
      <p className="text-[14px]">{text}</p>
    </div>
  );
}

export function ErrorBox({ onRetry }: { onRetry?: () => void }) {
  const [, , t] = useLang();
  return (
    <div className="card flex items-center gap-3 p-4 text-[14px]">
      <AlertTriangle size={18} className="text-risk-md shrink-0" />
      <span className="flex-1">{t("Ma'lumotni yuklab bo'lmadi. Internet aloqasini tekshiring.", 'Не удалось загрузить данные. Проверьте соединение.')}</span>
      {onRetry && (
        <button onClick={onRetry} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 font-medium hover:bg-sunk">
          <RotateCw size={14} /> {t('Qayta', 'Повторить')}
        </button>
      )}
    </div>
  );
}

export function Spark({ data, color = 'var(--color-ink)', h = 32, w = 120, fill = true }: { data: number[]; color?: string; h?: number; w?: number; fill?: boolean }) {
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, h - 2 - (v / max) * (h - 4)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden>
      {fill && <path d={`${d} L${w},${h} L0,${h} Z`} fill={color} opacity={0.08} />}
      <motion.path d={d} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: 'easeOut' }} />
    </svg>
  );
}

export function Btn({ children, onClick, kind = 'ghost', disabled, type = 'button', className = '' }:
  { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'dark' | 'danger'; disabled?: boolean; type?: 'button' | 'submit'; className?: string }) {
  const k = {
    primary: 'bg-lime text-ink hover:bg-lime-2 font-semibold',
    dark: 'bg-ink text-white hover:bg-ink-3 font-medium',
    ghost: 'border border-line bg-surface hover:bg-sunk text-text font-medium',
    danger: 'border border-[#f3c4c6] bg-[#fdf0f0] text-[#a3262b] hover:bg-[#fbe2e2] font-medium',
  }[kind];
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-[10px] px-3.5 py-2 text-[14px] transition-colors disabled:opacity-50 disabled:cursor-not-allowed active:scale-[.98] ${k} ${className}`}>
      {children}
    </button>
  );
}
