/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * tbatterymap.js — ComEd's battery map on the Site Finder (2026-12-31).
 *
 * Holds what the four views promise (omega-comed-layers.js, M.battery):
 *   1. each asks the right layer, and only the two whole-territory views ask without a box;
 *   2. the four bands, with "not published" never coloured as a zero;
 *   3. a shape's record prints both of ComEd's sides under ComEd's names, a blank as "Not reported";
 *   4. a point finds the finest view first and the largest feeder first, through a hole as outside,
 *      and the shapes take no mouse events (the listing dots' canvas lies over them);
 *   5. an answer that comes after the view moved, or after the switch went off, draws nothing;
 *      a cut answer and a failed one are said.
 *
 *   node scripts/tests/tbatterymap.js
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var ROOT = path.join(__dirname, '..', '..');
var asks = [], drawn = [], zoom = 13, west = -87.70;
function XHR() {}
XHR.prototype.open = function (m, u) { this.url = u; };
XHR.prototype.send = function () { asks.push(this); };
XHR.prototype.answer = function (j, status) { this.readyState = 4; this.status = status || 200; this.responseText = JSON.stringify(j); this.onreadystatechange(); };
var panes = {}, map = {
  getPane: function (p) { return panes[p]; }, createPane: function (p) { panes[p] = { style: {} }; }, getZoom: function () { return zoom; },
  getBounds: function () { return { getSouth: function () { return 41.75; }, getNorth: function () { return 41.85; }, getWest: function () { return west; }, getEast: function () { return west + 0.15; } }; },
  removeLayer: function (g) { drawn = drawn.filter(function (x) { return x !== g; }); }, hasLayer: function () { return false; }
};
var L = { layerGroup: function () { return { polys: [], addLayer: function (p) { this.polys.push(p); }, addTo: function () { drawn.push(this); } }; },
  polygon: function (ll, o) { return { ll: ll, options: o }; } };
var win = {}, ctx = { window: win, L: L, XMLHttpRequest: XHR, document: {}, console: console };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'omega-comed-layers.js'), 'utf8'), ctx);
var M = win.OmegaComEdLayers.init(map);
function sq(x, y, r) { return [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]]; }
function feat(id, kw, rings, more) { var a = { FDR: id, BESS_HC: kw }; Object.keys(more || {}).forEach(function (k) { a[k] = more[k]; }); return { attributes: a, geometry: { rings: rings } }; }

/* 1 */
var said = {};
M.battery('twp', true, function (n, e, cut) { said.twp = [n, e, cut]; });
assert.ok(/\/71\/query/.test(asks[0].url) && !/geometry=/.test(asks[0].url), 'townships: layer 71, the whole territory');
asks[0].answer({ features: [feat('T1', 5000, [sq(-87.62, 41.80, 0.05)])] });
assert.deepStrictEqual([said.twp[0], said.twp[2]], [1, false]);
M.battery('big', true, function () {});
assert.ok(/\/75\/query/.test(asks[1].url) && /BESS_HC%3E1000/.test(asks[1].url) && !/geometry=/.test(asks[1].url), 'over 1,000 kW: layer 75, the whole territory');
asks[1].answer({ features: [] });
M.battery('sec', true, function () {});
assert.ok(/\/72\/query/.test(asks[2].url) && /geometry=/.test(asks[2].url), 'sections: layer 72, the view');
asks[2].answer({ features: [] });
M.battery('feeders', true, function (n, e, cut) { said.f = [n, e && e.message, cut]; });
assert.ok(/\/75\/query/.test(asks[3].url) && /where=1%3D1/.test(asks[3].url) && /geometry=/.test(asks[3].url), 'every feeder: layer 75, the view');

/* 5: the view moves before the first answer; the late one is dropped */
west = -87.60; M.refreshBattery(function (v, n, e, cut) { if (v === 'feeders') said.f = [n, e && e.message, cut]; });
assert.strictEqual(asks.length, 6, 'only the two views of the screen ask again'); asks[4].answer({ features: [] });
asks[3].answer({ features: [feat('LATE', 1, [sq(-87.62, 41.80, 0.01)])] });
assert.ok(!said.f, 'the late answer says nothing');
asks[5].answer({ exceededTransferLimit: true, features: [
  feat('SMALL', 0, [sq(-87.62, 41.80, 0.01)], { EV_HC_kW: 430, PV_HC_kW: 0, FDR_Q: 4896, FDR_N: 'F1', SS: 'STA11', SS_N: 'S0520', FDR_BP: 'Yes', Queue_RD: '11/24/2026' }),
  feat('LARGE', 900, [sq(-87.62, 41.80, 0.01)]),
  feat('RING', 9000, [sq(-87.62, 41.80, 0.02), sq(-87.62, 41.80, 0.015)])] });
assert.deepStrictEqual(said.f, [3, null, true], 'a cut answer is said');

/* 2 */
assert.deepStrictEqual([0, 499.9, 500, 999.99, 1000, 1999, 2000].map(M.batteryColor), ['#C62828', '#C62828', '#EF6C00', '#EF6C00', '#FFD700', '#FFD700', '#327D2E']);
assert.strictEqual(M.batteryColor(null), '#9aa7b4', 'not published is not a zero');

/* 3 */
var rec = {}; M.batteryDetails('feeders', { FDR: 'Y1951', BESS_HC: 0, PV_HC_kW: 0, EV_HC_kW: 430, FDR_Q: 4896 }).forEach(function (r) { rec[r[0]] = r[1]; });
assert.strictEqual(rec['Estimated Net Load Capacity'], '430 kW'); assert.strictEqual(rec['Estimated Net Generation Capacity'], '0 kW');
assert.strictEqual(rec['Feeder DER in Queue'], '4,896 kW'); assert.strictEqual(rec['Substation'], 'Not reported');
var blank = {}; M.batteryDetails('twp', { ASSET_NAME: '295', BESS_HC: 0, PV_HC_kW: null }).forEach(function (r) { blank[r[0]] = r[1]; });
assert.strictEqual(blank['Township ID'], '295'); assert.strictEqual(blank['Estimated Net Generation Capacity'], 'Not reported');
assert.strictEqual(M.batteryTitle({ BESS_HC: 0 }), 'No feeder assigned | 0 kW');

/* 4 */
function ids(lat, lon) { return M.batteryHit(lat, lon).map(function (h) { return h.view + ':' + h.a.FDR; }).join(' '); }
assert.strictEqual(ids(41.80, -87.62), 'feeders:LARGE feeders:SMALL', 'the feeder before the township, the larger first, a hole is outside');
assert.strictEqual(ids(41.80, -87.637), 'feeders:RING'); assert.strictEqual(ids(41.84, -87.62), 'twp:T1'); assert.strictEqual(ids(41.0, -87.62), '');
drawn.forEach(function (g) { g.polys.forEach(function (p) { assert.strictEqual(p.options.interactive, false); }); });

/* 5: zoomed out, refused, and off */
zoom = 9; M.refreshBattery(function (v, n) { said[v] = n; });
assert.strictEqual(said.feeders, -1); assert.strictEqual(said.sec, -1); assert.strictEqual(said.twp, 1, 'the whole-territory views stay');
zoom = 13; M.battery('sec', false); M.battery('feeders', true, function (n, e) { said.err = e && e.message; });
asks[asks.length - 1].answer({ error: { code: 403 } }); assert.ok(/403/.test(said.err), 'a refusal is an error, not an empty map');
M.battery('feeders', true, function () { said.off = 'answered'; }); var last = asks[asks.length - 1]; M.battery('feeders', false);
last.answer({ features: [feat('X', 1, [sq(-87.62, 41.80, 0.01)])] }); assert.ok(!said.off, 'switched off, an answer draws nothing');
M.battery('twp', false); M.battery('big', false); assert.strictEqual(M.batteryOn(), false); assert.strictEqual(drawn.length, 0, 'nothing is left on the map');
console.log('battery map: four views, bands, records, hits and late answers hold');
