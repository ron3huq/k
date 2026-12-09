import * as anthropic from './anthropic.js';
import * as gemini from './gemini.js';
import * as ollama from './ollama.js';
import { makeOpenAI } from './openai.js';
import { getSetting } from '../../db/index.js';
const ENV_KEYS = {};
const ENV_URLS = { ollama: 'http://127.0.0.1:11434' };
import { ProviderError } from './errors.js';

/**
 * Provider registry. To add a provider: create a module exporting `meta` + `complete()` and register it here.
 * Nothing else in the app needs to change.
 */
const registry = new Map();
export function registerProvider(p) { registry.set(p.meta.id, p); }

registerProvider(anthropic);
registerProvider(makeOpenAI({ id: 'openai', name: 'OpenAI', defaultBase: 'https://api.openai.com/v1', defaultModel: 'gpt-5', models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1'] }));
registerProvider(gemini);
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
  const id = r.provider || getSetting('defaultProvider', 'anthropic');
  const base = providerConfig(id);
  return { ...base, model: r.model || base.model };
}

export async function callModel(role, { system, messages, maxTokens }) {
  const cfg = roleConfig(role);
  const p = registry.get(cfg.id);
  if (!p) throw new ProviderError('auth', `Nhà cung cấp "${cfg.id}" không tồn tại.`);
  return p.complete({ ...cfg, system, messages, maxTokens });
}

export async function testProvider(id, override = {}) {
  const p = registry.get(id);
  const cfg = { ...providerConfig(id), ...Object.fromEntries(Object.entries(override).filter(([, v]) => v)) };
  const r = await p.complete({ ...cfg, system: 'Trả lời đúng một từ.', messages: [{ role: 'user', content: 'Nói "ok".' }], maxTokens: 2000 });
  return r.text;
}
