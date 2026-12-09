// Copies runtime assets that must be served as plain files (OCR engine + language data, PDF fonts, cmaps)
// into public/vendor so the app works fully offline with nothing fetched from a CDN.
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'vendor');
const pkg = (n) => path.dirname(require.resolve(`${n}/package.json`));
const cp = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const cpDir = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) { const s = path.join(from, f); if (fs.statSync(s).isDirectory()) cpDir(s, path.join(to, f)); else cp(s, path.join(to, f)); } };

cp(path.join(pkg('tesseract.js'), 'dist/worker.min.js'), path.join(OUT, 'ocr/worker.min.js'));
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) cp(path.join(pkg('tesseract.js-core'), f), path.join(OUT, 'ocr/core', f));
for (const l of ['eng', 'chi_sim', 'jpn', 'kor']) cp(path.join(pkg(`@tesseract.js-data/${l}`), '4.0.0_best_int', `${l}.traineddata.gz`), path.join(OUT, 'ocr/lang', `${l}.traineddata.gz`));
for (const f of ['DejaVuSerif.ttf', 'DejaVuSerif-Bold.ttf', 'DejaVuSerif-Italic.ttf', 'DejaVuSerif-BoldItalic.ttf']) cp(path.join(pkg('dejavu-fonts-ttf'), 'ttf', f), path.join(OUT, 'fonts', f));
cpDir(path.join(pkg('pdfjs-dist'), 'standard_fonts'), path.join(OUT, 'pdfjs/standard_fonts'));
cpDir(path.join(pkg('pdfjs-dist'), 'cmaps'), path.join(OUT, 'pdfjs/cmaps'));
console.log('assets copied to public/vendor');
