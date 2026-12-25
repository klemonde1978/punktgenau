// Sprüche und Beschriftungen
import { item, bullKm, fmtKm, fmtInt } from './game.js';

export const KIND = {
  p: { many: 'Orte', one: 'Ort', ask: 'Wo liegt' },
  d: { many: 'Bezirke', one: 'Bezirk', ask: 'Wo liegt' },
  s: { many: 'Bundesländer', one: 'Bundesland', ask: 'Wo liegt' },
  r: { many: 'Flüsse', one: 'Fluss', ask: 'Wo fließt' },
  l: { many: 'Seen', one: 'See', ask: 'Wo liegt' },
  m: { many: 'Berge', one: 'Berg', ask: 'Wo steht' },
};
export function kindName(c, k, many) {
  if (c?.words && k === 'd') return many ? c.words.districts : c.words.district;
  if (c?.words && k === 's') return many ? c.words.states : c.words.state;
  return many ? KIND[k].many : KIND[k].one;
}

export const LEVELS = [
  [1, 'Leicht', 'Städte und Orte, die fast jeder kennt'],
  [2, 'Mittel', 'Bekannt aus Verkehrsfunk und Wetterbericht'],
  [3, 'Schwer', 'Kleinere Gemeinden, da hilft nur Gefühl'],
  [4, 'Postler', 'Jede Gemeinde kann drankommen'],
  [5, 'Kurios', 'Orte mit Namen zum Schmunzeln'],
];

const AT = {
  bull: ['Punktgenau! Da steht das Manderl goldrichtig.', 'Volltreffer. Bist du von dort?', 'Leiwand, genau getroffen!', 'Auf den Punkt. Respekt!', 'Besser geht’s nicht.', 'Da kennt sich wer aus!'],
  near: ['Fast am Dorfplatz.', 'Sehr knapp daneben, sauber!', 'Des lass ma gelten.', 'Zu Fuß wärst du gleich dort.', 'Gschmeidig hingesetzt.'],
  ok: ['Passt schon.', 'Gar nicht schlecht.', 'Die Richtung stimmt.', 'Mit dem Radl geht sich das aus.', 'Solide Ortskenntnis.'],
  so: ['Na ja, der Postbus fährt noch ein Stückl.', 'Eine Ausfahrt zu früh runter.', 'Knapp vorbei ist auch daneben.', 'Da hat sich das Navi verrechnet.'],
  far: ['Na servas, da hat’s dich verweht.', 'Da brauchst aber eine Vignette.', 'Falsches Tal, aber schöne Aussicht.', 'Das war mehr so ein Bauchgefühl, gell?'],
  off: ['Ein mutiger Ausflug.', 'Da bist du am anderen Ende vom Land.', 'Oida! Umdrehen, bitte.', 'Das Manderl braucht jetzt eine Jause.'],
  none: ['Kein Tipp. Eingenickt?', 'Das Manderl steht noch am Start.', 'Zu langsam, die Zeit war aus.'],
};
const DE = {
  bull: ['Punktgenau! Besser geht’s nicht.', 'Volltreffer. Bist du von dort?', 'Auf den Punkt. Respekt!', 'Da kennt sich jemand aus!'],
  near: ['Fast am Marktplatz.', 'Sehr knapp daneben, sauber!', 'Zu Fuß wärst du gleich da.', 'Richtig stark.'],
  ok: ['Passt schon.', 'Gar nicht schlecht.', 'Die Richtung stimmt.', 'Solide Ortskenntnis.'],
  so: ['Na ja, eine Ausfahrt zu früh runter.', 'Knapp vorbei ist auch daneben.', 'Da hat sich das Navi verrechnet.', 'Der Regio fährt noch ein Stück.'],
  far: ['Falsche Autobahn, schöne Aussicht.', 'Das war eher ein Bauchgefühl, oder?', 'Einmal umsteigen, bitte.'],
  off: ['Ein mutiger Ausflug.', 'Anderes Ende der Republik.', 'Bitte wenden.'],
  none: ['Kein Tipp. Eingenickt?', 'Das Männchen steht noch am Start.', 'Zu langsam, die Zeit war aus.'],
};
const CH = {
  bull: ['Punktgenau! Besser geht’s nicht.', 'Volltreffer, wie ein Uhrwerk.', 'Auf den Punkt. Chapeau!', 'Da kennt sich jemand aus!'],
  near: ['Fast am Dorfplatz.', 'Sehr knapp daneben, sauber!', 'Zu Fuss wärst du gleich dort.'],
  ok: ['Passt schon.', 'Gar nicht schlecht.', 'Die Richtung stimmt.', 'Solide Ortskenntnis.'],
  so: ['Das Postauto fährt noch ein Stück.', 'Knapp vorbei ist auch daneben.', 'Da liegt noch ein Pass dazwischen.'],
  far: ['Falsches Tal, schöne Aussicht.', 'Einmal umsteigen in Olten, bitte.', 'Das war eher ein Bauchgefühl, oder?'],
  off: ['Ein mutiger Ausflug.', 'Anderes Ende der Schweiz.', 'Bitte wenden.'],
  none: ['Kein Tipp. Eingenickt?', 'Das Männchen steht noch am Start.', 'Zu langsam, die Zeit war aus.'],
};

export function grade(c, km, q) {
  if (km == null) return 'none';
  const d = c.decay;
  return km <= bullKm(c, q) ? 'bull' : km <= d * 0.2 ? 'near' : km <= d * 0.6 ? 'ok' : km <= d * 1.4 ? 'so' : km <= d * 3 ? 'far' : 'off';
}
export function comment(c, km, salt, q) {
  const list = ({ at: AT, de: DE, ch: CH }[c.id] || DE)[grade(c, km, q)];
  let h = 7; for (const ch of String(salt)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

export const listOf = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}`);

// Kurze Lagebeschreibung unter dem Schild, sobald aufgelöst ist
export function fact(c, q) {
  const o = item(c, q), st = (i) => c.states[i].n;
  if (q[0] === 'p') {
    const d = c.districts[o.d], parts = [];
    if (d && d.n !== o.n && !d.c) parts.push(`${c.words.district} ${d.n}`);
    if (st(o.s) !== o.n) parts.push(st(o.s));
    if (o.pop >= 50 && c.census) parts.push(`${fmtInt(o.pop)} Leute`);
    return parts.join(', ');
  }
  if (q[0] === 'd') return [st(o.s), o.pop && c.census ? `${fmtInt(o.pop)} Leute` : ''].filter(Boolean).join(', ');
  if (q[0] === 's') return [o.cap && o.cap !== o.n ? `Hauptstadt ${o.cap}` : '', o.pop ? `${fmtInt(o.pop)} Leute` : ''].filter(Boolean).join(', ');
  if (q[0] === 'm') return `${fmtInt(o.e)} m, ${listOf(o.s.map(st))}`;
  return o.s?.length ? listOf(o.s.map(st)) : '';
}

export function hintFor(c, q) {
  const o = item(c, q);
  if (q[0] === 's') return '';
  const s = Array.isArray(o.s) ? o.s : [o.s];
  return s.length > 3 ? '' : s.map((i) => c.states[i]?.n).filter(Boolean).join(', ');
}

export function shareText(c, list, name, link) {
  const medal = ['🥇', '🥈', '🥉'];
  return [`Punktgenau, ${c.name}`, ...list.slice(0, 5).map((p) => `${medal[p.rank - 1] || `${p.rank}.`} ${name(p.id)} ${fmtInt(p.sum)}`), link].filter(Boolean).join('\n');
}
export { fmtKm, fmtInt };
