import { Router, upload } from '../router.js';
import { getDb, mediaDir } from '../db/index.js';
import { writeFile, removePath, extOf } from '../storage.js';
import { createBook, runImport, colorFor, assignVolumes } from '../parser/index.js';
import { enqueueBook, bookProgress, pauseBook, resumeBook, cancelBook, enqueueRetranslate, verifyBook } from '../translator/queue.js';
import { snapshotChapter } from '../translator/glossary.js';
import { sanitizeInline, wordCount, stripTags, escapeHtml } from '../translator/util.js';
import { cleanText } from '../parser/cleantext.js';
import { createSampleBook } from './sample.js';
import { emit } from '../events.js';

export const books = Router();

const parseJ = (s, d) => { if (s && typeof s === 'object') return s; try { return s ? JSON.parse(s) : d; } catch { return d; } };
const PRESET_TAG = { lightnovel: 'Light Novel', xianxia: 'Tiên hiệp', urban: 'Đô thị', western: 'Phương Tây', vietnamese: 'Thuần Việt', literal: 'Văn học' };
/** Tags guessed from the AI book profile until the user sets their own. */
function autoTags(b) {
  const a = parseJ(b.analysis, null);
  const t = [];
  if (Array.isArray(a?.tags)) t.push(...a.tags);
  else if (a?.genre) t.push(...String(a.genre).split(/[,;/]| và /).map((x) => x.trim()).filter((x) => x && x.length < 28).slice(0, 4));
  if (!t.length && b.kind !== 'original') t.push(PRESET_TAG[b.preset] || 'Truyện dịch');
  if (b.kind === 'original') t.push(b.origin === 'translated' ? 'Truyện dịch' : 'Sáng tác');
  return [...new Set(t.map((x) => x[0].toUpperCase() + x.slice(1)))].slice(0, 6);
}

function bookSummary(b) {
  const db = getDb();
  const prog = db.prepare(`SELECT p.*, c.idx AS chapter_idx, COALESCE(c.title_vi, c.title) AS chapter_title FROM progress p
    LEFT JOIN chapters c ON c.id=p.chapter_id WHERE p.book_id=?`).get(b.id);
  const chapters = db.prepare('SELECT COUNT(*) c, COALESCE(SUM(word_count),0) w, COUNT(DISTINCT volume) v FROM chapters WHERE book_id=?').get(b.id);
  const latest = db.prepare(`SELECT c.id, c.idx, COALESCE(c.title_vi, c.title) AS title, MAX(x.updated_at) AS at FROM chapters c JOIN blocks x ON x.chapter_id=c.id
    WHERE c.book_id=? AND x.vi IS NOT NULL AND x.vi!='' GROUP BY c.id ORDER BY c.idx DESC LIMIT 1`).get(b.id);
  return {
    ...b,
    targets: parseJ(b.targets, ['vi']),
    analysis: parseJ(b.analysis, null),
    import_report: parseJ(b.import_report, null),
    tags: parseJ(b.tags, null) || autoTags(b),
    volumes: chapters.v,
    latest: latest || null,
    chapters: chapters.c,
    words: chapters.w,
    reading: prog || null,
    translation: bookProgress(b.id),
  };
}

books.get('/', (req, res) => {
  const rows = getDb().prepare("SELECT * FROM books WHERE merge_into IS NULL OR status='error' ORDER BY COALESCE(last_opened_at, created_at) DESC").all();
  res.json(rows.map(bookSummary));
});

books.post('/import', upload.single('file'), async (req, res) => {
  try {
    const b = req.body || {};
    const targets = parseJ(b.targets, null) || (b.targets ? String(b.targets).split(',') : ['vi']);
    const id = await createBook({
      title: b.title, author: b.author, preset: b.preset || 'western', targets,
      sourceLang: b.sourceLang || 'auto', customPrompt: b.customPrompt || '', strict: b.strict === 'true' || b.strict === true,
      autoTranslate: b.autoTranslate !== 'false' && b.autoTranslate !== false, collection: b.collection || null,
      asWork: parseJ(b.asWork, null),
      ...(req.file ? { file: req.file } : { text: b.text ?? '' }),
    });
    res.json({ id });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

/** A ready-made translated sample story to try the reader without any setup. */
books.post('/sample', (req, res) => res.json({ id: createSampleBook() }));

/** Writing Studio: a brand-new original work (no source file). */
books.post('/new', (req, res) => {
  const db = getDb();
  const b = req.body || {};
  const title = String(b.title || '').trim() || 'Truyện mới';
  const tags = Array.isArray(b.tags) ? b.tags.map((x) => String(x).trim()).filter(Boolean).slice(0, 12) : null;
  const id = db.prepare(`INSERT INTO books(title, title_vi, author, kind, source_format, status, cover_color, targets, analysis, origin, alt_title, artist, translator, source_note, status_label, summary, tags)
    VALUES(?,?,?, 'original', 'studio', 'done', ?, '["vi"]', ?, ?,?,?,?,?,?,?,?)`)
    .run(title, title, b.author || '', colorFor(title), JSON.stringify({ genre: b.genre || (tags || []).join(', '), synopsis: b.synopsis || b.summary || '' }),
      b.origin === 'translated' ? 'translated' : 'own', b.alt_title || null, b.artist || null, b.translator || null, b.source_note || null,
      b.status_label || 'Đang tiến hành', b.summary || b.synopsis || null, tags ? JSON.stringify(tags) : null).lastInsertRowid;
  let ch = null;
  if (b.firstChapter !== false) {
    ch = db.prepare("INSERT INTO chapters(book_id, idx, title, title_vi, volume) VALUES(?,1,'Chương 1','Chương 1',?)").run(id, b.volume || null).lastInsertRowid;
    db.prepare("INSERT INTO blocks(chapter_id, book_id, idx, type, src, vi) VALUES(?,?,0,'p','','')").run(ch, id);
  }
  emit('library', {});
  res.json({ id, chapterId: ch });
});

books.get('/:id', (req, res) => {
  const db = getDb();
  const b = db.prepare('SELECT * FROM books WHERE id=?').get(req.params.id);
  if (!b) return res.status(404).json({ error: 'Không tìm thấy' });
  const chapters = db.prepare(`SELECT c.id, c.idx, c.title, c.title_vi, c.title_en, c.word_count, c.volume, c.updated_at,
      (SELECT COUNT(*) FROM blocks x WHERE x.chapter_id=c.id AND x.type IN ('p','h') AND TRIM(x.src)!='') AS total,
      (SELECT COUNT(*) FROM blocks x WHERE x.chapter_id=c.id AND x.type IN ('p','h') AND TRIM(x.src)!='' AND x.vi IS NOT NULL AND x.vi!='') AS done_vi,
      (SELECT COUNT(*) FROM blocks x WHERE x.chapter_id=c.id AND x.type IN ('p','h') AND TRIM(x.src)!='' AND x.en IS NOT NULL AND x.en!='') AS done_en,
      (SELECT src FROM blocks x WHERE x.chapter_id=c.id AND x.type='img' ORDER BY idx LIMIT 1) AS thumb
    FROM chapters c WHERE c.book_id=? ORDER BY c.idx`).all(b.id);
  res.json({ ...bookSummary(b), chapterList: chapters, integrity: verifyBook(b.id) });
});

books.patch('/:id', (req, res) => {
  const db = getDb();
  const allowed = ['title', 'title_vi', 'title_en', 'author', 'preset', 'custom_prompt', 'strict_mode', 'collection', 'cover_color', 'source_lang', 'summary', 'favorite', 'rating', 'artist', 'status_label', 'origin', 'translator', 'source_note', 'alt_title'];
  const sets = []; const vals = [];
  for (const k of allowed) if (k in req.body) { sets.push(`${k}=?`); vals.push(typeof req.body[k] === 'boolean' ? Number(req.body[k]) : req.body[k]); }
  if ('targets' in req.body) { sets.push('targets=?'); vals.push(JSON.stringify(req.body.targets)); }
  if ('tags' in req.body) { sets.push('tags=?'); vals.push(JSON.stringify((req.body.tags || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 12))); }
  if (sets.length) db.prepare(`UPDATE books SET ${sets.join(',')}, updated_at=datetime('now') WHERE id=?`).run(...vals, req.params.id);
  res.json(bookSummary(db.prepare('SELECT * FROM books WHERE id=?').get(req.params.id)));
});

books.post('/:id/cover', upload.single('file'), async (req, res) => {
  const db = getDb();
  if (!req.file) return res.status(400).json({ error: 'Thiếu ảnh' });
  const ext = extOf(req.file.name) || 'png';
  const rel = `${req.params.id}/cover-${Date.now()}.${ext}`;
  await writeFile(`${mediaDir()}/${rel}`, req.file);
  db.prepare('UPDATE books SET cover_image=? WHERE id=?').run(rel, req.params.id);
  res.json({ cover_image: rel });
});

books.delete('/:id', (req, res) => {
  const db = getDb();
  cancelBook(Number(req.params.id));
  db.prepare('DELETE FROM books WHERE id=?').run(req.params.id);
  removePath(`${mediaDir()}/${req.params.id}`).catch(() => {});
  emit('library', {});
  res.json({ ok: true });
});

/** Volumes ("Tập"): start a new volume at a chapter, or rename one. */
books.post('/:id/volumes', (req, res) => {
  const db = getDb(); const { fromChapterId, name, rename } = req.body || {};
  if (rename) db.prepare('UPDATE chapters SET volume=? WHERE book_id=? AND volume IS ?').run(name || null, req.params.id, rename);
  else if (fromChapterId) {
    const from = db.prepare('SELECT idx, volume FROM chapters WHERE id=?').get(fromChapterId);
    if (!from) return res.status(404).json({ error: 'Không tìm thấy chương' });
    db.prepare('UPDATE chapters SET volume=? WHERE book_id=? AND idx>=? AND volume IS ?').run(name || null, req.params.id, from.idx, from.volume);
  }
  res.json({ ok: true });
});
books.post('/:id/volumes/auto', (req, res) => res.json({ found: assignVolumes(Number(req.params.id)) }));

books.post('/:id/opened', (req, res) => {
  getDb().prepare("UPDATE books SET last_opened_at=datetime('now') WHERE id=?").run(req.params.id);
  res.json({ ok: true });
});

books.post('/:id/reimport', (req, res) => { runImport(Number(req.params.id), { autoTranslate: req.body?.autoTranslate !== false }); res.json({ ok: true }); });
books.post('/:id/translate', (req, res) => {
  const n = enqueueBook(Number(req.params.id), req.body?.targets || null, { onlyMissing: req.body?.onlyMissing !== false });
  res.json({ jobs: n });
});
books.post('/:id/pause', (req, res) => { pauseBook(Number(req.params.id)); res.json({ ok: true }); });
books.post('/:id/resume', (req, res) => { resumeBook(Number(req.params.id)); res.json({ ok: true }); });
books.post('/:id/cancel', (req, res) => { cancelBook(Number(req.params.id)); res.json({ ok: true }); });

books.get('/:id/logs', (req, res) => {
  res.json(getDb().prepare('SELECT * FROM job_log WHERE book_id=? OR book_id IS NULL ORDER BY id DESC LIMIT 200').all(req.params.id));
});

// ---------- reading progress & highlights ----------
books.put('/:id/progress', (req, res) => {
  const { chapter_id, scroll = 0, percent = 0 } = req.body || {};
  getDb().prepare(`INSERT INTO progress(book_id, chapter_id, scroll, percent, updated_at) VALUES(?,?,?,?,datetime('now'))
    ON CONFLICT(book_id) DO UPDATE SET chapter_id=excluded.chapter_id, scroll=excluded.scroll, percent=excluded.percent, updated_at=excluded.updated_at`)
    .run(req.params.id, chapter_id, scroll, percent);
  res.json({ ok: true });
});
books.get('/:id/highlights', (req, res) => {
  res.json(getDb().prepare('SELECT h.*, c.title AS chapter_title, c.idx AS chapter_idx FROM highlights h JOIN chapters c ON c.id=h.chapter_id WHERE h.book_id=? ORDER BY c.idx, h.id').all(req.params.id));
});

// ---------- chapters ----------
export const chapters = Router();

chapters.get('/:id', (req, res) => {
  const db = getDb();
  const ch = db.prepare('SELECT * FROM chapters WHERE id=?').get(req.params.id);
  if (!ch) return res.status(404).json({ error: 'Không tìm thấy chương' });
  const blocks = db.prepare('SELECT id, idx, type, src, vi, vi_ai, en, en_ai, meta FROM blocks WHERE chapter_id=? ORDER BY idx').all(ch.id)
    .map((b) => ({ ...b, meta: parseJ(b.meta, null) }));
  const nav = {
    prev: db.prepare('SELECT id, title, title_vi FROM chapters WHERE book_id=? AND idx<? ORDER BY idx DESC LIMIT 1').get(ch.book_id, ch.idx) || null,
    next: db.prepare('SELECT id, title, title_vi FROM chapters WHERE book_id=? AND idx>? ORDER BY idx LIMIT 1').get(ch.book_id, ch.idx) || null,
  };
  const highlights = db.prepare('SELECT * FROM highlights WHERE chapter_id=?').all(ch.id);
  res.json({ ...ch, blocks, nav, highlights });
});

/**
 * Save edits from the editor. Body: { lang: 'vi'|'en'|'src', title, blocks: [{id?, type, text, src?, meta?}], label? }
 * Blocks without id are inserted; blocks missing from the list are deleted (images moved/removed in the editor).
 * A version snapshot of the previous state is recorded first.
 */
chapters.put('/:id', (req, res) => {
  const db = getDb();
  const ch = db.prepare('SELECT * FROM chapters WHERE id=?').get(req.params.id);
  if (!ch) return res.status(404).json({ error: 'Không tìm thấy chương' });
  const { lang = 'vi', title, blocks: list, label } = req.body || {};
  const col = lang === 'en' ? 'en' : lang === 'src' ? 'src' : 'vi';
  const book = db.prepare('SELECT kind FROM books WHERE id=?').get(ch.book_id);
  db.transaction(() => {
    snapshotChapter(ch.id, lang === 'en' ? 'en' : 'vi', label || 'Tự động lưu trước khi sửa');
    if (title != null) {
      const tcol = col === 'src' ? 'title' : `title_${col}`;
      db.prepare(`UPDATE chapters SET ${tcol}=?, updated_at=datetime('now') WHERE id=?`).run(title, ch.id);
      if (book.kind === 'original') db.prepare("UPDATE chapters SET title=?, title_vi=? WHERE id=?").run(title, title, ch.id);
    }
    if (Array.isArray(list)) {
      const keep = new Set(list.filter((b) => b.id).map((b) => Number(b.id)));
      for (const old of db.prepare('SELECT id FROM blocks WHERE chapter_id=?').all(ch.id)) if (!keep.has(old.id)) db.prepare('DELETE FROM blocks WHERE id=?').run(old.id);
      list.forEach((b, i) => {
        const text = b.type === 'img' ? null : sanitizeInline(b.text ?? '');
        if (b.id) {
          if (b.type === 'img') db.prepare("UPDATE blocks SET idx=?, meta=COALESCE(?, meta), updated_at=datetime('now') WHERE id=?").run(i, b.meta ? JSON.stringify(b.meta) : null, b.id);
          else if (book.kind === 'original') db.prepare("UPDATE blocks SET idx=?, type=?, src=?, vi=?, updated_at=datetime('now') WHERE id=?").run(i, b.type, stripTags(text), text, b.id);
          else db.prepare(`UPDATE blocks SET idx=?, type=?, ${col}=?, updated_at=datetime('now') WHERE id=?`).run(i, b.type, text, b.id);
        } else {
          const src = b.type === 'img' ? b.src : (book.kind === 'original' ? stripTags(text) : (b.src ?? ''));
          db.prepare('INSERT INTO blocks(chapter_id, book_id, idx, type, src, vi, en, meta) VALUES(?,?,?,?,?,?,?,?)')
            .run(ch.id, ch.book_id, i, b.type, src, col === 'vi' || book.kind === 'original' ? text : null, col === 'en' ? text : null, b.meta ? JSON.stringify(b.meta) : null);
        }
      });
      const words = db.prepare('SELECT src, vi FROM blocks WHERE chapter_id=?').all(ch.id).reduce((s, r) => s + wordCount(book.kind === 'original' ? stripTags(r.vi || '') : r.src), 0);
      db.prepare('UPDATE chapters SET word_count=? WHERE id=?').run(words, ch.id);
    }
    if (book.kind !== 'original' && col !== 'src') db.prepare("UPDATE books SET edited=1, updated_at=datetime('now') WHERE id=?").run(ch.book_id);
    else db.prepare("UPDATE books SET updated_at=datetime('now') WHERE id=?").run(ch.book_id);
  })();
  res.json({ ok: true });
});

chapters.post('/', (req, res) => {
  const db = getDb();
  const { book_id, after_idx, volume, text } = req.body || {};
  const title = cleanText(String(req.body?.title || '').trim()) || 'Chương mới';
  const max = db.prepare('SELECT COALESCE(MAX(idx),0) m FROM chapters WHERE book_id=?').get(book_id).m;
  // a new chapter in a volume goes right after that volume's last chapter
  let idx = after_idx != null ? after_idx + 1 : max + 1;
  if (after_idx == null && volume !== undefined) {
    const last = db.prepare('SELECT MAX(idx) m FROM chapters WHERE book_id=? AND volume IS ?').get(book_id, volume || null).m;
    if (last != null) idx = last + 1;
  }
  const paras = String(text || '').replace(/\r/g, '').split(/\n+/).map((x) => cleanText(x).replace(/[ \t]{2,}/g, ' ').trim()).filter(Boolean);
  const id = db.transaction(() => {
    db.prepare('UPDATE chapters SET idx=idx+1 WHERE book_id=? AND idx>=?').run(book_id, idx);
    const cid = db.prepare('INSERT INTO chapters(book_id, idx, title, title_vi, volume, word_count) VALUES(?,?,?,?,?,?)')
      .run(book_id, idx, title, title, volume || null, paras.reduce((n, p) => n + wordCount(p), 0)).lastInsertRowid;
    const ins = db.prepare("INSERT INTO blocks(chapter_id, book_id, idx, type, src, vi) VALUES(?,?,?,'p',?,?)");
    if (!paras.length) ins.run(cid, book_id, 0, '', '');
    paras.forEach((p, i) => { const h = escapeHtml(p); ins.run(cid, book_id, i, p, h); });
    db.prepare("UPDATE books SET updated_at=datetime('now') WHERE id=?").run(book_id);
    return cid;
  })();
  emit('library', {});
  res.json({ id });
});

chapters.delete('/:id', (req, res) => {
  const db = getDb();
  const ch = db.prepare('SELECT * FROM chapters WHERE id=?').get(req.params.id);
  if (!ch) return res.json({ ok: true });
  db.prepare('DELETE FROM chapters WHERE id=?').run(ch.id);
  db.prepare('UPDATE chapters SET idx=idx-1 WHERE book_id=? AND idx>?').run(ch.book_id, ch.idx);
  res.json({ ok: true });
});

chapters.post('/reorder', (req, res) => {
  const db = getDb();
  const { ids = [] } = req.body || {};
  db.transaction(() => ids.forEach((id, i) => db.prepare('UPDATE chapters SET idx=? WHERE id=?').run(i + 1, id)))();
  res.json({ ok: true });
});

chapters.post('/:id/images', upload.single('file'), async (req, res) => {
  const db = getDb();
  const ch = db.prepare('SELECT book_id FROM chapters WHERE id=?').get(req.params.id);
  if (!ch || !req.file) return res.status(400).json({ error: 'Thiếu ảnh' });
  const ext = extOf(req.file.name) || 'png';
  const rel = `${ch.book_id}/up-${Date.now()}.${ext}`;
  await writeFile(`${mediaDir()}/${rel}`, req.file);
  res.json({ src: rel });
});

// versions
chapters.get('/:id/versions', (req, res) => {
  res.json(getDb().prepare('SELECT id, label, is_snapshot, lang, created_at, length(content) AS size FROM chapter_versions WHERE chapter_id=? ORDER BY id DESC LIMIT 300').all(req.params.id));
});
chapters.post('/:id/versions', (req, res) => {
  snapshotChapter(Number(req.params.id), req.body?.lang || 'vi', req.body?.label || 'Mốc đánh dấu', true);
  res.json({ ok: true });
});
export const versions = Router();
versions.get('/:id', (req, res) => {
  const v = getDb().prepare('SELECT * FROM chapter_versions WHERE id=?').get(req.params.id);
  if (!v) return res.status(404).json({ error: 'Không có phiên bản' });
  res.json({ ...v, content: JSON.parse(v.content) });
});
versions.post('/:id/restore', (req, res) => {
  const db = getDb();
  const v = db.prepare('SELECT * FROM chapter_versions WHERE id=?').get(req.params.id);
  if (!v) return res.status(404).json({ error: 'Không có phiên bản' });
  const content = JSON.parse(v.content);
  const col = v.lang === 'en' ? 'en' : 'vi';
  db.transaction(() => {
    snapshotChapter(v.chapter_id, v.lang, `Trước khi khôi phục phiên bản #${v.id}`);
    for (const b of content.blocks) {
      if (!db.prepare('SELECT 1 FROM blocks WHERE id=?').get(b.id)) continue;
      if (b.type !== 'img') db.prepare(`UPDATE blocks SET ${col}=?, type=? WHERE id=?`).run(b.text, b.type, b.id);
    }
    const ids = content.blocks.map((b) => b.id);
    ids.forEach((id, i) => db.prepare('UPDATE blocks SET idx=? WHERE id=?').run(i, id));
    if (content.title != null) db.prepare(`UPDATE chapters SET title_${col}=? WHERE id=?`).run(content.title, v.chapter_id);
  })();
  res.json({ ok: true });
});

// ---------- blocks: re-translate + highlights ----------
export const blocks = Router();
blocks.post('/retranslate', (req, res) => {
  const { bookId, chapterId, blockIds, target = 'vi', instruction = '' } = req.body || {};
  if (!blockIds?.length) return res.status(400).json({ error: 'Chưa chọn đoạn' });
  snapshotChapter(chapterId, target, 'Trước khi dịch lại đoạn');
  const id = enqueueRetranslate(bookId, chapterId, blockIds, target, instruction);
  res.json({ jobId: id });
});
blocks.post('/highlights', (req, res) => {
  const { book_id, chapter_id, block_id, lang = 'vi', text, color = 'amber', note = null } = req.body || {};
  const id = getDb().prepare('INSERT INTO highlights(book_id,chapter_id,block_id,lang,text,color,note) VALUES(?,?,?,?,?,?,?)').run(book_id, chapter_id, block_id, lang, text, color, note).lastInsertRowid;
  res.json({ id });
});
blocks.patch('/highlights/:id', (req, res) => {
  const { color, note } = req.body || {};
  getDb().prepare('UPDATE highlights SET color=COALESCE(?,color), note=? WHERE id=?').run(color || null, note ?? null, req.params.id);
  res.json({ ok: true });
});
blocks.delete('/highlights/:id', (req, res) => { getDb().prepare('DELETE FROM highlights WHERE id=?').run(req.params.id); res.json({ ok: true }); });

/** Job list of a book (diagnostics & self-tests). */
books.get('/:id/jobs', (req, res) => res.json(getDb().prepare('SELECT id, target, seq, status, attempts, updated_at, kind FROM jobs WHERE book_id=? ORDER BY seq').all(req.params.id)));
