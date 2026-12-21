import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api, ApiError, ensureCsrf } from '../lib/api';
import { useLang } from '../lib/i18n';
import { ROLE } from '../lib/format';
import { Logo } from '../components/ui';
import type { User } from '../components/Layout';

type Demo = { password: string; accounts: { login: string; role: keyof typeof ROLE }[] } | null;

// Фон: «рентген» — линия сканирования проходит по сети и подсвечивает скрытые связи
function XrayCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    let w = 0, h = 0, raf = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize();
    const N = 46;
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const nodes = Array.from({ length: N }, (_, i) => ({ x: rnd(), y: rnd(), vx: (rnd() - 0.5) * 0.00012, vy: (rnd() - 0.5) * 0.00012, hub: i < 6 }));
    const edges: [number, number][] = [];
    for (let i = 6; i < N; i++) edges.push([i, Math.floor(rnd() * 6)]);
    for (let i = 0; i < 4; i++) edges.push([i, i + 1]);
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t0 = performance.now();
    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      const scanY = ((t * 0.16) % 1.25) * h;
      ctx.clearRect(0, 0, w, h);
      for (const n of nodes) { if (!reduce) { n.x += n.vx; n.y += n.vy; } if (n.x < 0.02 || n.x > 0.98) n.vx *= -1; if (n.y < 0.02 || n.y > 0.98) n.vy *= -1; }
      for (const [a, b] of edges) {
        const A = nodes[a], B = nodes[b];
        const ay = A.y * h, by = B.y * h;
        const lit = Math.max(0, 1 - Math.abs((ay + by) / 2 - scanY) / 140);
        ctx.strokeStyle = `rgba(200,240,49,${0.05 + lit * 0.55})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(A.x * w, ay); ctx.lineTo(B.x * w, by); ctx.stroke();
      }
      for (const n of nodes) {
        const y = n.y * h;
        const lit = Math.max(0, 1 - Math.abs(y - scanY) / 120);
        ctx.fillStyle = n.hub ? `rgba(200,240,49,${0.35 + lit * 0.65})` : `rgba(255,255,255,${0.18 + lit * 0.6})`;
        ctx.beginPath(); ctx.arc(n.x * w, y, n.hub ? 4.5 : 2.2, 0, Math.PI * 2); ctx.fill();
      }
      const g = ctx.createLinearGradient(0, scanY - 90, 0, scanY + 2);
      g.addColorStop(0, 'rgba(200,240,49,0)');
      g.addColorStop(1, 'rgba(200,240,49,0.16)');
      ctx.fillStyle = g; ctx.fillRect(0, scanY - 90, w, 92);
      ctx.fillStyle = 'rgba(200,240,49,.7)'; ctx.fillRect(0, scanY, w, 1);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    addEventListener('resize', resize);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />;
}

export default function Login({ onDone }: { onDone: (u: User) => void }) {
  const [l, setL, t] = useLang();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [demo, setDemo] = useState<Demo>(null);

  useEffect(() => {
    ensureCsrf();
    api<{ demo: Demo }>('/api/health').then((r) => setDemo(r.demo)).catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = await api<{ user: User }>('/api/login', { method: 'POST', body: { login: login.trim(), password } });
      onDone(r.user);
    } catch (x) {
      const s = x instanceof ApiError ? x.status : 0;
      if (s === 423) setErr(t(`Hisob vaqtincha bloklangan (5 marta xato). ${Math.ceil((x as ApiError).body.retryIn / 60)} daqiqadan so'ng urining.`, `Учётная запись временно заблокирована (5 ошибок). Повторите через ${Math.ceil((x as ApiError).body.retryIn / 60)} мин.`));
      else if (s === 429) setErr(t("Juda ko'p urinish. Bir daqiqa kuting.", 'Слишком много попыток. Подождите минуту.'));
      else if (s === 401 || s === 400) setErr(t("Login yoki parol noto'g'ri", 'Неверный логин или пароль'));
      else setErr(t("Server bilan aloqa yo'q", 'Нет связи с сервером'));
    } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_1fr]">
      <div className="dark relative hidden overflow-hidden bg-ink lg:block">
        <XrayCanvas />
        <div className="relative z-10 flex h-full flex-col justify-between p-12">
          <Logo dark size={32} />
          <div className="max-w-lg">
            <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className="text-[44px] font-semibold leading-[1.05] tracking-tight text-white">
              {t("Telegramdagi yashirin savdo tarmoqlarini ko'ring", 'Видеть скрытые сети торговли в Telegram')}
            </motion.h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3, duration: 0.6 }} className="mt-5 text-[16px] leading-relaxed text-[#a7aab2]">
              {t("Sun'iy intellekt ochiq kanal va botlardagi noqonuniy savdoni aniqlaydi, ularni umumiy karta va administratorlar bo'yicha tarmoqqa bog'laydi va profilaktika inspektorlariga xavfli hududlarni oldindan ko'rsatadi.",
                'ИИ находит незаконную торговлю в открытых каналах и ботах, связывает их в сети по общим картам и администраторам и заранее показывает инспекторам профилактики опасные районы.')}
            </motion.p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[12.5px] text-[#8d9099]">
            <span>Jamoat xavfsizligi — 2026</span><span>FDTU · {t("Farg'ona davlat texnika universiteti", 'Ферганский государственный технический университет')}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col px-6 py-8 md:px-14">
        <div className="flex items-center justify-between">
          <div className="lg:hidden"><Logo /></div>
          <div className="ml-auto flex rounded-[10px] border border-line bg-surface p-0.5 text-[12px] font-semibold">
            {(['uz', 'ru'] as const).map((x) => (
              <button key={x} onClick={() => setL(x)} className={`rounded-[8px] px-2.5 py-1 uppercase ${l === x ? 'bg-ink text-white' : 'text-muted'}`}>{x}</button>
            ))}
          </div>
        </div>
        <div className="m-auto w-full max-w-[400px] py-10">
          <h2 className="text-[28px] font-semibold tracking-tight">{t('Tizimga kirish', 'Вход в систему')}</h2>
          <p className="mt-1.5 text-[14px] text-muted">{t('Faqat vakolatli xodimlar uchun. Barcha harakatlar jurnalga yoziladi.', 'Только для уполномоченных сотрудников. Все действия записываются в журнал.')}</p>
          <form onSubmit={submit} className="mt-8 space-y-4" autoComplete="on">
            <label className="block">
              <span className="label">{t('Login', 'Логин')}</span>
              <input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" maxLength={64} required
                className="mt-1.5 w-full rounded-[10px] border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none transition focus:border-ink focus:ring-4 focus:ring-lime/40" />
            </label>
            <label className="block">
              <span className="label">{t('Parol', 'Пароль')}</span>
              <div className="relative mt-1.5">
                <input value={password} onChange={(e) => setPassword(e.target.value)} type={show ? 'text' : 'password'} autoComplete="current-password" maxLength={128} required
                  className="w-full rounded-[10px] border border-line bg-surface px-3.5 py-2.5 pr-11 text-[15px] outline-none transition focus:border-ink focus:ring-4 focus:ring-lime/40" />
                <button type="button" onClick={() => setShow(!show)} aria-label="show" className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-sunk">
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            {err && <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-2 rounded-[10px] border border-[#f3c4c6] bg-[#fdf0f0] px-3 py-2.5 text-[13.5px] text-[#a3262b]"><Lock size={15} className="mt-0.5 shrink-0" />{err}</motion.div>}
            <button disabled={busy} className="group flex w-full items-center justify-center gap-2 rounded-[10px] bg-ink py-3 text-[15px] font-semibold text-white transition hover:bg-ink-3 disabled:opacity-60">
              {busy ? t('Tekshirilmoqda…', 'Проверяем…') : t('Kirish', 'Войти')}
              <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </form>

          {demo && (
            <div className="mt-8 rounded-[14px] border border-dashed border-line-2 p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck size={15} className="text-lime-ink" />{t('Demo rejimi: hakamlar uchun hisoblar', 'Демо-режим: учётные записи для жюри')}</div>
              <p className="mt-1 text-[12.5px] text-muted">{t('Har bir rol turli huquqlarga ega — tanlang:', 'У каждой роли свои права — выберите:')}</p>
              <div className="mt-3 grid gap-1.5">
                {demo.accounts.map((a) => (
                  <button key={a.login} onClick={() => { setLogin(a.login); setPassword(demo.password); setErr(''); }}
                    className={`flex items-center justify-between rounded-[10px] border px-3 py-2 text-left text-[13px] transition ${login === a.login ? 'border-ink bg-ink text-white' : 'border-line bg-surface hover:border-line-2'}`}>
                    <span className="mono">{a.login}</span>
                    <span className={login === a.login ? 'text-lime' : 'text-muted'}>{ROLE[a.role][l]}</span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[12px] text-muted">{t('Haqiqiy tizimda demo rejimi o‘chiriladi (DEMO_MODE=off).', 'В рабочей системе демо-режим отключается (DEMO_MODE=off).')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
