// Ohne Netz: allein am Gerät, oder zum Testen zwischen Fenstern desselben Browsers
export function soloNet() { return { ready: Date.now(), state: 'da', solo: true, send() {}, leave() {} }; }

export function tabNet({ code, id }) {
  const ch = new BroadcastChannel(`punktgenau-${code}`);
  const net = {
    ready: Date.now(), state: 'da',
    send(m) { ch.postMessage([id, JSON.stringify(m)]); },
    leave() { ch.postMessage([id, null]); ch.close(); },
  };
  ch.onmessage = (e) => { const [from, s] = e.data; if (from === id) return; if (s === null) net.onGone?.(from); else net.onPeer?.(from, JSON.parse(s)); };
  return net;
}
