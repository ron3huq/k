import { useEffect, useRef, useState, useCallback } from 'react';
import { api, onEvent } from './api.js';

export function useFetch(url, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    if (!url) return;
    try { setData(await api.get(url)); setError(null); } catch (e) { setError(e.message); } finally { setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);
  useEffect(() => { setLoading(true); load(); }, [load]);
  return { data, error, loading, reload: load, setData };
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
