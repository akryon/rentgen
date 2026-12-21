// Та же нормализация, что и на сервере (упрощённо) — для подсветки слов-улик в тексте
const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: "o'", қ: 'q', ғ: "g'", ҳ: 'h', ö: "o'", ğ: "g'", ş: 'sh', ç: 'ch',
};
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };
export function normWord(w: string) {
  let s = w.toLowerCase().replace(/[ʻʼ’‘`´]/g, "'");
  s = [...s].map((c) => CYR[c] ?? c).join('');
  s = s.replace(/(?<=[a-z])[0134578@$](?=[a-z])/g, (c) => LEET[c] ?? c);
  return s.replace(/^[^a-z']+|[^a-z']+$/g, '');
}
