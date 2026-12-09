import { textToBlocks, splitLongParagraph } from './structure.js';

function decode(buf) {
  // UTF-8 (with/without BOM), UTF-16 LE/BE, GB18030 / Big5 / Shift-JIS guesses; latin1 rather than failing.
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf.subarray(2));
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf.subarray(2));
  const s = new TextDecoder('utf-8').decode(buf);
  if (s.includes('\uFFFD')) {
    for (const enc of ['gb18030', 'big5', 'shift_jis', 'euc-kr', 'windows-1258']) {
      try { const t = new TextDecoder(enc, { fatal: true }).decode(buf); return t; } catch { /* try next */ }
    }
    return new TextDecoder('latin1').decode(buf);
  }
  return s.replace(/^\uFEFF/, '');
}

export async function parseText(fileOrText, sink, { isRaw = false } = {}) {
  const text = isRaw ? fileOrText : decode(new Uint8Array(await fileOrText.arrayBuffer()));
  if (!text.trim()) throw new Error('Văn bản rỗng.');
  const blocks = textToBlocks(text);
  let started = false;
  let n = 0;
  for (const b of blocks) {
    n++;
    if (n % 500 === 0) sink.progress?.(n, blocks.length, 'Đang tách đoạn');
    if (b.type === 'chapter') { sink.chapter(b.src); started = true; continue; }
    if (!started) { sink.chapter('Mở đầu'); started = true; }
    if (b.type === 'p') for (const piece of splitLongParagraph(b.src)) sink.block('p', piece);
    else sink.block(b.type, b.src);
  }
  return { paragraphs: blocks.length };
}
