import mammoth from 'mammoth/mammoth.browser.js';
import { parse } from 'node-html-parser';
import { looksLikeChapter, splitLongParagraph } from './structure.js';

/** DOCX → HTML (mammoth keeps headings & embedded images in order) → blocks. */
export async function parseDocx(file, sink) {
  const images = [];
  let result;
  try {
    result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, {
      convertImage: mammoth.images.imgElement(async (img) => {
        const buf = new Uint8Array(await img.read());
        images.push({ buf, ext: (img.contentType || 'image/png').split('/')[1] });
        return { src: `__img_${images.length - 1}__` };
      }),
    });
  } catch (e) { throw new Error(`DOCX hỏng hoặc không đọc được: ${e.message}`); }
  const doc = parse(result.value);
  let started = false;
  const report = { images: 0, warnings: result.messages.map((m) => m.message).slice(0, 20) };
  const ensure = () => { if (!started) { sink.chapter('Mở đầu'); started = true; } };
  for (const el of doc.childNodes) {
    if (el.nodeType !== 1) continue;
    const tag = el.tagName.toLowerCase();
    for (const im of el.querySelectorAll('img')) {
      const m = (im.getAttribute('src') || '').match(/__img_(\d+)__/);
      if (m) { ensure(); const x = images[Number(m[1])]; sink.image(x.buf, { ext: x.ext }); report.images++; }
    }
    const t = el.text.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    if (/^h[1-2]$/.test(tag) || (tag === 'p' && looksLikeChapter(t) && t.length < 80)) { sink.chapter(t); started = true; continue; }
    if (/^h[3-6]$/.test(tag)) { ensure(); sink.block('h', t); continue; }
    ensure();
    if (tag === 'ul' || tag === 'ol') { for (const li of el.querySelectorAll('li')) sink.block('p', li.text.trim()); continue; }
    for (const piece of splitLongParagraph(t)) sink.block('p', piece);
  }
  return report;
}
