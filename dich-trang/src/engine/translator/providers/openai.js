import { ProviderError, classifyHttp, fetchWithIdle } from './errors.js';

/** OpenAI and any OpenAI-compatible endpoint (OpenRouter, LM Studio, vLLM, DeepSeek...). */
export function makeOpenAI({ id, name, defaultBase, defaultModel, models, needsKey = true, free = false, keyUrl = '', maxOut = 0, tokenParam = 'max_completion_tokens', note = '' }) {
  return {
    meta: { id, name, needsKey, defaultModel, models, configurableBaseUrl: !['openai', 'groq', 'openrouter', 'mistral', 'cerebras'].includes(id), free, keyUrl, note },
    async complete({ apiKey, baseUrl, model, system, messages, maxTokens = 32000, effort = 'high' }) {
      if (needsKey && !apiKey) throw new ProviderError('auth', `Chưa có API key cho ${name}.`);
      const base = (baseUrl || defaultBase || '').replace(/\/$/, '');
      if (!base) throw new ProviderError('auth', `Chưa cấu hình địa chỉ máy chủ cho ${name}.`);
      const body = {
        model: model || defaultModel,
        messages: [{ role: 'system', content: system }, ...messages],
        [tokenParam]: maxOut ? Math.min(maxOut, maxTokens) : maxTokens,
      };
      if (id === 'openai' && /^(o\d|gpt-5)/.test(body.model)) body.reasoning_effort = effort === 'max' || effort === 'xhigh' ? 'high' : effort;
      const res = await fetchWithIdle(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}), ...(id === 'openrouter' ? { 'X-Title': 'Dich Trang' } : {}) },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw classifyHttp(res.status, res.text, res.headers.get('retry-after'));
      let data;
      try { data = JSON.parse(res.text); } catch { throw new ProviderError('server', 'Phản hồi không phải JSON hợp lệ'); }
      const choice = data.choices?.[0];
      if (!choice) throw new ProviderError('server', 'Phản hồi rỗng');
      if (choice.finish_reason === 'length') throw new ProviderError('too_long', 'Đầu ra bị cắt do giới hạn độ dài.');
      if (choice.finish_reason === 'content_filter') throw new ProviderError('refusal', 'Bộ lọc nội dung của nhà cung cấp chặn đoạn này.');
      return { text: choice.message?.content || '', usage: data.usage };
    },
  };
}
