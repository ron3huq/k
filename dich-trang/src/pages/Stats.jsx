import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Flame, Clock, BookOpenCheck, Languages, Trophy, Feather, Moon, Sunrise, Library as LibIcon } from 'lucide-react';
import { useFetch } from '../lib/hooks.js';
import { Segmented, fmtNum } from '../components/ui.jsx';

const dayStr = (d) => d.toLocaleDateString('sv-SE');
const fmtTime = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} giờ ${Math.round((s % 3600) / 60)} phút` : `${Math.round(s / 60)} phút`);

/** Catmull-Rom → cubic Bézier for a smooth curve through the points. */
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function Curve({ series, metric }) {
  const [hover, setHover] = useState(null);
  const W = 800; const H = 220; const P = 28;
  const vals = series.map((d) => (metric === 'time' ? d.seconds / 60 : d.words));
  const max = Math.max(1, ...vals) * 1.15;
  const pts = vals.map((v, i) => [P + (i / Math.max(1, vals.length - 1)) * (W - 2 * P), H - P - (v / max) * (H - 2 * P)]);
  const line = smoothPath(pts);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-56 w-full" onMouseLeave={() => setHover(null)}>
      <defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--accent))" stopOpacity=".28" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" /></linearGradient></defs>
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} stroke="rgb(var(--line))" strokeDasharray="3 5" />)}
      <motion.path d={`${line} L${pts.at(-1)[0]},${H - P} L${pts[0][0]},${H - P} Z`} fill="url(#fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
      <motion.path d={line} fill="none" stroke="rgb(var(--accent))" strokeWidth="2.5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: 'easeOut' }} />
      {pts.map((p, i) => <rect key={i} x={p[0] - (W / pts.length) / 2} y={0} width={W / pts.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />)}
      {hover != null && <g>
        <line x1={pts[hover][0]} x2={pts[hover][0]} y1={P} y2={H - P} stroke="rgb(var(--ink) / .2)" />
        <circle cx={pts[hover][0]} cy={pts[hover][1]} r="5" fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="2.5" />
        <text x={Math.min(W - 120, Math.max(P, pts[hover][0] - 60))} y={14} fontSize="12" fill="rgb(var(--ink))">{new Date(series[hover].day).toLocaleDateString('vi-VN', { day: 'numeric', month: 'short' })}: {metric === 'time' ? `${Math.round(vals[hover])} phút` : `${fmtNum(vals[hover])} từ`}</text>
      </g>}
      {series.map((d, i) => (i % Math.ceil(series.length / 7) === 0 ? <text key={d.day} x={pts[i][0]} y={H - 6} fontSize="11" textAnchor="middle" fill="rgb(var(--muted))">{new Date(d.day).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' })}</text> : null))}
    </svg>
  );
}

function Heatmap({ map }) {
  const weeks = 53; const end = new Date(); const start = new Date(end); start.setDate(end.getDate() - (weeks * 7 - 1) - end.getDay());
  const cells = [];
  const max = Math.max(60, ...Object.values(map));
  for (let i = 0; i < weeks * 7; i++) { const d = new Date(start); d.setDate(start.getDate() + i); if (d > end) break; cells.push({ d, v: map[dayStr(d)] || 0 }); }
  const level = (v) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  return (
    <div className="overflow-x-auto no-scrollbar">
      <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]">
        {cells.map((c) => <div key={dayStr(c.d)} title={`${c.d.toLocaleDateString('vi-VN')}: ${fmtTime(c.v)}`} className="h-3 w-3 rounded-[3px]" style={{ background: level(c.v) ? `rgb(var(--accent) / ${[0, 0.25, 0.45, 0.7, 1][level(c.v)]})` : 'rgb(var(--ink) / .06)' }} />)}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[11px] text-muted">Ít {[0, 1, 2, 3, 4].map((l) => <span key={l} className="h-3 w-3 rounded-[3px]" style={{ background: l ? `rgb(var(--accent) / ${[0, 0.25, 0.45, 0.7, 1][l]})` : 'rgb(var(--ink) / .06)' }} />)} Nhiều</div>
    </div>
  );
}

export default function Stats() {
  const { data } = useFetch('/stats');
  const [metric, setMetric] = useState('time');
  const [range, setRange] = useState(30);
  const map = useMemo(() => Object.fromEntries((data?.days || []).map((d) => [d.day, d.seconds])), [data]);
  const series = useMemo(() => {
    const byDay = Object.fromEntries((data?.days || []).map((d) => [d.day, d]));
    const out = []; const t = new Date();
    for (let i = range - 1; i >= 0; i--) { const d = new Date(t); d.setDate(t.getDate() - i); const k = dayStr(d); out.push({ day: k, seconds: byDay[k]?.seconds || 0, words: byDay[k]?.words || 0 }); }
    return out;
  }, [data, range]);
  if (!data) return <div className="mx-auto max-w-5xl space-y-4 px-8 py-10">{[1, 2, 3].map((i) => <div key={i} className="shimmer h-32 rounded-2xl" />)}</div>;

  const hours = data.totals.seconds / 3600;
  const badges = [
    { icon: Flame, name: 'Lửa bền bỉ', desc: 'Đọc 7 ngày liên tiếp', ok: data.streak.longest >= 7 },
    { icon: Trophy, name: 'Độc giả trăm giờ', desc: '100 giờ đọc', ok: hours >= 100 },
    { icon: BookOpenCheck, name: 'Trọn vẹn', desc: 'Đọc hết một cuốn', ok: data.finished >= 1 },
    { icon: LibIcon, name: 'Tủ sách đầy', desc: 'Có 20 tác phẩm', ok: data.library.books >= 20 },
    { icon: Languages, name: 'Dịch giả chăm chỉ', desc: '10.000 đoạn đã dịch', ok: data.translatedBlocks >= 10000 },
    { icon: Feather, name: 'Ngòi bút', desc: 'Tự sáng tác một tác phẩm', ok: data.library.originals >= 1 },
    { icon: Moon, name: 'Cú đêm', desc: 'Chuỗi 30 ngày', ok: data.streak.longest >= 30 },
    { icon: Sunrise, name: 'Mười giờ đầu tiên', desc: '10 giờ đọc', ok: hours >= 10 },
  ];
  return (
    <div className="mx-auto max-w-5xl px-8 py-10">
      <div className="eyebrow">Reading stats</div><h1 className="mt-2 font-display text-4xl">Hành trình đọc</h1>
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[[Flame, 'Chuỗi ngày đọc', `${data.streak.current} ngày`, `Dài nhất: ${data.streak.longest} ngày`], [Clock, 'Tổng thời gian', fmtTime(data.totals.seconds), 'trên mọi tác phẩm'], [BookOpenCheck, 'Đã đọc', `${fmtNum(data.totals.words)} từ`, `${data.finished} cuốn đọc hết`], [Languages, 'Đã dịch', `${fmtNum(data.translatedBlocks)} đoạn`, `${data.library.books || 0} tác phẩm trong tủ`]].map(([I, l, v, s]) => (
          <div key={l} className="card p-5"><div className="flex items-center gap-2 text-xs text-muted"><I size={14} className="text-accent" />{l}</div><div className="mt-2 font-display text-2xl">{v}</div><div className="mt-1 text-xs text-muted">{s}</div></div>
        ))}
      </div>
      <div className="card mt-6 p-6">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><h2 className="font-medium">Nhịp đọc</h2>
          <div className="flex gap-2"><Segmented value={metric} onChange={setMetric} options={[{ value: 'time', label: 'Thời gian' }, { value: 'words', label: 'Số từ' }]} /><Segmented value={range} onChange={setRange} options={[{ value: 7, label: '7 ngày' }, { value: 30, label: '30 ngày' }, { value: 90, label: '90 ngày' }]} /></div></div>
        <Curve series={series} metric={metric} />
      </div>
      <div className="card mt-6 p-6"><h2 className="mb-4 font-medium">Một năm đọc sách</h2><Heatmap map={map} /></div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div className="card p-6"><h2 className="mb-4 font-medium">Đọc nhiều nhất</h2>
          {!data.perBook.length && <div className="text-sm text-muted">Chưa có dữ liệu — hãy mở một cuốn sách.</div>}
          {data.perBook.map((b) => { const pct = (b.seconds / data.perBook[0].seconds) * 100; return <div key={b.book_id} className="mb-3"><div className="flex justify-between text-sm"><span className="truncate">{b.title || 'Đã xoá'}</span><span className="text-muted">{fmtTime(b.seconds)}</span></div><div className="mt-1 h-1.5 rounded-full bg-ink/5"><motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} className="h-full rounded-full bg-accent" /></div></div>; })}
        </div>
        <div className="card p-6"><h2 className="mb-4 font-medium">Huy hiệu</h2>
          <div className="grid grid-cols-4 gap-3">
            {badges.map((b) => <div key={b.name} title={b.desc} className={`flex flex-col items-center gap-1.5 text-center ${b.ok ? '' : 'opacity-35 grayscale'}`}><span className={`flex h-12 w-12 items-center justify-center rounded-full ${b.ok ? 'bg-accent/15 text-accent shadow-[0_0_0_4px_rgb(var(--accent)/.08)]' : 'bg-ink/5'}`}><b.icon size={20} /></span><span className="text-[11px] leading-tight">{b.name}</span></div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
