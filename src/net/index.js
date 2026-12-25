// Verbindungsarten. Jede liefert: ready (Zeitpunkt oder 0), state ('verbinde' | 'da' |
// 'weg'), send(obj), leave(), optional bye() und wake(), und ruft onPeer(id, obj),
// onGone(id) und onState() auf.
import { soloNet, tabNet } from './local.js';
import { relayNet } from './relay.js';
import { claudeNet } from './claude.js';

export const inClaude = () => typeof window.claude?.use === 'function';

export function connect(kind, o) {
  if (kind === 'solo') return soloNet();
  const q = new URLSearchParams(location.search);
  if (q.has('fenster')) return tabNet(o);                                             // Test: Fenster eines Browsers
  if (q.get('relay')) return relayNet({ ...o, relays: q.get('relay').split(',') }); // Test: eigener Vermittler
  if (inClaude()) return claudeNet(o);
  return relayNet(o);
}
