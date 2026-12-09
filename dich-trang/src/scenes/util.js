/** Small helpers shared by the hand-made animated backgrounds. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export const lerp = (a, b, t) => a + (b - a) * t;
export function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
export function sky(ctx, w, h, stops) { ctx.fillStyle = vgrad(ctx, 0, h, stops); ctx.fillRect(0, 0, w, h); }
export function glow(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
}
/** A ridge line made of layered sines: returns y for x. */
export function ridge(r, base, amp, freq = 1) {
  const p = [r() * 6, r() * 6, r() * 6];
  return (x) => base - amp * (0.5 * Math.sin(x * 0.004 * freq + p[0]) + 0.3 * Math.sin(x * 0.011 * freq + p[1]) + 0.2 * Math.sin(x * 0.027 * freq + p[2]));
}
export function fillRidge(ctx, w, h, fy, color, dx = 0) {
  ctx.beginPath(); ctx.moveTo(-10, h);
  for (let x = -10; x <= w + 10; x += 6) ctx.lineTo(x, fy(x + dx));
  ctx.lineTo(w + 10, h); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
export function stars(r, n, w, h, maxY = 1) {
  return Array.from({ length: n }, () => ({ x: r() * w, y: r() * h * maxY, s: r() * 1.4 + 0.3, p: r() * 6, sp: 0.5 + r() * 2 }));
}
export function drawStars(ctx, list, t, color = '255,255,255') {
  for (const s of list) {
    const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.p));
    ctx.fillStyle = `rgba(${color},${a})`;
    ctx.fillRect(s.x, s.y, s.s, s.s);
  }
}
