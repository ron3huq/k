// Desktop shell: runs the local server inside the Electron main process and opens a window on it.
const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('node:path');
const net = require('node:net');

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
let win;

async function boot() {
  const port = process.env.PORT ? Number(process.env.PORT) : await freePort();
  process.env.PORT = String(port);
  const { start } = await import(require('node:url').pathToFileURL(path.join(__dirname, '..', 'server', 'app.js')).href);
  await start(port);
  win = new BrowserWindow({
    width: 1360, height: 880, minWidth: 900, minHeight: 600, show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#f3ebdd', title: 'Dịch Trang',
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  await win.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(boot).catch((e) => { console.error(e); app.quit(); });
app.on('window-all-closed', () => app.quit());
if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
