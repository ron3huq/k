import { ProviderError, classifyHttp, fetchWithIdle } from './errors.js';

export const meta = {
  id: 'ollama', name: 'Ollama (model chạy trên máy)', needsKey: false, configurableBaseUrl: true,
  defaultModel: 'qwen2.5:14b', models: ['qwen2.5:14b', 'qwen2.5:32b', 'llama3.1:8b', 'gemma2:27b'],
};

export async function complete({ baseUrl, model, system, messages, maxTokens = 16000 }) {
  const base = (baseUrl || 'http://127.0.0.1:11434').replace(/\/$/, '');
  const res = await fetchWithIdle(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: model || meta.defaultModel,
      stream: false,
      messages: [{ role: 'system', content: system }, ...messages],
      options: { num_predict: maxTokens, num_ctx: 32768 },
    }),
  });
  if (!res.ok) {
    if (res.status === 404) throw new ProviderError('auth', `Ollama chưa có model "${model}". Chạy: ollama pull ${model}`);
    throw classifyHttp(res.status, res.text);
  }
  const data = JSON.parse(res.text);
  return { text: data.message?.content || '', usage: { input_tokens: data.prompt_eval_count, output_tokens: data.eval_count } };
}
