// Generates the app icons (PWA, desktop, Android) from code — run once: node scripts/make-icons.mjs
import { createCanvas } from '@napi-rs/canvas';
import fs from 'node:fs';

function draw(size, { maskable = false } = {}) {
  const c = createCanvas(size, size); const x = c.getContext('2d');
  const s = size / 512;
  const g = x.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#ff5fa2'); g.addColorStop(0.5, '#8b5cff'); g.addColorStop(1, '#29c8ff');
  x.fillStyle = g;
  if (maskable) x.fillRect(0, 0, size, size);
  else { const r = 112 * s; x.beginPath(); x.roundRect(16 * s, 16 * s, 480 * s, 480 * s, r); x.fill(); }
  // glow
  const gl = x.createRadialGradient(360 * s, 140 * s, 0, 360 * s, 140 * s, 260 * s);
  gl.addColorStop(0, 'rgba(255,255,255,0.45)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gl; x.fillRect(0, 0, size, size);
  const k = maskable ? 0.78 : 1; x.translate(size / 2, size / 2); x.scale(k, k); x.translate(-size / 2, -size / 2);
  // open book
  x.lineJoin = 'round'; x.lineCap = 'round';
  x.fillStyle = 'rgba(255,255,255,0.96)';
  const page = (dir) => { x.beginPath(); x.moveTo(256 * s, 170 * s); x.bezierCurveTo((256 + dir * 60) * s, 130 * s, (256 + dir * 130) * s, 128 * s, (256 + dir * 160) * s, 150 * s); x.lineTo((256 + dir * 160) * s, 360 * s); x.bezierCurveTo((256 + dir * 130) * s, 338 * s, (256 + dir * 60) * s, 340 * s, 256 * s, 380 * s); x.closePath(); x.fill(); };
  page(-1); page(1);
  x.strokeStyle = '#8b5cff'; x.lineWidth = 10 * s; x.beginPath(); x.moveTo(256 * s, 172 * s); x.lineTo(256 * s, 376 * s); x.stroke();
  // text lines
  x.strokeStyle = 'rgba(139,92,255,0.55)'; x.lineWidth = 9 * s;
  for (const [a, b, y] of [[130, 226, 205], [130, 226, 240], [130, 200, 275], [286, 382, 205], [286, 382, 240], [286, 356, 275]]) { x.beginPath(); x.moveTo(a * s, y * s); x.lineTo(b * s, y * s); x.stroke(); }
  // sparkle
  x.fillStyle = '#fff'; x.beginPath(); const cx = 392 * s; const cy = 112 * s; const R = 34 * s;
  x.moveTo(cx, cy - R); x.quadraticCurveTo(cx, cy, cx + R, cy); x.quadraticCurveTo(cx, cy, cx, cy + R); x.quadraticCurveTo(cx, cy, cx - R, cy); x.quadraticCurveTo(cx, cy, cx, cy - R); x.fill();
  return c.toBuffer('image/png');
}
fs.mkdirSync('public/icons', { recursive: true }); fs.mkdirSync('build', { recursive: true });
fs.writeFileSync('public/icons/icon-192.png', draw(192));
fs.writeFileSync('public/icons/icon-512.png', draw(512));
fs.writeFileSync('public/icons/maskable-512.png', draw(512, { maskable: true }));
fs.writeFileSync('public/favicon.png', draw(64));
fs.writeFileSync('build/icon.png', draw(1024));
console.log('icons written');
