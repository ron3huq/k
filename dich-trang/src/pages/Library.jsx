import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Play, ChevronLeft, ChevronRight, Loader2, AlertTriangle, PenLine, Languages, Plus, LayoutGrid, Rows3 } from 'lucide-react';
import { useFetch, useLiveReload, useLocal } from '../lib/hooks.js';
import { BookCover, ProgressRing, EmptyShelf, Skeleton, Segmented, PRESET_NAMES, fmtNum } from '../components/ui.jsx';

function statusBadge(b) {
  if (b.status === 'importing') return <span className="chip border-sky-300/60 text-sky-700 dark:text-sky-300"><Loader2 size={11} className="animate-spin" />Đang trích xuất</span>;
  if (b.status === 'error') return <span className="chip border-rose-300 text-rose-600"><AlertTriangle size={11} />Lỗi nhập</span>;
  const t = b.translation?.targets?.vi || Object.values(b.translation?.targets || {})[0];
  if (b.translation?.alert?.status === 'waiting_quota') return <span className="chip border-amber-300 text-amber-700">Chờ nạp thêm API</span>;
  if (b.translation?.alert?.status === 'waiting_auth') return <span className="chip border-amber-300 text-amber-700">Cần API key</span>;
  if (b.status === 'translating' && t) return <span className="chip border-accent/40 text-accent"><Languages size={11} />{t.percent}%</span>;
  return null;
}

function Hero({ books }) {
  const nav = useNavigate();
  const reading = books.filter((b) => b.reading && b.reading.percent < 99.5).sort((a, b) => (b.reading.updated_at > a.reading.updated_at ? 1 : -1)).slice(0, 3);
  if (!reading.length) return null;
  const [main, ...rest] = reading;
  return (
    <section className="mb-14">
      <div className="eyebrow mb-4">Đọc tiếp</div>
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <motion.button whileHover={{ y: -3 }} onClick={() => nav(`/read/${main.id}/${main.reading.chapter_id || ''}`)}
          className="group relative flex overflow-hidden rounded-[28px] border border-line bg-surface p-7 text-left shadow-soft">
          <div className="absolute inset-0 opacity-[.13]" style={{ background: `radial-gradient(circle at 85% 20%, ${main.cover_color}, transparent 60%)` }} />
          <BookCover book={main} className="relative w-36 shrink-0 md:w-44" size="lg" />
          <div className="relative ml-7 flex min-w-0 flex-1 flex-col">
            <div className="text-xs uppercase tracking-[.2em] text-muted">{main.author || 'Tiếp tục từ chỗ bạn dừng lại'}</div>
            <h2 className="mt-2 font-display text-3xl leading-tight md:text-4xl [text-wrap:balance]">{main.title_vi || main.title}</h2>
            <p className="mt-3 text-sm text-muted">Chương {main.reading.chapter_idx} · {main.reading.chapter_title}</p>
            <div className="mt-auto flex items-center gap-4 pt-6">
              <ProgressRing value={main.reading.percent} size={54} />
              <span className="btn-primary group-hover:shadow-lg"><Play size={15} fill="currentColor" />Tiếp tục đọc</span>
            </div>
          </div>
        </motion.button>
        <div className="grid gap-5">
          {rest.map((b) => (
            <motion.div key={b.id} whileHover={{ y: -2 }}>
              <Link to={`/read/${b.id}/${b.reading.chapter_id || ''}`} className="flex items-center gap-5 rounded-3xl border border-line bg-surface p-4">
                <BookCover book={b} size="sm" className="w-16 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-lg">{b.title_vi || b.title}</div>
                  <div className="truncate text-xs text-muted">Chương {b.reading.chapter_idx} · {b.reading.chapter_title}</div>
                </div>
                <ProgressRing value={b.reading.percent} size={40} />
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Shelf({ title, books }) {
  const ref = useRef();
  if (!books.length) return null;
  const scroll = (d) => ref.current.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="mb-12">
      <div className="mb-4 flex items-end justify-between">
        <h3 className="font-display text-2xl">{title}<span className="ml-2 align-middle text-sm text-muted">{books.length}</span></h3>
        <div className="flex gap-1"><button className="icon-btn" onClick={() => scroll(-1)}><ChevronLeft size={18} /></button><button className="icon-btn" onClick={() => scroll(1)}><ChevronRight size={18} /></button></div>
      </div>
      <div ref={ref} className="no-scrollbar -mx-2 flex snap-x gap-6 overflow-x-auto px-2 pb-6 pt-2">
        {books.map((b) => <BookCard key={b.id} b={b} className="w-36 shrink-0 snap-start md:w-40" />)}
      </div>
    </section>
  );
}

function BookCard({ b, className = '' }) {
  return (
    <Link to={`/book/${b.id}`} className={`group block ${className}`}>
      <motion.div whileHover={{ y: -6, rotate: -0.6 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
        <BookCover book={b} showProgress className="transition-shadow duration-300 group-hover:shadow-[0_30px_50px_-20px_rgb(0_0_0/.45)]" />
      </motion.div>
      <div className="mt-3 line-clamp-2 text-sm font-medium leading-snug">{b.title_vi || b.title}</div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">{statusBadge(b) || <span>{b.chapters} chương</span>}</div>
    </Link>
  );
}

/** Windowed grid: renders only visible rows → smooth with thousands of books. */
function VirtualGrid({ books }) {
  const ref = useRef();
  const [w, setW] = useState(1000);
  const [scroll, setScroll] = useState({ top: 0, h: 900 });
  useEffect(() => {
    const el = ref.current; const sc = el.closest('main');
    const upd = () => { setW(el.clientWidth); const r = el.getBoundingClientRect(); setScroll({ top: -r.top + (sc?.getBoundingClientRect().top || 0), h: sc?.clientHeight || window.innerHeight }); };
    upd();
    const ro = new ResizeObserver(upd); ro.observe(el);
    sc?.addEventListener('scroll', upd, { passive: true });
    return () => { ro.disconnect(); sc?.removeEventListener('scroll', upd); };
  }, []);
  const gap = 28; const minW = 150;
  const cols = Math.max(2, Math.floor((w + gap) / (minW + gap)));
  const cw = (w - gap * (cols - 1)) / cols; const rowH = cw * 1.5 + 72;
  const rows = Math.ceil(books.length / cols);
  const first = Math.max(0, Math.floor(scroll.top / rowH) - 2);
  const last = Math.min(rows, Math.ceil((scroll.top + scroll.h) / rowH) + 2);
  const visible = [];
  for (let r = first; r < last; r++) for (let c = 0; c < cols; c++) { const b = books[r * cols + c]; if (b) visible.push({ b, r, c }); }
  return (
    <div ref={ref} className="relative" style={{ height: rows * rowH }}>
      {visible.map(({ b, r, c }) => (
        <div key={b.id} className="absolute" style={{ top: r * rowH, left: c * (cw + gap), width: cw }}><BookCard b={b} /></div>
      ))}
    </div>
  );
}

export default function Library({ onImport }) {
  const { data: books, loading, reload } = useFetch('/books');
  useLiveReload(reload, ['progress', 'import', 'library', 'book_done']);
  const [filter, setFilter] = useLocal('dt.lib.filter', 'all');
  const [sort, setSort] = useLocal('dt.lib.sort', 'recent');
  const [view, setView] = useLocal('dt.lib.view', 'grid');

  const shelves = useMemo(() => {
    if (!books) return [];
    const s = [];
    s.push(['Đang dịch', books.filter((b) => b.status === 'translating' || b.status === 'importing')]);
    s.push(['Mới thêm', [...books].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 18)]);
    const byPreset = {};
    for (const b of books) if (b.kind !== 'original') (byPreset[b.collection || PRESET_NAMES[b.preset] || 'Khác'] ??= []).push(b);
    for (const [k, v] of Object.entries(byPreset)) if (v.length >= 1) s.push([k, v]);
    s.push(['Tự sáng tác', books.filter((b) => b.kind === 'original')]);
    s.push(['Dịch + đã chỉnh sửa', books.filter((b) => b.kind !== 'original' && b.edited)]);
    return s;
  }, [books]);

  const list = useMemo(() => {
    if (!books) return [];
    let l = books.filter((b) => filter === 'all' || (filter === 'translated' && b.kind !== 'original' && !b.edited) || (filter === 'original' && b.kind === 'original') || (filter === 'edited' && b.edited));
    if (sort === 'title') l = [...l].sort((a, b) => (a.title_vi || a.title).localeCompare(b.title_vi || b.title, 'vi'));
    if (sort === 'progress') l = [...l].sort((a, b) => (b.reading?.percent || 0) - (a.reading?.percent || 0));
    if (sort === 'added') l = [...l].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    return l;
  }, [books, filter, sort]);

  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Chào buổi sáng' : hour < 14 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

  return (
    <div className="paper-grain min-h-full">
      <div className="mx-auto max-w-[1400px] px-6 py-10 md:px-12">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="eyebrow">{greet}</div>
            <h1 className="mt-2 font-display text-4xl md:text-5xl">Tủ sách của bạn</h1>
            {books && <p className="mt-2 text-sm text-muted">{fmtNum(books.length)} tác phẩm · {fmtNum(books.reduce((s, b) => s + (b.chapters || 0), 0))} chương · {fmtNum(books.reduce((s, b) => s + (b.words || 0), 0))} chữ</p>}
          </div>
          <div className="flex gap-2">
            <Link to="/studio" className="btn-outline"><PenLine size={15} />Viết truyện mới</Link>
            <button className="btn-primary" onClick={onImport}><Plus size={15} />Thêm tác phẩm</button>
          </div>
        </header>

        {loading && !books && (
          <div className="grid grid-cols-2 gap-7 sm:grid-cols-4 lg:grid-cols-6">{[...Array(12)].map((_, i) => <div key={i}><Skeleton className="aspect-[2/3]" /><Skeleton className="mt-3 h-3 w-3/4" /></div>)}</div>
        )}
        {books && books.length === 0 && (
          <EmptyShelf title="Kệ sách đang chờ câu chuyện đầu tiên" text="Mỗi cuốn sách là một cánh cửa. Hãy thả vào đây một file PDF, EPUB hay một chương truyện bạn yêu thích — Dịch Trang sẽ chuyển nó thành một bản dịch tiếng Việt mượt mà như sách in."
            action={<button className="btn-accent px-6 py-3" onClick={onImport}><Plus size={16} />Thêm tác phẩm đầu tiên</button>} />
        )}
        {books && books.length > 0 && (
          <>
            <Hero books={books} />
            {shelves.map(([t, l]) => <Shelf key={t} title={t} books={l} />)}
            <section className="mt-6">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-8">
                <h3 className="font-display text-2xl">Toàn bộ thư viện</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tất cả' }, { value: 'translated', label: 'Dịch từ file' }, { value: 'original', label: 'Tự sáng tác' }, { value: 'edited', label: 'Đã chỉnh sửa' }]} />
                  <select className="input w-auto py-1.5 text-xs" value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="recent">Mở gần đây</option><option value="added">Mới thêm</option><option value="title">Tên A–Z</option><option value="progress">Tiến độ đọc</option>
                  </select>
                  <Segmented value={view} onChange={setView} options={[{ value: 'grid', label: <LayoutGrid size={13} /> }, { value: 'list', label: <Rows3 size={13} /> }]} />
                </div>
              </div>
              {view === 'grid' ? <VirtualGrid books={list} /> : (
                <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
                  {list.map((b) => (
                    <Link key={b.id} to={`/book/${b.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-ink/[.02]">
                      <BookCover book={b} size="sm" className="w-10 shrink-0" />
                      <div className="min-w-0 flex-1"><div className="truncate font-medium">{b.title_vi || b.title}</div><div className="truncate text-xs text-muted">{b.author || '—'} · {b.chapters} chương · {fmtNum(b.words)} chữ</div></div>
                      {statusBadge(b)}
                      {b.reading && <ProgressRing value={b.reading.percent} size={34} />}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
