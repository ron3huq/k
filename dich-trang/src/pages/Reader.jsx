import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, List, Type, Columns2, Headphones, Pencil, ChevronLeft, ChevronRight, Highlighter, MessageSquareText, BookA, Languages, Copy, Share2, X, Pause, Play, Square, Loader2, Bookmark, BookmarkCheck, ScrollText, Maximize, Minus, Plus } from 'lucide-react';
import { api, onEvent, useMedia } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { useHotkey } from '../lib/hooks.js';
import { useWakeLock, useAutoScroll, useBookmarks, isTouch } from '../lib/readerTools.js';
import { safeHtml, applyHighlights, plain, wordsOf } from '../lib/text.js';
import { playPageSound, paperStyle } from '../lib/theme.js';
import { Narrator, voices } from '../lib/tts.js';
import { quoteCard } from '../lib/quote.js';
import { TocPanel, ReaderSettings } from '../components/ReaderPanels.jsx';
import { Modal, Segmented, Media } from '../components/ui.jsx';

const COLORS = ['amber', 'rose', 'sky', 'lime', 'violet'];
const SWATCH = { amber: '#fbbf24', rose: '#f472b6', sky: '#38bdf8', lime: '#a3e635', violet: '#a78bfa' };

const variants = {
  slide: { initial: (d) => ({ x: d * 60, opacity: 0 }), animate: { x: 0, opacity: 1 }, exit: (d) => ({ x: d * -60, opacity: 0 }) },
  fade: { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } },
  curl: { initial: (d) => ({ rotateY: d * 25, opacity: 0, transformOrigin: d > 0 ? 'left center' : 'right center' }), animate: { rotateY: 0, opacity: 1 }, exit: (d) => ({ rotateY: d * -18, opacity: 0, transformOrigin: d > 0 ? 'left center' : 'right center' }) },
  cinema: { initial: { opacity: 0, scale: 1.04, filter: 'blur(6px)' }, animate: { opacity: 1, scale: 1, filter: 'blur(0px)' }, exit: { opacity: 0, scale: 0.98, filter: 'blur(4px)' } },
};

export default function Reader() {
  const { bookId, chapterId } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { reader, setReader, toast, nightShift, theme } = useApp();
  const [book, setBook] = useState(null);
  const [ch, setCh] = useState(null);
  const [dir, setDir] = useState(1);
  const [chrome, setChrome] = useState(true);
  const [toc, setToc] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pct, setPct] = useState(0);
  const [sel, setSel] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const lightboxUrl = useMedia(lightbox?.src);
  const [noteFor, setNoteFor] = useState(null);
  const [retr, setRetr] = useState(null);
  const [lookup, setLookup] = useState(null);
  const [ttsOn, setTtsOn] = useState(false);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const [speaking, setSpeaking] = useState(null);
  const [ttsOpts, setTtsOpts] = useState({ rate: 1, voice: '', cloud: false });
  const [pending, setPending] = useState(new Set());
  const scroller = useRef();
  const [auto, setAuto] = useState(false);
  const [bmOpen, setBmOpen] = useState(false);
  const bookmarks = useBookmarks(bookId);
  const hideT = useRef();
  const narrator = useRef(null);
  const lastAct = useRef(Date.now());
  const lastPct = useRef(0);

  // ---------- data ----------
  useEffect(() => {
    api.get(`/books/${bookId}`).then((b) => {
      setBook(b);
      api.post(`/books/${bookId}/opened`);
      if (!chapterId) { const c = b.reading?.chapter_id || b.chapterList[0]?.id; if (c) nav(`/read/${bookId}/${c}`, { replace: true }); }
    }).catch((e) => toast(e.message, 'error'));
  }, [bookId]); // eslint-disable-line
  const loadChapter = useCallback(async () => { if (chapterId) setCh(await api.get(`/chapters/${chapterId}`)); }, [chapterId]);
  useEffect(() => { setCh(null); loadChapter(); if (reader.sound) playPageSound('turn'); }, [chapterId]); // eslint-disable-line

  // live: paragraphs get translated while reading; re-translation results
  useEffect(() => onEvent((e) => {
    if ((e.type === 'progress' && e.data.bookId === Number(bookId)) || (e.type === 'retranslated' && e.data.chapterId === Number(chapterId))) {
      clearTimeout(window.__rdT); window.__rdT = setTimeout(() => { loadChapter(); if (e.type === 'retranslated') { setPending(new Set()); toast('Đã dịch lại đoạn văn', 'success'); } }, 600);
    }
  }), [bookId, chapterId, loadChapter, toast]);

  // restore position / jump to block
  useEffect(() => {
    if (!ch || !scroller.current) return;
    const block = sp.get('block');
    requestAnimationFrame(() => {
      const el = scroller.current;
      if (block) {
        const t = el.querySelector(`[data-block="${block}"]`);
        if (t) { t.scrollIntoView({ block: 'center' }); t.animate([{ background: 'rgb(var(--accent) / .18)' }, { background: 'transparent' }], { duration: 2200 }); }
      } else if (book?.reading?.chapter_id === ch.id && book.reading.scroll > 0) {
        el.scrollTop = book.reading.scroll * (el.scrollHeight - el.clientHeight);
      } else el.scrollTop = 0;
    });
  }, [ch?.id]); // eslint-disable-line

  const chapterIndex = useMemo(() => book?.chapterList.findIndex((c) => c.id === Number(chapterId)) ?? -1, [book, chapterId]);
  const total = book?.chapterList.length || 1;

  // ---------- progress & stats ----------
  const saveT = useRef();
  const onScroll = () => {
    const el = scroller.current; if (!el) return;
    const ratio = el.scrollHeight > el.clientHeight ? el.scrollTop / (el.scrollHeight - el.clientHeight) : 1;
    setPct(ratio * 100);
    lastAct.current = Date.now();
    setSel(null);
    clearTimeout(saveT.current);
    saveT.current = setTimeout(() => {
      const overall = ((Math.max(0, chapterIndex) + ratio) / total) * 100;
      api.put(`/books/${bookId}/progress`, { chapter_id: Number(chapterId), scroll: ratio, percent: Math.min(100, overall) }).catch(() => {});
    }, 500);
  };
  useEffect(() => {
    const t = setInterval(() => {
      if (document.hidden || Date.now() - lastAct.current > 90000) return;
      const words = Math.max(0, Math.round(((pct - lastPct.current) / 100) * (ch?.word_count || 0)));
      lastPct.current = pct;
      api.post('/stats/tick', { bookId: Number(bookId), seconds: 30, words }).catch(() => {});
    }, 30000);
    return () => clearInterval(t);
  }, [bookId, pct, ch]);

  // ---------- chrome (immersive) ----------
  const poke = () => { lastAct.current = Date.now(); setChrome(true); clearTimeout(hideT.current); hideT.current = setTimeout(() => setChrome(false), 2800); };
  useEffect(() => { poke(); return () => clearTimeout(hideT.current); }, []); // eslint-disable-line

  // ---------- navigation ----------
  const go = useCallback((d) => {
    const target = d > 0 ? ch?.nav?.next : ch?.nav?.prev;
    if (!target) { toast(d > 0 ? 'Đây là chương cuối cùng' : 'Đây là chương đầu tiên'); return; }
    setDir(d); nav(`/read/${bookId}/${target.id}`);
  }, [ch, bookId, nav, toast]);
  useHotkey('ArrowRight', () => go(1));
  useHotkey('ArrowLeft', () => go(-1));
  useHotkey('t', () => setToc((v) => !v));
  useHotkey('b', () => setReader({ bilingual: reader.bilingual === 'off' ? 'side' : reader.bilingual === 'side' ? 'stack' : 'off' }));
  useHotkey('Escape', () => { setSel(null); setLightbox(null); });
  const touch = useRef(null);

  // ---------- reading comforts: auto-scroll, keep screen on, fullscreen, bookmarks, tap zones ----------
  const autoSpeed = reader.autoSpeed || 40;
  useAutoScroll(scroller, auto, autoSpeed, () => { if (reader.autoNext !== false && ch?.nav?.next) setTimeout(() => go(1), 1200); else setAuto(false); });
  useEffect(() => { if (auto) setChrome(false); }, [auto]);
  useWakeLock(reader.keepAwake !== false);
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {});
  const visibleBlock = () => {
    const el = scroller.current; if (!el) return null;
    const top = el.getBoundingClientRect().top + 90;
    return [...el.querySelectorAll('[data-block]')].find((n) => n.getBoundingClientRect().bottom > top) || null;
  };
  const toggleBookmark = () => {
    const n = visibleBlock(); if (!n) return;
    const added = bookmarks.toggle({ blockId: Number(n.dataset.block), chapterId: Number(chapterId), chapter: ch.title_vi || ch.title, idx: chapterIndex + 1, snippet: n.textContent.trim().slice(0, 120) });
    toast(added ? 'Đã đánh dấu trang' : 'Đã bỏ dấu trang', added ? 'success' : 'info');
  };
  useHotkey('a', () => setAuto((v) => !v));
  useHotkey('f', fullscreen);
  useHotkey('m', toggleBookmark);
  useHotkey('=', () => setReader({ autoSpeed: Math.min(200, autoSpeed + 10) }));
  useHotkey('-', () => setReader({ autoSpeed: Math.max(10, autoSpeed - 10) }));
  const tapZone = (e) => {
    if (reader.tapZones === false || !isTouch()) return false;
    const el = scroller.current; const y = e.clientY / window.innerHeight;
    if (y < 0.28) { el.scrollBy({ top: -el.clientHeight * 0.85, behavior: 'smooth' }); return true; }
    if (y > 0.72) { el.scrollBy({ top: el.clientHeight * 0.85, behavior: 'smooth' }); return true; }
    return false;
  };

  // ---------- selection toolbar ----------
  const onMouseUp = () => {
    const s = window.getSelection();
    const text = s?.toString().trim();
    if (!text || text.length < 2) { setSel(null); return; }
    const range = s.getRangeAt(0);
    const node = range.startContainer.parentElement?.closest('[data-block]');
    if (!node) return;
    const r = range.getBoundingClientRect();
    setSel({ text, blockId: Number(node.dataset.block), x: r.left + r.width / 2, y: r.top, bottom: r.bottom });
  };
  const addHighlight = async (color, note = null) => {
    await api.post('/blocks/highlights', { book_id: Number(bookId), chapter_id: Number(chapterId), block_id: sel.blockId, lang: reader.lang, text: sel.text, color, note });
    window.getSelection()?.removeAllRanges(); setSel(null); loadChapter();
  };
  const doLookup = async () => {
    const s = sel; setSel(null);
    setLookup({ text: s.text, loading: true });
    const ctx = ch.blocks.find((b) => b.id === s.blockId);
    try { const r = await api.post('/assist', { command: 'lookup', text: s.text, context: `${ctx?.src || ''}\n${ctx?.vi || ''}`, bookId: Number(bookId) }); setLookup({ text: s.text, result: r.result }); } catch (e) { setLookup({ text: s.text, result: e.message }); }
  };
  const share = async (text) => {
    const blob = await quoteCard({ text, book: book.title_vi || book.title, author: book.author, chapter: ch.title_vi || ch.title, colors: theme.colors, display: reader.displayFont, body: reader.bodyFont });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'trich-dan.png'; a.click();
    toast('Đã tạo ảnh trích dẫn', 'success');
  };
  const submitRetranslate = async () => {
    const blockIds = retr.blockIds;
    await api.post('/blocks/retranslate', { bookId: Number(bookId), chapterId: Number(chapterId), blockIds, target: reader.lang === 'en' ? 'en' : 'vi', instruction: retr.instruction });
    setPending(new Set(blockIds)); setRetr(null); toast('Đang dịch lại đoạn này…');
  };

  // ---------- TTS ----------
  const lang = reader.lang === 'en' ? 'en' : 'vi';
  const ttsItems = useMemo(() => (ch?.blocks || []).filter((b) => ['p', 'h'].includes(b.type)).map((b) => ({ id: b.id, text: plain(b[lang] || b.src) })).filter((x) => x.text.trim()), [ch, lang]);
  useEffect(() => () => narrator.current?.stop(), []);
  const startTts = () => {
    narrator.current ??= new Narrator({ onIndex: (id) => { setSpeaking(id); scroller.current?.querySelector(`[data-block="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, onEnd: (err) => { setTtsPlaying(false); setSpeaking(null); if (err) toast(err, 'error'); else if (ch?.nav?.next) go(1); } });
    // start from the first paragraph visible on screen
    const top = scroller.current.getBoundingClientRect().top;
    let from = 0;
    ttsItems.forEach((it, i) => { const el = scroller.current.querySelector(`[data-block="${it.id}"]`); if (el && el.getBoundingClientRect().top < top + 80) from = i; });
    narrator.current.start(ttsItems, from, { ...ttsOpts, lang });
    setTtsPlaying(true);
  };

  if (!ch || !book) {
    return <div className="flex h-full items-center justify-center"><div className="w-full max-w-xl space-y-4 px-8">{[...Array(8)].map((_, i) => <div key={i} className="shimmer h-4 rounded" style={{ width: `${70 + ((i * 37) % 30)}%` }} />)}</div></div>;
  }

  const bil = reader.bilingual;
  const secondary = lang === 'vi' ? (book.targets.includes('en') && reader.secondary === 'en' ? 'en' : 'src') : 'src';
  const proseStyle = { fontSize: reader.fontSize, lineHeight: reader.lineHeight, letterSpacing: `${reader.letterSpacing}em`, '--para-gap': `${reader.paragraphSpacing}em` };
  const hls = (b) => ch.highlights.filter((h) => h.block_id === b.id && h.lang === lang);
  const v = variants[reader.transition] || variants.slide;
  let firstPara = true;

  const renderBlock = (b) => {
    if (b.type === 'img') {
      return (
        <figure key={b.id} data-block={b.id} className="my-10 -mx-4 md:-mx-10">
          <Media src={b.src} loading="lazy" onClick={() => setLightbox(b)}
            className="mx-auto max-h-[78vh] cursor-zoom-in rounded-xl border border-line/60 shadow-[0_20px_50px_-20px_rgb(0_0_0/.45)]" />
        </figure>
      );
    }
    if (b.type === 'sep') return <div key={b.id} className="my-10 text-center tracking-[1em] text-muted">⁂</div>;
    const main = b[lang];
    const isPending = pending.has(b.id);
    const untranslated = !main;
    const html = untranslated ? safeHtml(b.src) : applyHighlights(safeHtml(main), hls(b));
    const Tag = b.type === 'h' ? 'h3' : 'p';
    const cls = `${b.type === 'h' ? 'mt-10 mb-4 text-[1.15em] font-semibold' : ''} ${untranslated ? 'italic text-muted/80' : ''} ${speaking === b.id ? 'rounded-md bg-accent/10 ring-8 ring-accent/10' : ''} ${isPending ? 'animate-pulse' : ''} transition-colors`;
    const dropcap = b.type === 'p' && firstPara && !untranslated && bil === 'off';
    if (b.type === 'p') firstPara = false;
    const p = <Tag key={b.id} data-block={b.id} className={`${cls} ${dropcap ? 'dropcap' : ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
    if (bil === 'stack' && !untranslated) return [p, <p key={`${b.id}o`} className="orig" dangerouslySetInnerHTML={{ __html: safeHtml(b[secondary] || b.src) }} />];
    if (bil === 'side') {
      return (
        <div key={b.id} className="grid grid-cols-2 gap-10">
          <Tag data-block={b.id} className={cls} dangerouslySetInnerHTML={{ __html: html }} />
          <Tag className={`${b.type === 'h' ? 'mt-10 mb-4 font-semibold' : ''} text-[.9em] text-muted`} dangerouslySetInnerHTML={{ __html: safeHtml(b[secondary] || b.src) }} />
        </div>
      );
    }
    return p;
  };

  const paper = paperStyle(theme);
  const untranslatedCount = ch.blocks.filter((b) => ['p', 'h'].includes(b.type) && b.src.trim() && !b[lang]).length;

  return (
    <div className="relative h-full overflow-hidden" style={paper ? { ...paper, background: 'rgb(var(--bg))' } : undefined} onMouseMove={(e) => { if (e.clientY < 90 || e.clientY > window.innerHeight - 110) poke(); }}>
      {/* reading progress line */}
      <div className="fixed inset-x-0 top-0 z-30 h-[3px] bg-transparent"><div className="h-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} /></div>

      {/* top bar */}
      <motion.header animate={{ y: chrome ? 0 : -80, opacity: chrome ? 1 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="glass fixed inset-x-3 top-3 z-30 flex items-center gap-2 rounded-2xl px-3 py-2 shadow-soft">
        <Link to={`/book/${bookId}`} className="icon-btn"><ArrowLeft size={18} /></Link>
        <button className="icon-btn" onClick={() => setToc(true)} title="Mục lục (T)"><List size={18} /></button>
        <div className="min-w-0 flex-1 px-2 text-center">
          <div className="truncate text-sm font-medium">{ch.title_vi && lang === 'vi' ? ch.title_vi : (lang === 'en' && ch.title_en) || ch.title}</div>
          <div className="truncate text-[11px] text-muted">{book.title_vi || book.title} · Chương {chapterIndex + 1}/{total} · {Math.round(pct)}%{ch.word_count > 0 && pct < 99 ? ` · còn khoảng ${Math.max(1, Math.round(((100 - pct) / 100) * ch.word_count / 230))} phút` : ''}</div>
        </div>
        {book.kind !== 'original' && book.targets.includes('en') && (
          <Segmented value={reader.lang} onChange={(v2) => setReader({ lang: v2 })} options={[{ value: 'vi', label: 'VI' }, { value: 'en', label: 'EN' }]} />
        )}
        {book.kind !== 'original' && (
          <button className={`icon-btn ${bil !== 'off' ? 'bg-accent/15 text-accent' : ''}`} title="Song ngữ (B)" onClick={() => setReader({ bilingual: bil === 'off' ? 'side' : bil === 'side' ? 'stack' : 'off' })}><Columns2 size={18} /></button>
        )}
        <button className={`icon-btn ${ttsOn ? 'bg-accent/15 text-accent' : ''}`} title="Nghe đọc" onClick={() => { setTtsOn(!ttsOn); if (ttsOn) { narrator.current?.stop(); setTtsPlaying(false); setSpeaking(null); } }}><Headphones size={18} /></button>
        <button className={`icon-btn ${bookmarks.list.some((b) => b.chapterId === Number(chapterId)) ? 'text-accent' : ''}`} title="Dấu trang (M) — giữ để xem danh sách" onClick={toggleBookmark} onContextMenu={(e) => { e.preventDefault(); setBmOpen(true); }}><Bookmark size={18} /></button>
        <button className="icon-btn hidden sm:inline-flex" title="Danh sách dấu trang" onClick={() => setBmOpen(true)}><BookmarkCheck size={18} /></button>
        <button className={`icon-btn ${auto ? 'bg-accent/15 text-accent' : ''}`} title="Tự cuộn (A)" onClick={() => setAuto(!auto)}><ScrollText size={18} /></button>
        <button className="icon-btn hidden sm:inline-flex" title="Toàn màn hình (F)" onClick={fullscreen}><Maximize size={17} /></button>
        <button className="icon-btn" title="Trình bày" onClick={() => setSettingsOpen(true)}><Type size={18} /></button>
        <Link className="icon-btn" title="Chỉnh sửa" to={book.kind === 'original' ? `/write/${bookId}/${chapterId}` : `/edit/${bookId}/${chapterId}`}><Pencil size={17} /></Link>
      </motion.header>

      {/* page */}
      <div ref={scroller} onScroll={onScroll} onMouseUp={onMouseUp} onClick={(e) => { if (auto) { setAuto(false); return; } if (!window.getSelection()?.toString() && !e.target.closest('button,a,img,mark')) { if (!tapZone(e)) poke(); } }}
        onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
        onTouchEnd={(e) => { if (!touch.current) return; const dx = e.changedTouches[0].clientX - touch.current.x; const dy = e.changedTouches[0].clientY - touch.current.y; if (Math.abs(dx) > 80 && Math.abs(dy) < 60) go(dx < 0 ? 1 : -1); touch.current = null; }}
        className={`h-full overflow-y-auto ${paper ? 'paper-grain' : ''}`} style={{ filter: `brightness(${reader.brightness}%)`, perspective: 1400 }}>
        <AnimatePresence mode="wait" custom={dir}>
          <motion.article key={ch.id} custom={dir} variants={v} initial="initial" animate="animate" exit="exit" transition={{ duration: 0.38, ease: [0.22, 0.8, 0.2, 1] }}
            className={paper ? 'mx-auto px-6 pb-40 pt-28' : 'mx-2 mb-32 mt-20 rounded-[2rem] sm:mx-auto border border-line bg-solid/[.88] px-6 pb-16 pt-14 shadow-soft backdrop-blur-2xl md:mt-24 md:px-14'}
            style={{ maxWidth: `calc(${bil === 'side' ? reader.width * 1.9 : reader.width}em + ${paper ? 3 : 7}rem)`, fontSize: reader.fontSize }}>
            <div className="mb-14 text-center" style={{ fontSize: 16 }}>
              <div className="eyebrow">Chương {chapterIndex + 1}</div>
              <h1 className="mx-auto mt-4 max-w-[22em] font-display text-[2.1em] leading-tight [text-wrap:balance]">{(lang === 'en' ? ch.title_en : ch.title_vi) || ch.title}</h1>
              {lang === 'vi' && ch.title_vi && ch.title_vi !== ch.title && <div className="mt-2 text-sm italic text-muted">{ch.title}</div>}
              <div className="mx-auto mt-6 h-px w-16 bg-accent/50" />
              {untranslatedCount > 0 && book.kind !== 'original' && <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-xs text-muted"><Loader2 size={12} className={book.status === 'translating' ? 'animate-spin' : ''} />{untranslatedCount} đoạn chưa dịch — đang hiển thị nguyên văn</div>}
            </div>
            <div className={`prose-reader ${reader.indent ? 'indent' : ''} ${reader.justify ? 'justify' : ''}`} style={proseStyle}>
              {ch.blocks.map(renderBlock)}
            </div>
            <div className="mt-24 flex items-center justify-between gap-4 border-t border-line pt-8" style={{ fontSize: 15 }}>
              {ch.nav.prev ? <button onClick={() => go(-1)} className="group flex max-w-[45%] items-center gap-2 text-left text-muted hover:text-ink"><ChevronLeft size={18} className="transition group-hover:-translate-x-1" /><span className="truncate">{ch.nav.prev.title_vi || ch.nav.prev.title}</span></button> : <span />}
              {ch.nav.next ? <button onClick={() => go(1)} className="grad-bg group flex max-w-[60%] items-center gap-3 rounded-2xl px-5 py-3 text-left text-white shadow-glow transition hover:-translate-y-0.5"><span className="min-w-0"><span className="block text-[11px] font-bold uppercase tracking-widest text-white/80">Chương tiếp</span><span className="block truncate font-semibold">{ch.nav.next.title_vi || ch.nav.next.title}</span></span><ChevronRight size={20} className="shrink-0 transition group-hover:translate-x-1" /></button> : <span className="text-sm text-muted">— Hết truyện —</span>}
            </div>
          </motion.article>
        </AnimatePresence>
      </div>

      {/* bottom bar */}
      <div className="safe-b pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-3">
      <motion.footer animate={{ y: chrome ? 0 : 90, opacity: chrome ? 1 : 0 }} className={`glass flex min-w-0 max-w-full items-center gap-2 rounded-full px-2 py-1.5 shadow-soft sm:gap-3 sm:px-3 ${chrome ? 'pointer-events-auto' : ''}`}>
        <button className="icon-btn" onClick={() => go(-1)} disabled={!ch.nav.prev}><ChevronLeft size={18} /></button>
        <input type="range" min={0} max={total - 1} value={Math.max(0, chapterIndex)} onChange={(e) => { const c = book.chapterList[Number(e.target.value)]; if (c) nav(`/read/${bookId}/${c.id}`); }} className="w-32 min-w-0 shrink accent-[rgb(var(--accent))] sm:w-40 md:w-72" />
        <span className="w-14 shrink-0 text-center text-xs tabular-nums text-muted">{chapterIndex + 1}/{total}</span>
        <button className="icon-btn" onClick={() => go(1)} disabled={!ch.nav.next}><ChevronRight size={18} /></button>
      </motion.footer>
      </div>

      {/* TTS bar */}
      <AnimatePresence>
        {ttsOn && (
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="glass fixed bottom-20 left-3 right-3 z-30 rounded-2xl p-4 shadow-soft sm:left-auto sm:right-4 sm:w-80">
            <div className="mb-3 flex items-center justify-between"><span className="text-sm font-medium">Nghe đọc</span><button className="icon-btn h-7 w-7" onClick={() => { narrator.current?.stop(); setTtsOn(false); setTtsPlaying(false); setSpeaking(null); }}><X size={14} /></button></div>
            <div className="flex items-center gap-2">
              {ttsPlaying ? <button className="btn-primary" onClick={() => { narrator.current.pause(); setTtsPlaying(false); }}><Pause size={14} />Dừng</button>
                : <button className="btn-primary" onClick={() => (narrator.current?.items.length && speaking ? (narrator.current.resume(), setTtsPlaying(true)) : startTts())}><Play size={14} />Phát</button>}
              <button className="icon-btn" onClick={() => { narrator.current?.stop(); setTtsPlaying(false); setSpeaking(null); }}><Square size={14} /></button>
              <select className="input py-1 text-xs" value={ttsOpts.rate} onChange={(e) => setTtsOpts({ ...ttsOpts, rate: Number(e.target.value) })}>{[0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75].map((r) => <option key={r} value={r}>{r}×</option>)}</select>
            </div>
            <select className="input mt-2 py-1 text-xs" value={ttsOpts.cloud ? '__cloud' : ttsOpts.voice} onChange={(e) => setTtsOpts({ ...ttsOpts, cloud: e.target.value === '__cloud', voice: e.target.value })}>
              <option value="">Giọng hệ thống mặc định ({lang === 'vi' ? 'vi-VN' : 'en'})</option>
              {voices().map((vv) => <option key={vv.voiceURI} value={vv.voiceURI}>{vv.name} · {vv.lang}</option>)}
              <option value="__cloud">Giọng AI đám mây (OpenAI — cần API key)</option>
            </select>
          </motion.div>
        )}
      </AnimatePresence>

      {/* selection toolbar */}
      <AnimatePresence>
        {sel && (
          <motion.div initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
            className="fixed z-40 flex max-w-[calc(100vw-16px)] flex-wrap items-center justify-center gap-1 rounded-2xl border border-line bg-surface p-1.5 shadow-soft"
            style={{ left: Math.max(8, Math.min(window.innerWidth - 8 - 330, sel.x - 165)), top: Math.min(window.innerHeight - 64, Math.max(80, sel.y > 120 ? sel.y - 56 : sel.bottom + 10)) }} onMouseDown={(e) => e.preventDefault()}>
            {COLORS.map((c) => <button key={c} onClick={() => addHighlight(c)} className="h-6 w-6 rounded-full border-2 border-surface transition hover:scale-110" style={{ background: SWATCH[c] }} title="Đánh dấu" />)}
            <span className="mx-1 h-5 w-px bg-line" />
            <button className="icon-btn h-8 w-8" title="Ghi chú" onClick={() => { setNoteFor({ ...sel, note: '' }); setSel(null); }}><MessageSquareText size={15} /></button>
            <button className="icon-btn h-8 w-8" title="Tra từ" onClick={doLookup}><BookA size={15} /></button>
            {book.kind !== 'original' && <button className="icon-btn h-8 w-8" title="Dịch lại đoạn này" onClick={() => { setRetr({ blockIds: [sel.blockId], instruction: '' }); setSel(null); }}><Languages size={15} /></button>}
            <button className="icon-btn h-8 w-8" title="Sao chép" onClick={() => { navigator.clipboard.writeText(sel.text); setSel(null); toast('Đã sao chép'); }}><Copy size={15} /></button>
            <button className="icon-btn h-8 w-8" title="Tạo ảnh trích dẫn" onClick={() => { share(sel.text); setSel(null); }}><Share2 size={15} /></button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* auto-scroll control */}
      <AnimatePresence>
        {auto && (
          <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-3">
          <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} className="glass pointer-events-auto flex items-center gap-2 rounded-full px-3 py-1.5 shadow-soft" onClick={(e) => e.stopPropagation()}>
            <ScrollText size={15} className="text-accent" /><span className="text-xs font-semibold">Tự cuộn</span>
            <button className="icon-btn h-8 w-8" onClick={() => setReader({ autoSpeed: Math.max(10, autoSpeed - 10) })}><Minus size={14} /></button>
            <span className="w-8 text-center text-xs tabular-nums">{autoSpeed}</span>
            <button className="icon-btn h-8 w-8" onClick={() => setReader({ autoSpeed: Math.min(200, autoSpeed + 10) })}><Plus size={14} /></button>
            <button className="icon-btn h-8 w-8" onClick={() => setAuto(false)}><Pause size={14} /></button>
          </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Modal open={bmOpen} onClose={() => setBmOpen(false)} title="Dấu trang" subtitle="Bấm để nhảy tới đúng đoạn đã đánh dấu." width="max-w-md">
        <div className="space-y-2 p-5">
          {!bookmarks.list.length && <p className="text-sm text-muted">Chưa có dấu trang. Bấm biểu tượng 🔖 trên thanh trên cùng (hoặc phím M) để đánh dấu đoạn đang đọc.</p>}
          {bookmarks.list.map((b) => (
            <div key={b.blockId} className="group flex items-start gap-3 rounded-2xl border border-line bg-surface p-3">
              <button className="min-w-0 flex-1 text-left" onClick={() => { setBmOpen(false); nav(`/read/${bookId}/${b.chapterId}?block=${b.blockId}`); }}>
                <div className="text-xs font-bold text-accent">Chương {b.idx} · {b.chapter}</div>
                <div className="mt-1 line-clamp-2 text-sm">{b.snippet}</div>
                <div className="mt-1 text-[11px] text-muted">{new Date(b.at).toLocaleString('vi-VN')}</div>
              </button>
              <button className="icon-btn h-8 w-8" onClick={() => bookmarks.remove(b.blockId)}><X size={14} /></button>
            </div>
          ))}
        </div>
      </Modal>

      {/* lightbox */}
      <AnimatePresence>
        {lightbox && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6 backdrop-blur" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setLightbox(null)}>
            <motion.img initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} src={lightboxUrl || undefined} className="max-h-full max-w-full cursor-zoom-out rounded-lg shadow-2xl" />
          </motion.div>
        )}
      </AnimatePresence>

      <TocPanel open={toc} onClose={() => setToc(false)} book={book} currentId={Number(chapterId)} onPick={(id) => { setToc(false); setDir(1); nav(`/read/${bookId}/${id}`); }} />
      <ReaderSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <Modal open={!!noteFor} onClose={() => setNoteFor(null)} title="Ghi chú" width="max-w-md">
        {noteFor && <div className="space-y-3 p-6">
          <blockquote className="border-l-2 border-accent pl-3 font-body text-sm italic text-muted">{noteFor.text}</blockquote>
          <textarea autoFocus className="input h-28" value={noteFor.note} onChange={(e) => setNoteFor({ ...noteFor, note: e.target.value })} placeholder="Suy nghĩ của bạn…" />
          <div className="flex justify-end"><button className="btn-primary" onClick={async () => { await api.post('/blocks/highlights', { book_id: Number(bookId), chapter_id: Number(chapterId), block_id: noteFor.blockId, lang, text: noteFor.text, color: 'amber', note: noteFor.note }); setNoteFor(null); loadChapter(); }}><Highlighter size={14} />Lưu ghi chú</button></div>
        </div>}
      </Modal>
      <Modal open={!!retr} onClose={() => setRetr(null)} title="Dịch lại đoạn này" subtitle="Bản dịch AI gốc vẫn được giữ lại để đối chiếu." width="max-w-md">
        {retr && <div className="space-y-3 p-6">
          <label className="label">Chỉ dẫn thêm (tuỳ chọn)</label>
          <div className="flex flex-wrap gap-1.5">{['Hài hước hơn', 'Trang trọng hơn', 'Mượt mà, giàu cảm xúc hơn', 'Sát nghĩa gốc hơn', 'Lời thoại tự nhiên hơn'].map((s) => <button key={s} className="chip hover:border-ink/30" onClick={() => setRetr({ ...retr, instruction: s })}>{s}</button>)}</div>
          <textarea className="input h-20" value={retr.instruction} onChange={(e) => setRetr({ ...retr, instruction: e.target.value })} />
          <div className="flex justify-end"><button className="btn-accent" onClick={submitRetranslate}><Languages size={14} />Dịch lại</button></div>
        </div>}
      </Modal>
      <Modal open={!!lookup} onClose={() => setLookup(null)} title={lookup?.text} width="max-w-md">
        <div className="p-6 text-sm leading-relaxed">{lookup?.loading ? <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="shimmer h-3 rounded" />)}</div> : <p className="whitespace-pre-line">{lookup?.result}</p>}</div>
      </Modal>

      {/* Night Shift warm overlay */}
      {nightShift > 0 && <div className="pointer-events-none fixed inset-0 z-[45] mix-blend-multiply" style={{ background: `rgba(255, 150, 60, ${nightShift})` }} />}
      <span className="hidden">{wordsOf('')}</span>
    </div>
  );
}
