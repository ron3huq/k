import { Router } from '../router.js';
import { getDb } from '../db/index.js';
import { callModel } from '../translator/providers/index.js';
import { loadPrompt } from '../translator/prompts.js';
import { relevantGlossary, pronounText } from '../translator/glossary.js';
import { parseJsonLoose, stripTags, tailWords, wordCount } from '../translator/util.js';

export const ai = Router();

const COMMANDS = {
  smooth: 'Viết lại đoạn văn cho mượt mà, tự nhiên, giàu chất văn học hơn; giữ nguyên toàn bộ ý và chi tiết.',
  shorten: 'Rút gọn đoạn văn cho súc tích hơn (khoảng 60-70% độ dài) nhưng không mất ý chính, không mất chi tiết cốt truyện quan trọng.',
  expand: 'Mở rộng đoạn văn với chi tiết miêu tả, cảm giác, nội tâm phong phú hơn (khoảng 150-180% độ dài) — không thêm sự kiện cốt truyện mới.',
  formal: 'Chuyển đoạn văn sang văn phong trang trọng, chững chạc.',
  humor: 'Chuyển đoạn văn sang văn phong hài hước, dí dỏm, nhưng giữ nguyên sự kiện.',
  dark: 'Chuyển đoạn văn sang văn phong u tối, nặng nề, nhiều ám ảnh.',
  romantic: 'Chuyển đoạn văn sang văn phong lãng mạn, mềm mại.',
  spellcheck: 'Kiểm tra chính tả & ngữ pháp tiếng Việt. Trả về DUY NHẤT JSON: {"corrected": "đoạn đã sửa", "issues": [{"wrong": "...", "right": "...", "reason": "..."}]}',
  synonyms: 'Gợi ý từ đồng nghĩa/cách diễn đạt thay thế cho cụm từ được chọn, phù hợp ngữ cảnh. Trả về DUY NHẤT JSON: {"options": [{"text": "...", "nuance": "sắc thái"}]} (6-10 lựa chọn).',
  lookup: 'Giải nghĩa ngắn gọn cụm từ được chọn trong ngữ cảnh truyện (nghĩa, sắc thái, nếu là thuật ngữ/Hán Việt thì giải thích nguồn gốc). Tối đa 120 từ.',
};

ai.post('/assist', async (req, res) => {
  const { command, text = '', context = '', instruction = '', bookId = null } = req.body || {};
  const cmd = COMMANDS[command] || instruction;
  if (!cmd) return res.status(400).json({ error: 'Lệnh không hợp lệ' });
  const extra = bookId ? `SỔ TAY THUẬT NGỮ:\n${relevantGlossary(bookId, text, 'vi')}\n\nSỔ TAY XƯNG HÔ:\n${pronounText(bookId, 'vi')}\n\n` : '';
  const user = `${extra}${context ? `NGỮ CẢNH XUNG QUANH (không sửa):\n${tailWords(stripTags(context), 300)}\n\n` : ''}LỆNH: ${cmd}${instruction && COMMANDS[command] ? `\nYÊU CẦU THÊM: ${instruction}` : ''}\n\nĐOẠN VĂN:\n${stripTags(text)}`;
  try {
    const { text: out } = await callModel('assist', { system: loadPrompt('assist'), messages: [{ role: 'user', content: user }], maxTokens: 16000 });
    if (command === 'spellcheck' || command === 'synonyms') return res.json({ result: parseJsonLoose(out) || { raw: out } });
    res.json({ result: out.trim() });
  } catch (e) {
    res.status(502).json({ error: e.message, kind: e.kind });
  }
});

// ---------- Writing Studio ----------
function worldText(bookId) {
  const rows = getDb().prepare('SELECT kind, name, data FROM world WHERE book_id=? ORDER BY kind, name').all(bookId);
  if (!rows.length) return '(Sổ tay thế giới còn trống)';
  return rows.map((r) => `- [${r.kind}] ${r.name}: ${Object.entries(JSON.parse(r.data)).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('; ')}`).join('\n');
}
function chapterText(chId) {
  return getDb().prepare("SELECT vi FROM blocks WHERE chapter_id=? AND type IN ('p','h') ORDER BY idx").all(chId).map((r) => stripTags(r.vi || '')).join('\n\n');
}
async function studioCall(user, maxTokens = 16000) {
  const { text } = await callModel('assist', { system: loadPrompt('studio'), messages: [{ role: 'user', content: user }], maxTokens });
  return text.trim();
}

ai.get('/world/:bookId', (req, res) => res.json(getDb().prepare('SELECT * FROM world WHERE book_id=? ORDER BY kind, name').all(req.params.bookId).map((r) => ({ ...r, data: JSON.parse(r.data) }))));
ai.post('/world/:bookId', (req, res) => {
  const { kind = 'character', name, data = {} } = req.body || {};
  res.json({ id: getDb().prepare('INSERT INTO world(book_id, kind, name, data) VALUES(?,?,?,?)').run(req.params.bookId, kind, name, JSON.stringify(data)).lastInsertRowid });
});
ai.put('/world/item/:id', (req, res) => {
  const { kind, name, data } = req.body || {};
  getDb().prepare("UPDATE world SET kind=COALESCE(?,kind), name=COALESCE(?,name), data=COALESCE(?,data), updated_at=datetime('now') WHERE id=?").run(kind || null, name || null, data ? JSON.stringify(data) : null, req.params.id);
  res.json({ ok: true });
});
ai.delete('/world/item/:id', (req, res) => { getDb().prepare('DELETE FROM world WHERE id=?').run(req.params.id); res.json({ ok: true }); });

ai.post('/studio/:bookId/:action', async (req, res) => {
  const db = getDb();
  const bookId = Number(req.params.bookId);
  const book = db.prepare('SELECT * FROM books WHERE id=?').get(bookId);
  if (!book) return res.status(404).json({ error: 'Không có tác phẩm' });
  const meta = JSON.parse(book.analysis || '{}');
  const head = `TÁC PHẨM: ${book.title_vi || book.title}\nTHỂ LOẠI: ${meta.genre || 'chưa rõ'}\nTÓM TẮT: ${meta.synopsis || ''}\n\nSỔ TAY THẾ GIỚI:\n${worldText(bookId)}`;
  const b = req.body || {};
  try {
    switch (req.params.action) {
      case 'worldbible': {
        const chs = db.prepare('SELECT id, idx, COALESCE(title_vi,title) t FROM chapters WHERE book_id=? ORDER BY idx').all(bookId);
        let sample = ''; for (const c of chs) { sample += `\n## ${c.t}\n${tailWords(chapterText(c.id), 600)}`; if (wordCount(sample) > 12000) break; }
        const out = await studioCall(`${head}\n\nCÁC CHƯƠNG ĐÃ VIẾT (trích):${sample}\n\nHãy tổng hợp thành "SỔ TAY THẾ GIỚI" (World Bible) súc tích, dạng Markdown với các mục: Nhân vật (tên, tuổi, ngoại hình, tính cách, quan hệ, cách xưng hô), Bối cảnh & địa danh, Luật lệ thế giới, Dòng thời gian (sự kiện theo chương), Các tuyến truyện còn mở. Chỉ dựa trên dữ liệu được cung cấp, ghi "(chưa rõ)" khi thiếu.`);
        return res.json({ result: out });
      }
      case 'outline': {
        const out = await studioCall(`${head}\n\nÝ TƯỞNG CỦA TÁC GIẢ: ${b.idea || ''}\nSỐ CHƯƠNG MONG MUỐN: ${b.chapters || 10}\n\nĐề xuất dàn ý chương hồi. Trả về DUY NHẤT JSON: {"premise": "...", "chapters": [{"title": "...", "summary": "3-5 câu", "beats": ["..."]}]}`);
        return res.json({ result: parseJsonLoose(out) || { raw: out } });
      }
      case 'continue': {
        const ch = db.prepare('SELECT * FROM chapters WHERE id=?').get(b.chapterId);
        const current = b.currentText != null ? stripTags(b.currentText) : chapterText(ch.id);
        const others = db.prepare('SELECT id FROM chapters WHERE book_id=? AND id!=? ORDER BY idx DESC LIMIT 3').all(bookId, ch.id);
        const style = others.map((o) => tailWords(chapterText(o.id), 500)).filter(Boolean).join('\n…\n');
        const out = await studioCall(`${head}\n\nMẪU VĂN PHONG CỦA CHÍNH TÁC GIẢ (các chương khác):\n${style || '(chưa có)'}\n\nCHƯƠNG ĐANG VIẾT: ${ch.title_vi || ch.title}\n${tailWords(current, 2500)}\n\n${b.hint ? `GỢI Ý HƯỚNG ĐI CỦA TÁC GIẢ: ${b.hint}\n\n` : ''}Viết tiếp khoảng ${b.length || 350} từ, nối liền mạch đoạn cuối, đúng giọng văn, nhịp câu, cách xưng hô đã thiết lập. Chỉ trả về đoạn viết tiếp.`);
        return res.json({ result: out });
      }
      case 'dialogue': {
        const out = await studioCall(`${head}\n\nNHÂN VẬT 1: ${b.a}\nNHÂN VẬT 2: ${b.b}\nTÌNH HUỐNG: ${b.situation}\n\nĐề xuất 3 hướng hội thoại khác nhau (mỗi hướng 8-14 lượt lời), đúng tính cách và cách xưng hô của từng nhân vật. Trả về DUY NHẤT JSON: {"options": [{"angle": "hướng tiếp cận", "dialogue": "nội dung hội thoại, mỗi lượt một dòng"}]}`);
        return res.json({ result: parseJsonLoose(out) || { raw: out } });
      }
      case 'consistency': {
        // Map: extract facts per batch of chapters; Reduce: compare facts with each other and the world bible.
        const chs = db.prepare('SELECT id, idx, COALESCE(title_vi,title) t FROM chapters WHERE book_id=? ORDER BY idx').all(bookId);
        const facts = [];
        let batch = ''; let label = [];
        const run = async () => {
          if (!batch) return;
          const out = await studioCall(`Trích xuất mọi DỮ KIỆN có thể kiểm chứng (ngoại hình, tuổi, quan hệ, địa danh, mốc thời gian, sự kiện, năng lực...) từ các chương sau. Trả về DUY NHẤT JSON: {"facts": [{"chapter": số chương, "subject": "...", "fact": "..."}]}\n${batch}`);
          const j = parseJsonLoose(out); if (j?.facts) facts.push(...j.facts);
          batch = ''; label = [];
        };
        for (const c of chs) {
          batch += `\n## Chương ${c.idx}: ${c.t}\n${chapterText(c.id)}`; label.push(c.idx);
          if (wordCount(batch) > 14000) await run();
        }
        await run();
        const out = await studioCall(`${head}\n\nDỮ KIỆN TRÍCH TỪ CÁC CHƯƠNG:\n${JSON.stringify(facts).slice(0, 120000)}\n\nTìm MÂU THUẪN giữa các dữ kiện với nhau hoặc với Sổ tay thế giới (ví dụ màu mắt đổi giữa các chương, tuổi/mốc thời gian vô lý, nhân vật đã chết lại xuất hiện...). Trả về DUY NHẤT JSON: {"issues": [{"severity": "cao|trung bình|thấp", "chapters": [số], "description": "...", "suggestion": "..."}]}. Nếu không có, trả về {"issues": []}.`);
        return res.json({ result: parseJsonLoose(out) || { raw: out }, factsCount: facts.length });
      }
      default: return res.status(400).json({ error: 'Hành động không hợp lệ' });
    }
  } catch (e) {
    return res.status(502).json({ error: e.message, kind: e.kind });
  }
});
