import { getDb, getSetting } from '../db/index.js';
import { callModel } from './providers/index.js';
import { ProviderError } from './providers/errors.js';
import { buildSystem, loadPrompt, fill } from './prompts.js';
import { relevantGlossary, pronounText, mergeAnalysis } from './glossary.js';
import { parseJsonLoose, parseMarkers, tailWords, stripTags, wordCount } from './util.js';
import { log } from './log.js';
import { cleanText } from '../parser/cleantext.js';

/**
 * TRANSLATION PIPELINE (hidden from the user, only the final text is stored):
 *   Step 0 (once per book) — Book profile: genre, setting, narrator, characters, address policy.
 *   Step 1 — Context analysis of the chunk → speakers, pronoun pairs, new terms (merged into the Glossary).
 *   Step 2 — Translation with core instruction + pronoun table + preset + custom prompt + glossary +
 *            analysis + 200-300 words of preceding context (source + previous translation).
 *   Step 3 — Self-review by an "editor-in-chief" pass with the mandatory checklist; it also reports and
 *            restores any missing idea (AI completeness confirmation).
 *   Deterministic check — every block marker must come back; missing ones are re-translated individually.
 *   Strict mode — an independent verification pass; flagged paragraphs are corrected before saving.
 */

function bookOf(id) { return getDb().prepare('SELECT * FROM books WHERE id=?').get(id); }

export async function ensureBookProfile(bookId) {
  const db = getDb();
  const book = bookOf(bookId);
  if (book.analysis) return JSON.parse(book.analysis);
  const rows = db.prepare("SELECT src FROM blocks WHERE book_id=? AND type IN ('p','h') ORDER BY chapter_id, idx LIMIT 400").all(bookId);
  let sample = ''; for (const r of rows) { if (wordCount(sample) > 3500) break; sample += r.src + '\n\n'; }
  const system = loadPrompt('book-profile');
  const user = `Tên tác phẩm (nguyên văn): ${book.title}\nTác giả: ${book.author || 'không rõ'}\nPreset người dùng chọn: ${book.preset}\n\nPHẦN MỞ ĐẦU:\n${sample}`;
  const { text } = await callModel('translate', { system, messages: [{ role: 'user', content: user }], maxTokens: 16000 });
  const profile = parseJsonLoose(text) || { note: text.slice(0, 2000) };
  db.prepare("UPDATE books SET analysis=?, title_vi=COALESCE(title_vi,?), title_en=COALESCE(title_en,?), summary=COALESCE(summary,?), updated_at=datetime('now') WHERE id=?")
    .run(JSON.stringify(profile), profile.title_translation || null, profile.title_en || null, profile.summary_vi || null, bookId);
  if (Array.isArray(profile.main_characters)) {
    mergeAnalysis(bookId, {
      terms: profile.main_characters.filter((c) => c?.name).map((c) => ({
        category: 'character', source: c.name, vi: c.vi || c.name, en: c.name,
        notes: [c.gender, c.age, c.role, c.personality, c.speech_style && `lời thoại: ${c.speech_style}`].filter(Boolean).join('; '),
      })),
    }, 1);
  }
  log(null, bookId, 'info', `Đã lập hồ sơ tác phẩm: ${profile.genre || '?'} / ${profile.setting || '?'}`);
  return profile;
}

function profileText(profile) {
  if (!profile) return '(chưa có)';
  const { main_characters, ...rest } = profile;
  return JSON.stringify(rest, null, 1);
}

function buildPassage(blocks, chapter, includeTitle) {
  const keyToBlock = new Map();
  const lines = [];
  if (includeTitle) { lines.push(`[[T|H]] ${chapter.title}`); keyToBlock.set('T', 'title'); }
  let n = 0;
  for (const b of blocks) {
    if (b.type === 'img' || b.type === 'sep' || !b.src.trim()) continue;
    n++;
    lines.push(`[[${n}${b.type === 'h' ? '|H' : ''}]] ${b.src}`);
    keyToBlock.set(String(n), b);
  }
  return { passage: lines.join('\n\n'), keyToBlock };
}

function previousContext(job) {
  const db = getDb();
  const col = job.target === 'en' ? 'en' : 'vi';
  const prev = db.prepare("SELECT block_ids FROM jobs WHERE book_id=? AND target=? AND kind='book' AND seq<? AND status='done' ORDER BY seq DESC LIMIT 1")
    .get(job.book_id, job.target, job.seq);
  let ids = prev ? JSON.parse(prev.block_ids) : null;
  if (!ids) {
    // first chunk or previous not done: take blocks immediately preceding this chunk
    const first = JSON.parse(job.block_ids)[0];
    ids = db.prepare("SELECT id FROM blocks WHERE book_id=? AND id<? AND type IN ('p','h') ORDER BY id DESC LIMIT 6").all(job.book_id, first).map((r) => r.id).reverse();
  }
  if (!ids.length) return { src: '(đây là phần mở đầu tác phẩm)', tr: '(chưa có)' };
  const rows = db.prepare(`SELECT src, ${col} AS tr FROM blocks WHERE id IN (${ids.map(() => '?').join(',')}) AND type IN ('p','h') ORDER BY chapter_id, idx`).all(...ids);
  return {
    src: tailWords(rows.map((r) => r.src).join('\n\n'), 280) || '(không có)',
    tr: tailWords(rows.map((r) => stripTags(r.tr || '')).join('\n\n'), 280) || '(chưa dịch)',
  };
}

async function step(role, system, user, maxTokens) {
  const r = await callModel(role, { system, messages: [{ role: 'user', content: user }], maxTokens });
  return r.text;
}

/** Translate a list of markers one by one (repair path when the model dropped markers). */
async function repairMissing(system, missingKeys, keyToBlock, chapter, target, ctx) {
  const out = new Map();
  for (const k of missingKeys) {
    const b = keyToBlock.get(k);
    const src = b === 'title' ? chapter.title : b.src;
    const user = (target === 'en'
      ? `Context (do not translate): ${ctx}\n\nTranslate ONLY this paragraph, completely, keep the marker:\n[[${k}]] ${src}`
      : `Ngữ cảnh (không dịch lại): ${ctx}\n\nChỉ dịch DUY NHẤT đoạn sau, đầy đủ, giữ nguyên mã:\n[[${k}]] ${src}`);
    const txt = await step('translate', system, user, 8000);
    const m = parseMarkers(txt);
    out.set(k, (m.get(k) ?? txt.replace(/\[\[[^\]]*\]\]/g, '')).trim());
  }
  return out;
}

export async function translateJob(job) {
  const db = getDb();
  const book = bookOf(job.book_id);
  const chapter = db.prepare('SELECT * FROM chapters WHERE id=?').get(job.chapter_id);
  const ids = JSON.parse(job.block_ids);
  const blocks = db.prepare(`SELECT * FROM blocks WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY idx`).all(...ids);
  const target = job.target;
  const firstOfChapter = db.prepare("SELECT MIN(seq) m FROM jobs WHERE book_id=? AND target=? AND chapter_id=? AND kind='book'").get(job.book_id, target, job.chapter_id).m === job.seq;
  const includeTitle = job.kind === 'book' && firstOfChapter && chapter.title && !/^(Chương|Phần)\s+\d+$/i.test(chapter.title);
  const { passage, keyToBlock } = buildPassage(blocks, chapter, includeTitle);
  const keys = [...keyToBlock.keys()];
  if (!keys.length) return { translated: 0 };

  const profile = await ensureBookProfile(job.book_id);
  const system = buildSystem({ target, preset: book.preset, customPrompt: book.custom_prompt });
  const prev = previousContext(job);
  const pipelineCfg = getSetting('pipeline', {});

  // ── Step 1: context analysis ──
  let analysis = null;
  if (pipelineCfg.analysis !== false) {
    const aUser = [
      `HỒ SƠ TÁC PHẨM:\n${profileText(profile)}`,
      `SỔ TAY THUẬT NGỮ HIỆN CÓ:\n${relevantGlossary(job.book_id, passage, 'vi')}`,
      `SỔ TAY XƯNG HÔ HIỆN CÓ:\n${pronounText(job.book_id, 'vi')}`,
      `NGỮ CẢNH LIỀN TRƯỚC (nguyên văn):\n${prev.src}`,
      `BẢNG XƯNG HÔ CHUẨN (để chọn cho cặp mới):\n${loadPrompt('pronouns')}`,
      `ĐOẠN CẦN PHÂN TÍCH (chương ${chapter.idx}: ${chapter.title}):\n${passage}`,
    ].join('\n\n');
    const aText = await step('translate', loadPrompt('step1-analysis'), aUser, 16000);
    analysis = parseJsonLoose(aText);
    if (analysis) mergeAnalysis(job.book_id, analysis, chapter.idx);
  }

  // ── Step 2: translation ──
  const tVars = {
    book_profile: profileText(profile),
    glossary: relevantGlossary(job.book_id, passage, target),
    pronouns: pronounText(job.book_id, target),
    analysis: analysis ? JSON.stringify({ ...analysis, terms: undefined }, null, 1) : '(không có)',
    prev_source: prev.src,
    prev_translation: prev.tr,
    extra_instruction: job.extra_instruction ? `\n${target === 'en' ? 'SPECIAL INSTRUCTION FOR THIS PASSAGE' : 'CHỈ DẪN RIÊNG CHO ĐOẠN NÀY'}: ${job.extra_instruction}\n` : '',
    passage,
    count: keys.length,
  };
  const draftText = await step('translate', system, fill(loadPrompt(target === 'en' ? 'step2-translate-en' : 'step2-translate'), tVars), 64000);
  const draft = parseMarkers(draftText);
  const ctxShort = tailWords(prev.tr, 80);
  let missing = keys.filter((k) => !draft.get(k));
  if (missing.length === keys.length && keys.length === 1) { draft.set(keys[0], draftText.trim()); missing = []; }
  if (missing.length) {
    log(job.id, job.book_id, 'warn', `Bản nháp thiếu ${missing.length}/${keys.length} đoạn → dịch bổ sung từng đoạn`);
    const fixed = await repairMissing(system, missing, keyToBlock, chapter, target, ctxShort);
    for (const [k, v] of fixed) draft.set(k, v);
  }

  // ── Step 3: self-review & refinement ──
  let final = draft;
  let reviewNote = null;
  if (pipelineCfg.review !== false) {
    const draftJoined = keys.map((k) => `[[${k}]] ${draft.get(k)}`).join('\n\n');
    const rUser = [
      `SỔ TAY THUẬT NGỮ:\n${tVars.glossary}`,
      `SỔ TAY XƯNG HÔ:\n${tVars.pronouns}`,
      `BẢN DỊCH ĐOẠN TRƯỚC (để kiểm tra nhất quán):\n${prev.tr}`,
      `NGUYÊN VĂN:\n${passage}`,
      `BẢN DỊCH NHÁP:\n${draftJoined}`,
    ].join('\n\n');
    const reviewSystem = `${system}\n\n────────────────────\n\n${loadPrompt(target === 'en' ? 'step3-review-en' : 'step3-review')}`;
    const rText = await step('translate', reviewSystem, rUser, 64000);
    const tMatch = rText.match(/<translation>([\s\S]*?)(<\/translation>|$)/i);
    const cMatch = rText.match(/<check>([\s\S]*?)<\/check>/i);
    reviewNote = cMatch ? parseJsonLoose(cMatch[1]) : null;
    const reviewed = parseMarkers(tMatch ? tMatch[1] : rText);
    final = new Map(keys.map((k) => [k, reviewed.get(k) || draft.get(k)]));
    const lost = keys.filter((k) => !reviewed.get(k));
    if (lost.length) log(job.id, job.book_id, 'warn', `Bước rà soát bỏ sót ${lost.length} mã → giữ bản nháp cho các đoạn đó`);
    if (reviewNote?.missing?.length) log(job.id, job.book_id, 'info', `Rà soát phát hiện & bổ sung ${reviewNote.missing.length} ý bị thiếu`);
  }

  // ── Strict mode: independent verification ──
  if (book.strict_mode || pipelineCfg.strictAll) {
    const joined = keys.map((k) => `[[${k}]] ${final.get(k)}`).join('\n\n');
    const vText = await step('verify', loadPrompt('verify-strict'), `NGUYÊN VĂN:\n${passage}\n\nBẢN DỊCH:\n${joined}`, 16000);
    const verdict = parseJsonLoose(vText);
    const issues = (verdict?.issues || []).filter((i) => keys.includes(String(i.marker)));
    if (verdict && verdict.complete === false && issues.length) {
      log(job.id, job.book_id, 'warn', `Kiểm định độc lập: ${issues.length} vấn đề → sửa`);
      const bad = [...new Set(issues.map((i) => String(i.marker)))];
      const fixUser = [
        `Kiểm định viên độc lập phát hiện các vấn đề sau trong bản dịch:\n${JSON.stringify(issues, null, 1)}`,
        `SỔ TAY THUẬT NGỮ:\n${tVars.glossary}\n\nSỔ TAY XƯNG HÔ:\n${tVars.pronouns}`,
        `Dịch lại cho ĐÚNG và ĐỦ các đoạn sau (giữ mã), giữ giọng văn của phần còn lại:`,
        bad.map((k) => {
          const b = keyToBlock.get(k);
          return `[[${k}]] ${b === 'title' ? chapter.title : b.src}\n(bản dịch hiện tại: ${final.get(k)})`;
        }).join('\n\n'),
        target === 'en' ? 'Return only the corrected paragraphs with their markers.' : 'Chỉ trả về các đoạn đã sửa kèm mã.',
      ].join('\n\n');
      const fixed = parseMarkers(await step('translate', system, fixUser, 32000));
      for (const k of bad) if (fixed.get(k)) final.set(k, fixed.get(k));
    }
  }

  // ── Final deterministic completeness gate ──
  const empty = keys.filter((k) => !final.get(k) || !final.get(k).trim());
  if (empty.length) throw new ProviderError('server', `Còn ${empty.length} đoạn chưa có bản dịch — sẽ thử lại`);

  // ── Save ──
  const col = target === 'en' ? 'en' : 'vi';
  const tx = db.transaction(() => {
    for (const k of keys) {
      const b = keyToBlock.get(k);
      const v = cleanText(final.get(k)).trim();
      if (b === 'title') {
        db.prepare(`UPDATE chapters SET title_${col}=?, updated_at=datetime('now') WHERE id=?`).run(v, chapter.id);
      } else if (job.kind === 'retranslate') {
        // keep the locked original AI translation; only the working text changes
        db.prepare(`UPDATE blocks SET ${col}=?, ${col}_ai=COALESCE(${col}_ai, ?), updated_at=datetime('now') WHERE id=?`).run(v, v, b.id);
      } else {
        db.prepare(`UPDATE blocks SET ${col}=?, ${col}_ai=?, updated_at=datetime('now') WHERE id=?`).run(v, v, b.id);
      }
    }
  });
  tx();
  return { translated: keys.length, review: reviewNote };
}
