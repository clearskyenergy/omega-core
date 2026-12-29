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
/* Rows read under an earlier ladder are asked again when they came back empty. */
var VERSION = 3;
function sourceOf(step) { return 'ComEd BESS hosting capacity, layer ' + step.layer + ': ' + step.grain; }
var SOURCE = sourceOf(LADDER[0]);

/* Matched positions only (on the parcel, or along its street): an area-centre
   pin is somebody's ZIP, not their parcel, and a circuit read there would be
   quoted as if it were. A row that found a circuit is done; a row that found
   none under the first ladder is asked again. */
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
    return !(c && c.attempted && (c.status === 'attributed' || c.ladder >= VERSION));
  });
}
function num(v) { v = Number(v); return isFinite(v) ? v : null; }
/* Which circuit, when the buffer overlaps more than one: the one with the
   most capacity left, which is what a rep would quote. A feature that names
   no feeder (a block ComEd joined to nothing) is not a circuit. */
function pick(features) {
  var best = null, bestAvail = -Infinity;
  S.legacy({ features: features || [] });   /* a caller's own fetch: ComEd's renamed fields read as the ones below */
  (features || []).forEach(function (f) {
    var a = f && f.attributes; if (!a) return;
    var id = String(a.Feeder || a.Feeder_N || '').trim(); if (!id) return;
    var np = num(a.BESS_HC), q = Math.max(0, num(a.Feeder_Q) || 0), avail = (np == null ? -1 : np) - q;
    if (avail > bestAvail) { bestAvail = avail; best = { feederId: id, sub: String(a.SS_N || '').trim(), nameplate: np, queue: q }; }
  });
  return best;
}
function apply(row, hit, at, step) {
  step = step || LADDER[0];
  row.circuit = { attempted: true, status: hit ? 'attributed' : 'none', at: at, source: hit ? sourceOf(step) : 'ComEd BESS hosting capacity, layers ' + LADDER.map(function (l) { return l.layer; }).join(', '), service: SERVICE_NAME, ladder: VERSION };
  if (hit) {
    row.circuit.layer = step.layer; row.circuit.addressResolved = !!step.addressResolved; row.circuit.grain = step.grain;
    row.feederId = hit.feederId; row.sub = hit.sub; row.nameplate = hit.nameplate; row.queue = hit.queue;
    /* Named by the utility pass while layer 75 alone was asked: it is on a ComEd circuit. */
    delete row.utility;
  }
  else { row.feederId = ''; row.sub = ''; row.nameplate = null; row.queue = 0; }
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
module.exports = { candidates: candidates, pick: pick, apply: apply, readPoint: readPoint, attributeRows: attributeRows, sourceOf: sourceOf,
  LADDER: LADDER, VERSION: VERSION, SOURCE: SOURCE, SERVICE_NAME: SERVICE_NAME };
