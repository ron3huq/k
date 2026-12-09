// Exports the TuhuLib icons (web, PWA, desktop, Android) from the vector logo in assets/.
// Run after editing assets/logo.svg:  node scripts/make-icons.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch();
async function shot(file, size, out) {
  const p = await b.newPage({ viewport: { width: size, height: size } });
  const svg = fs.readFileSync(file, 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `);
  await p.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
  await p.screenshot({ path: out, omitBackground: true }); await p.close();
}
fs.mkdirSync('public/icons', { recursive: true }); fs.mkdirSync('build', { recursive: true });
await shot('assets/logo.svg', 192, 'public/icons/icon-192.png');
await shot('assets/logo.svg', 512, 'public/icons/icon-512.png');
await shot('assets/logo-maskable.svg', 512, 'public/icons/maskable-512.png');
await shot('assets/logo.svg', 64, 'public/favicon.png');
await shot('assets/logo.svg', 1024, 'build/icon.png');
fs.copyFileSync('assets/logo.svg', 'public/icons/logo.svg');
await b.close();
console.log('icons written');
