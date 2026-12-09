import { cleanText, garbageScore } from './cleantext.js';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { joinLines, looksLikeChapter, isCjk, splitLongParagraph } from './structure.js';
import { OcrEngine } from './ocr.js';
import { env } from '../env.js';

// pdf.js runs in this (engine) worker directly — no nested worker needed.
globalThis.pdfjsWorker = pdfjsWorker;

/**
 * Range transport: pdf.js asks for byte ranges, we slice them from the File on demand
 * → a 500 MB / 3000-page PDF is never loaded into memory at once.
 */
class BlobRangeTransport extends pdfjs.PDFDataRangeTransport {
  constructor(blob, init) { super(blob.size, init); this.blob = blob; }
  requestDataRange(begin, end) {
    this.blob.slice(begin, end).arrayBuffer().then((b) => this.onDataRange(begin, new Uint8Array(b))).catch(() => {});
  }
}

/** pdf.js' default data factories use `document.baseURI` → replaced by plain fetch (we are in a worker). */
const fetchBytes = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
class WorkerCMapReaderFactory {
  constructor({ baseUrl = null, isCompressed = true }) { this.baseUrl = baseUrl; this.isCompressed = isCompressed; }
  async fetch({ name }) { return { cMapData: await fetchBytes(`${this.baseUrl}${name}${this.isCompressed ? '.bcmap' : ''}`), isCompressed: this.isCompressed }; }
}
class WorkerStandardFontDataFactory {
  constructor({ baseUrl = null }) { this.baseUrl = baseUrl; }
  async fetch({ filename }) { return fetchBytes(`${this.baseUrl}${filename}`); }
}

class OffscreenCanvasFactory {
  create(w, h) { const canvas = new OffscreenCanvas(Math.max(1, w), Math.max(1, h)); return { canvas, context: canvas.getContext('2d') }; }
  reset(cc, w, h) { cc.canvas.width = w; cc.canvas.height = h; }
  destroy(cc) { cc.canvas.width = 0; cc.canvas.height = 0; }
}

function multiply(m, n) {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

async function imageToPng(img) {
  const { width, height } = img;
  if (!width || !height) return null;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (img.bitmap) ctx.drawImage(img.bitmap, 0, 0);
  else if (img.data) {
    const { data, kind } = img;
    const out = new ImageData(width, height); const px = out.data;
    if (kind === 3 || data.length === width * height * 4) px.set(data.subarray(0, width * height * 4));
    else if (kind === 2 || data.length === width * height * 3) {
      for (let i = 0, j = 0; i < width * height; i++, j += 3) { px[i * 4] = data[j]; px[i * 4 + 1] = data[j + 1]; px[i * 4 + 2] = data[j + 2]; px[i * 4 + 3] = 255; }
    } else if (kind === 1) {
      const rowBytes = (width + 7) >> 3;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const v = ((data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1) ? 255 : 0; const o = (y * width + x) * 4;
        px[o] = px[o + 1] = px[o + 2] = v; px[o + 3] = 255;
      }
    } else return null;
    ctx.putImageData(out, 0, 0);
  } else return null;
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

function getObj(objs, id) {
  return new Promise((resolve) => {
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; resolve(null); } }, 15000);
    try {
      objs.get(id, (o) => { if (!done) { done = true; clearTimeout(t); resolve(o); } });
    } catch { clearTimeout(t); resolve(null); }
  });
}

/** Collect painted images with their bounding boxes (page coordinates) from the operator list. */
async function pageImages(page, viewport) {
  const ops = await page.getOperatorList();
  const { OPS } = pdfjs;
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const found = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) ctm = multiply(ctm, args);
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintJpegXObject) {
      const xs = [ctm[4], ctm[4] + ctm[0], ctm[4] + ctm[2], ctm[4] + ctm[0] + ctm[2]];
      const ys = [ctm[5], ctm[5] + ctm[1], ctm[5] + ctm[3], ctm[5] + ctm[1] + ctm[3]];
      const bbox = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      let img = null;
      if (fn === OPS.paintInlineImageXObject) img = args[0];
      else {
        const id = args[0];
        img = id.startsWith('g_') ? await getObj(page.commonObjs, id) : await getObj(page.objs, id);
      }
      if (img) found.push({ img, bbox });
    }
  }
  return found.filter(({ bbox, img }) => (bbox.x1 - bbox.x0) > 40 && (bbox.y1 - bbox.y0) > 40 && img.width > 40 && img.height > 40
    && (bbox.x1 - bbox.x0) * (bbox.y1 - bbox.y0) > viewport.width * viewport.height * 0.01);
}

function linesFromItems(items) {
  const parts = [];
  for (const it of items) {
    if (!('str' in it)) continue;
    const [a, b, , d, e, f] = it.transform;
    const rotated = Math.abs(b) > 0.01 * Math.abs(a) && Math.abs(a) > 0 ? true : Math.abs(b) > 0.5;
    const size = Math.hypot(a, b) || Math.abs(d) || it.height || 10;
    parts.push({ str: it.str, x: e, y: f, w: it.width, size, rotated, eol: it.hasEOL });
  }
  // group by baseline
  parts.sort((p, q) => q.y - p.y || p.x - q.x);
  const lines = [];
  for (const p of parts) {
    if (p.rotated) continue; // rotated text = watermark/stamp in virtually all novels
    const ln = lines.find((l) => Math.abs(l.y - p.y) < Math.max(2, p.size * 0.45) && p.x <= l.x1 + p.size * 1.6 && p.x + p.w >= l.x0 - p.size * 1.6);
    if (ln && p.str.trim()) {
      ln.items.push(p); ln.x0 = Math.min(ln.x0, p.x); ln.x1 = Math.max(ln.x1, p.x + p.w); ln.size = Math.max(ln.size, p.size);
    } else if (p.str.trim()) {
      lines.push({ y: p.y, x0: p.x, x1: p.x + p.w, size: p.size, items: [p] });
    }
  }
  for (const l of lines) {
    l.items.sort((p, q) => p.x - q.x);
    let s = '';
    let lastEnd = null;
    for (const it of l.items) {
      if (lastEnd != null && it.x - lastEnd > it.size * 0.18 && !s.endsWith(' ') && !it.str.startsWith(' ') && !(isCjk(s.slice(-1)) && isCjk(it.str[0]))) s += ' ';
      s += it.str; lastEnd = it.x + it.w;
    }
    l.text = cleanText(s).replace(/\s+/g, ' ').trim();
  }
  return lines.filter((l) => l.text).sort((p, q) => q.y - p.y);
}

// running headers/footers repeat at the same vertical position on many pages
const edgeKey = (l) => `${norm(l.text)}@${Math.round(l.y / 6)}`;
const norm = (s) => s.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();

/** Reading order for 2-column layouts: full-width lines split the page into bands; in each band, left column then right. */
function readingOrder(lines, pageWidth) {
  const mid = pageWidth / 2;
  const isLeft = (l) => l.x1 < mid + pageWidth * 0.03;
  const isRight = (l) => l.x0 > mid - pageWidth * 0.03;
  const colLines = lines.filter((l) => isLeft(l) || isRight(l));
  const rightCount = lines.filter((l) => isRight(l) && !isLeft(l)).length;
  const leftCount = lines.filter((l) => isLeft(l) && !isRight(l)).length;
  const twoCol = lines.length > 8 && rightCount > lines.length * 0.25 && leftCount > lines.length * 0.25 && colLines.length > lines.length * 0.7;
  if (!twoCol) return { lines, twoCol: false };
  const out = []; let band = [];
  const flushBand = () => {
    out.push(...band.filter((l) => isLeft(l) && !isRight(l)), ...band.filter((l) => isRight(l) && !isLeft(l)));
    band = [];
  };
  for (const l of lines) {
    if (!isLeft(l) && !isRight(l)) { flushBand(); out.push(l); } else band.push(l);
  }
  flushBand();
  return { lines: out, twoCol: true };
}

/**
 * Parse a PDF page by page. Calls sink.chapter(title), sink.block(type, src, meta), sink.image(pngBuffer, meta),
 * sink.progress(done,total), sink.warn(msg). Returns a report.
 */
export async function parsePdf(file, sink, { sourceLang = 'auto', ocr = true } = {}) {
  const size = file.size;
  if (size === 0) throw new Error('File PDF rỗng (0 byte).');
  const init = new Uint8Array(await file.slice(0, Math.min(size, 65536)).arrayBuffer());
  if (!new TextDecoder('latin1').decode(init.subarray(0, 1024)).includes('%PDF')) throw new Error('File không phải PDF hợp lệ (thiếu chữ ký %PDF).');
  const report = { pages: 0, ocrPages: [], failedPages: [], twoColumnPages: 0, removedRepeating: 0, images: 0 };
  let doc;
  try {
    const transport = new BlobRangeTransport(file, init);
    doc = await pdfjs.getDocument({
      range: transport, length: size, disableAutoFetch: true, disableStream: true,
      standardFontDataUrl: env.vendor('pdfjs/standard_fonts/'), cMapUrl: env.vendor('pdfjs/cmaps/'), cMapPacked: true,
      useSystemFonts: false, isEvalSupported: false, verbosity: 0, disableFontFace: true,
      CanvasFactory: OffscreenCanvasFactory, CMapReaderFactory: WorkerCMapReaderFactory, StandardFontDataFactory: WorkerStandardFontDataFactory, stopAtErrors: false, isOffscreenCanvasSupported: true,
    }).promise;
  } catch (e) {
    if (e?.name === 'PasswordException') throw new Error('PDF được bảo vệ bằng mật khẩu — hãy gỡ mật khẩu rồi nhập lại.');
    const err = new Error(`Không mở được PDF (file hỏng hoặc không đúng định dạng): ${e?.message || e}`); err.detail = e?.stack; throw err;
  }
  const total = doc.numPages;
  report.pages = total;
  try {
    const md = await doc.getMetadata();
    report.title = md?.info?.Title?.trim() || null;
    report.author = md?.info?.Author?.trim() || null;
  } catch { /* metadata is optional */ }
  try {
    // ---- pass 1 (text only, cheap): font statistics + repeating header/footer lines ----
    const sizeHist = new Map();
    const edgeCount = new Map();
    for (let p = 1; p <= total; p++) {
      try {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        const lines = linesFromItems(tc.items);
        for (const l of lines) { const k = Math.round(l.size * 2) / 2; sizeHist.set(k, (sizeHist.get(k) || 0) + l.text.length); }
        const edges = [...lines.slice(0, 2), ...lines.slice(-2)];
        for (const l of new Set(edges)) {
          if (l.size > lines.reduce((m, x) => Math.min(m, x.size), 99) * 1.3 && looksLikeChapter(l.text)) continue; // big chapter titles are not running headers
          const k = edgeKey(l); if (l.text.length < 60) edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
        }
        page.cleanup();
      } catch { /* reported in pass 2 */ }
      if (p % 25 === 0) sink.progress?.(Math.round(p / 2), total, 'Đang phân tích bố cục');
    }
    let bodySize = 10; let best = 0;
    for (const [k, v] of sizeHist) if (v > best) { best = v; bodySize = k; }
    const repeating = new Set();
    if (total >= 4) for (const [k, c] of edgeCount) if (c >= Math.max(4, total * 0.3)) repeating.add(k);

    // ---- pass 2: build blocks ----
    let ocrEngine = null;
    let para = []; let paraMeta = null; let lastLine = null;
    const flush = () => {
      if (!para.length) return;
      const txt = joinLines(para.map((l) => l.text));
      for (const piece of splitLongParagraph(txt)) sink.block('p', piece, paraMeta);
      para = []; paraMeta = null;
    };
    for (let p = 1; p <= total; p++) {
      sink.progress?.(Math.round(total / 2 + p / 2), total, `Trang ${p}/${total}`);
      let page;
      try {
        page = await doc.getPage(p);
        const viewport = page.getViewport({ scale: 1 });
        const tc = await page.getTextContent();
        let lines = linesFromItems(tc.items);
        const textChars = lines.reduce((s, l) => s + l.text.length, 0);
        let images = [];
        try { images = await pageImages(page, viewport); } catch (e) { sink.warn?.(`Trang ${p}: không trích được ảnh (${e.message})`); }

        // Scanned page (no text layer) or text layer that decodes to garbage (broken font map) → OCR
        const garbled = textChars >= 15 && garbageScore(lines.map((l) => l.text).join(' ')) > 0.22;
        if (garbled) sink.warn?.(`Trang ${p}: lớp chữ của PDF bị lỗi mã — đọc lại bằng OCR.`);
        if (textChars < 15 || garbled) {
          const fullPageScan = images.some(({ bbox }) => (bbox.x1 - bbox.x0) * (bbox.y1 - bbox.y0) > viewport.width * viewport.height * 0.5);
          if (ocr && (garbled || fullPageScan || images.length === 0)) {
            ocrEngine ??= new OcrEngine(sourceLang);
            const scale = 2.2;
            const vp = page.getViewport({ scale });
            const factory = new OffscreenCanvasFactory();
            const cc = factory.create(Math.ceil(vp.width), Math.ceil(vp.height));
            cc.context.fillStyle = '#fff'; cc.context.fillRect(0, 0, vp.width, vp.height);
            await page.render({ canvasContext: cc.context, viewport: vp }).promise;
            const png = await cc.canvas.convertToBlob({ type: 'image/png' });
            factory.destroy(cc);
            const { text, confidence } = await ocrEngine.recognize(png);
            report.ocrPages.push(p);
            if (text.trim()) {
              flush();
              const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.split('\n').filter((x) => x.trim()));
              for (const bl of blocks) {
                if (!bl.length) continue;
                if (bl.length === 1 && looksLikeChapter(bl[0])) { sink.chapter(bl[0].trim(), { page: p }); continue; }
                const t = joinLines(bl);
                if (/^\s*\d{1,4}\s*$/.test(t)) continue;
                for (const piece of splitLongParagraph(t)) sink.block('p', piece, { page: p, ocr: true, confidence: Math.round(confidence) });
              }
              if (confidence < 50) sink.warn?.(`Trang ${p}: OCR độ tin cậy thấp (${Math.round(confidence)}%) — nên kiểm tra lại.`);
            } else {
              report.failedPages.push(p);
              sink.warn?.(`Trang ${p}: không nhận dạng được chữ (OCR rỗng).`);
            }
            // keep genuine illustrations that are not the scan itself
            images = images.filter(({ bbox }) => (bbox.x1 - bbox.x0) * (bbox.y1 - bbox.y0) < viewport.width * viewport.height * 0.5);
            lines = [];
          }
        }

        // drop header/footer/page numbers/watermark-like repeating lines
        const before = lines.length;
        lines = lines.filter((l, i) => {
          const atEdge = i < 2 || i >= lines.length - 2;
          if (atEdge && repeating.has(edgeKey(l)) && l.size <= bodySize * 1.15) return false;
          if (atEdge && /^[\s\-–—]*(page\s*)?\d{1,4}([\s/]+(of\s+)?\d{1,4})?[\s\-–—]*$/i.test(l.text)) return false;
          return true;
        });
        report.removedRepeating += before - lines.length;

        const ro = readingOrder(lines, viewport.width);
        if (ro.twoCol) report.twoColumnPages++;
        lines = ro.lines;

        // place images by vertical position: an image goes before the first line that is below its top edge
        const imgs = images.map((x) => ({ ...x, placed: false })).sort((a, b) => b.bbox.y1 - a.bbox.y1);
        const emitImagesAbove = async (y) => {
          for (const im of imgs) {
            if (!im.placed && im.bbox.y0 >= y - 2) {
              im.placed = true;
              const png = await imageToPng(im.img).catch(() => null);
              if (png) { flush(); sink.image(png, { page: p, width: im.img.width, height: im.img.height, bbox: im.bbox }); report.images++; }
            }
          }
        };

        const colWidth = ro.twoCol ? viewport.width / 2 : viewport.width;
        const gaps = [];
        for (let i = 1; i < lines.length; i++) { const g = lines[i - 1].y - lines[i].y; if (g > 0 && g < bodySize * 4) gaps.push(g); }
        gaps.sort((a, b) => a - b);
        const lineGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : bodySize * 1.3;
        const minX = lines.length ? Math.min(...lines.map((l) => l.x0)) : 0;

        for (const l of lines) {
          await emitImagesAbove(l.y);
          const isHeading = (l.size >= bodySize * 1.25 && l.text.length < 120) || (looksLikeChapter(l.text) && l.text.length < 90);
          if (isHeading) {
            flush();
            if (looksLikeChapter(l.text) || l.size >= bodySize * 1.6) {
              // merge a multi-line big title ("Chapter 3" + "The Storm")
              if (lastLine?.heading && lastLine.page === p && lastLine.chapter && lastLine.y - l.y < l.size * 2.2) sink.appendChapterTitle?.(l.text);
              else sink.chapter(l.text, { page: p });
              lastLine = { ...l, page: p, heading: true, chapter: true };
            } else {
              sink.block('h', l.text, { page: p });
              lastLine = { ...l, page: p, heading: true };
            }
            continue;
          }
          let newPara = false;
          if (!para.length) newPara = false;
          else {
            const prev = para[para.length - 1];
            const gap = prev.page === p ? prev.y - l.y : lineGap; // across pages: continue paragraph unless sentence ended
            const indent = l.x0 - (ro.twoCol ? (l.x0 > viewport.width / 2 ? viewport.width / 2 : minX) : minX);
            const prevShort = (prev.x1 - prev.x0) < colWidth * 0.62;
            const prevEnds = /[.!?。！？…"”’」』)]$/.test(prev.text);
            if (prev.page === p && gap > lineGap * 1.45) newPara = true;
            else if (indent > bodySize * 0.9 && indent < colWidth * 0.3 && prevEnds) newPara = true;
            else if (prevShort && prevEnds) newPara = true;
            else if (/^["“「『—–-]/.test(l.text) && prevEnds) newPara = true;
            else if (Math.abs(l.size - prev.size) > bodySize * 0.2) newPara = true;
          }
          if (newPara) flush();
          if (!para.length) paraMeta = { page: p };
          para.push({ ...l, page: p });
          lastLine = { ...l, page: p };
        }
        await emitImagesAbove(-Infinity);
        page.cleanup();
      } catch (e) {
        report.failedPages.push(p);
        sink.warn?.(`Trang ${p}: không đọc được (${e?.message || e}) — đã bỏ qua trang này, phần còn lại vẫn được nhập.`);
        try { page?.cleanup(); } catch { /* ignore */ }
      }
    }
    flush();
    if (ocrEngine) await ocrEngine.terminate();
  } finally {
    await doc.destroy().catch(() => {});
  }
  return report;
}
