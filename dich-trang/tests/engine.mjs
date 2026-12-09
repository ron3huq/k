// End-to-end self-test of the in-app engine, in a real browser (Chromium via Playwright):
// import → 3-step translation (+ strict mode) → integrity → app closed mid-translation & reopened →
// quota pause & auto-resume → flaky API → glossary / edit / versions / find & replace / export / backup / OCR.
// Run after `npm run build`: node tests/engine.mjs   (fake OpenAI-compatible model on localhost; no API key needed)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dichtrang-engine-'));
const WEB = 4181; const FAKE = 5996;
const URL_ = `http://127.0.0.1:${WEB}/`;
const QUOTA = path.join(TMP, 'quota.flag');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
let ok = 0;
const pass = (m) => { ok++; console.log(`  ✔ ${m}`); };
let fake = null;
function startFake(env = {}) {
  fake?.kill();
  fake = spawn(process.execPath, [path.join(ROOT, 'tests/fake-llm.mjs')], { env: { ...process.env, FAKE_PORT: FAKE, FAKE_QUOTA_FILE: QUOTA, ...env }, stdio: 'ignore' });
  procs.push(fake);
  return sleep(400);
}

let browser; let ctx; let page;
const errors = [];
async function openApp() {
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_);
  await page.waitForFunction(() => window.dichTrang);
  await page.evaluate(() => window.dichTrang.api.get('/health'));
}
const call = (method, url, body) => page.evaluate(([m, u, b]) => window.dichTrang.api[m](u, b), [method, url, body]);
const j = (url) => call('get', url);
const book = (id) => j(`/books/${id}`);
async function importFile(file, fields = {}) {
  const b64 = fs.readFileSync(file).toString('base64');
  return page.evaluate(async ([name, data, f]) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    return window.dichTrang.api.upload('/books/import', new File([bytes], name), f);
  }, [path.basename(file), b64, fields]);
}
async function exportSize(url) {
  return page.evaluate(async (u) => { const b = await window.dichTrang.api.get(u); return b.size; }, url);
}
async function waitFor(fn, ms = 60000, label = '') {
  const t = Date.now();
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error(`timeout: ${label}`); await sleep(400); }
}

try {
  procs.push(spawn(process.execPath, [path.join(ROOT, 'tests/serve.mjs'), path.join(ROOT, 'dist'), String(WEB)], { stdio: 'ignore' }));
  await startFake();
  browser = await chromium.launch();
  ctx = await browser.newContext();
  await openApp();
  await call('put', '/settings', { providers: { openai_compatible: { baseUrl: `http://127.0.0.1:${FAKE}/v1`, model: 'fake-model' } }, defaultProvider: 'openai_compatible', queue: { concurrency: 3, chunkWords: 120, maxBackoffMs: 3000, quotaPollMs: 1500 } });

  console.log('1) PDF text + images → 3-step pipeline (vi+en), strict mode');
  const { id: b1 } = await importFile(path.join(FIX, 'images.pdf'), { targets: ['vi', 'en'], strict: 'true', preset: 'western' });
  const done1 = await waitFor(async () => { const b = await book(b1); if (b.status === 'error') throw new Error(JSON.stringify(b.import_report)); return b.status === 'done' && b; }, 90000, 'book1 done');
  assert.equal(done1.integrity.vi.missing, 0); assert.equal(done1.integrity.en.missing, 0);
  assert.equal(done1.integrity.vi.total, 36);
  pass(`all ${done1.integrity.vi.total} paragraphs translated in vi and en (integrity gate 100%)`);
  assert.ok(done1.title_vi); pass(`book profile created, title_vi = "${done1.title_vi}"`);
  const ch1 = await j(`/chapters/${done1.chapterList[0].id}`);
  const imgIdx = ch1.blocks.findIndex((b) => b.type === 'img');
  assert.ok(imgIdx > 0 && ch1.blocks[imgIdx - 1].src.includes('(c1p6)'), 'image after paragraph 6');
  pass('illustration kept at its original position (after paragraph 6 of chapter 1)');
  assert.ok(ch1.blocks.filter((b) => b.type === 'p').every((b) => b.vi.startsWith('VI✓') && b.en.startsWith('EN')));
  pass('step-3 review output is what gets stored');
  const g = await j(`/books/${b1}/glossary`);
  assert.ok(g.terms.some((t) => t.source === 'harbour') && g.terms.some((t) => t.source === 'Elena'));
  assert.ok(g.pronouns.some((p) => p.speaker === 'Marcus' && p.address_term === 'cô'));
  pass(`glossary auto-built (${g.terms.length} terms, ${g.pronouns.length} pronoun pairs)`);

  console.log('2) dropped markers are repaired');
  await startFake({ FAKE_DROP_MARKER: '1' });
  const { id: b2 } = await importFile(path.join(FIX, 'text.pdf'), { targets: ['vi'] });
  const d2 = await waitFor(async () => { const b = await book(b2); return b.status === 'done' && b; }, 60000, 'book2');
  assert.equal(d2.integrity.vi.missing, 0); pass('model dropped a paragraph in every draft → re-translated individually, 0 missing');

  console.log('3) app closed mid-translation → resumes exactly where it stopped');
  await startFake({ FAKE_DELAY_MS: '40' });
  const { id: b3 } = await importFile(path.join(FIX, 'huge-520p.pdf'), { targets: ['vi'] });
  await waitFor(async () => { const b = await book(b3); const t = b.translation?.targets?.vi; return t && t.done >= 8 && b; }, 120000, 'some progress');
  const before = (await j(`/books/${b3}/jobs`)).filter((x) => x.status === 'done');
  const total3 = (await j(`/books/${b3}/jobs`)).length;
  await page.close(); // kills the engine worker abruptly, like closing the app / a crash
  pass(`closed the app with ${before.length}/${total3} chunks done`);
  await sleep(500);
  await openApp();
  const d3 = await waitFor(async () => { const b = await book(b3); return b.status === 'done' && b; }, 240000, 'book3 resume');
  const after = new Map((await j(`/books/${b3}/jobs`)).map((r) => [r.id, r.updated_at]));
  assert.ok(before.every((r) => after.get(r.id) === r.updated_at), 'done chunks untouched');
  assert.equal(d3.integrity.vi.missing, 0);
  pass(`after reopening: queue resumed automatically, finished chunks were not redone, 520-page book 100% translated (${d3.integrity.vi.total} paragraphs)`);

  console.log('4) quota exhausted → "waiting_quota", then auto-resume');
  await startFake();
  const { id: b4 } = await importFile(path.join(FIX, 'text.pdf'), { targets: ['en'] });
  await waitFor(async () => { const b = await book(b4); return (b.translation?.targets?.en?.done || 0) >= 1; }, 60000, 'b4 start');
  fs.writeFileSync(QUOTA, '1');
  await waitFor(async () => { const q = await j('/queue'); return (q.counts.waiting_quota || 0) >= 1; }, 60000, 'waiting_quota');
  assert.equal((await book(b4)).status, 'translating'); pass('jobs parked in waiting_quota (not deleted, not failed)');
  fs.rmSync(QUOTA);
  const d4 = await waitFor(async () => { const b = await book(b4); return b.status === 'done' && b; }, 60000, 'b4 resume');
  assert.equal(d4.integrity.en.missing, 0); pass('API back → translation resumed by itself and completed');

  console.log('5) flaky API (40% 429/503) → infinite backoff, still 100%');
  await startFake({ FAKE_FAIL_RATE: '0.4' });
  const { id: b5 } = await importFile(path.join(FIX, 'text.pdf'), { targets: ['vi'] });
  const d5 = await waitFor(async () => { const b = await book(b5); return b.status === 'done' && b; }, 180000, 'b5');
  assert.equal(d5.integrity.vi.missing, 0); pass('completed despite random 429/503 errors');
  await startFake();

  console.log('6) editor: edit + version history + find&replace + re-translate');
  const chId = done1.chapterList[1].id;
  const ch = await j(`/chapters/${chId}`);
  const edited = ch.blocks.map((b) => ({ id: b.id, type: b.type, text: b.type === 'img' ? undefined : (b.vi || '') }));
  const firstP = edited.find((b) => b.type === 'p'); firstP.text = '<b>Đoạn đã sửa tay</b> bởi người dùng.';
  await call('put', `/chapters/${chId}`, { lang: 'vi', blocks: edited });
  const pb = (await j(`/chapters/${chId}`)).blocks.find((b) => b.id === firstP.id);
  assert.equal(pb.vi, '<b>Đoạn đã sửa tay</b> bởi người dùng.'); assert.ok(pb.vi_ai.startsWith('VI✓'));
  pass('manual edit saved; original AI translation kept locked for reference');
  const vers = await j(`/chapters/${chId}/versions`);
  await call('post', `/versions/${vers[0].id}/restore`);
  assert.ok((await j(`/chapters/${chId}`)).blocks.find((b) => b.id === firstP.id).vi.startsWith('VI✓')); pass('version history restore works');
  const rep = await call('post', `/books/${b1}/replace`, { from: 'Elena', to: 'Ê-lê-na', lang: 'vi' });
  assert.ok(rep.occurrences > 3);
  assert.equal((await j(`/books/${b1}/find?q=Elena&lang=vi`)).length, 0);
  pass(`global find & replace: ${rep.occurrences} occurrences in ${rep.chapters} chapters`);
  const jr = await call('post', '/blocks/retranslate', { bookId: b1, chapterId: chId, blockIds: [firstP.id], instruction: 'hài hước hơn' });
  await waitFor(async () => (await j(`/books/${b1}/jobs`)).some((x) => x.id === jr.jobId && x.status === 'done'), 30000, 'retranslate');
  pass('re-translate a single paragraph with an extra instruction');

  console.log('7) export + backup + search + images');
  for (const f of ['epub', 'docx', 'pdf', 'html']) assert.ok(await exportSize(`/books/${b1}/export?format=${f}&lang=vi`) > 1000, f);
  assert.ok(await exportSize(`/books/${b1}/export?format=epub&lang=bi`) > 1000);
  pass('export EPUB / DOCX / PDF / HTML (+ bilingual EPUB)');
  const zipSize = await exportSize('/backup');
  assert.ok(zipSize > 5000); pass(`backup zip ${Math.round(zipSize / 1024)} KB`);
  const s = await j(`/search?q=${encodeURIComponent('harbour lights')}`); assert.ok(s.passages.length > 0); pass(`full-text search (FTS5): ${s.passages.length} hits`);
  const imgBytes = await page.evaluate(async (rel) => { const u = await window.dichTrang.mediaUrl(rel); return u ? (await (await fetch(u)).blob()).size : 0; }, ch1.blocks[imgIdx].src);
  assert.ok(imgBytes > 1000); pass(`extracted illustration stored on the device (${imgBytes} bytes PNG)`);

  console.log('8) broken inputs never crash the app');
  for (const f of ['empty.pdf', 'corrupt.pdf']) {
    const { id } = await importFile(path.join(FIX, f));
    const b = await waitFor(async () => { const x = await book(id); return x.status === 'error' && x; }, 20000, f);
    assert.ok(b.import_report.error); pass(`${f}: clear error → "${b.import_report.error}"`);
  }
  const { id: b8 } = await importFile(path.join(FIX, 'scanned.pdf'), { autoTranslate: 'false' });
  const d8 = await waitFor(async () => { const x = await book(b8); return x.status !== 'importing' && x; }, 180000, 'ocr');
  assert.equal(d8.status, 'ready', JSON.stringify(d8.import_report)); assert.deepEqual(d8.import_report.ocrPages, [1, 2]);
  const c8 = await j(`/chapters/${d8.chapterList[0].id}`);
  assert.ok(/rain had not stopped/i.test(c8.blocks.map((b) => b.src).join(' ')));
  pass('scanned PDF → OCR fallback extracted the text (offline OCR engine)');
  const { id: b9 } = await importFile(path.join(FIX, 'two-column.pdf'), { autoTranslate: 'false' });
  const d9 = await waitFor(async () => { const x = await book(b9); return x.status === 'ready' && x; }, 20000, '2col');
  const c9 = await j(`/chapters/${d9.chapterList[0].id}`);
  const order = c9.blocks.map((b) => (b.src.match(/^(LEFT|RIGHT)-\d/) || [])[0]).filter(Boolean);
  assert.deepEqual(order.slice(0, 7), ['LEFT-1', 'LEFT-2', 'LEFT-3', 'LEFT-4', 'LEFT-5', 'LEFT-6', 'RIGHT-1']);
  pass('two-column PDF read in the right order');
  const { id: b10 } = await importFile(path.join(FIX, 'sample.txt'), { autoTranslate: 'false' });
  await waitFor(async () => (await book(b10)).status === 'ready', 20000, 'txt'); pass('TXT import');
  assert.ok((await j('/health')).ok); pass('engine still healthy');
  if (errors.length) throw new Error(`page errors: ${errors.join('\n')}`);
  console.log(`\nALL GOOD — ${ok} checks passed`);
} catch (e) {
  console.error('\nFAILED:', e);
  if (errors.length) console.error(errors.slice(0, 10).join('\n'));
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  for (const p of procs) try { p.kill(); } catch { /* */ }
  fs.rmSync(TMP, { recursive: true, force: true });
}
