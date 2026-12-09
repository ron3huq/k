import { useEffect, useRef, useState } from 'react';
import { Upload, Trash2, Check, Clock, Sparkles, Film } from 'lucide-react';
import { useApp } from '../lib/store.jsx';
import { api, useFileUrl } from '../lib/api.js';
import { extractAccent } from '../lib/theme.js';
import { SCENES, sceneById, autoScene } from '../scenes/index.js';
import { SceneCanvas } from './Backdrop.jsx';
import { Slider, Toggle } from './ui.jsx';

/** A live mini preview of a scene: still until hovered, then animated. */
function SceneTile({ scene, active, onPick, label, badge, id }) {
  const [hover, setHover] = useState(false);
  return (
    <button onClick={onPick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} data-scene={id || scene.id}
      className={`group relative aspect-[4/3] overflow-hidden rounded-2xl text-left transition duration-300 hover:-translate-y-1 hover:shadow-soft ${active ? 'ring-4 ring-accent ring-offset-2 ring-offset-transparent' : 'ring-1 ring-line'}`}>
      <SceneCanvas scene={scene} animate={hover} fps={24} />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2.5 pt-8">
        <div className="text-[13px] font-semibold leading-tight text-white">{label || scene.name}</div>
        <div className="text-[10px] text-white/75">{badge || scene.group}</div>
      </div>
      {active && <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-accent shadow"><Check size={14} strokeWidth={3} /></span>}
    </button>
  );
}

function CustomTile({ bg, active, onPick, onDelete }) {
  const url = useFileUrl(`/files/${bg.path}`);
  const video = bg.kind === 'video';
  return (
    <div className={`group relative aspect-[4/3] overflow-hidden rounded-2xl transition hover:-translate-y-1 ${active ? 'ring-4 ring-accent' : 'ring-1 ring-line'}`}>
      <button className="absolute inset-0" onClick={() => onPick(url)}>
        {url && (video ? <video src={url} muted loop autoPlay playsInline className="h-full w-full object-cover" /> : <img src={url} alt="" className="h-full w-full object-cover" />)}
      </button>
      {video && <Film size={14} className="absolute left-2 top-2 text-white drop-shadow" />}
      {active && <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-accent shadow"><Check size={14} strokeWidth={3} /></span>}
      <button onClick={onDelete} className="absolute bottom-2 right-2 hidden rounded-full bg-black/55 p-1.5 text-white group-hover:block" aria-label="Xoá"><Trash2 size={12} /></button>
    </div>
  );
}

export default function BackgroundPicker({ compact = false }) {
  const { ui, setUi, toast } = useApp();
  const [mine, setMine] = useState([]);
  const fileRef = useRef();
  const reload = () => api.get('/backgrounds').then((l) => setMine(l.map((b) => ({ ...b, kind: String(b.type).includes('video') ? 'video' : 'image' })))).catch(() => {});
  useEffect(() => { reload(); }, []);
  const set = (p) => setUi((u) => ({ ...u, ...p }));
  const pickCustom = async (bg, url) => {
    let look = { accent: '#7b4dff', accent2: '#ff4f9a', dark: true };
    if (bg.kind === 'image' && url) { try { look = await extractAccent(url); } catch { /* keep default */ } }
    set({ scene: 'custom', custom: { path: bg.path, kind: bg.kind, ...look } });
  };
  const upload = async (file) => {
    if (file.size > 60 * 1024 * 1024) return toast('Tệp lớn quá (tối đa 60 MB)', 'error');
    const r = await api.upload('/backgrounds', file);
    const kind = file.type.startsWith('video') ? 'video' : 'image';
    await reload();
    await pickCustom({ path: r.path, kind }, URL.createObjectURL(file));
    toast('Đã đặt làm phông nền', 'success');
  };
  const groups = [...new Set(SCENES.map((s) => s.group))];
  const autoNow = sceneById(autoScene());
  return (
    <div className="space-y-6">
      <div className={`grid gap-3 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'}`}>
        <SceneTile id="auto" scene={autoNow} active={ui.scene === 'auto'} onPick={() => set({ scene: 'auto' })} label="Tự đổi theo giờ" badge={<span className="inline-flex items-center gap-1"><Clock size={10} />Bây giờ: {autoNow.name}</span>} />
        <button onClick={() => fileRef.current.click()} className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-accent/50 bg-surface text-sm font-semibold text-accent transition hover:-translate-y-1 hover:bg-accent/10">
          <Upload size={22} />Ảnh / video của bạn<span className="text-[11px] font-normal text-muted">JPG, PNG, WEBP, GIF, MP4</span>
        </button>
        <input ref={fileRef} type="file" accept="image/*,video/mp4,video/webm" hidden onChange={(e) => { if (e.target.files[0]) upload(e.target.files[0]).catch((er) => toast(er.message, 'error')); e.target.value = ''; }} />
        {mine.map((b) => <CustomTile key={b.id} bg={b} active={ui.scene === 'custom' && ui.custom?.path === b.path} onPick={(url) => pickCustom(b, url)} onDelete={async () => { await api.del(`/backgrounds/${b.id}`); if (ui.custom?.path === b.path) set({ scene: 'auto', custom: null }); reload(); }} />)}
      </div>
      {groups.map((g) => (
        <div key={g}>
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-muted"><Sparkles size={12} className="text-accent" />{g}</div>
          <div className={`grid gap-3 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'}`}>
            {SCENES.filter((s) => s.group === g).map((s) => <SceneTile key={s.id} scene={s} active={ui.scene === s.id} onPick={() => set({ scene: s.id })} />)}
          </div>
        </div>
      ))}
      {!compact && (
        <div className="grid gap-x-8 gap-y-1 rounded-3xl border border-line bg-surface p-5 md:grid-cols-2">
          <Slider label="Làm mờ phông" value={ui.blur || 0} min={0} max={24} onChange={(v) => set({ blur: v })} format={(v) => `${v}px`} />
          <Slider label="Làm tối phông" value={Math.round((ui.dim || 0) * 100)} min={0} max={70} onChange={(v) => set({ dim: v / 100 })} format={(v) => `${v}%`} />
          <Slider label="Độ rực màu" value={Math.round((ui.sat ?? 1) * 100)} min={30} max={180} onChange={(v) => set({ sat: v / 100 })} format={(v) => `${v}%`} />
          <Slider label="Độ đục của khung kính" value={Math.round((ui.glass ?? 0.72) * 100)} min={25} max={100} onChange={(v) => set({ glass: v / 100 })} format={(v) => `${v}%`} />
          <div className="md:col-span-2"><Toggle checked={ui.motion !== false} onChange={(v) => set({ motion: v })} label="Phông nền chuyển động" hint="Tắt để tiết kiệm pin — phông vẫn hiện nhưng đứng yên." /></div>
        </div>
      )}
    </div>
  );
}
