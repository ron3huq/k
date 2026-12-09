// Visual audit: every page at phone / tablet / desktop. Fails on text running off-screen,
// clipped glyphs, buttons hidden under something else, and menus that open out of sight.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { fileURLToPath } from 'node:url'; import { spawn } from 'node:child_process';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), PORT = 5794;
const srv = spawn(process.execPath, [ROOT + '/tests/serve.mjs', ROOT + '/dist', String(PORT)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch(); let bad = 0;
const check = () => {
  const vis = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && el.closest('[style*="display: none"]') == null; };
  const out = { overflow: [], covered: [], clipped: [] };
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el) || el.closest('[aria-hidden="true"],.overflow-x-auto,[data-scroll-x]')) continue;
    const r = el.getBoundingClientRect();
    const leafText = el.children.length === 0 && el.innerText?.trim();
    if (leafText && (r.right > innerWidth + 1 || r.left < -1)) out.overflow.push(leafText.slice(0, 40));
    if (leafText) { const s = getComputedStyle(el); if ((s.overflow === 'hidden' || s.overflowY === 'hidden') && !/clamp|truncate/.test(el.className) && el.scrollHeight > el.clientHeight + 2) out.clipped.push(leafText.slice(0, 40)); }
    if (el.matches('button,a[href],input,select,textarea') && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && getComputedStyle(el).pointerEvents !== 'none') {
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (t && !el.contains(t) && !t.contains(el)) out.covered.push((el.innerText || el.getAttribute('aria-label') || el.placeholder || el.tagName).trim().slice(0, 30) + ' ← ' + (t.innerText || t.tagName).trim().slice(0, 20));
    }
  }
  return out;
};
for (const [w, h] of [[360, 760], [768, 1000], [1360, 860]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/?noonboard#/`); await p.waitForTimeout(1200);
  const id = await p.evaluate(() => window.dichTrang.api.post('/books/sample').then((r) => r.id));
  const book = await p.evaluate((i) => window.dichTrang.api.get('/books/' + i), id);
  const ch = book.chapterList[0].id;
  for (const route of ['/', '/studio', '/queue', '/stats', '/settings', `/book/${id}`, `/read/${id}/${ch}`, `/edit/${id}/${ch}`]) {
    await p.goto(`http://localhost:${PORT}/?noonboard#${route}`); await p.waitForTimeout(1300);
    const r = await p.evaluate(check);
    for (const k of ['overflow', 'covered', 'clipped']) if (r[k].length) { bad++; console.log(`✗ ${w} ${route} ${k}:`, [...new Set(r[k])].slice(0, 8)); }
  }
  // Editor "Trợ lý AI" menu must open fully visible and on top.
  await p.goto(`http://localhost:${PORT}/?noonboard#/edit/${id}/${ch}`); await p.waitForTimeout(1300);
  const ai = p.getByTestId('ai-menu');
  if (await ai.isVisible()) {
    await p.locator('[contenteditable][data-key]').first().click();
    await ai.click(); await p.waitForTimeout(300);
    const items = await p.evaluate(() => { const pop = document.querySelector('[data-popover]'); if (!pop) return 'no popover'; return [...pop.querySelectorAll('button')].filter((x) => !x.disabled).map((x) => { const r = x.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.bottom <= innerHeight && r.right <= innerWidth && r.left >= 0 && x.contains(t) ? null : x.innerText; }).filter(Boolean); });
    if (items === 'no popover' || items.length) { bad++; console.log(`✗ ${w} AI menu hidden:`, items); }
  } else { bad++; console.log(`✗ ${w} AI menu button not visible`); }
  if (errs.length) { bad++; console.log(`✗ ${w} errors`, errs); }
  await p.close();
}
await b.close(); srv.kill();
console.log(bad ? `AUDIT: ${bad} problem(s)` : 'AUDIT: ALL CLEAN'); process.exit(bad ? 1 : 0);
