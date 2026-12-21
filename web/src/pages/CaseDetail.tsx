import { nu } from '../lib/alphabet';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Bot, Hash, Lock, MapPin, Send, Users } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useLang } from '../lib/i18n';
import { PRIORITY, ROLE, STATUS, ago, day, time } from '../lib/format';
import { navigate } from '../lib/router';
import { CatBadge, ErrorBox, Panel, Risk, Skeleton } from '../components/ui';
import type { User } from '../components/Layout';
import type { CaseRow } from './Cases';

type Note = { id: number; text: string; ts: number; author: string; role: string };
type Data = { case: CaseRow; notes: Note[]; sources: { id?: number; handle?: string; kind: string; risk: number }[] };

export default function CaseDetail({ id, user }: { id: string; user: User }) {
  const [l, , t] = useLang();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => { setErr(null); api<Data>(`/api/cases/${encodeURIComponent(id)}`).then(setD).catch((e) => setErr(e instanceof ApiError ? e.status : 0)); };
  useEffect(load, [id]);

  const send = async () => {
    if (note.trim().length < 2 || busy) return;
    setBusy(true);
    try { await api(`/api/cases/${d!.case.id}/notes`, { method: 'POST', body: { text: note } }); setNote(''); load(); } finally { setBusy(false); }
  };
  const setStatus = async (s: string) => {
    setD((x) => x && { ...x, case: { ...x.case, status: s } });
    try { await api(`/api/cases/${d!.case.id}`, { method: 'PATCH', body: { status: s } }); } catch { load(); }
  };

  if (err === 404 || err === 400) {
    return (
      <div className="grid place-items-center py-20 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ink text-lime"><Lock size={24} /></span>
        <h2 className="mt-4 text-[20px] font-semibold">{t('Ish topilmadi', 'Дело не найдено')}</h2>
        <p className="mt-1 max-w-md text-[14px] text-muted">{t("Bunday ish yo'q yoki u boshqa tumanga tegishli. Urinish xavfsizlik jurnaliga yozildi.", 'Такого дела нет или оно относится к другому району. Попытка записана в журнал безопасности.')}</p>
        <button onClick={() => navigate('/cases')} className="mt-5 rounded-[10px] bg-ink px-4 py-2.5 text-[14px] font-medium text-white">{t('Ishlarga qaytish', 'К делам')}</button>
      </div>
    );
  }
  const c = d?.case;
  return (
    <div>
      <button onClick={() => navigate('/cases')} className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-text"><ArrowLeft size={15} />{t('Ishlar', 'Дела')}</button>
      {err !== null && <ErrorBox onRetry={load} />}
      {!d && err === null && <div className="card p-6"><Skeleton h={26} w={300} /></div>}
      {d && c && (
        <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <Panel scan className="p-6">
              <div className="num text-[12.5px] text-muted">#{c.id} · {day(c.created_at, l)}</div>
              <h1 className="mt-1 text-[24px] font-semibold tracking-tight">{c.title}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {c.category && <CatBadge c={c.category} />}
                <span className="inline-flex items-center gap-1 rounded-full bg-sunk px-2 py-[3px] text-[12px]"><MapPin size={12} />{l === 'uz' ? nu(c.d_uz) : c.d_ru}</span>
                <span className="rounded-full bg-sunk px-2 py-[3px] text-[12px]">{t('Ustuvorlik', 'Приоритет')}: <b>{PRIORITY[c.priority][l]}</b></span>
              </div>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {['open', 'in_progress', 'closed'].map((s) => (
                  <button key={s} onClick={() => setStatus(s)} className={`rounded-[10px] px-3 py-1.5 text-[13px] font-medium transition ${c.status === s ? 'bg-ink text-white' : 'border border-line hover:bg-sunk'}`}>{STATUS[s][l]}</button>
                ))}
              </div>
            </Panel>
            <Panel delay={0.05}>
              <div className="border-b border-line px-5 py-4"><span className="label">{t('Ish yozuvlari', 'Записи по делу')}</span></div>
              <div className="space-y-4 px-5 py-4">
                <AnimatePresence initial={false}>
                  {d.notes.map((n) => (
                    <motion.div key={n.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-bold ${n.role === 'inspector' ? 'bg-lime text-ink' : 'bg-ink text-white'}`}>{n.author.slice(0, 1)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[12.5px] text-muted"><b className="text-text">{n.author}</b> · {ROLE[n.role]?.[l]} · {day(n.ts, l)} {time(n.ts)}</div>
                        {/* текст выводится как текст — HTML/скрипты внутри не выполняются */}
                        <p className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed">{n.text}</p>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
              <div className="border-t border-line p-4">
                <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3}
                  onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); }}
                  placeholder={t('Natija, kuzatuv yoki keyingi qadam…', 'Результат, наблюдение или следующий шаг…')}
                  className="w-full rounded-[10px] border border-line bg-paper p-3 text-[14px] outline-none focus:border-ink focus:bg-surface" />
                <div className="mt-2 flex justify-end"><button onClick={send} disabled={busy || note.trim().length < 2} className="inline-flex items-center gap-2 rounded-[10px] bg-ink px-4 py-2 text-[14px] font-medium text-white disabled:opacity-50"><Send size={14} />{t('Yozish', 'Добавить')}</button></div>
              </div>
            </Panel>
          </div>
          <div className="space-y-4">
            <Panel delay={0.1} className="p-5">
              <span className="label">{t('Tarmoq', 'Сеть')} {c.network}</span>
              {c.risk != null && <div className="mt-3"><Risk value={c.risk} wide /></div>}
              <div className="mt-4 space-y-1.5">
                {d.sources.map((s, i) => (
                  <button key={i} disabled={!s.id} onClick={() => s.id && navigate(`/sources/${s.id}`)} className="flex w-full items-center gap-3 rounded-[10px] border border-line px-3 py-2 text-left enabled:hover:bg-sunk">
                    {s.kind === 'bot' ? <Bot size={15} className="text-muted" /> : s.kind === 'group' ? <Users size={15} className="text-muted" /> : <Hash size={15} className="text-muted" />}
                    <span className="mono min-w-0 flex-1 truncate text-[13px]">{s.handle ?? t('Yashirilgan (ehtiyojga qarab)', 'Скрыто (по необходимости)')}</span>
                    <Risk value={s.risk} />
                  </button>
                ))}
              </div>
              {user.role === 'inspector' && <p className="mt-3 text-[12px] text-muted">{t("Inspektor manba niklari va karta raqamlarini ko'rmaydi — faqat bilish zarur bo'lgan ma'lumot.", 'Инспектор не видит ники и номера карт — только необходимое для работы.')}</p>}
            </Panel>
            <Panel delay={0.15} className="p-5 text-[13px] text-muted">
              <span className="label">{t('Biriktirilgan', 'Ответственный')}</span>
              <div className="mt-2 text-[15px] font-medium text-text">{c.assignee ?? t('biriktirilmagan', 'не назначен')}</div>
              <div className="mt-1">{t('Yaratilgan', 'Создано')} {ago(c.created_at, l)}</div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
