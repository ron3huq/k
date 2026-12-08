import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { ROOT, PORT } from './config.js';
import { getDb, mediaDir } from './db/index.js';
import { bus } from './events.js';
import { books, chapters, versions, blocks } from './library/books.js';
import { misc } from './library/misc.js';
import { ai } from './library/ai.js';
import { toEpub, toDocx, toPdf, toHtml } from './export/index.js';
import { makeBackup, restoreBackup } from './export/backup.js';
import { startQueue, stopQueue } from './translator/queue.js';
import { resumeImports } from './parser/index.js';
import { providerConfig } from './translator/providers/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '200mb' }));

  // Only accept requests from this machine (the app is a local desktop app).
  app.use((req, res, next) => {
    const ip = req.socket.remoteAddress || '';
    if (!/^(::1|127\.|::ffff:127\.)/.test(ip) && process.env.DICHTRANG_ALLOW_REMOTE !== '1') return res.status(403).send('Local only');
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true, version: 1 }));
  app.get('/api/events', (req, res) => {
    res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.flushHeaders();
    const onEv = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    bus.on('event', onEv);
    const ka = setInterval(() => res.write(': ka\n\n'), 25000);
    req.on('close', () => { bus.off('event', onEv); clearInterval(ka); });
  });

  app.use('/api/books', books);
  app.use('/api/chapters', chapters);
  app.use('/api/versions', versions);
  app.use('/api/blocks', blocks);
  app.use('/api', misc);
  app.use('/api', ai);

  app.get('/api/books/:id/export', async (req, res) => {
    const { format = 'epub', lang = 'vi' } = req.query;
    try {
      const fn = { epub: toEpub, docx: toDocx, pdf: toPdf, html: toHtml }[format];
      if (!fn) return res.status(400).json({ error: 'Định dạng không hỗ trợ' });
      const out = await fn(Number(req.params.id), lang);
      const name = `${out.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'sach'}${lang === 'vi' ? '' : `.${lang}`}.${out.ext}`;
      res.set({ 'content-type': out.mime, 'content-disposition': `attachment; filename="export.${out.ext}"; filename*=UTF-8''${encodeURIComponent(name)}` });
      res.send(out.buffer);
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  app.get('/api/backup', async (req, res) => {
    try {
      const buf = await makeBackup();
      const name = `dich-trang-backup-${new Date().toISOString().slice(0, 10)}.zip`;
      res.set({ 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${name}"` });
      res.send(buf);
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
  const up = multer({ dest: path.join(os.tmpdir(), 'dich-trang-uploads') });
  app.post('/api/restore', up.single('file'), async (req, res) => {
    try { const id = await restoreBackup(req.file.path, req.body?.name); res.json({ profile: id }); } catch (e) { res.status(400).json({ error: e.message }); } finally { if (req.file) fs.rm(req.file.path, () => {}); }
  });

  /** Optional cloud TTS (OpenAI) — the reader uses the system's offline voices by default. */
  app.post('/api/tts', async (req, res) => {
    const { text, voice = 'alloy', speed = 1 } = req.body || {};
    const cfg = providerConfig('openai');
    if (!cfg.apiKey) return res.status(400).json({ error: 'Cần API key OpenAI để dùng giọng đọc đám mây.' });
    try {
      const r = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST', headers: { authorization: `Bearer ${cfg.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input: String(text).slice(0, 4000), speed, response_format: 'mp3' }),
      });
      if (!r.ok) return res.status(r.status).json({ error: await r.text() });
      res.set('content-type', 'audio/mpeg');
      res.send(Buffer.from(await r.arrayBuffer()));
    } catch (e) { res.status(502).json({ error: e.message }); }
  });

  // media of the active profile
  app.use('/media', (req, res, next) => express.static(mediaDir(), { maxAge: '7d', immutable: true })(req, res, next));

  // built frontend
  const dist = path.join(ROOT, 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get(/^(?!\/api|\/media).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use((err, req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: err.message || String(err) });
  });
  return app;
}

/** Never let one bad chunk/request crash the whole app. */
process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e));
process.on('uncaughtException', (e) => console.error('[uncaughtException]', e));

export function start(port = PORT) {
  getDb();
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(port, '127.0.0.1', () => {
      startQueue();
      resumeImports();
      const p = server.address().port;
      console.log(`Dịch Trang chạy tại http://127.0.0.1:${p}`);
      resolve({ server, port: p, stop: () => { stopQueue(); server.close(); } });
    });
    server.requestTimeout = 0; // long uploads / exports are never cut off
    server.headersTimeout = 0;
  });
}
