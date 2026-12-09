import { cleanText } from '../parser/cleantext.js';
/** Word count that also works for CJK (counts ideographs/kana/hangul as ~0.6 word each). */
export function wordCount(text = '') {
  const cjk = (text.match(/[぀-ヿ㐀-鿿가-힯豈-﫿]/g) || []).length;
  const latin = (text.replace(/[぀-ヿ㐀-鿿가-힯豈-﫿]/g, ' ').match(/[\p{L}\p{N}]+/gu) || []).length;
  return latin + Math.round(cjk * 0.6);
}

export function tailWords(text = '', n = 250) {
  if (!text) return '';
  const cjk = /[぀-ヿ㐀-鿿가-힯]/.test(text);
  if (cjk) return text.slice(-Math.round(n * 1.6));
  const words = text.split(/\s+/);
  return words.length <= n ? text : '…' + words.slice(-n).join(' ');
}

/** Tolerant JSON extraction from a model reply (code fences, prose around it, trailing commas). */
export function parseJsonLoose(s) {
  if (!s) return null;
  let t = s.replace(/```(?:json)?/gi, '').trim();
  const start = t.search(/[[{]/);
  if (start < 0) return null;
  const open = t[start];
  const close = open === '{' ? '}' : ']';
  const end = t.lastIndexOf(close);
  if (end <= start) return null;
  t = t.slice(start, end + 1);
  try { return JSON.parse(t); } catch { /* continue */ }
  try { return JSON.parse(t.replace(/,\s*([}\]])/g, '$1')); } catch { return null; }
}

/** Parses "[[n]] text" / "[[n|H]] text" segments into a Map(key → text). */
export function parseMarkers(text = '') {
  const out = new Map();
  const re = /\[\[\s*(T|\d+)\s*(?:\|\s*H\s*)?\]\]/g;
  const hits = [...text.matchAll(re)];
  for (let i = 0; i < hits.length; i++) {
    const key = hits[i][1];
    const from = hits[i].index + hits[i][0].length;
    const to = i + 1 < hits.length ? hits[i + 1].index : text.length;
    const val = text.slice(from, to).replace(/^[ \t]*\n?/, '').trim();
    if (!out.has(key)) out.set(key, val);
  }
  return out;
}

export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

export function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Translations may carry light formatting from the editor. Only these tags survive. */
export function sanitizeInline(html = '') {
  return cleanText(String(html))
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<(?!\/?(b|strong|i|em|u|s|br|sup|sub|mark)\b)[^>]*>/gi, '')
    .replace(/\s(on\w+|style|class)=("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}
export function stripTags(html = '') {
  return String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}
