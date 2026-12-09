/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   WHICH UTILITY SERVES A LISTING THAT HAS NO COMED CIRCUIT.

   The catalogue's circuit pass (circuit-attribution.js) asks ComEd's
   hosting-capacity map about every matched listing. A listing it answers
   for is ComEd's. A listing it has nothing for is either a ComEd address
   with no published circuit or, once the catalogue went statewide, an
   address in Ameren Illinois's territory, a co-op's or a city's. This pass
   names the utility for those rows, from the same territory lookup the
   national hosting-capacity door uses (utility-territory.js), so a list of
   listings can be split by who serves them.

   It names the utility and nothing else. It never reads Ameren's capacity
   grids: the registry (hosting-sources.js, 'ameren-il' termsNote) holds
   Ameren's maps to single lookups a person asks for, never a bulk pass, and
   a catalogue of thousands of rows is a bulk pass. A rep reads the figure
   for one site through the hosting-capacity door, as before.

   A row records that it was tried, so it is not asked again; a fresh import
   clears it. Pure apart from `fetchJson`, which the tests replace. */
'use strict';
var UT = require('./utility-territory');

/* 2: listings outside Illinois are named too (2026-12-09). A catalogue
   finished under an earlier version is walked again; rows already tried
   are skipped, so that costs nothing where nothing is new. */
var VERSION = 2;
/* A listing ComEd's pass never asks about: its state is given and is not
   Illinois (circuit-attribution.js inState is the other half of this). */
function elsewhere(r) { var st = String(r.state || '').trim().toUpperCase(); return !!st && st !== 'IL' && st !== 'ILLINOIS'; }
/* Matched positions with no ComEd circuit: the ones the circuit pass tried
   and found nothing for, and every listing in another state, which that
   pass leaves alone (Tommy, 2026-12-09: "a lot of these sites also dont
   have the utility mapped, you will need to fix that for every site"). An
   area-centre pin is a ZIP, not a parcel. */
function candidates(rows) {
  return rows.filter(function (r) {
    return r && r.lat != null && r.lon != null && r.geocode && r.geocode.status === 'matched' && !(r.utility && r.utility.attempted) &&
      (elsewhere(r) || (r.circuit && r.circuit.attempted && r.circuit.status !== 'attributed'));
  });
}
/* The territory answer → the one name a list shows. The first utility the
   lookup holds strongly, else its first; `confident` is the lookup's own
   word, and `others` says how many more it could not rule out. */
function pick(t) {
  var list = ((t && t.candidates) || []).filter(function (c) { return c && !c.unassigned && (c.display || c.name); });
  var strong = list.filter(function (c) { return !c.weak; });
  var c = strong[0] || list[0];
  if (!c) return null;
  return { name: String(c.display || c.name), eiaId: c.eiaId ? String(c.eiaId) : '', confident: t.confident === true, others: Math.max(0, (strong.length || list.length) - 1) };
}
function apply(row, hit, at) {
  row.utility = { attempted: true, name: hit ? hit.name : '', eiaId: hit ? hit.eiaId : '', confident: !!(hit && hit.confident), others: hit ? hit.others : 0, at: at };
}
/* One bounded pass. A lookup that names nobody because a layer did not
   answer is not an answer: the pass stops and marks nothing, so a slow
   afternoon at a public map server is not written down as "no utility". */
async function attributeRows(rows, fetchJson, opts) {
  opts = opts || {};
  var budget = opts.budgetMs || 25000, conc = Math.max(1, opts.concurrency || 3), start = Date.now();
  var now = opts.now || function () { return new Date().toISOString(); };
  var todo = candidates(rows), i = 0, attempted = 0, named = 0, none = 0, stop = false, transportError = null;
  async function worker() {
    while (!stop && i < todo.length && Date.now() - start < budget) {
      var r = todo[i++], t;
      try { t = await UT.at(r.lat, r.lon, { fetchJson: fetchJson, timeoutMs: 6000 }); }
      catch (e) { stop = true; transportError = transportError || String(e && e.message || e); return; }
      if (stop) return;
      var hit = pick(t);
      /* `approximate` is the registry's own rough boxes, used when every
         territory layer failed: a guess, never written onto a row. */
      if (t && (t.approximate || (!hit && t.partial))) { stop = true; transportError = transportError || 'The territory layers did not answer (' + (t.failed || []).join(', ') + ')'; return; }
      apply(r, hit, now());
      attempted++; if (hit) named++; else none++;
    }
  }
  var ws = []; for (var k = 0; k < conc; k++) ws.push(worker());
  await Promise.all(ws);
  return { attempted: attempted, named: named, none: none, remaining: candidates(rows).length, transportError: transportError };
}
/* Default transport, the shape utility-territory.js asks for:
   fetchJson(url, {timeoutMs}) → parsed JSON, or a rejection. */
function fetchJson(url, o) {
  var ms = o && o.timeoutMs != null && isFinite(o.timeoutMs) ? +o.timeoutMs : 8000;
  if (!(ms > 0)) { var late = new Error('timeout'); late.timeout = true; return Promise.reject(late); }
  return fetch(url, { signal: AbortSignal.timeout(Math.max(250, ms)), headers: { Accept: 'application/json' }, redirect: 'error' }).then(function (res) {
    if (!res.ok) { var e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
    return res.json();
  });
}
/* What a list calls a row's utility: ComEd where ComEd's own map answered
   for it, the utility whose map answered when the listing was opened
   (listing-circuit.js), else the name this pass found, else nothing said. */
function nameOf(row) {
  if (row && row.circuit && row.circuit.national) return row.circuit.utility || (row.utility && row.utility.name) || '';
  if (row && row.circuit && row.circuit.status === 'attributed') return 'ComEd';
  return row && row.utility && row.utility.attempted && row.utility.name ? row.utility.name : '';
}
module.exports = { VERSION: VERSION, elsewhere: elsewhere, candidates: candidates, pick: pick, apply: apply, attributeRows: attributeRows, fetchJson: fetchJson, nameOf: nameOf };
