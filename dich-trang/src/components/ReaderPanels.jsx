import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Save, Trash2, Moon, Volume2 } from 'lucide-react';
import { useApp } from '../lib/store.jsx';
import { MOODS, FONTS } from '../lib/fonts.js';
import { Slider, Toggle, Segmented, Media } from './ui.jsx';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/hooks.js';

export function SidePanel({ open, onClose, side = 'left', title, children, width = 'w-[360px]' }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            initial={{ x: side === 'left' ? -40 : 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: side === 'left' ? -40 : 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className={`glass fixed bottom-3 top-3 z-50 ${side === 'left' ? 'left-3' : 'right-3'} ${width} max-w-[calc(100vw-24px)] overflow-hidden rounded-3xl shadow-soft`}
          >
            <div className="flex items-center justify-between border-b border-line/60 px-5 py-4"><h3 className="font-display text-xl">{title}</h3><button className="icon-btn" onClick={onClose}><X size={17} /></button></div>
            <div className="h-[calc(100%-65px)] overflow-auto">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export function TocPanel({ open, onClose, book, currentId, onPick }) {
  return (
    <SidePanel open={open} onClose={onClose} title="Mục lục">
      <div className="p-2">
        {book?.chapterList?.map((c) => (
          <button key={c.id} onClick={() => onPick(c.id)} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${c.id === currentId ? 'bg-ink text-surface' : 'hover:bg-ink/5'}`}>
            {c.thumb ? <Media src={c.thumb} className="h-11 w-9 shrink-0 rounded-md object-cover shadow" /> : <span className={`flex h-11 w-9 shrink-0 items-center justify-center rounded-md font-display text-sm ${c.id === currentId ? 'bg-bg/15' : 'bg-ink/5 text-muted'}`}>{c.idx}</span>}
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{c.title_vi || c.title}</span><span className={`block truncate text-xs ${c.id === currentId ? 'opacity-70' : 'text-muted'}`}>{c.word_count} chữ{c.total && c.done_vi < c.total ? ` · ${Math.round((c.done_vi / c.total) * 100)}% đã dịch` : ''}</span></span>
          </button>
        ))}
      </div>
    </SidePanel>
  );
}

export function ReaderSettings({ open, onClose }) {
  const { reader, setReader, themes, ui, setUi, toast } = useApp();
  const { data: profiles, reload } = useFetch(open ? '/reading_profiles' : null, [open]);
  const [pname, setPname] = useState('');
  const saveProfile = async () => {
    if (!pname.trim()) return;
    await api.post('/reading_profiles', { name: pname, data: { reader, themeId: ui.themeId } });
    setPname(''); reload(); toast('Đã lưu cấu hình đọc', 'success');
  };
  return (
    <SidePanel open={open} onClose={onClose} side="right" title="Trình bày" width="w-[380px]">
      <div className="space-y-6 p-5">
        <section>
          <div className="label">Nền giấy</div>
          <div className="grid grid-cols-4 gap-2">
            {themes.map((t) => (
              <button key={t.id} onClick={() => setUi({ ...ui, themeId: t.id })} title={t.name}
                className={`group relative aspect-[4/3] overflow-hidden rounded-xl border-2 transition ${ui.themeId === t.id ? 'border-accent' : 'border-transparent hover:border-line'}`} style={{ background: t.colors.bg }}>
                <span className="absolute inset-x-2 top-2 h-1 rounded" style={{ background: t.colors.ink, opacity: 0.6 }} />
                <span className="absolute inset-x-2 top-4 h-1 w-2/3 rounded" style={{ background: t.colors.ink, opacity: 0.35 }} />
                <span className="absolute bottom-1.5 left-2 h-2 w-2 rounded-full" style={{ background: t.colors.accent }} />
                <span className="absolute bottom-1 right-1.5 text-[9px]" style={{ color: t.colors.muted }}>{t.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </section>
        <section>
          <div className="label">Cặp chữ theo tâm trạng</div>
          <div className="space-y-1.5">
            {MOODS.map((m) => (
              <button key={m.id} onClick={() => { setReader({ mood: m.id, displayFont: m.display, bodyFont: m.body }); setUi({ ...ui, themeId: m.theme }); }}
                className={`w-full rounded-2xl border px-4 py-2.5 text-left transition ${reader.mood === m.id ? 'border-accent bg-accent/5' : 'border-line hover:border-ink/20'}`}>
                <div className="text-lg leading-tight" style={{ fontFamily: m.display }}>{m.name}</div>
                <div className="text-xs text-muted" style={{ fontFamily: m.body }}>{m.blurb}</div>
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <select className="input text-xs" value={reader.displayFont} onChange={(e) => setReader({ displayFont: e.target.value, mood: 'custom' })}>{FONTS.map((f) => <option key={f.id}>{f.id}</option>)}</select>
            <select className="input text-xs" value={reader.bodyFont} onChange={(e) => setReader({ bodyFont: e.target.value, mood: 'custom' })}>{FONTS.map((f) => <option key={f.id}>{f.id}</option>)}</select>
          </div>
        </section>
        <section>
          <Slider label="Cỡ chữ" value={reader.fontSize} min={14} max={30} onChange={(v) => setReader({ fontSize: v })} format={(v) => `${v}px`} />
          <Slider label="Giãn dòng" value={reader.lineHeight} min={1.3} max={2.3} step={0.05} onChange={(v) => setReader({ lineHeight: v })} format={(v) => v.toFixed(2)} />
          <Slider label="Độ rộng cột" value={reader.width} min={26} max={52} onChange={(v) => setReader({ width: v })} format={(v) => `${v}em`} />
          <Slider label="Khoảng cách chữ" value={reader.letterSpacing} min={-0.02} max={0.08} step={0.005} onChange={(v) => setReader({ letterSpacing: v })} format={(v) => `${(v * 100).toFixed(1)}%`} />
          <Slider label="Cách đoạn" value={reader.paragraphSpacing} min={0} max={1.6} step={0.1} onChange={(v) => setReader({ paragraphSpacing: v })} format={(v) => `${v}em`} />
          <Slider label="Độ sáng trang đọc" value={reader.brightness} min={50} max={110} onChange={(v) => setReader({ brightness: v })} format={(v) => `${v}%`} />
        </section>
        <section className="rounded-2xl border border-line px-4 py-1">
          <Toggle checked={reader.indent} onChange={(v) => setReader({ indent: v })} label="Thụt đầu dòng" />
          <Toggle checked={reader.justify} onChange={(v) => setReader({ justify: v })} label="Căn đều hai bên" />
          <Toggle checked={reader.nightShift} onChange={(v) => setReader({ nightShift: v })} label={<span className="inline-flex items-center gap-1.5"><Moon size={14} />Night Shift tự động</span>} hint="Ánh sáng ấm dần theo giờ trong ngày" />
          <Toggle checked={reader.sound} onChange={(v) => setReader({ sound: v })} label={<span className="inline-flex items-center gap-1.5"><Volume2 size={14} />Âm thanh lật trang</span>} />
          <Toggle checked={reader.keepAwake !== false} onChange={(v) => setReader({ keepAwake: v })} label="Giữ màn hình luôn sáng khi đọc" />
          <Toggle checked={reader.tapZones !== false} onChange={(v) => setReader({ tapZones: v })} label="Chạm mép trên / dưới để lật trang" hint="Trên điện thoại: chạm phần dưới màn hình để xuống, phần trên để lên, giữa để hiện menu" />
          <Toggle checked={reader.autoNext !== false} onChange={(v) => setReader({ autoNext: v })} label="Tự cuộn hết chương thì sang chương sau" />
          <Slider label="Tốc độ tự cuộn (phím A bật/tắt)" value={reader.autoSpeed || 40} min={10} max={200} step={5} onChange={(v) => setReader({ autoSpeed: v })} format={(v) => `${v}`} />
        </section>
        <section>
          <div className="label">Chuyển chương</div>
          <Segmented value={reader.transition} onChange={(v) => setReader({ transition: v })} options={[{ value: 'slide', label: 'Trượt' }, { value: 'fade', label: 'Mờ dần' }, { value: 'curl', label: 'Lật trang' }, { value: 'cinema', label: 'Điện ảnh' }]} />
        </section>
        <section>
          <div className="label">Cấu hình đọc đã lưu</div>
          <div className="space-y-1.5">
            {(profiles || []).map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                <button className="btn-outline flex-1 justify-start" onClick={() => { setReader(p.data.reader); if (p.data.themeId) setUi({ ...ui, themeId: p.data.themeId }); }}>{p.name}</button>
                <button className="icon-btn" onClick={async () => { await api.del(`/reading_profiles/${p.id}`); reload(); }}><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2"><input className="input" placeholder="VD: Đọc ban đêm" value={pname} onChange={(e) => setPname(e.target.value)} /><button className="btn-primary" onClick={saveProfile}><Save size={14} /></button></div>
          {!profiles?.length && <div className="mt-2 flex flex-wrap gap-1">{[['Đọc ban đêm', { fontSize: 19, lineHeight: 1.85, brightness: 80, nightShift: true }, 'midnight'], ['Ngoài trời nắng', { fontSize: 22, lineHeight: 1.7, brightness: 105 }, 'ivory'], ['Đọc tập trung', { width: 32, fontSize: 21, lineHeight: 1.9 }, 'paper']].map(([n, r, t]) => (
            <button key={n} className="chip hover:border-ink/30" onClick={async () => { await api.post('/reading_profiles', { name: n, data: { reader: { ...reader, ...r }, themeId: t } }); reload(); }}>+ {n}</button>
          ))}</div>}
        </section>
      </div>
    </SidePanel>
  );
}
