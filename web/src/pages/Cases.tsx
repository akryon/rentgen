import { nu } from '../lib/alphabet';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Briefcase, MapPin, MessageSquare, Plus, UserCheck, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useLang } from '../lib/i18n';
import { PRIORITY, STATUS, ago, riskColor } from '../lib/format';
import { navigate } from '../lib/router';
import { Btn, CatBadge, Empty, ErrorBox, PageHead, Panel, Pill, Skeleton } from '../components/ui';
import type { User } from '../components/Layout';

export type CaseRow = { id: number; title: string; status: string; priority: string; created_at: number; district_id: number; network_id: number; network: string; category: string; risk: number; d_uz: string; d_ru: string; assignee: string | null; assignee_id: number | null; notes: number };

const DISTRICTS: [number, string, string][] = [[1, 'Bektemir', 'Бектемир'], [2, 'Chilonzor', 'Чиланзар'], [3, 'Mirobod', 'Мирабад'], [4, "Mirzo Ulug'bek", 'Мирзо-Улугбек'], [5, 'Olmazor', 'Алмазар'], [6, 'Sergeli', 'Сергели'], [7, 'Shayxontohur', 'Шайхантахур'], [8, 'Uchtepa', 'Учтепа'], [9, 'Yakkasaroy', 'Яккасарай'], [10, 'Yashnobod', 'Яшнабад'], [11, 'Yunusobod', 'Юнусабад'], [12, 'Yangihayot', 'Янгихаёт']];

function NewCase({ onClose, onDone }: { onClose: () => void; onDone: (id: number) => void }) {
  const [l, , t] = useLang();
  const [nets, setNets] = useState<{ id: number; code: string; category: string; risk: number }[]>([]);
  const [insp, setInsp] = useState<{ id: number; name: string; district_id: number }[]>([]);
  const [f, setF] = useState({ network_id: 0, district_id: 2, assignee_id: 0, priority: 'high' });
  const [err, setErr] = useState('');
  useEffect(() => {
    api('/api/graph').then((g) => { setNets(g.networks); if (g.networks[0]) setF((x) => ({ ...x, network_id: g.networks[0].id })); }).catch(() => {});
    api('/api/inspectors').then((r) => setInsp(r.rows)).catch(() => {});
  }, []);
  const avail = insp.filter((i) => i.district_id === f.district_id);
  const submit = async () => {
    setErr('');
    try {
      const r = await api<{ id: number }>('/api/cases', { method: 'POST', body: { network_id: f.network_id, district_id: f.district_id, assignee_id: f.assignee_id || null, priority: f.priority } });
      onDone(r.id);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'error'); }
  };
  const sel = 'mt-1.5 w-full rounded-[10px] border border-line bg-surface px-3 py-2.5 text-[14px]';
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ y: 16 }} animate={{ y: 0 }} className="card w-full max-w-md p-6">
        <div className="flex items-center justify-between"><h3 className="text-[18px] font-semibold">{t('Yangi ish', 'Новое дело')}</h3><button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-sunk" aria-label="close"><X size={16} /></button></div>
        <div className="mt-4 space-y-3">
          <label className="block"><span className="label">{t('Tarmoq', 'Сеть')}</span>
            <select className={sel} value={f.network_id} onChange={(e) => setF({ ...f, network_id: +e.target.value })}>{nets.map((n) => <option key={n.id} value={n.id}>{n.code} · {t('xavf', 'риск')} {n.risk}</option>)}</select></label>
          <label className="block"><span className="label">{t('Tuman', 'Район')}</span>
            <select className={sel} value={f.district_id} onChange={(e) => setF({ ...f, district_id: +e.target.value, assignee_id: 0 })}>{DISTRICTS.map(([id, uz, ru]) => <option key={id} value={id}>{l === 'uz' ? nu(uz) : ru}</option>)}</select></label>
          <label className="block"><span className="label">{t('Inspektor', 'Инспектор')}</span>
            <select className={sel} value={f.assignee_id} onChange={(e) => setF({ ...f, assignee_id: +e.target.value })}>
              <option value={0}>{avail.length ? t('— biriktirilmagan —', '— не назначен —') : t('— bu tumanda inspektor yo‘q —', '— в районе нет инспектора —')}</option>
              {avail.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select></label>
          <div><span className="label">{t('Ustuvorlik', 'Приоритет')}</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">{['high', 'medium', 'low'].map((p) => <button key={p} onClick={() => setF({ ...f, priority: p })} className={`rounded-[10px] border py-2 text-[13px] font-medium ${f.priority === p ? 'border-ink bg-ink text-white' : 'border-line'}`}>{PRIORITY[p][l]}</button>)}</div></div>
        </div>
        {err && <p className="mt-3 text-[13px] text-risk-hi">{err}</p>}
        <div className="mt-5 flex justify-end gap-2"><Btn onClick={onClose}>{t('Bekor qilish', 'Отмена')}</Btn><Btn kind="dark" onClick={submit} disabled={!f.network_id}>{t('Yaratish', 'Создать')}</Btn></div>
      </motion.div>
    </motion.div>
  );
}

export default function Cases({ user }: { user: User }) {
  const [l, , t] = useLang();
  const [rows, setRows] = useState<CaseRow[] | null>(null);
  const [err, setErr] = useState(false);
  const [modal, setModal] = useState(false);
  const load = () => { setErr(false); api<{ rows: CaseRow[] }>('/api/cases').then((r) => setRows(r.rows)).catch(() => setErr(true)); };
  useEffect(load, []);
  const inspector = user.role === 'inspector';
  return (
    <div>
      <PageHead title={inspector ? t('Mening ishlarim', 'Мои дела') : t('Ishlar', 'Дела')}
        sub={inspector ? t(`Faqat ${user.district?.uz} tumaniga tegishli ishlar ko‘rinadi — boshqa tumanlar ishlari sizdan yopiq.`, `Видны только дела района ${user.district?.ru} — дела других районов для вас закрыты.`)
          : t('Aniqlangan tarmoqlar bo‘yicha ishlar va ularning profilaktika inspektorlariga biriktirilishi.', 'Дела по выявленным сетям и их закрепление за инспекторами профилактики.')}
        right={!inspector && <Btn kind="primary" onClick={() => setModal(true)}><Plus size={16} />{t('Yangi ish', 'Новое дело')}</Btn>} />
      {err && <ErrorBox onRetry={load} />}
      {!rows && !err && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="card p-5"><Skeleton h={18} w={140} /><Skeleton h={14} className="mt-4" /></div>)}</div>}
      {rows && rows.length === 0 && <Panel><Empty text={t('Hozircha ishlar yo‘q', 'Пока дел нет')} /></Panel>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows?.map((c, i) => (
          <Panel key={c.id} delay={i * 0.04} className="cursor-pointer p-5 transition hover:border-line-2 hover:shadow-[0_8px_30px_rgba(0,0,0,.06)]">
            <button onClick={() => navigate(`/cases/${c.id}`)} className="block w-full text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-lime"><Briefcase size={18} /></span>
                  <div><div className="num text-[12px] text-muted">#{c.id}</div><div className="text-[15px] font-semibold">{c.title}</div></div>
                </div>
                <Pill tone={STATUS[c.status]?.tone}>{STATUS[c.status]?.[l]}</Pill>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {c.category && <CatBadge c={c.category} />}
                <span className="inline-flex items-center gap-1 rounded-full bg-sunk px-2 py-[3px] text-[12px]"><MapPin size={12} />{l === 'uz' ? nu(c.d_uz) : c.d_ru}</span>
                <span className="rounded-full px-2 py-[3px] text-[12px] font-medium text-white" style={{ background: c.priority === 'high' ? 'var(--color-risk-hi)' : c.priority === 'medium' ? 'var(--color-risk-md)' : 'var(--color-risk-lo)' }}>{PRIORITY[c.priority][l]}</span>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[12.5px] text-muted">
                <span className="flex items-center gap-1.5"><UserCheck size={14} />{c.assignee ?? t('biriktirilmagan', 'не назначен')}</span>
                <span className="flex items-center gap-3"><span className="flex items-center gap-1"><MessageSquare size={13} />{c.notes}</span><span>{ago(c.created_at, l)}</span></span>
              </div>
              {c.risk != null && <div className="mt-3 h-1 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full" style={{ width: `${c.risk}%`, background: riskColor(c.risk) }} /></div>}
            </button>
          </Panel>
        ))}
      </div>
      <AnimatePresence>{modal && <NewCase onClose={() => setModal(false)} onDone={(id) => { setModal(false); navigate(`/cases/${id}`); }} />}</AnimatePresence>
    </div>
  );
}
