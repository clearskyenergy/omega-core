/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   ═══════════════════════════════════════════════════════════════════════════
   api/_lib/design-quote.js — a customer proposal priced from an Omega Maximus
   drawing (the second source of a customer quote; the first is an Omega
   Prime project, api/_lib/customer-quote.js).

   PURE. No Firestore, no network, no clock it is not handed. It reads the
   SAVED drawing (projects/{id}.editorV2, the editor's own document) with the
   editor's own model, so the proposal and the editor count one way:

     the drawing    omega-editor-v2-doc.js   restore, summary, protection, pads
     the takeoff    omega-editor-v2-run.js   quantities (what Run posts)
     the cost       ./editor-cost.js         rollup (what /api/cost-rollup runs)

   WHAT IT MAKES
     system   what is on the drawing, read and never invented: batteries,
              solar, chargers, transformers and other gear, site protection,
              conduit. A size nobody entered is left out, never guessed.
     plan     a compact, SANITISED geometry the customer's page can draw with
              no editor code: the lot line, units at their true footprints,
              arrays, buildings, pads, fences and conduit runs, each a kind,
              a short label and points as lat/lng. Built key by key; capped
              in features and points; nothing else of the document crosses.
     cost     the roll-up's total as the cost record customer-quote.js prices
              from. Each division names the customer line it belongs to.
     scope    the three lines a customer reads, true for a mixed design.
     hash     what was priced: the takeoff's signature, the system and the
              plan. A drawing saved differently since is stale.

   WHAT THE CUSTOMER NEVER SEES
   The cost, its divisions, the contingency, the takeoff. view() names every
   key it returns (customer-quote.js content() calls it), and the points are
   stored FLAT ([lat, lng, lat, lng, …]): Firestore refuses an array inside
   an array.
   ═══════════════════════════════════════════════════════════════════════════ */
'use strict';
var crypto = require('crypto');
/* the editor's own files (browser files, CommonJS-exported; pure). The
   document model reads its geometry and its customer block as it loads, and
   the Run reads the document model off the same root. */
var G = require('../../omega-editor-v2-geom.js');
require('../../omega-editor-v2-assign.js');
var D = require('../../omega-editor-v2-doc.js');
var RUN = require('../../omega-editor-v2-run.js');
var EC = require('./editor-cost');

var MAX_ENTITIES = 5000;
/* the plan's caps: features of each kind, points a feature, points in all */
var CAP = { units: 150, arrays: 40, strips: 400, pads: 150, fences: 40, buildings: 80, runs: 150, outlines: 40, dots: 300,
  ringPts: 40, lotPts: 120, points: 3000, rows: 30, schedule: 40, reachFt: 60000 };
var PRICE_NOTE = 'Installed price for the scope above, as drawn on the site map. Equipment prices are confirmed when the order is placed.';
var NO_ORDER_NOTE = 'An approval of this proposal is recorded and you are told. No Omega Logic order is made automatically: this proposal is priced from a drawing with more than one kind of equipment, so the order is placed by your office.';

var UNIT_KEYS = ['bess', 'pcs', 'transformer', 'meter', 'poi', 'charger', 'panel', 'disco', 'ems', 'genset', 'pv', 'wind', 'racks', 'cooling', 'ups', 'substation', 'fuelcell'];
var TAG = { bess: 'B', transformer: 'T', charger: 'C', pcs: 'I', panel: 'S', meter: 'M', poi: 'P', disco: 'D', genset: 'G', ems: 'E' };
var KIND_NAME = { bess: 'Battery storage', pcs: 'PCS / inverter', transformer: 'Transformer', meter: 'Meter', poi: 'Point of interconnection', charger: 'EV charger',
  panel: 'Switchgear', disco: 'Disconnect', ems: 'Energy management system', genset: 'Generator', pv: 'Solar block', wind: 'Wind turbine', racks: 'Compute racks',
  cooling: 'Cooling plant', ups: 'UPS', substation: 'Substation', fuelcell: 'On-site generation', gear: 'Equipment' };
var MOUNT_NAME = { 'fixed-ground': 'ground mount', 'tracker-1ax': 'single-axis tracker', rooftop: 'rooftop', carport: 'carport' };

function fail(status, message) { var e = new Error(message); e.status = status; throw e; }
function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function str(v, max) { return typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max || 200) : ''; }
function num(v) { var n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() ? Number(v) : NaN); return isFinite(n) ? n : 0; }
function fin(v) { var n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() ? Number(v) : NaN); return isFinite(n) ? n : null; }
function r1(n) { return Math.round(n * 10) / 10; }
function n0(v) { var n = num(v); return n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 100 ? 1 : 0 }); }
function plural(n, one, many) { return n0(n) + ' ' + (n === 1 ? one : (many || one + 's')); }

/* ── the saved drawing ────────────────────────────────────────────────── */
function isDesign(project) {
  return !!project && project.editor === 'v2' && isObj(project.editorV2) && project.editorV2.schema === D.SCHEMA;
}
function docOf(project) {
  if (!isDesign(project)) fail(409, 'This project has no Omega Maximus drawing saved. Save the drawing in Omega Maximus, then open the proposal again.');
  var raw = project.editorV2, doc;
  if (Array.isArray(raw.entities) && raw.entities.length > MAX_ENTITIES) fail(413, 'This drawing is too large to price as one proposal.');
  /* the site point is the drawing's OWN: the document model gives a drawing
     without one a default point, and a plan must never be mapped there */
  var a = isObj(raw.anchor) ? raw.anchor : {}, lat = fin(a.lat), lng = fin(a.lng);
  if (lat == null || lng == null || Math.abs(lat) > 85 || Math.abs(lng) > 180) fail(409, 'This drawing has no site location. Find the site address in Omega Maximus, save the drawing, then open the proposal again.');
  try { doc = D.restore(raw); }
  catch (e) { fail(409, 'The saved Omega Maximus drawing could not be read. Open it in Omega Maximus, save it, then open the proposal again.'); }
  doc.entities = (Array.isArray(doc.entities) ? doc.entities : []).filter(function (e) { return isObj(e) && typeof e.type === 'string'; });
  doc.anchor = { lat: lat, lng: lng };
  return doc;
}

/* ── names ────────────────────────────────────────────────────────────── */
/* "DCFC 3" and "UPS B" are one kind of thing: the index a build gives each
   unit is dropped so they group */
function baseLabel(label) {
  var t = str(label, 60), m = /^(.*?)\s+(?:[A-Z]|\d{1,3})$/.exec(t);
  return m && m[1].length >= 2 && !/^level$/i.test(m[1]) ? m[1] : t;
}
function keyOf(e) { return UNIT_KEYS.indexOf(e.key) >= 0 ? e.key : 'gear'; }
function isDcfc(e) { return e.level === 'dcfc' || num(e.kw) >= 50; }
function modelOf(e) { return [str(e.mfr, 60), str(e.model, 80)].filter(Boolean).join(' '); }
/* A drawing names its gear the way a drafter does (PCS, POI, XFMR). A
   customer reads the proposal, so the short names are written out; any
   other label is the drawer's own and is kept as drawn. */
var PLAIN = { pcs: 'Power conversion system (inverter)', poi: 'Utility point of interconnection', xfmr: 'Transformer', swgr: 'Switchgear',
  mdp: 'Main distribution panel', ems: 'Energy management system', ups: 'Uninterruptible power supply (UPS)', m: 'Meter', disco: 'Disconnect' };
function unitName(e) {
  var k = keyOf(e);
  if (k === 'bess') return 'Battery storage';
  if (k === 'charger') return isDcfc(e) ? 'DC fast charger' : 'Level 2 charger';
  var label = baseLabel(e.label);
  if (label && Object.prototype.hasOwnProperty.call(PLAIN, label.toLowerCase())) return PLAIN[label.toLowerCase()];
  return label || KIND_NAME[k] || KIND_NAME.gear;
}
function sizeWords(e) {
  var kw = num(e.kw), kwh = num(e.kwh), k = keyOf(e);
  if (k === 'bess') return [kw > 0 ? n0(kw) + ' kW' : '', kwh > 0 ? n0(kwh) + ' kWh' : ''].filter(Boolean).join(' / ');
  if (k === 'pv') return kw > 0 ? n0(kw) + ' kW DC' : '';
  return kw > 0 ? n0(kw) + ' kW' : '';
}
function isUnit(e) { return e.type === 'equip' && e.key !== 'bollard' && num(e.w) > 0 && num(e.h) > 0 && fin(e.x) != null && fin(e.y) != null; }

/* the units, grouped: one row for every "same thing" on the drawing; tagAt
   is each unit's tag (B1, T1, C3 …) by its place in doc.entities */
function groupsOf(doc) {
  var by = {}, order = [], counters = {}, tagAt = [];
  doc.entities.forEach(function (e, i) {
    if (!isUnit(e)) return;
    var k = keyOf(e), name = unitName(e), size = sizeWords(e), model = modelOf(e), prefix = TAG[k] || 'X';
    counters[prefix] = (counters[prefix] || 0) + 1;
    var id = [k, name, size, model, r1(num(e.w)), r1(num(e.h))].join('|');
    if (!by[id]) { by[id] = { key: k, name: name, size: size, model: model, wFt: r1(num(e.w)), hFt: r1(num(e.h)), count: 0, prefix: prefix, ns: [] }; order.push(id); }
    by[id].count++; by[id].ns.push(counters[prefix]);
    tagAt[i] = prefix + counters[prefix];
  });
  return { list: order.map(function (id) { return by[id]; }), tagAt: tagAt };
}
/* B1, B2, B3, B7 → "B1–B3, B7" */
function tagRange(g) {
  var ns = g.ns.slice().sort(function (a, b) { return a - b; }), out = [], i = 0, j;
  while (i < ns.length) {
    j = i;
    while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
    out.push(g.prefix + ns[i] + (j > i ? '–' + g.prefix + ns[j] : ''));
    i = j + 1;
  }
  return out.length > 6 ? out.slice(0, 6).join(', ') + ', …' : out.join(', ');
}

/* ── the arrays, the runs, the lot ────────────────────────────────────── */
function arraysOf(doc) {
  var out = [];
  doc.entities.forEach(function (e) {
    if (e.type !== 'array') return;
    var lay = null;
    try { lay = D.arrayLayout(doc, e); } catch (err) { lay = null; }
    if (!lay || !lay.ok || !(lay.kw > 0)) return;
    var strips = stripsOf(lay.tables || []), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    strips.forEach(function (t) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x + t.w); y1 = Math.max(y1, t.y + t.h); });
    out.push({ extent: strips.length ? [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] : null, strips: strips, kw: lay.kw,
      modules: lay.kwSource === 'entered' ? 0 : (lay.moduleCount || 0), mount: MOUNT_NAME[lay.presetKey] || 'ground mount' });
  });
  return out;
}
/* the tables of a row that stand side by side, as one strip: an array reads
   as its rows, in a few hundred points instead of every table */
function stripsOf(tables) {
  var rows = {}, keys = [], out = [];
  tables.forEach(function (t) {
    if (!t || fin(t.x) == null || fin(t.y) == null || !(t.w > 0) || !(t.h > 0)) return;
    var k = String(Math.round(t.y * 10));
    if (!rows[k]) { rows[k] = []; keys.push(k); }
    rows[k].push(t);
  });
  keys.forEach(function (k) {
    var cur = null;
    rows[k].slice().sort(function (a, b) { return a.x - b.x; }).forEach(function (t) {
      if (cur && t.x - (cur.x + cur.w) <= t.w * 0.75) cur.w = t.x + t.w - cur.x;
      else { cur = { x: t.x, y: t.y, w: t.w, h: t.h }; out.push(cur); }
    });
  });
  return out;
}
function runsOf(doc) {
  var out = [];
  doc.entities.forEach(function (e) {
    if ((e.type !== 'conduit' && e.type !== 'trench') || !Array.isArray(e.pts) || e.pts.length < 2) return;
    out.push({ kind: e.type, pts: e.pts, ft: G.polylineLength(e.pts) });
  });
  return out;
}
/* the lot line: the largest closed shape on the Site layer (the editor's own
   rule, omega-editor-v2-buildable.js lotOf) */
function lotOf(doc) {
  var best = null, bestA = -1;
  doc.entities.forEach(function (e) {
    if ((e.type !== 'polygon' && e.type !== 'rect') || e.layer !== 'site') return;
    var b = G.boundsOf(e), a = (b.maxX - b.minX) * (b.maxY - b.minY);
    if (a > bestA) { bestA = a; best = e; }
  });
  return best;
}
function acresWords(sqft) { return sqft >= 43560 * 0.2 ? (Math.round(sqft / 43560 * 100) / 100).toLocaleString('en-US') + ' acres' : n0(Math.round(sqft)) + ' sq ft'; }

/* ── the system: what is on the drawing ───────────────────────────────── */
function systemOf(doc) {
  var s = D.summary(doc), prot = D.protection(doc), groups = groupsOf(doc).list, arrays = arraysOf(doc), runs = runsOf(doc), rows = [];
  var chargers = 0, dcfc = 0;
  doc.entities.forEach(function (e) { if (isUnit(e) && e.key === 'charger') { chargers++; if (isDcfc(e)) dcfc++; } });
  function unitRow(g) {
    var each = g.count > 1 && g.size ? ' each' : '';
    rows.push({ name: g.name + (g.model ? ' · ' + g.model : ''), qty: String(g.count), detail: g.size ? g.size + each : '' });
  }
  groups.filter(function (g) { return g.key === 'bess'; }).forEach(unitRow);
  /* the arrays, a row a mount */
  var mounts = {}, mOrder = [];
  arrays.forEach(function (a) { if (!mounts[a.mount]) { mounts[a.mount] = { kw: 0, n: 0, modules: 0 }; mOrder.push(a.mount); } mounts[a.mount].kw += a.kw; mounts[a.mount].n++; mounts[a.mount].modules += a.modules; });
  mOrder.forEach(function (m) {
    var a = mounts[m];
    rows.push({ name: 'Solar array, ' + m, qty: n0(r1(a.kw)) + ' kW DC', detail: [plural(a.n, 'array'), a.modules > 0 ? plural(a.modules, 'module') : ''].filter(Boolean).join(' · ') });
  });
  groups.filter(function (g) { return g.key === 'charger'; }).forEach(unitRow);
  groups.filter(function (g) { return g.key !== 'bess' && g.key !== 'charger'; }).forEach(unitRow);
  if (prot.pads > 0) rows.push({ name: 'Concrete equipment pad', qty: String(prot.pads), detail: prot.padSqFt > 0 ? n0(prot.padSqFt) + ' sq ft in all' : '' });
  if (prot.fences > 0) rows.push({ name: 'Security fence', qty: String(prot.fences), detail: [prot.fenceFt > 0 ? n0(prot.fenceFt) + ' ft' : '', prot.bollards > 0 ? plural(prot.bollards, 'bollard') : ''].filter(Boolean).join(' · ') });
  else if (prot.bollards > 0) rows.push({ name: 'Bollards', qty: String(prot.bollards), detail: '' });
  var loose = doc.entities.filter(function (e) { return e.type === 'equip' && e.key === 'bollard'; }).length;
  if (loose > 0) rows.push({ name: 'Bollards, placed singly', qty: String(loose), detail: '' });
  ['conduit', 'trench'].forEach(function (kind) {
    var list = runs.filter(function (r) { return r.kind === kind; }), ft = list.reduce(function (t, r) { return t + r.ft; }, 0);
    if (list.length && ft >= 1) rows.push({ name: kind === 'conduit' ? 'Conduit' : 'Trench', qty: n0(Math.round(ft)) + ' ft', detail: plural(list.length, 'run') + ' drawn' });
  });
  var sizes = { bessCount: s.bessCount || 0, bessKw: num(s.bessKw), bessKwh: num(s.bessKwh), solarKwDc: num(s.solarKwDc), arrayCount: arrays.length,
    moduleCount: arrays.reduce(function (t, a) { return t + a.modules; }, 0), chargerCount: chargers, dcfcCount: dcfc, level2Count: chargers - dcfc, chargerKw: num(s.chargerKw),
    gearCount: groups.reduce(function (t, g) { return t + (g.key !== 'bess' && g.key !== 'charger' ? g.count : 0); }, 0) };
  return { kind: 'design', title: titleOf(sizes), sizes: sizes, rows: rows.slice(0, CAP.rows), more: Math.max(0, rows.length - CAP.rows),
    protection: { pads: prot.pads || 0, padSqFt: prot.padSqFt || 0, fences: prot.fences || 0, fenceFt: prot.fenceFt || 0, bollards: (prot.bollards || 0) + loose } };
}
function titleOf(z) {
  var parts = [];
  if (z.bessKw > 0 || z.bessKwh > 0) parts.push([z.bessKw > 0 ? n0(z.bessKw) + ' kW' : '', z.bessKwh > 0 ? n0(z.bessKwh) + ' kWh' : ''].filter(Boolean).join(' / ') + ' battery storage');
  else if (z.bessCount > 0) parts.push('battery storage');
  if (z.solarKwDc > 0) parts.push(n0(z.solarKwDc) + ' kW DC solar');
  if (z.chargerCount > 0) parts.push(z.chargerCount + (z.level2Count === 0 ? ' DC fast' : z.dcfcCount === 0 ? ' Level 2' : ' EV') + (z.chargerCount === 1 ? ' charger' : ' chargers'));
  if (!parts.length) return 'Site design proposal';
  var last = parts.pop(), words = parts.length ? parts.join(', ') + ' and ' + last : last;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/* ── the plan: sanitised geometry, lat/lng, capped ────────────────────── */
function planOf(doc) {
  var a = doc.anchor, features = [], used = 0, dropped = 0, counts = {};
  function okPt(p) { return p && fin(p.x) != null && fin(p.y) != null && Math.abs(+p.x) <= CAP.reachFt && Math.abs(+p.y) <= CAP.reachFt; }
  /* [{x, y} feet] → [lat, lng, lat, lng, …], thinned to `max` points */
  function flat(pts, max, open) {
    var src = (pts || []).filter(okPt), n = src.length, out = [], i, p, q, take = Math.min(n, max);
    if (n !== (pts || []).length) return null;
    for (i = 0; i < take; i++) {
      p = src[take === n ? i : (open && i === take - 1 ? n - 1 : Math.floor(i * n / take))];
      q = G.ftToLatLng(+p.x, +p.y, a);
      out.push(+q.lat.toFixed(7), +q.lng.toFixed(7));
    }
    return out;
  }
  function add(kind, cap, pts, closed, more, max, quiet) {
    counts[kind] = (counts[kind] || 0) + 1;
    var ll = flat(pts, max || CAP.ringPts, !closed), need = closed ? 3 : 2;
    if (!ll || ll.length < need * 2) return null;
    if (counts[kind] > cap || used + ll.length / 2 > CAP.points) { if (!quiet) dropped++; return null; }
    used += ll.length / 2;
    var f = { kind: kind, label: '', closed: !!closed, ll: ll };
    Object.keys(more || {}).forEach(function (k) { f[k] = more[k]; });
    features.push(f);
    return f;
  }
  /* what matters most goes in first, so a cap never costs the lot line or a
     unit; the page draws by kind, not by this order */
  var lot = lotOf(doc), lotRing = lot ? G.ringOf(lot) : null;
  if (lotRing) add('lot', 1, lotRing, true, { label: 'Lot line', sqft: Math.round(G.area(lotRing)) }, CAP.lotPts);
  var tagAt = groupsOf(doc).tagAt;
  doc.entities.forEach(function (e, i) {
    if (!isUnit(e)) return;
    var c = G.ftToLatLng(+e.x, +e.y, a), k = keyOf(e);
    add('unit', CAP.units, G.rectCorners({ x: +e.x, y: +e.y, w: num(e.w), h: num(e.h), rot: num(e.rot) }), true,
      { label: str(unitName(e), 60), key: k, tag: str(tagAt[i], 8), dcfc: k === 'charger' ? isDcfc(e) : false,
        c: { lat: +c.lat.toFixed(7), lng: +c.lng.toFixed(7) }, wFt: r1(num(e.w)), hFt: r1(num(e.h)) });
  });
  /* an array is its extent (where its name goes) and, at the end, its rows */
  var arrays = arraysOf(doc).map(function (ar) {
    return { strips: ar.strips, f: ar.extent ? add('array', CAP.arrays, ar.extent, true, { label: 'Solar · ' + n0(r1(ar.kw)) + ' kW DC', kw: r1(ar.kw), fill: true }) : null };
  });
  doc.entities.forEach(function (e) {
    if (e.type !== 'equip') return;
    var pr = D.padRect(e);
    if (pr) add('pad', CAP.pads, G.rectCorners(pr), true, { label: 'Pad' });
  });
  var dots = [];
  doc.entities.forEach(function (e) {
    if (e.type === 'fence' && Array.isArray(e.pts) && e.pts.length >= 2) {
      var closed = e.closed !== false && e.pts.length >= 3;
      add('fence', CAP.fences, e.pts, closed, { label: 'Fence' });
      if (e.guard) { try { D.guardBollards(doc, e).forEach(function (p) { dots.push(p); }); } catch (err) { /* a guard whose units are gone carries none */ } }
    } else if (e.type === 'equip' && e.key === 'bollard') dots.push({ x: e.x, y: e.y });
  });
  doc.entities.forEach(function (e) {
    if (e.type !== 'obstruction') return;
    var ring = G.ringOf(e), b = isObj(e.building) ? e.building : null;
    if (ring) add(b ? 'building' : 'obstruction', CAP.buildings, ring, true, { label: b ? 'Building' : (str(e.label, 40) || 'Obstruction') });
  });
  runsOf(doc).forEach(function (r) { add(r.kind, CAP.runs, r.pts, false, { label: r.kind === 'conduit' ? 'Conduit' : 'Trench', ft: Math.round(r.ft) }); });
  doc.entities.forEach(function (e) {
    if (e === lot) return;
    if (e.type === 'setback') { var sr = G.ringOf(e); if (sr) add('setback', CAP.outlines, sr, true, { label: 'Setback' }); return; }
    if (e.layer !== 'site' || e.type === 'fence') return;
    if (e.type === 'line' && okPt(e.a) && okPt(e.b)) { add('outline', CAP.outlines, [e.a, e.b], false, {}); return; }
    var ring = G.ringOf(e);
    if (ring) add('outline', CAP.outlines, ring, true, {});
    else if (e.type === 'polyline' && Array.isArray(e.pts) && e.pts.length >= 2) add('outline', CAP.outlines, e.pts, false, {});
  });
  /* the rows last, so they never cost the plan anything else; an array
     whose rows do not all fit is drawn as its extent, filled */
  arrays.forEach(function (ar) {
    if (!ar.f) return;
    if ((counts.row || 0) + ar.strips.length > CAP.strips || used + ar.strips.length * 4 > CAP.points) return;
    ar.strips.forEach(function (t) { add('row', CAP.strips, [{ x: t.x, y: t.y }, { x: t.x + t.w, y: t.y }, { x: t.x + t.w, y: t.y + t.h }, { x: t.x, y: t.y + t.h }], true, {}, 4, true); });
    ar.f.fill = false;
  });
  var dotLl = flat(dots.filter(okPt).slice(0, CAP.dots), CAP.dots, true) || [];
  return { v: 1, anchor: { lat: +(+a.lat).toFixed(7), lng: +(+a.lng).toFixed(7) }, features: features, dots: dotLl, dropped: dropped + Math.max(0, dots.length - CAP.dots), schedule: scheduleOf(doc) };
}
/* what is on the site map, a row a kind of thing (the site map page's table) */
function scheduleOf(doc) {
  var rows = [], prot = D.protection(doc), lot = lotOf(doc), lotRing = lot ? G.ringOf(lot) : null, arrays = arraysOf(doc), runs = runsOf(doc);
  if (lotRing) rows.push({ tag: '', name: 'Lot line', size: acresWords(G.area(lotRing)), detail: 'The site boundary as drawn; not a survey' });
  var built = doc.entities.filter(function (e) { return e.type === 'obstruction'; });
  if (built.length) rows.push({ tag: '', name: 'Buildings and obstructions', size: String(built.length), detail: 'Existing structures the design keeps clear of' });
  arrays.forEach(function (ar, i) {
    if (i >= 8) return;
    rows.push({ tag: '', name: 'Solar array, ' + ar.mount, size: n0(r1(ar.kw)) + ' kW DC', detail: ar.modules > 0 ? plural(ar.modules, 'module') : '' });
  });
  if (arrays.length > 8) rows.push({ tag: '', name: 'Solar arrays', size: String(arrays.length - 8) + ' more', detail: '' });
  groupsOf(doc).list.forEach(function (g) {
    rows.push({ tag: tagRange(g), name: g.name + (g.model ? ' · ' + g.model : ''), size: n0(g.wFt) + ' × ' + n0(g.hFt) + ' ft', detail: [g.count > 1 ? g.count + ' units' : '', g.size ? g.size + (g.count > 1 ? ' each' : '') : ''].filter(Boolean).join(' · ') });
  });
  if (prot.pads > 0) rows.push({ tag: '', name: 'Concrete equipment pad', size: plural(prot.pads, 'pad'), detail: prot.padSqFt > 0 ? n0(prot.padSqFt) + ' sq ft in all' : '' });
  if (prot.fences > 0) rows.push({ tag: '', name: 'Security fence', size: prot.fenceFt > 0 ? n0(prot.fenceFt) + ' ft' : String(prot.fences), detail: prot.bollards > 0 ? 'With ' + plural(prot.bollards, 'bollard') : '' });
  ['conduit', 'trench'].forEach(function (kind) {
    var list = runs.filter(function (r) { return r.kind === kind; }), ft = list.reduce(function (t, r) { return t + r.ft; }, 0);
    if (list.length && ft >= 1) rows.push({ tag: '', name: kind === 'conduit' ? 'Conduit' : 'Trench', size: n0(Math.round(ft)) + ' ft', detail: plural(list.length, 'run') + ' drawn' });
  });
  return rows.slice(0, CAP.schedule);
}

/* ── what was priced ──────────────────────────────────────────────────── */
function hashOf(doc, system, plan) {
  var body = JSON.stringify([RUN.signature(doc), system || systemOf(doc), plan || planOf(doc)]);
  return 'design:' + crypto.createHash('sha256').update(body).digest('hex').slice(0, 24);
}
/* the saved drawing, read once: { doc, system, plan, hash } */
function read(project) {
  var doc = docOf(project), system, plan;
  /* a proposal is for a place: a drawing never given an address (a new one,
     or the editor's sample parcel) sits wherever the map happened to be */
  if (!siteOf(project, doc).address) fail(409, 'This drawing has no site address. Enter the site address in Omega Maximus (Site, then Find on the map), save the drawing, then open the proposal again.');
  try { system = systemOf(doc); plan = planOf(doc); }
  catch (e) { if (e && e.status) throw e; fail(409, 'The saved Omega Maximus drawing could not be read. Open it in Omega Maximus, save it, then open the proposal again.'); }
  return { doc: doc, system: system, plan: plan, hash: hashOf(doc, system, plan) };
}
/* the hash alone, null when the project has no readable drawing (a stale
   check must never throw) */
function hashFor(project) { try { return read(project).hash; } catch (e) { return null; } }

/* ── the site ─────────────────────────────────────────────────────────── */
function siteOf(project, doc) {
  project = project || {};
  function real(v) { var s = str(v, 400); return /^sample parcel$/i.test(s) ? '' : s; }
  var address = real(doc.address) || real(project.address), zip = str(doc.zip, 10), m;
  if (!zip) { m = /\b(\d{5})(?:-\d{4})?\s*(?:,?\s*(?:USA|United States))?\s*$/i.exec(address); zip = m ? m[1] : ''; }
  var grid = isObj(doc.grid) ? doc.grid : {}, el = isObj(doc.electrical) ? doc.electrical : {};
  var utility = isObj(grid.utility) ? str(grid.utility.display, 160) : '';
  if (!utility) utility = str(el.utility, 160);
  return { address: address, lat: doc.anchor.lat, lng: doc.anchor.lng, zip: zip, utility: utility, circuit: '' };
}
/* who the drawing was made for, to start the form with (the rep's own words
   on their own drawing; never read by the door) */
function customerOf(doc) {
  var as = isObj(doc.assignment) ? doc.assignment : {}, people = Array.isArray(as.stakeholders) ? as.stakeholders : [];
  var contact = people.filter(function (p) { return p && p.role === 'contact'; })[0] || {};
  return { name: str(contact.name, 120), company: str(as.customerName, 160) || str(contact.company, 160), email: str(contact.email, 254) };
}

/* ── the cost: the takeoff the Run posts, the roll-up /api/cost-rollup runs ── */
function quantitiesOf(doc, org) {
  var q = RUN.quantities(doc).cost;
  /* whose workspace is pricing (api/cost-rollup.js sets the caller's; here
     it is the project's own): never a body field */
  q.vendorOrg = org || null;
  return q;
}
function dollars(v) { return Math.round(num(v)) * 100; }
function costOf(rollup, input, at) {
  var t = (rollup && rollup.totals) || {}, total = dollars(t.total);
  if (!(total > 0)) fail(409, 'Nothing on this drawing is priced yet. Place a battery, a solar array or a charger in Omega Maximus, save the drawing, then open the proposal again.');
  var xfmr = num(t.xfmr);
  var parts = [
    ['bess', 'Battery storage', 'equipment', num(t.bess)],
    ['solar', 'Solar', 'equipment', num(t.solar) + num(t.nextnrg)],
    ['ev', 'EV charging', 'equipment', num(t.ev)],
    ['xfmr', 'Transformer', 'equipment', xfmr],
    ['other', 'Other equipment', 'equipment', num(t.dc) + num(t.bnz) + num(t.compute) + num(t.gen) + num(t.controller) + num(t.omegaCore)],
    ['site', 'Site equipment and installation', 'installation', Math.max(0, num(t.siteEq) - xfmr)],
    ['cont', 'Contingency', 'installation', num(t.cont)],
    ['indirect', 'Engineering, permits and commissioning', 'engineering', num(t.indirect)]
  ];
  var divisions = parts.filter(function (p) { return p[3] > 0; }).map(function (p) { return { id: p[0], name: p[1], group: p[2], baseCents: dollars(p[3]) }; });
  /* whole dollars a line, so the largest line takes what the rounding left:
     the lines the seller reads add up to the total exactly */
  var sum = divisions.reduce(function (s, d) { return s + d.baseCents; }, 0);
  if (divisions.length && sum !== total) {
    var big = divisions.reduce(function (b, d) { return d.baseCents > b.baseCents ? d : b; }, divisions[0]);
    if (big.baseCents + (total - sum) > 0) big.baseCents += total - sum;
  }
  var bench = !!(rollup && rollup.flags && rollup.flags.benchmarked);
  return { pricedBy: 'api/_lib/editor-cost', at: at ? new Date(at).toISOString() : '', input: input ? JSON.parse(JSON.stringify(input)) : null,
    totalCents: { lo: Math.min(total, dollars(t.low) || total), base: total, hi: Math.max(total, dollars(t.high) || total) }, subtotalCents: dollars(t.sub), upgradeCents: 0,
    divisions: divisions, estimateClass: 'screening',
    estimateClassPlain: 'A screening estimate from what is drawn' + (bench ? ', at benchmark rates where no price is on file' : '') + '. It is not a contractor’s bid: confirm equipment and installation prices before you commit to this total.',
    supplierNote: [num(t.contPctRound) > 0 ? 'Includes a ' + num(t.contPctRound) + '% contingency.' : '',
      num(t.indirect) > 0 ? '' : 'Engineering, permitting and the utility interconnection application are not a line in this estimate, so the proposal does not list them: cover them in your price and say so in the notes, or name them under exclusions.'].filter(Boolean).join(' ') };
}
/* doc + workspace → the server's cost */
function price(doc, org, at) {
  var q = quantitiesOf(doc, org);
  return costOf(EC.rollup(q), q, at);
}

/* ── the customer's three lines ───────────────────────────────────────── */
/* r: the composed record (design.system, pricing.groups, pricing.showGroupPrices);
   money: customer-quote.js money() */
function scope(r, money) {
  var sys = (r.design && r.design.system) || {}, z = sys.sizes || {}, p = r.pricing || {}, g = {}, prot = sys.protection || {};
  (p.groups || []).forEach(function (x) { g[x.key] = x.sellCents; });
  function amount(c) { return p.showGroupPrices && typeof c === 'number' && c > 0 ? money(c) : null; }
  var eq = [];
  if (z.bessCount > 0) eq.push((z.bessKw > 0 || z.bessKwh > 0 ? [z.bessKw > 0 ? n0(z.bessKw) + ' kW' : '', z.bessKwh > 0 ? n0(z.bessKwh) + ' kWh' : ''].filter(Boolean).join(' / ') + ' of ' : '') + 'battery energy storage');
  if (z.solarKwDc > 0) eq.push(n0(z.solarKwDc) + ' kW DC of solar');
  if (z.chargerCount > 0) eq.push(plural(z.chargerCount, 'EV charger'));
  var site = ['site and civil works', 'electrical installation'];
  if (prot.pads > 0) site.push(prot.pads === 1 ? 'the equipment pad' : 'the equipment pads');
  if (prot.fences > 0) site.push('the security fence' + (prot.bollards > 0 ? ' and bollards' : ''));
  else if (prot.bollards > 0) site.push('bollards');
  site.push('commissioning and energisation');
  var lines = [
    { key: 'equipment', name: 'Equipment as drawn on the site map' + (eq.length ? ': ' + eq.join(', ') : '') + (z.gearCount > 0 ? (eq.length ? ', with' : ':') + ' the electrical gear shown' : ''), amount: amount(g.equipment) },
    { key: 'installation', name: 'Installation: ' + site.join(', '), amount: amount(g.installation) }
  ];
  /* engineering is a line only when the estimate carries it: the drawing's
     roll-up prices it when it was entered, and a line with no cost behind
     it would promise work nobody priced (the seller is told, costOf) */
  if (g.engineering > 0) lines.push({ key: 'engineering', name: 'Engineering, permitting and commissioning', amount: amount(g.engineering) });
  return lines;
}

/* ── the customer's view of a stored design, key by key ───────────────── */
function llView(ll, max) {
  var out = [], i;
  if (!Array.isArray(ll)) return out;
  for (i = 0; i + 1 < ll.length && i < max * 2; i += 2) {
    if (typeof ll[i] !== 'number' || typeof ll[i + 1] !== 'number' || !isFinite(ll[i]) || !isFinite(ll[i + 1]) || Math.abs(ll[i]) > 90 || Math.abs(ll[i + 1]) > 180) return [];
    out.push(ll[i], ll[i + 1]);
  }
  return out;
}
var KINDS = ['lot', 'unit', 'array', 'row', 'pad', 'fence', 'building', 'obstruction', 'conduit', 'trench', 'setback', 'outline'];
function view(design) {
  design = isObj(design) ? design : {};
  var s = isObj(design.system) ? design.system : {}, z = isObj(s.sizes) ? s.sizes : {}, pr = isObj(s.protection) ? s.protection : {}, p = isObj(design.plan) ? design.plan : {}, a = isObj(p.anchor) ? p.anchor : {};
  var features = (Array.isArray(p.features) ? p.features : []).slice(0, 1200).map(function (f) {
    if (!isObj(f) || KINDS.indexOf(f.kind) < 0) return null;
    var ll = llView(f.ll, CAP.lotPts), out;
    if (ll.length < 4) return null;
    out = { kind: f.kind, label: str(f.label, 60), closed: f.closed === true, ll: ll };
    if (f.kind === 'unit') {
      out.key = UNIT_KEYS.indexOf(f.key) >= 0 ? f.key : 'gear'; out.tag = str(f.tag, 8); out.dcfc = f.dcfc === true;
      out.c = isObj(f.c) && fin(f.c.lat) != null && fin(f.c.lng) != null ? { lat: fin(f.c.lat), lng: fin(f.c.lng) } : null;
      out.wFt = fin(f.wFt); out.hFt = fin(f.hFt);
    }
    if (f.kind === 'array') { out.kw = fin(f.kw); out.fill = f.fill === true; }
    if (f.kind === 'conduit' || f.kind === 'trench') out.ft = fin(f.ft);
    if (f.kind === 'lot') out.sqft = fin(f.sqft);
    return out;
  }).filter(Boolean);
  return {
    kind: 'design', title: str(s.title, 200),
    sizes: { bessCount: num(z.bessCount), bessKw: num(z.bessKw), bessKwh: num(z.bessKwh), solarKwDc: num(z.solarKwDc), arrayCount: num(z.arrayCount), moduleCount: num(z.moduleCount),
      chargerCount: num(z.chargerCount), dcfcCount: num(z.dcfcCount), level2Count: num(z.level2Count), chargerKw: num(z.chargerKw), gearCount: num(z.gearCount) },
    rows: (Array.isArray(s.rows) ? s.rows : []).slice(0, CAP.rows).map(function (r) { r = isObj(r) ? r : {}; return { name: str(r.name, 160), qty: str(r.qty, 40), detail: str(r.detail, 200) }; }),
    more: num(s.more),
    protection: { pads: num(pr.pads), padSqFt: num(pr.padSqFt), fences: num(pr.fences), fenceFt: num(pr.fenceFt), bollards: num(pr.bollards) },
    plan: { v: num(p.v) || 1, anchor: fin(a.lat) != null && fin(a.lng) != null ? { lat: fin(a.lat), lng: fin(a.lng) } : null, features: features, dots: llView(p.dots, CAP.dots), dropped: num(p.dropped),
      schedule: (Array.isArray(p.schedule) ? p.schedule : []).slice(0, CAP.schedule).map(function (r) { r = isObj(r) ? r : {}; return { tag: str(r.tag, 60), name: str(r.name, 160), size: str(r.size, 60), detail: str(r.detail, 200) }; }) }
  };
}

module.exports = { CAP: CAP, PRICE_NOTE: PRICE_NOTE, NO_ORDER_NOTE: NO_ORDER_NOTE, MAX_ENTITIES: MAX_ENTITIES,
  isDesign: isDesign, docOf: docOf, read: read, hashFor: hashFor, systemOf: systemOf, planOf: planOf, scheduleOf: scheduleOf, hashOf: hashOf,
  siteOf: siteOf, customerOf: customerOf, quantitiesOf: quantitiesOf, costOf: costOf, price: price, scope: scope, view: view, titleOf: titleOf };
