import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, Loader2, Upload, Check } from 'lucide-react';
import { useApp } from '../lib/store.jsx';
import { api } from '../lib/api.js';
import BackgroundPicker from './BackgroundPicker.jsx';
import KeyManager from './KeyManager.jsx';

const GEMINI = { id: 'gemini', name: 'Gemini', keyUrl: 'https://aistudio.google.com/apikey', free: true };

/** First-run welcome: 3 quick steps, every one skippable. */
export default function Onboarding({ onImport }) {
  const { ui, setUi, reloadSettings, settings } = useApp();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const geminiKeys = settings?.providers?.find((p) => p.id === 'gemini')?.keys || [];
  if (ui.onboarded || /[?&]noonboard/.test(window.location.search)) return null;
  const done = () => setUi((u) => ({ ...u, onboarded: true }));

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
      <h2 className="mt-1 font-display text-3xl font-bold md:text-4xl">Kết nối AI dịch — miễn phí</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">App dịch bằng Google Gemini, miễn phí. Key chỉ lưu trên máy bạn.</p>
      <ol className="mt-4 space-y-2 text-sm">
        {[
          <>Bấm <b>Lấy key miễn phí</b> bên dưới, đăng nhập Google.</>,
          <>Bấm <b>Create API key</b> rồi bấm sao chép (key dạng <span className="font-mono">AIzaSy…</span>).</>,
          <>Dán vào ô dưới rồi bấm <b>Kiểm tra &amp; thêm key</b>.</>,
        ].map((t, i) => <li key={i} className="flex gap-3"><span className="grad-bg flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">{i + 1}</span><span className="pt-0.5">{t}</span></li>)}
      </ol>
      <div className="mt-4 rounded-2xl border border-line bg-solid/50 p-4"><KeyManager provider={GEMINI} keys={geminiKeys} onChange={reloadSettings} compact /></div>
      <p className="mt-3 text-xs leading-relaxed text-muted">Mẹo: mỗi key có lượt miễn phí riêng mỗi ngày. Thêm nhiều key (tạo ở các tài khoản Google khác nhau) thì dịch nhanh hơn — app tự xoay vòng, key nào hết lượt sẽ nghỉ và tự dùng lại khi có lượt mới.</p>
      <div className="mt-5 flex items-center justify-between gap-2">
        <button className="btn-ghost" onClick={() => setStep(2)}>Để sau</button>
        <button className="btn-primary px-6 py-3" data-testid="onboarding-next" onClick={() => setStep(2)}>{geminiKeys.length ? <><Check size={16} />Tiếp tục</> : <>Bỏ qua<ArrowRight size={16} /></>}</button>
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
