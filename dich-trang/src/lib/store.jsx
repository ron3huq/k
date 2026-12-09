import { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { api } from './api.js';
import { BUILTIN_THEMES, DEFAULT_READER, applyChrome, chromeVars, nightShiftAmount } from './theme.js';
import { sceneById, autoScene } from '../scenes/index.js';

/** Appearance defaults: animated scene, or 'auto' (follows the time of day), or 'custom' (your own image/video). */
export const DEFAULT_UI = { themeId: 'glass', scene: 'auto', custom: null, blur: 0, dim: 0, sat: 1, motion: true, glass: 0.66, onboarded: false };

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [customThemes, setCustomThemes] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [ui, setUi] = useState(() => ({ ...DEFAULT_UI, ...JSON.parse(localStorage.getItem('dt.ui') || '{}') }));
  const [reader, setReader] = useState(() => ({ ...DEFAULT_READER, ...JSON.parse(localStorage.getItem('dt.reader') || '{}') }));
  const [profiles, setProfiles] = useState([]);
  const saveT = useRef(null);

  const loadSettings = useCallback(async () => {
    const s = await api.get('/settings');
    setSettings(s);
    // the copy on this device wins if it is newer (e.g. app closed right after a change)
    const localT = Number(localStorage.getItem('dt.t') || 0);
    const newer = (x) => x && Object.keys(x).length && (x._t || 0) >= localT;
    if (newer(s.ui)) setUi((u) => ({ ...u, ...s.ui }));
    if (newer(s.reader)) setReader((r) => ({ ...r, ...s.reader }));
    setCustomThemes((await api.get('/themes')).map((t) => ({ ...t.data, id: `custom-${t.id}`, dbId: t.id, name: t.name })));
    setProfiles(await api.get('/profiles'));
  }, []);
  useEffect(() => { loadSettings().catch(() => {}); }, [loadSettings]);

  const themes = useMemo(() => [...BUILTIN_THEMES, ...customThemes], [customThemes]);
  const theme = themes.find((t) => t.id === ui.themeId) || BUILTIN_THEMES[0];

  // the background scene drives the colors of the whole app
  const [clock, setClock] = useState(() => new Date().getHours());
  useEffect(() => { const t = setInterval(() => setClock(new Date().getHours()), 60000); return () => clearInterval(t); }, []);
  const sceneId = ui.scene === 'auto' ? autoScene() : ui.scene;
  const scene = ui.scene === 'custom' && ui.custom ? null : sceneById(sceneId);
  const look = scene ? { dark: scene.dark, ...scene.palette } : { dark: !!ui.custom?.dark, accent: ui.custom?.accent || '#7b4dff', accent2: ui.custom?.accent2 || '#ff4f9a' };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { applyChrome(chromeVars(look), { display: reader.displayFont, body: reader.bodyFont }); document.documentElement.style.setProperty('--glass', String(ui.glass ?? 0.72)); }, [look.dark, look.accent, look.accent2, ui.glass, reader.displayFont, reader.bodyFont, clock]);

  // persist (local immediately, server debounced → survives restarts & is part of backups)
  useEffect(() => {
    if (!settings) return; // not loaded yet: don't stamp the defaults as newest
    const t = Date.now();
    localStorage.setItem('dt.ui', JSON.stringify(ui));
    localStorage.setItem('dt.reader', JSON.stringify(reader));
    localStorage.setItem('dt.t', String(t));
    clearTimeout(saveT.current);
    saveT.current = setTimeout(() => api.put('/settings', { ui: { ...ui, _t: t }, reader: { ...reader, _t: t } }).catch(() => {}), 300);
  }, [ui, reader, settings]);

  const [shift, setShift] = useState(nightShiftAmount());
  useEffect(() => { const t = setInterval(() => setShift(nightShiftAmount()), 60000); return () => clearInterval(t); }, []);

  const toast = useCallback((msg, kind = 'info') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3800);
  }, []);

  const value = {
    settings, reloadSettings: loadSettings, ui, setUi, reader, setReader: (p) => setReader((r) => ({ ...r, ...(typeof p === 'function' ? p(r) : p) })),
    themes, theme, customThemes, scene, sceneId, look, setCustomThemes, toast, toasts, nightShift: reader.nightShift ? shift : 0, profiles, setProfiles,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
