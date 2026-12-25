# Länderdaten neu bauen

Nur nötig, wenn sich Grenzen, Orte oder Schwierigkeitsstufen ändern sollen. Welche Orte leicht, mittel oder kurios sind und welche Flüsse, Seen und Berge vorkommen, steht in `at.mjs`, `de.mjs` und `ch.mjs`.

```sh
cd tools/map
npm install
mkdir -p quellen
git clone --depth 1 https://github.com/ginseng666/GeoJSON-TopoJSON-Austria quellen/austria
git clone --depth 1 https://github.com/c9wy4794zz-cmyk/kreisgrenzen quellen/kreisgrenzen
# quellen/bev.csv: Statistik Austria, "Bevölkerung zu Jahresbeginn seit 2002 nach administrativen Gebietseinheiten" als CSV
node build-at.mjs && node build-de.mjs && node build-ch.mjs
```

Orte, Gewässer und Gipfel laden die Skripte selbst von OpenFreeMap nach `kacheln/`. OpenFreeMap hebt alte Fassungen nicht ewig auf. Kommt nichts mehr, die aktuelle Fassung mit `OFM_VERSION=…` angeben.

Danach in `src/room.js` `VERSION` erhöhen und `npm test` laufen lassen.

`shapes.mjs` zeichnet die kleinen Länderumrisse in `src/shapes.js`. Die Reliefbilder `data/relief-*.webp` entstanden aus Terrain Tiles mit einem Skript, das hier nicht dabei ist.
