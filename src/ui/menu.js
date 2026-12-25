import { h, btn, sheet, icon } from './dom.js';
import { sound } from '../sound.js';
import { openHelp } from './help.js';

export function openMenu(t) {
  const { room, app } = t, S = t.S, inGame = S && S.ph !== 'lobby';
  const ton = btn('soft', sound.on ? 'Ton ist an' : 'Ton ist aus', () => { sound.toggle(); ton.replaceChildren(icon(sound.on ? 'sound' : 'mute'), h('span', sound.on ? 'Ton ist an' : 'Ton ist aus')); }, sound.on ? 'sound' : 'mute');
  const s = sheet('Menü', h('div.stack.menu',
    ton,
    t.link && !t.solo ? btn('soft', 'Mitspieler einladen', () => { s.close(); t.invite(); }, 'qr') : null,
    btn('soft', 'So geht’s', () => { s.close(); openHelp(); }, 'help'),
    document.fullscreenEnabled ? btn('soft', document.fullscreenElement ? 'Vollbild beenden' : 'Vollbild', () => { s.close(); if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }, 'whole') : null,
    room.boss && inGame ? btn('soft', 'Spiel abbrechen, zurück zur Lobby', () => { s.close(); room.ask('lobby'); }, 'left') : null,
    btn('second', t.solo ? 'Aufhören' : 'Raum verlassen', () => { s.close(); app.exit(); }, 'door')), { cls: 'narrow' });
}
