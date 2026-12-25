// Eigener Vermittler als Cloudflare Worker (läuft im Gratis-Tarif, siehe README).
// Er liefert das Spiel aus und reicht in jedem Raum die Lebenszeichen der Geräte weiter.
// Lesen kann er sie nicht, sie sind mit dem Raumcode verschlüsselt. Gespeichert wird nichts.

const ROOM = /^\/raum\/(pg1-[0-9a-f]{24})$/;
const MAX_LINKS = 40, MAX_BYTES = 20000;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    // Daran erkennt das Spiel, dass es hier einen eigenen Vermittler hat
    if (pathname === '/raum') return new Response('punktgenau', { headers: { 'cache-control': 'no-store' } });
    const room = ROOM.exec(pathname)?.[1];
    if (!room) return new Response('Diese Seite gibt es nicht.', { status: 404 });
    if (request.headers.get('upgrade') !== 'websocket') return new Response('Hier reden nur Spielgeräte miteinander.', { status: 426 });
    return env.RAUM.get(env.RAUM.idFromName(room)).fetch(request);
  },
};

// Ein Raum: Was ein Gerät schickt, bekommen alle anderen. Zwischendurch darf der Raum
// einschlafen (Hibernation), die Verbindungen bleiben dabei stehen und kosten nichts.
export class Raum {
  constructor(ctx) {
    this.ctx = ctx;
    // Das Anklopfen der Geräte beantwortet Cloudflare selbst, ohne den Raum zu wecken
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'p'));
  }

  fetch() {
    if (this.ctx.getWebSockets().length >= MAX_LINKS) return new Response('Der Raum ist voll.', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(from, data) {
    if (typeof data === 'string' || data.byteLength > MAX_BYTES) return;
    for (const ws of this.ctx.getWebSockets()) if (ws !== from) try { ws.send(data); } catch { /* geht gerade zu */ }
  }

  webSocketClose(ws) { try { ws.close(1000); } catch { /* war schon zu */ } }

  webSocketError(ws) { try { ws.close(1011); } catch { /* war schon zu */ } }
}
