// Welche Testdienste antworten gerade? Klopft jeden an, meldet sich an und schickt sich selbst
// ein paar Nachrichten, mit demselben kleinen Client wie das Spiel.
// Aufruf: node tools/vermittler.mjs [weitere Adressen]   (ab Node 22)
import tls from 'node:tls';
import { randomBytes } from 'node:crypto';
import { TESTDIENSTE } from '../src/net/vermittler.js';
import { Mqtt } from '../src/net/mqtt.js';

const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const extra = process.argv.slice(2);

// Bis wohin kommt die Verbindung? Leitung, Verschlüsselung, WebSocket
function knock(url) {
  const { hostname, port, pathname } = new URL(url), t0 = Date.now(), ms = () => `${Date.now() - t0} ms`;
  return new Promise((ok) => {
    let step = 'Leitung';
    const s = tls.connect({ host: hostname, port: Number(port) || 443, servername: hostname, ALPNProtocols: ['http/1.1'] });
    const end = (t) => { s.destroy(); ok(t); };
    s.setTimeout(12000, () => end(`${step}: keine Antwort nach 12 s`));
    s.on('connect', () => { step = 'Verschlüsselung'; });
    s.on('error', (e) => end(`${step}: ${e.code || e.message}`));
    s.on('secureConnect', () => {
      step = 'WebSocket';
      s.write(`GET ${pathname} HTTP/1.1\r\nHost: ${hostname}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Protocol: mqtt\r\n\r\n`);
    });
    s.on('data', (d) => end(`${String(d).split('\r\n')[0]} nach ${ms()}`));
    s.on('close', () => end(`${step}: Gegenseite legt auf`));
  });
}

async function echo(url) {
  const t0 = Date.now(), came = new Map();
  let up = 0;
  const link = new Mqtt({ url, topic: `punktgenau-probe/${randomBytes(6).toString('hex')}`, onState: (v) => { if (v) up ||= Date.now() - t0; }, onMessage: (b) => came.set(b[0], Date.now()) });
  while (!link.up && Date.now() - t0 < 15000) await wait(20);
  if (!link.up) { link.close(); return null; }
  const trips = [];
  for (let i = 1; i <= 10; i++) {
    const from = Date.now();
    link.send(new Uint8Array([i, ...randomBytes(300)]));
    while (!came.has(i) && Date.now() - from < 4000) await wait(2);
    if (came.has(i)) trips.push(came.get(i) - from);
  }
  link.close();
  return { up, trips: trips.sort((a, b) => a - b) };
}

let good = 0;
for (const url of [...TESTDIENSTE, ...extra]) {
  const [door, e] = await Promise.all([knock(url), echo(url)]), ok = !!e && e.trips.length === 10;
  if (ok) good++;
  const text = ok ? `antwortet, verbunden nach ${e.up} ms, Hin und Zurück ${e.trips[4]} ms (langsamste ${e.trips.at(-1)} ms)` : `fällt aus (${door}${e ? `, nur ${e.trips.length} von 10 Nachrichten kamen zurück` : ''})`;
  console.log(`${new URL(url).host}: ${text}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::${ok ? 'notice' : 'warning'} title=Testdienst::${new URL(url).host}: ${text}`);
}
process.exit(good ? 0 : 1);
