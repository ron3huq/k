import { ProviderError, classifyHttp, fetchWithIdle } from './errors.js';

export const meta = {
  id: 'gemini', name: 'Google Gemini', needsKey: true, free: true, keyUrl: 'https://aistudio.google.com/apikey',
  note: 'Miễn phí, dịch văn chương tốt nhất trong nhóm miễn phí',
  defaultModel: 'gemini-2.5-flash', models: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'],
};

export async function complete({ apiKey, baseUrl, model, system, messages, maxTokens = 32000 }) {
  if (!apiKey) throw new ProviderError('auth', 'Chưa có API key Gemini.');
  const base = (baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
  const m = model || meta.defaultModel;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map((x) => ({ role: x.role === 'assistant' ? 'model' : 'user', parts: [{ text: x.content }] })),
    generationConfig: { maxOutputTokens: maxTokens },
  };
  const res = await fetchWithIdle(`${base}/models/${encodeURIComponent(m)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const e = classifyHttp(res.status, res.text, res.headers.get('retry-after'));
    if (res.status === 400 && /API key not valid/i.test(res.text)) throw new ProviderError('auth', e.message);
    throw e;
  }
  const data = JSON.parse(res.text);
  const cand = data.candidates?.[0];
  if (!cand) {
    if (data.promptFeedback?.blockReason) throw new ProviderError('refusal', `Gemini chặn: ${data.promptFeedback.blockReason}`);
    throw new ProviderError('server', 'Phản hồi rỗng');
  }
  if (cand.finishReason === 'MAX_TOKENS') throw new ProviderError('too_long', 'Đầu ra bị cắt do giới hạn độ dài.');
  if (cand.finishReason === 'SAFETY') throw new ProviderError('refusal', 'Gemini chặn đoạn này vì lý do an toàn.');
  return { text: (cand.content?.parts || []).map((p) => p.text || '').join(''), usage: data.usageMetadata };
}
