// Spielregeln und Datenquellen
import { h, sheet } from './dom.js';
import { figure } from './parts.js';

export function openHelp() {
  const step = (f, t, d) => h('li', figure(f), h('div', h('b', t), h('p', d)));
  sheet('So geht’s', h('div.stack',
    h('ol.steps',
      step(0, 'Ein Name erscheint', 'Ein Ort, ein Bezirk, ein Fluss, ein See oder ein Berg. Das stellt ihr vorher ein.'),
      step(1, 'Du setzt dein Männchen', 'Auf die Karte tippen oder ziehen. Mit zwei Fingern zoomst du hinein. „Hier ist es!“ legt dich fest.'),
      step(2, 'Dann siehst du die anderen', 'Erst wenn du dich festgelegt hast, siehst du, wo die anderen stehen.'),
      step(8, 'Wer näher dran ist, gewinnt', 'Mitten im Ort sind es 1000 Punkte, mit jedem Kilometer weniger. Nach der letzten Runde steht fest, wer aufs Stockerl kommt.')),
    h('p.small', 'Beim Fernseher: „Dieses Gerät ist der Fernseher“ wählen, dann mit den Handys den QR-Code scannen.'),
    h('h3', 'Woher die Karten kommen'),
    h('p.small', 'Grenzen Österreich: Flooh Perlot nach Statistik Austria (CC BY 4.0), Einwohner: Statistik Austria (CC BY 4.0). Grenzen Deutschland: © GeoBasis-DE / BKG (2026), dl-de/by-2-0, verändert. Grenzen Schweiz: Bundesamt für Statistik (BFS), GEOSTAT. Orte, Berge, Flüsse und Seen: © OpenStreetMap-Mitwirkende (ODbL), OpenMapTiles, OpenFreeMap. Ortsgrößen in Deutschland und der Schweiz: GeoNames (CC BY 4.0). Relief: Terrain Tiles von Mapzen und AWS. Schrift: Barlow (OFL).'),
    h('p.small', 'Angelehnt an ein Spiel aus der Sendung „Willkommen Österreich“. Ein privates Spiel unter Freunden, ohne Verbindung zum Sender.')));
}
