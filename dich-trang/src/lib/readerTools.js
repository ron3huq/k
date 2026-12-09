import { useEffect, useRef, useState } from 'react';

/** Keep the screen on while reading (phones/tablets). */
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return undefined;
    let lock = null; let gone = false;
    const get = () => navigator.wakeLock.request('screen').then((l) => { if (gone) l.release(); else lock = l; }).catch(() => {});
    get();
    const vis = () => { if (!document.hidden) get(); };
    document.addEventListener('visibilitychange', vis);
    return () => { gone = true; lock?.release().catch(() => {}); document.removeEventListener('visibilitychange', vis); };
  }, [active]);
}

/** Smooth hands-free scrolling; speed = pixels per second. Calls onEnd at the bottom. */
export function useAutoScroll(ref, on, speed, onEnd) {
  const end = useRef(onEnd); end.current = onEnd;
  useEffect(() => {
    if (!on) return undefined;
    let raf = 0; let last = performance.now(); let carry = 0; let ended = false;
    const step = (now) => {
      const el = ref.current; if (!el) return;
      carry += ((now - last) / 1000) * speed; last = now;
      const px = Math.floor(carry);
      if (px >= 1) { el.scrollTop += px; carry -= px; }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { if (!ended) { ended = true; end.current?.(); } } else ended = false;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ref, on, speed]);
}

/** Bookmarks, kept per book on this device. */
const key = (bookId) => `dt.bm.${bookId}`;
export function useBookmarks(bookId) {
  const [list, setList] = useState(() => JSON.parse(localStorage.getItem(key(bookId)) || '[]'));
  useEffect(() => { setList(JSON.parse(localStorage.getItem(key(bookId)) || '[]')); }, [bookId]);
  const save = (l) => { setList(l); localStorage.setItem(key(bookId), JSON.stringify(l)); };
  return {
    list,
    has: (blockId) => list.some((b) => b.blockId === blockId),
    toggle: (bm) => (list.some((b) => b.blockId === bm.blockId) ? (save(list.filter((b) => b.blockId !== bm.blockId)), false) : (save([{ ...bm, at: Date.now() }, ...list]), true)),
    remove: (blockId) => save(list.filter((b) => b.blockId !== blockId)),
  };
}

export const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches;
