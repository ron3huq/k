import { useEffect, useRef } from 'react';
import { useApp } from '../lib/store.jsx';
import { useFileUrl } from '../lib/api.js';

/** Runs a scene on a canvas: capped DPR & fps, pauses when the tab is hidden, pointer parallax. */
export function SceneCanvas({ scene, animate = true, className = '', fps = 30, still = 12 }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; if (!cv || !scene) return undefined;
    const ctx = cv.getContext('2d');
    let w = 0; let h = 0; let state = null; let raf = 0; let last = 0; let t0 = performance.now();
    const pointer = { x: 0.5, y: 0.5 }; const target = { x: 0.5, y: 0.5 };
    const resize = () => {
      const r = cv.getBoundingClientRect(); const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      w = Math.max(1, Math.round(r.width)); h = Math.max(1, Math.round(r.height));
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      state = scene.setup(w, h);
      if (!animate) frame(t0 + still * 1000, true);
    };
    const frame = (now, force) => {
      if (!force && now - last < 1000 / fps) { raf = requestAnimationFrame(frame); return; }
      last = now;
      pointer.x += (target.x - pointer.x) * 0.04; pointer.y += (target.y - pointer.y) * 0.04;
      try { scene.draw(ctx, (now - t0) / 1000, w, h, state, pointer); } catch { /* keep the app alive */ }
      if (animate && !force) raf = requestAnimationFrame(frame);
    };
    const move = (e) => { const p = e.touches?.[0] || e; target.x = p.clientX / window.innerWidth; target.y = p.clientY / window.innerHeight; };
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden && animate) raf = requestAnimationFrame(frame); };
    const ro = new ResizeObserver(resize); ro.observe(cv);
    resize();
    if (animate) { raf = requestAnimationFrame(frame); window.addEventListener('pointermove', move, { passive: true }); document.addEventListener('visibilitychange', vis); }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('pointermove', move); document.removeEventListener('visibilitychange', vis); };
  }, [scene, animate, fps, still]);
  return <canvas ref={ref} className={`block h-full w-full ${className}`} />;
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The living background behind the whole app. */
export default function Backdrop() {
  const { ui, scene } = useApp();
  const customUrl = useFileUrl(ui.scene === 'custom' && ui.custom?.path ? `/files/${ui.custom.path}` : null);
  const motionOn = ui.motion !== false && !reduced();
  const filter = `blur(${ui.blur || 0}px) saturate(${ui.sat ?? 1})`;
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-bg" aria-hidden>
      <div className="absolute inset-[-24px]" style={{ filter }}>
        {scene && <SceneCanvas key={scene.id} scene={scene} animate={motionOn} />}
        {!scene && customUrl && (ui.custom.kind === 'video'
          ? <video src={customUrl} autoPlay={motionOn} loop muted playsInline className="h-full w-full object-cover" />
          : <img src={customUrl} alt="" className={`h-full w-full object-cover ${motionOn ? 'kenburns' : ''}`} />)}
      </div>
      <div className="absolute inset-0" style={{ background: `rgb(0 0 0 / ${ui.dim || 0})` }} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgb(0_0_0/.18))]" />
    </div>
  );
}
