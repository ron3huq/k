/**
 * A tiny Express-compatible router so the engine's HTTP-style API (`GET /books/:id` …) runs in-process,
 * inside the worker. Requests come from the UI through postMessage instead of the network.
 */
export function Router() {
  const routes = [];
  const add = (method) => (path, ...handlers) => {
    const keys = [];
    const re = path instanceof RegExp ? path : new RegExp(`^${path.replace(/\/$/, '').replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}/?$`);
    routes.push({ method, re, keys, handlers });
  };
  const r = { routes, get: add('GET'), post: add('POST'), put: add('PUT'), patch: add('PATCH'), delete: add('DELETE'), mounts: [] };
  r.use = (prefix, sub) => { r.mounts.push({ prefix: prefix.replace(/\/$/, ''), sub }); };
  return r;
}

function match(router, method, path) {
  for (const m of router.mounts) {
    if (path === m.prefix || path.startsWith(`${m.prefix}/`)) {
      const hit = match(m.sub, method, path.slice(m.prefix.length) || '/');
      if (hit) return hit;
    }
  }
  for (const rt of router.routes) {
    if (rt.method !== method) continue;
    const mm = path.match(rt.re);
    if (mm) return { rt, params: Object.fromEntries(rt.keys.map((k, i) => [k, decodeURIComponent(mm[i + 1])])) };
  }
  return null;
}

/** Dispatch one request → { status, json } or { status, blob, name } */
export async function dispatch(root, { method, url, body, file }) {
  const u = new URL(url, 'http://engine');
  const hit = match(root, method.toUpperCase(), u.pathname);
  if (!hit) return { status: 404, json: { error: `Không có API ${method} ${u.pathname}` } };
  return new Promise((resolve) => {
    let status = 200; const headers = {};
    const res = {
      status(c) { status = c; return res; },
      set(h) { Object.assign(headers, h); return res; },
      json(o) { resolve({ status, json: o }); },
      send(data) { resolve({ status, blob: data instanceof Blob ? data : new Blob([data], { type: headers['content-type'] || 'application/octet-stream' }), name: headers.filename }); },
    };
    const req = { params: hit.params, query: Object.fromEntries(u.searchParams), body: body || {}, file: file || null };
    const handlers = hit.rt.handlers;
    let i = 0;
    const next = async (err) => {
      if (err) return resolve({ status: 500, json: { error: err.message || String(err) } });
      const h = handlers[i++];
      if (!h) return;
      try { await h(req, res, next); } catch (e) { resolve({ status: 500, json: { error: e?.message || String(e) } }); }
    };
    next();
  });
}

/** multer stand-in: the uploaded file already arrives in req.file ({ name, type, size, data: Blob }). */
export const upload = { single: () => (req, res, next) => next() };
