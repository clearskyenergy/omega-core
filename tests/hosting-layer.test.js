/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   The published hosting capacity map outside ComEd, for a map view
   (api/_lib/hosting-layer.js, api/hosting-layer.js): which utilities are
   asked, how a published feature becomes a drawn row, and what the page is
   told. The network is a stand-in; the registry and its readers are real. */
'use strict';
var test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
var HL = require('../api/_lib/hosting-layer'), HS = require('../api/_lib/hosting-sources'), LC = require('../api/_lib/listing-circuit');
var DOOR = require('../api/hosting-layer.js')._helpers;

var ROCKVILLE = { s: 39.06, w: -77.19, n: 39.11, e: -77.11, z: 13 }, COLUMBUS = { s: 39.99, w: -82.92, n: 40.04, e: -82.84, z: 13 };
function deps(answer) { var asked = []; return { asked: asked, now: Date.now, db: function () { return null; }, fetchJson: function (u) { asked.push(u); return Promise.resolve().then(function () { return answer(u); }); } }; }

test('a view: a finite box, never wider than the layer draws', function () {
  assert.deepEqual(HL.viewOf(ROCKVILLE), [39.06, -77.19, 39.11, -77.11]);
  assert.equal(HL.viewOf({ s: 1, w: 2, n: 0, e: 3 }), null);
  assert.equal(HL.viewOf({ s: 'x', w: 2, n: 3, e: 3 }), null);
  assert.equal(HL.tooWide(HL.viewOf(ROCKVILLE), 13), false);
  assert.equal(HL.tooWide(HL.viewOf(ROCKVILLE), 11), true, 'below the floor');
  assert.equal(HL.tooWide([39, -78, 40, -77], 14), true, 'a degree across, whatever zoom is claimed');
});

test('who is drawn: verified ArcGIS sources on the approved list, never ComEd, never one whose terms bar it', function () {
  HS.ENTRIES.forEach(function (e) {
    if (HL.drawable(e)) { assert.equal(e.status, 'verified', e.key); assert.ok(LC.BULK.indexOf(e.key) >= 0, e.key); assert.ok(e.bbox, e.key + ' has a box'); }
  });
  ['comed', 'ameren-il', 'sce', 'sdge', 'bge', 'peco', 'dominion', 'nipsco'].forEach(function (k) { assert.equal(HL.drawable(HS.byKey(k)), false, k); });
  ['pepco', 'delmarva', 'pseg', 'aep-ohio', 'ohio-edison', 'aes-ohio', 'duke-ohio', 'im'].forEach(function (k) { assert.equal(HL.drawable(HS.byKey(k)), true, k); });
  assert.deepEqual(HL.plan([41.85, -87.70, 41.90, -87.60]), [], 'Chicago: ComEd keeps its own layer');
  assert.deepEqual(HL.plan([41.50, -86.95, 41.56, -86.85]), [], 'Westville, Indiana: NIPSCO publishes no map, so nothing is asked');
});

test('the plan: the generation layers only, one request per published layer, a shared service asked once', function () {
  var p = HL.plan(HL.viewOf(ROCKVILLE));
  assert.deepEqual(p.map(function (x) { return x.key + ':' + x.id; }), ['pepco:0', 'pepco:1']);
  p.forEach(function (x) {
    assert.match(x.url, /PHI_Hosting_Capacity[^/]*\/FeatureServer\/[01]\/query\?f=geojson/);
    assert.match(x.url, /geometry=-77\.19%2C39\.06%2C-77\.11%2C39\.11/);
    assert.doesNotMatch(x.url, /Restrictions|EV_Load/, 'no join and no load layer');
  });
  var akron = HL.plan([41.05, -81.56, 41.10, -81.48]), fe = akron.filter(function (x) { return /Hosting_Polygon_Map/.test(x.url); });
  assert.equal(fe.length, 1, 'FirstEnergy\'s Ohio service once');
  assert.match(fe[0].url, /FeatureServer\/4\/query/, 'its generation map');
  var cle = HL.plan([41.40, -81.75, 41.45, -81.68]).filter(function (x) { return /Hosting_Polygon_Map/.test(x.url); })[0];
  assert.ok(cle.names.length >= 2 && cle.names.indexOf('The Illuminating Company') >= 0, 'the companies sharing it are named together');
  assert.match(HL.describe(cle, 'ok', 3, false).utility, /^FirstEnergy \(/);
  var aep = HL.plan(HL.viewOf(COLUMBUS)).filter(function (x) { return x.key === 'aep-ohio'; })[0];
  assert.match(aep.url, /where=STATE_ABBR%20%3D%20'OH'/, 'the layer\'s own filter rides');
  var moved = HL.plan(HL.viewOf(ROCKVILLE), { pepco: 'https://services3.arcgis.com/x/arcgis/rest/services/PHI_Hosting_Capacity1_5_2027/FeatureServer' });
  assert.match(moved[0].url, /PHI_Hosting_Capacity1_5_2027/, 'a renamed service is asked at its current address');
});

test('a row: the registry\'s own reader, the queue only where the registry subtracts it, a feeder cut to the view', function () {
  var view = HL.viewOf(ROCKVILLE), src = HL.plan(view)[0];
  var body = { type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { FeederID: '14860', Substation: 'Rockville', Voltage: 13.8, Allowable_PV_kW: 12850.9, Transformer_Large_Gen_HC: 57637.5, Total_Pending_Gen_kW: 27.3 },
      geometry: { type: 'MultiLineString', coordinates: [[[-77.15, 39.08], [-77.14, 39.09]], [[-76.5, 38.5], [-76.4, 38.6]]] } },
    { type: 'Feature', properties: { FeederID: '1', Allowable_PV_kW: null }, geometry: { type: 'LineString', coordinates: [[-77.15, 39.08], [-77.14, 39.09]] } },
    { type: 'Feature', properties: { FeederID: '2', Allowable_PV_kW: 500 }, geometry: null }] };
  var s = HL.shape(src, body, view);
  assert.equal(s.rows.length, 1, 'no figure, no row; no shape, no row');
  assert.deepEqual(s.rows[0], { t: 'l', c: [[[39.08, -77.15], [39.09, -77.14]]], kw: 12824, id: '14860', sub: 'Rockville', q: 27 });
  assert.equal(s.truncated, false);
  /* AEP: 7,500 is the top of the analysis; its circuit queue is context, never taken off */
  var aep = HL.plan(HL.viewOf(COLUMBUS)).filter(function (x) { return x.key === 'aep-ohio'; })[0];
  var hex = { type: 'Polygon', coordinates: [[[-82.9, 40.0], [-82.89, 40.0], [-82.89, 40.01], [-82.9, 40.0]]] };
  var a = HL.shape(aep, { features: [{ properties: { SUBSTATION: 'MIFFLIN', CIRCUITID: '0004209', HCGEN: 7500, DER_QUEUED_CAPACITY: 40 }, geometry: hex },
    { properties: { SUBSTATION: 'BEXLEY', CIRCUITID: '0001009', HCGEN: 1929.6, DER_QUEUED_CAPACITY: 5.22 }, geometry: hex }], exceededTransferLimit: true }, HL.viewOf(COLUMBUS));
  assert.equal(a.rows[0].kw, 7500); assert.equal(a.rows[0].more, true); assert.equal(a.rows[0].t, 'g');
  assert.equal(a.rows[1].kw, 1930, 'the queue is beside the figure, not subtracted'); assert.equal(a.rows[1].q, 5);
  assert.equal(a.truncated, true, 'more than was returned is said');
});

test('the door: every source asked, a map that did not answer is said and the rest still draw, nothing upstream echoed', async function () {
  var feat = { type: 'Feature', properties: { FeederID: '14860', Substation: 'Rockville', Allowable_PV_kW: 900, Transformer_Large_Gen_HC: 5000, Total_Pending_Gen_kW: 0 }, geometry: { type: 'LineString', coordinates: [[-77.15, 39.08], [-77.14, 39.09]] } };
  var d = deps(function (u) { if (/FeatureServer\/1\//.test(u)) throw new Error('boom https://secret.example/x'); return { features: [feat] }; });
  var out = await DOOR.run(ROCKVILLE, d);
  assert.equal(d.asked.length, 2);
  assert.equal(out.zoom, false); assert.equal(out.rows.length, 1); assert.equal(out.rows[0].u, 0);
  assert.deepEqual(out.sources.map(function (s) { return [s.utility, s.outcome, s.count]; }), [['Pepco', 'ok', 1], ['Pepco', 'error', 0]]);
  var text = JSON.stringify(out);
  assert.doesNotMatch(text, /arcgis|FeatureServer|Allowable_PV_kW|secret\.example/, 'no service, no field, no upstream words');
  assert.equal(out.sources[0].viewerUrl, HS.byKey('pepco').viewerUrl, 'the utility\'s own page, for a person');

  var wide = deps(function () { return { features: [] }; });
  var z = await DOOR.run({ s: 39.06, w: -77.19, n: 39.11, e: -77.11, z: 10 }, wide);
  assert.equal(z.zoom, true); assert.equal(wide.asked.length, 0, 'a wide view asks nobody');
  assert.throws(function () { DOOR.run({ s: 1 }, wide); }, /required/);

  /* a renamed dated service is found through the utility's own web map and asked again */
  var hops = deps(function (u) {
    if (/sharing\/rest\/content\/items\/5a5650aece5f462f9266ac792e4380fb/.test(u)) return { operationalLayers: [{ url: 'https://services3.arcgis.com/agWTKEK7X5K1Bx7o/arcgis/rest/services/PHI_Hosting_Capacity1_5_2027/FeatureServer/0' }] };
    if (/PHI_Hosting_Capacity1_5_2027/.test(u)) return { features: [feat] };
    return { error: { code: 400, message: 'Invalid URL' } };
  });
  var m = await DOOR.run(ROCKVILLE, hops);
  assert.deepEqual(m.sources.map(function (s) { return s.outcome; }), ['ok', 'ok']); assert.equal(m.rows.length, 2);
});

test('the page: the Site Finder loads the layer and the function is deployed', function () {
  var root = path.join(__dirname, '..'), page = fs.readFileSync(path.join(root, 'clearsky-sitefinder.html'), 'utf8'), js = fs.readFileSync(path.join(root, 'omega-hosting-layers.js'), 'utf8');
  assert.match(page, /<script src="omega-comed-layers\.js"><\/script>\s*<script src="omega-hosting-layers\.js"><\/script>/);
  var app = fs.readFileSync(path.join(root, 'portals/sitefinder-app/index.html'), 'utf8');
  assert.match(app, /<script src="\/omega-comed-layers\.js"><\/script>\s*<script src="\/omega-hosting-layers\.js"><\/script>/, 'the phone app loads the layer too');
  assert.doesNotMatch(app, /arcgis\.com\/[A-Za-z0-9]+\/arcgis\/rest|FeatureServer|MapServer\/\d/, 'the phone app names no utility service');
  assert.match(page, /natShow\(true\)/); assert.match(page, /id="lgNat"/);
  assert.doesNotMatch(js, /arcgis|FeatureServer|=>|\bconst\b|\blet\b/, 'no service named in the browser, and ES5');
  assert.ok(JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).functions['api/hosting-layer.js']);
});
