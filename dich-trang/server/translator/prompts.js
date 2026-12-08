import fs from 'node:fs';
import path from 'node:path';
import { PROMPTS_DIR } from '../config.js';

/** Prompt templates live in /prompts/*.md and are re-read when they change on disk (edit without restarting). */
const cache = new Map();
export function loadPrompt(name) {
  const file = path.join(PROMPTS_DIR, `${name}.md`);
  const stat = fs.statSync(file);
  const c = cache.get(file);
  if (c && c.mtime === stat.mtimeMs) return c.text;
  const text = fs.readFileSync(file, 'utf8').trim();
  cache.set(file, { mtime: stat.mtimeMs, text });
  return text;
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
  const extra = fs.readdirSync(PROMPTS_DIR)
    .filter((f) => f.startsWith('preset-') && f.endsWith('.md') && !known.has(f.slice(0, -3)))
    .map((f) => {
      const file = f.slice(0, -3);
      const first = fs.readFileSync(path.join(PROMPTS_DIR, f), 'utf8').split('\n')[0].replace(/^PRESET:\s*/i, '').trim();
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
