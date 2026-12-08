const ALLOWED = /^(b|strong|i|em|u|s|br|sup|sub|mark)$/i;
const esc = (s) => s.replace(/&(?!(amp|lt|gt|quot|#39|nbsp);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Translations are plain text from the AI or light HTML from the editor → safe HTML for rendering. */
export function safeHtml(s = '') {
  if (!s) return '';
  const tags = [];
  const tmp = String(s).replace(/<\s*(\/?)\s*([a-z0-9]+)[^>]*>/gi, (m, slash, tag) => {
    if (!ALLOWED.test(tag)) return '';
    tags.push(`<${slash}${tag.toLowerCase()}${tag.toLowerCase() === 'br' ? '/' : ''}>`);
    return `\u0000${tags.length - 1}\u0000`;
  });
  return esc(tmp).replace(/\u0000(\d+)\u0000/g, (_, i) => tags[Number(i)]).replace(/\n/g, '<br/>');
}
export const plain = (s = '') => String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Wrap highlight texts inside already-safe HTML (only where the text appears contiguously in a text run). */
export function applyHighlights(html, hls = []) {
  let out = html;
  for (const h of hls) {
    const needle = esc(h.text);
    const i = out.indexOf(needle);
    if (i < 0 || !needle) continue;
    out = `${out.slice(0, i)}<mark class="hl-${h.color}" data-hl="${h.id}">${needle}</mark>${out.slice(i + needle.length)}`;
  }
  return out;
}

export function wordsOf(s = '') { return (plain(s).match(/[\p{L}\p{N}]+/gu) || []).length; }
