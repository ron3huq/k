async function req(method, url, body) {
  const opt = { method, headers: {} };
  if (body instanceof FormData) opt.body = body;
  else if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch(`/api${url}`, opt);
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : r;
  if (!r.ok) throw new Error(data?.error || `Lỗi ${r.status}`);
  return data;
}
export const api = {
  get: (u) => req('GET', u),
  post: (u, b) => req('POST', u, b ?? {}),
  put: (u, b) => req('PUT', u, b),
  patch: (u, b) => req('PATCH', u, b),
  del: (u) => req('DELETE', u),
};
export const media = (rel) => (rel ? `/media/${rel}` : null);

/** Shared SSE connection; components subscribe with onEvent(type, fn). */
const listeners = new Set();
let es = null;
function connect() {
  es = new EventSource('/api/events');
  es.onmessage = (m) => { try { const e = JSON.parse(m.data); for (const l of listeners) l(e); } catch { /* ignore */ } };
  es.onerror = () => { es.close(); setTimeout(connect, 2000); };
}
export function onEvent(fn) {
  if (!es) connect();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function download(url) {
  const a = document.createElement('a'); a.href = url; a.download = ''; document.body.appendChild(a); a.click(); a.remove();
}
