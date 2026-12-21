import { nu } from '../lib/alphabet';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertOctagon, CheckCircle2, CreditCard, KeyRound, Link2, ScanLine, ShieldAlert, User as UserIcon, Wallet, Bot } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useLang } from '../lib/i18n';
import { CAT, catName, kindName } from '../lib/format';
import { normWord } from '../lib/normalize';
import { Btn, PageHead, Panel, Spark } from '../components/ui';

type Res = { label: string; confidence: number; probs: Record<string, number>; evidence: { token: string; weight: number }[]; artifacts: { kind: string; masked: string }[]; known: { kind: string; masked: string; network: string | null }[] };
type Model = { accuracy: number; n: number; trainSize: number; version: number; feedback: number; history: { v: number; accuracy: number }[]; binary: { precision: number; recall: number; falsePositiveRate: number }; confusion: Record<string, Record<string, number>>; per: Record<string, { precision: number; recall: number; f1: number }> };
const ORDER = ['narkotik', 'soxta_pul', 'soxta_hujjat', 'maxfiy_baza', 'legal'];
const SHORT: Record<string, [string, string]> = { narkotik: ['Giyohvand', 'Нарк.'], soxta_pul: ['Pul', 'Деньги'], soxta_hujjat: ['Hujjat', 'Докум.'], maxfiy_baza: ["Ma'lumot", 'Данные'], legal: ['Qonuniy', 'Законно'] };
const ICON: Record<string, any> = { card: CreditCard, wallet: Wallet, admin: UserIcon, bot: Bot, phone: KeyRound, link: Link2 };

export default function Analyze() {
  const [l, , t] = useLang();
  const [text, setText] = useState('');
  const [res, setRes] = useState<Res | null>(null);
  const [shown, setShown] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ex, setEx] = useState<{ id: string; text: string }[]>([]);
  const [model, setModel] = useState<Model | null>(null);

  useEffect(() => {
    api('/api/examples').then((r) => setEx(r.rows)).catch(() => {});
    api<Model>('/api/model').then(setModel).catch(() => {});
  }, []);

  const run = async () => {
    if (text.trim().length < 3 || busy) return;
    setBusy(true); setErr(''); setRes(null);
    try {
      const [r] = await Promise.all([api<Res>('/api/analyze', { method: 'POST', body: { text } }), new Promise((ok) => setTimeout(ok, 900))]);
      setRes(r); setShown(text);
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 429 ? t("Juda ko'p so'rov, bir daqiqa kuting", 'Слишком много запросов, подождите минуту') : t("Tekshirib bo'lmadi", 'Не удалось проверить'));
    } finally { setBusy(false); }
  };
  const exLabel: Record<string, [string, string]> = { known: ['Ma’lum hamyon', 'Известный кошелёк'], new: ['Yangi alifboda', 'Новый алфавит'], obf: ['Yashirilgan yozuv', 'Замаскированный текст'], docs: ['Soxta hujjat', 'Поддельный документ'], legal: ['Qonuniy e’lon', 'Законное объявление'], xss: ['XSS urinishi', 'Попытка XSS'] };
  const bad = res && res.label !== 'legal';
  const toks = new Set(res?.evidence.map((e) => e.token) ?? []);

  return (
    <div>
      <PageHead title={t('Matnni tekshirish', 'Проверка текста')} sub={t("Har qanday post yoki xabar matnini kiriting — model toifani, ishonchni, qaror sabablarini va raqamli izlarni ko'rsatadi. Model serverning o'zida ishlaydi.", 'Вставьте текст поста или сообщения — модель покажет категорию, уверенность, причины решения и цифровые следы. Модель работает на самом сервере.')} />
      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Panel className="p-5">
          <span className="label">{t('Matn', 'Текст')}</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} rows={9}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run(); }}
            placeholder={t('Post matnini shu yerga qo‘ying…', 'Вставьте текст поста…')}
            className="mt-2 w-full resize-y rounded-[12px] border border-line bg-paper p-4 text-[14.5px] leading-relaxed outline-none focus:border-ink focus:bg-surface" />
          <div className="mt-1 text-right text-[11.5px] text-faint num">{text.length} / 4000</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ex.map((e) => (
              <button key={e.id} onClick={() => { setText(e.text); setRes(null); }} className="rounded-full bg-sunk px-3 py-1.5 text-[12.5px] font-medium text-muted hover:text-text">
                {l === 'uz' ? nu(exLabel[e.id]?.[0] ?? '') : exLabel[e.id]?.[1]}
              </button>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-3">
            <Btn kind="primary" onClick={run} disabled={busy || text.trim().length < 3} className="px-5"><ScanLine size={16} />{busy ? t('Skanerlanmoqda…', 'Сканируем…') : t('Tekshirish', 'Проверить')}</Btn>
            <span className="text-[12px] text-faint">Ctrl + Enter</span>
          </div>
          {err && <p className="mt-3 text-[13px] text-risk-hi">{err}</p>}
        </Panel>

        <Panel delay={0.05} className="relative min-h-[360px] overflow-hidden p-5">
          {busy && <div className="scanline" style={{ animationIterationCount: 'infinite', animationDuration: '0.9s' }} />}
          {!res && !busy && (
            <div className="grid h-full min-h-[320px] place-items-center text-center text-muted">
              <div><ScanLine size={30} strokeWidth={1.4} className="mx-auto mb-3 text-faint" /><p className="text-[14px]">{t('Natija shu yerda chiqadi', 'Результат появится здесь')}</p></div>
            </div>
          )}
          <AnimatePresence>
            {res && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                <div className={`flex items-center gap-4 rounded-[14px] p-4 ${bad ? 'bg-ink text-white' : 'bg-lime-soft'}`}>
                  <span className={`grid h-12 w-12 place-items-center rounded-xl ${bad ? 'bg-risk-hi text-white' : 'bg-lime text-ink'}`}>{bad ? <AlertOctagon size={24} /> : <CheckCircle2 size={24} />}</span>
                  <div className="flex-1">
                    <div className={`text-[12px] font-semibold uppercase tracking-wider ${bad ? 'text-[#a7aab2]' : 'text-lime-ink'}`}>{bad ? t('Noqonuniy savdo belgilari', 'Признаки незаконной торговли') : t('Xavfli belgilar topilmadi', 'Опасных признаков нет')}</div>
                    <div className="text-[20px] font-semibold">{catName(res.label, l)}</div>
                  </div>
                  <div className="text-right"><div className={`num text-[30px] font-semibold leading-none ${bad ? 'text-lime' : ''}`}>{Math.round(res.confidence * 100)}%</div><div className={`text-[11.5px] ${bad ? 'text-[#a7aab2]' : 'text-muted'}`}>{t('ishonch', 'уверенность')}</div></div>
                </div>

                {res.known.length > 0 && (
                  <motion.div initial={{ scale: 0.97, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 }}
                    className="mt-3 flex items-start gap-3 rounded-[12px] border border-[#f3c4c6] bg-[#fdf0f0] p-3 text-[13.5px] text-[#a3262b]">
                    <ShieldAlert size={18} className="mt-0.5 shrink-0" />
                    <div>{res.known.map((k, i) => <div key={i}><b>{kindName(k.kind, l)} <span className="mono">{k.masked}</span></b> {t('bazada bor', 'уже есть в базе')}{k.network ? <> — {t('tarmoq', 'сеть')} <b className="num">{k.network}</b></> : null}</div>)}</div>
                  </motion.div>
                )}

                <div className="mt-4 space-y-2">
                  {ORDER.map((c) => (
                    <div key={c} className="flex items-center gap-3 text-[13px]">
                      <span className="w-44 truncate">{catName(c, l)}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunk"><motion.div initial={{ width: 0 }} animate={{ width: `${(res.probs[c] ?? 0) * 100}%` }} transition={{ duration: 0.7 }} className="h-full rounded-full" style={{ background: CAT[c].color }} /></div>
                      <span className="num w-11 text-right text-muted">{((res.probs[c] ?? 0) * 100).toFixed(c === res.label ? 0 : 1)}%</span>
                    </div>
                  ))}
                </div>

                <div className="mt-5"><span className="label">{t("Qarorga ta'sir qilgan so'zlar", 'Слова, повлиявшие на решение')}</span>
                  <p className="mt-2 rounded-[12px] bg-paper p-3 text-[14px] leading-relaxed break-words">
                    {shown.split(/(\s+)/).map((p, i) => (toks.has(normWord(p)) ? <mark key={i} className="rounded-[4px] bg-lime/70 px-0.5">{p}</mark> : <span key={i}>{p}</span>))}
                  </p>
                </div>
                {res.artifacts.length > 0 && (
                  <div className="mt-4"><span className="label">{t('Topilgan izlar', 'Найденные следы')}</span>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {res.artifacts.map((a, i) => { const I = ICON[a.kind] ?? Link2; return <span key={i} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[12.5px]"><I size={14} className="text-muted" /><span className="mono">{a.masked}</span></span>; })}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </Panel>
      </div>

      {model && (
        <Panel delay={0.1} className="mt-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="order-2 flex items-center gap-4 rounded-[12px] bg-ink px-4 py-3 text-white">
              <div><div className="text-[11px] uppercase tracking-wider text-[#a7aab2]">{t('Versiya', 'Версия')}</div><div className="num text-[20px] font-semibold text-lime">v1.{model.version - 1}</div></div>
              <div><div className="text-[11px] uppercase tracking-wider text-[#a7aab2]">{t('Tahlilchidan o‘rgandi', 'Выучено от аналитиков')}</div><div className="num text-[20px] font-semibold">{model.feedback}</div></div>
              {model.history.length > 1 && <Spark data={model.history.map((h) => h.accuracy * 100 - 80)} color="#C8F031" w={90} h={34} />}
            </div>
            <div><span className="label">{t('Model pasporti', 'Паспорт модели')}</span>
              <p className="mt-1 max-w-3xl text-[13px] text-muted">{t(`Naive Bayes, so'zlar va so'z juftliklari; lotin/kirill va raqam-harflarni normallashtirish. ${model.trainSize} ta sintetik namunada o'qitilgan; sinov — model ko'rmagan ${model.n} ta qayta ifodalangan matnda.`, `Наивный Байес по словам и парам слов; нормализация латиницы/кириллицы и цифр-букв. Обучена на ${model.trainSize} синтетических примерах; проверка — на ${model.n} перефразах, которых модель не видела.`)}</p></div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[[t('Aniqlik (5 toifa)', 'Точность (5 классов)'), model.accuracy], [t('Precision: noqonuniy', 'Precision: незаконное'), model.binary.precision], [t('Recall: noqonuniy', 'Recall: незаконное'), model.binary.recall], [t('Yolg‘on signal', 'Ложные тревоги'), model.binary.falsePositiveRate]].map(([k, v], i) => (
              <div key={i} className="rounded-[12px] bg-paper p-4"><div className="text-[12.5px] text-muted">{k as string}</div><div className="num mt-1 text-[26px] font-semibold">{((v as number) * 100).toFixed(1)}%</div></div>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="text-[12.5px]">
              <thead><tr><th className="px-2 py-1 text-left font-medium text-muted">{t('haqiqiy ↓ / model →', 'истина ↓ / модель →')}</th>{ORDER.map((c) => <th key={c} className="px-2 py-1 font-medium text-muted"><span className="inline-block h-2 w-2 rounded-full" style={{ background: CAT[c].color }} /> {(l === 'uz' ? nu(SHORT[c][0]) : SHORT[c][1])}</th>)}</tr></thead>
              <tbody>{ORDER.map((a) => (
                <tr key={a}><td className="px-2 py-1">{catName(a, l)}</td>{ORDER.map((b) => {
                  const v = model.confusion[a]?.[b] ?? 0;
                  return <td key={b} className="num px-2 py-1 text-center"><span className={`inline-block min-w-9 rounded-md px-1.5 py-0.5 ${a === b ? 'bg-ink text-lime' : v ? 'bg-[#fde4e4] text-[#a3262b]' : 'text-faint'}`}>{v}</span></td>;
                })}</tr>
              ))}</tbody>
            </table>
          </div>
          <p className="mt-3 text-[12px] text-faint">{t("Har bir «Tasdiqlash» yoki «Xato» qarori modelni darhol o'qitadi (inson nazoratidagi o'qitish). Cheklov: hozirgi metrikalar sintetik ma'lumotlarda; joriy etishda IIV ekspertlari belgilagan ma'lumotlar bilan o'qitiladi. Matn uch yozuvda tushuniladi: kirill, amaldagi lotin va yangi alifbo (ÖRQ-1184).", 'Каждое «Подтвердить» или «Ложное» сразу дообучает модель (обучение под контролем человека). Ограничение: метрики на синтетических данных; при внедрении — обучение на разметке экспертов МВД. Текст понимается в трёх письменностях: кириллица, нынешняя латиница и новый алфавит (ЗРУ-1184).')}</p>
        </Panel>
      )}
    </div>
  );
}
