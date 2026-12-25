// Ein sehr kleiner MQTT-3.1.1-Client über WebSocket für öffentliche Testdienste: verbinden,
// ein Thema abonnieren, Nachrichten ohne Quittung (QoS 0) schicken. Mehr braucht es nicht.
import { Link } from './link.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(head, body) {
  const len = []; let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n);
  const o = new Uint8Array(1 + len.length + body.length);
  o[0] = head; o.set(len, 1); o.set(body, 1 + len.length);
  return o;
}

export class Mqtt extends Link {
  // Zugangsdaten in der Adresse (wss://name:wort@…) gehören in die Anmeldung
  get url() { return this.o.url.replace(/\/\/[^/@]*@/, '//'); }
  get protocol() { return 'mqtt'; }

  hello() {
    this.buf = new Uint8Array(0);
    const { username, password } = new URL(this.o.url), id = `pg${Math.random().toString(36).slice(2, 12)}`;
    this.raw(packet(0x10, [...str('MQTT'), 4, username ? 0xc2 : 2, 0, 30, ...str(id), ...(username ? [...str(username), ...str(password)] : [])]));
  }

  ping() { return new Uint8Array([0xc0, 0]); }

  farewell() { this.raw(new Uint8Array([0xe0, 0])); }

  frame(bytes) {
    const t = str(this.o.topic), body = new Uint8Array(t.length + bytes.length);
    body.set(t); body.set(bytes, t.length);
    return packet(0x30, body);
  }

  // Pakete können zerteilt oder zu mehreren auf einmal ankommen
  feed(data) {
    const chunk = new Uint8Array(data), b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf); b.set(chunk, this.buf.length);
    let at = 0;
    for (;;) {
      if (b.length - at < 2) break;
      let len = 0, mul = 1, i = at + 1, d;
      do { if (i >= b.length) { d = -1; break; } d = b[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
      if (d === -1 || b.length - i < len) break;
      this.handle(b[at], b.subarray(i, i + len));
      at = i + len;
    }
    this.buf = b.slice(at);
  }

  handle(head, body) {
    const type = head >> 4;
    if (type === 2) {
      if (body[1] !== 0) this.ws.close();
      else this.raw(packet(0x82, [0, 1, ...str(this.o.topic), 0]));
    } else if (type === 9) {
      if (body[2] > 2) this.ws.close(); else this.ready();
    } else if (type === 3) {
      const n = (body[0] << 8) | body[1];
      if (dec.decode(body.subarray(2, 2 + n)) === this.o.topic) this.o.onMessage(body.slice(2 + n + ((head >> 1) & 3 ? 2 : 0)));
    }
  }
}
