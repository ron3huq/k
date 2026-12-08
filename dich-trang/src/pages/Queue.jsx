import { Link } from 'react-router-dom';
import { Pause, Play, RotateCw, AlertTriangle, CheckCircle2, Clock, Loader2, KeyRound, Wallet } from 'lucide-react';
import { api } from '../lib/api.js';
import { useFetch, useLiveReload } from '../lib/hooks.js';
import { useApp } from '../lib/store.jsx';
import { ProgressRing, fmtNum } from '../components/ui.jsx';

const STATUS = {
  pending: ['Chờ dịch', Clock, 'text-muted'], processing: ['Đang dịch', Loader2, 'text-accent'], done: ['Xong', CheckCircle2, 'text-emerald-600'],
  waiting_quota: ['Tạm dừng — chờ nạp thêm', Wallet, 'text-amber-600'], waiting_auth: ['Cần API key hợp lệ', KeyRound, 'text-rose-600'],
  paused: ['Đã tạm dừng', Pause, 'text-muted'], failed: ['Lỗi — cần xem lại', AlertTriangle, 'text-rose-600'], cancelled: ['Đã huỷ', Pause, 'text-muted'],
};

export default function Queue() {
  const { toast } = useApp();
  const { data: q, reload } = useFetch('/queue');
  const { data: books, reload: reloadBooks } = useFetch('/books');
  const { data: logs, reload: reloadLogs } = useFetch('/logs');
  useLiveReload(() => { reload(); reloadLogs(); reloadBooks(); }, ['progress', 'job', 'queue', 'book', 'log'], 1500);
  if (!q) return <div className="p-10"><Loader2 className="animate-spin text-muted" /></div>;
  const title = (id) => { const b = books?.find((x) => x.id === id); return b ? b.title_vi || b.title : `#${id}`; };
  const waiting = (q.counts.waiting_quota || 0) + (q.counts.waiting_auth || 0);

  return (
    <div className="mx-auto max-w-5xl px-8 py-10">
      <div className="mb-8 flex items-end justify-between">
        <div><div className="eyebrow">Translation queue</div><h1 className="mt-2 font-display text-4xl">Hàng đợi dịch</h1>
          <p className="mt-2 max-w-xl text-muted">Hàng đợi được lưu trên ổ đĩa: tắt máy, mất mạng hay hết hạn mức đều không mất tiến độ — mọi thứ tự chạy tiếp.</p></div>
        <div className="flex gap-2">
          {waiting > 0 && <button className="btn-outline" onClick={async () => { const r = await api.post('/queue/retry'); toast(`Đã thử lại ${r.resumed} phần`); reload(); }}><RotateCw size={15} />Thử lại ngay</button>}
          {q.paused ? <button className="btn-accent" onClick={async () => { await api.post('/queue/resume'); reload(); }}><Play size={15} />Tiếp tục tất cả</button>
            : <button className="btn-outline" onClick={async () => { await api.post('/queue/pause'); reload(); }}><Pause size={15} />Tạm dừng tất cả</button>}
        </div>
      </div>
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[['processing', q.active], ['pending'], ['waiting_quota'], ['failed'], ['done']].map(([k, v]) => {
          const [label, Icon, cls] = STATUS[k];
          return <div key={k} className="card p-4"><div className={`flex items-center gap-1.5 text-xs ${cls}`}><Icon size={13} className={k === 'processing' && q.active ? 'animate-spin' : ''} />{label}</div><div className="mt-2 font-display text-3xl tabular-nums">{fmtNum(v ?? q.counts[k] ?? 0)}</div></div>;
        })}
      </div>
      {q.paused && <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">Hàng đợi đang tạm dừng theo yêu cầu của bạn.</div>}
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Tác phẩm đang dịch</h2>
      <div className="space-y-3">
        {!q.books.length && <div className="card p-8 text-center text-sm text-muted">Không có tác phẩm nào trong hàng đợi.</div>}
        {q.books.map((b) => (
          <div key={b.bookId} className="card flex items-center gap-5 p-4">
            {Object.entries(b.targets).map(([t, s]) => <ProgressRing key={t} value={s.percent} size={52}><span className="text-[10px] font-semibold uppercase">{t}</span></ProgressRing>)}
            <div className="min-w-0 flex-1">
              <Link to={`/book/${b.bookId}`} className="font-medium hover:text-accent">{title(b.bookId)}</Link>
              <div className="mt-0.5 text-xs text-muted">{Object.entries(b.targets).map(([t, s]) => `${t.toUpperCase()}: ${s.done || 0}/${s.total} phần (${s.percent}%)`).join(' · ')}{b.active && ' · đang chạy'}</div>
              {b.alert && <div className={`mt-1 text-xs ${STATUS[b.alert.status]?.[2]}`}>{STATUS[b.alert.status]?.[0]}: {b.alert.last_error}</div>}
            </div>
            <div className="flex gap-1">
              <button className="icon-btn" title="Tạm dừng" onClick={async () => { await api.post(`/books/${b.bookId}/pause`); reload(); }}><Pause size={16} /></button>
              <button className="icon-btn" title="Tiếp tục" onClick={async () => { await api.post(`/books/${b.bookId}/resume`); reload(); }}><Play size={16} /></button>
            </div>
          </div>
        ))}
      </div>
      <h2 className="mb-3 mt-10 text-sm font-semibold uppercase tracking-wider text-muted">Nhật ký</h2>
      <div className="card max-h-[420px] overflow-y-auto p-2 font-mono text-xs">
        {(logs || []).map((l) => (
          <div key={l.id} className="flex gap-3 rounded px-2 py-1 hover:bg-ink/5">
            <span className="shrink-0 text-muted">{new Date(`${l.created_at}Z`).toLocaleTimeString('vi-VN')}</span>
            <span className={`shrink-0 ${l.level === 'error' ? 'text-rose-500' : l.level === 'warn' ? 'text-amber-600' : 'text-muted'}`}>{l.level}</span>
            <span className="truncate">{l.book_id ? `[${title(l.book_id)}] ` : ''}{l.message}</span>
          </div>
        ))}
        {!logs?.length && <div className="p-6 text-center text-muted">Chưa có nhật ký.</div>}
      </div>
    </div>
  );
}
