/** Prompt templates live in /prompts/*.md and are bundled into the app at build time. */
const FILES = import.meta.glob('../../../prompts/*.md', { query: '?raw', import: 'default', eager: true });
const BY_NAME = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k.split('/').pop().replace(/\.md$/, ''), v.trim()]));
export function loadPrompt(name) {
  if (!(name in BY_NAME)) throw new Error(`Thiếu prompt ${name}`);
  return BY_NAME[name];
}
export function fill(tpl, vars) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] ?? ''));
}

export const PRESETS = [
  { id: 'lightnovel', name: 'Light Novel Nhật Bản', file: 'preset-lightnovel' },
  { id: 'xianxia', name: 'Tiên hiệp / Huyền huyễn / Kiếm hiệp', file: 'preset-xianxia' },
  { id: 'urban', name: 'Ngôn tình / Đô thị hiện đại', file: 'preset-urban' },
  { id: 'western', name: 'Tiểu thuyết phương Tây hiện đại', file: 'preset-western' },
  { id: 'vietnamese', name: 'Thuần Việt 100%', file: 'preset-vietnamese' },
  { id: 'literal', name: 'Giữ sát nguyên văn (học thuật/tài liệu)', file: 'preset-literal' },
];

/** Any extra preset dropped into /prompts as preset-<id>.md is picked up automatically. */
export function listPresets() {
  const known = new Set(PRESETS.map((p) => p.file));
  const extra = Object.keys(BY_NAME)
    .filter((f) => f.startsWith('preset-') && !known.has(f))
    .map((file) => {
      const first = BY_NAME[file].split('\n')[0].replace(/^PRESET:\s*/i, '').trim();
      return { id: file.slice(7), name: first || file, file };
    });
  return [...PRESETS, ...extra];
}

/**
 * System prompt = core instruction (always) + pronoun table (Vietnamese) + preset addendum + user custom prompt.
 * Custom prompts are APPENDED, never replace the core.
 */
export function buildSystem({ target = 'vi', preset = 'western', customPrompt = '' }) {
  const parts = [];
  if (target === 'en') {
    parts.push(loadPrompt('core-en'));
  } else {
    parts.push(loadPrompt('core'));
    parts.push(loadPrompt('pronouns'));
  }
  const p = listPresets().find((x) => x.id === preset);
  if (p) {
    const txt = loadPrompt(p.file);
    parts.push(target === 'en'
      ? `GENRE CONVENTIONS (written for the Vietnamese edition; apply the spirit — register, naming and honorific policy — to English):\n${txt}`
      : txt);
  }
  if (customPrompt?.trim()) {
    parts.push(`${target === 'en' ? 'ADDITIONAL INSTRUCTIONS FROM THE USER' : 'CHỈ DẪN BỔ SUNG CỦA NGƯỜI DÙNG (áp dụng thêm, không thay thế các nguyên tắc trên)'}:\n${customPrompt.trim()}`);
  }
  return parts.join('\n\n────────────────────\n\n');
}
