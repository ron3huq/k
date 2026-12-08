import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, BookOpen, Hash, Quote, Settings, BarChart3, PenLine, ListOrdered, Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useHotkey } from '../lib/hooks.js';

export default function CommandPalette({ onImport }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [res, setRes] = useState({ books: [], chapters: [], passages: [] });
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  const inp = useRef();
  useHotkey('mod+k', () => setOpen((o) => !o));
  useEffect(() => { const h = () => setOpen(true); window.addEventListener('open-palette', h); return () => window.removeEventListener('open-palette', h); }, []);
  useEffect(() => { if (open) { setTimeout(() => inp.current?.focus(), 30); setQ(''); setSel(0); } }, [open]);
  useEffect(() => {
    if (!q.trim()) { setRes({ books: [], chapters: [], passages: [] }); return; }
    const t = setTimeout(() => api.get(`/search?q=${encodeURIComponent(q)}`).then(setRes).catch(() => {}), 140);
    return () => clearTimeout(t);
  }, [q]);

  const actions = [
    { icon: Plus, label: 'Thêm tác phẩm mới', run: () => onImport() },
    { icon: BookOpen, label: 'Thư viện', run: () => nav('/') },
    { icon: PenLine, label: 'Xưởng viết', run: () => nav('/studio') },
    { icon: ListOrdered, label: 'Hàng đợi dịch', run: () => nav('/queue') },
    { icon: BarChart3, label: 'Thống kê đọc', run: () => nav('/stats') },
    { icon: Settings, label: 'Cài đặt', run: () => nav('/settings') },
  ].filter((a) => !q || a.label.toLowerCase().includes(q.toLowerCase()));
  const items = [
    ...res.books.map((b) => ({ icon: BookOpen, label: b.title_vi || b.title, hint: b.author, run: () => nav(`/book/${b.id}`) })),
    ...res.chapters.map((c) => ({ icon: Hash, label: c.title_vi || c.title, hint: c.book_title, run: () => nav(`/read/${c.book_id}/${c.id}`) })),
    ...res.passages.map((p) => ({ icon: Quote, label: p.snip, hint: `${p.book_title} · ${p.chapter_title}`, run: () => nav(`/read/${p.book_id}/${p.chapter_id}?block=${p.id}`), snippet: true })),
    ...actions,
  ];
  const go = (it) => { setOpen(false); it.run(); };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/25 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <motion.div initial={{ y: -12, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -8, scale: 0.98 }} className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
            <div className="flex items-center gap-3 border-b border-line px-5">
              <Search size={18} className="text-muted" />
              <input ref={inp} value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
                  if (e.key === 'Enter' && items[sel]) go(items[sel]);
                  if (e.key === 'Escape') setOpen(false);
                }}
                placeholder="Tìm sách, chương, câu văn bất kỳ trong toàn thư viện…" className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted/70" />
              <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[10px] text-muted">ESC</kbd>
            </div>
            <div className="max-h-[55vh] overflow-auto p-2">
              {items.length === 0 && <div className="p-8 text-center text-sm text-muted">Không tìm thấy kết quả</div>}
              {items.map((it, i) => (
                <button key={i} onMouseEnter={() => setSel(i)} onClick={() => go(it)} className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${sel === i ? 'bg-ink/[.06]' : ''}`}>
                  <it.icon size={16} className="mt-0.5 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate" dangerouslySetInnerHTML={it.snippet ? { __html: escapeSnip(it.label) } : undefined}>{it.snippet ? undefined : it.label}</span>
                    {it.hint && <span className="block truncate text-xs text-muted">{it.hint}</span>}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function escapeSnip(s = '') {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\[\[/g, '<mark class="hl-amber">').replace(/\]\]/g, '</mark>');
}
