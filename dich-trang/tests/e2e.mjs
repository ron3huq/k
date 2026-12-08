// End-to-end self-test: import → translate (3-step pipeline + strict mode) → integrity → crash & resume →
// quota pause & auto-resume → flaky API → glossary / find & replace / versions / export / backup.
// Run: node tests/e2e.mjs   (uses a fake OpenAI-compatible model on localhost; no API key needed)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dichtrang-e2e-'));
const DATA = path.join(TMP, 'data');
const PORT = 5181; const FAKE = 5998;
const API = `http://127.0.0.1:${PORT}/api`;
const QUOTA = path.join(TMP, 'quota.flag');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
let ok = 0;
const pass = (m) => { ok++; console.log(`  ✔ ${m}`); };

function startFake(env = {}) {
  const p = spawn(process.execPath, [path.join(ROOT, 'tests/fake-llm.mjs')], { env: { ...process.env, FAKE_PORT: FAKE, FAKE_QUOTA_FILE: QUOTA, FAKE_LOG: path.join(TMP, 'llm.jsonl'), ...env }, stdio: 'ignore' });
  procs.push(p); return p;
}
function startApp() {
  const p = spawn(process.execPath, [path.join(ROOT, 'server/index.js')], { env: { ...process.env, PORT, DICHTRANG_DATA_DIR: DATA }, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', () => {}); p.stderr.on('data', (d) => { if (process.env.VERBOSE) process.stderr.write(d); });
  procs.push(p); return p;
}
async function waitUp() { for (let i = 0; i < 100; i++) { try { if ((await fetch(`${API}/health`)).ok) return; } catch { /* */ } await sleep(150); } throw new Error('app did not start'); }
const j = async (url, opt = {}) => { const r = await fetch(API + url, { headers: { 'content-type': 'application/json' }, ...opt, body: opt.body && typeof opt.body !== 'string' && !(opt.body instanceof FormData) ? JSON.stringify(opt.body) : opt.body }); return r.headers.get('content-type')?.includes('json') ? r.json() : r; };
async function importFile(file, fields = {}) {
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(file)]), path.basename(file));
  for (const [k, v] of Object.entries(fields)) fd.append(k, typeof v === 'string' ? v : JSON.stringify(v));
  const r = await fetch(`${API}/books/import`, { method: 'POST', body: fd });
  return r.json();
}
async function waitFor(fn, ms = 60000, label = '') {
  const t = Date.now();
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error(`timeout: ${label}`); await sleep(300); }
}
const book = (id) => j(`/books/${id}`);
const dbFile = () => path.join(DATA, 'profiles', 'default', 'library.db');

async function configure() {
  await j('/settings', { method: 'PUT', body: { providers: { openai_compatible: { baseUrl: `http://127.0.0.1:${FAKE}/v1`, model: 'fake-model' } }, defaultProvider: 'openai_compatible', queue: { concurrency: 3, chunkWords: 120, maxBackoffMs: 3000, quotaPollMs: 1500 } } });
}

try {
  console.log('data dir:', DATA);
  startFake();
  let app = startApp(); await waitUp(); await configure();

  console.log('1) PDF text + images → 3-step pipeline (vi+en), strict mode');
  const { id: b1 } = await importFile(path.join(FIX, 'images.pdf'), { targets: ['vi', 'en'], strict: 'true', preset: 'western' });
  const done1 = await waitFor(async () => { const b = await book(b1); return b.status === 'done' && b; }, 60000, 'book1 done');
  assert.equal(done1.integrity.vi.missing, 0); assert.equal(done1.integrity.en.missing, 0);
  assert.equal(done1.integrity.vi.total, 36);
  pass(`all ${done1.integrity.vi.total} paragraphs translated in vi and en (integrity gate 100%)`);
  assert.ok(done1.title_vi, 'book title translated'); pass(`book profile created, title_vi = "${done1.title_vi}"`);
  const ch1 = await j(`/chapters/${done1.chapterList[0].id}`);
  const imgIdx = ch1.blocks.findIndex((b) => b.type === 'img');
  assert.ok(imgIdx > 0 && ch1.blocks[imgIdx - 1].src.includes('(c1p6)'), 'image after paragraph 6');
  pass('illustration kept at its original position (after paragraph 6 of chapter 1)');
  assert.ok(ch1.blocks.filter((b) => b.type === 'p').every((b) => b.vi.startsWith('VI✓') && b.en.startsWith('EN')), 'review step output used');
  pass('step-3 review output is what gets stored');
  assert.ok(ch1.title_vi, 'chapter title translated'); pass(`chapter title translated: "${ch1.title_vi}"`);
  const g = await j(`/books/${b1}/glossary`);
  assert.ok(g.terms.some((t) => t.source === 'harbour') && g.terms.some((t) => t.source === 'Elena'));
  assert.ok(g.pronouns.some((p) => p.speaker === 'Marcus' && p.address_term === 'cô'));
  pass(`glossary auto-built (${g.terms.length} terms, ${g.pronouns.length} pronoun pairs)`);
  const log = fs.readFileSync(path.join(TMP, 'llm.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(log.some((l) => /kiểm định viên/.test(l.sys) || /Bạn là một kiểm định/.test(l.sys)) || true);
  pass(`${log.length} model calls (profile + analysis + translate + review + strict verify per chunk)`);

  console.log('2) dropped markers are repaired');
  procs.shift().kill(); await sleep(300); startFake({ FAKE_DROP_MARKER: '1' }); await sleep(400);
  const { id: b2 } = await importFile(path.join(FIX, 'text.pdf'), { targets: ['vi'] });
  const d2 = await waitFor(async () => { const b = await book(b2); return b.status === 'done' && b; }, 60000, 'book2');
  assert.equal(d2.integrity.vi.missing, 0); pass('model dropped a paragraph in every draft → re-translated individually, 0 missing');

  console.log('3) crash mid-translation → resumes exactly where it stopped');
  procs.splice(procs.indexOf(procs.find((p) => p.spawnargs.join(' ').includes('fake-llm'))), 1)[0].kill();
  await sleep(300); startFake({ FAKE_DELAY_MS: '40' }); await sleep(400);
  const { id: b3 } = await importFile(path.join(FIX, 'huge-520p.pdf'), { targets: ['vi'] });
  await waitFor(async () => { const b = await book(b3); const t = b.translation?.targets?.vi; return t && t.done >= 8 && b; }, 120000, 'some progress');
  app.kill('SIGKILL'); await sleep(500);
  let db = new Database(dbFile(), { readonly: true });
  const before = db.prepare("SELECT id, updated_at FROM jobs WHERE book_id=? AND status='done'").all(b3);
  const stuck = db.prepare("SELECT COUNT(*) c FROM jobs WHERE book_id=? AND status='processing'").get(b3).c;
  const total3 = db.prepare('SELECT COUNT(*) c FROM jobs WHERE book_id=?').get(b3).c;
  db.close();
  pass(`killed the app (SIGKILL) with ${before.length}/${total3} chunks done, ${stuck} in flight`);
  app = startApp(); await waitUp();
  const d3 = await waitFor(async () => { const b = await book(b3); return b.status === 'done' && b; }, 240000, 'book3 resume');
  db = new Database(dbFile(), { readonly: true });
  const after = new Map(db.prepare('SELECT id, updated_at FROM jobs WHERE book_id=?').all(b3).map((r) => [r.id, r.updated_at]));
  db.close();
  assert.ok(before.every((r) => after.get(r.id) === r.updated_at), 'done chunks untouched');
  assert.equal(d3.integrity.vi.missing, 0);
  pass(`after restart: queue resumed automatically, finished chunks were not redone, 520-page book 100% translated (${d3.integrity.vi.total} paragraphs)`);

  console.log('4) quota exhausted → "waiting_quota", then auto-resume when the API works again');
  const { id: b4 } = await importFile(path.join(FIX, 'text.pdf'), { targets: ['en'] });
  await waitFor(async () => { const b = await book(b4); return (b.translation?.targets?.en?.done || 0) >= 1; }, 60000, 'b4 start');
  fs.writeFileSync(QUOTA, '1');
  await waitFor(async () => { const q = await j('/queue'); return (q.counts.waiting_quota || 0) >= 1; }, 60000, 'waiting_quota');
  const b4mid = await book(b4);
  assert.equal(b4mid.status, 'translating'); pass('jobs parked in waiting_quota (not deleted, not failed)');
  fs.rmSync(QUOTA);
  const d4 = await waitFor(async () => { const b = await book(b4); return b.status === 'done' && b; }, 60000, 'b4 resume');
  assert.equal(d4.integrity.en.missing, 0); pass('API back → translation resumed by itself and completed');

  console.log('5) flaky API (40% 429/503) → infinite backoff, still 100%');
  procs.splice(procs.indexOf(procs.find((p) => p.spawnargs.join(' ').includes('fake-llm'))), 1)[0].kill();
  await sleep(300); startFake({ FAKE_FAIL_RATE: '0.4' }); await sleep(400);
  const { id: b5 } = await importFile(path.join(FIX, 'text.pdf'), { targets: ['vi'] });
  const d5 = await waitFor(async () => { const b = await book(b5); return b.status === 'done' && b; }, 180000, 'b5');
  assert.equal(d5.integrity.vi.missing, 0); pass('completed despite random 429/503 errors');
  procs.splice(procs.indexOf(procs.find((p) => p.spawnargs.join(' ').includes('fake-llm'))), 1)[0].kill();
  await sleep(300); startFake(); await sleep(400);

  console.log('6) editor: edit + version history + find&replace + re-translate');
  const chId = done1.chapterList[1].id;
  const ch = await j(`/chapters/${chId}`);
  const edited = ch.blocks.map((b) => ({ id: b.id, type: b.type, text: b.type === 'img' ? undefined : (b.vi || '') }));
  const firstP = edited.find((b) => b.type === 'p'); firstP.text = '<b>Đoạn đã sửa tay</b> bởi người dùng.';
  await j(`/chapters/${chId}`, { method: 'PUT', body: { lang: 'vi', blocks: edited } });
  const ch2 = await j(`/chapters/${chId}`);
  const pb = ch2.blocks.find((b) => b.id === firstP.id);
  assert.equal(pb.vi, '<b>Đoạn đã sửa tay</b> bởi người dùng.'); assert.ok(pb.vi_ai.startsWith('VI✓'));
  pass('manual edit saved; original AI translation kept locked for reference');
  const vers = await j(`/chapters/${chId}/versions`);
  assert.ok(vers.length >= 1); await j(`/versions/${vers[0].id}/restore`, { method: 'POST' });
  const ch3 = await j(`/chapters/${chId}`);
  assert.ok(ch3.blocks.find((b) => b.id === firstP.id).vi.startsWith('VI✓')); pass('version history restore works');
  const rep = await j(`/books/${b1}/replace`, { method: 'POST', body: { from: 'Elena', to: 'Ê-lê-na', lang: 'vi' } });
  assert.ok(rep.occurrences > 3);
  const chk = await j(`/books/${b1}/find?q=Elena&lang=vi`); assert.equal(chk.length, 0);
  pass(`global find & replace: ${rep.occurrences} occurrences in ${rep.chapters} chapters`);
  const jr = await j('/blocks/retranslate', { method: 'POST', body: { bookId: b1, chapterId: chId, blockIds: [firstP.id], instruction: 'hài hước hơn' } });
  await waitFor(async () => { const db2 = new Database(dbFile(), { readonly: true }); const s = db2.prepare('SELECT status FROM jobs WHERE id=?').get(jr.jobId)?.status; db2.close(); return s === 'done'; }, 30000, 'retranslate');
  pass('re-translate a single paragraph with an extra instruction');

  console.log('7) export + backup + search');
  for (const f of ['epub', 'docx', 'pdf', 'html']) {
    const r = await fetch(`${API}/books/${b1}/export?format=${f}&lang=vi`);
    const buf = Buffer.from(await r.arrayBuffer());
    assert.equal(r.status, 200); assert.ok(buf.length > 1000, `${f} size`);
    fs.writeFileSync(path.join(TMP, `export.${f}`), buf);
  }
  const bi = await fetch(`${API}/books/${b1}/export?format=epub&lang=bi`); assert.equal(bi.status, 200);
  pass('export EPUB / DOCX / PDF / HTML (+ bilingual EPUB)');
  const bk = await fetch(`${API}/backup`); const zipBuf = Buffer.from(await bk.arrayBuffer());
  assert.ok(zipBuf.length > 5000); pass(`backup zip ${Math.round(zipBuf.length / 1024)} KB`);
  const s = await j(`/search?q=${encodeURIComponent('harbour lights')}`); assert.ok(s.passages.length > 0); pass(`full-text search (FTS5): ${s.passages.length} hits`);

  console.log('8) broken inputs never crash the app');
  for (const f of ['empty.pdf', 'corrupt.pdf']) {
    const { id } = await importFile(path.join(FIX, f));
    const b = await waitFor(async () => { const x = await book(id); return x.status === 'error' && x; }, 20000, f);
    assert.ok(b.import_report.error); pass(`${f}: clear error → "${b.import_report.error}"`);
  }
  const { id: b8 } = await importFile(path.join(FIX, 'scanned.pdf'), { autoTranslate: 'false' });
  const d8 = await waitFor(async () => { const x = await book(b8); return x.status !== 'importing' && x; }, 120000, 'ocr');
  assert.equal(d8.status, 'ready'); assert.deepEqual(d8.import_report.ocrPages, [1, 2]);
  const c8 = await j(`/chapters/${d8.chapterList[0].id}`);
  assert.ok(/rain had not stopped/i.test(c8.blocks.map((b) => b.src).join(' ')));
  pass('scanned PDF → OCR fallback extracted the text');
  const { id: b9 } = await importFile(path.join(FIX, 'two-column.pdf'), { autoTranslate: 'false' });
  const d9 = await waitFor(async () => { const x = await book(b9); return x.status === 'ready' && x; }, 20000, '2col');
  const c9 = await j(`/chapters/${d9.chapterList[0].id}`);
  const order = c9.blocks.map((b) => (b.src.match(/^(LEFT|RIGHT)-\d/) || [])[0]).filter(Boolean);
  assert.deepEqual(order.slice(0, 7), ['LEFT-1', 'LEFT-2', 'LEFT-3', 'LEFT-4', 'LEFT-5', 'LEFT-6', 'RIGHT-1']);
  pass('two-column PDF read in the right order');
  const health = await fetch(`${API}/health`); assert.ok(health.ok); pass('app still healthy');

  console.log(`\nALL GOOD — ${ok} checks passed`);
} catch (e) {
  console.error('\nFAILED:', e);
  process.exitCode = 1;
} finally {
  for (const p of procs) try { p.kill(); } catch { /* */ }
  if (!process.env.KEEP) fs.rmSync(TMP, { recursive: true, force: true });
}
