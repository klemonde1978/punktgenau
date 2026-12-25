// Online spielen: Alle Lebenszeichen gehen verschlüsselt über einen Vermittler, der sie nur
// weiterreicht. Bei mehreren Leitungen läuft alles über alle gleichzeitig, eine genügt.
import { Link } from './link.js';
import { Mqtt } from './mqtt.js';
import { ownRelay, TESTDIENSTE } from './vermittler.js';

const enc = new TextEncoder(), dec = new TextDecoder();

// Aus dem Raumcode wird ein Schlüssel und ein Themenname, aus dem man den Code nicht ablesen kann
async function secrets(code) {
  const base = await crypto.subtle.importKey('raw', enc.encode(`punktgenau:${code}`), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('punktgenau-raum-v1'), iterations: 60000 }, base, 384));
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key, topic: `pg1-${[...bits.slice(32, 44)].map((b) => b.toString(16).padStart(2, '0')).join('')}` };
}

async function squeeze(bytes, how) {
  const S = how === 'in' ? window.CompressionStream : window.DecompressionStream;
  if (!S) return null;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new S('deflate-raw'))).arrayBuffer());
}

// relays: Adressen von MQTT-Vermittlern (nur für Tests), sonst sucht sich das Spiel selbst einen
export function relayNet({ code, id, relays }) {
  const net = { ready: 0, state: 'verbinde', links: [], onPeer: null, onGone: null, onState: null }, seen = new Map();
  let sec = null, left = false;
  const update = () => { const up = net.links.some((l) => l.up), st = up ? 'da' : net.ready || Date.now() - born > 6000 ? 'weg' : 'verbinde'; if (up && !net.ready) net.ready = Date.now(); if (st !== net.state) { net.state = st; net.onState?.(); } };
  const born = Date.now(), watch = setInterval(update, 1500);

  const pack = async (obj) => {
    let body = enc.encode(JSON.stringify(obj)), kind = 0;
    if (body.length > 500) { const z = await squeeze(body, 'in').catch(() => null); if (z && z.length < body.length) { body = z; kind = 1; } }
    const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sec.key, body)), out = new Uint8Array(13 + ct.length);
    out[0] = kind; out.set(iv, 1); out.set(ct, 13);
    return out;
  };
  const unpack = async (b) => {
    let body = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(1, 13) }, sec.key, b.subarray(13)));
    if (b[0] === 1) body = await squeeze(body, 'out');
    return JSON.parse(dec.decode(body));
  };
  const take = async (b) => {
    // Dieselbe Nachricht kommt über mehrere Vermittler: am Zufallswert erkennen
    const tag = b.subarray(1, 13).join();
    if (b.length < 30 || seen.has(tag)) return;
    seen.set(tag, 1); if (seen.size > 600) for (const k of [...seen.keys()].slice(0, 300)) seen.delete(k);
    let m; try { m = await unpack(b); } catch { return; }
    if (left || !m || m.id === id || typeof m.id !== 'string') return;
    if (m.bye) net.onGone?.(m.id); else net.onPeer?.(m.id, m);
  };

  const own = relays ? '' : ownRelay();
  Promise.all([secrets(code), own]).then(([s, url]) => {
    if (left) return;
    sec = s;
    const o = { topic: s.topic, onMessage: take, onState: update };
    net.links = url ? [new Link({ ...o, url })] : (relays || TESTDIENSTE).map((r) => new Mqtt({ ...o, url: r }));
  }).catch(() => { net.state = 'weg'; net.onState?.(); });

  net.send = async (m) => { if (!sec || left || !net.links.some((l) => l.up)) return; const b = await pack(m); for (const l of net.links) l.send(b); };
  net.wake = () => net.links.forEach((l) => l.wake());
  window.addEventListener('online', net.wake);
  // Abschied, wenn die Seite zugeht (die Verschlüsselung läuft asynchron, daher vorbereitet)
  let bye = null;
  const prepare = () => { if (sec && !left) pack({ id, bye: 1, t: Date.now() }).then((b) => { bye = b; }).catch(() => {}); };
  const pre = setInterval(prepare, 15000); setTimeout(prepare, 1500);
  net.bye = () => { if (bye) { for (const l of net.links) l.send(bye); bye = null; prepare(); } };
  net.leave = () => { net.bye(); left = true; window.removeEventListener('online', net.wake); clearInterval(pre); clearInterval(watch); setTimeout(() => net.links.forEach((l) => l.close()), 150); };
  return net;
}
