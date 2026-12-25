// Orte nach Bekanntheit einstufen und mehrdeutige Namen aussortieren.
const bare = (s) => s.replace(/ \((?!Oder|Saale).*?\)$/, '');

export function grade(cfg, rows, small, districtAt) {
  const easy = new Set(cfg.easy), med = new Set(cfg.medium), odd = new Set(cfg.odd);
  const out = [], first = new Set();
  // „Altdorf (UR)“: Kürzel weglassen, wenn es den Namen sonst nicht gibt
  if (cfg.suffix) {
    const plain = (n) => n.replace(cfg.suffix, ''), cnt = {};
    for (const r of rows) if (r.pop >= cfg.minPop || r.c !== 'village') cnt[plain(r.n)] = (cnt[plain(r.n)] || 0) + 1;
    for (const r of rows) if (cfg.suffix.test(r.n) && (cnt[plain(r.n)] === 1 || cfg.bareOk?.includes(r.n))) r.n = plain(r.n);
  }
  // Handverlesene Stufen gelten nur für den größten Ort eines Namens
  for (const r of [...rows].sort((a, b) => b.pop - a.pop)) {
    const label = cfg.rename[r.n] || r.n, k = bare(label).toLowerCase(), top = !first.has(k);
    first.add(k);
    const has = (s) => s.has(r.n) || s.has(label) || (r.de && s.has(r.de));
    let lv = r.pop >= cfg.mediumPop ? 2 : r.pop >= cfg.hardPop ? 3 : 4;
    if (top && has(med)) lv = Math.min(lv, 2);
    if (top && has(easy)) lv = 1;
    if (lv === 4 && r.pop < cfg.minPop && !has(odd)) continue;
    out.push({ n: label, off: r.n, ll: r.ll, d: r.d, s: r.s, pop: r.pop, lv, odd: has(odd) });
  }
  for (const p of small.out) {
    const at = districtAt(p.ll), n = cfg.rename[p.n] || p.n;
    if (!at) { console.warn('außerhalb:', p.n); continue; }
    const e = out.find((o) => o.n === n && Math.hypot(o.ll[0] - p.ll[0], o.ll[1] - p.ll[1]) < 0.06), m = med.has(p.n) || easy.has(p.n);
    if (e) { if (m) e.lv = Math.min(e.lv, easy.has(p.n) ? 1 : 2); else e.odd ||= odd.has(p.n); continue; }
    out.push({ n, off: p.n, ll: p.ll, d: at.d, s: at.s, pop: 0, lv: m ? 2 : 5, odd: !m });
  }
  // Gleiche Namen: mit Zusatz in Klammern eindeutig, sonst nur, wenn der Ort klar der bekannte ist
  const by = new Map(); for (const p of out) { const k = bare(p.n).toLowerCase(); if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
  const keep = [], gone = [];
  for (const g of by.values()) for (const p of g) {
    const twin = g.filter((o) => o !== p), same = twin.some((o) => o.n === p.n);
    const ok = !twin.length || (/\(/.test(p.n) && !same) || p.lv === 1 || twin.every((o) => o.pop * 4 < p.pop) || (p.lv === 2 && twin.every((o) => o.lv > 2 && o.pop < 9000));
    (ok ? keep : gone).push(p);
  }
  console.log('mehrdeutig weggelassen', gone.length, gone.slice(0, 30).map((p) => `${p.n} ${p.pop}`).join(', '));
  return keep;
}

export function report(cfg, places, small) {
  const n = new Set(places.flatMap((p) => [p.n, p.off])), miss = (l) => l.filter((x) => !n.has(x) && !n.has(cfg.rename[x])).join(', ') || '-';
  console.log('Orte', places.length, 'Stufen', [1, 2, 3, 4, 5].map((l) => places.filter((p) => p.lv === l).length).join('/'), 'kurios', places.filter((p) => p.odd).length);
  console.log('fehlt leicht:', miss(cfg.easy)); console.log('fehlt mittel:', miss(cfg.medium)); console.log('fehlt kurios:', miss(cfg.odd));
  console.log('klein nicht gefunden:', small.miss.join(', ') || '-', '| gefunden:', small.out.map((p) => `${p.n} ${p.off.toFixed(1)}km ${p.c}`).join(', '));
}
