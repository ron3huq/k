import { useEffect, useRef, useState } from 'react';
import { Routes, Route, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Library as LibIcon, PenLine, ListOrdered, BarChart3, Settings as Cog, Search, Plus, ChevronsUpDown, Check, Download } from 'lucide-react';
import { AppProvider, useApp } from './lib/store.jsx';
import { api } from './lib/api.js';
import { Toasts } from './components/ui.jsx';
import Backdrop from './components/Backdrop.jsx';
import Onboarding from './components/Onboarding.jsx';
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
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-2xl px-1.5 py-2 text-left hover:bg-ink/10">
        <span className="grad-bg flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold text-white">{active?.name?.[0] || 'T'}</span>
        <span className="hidden min-w-0 flex-1 lg:block"><span className="block truncate text-sm font-medium">{active?.name}</span><span className="text-[11px] text-muted">Tủ sách</span></span>
        <ChevronsUpDown size={14} className="hidden text-muted lg:block" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} className="absolute bottom-12 left-0 z-50 w-56 rounded-2xl border border-line bg-solid/90 p-1.5 shadow-soft backdrop-blur-xl">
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

const NAV = [
  { to: '/', icon: LibIcon, label: 'Thư viện', end: true },
  { to: '/studio', icon: PenLine, label: 'Xưởng viết' },
  { to: '/queue', icon: ListOrdered, label: 'Đang dịch' },
  { to: '/stats', icon: BarChart3, label: 'Thống kê' },
  { to: '/settings', icon: Cog, label: 'Cài đặt' },
];

function Logo({ small }) {
  return (
    <div className={`grad-bg flex shrink-0 items-center justify-center rounded-2xl text-white shadow-glow ${small ? 'h-9 w-9' : 'h-11 w-11'}`}>
      <svg width={small ? 18 : 22} height={small ? 18 : 22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5.5C5.5 4 9 4 12 6c3-2 6.5-2 9-.5V19c-2.5-1.5-6-1.5-9 .5-3-2-6.5-2-9-.5z" /><path d="M12 6v13.5" /></svg>
    </div>
  );
}

function Shell({ children, onImport }) {
  const link = ({ isActive }) => `relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'grad-bg text-white shadow-glow' : 'text-ink/75 hover:bg-ink/10 hover:text-ink'}`;
  return (
    <div className="flex h-full">
      {/* desktop: floating glass sidebar */}
      <aside className="glass m-3 hidden w-[76px] shrink-0 flex-col rounded-4xl p-3 shadow-soft md:flex lg:w-64 lg:p-4">
        <div className="mb-6 flex items-center gap-3 px-1 pt-1">
          <Logo />
          <div className="hidden lg:block"><div className="font-display text-xl font-bold leading-none">Dịch Trang</div><div className="mt-1 text-[10px] font-semibold uppercase tracking-[.2em] text-muted">truyện dịch của bạn</div></div>
        </div>
        <button onClick={onImport} data-testid="add-book" className="btn-primary mb-3 w-full justify-start rounded-2xl px-3 py-3"><Plus size={18} /><span className="hidden lg:block">Thêm truyện</span></button>
        <button onClick={() => window.dispatchEvent(new Event('open-palette'))} className="mb-5 flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 text-sm text-muted hover:border-accent/50">
          <Search size={17} /><span className="hidden flex-1 text-left lg:block">Tìm mọi thứ…</span><kbd className="hidden rounded-md border border-line px-1.5 text-[10px] lg:block">⌘K</kbd>
        </button>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={link} title={i.label}><i.icon size={19} /><span className="hidden lg:block">{i.label}</span></NavLink>)}
        </nav>
        <InstallButton />
        <ProfileSwitcher />
      </aside>
      <main className="relative min-w-0 flex-1 overflow-hidden">{children}</main>
      {/* phone: bottom tab bar with a big add button */}
      <nav className="safe-b fixed inset-x-0 bottom-0 z-40 px-3 pb-2 md:hidden">
        <div className="glass mx-auto flex max-w-md items-center justify-around rounded-[26px] px-2 py-1.5 shadow-soft">
          {NAV.slice(0, 2).map((i) => <TabLink key={i.to} i={i} />)}
          <button onClick={onImport} aria-label="Thêm truyện" className="grad-bg -mt-7 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-glow ring-4 ring-white/40 active:scale-90"><Plus size={26} /></button>
          {[NAV[2], NAV[4]].map((i) => <TabLink key={i.to} i={i} />)}
        </div>
      </nav>
    </div>
  );
}
/** One-tap "install as an app" (web version in Chrome/Edge/Android). */
function InstallButton() {
  const [can, setCan] = useState(() => !!window.__installPrompt);
  useEffect(() => { const f = () => setCan(true); window.addEventListener('installable', f); return () => window.removeEventListener('installable', f); }, []);
  if (!can) return null;
  return (
    <button onClick={async () => { const p = window.__installPrompt; window.__installPrompt = null; setCan(false); await p?.prompt(); }}
      className="mb-2 flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-3 py-2.5 text-sm font-semibold text-accent hover:bg-accent/20">
      <Download size={18} /><span className="hidden lg:block">Cài thành app</span>
    </button>
  );
}

function TabLink({ i }) {
  return (
    <NavLink to={i.to} end={i.end} className={({ isActive }) => `flex w-16 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-semibold transition ${isActive ? 'text-accent' : 'text-ink/60'}`}>
      {({ isActive }) => <><span className={`flex h-8 w-12 items-center justify-center rounded-full transition ${isActive ? 'bg-accent/15' : ''}`}><i.icon size={20} /></span>{i.label}</>}
    </NavLink>
  );
}

const KEEP = [
  { path: '/', El: Library },
  { path: '/studio', El: Studio },
  { path: '/queue', El: Queue },
  { path: '/stats', El: Stats },
  { path: '/settings', El: Settings },
];

function Routed() {
  const loc = useLocation();
  const [importOpen, setImportOpen] = useState(false);
  const full = /^\/(read|edit|write)\//.test(loc.pathname);
  const isTab = KEEP.some((k) => k.path === loc.pathname);
  const seen = useRef(new Set());
  if (isTab) seen.current.add(loc.pathname);
  useEffect(() => { if (isTab) window.dispatchEvent(new Event('dt-tab-shown')); }, [loc.pathname, isTab]);
  const onImport = () => setImportOpen(true);
  // Main tabs stay mounted once visited: switching is instant, no reload flash, scroll position kept.
  const kept = KEEP.filter((k) => seen.current.has(k.path)).map((k) => {
    const on = k.path === loc.pathname;
    return (
      <div key={k.path} data-scroll className={`absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain ${on ? 'tab-in' : ''}`} style={{ display: on ? 'block' : 'none' }} aria-hidden={!on}>
        <k.El onImport={onImport} />
      </div>
    );
  });
  const other = !isTab && (
    <div key={loc.pathname.split('/').slice(0, 3).join('/')} data-scroll className={`tab-in absolute inset-0 overflow-x-hidden ${full ? 'overflow-y-hidden' : 'overflow-y-auto overscroll-contain'}`}>
      <Routes location={loc}>
        <Route path="/book/:id" element={<Book />} />
        <Route path="/read/:bookId/:chapterId?" element={<Reader />} />
        <Route path="/edit/:bookId/:chapterId" element={<Editor />} />
        <Route path="/write/:bookId/:chapterId?" element={<Editor studio />} />
        <Route path="*" element={<Library onImport={onImport} />} />
      </Routes>
    </div>
  );
  const page = <div className="relative h-full">{kept}{other}</div>;
  return (
    <>
      <Backdrop />
      {full ? <div className="h-full">{page}</div> : <Shell onImport={() => setImportOpen(true)}>{page}</Shell>}
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} />
      <CommandPalette onImport={() => setImportOpen(true)} />
      <Toasts />
      <Onboarding onImport={() => setImportOpen(true)} />
    </>
  );
}

export default function App() {
  return <AppProvider><Routed /></AppProvider>;
}
