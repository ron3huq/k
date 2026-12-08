/** Renders a shareable quote card (PNG) with the current theme colours and fonts. */
export async function quoteCard({ text, book, author, chapter, colors, display, body }) {
  await document.fonts.ready;
  const W = 1080; const H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = colors.bg; g.fillRect(0, 0, W, H);
  const grd = g.createRadialGradient(W * 0.85, H * 0.1, 10, W * 0.85, H * 0.1, W);
  grd.addColorStop(0, `${colors.accent}33`); grd.addColorStop(1, 'transparent');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.fillStyle = colors.accent; g.font = `600 220px "${display}"`; g.globalAlpha = 0.25; g.fillText('“', 80, 330); g.globalAlpha = 1;
  let size = 52; const maxW = W - 220;
  const wrap = (s) => {
    g.font = `${size}px "${body}"`;
    const words = s.split(/\s+/); const lines = []; let line = '';
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  };
  let lines = wrap(text);
  while (lines.length * size * 1.5 > H - 560 && size > 26) { size -= 2; lines = wrap(text); }
  g.fillStyle = colors.ink; g.font = `${size}px "${body}"`;
  const top = Math.max(330, (H - lines.length * size * 1.5) / 2 - 40);
  lines.forEach((l, i) => g.fillText(l, 110, top + i * size * 1.5));
  g.fillStyle = colors.accent; g.fillRect(110, H - 250, 60, 3);
  g.fillStyle = colors.ink; g.font = `600 38px "${display}"`; g.fillText(book.slice(0, 48), 110, H - 190);
  g.fillStyle = colors.muted; g.font = `28px "${body}"`; g.fillText([author, chapter].filter(Boolean).join(' · ').slice(0, 70), 110, H - 145);
  g.font = '600 22px "Be Vietnam Pro"'; g.fillText('DỊCH TRANG', W - 260, H - 80);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}
