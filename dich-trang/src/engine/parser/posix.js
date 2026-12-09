/** Minimal POSIX path helpers (EPUB internal paths). */
const normalize = (p) => {
  const out = [];
  for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); }
  return out.join('/');
};
export const posix = {
  normalize,
  join: (...xs) => normalize(xs.filter(Boolean).join('/')),
  dirname: (p) => { const i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); },
  extname: (p) => { const m = p.match(/(\.[^./]+)$/); return m ? m[1] : ''; },
};
