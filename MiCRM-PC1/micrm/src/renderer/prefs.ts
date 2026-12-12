import { useEffect, useState, useCallback } from 'react';
export type Theme = 'dark' | 'light';
export type BgMode = 'anim' | 'img' | 'solid';
export interface Prefs { theme: Theme; bg: BgMode; veil: number }
const KEY = 'micrm.prefs';
const DEFAULTS: Prefs = { theme: 'dark', bg: 'anim', veil: 1 };
const load = (): Prefs => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; } };

export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(load);
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = prefs.theme; r.dataset.bg = prefs.bg; r.style.setProperty('--veil', String(prefs.veil));
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* sin almacenamiento */ }
  }, [prefs]);
  const set = useCallback((p: Partial<Prefs>) => setPrefs(a => ({ ...a, ...p })), []);
  return [prefs, set] as const;
}
