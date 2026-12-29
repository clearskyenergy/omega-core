/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * The solar year is for the arrays AS DRAWN.
 *
 * 2026-12-29: Analyze's year-one kWh was for a second, denser layout of the
 * first array's outline (998 kW-DC on the sample where 603 are drawn), so
 * it matched neither the cost nor the value stack, both of which read the
 * drawing. The design now lays each array out with the drawing's own rule
 * (omega-editor-v2-geom.js layoutArray), for every array on the drawing.
 *
 * Every case below goes the way the editor's goes: the REAL browser request
 * (omega-editor-v2-solar.js payload), through JSON as a request body is,
 * into the REAL engine (api/_lib/solar-design.js). The kW-DC it answers
 * with must be the kW-DC the drawing's own summary shows, to the tenth.
 * Offline; nothing reaches the network.
 */
'use strict';
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '../..');
var G = require('../../omega-editor-v2-geom.js');
require('../../omega-editor-v2-assign.js');
var D = require('../../omega-editor-v2-doc.js');
require('../../omega-editor-v2-solar.js');
var Run = require('../../omega-editor-v2-run.js');
var An = require('../../omega-editor-v2-analyze.js');
var Solar = global.OmegaEditorV2Solar;
var Design = require('../../api/_lib/solar-design.js');
var Layout = require('../../api/_lib/solar-layout.js');
var CEC = require('../../api/_lib/solar-cec.js');
var Server = require('../_lib/editor-v2-server.js').create({ zip: '85201', state: 'AZ' });

var n = 0;
function check(cond, msg) { assert.ok(cond, msg); n++; }
function same(a, b) { return Math.abs(a - b) < 1e-9; }

var ANCHOR = { lat: 33.41541, lng: -111.83264 };
function blank() { return D.create({ name: 'Drawn check', address: '29 W Main St, Mesa, AZ 85201', anchor: ANCHOR }); }
function poly(pts, layer) { return { id: D.uid('e'), type: 'polygon', layer: layer || 'site', closed: true, pts: pts }; }
function box(x0, y0, x1, y1) { return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]; }
function arrayOn(doc, ring, fields) {
  var host = poly(ring), k;
  var a = { id: D.uid('e'), type: 'array', layer: 'array', boundaryId: host.id, mount: 'fixed-ground' };
  for (k in fields) if (fields.hasOwnProperty(k)) a[k] = fields[k];
  doc.entities.push(host, a);
  return a;
}
/* the request the browser sends, as the server receives it */
function ask(doc, extra) {
  var body = Solar.payload(doc), k;
  delete body.assumedHeight;
  for (k in (extra || {})) body[k] = extra[k];
  return Design.design(JSON.parse(JSON.stringify(body)));
}

/* ── 0. the module the drawing draws with IS the library's ──────────── */
var lib = CEC.moduleByKey(Design.DRAWN_MODULE);
check(lib.key === Design.DRAWN_MODULE && lib.watts === G.MODULE.watts, 'the drawing\'s module and the library\'s carry the same watts (' + lib.watts + ' W)');
var drawArea = (G.MODULE.widthMm / 1000) * (G.MODULE.heightMm / 1000);
check(Math.abs(lib.areaM2 - drawArea) / drawArea < 0.005, 'and the same frame, within half a percent (' + lib.areaM2 + ' m² and ' + drawArea.toFixed(3) + ' m²)');
check(G.arrayTilt('rooftop', 40) === 10 && G.arrayTilt('carport', 40) === 5 && G.arrayTilt('tracker-1ax', 40) === 0 &&
  G.arrayTilt('fixed-ground', 33.4) === 25 && G.arrayTilt('fixed-ground', 2) === 10 && G.arrayTilt('fixed-ground', 60) === 35, 'one tilt rule: the 3D view\'s');

/* ── 1. every kind of array: the year's kW-DC is the drawing's ───────── */
var LOT = box(0, 0, 420, 300);
var CASES = [
  ['a fixed ground array on a lot', function (d) { arrayOn(d, LOT, { setbackFt: 10 }); }],
  ['a fixed ground array with no fields at all', function (d) { arrayOn(d, LOT, {}); }],
  ['a rooftop array', function (d) { arrayOn(d, box(0, 0, 260, 140), { mount: 'rooftop', setbackFt: 3 }); }],
  ['a carport', function (d) { arrayOn(d, box(0, 0, 300, 200), { mount: 'carport' }); }],
  ['a tracker field', function (d) { arrayOn(d, box(0, 0, 500, 900), { mount: 'tracker-1ax' }); }],
  ['an L-shaped lot', function (d) { arrayOn(d, [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 120 }, { x: 160, y: 120 }, { x: 160, y: 360 }, { x: 0, y: 360 }], {}); }],
  ['a typed ground coverage and setback', function (d) { arrayOn(d, LOT, { gcr: 0.55, setbackFt: 25 }); }],
  ['a typed table size', function (d) { arrayOn(d, LOT, { tableW: 28, tableH: 15 }); }],
  ['a kW-DC target that stops the fill', function (d) { arrayOn(d, LOT, { maxKwDc: 250 }); }],
  ['a kW-DC figure typed by hand', function (d) { arrayOn(d, LOT, { kwOverride: 412.34 }); }],
  ['fields held as text and as null', function (d) { arrayOn(d, LOT, { gcr: '0.5', setbackFt: null, maxKwDc: null }); }],
  ['a field that is not a number', function (d) { arrayOn(d, LOT, { gcr: NaN, tableW: 'wide' }); }],
  ['an array that is its own shape', function (d) { d.entities.push({ id: D.uid('e'), type: 'array', layer: 'array', closed: true, pts: box(40, 40, 380, 260), mount: 'fixed-ground' }); }],
  ['a building on the lot', function (d) {
    arrayOn(d, LOT, {});
    d.entities.push({ id: D.uid('e'), type: 'obstruction', layer: 'site', closed: true, pts: box(150, 100, 250, 190), building: { heightFt: 29 } });
  }],
  ['an obstruction on a layer switched off', function (d) {
    arrayOn(d, LOT, {});
    d.layers.push({ id: 'hidden', name: 'Hidden', visible: false });
    d.entities.push({ id: D.uid('e'), type: 'obstruction', layer: 'hidden', closed: true, pts: box(150, 100, 250, 190), heightFt: 20 });
  }],
  ['two arrays and a solar block', function (d) {
    arrayOn(d, LOT, {});
    arrayOn(d, box(500, 0, 760, 140), { mount: 'rooftop' });
    d.entities.push({ id: D.uid('e'), type: 'equip', layer: 'equipment', key: 'pv', label: 'Solar PV', x: 800, y: 20, w: 20, h: 12, rot: 0, kw: 75.25 });
  }],
  ['a ground array, a carport and a tracker field', function (d) {
    arrayOn(d, LOT, {});
    arrayOn(d, box(500, 0, 800, 200), { mount: 'carport' });
    arrayOn(d, box(900, 0, 1400, 900), { mount: 'tracker-1ax' });
  }]
];
CASES.forEach(function (c) {
  var doc = blank();
  c[1](doc);
  var s = D.summary(doc);
  var rep = ask(doc);
  check(s.solarKwDc > 0, c[0] + ': the drawing shows solar (' + s.solarKwDc + ' kW-DC)');
  check(rep.ok === true && rep.basis === 'drawing', c[0] + ': the design runs on the drawing');
  check(rep.summary.drawnKwDc === s.solarKwDc, c[0] + ': it read the drawing\'s own ' + s.solarKwDc + ' kW-DC (read ' + rep.summary.drawnKwDc + ')');
  check(rep.summary.kwDc === s.solarKwDc && rep.summary.asDrawn === true, c[0] + ': the year is for that kW-DC (' + rep.summary.kwDc + ')');
  check(Math.abs(rep.summary.acKwh - rep.summary.specificYield * rep.summary.kwDc) < 0.06 * rep.summary.kwDc + 1,
    c[0] + ': year-one kWh is the yield times the drawn kW-DC');
  check(rep.summary.tables === s.tableCount, c[0] + ': and counts the drawing\'s ' + s.tableCount + ' tables');
  var perArray = rep.arrays.reduce(function (sum, a) { return sum + a.acKwh; }, 0);
  check(Math.abs(perArray - rep.summary.acKwh) < 0.2 * rep.arrays.length + 0.2, c[0] + ': the arrays add up to the year');
  check(rep.text.indexOf('As drawn: ' + s.solarKwDc.toFixed(1) + ' kW-DC on the drawing') >= 0, c[0] + ': the report says "As drawn" with the figure');
});

/* ── 2. it is the drawing's layout, not a second one ────────────────── */
var one = blank();
var arr = arrayOn(one, LOT, {});
var lay = D.arrayLayout(one, arr);
var rep1 = ask(one);
check(rep1.summary.placed === lay.moduleCount && rep1.summary.tables === lay.tableCount, 'the modules counted are the drawing\'s (' + lay.moduleCount + ' on ' + lay.tableCount + ' tables)');
check(rep1.summary.gcr === lay.gcr && rep1.summary.pitchFt === lay.pitchFt && rep1.summary.setbackFt === lay.setbackFt, 'with the drawing\'s ground coverage, row pitch and setback');
check(rep1.summary.tilt === G.arrayTilt('fixed-ground', ANCHOR.lat) && rep1.summary.azimuth === 180, 'at the tilt the 3D view draws, facing due south as the rows are drawn');
/* the ENERGY is run on the drawn capacity, not on what the string plan
   happens to string: plane-of-array kWh is the site's insolation times the
   drawn kW-DC */
var insolation = rep1.monthly.reduce(function (sum, m) { return sum + m.poaKwhM2; }, 0);
var rounding = 0.06 * 12 * lay.kw;
var strungKw = rep1.summary.modules * lib.watts / 1000;
check(rep1.summary.unstrung > 0 && strungKw < lay.kw, 'on this lot the string plan leaves ' + rep1.summary.unstrung + ' modules unstrung (' + strungKw + ' kW strung of ' + lay.kw + ' drawn)');
check(Math.abs(rep1.lossTree[0].kwh - insolation * lay.kw) < rounding, 'the year starts from the insolation on the ' + lay.kw + ' kW-DC drawn');
check(Math.abs(rep1.lossTree[0].kwh - insolation * strungKw) > rounding, 'and not from the kW the string plan strung');
check(/left unstrung by the string plan/.test(rep1.text) && rep1.assumptions.some(function (a) { return /unstrung/.test(a); }), 'the report and the assumptions say modules are left unstrung');
var repack = Layout.layout({ boundary: LOT, mount: 'fixed-ground', module: lib, lat: ANCHOR.lat, lon: ANCHOR.lng });
check(repack.kwDc !== lay.kw, 'a second layout of the same outline is a different array (' + repack.kwDc + ' kW-DC against ' + lay.kw + ' drawn)');
var asOutline = Design.design({ lat: ANCHOR.lat, lon: ANCHOR.lng, boundary: LOT, mount: 'fixed-ground' });
check(asOutline.ok && asOutline.basis !== 'drawing' && asOutline.summary.kwDc !== lay.kw, 'which is what the outline road still answers with, for an outline with nothing drawn');
check(rep1.assumptions.some(function (a) { return /The layout is the drawing's/.test(a) && a.indexOf(lay.kw + ' kW-DC') >= 0; }), 'the assumptions say the layout is the drawing\'s');
check(!rep1.hours && JSON.stringify(rep1).indexOf('"tables":[') < 0 && JSON.stringify(rep1).indexOf('"samples"') < 0, 'the answer ships no table corners and no 8,760');

/* a hidden obstruction is off for the layout AND for the shade */
var hid = blank();
arrayOn(hid, LOT, {});
hid.layers.push({ id: 'hidden', name: 'Hidden', visible: false });
hid.entities.push({ id: D.uid('e'), type: 'obstruction', layer: 'hidden', closed: true, pts: box(150, 100, 250, 190), heightFt: 60 });
check(Solar.payload(hid).exclusions.length === 0 && ask(hid).summary.acKwh === rep1.summary.acKwh, 'an obstruction on a layer switched off is off for the tables and for the shade alike');
/* a building's own height is the height the shade reads */
var bld = blank();
arrayOn(bld, LOT, {});
bld.entities.push({ id: D.uid('e'), type: 'obstruction', layer: 'site', closed: true, pts: box(150, -90, 250, -20), building: { heightFt: 29 } });
var sent = Solar.payload(bld);
check(sent.exclusions.length === 1 && sent.exclusions[0].heightFt === 29 && sent.assumedHeight === false, 'a building is sent at the height its source gave, not at an assumed 15 ft');

/* ── 3. when the year does NOT cover the drawing, it says so ────────── */
/* another module on the same tables */
var other = ask(one, { moduleKey: 'qcells-675' });
check(other.ok && other.summary.drawnKwDc === lay.kw && other.summary.kwDc !== lay.kw && other.summary.asDrawn === false, 'another module on the same tables is another kW-DC (' + other.summary.kwDc + '), and the answer keeps the drawing\'s ' + lay.kw + ' beside it');
check(other.assumptions.some(function (a) { return /The drawing counts its kW-DC with the 640 W module/.test(a); }) && /This report covers/.test(other.text), 'and the report says why');
/* a module the inverter cannot string is refused in the stringer's own words */
var thin = ask(one, { moduleKey: 'firstsolar-550' });
check(thin.ok === false && /string length/.test(thin.reason) && thin.drawnKwDc === lay.kw, 'a module the inverter cannot string is refused with the reason, and the drawing\'s figure stays on the answer');
/* an array the design cannot string is named, never dropped in silence */
var small = blank();
arrayOn(small, LOT, {});
var tiny = arrayOn(small, box(600, 0, 646, 36), { setbackFt: 0 });
var tinyKw = D.arrayLayout(small, tiny).kw;
var mixed = ask(small);
var ssum = D.summary(small);
check(tinyKw > 0 && mixed.ok && mixed.left.length === 1 && mixed.left[0].kwDc === tinyKw, 'an array too small for one string (' + tinyKw + ' kW-DC) is listed as left out');
check(mixed.summary.drawnKwDc === ssum.solarKwDc && mixed.summary.asDrawn === false && same(Math.round((mixed.summary.kwDc + tinyKw) * 10) / 10, ssum.solarKwDc), 'the year covers the rest, and the drawing\'s total stays beside it');
check(mixed.assumptions.some(function (a) { return a.indexOf('is not in this year') >= 0; }), 'the assumptions name it');
var alone = blank();
arrayOn(alone, box(600, 0, 646, 36), { setbackFt: 0 });
var refused = ask(alone);
check(refused.ok === false && /string/.test(refused.reason) && refused.drawnKwDc === tinyKw, 'alone, it is refused with the reason and the drawing\'s figure');
/* an array too small for one table is nothing on the drawing and nothing in the year */
var none = blank();
arrayOn(none, LOT, {});
arrayOn(none, box(600, 0, 610, 8), {});
check(D.summary(none).solarKwDc === lay.kw && ask(none).summary.kwDc === lay.kw && ask(none).left.length === 0, 'an array that holds no table counts for nothing, as on the drawing');
/* a solar block alone still has a year */
var blk = blank();
blk.entities.push({ id: D.uid('e'), type: 'equip', layer: 'equipment', key: 'pv', label: 'Solar PV', x: 20, y: 20, w: 20, h: 12, rot: 0, kw: 250 });
var blockRep = ask(blk);
check(D.summary(blk).solarKwDc === 250 && blockRep.ok && blockRep.summary.kwDc === 250 && blockRep.arrays[0].kwSource === 'block', 'a solar block placed as equipment is in the year at its own kW');
check(blockRep.assumptions.some(function (a) { return /placed as equipment, with no rows drawn/.test(a); }), 'and the assumptions say its rows and shade are not read');
/* a figure typed by hand is said to be */
var typed = blank();
arrayOn(typed, LOT, { kwOverride: 412.34 });
var typedRep = ask(typed);
check(typedRep.summary.kwDc === 412.3 && typedRep.arrays[0].kwSource === 'entered' && typedRep.assumptions.some(function (a) { return /typed by hand/.test(a); }), 'a kW-DC typed by hand is the year\'s, and the report says it was typed');
/* too many arrays is a refusal, not a slow request */
var many = { lat: ANCHOR.lat, lon: ANCHOR.lng, arrays: [] };
for (var i = 0; i <= Design.MAX_ARRAYS; i++) many.arrays.push({ boundary: LOT });
check(Design.design(many).ok === false && /arrays/.test(Design.design(many).reason), 'more arrays than the design runs at once is refused in words');
check(Design.design({ arrays: [{ boundary: LOT }] }).ok === false, 'no site point is refused');

/* ── 4. nothing drawn: an outline's potential is never the project's year ── */
var empty = blank();
empty.entities.push(poly(LOT));
var outlineBody = Solar.payload(empty);
check(!outlineBody.arrays && outlineBody.boundary && outlineBody.boundary.length === 4, 'with nothing drawn the largest outline is sent, as an outline');

/* ── 5. Run's road, on the real engines ─────────────────────────────── */
global.fetch = function (url, init) {
  return Server.answer(url, JSON.parse((init && init.body) || '{}')).then(function (r) {
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: function () { return Promise.resolve(r.json); } };
  });
};
global.OmegaEditorV2Auth = { idToken: function () { return Promise.resolve('offline'); } };
var site = blank();
arrayOn(site, LOT, {});
arrayOn(site, box(500, 0, 760, 140), { mount: 'rooftop' });
site.entities.push({ id: D.uid('e'), type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS', x: 40, y: 330, w: 20, h: 8, rot: 0, kw: 500, kwh: 1000 });
var shown = D.summary(site).solarKwDc;

Solar.design(empty).then(function (r0) {
  check(r0.ok === false && /Draw an array/.test(r0.error), 'Run puts no year on a project with nothing drawn');
  return Run.run(site);
}).then(function (out) {
  var sd = out.fields.solarDesign;
  var solarCall = Server.calls.filter(function (c) { return c.path === '/api/solar-design'; })[0];
  var vsCall = Server.calls.filter(function (c) { return c.path === '/api/value-stack'; })[0];
  var costCall = Server.calls.filter(function (c) { return c.path === '/api/cost-rollup'; })[0];
  check(sd && sd.basis === 'drawing' && sd.kwDc === shown && sd.drawnKwDc === shown && sd.asDrawn === true, 'Run\'s solar year is for the ' + shown + ' kW-DC on the drawing');
  check(solarCall.body.arrays.length === 2 && !solarCall.body.boundary, 'both arrays were sent, as arrays');
  check(vsCall.body.solarKw === shown && costCall.body.solarKwDc === shown, 'the cost, the value stack and the year read the same kW-DC');
  check(sd.arrays.length === 2 && sd.arrays[0].id && sd.arrays[0].specificYield > 0 && !out.notes.solar, 'each array\'s own year is kept, and there is nothing to explain');
  check(JSON.stringify(sd).length < 2000, 'what the project keeps is small (' + JSON.stringify(sd).length + ' bytes)');

  /* Analyze: a year for the drawing as it stands, or words that say it is not */
  var ok = An.solarBasis(sd, shown);
  check(ok.match === true && ok.text === 'For the ' + shown + ' kW-DC on the drawing, as drawn.', 'Analyze says the year is for the drawing, as drawn');
  var moved = An.solarBasis(sd, shown + 120);
  check(moved.match === false && /Run the solar design again/.test(moved.text), 'a drawing changed since is said to have changed');
  var old = An.solarBasis({ kwDc: 998.4, acKwh: 1, specificYield: 1 }, 603);
  check(old.match === false && /laid the outline out again/.test(old.text) && /998.4/.test(old.text) && /603/.test(old.text), 'a year kept from before this fix is named for what it is, with both figures');
  var part = An.solarBasis({ basis: 'drawing', kwDc: 500, drawnKwDc: 505.1, left: [{ name: 'Array 2', kwDc: 5.1 }] }, 505.1);
  check(part.match === false && /covers 500 of the 505.1/.test(part.text) && /Array 2/.test(part.text), 'a year that covers part of the drawing says which part it leaves out');

  /* a run that covers part of the drawing tells Run why */
  return Solar.design(small);
}).then(function (r) {
  check(r.ok === true && r.meta.asDrawn === false && /is not in it/.test(r.note), 'Run is told, in a sentence, when the year leaves an array out');
  /* a server that does not answer is said not to have answered */
  global.fetch = function () { return Promise.reject(new Error('offline')); };
  return Solar.design(site);
}).then(function (r) {
  check(r.ok === false && /did not answer/.test(r.error), 'a solar design that does not answer says so');

  /* ── 6. where the rule lives ──────────────────────────────────────── */
  var client = fs.readFileSync(path.join(ROOT, 'omega-editor-v2-solar.js'), 'utf8');
  var engine = fs.readFileSync(path.join(ROOT, 'api/_lib/solar-design.js'), 'utf8');
  var docjs = fs.readFileSync(path.join(ROOT, 'omega-editor-v2-doc.js'), 'utf8');
  var three = fs.readFileSync(path.join(ROOT, 'omega-editor-v2-3d.js'), 'utf8');
  check(engine.indexOf("require('../../omega-editor-v2-geom.js')") >= 0 && /G\.layoutArray\(/.test(engine), 'the engine reads the drawing\'s own layout rule, by a literal require the deploy traces');
  check(/G\.layoutArray\(ring, exclusions\(doc\), arrayEnt\)/.test(docjs), 'which is the rule the editor draws with');
  var drawnRoad = engine.slice(engine.indexOf('function drawnOne'), engine.indexOf('function combine'));
  check(drawnRoad.indexOf('Layout.layout(') < 0 && drawnRoad.indexOf('Layout.optimize(') < 0, 'the drawing\'s road never packs or re-aims an array');
  check(client.indexOf('fillTables') < 0 && client.indexOf('layoutArray') < 0 && !/specificYield\s*\*/.test(client), 'the browser file lays out nothing and computes no energy');
  check(/G\.arrayTilt\(mount, lat\)/.test(three) && /designYield\(doc, e\.id, lay\.kw\)/.test(three), 'the 3D view reads the one tilt rule, and the design\'s year for an array as drawn');
  console.log('tsolardrawn: ' + n + ' checks passed');
}).catch(function (e) { console.error(e && e.stack || e); process.exit(1); });
