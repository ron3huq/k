import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, KeyRound, Loader2, Upload, ExternalLink, Check } from 'lucide-react';
import { useApp } from '../lib/store.jsx';
import { api } from '../lib/api.js';
import BackgroundPicker from './BackgroundPicker.jsx';

const PROVIDERS = [
  { id: 'gemini', name: 'Google Gemini', hint: 'Có gói miễn phí — dễ nhất để bắt đầu', link: 'https://aistudio.google.com/apikey', model: 'gemini-2.5-flash', ph: 'AIza…' },
  { id: 'anthropic', name: 'Claude', hint: 'Văn chương mượt nhất', link: 'https://console.anthropic.com/settings/keys', ph: 'sk-ant-…' },
  { id: 'openai', name: 'OpenAI', hint: 'GPT', link: 'https://platform.openai.com/api-keys', ph: 'sk-…' },
];

/** First-run welcome: 3 quick steps, every one skippable. */
export default function Onboarding({ onImport }) {
  const { ui, setUi, reloadSettings, toast } = useApp();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [prov, setProv] = useState(PROVIDERS[0]);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [keyOk, setKeyOk] = useState(false);
  if (ui.onboarded || /[?&]noonboard/.test(window.location.search)) return null;
  const done = () => setUi((u) => ({ ...u, onboarded: true }));

  const saveKey = async () => {
    setBusy(true);
    try {
      const t = await api.post(`/providers/${prov.id}/test`, { apiKey: key.trim(), model: prov.model });
      if (!t.ok) { toast(t.error || 'Key chưa đúng', 'error'); return; }
      await api.put('/settings', { providers: { [prov.id]: { apiKey: key.trim(), ...(prov.model ? { model: prov.model } : {}) } }, defaultProvider: prov.id });
      await reloadSettings(); setKeyOk(true); toast('Đã kết nối AI — sẵn sàng dịch!', 'success');
      setTimeout(() => setStep(2), 600);
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const sample = async () => { setBusy(true); try { const { id } = await api.post('/books/sample'); done(); nav(`/read/${id}`); } finally { setBusy(false); } };

  const steps = [
    <div key="0">
      <div className="eyebrow">Bước 1 / 3</div>
      <h2 className="mt-1 font-display text-3xl font-bold md:text-4xl">Chọn khung cảnh cho thư viện của bạn</h2>
      <p className="mt-2 text-sm text-muted">Phông nền sống động này đi theo bạn khắp app — màu sắc giao diện cũng đổi theo. Đổi lại bất cứ lúc nào trong Cài đặt.</p>
      <div className="mt-5 max-h-[48vh] overflow-auto pr-1"><BackgroundPicker compact /></div>
      <div className="mt-5 flex justify-end"><button className="btn-primary px-6 py-3" onClick={() => setStep(1)}>Tiếp tục<ArrowRight size={16} /></button></div>
    </div>,
    <div key="1">
      <div className="eyebrow">Bước 2 / 3</div>
      <h2 className="mt-1 font-display text-3xl font-bold md:text-4xl">Kết nối “bộ não” dịch thuật</h2>
      <p className="mt-2 text-sm text-muted">App dùng AI để dịch văn chương. Dán một API key là xong — key chỉ nằm trên máy bạn. Chưa có? Bấm “Lấy key” (Gemini có gói miễn phí, mất khoảng 1 phút).</p>
      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        {PROVIDERS.map((p) => (
          <button key={p.id} onClick={() => setProv(p)} className={`rounded-2xl border p-3 text-left transition ${prov.id === p.id ? 'border-accent bg-accent/10 ring-2 ring-accent/40' : 'border-line bg-surface hover:border-accent/50'}`}>
            <div className="text-sm font-bold">{p.name}</div><div className="text-xs text-muted">{p.hint}</div>
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input className="input flex-1 font-mono" type="password" autoComplete="off" placeholder={`Dán API key ${prov.name} (${prov.ph})`} value={key} onChange={(e) => setKey(e.target.value)} />
        <a className="btn-outline shrink-0" href={prov.link} target="_blank" rel="noreferrer"><ExternalLink size={14} />Lấy key</a>
      </div>
      <div className="mt-5 flex items-center justify-between gap-2">
        <button className="btn-ghost" onClick={() => setStep(2)}>Để sau</button>
        <button className="btn-primary px-6 py-3" disabled={!key.trim() || busy} onClick={saveKey}>{busy ? <Loader2 size={16} className="animate-spin" /> : keyOk ? <Check size={16} /> : <KeyRound size={16} />}Kết nối</button>
      </div>
    </div>,
    <div key="2">
      <div className="eyebrow">Bước 3 / 3</div>
      <h2 className="mt-1 font-display text-3xl font-bold md:text-4xl">Bắt đầu thôi!</h2>
      <p className="mt-2 text-sm text-muted">Thả một file PDF, EPUB, DOCX hay TXT vào — app tự tách chương, giữ nguyên ảnh minh họa và dịch dần trong nền. Hoặc đọc thử một truyện ngắn đã dịch sẵn.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button onClick={() => { done(); onImport(); }} className="group rounded-3xl p-5 text-left text-white shadow-glow transition hover:-translate-y-1 grad-bg">
          <Upload size={26} /><div className="mt-6 text-lg font-bold">Thêm truyện của tôi</div><div className="text-sm text-white/85">PDF · EPUB · DOCX · TXT · dán chữ</div>
        </button>
        <button onClick={sample} disabled={busy} className="group rounded-3xl border border-line bg-surface p-5 text-left transition hover:-translate-y-1 hover:border-accent/50">
          {busy ? <Loader2 size={26} className="animate-spin text-accent" /> : <BookOpen size={26} className="text-accent" />}<div className="mt-6 text-lg font-bold">Đọc thử truyện mẫu</div><div className="text-sm text-muted">“Người giữ đèn ở vịnh Liễu”</div>
        </button>
      </div>
      <div className="mt-5 text-center"><button className="btn-ghost text-muted" onClick={done}>Vào thư viện</button></div>
    </div>,
  ];
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/25 p-0 backdrop-blur-sm sm:items-center sm:p-6" data-testid="onboarding">
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 28 }}
        className="relative max-h-[94vh] w-full max-w-3xl overflow-auto rounded-t-4xl border border-line bg-solid/85 p-6 shadow-soft backdrop-blur-2xl sm:rounded-4xl md:p-9">
        <div className="mb-5 flex items-center gap-2">
          <img src="icons/logo.svg" alt="" className="h-6 w-6" /><span className="text-sm font-bold">TuhuLib</span>
          <div className="ml-auto flex gap-1.5">{[0, 1, 2].map((i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-8 grad-bg' : 'w-3 bg-ink/20'}`} />)}</div>
          <button className="ml-3 text-xs font-semibold text-muted hover:text-ink" onClick={done}>Bỏ qua</button>
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>{steps[step]}</motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
