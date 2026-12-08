import { AnimatePresence, motion } from 'framer-motion';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { useApp } from '../lib/store.jsx';
import { media } from '../lib/api.js';

export function Modal({ open, onClose, children, width = 'max-w-2xl', title, subtitle }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/30 backdrop-blur-[3px]" onClick={onClose} />
          <motion.div
            className={`relative w-full ${width} max-h-[90vh] overflow-auto rounded-3xl bg-surface shadow-soft border border-line`}
            initial={{ y: 24, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 12, scale: 0.98, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            {title && (
              <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line/70 bg-surface/90 px-7 py-5 backdrop-blur">
                <div><h2 className="font-display text-2xl">{title}</h2>{subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}</div>
                <button className="icon-btn" onClick={onClose} aria-label="Đóng"><X size={18} /></button>
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toasts() {
  const { toasts } = useApp();
  const icon = { success: CheckCircle2, error: AlertTriangle, info: Info };
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[70] flex flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => {
          const I = icon[t.kind] || Info;
          return (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40 }}
              className="pointer-events-auto flex max-w-sm items-start gap-3 rounded-2xl border border-line bg-surface/95 px-4 py-3 text-sm shadow-soft backdrop-blur">
              <I size={18} className={t.kind === 'error' ? 'text-rose-500' : t.kind === 'success' ? 'text-emerald-600' : 'text-accent'} />
              <span className="leading-snug">{t.msg}</span>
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

/** A book cover: the real image when there is one, otherwise a generated typographic cover. */
export function BookCover({ book, className = '', size = 'md', showProgress = false }) {
  const title = book.title_vi || book.title;
  const color = book.cover_color || '#7c5c3b';
  const h = hash(title);
  const pattern = h % 4;
  const pct = book.reading?.percent || 0;
  const fs = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-[11px]' : 'text-base';
  return (
    <div className={`group/cover relative aspect-[2/3] overflow-hidden rounded-[6px_12px_12px_6px] shadow-book ${className}`} style={{ background: color }}>
      {book.cover_image ? (
        <img src={media(book.cover_image)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex flex-col justify-between p-[9%] text-white">
          <svg className="absolute inset-0 h-full w-full opacity-[.18]" preserveAspectRatio="none" viewBox="0 0 100 150">
            {pattern === 0 && [...Array(9)].map((_, i) => <circle key={i} cx={50} cy={60} r={8 + i * 9} fill="none" stroke="#fff" strokeWidth=".5" />)}
            {pattern === 1 && [...Array(14)].map((_, i) => <line key={i} x1={-20 + i * 10} y1="0" x2={20 + i * 10} y2="150" stroke="#fff" strokeWidth=".5" />)}
            {pattern === 2 && <path d="M0 110 Q25 80 50 100 T100 90 V150 H0Z M0 125 Q30 100 60 118 T100 110" fill="#fff" fillOpacity=".35" stroke="#fff" strokeWidth=".4" />}
            {pattern === 3 && [...Array(6)].map((_, i) => <rect key={i} x={20 + i * 3} y={30 + i * 3} width={60 - i * 6} height={70 - i * 6} fill="none" stroke="#fff" strokeWidth=".5" />)}
          </svg>
          <div className="relative text-[9px] uppercase tracking-[.25em] opacity-70">{book.kind === 'original' ? 'Sáng tác' : 'Bản dịch'}</div>
          <div className="relative">
            <div className={`font-display ${fs} font-semibold leading-tight [text-wrap:balance]`}>{title}</div>
            {book.author && size !== 'sm' && <div className="mt-2 text-[10px] uppercase tracking-[.18em] opacity-75">{book.author}</div>}
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[7%] bg-gradient-to-r from-black/30 via-white/10 to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/0 to-white/20 opacity-0 transition duration-500 group-hover/cover:opacity-100" />
      {showProgress && pct > 0 && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/25"><div className="h-full bg-white/90" style={{ width: `${pct}%` }} /></div>
      )}
    </div>
  );
}

export function Skeleton({ className = '' }) { return <div className={`shimmer rounded-xl ${className}`} />; }

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span><span className="text-sm font-medium">{label}</span>{hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}</span>
      <button type="button" onClick={() => onChange(!checked)} className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-accent' : 'bg-ink/15'}`}>
        <motion.span layout className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow" style={{ left: checked ? 22 : 2 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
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
    <div className={`inline-flex rounded-full border border-line bg-bg/60 p-0.5 ${className}`}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={`relative rounded-full px-3 py-1 text-xs font-medium transition ${value === o.value ? 'text-bg' : 'text-muted hover:text-ink'}`}>
          {value === o.value && <motion.span layoutId={`seg-${options.map((x) => x.value).join()}`} className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Illustrated empty state (inline SVG — offline). */
export function EmptyShelf({ title, text, action }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center">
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
      <h3 className="font-display text-2xl">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export const fmtNum = (n) => new Intl.NumberFormat('vi-VN').format(n || 0);
export const PRESET_NAMES = { lightnovel: 'Light Novel', xianxia: 'Tiên hiệp', urban: 'Ngôn tình/Đô thị', western: 'Phương Tây', vietnamese: 'Thuần Việt', literal: 'Sát nguyên văn' };
