import { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { api } from './api.js';
import { BUILTIN_THEMES, DEFAULT_READER, applyTheme, nightShiftAmount } from './theme.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [customThemes, setCustomThemes] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [ui, setUi] = useState(() => JSON.parse(localStorage.getItem('dt.ui') || '{"themeId":"paper"}'));
  const [reader, setReader] = useState(() => ({ ...DEFAULT_READER, ...JSON.parse(localStorage.getItem('dt.reader') || '{}') }));
  const [profiles, setProfiles] = useState([]);
  const saveT = useRef(null);

  const loadSettings = useCallback(async () => {
    const s = await api.get('/settings');
    setSettings(s);
    if (s.ui && Object.keys(s.ui).length) setUi((u) => ({ ...u, ...s.ui }));
    if (s.reader && Object.keys(s.reader).length) setReader((r) => ({ ...r, ...s.reader }));
    setCustomThemes((await api.get('/themes')).map((t) => ({ ...t.data, id: `custom-${t.id}`, dbId: t.id, name: t.name })));
    setProfiles(await api.get('/profiles'));
  }, []);
  useEffect(() => { loadSettings().catch(() => {}); }, [loadSettings]);

  const themes = useMemo(() => [...BUILTIN_THEMES, ...customThemes], [customThemes]);
  const theme = themes.find((t) => t.id === ui.themeId) || BUILTIN_THEMES[0];

  useEffect(() => { applyTheme(theme, { display: reader.displayFont, body: reader.bodyFont }); }, [theme, reader.displayFont, reader.bodyFont]);

  // persist (local immediately, server debounced → survives restarts & is part of backups)
  useEffect(() => {
    localStorage.setItem('dt.ui', JSON.stringify(ui));
    localStorage.setItem('dt.reader', JSON.stringify(reader));
    if (!settings) return;
    clearTimeout(saveT.current);
    saveT.current = setTimeout(() => api.put('/settings', { ui, reader }).catch(() => {}), 500);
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
    themes, theme, customThemes, setCustomThemes, toast, toasts, nightShift: reader.nightShift ? shift : 0, profiles, setProfiles,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
