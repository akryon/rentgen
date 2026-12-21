import { nu } from './alphabet';
import { useSyncExternalStore } from 'react';

export type Lang = 'uz' | 'ru';
const KEY = 'rentgen.lang';
let lang: Lang = (() => { try { return (localStorage.getItem(KEY) as Lang) || 'uz'; } catch { return 'uz'; } })();
const subs = new Set<() => void>();

export function setLang(l: Lang) {
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* приватный режим */ }
  document.documentElement.lang = l;
  subs.forEach((f) => f());
}
export const getLang = () => lang;

export function useLang(): [Lang, (l: Lang) => void, (uz: string, ru: string) => string] {
  const l = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lang);
  return [l, setLang, (uz: string, ru: string) => (l === 'uz' ? nu(uz) : ru)];
}
export const useT = () => useLang()[2];
