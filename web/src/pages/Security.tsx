import { nu } from '../lib/alphabet';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Cookie, Database, FileLock2, Fingerprint, KeyRound, Link2Off, ListChecks, Lock, Play, ScrollText, ShieldAlert, ShieldCheck, Timer, X, Zap } from 'lucide-react';
import { api } from '../lib/api';
import { useLang } from '../lib/i18n';
import { ago, day, time } from '../lib/format';
import { ErrorBox, PageHead, Panel, Skeleton } from '../components/ui';

type Test = { id: string; expected: string; got: string; pass: boolean };
type Audit = { rows: { id: number; ts: number; actor: string; action: string; target: string; ip: string; details: string; hash: string }[]; verify: { ok: boolean; total: number; head?: string; brokenAt?: number } };
type Ev = { rows: { id: number; ts: number; kind: string; actor: string; ip: string; detail: string }[]; counts: { kind: string; n: number }[] };

const TESTS: Record<string, [string, string]> = {
  sqli_login: ['SQL-in’eksiya kirish formasida', 'SQL-инъекция в форме входа'],
  login_ok: ['Test hisobiga kirish', 'Вход тестовой учётной записи'],
  idor_read: ['IDOR: boshqa tuman ishini o‘qish', 'IDOR: чтение дела другого района'],
  idor_write: ['IDOR: boshqa tuman ishiga yozish', 'IDOR: запись в дело другого района'],
  idor_list: ['Ro‘yxatda faqat o‘z tumani', 'В списке только свой район'],
  priv_audit: ['Imtiyozni oshirish: auditni ochish', 'Повышение прав: открыть аудит'],
  priv_sources: ['Imtiyozni oshirish: manbalar ro‘yxati', 'Повышение прав: список источников'],
  mass_assign: ['Ommaviy o‘zlashtirish (tumanni almashtirish)', 'Массовое присвоение (смена района)'],
  xss_stored: ['Saqlanadigan XSS (zararli eslatma)', 'Хранимая XSS (вредная заметка)'],
  csrf_token: ['CSRF: tokensiz so‘rov', 'CSRF: запрос без токена'],
  csrf_origin: ['CSRF: begona saytdan so‘rov', 'CSRF: запрос с чужого сайта'],
  forged_session: ['Soxta sessiya cookie', 'Поддельная cookie сессии'],
  big_body: ['Juda katta so‘rov (DoS)', 'Слишком большой запрос (DoS)'],
  sqli_search: ['SQL-in’eksiya qidiruvda', 'SQL-инъекция в поиске'],
  sqli_sort: ['SQL-in’eksiya saralashda', 'SQL-инъекция в сортировке'],
  bruteforce: ['Parolni tanlash (brute force)', 'Подбор пароля (brute force)'],
  headers: ['Xavfsizlik sarlavhalari', 'Заголовки безопасности'],
  runtime: ['Ishga tushirish', 'Запуск'],
};

const CONTROLS: [any, string, string, string, string][] = [
  [Database, 'Parametrlangan SQL', 'Параметризованный SQL', "Barcha so'rovlar ? parametrlari bilan, saralash — oq ro'yxat", 'Все запросы с параметрами ?, сортировка — белый список'],
  [Fingerprint, 'Obyekt darajasidagi ruxsat', 'Доступ на уровне объекта', "Har bir ish uchun tuman tekshiruvi (IDOR), begona — 404", 'Проверка района для каждого дела (IDOR), чужое — 404'],
  [ShieldCheck, 'CSP va XSS', 'CSP и XSS', "Faqat o'z skriptlari; matn faqat matn sifatida chiqariladi", 'Только свои скрипты; текст выводится как текст'],
  [Cookie, 'Sessiya', 'Сессия', 'HMAC imzosi, httpOnly + Secure + SameSite=Strict, 8 soat', 'Подпись HMAC, httpOnly + Secure + SameSite=Strict, 8 ч'],
  [Link2Off, 'CSRF himoyasi', 'Защита от CSRF', 'Ikki marta yuboriladigan token + Origin tekshiruvi', 'Двойной токен + проверка Origin'],
  [KeyRound, 'Parollar', 'Пароли', 'scrypt + tuz, 5 xatodan keyin bloklash, doimiy vaqtli taqqoslash', 'scrypt + соль, блок после 5 ошибок, сравнение за постоянное время'],
  [FileLock2, "Shaxsiy ma'lumotlar shifrlangan", 'Персональные данные зашифрованы', 'AES-256-GCM; ochish — sabab bilan va jurnalga', 'AES-256-GCM; раскрытие — с причиной и в журнал'],
  [ScrollText, "O'zgarmas audit", 'Неизменяемый аудит', "Har bir yozuv oldingisining SHA-256 xeshini saqlaydi", 'Каждая запись хранит SHA-256 предыдущей'],
  [Timer, 'Cheklovlar', 'Ограничения', "So'rovlar chastotasi, 32 KB tana, zod sxemalari", 'Частота запросов, тело 32 КБ, схемы zod'],
  [Lock, 'Minimal huquqlar', 'Минимальные права', "Inspektor nik va karta raqamlarini ko'rmaydi", 'Инспектор не видит ники и номера карт'],
  [Zap, 'Maʼlumot chiqib ketmaydi', 'Данные не утекают', "Model serverda; tashqi AI API yo'q; havolalar ochilmaydi (SSRF yo'q)", 'Модель на сервере; нет внешних ИИ-API; ссылки не открываются (нет SSRF)'],
  [ListChecks, 'Avtotestlar', 'Автотесты', 'npm test — har bir hujum avtomatik tekshiriladi', 'npm test — каждая атака проверяется автоматически'],
];

const EVK: Record<string, [string, string]> = {
  idor_attempt: ['IDOR urinish', 'Попытка IDOR'], forbidden_role: ['Ruxsatsiz bo‘lim', 'Чужой раздел'], login_fail: ['Noto‘g‘ri parol', 'Неверный пароль'],
  account_locked: ['Hisob bloklandi', 'Учётка заблокирована'], login_locked: ['Bloklangan hisobga kirish', 'Вход в заблокированную'], csrf_token: ['CSRF token yo‘q', 'Нет CSRF-токена'],
  csrf_origin: ['Begona Origin', 'Чужой Origin'], sqli_probe: ['SQLi namunasi', 'Похоже на SQLi'], xss_probe: ['XSS namunasi', 'Похоже на XSS'], rate_limit: ['Chastota cheklovi', 'Лимит частоты'], login_rate_limit: ['Kirish cheklovi', 'Лимит входа'],
};

const ACT: Record<string, [string, string]> = {
  login: ['tizimga kirdi', 'вошёл'], logout: ['chiqdi', 'вышел'], login_fail: ['noto‘g‘ri parol', 'неверный пароль'], view_source: ['manbani ko‘rdi', 'открыл источник'],
  view_case: ['ishni ko‘rdi', 'открыл дело'], reveal_artifact: ['shaxsiy ma’lumotni ochdi', 'раскрыл персональные данные'], review_post: ['postni tekshirdi', 'проверил пост'],
  create_case: ['ish yaratdi', 'создал дело'], add_note: ['yozuv qo‘shdi', 'добавил запись'], case_status: ['holatni o‘zgartirdi', 'сменил статус'], analyze: ['matnni tekshirdi', 'проверил текст'],
  access_denied: ['RUXSAT RAD ETILDI', 'ДОСТУП ЗАПРЕЩЁН'], selftest: ['xavfsizlik testini boshladi', 'запустил проверку безопасности'],
};

export default function Security() {
  const [l, , t] = useLang();
  const [run, setRun] = useState<{ passed: number; total: number; results: Test[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(0);
  const [audit, setAudit] = useState<Audit | null>(null);
  const [ev, setEv] = useState<Ev | null>(null);
  const [err, setErr] = useState(false);

  const load = () => {
    setErr(false);
    api<Audit>('/api/audit').then(setAudit).catch(() => setErr(true));
    api<Ev>('/api/security/events').then(setEv).catch(() => setErr(true));
  };
  useEffect(load, []);
  useEffect(() => {
    if (!run || shown >= run.results.length) return;
    const h = setTimeout(() => setShown((x) => x + 1), 140);
    return () => clearTimeout(h);
  }, [run, shown]);

  const start = async () => {
    setBusy(true); setRun(null); setShown(0);
    try { setRun(await api('/api/security/selftest', { method: 'POST' })); load(); } catch { setErr(true); } finally { setBusy(false); }
  };
  const done = run && shown >= run.results.length;

  return (
    <div>
      <PageHead title={t('Xavfsizlik va audit', 'Безопасность и аудит')} sub={t("Tizim o'zini o'zi hujum qilib tekshiradi: IDOR, SQL-in'eksiya, XSS, CSRF, parol tanlash va boshqalar — haqiqiy HTTP so'rovlar bilan.", 'Система сама себя атакует настоящими HTTP-запросами: IDOR, SQL-инъекции, XSS, CSRF, подбор пароля и другое.')} />
      {err && <div className="mb-4"><ErrorBox onRetry={load} /></div>}

      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Panel className="dark !border-ink !bg-ink p-6 text-white" scan={busy}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="label !text-[#a7aab2]">{t('Hujum simulyatsiyasi', 'Симуляция атак')}</div>
              <div className="mt-1 text-[22px] font-semibold">{run ? t(`${run.passed} / ${run.total} hujum qaytarildi`, `${run.passed} / ${run.total} атак отбито`) : t('17 ta hujum ssenariysi', '17 сценариев атак')}</div>
            </div>
            <button onClick={start} disabled={busy} className="inline-flex items-center gap-2 rounded-[10px] bg-lime px-5 py-3 text-[14.5px] font-semibold text-ink transition hover:bg-lime-2 disabled:opacity-60">
              <Play size={16} />{busy ? t('Hujum qilinmoqda…', 'Атакуем…') : run ? t('Qayta tekshirish', 'Проверить снова') : t('Tekshiruvni boshlash', 'Запустить проверку')}
            </button>
          </div>
          <div className="mt-5 grid gap-1.5 sm:grid-cols-2">
            <AnimatePresence>
              {run?.results.slice(0, shown).map((r) => (
                <motion.div key={r.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-3 rounded-[10px] bg-ink-2 px-3 py-2.5">
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md ${r.pass ? 'bg-lime text-ink' : 'bg-risk-hi text-white'}`}>{r.pass ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px]">{l === 'uz' ? nu(TESTS[r.id]?.[0] ?? '') : TESTS[r.id]?.[1]}</span>
                  <span className="mono shrink-0 text-[11.5px] text-[#8d9099]">{r.got}</span>
                </motion.div>
              ))}
            </AnimatePresence>
            {!run && !busy && <p className="col-span-2 text-[13.5px] text-[#a7aab2]">{t("Tugmani bosing — server o'ziga qarshi haqiqiy hujumlarni bajaradi va natijani ko'rsatadi. Bu tekshiruvlar npm test avtotestlarida ham bor.", 'Нажмите кнопку — сервер выполнит против себя настоящие атаки и покажет итог. Эти же проверки есть в автотестах npm test.')}</p>}
            {busy && [0, 1, 2, 3].map((i) => <div key={i} className="h-10 rounded-[10px] bg-ink-2" />)}
          </div>
          {done && run.passed === run.total && <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex items-center gap-2 rounded-[10px] border border-lime/40 px-3 py-2.5 text-[13.5px] text-lime"><ShieldCheck size={16} />{t('Barcha hujumlar qaytarildi. Urinishlar xavfsizlik jurnaliga yozildi.', 'Все атаки отбиты. Попытки записаны в журнал безопасности.')}</motion.div>}
        </Panel>

        <Panel delay={0.05} className="p-5">
          <span className="label">{t('Audit zanjiri', 'Цепочка аудита')}</span>
          {!audit ? <Skeleton h={80} className="mt-3" /> : (
            <>
              <div className={`mt-3 flex items-center gap-3 rounded-[12px] p-3 ${audit.verify.ok ? 'bg-lime-soft' : 'bg-[#fdf0f0]'}`}>
                <span className={`grid h-10 w-10 place-items-center rounded-xl ${audit.verify.ok ? 'bg-lime text-ink' : 'bg-risk-hi text-white'}`}>{audit.verify.ok ? <ShieldCheck size={20} /> : <ShieldAlert size={20} />}</span>
                <div><div className="text-[14.5px] font-semibold">{audit.verify.ok ? t("Zanjir butun — o'zgartirish yo'q", 'Цепочка цела — подделок нет') : t(`Buzilish: #${audit.verify.brokenAt}`, `Нарушение: #${audit.verify.brokenAt}`)}</div>
                  <div className="text-[12.5px] text-muted"><span className="num">{audit.verify.total}</span> {t('ta yozuv tekshirildi', 'записей проверено')}</div></div>
              </div>
              {audit.verify.head && <div className="mono mt-3 break-all rounded-[10px] bg-paper p-2.5 text-[11px] text-muted">head: {audit.verify.head}</div>}
              <p className="mt-3 text-[12.5px] leading-relaxed text-muted">{t("Har bir yozuv oldingi yozuvning SHA-256 xeshini o'z ichiga oladi. Bitta yozuvni ham o'chirish yoki o'zgartirish butun zanjirni buzadi.", 'Каждая запись содержит SHA-256 предыдущей. Удаление или правка даже одной записи ломает всю цепочку.')}</p>
            </>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CONTROLS.map(([I, uz, ru, duz, dru], i) => (
          <Panel key={uz} delay={0.03 * i} className="p-4">
            <div className="flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-sunk"><I size={16} /></span><span className="text-[14px] font-semibold">{l === 'uz' ? nu(uz) : ru}</span></div>
            <p className="mt-2 text-[12.5px] leading-snug text-muted">{l === 'uz' ? nu(duz) : dru}</p>
          </Panel>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Panel delay={0.1}>
          <div className="border-b border-line px-5 py-4"><span className="label">{t('Xavfsizlik hodisalari', 'События безопасности')}</span>
            <div className="mt-2 flex flex-wrap gap-1.5">{ev?.counts.map((c) => <span key={c.kind} className="rounded-full bg-sunk px-2 py-0.5 text-[12px]">{l === 'uz' ? nu(EVK[c.kind]?.[0] ?? '') ?? c.kind : EVK[c.kind]?.[1] ?? c.kind} <b className="num">{c.n}</b></span>)}</div></div>
          <div className="scroll-thin max-h-[380px] overflow-auto">
            {ev?.rows.length === 0 && <p className="px-5 py-6 text-[13px] text-faint">{t("Hozircha hodisa yo'q — hujum simulyatsiyasini ishga tushiring", 'Событий пока нет — запустите симуляцию атак')}</p>}
            {ev?.rows.map((r) => (
              <div key={r.id} className="flex items-center gap-3 border-b border-line px-5 py-2.5 text-[13px] last:border-0">
                <ShieldAlert size={15} className="shrink-0 text-risk-hi" />
                <span className="w-44 shrink-0 truncate font-medium">{l === 'uz' ? nu(EVK[r.kind]?.[0] ?? '') ?? r.kind : EVK[r.kind]?.[1] ?? r.kind}</span>
                <span className="mono min-w-0 flex-1 truncate text-[12px] text-muted">{r.actor} · {r.detail}</span>
                <span className="shrink-0 text-[11.5px] text-faint">{ago(r.ts, l)}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel delay={0.15}>
          <div className="border-b border-line px-5 py-4"><span className="label">{t('Audit jurnali', 'Журнал аудита')}</span></div>
          <div className="scroll-thin max-h-[420px] overflow-auto">
            {audit?.rows.map((r) => (
              <div key={r.id} className="grid grid-cols-[52px_1fr_auto] items-center gap-3 border-b border-line px-5 py-2.5 text-[13px] last:border-0">
                <span className="num text-[11.5px] text-faint">#{r.id}</span>
                <span className="min-w-0"><span className="font-medium">{r.actor}</span> <span className={r.action === 'access_denied' ? 'font-medium text-risk-hi' : 'text-muted'}>· {(l === 'uz' ? nu(ACT[r.action]?.[0] ?? '') : ACT[r.action]?.[1]) ?? r.action}</span>{r.target ? <span className="mono text-[12px] text-muted"> · {r.target}</span> : null}{r.details ? <span className="block truncate text-[12px] text-faint">{r.details}</span> : null}</span>
                <span className="text-right"><span className="num block text-[11.5px] text-muted">{day(r.ts, l)} {time(r.ts)}</span><span className="mono block text-[10.5px] text-faint">{r.hash.slice(0, 10)}…</span></span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
