/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   FIBER AND WATER FOR ONE LISTING, KEPT BESIDE IT (2026-12-09, Tommy: "build
   an API integration from the system that pulls fiber details from grid
   atlas, and water details, so we can see that detail in the property card").

   The Site Finder's card asks api/site-catalog.js `context` for two parts:

     fiber   Grid Atlas's own fiber service (api/network-proximity.js, run
             in-process under ITS plan gate), reduced by the portfolio
             screen's one reader (grid-screen.js fromNetwork): the carriers
             reporting fiber at the address, 1 Gbps symmetric, the nearest
             mapped route, the lateral, the nearest carrier hotel.
     water   api/_lib/site-water.js: the water supplier, the flood zone, the
             nearest waterway.

   A part read for a listing is kept here, in the readings' sharded store
   (listing-circuit.js storeOf) under its own documents, so the next person
   who opens the listing sees it at once and the fiber service's metered FCC
   lookup is not spent twice. Each part is kept on its own (`merge`): water
   answers in a second, fiber in up to forty. A part that did not answer is
   never kept. Reported and mapped, never confirmed: a carrier's written
   quote and a utility's will-serve are the confirmation. */
'use strict';

var LC = require('./listing-circuit');
var KIND = 'sitefinder-context', VERSION = 1, MAX_PER_SHARD = 600, FRESH_DAYS = 30, PARTS = ['fiber', 'water'];

function r4(n) { return Math.round(Number(n) * 1e4) / 1e4; }
function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 120); }
function num(v) { return v == null || v === '' || !isFinite(Number(v)) ? null : Number(v); }

/* The fiber part, from grid-screen's reduction of the service's answer. */
function fiberPart(net, at) {
  if (!net || !net.ok || !net.fiber) return null;
  var f = net.fiber, r = f.route || null;
  return { at: at,
    carriers: (Array.isArray(f.carriers) ? f.carriers : []).slice(0, 12).map(function (c) { return str(c, 80); }).filter(Boolean),
    carriersRead: f.carriersRead === true, carriersStatus: str(f.carriersStatus, 20), carriersNote: str(f.carriersNote, 160),
    symmetric1g: f.symmetric1g === true ? true : f.symmetric1g === false ? false : null, symmetricCount: num(f.symmetricCount),
    route: r && (r.operator || r.mi != null) ? { operator: str(r.operator, 80), mi: num(r.mi), status: str(r.status, 60) } : null,
    routesIn25km: num(f.routesIn25km), lateralMi: num(f.lateralMi), lateralTo: str(f.lateralTo, 160),
    carrierHotel: str(f.carrierHotel, 120), carrierHotelMi: num(f.carrierHotelMi), verdict: str(f.verdict, 20),
    sources: [net.sources && net.sources.fcc, net.sources && net.sources.peeringdb, 'Grid Atlas published fiber routes'].filter(Boolean) };
}
/* The water part: site-water's answer, kept only when every service answered. */
function waterPart(w, at) {
  if (!w || !w.whole) return null;
  return { at: at, system: w.system, flood: w.flood, surface: w.surface, sources: [w.sources.system, w.sources.flood, w.sources.surface] };
}

function record(lat, lon, part, value) {
  var out = { v: VERSION, at: value.at, lat: r4(lat), lon: r4(lon) };
  out[part] = value;
  return out;
}
function valid(x) {
  return !!(x && x.v === VERSION && typeof x.at === 'string' && x.at && typeof x.lat === 'number' && typeof x.lon === 'number' && isFinite(x.lat) && isFinite(x.lon) &&
    (x.fiber == null || (typeof x.fiber === 'object' && typeof x.fiber.at === 'string')) && (x.water == null || (typeof x.water === 'object' && typeof x.water.at === 'string')) &&
    (x.fiber || x.water));
}
/* Two parts of one listing, written apart: the newer of each stands. A record
   taken where the pin no longer is gives way whole. */
function merge(old, add) {
  if (old.lat !== add.lat || old.lon !== add.lon) return add;
  var out = { v: VERSION, at: add.at > old.at ? add.at : old.at, lat: add.lat, lon: add.lon };
  PARTS.forEach(function (p) { var v = add[p] || old[p]; if (v) out[p] = v; });
  return out;
}
/* The kept part for a row, if it was read where the row is and is still fresh. */
function partFor(row, rec, part, nowMs) {
  if (!row || row.lat == null || row.lon == null || !valid(rec) || !rec[part]) return null;
  if (r4(row.lat) !== rec.lat || r4(row.lon) !== rec.lon) return null;
  var cutoff = new Date((nowMs || Date.now()) - FRESH_DAYS * 86400000).toISOString();
  return rec[part].at >= cutoff ? rec[part] : null;
}

var STORE = LC.storeOf({ kind: KIND, prefix: 'sitefinderContext', valid: valid, max: MAX_PER_SHARD, merge: merge });

module.exports = { KIND: KIND, VERSION: VERSION, MAX_PER_SHARD: MAX_PER_SHARD, FRESH_DAYS: FRESH_DAYS, PARTS: PARTS, fiberPart: fiberPart, waterPart: waterPart, record: record, valid: valid, merge: merge, partFor: partFor,
  load: STORE.load, save: STORE.save, docId: STORE.docId };
