import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight, Bot, Briefcase, CreditCard, Hash, Network, Radio, TrendingUp, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import { CAT, ago, catName, day, fmt, riskColor } from '../lib/format';
import { navigate } from '../lib/router';
import { CatBadge, CountUp, ErrorBox, PageHead, Panel, Risk, Skeleton } from '../components/ui';
import type { User } from '../components/Layout';

type Dash = {
  kpi: { sources: number; flaggedSources: number; flagged24h: number; flaggedPrev24h: number; networks: number; cards: number; pendingReview: number; flagged28d: number; openCases: number; forecastWeek: number; forecastTrend: number; rank: number };
  series: { day: number; narkotik: number; soxta_pul: number; soxta_hujjat: number; maxfiy_baza: number }[];
  byCat: { label: string; n: number }[];
  topNetworks: { id: number; code: string; category: string; risk: number; size: number; last_seen: number }[];
  recent: Feed[];
  scope: 'all' | 'district';
};
type Feed = { id: number; ts: number; label: string; confidence: number; district_id: number; source_id: number; handle: string; kind: string; network?: string | null };
const CATS = ['narkotik', 'soxta_pul', 'soxta_hujjat', 'maxfiy_baza'] as const;

function Kpi({ icon: Icon, label, value, foot, delay, accent }: { icon: any; label: string; value: number; foot?: React.ReactNode; delay: number; accent?: boolean }) {
  return (
    <Panel delay={delay} scan={accent} className={`p-5 ${accent ? '!bg-ink !border-ink text-white' : ''}`}>
      <div className="flex items-center justify-between">
        <span className={`label ${accent ? '!text-[#a7aab2]' : ''}`}>{label}</span>
        <span className={`grid h-8 w-8 place-items-center rounded-lg ${accent ? 'bg-lime text-ink' : 'bg-sunk text-ink'}`}><Icon size={16} /></span>
      </div>
      <div className="mt-3 text-[34px] font-semibold leading-none tracking-tight"><CountUp value={value} /></div>
      {foot && <div className={`mt-2.5 text-[12.5px] ${accent ? 'text-[#a7aab2]' : 'text-muted'}`}>{foot}</div>}
    </Panel>
  );
}

function Chart({ series }: { series: Dash['series'] }) {
  const [l] = useLang();
  const [hover, setHover] = useState<number | null>(null);
  const totals = series.map((s) => CATS.reduce((a, c) => a + s[c], 0));
  const max = Math.max(...totals, 1);
  const H = 220;
  return (
    <div className="relative">
      <div className="flex h-[220px] items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
        {series.map((s, i) => {
          let acc = 0;
          return (
            <div key={i} className="relative flex h-full flex-1 cursor-default flex-col justify-end" onMouseEnter={() => setHover(i)}>
              <div className={`absolute inset-x-0 bottom-0 top-0 rounded-md transition-colors ${hover === i ? 'bg-sunk' : ''}`} />
              {CATS.map((c) => {
                const h = (s[c] / max) * (H - 8);
                acc += h;
                return h > 0 ? (
                  <motion.div key={c} initial={{ height: 0 }} animate={{ height: h }} transition={{ duration: 0.7, delay: i * 0.015, ease: [0.16, 1, 0.3, 1] }}
                    className="relative w-full first:rounded-b-[3px] last:rounded-t-[3px]" style={{ background: CAT[c].color, opacity: hover === null || hover === i ? 1 : 0.45 }} />
                ) : null;
              })}
              <span className="sr-only">{acc}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-[11.5px] text-faint num">
        <span>{day(series[0].day, l)}</span><span>{day(series[13].day, l)}</span><span>{day(series[27].day, l)}</span>
      </div>
      <AnimatePresence>
        {hover !== null && (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="pointer-events-none absolute top-0 z-10 w-52 rounded-xl bg-ink p-3 text-[12.5px] text-white shadow-xl"
            style={{ left: `clamp(0px, calc(${(hover / 27) * 100}% - 100px), calc(100% - 208px))` }}>
            <div className="mb-1.5 font-semibold">{day(series[hover].day, l)} · <span className="num text-lime">{totals[hover]}</span></div>
            {CATS.map((c) => (
              <div key={c} className="flex items-center justify-between gap-2 py-0.5">
                <span className="flex items-center gap-1.5 text-[#c9cbd1]"><span className="h-2 w-2 rounded-full" style={{ background: CAT[c].color }} />{catName(c, l)}</span>
                <span className="num">{series[hover][c]}</span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LiveFeed({ initial }: { initial: Feed[] }) {
  const [l, , t] = useLang();
  const [items, setItems] = useState<Feed[]>(initial);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const es = new EventSource('/api/stream');
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);
    es.onmessage = (m) => {
      try {
        const ev = JSON.parse(m.data) as Feed;
        if (ev.label === 'legal') return;
        setItems((x) => [ev, ...x.filter((y) => y.id !== ev.id)].slice(0, 12));
      } catch { /* пропускаем */ }
    };
    return () => es.close();
  }, []);
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 15000); return () => clearInterval(i); }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pt-5">
        <span className="label">{t('Jonli aniqlashlar', 'Находки в реальном времени')}</span>
        <span className={`flex items-center gap-1.5 text-[12px] font-medium ${live ? 'text-lime-ink' : 'text-faint'}`}>
          <span className={`h-2 w-2 rounded-full ${live ? 'pulse-dot bg-lime-2 text-lime-2' : 'bg-faint'}`} />{live ? 'LIVE' : t('ulanmoqda…', 'подключение…')}
        </span>
      </div>
      <div className="scroll-thin mt-3 flex-1 overflow-auto px-3 pb-3">
        <AnimatePresence initial={false}>
          {items.map((f) => (
            <motion.button layout key={f.id} onClick={() => navigate(`/sources/${f.source_id}`)}
              initial={{ opacity: 0, x: -12, backgroundColor: 'rgba(200,240,49,.35)' }} animate={{ opacity: 1, x: 0, backgroundColor: 'rgba(255,255,255,0)' }}
              transition={{ duration: 0.6 }} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2.5 text-left hover:!bg-sunk">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: CAT[f.label]?.color + '1f', color: CAT[f.label]?.color }}>
                {f.kind === 'bot' ? <Bot size={15} /> : f.kind === 'group' ? <Users size={15} /> : <Hash size={15} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="mono block truncate text-[13px] font-medium">{f.handle}</span>
                <span className="block truncate text-[12px] text-muted">{catName(f.label, l)} · <span className="num">{Math.round(f.confidence * 100)}%</span>{f.network ? ` · ${f.network}` : ''}</span>
              </span>
              <span className="shrink-0 text-[11.5px] text-faint">{ago(f.ts, l)}</span>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function Overview({ user }: { user: User }) {
  const [l, , t] = useLang();
  const [d, setD] = useState<Dash | null>(null);
  const [err, setErr] = useState(false);
  const load = () => { setErr(false); api<Dash>('/api/dashboard').then(setD).catch(() => setErr(true)); };
  useEffect(load, []);
  const inspector = user.role === 'inspector';

  const delta = d ? d.kpi.flagged24h - d.kpi.flaggedPrev24h : 0;
  return (
    <div>
      <PageHead
        title={inspector ? t(`${user.district?.uz} tumani: umumiy holat`, `${user.district?.ru}: обзор`) : t('Umumiy holat', 'Обзор')}
        sub={inspector
          ? t("Hududingizdagi aniqlangan noqonuniy savdo faolligi va sizga biriktirilgan ishlar.", 'Активность незаконной торговли в вашем районе и закреплённые за вами дела.')
          : t("Ochiq Telegram manbalaridagi noqonuniy savdo bo'yicha so'nggi 28 kun.", 'Незаконная торговля в открытых Telegram-источниках за последние 28 дней.')}
      />
      {err && <ErrorBox onRetry={load} />}
      {!d && !err && <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="card p-5"><Skeleton h={12} w={90} /><Skeleton h={34} w={80} className="mt-4" /></div>)}</div>}
      {d && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi accent delay={0} icon={Radio} label={t('24 soatda aniqlandi', 'Найдено за 24 часа')} value={d.kpi.flagged24h}
              foot={<span className="flex items-center gap-1">{delta >= 0 ? <ArrowUpRight size={14} className="text-lime" /> : <ArrowDownRight size={14} className="text-lime" />}<span className="num">{delta >= 0 ? '+' : ''}{delta}</span> {t('kechagiga nisbatan', 'к вчера')}</span>} />
            {inspector ? (<>
            <Kpi delay={0.05} icon={Hash} label={t('28 kunda tumanda', 'За 28 дней в районе')} value={d.kpi.flagged28d} foot={t('aniqlangan postlar', 'найденных постов')} />
            <Kpi delay={0.1} icon={TrendingUp} label={t('7 kunlik prognoz', 'Прогноз на 7 дней')} value={Math.round(d.kpi.forecastWeek)}
              foot={<>{t('shahar bo‘yicha', 'по городу')} <span className="num">{d.kpi.rank}</span>{t('-o‘rin', '-е место')} · <span className="num">{d.kpi.forecastTrend > 0 ? '+' : ''}{Math.round(d.kpi.forecastTrend * 100)}%</span></>} />
            <Kpi delay={0.15} icon={Briefcase} label={t('Ochiq ishlar', 'Открытые дела')} value={d.kpi.openCases} foot={t('sizning tumaningizda', 'в вашем районе')} />
            </>) : (<>
            <Kpi delay={0.05} icon={Hash} label={t('Xavfli manbalar', 'Опасные источники')} value={d.kpi.flaggedSources}
              foot={<>{t('kuzatuvda jami', 'всего под наблюдением')} <span className="num">{d.kpi.sources}</span></>} />
            <Kpi delay={0.1} icon={Network} label={t('Aniqlangan tarmoqlar', 'Выявлено сетей')} value={d.kpi.networks}
              foot={t("umumiy karta, hamyon yoki admin bo'yicha", 'по общим картам, кошелькам, админам')} />
            <Kpi delay={0.15} icon={CreditCard} label={t("Bog'langan karta va hamyonlar", 'Связанные карты и кошельки')} value={d.kpi.cards}
              foot={t("shifrlangan holda saqlanadi", 'хранятся в зашифрованном виде')} />
            </>)}
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_380px]">
            <Panel delay={0.2} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="label">{t("Kunlik aniqlashlar, toifalar bo'yicha", 'Находки по дням и категориям')}</span>
                  <div className="mt-1 text-[13px] text-muted">{t('Sichqonchani ustun ustiga olib boring', 'Наведите на столбец')}</div>
                </div>
                <div className="flex flex-wrap gap-3 text-[12.5px]">
                  {CATS.map((c) => <span key={c} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: CAT[c].color }} />{catName(c, l)}</span>)}
                </div>
              </div>
              <div className="mt-5"><Chart series={d.series} /></div>
            </Panel>
            {inspector ? (
              <Panel delay={0.25} className="p-5">
                <span className="label">{t("Toifalar bo'yicha (28 kun)", 'По категориям (28 дней)')}</span>
                <div className="mt-4 space-y-4">
                  {d.byCat.map((c) => {
                    const max = d.byCat[0]?.n || 1;
                    return (
                      <div key={c.label}>
                        <div className="flex justify-between text-[13.5px]"><span>{catName(c.label, l)}</span><span className="num font-semibold">{c.n}</span></div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sunk"><motion.div initial={{ width: 0 }} animate={{ width: `${(c.n / max) * 100}%` }} transition={{ duration: 0.8 }} className="h-full rounded-full" style={{ background: CAT[c.label]?.color }} /></div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-6 grid grid-cols-2 gap-2">
                  <button onClick={() => navigate('/map')} className="rounded-[10px] bg-ink px-3 py-2.5 text-[13.5px] font-medium text-white hover:bg-ink-3">{t('Xavf xaritasi', 'Карта рисков')}</button>
                  <button onClick={() => navigate('/cases')} className="rounded-[10px] border border-line px-3 py-2.5 text-[13.5px] font-medium hover:bg-sunk">{t('Mening ishlarim', 'Мои дела')}</button>
                </div>
              </Panel>
            ) : (
              <Panel delay={0.25} className="h-[340px] xl:h-auto"><LiveFeed initial={d.recent} /></Panel>
            )}
          </div>

          {!inspector && (
            <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
              <Panel delay={0.3} className="p-5">
                <div className="flex items-center justify-between"><span className="label">{t('Eng xavfli tarmoqlar', 'Самые опасные сети')}</span>
                  <button onClick={() => navigate('/graph')} className="text-[13px] font-medium text-lime-ink hover:underline">{t("Grafda ko'rish →", 'Смотреть граф →')}</button></div>
                <div className="mt-3 divide-y divide-line">
                  {d.topNetworks.map((n) => (
                    <div key={n.id} className="flex items-center gap-3 py-3">
                      <span className="num grid h-10 w-14 place-items-center rounded-lg text-[13px] font-bold text-white" style={{ background: riskColor(n.risk) }}>{n.code}</span>
                      <div className="min-w-0 flex-1"><CatBadge c={n.category} /><div className="mt-1 text-[12.5px] text-muted">{n.size} {t('ta manba', 'источников')} · {ago(n.last_seen, l)}</div></div>
                      <Risk value={n.risk} />
                    </div>
                  ))}
                </div>
              </Panel>
              <Panel delay={0.35} className="flex flex-col p-5">
                <span className="label">{t('Inson tekshiruvi', 'Проверка человеком')}</span>
                <p className="mt-3 text-[14px] leading-relaxed text-muted">
                  {t("Model faqat tavsiya beradi. Har bir aniqlashni tahlilchi tasdiqlaydi yoki rad etadi — rad etilganlari prognozga kirmaydi.",
                    'Модель только подсказывает. Каждую находку аналитик подтверждает или отклоняет — отклонённые не попадают в прогноз.')}
                </p>
                <div className="mt-auto flex items-end justify-between pt-5">
                  <div><div className="text-[34px] font-semibold leading-none"><CountUp value={d.kpi.pendingReview} /></div><div className="mt-1 text-[12.5px] text-muted">{t('3 kunda tekshiruv kutmoqda', 'ждут проверки за 3 дня')}</div></div>
                  <button onClick={() => navigate('/sources')} className="rounded-[10px] bg-lime px-4 py-2.5 text-[14px] font-semibold text-ink hover:bg-lime-2">{t('Tekshirish', 'Проверить')}</button>
                </div>
              </Panel>
            </div>
          )}
          <p className="mt-6 text-[12px] text-faint">{t('Hamma raqamlar sintetik demo maʼlumotlar asosida.', 'Все цифры — на синтетических демо-данных.')} {!inspector && <>{fmt(d.kpi.sources)} {t('manba', 'источников')}.</>}</p>
        </>
      )}
    </div>
  );
}
