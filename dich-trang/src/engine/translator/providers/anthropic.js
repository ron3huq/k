import Anthropic from '@anthropic-ai/sdk';
import { ProviderError } from './errors.js';

export const meta = {
  id: 'anthropic',
  name: 'Anthropic Claude',
  needsKey: true,
  defaultModel: 'claude-opus-5-5',
  models: ['claude-opus-5-5', 'claude-fable-5-2', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
};

const clients = new Map();
function client(apiKey, baseUrl) {
  const k = `${apiKey}|${baseUrl || ''}`;
  if (!clients.has(k)) {
    // maxRetries 0: the persistent queue owns retries (it classifies quota vs rate-limit vs network).
    clients.set(k, new Anthropic({ apiKey, baseURL: baseUrl || undefined, maxRetries: 0, timeout: 60 * 60 * 1000, dangerouslyAllowBrowser: true }));
  }
  return clients.get(k);
}

function classify(e) {
  if (e instanceof ProviderError) return e;
  const type = e?.type || e?.error?.error?.type || '';
  const msg = e?.message || String(e);
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new ProviderError('timeout', msg);
  if (e instanceof Anthropic.APIConnectionError) return new ProviderError('network', msg);
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
    return new ProviderError('auth', msg, { status: e.status });
  }
  if (e instanceof Anthropic.RateLimitError) {
    const ra = Number(e.headers?.get?.('retry-after')) * 1000 || undefined;
    return new ProviderError('rate_limit', msg, { status: 429, retryAfterMs: ra });
  }
  if (e instanceof Anthropic.APIError) {
    if (e.status === 402 || type === 'billing_error' || /credit balance|billing/i.test(msg)) {
      return new ProviderError('quota', msg, { status: e.status });
    }
    if (type === 'overloaded_error' || type === 'rate_limit_error') return new ProviderError('rate_limit', msg, { status: e.status });
    if (type === 'api_error' || (e.status && e.status >= 500)) return new ProviderError('server', msg, { status: e.status });
    if (type === 'authentication_error' || type === 'permission_error') return new ProviderError('auth', msg, { status: e.status });
    if (!e.status) return new ProviderError('server', msg); // stream-time errors carry no status
    return new ProviderError('bad_request', msg, { status: e.status });
  }
  return new ProviderError('network', msg);
}

/**
 * Streams the response (long outputs never hit HTTP timeouts) and returns the final text.
 * Adaptive thinking is used so the model can reason privately (context analysis, self-review)
 * before writing; only the final text is returned.
 */
export async function complete({ apiKey, baseUrl, model, system, messages, maxTokens = 64000, effort = 'high', fallbacks = true }) {
  if (!apiKey) throw new ProviderError('auth', 'Chưa có API key Anthropic — vào Cài đặt → Nhà cung cấp để nhập.');
  const c = client(apiKey, baseUrl);
  const params = {
    model: model || meta.defaultModel,
    max_tokens: maxTokens,
    system,
    messages,
    thinking: { type: 'adaptive' },
    output_config: { effort },
  };
  try {
    let msg;
    if (fallbacks && /^claude-(fable-5|opus-5|sonnet-5-5)/.test(params.model)) {
      // Server-side refusal fallback: if the main model declines, the API re-runs on a fallback model.
      msg = await c.beta.messages
        .stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
        .finalMessage();
    } else {
      msg = await c.messages.stream(params).finalMessage();
    }
    if (msg.stop_reason === 'refusal') {
      throw new ProviderError('refusal', `Mô hình từ chối xử lý đoạn này (${msg.stop_details?.category || 'không rõ lý do'}).`);
    }
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (msg.stop_reason === 'max_tokens') {
      throw new ProviderError('too_long', 'Đầu ra vượt giới hạn max_tokens — đoạn sẽ được chia nhỏ hơn.');
    }
    return { text, usage: msg.usage };
  } catch (e) {
    throw classify(e);
  }
}
