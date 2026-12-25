// Vorschau als Claude-Artefakt: Andere Server sind dort gesperrt. Dafür bekommen alle, die die
// Seite gerade angemeldet offen haben, voneinander mit. Der Raumcode trennt die Spiele.
export function claudeNet({ code, id }) {
  const net = { ready: 0, state: 'verbinde', onPeer: null, onGone: null, onState: null }, who = new Map();
  let all = null, last = null, stop = [];
  const st = (s) => { if (net.state !== s) { net.state = s; net.onState?.(); } };
  const gone = (peer) => { const i = who.get(peer); who.delete(peer); if (i && ![...who.values()].includes(i)) net.onGone?.(i); };
  (async () => {
    const room = await window.claude.use('room').catch(() => null);
    if (!stop) return;
    if (!room) { net.none = true; st('weg'); return; }
    all = room;
    stop.push(room.onPeers(({ joined, updated, left }) => {
      for (const p of [...joined, ...updated]) {
        const { c, m } = p.presence;
        if (p.sameTab || m?.id === id) continue;
        if (c === code && typeof m?.id === 'string') { who.set(p.peer, m.id); net.onPeer?.(m.id, m); } else gone(p.peer);
      }
      for (const p of left) gone(p.peer);
    }, () => st('weg')));
    stop.push(room.onConnection((up) => { if (up && !net.ready) { net.ready = Date.now(); if (last) net.send(last); } st(up ? 'da' : 'weg'); }, () => st('weg')));
  })();
  net.send = (m) => { last = m; all?.presence({ c: code, m: JSON.parse(JSON.stringify(m)) }).catch(() => {}); };
  net.leave = () => { stop?.forEach((f) => f()); stop = null; all?.presence({ c: null, m: null }).catch(() => {}); };
  return net;
}
