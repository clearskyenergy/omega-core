/* scripts/_lib/lot-hazards.js — the roads, water, pipelines and overhead lines on a lot, as ground a battery keeps off. Pure.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   A lot line and the buildings on record say nothing of the road that runs
   through a campus or the pond beside it, and a layout by rule once stood a
   battery on both. The map is OpenStreetMap, asked through the platform's ONE
   client (api/grid-atlas.js `overpass`). When it does not answer, the
   government's own records stand in: Census roads, USGS water, and the EIA's
   gas transmission lines. They draw less, so what is not on them is said.

     query(box)            the one question to the map
     features(elements)    the map's answer  → [{ kind, name, line | ring }]
     backup(answers)       the records' answer in the same shape
     avoid(list)           → rings a cabinet stands outside of, margin included
     words(list, lots)     what of it is on or beside the lot, for a person

   The half widths are this file's own screening figures, not an easement: a
   line on a map is the middle of a road or a pipe, and the real right of way
   is on the title. */
'use strict';
var FT = 364567;
/* kind: [feet kept clear each side of the mapped line, the word] */
var HALF = { highway: [30, 'a main road'], road: [18, 'a road'], drive: [12, 'a drive'], rail: [25, 'a railway'], stream: [15, 'a stream'], water: [10, 'open water'], pipeline: [25, 'a pipeline'], power: [15, 'an overhead power line'],
  /* the lot's own parking: a battery often takes some of it, so it is said and not kept off */
  aisle: [0, 'a parking aisle'] };
var MAIN = /^(motorway|trunk|primary|secondary)(_link)?$/, SMALL = /^(service|track|busway)$/, FOOT = /^(footway|path|cycleway|steps|pedestrian|bridleway|corridor|proposed|construction|elevator|platform)$/;

/* box: { s, w, n, e } */
function boxOf(lots, padFt) {
  var all = [].concat.apply([], lots), la = all.map(function (p) { return p[1]; }), lo = all.map(function (p) { return p[0]; }), m = (padFt || 60) / FT, s = Math.min.apply(null, la), n = Math.max.apply(null, la), k = Math.cos(s * Math.PI / 180);
  return { s: s - m, n: n + m, w: Math.min.apply(null, lo) - m / k, e: Math.max.apply(null, lo) + m / k };
}
function query(b) {
  var at = '(' + [b.s, b.w, b.n, b.e].map(function (v) { return v.toFixed(6); }).join(',') + ');';
  return '[out:json][timeout:25];(way["highway"]' + at + 'way["waterway"]' + at + 'way["natural"="water"]' + at + 'relation["natural"="water"]' + at + 'way["man_made"="pipeline"]' + at + 'way["power"~"^(line|minor_line)$"]' + at + 'way["railway"~"^(rail|light_rail)$"]' + at + ');out geom;';
}
function pts(g) { return (g || []).filter(function (p) { return p && isFinite(p.lat) && isFinite(p.lon); }).map(function (p) { return [p.lon, p.lat]; }); }
function same(a, b) { return Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9; }
/* a lake drawn in pieces: the pieces joined end to end, and what does not close is left a line */
function stitch(list) {
  var out = [], left = list.filter(function (l) { return l.length > 1; }).map(function (l) { return l.slice(); });
  while (left.length) {
    var r = left.shift(), i, grew = true;
    while (grew && !same(r[0], r[r.length - 1])) { grew = false; for (i = 0; i < left.length; i++) { var z = r[r.length - 1], l = left[i]; if (same(z, l[0])) r = r.concat(l.slice(1)); else if (same(z, l[l.length - 1])) r = r.concat(l.slice().reverse().slice(1)); else continue; left.splice(i, 1); grew = true; break; } }
    out.push(r);
  }
  return out;
}
function road(k) { return FOOT.test(k) ? '' : MAIN.test(k) ? 'highway' : SMALL.test(k) ? 'drive' : 'road'; }
function features(elements) {
  var out = [];
  (elements || []).forEach(function (el) {
    var t = el.tags || {}, name = String(t.name || t.operator || t.substance || '').slice(0, 60), line = pts(el.geometry), under = /^(yes|culvert|covered|building_passage)$/.test(t.tunnel || '') || t.location === 'underground';
    var put = function (kind) { if (kind && line.length > 1) out.push({ kind: kind, name: name, line: line }); };
    if (t.natural === 'water') {
      var rings = el.type === 'relation' ? stitch((el.members || []).filter(function (m) { return m.role !== 'inner'; }).map(function (m) { return pts(m.geometry); })) : [line];
      rings.forEach(function (r) { if (r.length > 3 && same(r[0], r[r.length - 1])) out.push({ kind: 'water', name: name, ring: r.slice(0, -1) }); else if (r.length > 1) out.push({ kind: 'water', name: name, line: r }); });
    } else if (t.man_made === 'pipeline') put('pipeline');          /* buried or not, nothing is built on it */
    else if (t.railway) put(under ? '' : 'rail');
    else if (t.power) put('power');
    else if (t.waterway) put(under || /^(dam|weir|lock_gate|waterfall)$/.test(t.waterway) ? '' : 'stream');
    else if (t.highway) put(under ? '' : t.service === 'parking_aisle' ? 'aisle' : road(t.highway));
  });
  return out;
}
/* answers: { roads, water, streams, gas }: each an ArcGIS feature list, or null when that record did not answer. tagsOf: osm-backup.js roadTags */
function backup(answers, tagsOf) {
  var out = [], lines = function (list, kindOf) { (list || []).forEach(function (f) { var k = kindOf(f.attributes || {}); if (!k) return; ((f.geometry && f.geometry.paths) || []).forEach(function (p) { if (p.length > 1) out.push({ kind: k.kind, name: k.name || '', line: p }); }); }); };
  lines(answers.roads, function (a) { var t = tagsOf(a); return t && { kind: road(t.highway), name: t.name }; });
  lines(answers.streams, function (a) { return { kind: 'stream', name: a.gnis_name || a.GNIS_NAME || '' }; });
  lines(answers.gas, function (a) { return { kind: 'pipeline', name: a.Operator || '' }; });
  (answers.water || []).forEach(function (f) { ((f.geometry && f.geometry.rings) || []).slice(0, 1).forEach(function (r) { if (r.length > 3) out.push({ kind: 'water', name: (f.attributes || {}).gnis_name || '', ring: r.slice(0, -1) }); }); });
  return out.filter(function (x) { return x.kind; });
}
/* each length of a line as a box round it; an outline as itself, its edge widened */
function avoid(list) {
  var out = [];
  list.forEach(function (x) {
    if (!HALF[x.kind][0]) return;
    var half = HALF[x.kind][0], line = x.line || x.ring.concat([x.ring[0]]), k = Math.cos(line[0][1] * Math.PI / 180) * FT, i;
    if (x.ring) out.push(x.ring);
    for (i = 1; i < line.length; i++) {
      var a = line[i - 1], b = line[i], dx = (b[0] - a[0]) * k, dy = (b[1] - a[1]) * FT, L = Math.sqrt(dx * dx + dy * dy); if (L < 0.01) continue;
      var ux = dx / L * half, uy = dy / L * half, at = function (p, s, t) { return [p[0] + (s * ux - t * uy) / k, p[1] + (s * uy + t * ux) / FT]; };
      out.push([at(a, -1, -1), at(b, 1, -1), at(b, 1, 1), at(a, -1, 1)]);
    }
  });
  return out;
}
function within(p, r) { var k = false, i, j; for (i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) k = !k; return k; }
/* the ones whose mapped line is on the lot, a kind at a time: every few feet of the line is asked */
function onLot(list, lots) {
  return list.filter(function (x) {
    var line = x.line || x.ring.concat([x.ring[0]]), i, j, n;
    for (i = 1; i < line.length; i++) { n = Math.min(400, Math.ceil(Math.max(Math.abs(line[i][0] - line[i - 1][0]), Math.abs(line[i][1] - line[i - 1][1])) * FT / 5)) || 1; for (j = 0; j <= n; j++) { var p = [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * j / n, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * j / n]; if (lots.some(function (r) { return within(p, r); })) return true; } }
    return false;
  });
}
function words(list, lots) {
  var by = {}; onLot(list, lots).forEach(function (x) { var b = by[x.kind] = by[x.kind] || { kind: x.kind, word: HALF[x.kind][1], halfFt: HALF[x.kind][0], names: [] }; if (x.name && b.names.indexOf(x.name) < 0) b.names.push(x.name); });
  return Object.keys(HALF).filter(function (k) { return by[k]; }).map(function (k) { return by[k]; });
}
module.exports = { HALF: HALF, boxOf: boxOf, query: query, features: features, backup: backup, avoid: avoid, words: words };
