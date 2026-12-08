import { useState } from 'react';
import { Routes, Route, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Library as LibIcon, PenLine, ListOrdered, BarChart3, Settings as Cog, Search, Plus, ChevronsUpDown, Check } from 'lucide-react';
import { AppProvider, useApp } from './lib/store.jsx';
import { api } from './lib/api.js';
import { Toasts } from './components/ui.jsx';
import ImportDialog from './components/ImportDialog.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import Library from './pages/Library.jsx';
import Book from './pages/Book.jsx';
import Reader from './pages/Reader.jsx';
import Editor from './pages/Editor.jsx';
import Studio from './pages/Studio.jsx';
import Queue from './pages/Queue.jsx';
import Stats from './pages/Stats.jsx';
import Settings from './pages/Settings.jsx';

function ProfileSwitcher() {
  const { profiles, setProfiles, toast } = useApp();
  const [open, setOpen] = useState(false);
  if (!profiles?.list) return null;
  const active = profiles.list.find((p) => p.id === profiles.active);
  const sw = async (id) => { await api.post(`/profiles/${id}/switch`); setProfiles(await api.get('/profiles')); setOpen(false); toast('Đã chuyển tủ sách', 'success'); window.location.hash = '#/'; window.location.reload(); };
  const add = async () => { const name = prompt('Tên tủ sách mới (cho một người dùng khác trên máy này):'); if (!name) return; const { id } = await api.post('/profiles', { name }); await sw(id); };
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-ink/5">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 font-display text-sm text-accent">{active?.name?.[0] || 'T'}</span>
        <span className="hidden min-w-0 flex-1 lg:block"><span className="block truncate text-sm font-medium">{active?.name}</span><span className="text-[11px] text-muted">Tủ sách</span></span>
        <ChevronsUpDown size={14} className="hidden text-muted lg:block" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} className="absolute bottom-12 left-0 z-50 w-56 rounded-2xl border border-line bg-surface p-1.5 shadow-soft">
            {profiles.list.map((p) => (
              <button key={p.id} onClick={() => sw(p.id)} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-ink/5">{p.name}{p.id === profiles.active && <Check size={14} className="text-accent" />}</button>
            ))}
            <button onClick={add} className="mt-1 flex w-full items-center gap-2 rounded-xl border-t border-line px-3 py-2 text-sm text-muted hover:bg-ink/5"><Plus size={14} />Tủ sách mới</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Shell({ children, onImport }) {
  const link = ({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive ? 'bg-ink text-bg shadow-sm' : 'text-ink/70 hover:bg-ink/5 hover:text-ink'}`;
  const items = [
    { to: '/', icon: LibIcon, label: 'Thư viện', end: true },
    { to: '/studio', icon: PenLine, label: 'Xưởng viết' },
    { to: '/queue', icon: ListOrdered, label: 'Hàng đợi dịch' },
    { to: '/stats', icon: BarChart3, label: 'Thống kê' },
    { to: '/settings', icon: Cog, label: 'Cài đặt' },
  ];
  return (
    <div className="flex h-full">
      <aside className="flex w-[68px] shrink-0 flex-col border-r border-line/70 bg-surface/40 px-2.5 py-5 lg:w-60 lg:px-4">
        <div className="mb-8 flex items-center gap-2.5 px-1.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-bg shadow-book">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5z" /><path d="M12 6v13.5" /></svg>
          </div>
          <div className="hidden lg:block"><div className="font-display text-lg leading-none">Dịch Trang</div><div className="mt-0.5 text-[10px] uppercase tracking-[.2em] text-muted">thư viện truyện dịch</div></div>
        </div>
        <button onClick={() => window.dispatchEvent(new Event('open-palette'))} className="mb-2 flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted hover:border-ink/20">
          <Search size={16} /><span className="hidden flex-1 text-left lg:block">Tìm kiếm</span><kbd className="hidden rounded border border-line px-1 text-[10px] lg:block">⌘K</kbd>
        </button>
        <button onClick={onImport} className="mb-6 flex items-center gap-3 rounded-xl bg-accent px-3 py-2.5 text-sm font-medium text-white shadow-sm transition hover:brightness-110 active:scale-[.98]">
          <Plus size={16} /><span className="hidden lg:block">Thêm tác phẩm</span>
        </button>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={link}><i.icon size={18} /><span className="hidden lg:block">{i.label}</span></NavLink>)}
        </nav>
        <ProfileSwitcher />
      </aside>
      <main className="relative min-w-0 flex-1 overflow-auto">{children}</main>
    </div>
  );
}

function Routed() {
  const loc = useLocation();
  const [importOpen, setImportOpen] = useState(false);
  const full = /^\/(read|edit|write)\//.test(loc.pathname);
  const page = (
    <AnimatePresence mode="wait">
      <motion.div key={loc.pathname.split('/').slice(0, 3).join('/')} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} className="h-full">
        <Routes location={loc}>
          <Route path="/" element={<Library onImport={() => setImportOpen(true)} />} />
          <Route path="/book/:id" element={<Book />} />
          <Route path="/read/:bookId/:chapterId?" element={<Reader />} />
          <Route path="/edit/:bookId/:chapterId" element={<Editor />} />
          <Route path="/write/:bookId/:chapterId?" element={<Editor studio />} />
          <Route path="/studio" element={<Studio />} />
          <Route path="/queue" element={<Queue />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
  return (
    <>
      {full ? <div className="h-full">{page}</div> : <Shell onImport={() => setImportOpen(true)}>{page}</Shell>}
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} />
      <CommandPalette onImport={() => setImportOpen(true)} />
      <Toasts />
    </>
  );
}

export default function App() {
  return <AppProvider><Routed /></AppProvider>;
}
