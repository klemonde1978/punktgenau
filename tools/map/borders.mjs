// Grenzen: aus Verwaltungsflächen eine kompakte Topologie (Bögen + Flächen) bauen.
import { makeProjection, mapshaperRun, UNIT_M, delta } from './lib.mjs';

// features: GeoJSON-Features (WGS84) mit properties {d: Bezirks-Schlüssel, s: Landes-Schlüssel}
export async function buildBorders(features, projDef, { interval = 220, islands = 0 } = {}) {
  const input = { 'in.json': JSON.stringify({ type: 'FeatureCollection', features }) };
  const minIsland = islands ? `-filter-islands min-area=${islands}km2 remove-empty ` : '';
  const cmd = `-i in.json -proj "${projDef}" ${minIsland}-simplify weighted interval=${interval} keep-shapes stats -clean `
    + '-dissolve d copy-fields=s + name=districts -dissolve s target=districts + name=states -dissolve target=states + name=country '
    + '-o out.json format=topojson no-quantization target=districts,states,country';
  const out = await mapshaperRun(cmd, input);
  const topo = JSON.parse(out['out.json'].toString());
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const a of topo.arcs) for (const [x, y] of a) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const M = 0; // Rand kommt erst in der Anzeige dazu
  const toUnit = ([x, y]) => [(x - x0) / UNIT_M + M, (y1 - y) / UNIT_M + M];
  const project = makeProjection(projDef);
  const fwd = (lonlat) => toUnit(project(lonlat));
  const arcs = topo.arcs.map((a) => a.map(toUnit));
  const geoms = (name) => topo.objects[name].geometries.map((g) => ({
    p: g.properties, a: g.type === 'Polygon' ? [g.arcs] : g.arcs,
  }));
  const districts = geoms('districts'), states = geoms('states'), country = geoms('country');
  // Bogenart: 0 Außengrenze, 1 Landesgrenze, 2 Bezirksgrenze
  const use = arcs.map(() => []);
  for (const d of districts) for (const poly of d.a) for (const ring of poly) for (const i of ring) use[i < 0 ? ~i : i].push(d.p.s);
  const kind = use.map((u) => (u.length < 2 ? 0 : u[0] !== u[1] ? 1 : 2));
  return {
    w: Math.ceil((x1 - x0) / UNIT_M), h: Math.ceil((y1 - y0) / UNIT_M),
    arcs, kind, districts, states, country, fwd,
    enc: arcs.map(delta), bboxM: [x0, y0, x1, y1],
  };
}

export function rings(polys, arcs) { // Bogen-Indizes -> Koordinatenringe
  return polys.map((poly) => poly.map((ring) => {
    const o = [];
    for (const i of ring) { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; o.push(...(o.length ? a.slice(1) : a)); }
    return o;
  }));
}
