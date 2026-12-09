import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PenLine, Plus, Users, MapPin, Scroll, Clock, Trash2, Sparkles, Loader2, ListTree, Pencil, FileUp, ClipboardPaste, BookOpen, ImagePlus, Layers, X, ExternalLink } from 'lucide-react';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/hooks.js';
import { useApp } from '../lib/store.jsx';
import { BookCover, Modal, fmtNum, PageHeader, Segmented } from '../components/ui.jsx';

const KINDS = [
  { id: 'character', label: 'Nhân vật', icon: Users, fields: [['age', 'Tuổi'], ['look', 'Ngoại hình'], ['personality', 'Tính cách'], ['relations', 'Quan hệ'], ['address', 'Cách xưng hô']] },
  { id: 'place', label: 'Địa danh', icon: MapPin, fields: [['description', 'Mô tả'], ['notes', 'Ghi chú']] },
  { id: 'rule', label: 'Luật lệ thế giới', icon: Scroll, fields: [['description', 'Nội dung']] },
  { id: 'event', label: 'Dòng thời gian', icon: Clock, fields: [['when', 'Thời điểm / chương'], ['description', 'Sự kiện']] },
];
const GENRES = ['Hành động', 'Phiêu lưu', 'Hài hước', 'Lãng mạn', 'Học đường', 'Đời thường', 'Fantasy', 'Isekai', 'Huyền huyễn', 'Tiên hiệp', 'Kiếm hiệp', 'Đô thị', 'Trinh thám', 'Kinh dị', 'Khoa học viễn tưởng', 'Lịch sử', 'Tâm lý', 'Drama', 'Bi kịch', 'Chữa lành'];
const STATUSES = ['Đang tiến hành', 'Tạm ngưng', 'Đã hoàn thành'];
const ACCEPT = '.txt,.md,.docx,.epub,.pdf';
const countWords = (t) => (String(t).trim().match(/\S+/g) || []).length;
const ago = (s) => {
  if (!s) return '';
  const d = (Date.now() - new Date(`${s.replace(' ', 'T')}Z`).getTime()) / 1000;
  if (d < 60) return 'vừa xong'; if (d < 3600) return `${Math.floor(d / 60)} phút trước`; if (d < 86400) return `${Math.floor(d / 3600)} giờ trước`;
  if (d < 86400 * 30) return `${Math.floor(d / 86400)} ngày trước`; return new Date(`${s.replace(' ', 'T')}Z`).toLocaleDateString('vi-VN');
};

export default function Studio() {
  const { data: books, reload } = useFetch('/books');
  const [form, setForm] = useState(null); // null | {} (new) | book (edit)
  const [sel, setSel] = useState(null);
  const nav = useNavigate();
  const works = (books || []).filter((b) => b.kind === 'original');
  const current = works.find((b) => b.id === sel) || works[0];

  return (
    <div className="mx-auto max-w-6xl px-3 pb-32 pt-4 md:px-8 md:py-8">
      <PageHeader eyebrow="Đăng truyện" title="Truyện của tôi" text="Tự viết truyện, hoặc đưa bản dịch bạn đã có vào đây. Sắp xếp theo tập, thêm chương bằng cách dán chữ hay nhập file.">
        <button className="btn-primary" data-testid="new-work" onClick={() => setForm({})}><Plus size={16} />Tạo truyện</button>
      </PageHeader>

      {books && !works.length && (
        <div className="grid gap-3 sm:grid-cols-2">
          <StartCard icon={PenLine} title="Tự sáng tác" text="Bắt đầu từ trang trắng. Có sổ tay nhân vật, dàn ý và gợi ý khi bí ý." onClick={() => setForm({ origin: 'own' })} />
          <StartCard icon={Layers} title="Đăng bản dịch có sẵn" text="Đã dịch ở nơi khác? Dán chữ hoặc nhập file TXT, DOCX, EPUB, PDF — giữ nguyên bản dịch, không dịch lại." onClick={() => setForm({ origin: 'translated' })} />
        </div>
      )}

      {works.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <div className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 pb-1 lg:mx-0 lg:block lg:space-y-1.5 lg:overflow-visible lg:px-0">
            {works.map((b) => (
              <button key={b.id} onClick={() => setSel(b.id)} className={`flex w-56 shrink-0 items-center gap-3 rounded-2xl p-2 text-left transition lg:w-full ${current?.id === b.id ? 'bg-solid/80 shadow-soft ring-1 ring-accent/40' : 'hover:bg-solid/50'}`}>
                <BookCover book={b} size="sm" className="w-11 shrink-0" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{b.title_vi || b.title}</div>
                  <div className="truncate text-xs text-muted">{b.origin === 'translated' ? 'Bản dịch' : 'Sáng tác'} · {b.chapters} chương</div>
                </div>
              </button>
            ))}
          </div>
          {current && <WorkPanel key={current.id} book={current} reload={reload} onEdit={() => setForm(current)} nav={nav} />}
        </div>
      )}

      <WorkForm open={!!form} init={form} onClose={() => setForm(null)} onDone={(id, go) => { setForm(null); setSel(id); reload(); if (go) nav(go); }} />
    </div>
  );
}

function StartCard({ icon: Icon, title, text, onClick }) {
  return (
    <button onClick={onClick} className="card group flex items-start gap-4 p-5 text-left transition hover:border-accent/50">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent/12 text-accent"><Icon size={20} /></span>
      <span className="min-w-0"><span className="block font-semibold">{title}</span><span className="mt-1 block text-sm leading-relaxed text-muted">{text}</span></span>
    </button>
  );
}

/* ───────── create / edit a work ───────── */
function WorkForm({ open, init, onClose, onDone }) {
  const { toast } = useApp();
  const editing = !!init?.id;
  const blank = { origin: 'own', title: '', alt_title: '', author: '', artist: '', translator: '', source_note: '', status_label: STATUSES[0], tags: [], summary: '' };
  const [f, setF] = useState(blank);
  const [cover, setCover] = useState(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState('');
  const last = useRef(null);
  if (open && last.current !== init) {
    last.current = init;
    const b = init || {};
    setF({ ...blank, ...Object.fromEntries(Object.entries(b).filter(([k, v]) => k in blank && v != null)), title: b.title_vi || b.title || '', summary: b.summary || b.analysis?.synopsis || '', tags: Array.isArray(b.tags) ? b.tags.filter((t) => t !== 'Sáng tác' && t !== 'Truyện dịch') : [] });
    setCover(null); setFile(null); setCustom('');
  }
  if (!open && last.current) last.current = null;
  const set = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.value }));
  const toggleTag = (t) => setF((o) => ({ ...o, tags: o.tags.includes(t) ? o.tags.filter((x) => x !== t) : [...o.tags, t].slice(0, 12) }));
  const translated = f.origin === 'translated';
  const coverPreview = useMemo(() => (cover ? URL.createObjectURL(cover) : null), [cover]);

  const save = async () => {
    setBusy(true);
    try {
      const meta = { ...f, title: f.title.trim(), title_vi: f.title.trim() };
      let id = init?.id; let go = null;
      if (editing) {
        await api.patch(`/books/${id}`, { title: meta.title, title_vi: meta.title, alt_title: f.alt_title, author: f.author, artist: f.artist, translator: f.translator, source_note: f.source_note, status_label: f.status_label, tags: f.tags, summary: f.summary, origin: f.origin });
      } else if (file) {
        const r = await api.upload('/books/import', file, { title: meta.title, author: f.author, autoTranslate: 'false', asWork: { ...f } });
        id = r.id;
        toast('Đang đọc file — các chương sẽ hiện ra sau vài giây', 'success');
      } else {
        const r = await api.post('/books/new', { ...f, title: meta.title });
        id = r.id; go = `/write/${id}/${r.chapterId}`;
      }
      if (cover && id) await api.upload(`/books/${id}/cover`, cover);
      onDone(id, translated ? null : go);
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Sửa thông tin truyện' : 'Tạo truyện'} width="max-w-3xl">
      <div className="space-y-5 p-5 sm:p-6">
        <Segmented value={f.origin} onChange={(v) => setF((o) => ({ ...o, origin: v }))} options={[{ value: 'own', label: 'Tự sáng tác' }, { value: 'translated', label: 'Bản dịch có sẵn' }]} />
        <div className="grid gap-5 sm:grid-cols-[150px_minmax(0,1fr)]">
          <label className="group relative mx-auto block aspect-[2/3] w-32 cursor-pointer overflow-hidden rounded-2xl border border-dashed border-line bg-solid/60 sm:w-full">
            {coverPreview ? <img src={coverPreview} alt="" className="h-full w-full object-cover" />
              : init?.id ? <BookCover book={init} className="h-full w-full" />
              : <span className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center text-xs text-muted"><ImagePlus size={22} />Ảnh bìa<br />(không bắt buộc)</span>}
            <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1.5 text-center text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">Đổi ảnh bìa</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => setCover(e.target.files[0] || null)} />
          </label>
          <div className="min-w-0 space-y-3">
            <Field label="Tên truyện *"><input autoFocus className="input" value={f.title} onChange={set('title')} placeholder="Ví dụ: Người giữ đèn ở vịnh Liễu" /></Field>
            <Field label="Tên khác"><input className="input" value={f.alt_title} onChange={set('alt_title')} placeholder={translated ? 'Tên gốc tiếng Anh / Nhật / Trung…' : 'Tên phụ, tên tiếng Anh…'} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={translated ? 'Tác giả gốc' : 'Bút danh'}><input className="input" value={f.author} onChange={set('author')} /></Field>
              <Field label="Họa sĩ"><input className="input" value={f.artist} onChange={set('artist')} /></Field>
              {translated && <Field label="Người dịch"><input className="input" value={f.translator} onChange={set('translator')} /></Field>}
              {translated && <Field label="Nguồn bản dịch"><input className="input" value={f.source_note} onChange={set('source_note')} placeholder="Nhóm dịch, trang web…" /></Field>}
              <Field label="Tình trạng">
                <select className="input" value={f.status_label} onChange={set('status_label')}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
              </Field>
            </div>
          </div>
        </div>
        <Field label={`Thể loại${f.tags.length ? ` · đã chọn ${f.tags.length}` : ''}`}>
          <div className="flex flex-wrap gap-1.5">
            {[...GENRES, ...f.tags.filter((t) => !GENRES.includes(t))].map((t) => (
              <button key={t} type="button" onClick={() => toggleTag(t)} className={`rounded-full border px-3 py-1 text-xs font-medium transition ${f.tags.includes(t) ? 'grad-bg border-transparent font-semibold !text-white shadow-sm' : 'border-line bg-solid/50 text-ink/80 hover:border-accent/50'}`}>{t}</button>
            ))}
            <form className="flex" onSubmit={(e) => { e.preventDefault(); const t = custom.trim(); if (t && !f.tags.includes(t)) toggleTag(t); setCustom(''); }}>
              <input className="w-40 rounded-full border border-dashed border-line bg-transparent px-3 py-1 text-xs outline-none focus:border-accent" placeholder="+ Thêm thể loại" value={custom} onChange={(e) => setCustom(e.target.value)} />
            </form>
          </div>
        </Field>
        <Field label="Tóm tắt"><textarea className="input h-28 resize-y leading-relaxed" value={f.summary} onChange={set('summary')} placeholder="Vài dòng giới thiệu cho người đọc…" /></Field>
        {!editing && (
          <div className="rounded-2xl border border-line bg-solid/50 p-4">
            <div className="text-sm font-semibold">Nội dung ban đầu</div>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">{translated ? 'Chọn file bản dịch (TXT, DOCX, EPUB, PDF). App tự tách chương, tách tập và giữ nguyên chữ — không dịch lại. Có thể bỏ qua và dán từng chương sau.' : 'Bỏ trống để bắt đầu từ chương 1 trống. Hoặc chọn file bản thảo bạn đã viết.'}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="btn-outline cursor-pointer"><FileUp size={15} />{file ? 'Chọn file khác' : 'Chọn file'}<input type="file" accept={ACCEPT} className="hidden" onChange={(e) => setFile(e.target.files[0] || null)} /></label>
              {file && <span className="flex min-w-0 items-center gap-1 rounded-full bg-accent/10 px-3 py-1 text-xs text-accent"><span className="max-w-[14rem] truncate">{file.name}</span><button onClick={() => setFile(null)} aria-label="Bỏ file"><X size={13} /></button></span>}
            </div>
          </div>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button className="btn-ghost" onClick={onClose}>Huỷ</button>
          <button className="btn-primary" data-testid="save-work" disabled={!f.title.trim() || busy} onClick={save}>{busy && <Loader2 size={15} className="animate-spin" />}{editing ? 'Lưu thay đổi' : 'Tạo truyện'}</button>
        </div>
      </div>
    </Modal>
  );
}

function Field({ label, children }) {
  return <div className="min-w-0"><div className="label">{label}</div>{children}</div>;
}

/* ───────── one work: info + volumes/chapters + notebook ───────── */
function WorkPanel({ book, reload, onEdit, nav }) {
  const { toast } = useApp();
  const { data: detail, reload: reloadDetail } = useFetch(`/books/${book.id}`);
  const { data: world, reload: reloadWorld } = useFetch(`/world/${book.id}`);
  const [tab, setTab] = useState('chapters');
  const [edit, setEdit] = useState(null);
  const [paste, setPaste] = useState(null); // { volume }
  const [importTo, setImportTo] = useState(null); // { volume }
  const [outline, setOutline] = useState({ idea: '', chapters: 10, busy: false, result: null });
  const refresh = () => { reloadDetail(); reload(); };
  const onOpen = (chId) => nav(`/write/${book.id}/${chId}`);
  const chapters = detail?.chapterList || [];
  const groups = useMemo(() => {
    const g = []; for (const c of chapters) { const k = c.volume || ''; let cur = g[g.length - 1]; if (!cur || cur.name !== k) g.push(cur = { name: k, list: [] }); cur.list.push(c); }
    return g;
  }, [chapters]);
  const hasVolumes = groups.some((x) => x.name);
  const translated = book.origin === 'translated';

  const addChapter = async (volume) => { const n = chapters.length + 1; const r = await api.post('/chapters', { book_id: book.id, title: `Chương ${n}`, volume: volume ?? (groups[groups.length - 1]?.name || null) }); refresh(); onOpen(r.id); };
  const addVolume = async () => {
    const name = prompt('Tên tập mới', `Tập ${groups.filter((x) => x.name).length + 1}`); if (!name?.trim()) return;
    await api.post('/chapters', { book_id: book.id, title: 'Chương 1', volume: name.trim() }); refresh();
  };
  const renameVolume = async (old) => { const name = prompt('Đổi tên tập', old); if (name == null || name.trim() === old) return; await api.post(`/books/${book.id}/volumes`, { rename: old || null, name: name.trim() || null }); refresh(); };
  const delChapter = async (c) => { if (!confirm(`Xoá "${c.title_vi || c.title}"? Không hoàn tác được.`)) return; await api.del(`/chapters/${c.id}`); refresh(); toast('Đã xoá chương'); };
  const genOutline = async () => {
    setOutline((o) => ({ ...o, busy: true }));
    try { const r = await api.post(`/studio/${book.id}/outline`, { idea: outline.idea, chapters: outline.chapters }); setOutline((o) => ({ ...o, busy: false, result: r.result })); } catch (e) { toast(e.message, 'error'); setOutline((o) => ({ ...o, busy: false })); }
  };
  const adoptOutline = async () => {
    for (const c of outline.result.chapters || []) {
      const r = await api.post('/chapters', { book_id: book.id, title: c.title });
      await api.put(`/chapters/${r.id}`, { lang: 'vi', title: c.title, blocks: [{ type: 'p', text: '' }], label: 'Tạo từ dàn ý' });
      await api.post(`/world/${book.id}`, { kind: 'event', name: c.title, data: { when: c.title, description: `${c.summary}${c.beats?.length ? `\n• ${c.beats.join('\n• ')}` : ''}` } });
    }
    toast('Đã tạo các chương từ dàn ý', 'success'); reloadDetail(); reloadWorld(); reload();
  };
  const meta = [[translated ? 'Tác giả' : 'Bút danh', book.author], ['Họa sĩ', book.artist], ['Người dịch', book.translator], ['Nguồn', book.source_note]].filter(([, v]) => v);
  const tags = (book.tags || []).filter((t) => t !== 'Sáng tác' && t !== 'Truyện dịch');

  return (
    <div className="card min-w-0 overflow-hidden">
      {/* info */}
      <div className="flex flex-col gap-5 border-b border-line p-5 sm:flex-row sm:p-6">
        <BookCover book={book} className="mx-auto w-28 shrink-0 sm:mx-0 sm:w-32" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <span className="rounded-full bg-accent/12 px-2.5 py-0.5 text-accent">{translated ? 'Bản dịch' : 'Sáng tác'}</span>
            <span className="rounded-full bg-ink/8 px-2.5 py-0.5 text-ink/70">{book.status_label || 'Đang tiến hành'}</span>
          </div>
          <h2 className="mt-2 break-words font-display text-2xl font-bold leading-tight sm:text-3xl">{book.title_vi || book.title}</h2>
          {book.alt_title && <div className="mt-0.5 break-words text-sm italic text-muted">{book.alt_title}</div>}
          {meta.length > 0 && <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{meta.map(([k, v]) => <div key={k} className="flex min-w-0 gap-2"><dt className="shrink-0 text-muted">{k}:</dt><dd className="truncate font-medium">{v}</dd></div>)}</dl>}
          {tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{tags.map((t) => <span key={t} className="rounded-full border border-line px-2.5 py-0.5 text-xs">{t}</span>)}</div>}
          {book.summary && <p className="mt-3 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-ink/80">{book.summary}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-outline" onClick={onEdit}><Pencil size={14} />Sửa thông tin</button>
            <Link to={`/book/${book.id}`} className="btn-outline"><ExternalLink size={14} />Trang truyện</Link>
            {chapters[0] && <Link to={`/read/${book.id}/${chapters[0].id}`} className="btn-outline"><BookOpen size={14} />Đọc</Link>}
          </div>
        </div>
      </div>

      <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line px-3 sm:px-5">
        {[['chapters', `Chương (${chapters.length})`], ['world', 'Sổ tay thế giới'], ...(translated ? [] : [['outline', 'Dàn ý']])].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-medium transition ${tab === k ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'}`}>{l}</button>
        ))}
      </div>

      <div className="p-4 sm:p-5">
        {tab === 'chapters' && (
          <>
            <div className="mb-4 flex flex-wrap gap-2">
              <button className="btn-primary" onClick={() => addChapter()}><Plus size={15} />Chương mới</button>
              <button className="btn-outline" data-testid="paste-chapter" onClick={() => setPaste({ volume: groups[groups.length - 1]?.name || '' })}><ClipboardPaste size={15} />Dán chương</button>
              <button className="btn-outline" onClick={() => setImportTo({ volume: groups[groups.length - 1]?.name || '' })}><FileUp size={15} />Nhập từ file</button>
              <button className="btn-ghost" onClick={addVolume}><Layers size={15} />Thêm tập</button>
            </div>
            {!chapters.length && <div className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">{book.status === 'importing' ? 'Đang đọc file…' : 'Chưa có chương nào.'}</div>}
            <div className="space-y-4">
              {groups.map((g, gi) => (
                <section key={gi} className={hasVolumes ? 'overflow-hidden rounded-2xl border border-line' : ''}>
                  {hasVolumes && (
                    <header className="flex items-center gap-2 bg-ink/[.04] px-4 py-2.5">
                      <h3 className="min-w-0 flex-1 truncate text-sm font-bold">{g.name || 'Chưa xếp tập'}</h3>
                      <span className="shrink-0 text-xs text-muted">{g.list.length} chương</span>
                      <button className="icon-btn h-8 w-8" title="Đổi tên tập" onClick={() => renameVolume(g.name)}><Pencil size={13} /></button>
                      <button className="icon-btn h-8 w-8" title="Thêm chương vào tập này" onClick={() => addChapter(g.name || null)}><Plus size={15} /></button>
                    </header>
                  )}
                  <ol className="divide-y divide-line">
                    {g.list.map((c) => (
                      <li key={c.id} className="group flex items-center gap-3 px-3 py-2.5 sm:px-4">
                        <button onClick={() => onOpen(c.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                          <span className="w-7 shrink-0 text-right text-xs tabular-nums text-muted">{c.idx}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium group-hover:text-accent">{c.title_vi || c.title}</span>
                            <span className="block text-[11px] text-muted">{fmtNum(c.word_count)} chữ · {ago(c.updated_at)}</span>
                          </span>
                        </button>
                        <button className="icon-btn h-8 w-8 shrink-0" title="Sửa chương" onClick={() => onOpen(c.id)}><Pencil size={14} /></button>
                        <button className="icon-btn h-8 w-8 shrink-0 hover:text-red-500" title="Xoá chương" onClick={() => delChapter(c)}><Trash2 size={14} /></button>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          </>
        )}
      {tab === 'world' && (
        <div className="grid gap-6 md:grid-cols-2">
          {KINDS.map((k) => (
            <div key={k.id}>
              <div className="mb-2 flex items-center justify-between"><span className="flex items-center gap-2 text-sm font-medium"><k.icon size={15} className="text-accent" />{k.label}</span><button className="icon-btn h-7 w-7" onClick={() => setEdit({ kind: k.id, name: '', data: {} })}><Plus size={14} /></button></div>
              <div className="space-y-1.5">
                {(world || []).filter((w) => w.kind === k.id).map((w) => (
                  <button key={w.id} onClick={() => setEdit(w)} className="block w-full rounded-xl border border-line px-3 py-2 text-left text-sm hover:border-ink/20">
                    <div className="font-medium">{w.name}</div>
                    <div className="line-clamp-2 text-xs text-muted">{Object.values(w.data).filter(Boolean).join(' · ')}</div>
                  </button>
                ))}
                {!(world || []).some((w) => w.kind === k.id) && <div className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">Chưa có mục nào</div>}
              </div>
            </div>
          ))}
        </div>
      )}
      {tab === 'outline' && (
        <div className="space-y-4">
          <textarea className="input h-24" placeholder="Ý tưởng tổng thể: nhân vật chính là ai, muốn gì, điều gì cản trở…" value={outline.idea} onChange={(e) => setOutline({ ...outline, idea: e.target.value })} />
          <div className="flex items-center gap-3"><label className="text-sm text-muted">Số chương</label><input type="number" min={3} max={60} className="input w-24" value={outline.chapters} onChange={(e) => setOutline({ ...outline, chapters: Number(e.target.value) })} />
            <button className="btn-accent" disabled={outline.busy} onClick={genOutline}>{outline.busy ? <Loader2 size={14} className="animate-spin" /> : <ListTree size={14} />}AI đề xuất dàn ý</button></div>
          {outline.result && (
            <div className="rounded-2xl border border-dashed border-accent/40 bg-accent/[.04] p-5">
              <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent"><Sparkles size={12} />AI gợi ý — chưa áp dụng</div>
              {outline.result.premise && <p className="mb-4 font-body italic">{outline.result.premise}</p>}
              <ol className="space-y-3">{(outline.result.chapters || []).map((c, i) => <li key={i}><b>{i + 1}. {c.title}</b><p className="text-sm text-muted">{c.summary}</p></li>)}</ol>
              {outline.result.raw && <pre className="whitespace-pre-wrap text-sm">{outline.result.raw}</pre>}
              {outline.result.chapters?.length > 0 && <button className="btn-primary mt-4" onClick={adoptOutline}><Plus size={14} />Tạo các chương này</button>}
            </div>
          )}
        </div>
      )}
        {tab === 'outline' && (
          <div className="space-y-4">
            <textarea className="input h-24" placeholder="Ý tưởng tổng thể: nhân vật chính là ai, muốn gì, điều gì cản trở…" value={outline.idea} onChange={(e) => setOutline({ ...outline, idea: e.target.value })} />
            <div className="flex flex-wrap items-center gap-3"><label className="text-sm text-muted">Số chương</label><input type="number" min={3} max={60} className="input w-24" value={outline.chapters} onChange={(e) => setOutline({ ...outline, chapters: Number(e.target.value) })} />
              <button className="btn-accent" disabled={outline.busy} onClick={genOutline}>{outline.busy ? <Loader2 size={14} className="animate-spin" /> : <ListTree size={14} />}AI đề xuất dàn ý</button></div>
            {outline.result && (
              <div className="rounded-2xl border border-dashed border-accent/40 bg-accent/[.04] p-5">
                <div className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent"><Sparkles size={12} />Gợi ý — chưa áp dụng</div>
                {outline.result.premise && <p className="mb-4 font-body italic">{outline.result.premise}</p>}
                <ol className="space-y-3">{(outline.result.chapters || []).map((c, i) => <li key={i}><b>{i + 1}. {c.title}</b><p className="text-sm text-muted">{c.summary}</p></li>)}</ol>
                {outline.result.raw && <pre className="whitespace-pre-wrap text-sm">{outline.result.raw}</pre>}
                {outline.result.chapters?.length > 0 && <button className="btn-primary mt-4" onClick={adoptOutline}><Plus size={14} />Tạo các chương này</button>}
              </div>
            )}
          </div>
        )}
      </div>

      <PasteChapter open={!!paste} init={paste} book={book} volumes={groups.map((x) => x.name)} next={chapters.length + 1} onClose={() => setPaste(null)} onDone={() => { setPaste(null); refresh(); }} />
      <ImportInto open={!!importTo} init={importTo} book={book} volumes={groups.map((x) => x.name)} onClose={() => setImportTo(null)} onDone={() => { setImportTo(null); setTimeout(refresh, 400); }} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa mục' : 'Thêm mục'} width="max-w-lg">
        {edit && <div className="space-y-3 p-6">
          <div><label className="label">Tên</label><input autoFocus className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
          {KINDS.find((k) => k.id === edit.kind).fields.map(([f, l]) => <div key={f}><label className="label">{l}</label><textarea className="input h-16" value={edit.data[f] || ''} onChange={(e) => setEdit({ ...edit, data: { ...edit.data, [f]: e.target.value } })} /></div>)}
          <div className="flex justify-between">
            {edit.id ? <button className="btn-ghost text-red-500" onClick={async () => { await api.del(`/world/item/${edit.id}`); setEdit(null); reloadWorld(); }}><Trash2 size={14} />Xoá</button> : <span />}
            <button className="btn-primary" disabled={!edit.name.trim()} onClick={async () => { if (edit.id) await api.put(`/world/item/${edit.id}`, edit); else await api.post(`/world/${book.id}`, edit); setEdit(null); reloadWorld(); }}>Lưu</button>
          </div>
        </div>}
      </Modal>
    </div>
  );
}

function VolumeSelect({ volumes, value, onChange }) {
  const names = [...new Set(volumes.filter(Boolean))];
  const isNew = value === '__new';
  const [name, setName] = useState('');
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <select className="input" value={isNew ? '__new' : value} onChange={(e) => onChange(e.target.value === '__new' ? '__new' : e.target.value)}>
        <option value="">{names.length ? 'Không thuộc tập nào' : 'Không chia tập'}</option>
        {names.map((v) => <option key={v} value={v}>{v}</option>)}
        <option value="__new">+ Tập mới…</option>
      </select>
      {isNew && <input className="input" autoFocus placeholder={`Ví dụ: Tập ${names.length + 1}`} value={name} onChange={(e) => { setName(e.target.value); onChange('__new', e.target.value); }} />}
    </div>
  );
}

function PasteChapter({ open, init, book, volumes, next, onClose, onDone }) {
  const { toast } = useApp();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [vol, setVol] = useState({ v: '', name: '' });
  const [busy, setBusy] = useState(false);
  const last = useRef(null);
  if (open && last.current !== init) { last.current = init; setTitle(`Chương ${next}`); setText(''); setVol({ v: init?.volume || '', name: '' }); }
  if (!open && last.current) last.current = null;
  const words = countWords(text);
  const save = async () => {
    setBusy(true);
    try {
      const volume = vol.v === '__new' ? vol.name.trim() || null : vol.v || null;
      await api.post('/chapters', { book_id: book.id, title: title.trim() || `Chương ${next}`, text, volume });
      toast('Đã đăng chương', 'success'); onDone();
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Dán chương" subtitle="Dán nguyên văn — mỗi dòng xuống thành một đoạn. Ký tự lỗi được tự dọn." width="max-w-3xl">
      <div className="space-y-3 p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Field label="Tên chương"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label="Thuộc tập"><VolumeSelect volumes={volumes} value={vol.v} onChange={(v, name) => setVol({ v, name: name ?? vol.name })} /></Field>
        </div>
        <Field label="Nội dung">
          <textarea data-testid="paste-text" className="input h-[45vh] resize-y font-body text-[15px] leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} onPaste={(e) => {
            // first pasted line that looks like a chapter title becomes the title
            const t = e.clipboardData.getData('text'); const first = t.trim().split('\n')[0]?.trim() || '';
            if (!text && /^(chương|chapter|hồi|phần|tiết|第)\s*[\dIVXLC一二三四五六七八九十百]+/i.test(first) && first.length < 120) { e.preventDefault(); setTitle(first); setText(t.trim().split('\n').slice(1).join('\n').trim()); }
          }} placeholder="Dán nội dung chương vào đây…" />
        </Field>
        <div className="flex flex-col-reverse items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-muted">{fmtNum(words)} chữ</span>
          <div className="flex flex-col-reverse gap-2 sm:flex-row"><button className="btn-ghost" onClick={onClose}>Huỷ</button><button className="btn-primary" data-testid="save-chapter" disabled={!text.trim() || busy} onClick={save}>{busy && <Loader2 size={15} className="animate-spin" />}Đăng chương</button></div>
        </div>
      </div>
    </Modal>
  );
}

function ImportInto({ open, init, book, volumes, onClose, onDone }) {
  const { toast } = useApp();
  const [file, setFile] = useState(null);
  const [vol, setVol] = useState({ v: '', name: '' });
  const [busy, setBusy] = useState(false);
  const last = useRef(null);
  if (open && last.current !== init) { last.current = init; setFile(null); setVol({ v: init?.volume || '', name: '' }); }
  if (!open && last.current) last.current = null;
  const go = async () => {
    setBusy(true);
    try {
      const volume = vol.v === '__new' ? vol.name.trim() || null : vol.v || null;
      await api.upload('/books/import', file, { title: `${book.title} (nhập thêm)`, autoTranslate: 'false', asWork: { origin: book.origin || 'own', merge_into: book.id, merge_volume: volume } });
      toast('Đang đọc file — các chương mới sẽ nối vào cuối truyện', 'success'); setFile(null); onDone();
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Nhập chương từ file" subtitle="TXT, DOCX, EPUB hoặc PDF. App tự tách chương theo tiêu đề và giữ nguyên chữ." width="max-w-lg">
      <div className="space-y-4 p-5 sm:p-6">
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-solid/50 px-4 py-8 text-center hover:border-accent/50">
          <FileUp size={22} className="text-accent" />
          <span className="max-w-full truncate text-sm font-medium">{file ? file.name : 'Chọn file'}</span>
          <span className="text-xs text-muted">Chương mới được thêm vào cuối truyện</span>
          <input type="file" accept={ACCEPT} className="hidden" onChange={(e) => setFile(e.target.files[0] || null)} />
        </label>
        <Field label="Đưa vào tập"><VolumeSelect volumes={volumes} value={vol.v} onChange={(v, name) => setVol({ v, name: name ?? vol.name })} /></Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button className="btn-ghost" onClick={onClose}>Huỷ</button><button className="btn-primary" disabled={!file || busy} onClick={go}>{busy && <Loader2 size={15} className="animate-spin" />}Nhập</button></div>
      </div>
    </Modal>
  );
}
