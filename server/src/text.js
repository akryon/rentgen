// Нормализация текста перед классификацией.
// Продавцы прячут слова: пишут то латиницей, то кириллицей, меняют буквы на цифры,
// разбивают слово пробелами или точками. Модель должна видеть одно и то же слово.

const CYR = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: "o'", қ: 'q', ғ: "g'", ҳ: 'h',
  // новый узбекский алфавит (ЗРУ-1184, 21.10.2026): ö ğ ş ç
  ö: "o'", ğ: "g'", ş: 'sh', ç: 'ch',
};

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };

export function normalize(input) {
  let s = String(input).toLowerCase();
  // апострофы узбекской латиницы приводим к одному виду
  s = s.replace(/[ʻʼ’‘`´]/g, "'");
  s = [...s].map((ch) => (ch in CYR ? CYR[ch] : ch)).join('');
  // буквы-цифры только внутри слов (чтобы не ломать суммы и номера)
  s = s.replace(/(?<=[a-z])[0134578@$](?=[a-z])/g, (c) => LEET[c] ?? c);
  // «к.л.а.д», «k l a d» → склеиваем одиночные буквы, разделённые точкой/пробелом/дефисом
  s = s.replace(/\b(?:[a-z][.\-_* ]){2,}[a-z]\b/g, (m) => m.replace(/[.\-_* ]/g, ''));
  return s;
}

export function tokenize(input) {
  const s = normalize(input)
    .replace(/https?:\/\/\S+|t\.me\/\S+/g, ' __link ')
    .replace(/@[a-z0-9_]{3,}bot\b/g, ' __bothandle ')
    .replace(/@[a-z0-9_]{3,}/g, ' __handle ')
    .replace(/\b(?:\d[ -]?){16}\b/g, ' __card ')
    .replace(/\bt[a-z0-9]{33}\b/gi, ' __wallet ')
    .replace(/\+?998[\d\s-]{9,}/g, ' __phone ')
    .replace(/\d+/g, ' __num ');
  const words = s.split(/[^a-z_']+/).filter((w) => w.length > 1 && w.length < 30);
  const out = [...words];
  for (let i = 0; i + 1 < words.length; i++) out.push(`${words[i]}+${words[i + 1]}`);
  return out;
}
