import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process'; import fs from 'node:fs';
const ROOT=fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), PORT=5793, SS=os.tmpdir() + '/';
const srv = spawn(process.execPath, [ROOT+'/tests/serve.mjs', ROOT+'/dist', String(PORT)], { stdio: 'ignore' });
await new Promise(r=>setTimeout(r,800));
const b = await chromium.launch();
const txt = SS+'more.txt'; fs.writeFileSync(txt, 'Chương 3: Gió đổi chiều\n\nĐoạn một của chương ba.\n\nĐoạn hai.\n\nChương 4: Bến cũ\n\nĐoạn một chương bốn, có chữ ghép ﬁ và lỗi�.\n');
for (const [w,h] of [[1360,860],[380,800]]) {
  const p = await b.newPage({ viewport:{width:w,height:h} });
  const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog', d => d.accept(d.message().startsWith('Tên tập') ? 'Tập 2 — Bến cũ' : undefined));
  await p.goto(`http://localhost:${PORT}/?noonboard#/studio`); await p.waitForTimeout(1500);
  await p.screenshot({ path: SS+`st-empty-${w}.png` });
  await p.getByText('Đăng bản dịch có sẵn').first().click();
  await p.fill('input[placeholder^="Ví dụ: Người"]', 'Kiếm Khách Phương Nam '+w);
  await p.fill('input[placeholder^="Tên gốc"]', 'The Southern Swordsman');
  await p.getByRole('button', { name: 'Hành động' }).click(); await p.getByRole('button', { name: 'Kiếm hiệp' }).click();
  await p.fill('textarea[placeholder^="Vài dòng"]', 'Một kiếm khách trẻ rời làng chài để tìm người thầy mất tích.');
  await p.screenshot({ path: SS+`st-form-${w}.png` });
  await p.getByTestId('save-work').click(); await p.waitForTimeout(1200);
  // paste a chapter
  await p.getByTestId('paste-chapter').click();
  await p.getByTestId('paste-text').fill('Mưa rơi trên mái tranh.\nAnh đứng dậy, đeo kiếm lên vai.\n\n“Đi thôi,” anh nói.');
  await p.getByTestId('save-chapter').click(); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'Thêm tập' }).click(); await p.waitForTimeout(1000);
  // import file into the work
  await p.getByRole('button', { name: 'Nhập từ file' }).click();
  await p.setInputFiles('input[type=file][accept*=".txt"]', txt);
  await p.getByRole('button', { name: 'Nhập', exact: true }).click();
  await p.waitForTimeout(4000);
  const list = await p.locator('ol li').allInnerTexts();
  console.log(w, 'chapters:', list.map(x=>x.split('\n')[1]).join(' | '));
  const heads = await p.locator('section header h3').allInnerTexts(); console.log(w, 'volumes:', heads.join(' | '));
  const lib = await p.evaluate(()=>window.dichTrang.api.get('/books')); console.log(w, 'library books:', lib.map(x=>x.title+'['+x.origin+']').join(', '));
  const over = await p.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect(); return r.width && r.right>innerWidth+1 && el.children.length===0 && el.innerText?.trim() && !el.closest('[aria-hidden="true"],.overflow-x-auto');}).map(e=>e.innerText.slice(0,30)));
  console.log(w, 'overflow:', over.length ? over : 'none');
  await p.screenshot({ path: SS+`st-work-${w}.png`, fullPage: false });
  const last = lib.find(x=>x.title.startsWith('Kiếm'));
  const d = await p.evaluate(id=>window.dichTrang.api.get('/books/'+id), last.id);
  const ch4 = d.chapterList.find(c=>/Bến cũ/.test(c.title));
  const c = await p.evaluate(id=>window.dichTrang.api.get('/chapters/'+id), ch4.id);
  console.log(w, 'ch4 text:', JSON.stringify((c.blocks||[]).map(x=>x.vi||x.text).join(' / ')));
  if (errs.length) console.log('ERR', errs);
  await p.close();
}
await b.close(); srv.kill();
