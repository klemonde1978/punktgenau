// Verbindung und Vermittler, mit nachgebauten Leitungen statt echtem Netz
import test from 'node:test';
import assert from 'node:assert/strict';

const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const till = async (f, ms = 4000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('kommt nicht'); await wait(5); } };

// Ein Draht zu einem erfundenen Vermittler. „down“ zieht bei einer Adresse den Stecker.
const hubs = new Map(), down = new Set();
class Wire {
  constructor(url) {
    this.url = url; this.readyState = 0; this.bufferedAmount = 0;
    setTimeout(() => { if (down.has(url)) { this.end(); return; } this.readyState = 1; hub(url).add(this); this.onopen?.(); }, 2);
  }
  send(data) { if (this.readyState !== 1) throw new Error('zu'); setTimeout(() => this.serve(data), 1); }
  serve(data) {
    if (!this.url.includes('mqtt')) { if (data === 'p') this.get('p'); else for (const w of hub(this.url)) if (w !== this) w.get(data); return; }
    const type = data[0] >> 4;
    if (type === 1) {
      const b = Buffer.from(data); let at = 12;
      const next = () => { const n = b.readUInt16BE(at); at += 2 + n; return b.toString('utf8', at - n, at); };
      next(); this.login = b[9] & 0xc0 ? [next(), next()] : []; this.rest = b.length - at;
      this.bits([0x20, 2, 0, 0]);
    }
    else if (type === 8) { const n = (data[4] << 8) | data[5]; this.topic = Buffer.from(data.slice(6, 6 + n)).toString(); this.bits([0x90, 3, 0, 1, 0]); }
    else if (type === 12) this.bits([0xd0, 0]);
    else if (type === 3) for (const w of hub(this.url)) if (w.topic && Buffer.from(data).includes(w.topic)) w.bits([...data]);
  }
  // MQTT darf Pakete beliebig zerteilen, hier also immer nach drei Bytes
  bits(b) { this.get(Uint8Array.from(b.slice(0, 3)).buffer); if (b.length > 3) this.get(Uint8Array.from(b.slice(3)).buffer); }
  get(data) { if (this.readyState === 1) this.onmessage?.({ data: data.buffer ?? data }); }
  close() { this.end(); }
  end() { if (this.readyState === 3) return; this.readyState = 3; hub(this.url).delete(this); setTimeout(() => this.onclose?.(), 1); }
}
const hub = (url) => hubs.get(url) || hubs.set(url, new Set()).get(url);
const cut = (url) => { down.add(url); for (const w of [...hub(url)]) w.end(); };

globalThis.window = globalThis;
globalThis.addEventListener ||= () => {};
globalThis.removeEventListener ||= () => {};
globalThis.WebSocket = Wire;
globalThis.location = new URL('https://beispiel.workers.dev/');
const { relayNet } = await import('../src/net/relay.js');

const join = (code, id, relays) => { const net = relayNet({ code, id, relays }), got = []; net.onPeer = (from, m) => got.push([from, m.txt]); net.onGone = (from) => got.push([from, 'weg']); return { net, got, leave: () => net.leave() }; };
const up = (...all) => till(() => all.every((p) => p.net.state === 'da'));

test('Zwei Testdienste: jede Nachricht kommt genau einmal an, auch wenn einer ausfällt', async () => {
  const R = ['wss://a/mqtt', 'wss://b/mqtt'], anna = join('WXYZ', 'anna', R), ben = join('WXYZ', 'ben', R), fremd = join('WXYA', 'fremd', R);
  await up(anna, ben, fremd);
  const long = 'Käsespätzle '.repeat(80);
  await anna.net.send({ id: 'anna', txt: long });
  await till(() => ben.got.length); await wait(30);
  assert.deepEqual(ben.got, [['anna', long]]);
  cut(R[0]);
  await till(() => !anna.net.links[0].up && !ben.net.links[0].up);
  assert.equal(anna.net.state, 'da');
  await ben.net.send({ id: 'ben', txt: 'noch da' });
  await till(() => anna.got.length);
  assert.deepEqual(anna.got, [['ben', 'noch da']]);
  assert.deepEqual(fremd.got, [], 'anderer Raumcode liest nichts mit');
  for (const p of [anna, ben, fremd]) p.leave();
  await wait(180);
  assert.equal(hub(R[1]).size, 0, 'nach dem Verlassen bleibt keine Leitung offen');
});

test('Testdienst mit Zugangsdaten: Sie stehen in der Anmeldung, nicht in der Adresse', async (t) => {
  const anna = join('PQRS', 'anna', ['wss://gast:offen@c/mqtt', 'wss://d/mqtt']);
  t.after(anna.leave);
  await till(() => anna.net.links.length === 2 && anna.net.links.every((l) => l.up));
  assert.deepEqual(anna.net.links.map((l) => l.url), ['wss://c/mqtt', 'wss://d/mqtt']);
  const seen = ['wss://c/mqtt', 'wss://d/mqtt'].map((a) => [...hub(a)].map((w) => [w.login, w.rest]));
  assert.deepEqual(seen, [[[['gast', 'offen'], 0]], [[[], 0]]]);
});

test('Eigener Vermittler: wird erkannt und ohne MQTT benutzt, Wiederverbinden klappt', async () => {
  let asked = 0;
  globalThis.fetch = async (path) => { assert.equal(path, 'raum'); if (++asked === 1) throw new Error('kein Netz'); return new Response('punktgenau'); };
  const anna = join('KLMN', 'anna'), ben = join('KLMN', 'ben');
  await up(anna, ben);
  assert.equal(asked, 2, 'einmal vergeblich, dann eine Antwort für alle');
  assert.equal(anna.net.links.length, 1);
  assert.match(anna.net.links[0].url, /^wss:\/\/beispiel\.workers\.dev\/raum\/pg1-[0-9a-f]{24}$/);
  assert.ok(!anna.net.links[0].url.includes('KLMN'), 'der Raumcode steht nicht in der Adresse');
  await anna.net.send({ id: 'anna', txt: 'Servus' });
  await till(() => ben.got.length);
  assert.deepEqual(ben.got, [['anna', 'Servus']]);
  const { url } = anna.net.links[0];
  cut(url);
  await till(() => anna.net.state === 'weg');
  down.delete(url);
  await up(anna, ben);
  await anna.net.send({ id: 'anna', txt: 'wieder da' });
  await till(() => ben.got.length > 1);
  for (const p of [anna, ben]) p.leave();
  await wait(180);
});

test('Der Worker reicht weiter, was hineinkommt, und sonst nichts', async () => {
  const Web = globalThis.Response, sent = [], sock = (n) => ({ n, send: (d) => sent.push([n, d]), close() { this.zu = true; } });
  globalThis.Response = class { constructor(body, o = {}) { Object.assign(this, { body, status: 200 }, o); } };
  globalThis.WebSocketRequestResponsePair = class {};
  globalThis.WebSocketPair = class { constructor() { this[0] = sock('innen'); this[1] = sock('außen'); } };
  const { default: worker, Raum } = await import('../server/worker.js');
  const ask = (path, headers = {}) => worker.fetch({ url: `https://x${path}`, headers: new Map(Object.entries(headers)) }, { RAUM: { idFromName: (n) => n, get: (n) => ({ fetch: () => ({ status: 101, room: n }) }) } });
  assert.equal((await ask('/raum')).body, 'punktgenau');
  assert.equal((await ask('/raum/pg1-0123456789abcdef01234567')).status, 426);
  assert.equal((await ask('/raum/pg1-0123456789abcdef01234567', { upgrade: 'websocket' })).room, 'pg1-0123456789abcdef01234567');
  for (const p of ['/raum/', '/raum/ABCD', '/raum/pg1-zz', '/server/worker.js']) assert.equal((await ask(p, { upgrade: 'websocket' })).status, 404, p);

  const all = [sock('a'), sock('b'), sock('c')], raum = new Raum({ setWebSocketAutoResponse() {}, getWebSockets: () => all, acceptWebSocket: (w) => all.push(w) });
  const data = new ArrayBuffer(40);
  raum.webSocketMessage(all[0], data);
  assert.deepEqual(sent, [['b', data], ['c', data]]);
  raum.webSocketMessage(all[0], 'Text'); raum.webSocketMessage(all[0], new ArrayBuffer(20001));
  assert.equal(sent.length, 2, 'Text und Riesenpakete bleiben liegen');
  assert.equal(raum.fetch().status, 101);
  while (all.length < 40) all.push(sock('x'));
  assert.equal(raum.fetch().status, 503);
  globalThis.Response = Web;
});
