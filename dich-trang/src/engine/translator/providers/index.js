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

/** Every key the user pasted for a provider (one per line, or separated by commas / spaces). */
export function splitKeys(raw) {
  return [...new Set(String(raw || '').split(/[\s,;]+/).map((k) => k.trim()).filter((k) => k.length >= 8))];
}

/**
 * Automatic rotation between every key of every AI you set up (free tiers first). A key that is out of
 * free requests / rate-limited rests for a while and the next key takes over immediately. Only when ALL
 * keys are resting does the error reach the queue, which then waits and resumes by itself — so a book
 * of any length always finishes, for free, without anyone watching. More keys = faster.
 */
const resting = new Map(); // `${provider}#${key tail}` → time it may be used again
const REST_MS = { rate_limit: 60 * 1000, quota: 30 * 60 * 1000, auth: 6 * 3600 * 1000, model_gone: 6 * 3600 * 1000, refusal: 0 };
const turn = new Map(); // provider → round-robin counter, so work is spread over all keys
const slotId = (c) => `${c.id}#${String(c.apiKey || '').slice(-10)}`;
function expand(cfg, meta) {
  const keys = splitKeys(cfg.apiKey);
  if (!keys.length) return meta?.needsKey ? [] : [cfg];
  const n = (turn.get(cfg.id) || 0) % keys.length; turn.set(cfg.id, n + 1);
  return [...keys.slice(n), ...keys.slice(0, n)].map((k) => ({ ...cfg, apiKey: k }));
}
export function chainFor(role) {
  const first = roleConfig(role);
  const list = [...expand(first, registry.get(first.id)?.meta)];
  if (getSetting('autoFallback', true) !== false) {
    for (const meta of listProviders()) {
      if (meta.id === first.id) continue;
      const c = providerConfig(meta.id);
      if (meta.needsKey) { if (splitKeys(c.apiKey).length) list.push(...expand(c, meta)); continue; }
      const usable = meta.id === 'ollama' ? !!getSetting('providers', {}).ollama?.baseUrl : !!c.baseUrl;
      if (usable) list.push(c);
    }
  }
  return list;
}
export function providerStatus() {
  const now = Date.now();
  return Object.fromEntries([...resting].filter(([, t]) => t > now).map(([k, t]) => [k, t]));
}
/** Forget rests (e.g. after the user changed keys in Settings). */
export function clearResting() { resting.clear(); }

export async function callModel(role, { system, messages, maxTokens }) {
  const chain = chainFor(role);
  if (!chain.length) throw new ProviderError('auth', 'Chưa có key AI nào. Vào Cài đặt → AI dịch để dán key Gemini miễn phí.');
  let lastErr = null; let soonest = Infinity; let hardErr = null;
  for (const cfg of chain) {
    const p = registry.get(cfg.id);
    if (!p) continue;
    const sid = slotId(cfg);
    const until = resting.get(sid) || 0;
    if (until > Date.now()) { soonest = Math.min(soonest, until); continue; }
    try {
      const r = await p.complete({ ...cfg, system, messages, maxTokens });
      resting.delete(sid);
      return { ...r, provider: cfg.id };
    } catch (e) {
      lastErr = e;
      const rest = e.kind in REST_MS ? Math.max(REST_MS[e.kind], e.retryAfterMs || 0) : null;
      if (rest == null || chain.length === 1) throw e; // network/server/bad request: the queue's own retry handles it
      if (e.kind === 'auth' || e.kind === 'model_gone') hardErr = hardErr || e;
      if (rest > 0) { resting.set(sid, Date.now() + rest); if (e.kind !== 'auth' && e.kind !== 'model_gone') soonest = Math.min(soonest, Date.now() + rest); }
      emit('provider', { id: cfg.id, kind: e.kind, until: Date.now() + rest });
    }
  }
  // every key failed: if none is merely resting, it is a setup problem the user must see
  if (!Number.isFinite(soonest) && hardErr) throw hardErr;
  if (lastErr?.kind === 'refusal') throw lastErr;
  throw new ProviderError('rate_limit', 'Mọi key đang tạm hết lượt miễn phí — app tự dịch tiếp khi có lượt mới.', { retryAfterMs: Number.isFinite(soonest) ? Math.max(5000, soonest - Date.now()) : 60000 });
}

const mask = (k) => (k ? `${k.slice(0, 4)}…${k.slice(-4)}` : '');
export async function testProvider(id, override = {}) {
  const p = registry.get(id);
  const cfg = { ...providerConfig(id), ...Object.fromEntries(Object.entries(override).filter(([, v]) => v)) };
  const keys = splitKeys(cfg.apiKey);
  // test every pasted key separately, so the user sees exactly which ones work
  const one = async (apiKey) => {
    try {
      const r = await p.complete({ ...cfg, apiKey, system: 'Trả lời đúng một từ.', messages: [{ role: 'user', content: 'Nói "ok".' }], maxTokens: 2000 });
      return { key: mask(apiKey), ok: true, text: r.text, model: r.model };
    } catch (e) {
      // a key that is only out of free requests right now is still a valid key
      if (e.kind === 'rate_limit') return { key: mask(apiKey), ok: true, text: 'ok', note: 'Key đúng, đang tạm hết lượt' };
      return { key: mask(apiKey), ok: false, error: e.message, kind: e.kind };
    }
  };
  if (!keys.length) { if (p.meta.needsKey) throw new ProviderError('auth', 'Chưa nhập key.'); return { results: [await one('')] }; }
  const results = [];
  for (const k of keys.slice(0, 50)) results.push(await one(k));
  return { results, ok: results.filter((r) => r.ok).length, total: results.length };
}
