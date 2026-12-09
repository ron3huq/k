import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, Play, Pause, Languages, Download, Trash2, RefreshCw, AlertTriangle, Pencil, Lock, Unlock, Plus, Search, Replace, ShieldCheck, ImagePlus, FileWarning, CheckCircle2, ArrowLeft } from 'lucide-react';
import { api, download } from '../lib/api.js';
import { useFetch, useLiveReload } from '../lib/hooks.js';
import { useApp } from '../lib/store.jsx';
import { BookCover, Media, Segmented, Toggle, Modal, PRESET_NAMES, fmtNum, Skeleton } from '../components/ui.jsx';

function Bar({ value, label }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-xs"><span className="text-muted">{label}</span><span className="tabular-nums font-medium">{value}%</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-ink/10"><motion.div className="h-full rounded-full bg-gradient-to-r from-accent/70 to-accent" initial={{ width: 0 }} animate={{ width: `${value}%` }} transition={{ duration: 0.8 }} /></div>
    </div>
  );
}

function TranslationPanel({ book, reload }) {
  const { toast } = useApp();
  const t = book.translation || {};
  const targets = Object.entries(t.targets || {});
  const working = book.status === 'translating';
  const paused = targets.some(([, v]) => v.paused);
  const act = async (a, body) => { try { await api.post(`/books/${book.id}/${a}`, body); reload(); } catch (e) { toast(e.message, 'error'); } };
  const missing = Object.values(book.integrity || {}).reduce((s, x) => s + x.missing, 0);
  return (
    <div className="card p-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 font-medium"><Languages size={17} className="text-accent" />Bản dịch</div>
        {t.active && <span className="chip border-accent/40 text-accent"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />Đang dịch</span>}
      </div>
      {targets.length === 0 && <p className="text-sm text-muted">{book.status === 'importing' ? 'Đang trích xuất nội dung…' : missing ? 'Chưa bắt đầu dịch.' : 'Đã dịch hoàn chỉnh.'}</p>}
      <div className="space-y-4">
        {targets.map(([k, v]) => <Bar key={k} label={`${k === 'vi' ? 'Tiếng Việt' : 'Tiếng Anh'} · ${v.done || 0}/${v.total} đoạn${v.failed ? ` · ${v.failed} lỗi` : ''}`} value={v.percent} />)}
      </div>
      {t.alert && (
        <div className="mt-4 flex gap-3 rounded-2xl border border-amber-300/60 bg-amber-50/70 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-medium">{t.alert.status === 'waiting_quota' ? 'Tạm dừng — chờ nạp thêm hạn mức API' : t.alert.status === 'waiting_auth' ? 'Cần kiểm tra API key / cấu hình nhà cung cấp' : 'Có đoạn dịch lỗi nhiều lần'}</div>
            <div className="mt-0.5 line-clamp-2 text-xs opacity-80">{t.alert.last_error}</div>
            <div className="mt-2 flex gap-2"><button className="btn-outline py-1 text-xs" onClick={() => act('resume')}><RefreshCw size={12} />Thử lại</button><Link to="/settings" className="btn-ghost py-1 text-xs">Mở Cài đặt</Link></div>
          </div>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        {working && !paused && <button className="btn-outline" onClick={() => act('pause')}><Pause size={14} />Tạm dừng</button>}
        {(paused || t.alert) && <button className="btn-primary" onClick={() => act('resume')}><Play size={14} />Tiếp tục</button>}
        {!working && missing > 0 && book.status !== 'importing' && book.kind !== 'original' && <button className="btn-accent" onClick={() => act('translate')}><Languages size={14} />Dịch {missing} đoạn còn lại</button>}
      </div>
      {!working && missing === 0 && book.kind !== 'original' && (
        <p className="mt-4 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400"><CheckCircle2 size={14} />Đã đối chiếu: 100% đoạn gốc đều có bản dịch.</p>
      )}
    </div>
  );
}

function Chapters({ book }) {
  const [q, setQ] = useState('');
  const list = book.chapterList.filter((c) => !q || `${c.title} ${c.title_vi}`.toLowerCase().includes(q.toLowerCase()));
  const targets = book.targets || ['vi'];
  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1"><Search size={15} className="absolute left-3 top-2.5 text-muted" /><input className="input pl-9" placeholder={`Tìm trong ${book.chapterList.length} chương…`} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-surface">
        {list.slice(0, 2000).map((c) => {
          const pct = c.total ? Math.round(((targets.includes('vi') ? c.done_vi : c.done_en) / c.total) * 100) : 100;
          const isCur = book.reading?.chapter_id === c.id;
          return (
            <div key={c.id} className={`group flex items-center gap-4 px-4 py-3 ${isCur ? 'bg-accent/5' : 'hover:bg-ink/[.02]'}`}>
              <span className="w-10 shrink-0 text-right font-display text-lg text-muted tabular-nums">{c.idx}</span>
              {c.thumb ? <Media src={c.thumb} className="h-10 w-10 shrink-0 rounded-lg object-cover" /> : <div className="h-10 w-10 shrink-0 rounded-lg bg-ink/5" />}
              <Link to={`/read/${book.id}/${c.id}`} className="min-w-0 flex-1">
                <div className="truncate font-medium">{c.title_vi || c.title}</div>
                <div className="truncate text-xs text-muted">{c.title_vi && c.title_vi !== c.title ? `${c.title} · ` : ''}{fmtNum(c.word_count)} chữ{isCur ? ' · đang đọc' : ''}</div>
              </Link>
              {book.kind !== 'original' && (pct < 100 ? <span className="w-20 text-right text-xs tabular-nums text-muted">{pct}% đã dịch</span> : <CheckCircle2 size={15} className="text-emerald-600/70" />)}
              <Link to={book.kind === 'original' ? `/write/${book.id}/${c.id}` : `/edit/${book.id}/${c.id}`} className="icon-btn opacity-0 group-hover:opacity-100" title="Chỉnh sửa"><Pencil size={15} /></Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Glossary({ book }) {
  const { toast } = useApp();
  const { data, reload } = useFetch(`/books/${book.id}/glossary`);
  useLiveReload(reload, ['progress'], 3000);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [edit, setEdit] = useState(null);
  const [editP, setEditP] = useState(null);
  if (!data) return <Skeleton className="h-64" />;
  const cats = { character: 'Nhân vật', place: 'Địa danh', organization: 'Tổ chức', item: 'Vật phẩm', skill: 'Kỹ năng/Chiêu thức', title: 'Chức danh', term: 'Thuật ngữ' };
  const terms = data.terms.filter((t) => (cat === 'all' || t.category === cat) && (!q || `${t.source} ${t.vi} ${t.en} ${t.notes}`.toLowerCase().includes(q.toLowerCase())));
  const saveTerm = async () => {
    try {
      if (edit.id) { const r = await api.patch(`/glossary/${edit.id}`, edit); const n = (r.reapplied?.vi?.occurrences || 0) + (r.reapplied?.en?.occurrences || 0); toast(edit.reapply ? `Đã lưu và áp dụng hồi tố (${n} chỗ)` : 'Đã lưu', 'success'); }
      else { await api.post(`/books/${book.id}/glossary`, edit); toast('Đã thêm', 'success'); }
      setEdit(null); reload();
    } catch (e) { toast(e.message, 'error'); }
  };
  const savePair = async () => {
    try { if (editP.id) await api.patch(`/pronouns/${editP.id}`, editP); else await api.post(`/books/${book.id}/pronouns`, editP); setEditP(null); reload(); } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <div className="space-y-10">
      <section>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1"><Search size={15} className="absolute left-3 top-2.5 text-muted" /><input className="input pl-9" placeholder="Tìm thuật ngữ, tên riêng…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input w-auto" value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">Mọi loại</option>{Object.entries(cats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <button className="btn-primary" onClick={() => setEdit({ category: 'character', source: '', vi: '', en: '', notes: '', locked: 1 })}><Plus size={14} />Thêm mục</button>
        </div>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="bg-ink/[.03] text-left text-xs uppercase tracking-wider text-muted"><tr><th className="px-4 py-2.5">Nguyên văn</th><th className="px-4">Tiếng Việt</th><th className="px-4">English</th><th className="px-4">Loại</th><th className="px-4">Ghi chú</th><th /></tr></thead>
            <tbody className="divide-y divide-line/70">
              {terms.map((t) => (
                <tr key={t.id} className="cursor-pointer hover:bg-ink/[.02]" onClick={() => setEdit({ ...t, reapply: true })}>
                  <td className="px-4 py-2.5 font-medium">{t.source}</td><td className="px-4">{t.vi}</td><td className="px-4 text-muted">{t.en}</td>
                  <td className="px-4"><span className="chip">{cats[t.category] || t.category}</span></td>
                  <td className="max-w-xs truncate px-4 text-xs text-muted">{t.notes}</td>
                  <td className="px-3 text-muted">{t.locked ? <Lock size={13} className="text-accent" /> : <Unlock size={13} className="opacity-40" />}</td>
                </tr>
              ))}
              {!terms.length && <tr><td colSpan={6} className="p-8 text-center text-muted">Sổ tay được tự động xây dựng trong quá trình dịch.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div><h3 className="font-display text-xl">Sổ tay xưng hô</h3><p className="text-sm text-muted">Mỗi cặp nhân vật được chốt một cách xưng hô — giữ nhất quán từ chương đầu đến chương cuối.</p></div>
          <button className="btn-outline" onClick={() => setEditP({ speaker: '', listener: '', self_term: '', address_term: '', relationship: '', locked: 1 })}><Plus size={14} />Thêm cặp</button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {data.pronouns.map((p) => (
            <button key={p.id} onClick={() => setEditP(p)} className="card flex items-center gap-4 p-4 text-left hover:border-ink/20">
              <div className="min-w-0 flex-1">
                <div className="text-sm"><b>{p.speaker}</b> <span className="text-muted">→</span> <b>{p.listener}</b></div>
                <div className="mt-1 font-display text-lg">“{p.self_term}” – “{p.address_term}”</div>
                <div className="truncate text-xs text-muted">{p.relationship}{p.since_chapter ? ` · từ chương ${p.since_chapter}` : ''}{p.history?.length ? ` · đã đổi ${p.history.length} lần` : ''}</div>
              </div>
              {p.locked ? <Lock size={14} className="text-accent" /> : null}
            </button>
          ))}
        </div>
      </section>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa mục Sổ tay' : 'Thêm vào Sổ tay'} width="max-w-lg">
        {edit && (
          <div className="space-y-3 p-7">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Nguyên văn</label><input className="input" value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} /></div>
              <div><label className="label">Loại</label><select className="input" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{Object.entries(cats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div><label className="label">Tiếng Việt</label><input className="input" value={edit.vi || ''} onChange={(e) => setEdit({ ...edit, vi: e.target.value })} /></div>
              <div><label className="label">English</label><input className="input" value={edit.en || ''} onChange={(e) => setEdit({ ...edit, en: e.target.value })} /></div>
            </div>
            <div><label className="label">Ghi chú (giới tính, tính cách, cách nói…)</label><textarea className="input h-20" value={edit.notes || ''} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></div>
            <Toggle checked={!!edit.locked} onChange={(v) => setEdit({ ...edit, locked: v ? 1 : 0 })} label="Khoá (AI không được thay đổi)" />
            {edit.id && <Toggle checked={!!edit.reapply} onChange={(v) => setEdit({ ...edit, reapply: v })} label="Áp dụng hồi tố" hint="Thay cách dịch cũ bằng cách dịch mới trong mọi chương đã dịch (có lưu phiên bản để hoàn tác)." />}
            <div className="flex justify-between pt-3">
              {edit.id ? <button className="btn-ghost text-rose-600" onClick={async () => { await api.del(`/glossary/${edit.id}`); setEdit(null); reload(); }}><Trash2 size={14} />Xoá</button> : <span />}
              <button className="btn-primary" onClick={saveTerm}>Lưu</button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={!!editP} onClose={() => setEditP(null)} title="Cặp xưng hô" width="max-w-lg">
        {editP && (
          <div className="space-y-3 p-7">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Người nói</label><input className="input" value={editP.speaker} onChange={(e) => setEditP({ ...editP, speaker: e.target.value })} /></div>
              <div><label className="label">Người nghe</label><input className="input" value={editP.listener} onChange={(e) => setEditP({ ...editP, listener: e.target.value })} /></div>
              <div><label className="label">Tự xưng</label><input className="input" placeholder="tôi, ta, em…" value={editP.self_term} onChange={(e) => setEditP({ ...editP, self_term: e.target.value })} /></div>
              <div><label className="label">Gọi đối phương</label><input className="input" placeholder="anh, cậu, ngươi…" value={editP.address_term} onChange={(e) => setEditP({ ...editP, address_term: e.target.value })} /></div>
            </div>
            <div><label className="label">Quan hệ</label><input className="input" value={editP.relationship || ''} onChange={(e) => setEditP({ ...editP, relationship: e.target.value })} /></div>
            <Toggle checked={!!editP.locked} onChange={(v) => setEditP({ ...editP, locked: v ? 1 : 0 })} label="Khoá (AI không tự đổi)" />
            {editP.history?.length > 0 && <div className="rounded-xl bg-bg p-3 text-xs text-muted">{editP.history.map((h, i) => <div key={i}>“{h.self}–{h.address}” đến chương {h.until_chapter}{h.reason ? ` — ${h.reason}` : ''}</div>)}</div>}
            <div className="flex justify-between pt-3">
              {editP.id ? <button className="btn-ghost text-rose-600" onClick={async () => { await api.del(`/pronouns/${editP.id}`); setEditP(null); reload(); }}><Trash2 size={14} />Xoá</button> : <span />}
              <button className="btn-primary" onClick={savePair}>Lưu</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function FindReplace({ book }) {
  const { toast } = useApp();
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [lang, setLang] = useState('vi');
  const [whole, setWhole] = useState(true); const [cs, setCs] = useState(true); const [res, setRes] = useState(null);
  const find = async () => setRes(await api.get(`/books/${book.id}/find?q=${encodeURIComponent(from)}&lang=${lang}`));
  const replace = async () => {
    if (!confirm(`Thay "${from}" → "${to}" trong toàn bộ tác phẩm? (Có thể hoàn tác qua Lịch sử phiên bản của từng chương)`)) return;
    const r = await api.post(`/books/${book.id}/replace`, { from, to, lang, wholeWord: whole, caseSensitive: cs, updateGlossary: true });
    toast(`Đã thay ${r.occurrences} chỗ trong ${r.chapters} chương`, 'success'); setRes(null);
  };
  const hl = (t) => t.replace(/<[^>]+>/g, '').split(from).join(`⟦${from}⟧`);
  return (
    <div className="space-y-4">
      <div className="card grid gap-3 p-5 md:grid-cols-[1fr_1fr_auto]">
        <div><label className="label">Tìm</label><input className="input" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="VD: Tuyết" /></div>
        <div><label className="label">Thay bằng</label><input className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="VD: Yuki" /></div>
        <div className="flex items-end gap-2"><button className="btn-outline" disabled={!from} onClick={find}><Search size={14} />Tìm</button><button className="btn-primary" disabled={!from} onClick={replace}><Replace size={14} />Thay tất cả</button></div>
        <div className="flex flex-wrap items-center gap-4 md:col-span-3">
          <Segmented value={lang} onChange={setLang} options={[{ value: 'vi', label: 'Bản Việt' }, { value: 'en', label: 'Bản Anh' }, { value: 'src', label: 'Nguyên tác' }]} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} />Nguyên từ</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cs} onChange={(e) => setCs(e.target.checked)} />Phân biệt hoa/thường</label>
          <span className="text-xs text-muted">Sổ tay thuật ngữ được cập nhật đồng bộ.</span>
        </div>
      </div>
      {res && (
        <div className="rounded-2xl border border-line bg-surface">
          <div className="border-b border-line px-4 py-2 text-sm text-muted">{res.length} đoạn khớp{res.length >= 500 ? ' (hiển thị 500 đầu)' : ''}</div>
          <div className="max-h-[50vh] divide-y divide-line/60 overflow-auto">
            {res.map((r) => (
              <Link key={r.id} to={`/read/${book.id}/${r.chapter_id}?block=${r.id}`} className="block px-4 py-2.5 text-sm hover:bg-ink/[.02]">
                <div className="text-xs text-muted">Chương {r.chapter_idx} · {r.chapter_title}</div>
                <div className="line-clamp-2" dangerouslySetInnerHTML={{ __html: hl(r.text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/⟦/g, '<mark class="hl-amber">').replace(/⟧/g, '</mark>') }} />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TranslationSettings({ book, reload }) {
  const { toast } = useApp();
  const [presets, setPresets] = useState({ builtin: [] });
  const [f, setF] = useState({ preset: book.preset, custom_prompt: book.custom_prompt || '', strict_mode: !!book.strict_mode, targets: book.targets, title_vi: book.title_vi || '', author: book.author || '', collection: book.collection || '' });
  useEffect(() => { api.get('/presets').then(setPresets); }, []);
  const save = async () => { await api.patch(`/books/${book.id}`, f); toast('Đã lưu cài đặt', 'success'); reload(); };
  const retranslateAll = async () => {
    if (!confirm('Dịch lại TOÀN BỘ tác phẩm với cài đặt mới? Bản dịch hiện tại vẫn được lưu trong lịch sử phiên bản.')) return;
    await save(); await api.post(`/books/${book.id}/translate`, { onlyMissing: false, targets: f.targets }); toast('Đã xếp hàng dịch lại', 'success'); reload();
  };
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="card space-y-4 p-6">
        <div><label className="label">Tên tiếng Việt</label><input className="input" value={f.title_vi} onChange={(e) => setF({ ...f, title_vi: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Tác giả</label><input className="input" value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} /></div>
          <div><label className="label">Bộ sưu tập</label><input className="input" placeholder="Kệ riêng trong thư viện" value={f.collection} onChange={(e) => setF({ ...f, collection: e.target.value })} /></div>
        </div>
        <div><label className="label">Phong cách dịch</label><select className="input" value={f.preset} onChange={(e) => setF({ ...f, preset: e.target.value })}>{presets.builtin.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        <div><label className="label">Chỉ dẫn riêng</label><textarea className="input h-28" value={f.custom_prompt} onChange={(e) => setF({ ...f, custom_prompt: e.target.value })} placeholder="Nối thêm vào nguyên tắc dịch cốt lõi" /></div>
        <div className="flex gap-2">{['vi', 'en'].map((k) => <button key={k} onClick={() => setF({ ...f, targets: f.targets.includes(k) ? f.targets.filter((x) => x !== k) : [...f.targets, k] })} className={`flex-1 rounded-xl border px-3 py-2 text-sm ${f.targets.includes(k) ? 'border-accent bg-accent/10' : 'border-line text-muted'}`}>{k === 'vi' ? 'Tiếng Việt' : 'Tiếng Anh'}</button>)}</div>
        <Toggle checked={f.strict_mode} onChange={(v) => setF({ ...f, strict_mode: v })} label={<span className="inline-flex items-center gap-1.5"><ShieldCheck size={15} className="text-accent" />Kiểm tra nghiêm ngặt</span>} hint="Thêm một lượt kiểm định độc lập cho mỗi đoạn" />
        <div className="flex gap-2 pt-2"><button className="btn-primary" onClick={save}>Lưu</button><button className="btn-outline" onClick={async () => { await save(); await api.post(`/books/${book.id}/translate`, { targets: f.targets }); reload(); }}>Lưu & dịch phần còn thiếu</button></div>
        <button className="btn-ghost text-xs text-muted" onClick={retranslateAll}><RefreshCw size={13} />Dịch lại toàn bộ</button>
      </div>
      <div className="space-y-4">
        {book.analysis && (
          <div className="card p-6">
            <div className="eyebrow mb-3">Hồ sơ tác phẩm (AI phân tích)</div>
            <dl className="space-y-2 text-sm">
              {[['Thể loại', book.analysis.genre], ['Bối cảnh', book.analysis.setting], ['Giọng kể', book.analysis.narrator], ['Không khí', book.analysis.tone], ['Chính sách xưng hô', book.analysis.address_policy]].filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[110px_1fr] gap-2"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </div>
        )}
        {book.import_report && (
          <div className="card p-6 text-sm">
            <div className="eyebrow mb-3 flex items-center gap-1.5"><FileWarning size={13} />Báo cáo trích xuất</div>
            {book.import_report.error && <p className="text-rose-600">{book.import_report.error}</p>}
            <div className="grid grid-cols-2 gap-y-1 text-muted">
              {book.import_report.pages != null && <><span>Số trang</span><span className="text-ink">{book.import_report.pages}</span></>}
              {book.import_report.blocks != null && <><span>Số đoạn</span><span className="text-ink">{fmtNum(book.import_report.blocks)}</span></>}
              {book.import_report.images != null && <><span>Ảnh minh hoạ</span><span className="text-ink">{book.import_report.images}</span></>}
              {book.import_report.ocrPages?.length > 0 && <><span>Trang OCR</span><span className="text-ink">{book.import_report.ocrPages.length}</span></>}
              {book.import_report.twoColumnPages > 0 && <><span>Trang 2 cột</span><span className="text-ink">{book.import_report.twoColumnPages}</span></>}
              {book.import_report.removedRepeating > 0 && <><span>Header/footer đã lọc</span><span className="text-ink">{book.import_report.removedRepeating}</span></>}
            </div>
            {book.import_report.failedPages?.length > 0 && <p className="mt-2 text-amber-700">Không đọc được trang: {book.import_report.failedPages.join(', ')}</p>}
            {book.import_report.warnings?.length > 0 && <details className="mt-2"><summary className="cursor-pointer text-muted">{book.import_report.warnings.length} cảnh báo</summary><ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted">{book.import_report.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></details>}
          </div>
        )}
      </div>
    </div>
  );
}

function Notes({ book }) {
  const { data } = useFetch(`/books/${book.id}/highlights`);
  if (!data) return <Skeleton className="h-40" />;
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">Bôi đen một đoạn văn trong trình đọc để đánh dấu hoặc ghi chú.</p>;
  return (
    <div className="columns-1 gap-4 md:columns-2">
      {data.map((h) => (
        <Link key={h.id} to={`/read/${book.id}/${h.chapter_id}?block=${h.block_id}`} className="card mb-4 block break-inside-avoid p-5 hover:border-ink/20">
          <div className="mb-2 text-xs text-muted">Chương {h.chapter_idx} · {h.chapter_title}</div>
          <blockquote className={`font-body text-[15px] leading-relaxed`}><mark className={`hl-${h.color}`}>{h.text}</mark></blockquote>
          {h.note && <p className="mt-3 border-t border-line pt-3 text-sm text-muted">{h.note}</p>}
        </Link>
      ))}
    </div>
  );
}

function Logs({ book }) {
  const { data, reload } = useFetch(`/books/${book.id}/logs`);
  useLiveReload(reload, ['log'], 1500);
  return (
    <div className="max-h-[60vh] overflow-auto rounded-2xl border border-line bg-surface font-mono text-xs">
      {(data || []).map((l) => (
        <div key={l.id} className={`flex gap-3 border-b border-line/50 px-4 py-1.5 ${l.level === 'error' ? 'text-rose-600' : l.level === 'warn' ? 'text-amber-700 dark:text-amber-300' : 'text-muted'}`}>
          <span className="shrink-0 opacity-60">{l.created_at.slice(5, 19)}</span><span>{l.message}</span>
        </div>
      ))}
    </div>
  );
}

export default function Book() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useApp();
  const { data: book, reload, error } = useFetch(`/books/${id}`);
  useLiveReload(reload, ['progress', 'import', 'book_done'], 1200);
  const [tab, setTab] = useState('toc');
  const [exp, setExp] = useState(false);
  const hasEn = book?.targets?.includes('en');
  const tabs = useMemo(() => [
    { value: 'toc', label: 'Mục lục' }, { value: 'glossary', label: 'Sổ tay' }, { value: 'replace', label: 'Tìm & thay' },
    { value: 'notes', label: 'Ghi chú' }, { value: 'settings', label: 'Cài đặt dịch' }, { value: 'logs', label: 'Nhật ký' },
  ], []);
  if (error) return <div className="p-10 text-muted">{error}</div>;
  if (!book) return <div className="mx-auto max-w-6xl p-12"><Skeleton className="h-72" /></div>;
  const first = book.chapterList[0];
  const cont = book.reading?.chapter_id;
  const uploadCover = async (e) => { if (!e.target.files[0]) return; await api.upload(`/books/${id}/cover`, e.target.files[0]); reload(); };
  return (
    <div className="min-h-full pb-28 md:pb-0">
      <div className="mx-auto max-w-6xl px-3 pt-4 md:px-8 md:pt-8">
        <div className="card relative flex flex-col gap-8 overflow-hidden p-5 md:flex-row md:p-9">
          <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full opacity-30 blur-3xl grad-bg" />
          <div className="relative mx-auto w-40 shrink-0 md:mx-0 md:w-52">
            <label className="group relative block cursor-pointer">
              <BookCover book={book} size="lg" />
              <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 text-white opacity-0 transition group-hover:opacity-100"><ImagePlus size={22} /></span>
              <input type="file" accept="image/*" hidden onChange={uploadCover} />
            </label>
          </div>
          <div className="relative min-w-0 flex-1">
            <button onClick={() => nav('/')} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={14} />Thư viện</button>
            <div className="flex flex-wrap gap-1.5">
              <span className="chip">{book.kind === 'original' ? (book.origin === 'translated' ? 'Bản dịch' : 'Tự sáng tác') : PRESET_NAMES[book.preset] || book.preset}</span>
              {book.status_label && <span className="chip">{book.status_label}</span>}
              {book.kind !== 'original' && <span className="chip">{book.source_lang?.toUpperCase()} → {book.targets.map((t) => t.toUpperCase()).join(' + ')}</span>}
              {book.strict_mode ? <span className="chip"><ShieldCheck size={11} />Nghiêm ngặt</span> : null}
              {book.edited ? <span className="chip">Đã chỉnh sửa</span> : null}
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold leading-tight md:text-5xl [text-wrap:balance]">{book.title_vi || book.title}</h1>
            {(book.alt_title || (book.title_vi && book.title_vi !== book.title)) && <p className="mt-2 break-words text-lg italic text-muted">{book.alt_title || book.title}</p>}
            <p className="mt-3 text-sm text-muted">{[book.author || 'Không rõ tác giả', book.artist && `Họa sĩ: ${book.artist}`, book.translator && `Dịch: ${book.translator}`, book.source_note && `Nguồn: ${book.source_note}`, `${book.chapters} chương`, `${fmtNum(book.words)} chữ`].filter(Boolean).join(' · ')}</p>
            <div className="mt-8 flex flex-wrap gap-2">
              {first && <Link to={`/read/${book.id}/${cont || first.id}`} className="btn-primary px-6 py-2.5"><BookOpen size={16} />{cont ? `Đọc tiếp · chương ${book.reading.chapter_idx}` : 'Bắt đầu đọc'}</Link>}
              {book.kind === 'original' && first && <Link to={`/write/${book.id}/${cont || first.id}`} className="btn-accent"><Pencil size={15} />Viết tiếp</Link>}
              <button className="btn-outline" onClick={() => setExp(true)}><Download size={15} />Xuất bản</button>
              <button className="btn-ghost text-rose-600" onClick={async () => { if (confirm('Xoá tác phẩm này khỏi thư viện?')) { await api.del(`/books/${id}`); toast('Đã xoá'); nav('/'); } }}><Trash2 size={15} /></button>
            </div>
          </div>
          {book.kind !== 'original' && <div className="relative w-full md:w-80"><TranslationPanel book={book} reload={reload} /></div>}
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-3 py-4 md:px-8 md:py-6">
        <div className="card p-4 md:p-6">
        <div className="no-scrollbar mb-6 overflow-x-auto"><Segmented value={tab} onChange={setTab} options={book.kind === 'original' ? tabs.filter((t) => ['toc', 'replace', 'notes'].includes(t.value)) : tabs} /></div>
        {tab === 'toc' && <Chapters book={book} />}
        {tab === 'glossary' && <Glossary book={book} />}
        {tab === 'replace' && <FindReplace book={book} />}
        {tab === 'notes' && <Notes book={book} />}
        {tab === 'settings' && <TranslationSettings book={book} reload={reload} />}
        {tab === 'logs' && <Logs book={book} />}
        </div>
      </div>
      <Modal open={exp} onClose={() => setExp(false)} title="Xuất bản" subtitle="Bìa, mục lục, header/footer — đọc trên Kindle, điện thoại, máy tính bảng." width="max-w-lg">
        <div className="grid grid-cols-2 gap-3 p-7">
          {[['epub', 'EPUB', 'Kindle, Apple Books'], ['pdf', 'PDF', 'In ấn, A5'], ['docx', 'DOCX', 'Word, biên tập'], ['html', 'HTML', 'Một file, mở mọi nơi']].map(([f, n, d]) => (
            <div key={f} className="card p-4">
              <div className="font-display text-xl">{n}</div><div className="mb-3 text-xs text-muted">{d}</div>
              <div className="flex flex-wrap gap-1">
                <button className="btn-outline px-2.5 py-1 text-xs" onClick={() => download(`/api/books/${id}/export?format=${f}&lang=vi`)}>Tiếng Việt</button>
                {hasEn && <button className="btn-outline px-2.5 py-1 text-xs" onClick={() => download(`/api/books/${id}/export?format=${f}&lang=en`)}>English</button>}
                {book.kind !== 'original' && <button className="btn-outline px-2.5 py-1 text-xs" onClick={() => download(`/api/books/${id}/export?format=${f}&lang=bi`)}>Song ngữ</button>}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
