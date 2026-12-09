// Free-translation guarantees, in a real browser with the real app:
//  • Settings: paste several Gemini keys at once → each is tested; only working ones are saved.
//  • A stored, retired model ("gemini-2.5-flash … no longer available") is skipped automatically.
//  • A key that is out of free requests is rested and the next key translates — the book finishes.
// Gemini is simulated (requests are answered by the local fake model); run after `npm run build`.
import { spawn } from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const WEB = 4191; const FAKE = 5997;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pass = (m) => console.log(`  ✔ ${m}`);
const srv = spawn(process.execPath, [path.join(ROOT, 'tests/serve.mjs'), path.join(ROOT, 'dist'), String(WEB)], { stdio: 'ignore' });
const fake = spawn(process.execPath, [path.join(ROOT, 'tests/fake-llm.mjs')], { env: { ...process.env, FAKE_PORT: FAKE }, stdio: 'ignore' });
await sleep(800);
const K_OK = 'AIzaGOOD_key_0000000001'; const K_TIRED = 'AIzaTIRED_key_000000002'; const K_BAD = 'sk-wrong-service-key-03';
const used = { [K_OK]: 0, [K_TIRED]: 0 };
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const req = route.request(); const key = req.headers()['x-goog-api-key']; const url = req.url();
    const json = (status, o) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (key !== K_OK && key !== K_TIRED) return json(400, { error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } });
    if (url.includes('/models?')) return json(200, { models: ['gemini-2.5-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'].map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) });
    if (url.includes('gemini-2.5-flash:')) return json(404, { error: { code: 404, message: 'This model models/gemini-2.5-flash is no longer available to new users.', status: 'NOT_FOUND' } });
    used[key]++;
    const b = JSON.parse(req.postData());
    if (key === K_TIRED && !b.contents[0].parts[0].text.includes('Nói "ok"')) return json(429, { error: { code: 429, message: 'You exceeded your current free quota.', status: 'RESOURCE_EXHAUSTED' } });
    // answer with the local fake model, converted from / to Gemini's format
    const r = await fetch(`http://127.0.0.1:${FAKE}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'fake', messages: [{ role: 'system', content: b.systemInstruction.parts[0].text }, ...b.contents.map((c) => ({ role: c.role === 'model' ? 'assistant' : 'user', content: c.parts[0].text }))] }) });
    const d = await r.json();
    return json(200, { candidates: [{ content: { parts: [{ text: d.choices[0].message.content }] }, finishReason: 'STOP' }] });
  });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${WEB}/?noonboard#/settings?s=ai`);
  await page.waitForFunction(() => window.dichTrang);
  // an old install that saved the retired model name
  await page.evaluate(() => window.dichTrang.api.put('/settings', { providers: { gemini: { model: 'gemini-2.5-flash' } }, defaultProvider: 'gemini', queue: { concurrency: 2, chunkWords: 120, maxBackoffMs: 2000 } }));
  await page.reload(); await page.waitForFunction(() => window.dichTrang);
  const box = page.getByTestId('keys-gemini').first();
  await box.waitFor();
  await box.fill(`${K_OK}\n${K_TIRED}\n${K_BAD}`);
  await page.getByText(/không giống key .*Gemini/).first().waitFor({ timeout: 5000 });
  pass('warns that a pasted key is not a Gemini key');
  await page.getByRole('button', { name: /Kiểm tra & thêm 3 key/ }).first().click();
  await page.waitForFunction(() => /Key Gemini không đúng/.test(document.body.innerText), null, { timeout: 30000 });
  const s = await page.evaluate(() => window.dichTrang.api.get('/settings'));
  const g = s.providers.find((p) => p.id === 'gemini');
  assert.deepEqual(g.keys.sort(), [K_OK, K_TIRED].sort());
  pass('3 keys pasted → 2 working keys saved, the wrong one explained');
  await page.screenshot({ path: path.join(ROOT, 'tests', '.last-keys.png') });

  const { id } = await page.evaluate(() => window.dichTrang.api.post('/books/import', { title: 'Thử nhiều key', text: 'Chapter 1\n\nThe sea was calm that night.\n\nShe lit the lamp and waited for the boats.\n\nChapter 2\n\nMorning came with gulls and rain.' }));
  let p = null;
  for (let i = 0; i < 90; i++) { p = await page.evaluate((b) => window.dichTrang.api.get(`/books/${b}`), id); if (p.translation?.targets?.vi?.percent >= 100) break; await sleep(1000); }
  assert.ok(p.translation?.targets?.vi?.percent >= 100, `translation not finished: ${JSON.stringify(p.translation)}`);
  pass(`book translated to the end (key out of quota rested; working key used ${used[K_OK]}×, tired key tried ${used[K_TIRED]}×)`);
  assert.equal(errors.length, 0, errors.join('\n'));
  pass('no page errors');
  console.log('\nALL GOOD — free key rotation works');
} catch (e) { console.error('\nFAILED:', e); process.exitCode = 1; } finally { await browser.close(); srv.kill(); fake.kill(); }
