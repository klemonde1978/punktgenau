# Punktgenau

**Spielen: <https://klemonde1978.github.io/punktgenau/>**

Ein Karten-Ratespiel für bis zu 10 Leute. Ein Ort, Bezirk, Fluss, See oder Berg wird genannt, alle setzen ihr Männchen auf den Umriss von Österreich, Deutschland oder der Schweiz, und wer näher dran ist, gewinnt. Jeder spielt am eigenen Handy, ein Fernseher kann mitlaufen. Angelehnt an ein Spiel aus der Sendung „Willkommen Österreich“.

## So spielt ihr

1. Eine Person tippt auf **Spiel eröffnen** und schickt den Link, oder die anderen scannen den QR-Code oder tippen den vierstelligen Code ein. Ein Konto braucht niemand.
2. Vor dem Start stellt die Spielleitung ein: Land, was gesucht wird, wie schwer, was auf der Karte zu sehen ist, Bedenkzeit, Pausen, Rundenzahl und Wertung.
3. In jeder Runde siehst du die Tipps der anderen erst, wenn du dich selbst festgelegt hast. Wer das Spiel leitet und schon getippt hat, kann den anderen mit **Beeilung!** noch fünf Sekunden geben.
4. Nach der letzten Runde kommen die besten drei aufs Stockerl.

Am Fernseher oder Laptop die Seite öffnen und **Dieses Gerät ist der Fernseher** wählen. Allein geht es auch, gegen den Computer oder den eigenen Rekord, sogar ohne Internet.

**Schummeln** lässt sich mit einem zweiten Handy nicht ganz verhindern. Das Spiel macht es schwer: kurze Bedenkzeit (15 Sekunden sind voreingestellt), die eigene Seite darf nicht verlassen werden (sonst sehen es alle), und auf Wunsch zählt Tempo mit.

## Online stellen

Das Spiel besteht nur aus fertigen Dateien, es muss nichts gebaut werden.

**GitHub Pages:** Im Repository unter *Settings, Pages* als Quelle den Branch `main` und den Ordner `/ (root)` wählen. Das Spiel liegt dann unter `https://<name>.github.io/punktgenau/`.

Damit die Handys voneinander wissen, braucht es einen Vermittler, der Nachrichten weiterreicht. Auf GitHub Pages nimmt das Spiel dafür zwei öffentliche Testdienste gleichzeitig (EMQX und shiftr.io), einer davon genügt. Die kosten nichts, sind aber nur zum Ausprobieren gedacht und versprechen keine Verfügbarkeit.

**Eigener Vermittler (für den Dauerbetrieb):** `server/worker.js` ist ein kleiner Cloudflare Worker, der das Spiel ausliefert und die Nachrichten weiterreicht. Der Gratis-Tarif reicht dafür weit.

1. Gratis-Konto auf <https://dash.cloudflare.com> anlegen.
2. *Workers & Pages*, dann *Create application*, dann *GitHub* und dieses Repository wählen.
3. Name `punktgenau` lassen, *Save and Deploy*. Danach läuft das Spiel unter `https://punktgenau.<konto>.workers.dev` und findet den Vermittler von allein.

Soll das Spiel auf GitHub Pages bleiben und nur den eigenen Vermittler benutzen, kommt dessen Adresse in `src/net/vermittler.js` bei `EIGENER` hinein, zum Beispiel `wss://punktgenau.<konto>.workers.dev/raum`.

**Läuft alles?** Auf GitHub unter *Actions, Prüfen, Run workflow* spielt GitHub auf der veröffentlichten Seite ein kurzes Spiel mit einem Fernseher und zehn Handys durch, einmal über beide Testdienste und einmal über jeden allein. Außerdem klopft es bei den Testdiensten an. Das geht auch vom eigenen Rechner: `node tools/vermittler.mjs`.

**Bild zum Link:** Damit Messenger beim Teilen ein Bild zeigen, braucht `index.html` die volle Adresse, unter der das Spiel liegt: `<meta property="og:image" content="https://<name>.github.io/punktgenau/icons/teilen.jpg">`. Zieht das Spiel um, muss die Zeile mit.

**Was geht übers Netz?** Name, Männchen, Tipps und Spielstand. Alles wird am Gerät mit dem Raumcode verschlüsselt, der Vermittler sieht nur Zeichensalat, gespeichert wird dort nichts. Der Raumcode hat nur vier Buchstaben. Das reicht für ein Spiel, für Geheimnisse ist es nicht gedacht.

## Am eigenen Rechner ausprobieren

```sh
npx wrangler dev      # Spiel samt eigenem Vermittler, auch für mehrere Fenster
npm test              # Regeln, Spielraum, Verbindung, Länderdaten (Node 22, keine Pakete nötig)
```

Mit `?fenster=1` hinter der Adresse spielen auch die Fenster eines einzigen Browsers miteinander, ganz ohne Vermittler.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `src/game.js` | Regeln: Auslosung, Entfernung, Punkte, Computer-Gegner |
| `src/room.js` | Spielraum: gemeinsamer Stand, Spielleitung, was passiert, wenn jemand ausfällt |
| `src/net/` | Verbindung: eigener Vermittler, Testdienste, Vorschau bei Claude |
| `src/map.js` | Karte zeichnen, zoomen, Männchen setzen |
| `src/figures.js` | die zwölf Männchen |
| `src/ui/` | Startseite, Lobby, Einstellungen, Runde, Siegerehrung |
| `src/text.js` | Sprüche und Bezeichnungen |
| `data/` | Länderdaten und Reliefbilder |
| `server/worker.js`, `wrangler.jsonc` | eigener Vermittler |
| `sw.js` | macht das Spiel installierbar und offline spielbar |
| `tools/` | Länderdaten, App-Symbol und Vorschaubild neu erzeugen, Online-Spiel prüfen (`live.mjs`) |

Der Spielstand liegt auf keinem Server. Ein Gerät im Raum führt ihn und schickt ihn an alle, fällt es aus, übernimmt nach ein paar Sekunden ein anderes.

**Beim Ändern beachten:**

- Neue oder umbenannte Dateien in `sw.js` (Liste `FILES`) und in `index.html` (`modulepreload`) eintragen. `npm test` meldet, wenn etwas fehlt.
- Schriften, Symbole oder Reliefbilder geändert: in `sw.js` die Nummer bei `CACHE` erhöhen.
- Länderdaten oder das Format der Nachrichten geändert: in `src/room.js` `VERSION` erhöhen, damit alte und neue Fassungen nicht im selben Raum landen.

## Woher die Daten kommen

- Grenzen Österreich: [Flooh Perlot](https://github.com/ginseng666/GeoJSON-TopoJSON-Austria) nach Statistik Austria (CC BY 4.0), Einwohnerzahlen: Statistik Austria (CC BY 4.0)
- Grenzen Deutschland: © GeoBasis-DE / BKG (2026), [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), verändert, über [kreisgrenzen](https://github.com/c9wy4794zz-cmyk/kreisgrenzen)
- Grenzen Schweiz: Bundesamt für Statistik (BFS), GEOSTAT, über [swiss-maps](https://www.npmjs.com/package/swiss-maps). Diese Daten dürfen nur nicht-kommerziell verwendet werden.
- Orte, Flüsse, Seen und Gipfel: © OpenStreetMap-Mitwirkende (ODbL), über OpenMapTiles und OpenFreeMap
- Ortsgrößen in Deutschland und der Schweiz: GeoNames (CC BY 4.0)
- Relief: Terrain Tiles von Mapzen und AWS
- Schrift: Barlow (OFL, siehe `fonts/LICENSE-Barlow.txt`)

Die Quellen stehen im Spiel unter „So geht’s“, wie es die Lizenzen verlangen. Mehrdeutige Ortsnamen sind absichtlich nicht im Spiel. Wie die Länderdaten entstehen, steht in [tools/map](tools/map/README.md).
