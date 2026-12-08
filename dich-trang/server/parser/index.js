import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getDb, mediaDir, sourcesDir } from '../db/index.js';
import { emit } from '../events.js';
import { parsePdf } from './pdf.js';
import { parseEpub } from './epub.js';
import { parseDocx } from './docx.js';
import { parseText } from './text.js';
import { guessLang } from './structure.js';
import { wordCount } from '../translator/util.js';
import { enqueueBook } from '../translator/queue.js';

const COLORS = ['#7c5c3b', '#3f5e5a', '#6b4e71', '#8a5a44', '#2f4858', '#5b6b3a', '#7a3b3b', '#4b5d7a', '#8c6d3f', '#3d4f6b'];
export function colorFor(s) { const h = crypto.createHash('md5').update(s).digest(); return COLORS[h[0] % COLORS.length]; }

export function formatOf(name) {
  const ext = path.extname(name).toLowerCase().slice(1);
  if (['pdf', 'epub', 'docx', 'txt', 'md', 'markdown', 'text'].includes(ext)) return ext === 'markdown' ? 'md' : ext === 'text' ? 'txt' : ext;
  return null;
}

/** DB sink used by every parser: writes incrementally (one transaction per ~200 blocks). */
function makeSink(bookId) {
  const db = getDb();
  const state = { chapterId: null, chapterIdx: 0, blockIdx: 0, words: 0, pending: [], warnings: [], images: 0, coverSet: false };
  const insChapter = db.prepare('INSERT INTO chapters(book_id, idx, title) VALUES(?,?,?)');
  const insBlock = db.prepare('INSERT INTO blocks(chapter_id, book_id, idx, type, src, meta) VALUES(?,?,?,?,?,?)');
  const updWords = db.prepare('UPDATE chapters SET word_count=? WHERE id=?');
  const flush = () => {
    if (!state.pending.length) return;
    const rows = state.pending; state.pending = [];
    db.transaction(() => { for (const r of rows) insBlock.run(...r); })();
  };
  const closeChapter = () => { if (state.chapterId) { flush(); updWords.run(state.words, state.chapterId); } };
  const sink = {
    chapter(title, meta) {
      closeChapter();
      state.chapterIdx++;
      state.chapterId = insChapter.run(bookId, state.chapterIdx, String(title).slice(0, 300)).lastInsertRowid;
      state.blockIdx = 0; state.words = 0;
      void meta;
    },
    appendChapterTitle(extra) {
      if (state.chapterId) db.prepare("UPDATE chapters SET title = title || ': ' || ? WHERE id=?").run(String(extra).slice(0, 200), state.chapterId);
    },
    block(type, src, meta) {
      if (!state.chapterId) sink.chapter('Mở đầu');
      if (type !== 'sep' && !String(src).trim()) return;
      state.words += wordCount(src);
      state.pending.push([state.chapterId, bookId, state.blockIdx++, type, src, meta ? JSON.stringify(meta) : null]);
      if (state.pending.length >= 200) flush();
    },
    image(buf, meta = {}) {
      if (!state.chapterId) sink.chapter('Mở đầu');
      const ext = (meta.ext || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '') || 'png';
      const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
      const rel = `${bookId}/${hash}.${ext}`;
      const abs = path.join(mediaDir(), rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      if (!fs.existsSync(abs)) fs.writeFileSync(abs, buf);
      state.images++;
      sink.block('img', rel, meta);
      if (!state.coverSet && state.images === 1) { db.prepare('UPDATE books SET cover_image=COALESCE(cover_image, ?) WHERE id=?').run(rel, bookId); }
    },
    cover(buf, ext) {
      const rel = `${bookId}/cover.${ext.replace('jpeg', 'jpg')}`;
      const abs = path.join(mediaDir(), rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, buf);
      db.prepare('UPDATE books SET cover_image=? WHERE id=?').run(rel, bookId);
      state.coverSet = true;
    },
    progress(done, total, label) { emit('import', { bookId, done, total, label }); },
    warn(msg) { state.warnings.push(msg); emit('import', { bookId, warn: msg }); },
    finish() { closeChapter(); },
    state,
  };
  return sink;
}

/** When a source has no detectable chapters, split it into readable parts (~4000 words) at paragraph boundaries. */
function autoSplitChapters(bookId) {
  const db = getDb();
  const chapters = db.prepare('SELECT * FROM chapters WHERE book_id=? ORDER BY idx').all(bookId);
  if (chapters.length !== 1 || chapters[0].word_count < 7000) return;
  const ch = chapters[0];
  const blocks = db.prepare('SELECT id, src, type FROM blocks WHERE chapter_id=? ORDER BY idx').all(ch.id);
  let part = 1; let words = 0; let cur = ch.id; let idx = 0;
  db.transaction(() => {
    db.prepare('UPDATE chapters SET title=? WHERE id=?').run(ch.title === 'Mở đầu' ? 'Phần 1' : ch.title, ch.id);
    for (const b of blocks) {
      if (words > 4000 && b.type === 'p') {
        part++;
        db.prepare('UPDATE chapters SET word_count=? WHERE id=?').run(words, cur);
        cur = db.prepare('INSERT INTO chapters(book_id, idx, title) VALUES(?,?,?)').run(bookId, part, `Phần ${part}`).lastInsertRowid;
        words = 0; idx = 0;
      }
      db.prepare('UPDATE blocks SET chapter_id=?, idx=? WHERE id=?').run(cur, idx++, b.id);
      words += wordCount(b.src);
    }
    db.prepare('UPDATE chapters SET word_count=? WHERE id=?').run(words, cur);
  })();
}

function cleanupEmpty(bookId) {
  const db = getDb();
  db.prepare('DELETE FROM chapters WHERE book_id=? AND id NOT IN (SELECT DISTINCT chapter_id FROM blocks WHERE book_id=?)').run(bookId, bookId);
  const rows = db.prepare('SELECT id FROM chapters WHERE book_id=? ORDER BY idx').all(bookId);
  rows.forEach((r, i) => db.prepare('UPDATE chapters SET idx=? WHERE id=?').run(i + 1, r.id));
}

/**
 * Create a book from an uploaded file (already saved to disk) or pasted text and parse it in the background.
 * Returns the new book id immediately.
 */
export function createBook({ title, author, filePath, originalName, text, preset = 'western', targets = ['vi'], sourceLang = 'auto', customPrompt = '', strict = false, autoTranslate = true, collection = null }) {
  const db = getDb();
  const format = text != null ? 'paste' : formatOf(originalName || filePath);
  if (!format) throw new Error('Định dạng chưa hỗ trợ. Hãy dùng PDF, EPUB, DOCX, TXT hoặc MD.');
  let stored = null; let checksum = null;
  if (filePath) {
    const buf = fs.readFileSync(filePath);
    checksum = crypto.createHash('sha256').update(buf).digest('hex');
    stored = path.join(sourcesDir(), `${checksum.slice(0, 16)}${path.extname(originalName || filePath).toLowerCase()}`);
    if (!fs.existsSync(stored)) fs.copyFileSync(filePath, stored);
  } else if (text != null) {
    checksum = crypto.createHash('sha256').update(text).digest('hex');
    stored = path.join(sourcesDir(), `${checksum.slice(0, 16)}.txt`);
    fs.writeFileSync(stored, text);
  }
  const name = title?.trim() || (originalName ? path.basename(originalName, path.extname(originalName)) : (text || '').trim().split('\n')[0].slice(0, 60)) || 'Tác phẩm chưa đặt tên';
  const id = db.prepare(`INSERT INTO books(title, author, source_format, source_file, preset, custom_prompt, targets, source_lang, strict_mode, cover_color, status, source_checksum, collection)
    VALUES(?,?,?,?,?,?,?,?,?,?,'importing',?,?)`).run(name, author || null, format, stored, preset, customPrompt || '', JSON.stringify(targets), sourceLang, strict ? 1 : 0, colorFor(name), checksum, collection).lastInsertRowid;
  runImport(id, { autoTranslate }).catch(() => {});
  return id;
}

const importing = new Set();
export async function runImport(bookId, { autoTranslate = true } = {}) {
  if (importing.has(bookId)) return;
  importing.add(bookId);
  const db = getDb();
  const book = db.prepare('SELECT * FROM books WHERE id=?').get(bookId);
  // idempotent: wipe partial results of an interrupted import
  db.prepare('DELETE FROM chapters WHERE book_id=?').run(bookId);
  const sink = makeSink(bookId);
  let report = {};
  try {
    const f = book.source_file;
    if (!f || !fs.existsSync(f)) throw new Error('Không tìm thấy file nguồn.');
    let lang = book.source_lang;
    switch (book.source_format) {
      case 'pdf': report = await parsePdf(f, sink, { sourceLang: lang }); break;
      case 'epub': report = await parseEpub(f, sink); break;
      case 'docx': report = await parseDocx(f, sink); break;
      default: report = await parseText(f, sink); break;
    }
    sink.finish();
    cleanupEmpty(bookId);
    autoSplitChapters(bookId);
    const nBlocks = db.prepare("SELECT COUNT(*) c FROM blocks WHERE book_id=? AND type IN ('p','h')").get(bookId).c;
    if (!nBlocks) throw new Error(report.pages ? `Không trích xuất được chữ nào từ ${report.pages} trang (PDF có thể chỉ chứa ảnh không nhận dạng được).` : 'Không tìm thấy nội dung văn bản.');
    if (lang === 'auto') {
      const sample = db.prepare("SELECT src FROM blocks WHERE book_id=? AND type='p' LIMIT 40").all(bookId).map((r) => r.src).join('\n');
      lang = guessLang(sample);
    }
    const t = report.title && report.title.length > 2 && !/^(untitled|microsoft word)/i.test(report.title) && book.source_format !== 'paste' ? report.title : null;
    db.prepare("UPDATE books SET status='ready', source_lang=?, title=COALESCE(?, title), author=COALESCE(author, ?), import_report=?, updated_at=datetime('now') WHERE id=?")
      .run(lang, t, report.author || null, JSON.stringify({ ...report, warnings: sink.state.warnings.slice(0, 200), blocks: nBlocks }), bookId);
    emit('import', { bookId, done: 1, total: 1, finished: true });
    if (autoTranslate) {
      try { enqueueBook(bookId); } catch (e) { console.error('enqueue failed', e); }
    }
  } catch (e) {
    db.prepare("UPDATE books SET status='error', import_report=?, updated_at=datetime('now') WHERE id=?")
      .run(JSON.stringify({ error: e.message, warnings: sink.state.warnings.slice(0, 200) }), bookId);
    emit('import', { bookId, error: e.message });
  } finally {
    importing.delete(bookId);
  }
}

/** Imports interrupted by a crash are restarted on launch. */
export function resumeImports() {
  for (const b of getDb().prepare("SELECT id FROM books WHERE status='importing'").all()) runImport(b.id).catch(() => {});
}
