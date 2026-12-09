import { rng, sky, glow, ridge, fillRidge, stars, drawStars, vgrad } from './util.js';

/* Each scene: { id, name, group, dark, palette: { accent, accent2 }, setup(w,h) → state, draw(ctx, t, w, h, state, pointer) }.
   All artwork is procedural (drawn in code) — no stock images. */

export const forest = {
  id: 'forest', name: 'Rừng thông sương sớm', group: 'Thiên nhiên', dark: false,
  palette: { accent: '#e0603f', accent2: '#2f8f7a' },
  setup(w, h) {
    const r = rng(11);
    const layers = [0, 1, 2, 3, 4].map((i) => ({ f: ridge(r, h * (0.5 + i * 0.09), h * (0.12 - i * 0.012), 1 + i * 0.3), trees: Array.from({ length: Math.ceil(w / (14 - i * 1.5)) + 8 }, () => r()), depth: i }));
    const fog = Array.from({ length: 7 }, (_, i) => ({ y: h * (0.55 + i * 0.06), x: r() * w, s: 8 + r() * 14, rw: w * (0.4 + r() * 0.5) }));
    return { layers, fog };
  },
  draw(ctx, t, w, h, s, p) {
    sky(ctx, w, h, [[0, '#7fa6d6'], [0.45, '#f6c7a6'], [0.7, '#ffe6cc'], [1, '#fff3e3']]);
    glow(ctx, w * 0.68, h * 0.5, h * 0.45, 'rgba(255,214,160,0.9)');
    glow(ctx, w * 0.68, h * 0.5, h * 0.07, 'rgba(255,250,235,1)');
    const cols = ['#b6c3d6', '#93a8bd', '#6c8a95', '#45675f', '#233d36'];
    s.layers.forEach((L, i) => {
      const dx = (p.x - 0.5) * (i + 1) * 14 + t * (i + 1) * 0.6;
      fillRidge(ctx, w, h, L.f, cols[i], dx);
      // pines along the ridge
      ctx.fillStyle = cols[i];
      const step = 14 - i * 1.5; const size = 10 + i * 9;
      for (let k = 0; k < L.trees.length; k++) {
        const x = k * step - (dx % step) - step * 4;
        if (L.trees[k] < 0.35) continue;
        const y = L.f(x + dx) + 2; const hh = size * (0.6 + L.trees[k] * 0.7);
        ctx.beginPath(); ctx.moveTo(x, y - hh); ctx.lineTo(x - hh * 0.28, y); ctx.lineTo(x + hh * 0.28, y); ctx.closePath(); ctx.fill();
      }
      if (i < 4) {
        const f = s.fog[i];
        const fx = ((f.x + t * f.s) % (w + f.rw)) - f.rw / 2;
        const g = ctx.createRadialGradient(fx, f.y, 0, fx, f.y, f.rw / 2);
        g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.save(); ctx.translate(fx, f.y); ctx.scale(1, 0.18); ctx.translate(-fx, -f.y); ctx.fillRect(fx - f.rw, f.y - f.rw, f.rw * 2, f.rw * 2); ctx.restore();
      }
    });
  },
};

export const ocean = {
  id: 'ocean', name: 'Biển đêm trăng sáng', group: 'Đêm', dark: true,
  palette: { accent: '#7cc4ff', accent2: '#c3a6ff' },
  setup(w, h) { const r = rng(7); return { st: stars(r, Math.round(w * h / 5000), w, h, 0.6) }; },
  draw(ctx, t, w, h, s, p) {
    const hz = h * 0.64;
    sky(ctx, w, h, [[0, '#060d24'], [0.4, '#13285a'], [0.64, '#2f5f93'], [0.641, '#0e2647'], [1, '#050c1d']]);
    drawStars(ctx, s.st, t);
    const mx = w * 0.74 + (p.x - 0.5) * 20; const my = h * 0.24;
    glow(ctx, mx, my, h * 0.35, 'rgba(160,200,255,0.35)');
    ctx.fillStyle = '#f4f1e6'; ctx.beginPath(); ctx.arc(mx, my, Math.max(26, h * 0.05), 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(200,200,190,0.35)'; ctx.beginPath(); ctx.arc(mx - 8, my - 6, 7, 0, 7); ctx.arc(mx + 10, my + 8, 5, 0, 7); ctx.fill();
    // reflection
    for (let y = hz + 4; y < h; y += 6) {
      const k = (y - hz) / (h - hz);
      const wdt = 20 + k * 160 + Math.sin(t * 2 + y * 0.3) * 18;
      ctx.fillStyle = `rgba(220,235,255,${0.5 * (1 - k)})`;
      ctx.fillRect(mx - wdt / 2 + Math.sin(t * 1.3 + y) * 10, y, wdt, 1.6);
    }
    // waves
    for (let i = 0; i < 9; i++) {
      const y0 = hz + 8 + i * i * 4.2;
      ctx.strokeStyle = `rgba(140,190,255,${0.08 + i * 0.015})`; ctx.lineWidth = 1 + i * 0.25;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y0 + Math.sin(x * (0.012 - i * 0.0008) + t * (0.8 + i * 0.1) + i) * (2 + i * 0.8));
      ctx.stroke();
    }
  },
};

export const sakura = {
  id: 'sakura', name: 'Mùa hoa anh đào', group: 'Thiên nhiên', dark: false,
  palette: { accent: '#e2487d', accent2: '#8c5ad6' },
  setup(w, h) {
    const r = rng(23);
    return {
      hills: [ridge(r, h * 0.78, h * 0.06), ridge(r, h * 0.86, h * 0.05)],
      petals: Array.from({ length: Math.round(w / 18) }, () => ({ x: r() * w, y: r() * h, v: 18 + r() * 30, a: r() * 6, sw: 20 + r() * 40, s: 4 + r() * 5, rot: r() * 6, vr: (r() - 0.5) * 2 })),
      blossoms: Array.from({ length: 60 }, () => ({ u: r(), o: (r() - 0.5) * 60, s: 6 + r() * 10, c: r() })),
    };
  },
  draw(ctx, t, w, h, s, p) {
    sky(ctx, w, h, [[0, '#ffd6e4'], [0.5, '#ffeef0'], [1, '#fff8f1']]);
    glow(ctx, w * 0.25, h * 0.3, h * 0.5, 'rgba(255,255,255,0.8)');
    fillRidge(ctx, w, h, s.hills[0], '#f3c1d3', (p.x - 0.5) * 20);
    fillRidge(ctx, w, h, s.hills[1], '#e9a9c2', (p.x - 0.5) * 40);
    // branch from the top-right corner
    ctx.strokeStyle = '#5b3a3e'; ctx.lineCap = 'round';
    const bx = w + 10; const by = -10;
    const pts = [[bx, by], [w * 0.82, h * 0.12], [w * 0.68, h * 0.16], [w * 0.55, h * 0.13]];
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); ctx.bezierCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], pts[3][0], pts[3][1]); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(w * 0.75, h * 0.14); ctx.quadraticCurveTo(w * 0.72, h * 0.28, w * 0.64, h * 0.32); ctx.stroke();
    for (const b of s.blossoms) {
      const bxp = w * (0.55 + b.u * 0.45) + b.o; const byp = h * (0.08 + Math.sin(b.u * 3) * 0.1) + b.o * 0.5 + Math.sin(t + b.u * 9) * 1.5;
      ctx.fillStyle = b.c > 0.5 ? '#ffb7cf' : '#ffd3e1'; ctx.beginPath(); ctx.arc(bxp, byp, b.s, 0, 7); ctx.fill();
      ctx.fillStyle = '#e95b8c'; ctx.beginPath(); ctx.arc(bxp, byp, b.s * 0.25, 0, 7); ctx.fill();
    }
    for (const q of s.petals) {
      q.y += q.v / 60; q.rot += q.vr / 60;
      if (q.y > h + 10) { q.y = -10; q.x = Math.random() * w; }
      const x = q.x + Math.sin(t * 0.8 + q.a) * q.sw;
      ctx.save(); ctx.translate(x, q.y); ctx.rotate(q.rot + t * 0.5);
      ctx.fillStyle = 'rgba(244,132,170,0.85)'; ctx.beginPath(); ctx.ellipse(0, 0, q.s, q.s * 0.55, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
  },
};

export const aurora = {
  id: 'aurora', name: 'Cực quang phương Bắc', group: 'Đêm', dark: true,
  palette: { accent: '#3ee8ae', accent2: '#a77bff' },
  setup(w, h) { const r = rng(31); return { st: stars(r, Math.round(w * h / 4000), w, h, 0.7), m1: ridge(r, h * 0.82, h * 0.12, 1.4), m2: ridge(r, h * 0.9, h * 0.06, 2) }; },
  draw(ctx, t, w, h, s, p) {
    sky(ctx, w, h, [[0, '#020a16'], [0.6, '#06243a'], [1, '#0b3a4a']]);
    drawStars(ctx, s.st, t);
    ctx.globalCompositeOperation = 'lighter';
    const bands = [['80,255,190', 0.28, 0], ['80,200,255', 0.22, 2], ['170,110,255', 0.18, 4]];
    for (const [c, top, ph] of bands) {
      for (let x = 0; x < w; x += 3) {
        const n = Math.sin(x * 0.004 + t * 0.25 + ph) + 0.5 * Math.sin(x * 0.011 - t * 0.4 + ph);
        const y = h * top + n * h * 0.07;
        const len = h * (0.16 + 0.1 * (0.5 + 0.5 * Math.sin(x * 0.02 + t + ph)));
        const g = ctx.createLinearGradient(0, y, 0, y + len);
        g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(0.3, `rgba(${c},0.16)`); g.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g; ctx.fillRect(x, y, 3, len);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    fillRidge(ctx, w, h, s.m1, '#2b4a63', (p.x - 0.5) * 15);
    ctx.fillStyle = 'rgba(235,245,255,0.55)';
    fillRidge(ctx, w, h, (x) => s.m1(x) + 6, 'rgba(0,0,0,0)', 0);
    fillRidge(ctx, w, h, s.m2, '#e8f1f8', (p.x - 0.5) * 30);
    ctx.fillStyle = vgrad(ctx, h * 0.85, h, [[0, 'rgba(160,190,215,0)'], [1, 'rgba(160,190,215,0.6)']]); ctx.fillRect(0, h * 0.85, w, h * 0.15);
  },
};

export const rain = {
  id: 'rain', name: 'Mưa phố đêm', group: 'Đêm', dark: true,
  palette: { accent: '#ffb35c', accent2: '#ff5fa2' },
  setup(w, h) {
    const r = rng(5);
    const cols = ['255,170,80', '255,95,160', '90,180,255', '255,230,150', '150,120,255'];
    return {
      bokeh: Array.from({ length: Math.round(w / 25) }, () => ({ x: r() * w, y: h * (0.25 + r() * 0.6), r: 10 + r() * 45, c: cols[Math.floor(r() * cols.length)], a: 0.15 + r() * 0.3, v: (r() - 0.5) * 6, p: r() * 6 })),
      drops: Array.from({ length: Math.round(w / 4) }, () => ({ x: r() * w, y: r() * h, l: 10 + r() * 22, v: 500 + r() * 500 })),
      beads: Array.from({ length: 40 }, () => ({ x: r() * w, y: r() * h, r: 1.5 + r() * 3.5 })),
    };
  },
  draw(ctx, t, w, h, s) {
    sky(ctx, w, h, [[0, '#0b0f22'], [0.6, '#1c1c3a'], [1, '#33223e']]);
    for (const b of s.bokeh) {
      const x = (b.x + t * b.v + w) % w;
      glow(ctx, x, b.y + Math.sin(t * 0.5 + b.p) * 4, b.r, `rgba(${b.c},${b.a})`);
    }
    ctx.strokeStyle = 'rgba(190,210,255,0.28)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of s.drops) {
      d.y += d.v / 60; if (d.y > h) { d.y = -d.l; d.x = Math.random() * w; }
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.18, d.y + d.l);
    }
    ctx.stroke();
    for (const b of s.beads) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.3, 0, 7); ctx.fill();
    }
  },
};

export const sunset = {
  id: 'sunset', name: 'Hoàng hôn đồng lúa', group: 'Thiên nhiên', dark: false,
  palette: { accent: '#ff6a3d', accent2: '#a8457f' },
  setup(w, h) {
    const r = rng(17);
    return { hills: [0, 1, 2, 3].map((i) => ridge(r, h * (0.66 + i * 0.08), h * (0.05 + i * 0.01), 0.8 + i * 0.3)), birds: Array.from({ length: 7 }, (_, i) => ({ x: r() * w, y: h * (0.18 + r() * 0.2), s: 6 + r() * 5, v: 14 + r() * 10, p: i })) };
  },
  draw(ctx, t, w, h, s, p) {
    sky(ctx, w, h, [[0, '#4b3a7a'], [0.35, '#c4577d'], [0.58, '#ff8c5a'], [0.7, '#ffc27a'], [1, '#ffe1a6']]);
    const sx = w * 0.5 + (p.x - 0.5) * 10; const sy = h * 0.66;
    glow(ctx, sx, sy, h * 0.6, 'rgba(255,190,110,0.6)');
    ctx.fillStyle = '#ffe9b8'; ctx.beginPath(); ctx.arc(sx, sy, h * 0.1, 0, 7); ctx.fill();
    const cols = ['#e58a4e', '#c9683d', '#a3502f', '#6f3324'];
    s.hills.forEach((f, i) => fillRidge(ctx, w, h, f, cols[i], (p.x - 0.5) * (i + 1) * 12));
    // rice stalks swaying on the nearest hill
    ctx.strokeStyle = 'rgba(255,200,120,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < w; x += 7) { const y = s.hills[3](x + (p.x - 0.5) * 48); const sw = Math.sin(t * 1.5 + x * 0.05) * 4; ctx.moveTo(x, y + 4); ctx.quadraticCurveTo(x + sw / 2, y - 8, x + sw, y - 16); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60,25,40,0.75)'; ctx.lineWidth = 1.6;
    for (const b of s.birds) {
      const x = (b.x + t * b.v) % (w + 40) - 20; const y = b.y + Math.sin(t + b.p) * 6; const f = Math.sin(t * 6 + b.p) * b.s * 0.5;
      ctx.beginPath(); ctx.moveTo(x - b.s, y - f); ctx.quadraticCurveTo(x - b.s / 2, y - b.s * 0.3, x, y); ctx.quadraticCurveTo(x + b.s / 2, y - b.s * 0.3, x + b.s, y - f); ctx.stroke();
    }
  },
};

export const fireflies = {
  id: 'fireflies', name: 'Đom đóm rừng đêm', group: 'Đêm', dark: true,
  palette: { accent: '#d6f25a', accent2: '#4fe0a0' },
  setup(w, h) {
    const r = rng(41);
    const trees = Array.from({ length: Math.round(w / 70) + 4 }, (_, i) => ({ x: i * 70 + r() * 40 - 60, h: h * (0.35 + r() * 0.45), w: 10 + r() * 16, layer: r() > 0.5 ? 1 : 0 }));
    return { trees, flies: Array.from({ length: Math.round(w / 22) }, () => ({ x: r() * w, y: h * (0.3 + r() * 0.65), p: r() * 10, sp: 0.2 + r() * 0.6, r: 1.5 + r() * 2 })), ground: ridge(r, h * 0.9, h * 0.04) };
  },
  draw(ctx, t, w, h, s, p) {
    sky(ctx, w, h, [[0, '#02090a'], [0.5, '#06201a'], [1, '#0d3324']]);
    glow(ctx, w * 0.3, h * 0.2, h * 0.5, 'rgba(90,160,140,0.15)');
    for (const L of [0, 1]) {
      ctx.fillStyle = L ? '#020806' : '#0a2219';
      for (const tr of s.trees) {
        if (tr.layer !== L) continue;
        const x = tr.x + (p.x - 0.5) * (L + 1) * 16;
        ctx.fillRect(x, h - tr.h, tr.w, tr.h);
        for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(x + tr.w / 2 + Math.sin(k * 2.1) * 26, h - tr.h + k * 18, 34 - k * 3, 0, 7); ctx.fill(); }
      }
    }
    fillRidge(ctx, w, h, s.ground, '#010504');
    ctx.globalCompositeOperation = 'lighter';
    for (const f of s.flies) {
      const x = f.x + Math.sin(t * f.sp + f.p) * 40 + Math.sin(t * f.sp * 2.3 + f.p) * 12;
      const y = f.y + Math.cos(t * f.sp * 0.8 + f.p) * 26;
      const a = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.6 + f.p * 3));
      glow(ctx, x, y, 16 * f.r, `rgba(214,242,90,${0.35 * a})`);
      ctx.fillStyle = `rgba(250,255,200,${a})`; ctx.beginPath(); ctx.arc(x, y, f.r, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  },
};

export const galaxy = {
  id: 'galaxy', name: 'Dải Ngân Hà', group: 'Đêm', dark: true,
  palette: { accent: '#b08cff', accent2: '#4fc8ff' },
  setup(w, h) {
    const r = rng(3);
    const band = Array.from({ length: Math.round(w * h / 900) }, () => { const u = r(); const off = (r() + r() + r() - 1.5) * h * 0.18; return { x: u * w, y: h * 0.8 - u * h * 0.6 + off, s: r() * 1.3 + 0.2, p: r() * 6, sp: 0.5 + r() * 2 }; });
    return { st: stars(r, Math.round(w * h / 3500), w, h), band, neb: Array.from({ length: 6 }, (_, i) => ({ u: r(), c: ['168,90,255', '80,170,255', '255,100,190', '90,230,220'][i % 4], r: 0.25 + r() * 0.25 })), shoot: { t0: 0, x: 0, y: 0 } };
  },
  draw(ctx, t, w, h, s, p) {
    ctx.fillStyle = '#04030c'; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (const n of s.neb) {
      const x = n.u * w + Math.sin(t * 0.05 + n.u * 9) * 30; const y = h * 0.8 - n.u * h * 0.6;
      glow(ctx, x + (p.x - 0.5) * 30, y, Math.max(w, h) * n.r, `rgba(${n.c},0.16)`);
    }
    ctx.globalCompositeOperation = 'source-over';
    drawStars(ctx, s.st, t);
    drawStars(ctx, s.band, t, '230,220,255');
    // shooting star every ~7s
    const k = (t % 7) / 7;
    if (k < 0.12) {
      if (!s.shoot.on) { s.shoot = { on: true, x: Math.random() * w * 0.7 + w * 0.2, y: Math.random() * h * 0.3 }; }
      const q = k / 0.12; const x = s.shoot.x - q * 260; const y = s.shoot.y + q * 140;
      const g = ctx.createLinearGradient(x, y, x + 90, y - 48); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 90, y - 48); ctx.stroke();
    } else s.shoot.on = false;
  },
};

export const clouds = {
  id: 'clouds', name: 'Trời xanh mây trắng', group: 'Thiên nhiên', dark: false,
  palette: { accent: '#1677e0', accent2: '#ff9f1c' },
  setup(w, h) {
    const r = rng(9);
    return { cl: Array.from({ length: 9 }, (_, i) => ({ x: r() * w, y: h * (0.08 + r() * 0.6), s: 0.6 + r() * 1.3, v: 6 + r() * 14, puffs: Array.from({ length: 6 }, () => [(r() - 0.5) * 140, (r() - 0.5) * 30, 26 + r() * 34]), d: i })) };
  },
  draw(ctx, t, w, h, s, p) {
    sky(ctx, w, h, [[0, '#2f86de'], [0.6, '#8cc8f5'], [1, '#d9f0ff']]);
    const sx = w * 0.82; const sy = h * 0.16;
    glow(ctx, sx, sy, h * 0.5, 'rgba(255,245,200,0.55)');
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.05);
    ctx.fillStyle = 'rgba(255,255,230,0.12)';
    for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, -30); ctx.lineTo(w, 30); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fill();
    for (const c of s.cl) {
      const x = ((c.x + t * c.v + (p.x - 0.5) * c.s * 20) % (w + 400)) - 200;
      ctx.save(); ctx.translate(x, c.y); ctx.scale(c.s, c.s);
      ctx.fillStyle = 'rgba(80,120,170,0.18)';
      for (const [dx, dy, r] of c.puffs) { ctx.beginPath(); ctx.arc(dx + 6, dy + 10, r, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#ffffff';
      for (const [dx, dy, r] of c.puffs) { ctx.beginPath(); ctx.arc(dx, dy, r, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  },
};

export const terraces = {
  id: 'terraces', name: 'Ruộng bậc thang', group: 'Thiên nhiên', dark: false,
  palette: { accent: '#3f9a3a', accent2: '#e2a12b' },
  setup(w, h) { const r = rng(55); return { rows: Array.from({ length: 13 }, (_, i) => ({ f: ridge(r, h * (0.42 + i * 0.05), h * (0.05 + i * 0.006), 0.9 + i * 0.05), i })), mist: r() * 100 }; },
  draw(ctx, t, w, h, s, p) {
    sky(ctx, w, h, [[0, '#cfe6f2'], [0.4, '#f4f1dc'], [1, '#fff9e8']]);
    glow(ctx, w * 0.2, h * 0.18, h * 0.4, 'rgba(255,240,190,0.8)');
    fillRidge(ctx, w, h, (x) => h * 0.36 - 40 * Math.sin(x * 0.003 + 1) - 20 * Math.sin(x * 0.009), '#a9c3b5', (p.x - 0.5) * 8);
    s.rows.forEach((R) => {
      const g = R.i % 2 ? '#7fb24a' : '#9ccc55';
      const shade = R.i / 13;
      const dx = (p.x - 0.5) * (8 + R.i * 3);
      fillRidge(ctx, w, h, R.f, shadeColor(g, -shade * 0.35), dx);
      ctx.strokeStyle = `rgba(255,255,220,${0.5 - shade * 0.3})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); for (let x = -10; x <= w + 10; x += 6) ctx.lineTo(x, R.f(x + dx)); ctx.stroke();
      // water shimmer on a few terraces
      if (R.i % 3 === 0) { ctx.strokeStyle = `rgba(255,255,255,${0.12 + 0.1 * Math.sin(t + R.i)})`; ctx.beginPath(); for (let x = -10; x <= w + 10; x += 6) ctx.lineTo(x, R.f(x + dx) + 5); ctx.stroke(); }
    });
    const mx = (t * 10) % (w + 600) - 300;
    const g = ctx.createRadialGradient(mx, h * 0.5, 0, mx, h * 0.5, 320); g.addColorStop(0, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  },
};
function shadeColor(hex, k) {
  const n = parseInt(hex.slice(1), 16); const f = (c) => Math.max(0, Math.min(255, Math.round(c * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export const lotus = {
  id: 'lotus', name: 'Hồ sen mùa hạ', group: 'Thiên nhiên', dark: false,
  palette: { accent: '#e2557f', accent2: '#1f9a86' },
  setup(w, h) {
    const r = rng(77);
    return {
      leaves: Array.from({ length: Math.round(w / 90) + 6 }, () => ({ x: r() * w, y: h * (0.35 + r() * 0.65), r: 30 + r() * 50, a: r() * 6, flower: r() > 0.65 })),
      ripples: Array.from({ length: 6 }, () => ({ x: r() * w, y: r() * h, t0: r() * 6 })),
    };
  },
  draw(ctx, t, w, h, s) {
    sky(ctx, w, h, [[0, '#d9f1ea'], [1, '#8fcfc2']]);
    for (const rp of s.ripples) {
      const k = ((t + rp.t0) % 6) / 6;
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k)})`; ctx.lineWidth = 1.5;
      for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.ellipse(rp.x, rp.y, (k * 120 + j * 14), (k * 120 + j * 14) * 0.45, 0, 0, 7); ctx.stroke(); }
      if (k > 0.98) { rp.x = Math.random() * w; rp.y = Math.random() * h; }
    }
    for (const L of s.leaves) {
      const bob = Math.sin(t * 0.8 + L.a) * 2;
      ctx.save(); ctx.translate(L.x, L.y + bob); ctx.scale(1, 0.55);
      ctx.fillStyle = 'rgba(20,70,60,0.25)'; ctx.beginPath(); ctx.arc(4, 8, L.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#3f9a63'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, L.r, L.a + 0.25, L.a + Math.PI * 2 - 0.25); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(200,240,190,0.5)'; ctx.lineWidth = 1.2;
      for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(k * 0.8) * L.r * 0.9, Math.sin(k * 0.8) * L.r * 0.9); ctx.stroke(); }
      ctx.restore();
      if (L.flower) {
        ctx.save(); ctx.translate(L.x + L.r * 0.2, L.y - 6 + bob);
        for (let k = 0; k < 7; k++) {
          ctx.save(); ctx.rotate(-1.2 + k * 0.4);
          const g = ctx.createLinearGradient(0, 0, 0, -26); g.addColorStop(0, '#fff3f6'); g.addColorStop(1, '#f06a96');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -14, 7, 16, 0, 0, 7); ctx.fill(); ctx.restore();
        }
        ctx.fillStyle = '#ffd25a'; ctx.beginPath(); ctx.arc(0, -4, 5, 0, 7); ctx.fill();
        ctx.restore();
      }
    }
  },
};
