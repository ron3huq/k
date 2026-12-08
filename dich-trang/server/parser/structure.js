/** Shared helpers to turn raw text into paragraphs/headings and detect chapter titles. */

export const CHAPTER_RE = /^\s*(chapter|chương|chuong|hồi|hoi|phần|part|book|volume|tập|quyển|prologue|epilogue|interlude|mở đầu|lời mở đầu|vĩ thanh|ngoại truyện|side story|afterword|lời bạt)\b[\s.:\-–—]*[\dIVXLCivxlc一二三四五六七八九十百千零]*|^\s*第\s*[\d一二三四五六七八九十百千零〇两]+\s*[章回卷节話话部篇幕]|^\s*제\s*\d+\s*[장화권부]|^\s*(序章|終章|终章|序幕|楔子|尾声|尾聲|番外|プロローグ|エピローグ|あとがき)/i;

export function looksLikeChapter(line) {
  const t = line.trim();
  return t.length > 0 && t.length <= 120 && CHAPTER_RE.test(t);
}

const CJK = /[぀-ヿ㐀-鿿가-힯]/;
export function isCjk(s) { return CJK.test(s); }

/** Join wrapped lines of one paragraph: de-hyphenate latin words, no spaces between CJK lines. */
export function joinLines(lines) {
  let out = '';
  for (const raw of lines) {
    const l = raw.replace(/\s+$/, '');
    if (!out) { out = l.trimStart(); continue; }
    const t = l.trimStart();
    if (/[A-Za-zÀ-ỹ]-$/.test(out) && /^[a-zà-ỹ]/.test(t)) out = out.slice(0, -1) + t;
    else if (isCjk(out.slice(-1)) || isCjk(t[0] || '')) out += t;
    else out += ' ' + t;
  }
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

/** Plain text → blocks. Blank lines separate paragraphs; chapter-like lines become chapter headings. */
export function textToBlocks(text) {
  const blocks = [];
  const normalized = text.replace(/\r\n?/g, '\n').replace(/ /g, ' ');
  const paras = normalized.split(/\n\s*\n/);
  // If the text has single newlines only (one paragraph per line), treat each line as a paragraph.
  const singleLineMode = paras.length <= 2 && normalized.split('\n').length > 6;
  const units = singleLineMode ? normalized.split('\n') : paras;
  for (const u of units) {
    const lines = u.split('\n').filter((l) => l.trim());
    if (!lines.length) continue;
    if (lines.length === 1 && looksLikeChapter(lines[0])) { blocks.push({ type: 'chapter', src: lines[0].trim() }); continue; }
    if (looksLikeChapter(lines[0]) && lines[0].length < 80) {
      blocks.push({ type: 'chapter', src: lines[0].trim() });
      lines.shift();
      if (!lines.length) continue;
    }
    if (/^\s*([*•·~=-]\s*){3,}\s*$/.test(lines.join(''))) { blocks.push({ type: 'sep', src: '' }); continue; }
    if (lines.length === 1 && /^#{1,6}\s/.test(lines[0])) {
      const h = lines[0].replace(/^#{1,6}\s*/, '');
      blocks.push({ type: /^#{1,2}\s/.test(lines[0]) ? 'chapter' : 'h', src: h });
      continue;
    }
    blocks.push({ type: 'p', src: joinLines(lines) });
  }
  return blocks;
}

/** Very long paragraphs are split at sentence boundaries so a single block never exceeds a chunk. */
export function splitLongParagraph(text, maxWords = 700) {
  const words = text.split(/\s+/).length;
  const cjkLen = (text.match(/[぀-ヿ㐀-鿿가-힯]/g) || []).length;
  if (words <= maxWords && cjkLen <= maxWords * 1.6) return [text];
  const sentences = text.match(/[^.!?。！？…]+[.!?。！？…]+["'”’」』)]*\s*|[^.!?。！？…]+$/g) || [text];
  const out = []; let cur = '';
  const limit = cjkLen > words ? maxWords * 1.6 : maxWords;
  const size = (s) => (cjkLen > words ? s.length : s.split(/\s+/).length);
  for (const s of sentences) {
    if (cur && size(cur + s) > limit) { out.push(cur.trim()); cur = ''; }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function guessLang(text) {
  const sample = text.slice(0, 5000);
  const kana = (sample.match(/[぀-ヿ]/g) || []).length;
  const han = (sample.match(/[㐀-鿿]/g) || []).length;
  const hangul = (sample.match(/[가-힯]/g) || []).length;
  const latin = (sample.match(/[a-zA-Z]/g) || []).length;
  if (kana > 20) return 'ja';
  if (hangul > 20) return 'ko';
  if (han > 20) return 'zh';
  if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(sample)) return 'vi';
  if (latin > 50) return 'en';
  return 'auto';
}
