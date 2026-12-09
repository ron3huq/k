import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { diffWords } from 'diff';
import { ArrowLeft, Save, Bold, Italic, Heading, Pilcrow, ImagePlus, Trash2, ArrowUp, ArrowDown, Languages, History, Columns3, Wand2, Undo2, Flag, Plus, BookOpen, Sparkles, MessagesSquare, ListTree, ShieldCheck, Loader2, Check, X, ChevronDown, FilePlus2 } from 'lucide-react';
import { api, onEvent } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';
import { useHotkey } from '../lib/hooks.js';
import { safeHtml, plain, wordsOf } from '../lib/text.js';
import { Modal, Segmented, Media, Popover } from '../components/ui.jsx';
import { SidePanel } from '../components/ReaderPanels.jsx';

const AI_CMDS = [
  ['smooth', 'Làm mượt câu văn'], ['shorten', 'Rút gọn'], ['expand', 'Mở rộng, thêm chi tiết'], ['formal', 'Văn phong trang trọng'],
  ['humor', 'Hài hước hơn'], ['dark', 'U tối hơn'], ['romantic', 'Lãng mạn hơn'], ['spellcheck', 'Kiểm tra chính tả & ngữ pháp'], ['synonyms', 'Gợi ý từ đồng nghĩa'],
];
let tmpId = 0;

/** One editable paragraph. Uncontrolled contentEditable: we only read innerHTML on input. */
function EditableBlock({ block, onChange, onFocus, active, placeholder }) {
  const ref = useRef();
  useEffect(() => { if (ref.current && ref.current.innerHTML !== block.text) ref.current.innerHTML = block.text || ''; }, [block.text, block.key]); // eslint-disable-line
  const Tag = block.type === 'h' ? 'h3' : 'p';
  return (
    <Tag ref={ref} contentEditable suppressContentEditableWarning data-key={block.key} data-placeholder={placeholder}
      onInput={(e) => onChange(e.currentTarget.innerHTML)} onFocus={onFocus}
      className={`relative rounded-md px-2 py-1 outline-none transition empty:before:text-muted/50 empty:before:content-[attr(data-placeholder)] ${block.type === 'h' ? 'mt-8 text-[1.15em] font-semibold' : ''} ${active ? 'bg-accent/[.06] ring-1 ring-accent/25' : 'hover:bg-ink/[.025]'}`} />
  );
}

export default function Editor({ studio = false }) {
  const { bookId, chapterId } = useParams();
  const nav = useNavigate();
  const { toast, reader } = useApp();
  const [book, setBook] = useState(null);
  const [ch, setCh] = useState(null);
  const [lang, setLang] = useState('vi');
  const [blocks, setBlocks] = useState([]);
  const [title, setTitle] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [active, setActive] = useState(null);
  const [compare, setCompare] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [assist, setAssist] = useState(null);
  const [retr, setRetr] = useState(null);
  const [undo, setUndo] = useState([]);
  const [panel, setPanel] = useState(studio);
  const fileRef = useRef();
  const isOriginal = book?.kind === 'original';

  const load = useCallback(async () => {
    const [b, c] = await Promise.all([api.get(`/books/${bookId}`), api.get(`/chapters/${chapterId}`)]);
    setBook(b); setCh(c);
    const col = b.kind === 'original' ? 'vi' : lang;
    setTitle((col === 'en' ? c.title_en : c.title_vi) || c.title);
    setBlocks(c.blocks.map((x) => ({ key: `b${x.id}`, id: x.id, type: x.type, text: x.type === 'img' ? null : (x[col] ?? ''), src: x.src, ai: x[`${col}_ai`], orig: x.src, meta: x.meta })));
    setDirty(false);
  }, [bookId, chapterId, lang]);
  useEffect(() => { load().catch((e) => toast(e.message, 'error')); }, [load]); // eslint-disable-line

  // retranslated paragraphs come back through SSE
  useEffect(() => onEvent((e) => {
    if (e.type === 'retranslated' && e.data.chapterId === Number(chapterId)) {
      api.get(`/chapters/${chapterId}`).then((c) => {
        setBlocks((bs) => bs.map((b) => { const n = c.blocks.find((x) => x.id === b.id); return n && e.data.blockIds?.includes(b.id) ? { ...b, text: n[lang] ?? '', pending: false } : { ...b, pending: false }; }));
        toast('Đã có bản dịch lại', 'success');
      });
    }
  }), [chapterId, lang, toast]);

  // warn on leave with unsaved changes
  useEffect(() => { const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [dirty]);

  const update = (key, patch) => { setBlocks((bs) => bs.map((b) => (b.key === key ? { ...b, ...patch } : b))); setDirty(true); };
  const move = (key, d) => { setBlocks((bs) => { const i = bs.findIndex((b) => b.key === key); const j = i + d; if (j < 0 || j >= bs.length) return bs; const n = [...bs]; [n[i], n[j]] = [n[j], n[i]]; return n; }); setDirty(true); };
  const remove = (key) => { setBlocks((bs) => bs.filter((b) => b.key !== key)); setDirty(true); };
  const insertAfter = (key, block) => { setBlocks((bs) => { const i = key ? bs.findIndex((b) => b.key === key) : bs.length - 1; const n = [...bs]; n.splice(i + 1, 0, block); return n; }); setDirty(true); };
  const newPara = (text = '') => ({ key: `n${++tmpId}`, type: 'p', text, src: '' });

  const save = async (label) => {
    setSaving(true);
    try {
      await api.put(`/chapters/${chapterId}`, { lang: isOriginal ? 'vi' : lang, title, label, blocks: blocks.map((b) => ({ id: b.id, type: b.type, text: b.text, src: b.type === 'img' ? b.src : b.src, meta: b.meta })) });
      setDirty(false); toast(label ? `Đã lưu mốc “${label}”` : 'Đã lưu', 'success');
      await load();
    } catch (e) { toast(e.message, 'error'); } finally { setSaving(false); }
  };
  useHotkey('mod+s', () => save());
  useHotkey('mod+b', () => document.execCommand('bold'));
  useHotkey('mod+i', () => document.execCommand('italic'));

  const uploadImage = async (file) => {
    let r; try { r = await api.upload(`/chapters/${chapterId}/images`, file); } catch (e) { return toast(e.message, 'error'); }
    insertAfter(active, { key: `n${++tmpId}`, type: 'img', src: r.src });
  };

  const activeBlock = blocks.find((b) => b.key === active);
  const runAssist = async (command, instruction = '') => {
    if (!activeBlock || activeBlock.type === 'img') return toast('Hãy đặt con trỏ vào một đoạn văn trước');
    const selection = window.getSelection()?.toString();
    const text = selection && selection.length > 3 ? selection : plain(activeBlock.text);
    setAssist({ command, loading: true, text, key: activeBlock.key, partial: !!(selection && selection.length > 3) });
    const i = blocks.indexOf(activeBlock);
    const context = blocks.slice(Math.max(0, i - 3), i + 3).filter((b) => b.type !== 'img').map((b) => plain(b.text)).join('\n');
    try {
      const r = await api.post('/assist', { command, instruction, text, context, bookId: Number(bookId) });
      setAssist((a) => ({ ...a, loading: false, result: r.result }));
    } catch (e) { setAssist((a) => ({ ...a, loading: false, error: e.message })); }
  };
  const applyAssist = (newText) => {
    const b = blocks.find((x) => x.key === assist.key);
    setUndo((u) => [...u, { key: b.key, text: b.text }]);
    const next = assist.partial ? b.text.replace(assist.text, newText) : safeHtml(newText).replace(/\n/g, '<br>');
    update(b.key, { text: next.includes(assist.text) || !assist.partial ? next : `${b.text} ${newText}` });
    setAssist(null);
  };
  const doUndo = () => { const last = undo.at(-1); if (!last) return; update(last.key, { text: last.text }); setUndo((u) => u.slice(0, -1)); };

  const retranslate = async () => {
    if (dirty) await save('Trước khi dịch lại đoạn');
    await api.post('/blocks/retranslate', { bookId: Number(bookId), chapterId: Number(chapterId), blockIds: retr.ids, target: lang, instruction: retr.instruction });
    setBlocks((bs) => bs.map((b) => (retr.ids.includes(b.id) ? { ...b, pending: true } : b)));
    setRetr(null); toast('Đang dịch lại…');
  };

  const words = useMemo(() => blocks.reduce((s, b) => s + (b.type === 'img' ? 0 : wordsOf(b.text || '')), 0), [blocks]);
  if (!book || !ch) return <div className="flex h-full items-center justify-center"><Loader2 className="animate-spin text-muted" /></div>;

  return (
    <div className="flex h-full flex-col">
      {/* top bar */}
      <header className="glass mx-3 mt-3 flex items-center gap-2 overflow-x-auto rounded-2xl px-3 py-2 shadow-soft no-scrollbar">
        <button className="icon-btn" onClick={() => { if (!dirty || confirm('Bỏ các thay đổi chưa lưu?')) nav(isOriginal ? '/studio' : `/read/${bookId}/${chapterId}`); }}><ArrowLeft size={18} /></button>
        <div className="min-w-0">
          <div className="eyebrow">{isOriginal ? 'Xưởng viết' : 'Chế độ biên tập'}</div>
          <div className="truncate text-sm font-medium">{book.title_vi || book.title}</div>
        </div>
        <ChapterPicker book={book} current={Number(chapterId)} onPick={(id) => { if (!dirty || confirm('Bỏ các thay đổi chưa lưu?')) nav(`/${isOriginal ? 'write' : 'edit'}/${bookId}/${id}`); }} onAdd={isOriginal ? async () => { const r = await api.post('/chapters', { book_id: Number(bookId), title: `Chương ${book.chapterList.length + 1}`, after_idx: ch.idx }); nav(`/write/${bookId}/${r.id}`); } : null} />
        <div className="mx-2 h-6 w-px bg-line" />
        <button className="icon-btn" title="In đậm (Ctrl+B)" onMouseDown={(e) => { e.preventDefault(); document.execCommand('bold'); }}><Bold size={16} /></button>
        <button className="icon-btn" title="In nghiêng (Ctrl+I)" onMouseDown={(e) => { e.preventDefault(); document.execCommand('italic'); }}><Italic size={16} /></button>
        <button className="icon-btn" title="Đổi tiêu đề/đoạn" onClick={() => activeBlock && activeBlock.type !== 'img' && update(activeBlock.key, { type: activeBlock.type === 'h' ? 'p' : 'h' })}>{activeBlock?.type === 'h' ? <Pilcrow size={16} /> : <Heading size={16} />}</button>
        <button className="icon-btn" title="Chèn ảnh" onClick={() => fileRef.current.click()}><ImagePlus size={16} /></button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { if (e.target.files[0]) uploadImage(e.target.files[0]); e.target.value = ''; }} />
        <AiMenu onRun={runAssist} ready={!!activeBlock && activeBlock.type !== 'img'} />
        {undo.length > 0 && <button className="btn-ghost text-xs" onClick={doUndo}><Undo2 size={14} />Hoàn tác AI</button>}
        <div className="flex-1" />
        {!isOriginal && book.targets.includes('en') && <Segmented value={lang} onChange={(v) => { if (!dirty || confirm('Bỏ các thay đổi chưa lưu?')) setLang(v); }} options={[{ value: 'vi', label: 'Tiếng Việt' }, { value: 'en', label: 'English' }]} />}
        {!isOriginal && <button className={`btn-ghost ${compare ? 'bg-accent/10 text-accent' : ''}`} onClick={() => setCompare(!compare)}><Columns3 size={15} />So sánh</button>}
        <button className="btn-ghost" onClick={() => setHistoryOpen(true)}><History size={15} />Lịch sử</button>
        {isOriginal && <button className={`btn-ghost ${panel ? 'bg-accent/10 text-accent' : ''}`} onClick={() => setPanel(!panel)}><Sparkles size={15} />Trợ lý</button>}
        <span className="text-xs tabular-nums text-muted">{words.toLocaleString('vi-VN')} từ</span>
        <button className="btn-primary" disabled={saving || !dirty} onClick={() => save()}>{saving ? <Loader2 size={14} className="animate-spin" /> : dirty ? <Save size={14} /> : <Check size={14} />}{dirty ? 'Lưu' : 'Đã lưu'}</button>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className={`mx-2 my-6 rounded-[2rem] border border-line bg-solid/[.88] px-6 pb-24 pt-12 shadow-soft backdrop-blur-2xl sm:mx-auto md:px-12 ${compare ? 'max-w-[1400px]' : 'max-w-[46em]'}`}>
            <input value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} placeholder="Tiêu đề chương"
              className="mb-10 w-full bg-transparent text-center font-display text-4xl outline-none placeholder:text-muted/40" />
            {compare && <div className="mb-3 grid grid-cols-3 gap-6 text-xs font-medium uppercase tracking-wider text-muted"><div>Nguyên văn</div><div>Bản dịch AI gốc (khoá)</div><div>Bản của bạn</div></div>}
            <div className="prose-reader font-body" style={{ fontSize: Math.min(reader.fontSize, 19), lineHeight: reader.lineHeight }}>
              {blocks.map((b, i) => (
                <div key={b.key} className={`group relative ${compare ? 'grid grid-cols-3 gap-6 border-b border-line/50 py-2' : ''}`}>
                  {compare && (b.type === 'img' ? <div /> : <div className="text-[.88em] text-muted" dangerouslySetInnerHTML={{ __html: safeHtml(b.orig) }} />)}
                  {compare && (b.type === 'img' ? <div /> : <AiDiff ai={b.ai} cur={b.text} />)}
                  {b.type === 'img' ? (
                    <figure className={`relative my-6 ${active === b.key ? 'ring-2 ring-accent/40' : ''} rounded-xl`} onClick={() => setActive(b.key)}>
                      <Media src={b.src} className="mx-auto max-h-[60vh] rounded-xl" />
                    </figure>
                  ) : (
                    <div className="relative">
                      <EditableBlock block={b} active={active === b.key} onFocus={() => setActive(b.key)} placeholder={i === 0 ? 'Bắt đầu viết…' : ''} onChange={(html) => update(b.key, { text: html })} />
                      {b.pending && <div className="absolute inset-0 flex items-center justify-center rounded-md bg-solid/70 text-xs text-muted backdrop-blur-[1px]"><Loader2 size={14} className="mr-2 animate-spin" />Đang dịch lại…</div>}
                    </div>
                  )}
                  {/* block tools */}
                  <div className={`absolute -left-12 top-1 flex flex-col gap-0.5 transition ${active === b.key ? 'z-20 opacity-100' : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:z-20 group-hover:opacity-100'}`}>
                    <button className="icon-btn h-7 w-7" title="Lên" onClick={() => move(b.key, -1)}><ArrowUp size={13} /></button>
                    <button className="icon-btn h-7 w-7" title="Xuống" onClick={() => move(b.key, 1)}><ArrowDown size={13} /></button>
                    <button className="icon-btn h-7 w-7" title="Thêm đoạn bên dưới" onClick={() => insertAfter(b.key, newPara())}><Plus size={13} /></button>
                    {!isOriginal && b.id && b.type !== 'img' && <button className="icon-btn h-7 w-7" title="Dịch lại đoạn này" onClick={() => setRetr({ ids: [b.id], instruction: '' })}><Languages size={13} /></button>}
                    <button className="icon-btn h-7 w-7 hover:text-red-500" title="Xoá" onClick={() => remove(b.key)}><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
            </div>
            <button className="btn-ghost mt-6 text-muted" onClick={() => insertAfter(null, newPara())}><Plus size={14} />Thêm đoạn</button>
          </div>
        </div>
        {isOriginal && <AnimatePresence>{panel && <StudioPanel book={book} ch={ch} blocks={blocks} onInsert={(text) => { const paras = text.split(/\n{2,}|\n/).map((t) => t.trim()).filter(Boolean); setBlocks((bs) => { const i = active ? bs.findIndex((b) => b.key === active) : bs.length - 1; const n = [...bs]; n.splice(i + 1, 0, ...paras.map((t) => newPara(safeHtml(t)))); return n; }); setDirty(true); toast('Đã chèn vào bản thảo', 'success'); }} />}</AnimatePresence>}
      </div>

      <HistoryPanel open={historyOpen} onClose={() => setHistoryOpen(false)} chapterId={chapterId} lang={isOriginal ? 'vi' : lang} current={blocks} onSnapshot={async (label) => { if (dirty) await save(label); else { await api.post(`/chapters/${chapterId}/versions`, { lang, label }); toast('Đã tạo mốc', 'success'); } }} onRestored={() => { load(); toast('Đã khôi phục phiên bản', 'success'); }} />

      <Modal open={!!assist} onClose={() => setAssist(null)} title={AI_CMDS.find((c) => c[0] === assist?.command)?.[1] || 'Trợ lý biên tập'} subtitle="Gợi ý của AI — chỉ áp dụng khi bạn bấm chấp nhận." width="max-w-2xl">
        {assist && <div className="space-y-4 p-6">
          <div className="rounded-xl bg-ink/[.03] p-3 font-body text-sm text-muted">{assist.text}</div>
          {assist.loading ? <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className="shimmer h-3 rounded" />)}</div>
            : assist.error ? <div className="text-sm text-red-500">{assist.error}</div>
              : <AssistResult command={assist.command} result={assist.result} original={assist.text} onApply={applyAssist} />}
        </div>}
      </Modal>
      <Modal open={!!retr} onClose={() => setRetr(null)} title="Dịch lại đoạn" subtitle="Bản AI gốc được khoá lại để đối chiếu; phiên bản hiện tại được lưu vào lịch sử." width="max-w-md">
        {retr && <div className="space-y-3 p-6">
          <div className="flex flex-wrap gap-1.5">{['Hài hước hơn', 'Trang trọng hơn', 'Mượt và giàu cảm xúc hơn', 'Sát nghĩa gốc hơn', 'Lời thoại đời thường hơn'].map((s) => <button key={s} className="chip" onClick={() => setRetr({ ...retr, instruction: s })}>{s}</button>)}</div>
          <textarea className="input h-20" placeholder="Chỉ dẫn thêm (tuỳ chọn)…" value={retr.instruction} onChange={(e) => setRetr({ ...retr, instruction: e.target.value })} />
          <div className="flex justify-end"><button className="btn-accent" onClick={retranslate}><Languages size={14} />Dịch lại</button></div>
        </div>}
      </Modal>
    </div>
  );
}

function ChapterPicker({ book, current, onPick, onAdd }) {
  const [open, setOpen] = useState(false);
  const btn = useRef(null);
  const c = book.chapterList.find((x) => x.id === current);
  return (
    <>
      <button ref={btn} className="btn-ghost min-w-0 max-w-[260px] shrink" aria-expanded={open} onClick={() => setOpen(!open)}><span className="truncate">{c?.title_vi || c?.title}</span><ChevronDown size={14} className="shrink-0" /></button>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} width={340}>
        {book.chapterList.map((x, i) => <button key={x.id} onClick={() => { setOpen(false); onPick(x.id); }} className={`block w-full truncate rounded-lg px-3 py-2 text-left text-sm hover:bg-ink/5 ${x.id === current ? 'font-semibold text-accent' : ''}`}>{i + 1}. {x.title_vi || x.title}</button>)}
        {onAdd && <button onClick={() => { setOpen(false); onAdd(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-accent hover:bg-accent/10"><FilePlus2 size={14} />Thêm chương mới</button>}
      </Popover>
    </>
  );
}

function AiMenu({ onRun, ready }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const btn = useRef(null);
  return (
    <>
      <button ref={btn} className="btn-ghost shrink-0" data-testid="ai-menu" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}><Wand2 size={15} />Trợ lý AI<ChevronDown size={13} /></button>
      <Popover anchor={btn} open={open} onClose={() => setOpen(false)} width={300}>
        <div onMouseDown={(e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); }}>
          {!ready && <p className="mx-1 mb-1 rounded-lg bg-accent/10 px-3 py-2 text-xs leading-relaxed text-ink/80">Bấm vào một đoạn văn trong chương trước, rồi chọn việc cho AI làm với đoạn đó.</p>}
          {AI_CMDS.map(([k, l]) => <button key={k} disabled={!ready} onClick={() => { setOpen(false); onRun(k); }} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-ink/5">{l}</button>)}
          <form className="mt-1 border-t border-line p-2" onSubmit={(e) => { e.preventDefault(); if (custom.trim() && ready) { setOpen(false); onRun('custom', custom); setCustom(''); } }}>
            <input className="input py-1.5 text-sm" disabled={!ready} placeholder="Lệnh tuỳ ý, vd: “viết lại theo ngôi thứ nhất”" value={custom} onChange={(e) => setCustom(e.target.value)} />
          </form>
        </div>
      </Popover>
    </>
  );
}

function AiDiff({ ai, cur }) {
  if (!ai) return <div className="text-[.88em] italic text-muted/60">(chưa có bản AI)</div>;
  const parts = diffWords(plain(ai), plain(cur || ''));
  if (parts.length === 1 && !parts[0].added && !parts[0].removed) return <div className="text-[.88em] text-muted">{plain(ai)}</div>;
  return <div className="text-[.88em]">{parts.map((p, i) => <span key={i} className={p.added ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : p.removed ? 'bg-rose-500/15 text-rose-700 line-through dark:text-rose-300' : 'text-muted'}>{p.value}</span>)}</div>;
}

function AssistResult({ command, result, original, onApply }) {
  if (command === 'spellcheck') {
    const issues = result?.issues || result?.errors || [];
    return (
      <div className="space-y-2">
        {!issues.length && <div className="text-sm text-emerald-600">Không phát hiện lỗi.</div>}
        {issues.map((it, i) => <div key={i} className="flex items-start justify-between gap-3 rounded-lg border border-line p-3 text-sm"><div><span className="text-rose-500 line-through">{it.wrong || it.original}</span> → <b className="text-emerald-600">{it.right || it.fix}</b><div className="text-xs text-muted">{it.reason || it.explanation}</div></div></div>)}
        {result?.corrected && <div className="flex justify-end"><button className="btn-primary" onClick={() => onApply(result.corrected)}><Check size={14} />Áp dụng bản đã sửa</button></div>}
        {result?.raw && <pre className="whitespace-pre-wrap text-sm">{result.raw}</pre>}
      </div>
    );
  }
  if (command === 'synonyms') {
    const opts = result?.options || [];
    return <div className="space-y-2">{opts.map((o, i) => <button key={i} onClick={() => onApply(o.text)} className="flex w-full items-baseline justify-between gap-3 rounded-lg border border-line px-3 py-2 text-left text-sm hover:border-accent/50"><b className="font-body">{o.text}</b><span className="text-xs text-muted">{o.nuance}</span></button>)}{result?.raw && <pre className="whitespace-pre-wrap text-sm">{result.raw}</pre>}</div>;
  }
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-accent/30 bg-accent/[.04] p-4 font-body text-[15px] leading-relaxed">{diffWords(original, result).map((p, i) => <span key={i} className={p.added ? 'bg-emerald-500/15' : p.removed ? 'text-muted line-through opacity-60' : ''}>{p.value}</span>)}</div>
      <div className="flex justify-end gap-2"><button className="btn-primary" onClick={() => onApply(result)}><Check size={14} />Chấp nhận</button></div>
    </div>
  );
}

function HistoryPanel({ open, onClose, chapterId, lang, current, onSnapshot, onRestored }) {
  const [list, setList] = useState([]);
  const [view, setView] = useState(null);
  const [label, setLabel] = useState('');
  const reload = useCallback(() => api.get(`/chapters/${chapterId}/versions`).then((l) => setList(l.filter((v) => v.lang === lang))), [chapterId, lang]);
  useEffect(() => { if (open) reload(); }, [open, reload]);
  const curText = current.filter((b) => b.type !== 'img').map((b) => plain(b.text)).join('\n\n');
  return (
    <>
      <SidePanel open={open} onClose={onClose} side="right" title="Lịch sử phiên bản" width="w-[400px]">
        <form className="mb-4 flex gap-2" onSubmit={async (e) => { e.preventDefault(); await onSnapshot(label || 'Mốc đánh dấu'); setLabel(''); reload(); }}>
          <input className="input py-1.5 text-sm" placeholder="Tên mốc, vd: “Bản gửi biên tập”" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button className="btn-primary shrink-0"><Flag size={14} />Tạo mốc</button>
        </form>
        <div className="space-y-1">
          {!list.length && <div className="py-10 text-center text-sm text-muted">Chưa có phiên bản nào. Mỗi lần lưu, phiên bản trước sẽ xuất hiện ở đây.</div>}
          {list.map((v) => (
            <button key={v.id} onClick={async () => setView(await api.get(`/versions/${v.id}`))} className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-ink/5">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${v.is_snapshot ? 'bg-accent' : 'bg-line'}`} />
              <span className="min-w-0 flex-1"><span className={`block truncate text-sm ${v.is_snapshot ? 'font-medium' : ''}`}>{v.label || 'Tự động lưu'}</span><span className="text-xs text-muted">{new Date(`${v.created_at}Z`).toLocaleString('vi-VN')}</span></span>
            </button>
          ))}
        </div>
      </SidePanel>
      <Modal open={!!view} onClose={() => setView(null)} title={view?.label || 'Phiên bản'} subtitle="So sánh với bản hiện tại: xanh = có trong bản hiện tại, đỏ = chỉ có trong phiên bản cũ." width="max-w-4xl">
        {view && <div className="p-6">
          <div className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-line p-4 font-body text-[15px] leading-relaxed">
            {diffWords(view.content.blocks.filter((b) => b.type !== 'img').map((b) => plain(b.text || '')).join('\n\n'), curText).map((p, i) => <span key={i} className={p.added ? 'bg-emerald-500/15' : p.removed ? 'bg-rose-500/15 line-through' : ''}>{p.value}</span>)}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn-outline" onClick={() => setView(null)}>Đóng</button>
            <button className="btn-primary" onClick={async () => { await api.post(`/versions/${view.id}/restore`); setView(null); onClose(); onRestored(); }}><Undo2 size={14} />Khôi phục phiên bản này</button>
          </div>
        </div>}
      </Modal>
    </>
  );
}

/** Writing Studio assistant: every AI output is a distinct suggestion card, inserted only on click. */
function StudioPanel({ book, ch, blocks, onInsert }) {
  const [tab, setTab] = useState('continue');
  const [busy, setBusy] = useState(false);
  const [cards, setCards] = useState([]);
  const [form, setForm] = useState({ hint: '', length: 350, a: '', b: '', situation: '' });
  const run = async (action, body, label) => {
    setBusy(true);
    try {
      const r = await api.post(`/studio/${book.id}/${action}`, body);
      setCards((c) => [{ id: Date.now(), action, label, result: r.result }, ...c]);
    } catch (e) { setCards((c) => [{ id: Date.now(), action, label, error: e.message }, ...c]); } finally { setBusy(false); }
  };
  const currentText = blocks.filter((b) => b.type !== 'img').map((b) => plain(b.text)).join('\n\n');
  return (
    <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} className="flex w-[400px] shrink-0 flex-col border-l border-line bg-surface">
      <div className="flex gap-1 border-b border-line p-2 text-sm">
        {[['continue', 'Viết tiếp', Sparkles], ['dialogue', 'Hội thoại', MessagesSquare], ['world', 'Thế giới', BookOpen], ['check', 'Kiểm tra', ShieldCheck]].map(([k, l, I]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 ${tab === k ? 'bg-ink/[.06] font-medium' : 'text-muted hover:bg-ink/5'}`}><I size={14} />{l}</button>
        ))}
      </div>
      <div className="space-y-3 border-b border-line p-4">
        {tab === 'continue' && <>
          <textarea className="input h-20 text-sm" placeholder="Hướng đi bạn muốn (tuỳ chọn), vd: “nhân vật chính phát hiện lá thư”" value={form.hint} onChange={(e) => setForm({ ...form, hint: e.target.value })} />
          <div className="flex items-center gap-2"><select className="input py-1.5 text-sm" value={form.length} onChange={(e) => setForm({ ...form, length: Number(e.target.value) })}>{[150, 350, 700, 1200].map((n) => <option key={n} value={n}>~{n} từ</option>)}</select>
            <button className="btn-accent shrink-0" disabled={busy} onClick={() => run('continue', { chapterId: ch.id, currentText, hint: form.hint, length: form.length }, 'Gợi ý viết tiếp')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}Gợi ý</button></div>
        </>}
        {tab === 'dialogue' && <>
          <div className="grid grid-cols-2 gap-2"><input className="input py-1.5 text-sm" placeholder="Nhân vật 1" value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })} /><input className="input py-1.5 text-sm" placeholder="Nhân vật 2" value={form.b} onChange={(e) => setForm({ ...form, b: e.target.value })} /></div>
          <textarea className="input h-16 text-sm" placeholder="Tình huống…" value={form.situation} onChange={(e) => setForm({ ...form, situation: e.target.value })} />
          <button className="btn-accent w-full" disabled={busy || !form.a || !form.b} onClick={() => run('dialogue', form, `Hội thoại: ${form.a} & ${form.b}`)}>{busy ? <Loader2 size={14} className="animate-spin" /> : <MessagesSquare size={14} />}Gợi ý hội thoại</button>
        </>}
        {tab === 'world' && <>
          <p className="text-xs text-muted">Tổng hợp Sổ tay thế giới (nhân vật, bối cảnh, dòng thời gian) từ các chương đã viết. Quản lý chi tiết trong trang Xưởng viết.</p>
          <button className="btn-accent w-full" disabled={busy} onClick={() => run('worldbible', {}, 'Sổ tay thế giới')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ListTree size={14} />}Tổng hợp</button>
        </>}
        {tab === 'check' && <>
          <p className="text-xs text-muted">Rà soát mâu thuẫn trong toàn bộ tác phẩm (màu mắt, tuổi, mốc thời gian, nhân vật…).</p>
          <button className="btn-accent w-full" disabled={busy} onClick={() => run('consistency', {}, 'Kiểm tra nhất quán')}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}Kiểm tra</button>
        </>}
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {!cards.length && <div className="py-10 text-center text-xs text-muted">Các gợi ý của AI sẽ hiện ở đây dưới dạng thẻ riêng — không bao giờ tự chèn vào bản thảo của bạn.</div>}
        {cards.map((c) => (
          <div key={c.id} className="rounded-xl border border-dashed border-accent/40 bg-accent/[.04] p-3">
            <div className="mb-2 flex items-center justify-between"><span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent"><Sparkles size={12} />AI gợi ý · {c.label}</span><button className="icon-btn h-6 w-6" onClick={() => setCards((cs) => cs.filter((x) => x.id !== c.id))}><X size={12} /></button></div>
            {c.error && <div className="text-sm text-red-500">{c.error}</div>}
            {c.action === 'continue' && c.result && <><p className="whitespace-pre-line font-body text-sm leading-relaxed">{c.result}</p><button className="btn-primary mt-3 w-full" onClick={() => onInsert(c.result)}><Plus size={14} />Chèn vào bản thảo</button></>}
            {c.action === 'dialogue' && (c.result?.options || []).map((o, i) => <div key={i} className="mb-3 border-b border-line pb-3 last:border-0"><div className="mb-1 text-xs font-medium">{o.angle}</div><p className="whitespace-pre-line font-body text-sm">{o.dialogue}</p><button className="btn-outline mt-2 w-full text-xs" onClick={() => onInsert(o.dialogue)}><Plus size={12} />Chèn hướng này</button></div>)}
            {c.action === 'worldbible' && c.result && <pre className="whitespace-pre-wrap font-body text-sm">{c.result}</pre>}
            {c.action === 'consistency' && c.result && <div className="space-y-2">{!(c.result.issues || []).length && <div className="text-sm text-emerald-600">Không phát hiện mâu thuẫn.</div>}{(c.result.issues || []).map((it, i) => <div key={i} className="rounded-lg bg-surface p-2 text-sm"><span className={`chip mr-1 ${it.severity === 'cao' ? 'text-rose-600' : ''}`}>{it.severity}</span>Ch. {(it.chapters || []).join(', ')}: {it.description}<div className="mt-1 text-xs text-muted">→ {it.suggestion}</div></div>)}</div>}
            {c.result?.raw && <pre className="whitespace-pre-wrap text-sm">{c.result.raw}</pre>}
          </div>
        ))}
      </div>
    </motion.aside>
  );
}
