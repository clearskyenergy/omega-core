/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   THE CATALOGUE'S CIRCUITS, READ ONCE ON THE SERVER.

   A listing's serving circuit and its published hosting capacity used to be
   read in the browser, from the hosting polygons drawn for the map's current
   view. That works for a screen of pins and fails for a county: the phone
   app lists 100 listings across Cook County, the polygon layer refuses an
   extent that wide, and every card says "Circuit unknown". So the scheduled
   worker asks ComEd once per matched listing (the same point query, the same
   46 m rule the desktop tool uses), writes the answer onto the row, and from
   then on any client can sort the whole catalogue by available kW without
   drawing anything. A row records that it was tried, so a listing with no
   published circuit is not asked again; a fresh import clears it all.

   Pure apart from `fetchJson`, which the tests replace. */
'use strict';
var S = require('./comed-service');
var SERVICE_NAME = (S.SERVICE.split('/services/')[1] || '').split('/')[0];
/* THE LADDER, finest grain first: the same five layers ComEd's own viewer
   switches between by zoom, and the order omega-comed-layers.js probePoint
   walks them in the browser. Layer 75 is the circuit itself, buffered, and is
   the only grain that says which feeder serves a point. Below it ComEd
   publishes the BEST circuit in a block (a sixteenth-section, a quarter-
   section, a square mile, a township): that is what its map shows where no
   buffered circuit reaches, so it is what the listing shows, and the row says
   which grain it was read at. The first version asked layer 75 alone, and a
   rural lot 60 m from the wire read "no ComEd circuit" on a map that was
   shaded with one. */
var LADDER = [
  { layer: S.ATTRIB_LAYER, distance: S.NEAREST_M, addressResolved: true, grain: 'the buffered circuit, within ' + S.NEAREST_M + ' m' },
  { layer: 74, distance: 0, addressResolved: false, grain: 'sixteenth-section block, best circuit in the block' },
  { layer: 73, distance: 0, addressResolved: false, grain: 'quarter-section block, best circuit in the block' },
  { layer: 72, distance: 0, addressResolved: false, grain: 'section (1 x 1 mi) block, best circuit in the block' },
  { layer: 71, distance: 0, addressResolved: false, grain: 'township (6 x 6 mi) block, best circuit in the block' }
];
/* Rows read under an earlier ladder are asked again when they came back empty.

   VERSION 4 (2026-12-23, Tommy, of 939 Bunker Hill Rd on ComEd's H321: "we
   need to properly reflect the net load capcity for bess"): THE ROW KEEPS
   BOTH SIDES. ComEd publishes two figures for a circuit, net generation
   capacity (PV_HC_kW) and net load capacity (EV_HC_kW), and a battery figure
   (BESS_HC) that is the smaller of the two on 5,529 of its 5,530 circuits.
   This pass kept the battery figure alone, so a listing on a circuit with no
   generation capacity and 2,810 kW of load capacity read "No capacity" and
   could not say which side was zero: 2,468 circuits that day. The three
   figures and the queue now ride on the row as `published`, under the field
   names the Site Finder's one set of blocks reads (listing-circuit.js
   comedShape lays every other utility's the same way). A row attributed
   before this carries none, so it is read again.

   THE SAME LADDER SIZES THE BATTERY ON THE LOAD SIDE (2026-12-29, Tommy, asked
   whether a battery on H321 should be sized on its net load capacity or stay
   at the both-ways figure: "Use net load"). The row's `nameplate` was BESS_HC
   less the queue, so H321 was a 0 kW circuit for a battery. It is now ComEd's
   net load capacity as its map prints it (sizeOf, below), and the row says so
   (`circuit.sized`). Ladder 4 was never run before this rule, so one re-read
   of each attributed row brings both: its two sides and its figure. */
var VERSION = 4;
function sourceOf(step) { return 'ComEd BESS hosting capacity, layer ' + step.layer + ': ' + step.grain; }
var SOURCE = sourceOf(LADDER[0]);

/* Matched positions only (on the parcel, or along its street): an area-centre
   pin is somebody's ZIP, not their parcel, and a circuit read there would be
   quoted as if it were. A row this ladder read is done, whatever it found; a
   row an earlier ladder read is read again. */
/* ComEd is an Illinois utility: a listing the catalogue places in another
   state is never asked (a listing set may be another state altogether), and
   is left unmarked rather than stamped "no circuit" by a map that does not
   cover it. A row with no state on it is asked, as before. */
function inState(r) { var st = String(r.state || '').trim().toUpperCase(); return !st || st === 'IL' || st === 'ILLINOIS'; }
function candidates(rows) {
  return rows.filter(function (r) {
    if (!r || r.lat == null || r.lon == null || !r.geocode || r.geocode.status !== 'matched') return false;
    if (!inState(r)) return false;
    var c = r.circuit;
    if (!(c && c.attempted)) return true;
    /* another utility's answer, laid over the row by the national door: never ComEd's to re-read */
    if (c.national) return false;
    /* Read under an earlier ladder: read again, whatever it found. A row that ladder left empty may sit in a block
       this one asks; one it attributed carries the both-ways figure less the queue (and, before ladder 4, neither
       of its two sides), where this ladder sizes the battery on the load side. */
    return !(c.ladder >= VERSION);
  });
}
/* Does the row carry what its utility published for the circuit? */
function sided(r) { var p = r && r.published; return !!(p && typeof p === 'object' && (p.PV_HC_kW != null || p.EV_HC_kW != null || p.BESS_HC != null)); }
function num(v) { v = Number(v); return isFinite(v) ? v : null; }
/* One published side. A blank is not a zero: a figure ComEd leaves empty is left off the row. */
function side(v) { if (v == null || v === '') return null; v = Number(v); return isFinite(v) && v >= 0 ? v : null; }
/* What ComEd publishes for the circuit, under the names the Site Finder's blocks read
   (FEEDER, SS_N, BESS_HC, PV_HC_kW, EV_HC_kW, Feeder_Q: listing-circuit.js comedShape). */
/* ONE SIDE AT ZERO IS NOT AN EMPTY CIRCUIT (2026-12-23). Where nothing is left for a battery and the utility still
   publishes capacity on the OTHER side, which side that is and its kW, for the map's pin: { side: 'load' | 'gen', kw }.
   'load': the load side has it (generation is 0, or the queue is at least the whole generation side). 'gen':
   generation has it (load is 0). null where a battery has capacity (`left` > 0), the row lacks either side, the map
   is not a battery's (generation-only or load-only), or the battery figure is not the smaller of the two. A row
   sized on its load side (2026-12-29: ComEd) is never 'load': the load side IS its figure, so it has nothing left
   only where that side is 0. It sizes nothing: the page's natSide / sideStop say the same of an opened card. */
function standing(row, left) {
  var p = row && row.published, c = row && row.circuit;
  if (!p || typeof p !== 'object' || !c || c.status !== 'attributed' || left > 0) return null;
  if (c.national && c.basis !== 'storage') return null;
  var pv = side(p.PV_HC_kW), ev = side(p.EV_HC_kW), bess = side(p.BESS_HC), q = side(p.Feeder_Q);
  if (pv == null || ev == null) return null;
  /* A row sized on its load side (ComEd, sizeOf; any utility that publishes one, listing-circuit.js LOAD_SIZED)
     has nothing left only when the load side is 0: the both-ways figure plays no part in it, so one that is not
     the smaller of the two (W109) does not hide the pin. Where the row carries what its utility's own queue rule
     and any restriction leave on the generation side (circuit.gen, a reading through the national door), that is
     the figure the pin gives, and a generation side with nothing left is no side standing. */
  if (c.sized === 'load') {
    var g = c.national && c.gen && typeof c.gen.leftKw === 'number' ? c.gen.leftKw : pv;
    return ev === 0 && g > 0 ? { side: 'gen', kw: g } : null;
  }
  if (bess != null && Math.abs(bess - Math.min(pv, ev)) > 1) return null;
  if (ev > 0 && (pv === 0 || (q != null && q >= pv))) return { side: 'load', kw: ev };
  if (ev === 0 && pv > 0) return { side: 'gen', kw: pv };
  return null;
}
function publishedOf(a, id) {
  var o = { FEEDER: id, SS_N: String(a.SS_N || '').trim() }, pv = side(a.PV_HC_kW), ev = side(a.EV_HC_kW), bess = side(a.BESS_HC), q = side(a.Feeder_Q);
  /* ComEd's second names for the circuit and its substation, and its battery profile (2026-12-29): the card shows
     the substation as ComEd's map names it (SS) with the alias beside, never the alias as "Substation" */
  var fa = String(a.Feeder_N || '').trim(), ss = String(a.SS || '').trim(), bp = String(a.FDR_BP || '').trim();
  if (fa && fa !== id) o.Feeder_N = fa.slice(0, 40);
  if (ss) o.SS = ss.slice(0, 40);
  if (bp) o.FDR_BP = bp.slice(0, 8);
  if (pv != null) o.PV_HC_kW = pv;
  if (ev != null) o.EV_HC_kW = ev;
  if (bess != null) o.BESS_HC = bess;
  if (q != null) o.Feeder_Q = q;
  return o;
}
/* THE BATTERY'S FIGURE FOR A COMED CIRCUIT, AND WHAT COMES OFF IT. ONE RULE
   (2026-12-29, Tommy: "Use net load"), the server twin of omega-comed-layers.js
   sizeOf, held to it by scripts/tests/tcomedsides.js.

   A battery is sized on the LOAD side: ComEd's Estimated Net Load Capacity
   (EV_HC_kW), as its map prints it. The queue (Feeder_Q, "Feeder DER in Queue")
   is generation waiting to connect and is NOT taken off the load side; it stays
   on the row's `published` record, where the card reads it beside the
   generation side. Where ComEd leaves the load side blank the figure before
   this rule stands: BESS_HC, the smaller of the two sides, less the queue.
   `sized` says which: 'load' or 'storage'. A circuit with neither figure has
   no nameplate (null): a blank is never a 0 kW circuit, and pick() passes it by. */
function sizeOf(a) {
  var ev = side(a && a.EV_HC_kW);
  if (ev != null) return { nameplate: ev, queue: 0, sized: 'load' };
  return { nameplate: side(a && a.BESS_HC), queue: Math.max(0, num(a && a.Feeder_Q) || 0), sized: 'storage' };
}
/* Which circuit, when the buffer overlaps more than one: the one with the
   most capacity left, which is what a rep would quote. A feature that names
   no feeder (a block ComEd joined to nothing) is not a circuit, and neither is
   one ComEd publishes no figure for: it was read as a 0 kW circuit, which is
   a statement ComEd did not make (none of its 5,530 circuits was blank on
   2026-12-29, so nothing on a card moved). */
function pick(features) {
  var best = null, bestAvail = -Infinity;
  S.legacy({ features: features || [] });   /* a caller's own fetch: ComEd's renamed fields read as the ones below */
  (features || []).forEach(function (f) {
    var a = f && f.attributes; if (!a) return;
    var id = String(a.Feeder || a.Feeder_N || '').trim(); if (!id) return;
    var z = sizeOf(a); if (z.nameplate == null) return;
    var avail = z.nameplate - z.queue;
    if (avail > bestAvail) { bestAvail = avail; best = { feederId: id, sub: String(a.SS_N || '').trim(), nameplate: z.nameplate, queue: z.queue, sized: z.sized, published: publishedOf(a, id) }; }
  });
  return best;
}
function apply(row, hit, at, step) {
  step = step || LADDER[0];
  row.circuit = { attempted: true, status: hit ? 'attributed' : 'none', at: at, source: hit ? sourceOf(step) : 'ComEd BESS hosting capacity, layers ' + LADDER.map(function (l) { return l.layer; }).join(', '), service: SERVICE_NAME, ladder: VERSION };
  if (hit) {
    row.circuit.layer = step.layer; row.circuit.addressResolved = !!step.addressResolved; row.circuit.grain = step.grain;
    row.feederId = hit.feederId; row.sub = hit.sub; row.nameplate = hit.nameplate; row.queue = hit.queue;
    /* which published figure the row's nameplate is: the load side, or (where ComEd leaves that blank) the both-ways one */
    row.circuit.sized = hit.sized || 'storage';
    /* both sides and the both-ways figure, as published: the card says each, and which side a zero is */
    if (hit.published) row.published = hit.published; else delete row.published;
    /* Named by the utility pass while layer 75 alone was asked: it is on a ComEd circuit. */
    delete row.utility;
  }
  else { row.feederId = ''; row.sub = ''; row.nameplate = null; row.queue = 0; delete row.published; }
}
/* One listing down the ladder. Returns { hit, step } (hit null: no grain
   names a circuit here, which is a point outside ComEd's territory), or throws
   on a transport or service error so the caller marks nothing. */
async function readPoint(lat, lon, fetchJson) {
  var got = {};
  async function read(i) {
    if (got[i]) return got[i];
    var step = LADDER[i], j = await fetchJson(S.pointQueryUrl(lat, lon, step.layer, step.distance));
    if (!j || j.error || !Array.isArray(j.features)) throw new Error(j && j.error ? 'ComEd service error ' + (j.error.code || '') + ' ' + (j.error.message || '') : 'ComEd answered without features');
    return (got[i] = j.features);
  }
  var last = LADDER.length - 1;
  for (var i = 0; i < LADDER.length; i++) {
    var hit = pick(await read(i));
    if (hit) return { hit: hit, step: LADDER[i] };
    /* Is the point ComEd's at all? The finer block layers have holes inside the
       territory (3510 W Belden Ave, Chicago: nothing on 74, a circuit on 73), so
       an empty one settles nothing. The coarsest, the township, tiles it: empty
       there is a point ComEd does not serve, and that is asked before the layers
       between, so a listing downstate costs three requests and not five. */
    if (i === 1 && i < last && !got[1].length && !(await read(last)).length) return { hit: null, step: LADDER[last] };
  }
  return { hit: null, step: LADDER[last] };
}
/* One bounded pass over the rows not yet tried. Stops at the first transport
   or service error rather than marking rows tried on an answer it never got:
   that is what a service rotation looks like, and the fix is a constant in
   comed-service.js, not 3,000 rows stamped "no circuit". */
async function attributeRows(rows, fetchJson, opts) {
  opts = opts || {};
  var budget = opts.budgetMs || 25000, conc = Math.max(1, opts.concurrency || 4), start = Date.now();
  var now = opts.now || function () { return new Date().toISOString(); };
  var todo = candidates(rows), i = 0, attempted = 0, attributed = 0, block = 0, none = 0, stop = false, transportError = null;
  async function worker() {
    while (!stop && i < todo.length && Date.now() - start < budget) {
      var r = todo[i++], res;
      try { res = await readPoint(r.lat, r.lon, fetchJson); }
      catch (e) { stop = true; transportError = transportError || String(e && e.message || e); return; }
      if (stop) return;
      apply(r, res.hit, now(), res.step);
      attempted++; if (res.hit) { attributed++; if (!res.step.addressResolved) block++; } else none++;
    }
  }
  var ws = []; for (var k = 0; k < conc; k++) ws.push(worker());
  await Promise.all(ws);
  return { attempted: attempted, attributed: attributed, block: block, none: none, remaining: candidates(rows).length, transportError: transportError };
}
module.exports = { candidates: candidates, pick: pick, apply: apply, readPoint: readPoint, attributeRows: attributeRows, sourceOf: sourceOf, sided: sided, standing: standing, publishedOf: publishedOf, sizeOf: sizeOf,
  LADDER: LADDER, VERSION: VERSION, SOURCE: SOURCE, SERVICE_NAME: SERVICE_NAME };
