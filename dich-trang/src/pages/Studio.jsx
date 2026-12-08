import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PenLine, Plus, Users, MapPin, Scroll, Clock, Trash2, Sparkles, Loader2, ListTree, ChevronRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { useFetch } from '../lib/hooks.js';
import { useApp } from '../lib/store.jsx';
import { BookCover, EmptyShelf, Modal, fmtNum } from '../components/ui.jsx';

const KINDS = [
  { id: 'character', label: 'Nhân vật', icon: Users, fields: [['age', 'Tuổi'], ['look', 'Ngoại hình'], ['personality', 'Tính cách'], ['relations', 'Quan hệ'], ['address', 'Cách xưng hô']] },
  { id: 'place', label: 'Địa danh', icon: MapPin, fields: [['description', 'Mô tả'], ['notes', 'Ghi chú']] },
  { id: 'rule', label: 'Luật lệ thế giới', icon: Scroll, fields: [['description', 'Nội dung']] },
  { id: 'event', label: 'Dòng thời gian', icon: Clock, fields: [['when', 'Thời điểm / chương'], ['description', 'Sự kiện']] },
];

export default function Studio() {
  const { data: books, reload } = useFetch('/books');
  const [creating, setCreating] = useState(false);
  const [sel, setSel] = useState(null);
  const nav = useNavigate();
  const originals = (books || []).filter((b) => b.kind === 'original');
  const current = originals.find((b) => b.id === sel) || originals[0];

  return (
    <div className="mx-auto max-w-6xl px-8 py-10">
      <div className="mb-10 flex items-end justify-between">
        <div><div className="eyebrow">Writing Studio</div><h1 className="mt-2 font-display text-4xl">Xưởng viết</h1><p className="mt-2 max-w-xl text-muted">Nơi bạn sáng tác tác phẩm của riêng mình. AI chỉ gợi ý — mọi chữ trong bản thảo đều do bạn quyết định.</p></div>
        <button className="btn-accent" onClick={() => setCreating(true)}><Plus size={16} />Tác phẩm mới</button>
      </div>
      {books && !originals.length && <EmptyShelf title="Trang giấy trắng đang chờ" text="Bắt đầu một câu chuyện mới — chương đầu tiên, sổ tay nhân vật, dàn ý chương hồi." action={<button className="btn-accent" onClick={() => setCreating(true)}><PenLine size={16} />Viết tác phẩm đầu tiên</button>} />}
      {originals.length > 0 && (
        <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
          <div className="space-y-2">
            {originals.map((b) => (
              <button key={b.id} onClick={() => setSel(b.id)} className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left transition ${current?.id === b.id ? 'bg-surface shadow-soft' : 'hover:bg-ink/5'}`}>
                <BookCover book={b} size="sm" className="w-12" />
                <div className="min-w-0"><div className="truncate font-medium">{b.title_vi || b.title}</div><div className="text-xs text-muted">{b.chapters} chương · {fmtNum(b.words)} từ</div></div>
              </button>
            ))}
          </div>
          {current && <WorkPanel key={current.id} book={current} onOpen={(chId) => nav(`/write/${current.id}/${chId}`)} reload={reload} />}
        </div>
      )}
      <NewWork open={creating} onClose={() => setCreating(false)} onCreated={(id, chId) => { setCreating(false); reload(); nav(`/write/${id}/${chId}`); }} />
    </div>
  );
}

function NewWork({ open, onClose, onCreated }) {
  const [f, setF] = useState({ title: '', author: '', genre: '', synopsis: '' });
  const create = async () => {
    const { id } = await api.post('/books/new', f);
    const b = await api.get(`/books/${id}`);
    onCreated(id, b.chapterList[0]?.id);
  };
  return (
    <Modal open={open} onClose={onClose} title="Tác phẩm mới" width="max-w-lg">
      <div className="space-y-3 p-6">
        <div><label className="label">Tên tác phẩm</label><input autoFocus className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3"><div><label className="label">Bút danh</label><input className="input" value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} /></div><div><label className="label">Thể loại</label><input className="input" placeholder="Kiếm hiệp, ngôn tình…" value={f.genre} onChange={(e) => setF({ ...f, genre: e.target.value })} /></div></div>
        <div><label className="label">Tóm tắt / ý tưởng</label><textarea className="input h-24" value={f.synopsis} onChange={(e) => setF({ ...f, synopsis: e.target.value })} /></div>
        <div className="flex justify-end"><button className="btn-accent" disabled={!f.title.trim()} onClick={create}><PenLine size={15} />Bắt đầu viết</button></div>
      </div>
    </Modal>
  );
}

function WorkPanel({ book, onOpen, reload }) {
  const { toast } = useApp();
  const { data: detail, reload: reloadDetail } = useFetch(`/books/${book.id}`);
  const { data: world, reload: reloadWorld } = useFetch(`/world/${book.id}`);
  const [tab, setTab] = useState('chapters');
  const [edit, setEdit] = useState(null);
  const [outline, setOutline] = useState({ idea: '', chapters: 10, busy: false, result: null });
  const addChapter = async () => { const r = await api.post('/chapters', { book_id: book.id, title: `Chương ${(detail?.chapterList.length || 0) + 1}` }); reload(); onOpen(r.id); };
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
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card p-6">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div><h2 className="font-display text-3xl">{book.title_vi || book.title}</h2><div className="mt-1 text-sm text-muted">{book.author || 'Chưa có bút danh'}</div></div>
        <div className="flex gap-2"><Link to={`/book/${book.id}`} className="btn-outline">Trang tác phẩm</Link><button className="btn-primary" onClick={addChapter}><Plus size={15} />Chương mới</button></div>
      </div>
      <div className="mb-5 flex gap-1 border-b border-line">
        {[['chapters', 'Chương'], ['world', 'Sổ tay thế giới'], ['outline', 'Dàn ý chương hồi']].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === k ? 'border-accent font-medium' : 'border-transparent text-muted hover:text-ink'}`}>{l}</button>)}
      </div>
      {tab === 'chapters' && (
        <div className="divide-y divide-line">
          {detail?.chapterList.map((c, i) => (
            <button key={c.id} onClick={() => onOpen(c.id)} className="group flex w-full items-center gap-4 py-3 text-left">
              <span className="w-8 font-display text-xl text-muted">{i + 1}</span>
              <span className="flex-1 truncate">{c.title_vi || c.title}</span>
              <span className="text-xs text-muted">{fmtNum(c.word_count)} từ</span>
              <ChevronRight size={16} className="text-muted transition group-hover:translate-x-1" />
            </button>
          ))}
        </div>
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
    </motion.div>
  );
}
