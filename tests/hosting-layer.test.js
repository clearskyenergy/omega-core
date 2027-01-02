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
  ['comed', 'ameren-il', 'sce', 'sdge', 'nipsco'].forEach(function (k) { assert.equal(HL.drawable(HS.byKey(k)), false, k); });
  /* BGE, PECO and Dominion joined the approved list on the owner's decision of 2026-12-10 */
  ['pepco', 'delmarva', 'pseg', 'aep-ohio', 'ohio-edison', 'aes-ohio', 'duke-ohio', 'im', 'bge', 'peco', 'dominion'].forEach(function (k) { assert.equal(HL.drawable(HS.byKey(k)), true, k); });
  assert.deepEqual(HL.plan([41.85, -87.70, 41.90, -87.60]), [], 'Chicago: ComEd keeps its own layer');
  assert.deepEqual(HL.plan([41.50, -86.95, 41.56, -86.85]), [], 'Westville, Indiana: NIPSCO publishes no map, so nothing is asked');
});

test('the plan: the generation layers only, one request per published layer, a shared service asked once', function () {
  var all = HL.plan(HL.viewOf(ROCKVILLE)), p = all.filter(function (x) { return x.key === 'pepco'; });
  assert.deepEqual(p.map(function (x) { return x.key + ':' + x.id; }), ['pepco:0', 'pepco:1']);
  assert.deepEqual(all.map(function (x) { return x.key; }).filter(function (k) { return k !== 'pepco'; }), ['bge'], 'BGE\'s box reaches Rockville\'s east edge: asked, and it answers with what it has there');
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

test('BGE, PECO, Dominion: the grid that suits the view, load said as load, and lines that cannot be asked by view are named, not drawn', function () {
  function keys(v) { return HL.plan(v).filter(function (x) { return /^(bge|peco|dominion)$/.test(x.key); }).map(function (x) { return x.key + ':' + x.id + ':' + x.side; }); }
  assert.deepEqual(keys([39.28, -76.63, 39.30, -76.60]), ['bge:42:gen'], 'Baltimore up close: BGE\'s finest blocks');
  assert.deepEqual(keys([39.2, -76.75, 39.4, -76.45]), ['bge:38:gen'], 'a wide view: a coarser grid of the same figures, never 60,000 blocks');
  assert.deepEqual(keys([39.94, -75.18, 39.96, -75.15]), ['peco:1:load'], 'Philadelphia up close: PECO\'s minor quads');
  assert.deepEqual(keys([39.85, -75.3, 40.05, -75.0]), ['peco:0:load'], 'wider: its major quads');
  HL.plan([39.28, -76.63, 39.30, -76.60]).forEach(function (x) { assert.doesNotMatch(x.url, /Restricted|EV_Load/, 'no join, no load layer in the picture'); });
  var RICHMOND = [37.5, -77.5, 37.58, -77.38];
  assert.deepEqual(keys(RICHMOND), [], 'Dominion\'s lines are never asked for a view');
  var u = HL.undrawn(RICHMOND);
  assert.equal(u.length, 1); assert.equal(u[0].source.utility, 'Dominion Energy'); assert.equal(u[0].source.outcome, 'not drawn');
  assert.match(u[0].url, /returnCountOnly=true/); assert.doesNotMatch(u[0].url, /returnGeometry|outFields/, 'one count: no rows, no shapes');
  assert.doesNotMatch(JSON.stringify(u[0].source), /arcgis|FeatureServer/, 'what the page is told names no service');
  /* a BGE block is drawn by its range; a PECO quad by its load figure */
  var sq = { type: 'Polygon', coordinates: [[[-76.62, 39.29], [-76.61, 39.29], [-76.61, 39.30], [-76.62, 39.29]]] };
  var bge = HL.plan([39.28, -76.63, 39.30, -76.60]).filter(function (x) { return x.key === 'bge'; })[0];
  assert.deepEqual(HL.shape(bge, { features: [{ properties: { Map_Name: 'T1', Count_: 4, Min_Hosting_Capacity_Remaining_kW: 4000, Max_Hosting_Capacity_Remaining_kW: 9000 }, geometry: sq }] }, [39.28, -76.63, 39.30, -76.60]).rows[0],
    { t: 'g', c: [[[39.29, -76.62], [39.29, -76.61], [39.3, -76.61], [39.29, -76.62]]], kw: 4000, hi: 9000, id: 'T1' });
  var coarse = HL.plan([39.2, -76.75, 39.4, -76.45]).filter(function (x) { return x.key === 'bge'; })[0];
  assert.equal(HL.shape(coarse, { features: [{ properties: { MAP_NAME: 'C1', Count_: 40, Min_Hosting_Capacity_Remaining_kW: 100, Max_Hosting_Capacity_Remaining_kW: 9000 }, geometry: sq }] }, [39.2, -76.75, 39.4, -76.45]).rows[0].id, 'C1', 'the coarser grids spell the block\'s name differently');
  var sqp = { type: 'Polygon', coordinates: [[[-75.17, 39.95], [-75.16, 39.95], [-75.16, 39.96], [-75.17, 39.95]]] };
  var peco = HL.plan([39.94, -75.18, 39.96, -75.15]).filter(function (x) { return x.key === 'peco'; })[0];
  var pr = HL.shape(peco, { features: [{ properties: { GRID_NAME: 'Q1', NET_AVAILABLE_CAPACITY: 2.5 }, geometry: sqp }] }, [39.94, -75.18, 39.96, -75.15]).rows[0];
  assert.equal(pr.kw, 2500); assert.equal(pr.id, 'Q1'); assert.equal(pr.q, undefined);
  assert.equal(HL.describe(peco, 'ok', 1, false).side, 'load'); assert.equal(HL.describe(bge, 'ok', 1, false).side, 'gen');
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
  var d = deps(function (u) { if (!/PHI_Hosting_Capacity/.test(u)) return /returnCountOnly/.test(u) ? { count: 0 } : { features: [] }; if (/FeatureServer\/1\//.test(u)) throw new Error('boom https://secret.example/x'); return { features: [feat] }; });
  var out = await DOOR.run(ROCKVILLE, d);
  assert.equal(d.asked.filter(function (u) { return /PHI_Hosting_Capacity/.test(u); }).length, 2);
  assert.equal(d.asked.filter(function (u) { return /returnCountOnly=true/.test(u); }).length, 1, 'one count asks whether Dominion has lines here');
  assert.equal(out.zoom, false); assert.equal(out.rows.length, 1); assert.equal(out.rows[0].u, 0);
  assert.deepEqual(out.sources.map(function (s) { return [s.utility, s.outcome, s.count]; }), [['Pepco', 'ok', 1], ['Pepco', 'error', 0], ['BGE', 'ok', 0]], 'Dominion has no line in this view, so it is not named');
  /* where Dominion has lines, it is named with nothing drawn; a count that fails names nobody */
  var rich = deps(function (u) { return /returnCountOnly/.test(u) ? { count: 212 } : { features: [] }; });
  var ro = await DOOR.run({ s: 37.5, w: -77.5, n: 37.58, e: -77.38, z: 13 }, rich);
  assert.deepEqual(ro.sources.map(function (s) { return [s.utility, s.outcome, s.count]; }), [['Dominion Energy', 'not drawn', 0]]); assert.equal(ro.rows.length, 0);
  assert.doesNotMatch(JSON.stringify(ro), /arcgis|FeatureServer|LIMIT_VAL/);
  var down = deps(function () { throw new Error('boom'); });
  assert.deepEqual((await DOOR.run({ s: 37.5, w: -77.5, n: 37.58, e: -77.38, z: 13 }, down)).sources, []);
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
  assert.deepEqual(m.sources.filter(function (s) { return s.key === 'pepco'; }).map(function (s) { return s.outcome; }), ['ok', 'ok']); assert.equal(m.rows.length, 2);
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

test('the load side, for a battery: New Jersey is drawn by the figure its cards are sized on, and every source says its side', function () {
  function keys(v, side) { return HL.plan(v, null, side).map(function (x) { return x.key + ':' + x.id + ':' + x.side; }); }
  var edison = [40.50, -74.37, 40.52, -74.35], shore = [39.43, -74.61, 39.45, -74.58], saddle = [41.04, -74.12, 41.05, -74.10];
  assert.deepEqual(keys(edison, 'load'), ['pseg:0:load', 'pseg:1:load', 'jcpl:0:load']);
  assert.deepEqual(keys(edison), ['pseg:0:gen', 'pseg:1:gen', 'jcpl:0:gen'], 'not asked for, nothing changes');
  assert.deepEqual(keys(shore, 'load'), ['ace:0:load'], 'Atlantic City Electric: its load map, not the restriction joined to the generation one');
  assert.ok(keys(saddle, 'load').indexOf('reco:0:load') >= 0);
  /* a utility whose battery is not sized on the load side keeps the side it publishes */
  assert.ok(HL.plan([37.5, -77.5, 37.6, -77.4], null, 'load').every(function (x) { return x.side === 'gen' || x.key !== 'dominion'; }));
  var G = { type: 'Point', coordinates: [-74.36, 40.51] }, view = [40.5, -74.4, 40.6, -74.3];
  var ps = HL.plan(edison, null, 'load')[0], one = HL.shape(ps, { features: [{ geometry: G, properties: { voltage: '13', capacity_remaining: 600 } }] }, view).rows[0];
  assert.equal(one.kw, 600); assert.equal(one.kv, 13, 'an unnamed point keeps its voltage: it is what tells two on one lot apart'); assert.equal(HL.describe(ps, 'ok', 1, false).loadOnly, false);
  /* Rockland: what a battery charges at, never its EV headroom */
  var re = HL.plan(saddle, null, 'load').filter(function (x) { return x.key === 'reco'; })[0];
  assert.match(re.url, /SC_SECTION/); assert.ok(!/EV_HEADROOM/.test(re.url));
  assert.equal(HL.shape(re, { features: [{ geometry: { type: 'LineString', coordinates: [[-74.11, 41.041], [-74.11, 41.045]] }, properties: { CIRCUIT: '49-2-13', SC_SECTION: 6.1 } }] }, saddle).rows[0].kw, 6100);
});

test('the door passes the side on, and the page asks for the one it is looking for', async function () {
  var asked = [], H = require('../api/hosting-layer')._helpers, q = { s: '40.50', w: '-74.37', n: '40.52', e: '-74.35', z: '14', side: 'load' };
  var out = await H.run(q, { now: Date.now, fetchJson: function (u) { asked.push(u); return Promise.resolve({ features: [] }); } });
  assert.equal(out.sources.length, 3); assert.ok(out.sources.every(function (s) { return s.side === 'load'; })); assert.ok(asked.every(function (u) { return /capacity_remaining|remainnum/.test(u); }));
  var fs = require('node:fs'), path = require('node:path'), read = function (f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); };
  assert.match(read('clearsky-sitefinder.html'), /side: function \(\) \{ return SET\.use === "pv" \? "gen" : "load"; \}/);
  assert.match(read('portals/sitefinder-app/index.html'), /side: function \(\) \{ return "load"; \}/);
});

/* ── THE WHOLE LOT, ON THE UTILITY'S OWN MAP (lot-capacity.js, 2027-01-01) ── */
test('across the lot: points, lines and cells on it and near it, a line never encloses, and nothing is added up', function () {
  var LT = require('../api/_lib/lot-capacity'), ring = [[40.5000, -74.3010], [40.5000, -74.3000], [40.5010, -74.3000], [40.5010, -74.3010]], v = LT.viewOf(ring);
  assert.ok(v.s < 40.4990 && v.n > 40.5020 && v.w < -74.3020 && v.e > -74.2990, 'the lot and 500 ft round it');
  var r = LT.read([{ t: 'p', c: [40.5005, -74.3005], kw: 0 }, { t: 'p', c: [40.5005, -74.2990], kw: 650 }, { t: 'p', c: [40.5100, -74.3005], kw: 9000 }, { t: 'p', c: [40.5004, -74.3004], kw: null }], ring, { utility: 'PSE&G' });
  assert.equal(r.on.count, 1); assert.equal(r.on.maxKw, 0); assert.equal(r.near.kw, 650); assert.ok(r.near.ft > 250 && r.near.ft < 300, String(r.near.ft)); assert.equal(r.what, 'service point');
  assert.match(LT.words(r, 0).ask, /650 kW, about \d+ ft off it: ask PSE&G/); assert.equal(LT.words(r, 700).ask, '', 'judged on more than that: nothing to ask');
  /* a feeder drawn round the lot is near it, not on it; one that crosses is on it */
  var round = { t: 'l', id: 'A', c: [[[40.4995, -74.3015], [40.4995, -74.2995], [40.5015, -74.2995], [40.5015, -74.3015], [40.4995, -74.3015]]], kw: 500 }, across = { t: 'l', id: 'B', c: [[[40.5005, -74.3020], [40.5005, -74.2990]]], kw: 300 };
  r = LT.read([round, across], ring, { utility: 'U' }); assert.equal(r.on.count, 1); assert.equal(r.on.id, 'B'); assert.equal(r.near.id, 'A'); assert.equal(r.what, 'line section');
  /* a grid cell the lot is inside is on it */
  r = LT.read([{ t: 'g', c: [[[40.49, -74.31], [40.51, -74.31], [40.51, -74.29], [40.49, -74.29], [40.49, -74.31]]], kw: 1200 }], ring, { utility: 'U', truncated: true }); assert.equal(r.on.count, 1); assert.match(LT.words(r, 1200).words, /More is published here than its map returned/);
  r = LT.read([], ring, { utility: 'U' }); assert.equal(r.on.count, 0); assert.match(LT.words(r, 5).words, /^None of U's published/);
  assert.equal(LT.read([], null), null); assert.equal(LT.words(null, 5), null);
});

