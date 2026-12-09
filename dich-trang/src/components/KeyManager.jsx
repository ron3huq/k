import { useState } from 'react';
import { Check, ExternalLink, Loader2, Plus, X, AlertTriangle, KeyRound } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/store.jsx';

/** What a valid key of each service looks like, to catch a key pasted into the wrong box. */
export const KEY_SHAPE = {
  gemini: { prefix: 'AIza', example: 'AIzaSy…' },
  groq: { prefix: 'gsk_', example: 'gsk_…' },
  openrouter: { prefix: 'sk-or-', example: 'sk-or-v1-…' },
  anthropic: { prefix: 'sk-ant-', example: 'sk-ant-…' },
  openai: { prefix: 'sk-', example: 'sk-…' },
  cerebras: { prefix: 'csk-', example: 'csk-…' },
};
const mask = (k) => `${k.slice(0, 6)}…${k.slice(-4)}`;
const split = (s) => [...new Set(String(s).split(/[\s,;]+/).map((x) => x.trim()).filter((x) => x.length >= 8))];

/**
 * Paste one or many keys → each is tested separately → only the working ones are saved.
 * Saved keys are listed (masked) with a remove button.
 */
export default function KeyManager({ provider, keys = [], onChange, compact = false }) {
  const { toast } = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);
  const shape = KEY_SHAPE[provider.id];
  const pasted = split(text);
  const wrongShape = shape ? pasted.filter((k) => !k.startsWith(shape.prefix)) : [];

  const add = async () => {
    const fresh = pasted.filter((k) => !keys.includes(k));
    if (!fresh.length) { toast(pasted.length ? 'Các key này đã có rồi' : 'Chưa dán key nào', 'info'); return; }
    setBusy(true); setResults(null);
    try {
      const r = await api.post(`/providers/${provider.id}/test`, { apiKey: fresh.join('\n') });
      const list = r.results?.length ? r.results.map((x, i) => ({ ...x, raw: fresh[i] })) : fresh.map((k) => ({ raw: k, key: mask(k), ok: false, error: r.error }));
      setResults(list);
      const good = list.filter((x) => x.ok).map((x) => x.raw);
      if (good.length) {
        await api.put('/settings', { providers: { [provider.id]: { addKeys: good } } });
        setText('');
        toast(`Đã thêm ${good.length} key ${provider.name}`, 'success');
        onChange?.();
      } else toast('Không key nào dùng được — xem lý do bên dưới', 'error');
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };
  const remove = async (k) => {
    await api.put('/settings', { providers: { [provider.id]: { apiKey: keys.filter((x) => x !== k).join('\n') } } });
    toast('Đã xoá key'); onChange?.();
  };

  return (
    <div className="min-w-0 space-y-3">
      {keys.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Key đã lưu">
          {keys.map((k) => (
            <li key={k} className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 py-1 pl-3 pr-1 text-xs">
              <Check size={12} className="shrink-0 text-emerald-600" /><span className="font-mono">{mask(k)}</span>
              <button className="flex h-6 w-6 items-center justify-center rounded-full text-muted hover:bg-ink/10 hover:text-rose-500" title="Xoá key này" onClick={() => remove(k)}><X size={13} /></button>
            </li>
          ))}
        </ul>
      )}
      <textarea
        className={`input min-h-0 resize-y font-mono text-sm ${compact ? 'h-20' : 'h-24'}`} spellCheck={false} autoComplete="off" data-testid={`keys-${provider.id}`}
        placeholder={`Dán key ${provider.name}${shape ? ` (dạng ${shape.example})` : ''} — nhiều key thì mỗi dòng một key`}
        value={text} onChange={(e) => { setText(e.target.value); setResults(null); }}
      />
      {wrongShape.length > 0 && (
        <p className="flex items-start gap-1.5 text-xs text-amber-600"><AlertTriangle size={13} className="mt-0.5 shrink-0" />
          <span>{wrongShape.length === 1 ? 'Key này' : `${wrongShape.length} key`} không giống key {provider.name} (key đúng bắt đầu bằng “{shape.prefix}”). Có thể bạn dán nhầm key của dịch vụ khác.</span></p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={!pasted.length || busy} onClick={add}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}{pasted.length > 1 ? `Kiểm tra & thêm ${pasted.length} key` : 'Kiểm tra & thêm key'}</button>
        {provider.keyUrl && <a className="btn-outline" href={provider.keyUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />Lấy key{provider.free ? ' miễn phí' : ''}</a>}
        {!keys.length && !pasted.length && <span className="flex items-center gap-1 text-xs text-muted"><KeyRound size={12} />Chưa có key</span>}
      </div>
      {results && (
        <ul className="space-y-1 text-xs">
          {results.map((r, i) => (
            <li key={i} className={`flex items-start gap-1.5 ${r.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
              {r.ok ? <Check size={13} className="mt-0.5 shrink-0" /> : <X size={13} className="mt-0.5 shrink-0" />}
              <span className="min-w-0 break-words"><span className="font-mono">{r.key}</span> — {r.ok ? (r.note || 'dùng được') : r.error}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
