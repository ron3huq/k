import { useEffect, useState } from 'react';

/**
 * Client for the in-app engine (a Web Worker — see src/engine/worker.js). Same HTTP-style API as before,
 * but nothing leaves the device except calls to the AI provider you configured.
 */
let worker = null;
let seq = 0;
const pending = new Map();
const listeners = new Set();
let readyP = null;

function boot() {
  if (readyP) return readyP;
  worker = new Worker(new URL('../engine/worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (ev) => {
    const m = ev.data;
    if (m.kind === 'event') { for (const l of listeners) { try { l(m.event); } catch { /* ignore */ } } return; }
    const p = pending.get(m.id); if (!p) return;
    pending.delete(m.id);
    p(m);
  };
  worker.onerror = (e) => { console.error('engine error', e.message); };
  readyP = send({ kind: 'init', base: new URL('./', document.baseURI).href }).then((m) => {
    if (!m.ok) throw new Error(m.json?.error || 'Không khởi động được');
    return m.json;
  });
  return readyP;
}
function send(msg) {
  return new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); worker.postMessage({ ...msg, id }); });
}
export const engineReady = () => boot();

async function req(method, url, body) {
  await boot();
  let file = null; let data = body;
  if (body instanceof FormData) {
    data = {};
    for (const [k, v] of body.entries()) { if (v instanceof Blob) file = v; else data[k] = v; }
  }
  const m = await send({ kind: 'req', method, url: `/api${url}`, body: data, file });
  if (!m.ok) throw new Error(m.json?.error || `Lỗi ${m.status}`);
  return m.blob ? m.blob : m.json;
}
export const api = {
  get: (u) => req('GET', u),
  post: (u, b) => req('POST', u, b ?? {}),
  put: (u, b) => req('PUT', u, b),
  patch: (u, b) => req('PATCH', u, b),
  del: (u) => req('DELETE', u),
  upload: (u, file, fields = {}) => { const fd = new FormData(); fd.append('file', file); for (const [k, v] of Object.entries(fields)) fd.append(k, typeof v === 'string' ? v : JSON.stringify(v)); return req('POST', u, fd); },
};

/** Files stored by the engine (images, custom backgrounds) → object URLs, cached. */
const urlCache = new Map();
export function fileUrl(path) {
  if (!path) return Promise.resolve(null);
  if (!urlCache.has(path)) {
    urlCache.set(path, boot().then(() => send({ kind: 'req', method: 'GET', url: path.startsWith('/') ? path : `/media/${path}` }))
      .then((m) => (m.blob ? URL.createObjectURL(m.blob) : null)).catch(() => null));
  }
  return urlCache.get(path);
}
export const mediaUrl = (rel) => fileUrl(rel ? `/media/${rel}` : null);
export function useFileUrl(path) {
  const [u, setU] = useState(null);
  useEffect(() => { let on = true; setU(null); fileUrl(path).then((x) => on && setU(x)); return () => { on = false; }; }, [path]);
  return u;
}
export const useMedia = (rel) => useFileUrl(rel ? `/media/${rel}` : null);

export function onEvent(fn) { listeners.add(fn); boot().catch(() => {}); return () => listeners.delete(fn); }

/** Save a Blob: share sheet on phones (when supported), download elsewhere. */
export async function saveBlob(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (/Android|iPhone|iPad/i.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch { /* fall back to download */ }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/** Engine download endpoint → file on the user's device. */
export async function download(url, fallbackName = 'file') {
  await boot();
  const m = await send({ kind: 'req', method: 'GET', url: url.startsWith('/api') ? url : `/api${url}` });
  if (!m.ok) throw new Error(m.json?.error || 'Không tải được');
  await saveBlob(m.blob, m.name || fallbackName);
}
/** @deprecated sync URLs no longer exist; use useMedia(rel) or <Media>. */ export const media = () => null;
