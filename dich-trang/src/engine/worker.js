/**
 * Dịch Trang engine — runs entirely inside this Web Worker (no server):
 * SQLite library (OPFS), file parsers, the persistent translation queue, exports and backups.
 * The UI talks to it with HTTP-style requests over postMessage (see src/lib/api.js).
 */
import { initSqlite, persistent } from './db/sqlite.js';
import { loadProfiles, getDb, mediaDir } from './db/index.js';
import { setEventSink } from './events.js';
import { env } from './env.js';
import { Router, dispatch } from './router.js';
import { books, chapters, versions, blocks } from './library/books.js';
import { misc } from './library/misc.js';
import { ai } from './library/ai.js';
import { toEpub, toDocx, toPdf, toHtml } from './export/index.js';
import { makeBackup, restoreBackup } from './export/backup.js';
import { startQueue } from './translator/queue.js';
import { resumeImports } from './parser/index.js';
import { providerConfig } from './translator/providers/index.js';
import { readFile, writeFile, removePath, listFiles, extOf } from './storage.js';

const app = Router();
app.get('/api/health', (req, res) => res.json({ ok: true, version: 2, persistent }));
app.use('/api/books', books);
app.use('/api/chapters', chapters);
app.use('/api/versions', versions);
app.use('/api/blocks', blocks);
app.use('/api', misc);
app.use('/api', ai);

app.get('/api/books/:id/export', async (req, res) => {
  const { format = 'epub', lang = 'vi' } = req.query;
  const fn = { epub: toEpub, docx: toDocx, pdf: toPdf, html: toHtml }[format];
  if (!fn) return res.status(400).json({ error: 'Định dạng không hỗ trợ' });
  const out = await fn(Number(req.params.id), lang);
  const name = `${out.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'sach'}${lang === 'vi' ? '' : `.${lang}`}.${out.ext}`;
  res.set({ 'content-type': out.mime, filename: name }).send(out.buffer);
});
app.get('/api/backup', async (req, res) => {
  res.set({ 'content-type': 'application/zip', filename: `dich-trang-backup-${new Date().toISOString().slice(0, 10)}.zip` }).send(await makeBackup());
});
app.post('/api/restore', async (req, res) => {
  try { res.json({ profile: await restoreBackup(req.file, req.body?.name) }); } catch (e) { res.status(400).json({ error: e.message }); }
});

/** Optional cloud TTS (OpenAI); the reader uses the device's own voices by default. */
app.post('/api/tts', async (req, res) => {
  const { text, voice = 'alloy', speed = 1 } = req.body || {};
  const cfg = providerConfig('openai');
  if (!cfg.apiKey) return res.status(400).json({ error: 'Cần API key OpenAI để dùng giọng đọc đám mây.' });
  const r = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST', headers: { authorization: `Bearer ${cfg.apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input: String(text).slice(0, 4000), speed, response_format: 'mp3' }),
  });
  if (!r.ok) return res.status(r.status).json({ error: await r.text() });
  res.set({ 'content-type': 'audio/mpeg' }).send(await r.blob());
});

/** Custom backgrounds (images / short videos) chosen by the user — shared by every bookshelf on this device. */
app.get('/api/backgrounds', async (req, res) => {
  const files = await listFiles('backgrounds');
  res.json(files.map((f) => ({ id: f.path.split('/').pop(), path: f.path, type: f.file.type || (/\.(mp4|webm|mov)$/i.test(f.path) ? 'video' : 'image'), size: f.file.size })).sort((a, b) => b.id.localeCompare(a.id)));
});
app.post('/api/backgrounds', async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Thiếu file' });
  const ext = extOf(req.file.name) || (req.file.type.includes('video') ? 'mp4' : 'jpg');
  const id = `${Date.now().toString(36)}.${ext}`;
  await writeFile(`backgrounds/${id}`, req.file);
  res.json({ id, path: `backgrounds/${id}` });
});
app.delete('/api/backgrounds/:id', async (req, res) => { await removePath(`backgrounds/${req.params.id}`); res.json({ ok: true }); });

async function serveFile(url) {
  const u = new URL(url, 'http://engine');
  const rel = decodeURIComponent(u.pathname.replace(/^\/(media|files)\//, ''));
  const path = u.pathname.startsWith('/media/') ? `${mediaDir()}/${rel}` : rel;
  const f = await readFile(path);
  return f ? { status: 200, blob: f } : { status: 404, json: { error: 'Không tìm thấy file' } };
}

let ready = null;
async function init(base) {
  env.base = base;
  setEventSink((e) => self.postMessage({ kind: 'event', event: e }));
  await initSqlite();
  await loadProfiles();
  getDb();
  startQueue();
  resumeImports();
}

self.onmessage = async (ev) => {
  const m = ev.data || {};
  if (m.kind === 'init') {
    ready ??= init(m.base);
    try { await ready; self.postMessage({ id: m.id, ok: true, status: 200, json: { ok: true, persistent } }); } catch (e) { self.postMessage({ id: m.id, ok: false, status: 500, json: { error: e?.message || String(e) } }); }
    return;
  }
  if (m.kind !== 'req') return;
  try {
    await ready;
    const out = /^\/(media|files)\//.test(m.url) ? await serveFile(m.url) : await dispatch(app, m);
    self.postMessage({ id: m.id, ok: out.status < 400, ...out });
  } catch (e) {
    self.postMessage({ id: m.id, ok: false, status: 500, json: { error: e?.message || String(e) } });
  }
};
// never let a stray rejection kill the engine
self.addEventListener('unhandledrejection', (e) => e.preventDefault());
