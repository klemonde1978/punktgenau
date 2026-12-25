// Der Tisch: verbindet den Raum mit dem, was gerade zu sehen ist
import { h, btn, icon, toast, sheet, say } from './dom.js';
import { sound } from '../sound.js';
import { Lobby } from './lobby.js';
import { Play } from './play.js';
import { Finale } from './finale.js';
import { figName, plate } from './parts.js';
import { qrSvg } from '../qr.js';
import { CLASSIC } from '../sky.js';

export class Table {
  constructor(app, room, o) {
    this.app = app; this.room = room; this.o = o;
    this.tv = o.tv; this.solo = o.kind === 'solo';
    this.el = h('div.table');
    this.since = Date.now();
    this.known = new Set();
    this.timer = setInterval(() => { this.room.tick(); this.frame(); }, 100);
    o.net.onState = () => this.sync();
  }

  mounted() {
    const m = this.app.map;
    m.canPick = false; m.setPins([]); m.links = []; m.target = null; m.alpha.target = 0;
    this.app.sky.set(CLASSIC);
    this.app.land(this.app.settings().c).catch(() => {});
    this.sync();
  }

  destroy() { clearInterval(this.timer); this.gone = true; this.view?.destroy(); this.panel?.close?.(); this.pill?.remove(); }

  get S() { return this.room.S; }
  get land() { return this.app.lands.get(this.S?.set.c); }
  get me() { return this.S?.pl[this.room.idx]; }
  get watching() { return this.tv || (this.S && this.room.idx < 0); }
  // Steht ein Fernseher im Raum, kommen Uhr und Fanfaren nur von dort
  get quiet() { return !this.tv && [...this.room.peers.values()].some((p) => p.r === 'tv' && this.room.online(p.id)); }
  hear(name, always) { if (always || !this.quiet) sound.play(name); }
  name(p) { return p ? (p.b ? figName(p.f) : p.n) : ''; }
  nameOf(id) { return this.name(this.S.pl.find((p) => p.i === id)); }
  get link() { return this.app.link(this.o.code); }

  sync() {
    if (this.gone) return;
    const { room, S } = this;
    if (room.kicked) { this.app.exit(); toast('Du wurdest aus dem Raum genommen.'); return; }
    if (room.oldVersion && !S) { this.wait('Dein Gerät hat noch eine alte Fassung geladen.', btn('primary', 'Neu laden', () => location.reload())); return; }
    if (!S) { this.waiting(); return; }
    if (S.set.c !== this.cid) {
      this.cid = S.set.c;
      this.app.land(this.cid).then(() => this.sync()).catch(() => { this.cid = null; });
    }
    if (!this.land || this.app.map.c !== this.land) { if (!this.view) this.wait('Die Karte wird ausgerollt …'); return; }
    if (room.pendingStart && room.lead && this.land) { room.pendingStart = false; room.start(room.now()); room.change(); return; }
    this.watchCrew(S);
    const View = S.ph === 'lobby' ? Lobby : S.ph === 'end' ? Finale : Play;
    if (!(this.view instanceof View)) {
      this.view?.destroy();
      this.panel?.close?.(); this.panel = null;
      this.view = new View(this);
      this.el.replaceChildren(this.view.el);
      this.view.sync(S);
      this.app.layout(0);
      this.view.mounted?.();
    } else this.view.sync(S);
  }

  frame() {
    if (this.gone) return;
    this.netHint();
    if (!this.S) { this.waiting(); return; }
    this.view?.frame?.();
  }

  // Reißt die Verbindung mitten im Spiel ab, steht das oben am Rand, bis sie wieder da ist
  netHint() {
    const off = !this.solo && !!this.S && this.o.net.state === 'weg';
    this.offAt = off ? this.offAt || Date.now() : 0;
    const show = off && Date.now() - this.offAt > 1500;
    if (show === !!this.pill) return;
    if (show) { this.pill = h('div.netpill', { role: 'status' }, icon('off'), this.o.net.none ? 'In dieser Ansicht geht nur das Spiel gegen den Computer' : 'Keine Verbindung, ich versuche es weiter'); this.app.ui.append(this.pill); } else { this.pill.remove(); this.pill = null; toast('Verbindung ist wieder da.'); }
  }

  watchCrew(S) {
    const now = new Set(S.pl.filter((p) => p.o && !p.b).map((p) => p.i));
    if (this.known.size) {
      for (const id of now) if (!this.known.has(id) && id !== this.room.id) { sound.play('join'); const n = this.nameOf(id); if (S.ph !== 'lobby') toast(`${n} ist dabei.`); say(`${n} ist dabei.`); }
      for (const id of this.known) if (!now.has(id) && S.pl.some((p) => p.i === id) && S.ph !== 'lobby') toast(`${this.nameOf(id)} hat gerade keine Verbindung.`);
    }
    this.known = now;
  }

  // Solange der Spielstand noch nicht da ist
  waiting() {
    const net = this.o.net, t = Date.now();
    if (net.state === 'weg') { if (t - this.since > 6000) this.wait('Keine Verbindung zum Netz.', h('p.small', 'Prüf bitte dein WLAN oder die mobilen Daten. Ich versuche es weiter.')); return; }
    if (net.ready && t - net.ready > 6500) this.wait(`Im Raum ${this.o.code} ist gerade niemand.`, h('p.small', 'Stimmt der Code? Wer das Spiel eröffnet hat, muss es am Gerät offen haben.'), btn('primary', 'Nochmal versuchen', () => { net.ready = Date.now(); this.lastWait = ''; this.room.push(); this.waiting(); }), btn('soft', 'Zur Startseite', () => this.app.exit()));
    else if (t - this.since > 400) this.wait(this.o.kind === 'join' ? `Raum ${this.o.code} wird betreten …` : 'Einen Moment …');
  }

  wait(text, ...more) {
    if (this.lastWait === text) return;
    this.lastWait = text;
    this.view?.destroy(); this.view = null;
    this.el.replaceChildren(h('div.waiting', h('div.card.stack', h('p.big', text), more)));
  }

  invite() {
    const share = btn('primary', 'Link teilen', () => this.share(), 'share');
    sheet('Mitspieler einladen', h('div.stack.center', h('div.qrbox', { html: qrSvg(this.link) }), plate(this.o.code, this.S.set.c), h('p.small', 'Mit der Handykamera scannen oder den Code auf der Startseite eingeben.'), share), { cls: 'narrow' });
  }

  async share(text = `Spiel mit bei Punktgenau! Raum ${this.o.code}`, url = this.link) {
    try { if (navigator.share) { await navigator.share({ title: 'Punktgenau', text, ...(url && { url }) }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url ? `${text}\n${url}` : text); toast('Kopiert. Jetzt einfach einfügen und verschicken.'); } catch { toast(url || text, 8000); }
  }

  onPick(...a) { this.view?.onPick?.(...a); }
  onCarry(v) { this.view?.onCarry?.(v); }
  onDrop() { this.view?.onDrop?.(); }
  onView(z) { this.view?.onView?.(z); }
  onTap() { this.view?.onTap?.(); }
  onKey(e, down) { if (document.querySelector('.veil')) return; this.view?.onKey?.(e, down); }
  onVisible(v) {
    if (!v) this.room.leftPage();
    this.room.setMe({ away: !v });
    if (v) { this.app.wakeLock(true); this.o.net.wake?.(); }
  }
  onHide() { this.room.beat(); if (!this.solo) this.o.net.bye?.(); }
}
