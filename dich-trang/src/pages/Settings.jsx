import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Image as ImageIcon, KeyRound, Cpu, Workflow, Palette, Scroll, Database, Users, Check, Loader2, Trash2, Download, Upload, Plus, Save, PlugZap, Eye, EyeOff } from 'lucide-react';
import { api, download } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { useFetch } from '../lib/hooks.js';
import { BUILTIN_THEMES } from '../lib/theme.js';
import BackgroundPicker from '../components/BackgroundPicker.jsx';
import KeyManager from '../components/KeyManager.jsx';
import { MOODS } from '../lib/fonts.js';
import { Toggle, Modal, PRESET_NAMES } from '../components/ui.jsx';

const SECTIONS = [
  ['look', 'Phông nền', ImageIcon], ['theme', 'Giấy & chữ khi đọc', Palette], ['ai', 'AI dịch & key', KeyRound], ['pipeline', 'Quy trình dịch', Workflow],
  ['presets', 'Phong cách dịch', Scroll], ['data', 'Dữ liệu & sao lưu', Database], ['profiles', 'Tủ sách (nhiều người dùng)', Users],
];

export default function Settings() {
  const [sec, setSec] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('s') || 'look');
  return (
    <div className="mx-auto flex max-w-6xl gap-8 px-4 pb-32 pt-6 md:px-8 md:py-10">
      <nav className="card sticky top-8 hidden h-fit w-60 shrink-0 space-y-1 p-3 md:block">
        <div className="px-3 pb-3 pt-2"><div className="eyebrow mb-1">Tuỳ chỉnh</div><h1 className="font-display text-3xl font-bold">Cài đặt</h1></div>
        {SECTIONS.map(([k, l, I]) => <button key={k} onClick={() => setSec(k)} className={`flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left text-sm font-medium transition ${sec === k ? 'grad-bg text-white shadow-glow' : 'text-ink/75 hover:bg-ink/10'}`}><I size={16} />{l}</button>)}
      </nav>
      <motion.div key={sec} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="min-w-0 flex-1">
        <h1 className="mb-3 font-display text-3xl font-bold text-shadow md:hidden">Cài đặt</h1>
        <div className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 md:hidden">{SECTIONS.map(([k, l, I]) => <button key={k} onClick={() => setSec(k)} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold ${sec === k ? 'grad-bg text-white' : 'glass'}`}><I size={13} />{l}</button>)}</div>
        {sec === 'look' && <Section title="Phông nền" text="Chọn một khung cảnh vẽ tay (chuyển động nhẹ), để app tự đổi theo giờ trong ngày, hoặc dùng ảnh / video của chính bạn. Màu sắc toàn app sẽ đổi theo phông."><BackgroundPicker /></Section>}
        {sec === 'ai' && <AiSection />}
        {sec === 'pipeline' && <PipelineSection />}
        {sec === 'theme' && <ThemeStudio />}
        {sec === 'presets' && <PresetSection />}
        {sec === 'data' && <DataSection />}
        {sec === 'profiles' && <ProfileSection />}
      </motion.div>
    </div>
  );
}

const Section = ({ title, text, children }) => <section className="card mb-6 p-5 md:p-7"><h2 className="font-display text-2xl font-bold">{title}</h2>{text && <p className="mt-1 text-sm text-muted">{text}</p>}<div className="mt-5">{children}</div></section>;

function ProviderCard({ p, onSaved }) {
  const { toast } = useApp();
  const [f, setF] = useState({ apiKey: '', baseUrl: p.baseUrl || '', model: p.model || '', effort: p.effort || 'high' });
  const [show, setShow] = useState(false);
  const [test, setTest] = useState(null);
  const save = async () => {
    const cfg = { baseUrl: f.baseUrl, model: f.model, effort: f.effort };
    if (f.apiKey) cfg.apiKey = f.apiKey.trim();
    await api.put('/settings', { providers: { [p.id]: cfg } });
    setF({ ...f, apiKey: '' }); toast(`Đã lưu cấu hình ${p.name}`, 'success'); onSaved();
  };
  const runTest = async () => {
    setTest({ loading: true });
    const r = await api.post(`/providers/${p.id}/test`, { apiKey: f.apiKey.trim(), baseUrl: f.baseUrl, model: f.model });
    setTest(r);
  };
  return (
    <div className="rounded-2xl border border-line p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2"><span className="font-medium">{p.name}</span>{p.configured ? <span className="chip border-emerald-500/30 text-emerald-600"><Check size={11} />Sẵn sàng</span> : <span className="chip text-muted">Chưa có key</span>}</div>
        {p.keyPreview && <span className="font-mono text-xs text-muted">{p.keyPreview}</span>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {p.needsKey !== false && <div className="md:col-span-2"><label className="label">API key {p.keyPreview && '(để trống = giữ key hiện tại)'}</label>
          <div className="relative"><input type={show ? 'text' : 'password'} className="input pr-10 font-mono" autoComplete="off" value={f.apiKey} onChange={(e) => setF({ ...f, apiKey: e.target.value })} placeholder={p.id === 'anthropic' ? 'sk-ant-…' : 'sk-…'} /><button className="absolute right-2 top-1/2 -translate-y-1/2 text-muted" onClick={() => setShow(!show)}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button></div></div>}
        {(p.configurableBaseUrl || p.id === 'ollama' || p.id === 'openai_compatible') && <div className="md:col-span-2"><label className="label">Địa chỉ máy chủ (Base URL)</label><input className="input font-mono text-sm" value={f.baseUrl} onChange={(e) => setF({ ...f, baseUrl: e.target.value })} placeholder={p.id === 'ollama' ? 'http://127.0.0.1:11434' : 'https://…/v1'} /></div>}
        <div><label className="label">Mô hình</label><input className="input" list={`models-${p.id}`} value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} placeholder={p.defaultModel} /><datalist id={`models-${p.id}`}>{(p.models || []).map((m) => <option key={m} value={m} />)}</datalist></div>
        {p.id === 'anthropic' && <div><label className="label">Mức suy nghĩ (effort)</label><select className="input" value={f.effort} onChange={(e) => setF({ ...f, effort: e.target.value })}>{['low', 'medium', 'high', 'xhigh', 'max'].map((x) => <option key={x}>{x}</option>)}</select></div>}
      </div>
      <div className="mt-4 flex items-center gap-2">
        <button className="btn-primary" onClick={save}><Save size={14} />Lưu</button>
        <button className="btn-outline" onClick={runTest}>{test?.loading ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />}Kiểm tra kết nối</button>
        {test && !test.loading && <span className={`text-sm ${test.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{test.ok ? 'Kết nối tốt' : test.error}</span>}
      </div>
    </div>
  );
}

function AiSection() {
  const { settings, reloadSettings, toast } = useApp();
  const [routing, setRouting] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => { if (settings) setRouting({ defaultProvider: settings.defaultProvider, ...settings.routing }); }, [settings]);
  if (!settings || !routing) return <Loader2 className="animate-spin text-muted" />;
  const P = Object.fromEntries(settings.providers.map((p) => [p.id, p]));
  const gemini = P.gemini;
  const freeOthers = settings.providers.filter((p) => p.free && p.id !== 'gemini');
  const paid = settings.providers.filter((p) => ['anthropic', 'openai'].includes(p.id));
  const custom = settings.providers.filter((p) => ['ollama', 'openai_compatible'].includes(p.id));
  const total = settings.providers.reduce((n, p) => n + (p.needsKey ? p.keyCount || 0 : 0), 0);
  const restingCount = Object.keys(settings.resting || {}).length;
  const roles = [['translate', 'Dịch (phân tích, dịch, tự rà soát)'], ['verify', 'Kiểm tra đối chiếu (Strict Mode)'], ['assist', 'Trợ lý biên tập & Xưởng viết']];
  const Row = ({ p }) => (
    <div className="rounded-2xl border border-line">
      <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
        <span className="min-w-0 flex-1"><span className="block font-semibold">{p.name}</span>{p.note && <span className="block text-xs text-muted">{p.note}</span>}</span>
        {p.keyCount > 0 ? <span className="chip shrink-0 border-emerald-500/30 text-emerald-600"><Check size={11} />{p.keyCount} key</span> : <span className="chip shrink-0">Chưa có key</span>}
      </button>
      {open === p.id && <div className="border-t border-line p-4"><KeyManager provider={p} keys={p.keys} onChange={reloadSettings} compact /></div>}
    </div>
  );
  return (
    <>
      <Section title="Dịch miễn phí, không giới hạn" text="Key chỉ lưu trên thiết bị này và gửi thẳng tới dịch vụ AI.">
        <div className="mb-5 grid gap-3 rounded-2xl bg-accent/[.07] p-4 text-sm leading-relaxed sm:grid-cols-3">
          <div><b className="block">1 · Thêm key</b><span className="text-muted">Mỗi key Gemini có lượt miễn phí riêng mỗi ngày.</span></div>
          <div><b className="block">2 · App tự xoay vòng</b><span className="text-muted">Key nào hết lượt thì nghỉ, key khác dịch tiếp ngay.</span></div>
          <div><b className="block">3 · Không bao giờ dừng hẳn</b><span className="text-muted">Hết sạch lượt thì app chờ rồi tự dịch tiếp — truyện dài mấy cũng xong.</span></div>
        </div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-xl font-bold">Google Gemini <span className="ml-1 align-middle text-xs font-semibold text-emerald-600">khuyên dùng</span></h3>
          <span className="text-xs text-muted">Đang có {total} key{restingCount ? ` · ${restingCount} key đang nghỉ chờ lượt mới` : ''}</span>
        </div>
        {gemini && <KeyManager provider={gemini} keys={gemini.keys} onChange={reloadSettings} />}
        <p className="mt-3 text-xs leading-relaxed text-muted">Muốn dịch nhanh hơn: tạo key ở nhiều tài khoản Google khác nhau (các key trong cùng một tài khoản dùng chung lượt). App tự chọn mẫu Gemini tốt nhất còn dùng được — Google đổi tên mẫu cũng không ảnh hưởng.</p>
      </Section>

      <Section title="AI miễn phí khác (không bắt buộc)" text="Thêm key ở đây để có thêm lượt dịch khi mọi key Gemini đang nghỉ. Mỗi dịch vụ chỉ cần đăng ký miễn phí.">
        <div className="space-y-2">{freeOthers.map((p) => <Row key={p.id} p={p} />)}</div>
        <div className="mt-4"><Toggle checked={settings.autoFallback !== false} onChange={async (v) => { await api.put('/settings', { autoFallback: v }); reloadSettings(); }} label="Tự chuyển sang AI khác khi AI đang dùng hết lượt" hint="Nên bật. Tắt đi thì chỉ dùng AI mặc định." /></div>
      </Section>

      <Section title="AI trả phí (không bắt buộc)" text="Chỉ dùng nếu bạn đã có tài khoản trả tiền. Không có cũng dịch bình thường.">
        <div className="space-y-2">{paid.map((p) => <Row key={p.id} p={p} />)}</div>
      </Section>

      <details className="card mb-6 p-5 md:p-7">
        <summary className="cursor-pointer font-display text-xl font-bold">Nâng cao</summary>
        <div className="mt-5 space-y-4">{custom.map((p) => <ProviderCard key={p.id} p={p} onSaved={reloadSettings} />)}</div>
        <div className="mt-6">
          <h3 className="mb-1 font-semibold">Phân công mô hình</h3>
          <p className="mb-4 text-sm text-muted">Mặc định dùng Gemini cho mọi việc. Chỉ đổi khi bạn biết mình cần gì.</p>
          <div className="mb-4"><label className="label">AI mặc định</label><select className="input max-w-sm" value={routing.defaultProvider} onChange={(e) => setRouting({ ...routing, defaultProvider: e.target.value })}>{settings.providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="space-y-3">
            {roles.map(([r, l]) => (
              <div key={r} className="grid items-end gap-3 md:grid-cols-[1fr_200px_200px]">
                <div className="text-sm">{l}</div>
                <select className="input" value={routing[r]?.provider || ''} onChange={(e) => setRouting({ ...routing, [r]: { ...routing[r], provider: e.target.value || undefined } })}><option value="">(mặc định)</option>{settings.providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <input className="input" placeholder="Mô hình (tự chọn)" value={routing[r]?.model || ''} onChange={(e) => setRouting({ ...routing, [r]: { ...routing[r], model: e.target.value || undefined } })} />
              </div>
            ))}
          </div>
          <button className="btn-primary mt-5" onClick={async () => { const { defaultProvider, ...rest } = routing; await api.put('/settings', { defaultProvider, routing: rest }); reloadSettings(); toast('Đã lưu phân công', 'success'); }}><Save size={14} />Lưu</button>
        </div>
      </details>
    </>
  );
}

function PipelineSection() {
  const { settings, reloadSettings, toast } = useApp();
  const [p, setP] = useState(null); const [q, setQ] = useState(null);
  const { data: queue } = useFetch('/queue');
  useEffect(() => { if (settings && queue) { setP({ analysis: true, review: true, strictAll: false, ...settings.pipeline }); setQ(queue.settings); } }, [settings, queue]);
  if (!p || !q) return <Loader2 className="animate-spin text-muted" />;
  const num = (k, l, hint, scale = 1) => <div><label className="label">{l}</label><input type="number" className="input" value={Math.round(q[k] / scale)} onChange={(e) => setQ({ ...q, [k]: Number(e.target.value) * scale })} /><div className="mt-1 text-xs text-muted">{hint}</div></div>;
  return (
    <>
      <Section title="Quy trình 3 bước" text="Chất lượng là ưu tiên số một: mặc định mỗi phần đều được phân tích ngữ cảnh, dịch, rồi tự rà soát.">
        <div className="space-y-4">
          <Toggle checked={p.analysis !== false} onChange={(v) => setP({ ...p, analysis: v })} label="Bước 1 — Phân tích ngữ cảnh" hint="Xác định người nói, quan hệ, xưng hô, thuật ngữ trước khi dịch." />
          <Toggle checked={p.review !== false} onChange={(v) => setP({ ...p, review: v })} label="Bước 3 — Tự rà soát" hint="Đối chiếu từng câu, sửa câu lủng củng, văn phong dịch máy." />
          <Toggle checked={!!p.strictAll} onChange={(v) => setP({ ...p, strictAll: v })} label="Strict Mode cho mọi tác phẩm" hint="Thêm một lượt AI đối chiếu câu-với-câu để đảm bảo không sót ý (chậm và tốn hơn). Có thể bật riêng cho từng cuốn." />
        </div>
      </Section>
      <Section title="Hàng đợi" text="Không có giới hạn cứng: lỗi mạng và giới hạn tốc độ được thử lại mãi mãi với thời gian chờ tăng dần.">
        <div className="grid gap-4 md:grid-cols-2">
          {num('concurrency', 'Số phần dịch song song', 'Mỗi cuốn vẫn dịch tuần tự để giữ mạch văn; song song áp dụng giữa các cuốn và giữa VI/EN.')}
          {num('chunkWords', 'Độ dài mỗi phần (từ)', 'Cắt theo đoạn văn, không bao giờ cắt ngang câu hay qua chương.')}
          {num('maxBackoffMs', 'Thời gian chờ tối đa giữa các lần thử (giây)', 'Mặc định 300 giây.', 1000)}
          {num('quotaPollMs', 'Kiểm tra lại khi hết hạn mức mỗi (giây)', 'Khi hết credit, ứng dụng tự dừng và tự chạy tiếp khi bạn nạp thêm.', 1000)}
        </div>
      </Section>
      <button className="btn-primary" onClick={async () => { await api.put('/settings', { pipeline: p, queue: q }); reloadSettings(); toast('Đã lưu', 'success'); }}><Save size={14} />Lưu thiết lập</button>
    </>
  );
}

const COLOR_KEYS = [['bg', 'Nền'], ['surface', 'Bề mặt'], ['ink', 'Chữ'], ['muted', 'Chữ phụ'], ['accent', 'Điểm nhấn'], ['line', 'Đường kẻ']];
function ThemeStudio() {
  const { themes, theme, ui, setUi, customThemes, setCustomThemes, reader, setReader, toast } = useApp();
  const [draft, setDraft] = useState(() => ({ name: 'Giấy của tôi', dark: theme.dark, colors: { ...(theme.glass ? BUILTIN_THEMES[1].colors : theme.colors) } }));
  const fileRef = useRef();
  const reloadCustom = async () => setCustomThemes((await api.get('/themes')).map((t) => ({ ...t.data, id: `custom-${t.id}`, dbId: t.id, name: t.name })));
  const saveTheme = async () => {
    const { id } = await api.post('/themes', { name: draft.name, data: { dark: draft.dark, colors: draft.colors } });
    await reloadCustom(); setUi({ ...ui, themeId: `custom-${id}` }); toast('Đã lưu chủ đề', 'success');
  };
  const exportTheme = () => { const blob = new Blob([JSON.stringify({ name: draft.name, dark: draft.dark, colors: draft.colors }, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${draft.name}.theme.json`; a.click(); };
  const importTheme = async (file) => { try { const j = JSON.parse(await file.text()); if (!j.colors?.bg) throw new Error(); setDraft({ name: j.name || 'Chủ đề nhập', dark: !!j.dark, colors: { ...draft.colors, ...j.colors } }); toast('Đã nạp chủ đề — bấm Lưu để giữ lại'); } catch { toast('Tệp chủ đề không hợp lệ', 'error'); } };
  return (
    <>
      <Section title="Giấy đọc sách" text="Trang sách bạn đọc nằm trên nền nào: kính mờ trong suốt để thấy phông động phía sau, hoặc một loại giấy đặc.">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {themes.map((t) => (
            <div key={t.id} className="group relative">
              <button onClick={() => { setUi({ ...ui, themeId: t.id }); setDraft({ name: t.name, dark: t.dark, colors: { ...t.colors } }); }} className={`w-full overflow-hidden rounded-2xl border-2 text-left transition ${ui.themeId === t.id ? 'border-accent' : 'border-transparent'}`} style={{ background: t.glass ? 'linear-gradient(135deg, rgb(var(--accent) / .35), rgb(var(--accent2) / .35))' : t.colors.bg }}>
                <div className="p-3" style={{ color: t.glass ? undefined : t.colors.ink }}><div className="font-display text-lg">Aa</div><div className="mt-2 h-1.5 w-3/4 rounded" style={{ background: t.colors.muted, opacity: 0.5 }} /><div className="mt-1 h-1.5 w-1/2 rounded" style={{ background: t.colors.accent }} /></div>
                <div className="px-3 pb-2 text-xs font-medium" style={{ color: t.glass ? undefined : t.colors.muted }}>{t.name}</div>
              </button>
              {t.dbId && <button className="absolute right-1.5 top-1.5 hidden rounded-full bg-black/40 p-1 text-white group-hover:block" onClick={async () => { await api.del(`/themes/${t.dbId}`); reloadCustom(); }}><Trash2 size={12} /></button>}
            </div>
          ))}
        </div>
      </Section>
      <Section title="Tự pha màu giấy" text="Chỉnh màu và xem trước ở khung bên cạnh.">
        <div className="grid gap-6 md:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              {COLOR_KEYS.map(([k, l]) => <label key={k} className="flex items-center gap-3 rounded-xl border border-line p-2"><input type="color" value={draft.colors[k]} onChange={(e) => setDraft({ ...draft, colors: { ...draft.colors, [k]: e.target.value } })} className="h-9 w-9 cursor-pointer rounded-lg border-0 bg-transparent" /><span className="text-sm">{l}</span><span className="ml-auto font-mono text-xs text-muted">{draft.colors[k]}</span></label>)}
            </div>
            <Toggle checked={draft.dark} onChange={(v) => setDraft({ ...draft, dark: v })} label="Giấy tối" />
            <div className="flex flex-wrap gap-2 pt-2">
              <button className="btn-primary" onClick={saveTheme}><Save size={14} />Lưu màu giấy</button>
              <button className="btn-outline" onClick={exportTheme}><Download size={14} />Xuất tệp</button>
              <button className="btn-outline" onClick={() => fileRef.current.click()}><Upload size={14} />Nhập tệp</button>
              <input ref={fileRef} type="file" accept=".json" hidden onChange={(e) => { if (e.target.files[0]) importTheme(e.target.files[0]); e.target.value = ''; }} />
            </div>
          </div>
          <div className="rounded-2xl border border-line p-6 shadow-book" style={{ background: draft.colors.surface, color: draft.colors.ink }}>
            <div className="text-[10px] uppercase tracking-[.2em]" style={{ color: draft.colors.accent }}>Chương một</div>
            <div className="mt-2 font-display text-2xl">Xem trước</div>
            <p className="mt-3 font-body text-[15px] leading-relaxed">Gió đầu đông lùa qua khe cửa, mang theo mùi khói bếp và tiếng chuông chùa xa xăm.</p>
            <p className="mt-2 font-body text-sm" style={{ color: draft.colors.muted }}>— chữ phụ, chú thích</p>
            <div className="mt-4 h-px" style={{ background: draft.colors.line }} />
            <button className="mt-4 rounded-full px-4 py-1.5 text-sm text-white" style={{ background: draft.colors.accent }}>Đọc tiếp</button>
          </div>
        </div>
      </Section>
      <Section title="Tâm trạng chữ" text="Mỗi tâm trạng là một cặp phông tiêu đề + nội dung được phối sẵn, kèm bảng màu gợi ý.">
        <div className="grid gap-3 md:grid-cols-2">
          {MOODS.map((m) => (
            <button key={m.id} onClick={() => { setReader({ mood: m.id, displayFont: m.display, bodyFont: m.body }); setUi({ ...ui, themeId: m.theme }); const t = BUILTIN_THEMES.find((x) => x.id === m.theme); if (t) setDraft({ name: t.name, dark: t.dark, colors: { ...t.colors } }); }}
              className={`rounded-2xl border p-4 text-left transition hover:border-ink/25 ${reader.mood === m.id ? 'border-accent bg-accent/5' : 'border-line'}`}>
              <div className="text-xl" style={{ fontFamily: m.display }}>{m.name}</div>
              <div className="mt-1 text-sm text-muted" style={{ fontFamily: m.body }}>{m.blurb}</div>
              <div className="mt-2 text-[11px] text-muted">{m.display} · {m.body}</div>
            </button>
          ))}
        </div>
      </Section>
      {customThemes.length === 0 && null}
    </>
  );
}

function PresetSection() {
  const { data, reload } = useFetch('/presets');
  const [f, setF] = useState(null);
  return (
    <Section title="Phong cách dịch" text="Các preset được nối thêm vào prompt lõi (không thay thế). Preset riêng của bạn dựa trên một preset có sẵn và thêm chỉ dẫn của bạn.">
      <div className="mb-4 grid gap-2 md:grid-cols-3">{(data?.builtin || []).map((p) => <div key={p.id} className="rounded-xl border border-line p-3"><div className="text-sm font-medium">{PRESET_NAMES[p.id] || p.name}</div><div className="text-xs text-muted">prompts/preset-{p.id}.md</div></div>)}</div>
      <h3 className="mb-2 mt-6 text-sm font-medium">Preset của bạn</h3>
      <div className="space-y-2">
        {(data?.custom || []).map((c) => <div key={c.id} className="flex items-start gap-3 rounded-xl border border-line p-3"><div className="flex-1"><div className="text-sm font-medium">{c.name} <span className="text-xs font-normal text-muted">dựa trên {PRESET_NAMES[c.base] || c.base}</span></div><div className="mt-1 line-clamp-2 text-xs text-muted">{c.instruction}</div></div><button className="icon-btn" onClick={async () => { await api.del(`/presets/${c.id}`); reload(); }}><Trash2 size={14} /></button></div>)}
        {!data?.custom?.length && <div className="text-sm text-muted">Chưa có preset riêng.</div>}
      </div>
      <button className="btn-outline mt-4" onClick={() => setF({ name: '', base: 'western', instruction: '' })}><Plus size={14} />Tạo preset</button>
      <Modal open={!!f} onClose={() => setF(null)} title="Preset mới" width="max-w-lg">
        {f && <div className="space-y-3 p-6">
          <input className="input" placeholder="Tên preset, vd: “Kiếm hiệp cổ phong”" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <select className="input" value={f.base} onChange={(e) => setF({ ...f, base: e.target.value })}>{(data?.builtin || []).map((p) => <option key={p.id} value={p.id}>Dựa trên: {PRESET_NAMES[p.id] || p.name}</option>)}</select>
          <textarea className="input h-36" placeholder="Chỉ dẫn văn phong thêm vào…" value={f.instruction} onChange={(e) => setF({ ...f, instruction: e.target.value })} />
          <div className="flex justify-end"><button className="btn-primary" disabled={!f.name || !f.instruction} onClick={async () => { await api.post('/presets', f); setF(null); reload(); }}>Lưu</button></div>
        </div>}
      </Modal>
    </Section>
  );
}

function DataSection() {
  const { toast, settings } = useApp();
  const fileRef = useRef();
  const [busy, setBusy] = useState(false);
  const restore = async (file) => {
    setBusy(true);
    try { await api.upload('/restore', file, { name: `Khôi phục ${new Date().toLocaleDateString('vi-VN')}` }); } catch (e) { setBusy(false); return toast(e.message, 'error'); }
    setBusy(false);
    toast('Đã khôi phục vào một tủ sách mới — chuyển tủ sách ở góc dưới bên trái', 'success');
  };
  return (
    <>
      <Section title="Sao lưu & khôi phục" text="Gói toàn bộ tủ sách hiện tại (sách, bản dịch, sổ tay thuật ngữ, ghi chú, lịch sử phiên bản, tiến độ đọc, ảnh, cài đặt) vào một tệp .zip duy nhất.">
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => download('/backup', 'dich-trang-backup.zip').catch((e) => toast(e.message, 'error'))}><Download size={14} />Tải bản sao lưu</button>
          <button className="btn-outline" disabled={busy} onClick={() => fileRef.current.click()}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}Khôi phục từ tệp</button>
          <input ref={fileRef} type="file" accept=".zip" hidden onChange={(e) => { if (e.target.files[0]) restore(e.target.files[0]); e.target.value = ''; }} />
        </div>
        <p className="mt-3 text-xs text-muted">Khôi phục luôn tạo một tủ sách mới, không ghi đè dữ liệu đang có.</p>
      </Section>
      <Section title="Nơi lưu dữ liệu"><div className="font-mono text-sm text-muted">{settings?.profile?.dir || '~/.dich-trang'}</div><p className="mt-2 text-xs text-muted">Đặt biến môi trường DICHTRANG_DATA_DIR để đổi thư mục. Mọi dữ liệu nằm trên máy của bạn.</p></Section>
    </>
  );
}

function ProfileSection() {
  const { profiles, setProfiles, toast } = useApp();
  const [name, setName] = useState('');
  if (!profiles?.list) return null;
  return (
    <Section title="Tủ sách" text="Mỗi người dùng trên cùng một máy có tủ sách, tiến độ đọc và cài đặt riêng.">
      <div className="space-y-2">
        {profiles.list.map((p) => (
          <div key={p.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/15 font-display text-accent">{p.name[0]}</span>
            <input className="flex-1 bg-transparent text-sm outline-none" defaultValue={p.name} onBlur={async (e) => { if (e.target.value && e.target.value !== p.name) { await api.put(`/profiles/${p.id}`, { name: e.target.value }); setProfiles(await api.get('/profiles')); toast('Đã đổi tên'); } }} />
            {p.id === profiles.active ? <span className="chip text-accent">Đang dùng</span> : <button className="btn-ghost text-sm" onClick={async () => { await api.post(`/profiles/${p.id}/switch`); window.location.hash = '#/'; window.location.reload(); }}>Chuyển sang</button>}
          </div>
        ))}
      </div>
      <form className="mt-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await api.post('/profiles', { name }); setProfiles(await api.get('/profiles')); setName(''); toast('Đã tạo tủ sách', 'success'); }}>
        <input className="input max-w-xs" placeholder="Tên tủ sách mới" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn-outline"><Plus size={14} />Thêm</button>
      </form>
    </Section>
  );
}
