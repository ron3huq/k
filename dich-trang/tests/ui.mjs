// UI self-test in a real browser: first-run welcome, backgrounds (built-in + custom upload),
// colors following the background, sample story in the reader, phone layout, no page errors.
// Run after `npm run build`: node tests/ui.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PORT = 4182; const URL_ = `http://127.0.0.1:${PORT}/`;
const srv = spawn(process.execPath, [path.join(ROOT, 'tests/serve.mjs'), path.join(ROOT, 'dist'), String(PORT)], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0; const pass = (m) => { ok++; console.log(`  ✔ ${m}`); };
const errors = [];
const browser = await chromium.launch();
try {
  await sleep(400);
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_);

  console.log('1) first-run welcome');
  await page.getByTestId('onboarding').waitFor();
  pass('welcome screen shown on first start');
  await page.locator('[data-scene="neon"]').click();
  await sleep(300);
  const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  assert.equal(accent, '255 63 164'); pass('picking “Thành phố Neon” recolors the whole app (accent = neon pink)');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await page.getByRole('button', { name: 'Để sau' }).click();
  await page.getByTestId('onboarding').getByRole('button', { name: /Đọc thử truyện mẫu/ }).click();
  await page.waitForURL(/#\/read\/\d+/);
  await page.getByText('Ngọn đèn cuối cùng').first().waitFor();
  pass('sample story opens in the reader without any AI key');
  const article = await page.locator('article').evaluate((el) => getComputedStyle(el).backdropFilter || getComputedStyle(el).webkitBackdropFilter);
  assert.match(article, /blur/); pass('reading page is frosted glass over the animated background');
  const moving = await page.evaluate(async () => {
    const c = document.querySelector('canvas'); const a = c.toDataURL(); await new Promise((r) => setTimeout(r, 400)); return a !== c.toDataURL();
  });
  assert.ok(moving); pass('background is animated');
  await page.keyboard.press('m');
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith('dt.bm.') && JSON.parse(localStorage[k]).length === 1));
  pass('bookmark saved with one key press (M)');
  const sc = page.locator('div.overflow-y-auto:visible').first();
  const before = await sc.evaluate((el) => el.scrollTop);
  await page.keyboard.press('a'); await sleep(1500);
  assert.ok((await sc.evaluate((el) => el.scrollTop)) > before + 20); pass('auto-scroll moves the page by itself (A)');
  await page.keyboard.press('a');

  console.log('2) settings → backgrounds');
  await page.goto(`${URL_}#/settings`);
  await page.locator('[data-scene="sakura"]').click();
  await sleep(300);
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '226 72 125');
  pass('switching to “Mùa hoa anh đào” changes colors live');
  const png = path.join(os.tmpdir(), 'dt-bg.png');
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANBAEBwT8+mQAAAABJRU5ErkJggg==', 'base64'));
  await page.locator('input[type=file][accept^="image"]').setInputFiles(png);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('dt.ui') || '{}').scene === 'custom');
  await page.locator('img.kenburns, img.h-full').first().waitFor();
  pass('custom background image uploaded, stored on the device and applied');
  await page.reload();
  await page.locator('img.kenburns').first().waitFor();
  assert.equal(await page.getByTestId('onboarding').count(), 0);
  pass('custom background and finished welcome survive a restart');

  console.log('3) phone layout');
  const m = await browser.newContext({ ...devices['iPhone 13'] });
  const mp = await m.newPage(); mp.on('pageerror', (e) => errors.push(e.message));
  await mp.goto(`${URL_}?noonboard`);
  await mp.getByRole('button', { name: 'Thêm truyện' }).last().waitFor();
  const bar = await mp.locator('nav.fixed').boundingBox();
  assert.ok(bar && bar.y > mp.viewportSize().height * 0.7); pass('bottom tab bar with a big “+” button on phones');
  assert.equal(await mp.locator('aside').isVisible(), false); pass('desktop sidebar hidden on phones');

  assert.deepEqual(errors, []); pass('no errors on any page');
  console.log(`\nALL GOOD — ${ok} checks passed`);
} catch (e) {
  console.error('\nFAILED:', e, errors); process.exitCode = 1;
} finally { await browser.close(); srv.kill(); }
