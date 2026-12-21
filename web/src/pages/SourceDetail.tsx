import { nu } from '../lib/alphabet';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Bot, Check, CreditCard, Eye, Hash, KeyRound, Link2, Sparkles, User as UserIcon, Users, Wallet, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useLang } from '../lib/i18n';
import { CAT, STATUS, ago, catName, fmt, kindName, riskColor, time, day } from '../lib/format';
import { navigate } from '../lib/router';
import { normWord } from '../lib/normalize';
import { Btn, CatBadge, ErrorBox, Panel, Pill, Risk, Skeleton } from '../components/ui';

type Post = { id: number; ts: number; text: string; label: string; confidence: number; probs: Record<string, number>; evidence: { token: string; weight: number }[]; review: string | null; reviewer: string | null };
type Art = { id: number; kind: string; masked: string; hits: number; shared: number };
type Data = { source: any; posts: Post[]; artifacts: Art[]; linked: { id: number; handle: string; kind: string; risk: number; category: string }[] };

const ART_ICON: Record<string, any> = { card: CreditCard, wallet: Wallet, admin: UserIcon, bot: Bot, phone: KeyRound, link: Link2 };

// Подсветка: React-элементы, без innerHTML — вредоносный текст не может выполниться
function Highlighted({ text, tokens }: { text: string; tokens: Set<string> }) {
  const parts = text.split(/(\s+)/);
  return (
    <>
      {parts.map((p, i) => {
        const n = normWord(p);
        return n && tokens.has(n) ? <mark key={i} className="rounded-[4px] bg-lime/70 px-0.5 text-ink">{p}</mark> : <span key={i}>{p}</span>;
      })}
    </>
  );
}

function RevealModal({ art, onClose }: { art: Art; onClose: () => void }) {
  const [, , t] = useLang();
  const [reason, setReason] = useState('');
  const [value, setValue] = useState<string | null>(null);
  const [left, setLeft] = useState(30);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!value) return;
    const i = setInterval(() => setLeft((x) => { if (x <= 1) { clearInterval(i); onClose(); } return x - 1; }), 1000);
    return () => clearInterval(i);
  }, [value, onClose]);
  const submit = async () => {
    setErr('');
    try { const r = await api<{ value: string }>(`/api/artifacts/${art.id}/reveal`, { method: 'POST', body: { reason } }); setValue(r.value); }
    catch (e) { setErr(e instanceof ApiError && e.status === 403 ? t("Ruxsat yo'q", 'Нет доступа') : t("Sababni kamida 10 belgi bilan yozing", 'Укажите причину — не меньше 10 символов')); }
  };
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }} className="card w-full max-w-md p-6">
        <div className="flex items-start justify-between">
          <div><div className="label">{t("Shaxsiy ma'lumotni ochish", 'Раскрыть персональные данные')}</div><div className="mono mt-1 text-[18px] font-semibold">{art.masked}</div></div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-sunk" aria-label="close"><X size={16} /></button>
        </div>
        {!value ? (
          <>
            <p className="mt-4 text-[13.5px] text-muted">{t("To'liq qiymat shifrlangan (AES-256-GCM). Ochish sababi va sizning loginingiz audit jurnaliga yoziladi.", 'Полное значение зашифровано (AES-256-GCM). Причина и ваш логин попадут в журнал аудита.')}</p>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} rows={3} autoFocus
              placeholder={t("Masalan: bank so'rovi uchun, ish R-02", 'Например: для запроса в банк, дело R-02')}
              className="mt-3 w-full rounded-[10px] border border-line bg-paper p-3 text-[14px] outline-none focus:border-ink focus:bg-surface" />
            {err && <p className="mt-2 text-[13px] text-risk-hi">{err}</p>}
            <div className="mt-4 flex justify-end gap-2"><Btn onClick={onClose}>{t('Bekor qilish', 'Отмена')}</Btn><Btn kind="dark" onClick={submit} disabled={reason.trim().length < 10}>{t('Ochish', 'Раскрыть')}</Btn></div>
          </>
        ) : (
          <div className="mt-5">
            <div className="mono select-all rounded-[10px] bg-ink px-4 py-3 text-[16px] text-lime">{value}</div>
            <p className="mt-3 text-[12.5px] text-muted">{t(`Yozildi. Oyna ${left} soniyadan keyin yopiladi.`, `Записано в журнал. Окно закроется через ${left} с.`)}</p>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

export default function SourceDetail({ id }: { id: string }) {
  const [l, , t] = useLang();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<number | null>(null);
  const [reveal, setReveal] = useState<Art | null>(null);
  const [toast, setToast] = useState<{ v: number; acc: number } | null>(null);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 4200); return () => clearTimeout(h); }, [toast]);
  const load = () => { setErr(null); api<Data>(`/api/sources/${encodeURIComponent(id)}`).then(setD).catch((e) => setErr(e instanceof ApiError ? e.status : 0)); };
  useEffect(load, [id]);

  const review = async (p: Post, decision: 'confirmed' | 'rejected') => {
    setD((x) => x && { ...x, posts: x.posts.map((y) => (y.id === p.id ? { ...y, review: decision, reviewer: 'siz' } : y)) });
    try {
      const r = await api<{ modelVersion: number; accuracy: number }>(`/api/posts/${p.id}/review`, { method: 'POST', body: { decision } });
      setToast({ v: r.modelVersion, acc: r.accuracy });
    } catch { load(); }
  };
  const s = d?.source;
  const flagged = useMemo(() => d?.posts.filter((p) => p.label !== 'legal').length ?? 0, [d]);

  if (err === 404 || err === 400) return <div className="py-20 text-center text-muted">{t('Manba topilmadi', 'Источник не найден')}</div>;
  return (
    <div>
      <button onClick={() => navigate('/sources')} className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-text"><ArrowLeft size={15} />{t('Manbalar', 'Источники')}</button>
      {err !== null && <ErrorBox onRetry={load} />}
      {!d && err === null && <div className="card p-6"><Skeleton h={28} w={260} /><Skeleton h={14} w={380} className="mt-3" /></div>}
      {d && s && (
        <>
          <Panel scan className="p-6">
            <div className="flex flex-wrap items-center gap-5">
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-ink text-lime">
                {s.kind === 'bot' ? <Bot size={24} /> : s.kind === 'group' ? <Users size={24} /> : <Hash size={24} />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="mono truncate text-[22px] font-semibold">{s.handle}</h1>
                  <CatBadge c={s.category} />
                  <Pill tone={STATUS[s.status]?.tone}>{STATUS[s.status]?.[l]}</Pill>
                </div>
                <div className="mt-1 text-[13.5px] text-muted">
                  {kindName(s.kind, l)} · {s.title} · {l === 'uz' ? nu(s.d_uz) : s.d_ru} · <span className="num">{fmt(s.subscribers)}</span> {t('obunachi', 'подписчиков')} · {t('yaratilgan', 'создан')} {day(s.created, l)}
                </div>
              </div>
              <div className="flex items-center gap-6">
                {s.network_code && (
                  <button onClick={() => navigate('/graph')} className="text-left">
                    <div className="label">{t('Tarmoq', 'Сеть')}</div>
                    <div className="num mt-1 rounded-md bg-ink px-2.5 py-1 text-[15px] font-bold text-lime">{s.network_code}</div>
                  </button>
                )}
                <div>
                  <div className="label">{t('Xavf', 'Риск')}</div>
                  <div className="num mt-0.5 text-[34px] font-semibold leading-none" style={{ color: riskColor(s.risk) }}>{s.risk}</div>
                </div>
              </div>
            </div>
          </Panel>

          <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_360px]">
            <Panel delay={0.05}>
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <span className="label">{t('Postlar va AI qarori', 'Посты и решение ИИ')}</span>
                <span className="text-[12.5px] text-muted"><span className="num">{flagged}</span> / <span className="num">{d.posts.length}</span> {t('belgilangan', 'отмечено')}</span>
              </div>
              <div className="divide-y divide-line">
                {d.posts.map((p) => {
                  const toks = new Set(p.evidence.map((e) => e.token));
                  const bad = p.label !== 'legal';
                  return (
                    <div key={p.id} className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                        <span className="num">{day(p.ts, l)} {time(p.ts)}</span>
                        <span className="h-1 w-1 rounded-full bg-faint" />
                        <span className="flex items-center gap-1.5 font-medium" style={{ color: CAT[p.label]?.color }}><Sparkles size={13} />{catName(p.label, l)} · <span className="num">{Math.round(p.confidence * 100)}%</span></span>
                        {p.review && <Pill tone={p.review === 'confirmed' ? 'bg-ink text-lime' : 'bg-sunk text-muted'}>{p.review === 'confirmed' ? t('Tasdiqlangan', 'Подтверждено') : t('Rad etilgan', 'Отклонено')}{p.reviewer ? ` · ${p.reviewer}` : ''}</Pill>}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap break-words text-[14.5px] leading-relaxed"><Highlighted text={p.text} tokens={toks} /></p>
                      {bad && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {p.evidence.slice(0, 5).map((e) => <span key={e.token} className="mono rounded-md bg-sunk px-1.5 py-0.5 text-[11.5px] text-muted">{e.token} <span className="text-lime-ink">+{e.weight.toFixed(1)}</span></span>)}
                          {!p.review && (
                            <span className="ml-auto flex gap-1.5">
                              <button onClick={() => review(p, 'confirmed')} className="inline-flex items-center gap-1 rounded-lg bg-ink px-2.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-ink-3"><Check size={13} />{t('Tasdiqlash', 'Подтвердить')}</button>
                              <button onClick={() => review(p, 'rejected')} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-[12.5px] font-medium hover:bg-sunk"><X size={13} />{t('Xato', 'Ложное')}</button>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Panel>

            <div className="space-y-4">
              <Panel delay={0.1} className="p-5">
                <span className="label">{t('Izlar (raqamli dalillar)', 'Следы (цифровые улики)')}</span>
                <p className="mt-1 text-[12.5px] text-muted">{t("Boshqa manbalarda ham uchrasa — tarmoq belgisi", 'Если встречается и в других источниках — признак сети')}</p>
                <div className="mt-3 space-y-1.5">
                  {d.artifacts.length === 0 && <p className="py-3 text-[13px] text-faint">{t('Izlar topilmadi', 'Следов нет')}</p>}
                  {d.artifacts.map((a) => {
                    const Icon = ART_ICON[a.kind] ?? Hash;
                    const sensitive = ['card', 'wallet', 'phone'].includes(a.kind);
                    return (
                      <div key={a.id} className="flex items-center gap-3 rounded-[10px] border border-line px-3 py-2.5">
                        <Icon size={16} className="shrink-0 text-muted" />
                        <div className="min-w-0 flex-1"><div className="mono truncate text-[13px]">{a.masked}</div><div className="text-[11.5px] text-muted">{kindName(a.kind, l)}</div></div>
                        {a.shared > 1 && <span className="num rounded-md bg-[#fde4e4] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#a3262b]">×{a.shared}</span>}
                        {sensitive && <button onClick={() => setReveal(a)} title={t('Ochish', 'Раскрыть')} aria-label="reveal" className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-sunk hover:text-text"><Eye size={14} /></button>}
                      </div>
                    );
                  })}
                </div>
              </Panel>
              <Panel delay={0.15} className="p-5">
                <span className="label">{t("Bog'langan manbalar", 'Связанные источники')}</span>
                <div className="mt-3 space-y-1">
                  {d.linked.length === 0 && <p className="py-2 text-[13px] text-faint">{t("Bog'lanish yo'q", 'Связей нет')}</p>}
                  {d.linked.map((x) => (
                    <button key={x.id} onClick={() => navigate(`/sources/${x.id}`)} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left hover:bg-sunk">
                      <span className="mono min-w-0 flex-1 truncate text-[13px]">{x.handle}</span><Risk value={x.risk} />
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel delay={0.2} className="p-5">
                <span className="label">{t('Nega shunday qaror?', 'Почему такое решение?')}</span>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">
                  {t("Model har bir so'z qaysi toifaga xosligini o'lchaydi. Yashil bilan belgilangan so'zlar qarorga eng ko'p ta'sir qilgan. Model so'nggi qarorni qabul qilmaydi — tahlilchi tasdiqlaydi.",
                    'Модель оценивает, к какой категории тяготеет каждое слово. Подсвеченные слова сильнее всего повлияли на вывод. Окончательное решение — за аналитиком.')}
                </p>
                <div className="mt-3 text-[12px] text-faint">{t('Oxirgi faollik', 'Последняя активность')}: {ago(s.last_seen, l)}</div>
              </Panel>
            </div>
          </div>
        </>
      )}
      <AnimatePresence>{reveal && <RevealModal art={reveal} onClose={() => setReveal(null)} />}</AnimatePresence>
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-[14px] bg-ink px-4 py-3 text-white shadow-2xl">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-lime text-ink"><Sparkles size={17} /></span>
            <div><div className="text-[14px] font-semibold">{t('Model sizning qaroringizdan o‘rgandi', 'Модель научилась на вашем решении')}</div>
              <div className="text-[12.5px] text-[#a7aab2]">{t('versiya', 'версия')} <span className="num text-lime">v1.{toast.v - 1}</span> · {t('aniqlik', 'точность')} <span className="num text-lime">{(toast.acc * 100).toFixed(1)}%</span></div></div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
