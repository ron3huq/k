/**
 * Text clean-up applied to everything imported (PDF/EPUB/DOCX/TXT) and to every AI translation,
 * so no stray or broken characters ever reach the reader.
 */
const LIGATURES = { '\uFB00': 'ff', '\uFB01': 'fi', '\uFB02': 'fl', '\uFB03': 'ffi', '\uFB04': 'ffl', '\uFB05': 'st', '\uFB06': 'st' };
// Symbol-font bullets that PDFs map into the Private Use Area
const PUA_BULLETS = /[\uF0A7\uF0B7\uF076\uF0D8\uF0FC\uF06E\uF0A8\uF0E0\uF0B2]/g;

export function cleanText(input) {
  if (input == null) return input;
  let s = String(input);
  s = s.replace(/[\uFB00-\uFB06]/g, (c) => LIGATURES[c] || c);
  s = s.replace(PUA_BULLETS, '•');
  s = s.replace(/[\uE000-\uF8FF]/g, ''); // other private-use glyphs: meaningless outside their font
  s = s.replace(/\uFFFD/g, ''); // "replacement character" = undecodable byte
  s = s.replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, ''); // zero-width & soft hyphen
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ''); // control characters
  s = s.replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, (c) => (c === '\u3000' ? c : ' ')); // odd spaces (keep CJK ideographic space)
  s = s.replace(/[ \t]+([\u0300-\u036F\u1DC0-\u1DFF\u20D0-\u20FF])/g, '$1'); // diacritics split from their letter
  s = s.normalize('NFC');
  return s;
}

/**
 * How "broken" a piece of extracted text looks (0 = clean, 1 = garbage). PDFs whose fonts lack a proper
 * Unicode map produce strings like "Ł…ŁŁ#$%" — such pages are re-read with OCR instead.
 */
export function garbageScore(text) {
  const s = String(text || '').replace(/\s+/g, '');
  if (s.length < 20) return 0;
  let weird = 0; let letters = 0; let ascii = 0; let asciiSym = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (/\p{L}/u.test(ch)) letters++;
    if (c < 128) { ascii++; if (/[#$%&*+<=>@\\^_`{|}~]/.test(ch)) asciiSym++; }
    if ((c >= 0xE000 && c <= 0xF8FF) || c === 0xFFFD || (c < 32) || (c >= 0x7F && c <= 0x9F)) weird++;
    else if (c >= 0x2500 && c <= 0x25FF) weird++; // box drawing / geometric shapes in running text
    else if (c >= 0x0080 && c <= 0x00BF && !/[«»°±²³´·¹º¼½¾¿¡§©®µ]/.test(ch)) weird += 0.5;
  }
  const symbolRatio = ascii ? asciiSym / ascii : 0;
  return Math.min(1, weird / s.length + (letters / s.length < 0.3 ? 0.3 : 0) + (symbolRatio > 0.15 ? symbolRatio : 0));
}
