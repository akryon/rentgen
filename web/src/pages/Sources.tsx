import { nu } from '../lib/alphabet';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Bot, ChevronLeft, ChevronRight, Hash, Search, Users } from 'lucide-react';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import { STATUS, ago, catName, fmt, kindName } from '../lib/format';
import { navigate } from '../lib/router';
import { CatBadge, Empty, ErrorBox, PageHead, Panel, Pill, Risk, Skeleton } from '../components/ui';

type Row = { id: number; kind: string; handle: string; title: string; subscribers: number; category: string; risk: number; status: string; last_seen: number; posts: number; network: string | null; d_uz: string; d_ru: string };
const CATS = ['illicit', 'narkotik', 'soxta_pul', 'soxta_hujjat', 'maxfiy_baza', 'legal', ''];

export default function Sources() {
  const [l, , t] = useLang();
  const [q, setQ] = useState('');
  const [qd, setQd] = useState('');
  const [cat, setCat] = useState('illicit');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('risk');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; rows: Row[]; pageSize: number } | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => { const h = setTimeout(() => { setQd(q); setPage(1); }, 250); return () => clearTimeout(h); }, [q]);
  useEffect(() => {
    const ac = new AbortController();
    const p = new URLSearchParams({ sort, dir, page: String(page) });
    if (qd) p.set('q', qd);
    if (cat) p.set('category', cat);
    if (status) p.set('status', status);
    setErr(false);
    api(`/api/sources?${p}`, { signal: ac.signal }).then(setData).catch((e) => { if (e.name !== 'AbortError') setErr(true); });
    return () => ac.abort();
  }, [qd, cat, status, sort, dir, page]);

  const head = (key: string, label: string, cls = '') => (
    <th className={`px-4 py-3 text-left font-medium ${cls}`}>
      <button onClick={() => { if (sort === key) setDir(dir === 'desc' ? 'asc' : 'desc'); else { setSort(key); setDir('desc'); } setPage(1); }}
        className={`inline-flex items-center gap-1 hover:text-text ${sort === key ? 'text-text' : ''}`}>
        {label}{sort === key && (dir === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
      </button>
    </th>
  );
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div>
      <PageHead title={t('Manbalar', 'Источники')} sub={t("Kuzatuvdagi ochiq kanallar, guruhlar va botlar. Xavf darajasi postlar, faollik va tarmoq bog'lanishlaridan hisoblanadi.", 'Каналы, группы и боты под наблюдением. Риск считается по постам, активности и связям в сети.')} />
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-[220px] flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={64} placeholder={t('Nik yoki nom bo‘yicha qidirish', 'Поиск по нику или названию')}
              className="w-full rounded-[10px] border border-line bg-paper py-2 pl-9 pr-3 text-[14px] outline-none focus:border-ink focus:bg-surface" />
          </label>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded-[10px] border border-line bg-surface px-3 py-2 text-[14px]">
            <option value="">{t('Barcha holatlar', 'Все статусы')}</option>
            {['new', 'review', 'block_request', 'monitoring'].map((s) => <option key={s} value={s}>{STATUS[s][l]}</option>)}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {CATS.map((c) => (
            <button key={c || 'all'} onClick={() => { setCat(c); setPage(1); }}
              className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${cat === c ? 'bg-ink text-white' : 'bg-sunk text-muted hover:text-text'}`}>
              {c === 'illicit' ? t('Barcha xavfli', 'Все опасные') : c === '' ? t('Hammasi', 'Все') : catName(c, l)}
            </button>
          ))}
        </div>
      </Panel>

      {err && <div className="mt-4"><ErrorBox /></div>}
      <Panel delay={0.05} className="mt-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-[14px]">
            <thead className="border-b border-line bg-paper/60 text-[12.5px] text-muted">
              <tr>
                <th className="px-4 py-3 text-left font-medium">{t('Manba', 'Источник')}</th>
                <th className="px-4 py-3 text-left font-medium">{t('Toifa', 'Категория')}</th>
                {head('risk', t('Xavf', 'Риск'))}
                <th className="px-4 py-3 text-left font-medium">{t('Tarmoq', 'Сеть')}</th>
                {head('subscribers', t('Obunachilar', 'Подписчики'), 'text-right')}
                {head('last_seen', t('Oxirgi post', 'Последний пост'))}
                <th className="px-4 py-3 text-left font-medium">{t('Holat', 'Статус')}</th>
              </tr>
            </thead>
            <tbody>
              {!data && Array.from({ length: 8 }, (_, i) => <tr key={i}><td colSpan={7} className="px-4 py-3"><Skeleton h={18} /></td></tr>)}
              {data?.rows.map((r, i) => (
                <motion.tr key={r.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.02 }}
                  onClick={() => navigate(`/sources/${r.id}`)} className="cursor-pointer border-b border-line last:border-0 hover:bg-paper">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-sunk text-ink" title={kindName(r.kind, l)}>
                        {r.kind === 'bot' ? <Bot size={16} /> : r.kind === 'group' ? <Users size={16} /> : <Hash size={16} />}
                      </span>
                      <div className="min-w-0"><div className="mono truncate font-medium">{r.handle}</div><div className="truncate text-[12.5px] text-muted">{r.title} · {l === 'uz' ? nu(r.d_uz) : r.d_ru}</div></div>
                    </div>
                  </td>
                  <td className="px-4 py-3"><CatBadge c={r.category} /></td>
                  <td className="px-4 py-3"><Risk value={r.risk} /></td>
                  <td className="px-4 py-3">{r.network ? <span className="num rounded-md bg-ink px-2 py-1 text-[12px] font-semibold text-lime">{r.network}</span> : <span className="text-faint">—</span>}</td>
                  <td className="num px-4 py-3 text-right">{fmt(r.subscribers)}</td>
                  <td className="px-4 py-3 text-muted">{ago(r.last_seen, l)}</td>
                  <td className="px-4 py-3"><Pill tone={STATUS[r.status]?.tone}>{STATUS[r.status]?.[l]}</Pill></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {data && data.rows.length === 0 && <Empty text={t('Hech narsa topilmadi', 'Ничего не найдено')} />}
        </div>
        {data && data.total > 0 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[13px] text-muted">
            <span><span className="num">{data.total}</span> {t('ta manba', 'источников')}</span>
            <div className="flex items-center gap-2">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="grid h-8 w-8 place-items-center rounded-lg border border-line disabled:opacity-40" aria-label="prev"><ChevronLeft size={15} /></button>
              <span className="num">{page} / {pages}</span>
              <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="grid h-8 w-8 place-items-center rounded-lg border border-line disabled:opacity-40" aria-label="next"><ChevronRight size={15} /></button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
