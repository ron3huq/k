// Desktop app: shows the same app as the web version, served from inside the installer
// through a private, secure "app://" address (so your library is stored on this computer and
// survives updates). No server, no setup.
const { app, BrowserWindow, shell, Menu, protocol, net } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } },
]);

const DIST = path.join(__dirname, '..', 'dist');
// keep the library where earlier versions (named "Dich Trang") stored it, so renaming loses nothing
app.setName('TuhuLib');
app.setPath('userData', path.join(app.getPath('appData'), 'Dich Trang'));

// Free AI services (Groq, Mistral, OpenRouter, Cerebras…) don't all allow calls from apps:
// answer their browser permission checks here so every provider works on the desktop app.
const AI_HOSTS = /^https:\/\/(api\.groq\.com|api\.mistral\.ai|openrouter\.ai|api\.cerebras\.ai|generativelanguage\.googleapis\.com|api\.anthropic\.com|api\.openai\.com|api\.deepseek\.com|api\.together\.xyz)\//;
function allowAiCors(session) {
  session.webRequest.onHeadersReceived({ urls: ['https://*/*'] }, (d, cb) => {
    if (!AI_HOSTS.test(d.url)) return cb({});
    const h = { ...d.responseHeaders };
    for (const k of Object.keys(h)) if (/^access-control-/i.test(k)) delete h[k];
    h['Access-Control-Allow-Origin'] = ['*'];
    h['Access-Control-Allow-Headers'] = ['*'];
    h['Access-Control-Allow-Methods'] = ['GET, POST, OPTIONS'];
    h['Access-Control-Expose-Headers'] = ['*'];
    cb(d.method === 'OPTIONS' ? { responseHeaders: h, statusLine: 'HTTP/1.1 200 OK' } : { responseHeaders: h });
  });
}
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 380, minHeight: 560, show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#06203a', title: 'TuhuLib', autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false },
  });
  win.once('ready-to-show', () => win.show());
  // links to AI-key pages etc. open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); shell.openExternal(url); } });
  win.loadURL('app://dichtrang/index.html');
}

const lock = app.requestSingleInstanceLock(); // one window: the library database can only be open once
if (!lock) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('app', (req) => {
      const { pathname } = new URL(req.url);
      const file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
      if (!file.startsWith(DIST)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).href);
    });
    allowAiCors(require('electron').session.defaultSession);
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
