import { useEffect, useRef, useState, useCallback } from 'react';
import { api, onEvent } from './api.js';

// Stale-while-revalidate cache: revisiting a page shows the last data instantly, then refreshes quietly.
const cache = new Map();
export function useFetch(url, deps = []) {
  const [data, setData] = useState(() => (url ? cache.get(url) ?? null : null));
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(() => !(url && cache.has(url)));
  const load = useCallback(async () => {
    if (!url) return;
    try { const d = await api.get(url); cache.set(url, d); setData(d); setError(null); } catch (e) { setError(e.message); } finally { setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);
  useEffect(() => {
    if (url && cache.has(url)) { setData(cache.get(url)); setLoading(false); } else setLoading(true);
    load();
  }, [load]);
  const set = useCallback((v) => setData((old) => { const n = typeof v === 'function' ? v(old) : v; if (url) cache.set(url, n); return n; }), [url]);
  return { data, error, loading, reload: load, setData: set };
}

export function useEvents(handler, deps = []) {
  const ref = useRef(handler);
  ref.current = handler;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onEvent((e) => ref.current(e)), deps);
}

/** Throttled reload on server events. */
export function useLiveReload(reload, types, ms = 800) {
  const t = useRef(null);
  useEvents((e) => {
    if (!types.includes(e.type)) return;
    if (t.current) return;
    t.current = setTimeout(() => { t.current = null; reload(); }, ms);
  });
  // kept-alive tabs refresh quietly whenever they come back into view
  const r = useRef(reload); r.current = reload;
  useEffect(() => { const f = () => r.current(); window.addEventListener('dt-tab-shown', f); return () => window.removeEventListener('dt-tab-shown', f); }, []);
}

export function useLocal(key, initial) {
  const [v, setV] = useState(() => { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : initial; } catch { return initial; } });
  useEffect(() => { localStorage.setItem(key, JSON.stringify(v)); }, [key, v]);
  return [v, setV];
}

export function useHotkey(combo, fn) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => {
    const h = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      const [m, k] = combo.includes('+') ? combo.split('+') : [null, combo];
      if (m === 'mod' && !mod) return;
      if (!m && (mod || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable)) return;
      if (e.key.toLowerCase() === k.toLowerCase()) { e.preventDefault(); ref.current(e); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [combo]);
}
