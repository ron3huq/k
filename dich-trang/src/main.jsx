import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './lib/fonts.js';
import './index.css';
import App from './App.jsx';
import { api, mediaUrl } from './lib/api.js';

// handle for automated self-tests (tests/*.mjs)
window.dichTrang = { api, mediaUrl };

// offline cache + "install app" support (web version)
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/localhost|127\.0\.0\.1/.test(location.hostname) && !window.Capacitor) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
// remember the browser's install prompt so the app can offer a one-tap "Cài app" button
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__installPrompt = e; window.dispatchEvent(new Event('installable')); });

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
