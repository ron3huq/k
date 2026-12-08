import { getDb } from '../db/index.js';

export function getGlossary(bookId) {
  return getDb().prepare('SELECT * FROM glossary WHERE book_id=? ORDER BY category, source').all(bookId);
}
export function getPronouns(bookId) {
  return getDb().prepare('SELECT * FROM pronouns WHERE book_id=? ORDER BY speaker, listener').all(bookId);
}

/** Only the entries relevant to the passage are sent (keeps prompts small for 2000-chapter works),
 *  plus all characters (names drive pronoun choice). Matching is case-insensitive on the source term. */
export function relevantGlossary(bookId, text, target = 'vi') {
  const all = getGlossary(bookId);
  const lower = text.toLowerCase();
  const rows = all.filter((g) => g.category === 'character' || lower.includes(g.source.toLowerCase()));
  if (!rows.length) return '(chưa có mục nào)';
  return rows.map((g) => {
    const tr = target === 'en' ? (g.en || g.vi || '?') : (g.vi || '?');
    return `- [${g.category}] ${g.source} → ${tr}${g.locked ? ' 🔒' : ''}${g.notes ? ` — ${g.notes}` : ''}`;
  }).join('\n');
}

export function pronounText(bookId, target = 'vi') {
  const rows = getPronouns(bookId);
  if (!rows.length) return '(chưa có cặp nào — hãy chọn theo Bảng xưng hô chuẩn của thể loại)';
  return rows.map((p) => {
    if (target === 'en') return `- ${p.speaker} → ${p.listener}: ${p.relationship || ''}${p.en_note ? `; ${p.en_note}` : ''}`;
    return `- ${p.speaker} nói với ${p.listener}: tự xưng "${p.self_term}", gọi "${p.address_term}"${p.relationship ? ` (${p.relationship})` : ''}${p.since_chapter ? ` [từ chương ${p.since_chapter}]` : ''}${p.locked ? ' 🔒' : ''}`;
  }).join('\n');
}

/**
 * Merge proposals from the analysis step. Rules:
 *  - locked entries (user-confirmed) are never changed by the AI;
 *  - existing terms keep their translation (consistency) — only empty fields are filled;
 *  - pronoun pairs change only when the analysis flags a relationship turning point (changed=true),
 *    and the previous pair is kept in `history` so the switch point is traceable.
 */
export function mergeAnalysis(bookId, analysis, chapterIdx) {
  const db = getDb();
  const tx = db.transaction(() => {
    for (const t of analysis?.terms || []) {
      if (!t?.source || typeof t.source !== 'string') continue;
      const cat = ['character', 'place', 'organization', 'item', 'skill', 'title', 'term'].includes(t.category) ? t.category : 'term';
      const ex = db.prepare('SELECT * FROM glossary WHERE book_id=? AND source=? COLLATE NOCASE').get(bookId, t.source.trim());
      if (!ex) {
        db.prepare('INSERT OR IGNORE INTO glossary(book_id,category,source,vi,en,notes,first_chapter) VALUES(?,?,?,?,?,?,?)')
          .run(bookId, cat, t.source.trim(), t.vi || null, t.en || null, t.notes || null, chapterIdx);
      } else if (!ex.locked) {
        db.prepare("UPDATE glossary SET vi=COALESCE(vi,?), en=COALESCE(en,?), notes=COALESCE(notes,?), updated_at=datetime('now') WHERE id=?")
          .run(t.vi || null, t.en || null, t.notes || null, ex.id);
      }
    }
    for (const p of analysis?.pronoun_pairs || []) {
      if (!p?.speaker || !p?.listener || !p?.self || !p?.address) continue;
      if (/^(nhóm|độc thoại|group|self)$/i.test(p.listener)) continue;
      const ex = db.prepare('SELECT * FROM pronouns WHERE book_id=? AND speaker=? COLLATE NOCASE AND listener=? COLLATE NOCASE').get(bookId, p.speaker, p.listener);
      if (!ex) {
        db.prepare('INSERT OR IGNORE INTO pronouns(book_id,speaker,listener,self_term,address_term,relationship,since_chapter) VALUES(?,?,?,?,?,?,?)')
          .run(bookId, p.speaker, p.listener, p.self, p.address, p.relationship || null, chapterIdx);
      } else if (!ex.locked && p.changed && (ex.self_term !== p.self || ex.address_term !== p.address)) {
        const hist = JSON.parse(ex.history || '[]');
        hist.push({ self: ex.self_term, address: ex.address_term, until_chapter: chapterIdx, reason: p.reason || '' });
        db.prepare("UPDATE pronouns SET self_term=?, address_term=?, relationship=?, since_chapter=?, history=?, updated_at=datetime('now') WHERE id=?")
          .run(p.self, p.address, p.relationship || ex.relationship, chapterIdx, JSON.stringify(hist), ex.id);
      }
    }
  });
  tx();
}

/**
 * Retroactive re-apply / global find & replace: replaces `from` with `to` in every translated block
 * (and chapter titles) of the book. Snapshots each touched chapter first so it can be undone in Version History.
 */
export function replaceEverywhere(bookId, from, to, { lang = 'vi', caseSensitive = true, wholeWord = true } = {}) {
  if (!from) return { blocks: 0, occurrences: 0 };
  const db = getDb();
  const col = lang === 'en' ? 'en' : lang === 'src' ? 'src' : 'vi';
  const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(wholeWord ? `(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])` : esc, `gu${caseSensitive ? '' : 'i'}`);
  const rows = db.prepare(`SELECT id, chapter_id, ${col} AS t FROM blocks WHERE book_id=? AND type!='img' AND ${col} IS NOT NULL`).all(bookId);
  let blocks = 0; let occurrences = 0;
  const touched = new Set();
  const updates = [];
  for (const r of rows) {
    const m = r.t.match(re);
    if (!m) continue;
    occurrences += m.length; blocks++;
    touched.add(r.chapter_id);
    updates.push([r.t.replace(re, to), r.id]);
  }
  const tx = db.transaction(() => {
    for (const ch of touched) snapshotChapter(ch, lang, `Trước khi thay "${from}" → "${to}"`);
    const st = db.prepare(`UPDATE blocks SET ${col}=?, updated_at=datetime('now') WHERE id=?`);
    for (const u of updates) st.run(...u);
    const tcol = lang === 'en' ? 'title_en' : 'title_vi';
    for (const c of db.prepare(`SELECT id, ${tcol} AS t FROM chapters WHERE book_id=? AND ${tcol} IS NOT NULL`).all(bookId)) {
      if (re.test(c.t)) { re.lastIndex = 0; db.prepare(`UPDATE chapters SET ${tcol}=? WHERE id=?`).run(c.t.replace(re, to), c.id); }
      re.lastIndex = 0;
    }
    if (lang !== 'src' && blocks) db.prepare("UPDATE books SET edited=1, updated_at=datetime('now') WHERE id=?").run(bookId);
  });
  tx();
  return { blocks, occurrences, chapters: touched.size };
}

export function snapshotChapter(chapterId, lang = 'vi', label = null, isSnapshot = false) {
  const db = getDb();
  const col = lang === 'en' ? 'en' : 'vi';
  const blocks = db.prepare(`SELECT id, type, ${col} AS text, src FROM blocks WHERE chapter_id=? ORDER BY idx`).all(chapterId);
  const ch = db.prepare('SELECT title_vi, title_en FROM chapters WHERE id=?').get(chapterId);
  db.prepare('INSERT INTO chapter_versions(chapter_id,label,is_snapshot,lang,content) VALUES(?,?,?,?,?)')
    .run(chapterId, label, isSnapshot ? 1 : 0, lang, JSON.stringify({ title: lang === 'en' ? ch?.title_en : ch?.title_vi, blocks }));
}
