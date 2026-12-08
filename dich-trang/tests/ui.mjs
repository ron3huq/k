// UI self-test in a real browser (Playwright/Chromium): library → book → reader (progress persists) →
// selection highlight → editor (edit, save, version history, restore) → Theme Studio (theme persists across restart).
// Run after `npm run build`: node tests/ui.mjs   (uses the fake model from tests/fake-llm.mjs; no API key needed)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
// Playwright is not a project dependency: use the copy installed in the environment (npm i -D playwright to run locally).
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dichtrang-ui-'));
const SHOTS = process.env.SHOTS || path.join(TMP, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const PORT = 5182; const FAKE = 5997;
const URL_ = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const procs = [];
let ok = 0;
const pass = (m) => { ok++; console.log(`  ✔ ${m}`); };
const env = { ...process.env, PORT, DICHTRANG_DATA_DIR: path.join(TMP, 'data') };
const startApp = () => { const p = spawn(process.execPath, [path.join(ROOT, 'server/index.js')], { env, stdio: 'ignore' }); procs.push(p); return p; };
const api = async (u, o = {}) => (await fetch(`${URL_}/api${u}`, { headers: { 'content-type': 'application/json' }, ...o, body: o.body ? JSON.stringify(o.body) : undefined })).json();
async function waitUp() { for (let i = 0; i < 100; i++) { try { if ((await fetch(`${URL_}/api/health`)).ok) return; } catch { /* */ } await sleep(150); } throw new Error('app did not start'); }
async function waitFor(fn, ms = 60000) { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('timeout'); await sleep(300); } }

const errors = [];
let browser;
try {
  if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) throw new Error('Run `npm run build` first');
  procs.push(spawn(process.execPath, [path.join(ROOT, 'tests/fake-llm.mjs')], { env: { ...process.env, FAKE_PORT: FAKE }, stdio: 'ignore' }));
  let app = startApp(); await waitUp();
  await api('/settings', { method: 'PUT', body: { providers: { openai_compatible: { baseUrl: `http://127.0.0.1:${FAKE}/v1`, model: 'fake-model' } }, defaultProvider: 'openai_compatible', queue: { chunkWords: 150 } } });
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(path.join(ROOT, 'tests/fixtures/images.pdf'))]), 'images.pdf');
  fd.append('targets', JSON.stringify(['vi', 'en']));
  const { id } = await (await fetch(`${URL_}/api/books/import`, { method: 'POST', body: fd })).json();
  await waitFor(async () => (await api(`/books/${id}`)).status === 'done');
  pass('sách mẫu đã nhập và dịch xong (vi + en)');

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.stack || e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

  // Library
  await page.goto(URL_);
  await page.getByText('Thư viện').first().waitFor();
  await page.waitForSelector(`a[href="#/book/${id}"]`);
  await page.screenshot({ path: path.join(SHOTS, '1-library.png') });
  pass('Thư viện hiển thị sách');

  // Book page
  await page.click(`a[href="#/book/${id}"] >> nth=0`);
  await page.waitForURL(/#\/book\//);
  await page.screenshot({ path: path.join(SHOTS, '2-book.png') });
  pass('Trang chi tiết sách mở được');

  // Reader
  const b = await api(`/books/${id}`);
  const ch1 = b.chapterList[0].id; const ch2 = b.chapterList[1]?.id;
  await page.goto(`${URL_}/#/read/${id}/${ch1}`);
  await page.waitForSelector('.prose-reader [data-block]');
  const paraText = await page.locator('.prose-reader p[data-block]').first().innerText();
  assert.match(paraText, /\S/);
  const imgs = await page.locator('.prose-reader img').count();
  assert.ok(imgs >= 1, 'ảnh phải hiển thị trong trình đọc');
  await page.screenshot({ path: path.join(SHOTS, '3-reader.png') });
  pass(`Trình đọc hiển thị bản dịch và ${imgs} ảnh đúng chỗ`);

  // lightbox
  await page.locator('.prose-reader img').first().click();
  await page.waitForSelector('.fixed.inset-0 img');
  await page.keyboard.press('Escape');
  pass('Lightbox ảnh hoạt động');

  // highlight via selection toolbar
  const p0 = page.locator('.prose-reader p[data-block]').first();
  await p0.scrollIntoViewIfNeeded(); await sleep(600);
  await p0.evaluate((el) => { const r = document.createRange(); const t = el.firstChild; r.setStart(t, 0); r.setEnd(t, Math.min(12, t.textContent.length)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
  await p0.dispatchEvent('mouseup');
  await page.locator('button[title="Đánh dấu"]').first().click();
  await page.waitForSelector('.prose-reader mark.hl-amber');
  pass('Đánh dấu (highlight) từ thanh công cụ chọn chữ');

  // bilingual
  await page.keyboard.press('b');
  await page.waitForSelector('.prose-reader .grid.grid-cols-2');
  await page.screenshot({ path: path.join(SHOTS, '4-bilingual.png') });
  await page.keyboard.press('b'); await page.keyboard.press('b');
  pass('Chế độ song ngữ (phím B)');

  // next chapter + progress persisted
  if (ch2) {
    await page.keyboard.press('ArrowRight');
    await page.waitForURL(new RegExp(`/read/${id}/${ch2}`));
    await page.waitForSelector('.prose-reader [data-block]');
    await page.evaluate(() => { const el = document.querySelector('.paper-grain'); el.scrollTop = (el.scrollHeight - el.clientHeight) * 0.5; el.dispatchEvent(new Event('scroll')); });
    await sleep(1200);
    const prog = (await api(`/books/${id}`)).reading;
    assert.equal(prog.chapter_id, ch2);
    pass('Chuyển chương bằng phím → và tiến độ đọc được lưu');
  }

  // Editor
  await page.goto(`${URL_}/#/edit/${id}/${ch1}`);
  await page.waitForSelector('[contenteditable]');
  const ed = page.locator('[contenteditable]').first();
  await ed.click(); await page.keyboard.press('End'); await page.keyboard.type(' — ĐÃ SỬA TAY');
  await page.getByRole('button', { name: 'Lưu' }).click();
  await page.getByRole('button', { name: 'Đã lưu' }).waitFor();
  const after = await api(`/chapters/${ch1}`);
  assert.ok(after.blocks.some((x) => (x.vi || '').includes('ĐÃ SỬA TAY')));
  assert.ok(after.blocks.some((x) => x.vi_ai && !x.vi_ai.includes('ĐÃ SỬA TAY')), 'bản AI gốc phải được giữ');
  pass('Biên tập: sửa đoạn, lưu, bản AI gốc vẫn khoá');
  await page.getByRole('button', { name: 'So sánh' }).click();
  await page.screenshot({ path: path.join(SHOTS, '5-editor-compare.png') });
  await page.getByRole('button', { name: 'Lịch sử' }).click();
  await page.getByText('Tự động lưu trước khi sửa').first().click();
  await page.getByRole('button', { name: 'Khôi phục phiên bản này' }).click();
  await waitFor(async () => !(await api(`/chapters/${ch1}`)).blocks.some((x) => (x.vi || '').includes('ĐÃ SỬA TAY')), 8000);
  pass('Lịch sử phiên bản: xem diff và khôi phục');

  // Theme Studio → persists across a full server restart and new browser context
  await page.goto(`${URL_}/#/settings`);
  await page.getByRole('button', { name: 'Theme Studio' }).click();
  await page.getByRole('button', { name: /Đêm xanh than/ }).first().click();
  await sleep(900);
  await page.screenshot({ path: path.join(SHOTS, '6-theme.png') });
  app.kill('SIGKILL'); await sleep(400); app = startApp(); await waitUp();
  const page2 = await (await browser.newContext({ viewport: { width: 1360, height: 860 } })).newPage();
  await page2.goto(URL_); await sleep(1500);
  const bg = await page2.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  assert.equal(bg, '18 24 34');
  await page2.screenshot({ path: path.join(SHOTS, '7-library-dark.png') });
  pass('Chủ đề được lưu bền vững qua khởi động lại (cả máy chủ lẫn trình duyệt mới)');

  // other pages render
  for (const [route, text] of [['/queue', 'Hàng đợi dịch'], ['/stats', 'Hành trình đọc'], ['/studio', 'Xưởng viết']]) {
    await page2.goto(`${URL_}/#${route}`); await page2.getByRole('heading', { name: text }).waitFor();
  }
  await page2.screenshot({ path: path.join(SHOTS, '8-stats.png') });
  pass('Hàng đợi, Thống kê, Xưởng viết hiển thị');

  // Writing studio: new work → write → save
  await page2.goto(`${URL_}/#/studio`);
  await page2.getByRole('button', { name: /Tác phẩm mới|Viết tác phẩm đầu tiên/ }).first().click();
  await page2.locator('input').first().fill('Truyện thử nghiệm');
  await page2.getByRole('button', { name: 'Bắt đầu viết' }).click();
  await page2.waitForSelector('[contenteditable]');
  await page2.locator('[contenteditable]').first().click();
  await page2.keyboard.type('Đêm ấy trăng rất sáng.');
  await page2.getByRole('button', { name: 'Lưu' }).click();
  await page2.getByRole('button', { name: 'Đã lưu' }).waitFor();
  await page2.screenshot({ path: path.join(SHOTS, '9-studio.png') });
  pass('Xưởng viết: tạo tác phẩm và lưu chương');

  await browser.close();
  const real = errors.filter((e) => !/favicon|EventSource|net::ERR/.test(e));
  if (real.length) { console.log(real.join('\n')); throw new Error(`${real.length} lỗi JavaScript trên trang`); }
  pass('Không có lỗi JavaScript trên trang');
  console.log(`\nUI OK — ${ok} checks passed. Screenshots: ${SHOTS}`);
} catch (e) {
  console.error('\n✘ UI TEST FAILED:', e);
  if (errors.length) console.error(errors.slice(0, 20).join('\n'));
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  for (const p of procs) p.kill('SIGKILL');
}
