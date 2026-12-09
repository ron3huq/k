import { Router } from '../router.js';
import { getDb, getSetting, setSetting, readProfiles, writeProfiles, openProfile, currentProfile, profileDir } from '../db/index.js';
import { getGlossary, getPronouns, replaceEverywhere } from '../translator/glossary.js';
import { listProviders, providerConfig, testProvider, splitKeys, clearResting, providerStatus } from '../translator/providers/index.js';
import { listPresets } from '../translator/prompts.js';
import { queueOverview, setGlobalPause, retryWaiting, startQueue, stopQueue } from '../translator/queue.js';
import { resumeImports } from '../parser/index.js';
import { emit } from '../events.js';

export const misc = Router();

// ---------- glossary ----------
misc.get('/books/:id/glossary', (req, res) => res.json({ terms: getGlossary(req.params.id), pronouns: getPronouns(req.params.id).map((p) => ({ ...p, history: JSON.parse(p.history || '[]') })) }));
misc.post('/books/:id/glossary', (req, res) => {
  const { category = 'term', source, vi = null, en = null, notes = null, locked = 1 } = req.body || {};
  if (!source) return res.status(400).json({ error: 'Thiếu nguyên văn' });
  getDb().prepare(`INSERT INTO glossary(book_id,category,source,vi,en,notes,locked) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(book_id,category,source) DO UPDATE SET vi=excluded.vi, en=excluded.en, notes=excluded.notes, locked=excluded.locked, updated_at=datetime('now')`)
    .run(req.params.id, category, source, vi, en, notes, locked ? 1 : 0);
  res.json({ ok: true });
});
/**
 * Update a glossary entry. With `reapply: true`, the old translation is replaced by the new one in every
 * already-translated chapter (retroactive re-apply), with a version snapshot of each touched chapter.
 */
misc.patch('/glossary/:gid', (req, res) => {
  const db = getDb();
  const g = db.prepare('SELECT * FROM glossary WHERE id=?').get(req.params.gid);
  if (!g) return res.status(404).json({ error: 'Không có mục này' });
  const next = { ...g, ...req.body };
  db.prepare("UPDATE glossary SET category=?, source=?, vi=?, en=?, notes=?, locked=?, updated_at=datetime('now') WHERE id=?")
    .run(next.category, next.source, next.vi, next.en, next.notes, next.locked ? 1 : 0, g.id);
  const result = {};
  if (req.body.reapply) {
    if (g.vi && next.vi && g.vi !== next.vi) result.vi = replaceEverywhere(g.book_id, g.vi, next.vi, { lang: 'vi' });
    if (g.en && next.en && g.en !== next.en) result.en = replaceEverywhere(g.book_id, g.en, next.en, { lang: 'en' });
  }
  res.json({ ok: true, reapplied: result });
});
misc.delete('/glossary/:gid', (req, res) => { getDb().prepare('DELETE FROM glossary WHERE id=?').run(req.params.gid); res.json({ ok: true }); });

misc.post('/books/:id/pronouns', (req, res) => {
  const { speaker, listener, self_term, address_term, relationship = null, en_note = null, locked = 1 } = req.body || {};
  if (!speaker || !listener || !self_term || !address_term) return res.status(400).json({ error: 'Thiếu thông tin' });
  getDb().prepare(`INSERT INTO pronouns(book_id,speaker,listener,self_term,address_term,relationship,en_note,locked) VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(book_id,speaker,listener) DO UPDATE SET self_term=excluded.self_term, address_term=excluded.address_term, relationship=excluded.relationship, en_note=excluded.en_note, locked=excluded.locked, updated_at=datetime('now')`)
    .run(req.params.id, speaker, listener, self_term, address_term, relationship, en_note, locked ? 1 : 0);
  res.json({ ok: true });
});
misc.patch('/pronouns/:pid', (req, res) => {
  const db = getDb();
  const p = db.prepare('SELECT * FROM pronouns WHERE id=?').get(req.params.pid);
  if (!p) return res.status(404).json({ error: 'Không có' });
  const n = { ...p, ...req.body };
  db.prepare("UPDATE pronouns SET speaker=?, listener=?, self_term=?, address_term=?, relationship=?, en_note=?, locked=?, updated_at=datetime('now') WHERE id=?")
    .run(n.speaker, n.listener, n.self_term, n.address_term, n.relationship, n.en_note, n.locked ? 1 : 0, p.id);
  res.json({ ok: true });
});
misc.delete('/pronouns/:pid', (req, res) => { getDb().prepare('DELETE FROM pronouns WHERE id=?').run(req.params.pid); res.json({ ok: true }); });

/** Global find & replace across the whole work (optionally also updating the matching glossary entry). */
misc.post('/books/:id/replace', (req, res) => {
  const { from, to, lang = 'vi', caseSensitive = true, wholeWord = true, updateGlossary = true } = req.body || {};
  const r = replaceEverywhere(Number(req.params.id), from, to ?? '', { lang, caseSensitive, wholeWord });
  if (updateGlossary && lang !== 'src') {
    const col = lang === 'en' ? 'en' : 'vi';
    getDb().prepare(`UPDATE glossary SET ${col}=?, locked=1, updated_at=datetime('now') WHERE book_id=? AND ${col}=?`).run(to, req.params.id, from);
  }
  res.json(r);
});
misc.get('/books/:id/find', (req, res) => {
  const { q = '', lang = 'vi' } = req.query;
  if (!q) return res.json([]);
  const col = lang === 'en' ? 'en' : lang === 'src' ? 'src' : 'vi';
  res.json(getDb().prepare(`SELECT b.id, b.chapter_id, c.idx AS chapter_idx, COALESCE(c.title_vi, c.title) AS chapter_title, b.${col} AS text FROM blocks b JOIN chapters c ON c.id=b.chapter_id
    WHERE b.book_id=? AND b.${col} LIKE ? ORDER BY c.idx, b.idx LIMIT 500`).all(req.params.id, `%${q}%`));
});

// ---------- search (FTS5, whole library) ----------
misc.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ books: [], chapters: [], passages: [] });
  const db = getDb();
  const like = `%${q}%`;
  const booksR = db.prepare('SELECT id, title, title_vi, author, cover_image, cover_color FROM books WHERE title LIKE ? OR title_vi LIKE ? OR author LIKE ? LIMIT 20').all(like, like, like);
  const chaptersR = db.prepare('SELECT c.id, c.idx, c.title, c.title_vi, c.book_id, COALESCE(b.title_vi,b.title) AS book_title FROM chapters c JOIN books b ON b.id=c.book_id WHERE c.title LIKE ? OR c.title_vi LIKE ? LIMIT 30').all(like, like);
  let passages = [];
  try {
    const fts = q.split(/\s+/).filter(Boolean).map((t) => `"${t.replace(/"/g, '""')}"`).join(' ');
    passages = db.prepare(`SELECT b.id, b.chapter_id, b.book_id, COALESCE(c.title_vi,c.title) AS chapter_title, COALESCE(bk.title_vi,bk.title) AS book_title,
        snippet(blocks_fts, -1, '[[', ']]', '…', 14) AS snip
      FROM blocks_fts JOIN blocks b ON b.id=blocks_fts.rowid JOIN chapters c ON c.id=b.chapter_id JOIN books bk ON bk.id=b.book_id
      WHERE blocks_fts MATCH ? ORDER BY rank LIMIT 40`).all(fts);
  } catch { /* malformed query → no passages */ }
  res.json({ books: booksR, chapters: chaptersR, passages });
});

// ---------- settings / providers / presets ----------
const mask = (k) => (k ? `${k.slice(0, 5)}…${k.slice(-4)}` : '');
misc.get('/settings', (req, res) => {
  const providers = listProviders().map((p) => {
    const c = providerConfig(p.id);
    const keys = splitKeys(c.apiKey);
    return { ...p, configured: keys.length > 0 || !p.needsKey, keys, keyCount: keys.length, keyPreview: keys.map(mask).join(', '), baseUrl: c.baseUrl, model: c.model, effort: c.effort };
  });
  res.json({
    providers,
    resting: providerStatus(),
    autoFallback: getSetting('autoFallback', true),
    defaultProvider: getSetting('defaultProvider', 'gemini'),
    routing: getSetting('routing', {}),
    queue: getSetting('queue', {}),
    pipeline: getSetting('pipeline', {}),
    ui: getSetting('ui', {}),
    reader: getSetting('reader', {}),
    profile: { id: currentProfile(), dir: profileDir(currentProfile()) },
  });
});
misc.put('/settings', (req, res) => {
  const b = req.body || {};
  if (b.providers) {
    const all = getSetting('providers', {});
    for (const [id, cfg] of Object.entries(b.providers)) {
      all[id] = { ...(all[id] || {}) };
      for (const k of ['apiKey', 'baseUrl', 'model', 'effort']) if (k in cfg) all[id][k] = k === 'apiKey' ? splitKeys(cfg[k]).join('\n') : cfg[k];
      if (Array.isArray(cfg.addKeys)) all[id].apiKey = splitKeys(`${all[id].apiKey || ''}\n${cfg.addKeys.join('\n')}`).join('\n');
    }
    setSetting('providers', all);
    clearResting();
    retryWaiting(); // a new key may unblock jobs waiting on auth/quota
  }
  for (const k of ['defaultProvider', 'routing', 'queue', 'pipeline', 'ui', 'reader', 'autoFallback']) if (k in b) setSetting(k, b[k]);
  res.json({ ok: true });
});
misc.post('/providers/:id/test', async (req, res) => {
  try {
    const t = await testProvider(req.params.id, req.body || {});
    const good = t.results.filter((r) => r.ok);
    res.json({ ok: good.length > 0, results: t.results, okCount: good.length, total: t.results.length, error: good.length ? null : t.results[0]?.error, reply: good[0]?.text?.slice(0, 200) });
  } catch (e) { res.json({ ok: false, kind: e.kind, error: e.message, results: [] }); }
});
misc.get('/presets', (req, res) => {
  res.json({ builtin: listPresets(), custom: getDb().prepare('SELECT * FROM custom_presets ORDER BY id').all() });
});
misc.post('/presets', (req, res) => {
  const { name, base = 'western', instruction } = req.body || {};
  const id = getDb().prepare('INSERT INTO custom_presets(name, base, instruction) VALUES(?,?,?)').run(name, base, instruction).lastInsertRowid;
  res.json({ id });
});
misc.delete('/presets/:id', (req, res) => { getDb().prepare('DELETE FROM custom_presets WHERE id=?').run(req.params.id); res.json({ ok: true }); });

// ---------- queue ----------
misc.get('/queue', (req, res) => res.json(queueOverview()));
misc.post('/queue/pause', (req, res) => { setGlobalPause(true); res.json({ ok: true }); });
misc.post('/queue/resume', (req, res) => { setGlobalPause(false); res.json({ ok: true }); });
misc.post('/queue/retry', (req, res) => res.json({ resumed: retryWaiting() }));
misc.get('/logs', (req, res) => res.json(getDb().prepare('SELECT * FROM job_log ORDER BY id DESC LIMIT 300').all()));

// ---------- reading stats ----------
misc.post('/stats/tick', (req, res) => {
  const { bookId = null, seconds = 0, words = 0 } = req.body || {};
  const day = new Date().toLocaleDateString('sv-SE');
  getDb().prepare(`INSERT INTO reading_days(day, book_id, seconds, words) VALUES(?,?,?,?)
    ON CONFLICT(day, book_id) DO UPDATE SET seconds=seconds+excluded.seconds, words=words+excluded.words`).run(day, bookId, Math.min(600, seconds), Math.min(20000, words));
  res.json({ ok: true });
});
misc.get('/stats', (req, res) => {
  const db = getDb();
  const days = db.prepare('SELECT day, SUM(seconds) seconds, SUM(words) words FROM reading_days GROUP BY day ORDER BY day').all();
  const perBook = db.prepare('SELECT r.book_id, COALESCE(b.title_vi, b.title) title, SUM(r.seconds) seconds, SUM(r.words) words FROM reading_days r LEFT JOIN books b ON b.id=r.book_id GROUP BY r.book_id ORDER BY seconds DESC LIMIT 10').all();
  const totals = db.prepare('SELECT COALESCE(SUM(seconds),0) seconds, COALESCE(SUM(words),0) words FROM reading_days').get();
  const library = db.prepare("SELECT COUNT(*) books, SUM(kind='original') originals, SUM(status='done') done FROM books").get();
  const translatedWords = db.prepare("SELECT COUNT(*) c FROM blocks WHERE vi IS NOT NULL AND vi!=''").get().c;
  const finished = db.prepare('SELECT COUNT(*) c FROM progress WHERE percent>=99').get().c;
  // streaks
  const set = new Set(days.filter((d) => d.seconds >= 60).map((d) => d.day));
  const dayStr = (d) => d.toLocaleDateString('sv-SE');
  let current = 0; const t = new Date();
  if (!set.has(dayStr(t))) t.setDate(t.getDate() - 1);
  while (set.has(dayStr(t))) { current++; t.setDate(t.getDate() - 1); }
  let longest = 0; let run = 0; let prev = null;
  for (const d of [...set].sort()) {
    const cur = new Date(d);
    run = prev && (cur - prev) / 86400000 === 1 ? run + 1 : 1;
    longest = Math.max(longest, run); prev = cur;
  }
  res.json({ days, perBook, totals, library, translatedBlocks: translatedWords, finished, streak: { current, longest } });
});

// ---------- themes & reading profiles ----------
for (const table of ['themes', 'reading_profiles']) {
  misc.get(`/${table}`, (req, res) => res.json(getDb().prepare(`SELECT * FROM ${table} ORDER BY id`).all().map((r) => ({ ...r, data: JSON.parse(r.data) }))));
  misc.post(`/${table}`, (req, res) => {
    const { name, data } = req.body || {};
    res.json({ id: getDb().prepare(`INSERT INTO ${table}(name, data) VALUES(?,?)`).run(name, JSON.stringify(data)).lastInsertRowid });
  });
  misc.put(`/${table}/:id`, (req, res) => {
    const { name, data } = req.body || {};
    getDb().prepare(`UPDATE ${table} SET name=COALESCE(?,name), data=COALESCE(?,data) WHERE id=?`).run(name || null, data ? JSON.stringify(data) : null, req.params.id);
    res.json({ ok: true });
  });
  misc.delete(`/${table}/:id`, (req, res) => { getDb().prepare(`DELETE FROM ${table} WHERE id=?`).run(req.params.id); res.json({ ok: true }); });
}

// ---------- multi-profile (several bookshelves on one machine) ----------
misc.get('/profiles', (req, res) => res.json(readProfiles()));
misc.post('/profiles', (req, res) => {
  const p = readProfiles();
  const id = `p${Date.now().toString(36)}`;
  p.list.push({ id, name: req.body?.name || 'Tủ sách mới', color: req.body?.color || null });
  writeProfiles(p);
  res.json({ id });
});
misc.put('/profiles/:id', (req, res) => {
  const p = readProfiles();
  const it = p.list.find((x) => x.id === req.params.id);
  if (it) Object.assign(it, { name: req.body?.name ?? it.name, color: req.body?.color ?? it.color });
  writeProfiles(p);
  res.json({ ok: true });
});
misc.post('/profiles/:id/switch', (req, res) => {
  const p = readProfiles();
  if (!p.list.find((x) => x.id === req.params.id)) return res.status(404).json({ error: 'Không có tủ sách này' });
  stopQueue();
  p.active = req.params.id; writeProfiles(p);
  openProfile(req.params.id);
  startQueue(); resumeImports();
  emit('library', {});
  res.json({ ok: true });
});
