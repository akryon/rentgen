import { nu } from './alphabet';
import type { Lang } from './i18n';

export const CAT: Record<string, { uz: string; ru: string; color: string }> = {
  narkotik: { uz: 'Giyohvand moddalar', ru: 'Наркотики', color: 'var(--color-c-narkotik)' },
  soxta_pul: { uz: 'Soxta pul', ru: 'Фальшивые деньги', color: 'var(--color-c-pul)' },
  soxta_hujjat: { uz: 'Soxta hujjatlar', ru: 'Поддельные документы', color: 'var(--color-c-hujjat)' },
  maxfiy_baza: { uz: "Shaxsiy ma'lumotlar savdosi", ru: 'Торговля личными данными', color: 'var(--color-c-baza)' },
  legal: { uz: 'Qonuniy', ru: 'Законно', color: 'var(--color-risk-lo)' },
};
export const catName = (c: string, l: Lang) => CAT[c]?.[l] ?? c;

export const KIND: Record<string, { uz: string; ru: string }> = {
  bot: { uz: 'Bot', ru: 'Бот' }, channel: { uz: 'Kanal', ru: 'Канал' }, group: { uz: 'Guruh', ru: 'Группа' },
  card: { uz: 'Bank kartasi', ru: 'Банковская карта' }, wallet: { uz: 'USDT hamyon', ru: 'USDT-кошелёк' },
  admin: { uz: 'Administrator', ru: 'Администратор' }, phone: { uz: 'Telefon', ru: 'Телефон' }, link: { uz: 'Havola', ru: 'Ссылка' },
};
export const kindName = (k: string, l: Lang) => KIND[k]?.[l] ?? k;

export const STATUS: Record<string, { uz: string; ru: string; tone: string }> = {
  new: { uz: 'Yangi', ru: 'Новый', tone: 'bg-lime-soft text-lime-ink' },
  review: { uz: 'Tekshiruvda', ru: 'На проверке', tone: 'bg-[#fff2d6] text-[#8a5a00]' },
  block_request: { uz: "Bloklash so'rovi", ru: 'Запрос на блокировку', tone: 'bg-[#fde4e4] text-[#a3262b]' },
  monitoring: { uz: 'Kuzatuvda', ru: 'Под наблюдением', tone: 'bg-sunk text-muted' },
  open: { uz: 'Ochiq', ru: 'Открыто', tone: 'bg-lime-soft text-lime-ink' },
  in_progress: { uz: 'Ishda', ru: 'В работе', tone: 'bg-[#fff2d6] text-[#8a5a00]' },
  closed: { uz: 'Yopilgan', ru: 'Закрыто', tone: 'bg-sunk text-muted' },
};

export const ROLE: Record<string, { uz: string; ru: string }> = {
  analyst: { uz: 'Tahlilchi', ru: 'Аналитик' },
  inspector: { uz: 'Profilaktika inspektori', ru: 'Инспектор профилактики' },
  supervisor: { uz: "Bo'lim boshlig'i", ru: 'Начальник отдела' },
};

export const PRIORITY: Record<string, { uz: string; ru: string }> = {
  high: { uz: 'Yuqori', ru: 'Высокий' }, medium: { uz: "O'rta", ru: 'Средний' }, low: { uz: 'Past', ru: 'Низкий' },
};

export const riskColor = (r: number) => (r >= 75 ? 'var(--color-risk-hi)' : r >= 50 ? 'var(--color-risk-md)' : 'var(--color-risk-lo)');

export function ago(ts: number, l: Lang) {
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
  const u = l === 'uz'
    ? [[86400, 'kun'], [3600, 'soat'], [60, 'daq'], [1, 'son']] as const
    : [[86400, 'д'], [3600, 'ч'], [60, 'мин'], [1, 'с']] as const;
  for (const [sec, name] of u) if (s >= sec) return `${Math.floor(s / sec)} ${name}${l === 'uz' ? ' oldin' : ' назад'}`;
  return '';
}
export const fmt = (n: number) => new Intl.NumberFormat('ru-RU').format(n);
const UZ_M = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const UZ_D = ['Yak', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Shan'];
export const day = (ts: number, l: Lang) => {
  const d = new Date(ts);
  return l === 'uz' ? `${d.getDate()}-${UZ_M[d.getMonth()]}` : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
};
export const weekday = (ts: number, l: Lang) => (l === 'uz' ? UZ_D[new Date(ts).getDay()] : new Date(ts).toLocaleDateString('ru-RU', { weekday: 'short' }));
export const time = (ts: number) => new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

// узбекские подписи — в новом алфавите
for (const dict of [CAT, KIND, STATUS, ROLE, PRIORITY] as Record<string, { uz: string }>[]) for (const k in dict) dict[k].uz = nu(dict[k].uz);
