/**
 * File storage for images, source files and custom backgrounds: the Origin Private File System
 * (private to the app, survives restarts, no size limit beyond the device's free space).
 * Falls back to memory if OPFS is unavailable.
 */
const mem = new Map();
let rootP = null;
const root = () => (rootP ??= navigator.storage?.getDirectory ? navigator.storage.getDirectory().catch(() => null) : Promise.resolve(null));

async function dirFor(parts, create) {
  let d = await root();
  if (!d) return null;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create });
  return d;
}
const split = (path) => { const parts = path.split('/').filter((x) => x && x !== '..' && x !== '.'); return { dirs: parts.slice(0, -1), name: parts.at(-1) }; };

export async function writeFile(path, data) {
  const { dirs, name } = split(path);
  const d = await dirFor(['files', ...dirs], true).catch(() => null);
  if (!d) { mem.set(path, data); return; }
  const fh = await d.getFileHandle(name, { create: true });
  if (fh.createWritable) { const w = await fh.createWritable(); await w.write(data); await w.close(); return; }
  // Safari: only sync access handles (we are inside a worker, so that's fine)
  const h = await fh.createSyncAccessHandle();
  const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data instanceof Uint8Array ? data : new Uint8Array(data);
  h.truncate(0); h.write(bytes, { at: 0 }); h.flush(); h.close();
}
export async function readFile(path) {
  if (mem.has(path)) return new Blob([mem.get(path)]);
  const { dirs, name } = split(path);
  try { const d = await dirFor(['files', ...dirs], false); if (!d) return null; return await (await d.getFileHandle(name)).getFile(); } catch { return null; }
}
export async function exists(path) { return !!(await readFile(path)); }
export async function removePath(path) {
  for (const k of [...mem.keys()]) if (k === path || k.startsWith(`${path}/`)) mem.delete(k);
  const { dirs, name } = split(path);
  try { const d = await dirFor(['files', ...dirs], false); await d?.removeEntry(name, { recursive: true }); } catch { /* already gone */ }
}
/** List files under a folder recursively → [{ path, file }] */
export async function listFiles(prefix) {
  const out = [];
  for (const [k, v] of mem) if (k.startsWith(`${prefix}/`)) out.push({ path: k, file: new Blob([v]) });
  let d; try { d = await dirFor(['files', ...prefix.split('/').filter(Boolean)], false); } catch { return out; }
  if (!d) return out;
  const walk = async (dir, rel) => {
    for await (const [n, h] of dir.entries()) {
      if (h.kind === 'directory') await walk(h, `${rel}/${n}`);
      else out.push({ path: `${rel}/${n}`, file: await h.getFile() });
    }
  };
  await walk(d, prefix);
  return out;
}

/** Fast synchronous content hash (cyrb53) — used for de-duplicating images. */
export function hashBytes(bytes) {
  let h1 = 0xdeadbeef; let h2 = 0x41c6ce57;
  const n = bytes.length; const step = n > 4e6 ? Math.ceil(n / 4e6) : 1;
  for (let i = 0; i < n; i += step) { const c = bytes[i]; h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0') + n.toString(16));
}
export const extOf = (name = '') => (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
export const baseName = (name = '') => name.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
