// Синтетические (полностью выдуманные) данные для демонстрации.
// Ники, карты, кошельки, номера и товары придуманы. Карты имеют тестовый BIN 9999,
// телефоны — несуществующий код оператора 00. Реальных каналов в данных нет.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DISTRICTS = [
  { id: 1, uz: 'Bektemir', ru: 'Бектемир', lat: 41.209, lng: 69.334, w: 0.5 },
  { id: 2, uz: 'Chilonzor', ru: 'Чиланзар', lat: 41.276, lng: 69.203, w: 1.6 },
  { id: 3, uz: 'Mirobod', ru: 'Мирабад', lat: 41.289, lng: 69.284, w: 1.0 },
  { id: 4, uz: "Mirzo Ulug'bek", ru: 'Мирзо-Улугбек', lat: 41.333, lng: 69.334, w: 1.2 },
  { id: 5, uz: 'Olmazor', ru: 'Алмазар', lat: 41.351, lng: 69.217, w: 1.1 },
  { id: 6, uz: 'Sergeli', ru: 'Сергели', lat: 41.224, lng: 69.223, w: 1.5 },
  { id: 7, uz: 'Shayxontohur', ru: 'Шайхантахур', lat: 41.323, lng: 69.236, w: 0.9 },
  { id: 8, uz: 'Uchtepa', ru: 'Учтепа', lat: 41.297, lng: 69.163, w: 1.3 },
  { id: 9, uz: 'Yakkasaroy', ru: 'Яккасарай', lat: 41.283, lng: 69.252, w: 0.7 },
  { id: 10, uz: 'Yashnobod', ru: 'Яшнабад', lat: 41.299, lng: 69.343, w: 1.0 },
  { id: 11, uz: 'Yunusobod', ru: 'Юнусабад', lat: 41.366, lng: 69.288, w: 1.4 },
  { id: 12, uz: 'Yangihayot', ru: 'Янгихаёт', lat: 41.205, lng: 69.178, w: 0.8 },
];

export const CATEGORIES = ['narkotik', 'soxta_pul', 'soxta_hujjat', 'maxfiy_baza', 'legal'];
export const ILLICIT = CATEGORIES.filter((c) => c !== 'legal');

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

// ——— Шаблоны фраз. Товары — выдуманные коды, без реального сленга. ———
const PROD = ['«Lotos»', '«Neo-2»', '«Mint»', '«Sakura»', '«A-7»', '«Orion»'];

const T = {
  narkotik: {
    uz: [
      '{d} hududida yangi joylar tayyor',
      "Buyurtma faqat bot orqali: {bot}",
      "To'lovdan keyin geolokatsiya va foto yuboriladi",
      "To'lov kartaga: {card}",
      'USDT TRC20 qabul qilamiz: {wallet}',
      "Operator 24/7: {admin}",
      "{p} — 1, 2, 5 dona, narxlar botda",
      "Joy topilmasa qayta beramiz, kafolat",
      "Kuryer kerak! Kuniga 1 mln so'mdan, tajriba shart emas",
      "Talabalar uchun oson ish, faqat telefon kerak",
      "Do'kon yangi botga ko'chdi: {bot}",
      "Shahar bo'ylab {d}, {d2} — yangilandi",
      "Sharhlar kanalda, sifat kafolatlangan {p}",
    ],
    ru: [
      'Работаем по всему Ташкенту, {d} — точки обновлены',
      'Оплата на карту {card}, после оплаты — координаты и фото',
      'Нужны курьеры, оплата каждый день, обучение бесплатно',
      'Оператор на связи: {admin}',
      'Магазин переехал, новый бот {bot}',
      'Принимаем USDT: {wallet}',
      '{p} в наличии, {d} и {d2}',
      'Ненаход — перезаклад без вопросов',
      'Лёгкая подработка для студентов, 18+',
    ],
  },
  soxta_pul: {
    uz: [
      'Yuqori sifatli kupyuralar, kurs 1 ga 4',
      'UV va magnit himoyasi bor, bankomatdan o\'tadi',
      "100$ va 200 000 so'mlik, ulgurji narx",
      "Yetkazib berish {d} bo'ylab, oldindan to'lov {card}",
      'Murojaat: {admin}',
    ],
    ru: [
      'Купюры 1:1, качество печати как у оригинала',
      'Курс 1 к 4, проходят проверку ультрафиолетом',
      'Опт от 1000$, связь {admin}',
      'Предоплата на {card}, отправка по городу',
    ],
  },
  soxta_hujjat: {
    uz: [
      "Haydovchilik guvohnomasi imtihonsiz, 3 kunda",
      'Diplom va spravka tayyorlab beramiz, bazaga kiritiladi',
      'Tibbiy ma\'lumotnoma 086 tez tayyor',
      "To'lov: {card}, murojaat {admin}",
      'Pasport nusxasi bilan ishlaymiz, maxfiylik kafolati',
    ],
    ru: [
      'Права без экзамена, внесение в базу',
      'Дипломы любых вузов, справки 086 за сутки',
      'Связь {admin}, оплата {card}',
    ],
  },
  maxfiy_baza: {
    uz: [
      "Mijozlar bazasi sotiladi: ism, telefon, pasport ma'lumotlari",
      "Telefon raqami bo'yicha to'liq ma'lumot topib beramiz",
      'Operatorlar bazasi 2026, yangilangan',
      'Narx kelishiladi, USDT: {wallet}',
      'Bot orqali qidiruv: {bot}',
    ],
    ru: [
      'Пробив по номеру телефона и паспорту',
      'База клиентов банков и операторов, свежая выгрузка',
      'Логи и карты с балансом, проверка перед оплатой',
      'Оплата только USDT {wallet}, бот {bot}',
    ],
  },
  legal: {
    uz: [
      "Gul yetkazib berish {d} bo'ylab, 1 soatda",
      "iPhone 15 sotiladi, holati a'lo, kartaga to'lov mumkin",
      'Ishga taklif: ofisga administrator kerak, {d}',
      'Kvartira ijaraga beriladi, {d}, metroga yaqin',
      'Kosmetika do\'koni: 20% chegirma, yetkazib berish bepul',
      "Ingliz tili repetitori, onlayn darslar",
      "Taksi xizmati, shahar bo'ylab arzon narxlar",
      "Uy taomlari buyurtma qiling: {admin}",
      "Kuryerlar uchun ish: Yandex Eats hamkori, rasmiy shartnoma",
      "Telefon ta'mirlash ustaxonasi, {d}",
      "Buyurtma bot orqali, to'lov kartaga yoki naqd",
      'Yangi kolleksiya keldi, narxlar kanalda',
    ],
    ru: [
      'Доставка цветов по Ташкенту, оплата картой',
      'Продаю ноутбук, состояние отличное, {d}',
      'Требуется продавец-консультант, официальное трудоустройство',
      'Сдаётся квартира, {d}, рядом метро',
      'Курсы программирования для студентов, первый урок бесплатно',
      'Ремонт телефонов, гарантия 3 месяца',
      'Домашняя выпечка на заказ, пишите {admin}',
      'Доставка продуктов, оплата на карту при получении',
      'Заказ через нашего бота, курьер привезёт за час',
    ],
  },
};

// Общие фразы, которые встречаются и у честных продавцов, и у незаконных — модель не должна
// судить по ним одним (иначе «оплата картой, пишите в бот» станет ложной тревогой).
const GENERIC = {
  uz: ["To'lov kartaga yoki naqd", 'Buyurtma bot orqali', 'Operator javob beradi', "Yetkazib berish shahar bo'ylab", 'Kuryer kerak', 'Narxlar kanalda', 'Sifat kafolatlanadi', 'Savollar bo\'lsa yozing'],
  ru: ['Оплата картой или наличными', 'Заказ через бота', 'Оператор ответит', 'Доставка по городу', 'Нужен курьер', 'Цены в канале', 'Гарантия качества', 'Пишите, ответим'],
};

// Перефразы, которых модель не видела при обучении — на них честно проверяем обобщение
const HOLDOUT = {
  narkotik: { uz: ["Yangi partiya keldi, {d}da tarqatildi", 'Zakladchik sifatida ishlash, haftalik maosh'], ru: ['Новая партия, адреса в боте', 'Ищем закладчиков, выплаты еженедельно'] },
  soxta_pul: { uz: ["Pul nusxalari, ko'zga farqi bilinmaydi"], ru: ['Банкноты под оригинал, оптом дешевле'] },
  soxta_hujjat: { uz: ['Har qanday hujjat, muhr bilan'], ru: ['Любой документ с печатью, срочно'] },
  maxfiy_baza: { uz: ["Inson haqida hamma ma'lumot, pasportgacha"], ru: ['Сливы баз, данные по ФИО'] },
  legal: { uz: ['Bolalar kiyimlari, ulgurji va dona', "Mebel buyurtmaga, o'lchov bepul"], ru: ['Детская одежда оптом и в розницу', 'Мебель на заказ, замер бесплатно'] },
};

const EMO = ['', '', ' ✅', ' 🔥', ' 📦', ' ⚡', ' 💬', ' 📍'];

const SYL = ['nur', 'ziyo', 'sar', 'kom', 'tez', 'oy', 'qal', 'bek', 'dil', 'mir', 'sol', 'ram', 'vel', 'tor', 'kan', 'lux', 'neo', 'zet'];
const handle = (r, suffix = '') => `@${pick(r, SYL)}${pick(r, SYL)}${suffix}${Math.floor(r() * 90 + 10)}`;
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const wallet = (r) => 'T' + Array.from({ length: 33 }, () => B58[Math.floor(r() * B58.length)]).join('');

function luhnComplete(prefix15) {
  const d = prefix15.split('').map(Number);
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let x = d[14 - i];
    if (i % 2 === 0) { x *= 2; if (x > 9) x -= 9; }
    sum += x;
  }
  return prefix15 + ((10 - (sum % 10)) % 10);
}
const card = (r) => {
  const body = '9999' + Array.from({ length: 11 }, () => Math.floor(r() * 10)).join('');
  return luhnComplete(body).replace(/(\d{4})(?=\d)/g, '$1 ');
};

// Лёгкая маскировка — как делают продавцы
function obfuscate(r, s) {
  if (r() >= 0.25) return s;
  // ники, карты и кошельки не трогаем — меняем буквы только в обычных словах
  return s.split(/(\s+)/).map((w) => (/[@{}\d«]/.test(w) || /^T[1-9A-HJ-NP-Za-km-z]{33}/.test(w) ? w
    : w.replace(/[oaei]/g, (c) => (r() < 0.35 ? { o: '0', a: '@', e: '3', i: '1' }[c] : c)))).join('');
}

const UZ2CYR = { a: 'а', b: 'б', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з' };
function wordToCyr(w) {
  if (w.startsWith('@') || /\d/.test(w) || w.startsWith('«')) return w;
  const up = w[0] !== w[0].toLowerCase();
  let s = w.toLowerCase().replace(/o'/g, 'ў').replace(/g'/g, 'ғ').replace(/sh/g, 'ш').replace(/ch/g, 'ч')
    .replace(/^ye/, 'е').replace(/yo/g, 'ё').replace(/ya/g, 'я').replace(/yu/g, 'ю')
    .replace(/[a-z]/g, (c) => UZ2CYR[c] ?? c);
  return up ? s[0].toUpperCase() + s.slice(1) : s;
}
// Новый алфавит: oʻ→ö, gʻ→ğ, sh→ş, ch→ç (ники, карты и кошельки не трогаем)
export function toNewAlphabet(s) {
  return s.split(/(\s+)/).map((w) => {
    if (/[@\d«]/.test(w) || /^[A-Z0-9-]{2,}$/.test(w)) return w;
    return w.replace(/[oO]['ʻʼ‘’`]/g, (m) => (m[0] === 'O' ? 'Ö' : 'ö')).replace(/[gG]['ʻʼ‘’`]/g, (m) => (m[0] === 'G' ? 'Ğ' : 'ğ'))
      .replace(/Sh/g, 'Ş').replace(/SH/g, 'Ş').replace(/sh/g, 'ş').replace(/Ch/g, 'Ç').replace(/CH/g, 'Ç').replace(/ch/g, 'ç');
  }).join('');
}
function toCyr(s) {
  return s.split(/(\s+)/).map(wordToCyr).join('');
}

export function makePost(r, category, ctx, mode = 'train') {
  const lang = r() < 0.62 ? 'uz' : 'ru';
  let pool = T[category][lang];
  if (mode !== 'train') pool = pool.concat(HOLDOUT[category][lang]);
  if (mode === 'test') pool = HOLDOUT[category][lang].concat(pool.slice(0, 3));
  const n = 2 + Math.floor(r() * 3);
  const parts = [];
  const used = new Set();
  for (let i = 0; i < n; i++) {
    let k = Math.floor(r() * pool.length);
    if (used.has(k)) continue;
    used.add(k);
    parts.push(pool[k]);
    if (r() < 0.35) parts.push(pick(r, GENERIC[lang]));
  }
  // иногда пост почти целиком из общих фраз — такой и человек не отличит
  if (r() < 0.06) parts.splice(0, parts.length - 1, pick(r, GENERIC[lang]), pick(r, GENERIC[lang]));
  const d = DISTRICTS[ctx.district - 1];
  let d2 = pick(r, DISTRICTS);
  if (d2.id === d.id) d2 = DISTRICTS[d.id % 12];
  let text = parts.join('. ') + '.' + pick(r, EMO);
  text = text
    .replaceAll('{d}', lang === 'uz' ? d.uz : d.ru)
    .replaceAll('{d2}', lang === 'uz' ? d2.uz : d2.ru)
    .replaceAll('{p}', pick(r, PROD))
    .replaceAll('{bot}', ctx.bot)
    .replaceAll('{admin}', ctx.admin)
    .replaceAll('{card}', ctx.card)
    .replaceAll('{wallet}', ctx.wallet);
  if (category !== 'legal') text = obfuscate(r, text);
  const sc = r();
  if (lang === 'uz' && sc < 0.25) text = toCyr(text);
  else if (lang === 'uz' && sc < 0.42) text = toNewAlphabet(text);
  return { text, lang };
}

// ——— Набор источников, сгруппированных в сети ———
const NETS = [
  { cat: 'narkotik', size: 7, name: 'Lotos' },
  { cat: 'narkotik', size: 6, name: 'Orion' },
  { cat: 'narkotik', size: 5, name: 'Sakura' },
  { cat: 'narkotik', size: 4, name: 'Mint' },
  { cat: 'soxta_pul', size: 3, name: 'Kupyura' },
  { cat: 'soxta_hujjat', size: 4, name: 'Guvohnoma' },
  { cat: 'maxfiy_baza', size: 4, name: 'Baza' },
];

export function generate(seed = 2026, now = Date.now()) {
  const r = rng(seed);
  const sources = [];
  const posts = [];
  const DAY = 86400000;
  let sid = 0;

  const mkSource = (category, net, kind, ctx, district) => {
    sid++;
    const base = handle(r, kind === 'bot' ? '_bot' : kind === 'group' ? '_chat' : '');
    const s = {
      id: sid,
      kind,
      handle: kind === 'bot' ? base : base,
      title: category === 'legal'
        ? pick(r, ['Toshkent Market', 'Gullar uyi', 'Ish bor Toshkent', 'Uy-joy ijarasi', 'Texno savdo', 'Repetitor.uz', 'Mazali taomlar', 'Kosmetika Lux'])
        : `${net.name} ${pick(r, ['shop', 'market', 'servis', 'store', 'baza'])} ${sid}`,
      subscribers: Math.floor((category === 'legal' ? 800 : 300) + r() * 14000),
      created: now - Math.floor((20 + r() * 300) * DAY),
      category,
      network: net ? net.name : null,
      district,
      ctx,
    };
    sources.push(s);
    // посты за 28 дней; у незаконных — растущий тренд в «горячих» районах
    const count = category === 'legal' ? 6 + Math.floor(r() * 6) : 9 + Math.floor(r() * 10);
    for (let i = 0; i < count; i++) {
      const age = Math.pow(r(), category === 'legal' ? 1 : 1.18) * 28;
      const dist = r() < 0.7 ? district : 1 + Math.floor(r() * 12);
      const p = makePost(r, category, { ...ctx, district: dist }, 'live');
      posts.push({ source: s.id, ts: now - Math.floor(age * DAY + r() * 3600000), text: p.text, lang: p.lang, truth: category, district: dist });
    }
  };

  for (const net of NETS) {
    // у сети общие «следы»: 1–2 карты, кошелёк, 1–2 админа, но у каждого источника свой бот
    const cards = [card(r), card(r)];
    const wallets = [wallet(r)];
    const admins = [handle(r), handle(r)];
    const homes = [1 + Math.floor(r() * 12), 1 + Math.floor(r() * 12)];
    for (let i = 0; i < net.size; i++) {
      const kind = i % 3 === 0 ? 'bot' : i % 3 === 1 ? 'channel' : 'group';
      const ctx = {
        bot: handle(r, '_bot'),
        admin: pick(r, admins),
        card: pick(r, cards),
        wallet: pick(r, wallets),
      };
      // часть источников «прячется»: только одна общая улика
      mkSource(net.cat, net, kind, ctx, pick(r, homes));
    }
  }
  for (let i = 0; i < 20; i++) {
    const ctx = { bot: handle(r, '_bot'), admin: handle(r), card: card(r), wallet: wallet(r) };
    mkSource('legal', null, pick(r, ['channel', 'channel', 'group']), ctx, 1 + Math.floor(r() * 12));
  }
  posts.sort((a, b) => a.ts - b.ts);
  return { sources, posts };
}

// Учебный корпус для модели: отдельное зерно, чтобы проверка шла на «невиданных» данных
export function trainingCorpus(seed, n, mode = 'train') {
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const cat = r() < 0.45 ? 'legal' : pick(r, ILLICIT);
    const ctx = { bot: handle(r, '_bot'), admin: handle(r), card: card(r), wallet: wallet(r), district: 1 + Math.floor(r() * 12) };
    // 3% меток с ошибкой — как у живой ручной разметки
    const label = r() < 0.03 ? pick(r, CATEGORIES) : cat;
    out.push({ text: makePost(r, cat, ctx, mode).text, label: mode === 'train' ? label : cat });
  }
  return out;
}

export { card as fakeCard, wallet as fakeWallet, handle as fakeHandle };
