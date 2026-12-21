import { nu } from '../lib/alphabet';
import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, Briefcase, Fingerprint, LayoutGrid, LogOut, Map, Menu, Radar, ScanText, Share2, ShieldCheck, X } from 'lucide-react';
import { Logo } from './ui';
import { navigate, usePath } from '../lib/router';
import { useLang } from '../lib/i18n';
import { ROLE } from '../lib/format';

export type User = { id: number; login: string; name: string; role: 'analyst' | 'inspector' | 'supervisor'; district: { id: number; uz: string; ru: string } | null };

const NAV = [
  { to: '/', icon: LayoutGrid, uz: 'Umumiy holat', ru: 'Обзор', roles: ['analyst', 'inspector', 'supervisor'] },
  { to: '/sources', icon: Radar, uz: 'Manbalar', ru: 'Источники', roles: ['analyst', 'supervisor'] },
  { to: '/graph', icon: Share2, uz: 'Tarmoqlar', ru: 'Сети', roles: ['analyst', 'supervisor'] },
  { to: '/map', icon: Map, uz: 'Xavf xaritasi', ru: 'Карта рисков', roles: ['analyst', 'inspector', 'supervisor'] },
  { to: '/analyze', icon: ScanText, uz: 'Matnni tekshirish', ru: 'Проверка текста', roles: ['analyst', 'inspector', 'supervisor'] },
  { to: '/cases', icon: Briefcase, uz: 'Ishlar', ru: 'Дела', roles: ['analyst', 'inspector', 'supervisor'] },
  { to: '/security', icon: ShieldCheck, uz: 'Xavfsizlik va audit', ru: 'Безопасность и аудит', roles: ['supervisor'] },
];

export function Layout({ user, onLogout, children }: { user: User; onLogout: () => void; children: ReactNode }) {
  const path = usePath();
  const [l, setL, t] = useLang();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => n.roles.includes(user.role));
  const active = (to: string) => (to === '/' ? path === '/' : path.startsWith(to));

  const nav = (
    <nav className="flex flex-col gap-1">
      {items.map((n) => {
        const on = active(n.to);
        return (
          <a key={n.to} href={n.to} onClick={(e) => { e.preventDefault(); navigate(n.to); setOpen(false); }}
            className={`group relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[14px] transition-colors ${on ? 'text-white' : 'text-[#a7aab2] hover:text-white hover:bg-ink-2'}`}>
            {on && <motion.span layoutId="nav-on" className="absolute inset-0 rounded-[10px] bg-ink-3" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            {on && <motion.span layoutId="nav-bar" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-lime" />}
            <n.icon size={18} strokeWidth={1.8} className={`relative ${on ? 'text-lime' : ''}`} />
            <span className="relative">{l === 'uz' ? nu(n.uz) : n.ru}</span>
          </a>
        );
      })}
    </nav>
  );

  const side = (
    <div className="dark flex h-full flex-col bg-ink px-4 py-5">
      <div className="px-2 pb-6"><Logo dark /></div>
      {nav}
      <div className="mt-auto space-y-3">
        <div className="rounded-xl bg-ink-2 p-3">
          <div className="flex items-center gap-2 text-[12px] text-[#a7aab2]">
            <span className="pulse-dot h-2 w-2 rounded-full bg-lime text-lime" />
            {t('Model mahalliy ishlaydi', 'Модель работает локально')}
          </div>
          <p className="mt-1.5 text-[11.5px] leading-snug text-[#7d8089]">
            {t("Matnlar tashqi xizmatlarga yuborilmaydi", 'Тексты не уходят во внешние сервисы')}
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-xl px-2 py-1">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-lime text-ink"><Fingerprint size={18} /></div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium text-white">{user.login}</div>
            <div className="truncate text-[12px] text-[#8d9099]">{ROLE[user.role][l]}{user.district ? ` · ${user.district[l]}` : ''}</div>
          </div>
          <button onClick={onLogout} title={t('Chiqish', 'Выйти')} aria-label={t('Chiqish', 'Выйти')}
            className="grid h-8 w-8 place-items-center rounded-lg text-[#a7aab2] hover:bg-ink-3 hover:text-white"><LogOut size={16} /></button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-full">
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 lg:block">{side}</aside>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-[260px] lg:hidden" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', stiffness: 400, damping: 40 }}>
              {side}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-paper/85 px-4 backdrop-blur md:px-8">
          <button className="grid h-9 w-9 place-items-center rounded-lg hover:bg-sunk lg:hidden" onClick={() => setOpen(true)} aria-label="menu">
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="lg:hidden"><Logo size={24} /></div>
          <div className="hidden items-center gap-2 text-[13px] text-muted md:flex">
            <Activity size={15} className="text-lime-ink" />
            {t("Toshkent shahri · sintetik demo ma'lumotlar", 'Ташкент · синтетические демо-данные')}
          </div>
          <div className="ml-auto flex items-center rounded-[10px] border border-line bg-surface p-0.5 text-[12px] font-semibold">
            {(['uz', 'ru'] as const).map((x) => (
              <button key={x} onClick={() => setL(x)} className={`rounded-[8px] px-2.5 py-1 uppercase transition-colors ${l === x ? 'bg-ink text-white' : 'text-muted hover:text-text'}`}>{x}</button>
            ))}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
