// OpenAI-compatible fake model used ONLY by the automated tests (exercises the real pipeline/queue code paths).
// Env: FAKE_PORT, FAKE_DELAY_MS, FAKE_FAIL_RATE (0..1 → random 429/503), FAKE_DROP_MARKER=1 (draft omits a marker),
//      FAKE_QUOTA_FILE (while this file exists → 429 insufficient_quota), FAKE_LOG (jsonl of requests)
import http from 'node:http';
import fs from 'node:fs';

const PORT = Number(process.env.FAKE_PORT || 5999);
const DELAY = Number(process.env.FAKE_DELAY_MS || 0);
const FAIL = Number(process.env.FAKE_FAIL_RATE || 0);
const markers = (s) => [...s.matchAll(/\[\[\s*(T|\d+)\s*(\|\s*H\s*)?\]\]\s*([^\n]*)/g)].map((m) => ({ k: m[1], h: !!m[2], t: m[3] }));

function reply(sys, user) {
  if (/HỒ SƠ TÁC PHẨM/.test(sys) && /Đọc phần mở đầu/.test(sys)) {
    return JSON.stringify({ title_translation: 'Những lá thư ngọn hải đăng', title_en: 'The Lighthouse Letters', source_language: 'en', genre: 'văn học chính thống', setting: 'hiện đại, phương Tây', narrator: 'ngôi thứ ba', tone: 'trầm lắng', suggested_preset: 'western', main_characters: [{ name: 'Elena', vi: 'Elena', gender: 'nữ', role: 'nhân vật chính' }, { name: 'Marcus', vi: 'Marcus', gender: 'nam' }], address_policy: 'tôi - anh/cô' });
  }
  if (/phiếu phân tích bối cảnh/.test(sys)) {
    return '```json\n' + JSON.stringify({ scene: 'Elena đọc thư', narration: 'ngôi ba, trầm', dialogues: [{ speaker: 'Marcus', listener: 'Elena', markers: [2] }], pronoun_pairs: [{ speaker: 'Marcus', listener: 'Elena', self: 'tôi', address: 'cô', relationship: 'bạn cũ', changed: false }, { speaker: 'Elena', listener: 'Marcus', self: 'tôi', address: 'anh', relationship: 'bạn cũ', changed: false }], terms: [{ category: 'place', source: 'harbour', vi: 'bến cảng', en: 'harbour' }], watch: ['1987', 'seventeen steps'] }) + '\n```';
  }
  if (/TỔNG BIÊN TẬP|editor-in-chief/.test(sys)) {
    const draft = user.split(/BẢN DỊCH NHÁP:/)[1] || '';
    return `<check>{"missing": [], "fixed": ["nhịp câu"], "ok": true}</check>\n<translation>\n${markers(draft).map((m) => `[[${m.k}]] ${m.t.replace(/^VI: /, 'VI✓ ')}`).join('\n\n')}\n</translation>`;
  }
  if (/kiểm định viên ĐỘC LẬP/.test(sys)) return '{"complete": true, "issues": []}';
  if (/Trả lời đúng một từ/.test(sys)) return 'ok';
  if (/cộng sự sáng tác/.test(sys)) return 'Gợi ý viết tiếp: Cơn mưa vẫn chưa dứt.';
  if (/trợ lý biên tập/.test(sys)) return /JSON/.test(user) ? '{"corrected":"đã sửa","issues":[],"options":[{"text":"liếc","nuance":"nhanh"}]}' : 'Đoạn văn đã được viết lại mượt hơn.';
  // translation (step 2 or repair)
  const passage = user.includes('ĐOẠN CẦN DỊCH') ? user.split('ĐOẠN CẦN DỊCH')[1].split('YÊU CẦU ĐỊNH DẠNG')[0]
    : user.includes('PASSAGE TO TRANSLATE') ? user.split('PASSAGE TO TRANSLATE')[1].split('OUTPUT FORMAT')[0]
      : user.split(/Chỉ dịch DUY NHẤT đoạn sau[^\n]*\n|Translate ONLY this paragraph[^\n]*\n/)[1] || user;
  let ms = markers(passage);
  if (process.env.FAKE_DROP_MARKER === '1' && ms.length > 2 && !/DUY NHẤT/.test(user)) ms = ms.filter((_, i) => i !== 1);
  const en = /PASSAGE TO TRANSLATE|Translate ONLY/.test(user);
  return ms.map((m) => `[[${m.k}${m.h ? '|H' : ''}]] ${en ? 'EN: ' : 'VI: '}${m.t}`).join('\n\n');
}

let n = 0;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS', 'access-control-expose-headers': 'retry-after' };
http.createServer((req, res) => {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', async () => {
    n++;
    const j = JSON.parse(body || '{}');
    const sys = j.messages?.find((m) => m.role === 'system')?.content || '';
    const user = j.messages?.filter((m) => m.role === 'user').map((m) => m.content).join('\n') || '';
    if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ n, at: Date.now(), sys: sys.slice(0, 60), user: user.slice(-300) }) + '\n');
    if (DELAY) await new Promise((r) => setTimeout(r, DELAY));
    if (process.env.FAKE_QUOTA_FILE && fs.existsSync(process.env.FAKE_QUOTA_FILE)) {
      res.writeHead(429, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ error: { message: 'You exceeded your current quota, please check your plan and billing details.', type: 'insufficient_quota' } }));
    }
    if (FAIL && Math.random() < FAIL) {
      const code = Math.random() < 0.5 ? 429 : 503;
      res.writeHead(code, { 'content-type': 'application/json', 'retry-after': '1' });
      return res.end(JSON.stringify({ error: { message: code === 429 ? 'Rate limit reached' : 'Service unavailable' } }));
    }
    const content = reply(sys, user);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
  });
}).listen(PORT, '127.0.0.1', () => console.log('fake llm on', PORT));
