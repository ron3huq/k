import { rng, sky, glow, stars, drawStars } from './util.js';

export const candy = {
  id: 'candy', name: 'Kẹo bông sắc màu', group: 'Nghệ thuật', dark: false,
  palette: { accent: '#7b4dff', accent2: '#ff4f9a' },
  setup(w, h) {
    const r = rng(99); const cols = ['255,120,180', '120,140,255', '90,220,220', '255,200,90', '190,120,255'];
    return { blobs: Array.from({ length: 6 }, (_, i) => ({ x: r(), y: r(), r: 0.35 + r() * 0.3, c: cols[i % cols.length], sx: 0.05 + r() * 0.08, sy: 0.04 + r() * 0.07, p: r() * 6 })) };
  },
  draw(ctx, t, w, h, s, p) {
    ctx.fillStyle = '#fff4fa'; ctx.fillRect(0, 0, w, h);
    const M = Math.max(w, h);
    for (const b of s.blobs) {
      const x = (b.x + Math.sin(t * b.sx + b.p) * 0.18 + (p.x - 0.5) * 0.05) * w;
      const y = (b.y + Math.cos(t * b.sy + b.p) * 0.18 + (p.y - 0.5) * 0.05) * h;
      glow(ctx, x, y, M * b.r, `rgba(${b.c},0.55)`);
    }
    // soft grain-free sparkles
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 24; i++) { const a = 0.5 + 0.5 * Math.sin(t * 1.4 + i * 2.3); const x = (i * 997 % w); const y = (i * 613 % h); ctx.globalAlpha = a * 0.8; ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  },
};

export const neon = {
  id: 'neon', name: 'Thành phố Neon', group: 'Nghệ thuật', dark: true,
  palette: { accent: '#ff3fa4', accent2: '#29e3ff' },
  setup(w, h) {
    const r = rng(13);
    const bld = []; let x = -20; while (x < w + 40) { const bw = 24 + r() * 60; bld.push({ x, w: bw, h: 30 + r() * h * 0.22, win: r() }); x += bw + 2; }
    return { st: stars(r, Math.round(w * h / 7000), w, h, 0.45), bld };
  },
  draw(ctx, t, w, h, s, p) {
    const hz = h * 0.58;
    sky(ctx, w, h, [[0, '#120327'], [0.35, '#3a0b5c'], [0.58, '#ff4f8b'], [0.581, '#14031f'], [1, '#05010b']]);
    drawStars(ctx, s.st, t);
    // striped sun
    const sx = w / 2 + (p.x - 0.5) * 16; const sr = Math.min(w, h) * 0.2;
    glow(ctx, sx, hz - sr * 0.4, sr * 2.2, 'rgba(255,80,160,0.35)');
    ctx.save(); ctx.beginPath(); ctx.arc(sx, hz - sr * 0.4, sr, 0, 7); ctx.clip();
    const g = ctx.createLinearGradient(0, hz - sr * 1.4, 0, hz); g.addColorStop(0, '#ffe66b'); g.addColorStop(1, '#ff2f8f');
    ctx.fillStyle = g; ctx.fillRect(sx - sr, hz - sr * 1.4, sr * 2, sr * 2);
    ctx.fillStyle = '#3a0b5c';
    for (let i = 0; i < 7; i++) { const y = hz - sr * 0.55 + i * i * 2.4 + ((t * 8) % 10); ctx.fillRect(sx - sr, y, sr * 2, 2 + i * 0.9); }
    ctx.restore();
    // skyline
    for (const b of s.bld) {
      const x = b.x + (p.x - 0.5) * 24;
      ctx.fillStyle = '#16052a'; ctx.fillRect(x, hz - b.h, b.w, b.h);
      ctx.fillStyle = b.win > 0.5 ? 'rgba(41,227,255,0.55)' : 'rgba(255,63,164,0.5)';
      for (let yy = hz - b.h + 6; yy < hz - 6; yy += 9) for (let xx = x + 4; xx < x + b.w - 4; xx += 8) if (((xx * 7 + yy * 3) | 0) % 5 === 0 && Math.sin(t * 0.3 + xx + yy) > -0.6) ctx.fillRect(xx, yy, 3, 4);
    }
    // perspective grid
    ctx.strokeStyle = 'rgba(41,227,255,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = -20; i <= 20; i++) { ctx.moveTo(w / 2 + i * 20, hz); ctx.lineTo(w / 2 + i * w * 0.18, h); }
    const off = (t * 0.5) % 1;
    for (let i = 0; i < 14; i++) { const k = (i + off) / 14; const y = hz + (h - hz) * k * k; ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    glow(ctx, w / 2, hz, w * 0.5, 'rgba(255,63,164,0.18)');
  },
};

export const paper = {
  id: 'paper', name: 'Giấy kem tối giản', group: 'Tối giản', dark: false,
  palette: { accent: '#c2410c', accent2: '#0f766e' },
  setup(w, h) { const r = rng(2); return { dots: Array.from({ length: 14 }, () => ({ x: r() * w, y: r() * h, r: 40 + r() * 160, c: r() > 0.5 ? '255,190,140' : '150,210,200', p: r() * 6 })) }; },
  draw(ctx, t, w, h, s) {
    ctx.fillStyle = '#fbf6ec'; ctx.fillRect(0, 0, w, h);
    for (const d of s.dots) glow(ctx, d.x + Math.sin(t * 0.1 + d.p) * 30, d.y + Math.cos(t * 0.08 + d.p) * 30, d.r, `rgba(${d.c},0.25)`);
  },
};

export const midnight = {
  id: 'midnight', name: 'Đêm tối giản', group: 'Tối giản', dark: true,
  palette: { accent: '#f5b84b', accent2: '#7aa2ff' },
  setup(w, h) { const r = rng(4); return { st: stars(r, Math.round(w * h / 9000), w, h) }; },
  draw(ctx, t, w, h, s) {
    sky(ctx, w, h, [[0, '#0d1020'], [1, '#1a1530']]);
    glow(ctx, w * 0.15, h * 0.1, h * 0.6, 'rgba(122,162,255,0.12)');
    glow(ctx, w * 0.9, h * 0.95, h * 0.6, 'rgba(245,184,75,0.10)');
    drawStars(ctx, s.st, t * 0.5);
  },
};
