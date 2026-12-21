// Yangi o'zbek alifbosi (ÖRQ-1184, 21.10.2026): oʻ→ö, gʻ→ğ, sh→ş, ch→ç.
// Interfeysning o'zbekcha matnlari shu alifboda ko'rsatiladi.
// Qisqartmalar (SHA-256, HMAC…), raqamli so'zlar va @niklar o'zgartirilmaydi.
export function nu(s: string): string {
  return s.split(/(\s+)/).map((w) => {
    if (/[@\d]/.test(w) || /^[A-Z0-9-]{2,}[.,:;)]?$/.test(w)) return w;
    return w
      .replace(/[oO]['ʻʼ‘’`]/g, (m) => (m[0] === 'O' ? 'Ö' : 'ö'))
      .replace(/[gG]['ʻʼ‘’`]/g, (m) => (m[0] === 'G' ? 'Ğ' : 'ğ'))
      .replace(/SH/g, 'Ş').replace(/Sh/g, 'Ş').replace(/sh/g, 'ş')
      .replace(/CH/g, 'Ç').replace(/Ch/g, 'Ç').replace(/ch/g, 'ç');
  }).join('');
}
