/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   lot-capacity.js — WHAT A UTILITY PUBLISHES ACROSS THE WHOLE LOT, NOT AT ONE PIN
   (2027-01-01, "make sure that the sitefinder tool works as good in the state of
   new jersey as it does for ComEd … for feasibility etc").

   ComEd's sites are checked against every line at the county's lot lines
   (scripts/site-size-check.js). Elsewhere a study read the ONE figure nearest the
   pin. In New Jersey that matters more, not less: PSE&G and JCP&L publish points,
   not circuits, and at a 9.8 acre lot in Edison the point nearest the pin shows
   0 kW of load capacity with 1,030 kW published across the street.

   read()  rows are the utility's own, as the map layer reads them
           (hosting-layer.js, `side: 'load'`, the figure a battery is sized on);
           the ring is the lot's. Which are on the lot, and the best one near it.
   words() the sentences a study prints. It never changes what the study is judged
           on, never adds two figures together and never says which line serves the
           lot: that is the utility's answer.

   THE OTHER SERVICE ON THE LOT (2027-01-02). PSE&G maps a large customer's 26 kV
   service points beside the 13 kV ones, with room for power sent back and no load
   figure. Read on the load side alone, a plant with 12,000 kW of room at 26 kV came
   out as "0 kW out, it does not export". `o.out` is the same view's generation side:
   a point on the lot with more room than the study is judged on is said, with its
   voltage, and the first question is which voltage the bill is for. Never a size.

   Distances are omega-lot-gap.js's, straight lines in feet. Pure. */
'use strict';
var GAP = require('../../omega-lot-gap');
var NEAR_FT = 500;            /* how far past the lot line the utility's map is read */
var MAX_ROWS = 1500;

function n(v) { return Math.round(v).toLocaleString('en-US'); }
function feet(v) { return v < 10 ? 'under 10 ft' : 'about ' + n(Math.round(v / 10) * 10) + ' ft'; }
/* the lot's box, widened by NEAR_FT, as the layer door takes a view */
function viewOf(ring) {
  var la = ring.map(function (p) { return p[0]; }), ln = ring.map(function (p) { return p[1]; }), s = Math.min.apply(null, la), t = Math.max.apply(null, la);
  var dy = NEAR_FT / 364000, dx = dy / Math.max(0.2, Math.cos((s + t) / 2 * Math.PI / 180));
  return { s: s - dy, w: Math.min.apply(null, ln) - dx, n: t + dy, e: Math.max.apply(null, ln) + dx, z: 16 };
}
/* a drawn row as the rings gapFt measures: a line is its segments, so it never encloses anything */
function shapeOf(r) {
  if (r.t === 'p') return [[[r.c[1], r.c[0]], [r.c[1], r.c[0]]]];
  var out = [];
  (r.c || []).forEach(function (part) {
    var p = part.map(function (x) { return [x[1], x[0]]; });
    if (r.t === 'g') { if (p.length > 2) out.push(p); return; }
    for (var i = 1; i < p.length; i++) out.push([p[i - 1], p[i]]);
  });
  return out;
}
function read(rows, ring, o) {
  if (!Array.isArray(rows) || !Array.isArray(ring) || ring.length < 3) return null;
  var lot = [ring.map(function (p) { return [p[1], p[0]]; })], on = [], off = [], kind = '';
  lot[0].push(lot[0][0]);
  rows.slice(0, MAX_ROWS).forEach(function (r) {
    var kw = r && r.kw != null && isFinite(Number(r.kw)) ? Number(r.kw) : null, s = r ? shapeOf(r) : [], ft;
    if (kw == null || !s.length) return;
    ft = GAP.gapFt(lot, s);
    if (ft > NEAR_FT) return;
    kind = kind || r.t;
    (ft === 0 ? on : off).push({ kw: kw, id: String(r.id || '').slice(0, 60), ft: ft, kv: r.kv != null ? r.kv : null, at: r.t === 'p' ? r.c.join() : '' });
  });
  function best(list) { return list.slice().sort(function (a, b) { return b.kw - a.kw || a.ft - b.ft; })[0] || null; }
  var top = best(on), near = best(off), out = outOf(o && o.out, lot, on), kws = on.map(function (x) { return x.kw; });
  return { utility: String(o && o.utility || ''), what: kind === 'l' ? 'line section' : kind === 'g' ? 'grid cell' : 'service point', withinFt: NEAR_FT, truncated: !!(o && o.truncated) || rows.length > MAX_ROWS,
    on: { count: on.length, minKw: on.length ? Math.min.apply(null, kws) : null, maxKw: top ? top.kw : null, id: top ? top.id : '', kv: top ? top.kv : null }, out: out,
    near: near && (!top || near.kw > top.kw) ? { kw: near.kw, id: near.id, ft: Math.round(near.ft) } : null };
}
/* the most room for power sent back at a place on the lot where the utility gives no load figure */
function outOf(rows, lot, on) {
  var have = {}, list = [], top;
  if (!Array.isArray(rows)) return null;
  on.forEach(function (x) { if (x.at) have[x.at] = 1; });
  rows.slice(0, MAX_ROWS).forEach(function (r) {
    if (!r || r.t !== 'p' || !(Number(r.kw) > 0) || have[r.c.join()] || GAP.gapFt(lot, shapeOf(r)) > 0) return;
    list.push({ kw: Number(r.kw), kv: r.kv != null ? r.kv : null });
  });
  top = list.slice().sort(function (a, b) { return b.kw - a.kw; })[0];
  return top ? { kw: top.kw, kv: top.kv, count: list.filter(function (x) { return x.kv === top.kv && x.kw === top.kw; }).length } : null;
}
/* { words, ask } for the figure the study is judged on; null where the lot's own map was not read. offLotKw: the higher
   figure of the nearest point, which the study set aside for the lot's own; unsure: the lot is only the nearest one to the
   address and shows less, so nothing was set aside (feasibility.js onLot) */
function words(lot, judgedKw, offLotKw, unsure, outKw) {
  if (!lot || !lot.on) return null;
  var who = lot.utility || 'the utility', out = [], ask = '', service = '', x = lot.out && lot.out.kw > (outKw || 0) ? lot.out : null, c = lot.on, top = c.maxKw, name = function (x) { return x.id ? x.id + ', ' : ''; };
  if (c.count) out.push('On the lot itself ' + who + ' publishes ' + n(c.count) + ' ' + lot.what + (c.count === 1 ? '' : 's') + ', ' + (c.minKw === top ? n(top) + ' kW of load capacity' + (c.count === 1 ? '' : ' each') : 'from ' + n(c.minKw) + ' to ' + n(top) + ' kW of load capacity') + '.');
  else out.push('None of ' + who + '\'s published ' + lot.what + 's is on the lot itself.');
  if (judgedKw != null && c.count && top > judgedKw) ask = 'Another ' + lot.what + ' on the lot shows more than this study is judged on: ' + name(c) + n(top) + ' kW against ' + n(judgedKw) + ' kW. Ask ' + who + ' which one would serve the battery.';
  if (offLotKw != null && c.count) {
    out.push('The ' + lot.what + ' nearest the address shows ' + n(offLotKw) + ' kW and is not on the lot, so this study is judged on the lot\'s own.');
    ask = 'The ' + lot.what + ' nearest the address shows ' + n(offLotKw) + ' kW and is not on the lot, which shows ' + n(judgedKw) + ' kW: ask ' + who + ' whether the site can be served from it, and what extending to it costs.';
  }
  if (unsure && c.count && judgedKw != null) ask = 'The address lands in the street. The nearest lot, which may be a neighbour\'s, shows ' + n(top) + ' kW, and this study is judged on a ' + lot.what + ' near the address at ' + n(judgedKw) + ' kW: confirm the parcel number, then ask ' + who + ' which one would serve it.';
  if (lot.near && (judgedKw == null || lot.near.kw > judgedKw)) {
    out.push('Within ' + n(lot.withinFt) + ' ft of the lot line the most it publishes is ' + n(lot.near.kw) + ' kW' + (lot.near.id ? ' (' + lot.near.id + ')' : '') + ', ' + feet(lot.near.ft) + ' away in a straight line.');
    if (!ask) ask = 'The most load capacity near the lot is ' + n(lot.near.kw) + ' kW, ' + feet(lot.near.ft) + ' off it: ask ' + who + ' whether the site can be served from there, and what extending to it costs.';
  }
  if (x) {
    var at = (x.count === 1 ? 'a service point' : n(x.count) + ' service points') + ' on the lot' + (x.kv ? ' at ' + x.kv + ' kV' : ''), mine = c.kv && c.kv !== x.kv ? ' at ' + c.kv + ' kV' : '';
    out.push('It also shows ' + at + ' with ' + n(x.kw) + ' kW of room for power sent back and no load figure.');
    service = 'Find the service voltage first: the rate on the electric bill says it. ' + who + ' also shows ' + at + ', with ' + n(x.kw) + ' kW of room for power sent back and no load figure, and this study is judged on the lot\'s service points' + mine + '. If the site is served ' + (x.kv ? 'at ' + x.kv + ' kV' : 'from there') + ', the size and the export answer both change: ask ' + who + ' for both figures.';
  }
  if (lot.truncated) out.push('More is published here than its map returned.');
  return { words: out.join(' '), ask: ask, service: service, out: x ? { kw: x.kw, kv: x.kv, judgedKv: c.kv || null } : null };
}
module.exports = { NEAR_FT: NEAR_FT, viewOf: viewOf, shapeOf: shapeOf, read: read, words: words };
