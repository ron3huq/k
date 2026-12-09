import JSZip from 'jszip';
import PDFDocument from 'pdfkit';
import { readFile, extOf } from '../storage.js';
import { env } from '../env.js';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, ImageRun, AlignmentType, PageBreak, Footer, PageNumber, TableOfContents } from 'docx';
import { getDb, mediaDir } from '../db/index.js';
import { escapeHtml, sanitizeInline, stripTags } from '../translator/util.js';

/** Loads an image from app storage → { rel, bytes, ext } (null when missing). */
async function loadImage(rel) {
  if (!rel) return null;
  const f = await readFile(`${mediaDir()}/${rel}`);
  if (!f) return null;
  return { rel, bytes: new Uint8Array(await f.arrayBuffer()), ext: extOf(rel) || 'png' };
}
const fontCache = new Map();
async function font(name) {
  if (!fontCache.has(name)) fontCache.set(name, fetch(env.vendor(`fonts/${name}`)).then((r) => r.arrayBuffer()));
  return fontCache.get(name);
}

/** Collects the book in reading order. lang: vi | en | src | bi (Vietnamese + original). Untranslated blocks fall back to the original. */
export async function collectBook(bookId, lang = 'vi') {
  const db = getDb();
  const book = db.prepare('SELECT * FROM books WHERE id=?').get(bookId);
  if (!book) throw new Error('Không có tác phẩm');
  const col = lang === 'en' ? 'en' : lang === 'src' ? 'src' : 'vi';
  const title = lang === 'en' ? (book.title_en || book.title) : lang === 'src' ? book.title : (book.title_vi || book.title);
  const chapters = db.prepare('SELECT * FROM chapters WHERE book_id=? ORDER BY idx').all(bookId).map((c) => ({
    title: (lang === 'en' ? c.title_en : lang === 'src' ? c.title : c.title_vi) || c.title,
    blocks: db.prepare('SELECT type, src, vi, en, meta FROM blocks WHERE chapter_id=? ORDER BY idx').all(c.id).map((b) => ({
      type: b.type,
      html: b.type === 'img' ? null : sanitizeInline((col === 'src' ? escapeHtml(b.src) : b[col]) || escapeHtml(b.src)),
      original: lang === 'bi' ? b.src : null,
      image: b.type === 'img' ? b.src : null,
      meta: b.meta ? JSON.parse(b.meta) : null,
    })),
  }));
  for (const c of chapters) for (const b of c.blocks) if (b.image) b.image = await loadImage(b.image);
  const cover = await loadImage(book.cover_image);
  return { book, title, author: book.author || '', chapters, cover };
}

const mime = (img) => ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }[img?.ext] || 'application/octet-stream');
const docxType = (img) => (img.ext === 'jpeg' ? 'jpg' : ['png', 'jpg', 'gif', 'bmp'].includes(img.ext) ? img.ext : 'png');
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

// ---------- EPUB 3 ----------
export async function toEpub(bookId, lang) {
  const data = await collectBook(bookId, lang);
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const css = 'body{font-family:serif;line-height:1.7;margin:0 5%;} h1{text-align:center;margin:2em 0 1.2em;font-weight:normal;letter-spacing:.02em} p{text-indent:1.5em;margin:0 0 .6em;text-align:justify} p.orig{color:#777;font-size:.9em;text-indent:0;border-left:2px solid #ccc;padding-left:.6em} figure{text-align:center;margin:1.2em 0} img{max-width:100%} hr{border:0;text-align:center} hr:after{content:"⁂";color:#999} h2{font-size:1.1em;margin:1.4em 0 .6em}';
  zip.file('OEBPS/style.css', css);
  const manifest = []; const spine = []; const nav = [];
  const images = new Map();
  const imgRef = (img) => {
    if (!images.has(img.rel)) {
      const name = `img${images.size + 1}.${img.ext}`;
      images.set(img.rel, name);
      zip.file(`OEBPS/images/${name}`, img.bytes);
      manifest.push(`<item id="i${images.size}" href="images/${name}" media-type="${mime(img)}"/>`);
    }
    return `images/${images.get(img.rel)}`;
  };
  let coverHtml = '';
  if (data.cover) {
    const ref = imgRef(data.cover);
    manifest[manifest.length - 1] = manifest[manifest.length - 1].replace('/>', ' properties="cover-image"/>');
    coverHtml = `<figure><img src="${ref}" alt="cover"/></figure>`;
  }
  const xhtml = (title, body) => `<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang === 'en' ? 'en' : 'vi'}"><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title><link rel="stylesheet" href="style.css"/></head><body>${body}</body></html>`;
  const toX = (h) => h.replace(/<br\s*\/?>/g, '<br/>');
  zip.file('OEBPS/title.xhtml', xhtml(data.title, `${coverHtml}<h1>${escapeHtml(data.title)}</h1><p style="text-align:center;text-indent:0">${escapeHtml(data.author)}</p>`));
  manifest.push('<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>'); spine.push('<itemref idref="title"/>');
  data.chapters.forEach((c, i) => {
    let body = `<h1>${escapeHtml(c.title)}</h1>`;
    for (const b of c.blocks) {
      if (b.type === 'img') { if (b.image) body += `<figure><img src="${imgRef(b.image)}" alt=""/></figure>`; }
      else if (b.type === 'sep') body += '<hr/>';
      else if (b.type === 'h') body += `<h2>${toX(b.html)}</h2>`;
      else { body += `<p>${toX(b.html)}</p>`; if (b.original) body += `<p class="orig">${escapeHtml(b.original)}</p>`; }
    }
    zip.file(`OEBPS/c${i + 1}.xhtml`, xhtml(c.title, body));
    manifest.push(`<item id="c${i + 1}" href="c${i + 1}.xhtml" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="c${i + 1}"/>`);
    nav.push(`<li><a href="c${i + 1}.xhtml">${escapeHtml(c.title)}</a></li>`);
  });
  zip.file('OEBPS/nav.xhtml', xhtml('Mục lục', `<nav epub:type="toc" id="toc"><h1>Mục lục</h1><ol>${nav.join('')}</ol></nav>`));
  manifest.push('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>', '<item id="css" href="style.css" media-type="text/css"/>');
  const uid = `dich-trang-${bookId}-${Date.now()}`;
  zip.file('OEBPS/content.opf', `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${uid}</dc:identifier><dc:title>${escapeHtml(data.title)}</dc:title><dc:creator>${escapeHtml(data.author)}</dc:creator><dc:language>${lang === 'en' ? 'en' : 'vi'}</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta></metadata><manifest>${manifest.join('')}</manifest><spine>${spine.join('')}</spine></package>`);
  return { buffer: await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip', compression: 'DEFLATE' }), ext: 'epub', mime: 'application/epub+zip', title: data.title };
}

// ---------- DOCX ----------
function runsFromHtml(html, size) {
  const runs = [];
  const re = /<(\/?)(b|strong|i|em|u|br)\s*\/?>|([^<]+)/gi;
  let bold = false; let ital = false; let und = false; let m;
  while ((m = re.exec(html))) {
    if (m[3]) runs.push(new TextRun({ text: stripTags(m[3]), bold, italics: ital, underline: und ? {} : undefined, size }));
    else {
      const close = m[1] === '/'; const tag = m[2].toLowerCase();
      if (tag === 'br') runs.push(new TextRun({ break: 1 }));
      else if (tag === 'b' || tag === 'strong') bold = !close;
      else if (tag === 'i' || tag === 'em') ital = !close;
      else if (tag === 'u') und = !close;
    }
  }
  return runs;
}
export async function toDocx(bookId, lang) {
  const data = await collectBook(bookId, lang);
  const children = [];
  if (data.cover) {
    try { children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ data: data.cover.bytes, transformation: { width: 380, height: 540 }, type: docxType(data.cover) })] })); } catch { /* skip bad cover */ }
  }
  children.push(new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: [new TextRun({ text: data.title })] }));
  if (data.author) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: data.author, italics: true })] }));
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(new TableOfContents('Mục lục', { hyperlink: true, headingStyleRange: '1-1' }));
  for (const c of data.chapters) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, children: [new TextRun(c.title)] }));
    for (const b of c.blocks) {
      if (b.type === 'img') {
        if (!b.image) continue;
        const w = b.meta?.width || 400; const h = b.meta?.height || 300; const scale = Math.min(1, 450 / w);
        try { children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ data: b.image.bytes, transformation: { width: Math.round(w * scale), height: Math.round(h * scale) }, type: docxType(b.image) })] })); } catch { /* skip */ }
      } else if (b.type === 'sep') children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun('⁂')] }));
      else if (b.type === 'h') children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: runsFromHtml(b.html) }));
      else {
        children.push(new Paragraph({ indent: { firstLine: 400 }, spacing: { after: 120, line: 320 }, alignment: AlignmentType.JUSTIFIED, children: runsFromHtml(b.html) }));
        if (b.original) children.push(new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: b.original, color: '777777', size: 20 })] }));
      }
    }
  }
  const doc = new Document({
    creator: 'Dịch Trang', title: data.title,
    styles: { default: { document: { run: { font: 'Times New Roman', size: 26 } } } },
    features: { updateFields: true },
    sections: [{ properties: {}, footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }) }, children }],
  });
  return { buffer: await Packer.toBlob(doc), ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', title: data.title };
}

// ---------- PDF (typeset, Vietnamese-capable font, cover, TOC, header/footer) ----------
export async function toPdf(bookId, lang) {
  const data = await collectBook(bookId, lang);
  const fonts = await Promise.all(['DejaVuSerif.ttf', 'DejaVuSerif-Bold.ttf', 'DejaVuSerif-Italic.ttf', 'DejaVuSerif-BoldItalic.ttf'].map(font));
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margins: { top: 60, bottom: 60, left: 55, right: 55 }, bufferPages: true, font: fonts[0], info: { Title: data.title, Author: data.author, Creator: 'Dịch Trang' } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve({ buffer: new Blob(chunks, { type: 'application/pdf' }), ext: 'pdf', mime: 'application/pdf', title: data.title }));
    doc.on('error', reject);
    doc.registerFont('body', fonts[0]);
    doc.registerFont('bold', fonts[1]);
    doc.registerFont('italic', fonts[2]);
    doc.registerFont('bolditalic', fonts[3]);
    const W = doc.page.width - 110;
    // cover
    if (data.cover) { try { doc.image(data.cover.bytes.buffer, 0, 0, { cover: [doc.page.width, doc.page.height], align: 'center', valign: 'center' }); } catch { /* ignore */ } doc.addPage(); }
    doc.font('bold').fontSize(22).text(data.title, { align: 'center', width: W }).moveDown();
    if (data.author) doc.font('italic').fontSize(12).text(data.author, { align: 'center', width: W });
    // TOC placeholder page
    doc.addPage();
    const tocPage = doc.bufferedPageRange().count - 1;
    const tocEntries = [];
    const writeHtml = (html, opts = {}) => {
      const parts = []; const re = /<(\/?)(b|strong|i|em|br)\s*\/?>|([^<]+)/gi; let b = false; let it = false; let m;
      while ((m = re.exec(html))) {
        if (m[3]) parts.push({ t: stripTags(m[3]), b, it });
        else if (m[2].toLowerCase() === 'br') parts.push({ t: '\n', b, it });
        else if (/^(b|strong)$/i.test(m[2])) b = m[1] !== '/'; else it = m[1] !== '/';
      }
      if (!parts.length) return;
      parts.forEach((p, i) => {
        doc.font(p.b && p.it ? 'bolditalic' : p.b ? 'bold' : p.it ? 'italic' : 'body');
        doc.text(p.t, { ...opts, width: W, continued: i < parts.length - 1 });
      });
    };
    for (const c of data.chapters) {
      doc.addPage();
      tocEntries.push({ title: c.title, page: doc.bufferedPageRange().count });
      doc.moveDown(3).font('bold').fontSize(17).text(c.title, { align: 'center', width: W }).moveDown(1.5);
      for (const b of c.blocks) {
        if (b.type === 'img') {
          if (b.image) {
            const w = Math.min(W, b.meta?.width || W); const h = (b.meta?.height || 300) * (w / (b.meta?.width || w));
            if (doc.y + Math.min(h, 360) > doc.page.height - 60) doc.addPage();
            try { doc.image(b.image.bytes.buffer, { fit: [W, 360], align: 'center' }); doc.moveDown(0.8); } catch { /* skip */ }
          }
          continue;
        }
        if (b.type === 'sep') { doc.moveDown(0.5).font('body').fontSize(11).text('⁂', { align: 'center', width: W }).moveDown(0.5); continue; }
        if (b.type === 'h') { doc.moveDown(0.6).fontSize(13); writeHtml(b.html, { align: 'left' }); doc.moveDown(0.4); continue; }
        doc.fontSize(10.5); writeHtml(b.html, { align: 'justify', indent: 16, lineGap: 3, paragraphGap: 5 });
        if (b.original) { doc.fontSize(8.5).fillColor('#777'); doc.font('body').text(b.original, { width: W, paragraphGap: 6 }); doc.fillColor('#000'); }
      }
    }
    // TOC
    doc.switchToPage(tocPage);
    doc.font('bold').fontSize(16).text('Mục lục', { align: 'center', width: W }).moveDown();
    doc.font('body').fontSize(10);
    for (const e of tocEntries) {
      if (doc.y > doc.page.height - 80) break; // very long TOCs are truncated in PDF (EPUB keeps the full TOC)
      const y = doc.y;
      doc.text(e.title, 55, y, { width: W - 40, lineBreak: false, ellipsis: true });
      doc.text(String(e.page), 55, y, { width: W, align: 'right' });
    }
    // header/footer
    const range = doc.bufferedPageRange();
    for (let i = (data.cover ? 2 : 1); i < range.count; i++) {
      doc.switchToPage(i);
      const bottom = doc.page.margins.bottom; doc.page.margins.bottom = 0;
      doc.font('body').fontSize(8).fillColor('#888').text(String(i + 1), 0, doc.page.height - 35, { align: 'center', width: doc.page.width });
      doc.text(data.title, 0, 28, { align: 'center', width: doc.page.width });
      doc.fillColor('#000'); doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}

// ---------- standalone HTML ----------
export async function toHtml(bookId, lang) {
  const data = await collectBook(bookId, lang);
  const img = (f) => (f ? `data:${mime(f)};base64,${b64(f.bytes)}` : '');
  let body = `<header><h1>${escapeHtml(data.title)}</h1><p class="a">${escapeHtml(data.author)}</p></header><nav><ol>${data.chapters.map((c, i) => `<li><a href="#c${i}">${escapeHtml(c.title)}</a></li>`).join('')}</ol></nav>`;
  data.chapters.forEach((c, i) => {
    body += `<section id="c${i}"><h2>${escapeHtml(c.title)}</h2>`;
    for (const b of c.blocks) {
      if (b.type === 'img') body += `<figure><img src="${img(b.image)}" alt=""></figure>`;
      else if (b.type === 'sep') body += '<hr>';
      else if (b.type === 'h') body += `<h3>${b.html}</h3>`;
      else body += `<p>${b.html}</p>${b.original ? `<p class="o">${escapeHtml(b.original)}</p>` : ''}`;
    }
    body += '</section>';
  });
  const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(data.title)}</title><style>body{max-width:38em;margin:auto;padding:2em 1.2em;font:18px/1.75 Georgia,serif;background:#f7f1e6;color:#2b2420}h1,h2{text-align:center;font-weight:400}section{margin:4em 0}p{text-indent:1.5em;margin:0 0 .5em;text-align:justify}p.o{color:#8a7f73;font-size:.85em;text-indent:0}figure{text-align:center}img{max-width:100%;border-radius:6px;box-shadow:0 6px 24px #0002}.a{text-align:center;font-style:italic}hr{border:0}hr:after{content:"⁂";display:block;text-align:center;color:#a89}</style><body>${body}</body></html>`;
  return { buffer: new Blob([html], { type: 'text/html' }), ext: 'html', mime: 'text/html; charset=utf-8', title: data.title };
}
