import fs from 'node:fs';
import { textToBlocks, splitLongParagraph } from './structure.js';

function decode(buf) {
  // UTF-8 (with/without BOM), UTF-16 LE/BE; fall back to latin1 rather than failing.
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString('utf16le');
  if (buf[0] === 0xfe && buf[1] === 0xff) { const b = Buffer.from(buf.subarray(2)); b.swap16(); return b.toString('utf16le'); }
  const s = buf.toString('utf8');
  if (s.includes('�') && !buf.includes(0xef)) {
    try { return new TextDecoder('gb18030').decode(buf); } catch { /* ignore */ }
    return buf.toString('latin1');
  }
  return s.replace(/^﻿/, '');
}

export async function parseText(fileOrText, sink, { isRaw = false } = {}) {
  const text = isRaw ? fileOrText : decode(fs.readFileSync(fileOrText));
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
