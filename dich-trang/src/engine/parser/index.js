import { getDb, mediaDir, sourcesDir } from '../db/index.js';
import { writeFile, readFile, hashBytes, extOf, baseName } from '../storage.js';
import { emit } from '../events.js';
import { parsePdf } from './pdf.js';
import { parseEpub } from './epub.js';
import { parseDocx } from './docx.js';
import { parseText } from './text.js';
import { guessLang } from './structure.js';
import { wordCount } from '../translator/util.js';
import { cleanText } from './cleantext.js';
import { enqueueBook } from '../translator/queue.js';

const COLORS = ['#7c5c3b', '#3f5e5a', '#6b4e71', '#8a5a44', '#2f4858', '#5b6b3a', '#7a3b3b', '#4b5d7a', '#8c6d3f', '#3d4f6b'];
export function colorFor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return COLORS[h % COLORS.length]; }

export function formatOf(name) {
  const ext = extOf(name);
  if (['pdf', 'epub', 'docx', 'txt', 'md', 'markdown', 'text'].includes(ext)) return ext === 'markdown' ? 'md' : ext === 'text' ? 'txt' : ext;
  return null;
}

/** DB sink used by every parser: writes incrementally (one transaction per ~200 blocks). */
function makeSink(bookId) {
  const db = getDb();
  const state = { chapterId: null, chapterIdx: 0, blockIdx: 0, words: 0, pending: [], warnings: [], images: 0, coverSet: false, writes: [] };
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
      if (type === 'p' || type === 'h') src = cleanText(src).replace(/[ \t]{2,}/g, ' ').trim();
      if (type !== 'sep' && !String(src).trim()) return;
      state.words += wordCount(src);
      state.pending.push([state.chapterId, bookId, state.blockIdx++, type, src, meta ? JSON.stringify(meta) : null]);
      if (state.pending.length >= 200) flush();
    },
    image(buf, meta = {}) {
      if (!state.chapterId) sink.chapter('Mở đầu');
      const ext = (meta.ext || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '') || 'png';
      const rel = `${bookId}/${hashBytes(buf)}.${ext}`;
      state.writes.push(writeFile(`${mediaDir()}/${rel}`, buf));
      state.images++;
      sink.block('img', rel, meta);
      if (!state.coverSet && state.images === 1) { db.prepare('UPDATE books SET cover_image=COALESCE(cover_image, ?) WHERE id=?').run(rel, bookId); }
    },
    cover(buf, ext) {
      const rel = `${bookId}/cover.${ext.replace('jpeg', 'jpg')}`;
      state.writes.push(writeFile(`${mediaDir()}/${rel}`, buf));
      db.prepare('UPDATE books SET cover_image=? WHERE id=?').run(rel, bookId);
      state.coverSet = true;
    },
    progress(done, total, label) { emit('import', { bookId, done, total, label }); },
    warn(msg) { state.warnings.push(msg); emit('import', { bookId, warn: msg }); },
    async finish() { closeChapter(); await Promise.all(state.writes); state.writes = []; },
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
export async function createBook({ title, author, file, text, preset = 'western', targets = ['vi'], sourceLang = 'auto', customPrompt = '', strict = false, autoTranslate = true, collection = null, asWork = null }) {
  const db = getDb();
  const originalName = file?.name || '';
  const format = text != null ? 'paste' : formatOf(originalName);
  if (!format) throw new Error('Định dạng chưa hỗ trợ. Hãy dùng PDF, EPUB, DOCX, TXT hoặc MD.');
  let stored = null; let checksum = null;
  if (file) {
    const head = new Uint8Array(await file.slice(0, 1 << 20).arrayBuffer());
    checksum = hashBytes(head) + (file.size || 0).toString(16);
    stored = `${sourcesDir()}/${checksum}.${extOf(originalName) || 'bin'}`;
    await writeFile(stored, file);
  } else if (text != null) {
    checksum = hashBytes(new TextEncoder().encode(text));
    stored = `${sourcesDir()}/${checksum}.txt`;
    await writeFile(stored, new Blob([text], { type: 'text/plain' }));
  }
  const name = title?.trim() || (originalName ? baseName(originalName) : (text || '').trim().split('\n')[0].slice(0, 60)) || 'Tác phẩm chưa đặt tên';
  const id = db.prepare(`INSERT INTO books(title, author, source_format, source_file, preset, custom_prompt, targets, source_lang, strict_mode, cover_color, status, source_checksum, collection)
    VALUES(?,?,?,?,?,?,?,?,?,?,'importing',?,?)`).run(name, author || null, format, stored, preset, customPrompt || '', JSON.stringify(targets), sourceLang, strict ? 1 : 0, colorFor(name), checksum, collection).lastInsertRowid;
  if (asWork) {
    const w = asWork;
    db.prepare(`UPDATE books SET kind='original', title_vi=?, origin=?, translator=?, source_note=?, alt_title=?, artist=?, status_label=?, summary=?, tags=?, merge_into=?, merge_volume=? WHERE id=?`)
      .run(name, w.origin || 'translated', w.translator || null, w.source_note || null, w.alt_title || null, w.artist || null, w.status_label || null, w.summary || null,
        w.tags ? JSON.stringify(w.tags) : null, w.merge_into || null, w.merge_volume || null, id);
  }
  runImport(id, { autoTranslate }).catch(() => {});
  return id;
}

/** Light-novel style "Tập" (volumes): a short chapter titled Volume/Tập/Quyển/第…卷 starts a new volume. */
const VOLUME_RE = /^\s*(volume|vol\.?|tập|tap|quyển|quyen|book|cuốn)\s*[\dIVXLC一二三四五六七八九十]+|^\s*第\s*[\d一二三四五六七八九十百]+\s*[卷部]|^\s*제\s*\d+\s*권/i;
export function assignVolumes(bookId) {
  const db = getDb();
  const chs = db.prepare('SELECT id, title, word_count FROM chapters WHERE book_id=? ORDER BY idx').all(bookId);
  let vol = null; let any = false;
  const set = db.prepare('UPDATE chapters SET volume=? WHERE id=?');
  db.transaction(() => {
    for (const c of chs) {
      const m = (c.title || '').match(VOLUME_RE);
      if (m && (c.word_count || 0) < 1500) { vol = c.title.trim().slice(0, 120); any = true; }
      else if (m && /^\s*(volume|tập|quyển)/i.test(c.title)) { vol = m[0].trim(); any = true; }
      set.run(vol, c.id);
    }
  })();
  return any;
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
    const f = book.source_file ? await readFile(book.source_file) : null;
    if (!f) throw new Error('Không tìm thấy file nguồn.');
    let lang = book.source_lang;
    switch (book.source_format) {
      case 'pdf': report = await parsePdf(f, sink, { sourceLang: lang }); break;
      case 'epub': report = await parseEpub(f, sink); break;
      case 'docx': report = await parseDocx(f, sink); break;
      default: report = await parseText(f, sink); break;
    }
    await sink.finish();
    cleanupEmpty(bookId);
    autoSplitChapters(bookId);
    assignVolumes(bookId);
    const nBlocks = db.prepare("SELECT COUNT(*) c FROM blocks WHERE book_id=? AND type IN ('p','h')").get(bookId).c;
    if (!nBlocks) throw new Error(report.pages ? `Không trích xuất được chữ nào từ ${report.pages} trang (PDF có thể chỉ chứa ảnh không nhận dạng được).` : 'Không tìm thấy nội dung văn bản.');
    if (lang === 'auto') {
      const sample = db.prepare("SELECT src FROM blocks WHERE book_id=? AND type='p' LIMIT 40").all(bookId).map((r) => r.src).join('\n');
      lang = guessLang(sample);
    }
    const t = report.title && report.title.length > 2 && !/^(untitled|microsoft word)/i.test(report.title) && book.source_format !== 'paste' ? report.title : null;
    db.prepare("UPDATE books SET status='ready', source_lang=?, title=COALESCE(?, title), author=COALESCE(author, ?), import_report=?, updated_at=datetime('now') WHERE id=?")
      .run(lang, t, report.author || null, JSON.stringify({ ...report, warnings: sink.state.warnings.slice(0, 200), blocks: nBlocks }), bookId);
    const fresh = db.prepare('SELECT kind, merge_into, merge_volume FROM books WHERE id=?').get(bookId);
    if (fresh.kind === 'original') {
      // a ready-made translation / own manuscript: the imported text IS the final Vietnamese text
      db.prepare("UPDATE blocks SET vi=src WHERE book_id=? AND type IN ('p','h')").run(bookId);
      db.prepare('UPDATE chapters SET title_vi=title WHERE book_id=?').run(bookId);
      db.prepare("UPDATE books SET status='done', title_vi=COALESCE(title_vi, title) WHERE id=?").run(bookId);
      if (fresh.merge_into) { mergeInto(bookId, fresh.merge_into, fresh.merge_volume); emit('library', {}); return; }
    }
    emit('import', { bookId, done: 1, total: 1, finished: true });
    if (autoTranslate && fresh.kind !== 'original') {
      try { enqueueBook(bookId); } catch { /* the queue retries later */ }
    }
  } catch (e) {
    await sink.finish().catch(() => {});
    db.prepare("UPDATE books SET status='error', import_report=?, updated_at=datetime('now') WHERE id=?")
      .run(JSON.stringify({ error: e.message, detail: String(e.detail || e.stack || '').slice(0, 1500), warnings: sink.state.warnings.slice(0, 200) }), bookId);
    emit('import', { bookId, error: e.message });
  } finally {
    importing.delete(bookId);
  }
}

/** Move every chapter of a freshly imported temp book to the end of another book, then drop the temp book. */
function mergeInto(fromId, toId, volume) {
  const db = getDb();
  const max = db.prepare('SELECT COALESCE(MAX(idx),0) m FROM chapters WHERE book_id=?').get(toId).m;
  db.transaction(() => {
    db.prepare('UPDATE chapters SET book_id=?, idx=idx+?, volume=COALESCE(?, volume) WHERE book_id=?').run(toId, max, volume || null, fromId);
    db.prepare('UPDATE blocks SET book_id=? WHERE book_id=?').run(toId, fromId);
    db.prepare("UPDATE books SET updated_at=datetime('now') WHERE id=?").run(toId);
    db.prepare('DELETE FROM books WHERE id=?').run(fromId);
  })();
}

/** Imports interrupted by a crash are restarted on launch. */
export function resumeImports() {
  for (const b of getDb().prepare("SELECT id FROM books WHERE status='importing'").all()) runImport(b.id).catch(() => {});
}
