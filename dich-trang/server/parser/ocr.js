import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DATA_ROOT } from '../config.js';

const require = createRequire(import.meta.url);

/** Tesseract language data ships with the app (npm @tesseract.js-data/*) → OCR works fully offline. */
const LANG_PKG = { eng: '@tesseract.js-data/eng', chi_sim: '@tesseract.js-data/chi_sim', jpn: '@tesseract.js-data/jpn', kor: '@tesseract.js-data/kor' };

export function ocrLangsFor(sourceLang = 'auto') {
  switch (sourceLang) {
    case 'zh': return ['chi_sim', 'eng'];
    case 'ja': return ['jpn', 'eng'];
    case 'ko': return ['kor', 'eng'];
    case 'en': return ['eng'];
    default: return ['eng', 'chi_sim', 'jpn', 'kor'];
  }
}

/** Gathers the bundled .traineddata.gz files into one local folder (tesseract wants a single langPath). */
function langDir(langs) {
  const dir = path.join(DATA_ROOT, 'ocr-lang');
  fs.mkdirSync(dir, { recursive: true });
  for (const l of langs) {
    const dst = path.join(dir, `${l}.traineddata.gz`);
    if (!fs.existsSync(dst)) {
      const pkgDir = path.dirname(require.resolve(`${LANG_PKG[l]}/package.json`));
      fs.copyFileSync(path.join(pkgDir, '4.0.0_best_int', `${l}.traineddata.gz`), dst);
    }
  }
  return dir;
}

/** Lazily-created worker, reused for every page of one import, terminated afterwards. */
export class OcrEngine {
  constructor(sourceLang) { this.langs = ocrLangsFor(sourceLang); this.worker = null; }
  async init() {
    if (this.worker) return this.worker;
    const { createWorker, OEM } = await import('tesseract.js');
    this.worker = await createWorker(this.langs.join('+'), OEM.LSTM_ONLY, {
      langPath: langDir(this.langs),
      cachePath: path.join(DATA_ROOT, 'ocr-cache'),
      gzip: true,
      logger: () => {},
      errorHandler: () => {},
    });
    return this.worker;
  }
  async recognize(pngBuffer) {
    const w = await this.init();
    const { data } = await w.recognize(pngBuffer);
    return { text: data.text || '', confidence: data.confidence };
  }
  async terminate() { if (this.worker) await this.worker.terminate().catch(() => {}); this.worker = null; }
}
