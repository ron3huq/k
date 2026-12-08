import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { parse } from 'node-html-parser';
import { looksLikeChapter, splitLongParagraph } from './structure.js';

/**
 * EPUB parser (server-side, works offline): reads the OPF spine in order, walks each XHTML document
 * and emits headings / paragraphs / images in their original order. The TOC (nav/ncx) titles are used
 * as chapter titles when present.
 */
export async function parseEpub(file, sink) {
  let zip;
  try { zip = await JSZip.loadAsync(fs.readFileSync(file)); } catch (e) { throw new Error(`EPUB hỏng hoặc không phải file zip: ${e.message}`); }
  const container = await zip.file('META-INF/container.xml')?.async('string');
  if (!container) throw new Error('EPUB thiếu META-INF/container.xml');
  const opfPath = container.match(/full-path="([^"]+)"/)?.[1];
  const opf = await zip.file(opfPath)?.async('string');
  if (!opf) throw new Error('EPUB thiếu file OPF');
  const base = path.posix.dirname(opfPath);
  const resolve = (href, from = base) => path.posix.normalize(path.posix.join(from, decodeURIComponent(href.split('#')[0])));
  const root = parse(opf, { lowerCaseTagName: true });
  const manifest = new Map();
  for (const it of root.querySelectorAll('item')) manifest.set(it.getAttribute('id'), { href: resolve(it.getAttribute('href')), type: it.getAttribute('media-type'), props: it.getAttribute('properties') || '' });
  const spine = root.querySelectorAll('itemref').map((r) => manifest.get(r.getAttribute('idref'))).filter(Boolean);
  const title = root.querySelector('dc\\:title')?.text?.trim() || root.querySelector('title')?.text?.trim();
  const author = root.querySelector('dc\\:creator')?.text?.trim();
  const lang = root.querySelector('dc\\:language')?.text?.trim();

  // cover
  let coverItem = [...manifest.values()].find((m) => m.props.includes('cover-image'));
  const coverMeta = root.querySelectorAll('meta').find((m) => m.getAttribute('name') === 'cover');
  if (!coverItem && coverMeta) coverItem = manifest.get(coverMeta.getAttribute('content'));
  if (coverItem && /^image\//.test(coverItem.type || '')) {
    const buf = await zip.file(coverItem.href)?.async('nodebuffer');
    if (buf) sink.cover?.(buf, path.extname(coverItem.href).slice(1) || 'jpg');
  }

  // TOC titles by file
  const tocTitles = new Map();
  const nav = [...manifest.values()].find((m) => m.props.includes('nav'));
  if (nav) {
    const html = await zip.file(nav.href)?.async('string');
    if (html) for (const a of parse(html).querySelectorAll('nav a')) { const f = resolve(a.getAttribute('href') || '', path.posix.dirname(nav.href)); if (!tocTitles.has(f)) tocTitles.set(f, a.text.trim()); }
  } else {
    const ncx = [...manifest.values()].find((m) => (m.type || '').includes('ncx'));
    const xml = ncx && await zip.file(ncx.href)?.async('string');
    if (xml) for (const np of parse(xml, { lowerCaseTagName: true }).querySelectorAll('navpoint')) {
      const f = resolve(np.querySelector('content')?.getAttribute('src') || '', path.posix.dirname(ncx.href));
      if (!tocTitles.has(f)) tocTitles.set(f, np.querySelector('text')?.text?.trim());
    }
  }

  const report = { title, author, lang, documents: spine.length, images: 0, failed: [] };
  let i = 0;
  for (const item of spine) {
    i++;
    sink.progress?.(i, spine.length, `Tài liệu ${i}/${spine.length}`);
    try {
      const html = await zip.file(item.href)?.async('string');
      if (!html) continue;
      const doc = parse(html, { lowerCaseTagName: true, blockTextElements: { script: false, style: false } });
      const body = doc.querySelector('body') || doc;
      let started = false;
      const tocTitle = tocTitles.get(item.href);
      const dir = path.posix.dirname(item.href);
      const startChapter = (t) => { sink.chapter(t); started = true; };
      const walk = async (node) => {
        for (const el of node.childNodes) {
          if (el.nodeType === 3) {
            const t = el.text.replace(/\s+/g, ' ').trim();
            if (t) { if (!started) startChapter(tocTitle || `Phần ${i}`); sink.block('p', t); }
            continue;
          }
          if (el.nodeType !== 1) continue;
          const tag = el.tagName?.toLowerCase();
          if (['script', 'style', 'head'].includes(tag)) continue;
          if (tag === 'img' || tag === 'image') {
            const src = el.getAttribute('src') || el.getAttribute('xlink:href') || el.getAttribute('href');
            if (src) {
              const buf = await zip.file(resolve(src, dir))?.async('nodebuffer');
              if (buf) { if (!started) startChapter(tocTitle || `Phần ${i}`); sink.image(buf, { ext: path.extname(src).slice(1) || 'png', alt: el.getAttribute('alt') || '' }); report.images++; }
            }
            continue;
          }
          if (/^h[1-6]$/.test(tag)) {
            const t = el.text.replace(/\s+/g, ' ').trim();
            if (!t) { await walk(el); continue; }
            if (!started || (/^h[12]$/.test(tag) && looksLikeChapter(t))) startChapter(t);
            else sink.block('h', t);
            continue;
          }
          if (tag === 'hr') { sink.block('sep', ''); continue; }
          if (['p', 'li', 'blockquote', 'pre', 'dd', 'dt', 'figcaption'].includes(tag) || (tag === 'div' && !el.querySelector('p,div,h1,h2,h3,h4,h5,h6,img,image,li'))) {
            if (el.querySelector('img,image')) await walk(el);
            const t = el.text.replace(/\s+/g, ' ').trim();
            if (t) {
              if (!started) startChapter(tocTitle || `Phần ${i}`);
              for (const piece of splitLongParagraph(t)) sink.block('p', piece);
            }
            continue;
          }
          await walk(el);
        }
      };
      await walk(body);
    } catch (e) {
      report.failed.push(item.href);
      sink.warn?.(`Không đọc được ${item.href}: ${e.message}`);
    }
  }
  return report;
}
