// Автотесты: npm test. Поднимают сервер и проверяют защиту и модель.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { extractArtifacts } from '../src/extract.js';
import { normalize } from '../src/text.js';

const PORT = 18000 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${PORT}`;
let proc;
let cookie = '';
let csrf = '';

before(async () => {
  proc = spawn(process.execPath, ['--no-warnings', 'src/index.js'], { env: { ...process.env, PORT: String(PORT), DEMO_PASSWORD: 'test-pass-123' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(base + '/api/health')).ok) break; } catch { /* ждём */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  const r = await fetch(base + '/api/csrf');
  csrf = (await r.json()).token;
  cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const l = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf, cookie }, body: JSON.stringify({ login: 'rahbar', password: 'test-pass-123' }) });
  assert.equal(l.status, 200);
  cookie += '; ' + l.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
});
after(() => proc?.kill());

test('все атаки самопроверки отбиты (IDOR, SQLi, XSS, CSRF, подбор пароля…)', async () => {
  const r = await fetch(base + '/api/security/selftest', { method: 'POST', headers: { 'x-csrf-token': csrf, cookie } });
  const j = await r.json();
  const failed = j.results.filter((x) => !x.pass);
  assert.equal(failed.length, 0, JSON.stringify(failed));
  assert.ok(j.total >= 15);
});

test('без входа данные недоступны', async () => {
  for (const p of ['/api/sources', '/api/cases', '/api/audit', '/api/graph', '/api/map']) {
    assert.equal((await fetch(base + p)).status, 401, p);
  }
});

test('журнал аудита — целая цепочка хэшей', async () => {
  const j = await (await fetch(base + '/api/audit', { headers: { cookie } })).json();
  assert.equal(j.verify.ok, true);
});

test('модель: точность на невиданных перефразах ≥ 85%', async () => {
  const j = await (await fetch(base + '/api/model', { headers: { cookie } })).json();
  assert.ok(j.accuracy >= 0.85, String(j.accuracy));
});

test('извлечение следов: карта проходит проверку Луна, мусор — нет', () => {
  assert.equal(extractArtifacts('4111 1111 1111 1112').length, 0);
  assert.deepEqual(extractArtifacts('4111 1111 1111 1111'), [{ kind: 'card', value: '4111111111111111' }]);
  assert.ok(extractArtifacts('USDT: TXyz1234567899abcdefghijkmnopqrsAB').some((x) => x.kind === 'wallet'));
});

test('нормализация: кириллица, цифры-буквы и разбивка слова дают одно слово', () => {
  assert.equal(normalize('k.u.r.y.e.r'), 'kuryer');
  assert.equal(normalize('b0t'), 'bot');
  assert.equal(normalize('Ҳамма'), 'hamma');
});
