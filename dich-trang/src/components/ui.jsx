import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { useApp } from '../lib/store.jsx';
import { useMedia } from '../lib/api.js';

/** An image stored by the engine (book images, covers). */
export function Media({ src, ...props }) {
  const url = useMedia(src);
  return url ? <img src={url} alt="" {...props} /> : <span className={`block animate-pulse bg-ink/10 ${props.className || ''}`} />;
}

export function Modal({ open, onClose, children, width = 'max-w-2xl', title, subtitle }) {
  useEffect(() => {
    if (!open) return undefined;
    const k = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  // rendered at the top of the page so no tab bar, header or scroll area can ever cover it
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-md" onClick={onClose} />
          <motion.div
            className={`safe-b relative w-full ${width} max-h-[94dvh] overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-4xl border border-line bg-solid/95 shadow-soft backdrop-blur-2xl sm:max-h-[90dvh] sm:rounded-4xl`}
            initial={{ y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 12, scale: 0.98, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            {title && (
              <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-solid/90 px-5 py-4 backdrop-blur-xl sm:px-7 sm:py-5">
                <div className="min-w-0"><h2 className="break-words font-display text-xl font-semibold sm:text-2xl">{title}</h2>{subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}</div>
                <button className="icon-btn" onClick={onClose} aria-label="Đóng"><X size={18} /></button>
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Toasts() {
  const { toasts } = useApp();
  const icon = { success: CheckCircle2, error: AlertTriangle, info: Info };
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-24 z-[70] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-5 md:right-5 md:items-end">
      <AnimatePresence>
        {toasts.map((t) => {
          const I = icon[t.kind] || Info;
          return (
            <motion.div key={t.id} initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}
              className="pointer-events-auto flex w-max max-w-full items-start gap-3 md:max-w-sm rounded-2xl border border-line bg-solid/90 px-4 py-3 text-sm shadow-soft backdrop-blur-xl">
              <I size={18} className={'mt-px shrink-0 ' + (t.kind === 'error' ? 'text-rose-500' : t.kind === 'success' ? 'text-emerald-600' : 'text-accent')} />
              <span className="min-w-0 break-words leading-snug">{t.msg}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function ProgressRing({ value = 0, size = 44, stroke = 3.5, children, className = '' }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r;
  return (
    <div className={`relative inline-flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--accent))" strokeLinecap="round" strokeWidth={stroke}
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - Math.min(100, value) / 100) }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold">{children ?? `${Math.round(value)}%`}</div>
    </div>
  );
}

function hash(s = '') { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }

const PALETTES = [
  ['#ff7eb3', '#7b4dff', '#2b1055'], ['#ffb86b', '#ff4f6d', '#5b1a3a'], ['#4ff0c8', '#2f80ed', '#0b2545'], ['#c6ff6b', '#1fbf8f', '#0b3d2e'],
  ['#ffd36b', '#ff7a3d', '#4a1d0f'], ['#9be7ff', '#8a5cff', '#1c1446'], ['#ff9ad5', '#ffb86b', '#5a1f4a'], ['#7cf3ff', '#ff4fd8', '#22053a'],
];
/** A book cover: the real image when there is one, otherwise a generated colorful art cover. */
export function BookCover({ book, className = '', size = 'md', showProgress = false }) {
  const title = book.title_vi || book.title;
  const h = hash(title);
  const [c1, c2, c3] = PALETTES[h % PALETTES.length];
  const pattern = (h >> 3) % 5;
  const pct = book.reading?.percent || 0;
  const fs = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-[11px]' : 'text-[15px]';
  const img = useMedia(book.cover_image);
  return (
    <div className={`group/cover relative aspect-[2/3] overflow-hidden rounded-[6px_14px_14px_6px] shadow-book transition duration-500 [transform-style:preserve-3d] ${className}`}
      style={{ background: `linear-gradient(150deg, ${c1}, ${c2} 55%, ${c3})` }}>
      {book.cover_image ? (
        img ? <img src={img} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 animate-pulse bg-black/10" />
      ) : (
        <div className="absolute inset-0 flex flex-col justify-between p-[10%] text-white">
          <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" viewBox="0 0 100 150">
            {pattern === 0 && <><circle cx="72" cy="38" r="22" fill="#fff" fillOpacity=".22" /><circle cx="72" cy="38" r="14" fill="#fff" fillOpacity=".3" /><path d="M0 112 Q25 86 50 104 T100 92 V150 H0Z" fill={c3} fillOpacity=".55" /><path d="M0 124 Q30 104 60 120 T100 112 V150 H0Z" fill={c3} fillOpacity=".75" /></>}
            {pattern === 1 && [...Array(8)].map((_, i) => <circle key={i} cx={20 + (i * 37) % 70} cy={20 + (i * 53) % 110} r={6 + (i * 7) % 18} fill="#fff" fillOpacity={0.08 + (i % 3) * 0.06} />)}
            {pattern === 2 && <><path d="M0 150 L30 70 L48 100 L70 40 L100 110 V150Z" fill={c3} fillOpacity=".6" /><path d="M0 150 L22 104 L40 124 L64 84 L100 130 V150Z" fill={c3} fillOpacity=".8" /><circle cx="28" cy="30" r="9" fill="#fff" fillOpacity=".5" /></>}
            {pattern === 3 && [...Array(7)].map((_, i) => <path key={i} d={`M-10 ${30 + i * 16} Q 30 ${18 + i * 16} 55 ${32 + i * 16} T 110 ${26 + i * 16}`} fill="none" stroke="#fff" strokeOpacity={0.12 + i * 0.03} strokeWidth="2.5" />)}
            {pattern === 4 && <><rect x="18" y="22" width="64" height="64" rx="32" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1" /><path d="M50 30 L56 50 L76 54 L56 60 L50 80 L44 60 L24 54 L44 50Z" fill="#fff" fillOpacity=".55" /></>}
          </svg>
          {size === 'sm' ? (
            // too small for a title: one big initial reads better than squeezed text
            <div className="relative m-auto font-display text-lg font-bold drop-shadow-[0_2px_6px_rgb(0_0_0/.35)]">{[...String(title || '?').trim()][0]?.toUpperCase()}</div>
          ) : <>
          <div className="relative flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-[.25em] opacity-90"><span className="h-1 w-1 shrink-0 rounded-full bg-white" /><span className="truncate">{book.kind === 'original' && book.origin !== 'translated' ? 'Sáng tác' : 'Bản dịch'}</span></div>
          <div className="relative min-w-0">
            <div className={`line-clamp-4 break-words font-display ${fs} font-bold leading-[1.12] drop-shadow-[0_2px_8px_rgb(0_0_0/.35)] [text-wrap:balance]`}>{title}</div>
            {book.author && <div className="mt-2 truncate text-[9px] font-semibold uppercase tracking-[.18em] opacity-85">{book.author}</div>}
          </div>
          </>}
        </div>
      )}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[8%] bg-gradient-to-r from-black/35 via-white/15 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgb(255_255_255/.35)_50%,transparent_65%)] bg-[length:250%_100%] bg-[position:120%_0] transition-[background-position] duration-700 group-hover/cover:bg-[position:-20%_0]" />
      {showProgress && pct > 0 && (
        <div className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-black/30 backdrop-blur"><div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} /></div>
      )}
    </div>
  );
}

export function Skeleton({ className = '' }) { return <div className={`shimmer rounded-xl ${className}`} />; }

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span><span className="text-sm font-medium">{label}</span>{hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}</span>
      <button type="button" onClick={() => onChange(!checked)} className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${checked ? 'grad-bg shadow-glow' : 'bg-ink/20'}`}>
        <motion.span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow" initial={false} animate={{ left: checked ? 22 : 2 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
      </button>
    </label>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, format = (v) => v }) {
  return (
    <div className="py-1.5">
      <div className="mb-1 flex justify-between text-xs"><span className="text-muted">{label}</span><span className="font-medium tabular-nums">{format(value)}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[rgb(var(--accent))]" />
    </div>
  );
}

export function Segmented({ options, value, onChange, className = '' }) {
  return (
    <div className={`inline-flex flex-wrap rounded-full border border-line bg-surface p-0.5 ${className}`}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={`relative rounded-full px-3 py-1 text-xs font-medium transition ${value === o.value ? 'text-white' : 'text-muted hover:text-ink'}`}>
          {value === o.value && <motion.span initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="absolute inset-0 rounded-full grad-bg" transition={{ duration: 0.18 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Illustrated empty state (inline SVG — offline). */
export function EmptyShelf({ title, text, action }) {
  return (
    <div className="card mx-auto flex max-w-xl flex-col items-center px-6 py-12 text-center">
      <svg width="260" height="170" viewBox="0 0 260 170" className="mb-6 text-accent">
        <defs><linearGradient id="g1" x1="0" x2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".9" /><stop offset="1" stopColor="currentColor" stopOpacity=".55" /></linearGradient></defs>
        <rect x="20" y="146" width="220" height="6" rx="3" fill="currentColor" opacity=".25" />
        <rect x="52" y="62" width="26" height="84" rx="3" fill="url(#g1)" />
        <rect x="82" y="44" width="22" height="102" rx="3" fill="currentColor" opacity=".35" />
        <rect x="108" y="70" width="30" height="76" rx="3" fill="currentColor" opacity=".6" transform="rotate(-8 123 146)" />
        <g transform="translate(160 40)">
          <path d="M0 40 Q20 30 40 40 L40 100 Q20 90 0 100Z" fill="currentColor" opacity=".18" />
          <path d="M40 40 Q60 30 80 40 L80 100 Q60 90 40 100Z" fill="currentColor" opacity=".28" />
          <path d="M40 40 V100" stroke="currentColor" strokeOpacity=".5" />
          <circle cx="66" cy="8" r="3" fill="currentColor" opacity=".5" /><circle cx="18" cy="16" r="2" fill="currentColor" opacity=".4" /><circle cx="44" cy="0" r="1.6" fill="currentColor" opacity=".6" />
        </g>
      </svg>
      <h3 className="font-display text-2xl font-bold">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export const fmtNum = (n) => new Intl.NumberFormat('vi-VN').format(n || 0);
export const PRESET_NAMES = { lightnovel: 'Light Novel', xianxia: 'Tiên hiệp', urban: 'Ngôn tình/Đô thị', western: 'Phương Tây', vietnamese: 'Thuần Việt', literal: 'Sát nguyên văn' };

/** Big frosted page header used by every main page. */
export function PageHeader({ eyebrow, title, text, children }) {
  return (
    <header className="card relative mb-6 overflow-hidden p-6 md:p-8">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-30 blur-3xl grad-bg" />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div><div className="eyebrow">{eyebrow}</div><h1 className="grad-text mt-2 font-display text-4xl font-bold leading-tight md:text-5xl">{title}</h1>{text && <p className="mt-2 max-w-xl text-sm text-muted">{text}</p>}</div>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </header>
  );
}

/**
 * A dropdown that can never be cut off or covered: it is drawn at the top of the page (portal),
 * placed under its button, flipped above / shifted sideways when it would leave the screen,
 * and closes on outside click, Escape, scroll of the page behind or resize.
 */
export function Popover({ anchor, open, onClose, width = 288, children, className = '' }) {
  const box = useRef(null);
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!open || !anchor?.current) { setPos(null); return undefined; }
    const place = () => {
      const r = anchor.current.getBoundingClientRect();
      const vw = window.innerWidth; const vh = window.innerHeight; const w = Math.min(width, vw - 16);
      const h = box.current?.offsetHeight || 0;
      let left = Math.min(Math.max(8, r.left), vw - w - 8);
      let top = r.bottom + 6;
      const below = vh - r.bottom - 14; const above = r.top - 14;
      let maxH = below;
      if (h > below && above > below) { maxH = above; top = Math.max(8, r.top - 6 - Math.min(h, above)); }
      setPos({ left, top, width: w, maxHeight: Math.max(160, maxH) });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', place); };
  }, [open, anchor, width]);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (box.current?.contains(e.target) || anchor?.current?.contains(e.target)) return; onClose(); };
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', down, true); window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key); };
  }, [open, onClose, anchor]);
  if (!open) return null;
  return createPortal(
    <div ref={box} role="menu" data-popover style={pos ? { position: 'fixed', ...pos } : { position: 'fixed', visibility: 'hidden' }}
      className={`z-[90] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-solid p-1.5 text-ink shadow-soft ${className}`}>
      {children}
    </div>,
    document.body,
  );
}
