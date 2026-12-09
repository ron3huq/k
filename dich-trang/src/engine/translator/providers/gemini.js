import { ProviderError, classifyHttp, fetchWithIdle } from './errors.js';

export const meta = {
  id: 'gemini', name: 'Google Gemini', needsKey: true, free: true, keyUrl: 'https://aistudio.google.com/apikey', keyPrefix: 'AIza',
  note: 'Miễn phí. Nhập được nhiều key — key nào hết lượt thì app tự dùng key khác.',
  defaultModel: 'auto', models: ['auto'],
};

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
/**
 * Google renames / retires models often ("gemini-2.5-flash is no longer available to new users").
 * So the app never hard-codes one: it asks Google which models this key may use and ranks them.
 * Free quotas are counted per model, so when one model is out of free requests the next one is used.
 */
const listCache = new Map(); // key → { at, models: [] }
const dead = new Set(); // `${key}|${model}` that answered 404 / retired
const resting = new Map(); // `${key}|${model}` → time it may be used again

function rank(name) {
  const n = name.toLowerCase();
  if (!/gemini/.test(n) || /(embed|aqa|imagen|image|tts|audio|live|vision|robotics|learnlm|gemma|computer-use|native)/.test(n)) return -1;
  const v = Number((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  let s = v * 100;
  if (/flash/.test(n) && !/lite/.test(n)) s += 30; // best balance of quality and free quota
  else if (/flash-lite/.test(n)) s += 20;
  else if (/pro/.test(n)) s += 10; // smallest free quota
  if (/preview|exp/.test(n)) s -= 5;
  if (/latest/.test(n)) s += 1;
  return s;
}

async function modelsFor(apiKey, base) {
  const c = listCache.get(apiKey);
  if (c && Date.now() - c.at < 6 * 3600 * 1000) return c.models;
  const res = await fetchWithIdle(`${base}/models?pageSize=200`, { headers: { 'x-goog-api-key': apiKey } }, 60000);
  if (!res.ok) {
    const e = classifyHttp(res.status, res.text);
    if (res.status === 400 && /API key not valid|API_KEY_INVALID/i.test(res.text)) throw new ProviderError('auth', 'Key Gemini không đúng. Key đúng bắt đầu bằng "AIza…" — lấy tại aistudio.google.com/apikey.', { status: 400 });
    throw e;
  }
  const data = JSON.parse(res.text);
  const models = (data.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((n) => rank(n) >= 0)
    .sort((a, b) => rank(b) - rank(a));
  listCache.set(apiKey, { at: Date.now(), models });
  return models;
}

async function callOne({ apiKey, base, model, system, messages, maxTokens }) {
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map((x) => ({ role: x.role === 'assistant' ? 'model' : 'user', parts: [{ text: x.content }] })),
    generationConfig: { maxOutputTokens: maxTokens },
  };
  const res = await fetchWithIdle(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(body),
  });
  if (!res.ok) {
    if (res.status === 400 && /API key not valid|API_KEY_INVALID/i.test(res.text)) throw new ProviderError('auth', 'Key Gemini không đúng. Key đúng bắt đầu bằng "AIza…" — lấy tại aistudio.google.com/apikey.', { status: 400 });
    if (res.status === 404 || /no longer available|is not found|not supported for generateContent/i.test(res.text)) throw new ProviderError('model_gone', `Mẫu ${model} không còn dùng được`, { status: res.status });
    throw classifyHttp(res.status, res.text, res.headers.get('retry-after'));
  }
  const data = JSON.parse(res.text);
  const cand = data.candidates?.[0];
  if (!cand) {
    if (data.promptFeedback?.blockReason) throw new ProviderError('refusal', `Gemini từ chối đoạn này (${data.promptFeedback.blockReason}).`);
    throw new ProviderError('server', 'Gemini trả về rỗng, sẽ thử lại.');
  }
  if (cand.finishReason === 'MAX_TOKENS') throw new ProviderError('too_long', 'Đầu ra bị cắt do giới hạn độ dài.');
  if (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT') throw new ProviderError('refusal', 'Gemini từ chối đoạn này vì bộ lọc an toàn.');
  return { text: (cand.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join(''), usage: data.usageMetadata, model };
}

export async function complete({ apiKey, baseUrl, model, system, messages, maxTokens = 32000 }) {
  if (!apiKey) throw new ProviderError('auth', 'Chưa có key Gemini.');
  const base = (baseUrl || BASE).replace(/\/$/, '');
  const wanted = model && model !== 'auto' ? [model] : [];
  let list = [];
  try { list = await modelsFor(apiKey, base); } catch (e) { if (e.kind === 'auth') throw e; if (!wanted.length) throw e; }
  const candidates = [...new Set([...wanted, ...list])].filter((m) => !dead.has(`${apiKey}|${m}`)).slice(0, 6);
  if (!candidates.length) throw new ProviderError('model_gone', 'Key này không còn mẫu Gemini nào dùng được.');
  let last = null; let soonest = Infinity;
  for (const m of candidates) {
    const id = `${apiKey}|${m}`;
    const until = resting.get(id) || 0;
    if (until > Date.now()) { soonest = Math.min(soonest, until); continue; }
    try {
      return await callOne({ apiKey, base, model: m, system, messages, maxTokens });
    } catch (e) {
      last = e;
      if (e.kind === 'model_gone') { dead.add(id); continue; }
      if (e.kind === 'rate_limit' || e.kind === 'quota') {
        const ms = Math.max(e.retryAfterMs || 0, e.kind === 'quota' ? 30 * 60000 : 60000);
        resting.set(id, Date.now() + ms); soonest = Math.min(soonest, Date.now() + ms); continue;
      }
      throw e; // auth, refusal, network…: handled by the caller
    }
  }
  // some model is only out of free requests → wait for it; every model retired → a real setup problem
  if (!Number.isFinite(soonest) && last?.kind === 'model_gone') throw new ProviderError('model_gone', 'Key này không còn mẫu Gemini nào dùng được. Hãy tạo key mới tại aistudio.google.com/apikey.');
  throw new ProviderError('rate_limit', 'Key Gemini này tạm hết lượt miễn phí.', { retryAfterMs: Number.isFinite(soonest) ? soonest - Date.now() : 60000 });
}
