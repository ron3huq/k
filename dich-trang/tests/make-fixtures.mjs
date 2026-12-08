// Generates the PDF test corpus required by the spec (text, images, 2 columns, scanned, 500+ pages, empty, corrupt).
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { createCanvas } from '@napi-rs/canvas';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures');
fs.mkdirSync(OUT, { recursive: true });

const LOREM = [
  'The rain had not stopped for three days when Elena finally opened the letter. Her hands were trembling, and she told herself it was the cold.',
  '"You should have burned it," Marcus said from the doorway. He had not taken off his coat, and water dripped from its hem onto the old wooden floor.',
  '"I know," she answered. "But I didn\'t."',
  'Outside, the harbour lights flickered like the last embers of a fire that refused to die. Somewhere below, a ship\'s horn sounded twice, long and mournful.',
  'There were exactly seventeen steps between the kitchen and the attic, and she had counted every one of them on the night her father disappeared, in the winter of 1987.',
];

function picture(w, h, label) {
  const c = createCanvas(w, h); const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#2f4858'); grd.addColorStop(1, '#c8a46e');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.font = '28px sans-serif'; g.fillText(label, 20, h / 2);
  return c.toBuffer('image/png');
}

function textPdf(file, { chapters = 3, parasPerChapter = 12, withImages = false, header = true } = {}) {
  const doc = new PDFDocument({ size: 'A5', margin: 50, bufferPages: true });
  doc.pipe(fs.createWriteStream(file));
  doc.info.Title = 'The Lighthouse Letters';
  doc.info.Author = 'Test Author';
  for (let c = 1; c <= chapters; c++) {
    if (c > 1) doc.addPage();
    doc.font('Helvetica-Bold').fontSize(20).text(`Chapter ${c}`, { align: 'center' });
    doc.moveDown();
    for (let p = 0; p < parasPerChapter; p++) {
      doc.font('Helvetica').fontSize(10.5).text(`${LOREM[p % LOREM.length]} (c${c}p${p + 1})`, { indent: 18, align: 'justify' });
      doc.moveDown(0.6);
      if (withImages && p === 5) { doc.image(picture(400, 240, `Illustration ${c}`), { fit: [300, 180], align: 'center' }); doc.moveDown(0.6); }
    }
  }
  if (header) {
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(8).text('THE LIGHTHOUSE LETTERS', 50, 20, { lineBreak: false });
      doc.text(String(i + 1), doc.page.width / 2, doc.page.height - 35, { lineBreak: false });
    }
  }
  doc.end();
}

function twoColumn(file) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  doc.pipe(fs.createWriteStream(file));
  doc.font('Helvetica-Bold').fontSize(22).text('Chapter 1: Two Columns', { align: 'center' });
  doc.moveDown();
  const top = doc.y; const colW = (doc.page.width - 80 - 20) / 2;
  let left = ''; let right = '';
  for (let i = 0; i < 6; i++) left += `LEFT-${i + 1}. ${LOREM[i % 5]}\n\n`;
  for (let i = 0; i < 6; i++) right += `RIGHT-${i + 1}. ${LOREM[(i + 2) % 5]}\n\n`;
  doc.font('Helvetica').fontSize(10).text(left, 40, top, { width: colW });
  doc.text(right, 40 + colW + 20, top, { width: colW });
  doc.end();
}

function scanned(file) {
  const doc = new PDFDocument({ size: 'A5', margin: 0 });
  doc.pipe(fs.createWriteStream(file));
  for (let pg = 0; pg < 2; pg++) {
    if (pg) doc.addPage();
    const W = 1240, H = 1748; const c = createCanvas(W, H); const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#111';
    g.font = 'bold 56px serif'; g.fillText(`Chapter ${pg + 1}`, 120, 200);
    g.font = '36px serif';
    const words = (LOREM[0] + ' ' + LOREM[3]).split(' ');
    let line = ''; let y = 320;
    for (const w of words) { if (g.measureText(line + w).width > W - 240) { g.fillText(line, 120, y); y += 58; line = ''; } line += w + ' '; }
    g.fillText(line, 120, y);
    doc.image(c.toBuffer('image/png'), 0, 0, { width: doc.page.width, height: doc.page.height });
  }
  doc.end();
}

function huge(file, pages = 520) {
  const doc = new PDFDocument({ size: 'A6', margin: 30, autoFirstPage: false });
  doc.pipe(fs.createWriteStream(file));
  for (let i = 0; i < pages; i++) {
    doc.addPage();
    if (i % 40 === 0) doc.font('Helvetica-Bold').fontSize(16).text(`Chapter ${i / 40 + 1}`);
    doc.font('Helvetica').fontSize(9).text(`${LOREM[i % 5]} [page ${i + 1}]`);
  }
  doc.end();
}

textPdf(path.join(OUT, 'text.pdf'));
textPdf(path.join(OUT, 'images.pdf'), { withImages: true });
twoColumn(path.join(OUT, 'two-column.pdf'));
scanned(path.join(OUT, 'scanned.pdf'));
huge(path.join(OUT, 'huge-520p.pdf'));
fs.writeFileSync(path.join(OUT, 'empty.pdf'), '');
fs.writeFileSync(path.join(OUT, 'corrupt.pdf'), '%PDF-1.4\n1 0 obj << /Type /Catalog >>\n garbage garbage \n%%EOF');
fs.writeFileSync(path.join(OUT, 'sample.txt'), `Chapter 1\n\n${LOREM.join('\n\n')}\n\nChapter 2\n\n${LOREM.slice(0, 3).join('\n\n')}\n`);
console.log('fixtures in', OUT);
