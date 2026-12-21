import { useEffect, useState } from 'react';

export function navigate(to: string) {
  if (to === location.pathname) return;
  history.pushState(null, '', to);
  window.dispatchEvent(new Event('rg:nav'));
  window.scrollTo({ top: 0 });
}

export function usePath() {
  const [p, setP] = useState(location.pathname);
  useEffect(() => {
    const on = () => setP(location.pathname);
    window.addEventListener('popstate', on);
    window.addEventListener('rg:nav', on);
    return () => { window.removeEventListener('popstate', on); window.removeEventListener('rg:nav', on); };
  }, []);
  return p;
}

export function match(pattern: string, path: string): Record<string, string> | null {
  const a = pattern.split('/').filter(Boolean), b = path.split('/').filter(Boolean);
  if (a.length !== b.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) out[a[i].slice(1)] = b[i];
    else if (a[i] !== b[i]) return null;
  }
  return out;
}
