import { MOODS } from './fonts.js';

export const BUILTIN_THEMES = [
  { id: 'paper', name: 'Giấy kem', dark: false, colors: { bg: '#f3ebdd', surface: '#fbf7ef', ink: '#2c241d', muted: '#8b7c6a', accent: '#9a6334', line: '#e2d5c0' } },
  { id: 'ivory', name: 'Ngà sáng', dark: false, colors: { bg: '#f7f5f0', surface: '#ffffff', ink: '#1f1d1a', muted: '#7d776d', accent: '#7a5230', line: '#e8e3da' } },
  { id: 'sepia', name: 'Sepia', dark: false, colors: { bg: '#eadcc3', surface: '#f3e8d3', ink: '#3b2c1e', muted: '#8a7154', accent: '#a0522d', line: '#d6c3a2' } },
  { id: 'sage', name: 'Lá trà', dark: false, colors: { bg: '#e6eadf', surface: '#f2f4ee', ink: '#24291f', muted: '#717b68', accent: '#4f6b44', line: '#d3d9c9' } },
  { id: 'midnight', name: 'Đêm xanh than', dark: true, colors: { bg: '#121822', surface: '#1a2230', ink: '#d9dfe8', muted: '#7d8a9c', accent: '#d4a467', line: '#263142' } },
  { id: 'amethyst', name: 'Mực tím', dark: true, colors: { bg: '#15111d', surface: '#1e1829', ink: '#e4dcef', muted: '#8f84a3', accent: '#c79bff', line: '#2c2440' } },
  { id: 'oled', name: 'Đen tuyền', dark: true, colors: { bg: '#000000', surface: '#0d0d0d', ink: '#cfcac2', muted: '#77726b', accent: '#d9a35c', line: '#1f1f1f' } },
];

export const DEFAULT_READER = {
  fontSize: 20, lineHeight: 1.75, width: 36, letterSpacing: 0, paragraphSpacing: 0.6, indent: true, justify: true,
  brightness: 100, mood: 'modern', displayFont: 'Be Vietnam Pro', bodyFont: 'Literata',
  transition: 'slide', nightShift: true, sound: false, bilingual: 'off', lang: 'vi',
};

const hexToRgb = (h) => {
  const x = h.replace('#', '');
  const n = parseInt(x.length === 3 ? x.split('').map((c) => c + c).join('') : x, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

export function applyTheme(theme, fonts = {}) {
  if (!theme) return;
  const r = document.documentElement;
  for (const [k, v] of Object.entries(theme.colors)) r.style.setProperty(`--${k}`, hexToRgb(v));
  r.classList.toggle('dark', !!theme.dark);
  r.style.colorScheme = theme.dark ? 'dark' : 'light';
  if (fonts.display) r.style.setProperty('--font-display', `"${fonts.display}"`);
  if (fonts.body) r.style.setProperty('--font-body', `"${fonts.body}"`);
}

export function moodById(id) { return MOODS.find((m) => m.id === id) || MOODS[1]; }

/** Night Shift: warm overlay strength by time of day (0 in daytime → ~0.28 after midnight). */
export function nightShiftAmount(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 7 && h < 18) return 0;
  if (h >= 18 && h < 22) return ((h - 18) / 4) * 0.2;
  if (h >= 22 || h < 5) return 0.22 + (h >= 22 ? (h - 22) / 2 : 1) * 0.06;
  return ((7 - h) / 2) * 0.22;
}

/** Very soft page-turn sound synthesized with WebAudio (no audio files needed). */
let actx = null;
export function playPageSound(kind = 'turn') {
  try {
    actx ??= new (window.AudioContext || window.webkitAudioContext)();
    const dur = kind === 'open' ? 0.45 : 0.28;
    const buf = actx.createBuffer(1, actx.sampleRate * dur, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) { const t = i / d.length; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2) * Math.sin(Math.PI * Math.min(1, t * 6)); }
    const src = actx.createBufferSource(); src.buffer = buf;
    const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = kind === 'open' ? 1400 : 2600; f.Q.value = 0.7;
    const g = actx.createGain(); g.gain.value = 0.05;
    src.connect(f).connect(g).connect(actx.destination); src.start();
  } catch { /* audio unavailable */ }
}
