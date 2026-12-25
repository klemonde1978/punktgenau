// Wer reicht die Nachrichten zwischen den Geräten weiter? Lesen kann sie ohnehin niemand,
// sie sind mit dem Raumcode verschlüsselt.

// Adresse des eigenen Vermittlers (server/worker.js), zum Beispiel
// 'wss://punktgenau.meinname.workers.dev/raum'. Leer lassen, wenn das Spiel selbst auf dem
// Worker liegt: Dann findet es ihn von allein.
export const EIGENER = '';

// Ohne eigenen Vermittler: öffentliche Testdienste, beide gleichzeitig. Gut zum Ausprobieren,
// aber ohne Garantie. Für den Dauerbetrieb ist der eigene Vermittler gedacht.
export const TESTDIENSTE = ['wss://broker.emqx.io:8084/mqtt', 'wss://public:public@public.cloud.shiftr.io:443/mqtt'];

let own = null;

// Liefert die Adresse des eigenen Vermittlers oder '' (dann Testdienste). Alle Geräte eines
// Raums müssen zum selben Ergebnis kommen, darum zählt nur eine klare Antwort der Seite.
export function ownRelay() {
  if (EIGENER) return Promise.resolve(EIGENER);
  if (location.hostname.endsWith('.github.io')) return Promise.resolve('');
  return own ||= ask();
}

async function ask() {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch('raum', { cache: 'no-store' });
      if (r.ok) return (await r.text()) === 'punktgenau' ? new URL('raum', location.href).href.replace(/^http/, 'ws') : '';
      if (r.status === 404) return '';
    } catch { /* gerade kein Netz, gleich noch einmal */ }
    await new Promise((ok) => { setTimeout(ok, Math.min(5000, 500 * 2 ** n)); });
  }
}
