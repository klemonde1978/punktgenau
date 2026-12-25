// Eine Leitung zu einem Vermittler: verbinden, bei Abriss von selbst wiederkommen,
// nach dem Aufwachen des Handys prüfen, ob noch jemand dran ist.
export class Link {
  // o: {url, topic, onMessage(bytes), onState(bool)}
  constructor(o) { this.o = o; this.tries = 0; this.up = false; this.open(); }

  get url() { return `${this.o.url}/${this.o.topic}`; }

  open() {
    if (this.dead) return;
    clearTimeout(this.retry);
    let ws;
    try { ws = new WebSocket(this.url, this.protocol || []); } catch { this.again(); return; }
    this.ws = ws; ws.binaryType = 'arraybuffer';
    this.cut = setTimeout(() => ws.close(), 9000);
    ws.onopen = () => { if (ws === this.ws) this.hello(); };
    ws.onmessage = (e) => { if (ws === this.ws) { this.heard = Date.now(); this.feed(e.data); } };
    ws.onclose = () => { if (ws !== this.ws) return; clearTimeout(this.cut); clearInterval(this.beat); this.state(false); this.again(); };
    ws.onerror = () => {};
  }

  // Leitung steht: ab jetzt alle 20 Sekunden anklopfen
  ready() {
    clearTimeout(this.cut);
    clearInterval(this.beat);
    this.tries = 0; this.heard = Date.now();
    this.beat = setInterval(() => { if (Date.now() - this.heard > 50000) this.ws.close(); else this.raw(this.ping()); }, 20000);
    this.state(true);
  }

  again() {
    if (this.dead) return;
    this.tries++;
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.open(), Math.min(this.tries < 25 ? 5000 : 20000, 600 * 1.8 ** Math.min(this.tries, 7)) * (0.7 + Math.random() * 0.6));
  }

  // Nach dem Aufwachen: tote Leitung sofort ersetzen
  wake() {
    if (this.dead) return;
    if (!this.up) { this.tries = 0; if (!this.ws || this.ws.readyState > 1) this.open(); return; }
    const heard = this.heard;
    this.raw(this.ping());
    setTimeout(() => { if (this.up && this.heard === heard) { const old = this.ws; this.ws = null; clearInterval(this.beat); try { old.close(); } catch { /* war schon zu */ } this.state(false); this.tries = 0; this.open(); } }, 2500);
  }

  state(up) { if (this.up !== up) { this.up = up; this.o.onState?.(up); } }

  raw(data) { try { this.ws.send(data); return true; } catch { return false; /* onclose kümmert sich */ } }

  send(bytes) { return this.up && this.ws?.readyState === 1 && this.ws.bufferedAmount < 60000 && this.raw(this.frame(bytes)); }

  close() {
    this.dead = true; clearInterval(this.beat); clearTimeout(this.retry); clearTimeout(this.cut);
    if (this.up) this.farewell();
    try { this.ws?.close(); } catch { /* war schon zu */ }
    this.state(false);
  }

  // Der eigene Vermittler (server/worker.js) reicht einfach alles weiter
  hello() { this.ready(); }
  ping() { return 'p'; }
  frame(bytes) { return bytes; }
  farewell() {}
  feed(data) { if (typeof data !== 'string') this.o.onMessage(new Uint8Array(data)); }
}
