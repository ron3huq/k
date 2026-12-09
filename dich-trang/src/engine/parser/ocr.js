/** OCR with Tesseract (WebAssembly) — engine, language data and worker are served by the app itself → offline. */
import { env } from '../env.js';

export function ocrLangsFor(sourceLang = 'auto') {
  switch (sourceLang) {
    case 'zh': return ['chi_sim', 'eng'];
    case 'ja': return ['jpn', 'eng'];
    case 'ko': return ['kor', 'eng'];
    case 'en': return ['eng'];
    default: return ['eng', 'chi_sim', 'jpn', 'kor'];
  }
}

export class OcrEngine {
  constructor(sourceLang) { this.langs = ocrLangsFor(sourceLang); this.worker = null; }
  async init() {
    if (this.worker) return this.worker;
    const { createWorker, OEM } = await import('tesseract.js');
    const BASE = env.vendor('ocr/');
    this.worker = await createWorker(this.langs.join('+'), OEM.LSTM_ONLY, {
      workerPath: `${BASE}worker.min.js`, corePath: `${BASE}core/`, langPath: `${BASE}lang/`,
      gzip: true, workerBlobURL: false, cacheMethod: 'none', logger: () => {}, errorHandler: () => {},
    });
    return this.worker;
  }
  async recognize(image) {
    const w = await this.init();
    const { data } = await w.recognize(image);
    return { text: data.text || '', confidence: data.confidence };
  }
  async terminate() { if (this.worker) await this.worker.terminate().catch(() => {}); this.worker = null; }
}
