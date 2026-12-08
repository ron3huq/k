import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { UploadCloud, FileText, ClipboardPaste, Sparkles, ShieldCheck } from 'lucide-react';
import { Modal, Toggle, Segmented } from './ui.jsx';
import { api } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';

const LANGS = [
  { v: 'auto', l: 'Tự nhận diện' }, { v: 'en', l: 'Tiếng Anh' }, { v: 'zh', l: 'Tiếng Trung' }, { v: 'ja', l: 'Tiếng Nhật' }, { v: 'ko', l: 'Tiếng Hàn' }, { v: 'other', l: 'Ngôn ngữ khác' },
];

export default function ImportDialog({ open, onClose }) {
  const nav = useNavigate();
  const { toast } = useApp();
  const [mode, setMode] = useState('file');
  const [files, setFiles] = useState([]);
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [preset, setPreset] = useState('western');
  const [presets, setPresets] = useState({ builtin: [], custom: [] });
  const [lang, setLang] = useState('auto');
  const [targets, setTargets] = useState({ vi: true, en: false });
  const [strict, setStrict] = useState(false);
  const [custom, setCustom] = useState('');
  const [auto, setAuto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef();

  useEffect(() => { if (open) api.get('/presets').then(setPresets).catch(() => {}); }, [open]);

  const pick = (list) => setFiles([...list].filter((f) => /\.(pdf|epub|docx|txt|md|markdown)$/i.test(f.name)));
  const submit = async () => {
    setBusy(true);
    try {
      const tg = Object.entries(targets).filter(([, v]) => v).map(([k]) => k);
      if (!tg.length) throw new Error('Chọn ít nhất một ngôn ngữ đích');
      const customPreset = presets.custom.find((c) => `custom-${c.id}` === preset);
      const common = (fd) => {
        fd.append('preset', customPreset ? customPreset.base : preset);
        fd.append('targets', JSON.stringify(tg)); fd.append('sourceLang', lang); fd.append('strict', String(strict));
        fd.append('customPrompt', [customPreset?.instruction, custom].filter(Boolean).join('\n')); fd.append('autoTranslate', String(auto));
        if (author) fd.append('author', author);
      };
      let lastId = null;
      if (mode === 'file') {
        if (!files.length) throw new Error('Chưa chọn file');
        for (const f of files) {
          const fd = new FormData(); fd.append('file', f); common(fd);
          if (title && files.length === 1) fd.append('title', title);
          lastId = (await api.post('/books/import', fd)).id;
        }
      } else {
        if (!text.trim()) throw new Error('Chưa có nội dung');
        const fd = new FormData(); fd.append('text', text); fd.append('title', title); common(fd);
        lastId = (await api.post('/books/import', fd)).id;
      }
      toast(files.length > 1 ? `Đã thêm ${files.length} tác phẩm vào thư viện` : 'Đã thêm vào thư viện — đang trích xuất…', 'success');
      onClose(); setFiles([]); setText(''); setTitle('');
      if (lastId && files.length <= 1) nav(`/book/${lastId}`);
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Thêm tác phẩm" subtitle="PDF, EPUB, DOCX, TXT — hoặc dán văn bản. Ảnh minh hoạ được giữ đúng vị trí." width="max-w-3xl">
      <div className="grid gap-7 p-7 md:grid-cols-[1.15fr_1fr]">
        <div>
          <Segmented className="mb-4" value={mode} onChange={setMode} options={[{ value: 'file', label: 'Từ file' }, { value: 'paste', label: 'Dán văn bản' }]} />
          {mode === 'file' ? (
            <motion.div
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files); }}
              onClick={() => input.current.click()}
              animate={{ scale: drag ? 1.02 : 1 }}
              className={`flex h-64 cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-6 text-center transition ${drag ? 'border-accent bg-accent/5' : 'border-line hover:border-accent/50 hover:bg-ink/[.02]'}`}
            >
              <input ref={input} type="file" multiple hidden accept=".pdf,.epub,.docx,.txt,.md" onChange={(e) => pick(e.target.files)} />
              {files.length ? (
                <div className="w-full space-y-2 text-left">
                  {files.map((f) => (
                    <div key={f.name} className="flex items-center gap-3 rounded-xl bg-bg px-3 py-2 text-sm">
                      <FileText size={18} className="text-accent" /><span className="flex-1 truncate">{f.name}</span><span className="text-xs text-muted">{(f.size / 1048576).toFixed(1)} MB</span>
                    </div>
                  ))}
                  <p className="pt-1 text-center text-xs text-muted">Bấm để chọn lại</p>
                </div>
              ) : (
                <>
                  <div className="mb-4 rounded-2xl bg-accent/10 p-4 text-accent"><UploadCloud size={30} /></div>
                  <p className="font-medium">Kéo thả file vào đây</p>
                  <p className="mt-1 text-sm text-muted">hoặc bấm để chọn — không giới hạn dung lượng, số trang</p>
                </>
              )}
            </motion.div>
          ) : (
            <div className="relative">
              <ClipboardPaste size={16} className="absolute right-3 top-3 text-muted" />
              <textarea className="input h-64 resize-none font-body leading-relaxed" placeholder="Dán chương truyện vào đây… (dòng 'Chapter 1', '第一章', 'Chương 1' sẽ được nhận diện là tiêu đề chương)" value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div><label className="label">Tên tác phẩm</label><input className="input" placeholder="Tự lấy từ file" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div><label className="label">Tác giả</label><input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} /></div>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <label className="label">Phong cách dịch</label>
            <select className="input" value={preset} onChange={(e) => setPreset(e.target.value)}>
              {presets.builtin.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              {presets.custom.length > 0 && <optgroup label="Preset của bạn">{presets.custom.map((p) => <option key={p.id} value={`custom-${p.id}`}>{p.name}</option>)}</optgroup>}
            </select>
          </div>
          <div>
            <label className="label">Ngôn ngữ gốc</label>
            <select className="input" value={lang} onChange={(e) => setLang(e.target.value)}>{LANGS.map((l) => <option key={l.v} value={l.v}>{l.l}</option>)}</select>
          </div>
          <div>
            <label className="label">Dịch sang</label>
            <div className="flex gap-2">
              {[['vi', 'Tiếng Việt'], ['en', 'Tiếng Anh (song song)']].map(([k, l]) => (
                <button key={k} onClick={() => setTargets((t) => ({ ...t, [k]: !t[k] }))} className={`flex-1 rounded-xl border px-3 py-2 text-sm transition ${targets[k] ? 'border-accent bg-accent/10 text-ink' : 'border-line text-muted'}`}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="label">Chỉ dẫn riêng (tuỳ chọn)</label>
            <textarea className="input h-20 resize-none" placeholder="VD: nhân vật chính luôn xưng 'ta', giọng văn u tối, nhiều ẩn dụ…" value={custom} onChange={(e) => setCustom(e.target.value)} />
            <p className="mt-1 text-[11px] text-muted">Được nối thêm vào nguyên tắc dịch cốt lõi — không thay thế.</p>
          </div>
          <div className="rounded-2xl border border-line/70 px-4 py-1">
            <Toggle checked={strict} onChange={setStrict} label={<span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-accent" />Kiểm tra nghiêm ngặt</span>} hint="Thêm một lượt kiểm định độc lập gốc ↔ dịch. Tốn thêm API, chính xác tối đa." />
            <Toggle checked={auto} onChange={setAuto} label="Dịch ngay sau khi nhập" />
          </div>
          <button className="btn-accent w-full py-3" disabled={busy} onClick={submit}><Sparkles size={16} />{busy ? 'Đang tải lên…' : 'Thêm vào thư viện'}</button>
        </div>
      </div>
    </Modal>
  );
}
