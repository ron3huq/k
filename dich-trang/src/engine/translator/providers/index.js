import * as anthropic from './anthropic.js';
import * as gemini from './gemini.js';
import * as ollama from './ollama.js';
import { makeOpenAI } from './openai.js';
import { getSetting } from '../../db/index.js';
const ENV_KEYS = {};
const ENV_URLS = { ollama: 'http://127.0.0.1:11434' };
import { ProviderError } from './errors.js';
import { emit } from '../../events.js';

/**
 * Provider registry. To add a provider: create a module exporting `meta` + `complete()` and register it here.
 * Nothing else in the app needs to change.
 */
const registry = new Map();
export function registerProvider(p) { registry.set(p.meta.id, p); }

// Free tiers first (each needs only a free sign-up key); then paid; then local/custom.
registerProvider(gemini);
registerProvider(makeOpenAI({ id: 'groq', name: 'Groq', defaultBase: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile', models: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'qwen/qwen3-32b'], free: true, keyUrl: 'https://console.groq.com/keys', maxOut: 16000, note: 'Miễn phí, cực nhanh' }));
registerProvider(makeOpenAI({ id: 'cerebras', name: 'Cerebras', defaultBase: 'https://api.cerebras.ai/v1', defaultModel: 'gpt-oss-120b', models: ['gpt-oss-120b', 'llama-3.3-70b', 'qwen-3-235b-a22b-instruct-2507'], free: true, keyUrl: 'https://cloud.cerebras.ai/', maxOut: 16000, note: 'Miễn phí, nhanh' }));
registerProvider(makeOpenAI({ id: 'mistral', name: 'Mistral', defaultBase: 'https://api.mistral.ai/v1', defaultModel: 'mistral-large-latest', models: ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest'], free: true, keyUrl: 'https://console.mistral.ai/api-keys', maxOut: 16000, tokenParam: 'max_tokens', note: 'Miễn phí (gói Experiment)' }));
registerProvider(makeOpenAI({ id: 'openrouter', name: 'OpenRouter', defaultBase: 'https://openrouter.ai/api/v1', defaultModel: 'deepseek/deepseek-chat-v3-0324:free', models: ['deepseek/deepseek-chat-v3-0324:free', 'meta-llama/llama-3.3-70b-instruct:free', 'qwen/qwen3-235b-a22b:free'], free: true, keyUrl: 'https://openrouter.ai/keys', maxOut: 16000, tokenParam: 'max_tokens', note: 'Miễn phí với các mô hình có đuôi ":free"' }));
registerProvider(anthropic);
registerProvider(makeOpenAI({ id: 'openai', name: 'OpenAI', defaultBase: 'https://api.openai.com/v1', defaultModel: 'gpt-5', models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1'] }));
registerProvider(ollama);
registerProvider(makeOpenAI({ id: 'openai_compatible', name: 'Tương thích OpenAI (OpenRouter, LM Studio, DeepSeek...)', defaultBase: '', defaultModel: '', models: [], needsKey: false }));

export function listProviders() {
  return [...registry.values()].map((p) => p.meta);
}

/** Resolved config for a provider: key from Settings (local DB) or .env, model, base URL. */
export function providerConfig(id) {
  const all = getSetting('providers', {});
  const cfg = all[id] || {};
  const p = registry.get(id);
  return {
    id,
    apiKey: cfg.apiKey || ENV_KEYS[id] || '',
    baseUrl: cfg.baseUrl || ENV_URLS[id] || '',
    model: cfg.model || p?.meta.defaultModel || '',
    effort: cfg.effort || 'high',
  };
}

/** Role → provider routing. Roles: translate (steps 1-3), verify (strict mode), assist (editor/studio). */
export function roleConfig(role) {
  const routing = getSetting('routing', {});
  const r = routing[role] || routing.translate || {};
  const id = r.provider || getSetting('defaultProvider', 'gemini');
  const base = providerConfig(id);
  return { ...base, model: r.model || base.model };
}

/**
 * Automatic rotation between every AI you added a key for (free tiers first): when one is out of
 * daily quota / rate-limited / refuses a passage, the next one takes over immediately. Only when ALL of
 * them are resting does the error reach the queue, which then waits and resumes by itself — so a book
 * of any length always finishes, for free, without anyone watching.
 */
const resting = new Map(); // provider id → time it may be used again
const REST_MS = { rate_limit: 60 * 1000, quota: 30 * 60 * 1000, auth: 15 * 60 * 1000, refusal: 0 };
export function chainFor(role) {
  const first = roleConfig(role);
  const list = [first];
  if (getSetting('autoFallback', true) !== false) {
    for (const meta of listProviders()) {
      if (meta.id === first.id) continue;
      const c = providerConfig(meta.id);
      const usable = meta.needsKey ? !!c.apiKey : (meta.id === 'ollama' ? !!getSetting('providers', {}).ollama?.baseUrl : !!c.baseUrl);
      if (usable) list.push(c);
    }
  }
  return list;
}
export function providerStatus() {
  const now = Date.now();
  return Object.fromEntries([...resting].filter(([, t]) => t > now).map(([k, t]) => [k, t]));
}

export async function callModel(role, { system, messages, maxTokens }) {
  const chain = chainFor(role);
  let lastErr = null; let soonest = Infinity;
  for (const cfg of chain) {
    const p = registry.get(cfg.id);
    if (!p) continue;
    const until = resting.get(cfg.id) || 0;
    if (until > Date.now()) { soonest = Math.min(soonest, until); continue; }
    try {
      const r = await p.complete({ ...cfg, system, messages, maxTokens });
      resting.delete(cfg.id);
      return { ...r, provider: cfg.id };
    } catch (e) {
      lastErr = e;
      const rest = e.kind in REST_MS ? Math.max(REST_MS[e.kind], e.retryAfterMs || 0) : null;
      if (rest == null || chain.length === 1) throw e; // network/server/bad request: the queue's own retry handles it
      if (rest > 0) { resting.set(cfg.id, Date.now() + rest); soonest = Math.min(soonest, Date.now() + rest); }
      emit('provider', { id: cfg.id, kind: e.kind, until: Date.now() + rest });
    }
  }
  if (lastErr) throw lastErr;
  throw new ProviderError('rate_limit', 'Mọi AI đang tạm nghỉ (hết lượt miễn phí) — sẽ tự dịch tiếp khi có lượt mới.', { retryAfterMs: Number.isFinite(soonest) ? soonest - Date.now() : 60000 });
}

export async function testProvider(id, override = {}) {
  const p = registry.get(id);
  const cfg = { ...providerConfig(id), ...Object.fromEntries(Object.entries(override).filter(([, v]) => v)) };
  const r = await p.complete({ ...cfg, system: 'Trả lời đúng một từ.', messages: [{ role: 'user', content: 'Nói "ok".' }], maxTokens: 2000 });
  return r.text;
}
