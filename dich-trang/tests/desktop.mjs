// Drives the real desktop (Electron) app: launch → studio → paste chapter → tabs → restart → data still there.
import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process'; import fs from 'node:fs';
const SS = os.tmpdir() + '/';
const HOME = fs.mkdtempSync(os.tmpdir() + '/tuhulib-pc-');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function launch() {
  const p = spawn('xvfb-run', ['-a', '-s', '-screen 0 1440x900x24', 'node_modules/.bin/electron', '--no-sandbox', '--remote-debugging-port=9333', '.'], { env: { ...process.env, HOME, XDG_CONFIG_HOME: HOME + '/.config' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = ''; p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 60; i++) { if (p.exitCode != null) break; try { const r = await fetch('http://127.0.0.1:9333/json/version'); if (r.ok) break; } catch {} await sleep(500); }
  const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
  let page; for (let i = 0; i < 40 && !page; i++) { page = b.contexts()[0]?.pages().find((x) => x.url().startsWith('app://')); if (!page) await sleep(300); }
  return { p, b, page, log: () => log };
}
let { p, b, page, log } = await launch();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.waitForFunction(() => window.dichTrang, null, { timeout: 30000 });
console.log('title:', await page.title(), '| url:', page.url());
await sleep(1500);
await page.screenshot({ path: SS + 'pc-1-start.png' });
// skip onboarding
console.log('onboarding shown on first start:', await page.getByTestId('onboarding').isVisible().catch(() => false));
await page.goto('app://dichtrang/index.html?noonboard#/studio'); await page.waitForFunction(() => window.dichTrang); await sleep(1500);
await page.getByTestId('new-work').click();
await page.fill('input[placeholder^="Ví dụ: Người"]', 'Truyện thử PC');
await page.getByTestId('save-work').click(); await sleep(1500);
console.log('after create url:', page.url());
await page.evaluate(() => (location.hash = '#/studio')); await sleep(800);
await page.getByTestId('paste-chapter').click();
await page.getByTestId('paste-text').fill('Dòng một.\nDòng hai có ﬁ.');
await page.getByTestId('save-chapter').click(); await sleep(1000);
await page.screenshot({ path: SS + 'pc-2-studio.png' });
for (const h of ['#/', '#/queue', '#/stats', '#/settings', '#/studio']) { await page.evaluate((x) => (location.hash = x), h); await sleep(400); }
const before = await page.evaluate(() => window.dichTrang.api.get('/books'));
console.log('books before restart:', before.map((x) => `${x.title}(${x.chapters} ch)`).join(', '));
await b.close().catch(() => {}); try { process.kill(-p.pid, 'SIGTERM'); } catch {} await sleep(3000);
({ p, b, page, log } = await launch());
await page.waitForFunction(() => window.dichTrang, null, { timeout: 30000 }); await sleep(1000);
const after = await page.evaluate(() => window.dichTrang.api.get('/books'));
console.log('books after restart:', after.map((x) => `${x.title}(${x.chapters} ch)`).join(', '));
await page.evaluate(() => (location.hash = '#/studio')); await sleep(1200);
await page.screenshot({ path: SS + 'pc-3-restart.png' });
console.log('userData dir:', fs.readdirSync(HOME + '/.config').join(', '));
console.log('errors:', errs.length ? errs : 'none');
await b.close().catch(() => {}); try { process.kill(-p.pid, 'SIGTERM'); } catch {}
process.exit(0);
