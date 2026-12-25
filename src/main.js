import { App } from './app.js';
import { store } from './store.js';
import { cleanCode } from './room.js';
import { inClaude } from './net/index.js';

const app = new App();
window.punktgenau = app;
const code = () => { const c = cleanCode(location.hash); return c.length === 4 ? c : ''; };

async function start() {
  const c = code(), last = store.tab('room');
  if (last && last.code === c && last.kind !== 'solo') { await app.enter('join', { code: c, tv: last.tv, saved: last.S, me: last.me }); app.land(app.settings().c).catch(() => {}); return; }
  app.home(c);
}
start();
window.addEventListener('hashchange', () => { const c = code(); if (c && c !== app.table?.o.code) { if (app.table) app.exit(c); else app.home(c); } });

// Als App installierbar und allein auch ohne Netz spielbar
if ('serviceWorker' in navigator && window.isSecureContext && !inClaude()) window.addEventListener('load', () => setTimeout(() => navigator.serviceWorker.register('sw.js').catch(() => {}), 1500));
