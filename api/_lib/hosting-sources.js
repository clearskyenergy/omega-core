/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   THE ONE LIST OF PUBLISHED HOSTING CAPACITY, SERVER-SIDE (DESIGN C6,
   2026-10-17, Tommy: "the circuit step must work across IL, FL, GA, NJ, AZ,
   CA, CT, MA, RI: identify the serving utility at the point, read its
   PUBLISHED hosting capacity where one exists, say plainly where none is
   published, and give the person the utility's own map to verify").

   One entry per investor-owned utility and large public power system in the
   nine states, each with its EIA ids, what it publishes, where, in which
   units, which layers must be read together, and how a raw row becomes a
   circuit. Every figure here was checked live on 2026-10-17 (the research
   and its adversarial verification are the source; where they disagreed the
   verification won); Arizona was checked again, utility by utility, on
   2026-10-20 (docs/HOSTING-ARIZONA.md: the list, the links, the terms);
   Texas was added, utility by utility, on 2026-10-28 (docs/HOSTING-TEXAS.md:
   no Texas utility publishes distribution hosting capacity, and the PUCT's
   own service-area layers are licensed to Platts MSA holders, so they are
   never queried). Pure
   CommonJS, ES5, no I/O: the door (api/hosting-capacity.js) does the asking.

   WHY IT IS SERVER-ONLY. ComEd answers only with its own viewer's Referer,
   which a browser cannot set; Eversource's navigator and National Grid's
   portal do not all send CORS headers; and the field maps and unit rules are
   the curated research (CLAUDE.md, IP protection). The browser gets the
   answer and, from GET /api/hosting-capacity?coverage=1, a projection that
   names utilities and statuses — never a URL and never a field.

   ComEd is named through api/_lib/comed-service.js (SERVICE, headers()),
   never a pasted URL: that file stays the one server-side ComEd constant.

   WHAT A STATUS MEANS
     verified   a point query returned features on 2026-10-17; read it.
     metadata   the service answers but no point query was proven.
     candidate  a layer exists whose units or provenance are unproven, or
                (the PJM third pass, 2026-12-09) one that is proven and
                held back: by the utility's terms (BGE, PECO, Dominion) or
                by a decision that is the owner's (SMECO). The entry's
                `termsNote` and the comment above it say which.
     account    published only to registered users; OMEGA never reads it.
     none       no hosting capacity is published; say so and link the
                utility's own process.

   WHAT A PERSON IS HANDED (publication(): the list the circuit step draws
   of every utility that may serve the point) is the status in words, the
   `route` the utility offers instead of a map (an Arizona Pre-Application
   Report, a co-op's engineering review), its own page (`viewerUrl`) and,
   where the utility publishes one for people, its own address lookup
   (`check`: SRP's, APS's Service Areas Viewer, Mesa's service-area map).
   Pages a person opens, never a service URL or a field.

   NORMALISATION (pinned by scripts/tests/thostingsources.js)
     units     everything leaves here in kW. MW × 1000; a kVA figure (LADWP)
               is carried as kW at unity and the note says kVA.
     strings   '0.38', '.2663', '5526.2 kW', 'Redacted' (= not published).
     lists     Ameren's comma lists line up by position, one circuit each.
     bands     'Less than 100 kW AC' -> {minKw:0,maxKw:100}; the low end is
               judged, never the high one.
     basis     storage = the published two-way figure, or min(gen, load);
               a generation-only figure is basis 'gen' and the verdict says
               the charging side is not published.
     queue     per source (`queue`): 'subtract' where the figure and the
               queue are published at the same grain and the figure is not
               proven net (ComEd, proven gross; ACE); 'netted' where it is
               proven net (PSE&G); 'context' where a SECTION figure sits
               beside a FEEDER queue (PG&E, National Grid, Eversource, RI,
               UI, Rockland — its QUEUED_DER is "Feeder DG In Queue (MW)"
               beside PV_SECTION, "Section Hosting Capacity"): no utility
               publishes that subtraction, so the queue is shown beside the
               figure, never taken from it, and queuedKw is null ("no queue
               is published with this figure"). Where none is published at
               all it is null too.
     restriction  a cap on the size of new DER (ACE's PHI_Restrictions_
               Public, 0/50/150/250/500 kW) is applied AFTER the queue is
               taken from the hosting figure: min(max(0, figure − queue),
               restriction). It is a per-project ceiling, not room the queue
               is counted against. */
'use strict';
var CS = require('./comed-service');

/* Cached rows carry this: a new release's rules never serve an old row.
   .2 (2026-10-17, review): Rockland's feeder queue is context, a JCP&L band
   survives storage mode, ACE's restriction caps after the queue, a group
   answers only for a utility of its own state, and no partial reading or
   one cut short by the time budget is ever kept.
   2026-10-20: Arizona utility by utility, and the City of Mesa's own
   service-area map in the territory (a cached territory answer for a Mesa
   point predates it).
   2026-10-28: Texas utility by utility (docs/HOSTING-TEXAS.md): every entry
   is `none`, each with the route its utility offers instead and the PUCT's
   own public boundary viewer as the person's check. */
var VERSION = 'hosting-sources-2026-12-10.4';   /* 2026-12-10.4: two stand-in territory polygons no longer name the utility in West Virginia (utility-territory.js COARSE: Black Diamond Power, Hagerstown Light), so a listing with no figure is asked again. Before: 2026-12-10.3: where a utility publishes no circuit map, AEP's own transmission station figure is read beside the answer (STATIONS), marked to verify. Before: 2026-12-10.2: BGE, PECO and Dominion are read (the owner's decision; each entry's termsNote). Before: 2026-12-10.1: a battery figure taken as the smaller of generation and load nets the generation queue on the generation side (it was taken off the smaller side: Pepco, Delmarva, ACE); Indiana Michigan Power is not asked outside Michigan (`mapped`). A new version empties hosting_cache and re-asks what the Site Finder kept. Before: .4: SMECO switched on, on the owner's word (2026-12-09, Tommy: "Yes, switch SMECO on"), read live at its test point the same day; nothing else changed */
/* was 'hosting-sources-2026-12-09.3': PJM third pass — the four published maps that are not wired, read again: SMECO's section map proven by point (reader and layer in place, switched off pending the owner's word on the background allowlist); the terms of BGE, PECO and Dominion quoted, each a bar on reproduction, so none is wired; PECO's terms corrected from 'public' to 'review'; no new map from PPL, Duquesne, FirstEnergy Pennsylvania or West Virginia, Appalachian Power or the Virginia and Kentucky co-ops (docs/HOSTING-PJM.md). No wired reading changed. */
/* was 'hosting-sources-2026-12-09.2': PJM second pass — Ohio, Virginia, West Virginia, Indiana, Kentucky, Michigan, North Carolina, Tennessee; the three FirstEnergy Ohio companies, AEP Ohio, I&M (Michigan), Duke Energy Ohio, AES Ohio, Duke Energy Carolinas and Progress, Consumers Energy and DTE verified; PSE&G re-wired to the services it republished on 2026-11-30; PHI's restrictions moved to the October 2026 service (docs/HOSTING-PJM.md) */
/* was 'hosting-sources-2026-12-09.1': PJM first pass — Delaware, DC, Maryland, Pennsylvania (Pepco, Delmarva, Potomac Edison MD verified) */
/* was 'hosting-sources-2026-10-28.1': adversarial verification — TX box west of Las Cruces, Fannin County EC and the City of Bartlett named */
var VERIFIED_AT = '2026-10-17';
var AZ_VERIFIED_AT = '2026-10-20';
var TX_VERIFIED_AT = '2026-10-28';
var PJM_VERIFIED_AT = '2026-12-09';   /* the PJM passes (docs/HOSTING-PJM.md): every layer, field and test point read live that day. The second pass (the same day) added Ohio, Virginia, West Virginia, Indiana, Kentucky, Michigan, North Carolina and Tennessee, and re-read PSE&G. */
var PJM_STATES = ['DE', 'DC', 'MD', 'PA', 'OH', 'VA', 'WV', 'IN', 'KY', 'MI', 'NC', 'TN'];
var STATES = ['IL', 'FL', 'GA', 'NJ', 'AZ', 'CA', 'CT', 'MA', 'RI', 'TX'].concat(PJM_STATES);
var MODES = ['storage', 'export', 'load'];
var DOE_ATLAS = 'https://www.energy.gov/eere/us-atlas-electric-distribution-system-hosting-capacity-maps';

/* Rough state rectangles (padded), only to tell "a utility we have
   researched, in a state we researched" from "the same utility elsewhere". */
var STATE_BOX = {
  IL: [36.92, -91.57, 42.56, -86.97], FL: [24.34, -87.69, 31.05, -79.92], GA: [30.31, -85.66, 35.05, -80.79],
  NJ: [38.88, -75.61, 41.41, -73.84], AZ: [31.28, -114.87, 37.05, -108.99], CA: [32.48, -124.53, 42.06, -114.08],
  CT: [40.93, -73.78, 42.10, -71.74], MA: [41.19, -73.56, 42.94, -69.88], RI: [41.10, -71.96, 42.07, -71.07],
  TX: [25.6, -106.70, 36.6, -93.4],  /* west bound east of Las Cruces: EPE's New Mexico side is the NMPRC's, not the PUCT's (El Paso, -106.485, stays inside) */
  /* PJM, 2026-12-09. These overlap one another and New Jersey's box (Wilmington
     and Felton sit inside NJ's padding; DC sits wholly inside Maryland's): a
     point gets every state whose box it is in, an EIA id still decides the
     utility, and a group answers only for a utility OF its own state. */
  DE: [38.40, -75.80, 39.85, -75.00], DC: [38.78, -77.13, 39.00, -76.90],
  MD: [37.88, -79.49, 39.73, -75.04], PA: [39.71, -80.53, 42.27, -74.68],
  /* PJM second pass, 2026-12-09: the same rule. Virginia's box holds DC and
     most of Maryland and Delaware; West Virginia's holds western Maryland and
     Virginia; Indiana's holds the east edge of Illinois; Michigan's, which
     has to reach the Upper Peninsula, holds Chicago. */
  OH: [38.38, -84.84, 42.00, -80.50], VA: [36.52, -83.70, 39.48, -75.20], WV: [37.18, -82.67, 40.66, -77.70],
  IN: [37.75, -88.12, 41.78, -84.76], KY: [36.48, -89.60, 39.17, -81.94], MI: [41.68, -90.44, 48.32, -82.10],
  NC: [33.80, -84.35, 36.60, -75.40], TN: [34.96, -90.33, 36.70, -81.63]
};

/* ── parse rules ─────────────────────────────────────────────────────── */
function num(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var s = String(v).replace(/,/g, '').trim();
  if (!s || !/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return null;
  var n = +s;
  return isFinite(n) ? n : null;
}
/* '3630.7 kW', '1.2 MW', '5526.2' (kW) */
function kwString(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var m = /^\s*([-+]?(?:\d+\.?\d*|\.\d+))\s*(kw|mw|kva|mva)?\b/i.exec(String(v == null ? '' : v).replace(/,/g, ''));
  if (!m) return null;
  var n = +m[1], u = (m[2] || 'kw').toLowerCase();
  return isFinite(n) ? (u === 'mw' || u === 'mva' ? n * 1000 : n) : null;
}
function toKw(v, unit) {
  var n = num(v);
  if (n == null) return null;
  return unit === 'MW' || unit === 'MVA' ? n * 1000 : n;
}
function list(v) {
  if (v === null || v === undefined) return [];
  return String(v).split(',').map(function (s) { return s.trim(); });
}
/* a published range, in the source's unit, to kW */
function band(v, unit) {
  if (v === null || v === undefined) return null;
  var s = String(v).replace(/,/g, '').trim(), k = unit === 'MW' || unit === 'MVA' ? 1000 : 1, m;
  if (!s) return null;
  if (/unavailable|not available|redacted|n\/a/i.test(s)) return null;
  if (/^no capacity$/i.test(s)) return { minKw: 0, maxKw: 0, text: s };
  if ((m = /^(?:less than|<)\s*([\d.]+)/i.exec(s))) return { minKw: 0, maxKw: +m[1] * k, text: s };
  if ((m = /^(?:greater than|more than|>)\s*([\d.]+)/i.exec(s))) return { minKw: +m[1] * k, maxKw: null, text: s };
  if ((m = /^([\d.]+)\s*(?:-|to|–)\s*([\d.]+)/.exec(s))) return { minKw: +m[1] * k, maxKw: +m[2] * k, text: s };
  return null;
}
/* '13.2KV', '4kV', '4.8-KV', '12', 13.8; Ameren subtransmission codes */
function kvOf(v) {
  if (v === null || v === undefined || v === '') return null;
  if (String(v) === '300') return 34.5;
  if (String(v) === '310') return 69;
  var m = /([\d.]+)/.exec(String(v));
  var n = m ? +m[1] : null;
  return n != null && isFinite(n) && n > 0 && n < 800 ? n : null;
}
function pad(n) { return n < 10 ? '0' + n : String(n); }
/* epoch ms, 'MM/DD/YYYY', '11/21/2025, 11:39 AM', '2026-10-05 00:00:00', 'Jun 2026' */
function dateOf(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' && v > 1e11) { var d = new Date(v); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  var s = String(v).trim(), m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return m[1] + '-' + m[2] + '-' + m[3];
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) return m[3] + '-' + pad(+m[1]) + '-' + pad(+m[2]);
  return s.slice(0, 20);
}
function str(v, n) { return v === null || v === undefined ? '' : String(v).trim().slice(0, n || 80); }
function nonNeg(n) { return n == null ? null : Math.max(0, n); }

/* ── geometry: distance from the point to what came back ────────────── */
var M_PER_DEG = 111320;
function xy(lat0, p) { return [(p[0]) * M_PER_DEG * Math.cos(lat0 * Math.PI / 180), p[1] * M_PER_DEG]; }
function segDist(p, a, b) {
  var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  var x = a[0] + t * dx - p[0], y = a[1] + t * dy - p[1];
  return Math.sqrt(x * x + y * y);
}
function inRing(p, ring) {
  var inside = false, i, j;
  for (i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > p[1]) !== (yj > p[1])) && (p[0] < (xj - xi) * (p[1] - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside;
  }
  return inside;
}
/* ArcGIS JSON geometry in WGS84 (outSR=4326): {x,y} | {paths} | {rings}. */
function distanceM(geom, lat, lng) {
  if (!geom || typeof geom !== 'object') return null;
  var p = xy(lat, [lng, lat]), best = Infinity, i, k;
  function pt(c) { return xy(lat, [c[0], c[1]]); }
  if (isFinite(geom.x) && isFinite(geom.y)) {
    var q = pt([geom.x, geom.y]); return Math.sqrt(Math.pow(q[0] - p[0], 2) + Math.pow(q[1] - p[1], 2));
  }
  var parts = geom.paths || geom.rings;
  if (!parts || !parts.length) return null;
  if (geom.rings) {
    var odd = false;
    for (i = 0; i < geom.rings.length; i++) if (inRing(p, geom.rings[i].map(pt))) odd = !odd;
    if (odd) return 0;
  }
  for (i = 0; i < parts.length; i++) {
    var line = parts[i].map(pt);
    for (k = 1; k < line.length; k++) best = Math.min(best, segDist(p, line[k - 1], line[k]));
    if (line.length === 1) best = Math.min(best, Math.sqrt(Math.pow(line[0][0] - p[0], 2) + Math.pow(line[0][1] - p[1], 2)));
  }
  return isFinite(best) ? best : null;
}
/* A service-area polygon at a point: is the point inside it (the odd rule,
   so a hole is outside), and how far is the nearest edge? A geocoded
   address can land a lot over, so a point near the edge is not the same
   answer as one well inside (utility-territory.js SERVICE_AREAS). */
function edgeOf(geom, lat, lng) {
  if (!geom || !geom.rings || !geom.rings.length) return null;
  var p = xy(lat, [lng, lat]), odd = false, best = Infinity, i, k;
  for (i = 0; i < geom.rings.length; i++) {
    var ring = geom.rings[i].map(function (c) { return xy(lat, [c[0], c[1]]); });
    if (inRing(p, ring)) odd = !odd;
    for (k = 1; k < ring.length; k++) best = Math.min(best, segDist(p, ring[k - 1], ring[k]));
  }
  return isFinite(best) ? { inside: odd, edgeM: best } : null;
}
function envelope(lat, lng, m) {
  var dLat = m / M_PER_DEG, dLng = m / (M_PER_DEG * Math.cos(lat * Math.PI / 180));
  return [(lng - dLng).toFixed(6), (lat - dLat).toFixed(6), (lng + dLng).toFixed(6), (lat + dLat).toFixed(6)].join(',');
}

/* ── row readers: one raw attribute row -> one (or several) parts ───────
   A part names what the row says about ONE circuit:
   { id, name, sub, kv, phase, refreshed, gen, load, storage, charge,
     discharge, genBand, loadBand, genQueue, loadQueue, capKw, capNote,
     upstream:{transformerKw, bankKw, substationKw, pnode}, flags:[] }
   Every kW figure is already kW. Missing is null, never 0. */
function part(o) { o.upstream = o.upstream || {}; o.flags = o.flags || []; return o; }

function readComEd(a) {
  a = (CS.legacy({ features: [{ attributes: a }] }), a);   /* ComEd's December 2026 names (FDR, FDR_N, FDR_Q) read as the ones below */
  /* COMED NAMES A CIRCUIT AND ITS SUBSTATION TWICE (2026-12-29, Tommy, with ComEd's map beside the Site Finder for
     480-484 W 16th St in Chicago Heights: "we show the subtation and the feeder etc we are not giving accurate
     deatils"). Its popup prints Feeder (FDR: F575), Feeder Alias (FDR_N: F3563), Substation (SS: TDC457) and
     Substation Alias (SS_N: S0589), and Battery Profile exists? (FDR_BP). `sub` stays the alias, which every
     stored reading, ledger entry and saved site already keys on; the substation as ComEd names it rides beside
     it (subName), with the feeder's alias and the battery profile, so no reader has to call the alias the
     substation. */
  return part({ id: str(a.Feeder || a.Feeder_N, 40), name: a.Feeder_N ? 'queue report ' + str(a.Feeder_N, 20) : '',
    alias: str(a.Feeder_N, 40), subName: str(a.SS, 40), profile: str(a.FDR_BP, 8),
    sub: str(a.SS_N, 40), gen: num(a.PV_HC_kW), load: num(a.EV_HC_kW), storage: num(a.BESS_HC),
    genQueue: num(a.Feeder_Q), refreshed: dateOf(a.Queue_RD) });
}
/* Ameren: one 50 m cell (≈38 m on the ground) can touch several feeders,
   each list position its own circuit. Substation = the first three
   characters of the feeder id (the viewer's own Arcade). */
function amerenParts(ids, vals, kvs, key) {
  if (!ids.length || ids.length !== vals.length) return [];
  return ids.map(function (id, i) {
    var p = part({ id: str(id, 40), sub: str(id, 3), kv: kvOf(kvs[i] || kvs[0]) });
    p[key] = toKw(vals[i], 'MW');
    return p;
  }).filter(function (p) { return p.id; });
}
function readAmerenGen(a) {
  var out = amerenParts(list(a.FEEDERID), list(a.MAXGENMW_TXT), list(a.OPERATINGVOLTAGE), 'gen'), lim = list(a.GENLIMITER);
  out.forEach(function (p, i) { if (lim[i]) p.flags.push('generation limited by ' + lim[i]); });
  return out;
}
function readAmerenLoad(a) { return amerenParts(list(a.FEEDERID), list(a.MAXLOADMW_TXT), [], 'load'); }

/* PSE&G: TotalAvailabilitySymbol is "Available Generation Capacity", the
   binding min(circuit, station) "after accounting for Complete Generation
   and Pending Generation" (PSE&G's glossary), in kW; the popup shows a
   negative as 0. It is a fixed-ceiling saturation screen (1,200 kW at 4 kV,
   5,000 kW at 13 kV, less installed and pending generation), so the queue is
   already in it. A service point PSE&G has not analysed carries nulls and
   is never a reading.
   2026-12-09: PSE&G closed NM_HCM_ServicePoints (499 Token Required) and
   republished on 2026-11-30 as NM_HCM_GenerationCapacity (primary and
   secondary service points) and NM_HCM_LOAD_EVCapacity, which is now in kW
   ("Available Load Capacity: … kW"). Neither names a circuit or a station
   any more: the reading is the nearest service point's. "Uniform Load" (the
   circuit's average load over a year) is not a capacity and is never read. */
function readPsegGen(a) {
  var tas = num(a.TotalAvailabilitySymbol), circ = num(a.circuitavailability);
  if (tas == null && circ == null) return null;
  var p = part({ id: '', name: 'nearest service point', kv: kvOf(a.VVT_VOLTAGE),
    gen: nonNeg(tas != null ? tas : circ), genQueue: num(a.PendingSolar), refreshed: dateOf(a.Data_AsOf) });
  p.upstream.substationKw = nonNeg(num(a.stationavailability));
  if (/network/i.test(String(a.circuittype || ''))) p.flags.push('network circuit');
  return p;
}
function readPsegLoad(a) {
  var n = num(a.capacity_remaining);
  if (n == null) return null;
  return part({ id: '', name: 'nearest service point', kv: kvOf(a.voltage), load: nonNeg(n), refreshed: dateOf(a.Data_AsOf) });
}

/* JCP&L: transformer points with one value and no circuit id. RemainNum
   under 100 is the display bucket 'Less than 100 kW AC', never a number. */
function readJcplGen(a) {
  var n = num(a.RemainNum), s = String(a.Remaining || '');
  if (n == null && !s) return null;
  if (/less than/i.test(s) || (n != null && n < 100)) return part({ id: '', name: 'nearest transformer point', genBand: band(/less than/i.test(s) ? s : 'Less than 100', 'kW') });
  return part({ id: '', name: 'nearest transformer point', gen: n });
}
function readJcplLoad(a) {
  var s = String(a.remaining == null ? '' : a.remaining).trim(), n = num(a.remainnum);
  if (/less than/i.test(s)) return part({ id: '', name: 'nearest transformer point', loadBand: band(s, 'kW') });
  if (n == null && (s === '' || s === ' ')) return null;
  return part({ id: '', name: 'nearest transformer point', load: n });
}

/* ACE (PHI): Allowable_PV_kW never applies the substation transformer
   limit, so the binding figure is the smaller of the two; a restriction on
   the feeder caps new DER further (PHI_Restrictions_10_23_26), and it caps
   what is left AFTER the pending generation is taken off (normalize). */
function readAceGen(a) {
  var allow = num(a.Allowable_PV_kW), xf = num(a.Transformer_Large_Gen_HC);
  var p = part({ id: str(a.FeederID, 40), sub: str(a.Substation, 60), kv: kvOf(a.Voltage),
    gen: allow == null ? null : (xf == null ? allow : Math.min(allow, xf)),
    genQueue: num(a.Total_Pending_Gen_kW), refreshed: dateOf(a.Last_Updated) });
  p.upstream.transformerKw = xf;
  return p;
}
function readAceCap(a) {
  var kw = num(a.Restriction_kW);
  if (kw == null) return null;
  return part({ id: str(a.FEEDERID || a.Circuit, 40), capKw: kw,
    capNote: 'restricted to ' + kw + ' kW of new DER' + (a.Restriction_Category ? ' (category ' + str(a.Restriction_Category, 10) + ')' : '') });
}
/* Potomac Edison, Maryland (FirstEnergy, Hosting_Capacity_MD_WFL1 layer 1):
   one cell of a feeder grid, MW. FEEDER is "SUBSTATION # FEEDER"; the labels
   are FirstEnergy's own popup's: LF_HOSTING_CAPACIT "Available Capacity
   (Dist.)(MW)", RATED_CAP_GEN "In Queue Generation (Dist.)(MW)", INSERT_DATE
   "Feeder Last Update", LF_HOST_CAP_CAUSE "Limiting Factor (Dist.)". The
   load and battery fields are empty and not shown by FirstEnergy: never read. */
function readPeMd(a) {
  var f = str(a.FEEDER, 80), cut = f.indexOf('#');
  var p = part({ id: f, sub: cut > 0 ? str(f.slice(0, cut), 60) : '', name: cut > 0 ? str(f.slice(cut + 1), 60) : '',
    kv: kvOf(a.FEEDER_VOLTAGE), gen: toKw(a.LF_HOSTING_CAPACIT, 'MW'), genQueue: toKw(a.RATED_CAP_GEN, 'MW'), refreshed: dateOf(a.INSERT_DATE) });
  if (a.LF_HOST_CAP_CAUSE) p.flags.push('generation limited by ' + str(a.LF_HOST_CAP_CAUSE, 60));
  return p;
}

/* ── PJM second pass, 2026-12-09 (docs/HOSTING-PJM.md) ───────────────────
   A grid cell that publishes its lowest and its highest figure is a RANGE,
   judged at its low end like any other band; one figure when the two agree. */
function cellRange(p, side, lo, hi) {
  if (lo == null && hi == null) return p;
  if (lo != null && hi != null && hi > lo) p[side + 'Band'] = { minKw: lo, maxKw: hi, text: kwText(lo) + ' to ' + kwText(hi) + ' across this grid cell' };
  else p[side] = hi != null ? hi : lo;
  return p;
}
/* FirstEnergy Ohio (Ohio Edison, The Illuminating Company, Toledo Edison):
   Hosting_Polygon_Map_WFL1, one hexagon per layer, MW. Each layer names its
   OWN feeder for the cell (the generation, load and battery maps can name
   three different feeders at one point), and only the layer's own labelled
   field is read from it: generation LF_HOSTING_CAPACIT, load
   LF_LOAD_CAPACITY, battery LF_HOSTING_BATTERY, each "Available Capacity
   (Dist.) (MW)" on FirstEnergy's own web map; RATED_CAP_GEN "In Queue
   Generation (Dist.) (MW)", REQUESTED_SIZE_DX "In Queue Load (Dist.) (MW)".
   The figure is "the maximum hosting capacity at any node on the displayed
   circuit" (FirstEnergy's page), and the queue may not be in it. */
function feOhPart(a) {
  var f = str(a.FEEDER, 80), cut = f.indexOf('#');
  return part({ id: f, sub: cut > 0 ? str(f.slice(0, cut), 60) : '', name: cut > 0 ? str(f.slice(cut + 1), 60) : '',
    kv: kvOf(a.FEEDER_VOLTAGE), refreshed: dateOf(a.INSERT_DATE) });
}
function readFeOhGen(a) {
  var n = toKw(a.LF_HOSTING_CAPACIT, 'MW'); if (n == null) return null;
  var p = feOhPart(a); p.gen = nonNeg(n); p.genQueue = toKw(a.RATED_CAP_GEN, 'MW');
  if (a.LF_HOST_CAP_CAUSE) p.flags.push('generation limited by ' + str(a.LF_HOST_CAP_CAUSE, 60));
  return p;
}
function readFeOhLoad(a) {
  var n = toKw(a.LF_LOAD_CAPACITY, 'MW'); if (n == null) return null;
  var p = feOhPart(a); p.load = nonNeg(n); p.loadQueue = toKw(a.REQUESTED_SIZE_DX, 'MW');
  if (a.LF_HOST_LOAD_CAUSE) p.flags.push('load limited by ' + str(a.LF_HOST_LOAD_CAUSE, 60));
  return p;
}
function readFeOhBattery(a) {
  var n = toKw(a.LF_HOSTING_BATTERY, 'MW'); if (n == null) return null;
  var p = feOhPart(a); p.storage = nonNeg(n); p.genQueue = toKw(a.RATED_CAP_GEN, 'MW');
  if (a.LF_HOST_BATTERY_CAUSE) p.flags.push('storage limited by ' + str(a.LF_HOST_BATTERY_CAUSE, 60));
  return p;
}
/* AEP (AEP Ohio, and Indiana Michigan Power in Michigan): PROD_MI_HC_GRID,
   one hexagon per layer, kW (AEP's dashboard divides HCGEN and HCLOAD by
   1,000 to print MW in Ohio and prints them as kW in Michigan). "The maximum
   hosting capacity available within the selected grid"; AEP evaluates DER
   from 150 kW to 7,500 kW, so 7,500 is the top of the analysis, never a
   measured limit. DER_QUEUED_CAPACITY is the CIRCUIT's queue, in kW.
   LAST_REFRESH_DATE is '05-27-2026-16:36'. */
function aepDate(v) { var m = /^(\d{2})-(\d{2})-(\d{4})/.exec(String(v == null ? '' : v)); return m ? m[3] + '-' + m[1] + '-' + m[2] : null; }
function aepPart(a) {
  return part({ id: str(a.CIRCUITID, 40), sub: str(a.SUBSTATION, 60), kv: kvOf(a.CIRCUITVOLTAGE), phase: str(a.PHASING, 8) || null, refreshed: aepDate(a.LAST_REFRESH_DATE) });
}
function readAepGen(a) {
  var n = num(a.HCGEN); if (n == null) return null;
  var p = aepPart(a);
  if (n >= 7500) p.genBand = { minKw: 7500, maxKw: null, text: '7,500 kW or more (the largest size AEP evaluates)' };
  else p.gen = nonNeg(n);
  p.genQueue = num(a.DER_QUEUED_CAPACITY);
  if (a.ICMAX_CON_GEN && !/no limiting/i.test(String(a.ICMAX_CON_GEN))) p.flags.push('generation limited by ' + str(a.ICMAX_CON_GEN, 60));
  return p;
}
function readAepLoad(a) {
  var n = num(a.HCLOAD); if (n == null) return null;
  var p = aepPart(a); p.load = nonNeg(n);
  if (a.ICMAX_CON_LOAD && !/no limiting/i.test(String(a.ICMAX_CON_LOAD))) p.flags.push('load limited by ' + str(a.ICMAX_CON_LOAD, 60));
  return p;
}
/* Duke Energy (Ohio: MW, generation and load; the Carolinas: kW, generation
   only): an eighth of a square mile per cell, and "there could be multiple
   circuits overlapping a given gridded area", so a cell lists its circuits
   and carries its minimum, median and maximum. Duke colours the cell by the
   MAXIMUM for generation and the MINIMUM for load; the minimum and maximum
   are read here as the cell's range. One circuit in the cell is named; more
   than one is said, never guessed at. */
function dukePart(a, namesKey, subsKey, kvKey) {
  var ids = list(a.circuit_ids_v), names = str(a[namesKey], 80), n = ids.length;
  var p = part({ id: n === 1 ? str(ids[0], 40) : '', name: n === 1 ? names : (n > 1 ? n + ' circuits in this grid cell' : 'grid cell'),
    sub: str(a[subsKey], 60), kv: kvOf(a[kvKey]), refreshed: dateOf(a.create_dttm_v) });
  if (n > 1) p.flags.push('the cell holds ' + n + ' circuits (' + str(names, 70) + '); Duke does not say which serves an address');
  return p;
}
function readDukeOhGen(a) {
  var lo = toKw(a.min_generation_v, 'MW'), hi = toKw(a.max_generation_v, 'MW'); if (lo == null && hi == null) return null;
  var p = cellRange(dukePart(a, 'circuit_names_v', 'substation_names_v', 'circuit_voltage_class_v'), 'gen', nonNeg(lo), nonNeg(hi));
  p.genQueue = toKw(a.gen_in_queue_v, 'MW'); p.upstream.bankKw = nonNeg(toKw(a.substation_bank_generation_ca_v, 'MW'));
  return p;
}
function readDukeOhLoad(a) {
  var lo = toKw(a.min_load_v, 'MW'), hi = toKw(a.max_load_v, 'MW'); if (lo == null && hi == null) return null;
  var p = cellRange(dukePart(a, 'circuit_names_v', 'substation_names_v', 'circuit_voltage_class_v'), 'load', nonNeg(lo), nonNeg(hi));
  p.loadQueue = toKw(a.spot_load_v, 'MW');
  return p;
}
function readDukeCarGen(a) {
  var lo = num(a.min_generation_v), hi = num(a.max_generation_v); if (lo == null && hi == null) return null;
  var p = cellRange(dukePart(a, 'circuit_names', 'substation_names', 'circuit_voltage_class'), 'gen', nonNeg(lo), nonNeg(hi));
  p.genQueue = num(a.gen_in_queue); p.upstream.bankKw = nonNeg(num(a.substation_bank_generation_capacity));
  return p;
}
/* AES Ohio: AesOhioCapacityDataView, one hexagon per layer (0 generation,
   1 load); ic_max is "Hosting Capacity (MW)" on AES's own web maps. The
   queue fields are named in MW and printed as kW by AES's dashboard, so
   their unit is not established and they are never read. */
function readAesOh(side) {
  return function (a) {
    var n = toKw(a.ic_max, 'MW'); if (n == null) return null;
    var p = part({ id: str(a.si_circuit_id, 40), sub: str(a.si_substation, 60), kv: kvOf(a.si_volt_class) });
    p[side] = nonNeg(n);
    if (a.ic_max_constr && !/no limiting/i.test(String(a.ic_max_constr))) p.flags.push((side === 'gen' ? 'generation' : 'load') + ' limited by ' + str(a.ic_max_constr, 60));
    return p;
  };
}
/* Consumers Energy: Hosting_Capacity_Available_Res_9, H3 hexagons. The
   cell's "Lower HC Value for Gen" and "Upper HC Value for Gen" (Consumers'
   popup multiplies both by 1,000 and prints kW, so the fields are MW) are
   its range. `data` is Consumers' own per-feeder table as JSON text; with
   exactly one feeder in the cell its id, substation and primary voltage (V)
   are named, never the DG counts beside them. */
function readConsumersGen(a) {
  var lo = toKw(a.min_constraint_value_for_gen, 'MW'), hi = toKw(a.max_constraint_value_for_gen, 'MW'); if (lo == null && hi == null) return null;
  var feeders = [], f, v;
  try { feeders = JSON.parse(String(a.data || '[]')); } catch (e) { feeders = []; }
  if (feeders && !Array.isArray(feeders)) feeders = [feeders];
  f = feeders && feeders.length === 1 ? feeders[0] : null; v = f ? num(f.basev) : null;
  var p = part({ id: f ? str(f.feederID, 40) : '', name: f ? '' : ((feeders && feeders.length > 1 ? feeders.length + ' feeders' : 'feeders') + ' in this grid cell'),
    sub: f ? str(f.sub_name, 60) : '', kv: v != null && v > 800 ? Math.round(v / 10) / 100 : null, refreshed: dateOf(a.last_edited_date) });
  cellRange(p, 'gen', nonNeg(lo), nonNeg(hi));
  if (a.min_constraint_for_gen) p.flags.push('generation limited by ' + str(a.min_constraint_for_gen, 60));
  if (feeders && feeders.length > 1) p.flags.push('the cell holds ' + feeders.length + ' feeders; Consumers does not say which serves an address');
  return p;
}
/* DTE Electric: HCA_June_2023 (the service kept its first name; "Date of
   Last Update" is the date) and EV_Hosting_Capacity, polygons around
   overhead three-phase sections, kW. DTE maps "only interconnections less
   than 1 MW", so 1,000 kW is the top of the map, never a measured limit. */
function readDteGen(a) {
  var n = num(a.Hosting__1); if (n == null) return null;
  var p = part({ id: str(a.Circuit__1, 40), kv: kvOf(a.Voltage__k), genQueue: num(a.DER_In_P_1), refreshed: dateOf(a.Date_of_La) });
  if (n >= 1000) p.genBand = { minKw: 1000, maxKw: null, text: '1,000 kW or more (DTE maps interconnections under 1 MW)' };
  else p.gen = nonNeg(n);
  return p;
}
function readDteLoad(a) {
  var n = num(a.EV_Hosting); if (n == null) return null;
  var p = part({ id: str(a.Circuit_De, 40), kv: kvOf(a.Voltage), load: nonNeg(n), refreshed: dateOf(a.Last_Updat) });
  if (a.Category_D) p.flags.push('DTE\'s charging category: ' + str(a.Category_D, 60));
  return p;
}
function readAceLoad(a) { return part({ id: str(a.FEEDERID || a.Feeder, 40), sub: str(a.Substation, 60), load: nonNeg(toKw(a.Capacity_MW, 'MW')) }); }

/* Rockland Electric (O&R): MW throughout. The site value is the SECTION
   figure (PV_SECTION, SC_SECTION, SD_SECTION), not the feeder maxima. */
function readRecoGen(a) {
  return part({ id: str(a.CIRCUIT, 40), sub: str(a.SUBSTATION, 40), kv: kvOf(a.LOCAL_VOLTAGE),
    gen: toKw(a.PV_SECTION, 'MW'), genQueue: toKw(a.QUEUED_DER, 'MW'), refreshed: dateOf(a.HC_REFESH_DATE) });
}
function readRecoCharge(a) { return part({ id: str(a.CIRCUIT, 40), charge: toKw(a.SC_SECTION, 'MW'), refreshed: dateOf(a.STORAGE_UPDATEDATE) }); }
function readRecoDischarge(a) { return part({ id: str(a.CIRCUIT, 40), discharge: toKw(a.SD_SECTION, 'MW') }); }
function readRecoLoad(a) { return part({ id: str(a.CIRCUIT, 40), load: nonNeg(toKw(a.EV_HEADROOM, 'MW')) }); }

/* SMECO (Southern Maryland Electric Cooperative), read 2026-12-09: one row
   per line SECTION, with its substation, its feeder and MaxCapacity, the
   section's solar hosting capacity in MW as SMECO's own popup prints it to
   one decimal (the map colours the same value in bands of 0-1, 1-2, 2-4,
   4-6, 6-8 and 8-10 MW; 10 is the highest value on the map, read as the
   figure printed, with no "or more" read into it; a 0 is read as the 0
   SMECO prints, and whether that is no room or a section not studied is
   not said). The section nearest the point on each feeder is that feeder's
   reading. No queue, voltage or date is a field: the date is the dated
   service's own (the map SMECO published on 2024-10-29, on its system as
   of June 2024), so a newer publication is a new service, never this date.
   The age rides with every reading as one flag, the same on every row. */
var SMECO_PUBLISHED = '2024-10-29';
var SMECO_AGE = 'SMECO\'s October 2024 map, on its system as of June 2024: solar connected since then is not in it';
function readSmeco(a) {
  return part({ id: str(a.FeederId, 40), sub: str(a.SubId, 60), name: a.SectId ? 'section ' + str(a.SectId, 30) : '',
    gen: nonNeg(toKw(a.MaxCapacity, 'MW')), refreshed: SMECO_PUBLISHED, flags: [SMECO_AGE] });
}

/* BGE, PECO and Dominion, wired 2026-12-10 on the owner's decision (Tommy:
   "dont need permission just do lookups ... this is public infomration and
   should b accesible they are jsut preventing the resale of this data and we
   are not selling it"). Each is one point lookup per site, as every other
   utility here is read; each entry's termsNote quotes the utility's own
   sentence and says the legal reading is still owed.

   BGE: BGE_HOSTING_CAPACITY_AGOL layer 42, "Estimated Hosting Capacity (kW)"
   on its finest grid (about 100 m). A block carries the lowest and highest
   Hosting_Capacity_Remaining_kW of the line segments inside it, neighbouring
   feeders included, and names no feeder: the range is read as a range and
   judged at its low end, as every grid cell here is. Load is BGE's EV load
   capacity map (layer 1, its sixteenth-square grid, MW, March 2025), the
   lowest and highest feeder in the block. BGE_Restricted_Feeders ("Restricted
   to 0 kW", "250 kW", ...: 22 feeders) is a cap on new generation; a
   restricted feeder passing the point caps the figure, and which feeder
   serves the address is BGE's to say. */
var BGE_PUBLISHED = '2026-10-15';
var BGE_LOAD_AGE = 'the load side is BGE\'s EV load capacity map of March 2025';
function readBgeGen(a) {
  var lo = num(a.Min_Hosting_Capacity_Remaining_kW), hi = num(a.Max_Hosting_Capacity_Remaining_kW); if (lo == null && hi == null) return null;
  var n = num(a.Count_);
  var cell = str(a.Map_Name || a.MAP_NAME, 20);   /* the two finest grids spell it Map_Name, the coarser three MAP_NAME */
  var p = part({ id: '', cell: cell, name: 'BGE grid block ' + cell, refreshed: BGE_PUBLISHED });
  cellRange(p, 'gen', nonNeg(lo), nonNeg(hi));
  p.flags.push('BGE publishes the lowest and highest line segment in each grid block' + (n ? ' (' + Math.round(n) + ' here)' : '') + ', neighbouring feeders included, and names no feeder');
  return p;
}
function readBgeLoad(a) {
  var lo = toKw(a.Min_FEEDER_AVAIL_CAP_MW_MIN, 'MW'), hi = toKw(a.Max_FEEDER_AVAIL_CAP_MW_MIN, 'MW'); if (lo == null && hi == null) return null;
  /* named, so a spot with a load square and no generation block (no BGE line within the search) still says what it was read from;
     where both answer, the block's name stands (it is listed first) */
  var sq = str(a.MAP_NAME, 20);
  return cellRange(part({ id: '', cell: sq ? 'EV-' + sq : '', name: sq ? 'BGE load square ' + sq : '', flags: [BGE_LOAD_AGE] }), 'load', nonNeg(lo), nonNeg(hi));
}
function readBgeRestricted(a) {
  var kw = num(a.Rating); if (kw == null) return null;
  return part({ id: '', capKw: nonNeg(kw), capNote: 'BGE restricts new generation on feeder ' + str(a.Feeder, 20) + (a.Substation ? ' (' + str(a.Substation, 40) + ')' : '') + ' to ' + kwText(Math.max(0, kw)) + ', and that feeder passes this point; whether it serves the address is BGE\'s to say' });
}
/* BGE publishes the same figures on five grids, for five zooms. A site is
   read on the finest (layer 42); a map view is drawn on the finest whose
   blocks number about 1,200 or fewer in it (hosting-layer.js). [layer, km²]. */
var BGE_GRIDS = [[42, 0.0102], [41, 0.041], [37, 0.163], [38, 0.653], [39, 2.62]];
function bgeDraw(areaKm2) {
  var i, g = BGE_GRIDS[BGE_GRIDS.length - 1];
  for (i = 0; i < BGE_GRIDS.length; i++) if (areaKm2 / BGE_GRIDS[i][1] <= 1200) { g = BGE_GRIDS[i]; break; }
  return [L(PHI + 'BGE_HOSTING_CAPACITY_AGOL/FeatureServer', [g[0]], [g[0] >= 41 ? 'Map_Name' : 'MAP_NAME', 'Count_', 'Min_Hosting_Capacity_Remaining_kW', 'Max_Hosting_Capacity_Remaining_kW'], readBgeGen, { for: GEN })];
}
/* PECO's minor quads (0.026 km²) up close, its major quads beyond */
function pecoDraw(areaKm2) {
  var minor = areaKm2 / 0.026 <= 1200;
  return [L(PHI + 'PECO_Available_Distribution_Capacity_Map/FeatureServer', [minor ? 1 : 0], [minor ? 'GRID_NAME' : 'MAJOR', 'NET_AVAILABLE_CAPACITY'], minor ? readPecoMinor : readPecoDrawMajor, { for: ALL })];
}
/* of several restricted feeders at the point, the tightest */
function foldLowestCap(parts) {
  if (parts.length < 2) return parts;
  return [parts.slice().sort(function (a, b) { return a.capKw - b.capKw; })[0]];
}
/* PECO: PECO_Available_Distribution_Capacity_Map, "Available Capacity (MVA)"
   by quad: layer 1 the minor quad (about 200 m by 130 m), layer 0 the major
   quad around it (about 2 km by 1 km). LOAD only, at 34 kV and below, updated
   yearly (the data was last edited 2025-04-29). The minor quad is the figure;
   the major quad is asked only where no minor quad is drawn (the entry's
   fallback), and says so. MVA is read as kW at unity power factor, and said. */
var PECO_PUBLISHED = '2025-04-29';
var PECO_AGE = 'PECO\'s load capacity map of April 2025 (updated yearly), published in MVA for 34 kV and below';
function pecoPart(a, cell, name) {
  var n = toKw(a.NET_AVAILABLE_CAPACITY, 'MVA'); if (n == null) return null;
  var p = part({ id: '', cell: cell, name: name + ' ' + cell, load: nonNeg(n), refreshed: PECO_PUBLISHED, flags: [PECO_AGE] });
  if (n < 0) p.flags.push('PECO publishes a negative figure here: the quad is over its capacity');
  return p;
}
function readPecoMinor(a) { return pecoPart(a, str(a.GRID_NAME, 20), 'PECO quad'); }
function readPecoDrawMajor(a) { return pecoPart(a, str(a.MAJOR, 20), 'PECO major quad'); }
function readPecoMajor(a) {
  var p = pecoPart(a, str(a.MAJOR, 20), 'PECO major quad');
  if (p) p.flags.push('no minor quad is drawn at this point: this is PECO\'s major quad, about 2 km by 1 km');
  return p;
}
/* Dominion: Primary_Hosting_Capacity_Available_EB layer 6, three-phase line
   sections drawn in RANGES ("Up to 1, 4, 8, 16, 20 or 24 MW"; data of
   2026-08-11). Dominion's page: "Refer to the Legend for the capacity range
   indicated by each line color ... a section colored yellow (with
   availability up to 8 MW) would not have enough capacity" for 10 MW, and a
   line with no capacity left is not drawn. So "Up to 8 MW" is the range
   above "Up to 4 MW": more than 4 MW and no more than 8, judged at its low
   end like every range here, never at the 8. The lines are state-wide
   multipart features (the same read with geometry is megabytes), so they
   are asked for WITHOUT geometry: the answer is the ranges of the lines
   crossing the search box, with no feeder and no distance. Of several, the
   lowest is the reading and the others are named. */
var DOMINION_PUBLISHED = '2026-08-11';
var DOMINION_STEPS = [1, 4, 8, 16, 20, 24];
function readDominion(a) {
  var top = num(a.LIMIT_VAL); if (top == null || !(top > 0)) return null;
  var i = DOMINION_STEPS.indexOf(top), low = i > 0 ? DOMINION_STEPS[i - 1] : 0, v = num(a.Line_Voltage);
  var p = part({ id: '', name: 'Dominion line section', kv: v != null && v > 800 ? Math.round(v / 10) / 100 : null, refreshed: DOMINION_PUBLISHED,
    genBand: { minKw: low * 1000, maxKw: top * 1000, text: 'Up to ' + top + ' MW' } });
  p.flags.push('Dominion publishes ranges, not figures: "Up to ' + top + ' MW" is ' + (low ? 'its range above "Up to ' + low + ' MW", so ' + kwText(low * 1000) + ' is the low end' : 'its lowest range, so the low end is 0') + '; projects not yet connected are not in it');
  return p;
}
function foldDominion(parts) {
  if (parts.length < 2) return parts;
  var sorted = parts.slice().sort(function (a, b) { return a.genBand.maxKw - b.genBand.maxKw; }), seen = {}, texts = [];
  sorted.forEach(function (x) { if (!seen[x.genBand.text]) { seen[x.genBand.text] = true; texts.push(x.genBand.text); } });
  if (texts.length > 1) sorted[0].flags.push('Dominion names no feeder: lines of ' + texts.length + ' ranges pass this point (' + texts.join(', ') + ') and the lowest is shown');
  return [sorted[0]];
}

/* PG&E LineDetail: kW. The with-OpFlex generation figure binds a project
   that is not a limited-generation profile; 38% of sections are blank, so
   the nearest section WITH a value is read and a static-grid figure says so. */
function readPgeLine(a) {
  var of = num(a.GenCapacity_kW), st = num(a.GenCapacity_no_OpFlex_kW);
  var p = part({ id: str(a.FeederId, 40), name: str(a.FeederName, 60), kv: kvOf(a.voltage_kv),
    gen: of != null ? of : st, load: num(a.LoadCapacity_kW), refreshed: str(a.ICA_Analysis_Date, 20) || null });
  if (of == null && st != null) p.flags.push('generation is the static-grid figure (no OpFlex figure published here)');
  return p;
}
function readPgeFeeder(a) { return part({ id: str(a.FeederID, 40), sub: str(a.Substation, 60), genQueue: num(a.Queued_DG) }); }

/* SCE ICA: MW, mostly strings, and the OpFlex figure is 'Redacted' on a
   quarter of segments — the static-grid figure is read then, and said. */
function readSce(a) {
  var of = num(a.uniform_generation_op_flex), st = num(a.uniform_generation);
  var p = part({ id: str(a.circuit_name, 40), sub: str([a.substation_name, a.substation_voltage].filter(Boolean).join(' '), 60),
    kv: kvOf(a.circuit_voltage), gen: of != null ? of * 1000 : (st != null ? st * 1000 : null),
    load: toKw(a.ica_overall_load, 'MW'), refreshed: dateOf(a.changed_date) });
  if (of == null && st != null) p.flags.push('generation is the static-grid figure (the OpFlex figure is redacted)');
  return p;
}

/* SDG&E public grid views: MW; the Generation view carries the load figure
   too. Restricted (15/15) segments are left out, not flagged. */
function readSdge(a) {
  var gof = num(a.ICAWOF_UNIGENERATION), gst = num(a.ICAWNOF_UNIGENERATION), lof = num(a.ICAWOF_UNILOAD), lst = num(a.ICAWNOF_UNILOAD);
  var p = part({ id: str(a.CIRCUIT_NAME, 40), sub: str(a.SUBID, 60), kv: kvOf(a.VOLTAGE),
    gen: gof != null ? gof * 1000 : (gst != null ? gst * 1000 : null), load: lof != null ? lof * 1000 : (lst != null ? lst * 1000 : null) });
  if (gof == null && gst != null) p.flags.push('generation is the static-grid figure');
  return p;
}

/* LADWP: load (new-service) capacity only, as kVA ranges by line segment. */
function readLadwp(a) {
  var b = band(a.Capacity_Range_KW, 'kW');
  if (!b) return null;
  return part({ id: '', name: 'nearest line segment' + (a.Voltage_Class ? ' (' + str(a.Voltage_Class, 12) + ')' : ''),
    kv: kvOf(a.Voltage_Class), loadBand: b, flags: ['published in kVA, carried as kW at unity power factor'] });
}

/* United Illuminating: Calc_Location_HC is the binding location figure in
   kW = min(the section string, circuit available × 1000, substation
   remaining × 1000); the '… kW' string is the unconstrained section limit,
   read only when the figure is blank. */
function uiPart(a, key) {
  var calc = num(a.Calc_Location_HC);
  var p = part({ id: str(a.Circuit, 40), sub: str(a.Substation, 60), kv: kvOf(a.Operating_Voltage), phase: str(a.Phase, 4) });
  p[key] = calc != null ? nonNeg(calc) : nonNeg(kwString(a.Remaining_Load_Capacity));
  p.upstream.substationKw = toKw(a.Remaining_Capacity__MW_, 'MW');
  p.upstream.pnode = a.Transmission_PNode_ID ? 'ISO-NE pnode ' + str(a.Transmission_PNode_ID, 12) : null;
  return p;
}
function readUiCharge(a) { var p = uiPart(a, 'charge'); p.loadQueue = toKw(a.Queued_Capacity__MW_, 'MW'); return p; }
function readUiDischarge(a) { var p = uiPart(a, 'discharge'); p.genQueue = toKw(a.DER_in_Queue__MW_, 'MW'); return p; }
function readUiGen(a) { var p = uiPart(a, 'gen'); p.genQueue = toKw(a.DER_in_Queue__MW_, 'MW'); return p; }
function readUiLoad(a) { var p = uiPart(a, 'load'); p.loadQueue = toKw(a.Queued_Capacity__MW_, 'MW'); return p; }

/* Eversource's legacy MapServer: HOSTING_CAPACITY_MW is a section value in
   MW; 0.05 is the single-phase placeholder ("not studied"), never 50 kW.
   BULK_SUB_HC_MW is capped at the bulk substation's rating: a ceiling. */
function readEversourceLegacyGen(a) {
  var mw = num(a.HOSTING_CAPACITY_MW);
  var p = part({ id: str(a.CIRCUITID || a.NSTAR_CIRCUITID || a.CIRCUIT_NAME, 40), sub: str(a.BULK_SUB_NAME, 60),
    kv: kvOf(a.SECTION_OPERATING_VOLTAGE || a.OPERATING_VOLTAGE), genQueue: num(a.IN_QUEUE_DG_KW), refreshed: dateOf(a.DATE_UPDATED) });
  if (mw != null && Math.abs(mw - 0.05) < 1e-9) { p.gen = null; p.flags.push('single-phase section: not studied'); }
  else p.gen = mw == null ? null : mw * 1000;
  p.upstream.substationKw = toKw(a.BULK_SUB_HC_MW, 'MW');
  return p;
}
function readEversourceLegacyLoad(a) { return part({ id: str(a.CIRCUIT_NAME, 40), sub: str(a.SBSTA_NM, 60), kv: kvOf(a.VOLTAGE), load: toKw(a.FEEDER_CAPACITY_TO_MAP_MW, 'MW') }); }

/* National Grid MA: layer 2's primary_hc on the nearest segment is the site
   figure (MW); layer 0's feeder_max_hc is the feeder's best spot and is
   capped at 10 MW, so a 10 reads as "10 MW or more". */
function readNgPrimary(a) {
  var mw = num(a.primary_hc), p = part({ id: str(a.feeder_cdf, 40), kv: kvOf(a.primary_voltage) });
  if (mw != null && mw >= 10) p.genBand = { minKw: 10000, maxKw: null, text: '10 MW or more (the published cap)' };
  else p.gen = mw == null ? null : mw * 1000;
  return p;
}
function readNgFeeder(a) {
  return part({ id: str(a.feeder_cdf || a.Master_CDF, 40), sub: str(a.substation_name, 60), kv: kvOf(a.feeder_voltage),
    genQueue: toKw(a.feeder_queued_dg, 'MW'), refreshed: dateOf(a.hca_refresh_date) });
}

/* Rhode Island Energy (PPL): HC is the section figure in MW on layer 0;
   layer 4 (single and two phase) publishes the feeder but no section HC. */
function readRi(a) {
  var p = part({ id: str(a.Network_ID, 40), sub: str([a.Substation, a.Substation_Bank ? '(' + a.Substation_Bank + ')' : ''].filter(Boolean).join(' '), 80),
    kv: kvOf(a.Voltage), gen: toKw(a.HC, 'MW'), genQueue: toKw(a.DG_In_Queue, 'MW'), refreshed: dateOf(a.Map_Refresh_Date) });
  if (a.HC === undefined) p.flags.push('single or two phase: no section figure published');
  if (String(a.Challenging_Feeder || '') === 'Y') p.flags.push('a challenging feeder: the zero is real');
  p.upstream.bankKw = toKw(a.Substation_Bank_Anti_Islanding_, 'MW');
  return p;
}

/* Eversource's navigator (envelio): one parcel's nearest medium-voltage
   section, per season, for generation and for load; kW. The door reads all
   four seasons and the smallest of each is the published figure. */
function readEnvelio(sidebars) {
  var gen = null, load = null, base = null, genSub = null, loadSub = null, dist = null, onePhase = false;
  (sidebars || []).forEach(function (s) {
    var d = s && s.data ? s.data : s;
    if (!d || typeof d !== 'object') return;
    var hc = num(d.hosting_capacity), cv = d.customer_values || {};
    if (!base) base = d;
    /* a single-phase section reads exactly 50 kW for generation: the same
       placeholder the legacy map writes as 0.05 MW ("not studied") */
    if (s.behavior === 'gen' && hc != null && /^1/.test(String(d.phase || '')) && hc === 50) { onePhase = true; hc = null; }
    if (s.behavior === 'gen' && hc != null) { gen = gen == null ? hc : Math.min(gen, hc); var g = num(cv.primary_station_hc_in_kw); if (g != null) genSub = genSub == null ? g : Math.min(genSub, g); }
    if (s.behavior === 'load' && hc != null) { load = load == null ? hc : Math.min(load, hc); var l = num(cv.primary_station_hc_in_kw); if (l != null) loadSub = loadSub == null ? l : Math.min(loadSub, l); }
    var dm = num(d.distance_in_meters); if (dm != null) dist = dist == null ? dm : Math.min(dist, dm);
  });
  if (!base) return null;
  var cv0 = base.customer_values || {};
  var p = part({ id: str(cv0.feeder_name, 40), sub: str(cv0.primary_station_name, 60), kv: num(base.line_voltage_in_kv), phase: str(base.phase, 4),
    gen: gen, load: load, genQueue: num(cv0.generators_in_queue_in_kw), refreshed: dateOf(cv0.date_last_updated) });
  p.upstream.substationKw = genSub != null && loadSub != null ? Math.min(genSub, loadSub) : (genSub != null ? genSub : loadSub);
  p.distanceM = dist;
  if (cv0.feeds_secondary_network_customer === true) p.flags.push('feeds secondary-network customers');
  if (onePhase && gen == null) p.flags.push('single-phase section: generation not studied');
  return p;
}

/* ── entries ─────────────────────────────────────────────────────────── */
var ALL = ['storage', 'export', 'load'], GEN = ['storage', 'export'], LOAD = ['storage', 'load'];
function L(url, ids, outFields, read, opts) {
  var o = { url: url, ids: ids, outFields: outFields, read: read, for: ALL };
  var k; for (k in (opts || {})) if (opts.hasOwnProperty(k)) o[k] = opts[k];
  return o;
}
/* A PJM entry was checked on PJM_VERIFIED_AT, not on the day none() defaults to. */
function pjm(e) { e.verifiedAt = PJM_VERIFIED_AT; return e; }
function none(key, display, eiaIds, states, type, viewerUrl, note, extra) {
  var e = { key: key, display: display, eiaIds: eiaIds, states: states, type: type, status: 'none', verifiedAt: VERIFIED_AT,
    terms: 'n/a', publishes: { gen: false, load: false, storage: false }, viewerUrl: viewerUrl || null,
    viewerLabel: viewerUrl ? display + "'s interconnection page" : null, note: note };
  var k; for (k in (extra || {})) if (extra.hasOwnProperty(k)) e[k] = extra[k];
  return e;
}

var COMED_FIELDS = ['Feeder', 'Feeder_N', 'SS', 'SS_N', 'BESS_HC', 'PV_HC_kW', 'EV_HC_kW', 'Feeder_Q', 'FDR_BP', 'Queue_RD'];
var AMEREN = 'https://services5.arcgis.com/3jEEGnl6c1x9Sze7/arcgis/rest/services/';
var PSEG = 'https://services.arcgis.com/yHb9HdkiNl1PZaOr/arcgis/rest/services/';
var FIRSTENERGY = 'https://services9.arcgis.com/QhIvHlqYDjdoPWZG/arcgis/rest/services/';
var PHI = 'https://services3.arcgis.com/agWTKEK7X5K1Bx7o/arcgis/rest/services/';
var ORU = 'https://services.arcgis.com/ciPnsNFi1JLWVjva/arcgis/rest/services/';
/* SMECO's dated service, reached from the map its own solar page links (web map 3a9b5e720dac470b9634e9c7cf9f922e, "SMECO HOSTING CAPACITY MAP 10-29-24"; read 2026-12-09) */
var SMECO_HC = 'https://services3.arcgis.com/x1bcT7boxsEGsJym/arcgis/rest/services/SMECO_2024_CIRCUITS_101024/FeatureServer';
var PGE = 'https://services2.arcgis.com/mJaJSax0KPHoCNB6/arcgis/rest/services/DRPComplianceRelProd/FeatureServer';
var UI = 'https://services1.arcgis.com/KUQsV0ju95o9UMmS/arcgis/rest/services/';
var EVS = 'https://dghostingexternalmapprod.eversource.com/dghosting/rest/services/';
var NGRID = 'https://systemdataportal.nationalgrid.com/arcgis/rest/services/MASDP/';
var RIE = 'https://services.arcgis.com/NTSXKyJwdnK9ffCb/arcgis/rest/services/RI_Hosting_Capacity_2025/FeatureServer';
var ACE_GEN_FIELDS = ['FeederID', 'Substation', 'Voltage', 'Allowable_PV_kW', 'Transformer_Large_Gen_HC', 'Total_Pending_Gen_kW', 'Last_Updated'];
/* `required`: a join layer whose failure fails the reading. A restriction
   can only LOWER the figure, so a reading without it would say "Fits" where
   ACE allows 50 kW; better unreachable than that. */
/* 2026-12-09: PHI's own restrictions web map (cb296fd71b68423e9bcba6d12aae2058,
   edited 2026-10-23) reads PHI_Restrictions_10_23_26 (163 rows a layer:
   Atlantic 106, Delmarva 57; the June service has 140), so that is the live
   one. The June service stays with the June publication, the stale stand-in. */
var ACE_CAP_FIELDS = ['FEEDERID', 'Restriction_kW', 'Restriction_Category'];
var ACE_CAP = L(PHI + 'PHI_Restrictions_10_23_26/FeatureServer', [0, 1], ACE_CAP_FIELDS, readAceCap, { for: GEN, join: true, required: true });
var ACE_CAP_JUNE = L(PHI + 'PHI_Restrictions_Public/FeatureServer', [0, 1], ACE_CAP_FIELDS, readAceCap, { for: GEN, join: true, required: true });
var ACE_LOAD = L(PHI + 'PHI_EV_Load_Serving_Capacity/FeatureServer', [0], ['FEEDERID', 'Substation', 'Capacity_MW'], readAceLoad, { for: LOAD });
/* PJM second pass (2026-12-09). FirstEnergy's three Ohio companies share one
   service; the territory, not the service, says which company a cell is. */
var FE_OH = FIRSTENERGY + 'Hosting_Polygon_Map_WFL1/FeatureServer';
var FE_OH_LAYERS = [
  L(FE_OH, [3], ['FEEDER', 'FEEDER_VOLTAGE', 'LF_HOSTING_BATTERY', 'LF_HOST_BATTERY_CAUSE', 'RATED_CAP_GEN', 'INSERT_DATE'], readFeOhBattery, { for: ['storage'] }),
  L(FE_OH, [4], ['FEEDER', 'FEEDER_VOLTAGE', 'LF_HOSTING_CAPACIT', 'LF_HOST_CAP_CAUSE', 'RATED_CAP_GEN', 'INSERT_DATE'], readFeOhGen, { for: ['export'] }),
  L(FE_OH, [5], ['FEEDER', 'FEEDER_VOLTAGE', 'LF_LOAD_CAPACITY', 'LF_HOST_LOAD_CAUSE', 'REQUESTED_SIZE_DX', 'INSERT_DATE'], readFeOhLoad, { for: ['load'] })];
var FE_OH_TERMS = 'FirstEnergy\'s page: "for information and guidance only", accuracy not guaranteed, and "This map should not be used for other purposes" than siting an interconnection. It states no rule on automated reads. Single lookups for siting, attributed and linked; needs legal review.';
var FE_OH_NOTE = 'A grid of hexagons, MW. FirstEnergy\'s generation, load and battery maps each name their own feeder for the cell ("SUBSTATION # FEEDER") and give "the maximum hosting capacity at any node on the displayed circuit": the best point on that feeder, not the capacity at the address. A storage question is answered from the battery map, export from the generation map, load from the load map. Queued applications "may take up capacity and not be reflected on this map", so the generation queue is subtracted. Single- and two-phase sections may be lower and networked feeders are not mapped; the queue is refreshed quarterly and the analysis yearly.';
var FE_OH_VIEWER = 'https://www.firstenergycorp.com/feconnect/ohio-interconnection/oh-hosting-capacity-map.html';
/* AEP publishes Ohio and Michigan in one grid; each of its own web maps
   filters it by STATE_ABBR, and so does each entry here. */
/* A TRANSMISSION STATION, WHERE NO CIRCUIT MAP EXISTS (2026-12-10, Tommy: "i dont see the wv
   data yet, also if the sites are not confirmd it should say verify for instance if its not a
   direct feed from the utility it needs to let us know, but also you honestly should find a
   way around that").

   AEP publishes no distribution hosting capacity outside Ohio and Michigan. It does publish
   TRANSMISSION capacity: the public service behind its "Ohio Transmission Capacity"
   dashboard carries a load hosting limit, MW, for each transmission bus of every AEP company
   (Ohio, West Virginia, Virginia, Indiana, Michigan, Kentucky, Tennessee; 1,197 rows, edited
   2026-10-13; read live 2026-12-10). AEP has published a dashboard for Ohio only; the other
   states are in the same public service, with no description and no terms on it.

   It is NOT a circuit reading and is never put in a circuit's place: it is the nearest
   station by straight line, on the transmission system, load side only, and nothing says a
   site is served from it. So it rides BESIDE an answer that has no circuit figure
   (answer.station), every surface marks it to verify, and it never becomes a listing's kW.
   One point lookup per site (the stations within `withinKm`), never the whole layer. */
var AEP_TX = {
  key: 'aep-tx', display: 'AEP', label: 'AEP\'s transmission capacity data',
  url: 'https://services.arcgis.com/ZnwBsu4Q8SvSAofV/arcgis/rest/services/Transmission_Capacity_Data/FeatureServer', id: 0,
  outFields: ['Station_Name', 'Bus_KV', 'Station_Load_Hosting_Limit__MW_', 'Limit_Type', 'STATE', 'Lat', 'Long'],
  withinKm: 40, published: '2026-10-13', verifiedAt: '2026-12-10', test: [38.3498, -81.6326], bbox: [36.4, -87.6, 42.4, -78.4],
  viewerUrl: 'https://www.arcgis.com/apps/mapviewer/index.html?webmap=b0b56480524c41cf8a3816d2d42daa3a', viewerLabel: 'AEP\'s transmission capacity map',
  terms: 'review', termsNote: 'AEP\'s public ArcGIS items for this map (the web map and its feature service, read 2026-12-10) carry no description, licence or terms. AEP presents it as a dashboard for Ohio only; the other states\' stations are in the same public service. One point lookup per site, attributed and linked; needs legal review like AEP\'s distribution map.'
};
var STATIONS = { 'aep-tx': AEP_TX };
function stationQuery(src, lat, lng) {
  return src.url + '/' + src.id + '/query?f=json&where=' + encodeURIComponent('1=1') + '&geometry=' + encodeURIComponent(lng + ',' + lat) +
    '&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&distance=' + src.withinKm + '&units=esriSRUnit_Kilometer' +
    '&outFields=' + encodeURIComponent(src.outFields.join(',')) + '&returnGeometry=false&outSR=4326';   /* AEP's service refuses a distance query with no outSR (400, read 2026-12-10) */
}
function kmBetween(aLat, aLng, bLat, bLng) {
  var R = 6371, d2r = Math.PI / 180, dLat = (bLat - aLat) * d2r, dLng = (bLng - aLng) * d2r;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(aLat * d2r) * Math.cos(bLat * d2r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
/* The service's rows are BUSES; a station has one or several. The nearest STATION: its own
   limit (the station figure AEP gives on every one of its rows), the voltages of its buses,
   how far it is, and how many stations were in reach. null when none is. Never a guess: a
   row with no position or no figure is not a station. */
function stationsFrom(src, body, lat, lng) {
  var rows = body && Array.isArray(body.features) ? body.features : [], by = {}, names = [];
  rows.forEach(function (f) {
    var a = (f && f.attributes) || {}, name = str(a.Station_Name, 60), mw = num(a.Station_Load_Hosting_Limit__MW_), la = num(a.Lat), lo = num(a.Long);
    if (!name || mw == null || la == null || lo == null) return;
    var s0 = by[name];
    if (!s0) { s0 = by[name] = { name: name, state: str(a.STATE, 2), loadMw: Math.max(0, mw), kv: [], limits: [], km: kmBetween(lat, lng, la, lo) }; names.push(name); }
    var kv = num(a.Bus_KV); if (kv != null && s0.kv.indexOf(kv) < 0) s0.kv.push(kv);
    var lt = str(a.Limit_Type, 30); if (lt && s0.limits.indexOf(lt) < 0) s0.limits.push(lt);
  });
  var list = names.map(function (n) { return by[n]; }).filter(function (x) { return x.km <= src.withinKm; }).sort(function (x, y) { return x.km - y.km; });
  if (!list.length) return null;
  var n0 = list[0];
  n0.kv.sort(function (x, y) { return x - y; });
  return { key: src.key, name: n0.name, state: n0.state, kv: n0.kv, loadMw: Math.round(n0.loadMw * 10) / 10, limitType: n0.limits.join(', '),
    km: Math.round(n0.km * 10) / 10, count: list.length, withinKm: src.withinKm, published: src.published };
}
/* What every surface says of it, in one place. `utility` is the serving utility's name. */
function stationWords(src, st, utility) {
  var mi = Math.round(st.km * 0.621371 * 10) / 10, kv = st.kv && st.kv.length ? ' (' + st.kv.join('/') + ' kV)' : '';
  return 'No circuit figure is published here. The nearest ' + src.display + ' transmission station is ' + st.name + kv + ', about ' + mi + ' miles away: ' + src.display +
    ' publishes a load hosting limit of ' + (Math.round(st.loadMw * 10) / 10).toLocaleString('en-US') + ' MW there (' + st.published + '). This is a transmission station, not the distribution circuit at this address; it is a load figure, not a battery or export figure; and nothing says this site is served from it. Verify with ' +
    (utility || src.display) + '.';
}

/* LOCKED, 2027-01-01. This service now answers every outside read with 499 "Token Required". AEP moved its map on
   2026-12-11 to a new item (PROD_HC_GRID_PUBLIC) that its own dashboard draws and that answers a direct read with 403,
   so no Ohio or Michigan cell can be read here until AEP opens it or gives us access. Nothing was done to get round
   that: a door that is shut is said to be shut. The layers stay below as verified, so the day it opens they are read
   again, and the point is answered "unreachable" meanwhile (never "no capacity"). `access` is what a person is told. */
var AEP_ACCESS = { since: '2026-12-11', readAt: '2027-01-01', words: 'AEP closed its map to outside reads in December 2026. Open AEP\'s own web page by hand, or ask AEP for the data or a pre-application report.' };
var AEP_GRID = 'https://services.arcgis.com/ZnwBsu4Q8SvSAofV/arcgis/rest/services/PROD_MI_HC_GRID/FeatureServer';
function aepLayers(st) {
  var where = "STATE_ABBR = '" + st + "'";
  return [L(AEP_GRID, [1], ['SUBSTATION', 'CIRCUITID', 'CIRCUITVOLTAGE', 'PHASING', 'HCGEN', 'ICMAX_CON_GEN', 'DER_QUEUED_CAPACITY', 'LAST_REFRESH_DATE'], readAepGen, { for: GEN, where: where }),
          L(AEP_GRID, [0], ['SUBSTATION', 'CIRCUITID', 'CIRCUITVOLTAGE', 'HCLOAD', 'ICMAX_CON_LOAD', 'LAST_REFRESH_DATE'], readAepLoad, { for: LOAD, where: where })];
}
var AEP_TERMS = 'AEP\'s map is "for preliminary review purposes only". AEP\'s website Terms and Conditions (aep.com/terms, read 2026-12-09) were not found to name automated reads. Single lookups, attributed and linked; needs legal review.';
var DUKE = 'https://services3.arcgis.com/oX5r75R7mapdoI2F/arcgis/rest/services/';
var DUKE_TERMS = 'Duke\'s map carries its own disclaimer (informational only, not a substitute for the interconnection process, "© Duke Energy Corporation. All Rights Reserved.") and no rule on automated reads. Duke\'s website Terms of Use, which are posted on duke-energy.com and not on the map, forbid robots on that site and republishing its content. Single lookups, attributed and linked; needs legal review before commercial reliance.';
var DUKE_CAR_FIELDS = ['circuit_ids_v', 'circuit_names', 'substation_names', 'circuit_voltage_class', 'min_generation_v', 'max_generation_v', 'gen_in_queue', 'substation_bank_generation_capacity', 'create_dttm_v'];
function dukeCarolinasLayers() {
  return [L(DUKE + 'Carolinas_Generation_Map_Nov_2026/FeatureServer', [0], DUKE_CAR_FIELDS, readDukeCarGen,
    { for: GEN, resolve: { webmap: '649ec434ada548cbad738d966e9650b9', match: '/Carolinas_Generation_\\w+/FeatureServer' } })];
}
var DUKE_CAR_NOTE = 'Duke\'s Carolinas map (three-phase, generation only) is a grid of cells an eighth of a square mile each, in kW. A cell lists every circuit that crosses it and carries the lowest and highest generation capacity among them; Duke colours it by the highest and says "there could be multiple circuits overlapping a given gridded area". The range is read, judged at its low end. The queue is the generation in queue on those circuits, shown beside the figure and not subtracted. The service is renamed each quarter and found again through Duke\'s own web map.';
var DUKE_VIEWER = 'https://www.duke-energy.com/business/products/renewables/generate-your-own/utility-scale-interconnection/grid-hosting-capacity';
var AES_OH = 'https://services8.arcgis.com/Xpu5n3AV11yxkhZu/ArcGIS/rest/services/AesOhioCapacityDataView/FeatureServer';
var AES_OH_FIELDS = ['si_circuit_id', 'si_substation', 'si_volt_class', 'ic_max', 'ic_max_constr'];
var DTE = 'https://services.arcgis.com/jVbCQRNRZvxyQyrx/arcgis/rest/services/';
var DOMINION_HC = 'https://services.arcgis.com/DmE6Z8jKWf8lv84J/arcgis/rest/services/Primary_Hosting_Capacity_Available_EB/FeatureServer';
var OWNER_WIRED_AT = '2026-12-10';   /* BGE, PECO, Dominion: read live and wired that day */
/* WHO READS THESE FIGURES (2026-12-10, Tommy: "site finder is not a paid product, it is now
   only for the use of solela which is my company we are not engaging with other
   organizations on this proprietary ip"). The Site Finder is internal to Solela: these
   utilities' figures are not sold, published or passed to another organization. The one
   addition is Wolf Industrial Partners (2026-12-29, the owner's decision): its portal
   opens the same tools, on the same terms. A note
   that once called it part of a paid product was wrong (docs/HOSTING-PJM.md). */
var OWNER_WIRED = ' Wired 2026-12-10 on the owner\'s decision (Tommy: "this is public infomration and should b accesible they are jsut preventing the resale of this data and we are not selling it"): one point lookup per site, for siting, shown with attribution and the utility\'s own map linked, never sold or handed on as data. Legal sign-off on that reading is still owed.';
/* A state's co-ops and municipal systems, where none was found publishing. */
function coopsOf(st, name, extraTypes) {
  return pjm(none(st.toLowerCase() + '-coops', name + ' electric cooperatives', [], [st], 'group', null,
    'The DOE atlas of hosting capacity maps lists no ' + name + ' cooperative (read 2026-12-09) and none was found on ArcGIS Online; the co-ops were not checked one by one. Ask the co-op for its interconnection process. A neighbouring utility\'s figures do not apply.',
    { group: { states: [st], types: ['COOPERATIVE'].concat(extraTypes || []) } }));
}
function munisOf(st, name) {
  return pjm(none(st.toLowerCase() + '-munis', name + ' municipal utilities', [], [st], 'group', null,
    'The DOE atlas of hosting capacity maps lists no ' + name + ' municipal electric system (read 2026-12-09); the systems were not checked one by one. Contact the city\'s electric department. A neighbouring utility\'s figures do not apply.',
    { group: { states: [st], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE', 'MUNICIPAL MKTG AUTHORITY'] } }));
}
var UI_FIELDS = ['Circuit', 'Substation', 'Operating_Voltage', 'Phase', 'Calc_Location_HC', 'Remaining_Load_Capacity', 'Remaining_Capacity__MW_', 'Transmission_PNode_ID'];
var EVS_CT_GEN = ['CIRCUITID', 'BULK_SUB_NAME', 'SECTION_OPERATING_VOLTAGE', 'HOSTING_CAPACITY_MW', 'BULK_SUB_HC_MW', 'IN_QUEUE_DG_KW', 'DATE_UPDATED'];
var SCE = 'https://';
var SCE_FIELDS = ['circuit_name', 'substation_name', 'substation_voltage', 'circuit_voltage', 'uniform_generation', 'uniform_generation_op_flex', 'ica_overall_load', 'changed_date'];
var SCE_FIELDS_1PH = SCE_FIELDS.slice(0, 7);   /* the non-three-phase layer has no changed_date */

var ENTRIES = [
  /* ═══ ILLINOIS ═══ */
  { key: 'comed', display: 'ComEd', legal: 'Commonwealth Edison Company', eiaIds: ['4110'], holding: 'Exelon', states: ['IL'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'review',
    termsNote: "ComEd's gateway answers only with its own viewer's Referer, which the server sets (comed-service.js). Single lookups a person asks for, with attribution and ComEd's map linked; get ComEd's or counsel's sign-off before relying on it commercially.",
    test: [42.0334, -88.0834], bbox: [40.6, -89.5, 42.6, -87.4], kind: 'comed', grain: 'circuit', geometry: 'polygon', radii: [CS.NEAREST_M], resolvedWithinM: CS.NEAREST_M,
    publishes: { gen: true, load: true, storage: true }, units: 'kW', queue: 'subtract',
    layers: [L('comed-service', [CS.ATTRIB_LAYER], COMED_FIELDS, readComEd, { comed: true })],
    viewerUrl: CS.REFERER, viewerLabel: "ComEd's hosting capacity map",
    note: 'BESS_HC is min(PV_HC_kW, EV_HC_kW): net generation (discharge) and net load (charge), as ComEd\'s viewer shows them. Feeder_Q is DER in queue on the feeder, in kW, gross, and is subtracted. The polygons already carry ComEd\'s 150 ft buffer, so the radius stays 46 m; the township and section layers (71-74) hold the highest circuit in the block and are never used for a site.' },
  { key: 'ameren-il', display: 'Ameren Illinois', legal: 'Ameren Illinois Company', eiaIds: ['56697'], holding: 'Ameren', states: ['IL'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'review',
    termsNote: "Ameren's General Terms forbid bots and bulk extraction on an Ameren site; whether that covers its ArcGIS services is unclear. Single lookups a person asks for, attributed and linked, never a bulk harvest, pending counsel.",
    test: [39.8403, -88.9548], bbox: [36.9, -91.6, 41.6, -87.4], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'MW (text)', queue: 'context',
    layers: [L(AMEREN + 'IL_HC_Grids/FeatureServer', [0], ['FEEDERID', 'OPERATINGVOLTAGE', 'GENLIMITER', 'MAXGENMW_TXT'], readAmerenGen, { for: GEN }),
             L(AMEREN + 'AIC_LC_Grids/FeatureServer', [0], ['FEEDERID', 'LOADLIMITER', 'MAXLOADMW_TXT'], readAmerenLoad, { for: LOAD })],
    viewerUrl: 'https://www.ameren.com/partners/hosting-capacity-map', viewerLabel: "Ameren Illinois's capacity maps",
    note: 'Generation (discharge) and load (charge) are separate 50 m grids in MW stored as text; Ameren tells storage developers to read both, so storage is the smaller. The queue is a separate table (PublicQueue) and is not on the grid, so none is subtracted here. The distribution grid is for 5 MVA and under; 10 MVA and over is the subtransmission map.' },
  none('midamerican-il', 'MidAmerican Energy', ['12341'], ['IL'], 'IOU', 'https://www.midamericanenergy.com/customer-interconnection',
    'MidAmerican publishes no hosting capacity map (Quad Cities in Illinois). Ask its private generation team through the interconnection page.'),
  none('mtcarmel-il', 'Mt. Carmel Public Utility', ['13032'], ['IL'], 'IOU', 'https://mtcpu.com/non-residential/renewable-energy-net-metering',
    'Mt. Carmel Public Utility publishes no hosting capacity; its net-metering page lists the application and the contact.'),
  none('cwlp-il', 'City Water, Light & Power (Springfield)', ['17828'], ['IL'], 'muni', 'https://www.cwlp.com/Renewable.aspx',
    'CWLP publishes no hosting capacity; interconnection is by application to CWLP.'),
  { key: 'naperville-il', display: 'Naperville Electric', eiaIds: ['13208'], states: ['IL'], type: 'muni', status: 'candidate', verifiedAt: VERIFIED_AT, terms: 'unknown',
    publishes: { gen: true, load: false, storage: false },
    viewerUrl: 'https://www.naperville.il.us/services/electric-utility/powering-our-community-for-the-future/solar-panel-guidelines/', viewerLabel: "Naperville Electric's solar guidelines",
    note: 'The city hosts a service-point layer (HC_CAP_AVAILABLE) whose units are not stated, and a consultant\'s unofficial study layer is also public and must not be used. Neither is wired; ask Naperville Electric.' },
  none('rock-energy', 'Rock Energy Cooperative', ['16196'], ['IL', 'WI'], 'coop', null,
    'Rock Energy Cooperative (a Wisconsin co-op that reaches Boone and Winnebago counties) publishes no hosting capacity.'),
  none('il-munis', 'Illinois municipal utilities', ['16179', '17860', '1325', '7096', '20824'], ['IL'], 'group', null,
    'Illinois municipal utilities publish no hosting capacity; contact the city\'s electric department.', { group: { states: ['IL'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } }),
  none('il-coops', 'Illinois electric cooperatives', ['4362', '17585', '17697', '9750', '13292', '18955', '5535', '20222', '5585', '12395', '17040', '3931', '97', '3806', '9209', '8824', '12070', '12803', '16420', '17631', '17838', '29296', '3726', '5531'], ['IL'], 'group', 'https://aiec.coop/our-members/',
    'No Illinois cooperative publishes hosting capacity; ask the co-op directly.', { group: { states: ['IL'], types: ['COOPERATIVE'] } }),

  /* ═══ FLORIDA: nothing is published anywhere in the state ═══ */
  none('fpl', 'Florida Power & Light', ['6452', '7801'], ['FL'], 'IOU', 'https://www.fpl.com/clean-energy/net-metering/guidelines.html',
    'FPL (including former Gulf Power in Northwest Florida) publishes no hosting capacity. Its Tier 3 agreement screens aggregate generation on a radial circuit at 15% of the line section\'s annual peak load, and a 10% fault-current contribution; FPL computes those, not OMEGA. Ask through FPL\'s interconnection process.'),
  none('duke-fl', 'Duke Energy Florida', ['6455'], ['FL'], 'IOU', 'https://www.duke-energy.com/business/products/renewables/generate-your-own/state-jurisdictional-projects',
    'Duke Energy Florida publishes no hosting capacity (its public maps cover the Carolinas and Ohio only). It sells a $1,000 non-refundable, non-binding Pre-Application Report for a location.'),
  none('teco', 'Tampa Electric', ['18454'], ['FL'], 'IOU', 'https://www.tampaelectric.com/solarsolutions/solarprograms/connectingyoursolar/',
    'Tampa Electric publishes no hosting capacity; interconnection is by tiered application.'),
  none('fpu', 'Florida Public Utilities', ['6457'], ['FL'], 'IOU', 'https://www.fpuc.com/', 'Florida Public Utilities publishes no hosting capacity.'),
  none('jea', 'JEA', ['9617'], ['FL'], 'muni', 'https://www.jea.com/Environment/Distributed_Generation_Policy/', 'JEA publishes no hosting capacity; its distributed generation policy is the route.'),
  none('ouc', 'Orlando Utilities Commission', ['14610'], ['FL'], 'muni', null, 'OUC publishes its service area but no hosting capacity.'),
  none('lakeland', 'Lakeland Electric', ['10623'], ['FL'], 'muni', 'https://lakelandelectric.com/programs-and-services/solar', 'Lakeland Electric publishes no hosting capacity.'),
  none('gru', 'Gainesville Regional Utilities', ['6909'], ['FL'], 'muni', null, 'GRU publishes no hosting capacity; the owner pays for any system impact study.'),
  none('tallahassee', 'City of Tallahassee Utilities', ['18445'], ['FL'], 'muni', null,
    'Tallahassee publishes its feeders and substations but no capacity figure; ask the city\'s electric utility.'),
  none('fl-munis', 'Florida municipal utilities', ['10376', '13955', '9616', '8795', '10226', '13485', '6616', '10868', '10620', '58124', '1300', '15776'], ['FL'], 'group', null,
    'No Florida municipal utility publishes hosting capacity; contact its net-metering or interconnection office.', { group: { states: ['FL'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } }),
  none('fl-coops', 'Florida electric cooperatives', ['10857', '20885', '18304', '3757', '14606', '18449', '3502', '6443', '20371', '7785', '5964'], ['FL'], 'group', null,
    'No Florida cooperative publishes hosting capacity; ask the co-op.', { group: { states: ['FL'], types: ['COOPERATIVE'] } }),

  /* ═══ GEORGIA ═══ */
  { key: 'georgia-power', display: 'Georgia Power', eiaIds: ['7140'], holding: 'Southern Company', states: ['GA'], type: 'IOU', status: 'account', verifiedAt: VERIFIED_AT,
    terms: 'nda', termsNote: 'Registered users only: an annual licence, an NDA and MFA, and results that "must not be disclosed". OMEGA never reads, caches or redistributes it.',
    publishes: { gen: true, load: false, storage: false },
    viewerUrl: 'https://www.georgiapower.com/business/products-programs/business-solutions/commercial-solar-solutions/distributed-generation/hosting-capacity-tool.html',
    viewerLabel: "Georgia Power's Hosting Capacity Tool (registration)",
    note: 'Georgia Power publishes distribution hosting capacity (kW, 12-25 kV feeders, 250 kW-6 MW) only to registered users under an NDA. For large loads and transmission it points to Southern Company\'s public SIGHT heat map (sight.southernco.com).' },
  none('ga-emcs', 'Georgia EMCs', ['9601', '3916', '16865', '7090', '20065', '17832', '13716', '6411', '4432'], ['GA'], 'group', null,
    'No Georgia EMC publishes hosting capacity; ask the EMC, and Georgia Transmission or Oglethorpe for large projects. A new premises of 900 kW or more may choose its supplier once under the Territorial Act.', { group: { states: ['GA'], types: ['COOPERATIVE'] } }),
  none('ga-munis', 'Georgia municipal utilities', ['11646', '4744', '3408'], ['GA'], 'group', 'https://www.meagpower.org/',
    'No MEAG Power city, Dalton Utilities or EPB publishes hosting capacity; contact the city utility.', { group: { states: ['GA'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } }),

  /* ═══ NEW JERSEY ═══ */
  { key: 'pseg', display: 'PSE&G', legal: 'Public Service Electric & Gas Co.', eiaIds: ['15477'], holding: 'PSEG', states: ['NJ'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'public', termsNote: 'PSE&G\'s portal: "for informational purposes only", not to be relied on solely, updated quarterly; it states no rule on automated reads. Single lookups, attributed and linked.',
    test: [40.4862, -74.4518], bbox: [39.6, -75.6, 41.1, -73.9], kind: 'arcgis', grain: 'service-point', geometry: 'point', radii: [30, 75, 150], resolvedWithinM: 75,
    publishes: { gen: true, load: true, storage: false }, units: 'kW', queue: 'netted',
    layers: [L(PSEG + 'NM_HCM_GenerationCapacity/FeatureServer', [0, 1], ['VVT_VOLTAGE', 'circuittype', 'circuitavailability', 'stationavailability', 'TotalAvailabilitySymbol', 'PendingSolar', 'Data_AsOf'], readPsegGen, { for: GEN }),
             L(PSEG + 'NM_HCM_LOAD_EVCapacity/FeatureServer', [0, 1], ['voltage', 'capacity_remaining', 'Data_AsOf'], readPsegLoad, { for: LOAD })],
    viewerUrl: 'https://experience.arcgis.com/experience/c28232df7cad40dfb9cf049c9cb97237/', viewerLabel: "PSE&G's hosting capacity portal",
    note: 'Re-wired 2026-12-09: PSE&G closed its old generation service to the public (it now asks for a token) and republished on 2026-11-30 as primary and secondary service points, generation and load both in kW, with 26 kV analysis and load capacity added. The reading is the nearest service point\'s: PSE&G no longer names the circuit or the station. "Available Generation Capacity" is a fixed-ceiling saturation screen (1,200 kW at 4 kV, 5,000 kW at 13 kV, less complete and pending generation), so the queue is already in it. "Available Load Capacity" is the added demand a location takes without significant upgrades. A service point PSE&G has not analysed (much of downtown Newark) carries no figure.' },
  { key: 'jcpl', display: 'JCP&L', legal: 'Jersey Central Power & Light', eiaIds: ['9726'], holding: 'FirstEnergy', states: ['NJ'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'public', termsNote: 'Licence reads "for informational purposes only"; attributed and linked.',
    test: [40.7968, -74.4815], bbox: [39.7, -75.2, 41.4, -73.9], kind: 'arcgis', grain: 'transformer', geometry: 'point', radii: [100, 300], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'kW AC', queue: 'context',
    layers: [L(FIRSTENERGY + 'Solar_Accommodation_Limit_2020/FeatureServer', [0], ['RemainNum', 'Remaining'], readJcplGen, { for: GEN }),
             L(FIRSTENERGY + 'HostingCapacityEV/FeatureServer', [0], ['remainnum', 'remaining'], readJcplLoad, { for: LOAD })],
    viewerUrl: 'https://www.firstenergycorp.com/feconnect/newjersey/solar-accommodation-map.html', viewerLabel: "JCP&L's solar accommodation map",
    note: 'One value per transformer point, with no circuit, substation, voltage or queue published. Under 100 kW is a display bucket ("Less than 100 kW AC") and is judged at its low end.' },
  { key: 'ace', display: 'Atlantic City Electric', legal: 'Atlantic City Electric Co', eiaIds: ['963'], holding: 'Exelon', states: ['NJ'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'public', termsNote: 'Values not guaranteed per ACE; attributed and linked.',
    test: [39.7029, -75.1118], bbox: [38.9, -75.6, 40.1, -74.0], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: true, storage: false }, units: 'kW (generation); MW (EV load)', queue: 'subtract',
    layers: [L(PHI + 'PHI_Hosting_Capacity10_2_2026/FeatureServer', [4, 5], ACE_GEN_FIELDS, readAceGen,
               { for: GEN, resolve: { webmap: '5a5650aece5f462f9266ac792e4380fb', match: '/PHI_Hosting_Capacity\\d{1,2}_\\d{1,2}_\\d{4}/FeatureServer' } }),
             ACE_CAP, ACE_LOAD],
    /* the restriction and EV services are their own, not renamed with the dated one: the fallback reads them too */
    fallback: { label: 'the June 2026 publication', stale: true, layers: [L(PHI + 'PHI_Hosting_Capacity_Public/FeatureServer', [4, 5], ACE_GEN_FIELDS, readAceGen, { for: GEN }), ACE_CAP_JUNE, ACE_LOAD] },
    viewerUrl: 'https://www.atlanticcityelectric.com/smart-energy/my-green-power-connection/developers-contractors/technical-consideration/hosting-capacity-map',
    viewerLabel: "Atlantic City Electric's hosting capacity map",
    note: 'Allowable_PV_kW never applies the substation transformer limit, so the smaller of it and Transformer_Large_Gen_HC is read. Whether the figure is net of pending generation is not stated, so pending generation is subtracted from it; a feeder restriction then caps what is left (a per-project ceiling on new DER, never room the queue is counted against). The service name carries its publication date; it is resolved from ACE\'s web map when it moves.' },
  { key: 'reco', display: 'Rockland Electric', legal: 'Rockland Electric Company', eiaIds: ['16213'], holding: 'Con Edison', states: ['NJ'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'public', termsNote: 'O&R publishes an official REST services page for these layers.',
    test: [41.0468, -74.0229], bbox: [40.9, -74.8, 41.4, -73.9], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: true, storage: true }, units: 'MW', queue: 'context',
    layers: [L(ORU + 'ORU_NodalHCV_Prod/FeatureServer', [0], ['CIRCUIT', 'SUBSTATION', 'LOCAL_VOLTAGE', 'PV_SECTION', 'QUEUED_DER', 'HC_REFESH_DATE'], readRecoGen, { where: "REGION='RECO'" }),
             L(ORU + 'ORU_EV_Storage_Prod/FeatureServer', [0], ['CIRCUIT', 'SC_SECTION', 'STORAGE_UPDATEDATE'], readRecoCharge, { for: ['storage'], join: true, charge: true }),
             L(ORU + 'ORU_EV_Storage_Prod/FeatureServer', [1], ['CIRCUIT', 'SD_SECTION'], readRecoDischarge, { for: ['storage'], join: true }),
             L(ORU + 'ORU_EVM_Feeders_Prod/FeatureServer', [0], ['CIRCUIT', 'EV_HEADROOM'], readRecoLoad, { for: ['load'], join: true })],
    viewerUrl: 'https://www.oru.com/en/business-partners/hosting-capacity', viewerLabel: "Orange & Rockland's hosting capacity maps",
    note: 'Section figures in MW; storage charge and discharge are published separately and the smaller is read. QUEUED_DER is the FEEDER\'s DG in queue beside a SECTION figure, so it is shown beside the figure, not subtracted from it. The storage and EV layers carry New York rows too, so only circuits on the New Jersey (REGION RECO) layer are kept.' },
  none('vineland', 'Vineland Municipal Electric Utility', ['19856'], ['NJ'], 'muni', 'https://utilities.vinelandcity.org/net-metering/',
    'Vineland publishes no hosting capacity and says areas of high renewable injection keep it from supporting new generation above 5 kW AC, if at all.'),
  none('nj-munis', 'New Jersey municipal utilities', ['2650', '11476', '17571', '14472', '16864', '12608', '10776', '14648'], ['NJ'], 'group', null,
    'No New Jersey municipal utility publishes hosting capacity; contact the borough\'s electric department. A neighbouring utility\'s figures do not apply.', { group: { states: ['NJ'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } }),
  /* a specific co-op, matched by its EIA id only: no `group`, so another
     co-op (Delaware Electric Cooperative inside New Jersey's rough box) is
     never named Sussex REC */
  none('sussex-rec', 'Sussex Rural Electric Cooperative', ['40299'], ['NJ'], 'coop', 'https://www.sussexrec.com/interconnection',
    'Sussex REC publishes no hosting capacity; a system over 100 kW may need an independent engineering assessment. It is supplied by JCP&L\'s 34.5 kV ties.'),

  /* ═══ PJM: DELAWARE, DC, MARYLAND, PENNSYLVANIA (2026-12-09,
     docs/HOSTING-PJM.md). Pepco and Delmarva are the same company's data as
     Atlantic City Electric (PHI, under Exelon): the same dated service, the
     same fields, read the same way (readAceGen: the smaller of
     Allowable_PV_kW and Transformer_Large_Gen_HC, pending generation taken
     off). The dated service is found again through PHI's own web map when it
     is renamed, and the June 2026 publication is the stale stand-in. ═══ */
  { key: 'pepco', display: 'Pepco', legal: 'Potomac Electric Power Co', eiaIds: ['15270'], holding: 'Exelon', states: ['DC', 'MD'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'public', termsNote: 'PHI publishes these layers publicly; values not guaranteed. Single lookups, attributed and linked.',
    test: [39.084, -77.153], bbox: [38.5, -77.6, 39.4, -76.6], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: true, storage: false }, units: 'kW (generation); MW (EV load)', queue: 'subtract',
    layers: [L(PHI + 'PHI_Hosting_Capacity10_2_2026/FeatureServer', [0, 1], ACE_GEN_FIELDS, readAceGen,
               { for: GEN, resolve: { webmap: '5a5650aece5f462f9266ac792e4380fb', match: '/PHI_Hosting_Capacity\\d{1,2}_\\d{1,2}_\\d{4}/FeatureServer' } }),
             ACE_LOAD],
    fallback: { label: 'the June 2026 publication', stale: true, layers: [L(PHI + 'PHI_Hosting_Capacity_Public/FeatureServer', [0, 1], ACE_GEN_FIELDS, readAceGen, { for: GEN }), ACE_LOAD] },
    viewerUrl: 'https://www.pepco.com/smart-energy/my-green-power-connection/developers-contractors/technical-consideration/hosting-capacity-map', viewerLabel: "Pepco's hosting capacity map",
    note: 'Read as Atlantic City Electric is: the smaller of Allowable_PV_kW and Transformer_Large_Gen_HC, pending generation subtracted. PHI\'s DER restriction service carries no Pepco feeder (Atlantic City and Delmarva only, 2026-12-09), so no restriction cap is applied and none is claimed: a restricted Pepco feeder would not show here. Downtown Washington is an underground secondary network that PHI maps separately (DC_UG_Secondary_Network) with no hosting figure; a site there is studied by Pepco.' },
  { key: 'delmarva', display: 'Delmarva Power', legal: 'Delmarva Power & Light Co', eiaIds: ['5027'], holding: 'Exelon', states: ['DE', 'MD'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'public', termsNote: 'PHI publishes these layers publicly; values not guaranteed. Single lookups, attributed and linked.',
    test: [39.7459, -75.5466], bbox: [37.9, -76.3, 39.85, -75.0], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: true, storage: false }, units: 'kW (generation); MW (EV load)', queue: 'subtract',
    layers: [L(PHI + 'PHI_Hosting_Capacity10_2_2026/FeatureServer', [2, 3], ACE_GEN_FIELDS, readAceGen,
               { for: GEN, resolve: { webmap: '5a5650aece5f462f9266ac792e4380fb', match: '/PHI_Hosting_Capacity\\d{1,2}_\\d{1,2}_\\d{4}/FeatureServer' } }),
             ACE_CAP, ACE_LOAD],
    fallback: { label: 'the June 2026 publication', stale: true, layers: [L(PHI + 'PHI_Hosting_Capacity_Public/FeatureServer', [2, 3], ACE_GEN_FIELDS, readAceGen, { for: GEN }), ACE_CAP_JUNE, ACE_LOAD] },
    viewerUrl: 'https://www.delmarva.com/smart-energy/my-green-power-connection/developers-contractors/technical-consideration/hosting-capacity-map', viewerLabel: "Delmarva Power's hosting capacity map",
    note: 'Read as Atlantic City Electric is: the smaller of Allowable_PV_kW and Transformer_Large_Gen_HC, pending generation subtracted, then PHI\'s DER restriction for the feeder caps what is left (a required join: no reading without it). The cities of Dover, Newark, Milford, Seaford, Lewes and the other Delaware municipal systems are their own utilities and are never answered with Delmarva\'s figures.' },
  /* Potomac Edison's Maryland side (FirstEnergy): a feeder grid, MW, refreshed
     weekly or so (newest "Feeder Last Update" 2026-11-23 on 2026-12-09). Its
     West Virginia side is the same company and the same EIA id, and its whole
     West Virginia territory (the eastern panhandle) sits inside Maryland's
     padded box, so this entry answers there by its id: FirstEnergy maps
     Maryland and Ohio only, the point finds no cell, and the note says so.
     `states` stays Maryland (the state whose map is read: the Site Finder's
     background pass reads a state only where its wired utilities are mapped);
     West Virginia's own row is `potomac-edison-wv`, below. */
  { key: 'potomac-edison', display: 'Potomac Edison', legal: 'The Potomac Edison Company', eiaIds: ['15263'], holding: 'FirstEnergy', states: ['MD'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'public', termsNote: 'FirstEnergy publishes the Maryland map publicly; values not guaranteed. Single lookups, attributed and linked.',
    test: [39.4143, -77.4105], bbox: [39.2, -79.5, 39.73, -76.85], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: false, storage: false }, units: 'MW', queue: 'subtract',
    layers: [L(FIRSTENERGY + 'Hosting_Capacity_MD_WFL1/FeatureServer', [1],
               ['FEEDER', 'FEEDER_VOLTAGE', 'LF_HOSTING_CAPACIT', 'RATED_CAP_GEN', 'IN_SERVICE_GEN', 'LF_HOST_CAP_CAUSE', 'INSERT_DATE'], readPeMd, { for: GEN })],
    viewerUrl: 'https://www.firstenergycorp.com/feconnect/maryland/MD-hosting-capacity-map.html', viewerLabel: "Potomac Edison's Maryland hosting capacity map",
    note: 'A grid of cells, each naming its feeder ("SUBSTATION # FEEDER"), the available distribution capacity for generation in MW and what limits it (thermal, voltage, 3V0 overvoltage, reverse power flow). FirstEnergy does not say whether the figure is net of the generation in its queue, so the queue is subtracted. Generation only: no load or storage figure is published. Hagerstown and Thurmont, inside the territory, are their own municipal utilities. West Virginia is not mapped: FirstEnergy\'s West Virginia interconnection page links no hosting capacity map (read 2026-12-09), so a West Virginia site gets no figure; ask Potomac Edison\'s interconnection team.' },
  /* BGE (wired 2026-12-10, on the owner's decision; see the readers). Until
     then it was held: its Terms of Use are a purpose limit with a bar on
     reproduction, and whether a siting lookup shown with attribution is
     "reproduction ... in any other medium" is a legal reading that is still
     owed. What is read is BGE's own range for the block, never one figure
     chosen out of it. */
  { key: 'bge', display: 'BGE', legal: 'Baltimore Gas & Electric Co', eiaIds: ['1167'], holding: 'Exelon', states: ['MD'], type: 'IOU',
    status: 'verified', verifiedAt: OWNER_WIRED_AT, terms: 'review',
    termsNote: 'BGE\'s map opens on Terms of Use (read 2026-12-09, on the map\'s own opening panel): "You will not reproduce or use in any other medium, distribute, or otherwise use the tool or its information for any purpose other than the identification of potential sites for the interconnection of Distributed Energy Resources (DER) to BGE\'s distribution circuits."' + OWNER_WIRED,
    test: [39.2904, -76.6122], bbox: [38.55, -77.16, 39.75, -76.02], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'kW (generation); MW (EV load)', queue: 'context',
    layers: [L(PHI + 'BGE_HOSTING_CAPACITY_AGOL/FeatureServer', [42], ['Map_Name', 'Count_', 'Min_Hosting_Capacity_Remaining_kW', 'Max_Hosting_Capacity_Remaining_kW'], readBgeGen, { for: GEN }),
             L(PHI + 'BGE_EV_Load_Capacity/FeatureServer', [1], ['MAP_NAME', 'Min_FEEDER_AVAIL_CAP_MW_MIN', 'Max_FEEDER_AVAIL_CAP_MW_MIN'], readBgeLoad, { for: LOAD }),
             L(PHI + 'BGE_Restricted_Feeders/FeatureServer', [0], ['Feeder', 'Substation', 'Rating'], readBgeRestricted, { for: GEN, join: true, attrsOnly: true, fold: foldLowestCap })],
    draw: bgeDraw,
    viewerUrl: 'https://www.bge.com/smart-energy/my-green-power-connection/developers-contractors/hosting-capacity-map', viewerLabel: "BGE's hosting capacity map",
    note: 'BGE publishes remaining PV hosting capacity in kW (updated 2026-10-15, quarterly) as grid blocks, each holding the lowest and highest figure of every line segment inside it, neighbouring feeders included, with no feeder named: the block\'s range is read, on BGE\'s finest grid (about 100 m), and judged at its low end. The load side is BGE\'s EV load capacity map (March 2025), the lowest and highest feeder in its block. A feeder on BGE\'s restricted-circuits map that passes the point caps the figure. An area marked "CONTACT BGE" needs a pre-application request. BGE also publishes a Targeted Energy Storage map (November 2026): where storage is suitable and its seasonal charging and discharging windows, with no kW.' },
  pjm(none('dec-de', 'Delaware Electric Cooperative', ['5070'], ['DE'], 'coop', 'https://www.delaware.coop/energy-savings-programs/solar-interconnections',
    'Delaware Electric Cooperative publishes a feeder map in three tiers (no new connections, non-export only, available) and no capacity figure. Read the tier on the co-op\'s map and ask its interconnection team.')),
  pjm(none('de-munis', 'Delaware municipal utilities', ['5335', '13519', '12478', '12540', '17457', '16852', '10935', '13424', '3732'], ['DE'], 'group', 'https://www.demecinc.net/contact/',
    'No Delaware municipal utility (Dover, Newark, Middletown, Milford, Smyrna, Seaford, Lewes, New Castle, Clayton) publishes hosting capacity; contact the city\'s electric department or DEMEC. Delmarva\'s figures never apply inside them.', { group: { states: ['DE'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } })),
  /* SMECO, third pass (2026-12-09): the map IS readable by point and was read
     live that day, through this door's own probe (Leonardtown, the test
     point: feeder LEONARDTOWN 5122, its section 10 m away at 3.5 MW, and
     LEONARDTOWN 5123 at 64 m, 1.1 MW; Hughesville, beside the substation:
     three feeders within 26 m, 9.8, 9.6 and 10 MW). The whole reading is here: the
     layer, the fields, the reader, the test point. It stays `candidate`,
     switched off, for one reason that is not the map's: a wired Maryland
     utility that is not on the Site Finder's background allowlist
     (listing-circuit.js BULK, the owner's decision per utility) takes all
     of Maryland out of the background pass. To switch it on: `status:
     'verified'` here, 'smeco' on that allowlist in the same change, and the
     note's last sentence goes. The door never asks a candidate.
     Not read: a newer map on the same account ("SMECO HOSTING CAPACITY MAP
     10-8-26", a feeder-level kW figure) that SMECO's own page does not link
     yet; a map a utility has not linked is not published. */
  { key: 'smeco', display: 'SMECO', legal: 'Southern Maryland Electric Cooperative', eiaIds: ['17637'], states: ['MD'], type: 'coop',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review',
    termsNote: 'SMECO\'s map carries a Disclaimer (read 2026-12-09) that states no bar on reproduction or on automated reads; it is "provided for general informational purposes only", and "the user agrees to indemnify and hold SMECO, its directors, officers, employees, and members harmless from any damage, liability or costs, including attorney\'s fees and costs of defense, arising from use of the SMECO information". The waiver and the indemnity need legal review. Single lookups, attributed and linked.',
    test: [38.2912, -76.6355], bbox: [38.0, -77.35, 38.85, -76.3], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: false, storage: false }, units: 'MW', queue: 'context',
    layers: [L(SMECO_HC, [1], ['SubId', 'FeederId', 'SectId', 'MaxCapacity'], readSmeco, { for: GEN })],
    viewerUrl: 'https://www.smeco.coop/services/solar-net-metering/', viewerLabel: "SMECO's solar hosting capacity map",
    note: 'SMECO publishes solar hosting capacity by line section in MW, with the section\'s substation and feeder: the map it published in October 2024, on its system as of June 2024 (10 MW is the highest value the map carries). Generation (solar) only, on the 15 kV system, with the solar already connected counted in; no queue, load or storage figure is published, and SMECO says the value is not the exact amount that can be injected at a point.' },
  { key: 'choptank', display: 'Choptank Electric Cooperative', eiaIds: ['3503'], states: ['MD'], type: 'coop', status: 'candidate', verifiedAt: PJM_VERIFIED_AT, terms: 'unknown',
    publishes: { gen: false, load: false, storage: false },
    viewerUrl: 'https://choptankelectric.coop/solar', viewerLabel: "Choptank Electric's solar page",
    note: 'Choptank publishes which substations are closed to new solar or limited to Level 1 (its November 2026 restriction map) and a large-project queue, but no capacity figure. Not wired; read the restriction map and ask the co-op.' },
  pjm(none('md-coops', 'Maryland electric cooperatives', [], ['MD'], 'group', null,
    'No other Maryland cooperative publishes hosting capacity; ask the co-op.', { group: { states: ['MD'], types: ['COOPERATIVE'] } })),
  pjm(none('md-munis', 'Maryland municipal utilities', ['7908', '5625', '18901', '1615', '20729'], ['MD'], 'group', 'https://www.hagerstownmd.org/1839/Solar-Installation-Information',
    'No Maryland municipal utility publishes hosting capacity. Hagerstown Light Department (linked) and Easton Utilities (eastonutilities.com/solar-and-net-metering) each have an interconnection page; Thurmont, Berlin and Williamsport are by contact.', { group: { states: ['MD'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } })),

  /* Pennsylvania: no utility publishes a generation hosting capacity map
     (2026-12-09; the DOE atlas lists none). PECO publishes a LOAD map. */
  /* PECO (wired 2026-12-10, on the owner's decision; see the readers). It is
     a LOAD map: a battery or solar site gets PECO's load figure, said as the
     load side, and no generation figure, because PECO publishes none. */
  { key: 'peco', display: 'PECO', legal: 'PECO Energy Co', eiaIds: ['14940'], holding: 'Exelon', states: ['PA'], type: 'IOU',
    status: 'verified', verifiedAt: OWNER_WIRED_AT, terms: 'review',
    termsNote: 'PECO\'s load capacity map opens on terms (read 2026-12-09; "By viewing the map below, you agree"): "You shall not reproduce, use in any other medium, distribute, or otherwise utilize the tool or its information for any purpose other than the identification of potential sites for additional load." Its DER viability map carries the same sentence, ending "analysis of interconnection viability".' + OWNER_WIRED,
    test: [39.9526, -75.1652], bbox: [39.7, -76.51, 40.5, -74.7], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: false, load: true, storage: false }, units: 'MVA', queue: 'context',
    layers: [L(PHI + 'PECO_Available_Distribution_Capacity_Map/FeatureServer', [1], ['GRID_NAME', 'NET_AVAILABLE_CAPACITY'], readPecoMinor, { for: ALL })],
    draw: pecoDraw,
    fallbackOn: ['empty'], fallback: { label: 'PECO\'s major quad', layers: [L(PHI + 'PECO_Available_Distribution_Capacity_Map/FeatureServer', [0], ['MAJOR', 'NET_AVAILABLE_CAPACITY'], readPecoMajor, { for: ALL })] },
    viewerUrl: 'https://www.peco.com/doing-business-with-us/large-customer-services', viewerLabel: "PECO's load capacity map (Large Customer Services)",
    note: 'PECO publishes estimated available distribution capacity for LOAD only, at 34 kV and below: an MVA figure for each quad of its grid (about 200 m by 130 m, inside a major quad of about 2 km by 1 km), with no feeder named, updated yearly (the data was last edited April 2025) and "intended solely for commercial customer use". The quad\'s figure is read as kW at unity power factor. No generation or storage figure is published: the figure says whether load can be added, which is a battery\'s charging side, and nothing about export. PECO\'s separate DER interconnection viability map scores feeders (Potentially Viable, Viable with Solution, Center City Network) with no kW; read it for a generating project and ask PECO\'s interconnection team.' },
  pjm(none('ppl', 'PPL Electric Utilities', ['14715'], ['PA'], 'IOU', 'https://www.pplelectric.com/utility/about-us/electric-rates-and-rules/customer-owned-generation/frequently-asked-questions',
    'PPL says it does not currently publish any hosting capacity maps or feeder-level figures. Ask through its customer-owned generation process.')),
  pjm(none('duquesne', 'Duquesne Light', ['5487'], ['PA'], 'IOU', 'https://www.duquesnelight.com/energy-money-savings/customer-owned-generation',
    'Duquesne Light publishes no hosting capacity; its customer-owned generation page lists the application levels and fees (Interconnection@duqlight.com).')),
  pjm(none('met-ed', 'Met-Ed', ['12390'], ['PA'], 'IOU', 'https://www.firstenergycorp.com/feconnect/pennsylvania.html',
    'Met-Ed (FirstEnergy Pennsylvania) publishes no hosting capacity map; FirstEnergy\'s Pennsylvania interconnection page has the application. (FirstEnergy publishes maps for New Jersey, Maryland and Ohio only; read again 2026-12-09.)', { holding: 'FirstEnergy' })),
  pjm(none('penelec', 'Penelec', ['14711'], ['PA'], 'IOU', 'https://www.firstenergycorp.com/feconnect/pennsylvania.html',
    'Penelec (FirstEnergy Pennsylvania) publishes no hosting capacity map; FirstEnergy\'s Pennsylvania interconnection page has the application.', { holding: 'FirstEnergy' })),
  pjm(none('penn-power', 'Penn Power', ['14716'], ['PA'], 'IOU', 'https://www.firstenergycorp.com/feconnect/pennsylvania.html',
    'Penn Power (FirstEnergy Pennsylvania) publishes no hosting capacity map; FirstEnergy\'s Pennsylvania interconnection page has the application.', { holding: 'FirstEnergy' })),
  pjm(none('west-penn', 'West Penn Power', ['20387'], ['PA'], 'IOU', 'https://www.firstenergycorp.com/feconnect/pennsylvania.html',
    'West Penn Power (FirstEnergy Pennsylvania) publishes no hosting capacity map; FirstEnergy\'s Pennsylvania interconnection page has the application.', { holding: 'FirstEnergy' })),
  pjm(none('ugi-pa', 'UGI Utilities (electric)', ['19390'], ['PA'], 'IOU', 'https://www.ugi.com/resources-for-customer-generation/',
    'UGI publishes no hosting capacity; customer generation forms come from dginterconnection@ugi.com.')),
  pjm(none('citizens-pa', "Citizens' Electric", ['3597'], ['PA'], 'IOU', 'https://citizenselectric.com/contact-us/',
    "Citizens' Electric (Lewisburg) publishes no hosting capacity and has no interconnection page; contact the utility.")),
  pjm(none('wellsborough-pa', 'Wellsborough Electric', ['20334'], ['PA'], 'IOU', 'https://wellsboroelectric.com/customer-service/contact-us/',
    'Wellsborough Electric publishes no hosting capacity and has no interconnection page; contact the utility.')),
  pjm(none('pa-coops', 'Pennsylvania electric cooperatives', ['40220', '40224', '40292', '40222', '40293', '40290', '40219', '40289', '40167', '40221', '40223', '40291', '13205'], ['PA'], 'group', 'https://www.prea.com/member-cooperatives',
    'No Pennsylvania cooperative publishes hosting capacity; find the co-op through PREA and ask it.', { group: { states: ['PA'], types: ['COOPERATIVE'] } })),
  pjm(none('pa-munis', 'Pennsylvania municipal utilities', ['3329', '10702', '5935', '15541', '5828', '14792', '12474', '1823', '10882', '7719', '16780', '18456', '14124', '10494', '21160', '12523', '16853', '15104', '7256', '8254', '20232', '1618', '20206', '17337', '5442', '3170', '13489', '12817', '5586', '16375', '20070', '7359', '8826', '18284', '10959'], ['PA'], 'group', null,
    'No Pennsylvania borough electric system publishes hosting capacity; contact the borough\'s electric department. A neighbouring utility\'s figures do not apply.', { group: { states: ['PA'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } })),

  /* ═══ PJM SECOND PASS: OHIO, VIRGINIA, WEST VIRGINIA, INDIANA, KENTUCKY,
     MICHIGAN, NORTH CAROLINA, TENNESSEE (2026-12-09, docs/HOSTING-PJM.md).
     Every verified layer below was found through the utility's own map and
     read at its test point that day. A utility with one EIA id in two states
     is ONE entry naming both (Indiana Michigan Power, Dominion, Appalachian
     Power, Kentucky Utilities): where its map covers
     only one of them, the other state's point finds nothing and the note
     says so. ═══ */

  /* ── Ohio (HB 15 maps): FirstEnergy's three companies, AEP Ohio, Duke
     Energy Ohio and AES Ohio all publish generation and load ── */
  { key: 'ohio-edison', display: 'Ohio Edison', legal: 'Ohio Edison Company', eiaIds: ['13998'], holding: 'FirstEnergy', states: ['OH'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: FE_OH_TERMS,
    test: [41.0814, -81.5190], bbox: [39.9, -84.0, 41.9, -80.5], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: true }, units: 'MW', queue: 'subtract',
    layers: FE_OH_LAYERS, viewerUrl: FE_OH_VIEWER, viewerLabel: "FirstEnergy's Ohio hosting capacity map", note: FE_OH_NOTE },
  { key: 'cei', display: 'The Illuminating Company', legal: 'The Cleveland Electric Illuminating Company', eiaIds: ['3755'], holding: 'FirstEnergy', states: ['OH'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: FE_OH_TERMS,
    test: [41.4048, -81.7229], bbox: [41.2, -82.0, 42.0, -80.5], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: true }, units: 'MW', queue: 'subtract',
    layers: FE_OH_LAYERS, viewerUrl: FE_OH_VIEWER, viewerLabel: "FirstEnergy's Ohio hosting capacity map", note: FE_OH_NOTE },
  { key: 'toledo-edison', display: 'Toledo Edison', legal: 'The Toledo Edison Company', eiaIds: ['18997'], holding: 'FirstEnergy', states: ['OH'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: FE_OH_TERMS,
    test: [41.6639, -83.5552], bbox: [41.0, -84.82, 41.75, -82.9], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: true }, units: 'MW', queue: 'subtract',
    layers: FE_OH_LAYERS, viewerUrl: FE_OH_VIEWER, viewerLabel: "FirstEnergy's Ohio hosting capacity map", note: FE_OH_NOTE },
  { key: 'aep-ohio', display: 'AEP Ohio', legal: 'Ohio Power Company', eiaIds: ['14006'], holding: 'AEP', states: ['OH'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: AEP_TERMS,
    test: [40.0192, -82.8793], bbox: [38.4, -84.8, 41.6, -80.6], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'kW', queue: 'context',
    layers: aepLayers('OH'), access: AEP_ACCESS,
    viewerUrl: 'https://www.aepohio.com/company/about/hosting-capacity', viewerLabel: "AEP Ohio's hosting capacity map",
    note: 'A grid of hexagons: "the maximum hosting capacity available within the selected grid", for generation and for load, in kW, with the circuit, its substation and what limits it. AEP evaluates DER from 150 kW to 7,500 kW, so 7,500 kW is the top of the analysis and is read as "7,500 kW or more". The queue is the whole circuit\'s DER in queue, shown beside the cell\'s figure and not subtracted.' },
  { key: 'duke-ohio', display: 'Duke Energy Ohio', legal: 'Duke Energy Ohio, Inc.', eiaIds: ['3542'], holding: 'Duke Energy', states: ['OH'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: DUKE_TERMS,
    test: [39.2280, -84.3880], bbox: [38.9, -84.85, 39.6, -83.9], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'MW', queue: 'context',
    layers: [L(DUKE + 'Ohio_Generation_Map_November_2026/FeatureServer', [0], ['circuit_ids_v', 'circuit_names_v', 'substation_names_v', 'circuit_voltage_class_v', 'min_generation_v', 'max_generation_v', 'gen_in_queue_v', 'substation_bank_generation_ca_v', 'create_dttm_v'], readDukeOhGen,
               { for: GEN, resolve: { webmap: 'df06d31c5bf949e78ac515a4ba80ede3', match: '/Ohio_Generation_Map_\\w+/FeatureServer' } }),
             L(DUKE + 'Ohio_Load_Map_November_2026/FeatureServer', [0], ['circuit_ids_v', 'circuit_names_v', 'substation_names_v', 'circuit_voltage_class_v', 'min_load_v', 'max_load_v', 'spot_load_v', 'create_dttm_v'], readDukeOhLoad, { for: LOAD })],
    viewerUrl: DUKE_VIEWER, viewerLabel: "Duke Energy's grid hosting capacity page",
    note: 'Duke Energy Ohio\'s map (three-phase) is a grid of cells an eighth of a square mile each, in MW, for generation and for load. A cell lists every circuit that crosses it and carries the lowest and highest capacity among them; Duke colours generation by the highest and load by the lowest, and says multiple circuits may overlap a cell. The range is read, judged at its low end. The queue (generation, or load, in queue) is shown beside the figure and not subtracted. Both services are renamed each quarter; the generation service is found again through Duke\'s own web map, the load service by the hosting scout.' },
  { key: 'aes-ohio', display: 'AES Ohio', legal: 'The Dayton Power and Light Company', eiaIds: ['4922'], holding: 'AES', states: ['OH'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: 'AES Ohio\'s map: "for preliminary screening purposes only", not a replacement for the new-load or interconnection processes; it states no rule on automated reads, and AES\'s website terms were not read. Single lookups, attributed and linked; needs legal review.',
    test: [39.7589, -84.1916], bbox: [39.2, -84.85, 40.6, -83.2], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'MW', queue: 'context',
    layers: [L(AES_OH, [0], AES_OH_FIELDS, readAesOh('gen'), { for: GEN }), L(AES_OH, [1], AES_OH_FIELDS, readAesOh('load'), { for: LOAD })],
    viewerUrl: 'https://www.aes-ohio.com/hosting-capacity-map', viewerLabel: "AES Ohio's hosting capacity map",
    note: 'A grid of hexagons with the hosting capacity in MW for generation and for load, the circuit, its substation and the limiting constraint (thermal and voltage only). One- and two-phase lines and dedicated networks are not mapped; updated quarterly. AES prints the circuit\'s queue fields in two different units, so no queue is read: treat the figure as before the queue.' },
  coopsOf('OH', 'Ohio'), munisOf('OH', 'Ohio'),

  /* ── Virginia and North Carolina: Dominion publishes bands, not figures ──
     Third pass (2026-12-09). A point CAN be asked: the primary layer answers
     an attributes-only query in about 2 KB (its lines are multipart and
     state-wide, so the same query with geometry returns megabytes, and
     without geometry the distance to the line is not known). The reading
     would be the band's own words ("Up to 8 MW": 0 to 8 MW, judged at 0,
     never the 8), with no feeder. It is not wired because the tool's own
     legal disclaimer limits it to authorized users and prohibits
     disclosing, copying, publishing or distributing its results. North
     Carolina is on the same layer. */
  /* Wired 2026-12-10, on the owner's decision (see the readers): the range
     at the point, asked for without geometry. */
  { key: 'dominion', display: 'Dominion Energy', legal: 'Virginia Electric and Power Company', eiaIds: ['19876'], holding: 'Dominion Energy', states: ['VA', 'NC'], type: 'IOU',
    status: 'verified', verifiedAt: OWNER_WIRED_AT, terms: 'review',
    termsNote: 'Dominion\'s hosting capacity tool opens on a legal disclaimer (read 2026-12-09) that its page says "applies to all usage of the tool": the tool is provided "TO AUTHORIZED USERS ONLY", and "Any disclosure, copying, publication or distribution of the contents or results of the use of this Tool is prohibited and may be unlawful." It also carries an indemnity. Dominion\'s FAQ offers the layers as a REST service for GIS use, under that same disclaimer.' + OWNER_WIRED + ' Of the three utilities wired that day, Dominion\'s wording is the widest: it bars distributing results, not only reselling them.',
    test: [37.6660, -77.5064], bbox: [35.55, -80.3, 39.3, -75.45], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: null,
    publishes: { gen: true, load: false, storage: false }, units: 'MW (ranges)', queue: 'context',
    layers: [L(DOMINION_HC, [6], ['LIMIT_VAL', 'Line_Voltage'], readDominion, { for: GEN, attrsOnly: true, fold: foldDominion })],
    viewerUrl: 'https://www.dominionenergy.com/projects-and-facilities/electric-projects/energy-grid-transformation/hosting-capacity-tool', viewerLabel: "Dominion Energy's hosting capacity tool",
    note: 'Dominion publishes solar hosting capacity for Virginia and North Carolina as RANGES on its three-phase lines ("Up to 1, 4, 8, 16, 20 or 24 MW"; data of 2026-08-11), with no feeder named, and says the map "does not consider interconnection projects … not yet connected". A range is never read as its top: "Up to 8 MW" is the range above "Up to 4 MW", and its low end is the figure. A line with no capacity left is not drawn, and lines under 11 kV, one- and two-phase lines and network feeders are left out, so no line at a point is not a zero. Generation only: Dominion\'s EV capacity map carries a MW figure by line, but Dominion says it is for EV charging requests only (it "should not be used to evaluate, site, or submit requests for other types of loads"), so it is not read as a site\'s load capacity.' },
  pjm(none('appalachian', 'Appalachian Power', ['733'], ['VA', 'WV'], 'IOU', 'https://www.appalachianpower.com/clean-energy/renewable/',
    'Appalachian Power (AEP) publishes no hosting capacity map for Virginia or West Virginia: AEP\'s grid covers Ohio and Michigan only, and Appalachian Power\'s hosting-capacity address does not exist (read 2026-12-09). Ask AEP\'s interconnection team for the site.', { holding: 'AEP', station: 'aep-tx' })),
  coopsOf('VA', 'Virginia'), munisOf('VA', 'Virginia'),

  /* ── West Virginia: nothing is published ── */
  pjm(none('mon-power', 'Mon Power', ['12796'], ['WV'], 'IOU', 'https://www.firstenergycorp.com/feconnect/westvirginia.html',
    'Mon Power (FirstEnergy) publishes no hosting capacity map: FirstEnergy\'s West Virginia interconnection page links none (read 2026-12-09; its maps are New Jersey, Maryland and Ohio). Ask its interconnection team for the site.', { holding: 'FirstEnergy' })),
  /* West Virginia's row for Potomac Edison. It carries no EIA id: the id is
     the Maryland entry's, which is the one a point is answered by. */
  pjm(none('potomac-edison-wv', 'Potomac Edison (West Virginia)', [], ['WV'], 'IOU', 'https://www.firstenergycorp.com/feconnect/westvirginia.html',
    'Potomac Edison (FirstEnergy) publishes a hosting capacity map for Maryland only: FirstEnergy\'s West Virginia interconnection page links none (read 2026-12-09), so a West Virginia site gets no figure. Ask its interconnection team for the site.', { holding: 'FirstEnergy' })),
  pjm(none('wheeling-power', 'Wheeling Power', ['20521'], ['WV'], 'IOU', null,
    'Wheeling Power (AEP) publishes no hosting capacity map for West Virginia; AEP\'s grid covers Ohio and Michigan only (read 2026-12-09). Ask AEP\'s interconnection team for the site.', { holding: 'AEP', station: 'aep-tx' })),
  coopsOf('WV', 'West Virginia'), munisOf('WV', 'West Virginia'),

  /* ── Indiana and Michigan ── */
  { key: 'im', display: 'Indiana Michigan Power', legal: 'Indiana Michigan Power Company', eiaIds: ['9324'], holding: 'AEP', station: 'aep-tx', states: ['IN', 'MI'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: AEP_TERMS,
    test: [42.1167, -86.4542], bbox: [41.7, -86.9, 42.4, -85.3], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'kW', queue: 'context',
    layers: aepLayers('MI'), access: AEP_ACCESS,
    /* the states its map covers: outside them it is not asked (six empty
       queries a point, on every Indiana listing) and the answer says why */
    mapped: ['MI'],
    unmappedNote: 'Indiana Michigan Power publishes hosting capacity for Michigan only ("Only Michigan is mapped at this time", read 2026-12-09), so there is no published figure for an Indiana site. Ask I&M\'s DG coordinator.',
    viewerUrl: 'https://www.indianamichiganpower.com/company/about/hosting-capacity', viewerLabel: "Indiana Michigan Power's hosting capacity map",
    note: 'MICHIGAN ONLY: I&M says "Only Michigan is mapped at this time", so an Indiana site finds no cell and gets no figure; ask I&M\'s DG coordinator. In Michigan it is AEP\'s grid of hexagons: the maximum hosting capacity within the cell for generation and for load, in kW, with the circuit and what limits it. AEP evaluates DER from 150 kW to 7,500 kW, so 7,500 kW is read as "7,500 kW or more". The queue is the whole circuit\'s DER in queue, shown beside the figure and not subtracted.' },
  pjm(none('aes-indiana', 'AES Indiana', ['9273'], ['IN'], 'IOU', 'https://www.aesindiana.com/interconnections',
    'AES Indiana publishes no hosting capacity map; its interconnections page gives the Level 1 and Level 2 applications and its distribution interconnection standard (read 2026-12-09). Ask through its interconnection portal.', { holding: 'AES' })),
  pjm(none('duke-indiana', 'Duke Energy Indiana', ['15470'], ['IN'], 'IOU', 'https://www.duke-energy.com/business/products/renewables/generate-your-own',
    'Duke Energy publishes hosting capacity maps for Ohio and the Carolinas only; none for Indiana was found on Duke\'s map account or its site (read 2026-12-09). Ask Duke Energy Indiana\'s interconnection team.', { holding: 'Duke Energy' })),
  pjm(none('nipsco', 'NIPSCO', ['13756'], ['IN'], 'IOU', 'https://www.nipsco.com/services/renewable-energy-programs',
    'NIPSCO publishes no hosting capacity map; its renewable energy page gives the interconnection process and a contact (read 2026-12-09).', { holding: 'NiSource' })),
  pjm(none('centerpoint-in', 'CenterPoint Energy Indiana', ['17633'], ['IN'], 'IOU', null,
    'CenterPoint Energy Indiana (Southern Indiana Gas & Electric) was not found publishing a hosting capacity map (DOE atlas and ArcGIS Online, 2026-12-09); its own interconnection page was not reached in this pass. Ask the utility.', { holding: 'CenterPoint Energy' })),
  coopsOf('IN', 'Indiana'), munisOf('IN', 'Indiana'),
  { key: 'consumers', display: 'Consumers Energy', legal: 'Consumers Energy Company', eiaIds: ['4254'], holding: 'CMS Energy', states: ['MI'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: 'Consumers links the map from its generator interconnection page; the map states no terms, and Consumers\' website terms were not read in this pass. Single lookups, attributed and linked; needs legal review.',
    test: [42.9634, -85.6681], bbox: [41.7, -87.0, 45.9, -82.4], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: false, storage: false }, units: 'MW', queue: 'context',
    layers: [L('https://services.arcgis.com/T2graiaSQnlmwwmp/arcgis/rest/services/Hosting_Capacity_Available_Res_9/FeatureServer', [0],
               ['min_constraint_value_for_gen', 'min_constraint_for_gen', 'max_constraint_value_for_gen', 'data', 'last_edited_date'], readConsumersGen, { for: GEN })],
    viewerUrl: 'https://cms.maps.arcgis.com/apps/instant/lookup/index.html?appid=b90ff63b338043b7bcae43dd685a419d', viewerLabel: "Consumers Energy's hosting capacity map",
    note: 'A grid of small hexagons, generation only. Each cell carries a lower and an upper hosting capacity value for generation (Consumers prints them in kW) with the constraint behind each, over every feeder in the cell; the range is read, judged at its low end. One feeder in the cell is named with its substation; more than one is said. No queue is read and no load or storage figure is published.' },
  { key: 'dte', display: 'DTE Energy', legal: 'DTE Electric Company', eiaIds: ['5109'], holding: 'DTE Energy', states: ['MI'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: 'DTE\'s maps open on a notice: "general informational purposes only", not a promise of capacity and not a substitute for the interconnection process; no rule on automated reads is stated, and DTE\'s website terms were not read. Single lookups, attributed and linked; needs legal review.',
    test: [42.3684, -83.3527], bbox: [41.7, -84.2, 44.1, -82.4], kind: 'arcgis', grain: 'line-section', geometry: 'polygon', radii: [40, 100, 250], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'kW', queue: 'context',
    layers: [L(DTE + 'HCA_June_2023/FeatureServer', [0], ['Circuit__1', 'Voltage__k', 'DER_In_P_1', 'Hosting__1', 'Date_of_La'], readDteGen, { for: GEN }),
             L(DTE + 'EV_Hosting_Capacity/FeatureServer', [0], ['Circuit_De', 'Voltage', 'EV_Hosting', 'Category_D', 'Last_Updat'], readDteLoad, { for: LOAD })],
    viewerUrl: 'https://dte.maps.arcgis.com/apps/webappviewer/index.html?id=64e9f4e0f82c42e7b7ed847273ec2764', viewerLabel: "DTE Electric's hosting capacity map",
    note: 'Areas drawn around DTE\'s overhead three-phase sections (4.8, 8.3 and 13.2 kV), each with its circuit, the hosting capacity in kW and the DER in progress. DTE maps "only interconnections less than 1 MW", so 1,000 kW is read as "1,000 kW or more". The load side is DTE\'s EV hosting capacity map (kW, with its charging category); "Constrained" there means DTE asks for a Method of Service evaluation. Underground sections and areas not analysed are not drawn. DTE does not say whether DER in progress is already in the figure; it is shown beside it and not subtracted.' },
  coopsOf('MI', 'Michigan'), munisOf('MI', 'Michigan'),

  /* ── Kentucky: nothing at distribution level ── */
  pjm(none('lge', 'LG&E', ['11249'], ['KY'], 'IOU', 'https://experience.arcgis.com/experience/4a449d40e54c43168d8e7880b6ed52f9',
    'LG&E and KU publish a load hosting heat map of TRANSMISSION buses (the highest additional load in MW at a bus, for large-load siting, data of 2026-04-30) and nothing for distribution circuits; it does not describe a site\'s circuit and is never read as one. Ask LG&E\'s interconnection team for the site.', { holding: 'PPL', viewerLabel: "LG&E and KU's transmission load hosting heat map" })),
  pjm(none('ku', 'Kentucky Utilities', ['10171'], ['KY', 'VA'], 'IOU', 'https://experience.arcgis.com/experience/4a449d40e54c43168d8e7880b6ed52f9',
    'LG&E and KU publish a load hosting heat map of TRANSMISSION buses (the highest additional load in MW at a bus, for large-load siting, data of 2026-04-30) and nothing for distribution circuits, in Kentucky or in KU\'s Virginia territory (Old Dominion Power); it does not describe a site\'s circuit and is never read as one. Ask KU\'s interconnection team for the site.', { holding: 'PPL', viewerLabel: "LG&E and KU's transmission load hosting heat map" })),
  pjm(none('duke-kentucky', 'Duke Energy Kentucky', ['19446'], ['KY'], 'IOU', 'https://www.duke-energy.com/business/products/renewables/generate-your-own',
    'Duke Energy publishes hosting capacity maps for Ohio and the Carolinas only; its Ohio grid stops at the river (Florence, Kentucky finds no cell, 2026-12-09). Ask Duke Energy Kentucky\'s interconnection team.', { holding: 'Duke Energy' })),
  pjm(none('kentucky-power', 'Kentucky Power', ['22053'], ['KY'], 'IOU', 'https://www.kentuckypower.com/clean-energy/renewable/',
    'Kentucky Power (AEP) publishes no hosting capacity map: AEP\'s grid covers Ohio and Michigan only, and Kentucky Power\'s hosting-capacity address does not exist (read 2026-12-09). Ask AEP\'s interconnection team for the site.', { holding: 'AEP', station: 'aep-tx' })),
  coopsOf('KY', 'Kentucky'), munisOf('KY', 'Kentucky'),

  /* ── North Carolina: Duke publishes generation for both companies ── */
  { key: 'duke-carolinas', display: 'Duke Energy Carolinas', legal: 'Duke Energy Carolinas, LLC', eiaIds: ['5416'], holding: 'Duke Energy', states: ['NC'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: DUKE_TERMS,
    test: [35.1168, -80.7237], bbox: [34.9, -84.4, 36.6, -78.5], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: false, storage: false }, units: 'kW', queue: 'context',
    layers: dukeCarolinasLayers(), viewerUrl: DUKE_VIEWER, viewerLabel: "Duke Energy's grid hosting capacity page", note: DUKE_CAR_NOTE },
  { key: 'duke-progress', display: 'Duke Energy Progress', legal: 'Duke Energy Progress, LLC', eiaIds: ['3046'], holding: 'Duke Energy', states: ['NC'], type: 'IOU',
    status: 'verified', verifiedAt: PJM_VERIFIED_AT, terms: 'review', termsNote: DUKE_TERMS,
    test: [35.7915, -78.7811], bbox: [33.8, -83.5, 36.6, -76.5], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: false, storage: false }, units: 'kW', queue: 'context',
    layers: dukeCarolinasLayers(), viewerUrl: DUKE_VIEWER, viewerLabel: "Duke Energy's grid hosting capacity page", note: DUKE_CAR_NOTE },
  coopsOf('NC', 'North Carolina'), munisOf('NC', 'North Carolina'),

  /* ── Tennessee: TVA's local power companies; nothing found ── */
  pjm(none('tn-lpcs', 'TVA local power companies', [], ['TN'], 'group', null,
    'Tennessee is served by TVA\'s local power companies (municipal systems and cooperatives such as Nashville Electric Service, MLGW and Knoxville Utilities Board). The DOE atlas lists no Tennessee hosting capacity map and none was found on ArcGIS Online (2026-12-09); TVA\'s own renewables page could not be read in this check, and the local power companies were not checked one by one. Ask the local power company that serves the site.',
    { group: { states: ['TN'], types: ['MUNICIPAL', 'COOPERATIVE', 'FEDERAL', 'POLITICAL SUBDIVISION', 'STATE', 'MUNICIPAL MKTG AUTHORITY'] } })),
  pjm(none('kingsport-power', 'Kingsport Power', ['10331'], ['TN'], 'IOU', null,
    'Kingsport Power (AEP, as Appalachian Power) publishes no hosting capacity map; AEP\'s grid covers Ohio and Michigan only (read 2026-12-09). Ask AEP\'s interconnection team for the site.', { holding: 'AEP', station: 'aep-tx' })),

  /* ═══ ARIZONA: nothing is published anywhere in the state (checked
     utility by utility on 2026-10-20; docs/HOSTING-ARIZONA.md). The ACC's
     interconnection rules (A.A.C. R14-2-2601 ff., in force 2020-02-25)
     give the regulated utilities a screen instead of a map: Screen A
     (R14-2-2615) caps a circuit at 15% of its annual peak or its "circuit
     hosting capacity limit", whichever is greater, and a Pre-Application
     Report (R14-2-2616) returns, within 21 calendar days and from data the
     utility already has, the total, allocated, queued and available
     capacity in MW of the substation bus or bank and the circuit likely to
     serve the site. SRP, the cities, the districts and the tribal utilities
     are not under those rules. ═══ */
  none('aps', 'Arizona Public Service', ['803'], ['AZ'], 'IOU', 'https://www.aps.com/dg',
    'APS publishes no hosting capacity map or data; its engineers compute a circuit\'s hosting capacity inside their own review (Screen A). Ask APS for a Pre-Application Report under A.A.C. R14-2-2616 (its form goes to renewables@aps.com): the circuit and the substation bus or bank capacity, total, allocated, queued and available, in MW, within 21 calendar days.',
    { legal: 'Arizona Public Service Company', holding: 'Pinnacle West', verifiedAt: AZ_VERIFIED_AT,
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (renewables@aps.com): the circuit and substation capacity in MW within 21 days',
      check: { url: 'https://apsc.maps.arcgis.com/apps/View/index.html?appid=edc55ca7fa254b528433ef1fe66d72af', label: 'APS\'s Service Areas Viewer' },
      terms: 'display-only', termsNote: 'APS\'s CC&N service-territory layer is licensed for use inside ArcGIS Online only, so OMEGA never queries it; a person is sent to APS\'s own Service Areas Viewer to confirm the point. Its public DG_Locations layer carries meters and addresses and is never a source.' }),
  none('srp', 'Salt River Project', ['16572'], ['AZ'], 'public', 'https://www.srpnet.com/doing-business/builders-developers-contractors/info-commercial-solar-contractors',
    'SRP publishes no distribution hosting capacity. Its Distributed Generation Interconnection Handbook (revised 2026-04-08) screens each application against the minimum hosting capacity of the most limited section of the circuit (Screen A), computed by SRP; there is no pre-application report, and the route is SRP\'s PowerClerk application or an SRP solar representative, (602) 236-4663. The Hosting Capacity Study SRP posts on its OASIS is for transmission-level generation, not a site\'s circuit. SRP is not under the ACC\'s rules.',
    { legal: 'Salt River Project Agricultural Improvement and Power District', verifiedAt: AZ_VERIFIED_AT,
      viewerLabel: 'SRP\'s page for commercial solar installers',
      route: 'SRP\'s own review (Screen A of its DG Interconnection Handbook), through its PowerClerk application',
      check: { url: 'https://www.srpnet.com/about/service-area-territory', label: 'SRP\'s service-area lookup' },
      terms: 'no-use', termsNote: 'SRP\'s boundary layer may be used only by SRP\'s own web app (its licence: "Data may not be distributed outside SRP"), so OMEGA never queries it; a person is sent to SRP\'s own address lookup.' }),
  none('tep', 'Tucson Electric Power', ['24211'], ['AZ'], 'IOU', 'https://www.tep.com/dgir-requirements/',
    'TEP publishes no hosting capacity: it sets a circuit\'s hosting capacity on the circuit\'s minimum daytime load over the last twelve months, measured at the substation, and the DG saturation maps its FAQ mentions are not linked from its interconnection pages. Ask TEP for a Pre-Application Report under A.A.C. R14-2-2616 (renewables@tep.com): the circuit\'s capacity in MW within 21 days.',
    { legal: 'Tucson Electric Power Company', holding: 'UNS Energy (Fortis)', verifiedAt: AZ_VERIFIED_AT,
      viewerLabel: 'TEP\'s interconnection requirements',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (renewables@tep.com): the circuit\'s capacity in MW within 21 days',
      check: { url: 'https://www.tep.com/service-territory/', label: 'TEP\'s service territory map' } }),
  /* The point's utility comes from the city's OWN map (utility-territory.js
     SERVICE_AREAS): about 5.4 sq mi around and including downtown; SRP
     serves the rest of the city. */
  none('mesa', 'City of Mesa', ['12351'], ['AZ'], 'muni', 'https://www.mesaaz.gov/Utilities/Energy/Electric/Solar-Program',
    'City of Mesa publishes no hosting capacity. Its electric utility serves about 5.4 square miles around and including downtown (the city\'s own service-area map); Salt River Project serves the rest of the city. A system connects by application to Mesa Electric Utility, accepted before it is installed, then an interconnection agreement and a permission-to-operate letter; a commercial system over 50 kW goes through the city\'s Large Commercial Solar Program. Ask Mesa Energy Resources, 480-644-3683, about the circuit.',
    { legal: 'City of Mesa Electric Utility (Energy Resources)', verifiedAt: AZ_VERIFIED_AT,
      viewerLabel: 'the City of Mesa\'s solar interconnection page',
      route: 'an interconnection application to Mesa Electric Utility (Energy Resources, 480-644-3683)',
      check: { url: 'https://gis.mesaaz.gov/energy/serviceareas/Electric_Service_Area.pdf', label: 'the City of Mesa\'s electric service area map' },
      terms: 'review', termsNote: 'The electric service area is a public layer of the city\'s own Explore Mesa map service. The city\'s open-data terms allow reuse with credit to the city, but its website policy is non-commercial, and neither names this service. OMEGA asks it about one point at a time, never copies it, names the city as the source and links the city\'s own map; get counsel\'s sign-off before relying on it commercially.' }),
  none('unse', 'UNS Electric', ['19728'], ['AZ'], 'IOU', 'https://www.uesaz.com/dgir-requirements/',
    'UNS Electric publishes no hosting capacity: it sets a circuit\'s hosting capacity on minimum daytime load, and a supplemental review under R14-2-2620 costs $500 and takes up to 21 days. Ask for a Pre-Application Report under A.A.C. R14-2-2616 (renewables@uesaz.com).',
    { legal: 'UNS Electric, Inc.', holding: 'UNS Energy (Fortis)', verifiedAt: AZ_VERIFIED_AT,
      viewerLabel: 'UNS Electric\'s interconnection requirements',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (renewables@uesaz.com)' }),
  /* The co-ops are all on the ACC's list of regulated electric utilities
     (2024-07-01), so its Pre-Application Report is theirs to answer whatever
     their own manual says; none publishes a capacity figure. */
  none('trico', 'Trico Electric Cooperative', ['19189'], ['AZ'], 'coop', 'https://trico.coop/sustainable-programs/solar/',
    'Trico Electric Cooperative publishes no hosting capacity: its Interconnection Manual (approved 2021) screens a circuit at 15% of its annual peak or the circuit hosting capacity limit, and publishes no limit. As an ACC-regulated co-op it answers a Pre-Application Report under A.A.C. R14-2-2616; its manual also offers a pre-application meeting. Apply through Trico\'s PowerClerk (sunwatts@trico.coop, 520-744-2944).',
    { legal: 'Trico Electric Cooperative, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Trico\'s solar interconnection page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (sunwatts@trico.coop, 520-744-2944)' }),
  none('ssvec', 'Sulphur Springs Valley Electric Cooperative', ['18280'], ['AZ'], 'coop', 'https://ssvec.org/sites/renewable/',
    'SSVEC publishes no hosting capacity. Its 2026 Interconnection Requirements (ACC docket E-01575A-24-0246) offer a Pre-Application Report under A.A.C. R14-2-2616 for a $125 data review fee, asked for on its DG interconnection application; the circuit hosting capacity limit in Screen A is SSVEC\'s own and is not published. SunWatts program, (520) 458-4691.',
    { legal: 'Sulphur Springs Valley Electric Cooperative, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'SSVEC\'s renewable interconnection page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 ($125, asked for on its DG interconnection application)' }),
  none('navopache', 'Navopache Electric Cooperative', ['13318'], ['AZ'], 'coop', 'https://navopache.org/dg-interconnection-information-3/',
    'Navopache Electric Cooperative publishes no hosting capacity: its DG Interconnection Manual (2022) carries Screen A with no published limit and offers a pre-application meeting. As an ACC-regulated co-op it answers a Pre-Application Report under A.A.C. R14-2-2616. Energy Services, 928-368-5118.',
    { legal: 'Navopache Electric Cooperative, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Navopache\'s DG interconnection page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (Energy Services, 928-368-5118)' }),
  none('mohave', 'Mohave Electric Cooperative', ['21538'], ['AZ'], 'coop', 'https://www.mohaveelectric.com/energy-solutions/renewable-energy/sunwatts-renewable-energy-program/',
    'Mohave Electric Cooperative publishes no hosting capacity (no map, no layer and no capacity page). As an ACC-regulated co-op it answers a Pre-Application Report under A.A.C. R14-2-2616; its SunWatts program page is the way in.',
    { legal: 'Mohave Electric Cooperative, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Mohave Electric\'s SunWatts page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (through its SunWatts program)' }),
  none('graham-county', 'Graham County Electric Cooperative', ['7456'], ['AZ'], 'coop', 'https://gce.coop/energy-efficiency/solar-renewable-energy/',
    'Graham County Electric Cooperative publishes no hosting capacity (no map, no layer and no capacity page). As an ACC-regulated co-op it answers a Pre-Application Report under A.A.C. R14-2-2616; its solar page is the way in.',
    { legal: 'Graham County Electric Cooperative, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Graham County Electric\'s solar page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (through its solar program)' }),
  none('duncan-valley', 'Duncan Valley Electric Cooperative', ['5438'], ['AZ'], 'coop', 'https://dvec.org/renewable-energy-0',
    'Duncan Valley Electric Cooperative publishes no hosting capacity; its Interconnection Manual (filed with the ACC in 2021) commits to the timelines of A.A.C. R14-2-2616 to 2623, so a Pre-Application Report is the route. 928-359-2503.',
    { legal: 'Duncan Valley Electric Cooperative, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Duncan Valley Electric\'s renewable energy page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (928-359-2503)' }),
  none('columbus-az', 'Columbus Electric Cooperative', ['4071'], ['AZ'], 'coop', 'https://columbusco-op.org/net-meteringinterconnections',
    'Columbus Electric Cooperative (New Mexico, serving southeast Arizona) publishes no hosting capacity; the interconnection queue it posts each month lists the substation and feeder of each application, not capacity. In Arizona it is ACC-regulated, so a Pre-Application Report under A.A.C. R14-2-2616 is the route.',
    { legal: 'Columbus Electric Cooperative, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Columbus Electric\'s net metering and interconnection page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (through its interconnection page)' }),
  none('garkane-az', 'Garkane Energy', ['6957'], ['AZ'], 'coop', 'https://garkaneenergy.com/interconnection-application',
    'Garkane Energy publishes no hosting capacity. Its public map shows its lines, transformers and service area with no capacity on them (DOE\'s atlas lists it as an asset map), and the copy on its own website now asks for a sign-in. In Arizona the ACC governs its interconnection (its own manual says so), so a Pre-Application Report under A.A.C. R14-2-2616 is the route.',
    { legal: 'Garkane Energy Cooperative, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Garkane\'s interconnection application',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (Garkane\'s interconnection application)',
      check: { url: 'https://garkane.maps.arcgis.com/apps/View/index.html?appid=60f986f187b24dfe96cb6593b2e8d3af', label: 'Garkane\'s service area map' } }),
  none('dixie-az', 'Dixie Power (Dixie Escalante REA)', ['40165'], ['AZ'], 'coop', 'https://www.dixiepower.com/services/new-construction-2/',
    'Dixie Power publishes no hosting capacity and posts no interconnection manual or DG page. In Arizona it is ACC-regulated, so a Pre-Application Report under A.A.C. R14-2-2616 is the route; ask Dixie Power, 866-673-3297.',
    { legal: 'Dixie Escalante Rural Electric Association, Inc.', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Dixie Power\'s new construction page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (866-673-3297)' }),
  /* tribal utilities: not under the ACC (its own electric page says so) */
  none('ntua', 'Navajo Tribal Utility Authority', ['13314'], ['AZ'], 'tribal', 'https://www.ntua.com/assets/ntua-distributed-generation-interconnection-policy.pdf',
    'NTUA publishes no hosting capacity. Its DG Interconnection Policy (2023) covers systems under 700 kW (larger ones case by case) and studies each one itself before interconnection, without a fee for a pre-certified unit that exports no more than 15% of a radial feeder\'s load and adds no more than 25% of its short-circuit current. NTUA is not under the ACC\'s rules.',
    { legal: 'Navajo Tribal Utility Authority', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'NTUA\'s DG Interconnection Policy',
      route: 'a pre-interconnection study by NTUA under its DG Interconnection Policy' }),
  none('gricua', 'Gila River Indian Community Utility Authority', ['65261'], ['AZ'], 'tribal', 'https://gricua.net/new-service-requirements/solar/',
    'GRICUA publishes no hosting capacity; it posts its solar applications and checklists, under and over 50 kW. It is not under the ACC\'s rules; 520-796-0600.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'GRICUA\'s solar requirements', route: 'GRICUA\'s solar application (520-796-0600)' }),
  none('toua', 'Tohono O\'odham Utility Authority', ['14543'], ['AZ'], 'tribal', 'https://toua.net/electric/',
    'TOUA publishes no hosting capacity; its Schedule DG covers systems under 700 kW AC and cites a DG procedures manual that is not posted. It is not under the ACC\'s rules; (520) 383-2236.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'TOUA\'s electric page', route: 'TOUA\'s own review under its Schedule DG ((520) 383-2236)' }),
  none('aha-macav', 'Aha Macav Power Service', ['58123'], ['AZ', 'CA'], 'tribal', 'https://ahamacav.com/commercial-service/',
    'Aha Macav Power Service (Fort Mojave) publishes no hosting capacity; its staff and engineers plan a commercial project with the customer. It is not under the ACC\'s rules; (928) 768-2200.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Aha Macav\'s commercial service page', route: 'Aha Macav\'s commercial service team ((928) 768-2200)' }),
  /* public power, districts, BIA systems and two small companies. Morenci
     and Ajo are on the ACC's list; the rest are not under its rules. Every
     one of these was already a known candidate (the public group below), so
     naming it changes no territory answer; the region-sized stand-ins that
     are not known stay weak as water districts. */
  none('ed3', 'Electrical District No. 3 (Pinal County)', ['30518'], ['AZ'], 'district', 'https://www.ed3online.org/accounts-programs/distributed-generation-resources-including-solar',
    'ED3 publishes no hosting capacity. A system up to 2 MW goes through its Small Generator Interconnection Policy (Fast-Track or Study), 2 to 20 MW through its Study Process, and some need a System Engineering Analysis of ED3\'s ability to take more generation, at the customer\'s cost. ED3 is not under the ACC\'s rules; dg@ed-3.org.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'ED3\'s distributed generation page',
      route: 'ED3\'s own review under its Small Generator Interconnection Policy (dg@ed-3.org)' }),
  none('ed2', 'Electrical District No. 2 (Pinal County)', ['15048'], ['AZ'], 'district', 'https://ed2.com/resources/solar/',
    'ED2 publishes no hosting capacity and offers no net metering; a solar application goes to solarapps@ed2.com for its review. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'ED2\'s solar page', route: 'ED2\'s own review (solarapps@ed2.com)' }),
  none('ed4', 'Electrical District No. 4 (Pinal County)', ['15049'], ['AZ'], 'district', 'https://ed4.biz/connect-service/',
    'ED4 publishes no hosting capacity; its Solar Application Package is on its service page (info@ed4.com, (520) 466-7336). It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'ED4\'s service page', route: 'ED4\'s Solar Application Package (info@ed4.com)' }),
  none('hohokam', 'Hohokam Irrigation and Drainage District', ['8700'], ['AZ'], 'district', 'https://hohokamthepowerofchoice.com/solar-qa/',
    'Hohokam Irrigation and Drainage District sells power at retail and publishes no hosting capacity; its solar questions and answers are on its own page. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Hohokam\'s solar Q&A', route: 'Hohokam\'s own review (its solar Q&A)' }),
  none('wmidd', 'Wellton-Mohawk Irrigation and Drainage District', ['25060'], ['AZ'], 'district', 'https://www.wmidd.org/solar-information.html',
    'Wellton-Mohawk Irrigation and Drainage District holds the power franchise in the Wellton-Mohawk Valley and publishes no hosting capacity. Its national territory polygon covers all of Yuma County, so in the city of Yuma Arizona Public Service is the likelier utility; confirm it with the bill. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Wellton-Mohawk\'s solar information', route: 'Wellton-Mohawk\'s own review (its solar information page)' }),
  none('scip', 'San Carlos Irrigation Project (BIA)', ['19604'], ['AZ'], 'federal', 'https://www.bia.gov/scip/solar',
    'SCIP publishes no hosting capacity. Since 11 May 2026 it adds no new service, line extension or load unless no other utility can serve the site (its public notice), and caps solar at 10 kW DC. It is not under the ACC\'s rules; scipsolar@bia.gov.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'SCIP\'s solar page', route: 'no new load unless no other utility can serve the site (its 2026 notice)' }),
  none('cra-es', 'Colorado River Agency Electrical Services (BIA)', ['3990'], ['AZ'], 'federal', 'https://www.bia.gov/services/colorado-river-agency-electrical',
    'BIA\'s Colorado River Agency Electrical Services serves homes, businesses and irrigation inside the Colorado River Indian Tribes\' reservation (Parker) and publishes no hosting capacity or DG page. Its national territory polygon is far larger than the reservation, so outside it confirm the utility with the bill. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'the Colorado River Agency\'s electrical services page', route: 'the agency\'s own review (its electrical services page)' }),
  none('page-utility', 'Page Utility Enterprises', ['14373'], ['AZ'], 'muni', 'https://pageutility.com/services-rates/',
    'Page Utility Enterprises publishes no hosting capacity; its Solar Interconnection Agreement is on its services and rates page. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Page Utility\'s services and rates', route: 'its Solar Interconnection Agreement' }),
  none('safford', 'City of Safford', ['16538'], ['AZ'], 'muni', 'https://www.cityofsafford.us/227/Electricity',
    'City of Safford publishes no hosting capacity; its Electric Division handles solar and net metering, (928) 432-4221. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Safford\'s electric page', route: 'its Electric Division ((928) 432-4221)' }),
  none('thatcher', 'Town of Thatcher', ['18805'], ['AZ'], 'muni', 'https://www.thatcher.az.gov/residents/utilities-billing',
    'Town of Thatcher publishes no hosting capacity; its distributed generation guidelines are on its utilities page. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Thatcher\'s utilities page', route: 'its distributed generation guidelines' }),
  none('wickenburg', 'Town of Wickenburg', ['20618'], ['AZ'], 'muni', 'https://wickenburgaz.gov/DocumentCenter/View/7706/Wickenburg-Grid-Solar-App-and-APS-Agmt-combined',
    'Town of Wickenburg publishes no hosting capacity, and its grid takes no generation or storage in parallel: an alternate source connects only through a break-before-make (open transition) transfer switch (its agreement, rev. 2022). A grid-tied battery or solar system cannot run on the town\'s grid. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Wickenburg\'s non-parallel interconnect agreement', route: 'its non-parallel interconnect agreement only (nothing runs in parallel with the town\'s grid)' }),
  none('williams', 'City of Williams', ['56535'], ['AZ'], 'muni', 'https://www.williamsaz.gov/departments_and_services/building_department',
    'City of Williams publishes no hosting capacity; its Solar Policy is on its building department page. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Williams\'s building department (Solar Policy)', route: 'its Solar Policy' }),
  none('fredonia', 'Town of Fredonia', ['6753'], ['AZ'], 'muni', 'https://www.fredoniaaz.gov/utilities',
    'Town of Fredonia publishes no hosting capacity; ask its utilities office. It is not under the ACC\'s rules.',
    { verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Fredonia\'s utilities page', route: 'its utilities office' }),
  none('morenci', 'Morenci Water & Electric', ['12919'], ['AZ'], 'IOU', 'https://www.morencitown.com/MWE',
    'Morenci Water & Electric publishes no hosting capacity and posts no solar or interconnection page. It is ACC-regulated, so a Pre-Application Report under A.A.C. R14-2-2616 is the route; MWESupport@fmi.com.',
    { legal: 'Morenci Water and Electric Company', verifiedAt: AZ_VERIFIED_AT, viewerLabel: 'Morenci Water & Electric\'s page',
      route: 'a Pre-Application Report under A.A.C. R14-2-2616 (MWESupport@fmi.com)' }),
  none('ajo', 'Ajo Improvement Company', ['176'], ['AZ'], 'IOU', null,
    'Ajo Improvement Company publishes no hosting capacity and has no website of its own. It is ACC-regulated (docket E-01025A), so a Pre-Application Report under A.A.C. R14-2-2616 is the route; ask the company.',
    { verifiedAt: AZ_VERIFIED_AT, noPage: true, route: 'a Pre-Application Report under A.A.C. R14-2-2616 (ask the company)' }),
  none('az-coops', 'Arizona electric cooperatives', [], ['AZ'], 'group', null,
    'No Arizona cooperative publishes hosting capacity (each was checked on 2026-10-20); an ACC-regulated co-op answers a Pre-Application Report under A.A.C. R14-2-2616.',
    { verifiedAt: AZ_VERIFIED_AT, group: { states: ['AZ'], types: ['COOPERATIVE'] } }),
  /* Ak-Chin (no utility website found) and Electrical District No. 8 (none
     reached) stay here by id; the region-sized water districts the national
     layer also draws (Buckeye, Tonopah, Harquahala, Ocotillo, Maricopa Water
     District, McMullen Valley) stay out on purpose, so they read as water
     districts and never as a point's utility */
  none('az-public', 'Arizona public power, districts and tribal utilities', ['25866', '5729'], ['AZ'], 'group', null,
    'No Arizona municipal, district or tribal utility publishes hosting capacity (each was checked on 2026-10-20); ask the utility. Many of these territory polygons are county-sized stand-ins, so confirm the utility with the person.',
    { verifiedAt: AZ_VERIFIED_AT, group: { states: ['AZ'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE', 'TRIBAL'] } }),

  /* ═══ CALIFORNIA ═══ */
  { key: 'pge', display: 'PG&E', legal: 'Pacific Gas and Electric Company', eiaIds: ['14328'], holding: 'PG&E Corporation', states: ['CA'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'public', termsNote: 'PG&E publishes this API for public use ("There is no log in required").',
    test: [36.795, -119.79], bbox: [34.9, -124.5, 42.1, -117.6], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: true, storage: false }, units: 'kW', queue: 'context',
    layers: [L(PGE, [3], ['FeederId', 'FeederName', 'voltage_kv', 'GenCapacity_kW', 'GenCapacity_no_OpFlex_kW', 'LoadCapacity_kW', 'ICA_Analysis_Date'], readPgeLine),
             L(PGE, [2], ['FeederID', 'Substation', 'Queued_DG'], readPgeFeeder, { join: true })],
    viewerUrl: 'https://grip.pge.com/', viewerLabel: "PG&E's GRIP map",
    note: 'Integration capacity analysis per line section in kW; there is no storage figure, so storage is the smaller of generation (export, with OpFlex) and load (charging). The feeder\'s queued generation is shown beside the section figure, not subtracted from it (the CPUC analysis is refreshed with the queue; no subtraction is published).' },
  { key: 'sce', display: 'Southern California Edison', legal: 'Southern California Edison', eiaIds: ['17609'], holding: 'Edison International', states: ['CA'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'review', termsNote: "SCE's viewer asks users to accept its terms and sits behind bot protection; its per-circuit CSVs are CAPTCHA-gated and never automated. Have counsel review before relying on automated reads.",
    test: [34.0655, -117.6505], bbox: [32.5, -121.0, 37.9, -114.1], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: true, storage: false }, units: 'MW', queue: 'context',
    layers: [L(SCE + 'drpep.sce.com/arcgis_server/rest/services/Hosted/ICA_Layer/FeatureServer', [0], SCE_FIELDS, readSce),
             L(SCE + 'drpep.sce.com/arcgis_server/rest/services/Hosted/ICA_Layer/FeatureServer', [1], SCE_FIELDS_1PH, readSce)],
    fallback: { label: 'the ArcGIS Online copy (data as of its own change date, a year older)', stale: true,
                layers: [L(SCE + 'services5.arcgis.com/z6hI6KRjKHvhNO0r/arcgis/rest/services/ICA_Layer/FeatureServer', [2], SCE_FIELDS, readSce),
                         L(SCE + 'services5.arcgis.com/z6hI6KRjKHvhNO0r/arcgis/rest/services/ICA_Layer/FeatureServer', [3], SCE_FIELDS_1PH, readSce)] },
    viewerUrl: 'https://drpep.sce.com/drpep/', viewerLabel: "SCE's DRPEP map",
    note: 'MW, mostly as strings; the OpFlex generation figure is redacted on a quarter of segments and the static-grid figure is read then. No queue is published with the section figure. SCE\'s own host is bot-protected: an HTML answer is a failure and the ArcGIS Online copy is read instead, labelled with its date.' },
  { key: 'sdge', display: 'SDG&E', legal: 'San Diego Gas & Electric', eiaIds: ['16609'], holding: 'Sempra', states: ['CA'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'no-replication', cache: false,
    termsNote: "SDG&E's user guide prohibits replicating its maps or redistributing downloaded data, so it is read on demand only, never cached, and always attributed and linked. Get counsel's sign-off before storing results.",
    test: [32.825, -117.155], bbox: [32.5, -117.6, 33.6, -116.0], kind: 'arcgis', grain: 'grid-cell', geometry: 'polygon', radii: [40, 75, 150], resolvedWithinM: null,
    publishes: { gen: true, load: true, storage: false }, units: 'MW', queue: 'context',
    layers: [L('https://services.arcgis.com/S0EUI1eVapjRPS5e/arcgis/rest/services/ICA_MAP_PROD_GenerationCapacityGrids_VW/FeatureServer', [0],
               ['CIRCUIT_NAME', 'SUBID', 'VOLTAGE', 'ICAWOF_UNIGENERATION', 'ICAWNOF_UNIGENERATION', 'ICAWOF_UNILOAD', 'ICAWNOF_UNILOAD'], readSdge)],
    viewerUrl: 'https://interconnectionmapsdge.extweb.sempra.com/', viewerLabel: "SDG&E's interconnection map",
    note: 'The public view draws line-segment results as small grid cells, in MW. Restricted (15/15) segments are left out of the public view, so no feature can mean redacted rather than empty.' },
  { key: 'ladwp', display: 'LADWP', legal: 'Los Angeles Department of Water and Power', eiaIds: ['11208'], states: ['CA'], type: 'muni',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'public', termsNote: 'Public web map; attributed and linked.',
    test: [34.061, -118.309], bbox: [33.7, -118.7, 34.4, -118.1], kind: 'arcgis', grain: 'line-segment', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: false, load: true, storage: false }, units: 'kVA (ranges)', queue: 'context',
    layers: [L('https://services7.arcgis.com/ZzOj15zjzIfDG8aL/arcgis/rest/services/PowerCapacity/FeatureServer', [0], ['GISID', 'Capacity_Range_KW', 'Capacity_Status', 'Voltage_Class'], readLadwp)],
    viewerUrl: 'https://ladwp-power.maps.arcgis.com/apps/webappviewer/index.html?id=290be9aa52694ef39bf3088940079f62', viewerLabel: "LADWP's available power capacity map",
    note: 'A load (new-service) capacity map built for EV charging, published as kVA ranges by line segment; LADWP publishes no generation or storage hosting capacity.' },
  none('smud', 'SMUD', ['16534'], ['CA'], 'muni', 'https://www.smud.org/Business-Solutions-and-Rebates/Interconnection-Information', 'SMUD publishes no hosting capacity; interconnection is through its PowerClerk portal.'),
  none('iid', 'Imperial Irrigation District', ['9216'], ['CA'], 'muni', 'https://www.iid.com/', 'IID publishes no distribution hosting capacity found; confirm on iid.com.'),
  none('pacificorp-ca', 'Pacific Power (PacifiCorp)', ['14354'], ['CA'], 'IOU', null, 'PacifiCorp publishes no California hosting capacity (the CPUC ICA rule covers PG&E, SCE and SDG&E only).'),
  none('liberty-ca', 'Liberty Utilities (CalPeco)', ['57483'], ['CA'], 'IOU', 'https://libertyutilities.com/', 'Liberty publishes hosting capacity for New Hampshire only, none for California.'),
  none('bear-valley', 'Bear Valley Electric Service', [], ['CA'], 'IOU', null, 'Bear Valley Electric Service publishes no hosting capacity.', { names: ['bear valley'] }),
  none('ca-pous', 'California public utilities', [], ['CA'], 'group', null,
    'California\'s municipal utilities (Silicon Valley Power, Anaheim, Riverside, Pasadena, Burbank, Glendale, Roseville and the rest) publish no hosting capacity; ask the utility. Silicon Valley Power serves Santa Clara\'s data-centre load.', { group: { states: ['CA'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } }),
  /* Aha Macav (Fort Mojave, 58123) has its own entry since 2026-10-20 (Arizona) */
  none('ca-coops', 'California cooperatives and tribal utilities', ['15308', '18260', '19840'], ['CA'], 'group', null,
    'California\'s co-ops and tribal utilities publish no hosting capacity; ask the utility.', { group: { states: ['CA'], types: ['COOPERATIVE', 'TRIBAL'] } }),

  /* ═══ CONNECTICUT ═══ */
  { key: 'eversource-ct', display: 'Eversource (Connecticut)', legal: 'Connecticut Light & Power', eiaIds: ['4176'], holding: 'Eversource', states: ['CT'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'review',
    termsNote: "The navigator's JSON is anonymous but undocumented and vendor-run (envelio); it is read server-side, a person's lookup at a time, and cached. No automated-use terms were found; Eversource's site terms apply.",
    test: [41.3948, -73.4540], bbox: [40.9, -73.8, 42.1, -71.7], kind: 'envelio', envelio: { host: 'navigator.eversource-ct.envelio.com' },
    grain: 'parcel', geometry: 'parcel', radii: [0, 25], resolvedWithinM: 75,
    publishes: { gen: true, load: true, storage: false }, units: 'kW', queue: 'context',
    fallbackOn: ['error', 'empty'],
    fallback: { label: 'the legacy circuit map (data as of November 2025)', stale: true, kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
      layers: [L(EVS + 'DG_Hosting_Final/DG_Hosting_CT_Final/MapServer', [0], EVS_CT_GEN, readEversourceLegacyGen, { for: GEN }),
               L(EVS + 'EV_Hosting/EV_HC_Capacity_CT/MapServer', [0], ['CIRCUIT_NAME', 'SBSTA_NM', 'VOLTAGE', 'FEEDER_CAPACITY_TO_MAP_MW'], readEversourceLegacyLoad, { for: LOAD })] },
    viewerUrl: 'https://navigator.eversource-ct.envelio.com/', viewerLabel: "Eversource's Interconnection Navigator",
    note: 'Parcel-based generation hosting capacity and load headroom in kW by season; the smallest of the four seasons is read and storage is the smaller of the two. The feeder\'s queue is shown beside the parcel figure, not subtracted from it. Where the navigator has no parcel the legacy circuit map is read (section MW; 0.05 is a single-phase placeholder, not 50 kW).' },
  { key: 'ui', display: 'United Illuminating', legal: 'The United Illuminating Company', eiaIds: ['19497'], holding: 'Avangrid', states: ['CT'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'public', termsNote: 'Informational estimates per UI; attributed and linked.',
    test: [41.2307, -73.064], bbox: [41.0, -73.4, 41.5, -72.7], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: true, storage: true }, units: 'kW (location); MW (circuit, substation)', queue: 'context',
    layers: [L(UI + 'UI_BESS_HC_CHARGING/FeatureServer', [0, 1], UI_FIELDS.concat(['Queued_Capacity__MW_']), readUiCharge, { for: ['storage'] }),
             L(UI + 'UI_BESS_HC_DISCHARGING/FeatureServer', [0, 1], UI_FIELDS.concat(['DER_in_Queue__MW_']), readUiDischarge, { for: ['storage'] }),
             L(UI + 'UI_DG_HC/FeatureServer', [0, 1], UI_FIELDS.concat(['DER_in_Queue__MW_']), readUiGen, { for: ['export'] }),
             L(UI + 'UI_EV_HC/FeatureServer', [0, 1], UI_FIELDS.concat(['Queued_Capacity__MW_']), readUiLoad, { for: ['load'] })],
    viewerUrl: 'https://uil.maps.arcgis.com/apps/instant/portfolio/index.html?appid=5f27da869c6d43a5811b20bf80ac4f77', viewerLabel: "UI's hosting capacity maps",
    note: 'UI publishes storage charging and discharging separately; the location figure (kW) already takes the circuit and substation limits, and the smaller of charge and discharge is read. Both the three-phase and the single-phase layer are read (the discharging service swaps their ids). Downtown New Haven is unmapped, which reads as no circuit here, not zero.' },
  none('ct-munis', 'Connecticut municipal utilities', ['13831', '7716', '20038', '13825', '17569', '2089', '9734'], ['CT'], 'group', null,
    'Connecticut\'s municipal utilities (Norwich, Groton and Bozrah, Wallingford, South Norwalk, Norwalk Third Taxing District, Jewett City) publish no hosting capacity; ask the utility. In Norwalk confirm SNEW, the Third Taxing District or Eversource with the bill.', { group: { states: ['CT'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'NOT AVAILABLE'] } }),

  /* ═══ MASSACHUSETTS ═══ */
  { key: 'eversource-ma', display: 'Eversource (Massachusetts)', legal: 'NSTAR Electric', eiaIds: ['54913'], holding: 'Eversource', states: ['MA'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'review',
    termsNote: "The navigator's JSON is anonymous but undocumented and vendor-run (envelio); read server-side, a person's lookup at a time, and cached.",
    test: [42.4501, -73.2454], bbox: [41.2, -73.6, 42.9, -69.9], kind: 'envelio', envelio: { host: 'navigator.eversource.envelio.com' },
    grain: 'parcel', geometry: 'parcel', radii: [0, 25], resolvedWithinM: 75,
    publishes: { gen: true, load: true, storage: false }, units: 'kW', queue: 'context',
    fallbackOn: ['error', 'empty'],
    fallback: { label: 'the legacy circuit map', stale: true, kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
      layers: [L(EVS + 'DG_Hosting_Final/DG_Hosting_EMA_Final/MapServer', [0], ['NSTAR_CIRCUITID', 'SECTION_OPERATING_VOLTAGE', 'BULK_SUB_NAME', 'HOSTING_CAPACITY_MW', 'BULK_SUB_HC_MW', 'IN_QUEUE_DG_KW'], readEversourceLegacyGen, { for: GEN }),
               L(EVS + 'DG_Hosting_Final/DG_Hosting_WMA_Final/MapServer', [0], ['CIRCUIT_NAME', 'SECTION_OPERATING_VOLTAGE', 'BULK_SUB_NAME', 'HOSTING_CAPACITY_MW', 'BULK_SUB_HC_MW', 'IN_QUEUE_DG_KW'], readEversourceLegacyGen, { for: GEN })] },
    viewerUrl: 'https://navigator.eversource.envelio.com/', viewerLabel: "Eversource's Grid Connection Navigator",
    note: 'Parcel-based, in kW, by season; the smallest season is read. Downtown Boston\'s secondary network is not on the map. The legacy circuit map answers nothing if its date field is asked for, so it is never asked.' },
  { key: 'ngrid-ma', display: 'National Grid (Massachusetts)', legal: 'Massachusetts Electric Company', eiaIds: ['11804', '13206'], holding: 'National Grid', states: ['MA'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'public', termsNote: 'Public system data portal; not a guarantee of interconnection.',
    test: [42.7762, -71.0773], bbox: [41.2, -73.1, 42.9, -69.9], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 500], resolvedWithinM: 60,
    publishes: { gen: true, load: false, storage: false }, units: 'MW', queue: 'context',
    layers: [L(NGRID + 'Nodal_Hosting_Capacity_MA/MapServer', [2], ['feeder_cdf', 'primary_voltage', 'primary_hc', 'distance_to_substation'], readNgPrimary, { for: GEN }),
             L(NGRID + 'Nodal_Hosting_Capacity_MA/MapServer', [0], ['feeder_cdf', 'Master_CDF', 'substation_name', 'feeder_voltage', 'feeder_queued_dg', 'hca_refresh_date'], readNgFeeder, { for: GEN, join: true })],
    viewerUrl: 'https://systemdataportal.nationalgrid.com/MA/', viewerLabel: "National Grid's Massachusetts system data portal",
    note: 'Generation hosting capacity on the nearest primary segment, in MW (the feeder maximum is the best spot and is capped at 10 MW, so it is never the site figure). No load or storage figure is published; the feeder\'s queued DG is shown beside the section figure, not subtracted from it.' },
  { key: 'unitil-ma', display: 'Unitil (Fitchburg Gas & Electric)', eiaIds: ['6374'], states: ['MA'], type: 'IOU', status: 'account', verifiedAt: VERIFIED_AT,
    terms: 'login', termsNote: 'The map sits behind Microsoft sign-in (an Azure application proxy); OMEGA cannot and does not read it.',
    publishes: { gen: true, load: true, storage: false },
    viewerUrl: 'https://unitil.com/ways-to-save/solar-private-generation/ma-interconnection-hosting-capacity-map', viewerLabel: "Unitil's hosting capacity map page",
    note: 'Unitil publishes a feeder thermal hosting capacity map (MVA bins, measured near the substation) behind a sign-in; call Unitil at 1-888-301-7700.' },
  none('ma-mlps', 'Massachusetts municipal light plants', ['4147'], ['MA'], 'group', null,
    'Massachusetts\' municipal light plants publish no hosting capacity; ask the light plant\'s interconnection contact.', { group: { states: ['MA'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } }),

  /* ═══ RHODE ISLAND ═══ */
  { key: 'ri-energy', display: 'Rhode Island Energy', legal: 'The Narragansett Electric Co.', eiaIds: ['13214'], holding: 'PPL', states: ['RI'], type: 'IOU',
    status: 'verified', verifiedAt: VERIFIED_AT, terms: 'public', termsNote: 'Public system data portal; attributed and linked.',
    test: [41.8787, -71.3826], bbox: [41.1, -72.0, 42.1, -71.1], kind: 'arcgis', grain: 'line-section', geometry: 'line', radii: [60, 150, 400], resolvedWithinM: 60,
    publishes: { gen: true, load: false, storage: false }, units: 'MW', queue: 'context',
    layers: [L(RIE, [0], ['Network_ID', 'Substation', 'Substation_Bank', 'Voltage', 'HC', 'DG_In_Queue', 'Map_Refresh_Date', 'Challenging_Feeder', 'Substation_Bank_Anti_Islanding_'], readRi, { for: GEN }),
             L(RIE, [4], ['Network_ID', 'Substation', 'Substation_Bank', 'Voltage', 'DG_In_Queue', 'Map_Refresh_Date', 'Challenging_Feeder'], readRi, { for: GEN })],
    viewerUrl: 'https://www.rienergy.com/site/other-parties/business-partners/rhode-island-system-data-portal', viewerLabel: "Rhode Island Energy's system data portal",
    note: 'Section hosting capacity in MW on three-phase lines; single and two phase sections carry the feeder but no section figure. The layers are stored in RI State Plane, so results are asked for in WGS84. National Grid\'s older RISDP services predate PPL\'s refresh and are not read.' },
  none('pascoag', 'Pascoag Utility District', ['14537'], ['RI'], 'muni', null, 'Pascoag Utility District publishes no hosting capacity; interconnection goes through the district and the RI PUC.'),
  none('biud', 'Block Island Utility District', ['1857'], ['RI'], 'public', null,
    'Block Island Utility District publishes no hosting capacity; the PUC caps net metering at 10% of the island\'s peak load.'),

  /* ═══ TEXAS: nothing is published anywhere in the state (checked utility
     by utility on 2026-10-28; docs/HOSTING-TEXAS.md). The PUCT has no
     hosting-capacity rule: interconnection is 16 TAC §25.211 / §25.212
     (adopted 1999, Project 21220), its staff's 2023 workshop on requiring
     hosting capacity analysis (Project 54233) adopted nothing, and DOE's
     atlas (July 2025) lists no Texas utility. In the ERCOT retail-choice
     areas the WIRES company (the TDU) answers interconnection, never the
     retail provider on the bill. The PUCT's own service-area layers (IOU,
     MUNI, COOP_DIST) carry a licence limiting use to Platts MSA holders, so
     OMEGA never queries them (utility-territory.js); each entry hands the
     person the PUCT's own public boundary viewer instead. ═══ */
  none('oncor', 'Oncor Electric Delivery', ['44372'], ['TX'], 'IOU', 'https://www.oncor.com/us/en/home/smart-energy/renewables-solar-and-more/energy-system-developers.html',
    'Oncor publishes no hosting capacity map; its own developer page offers "prescreen options and project classification" instead. A large DG project (about 500 kW to 10 MW and above) takes a detailed impact study, about 9-12 months; smaller systems apply through Oncor\'s portal (dg@oncor.com) under 16 TAC §25.211/§25.212. Oncor is the wires company (TDU): in its retail-choice territory the retail provider on the bill is not the interconnecting utility.',
    { legal: 'Oncor Electric Delivery Company LLC', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'Oncor\'s energy system developers page',
      route: 'Oncor\'s pre-screen and interconnection application under 16 TAC §25.211/§25.212 (dg@oncor.com; a large project\'s impact study runs about 9-12 months)',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('centerpoint', 'CenterPoint Energy Houston Electric', ['8901'], ['TX'], 'IOU', 'https://www.centerpointenergy.com/en-us/for-business/industry/builders-developers',
    'CenterPoint publishes no hosting capacity map and told the PUCT so (Docket 56211, June 2024): it is "not actively pursuing development of a hosting capacity map" and "does offer a pre-screen in lieu of a hosting capacity map to any prospective customers that would like to interconnect". Interconnection is 16 TAC §25.211/§25.212 and CenterPoint\'s DER application tariff. CenterPoint is the wires company (TDU) in retail-choice Houston.',
    { legal: 'CenterPoint Energy Houston Electric, LLC', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'CenterPoint\'s builders and developers page',
      route: 'CenterPoint\'s pre-screen (offered in lieu of a hosting capacity map) and DER interconnection application under 16 TAC §25.211/§25.212',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('aep-texas', 'AEP Texas', ['20404', '3278'], ['TX'], 'IOU', 'https://www.aeptexas.com/business/builders/generating-equipment',
    'AEP Texas publishes no hosting capacity map; interconnection is an application through its PowerClerk portal to its Distributed Energy Resource Team in San Angelo (DER_AEPTexas@aep.com, 361-881-5333) under 16 TAC §25.211/§25.212. The national territory layer still carries its two pre-merger companies: AEP Texas Central (EIA 3278, Corpus Christi and the Valley) and AEP Texas North (EIA 20404, Abilene), both tagged with AEP\'s Ohio state code. AEP Texas is the wires company (TDU) in its retail-choice territory.',
    { legal: 'AEP Texas Inc.', holding: 'AEP', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'AEP Texas\'s generating equipment page',
      route: 'an interconnection application through AEP Texas\'s PowerClerk (DER_AEPTexas@aep.com, 361-881-5333) under 16 TAC §25.211/§25.212',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('tnmp', 'Texas-New Mexico Power', ['40051'], ['TX'], 'IOU', 'https://www.tnmp.com/customers/interconnecting',
    'TNMP publishes no hosting capacity map; its interconnecting page is the way in, under 16 TAC §25.211/§25.212. Its territory is scattered (parts of the Gulf Coast, west Texas and the Dallas-Fort Worth fringe), so its polygon on the national layer overlaps Oncor\'s; confirm the wires company with the bill or the PUCT\'s viewer. TNMP is the wires company (TDU) in its retail-choice territory.',
    { legal: 'Texas-New Mexico Power Company', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'TNMP\'s interconnecting page',
      route: 'an interconnection application to TNMP under 16 TAC §25.211/§25.212 (its interconnecting page)',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('lpl', 'Lubbock Power & Light', ['11292'], ['TX'], 'muni', 'https://lpandl.com/',
    'Lubbock Power & Light publishes no hosting capacity. It moved its retail customers to ERCOT competition between March and April 2024 (ERCOT\'s own notice) and stays the wires company; a distributed generation interconnection agreement is filed with City of Lubbock Utilities customer service (customerrelations@mylubbock.us). Its sites (lpandl.com and the city\'s) refuse scripted reads, so OMEGA verified the address only to its redirect to the city\'s LP&L page on 2026-10-28; a person\'s browser opens it normally.',
    { legal: 'City of Lubbock (Lubbock Power & Light)', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'Lubbock Power & Light\'s page',
      route: 'LP&L\'s interconnection agreement, filed with City of Lubbock Utilities customer service (customerrelations@mylubbock.us)',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('epe-tx', 'El Paso Electric', ['5701'], ['TX'], 'IOU', 'https://www.epelectric.com/residential/rooftop-solar/texas-interconnection-of-facilities-up-to-10-mw',
    'El Paso Electric publishes no hosting capacity (far west Texas, WECC, outside ERCOT; it also serves southern New Mexico, where interconnection is under the NMPRC\'s rules, not the PUCT\'s — this entry answers only in Texas). It publishes a public DG interconnection QUEUE (applications by status), which is not capacity and is not read as a figure. Texas interconnection of facilities up to 10 MW is by application under the PUCT\'s rules; its distribution interconnection page carries the process. The national layer draws Rio Grande Electric Cooperative over the city of El Paso, where El Paso Electric is the likelier utility; confirm with the bill.',
    { legal: 'El Paso Electric Company', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'El Paso Electric\'s Texas interconnection page',
      route: 'an interconnection application to EPE (facilities up to 10 MW) under the PUCT\'s rules; its public queue shows applications, not capacity',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('sps', 'Southwestern Public Service (Xcel Energy)', ['17718'], ['TX'], 'IOU', 'https://www.xcelenergy.com/working_with_us/how_to_interconnect',
    'Southwestern Public Service (Xcel Energy; the Panhandle and South Plains, SPP, outside ERCOT) publishes no hosting capacity for its Texas system: Xcel\'s hosting capacity maps cover Minnesota and Colorado only (DOE\'s atlas, July 2025, and the TSPA\'s own PUCT filing in Project 54233 say the same). Interconnection is through Xcel\'s application process.',
    { legal: 'Southwestern Public Service Company', holding: 'Xcel Energy', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'Xcel Energy\'s interconnection page',
      route: 'Xcel Energy\'s interconnection application for SPS (its hosting capacity maps cover Minnesota and Colorado only)',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('swepco', 'SWEPCO', ['17698'], ['TX'], 'IOU', 'https://www.swepco.com/business/builders/generating-equipment',
    'SWEPCO (Southwestern Electric Power Company; northeast Texas around Longview and Texarkana, SPP, outside ERCOT) publishes no hosting capacity map. Its generating equipment page names AEP\'s Distributed Generation Coordinator (dgcoordinator@aep.com) as the way in.',
    { legal: 'Southwestern Electric Power Company', holding: 'AEP', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'SWEPCO\'s generating equipment page',
      route: 'an interconnection application to AEP\'s Distributed Generation Coordinator (dgcoordinator@aep.com)',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('entergy-tx', 'Entergy Texas', ['55937'], ['TX'], 'IOU', 'https://www.entergytexas.com/net-metering',
    'Entergy Texas (southeast Texas around Beaumont, Conroe and The Woodlands; MISO, outside ERCOT) publishes no hosting capacity map. Interconnection and billing are Schedule SQF (to 100 kW) or LQF above it, with distributed-scale interconnection governed by Schedule IPODG, which can take a pre-interconnection study; applications go through Entergy\'s interconnection portal.',
    { legal: 'Entergy Texas, Inc.', holding: 'Entergy', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'Entergy Texas\'s net metering page',
      route: 'Schedule SQF (to 100 kW) or LQF with a pre-interconnection study under Schedule IPODG, through Entergy\'s interconnection portal',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('austin-energy', 'Austin Energy', ['1015'], ['TX'], 'muni', 'https://austinenergy.com/green-power/solar-solutions',
    'Austin Energy publishes no hosting capacity. A system interconnects by application under its own DG interconnection guide (its contractors\' guide is public); the city\'s utility is outside ERCOT retail choice, so Austin Energy is both the wires company and the supplier.',
    { legal: 'City of Austin (Austin Energy)', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'Austin Energy\'s solar page',
      route: 'an interconnection application to Austin Energy under its DG interconnection guide',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('cps-energy', 'CPS Energy', ['16604'], ['TX'], 'muni', 'https://www.cpsenergy.com/content/corporate/en/construction-and-renovation/distributed-generation.html',
    'CPS Energy (San Antonio) publishes no hosting capacity. A DG system interconnects by application under its Distributed Generation Manual (being revised in 2024 to add battery storage, microgrids and ERCOT requirements; DG@cpsenergy.com, 210-353-2700). The city\'s utility is outside ERCOT retail choice.',
    { legal: 'City of San Antonio (CPS Energy)', verifiedAt: TX_VERIFIED_AT, viewerLabel: 'CPS Energy\'s distributed generation page',
      route: 'a DG interconnection application under CPS Energy\'s Distributed Generation Manual (DG@cpsenergy.com, 210-353-2700)',
      check: { url: 'https://experience.arcgis.com/experience/a097c23753814128aba0de41bbd729cd', label: 'the PUCT\'s electric service area boundaries viewer' } }),
  none('tx-munis', 'Texas municipal utilities', ['6958', '5063', '7129', '3940', '1287'], ['TX'], 'group', 'https://tppa.com/member-utilities/',
    'No Texas municipal utility publishes hosting capacity (Garland, Denton, Bryan, Georgetown, New Braunfels, College Station and the rest); contact the city utility\'s engineering or interconnection office. New Braunfels Utilities is missing from the national territory layer at its own city, so a New Braunfels point can read as its neighbours; confirm with the bill.',
    { verifiedAt: TX_VERIFIED_AT, viewerLabel: 'the Texas Public Power Association\'s member list',
      route: 'the city utility\'s own interconnection application and engineering review',
      group: { states: ['TX'], types: ['MUNICIPAL', 'POLITICAL SUBDIVISION', 'STATE'] } }),
  none('tx-coops', 'Texas electric cooperatives', ['14626', '5078', '1892', '11501', '18976', '8620', '6182', '16638', '16627', '13830', '27369', '3938', '4262', '19159', '20948', '10009', '1175', '7752', '16057', '16063', '19579', '16461', '11364', '17561', '16146', '12452', '1273', '6173'], ['TX'], 'group', 'https://texas-ec.org/about/member-directory/',
    'No Texas cooperative publishes hosting capacity (Pedernales, CoServ (Denton County EC), Bluebonnet, Magic Valley, Guadalupe Valley and the rest were checked); ask the co-op\'s own engineering review. The co-ops\' polygons on the national territory layer overlap the metros, so a co-op named beside a TDU inside a city is confirmed with the bill or the PUCT\'s viewer.',
    { verifiedAt: TX_VERIFIED_AT, viewerLabel: 'Texas Electric Cooperatives\' member directory',
      route: 'the cooperative\'s own interconnection application and engineering review',
      group: { states: ['TX'], types: ['COOPERATIVE'] } })
];

/* Territory polygons that are never a point's retail utility: one or a
   handful of customers drawn over whole towns (CT), or a federal
   transmission marketer. */
var NEVER = ['49826', '6207', '27000'];

/* ── lookups ─────────────────────────────────────────────────────────── */
var BY_KEY = {}, BY_EIA = {};
ENTRIES.forEach(function (e) {
  BY_KEY[e.key] = e;
  (e.eiaIds || []).forEach(function (id) { if (!BY_EIA[id] || BY_EIA[id].type === 'group') BY_EIA[id] = e; });
});
function byKey(k) { return BY_KEY[String(k || '')] || null; }
function byEia(id) { return BY_EIA[String(id || '').replace(/\D/g, '')] || null; }
function statesAt(lat, lng) {
  return STATES.filter(function (s) { var b = STATE_BOX[s]; return lat >= b[0] && lat <= b[2] && lng >= b[1] && lng <= b[3]; });
}
/* The entry for a territory candidate at a point: its EIA id, else the
   state's group for its kind of utility. An entry only answers inside the
   states it was researched for, and a group only for a utility OF its state:
   the territory row's own STATE when it carries one (the padded boxes
   overlap, so Felton, Delaware sits in New Jersey's, and Delaware Electric
   Cooperative is not a New Jersey co-op), else the states the point is in. */
function forCandidate(c, states) {
  states = states || [];
  var e = byEia(c && c.eiaId), i;
  function here(s) { return states.indexOf(s) >= 0; }
  if (e && e.states.some(here)) return e;
  if (e && e.type !== 'group') return null;
  var name = String(c && c.name || '').toLowerCase();
  for (i = 0; i < ENTRIES.length && name; i++) {
    var en = ENTRIES[i];
    if (en.names && en.names.some(function (n) { return name.indexOf(n) >= 0; }) && en.states.some(here)) return en;
  }
  var own = c && c.state ? [String(c.state).trim().toUpperCase().slice(0, 2)] : states;
  var type = String(c && c.type || '').toUpperCase();
  for (i = 0; i < ENTRIES.length; i++) {
    var g = ENTRIES[i].group;
    if (g && g.types.indexOf(type) >= 0 && g.states.some(function (s) { return own.indexOf(s) >= 0; }) && ENTRIES[i].states.some(here)) return ENTRIES[i];
  }
  return null;
}
/* The layers a mode needs, primary or fallback. */
function layersFor(spec, mode) {
  return (spec.layers || []).filter(function (l) { return (l.for || ALL).indexOf(mode) >= 0; });
}
/* WHAT A QUESTION READS OF A BATTERY'S TWO SIDES (2026-12-29). A battery
   (storage) question reads every layer marked for it, and the load side and
   the generation side a battery is judged on come from those. A load or an
   export question reads its own layers, and whoever reads a battery off its
   answer (the portfolio screen and the feasibility study ask about a LOAD)
   has to know what that question did not read:

     gen false   the generation side is on layers of its own (for: GEN) and
                 this question does not read them. It was NOT ASKED: never
                 "not published", never "did not answer".
     load false  the question reads a load map a battery question does not
                 (Rockland's EV headroom, United Illuminating's EV map,
                 FirstEnergy Ohio's load map), or a battery question's own
                 maps are not read by it (their charge and discharge maps,
                 FirstEnergy's battery map): its load figure is not the one a
                 battery question reads.

   Where the layers are the same (ComEd's one service, the Envelio navigator,
   a map with no layer of one side's own) both are true. `spec`: the entry,
   or its fallback where that is what answered. */
function batteryReads(spec, mode) {
  if (mode === 'storage' || MODES.indexOf(mode) < 0) return { load: true, gen: true };
  var st = layersFor(spec, 'storage'), md = layersFor(spec, mode), load = true, gen = true;
  /* a map of this question's own, which a battery question does not read */
  if (md.some(function (l) { return st.indexOf(l) < 0; })) { if (mode === 'load') load = false; else gen = false; }
  st.forEach(function (l) {
    if (md.indexOf(l) >= 0) return;
    var f = l['for'] || ALL, g = f.indexOf('export') >= 0, ld = f.indexOf('load') >= 0;
    if (g && !ld) gen = false;
    else if (ld && !g) load = false;
    else { load = false; gen = false; }   /* a battery map of its own: neither side as a battery question reads it */
  });
  return { load: load, gen: gen };
}

/* ── URLs (the door asks exactly these, nothing a body names) ───────── */
function arcgisQuery(layer, id, lat, lng, radiusM, geometry) {
  var qs = [
    'f=json', 'where=' + encodeURIComponent(layer.where || '1=1'),
    'geometry=' + encodeURIComponent(envelope(lat, lng, Math.max(radiusM, 5))), 'geometryType=esriGeometryEnvelope', 'inSR=4326',
    'spatialRel=esriSpatialRelIntersects', 'outFields=' + encodeURIComponent(layer.outFields.join(',')),
    'returnGeometry=' + (layer.attrsOnly ? 'false' : 'true')
  ];
  /* attrsOnly: the features crossing the box, never their shape (Dominion's
     lines are state-wide; a restriction only has to be found) */
  if (!layer.attrsOnly) { qs.push('outSR=4326'); qs.push('geometryPrecision=6'); }
  if (!layer.attrsOnly && (geometry === 'line' || geometry === 'polygon')) qs.push('maxAllowableOffset=0.00001');
  return layer.url + '/' + id + '/query?' + qs.join('&');
}
/* ComEd: comed-service builds it, with ComEd's own 46 m attribution rule. */
function comedQuery(layer, lat, lng) {
  return CS.url(CS.ATTRIB_LAYER + '/query', {
    f: 'json', geometry: lng + ',' + lat, geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects',
    distance: CS.NEAREST_M, units: 'esriSRUnit_Meter', outFields: layer.outFields.join(','), returnGeometry: false
  });
}
function comedHeaders() { return CS.headers(); }
var SEASONS = ['SUMMER', 'WINTER', 'SPRING', 'AUTUMN'];
function envelioParcel(host, lat, lng) {
  return 'https://' + host + '/api/gui/apps/grid_connection_navigator/parcels/from_lat_lng/?lat=' + (+lat).toFixed(6) + '&lng=' + (+lng).toFixed(6) + '&behavior=gen&voltage_level=3&category=SUMMER';
}
function envelioSidebar(host, parcelId, behavior, season) {
  return 'https://' + host + '/api/gui/apps/grid_connection_navigator/parcels/parcel_sidebar_general_tab/' + encodeURIComponent(String(parcelId)) +
    '/?behavior=' + behavior + '&voltage_level=3&category=' + season;
}
function webmapData(id) { return 'https://www.arcgis.com/sharing/rest/content/items/' + encodeURIComponent(id) + '/data?f=json'; }
/* Every operational-layer URL in a web map, groups included, matching the
   layer's resolve pattern; the newest date in the name wins. */
function resolveFromWebmap(data, match) {
  var re = new RegExp(match), found = [];
  (function walk(ls) { (ls || []).forEach(function (l) { if (l && typeof l.url === 'string' && re.test(l.url)) found.push(l.url); if (l && l.layers) walk(l.layers); }); })(data && data.operationalLayers);
  function stamp(u) { var m = /(\d{1,2})_(\d{1,2})_(\d{4})\/FeatureServer/.exec(u); return m ? +m[3] * 10000 + +m[1] * 100 + +m[2] : 0; }
  found.sort(function (a, b) { return stamp(b) - stamp(a); });
  if (!found.length) return null;
  var m = /^(https:\/\/[^?#]+?\/FeatureServer)/.exec(found[0]);
  return m && /^https:\/\/services\d*\.arcgis\.com\//.test(m[1]) ? m[1] : null;
}

/* ── the adapter: raw features -> circuits ──────────────────────────────
   featuresByLayer: [{ layer, features:[{attributes, geometry}] }] (arcgis)
   or [{ envelio:[sidebar answers tagged with behavior] }].
   Returns circuits sorted nearest first (ties: most room first), each in
   the C6 shape. */
var NUM_KEYS = ['gen', 'load', 'storage', 'charge', 'discharge', 'genQueue', 'loadQueue', 'capKw'];
function partsOf(featuresByLayer, lat, lng, geometry) {
  var parts = [];
  (featuresByLayer || []).forEach(function (fl) {
    if (fl.envelio) { var p = readEnvelio(fl.envelio); if (p) { p.join = false; parts.push(p); } return; }
    var layer = fl.layer, mine = [];
    (fl.features || []).forEach(function (f) {
      var got = layer.read(f.attributes || {});
      if (!got) return;
      var d = layer.comed ? 0 : distanceM(f.geometry, lat, lng);
      (Array.isArray(got) ? got : [got]).forEach(function (p) {
        if (p.distanceM === undefined || p.distanceM === null) p.distanceM = d;
        p.join = !!layer.join;
        mine.push(p);
      });
    });
    /* a layer whose features at a point are one reading (ranges with no feeder) */
    if (layer.fold && mine.length) mine = layer.fold(mine);
    parts = parts.concat(mine);
  });
  return parts;
}
function better(a, b) { /* nearer wins; unknown distance counts as far */
  var da = a.distanceM == null ? 1e9 : a.distanceM, db = b.distanceM == null ? 1e9 : b.distanceM;
  return da <= db ? a : b;
}
function merge(group) {
  var out = { id: group[0].id, name: '', sub: '', kv: null, phase: '', refreshed: null, upstream: {}, flags: [], distanceM: null };
  var nearest = group.reduce(better);
  out.distanceM = group.filter(function (p) { return !p.join; }).reduce(function (m, p) { return p.distanceM == null ? m : (m == null ? p.distanceM : Math.min(m, p.distanceM)); }, null);
  if (out.distanceM == null) out.distanceM = nearest.distanceM;
  /* each field from the nearest part that has it */
  var sorted = group.slice().sort(function (a, b) { var da = a.distanceM == null ? 1e9 : a.distanceM, db = b.distanceM == null ? 1e9 : b.distanceM; return da - db; });
  ['name', 'sub', 'phase', 'refreshed', 'capNote', 'cell', 'alias', 'subName', 'profile'].forEach(function (k) { for (var i = 0; i < sorted.length; i++) if (sorted[i][k]) { out[k] = sorted[i][k]; return; } });
  function has(p, k) { return p[k] !== undefined && p[k] !== null; }
  ['kv'].concat(NUM_KEYS.filter(function (k) { return k !== 'gen' && k !== 'load'; })).forEach(function (k) {
    for (var i = 0; i < sorted.length; i++) if (has(sorted[i], k)) { out[k] = sorted[i][k]; return; }
    out[k] = null;
  });
  /* a figure and its band are one reading: both from the nearest part that has either */
  [['gen', 'genBand'], ['load', 'loadBand']].forEach(function (pair) {
    out[pair[0]] = null; out[pair[1]] = null;
    for (var i = 0; i < sorted.length; i++) if (has(sorted[i], pair[0]) || has(sorted[i], pair[1])) {
      out[pair[0]] = has(sorted[i], pair[0]) ? sorted[i][pair[0]] : null; out[pair[1]] = has(sorted[i], pair[1]) ? sorted[i][pair[1]] : null;
      /* a load map with a date of its own (PSE&G's two maps are of different days): the load figure keeps it */
      if (pair[0] === 'load' && sorted[i].refreshed && sorted[i].refreshed !== out.refreshed) out.loadRefreshed = sorted[i].refreshed;
      return;
    }
  });
  sorted.forEach(function (p) {
    Object.keys(p.upstream || {}).forEach(function (k) {
      var v = p.upstream[k];
      if (v === null || v === undefined) return;
      if (typeof v === 'number') out.upstream[k] = out.upstream[k] == null ? v : Math.min(out.upstream[k], v);
      else if (!out.upstream[k]) out.upstream[k] = v;
    });
    (p.flags || []).forEach(function (f) { if (out.flags.indexOf(f) < 0) out.flags.push(f); });
  });
  return out;
}
function round(n) { return n == null ? null : Math.round(n); }
function kwText(n) { return Math.round(n).toLocaleString('en-US') + ' kW'; }
/* of two published ranges with the same low end, the one with the lower top */
function tighter(a, b) {
  var ha = a.maxKw == null ? Infinity : a.maxKw, hb = b.maxKw == null ? Infinity : b.maxKw;
  return hb < ha ? b : a;
}
/* The figures as published, before any queue or restriction (normalize
   applies those, in that order). A side read from a published range keeps
   its band, in storage mode too: the smaller side sets the storage figure
   and ITS band rides with it, so JCP&L's "Less than 100 kW AC" is judged as
   a band at its low end, never printed as "0 kW published". On a tie an
   exact figure on either side is the figure. */
function judgeable(m, mode) {
  var gen = m.gen, load = m.load, bandG = m.genBand, bandL = m.loadBand;
  var genKw = gen != null ? gen : (bandG ? bandG.minKw : null);
  var loadKw = load != null ? load : (bandL ? bandL.minKw : null);
  var gB = gen == null && bandG ? bandG : null, lB = load == null && bandL ? bandL : null;
  var storageKw = null, storageBand = null, derived = false;
  if (m.storage != null) storageKw = m.storage;
  else if (m.charge != null && m.discharge != null) storageKw = Math.min(m.charge, m.discharge);
  else if (m.charge == null && m.discharge == null && genKw != null && loadKw != null) {
    storageKw = Math.min(genKw, loadKw);
    storageBand = genKw < loadKw ? gB : (loadKw < genKw ? lB : (gB && lB ? tighter(gB, lB) : null));
    derived = true;
  }
  if (m.discharge != null && genKw == null) genKw = m.discharge;
  if (m.charge != null && loadKw == null) loadKw = m.charge;
  var basis, published, bandOut = null, queued;
  if (mode === 'load') { basis = 'load'; published = loadKw; bandOut = lB; queued = m.loadQueue; }
  else if (mode === 'export') { basis = 'gen'; published = genKw; bandOut = gB; queued = m.genQueue; }
  else if (storageKw != null) { basis = 'storage'; published = storageKw; bandOut = storageBand; queued = m.genQueue; }
  else if (genKw != null) { basis = 'gen'; published = genKw; bandOut = gB; queued = m.genQueue; }
  else if (loadKw != null) { basis = 'load'; published = loadKw; bandOut = lB; queued = m.loadQueue; }
  else { basis = m.publishesLoadOnly ? 'load' : 'gen'; published = null; queued = null; }
  function shown(b) { return b ? { minKw: round(b.minKw), maxKw: round(b.maxKw), text: b.text || '' } : null; }
  return { genKw: genKw, loadKw: loadKw, storageKw: storageKw, basis: basis, publishedKw: published, derived: derived && basis === 'storage',
           band: shown(bandOut),
           queuedKw: queued == null ? null : queued,
           /* each side's own range, whichever side set the figure, and whether the utility publishes ONE
              battery figure of its own, both ways (ComEd's BESS_HC, FirstEnergy Ohio's battery map). Charge and
              discharge are its two sides, not such a figure: the smaller of them is worked out here. For
              `sides` below, never read by the judgement above */
           genBand: shown(gB), loadBand: shown(lB), own: m.storage != null };
}
/* THE TWO SIDES, WHOLE, BESIDE THE ANSWER (2026-12-29, Tommy, told that a battery
   in the Site Finder is sized on the load side on ComEd's wire and asked whether
   to put the other utilities on the same rule: "Extend to others first"). The
   answer above is one figure for the question asked: a battery question is
   answered by the smaller side, with that side's range and the generation
   queue. Whoever sizes a battery on the LOAD side needs that side for what it
   is, which the one figure does not say where generation is the smaller side:
   its own range (JCP&L's "Less than 100 kW AC", BGE's and Duke's lowest and
   highest in a cell) and its own queue (FirstEnergy Ohio's and Duke Ohio's
   load in queue, United Illuminating's queued charging), with the rule this
   utility's queue follows. And the generation side as PUBLISHED, before any
   queue or DER restriction is taken off it, with the restriction beside it.
   Additive: no figure, range or queue above reads this block, and nothing in
   it is worked out; a side that was not read at this circuit is null, never
   zero. `own`: the storage figure is the utility's own.
   WHO READS IT: the Site Finder's listing reader (listing-circuit.js), and,
   since 2026-12-29 ("Yes, use net load"), the door's own battery judgement:
   body() below hands these two sides to the verdict engine where the
   utility's battery is sized on the load side. */
function sidesOf(m, j, genPublished, qmode) {
  function queue(q) { return q == null ? { queuedKw: null, queue: null } : { queuedKw: round(q), queue: qmode }; }
  var lq = queue(m.loadQueue), gq = queue(m.genQueue);
  var sides = {
    load: j.loadKw == null ? null : { kw: round(j.loadKw), band: j.loadBand, queuedKw: lq.queuedKw, queue: lq.queue },
    gen: genPublished == null ? null : { kw: round(genPublished), band: j.genBand, queuedKw: gq.queuedKw, queue: gq.queue,
      capKw: m.capKw == null ? null : round(m.capKw), capNote: m.capKw == null ? null : (m.capNote || null) },
    own: !!j.own
  };
  if (sides.load && m.loadRefreshed) sides.load.refreshed = m.loadRefreshed;
  return sides;
}
function normalize(entry, spec, featuresByLayer, ctx) {
  ctx = ctx || {};
  var mode = MODES.indexOf(ctx.mode) >= 0 ? ctx.mode : 'storage';
  var parts = partsOf(featuresByLayer, ctx.lat, ctx.lng, (spec && spec.geometry) || entry.geometry);
  var groups = {}, order = [];
  parts.forEach(function (p) {
    if (p.join) return;
    var k = p.id || '';
    if (!groups[k]) { groups[k] = []; order.push(k); }
    groups[k].push(p);
  });
  parts.forEach(function (p) { if (p.join && groups[p.id || '']) groups[p.id || ''].push(p); });
  var loadOnly = entry.publishes && !entry.publishes.gen && entry.publishes.load;
  var qmode = entry.queue || 'subtract', netted = qmode === 'netted';
  var circuits = order.map(function (k) {
    var m = merge(groups[k]);
    m.publishesLoadOnly = loadOnly;
    var j = judgeable(m, mode);
    /* as published, before the restriction below lowers it: for `sides` */
    var genPublished = j.genKw;
    var q = j.queuedKw, context = null, pub = j.publishedKw, band = j.band, queueNetted = netted && q != null;
    if (qmode === 'context') {
      context = q;
      q = null;
      if (context != null) m.flags.push('feeder queue ' + Math.round(context).toLocaleString('en-US') + ' kW, shown beside the figure, not subtracted (no queue is published with a section figure)');
    }
    /* A battery figure taken as the smaller of a generation side and a load
       side: the queue a utility publishes with it is GENERATION waiting to
       connect, so it comes off the generation side and the smaller of what
       is left is the figure. Taking it off the smaller side instead (as this
       did until 2026-12-10) understated every circuit whose load side was
       the smaller one: 10,000 kW of generation with 4,000 queued beside
       3,000 kW of load read 0, where 3,000 is left. A utility's OWN battery
       figure (ComEd's BESS_HC, FirstEnergy Ohio's) is not derived and keeps
       its queue as before. */
    var sideSettled = false;
    if (j.derived && qmode === 'subtract' && q != null && q > 0 && !band && j.loadKw < j.genKw) {
      var genLeft = Math.max(0, j.genKw - q);
      if (genLeft <= j.loadKw) {
        pub = j.genKw;
        m.flags.push('generation sets the battery figure: ' + kwText(j.genKw) + ' published less ' + kwText(q) + ' queued leaves ' + kwText(genLeft) + ', no more than the ' + kwText(j.loadKw) + ' load side');
      } else {
        sideSettled = true; queueNetted = true;
        m.flags.push('the load side sets the battery figure (' + kwText(j.loadKw) + '): the ' + kwText(q) + ' queued is generation, which still leaves ' + kwText(genLeft) + ' on that side, so nothing is subtracted');
      }
    }
    var net = pub == null ? null : Math.max(0, pub - (netted || sideSettled || q == null ? 0 : q));
    /* A restriction on new DER caps what the queue LEAVES (ACE: min(max(0,
       figure − pending), restriction)), never the figure before the queue.
       Where it binds, the restriction is the figure and the queue is already
       in it, so it is shown, never subtracted again. */
    if (m.capKw != null && mode !== 'load') {
      if (m.capNote && m.flags.indexOf(m.capNote) < 0) m.flags.push(m.capNote);
      if (net != null && net > m.capKw) {
        if (q != null && !netted) m.flags.push('the restriction binds: ' + kwText(pub) + ' published less ' + kwText(q) + ' queued leaves ' + kwText(net) + ', more than the ' + kwText(m.capKw) + ' restriction');
        pub = m.capKw; net = m.capKw; band = null; queueNetted = q != null;
        if (j.genKw != null) j.genKw = Math.min(j.genKw, m.capKw);
        if (j.storageKw != null) j.storageKw = Math.min(j.storageKw, m.capKw);
      }
    }
    var circuit = {
      id: m.id ? (m.id.length > 40 ? m.id.slice(0, 40) : m.id) : '',
      name: m.name || '', cell: m.cell || '', substation: m.sub || '', kv: m.kv,
      genKw: round(j.genKw), loadKw: round(j.loadKw), storageKw: round(j.storageKw),
      basis: j.basis, publishedKw: round(pub), queuedKw: q == null ? null : round(q), queueNetted: queueNetted,
      band: band,
      upstream: { transformerKw: round(m.upstream.transformerKw), bankKw: round(m.upstream.bankKw), substationKw: round(m.upstream.substationKw), pnode: m.upstream.pnode || null,
                  feederQueuedKw: context == null ? null : round(context) },
      distanceM: m.distanceM == null ? null : Math.round(m.distanceM),
      refreshed: m.refreshed || null, phase: m.phase || '', notes: m.flags.slice(0, 6),
      sides: sidesOf(m, j, genPublished, qmode),
      _net: net
    };
    /* a second name for the circuit and for its substation, and whether a battery profile exists, where the
       utility publishes them (ComEd): only then, so no other utility's answer changes shape */
    if (m.alias) circuit.alias = m.alias;
    if (m.subName) circuit.substationName = m.subName;
    if (m.profile) circuit.batteryProfile = m.profile;
    return circuit;
  });
  /* A two-sided source (generation and load, or charge and discharge): when
     some circuit at the point has both sides, one that has only one side
     here is listed but not judged as if it were the storage figure. */
  if (mode === 'storage' && circuits.some(function (c) { return c.storageKw != null; })) {
    circuits.forEach(function (c) {
      if (c.storageKw == null && c.publishedKw != null) {
        c.notes.push('only the ' + (c.basis === 'gen' ? 'generation' : 'load') + ' side of this circuit was found near the point');
        c.publishedKw = null; c.band = null; c._net = null;
      }
    });
  }
  circuits.sort(function (a, b) {
    var va = a.publishedKw != null ? 0 : 1, vb = b.publishedKw != null ? 0 : 1;
    if (va !== vb) return va - vb;
    var da = a.distanceM == null ? 0 : Math.round(a.distanceM / 10), db = b.distanceM == null ? 0 : Math.round(b.distanceM / 10);
    if (da !== db) return da - db;
    return (b._net || 0) - (a._net || 0);
  });
  circuits.forEach(function (c) {
    delete c._net;
    /* read without its shape (Dominion's lines): how near is the search box, never a distance */
    if (c.distanceM == null && ctx.radiusM && c.publishedKw != null) c.notes.unshift('a line passes within about ' + Math.round(ctx.radiusM) + ' m of this point; its exact distance is not read');
  });
  return circuits.slice(0, 12);
}

/* The circuit body POST /api/grid-verdict and the door's own GV.judge read.
   `opts.sizeOnLoad`: this utility's battery is sized on the load side (the
   door says so from the ONE list, listing-circuit.js LOAD_SIZED, which this
   file cannot read: that file reads this one). A battery question at a
   circuit that carries a load side then hands the engine that side and the
   generation side WHOLE, as sidesOf gives them (the figure, its own range,
   its own queue and that queue's rule, a restriction on new DER), and says
   `sized: 'load'`: the engine judges the load side and says the generation
   side after it (grid-verdict.js A BATTERY IS JUDGED ON THE LOAD SIDE,
   2026-12-29). The both-ways figure stays on the body as it was, for the
   engine to keep beside the judgement. A circuit with no load side here, a
   load or an export question, and a utility not on the list are unchanged. */
function body(entry, source, c, mode, opts) {
  if (!c) return null;
  var b = { utility: entry.display, id: c.id, substation: c.substation, publishedKw: c.publishedKw, queuedKw: c.queuedKw,
    queueNetted: c.queueNetted, basis: c.basis, band: c.band, addressResolved: !!(source && source.addressResolved),
    grain: (source && source.grainWords) || entry.grain, source: source ? source.label : entry.display, mode: mode || 'storage' };
  var sd = c.sides && typeof c.sides === 'object' ? c.sides : null;
  if (opts && opts.sizeOnLoad && b.mode === 'storage' && c.publishedKw != null && sd && sd.load && typeof sd.load.kw === 'number') {
    b.sized = 'load'; b.load = sd.load; b.gen = sd.gen || null;
    return b;
  }
  /* both published sides of a two-sided battery figure, so the verdict can say what the load side carries where
     the smaller side is short (grid-verdict.js BOTH SIDES SAID, 2026-12-29); only then, so no other body changes */
  if (c.basis === 'storage' && typeof c.loadKw === 'number' && typeof c.genKw === 'number') { b.loadKw = c.loadKw; b.genKw = c.genKw; }
  return b;
}
/* What a utility that may serve the point publishes, for the list the
   circuit step draws beside the answer: the status in words, the route it
   offers instead of a map, and the pages a person opens (its own page and,
   where it has one, its own address lookup). A candidate the registry does
   not know is said to be unresearched, never guessed. */
var SAYS = { verified: 'publishes hosting capacity', metadata: 'publishes a hosting capacity layer OMEGA has not proven',
  candidate: 'publishes a layer whose units OMEGA has not proven', account: 'publishes hosting capacity to registered users only',
  none: 'publishes no hosting capacity' };
function publication(entry) {
  if (!entry) return { status: 'unknown', says: 'not researched by OMEGA', route: null, link: null, check: null, verifiedAt: null };
  return { status: entry.status, says: SAYS[entry.status] || entry.status, route: entry.route || null,
    link: entry.viewerUrl ? { url: entry.viewerUrl, label: entry.viewerLabel || entry.display + '\'s page' } : null,
    check: entry.check ? { url: entry.check.url, label: entry.check.label } : null, verifiedAt: entry.verifiedAt || null };
}

/* GET ?coverage=1: who is covered and how, never a URL or a field. */
function coverage() {
  return ENTRIES.map(function (e) {
    return { key: e.key, display: e.display, states: e.states.slice(), status: e.status, type: e.type,
      grain: e.grain || null, publishes: { gen: !!(e.publishes && e.publishes.gen), load: !!(e.publishes && e.publishes.load), storage: !!(e.publishes && e.publishes.storage) },
      verifiedAt: e.verifiedAt };
  });
}

var GRAIN_WORDS = { circuit: "the utility's circuit at the address", 'grid-cell': 'the nearest published grid cell', 'service-point': 'the nearest service point',
  transformer: 'the nearest transformer point', 'line-section': 'the nearest line section', 'line-segment': 'the nearest line segment', parcel: 'the parcel' };

/* A figure kept from a utility under a registry older than this was worked
   out by a rule since corrected, so whoever keeps figures (the Site Finder's
   readings) asks it again. 2026-12-10.1: the generation queue came off the
   smaller side of a derived battery figure (Pepco, Delmarva, ACE). */
var REREAD = { pepco: '2026-12-10.1', delmarva: '2026-12-10.1', ace: '2026-12-10.1' };
module.exports = {
  REREAD: REREAD,
  VERSION: VERSION, VERIFIED_AT: VERIFIED_AT, AZ_VERIFIED_AT: AZ_VERIFIED_AT, TX_VERIFIED_AT: TX_VERIFIED_AT, PJM_VERIFIED_AT: PJM_VERIFIED_AT, PJM_STATES: PJM_STATES, STATES: STATES, MODES: MODES, ENTRIES: ENTRIES, NEVER: NEVER, DOE_ATLAS: DOE_ATLAS,
  SEASONS: SEASONS, GRAIN_WORDS: GRAIN_WORDS, STATE_BOX: STATE_BOX, SAYS: SAYS,
  STATIONS: STATIONS, stationQuery: stationQuery, stationsFrom: stationsFrom, stationWords: stationWords,
  byKey: byKey, byEia: byEia, statesAt: statesAt, forCandidate: forCandidate, layersFor: layersFor, batteryReads: batteryReads,
  arcgisQuery: arcgisQuery, comedQuery: comedQuery, comedHeaders: comedHeaders, envelioParcel: envelioParcel, envelioSidebar: envelioSidebar,
  webmapData: webmapData, resolveFromWebmap: resolveFromWebmap, edgeOf: edgeOf,
  normalize: normalize, body: body, coverage: coverage, publication: publication,
  _t: { num: num, kwString: kwString, toKw: toKw, band: band, list: list, kvOf: kvOf, dateOf: dateOf, distanceM: distanceM, envelope: envelope,
        readEnvelio: readEnvelio, partsOf: partsOf }
};
