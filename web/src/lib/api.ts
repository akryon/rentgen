// Обёртка над fetch: cookie сессии (httpOnly) уходит сама, CSRF-токен — в заголовке.
function csrf(): string {
  const m = document.cookie.match(/(?:^|;\s*)rg_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    super(body?.error ?? String(status));
    this.status = status;
    this.body = body;
  }
}

export async function ensureCsrf() {
  if (!csrf()) await fetch('/api/csrf', { credentials: 'same-origin' });
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  if (method !== 'GET') await ensureCsrf();
  const r = await fetch(path, {
    method,
    credentials: 'same-origin',
    signal: opts.signal,
    headers: { ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-csrf-token': csrf() } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  let data: any = null;
  try { data = await r.json(); } catch { /* пусто */ }
  if (r.status === 401 && path !== '/api/login') window.dispatchEvent(new Event('rg:unauth'));
  if (!r.ok) throw new ApiError(r.status, data);
  return data as T;
}
