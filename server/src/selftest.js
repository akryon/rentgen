// Самопроверка безопасности: сервер атакует сам себя настоящими HTTP-запросами
// и показывает, что каждая атака отбита. Запускает только начальник отдела.
import { db } from './db.js';

export async function selftest(port, selftestPw, supervisorCookie) {
  const base = `http://127.0.0.1:${port}`;
  const results = [];
  const jar = {};
  const cookieStr = () => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
  const call = async (method, url, { body, headers = {}, cookie, raw } = {}) => {
    const h = { ...headers, cookie: cookie ?? cookieStr() };
    if (body !== undefined) h['content-type'] = 'application/json';
    const r = await fetch(base + url, { method, headers: h, body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined), redirect: 'manual' });
    for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); }
    let json = null;
    try { json = await r.json(); } catch { /* not json */ }
    return { status: r.status, json, headers: r.headers };
  };
  const t = (id, expected, got, pass) => results.push({ id, expected, got: String(got), pass: !!pass });

  const own = db.prepare("SELECT id FROM cases WHERE district_id = 6 ORDER BY id LIMIT 1").get();
  const foreign = db.prepare("SELECT id FROM cases WHERE district_id != 6 ORDER BY id LIMIT 1").get();
  const reset = () => db.prepare("UPDATE users SET failed = 0, locked_until = 0 WHERE login = 'selftest.inspektor'").run();
  reset();

  try {
    const { json: c } = await call('GET', '/api/csrf');
    const csrf = { 'x-csrf-token': c.token };

    // 1. SQL-инъекция в форме входа
    let r = await call('POST', '/api/login', { body: { login: "' OR '1'='1' --", password: 'x' }, headers: csrf });
    t('sqli_login', '401', r.status, r.status === 401);

    r = await call('POST', '/api/login', { body: { login: 'selftest.inspektor', password: selftestPw }, headers: csrf });
    t('login_ok', '200', r.status, r.status === 200);

    // 2. IDOR: чужое дело (другой район) — чтение и запись
    r = await call('GET', `/api/cases/${foreign.id}`);
    t('idor_read', '404', r.status, r.status === 404);
    r = await call('POST', `/api/cases/${foreign.id}/notes`, { body: { text: 'idor' }, headers: csrf });
    t('idor_write', '404', r.status, r.status === 404);
    r = await call('GET', '/api/cases');
    t('idor_list', 'faqat 6-tuman', r.json?.rows?.every((x) => x.district_id === 6) ? 'ok' : 'leak', r.json?.rows?.every((x) => x.district_id === 6));

    // 3. Повышение привилегий: инспектор лезет в аудит и в источники
    r = await call('GET', '/api/audit');
    t('priv_audit', '403', r.status, r.status === 403);
    r = await call('GET', '/api/sources');
    t('priv_sources', '403', r.status, r.status === 403);

    // 4. Массовое присвоение: попытка сменить район дела через PATCH
    r = await call('PATCH', `/api/cases/${own.id}`, { body: { status: 'in_progress', district_id: 2 }, headers: csrf });
    t('mass_assign', '400', r.status, r.status === 400);

    // 5. XSS: заметка с вредоносным кодом хранится и отдаётся как текст + CSP запрещает чужие скрипты
    const payload = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    r = await call('POST', `/api/cases/${own.id}/notes`, { body: { text: payload }, headers: csrf });
    const noteId = r.json?.id;
    r = await call('GET', `/api/cases/${own.id}`);
    const stored = r.json?.notes?.find((n) => n.id === noteId)?.text;
    const csp = r.headers.get('content-security-policy') ?? '';
    t('xss_stored', "matn sifatida + CSP script-src 'self'", stored === payload && csp.includes("script-src 'self'") ? 'ok' : 'fail', stored === payload && csp.includes("script-src 'self'"));
    if (noteId) db.prepare('DELETE FROM case_notes WHERE id = ?').run(noteId);

    // 6. CSRF: без токена и с чужого сайта
    r = await call('POST', `/api/cases/${own.id}/notes`, { body: { text: 'csrf' } });
    t('csrf_token', '403', r.status, r.status === 403);
    r = await call('POST', `/api/cases/${own.id}/notes`, { body: { text: 'csrf' }, headers: { ...csrf, origin: 'https://evil.example' } });
    t('csrf_origin', '403', r.status, r.status === 403);

    // 7. Подделка сессии
    r = await call('GET', '/api/me', { cookie: 'rg_sess=eyJ1aWQiOjQsInJvbGUiOiJzdXBlcnZpc29yIn0.forged' });
    t('forged_session', '401', r.status, r.status === 401);

    // 8. Слишком большой запрос
    r = await call('POST', '/api/analyze', { raw: JSON.stringify({ text: 'a'.repeat(40000) }), headers: { ...csrf, 'content-type': 'application/json' } });
    t('big_body', '413', r.status, r.status === 413);

    // 9. SQL-инъекция в поиске и сортировке (от имени начальника)
    if (supervisorCookie) {
      r = await call('GET', `/api/sources?q=${encodeURIComponent("' OR 1=1 --")}`, { cookie: supervisorCookie });
      t('sqli_search', '200, 0 ta natija', `${r.status}, ${r.json?.total}`, r.status === 200 && r.json?.total === 0);
      r = await call('GET', `/api/sources?sort=${encodeURIComponent('risk; DROP TABLE users')}`, { cookie: supervisorCookie });
      t('sqli_sort', '400', r.status, r.status === 400);
    }

    // 10. Подбор пароля: после 5 ошибок учётная запись блокируется
    let last;
    for (let i = 0; i < 6; i++) last = await call('POST', '/api/login', { body: { login: 'selftest.inspektor', password: 'wrong-' + i }, headers: csrf });
    t('bruteforce', '423 / 429', last.status, last.status === 423 || last.status === 429);

    // 11. Заголовки безопасности
    r = await call('GET', '/api/health');
    const hd = r.headers;
    const okH = hd.get('x-content-type-options') === 'nosniff' && (hd.get('content-security-policy') ?? '').includes("frame-ancestors 'none'") && hd.get('referrer-policy') === 'no-referrer';
    t('headers', 'nosniff, frame-ancestors, no-referrer', okH ? 'ok' : 'missing', okH);
  } catch (e) {
    t('runtime', 'ok', e.message, false);
  } finally {
    reset();
  }
  return { ranAt: Date.now(), passed: results.filter((x) => x.pass).length, total: results.length, results };
}
