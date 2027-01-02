/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   tosmbackup.js — what a study reads when OpenStreetMap does not answer (api/_lib/osm-backup.js): asked only then,
   named as itself, and never a "none" the record cannot say. Answers are in the services' own shapes. */
'use strict';
var path = require('path'), R = path.join(__dirname, '..', '..'), BF = require('../_lib/bess-fixtures.js');
var BK = require(path.join(R, 'api/_lib/osm-backup.js')), V = require(path.join(R, 'api/_lib/site-vicinity.js')), Q = require(path.join(R, 'api/_lib/bess-qualification.js')), F = require(path.join(R, 'api/_lib/feasibility.js'));
var pass = 0, fail = 0;
function ok(n, c, x) { if (c) pass++; else { fail++; console.log('FAIL ' + n + ' ' + JSON.stringify(x)); } }
/* a 60 by 60 m lot in O'Fallon's box; the street runs 20 m west of it */
var LAT = 38.6, LNG = -89.9, dLat = function (m) { return m / 110540; }, dLng = function (m) { return m / (111320 * Math.cos(LAT * Math.PI / 180)); };
function ringAt(la, ln) { return [[-30, -30], [30, -30], [30, 30], [-30, 30]].map(function (p) { return [la + dLat(p[1]), ln + dLng(p[0])]; }); }
var xy = function (x, y) { return [LNG + dLng(x), LAT + dLat(y)]; };
var road = { attributes: { NAME: 'S Test Ave', MTFCC: 'S1400' }, geometry: { paths: [[xy(-50, -300), xy(-50, 300)]] } }, alley = { attributes: { NAME: 'Alley', MTFCC: 'S1730' }, geometry: { paths: [[xy(35, -300), xy(35, 300)]] } }, stair = { attributes: { NAME: 'Steps', MTFCC: 'S1720' }, geometry: { paths: [[xy(0, -30), xy(0, 30)]] } };
var pt = function (x, y, a) { var p = xy(x, y); return { attributes: a || {}, geometry: { x: p[0], y: p[1] } }; };
function net(over) {
  var asked = []; over = over || {};
  var say = function (k, d) { var v = over[k] === undefined ? d : over[k]; return v === null ? Promise.reject(new Error('down')) : Promise.resolve(Array.isArray(v) ? { features: v } : v); };
  return { asked: asked, fetchJson: function (u) {
    var k = /Transportation\/MapServer\/8/.test(u) ? 'local' : /Transportation/.test(u) ? 'other' : /Medical_Emergency/.test(u) ? 'station' : /Hydrants/.test(u) ? 'hydrant' : /Natural_Gas/.test(u) ? 'gas' : ''; if (k) asked.push(k);
    return k === 'local' ? say(k, [alley, stair, road]) : k === 'other' ? say(k, []) : k === 'station' ? say(k, [pt(0, 1609, { NAME: 'Test Station 1' })]) : k === 'hydrant' ? say(k, [pt(-50, 0)]) : k === 'gas' ? say(k, []) : Promise.reject(new Error('not in this test')); } };
}
function vic(over, osm, la, ln) { var n = net(over); la = la || LAT; ln = ln || LNG; return V.read(la, ln, { ring: ringAt(la, ln), built: null }, { fetchJson: n.fetchJson, postJson: function () { return Promise.reject(new Error('x')); }, overpass: osm || function () { return Promise.reject(new Error('fetch failed')); } }).then(function (v) { v.asked = n.asked; return v; }); }
function gate(v) { var g = {}, vv = BF.vicinity(); vv.around = v.around; vv.aroundBackup = v.aroundBackup; Q.judge(BF.judgeInput({ vicinity: vv })).gates[0].checks.forEach(function (c) { g[c.key] = c; }); return g; }
(async function () {
  var v = await vic(), b = v.aroundBackup, g = gate(v);
  ok('the map failed: the street, the station and the hydrants come from the public record', b && b.roads.publicRoad.name === 'S Test Ave' && Math.abs(b.roads.publicRoad.ft - 66) <= 3 && Math.abs(b.fireStation.mi - 1) < 0.05 && Math.abs(b.hydrants.nearestFt - 66) <= 3, b);
  ok('the map itself still reads as not answered, and is credited with nothing', v.around.status === 'failed' && v.credits.length === 0);
  ok('a stair is no road and an alley is never the lot\'s street', !JSON.stringify(b.roads).match(/Steps/) && b.roads.frontage.some(function (r) { return r.name === 'Alley' && r.minor; }), b.roads);
  ok('fire access is answered and says whose record it is, never OpenStreetMap\'s', g.access.status !== 'unknown' && /S Test Ave/.test(g.access.value) && /width not mapped/.test(g.access.value) && /US Census Bureau roads/.test(g.access.note) && !/Mapped by OpenStreetMap/.test(g.access.note), g.access);
  ok('the hydrant names its publisher', g.hydrant.status === 'pass' && /Published by the City of O'Fallon/.test(g.hydrant.note) && !/OpenStreetMap/.test(g.hydrant.note), g.hydrant);
  ok('what only the map holds is still not read', g.underground.status === 'unknown', g.underground);
  v = await vic({ hydrant: [] }); g = gate(v);
  ok('a publisher\'s layer with none near is NOT "no hydrant"', v.aroundBackup.hydrants === null && g.hydrant.status === 'unknown' && /covers only its own water system/.test(g.hydrant.note), g.hydrant);
  v = await vic({}, null, 41.78383, -87.61579);
  ok('no publisher at the point: none asked', v.asked.indexOf('hydrant') < 0 && gate({ around: v.around, aroundBackup: v.aroundBackup }).hydrant.status === 'unknown');
  v = await vic({ other: null });
  ok('one road layer missing: no road is said, the rest stands', v.aroundBackup.roads === null && v.aroundBackup.fireStation && gate(v).access.status === 'unknown', v.aroundBackup);
  v = await vic({ local: { features: [road], exceededTransferLimit: true } });
  ok('a road answer cut short is not used', v.aroundBackup.roads === null);
  v = await vic({ local: null, station: null, hydrant: null });
  ok('nothing answered: nothing is said', v.aroundBackup === null && gate(v).access.status === 'unknown');
  v = await vic({}, function () { return Promise.resolve([{ type: 'way', tags: { highway: 'residential', name: 'Map St' }, geometry: [{ lat: LAT - 0.002, lon: LNG - dLng(50) }, { lat: LAT + 0.002, lon: LNG - dLng(50) }] }]); });
  ok('the map answered: no backup is asked', v.around.status === 'read' && v.aroundBackup === null && v.asked.length === 0, v.asked);
  /* gas */
  var line = function (x, op, st, ty) { return { attributes: { Operator: op, Status: st || 'Operating', TYPEPIPE: ty || 'Interstate' }, geometry: { paths: [[xy(x, -20000), xy(x, 20000)]] } }; };
  var G = await BK.gas(LAT, LNG, 25, 100, net({ gas: [line(6000, 'Far Co'), line(3218, 'Near Co'), line(5000, 'Near Co'), line(100, 'Old Co', 'Abandoned')] }));
  ok('gas: measured to the line, one row an operator, an abandoned line left out', G.pipelines.length === 2 && G.pipelines[0].operator === 'Near Co' && Math.abs(G.pipelines[0].distanceKm - 3.218) < 0.02, G);
  var st = function (at) { return F.compose({ scope: 'bess', now: BF.NOW || '2026-12-30T00:00:00Z', card: BF.card(), screen: BF.screen(), vicinity: BF.vicinity({ around: BF.failed('OpenStreetMap') }), atlas: at }); };
  var s1 = st({ radiusKm: 25, pipelines: null, gasBackup: G }), t1 = JSON.stringify([s1.infra, s1.summary]);
  ok('the study says the pipeline and names the federal record, uncredited to OpenStreetMap', /Near Co, 2 mi\./.test(t1) && /US Energy Information Administration/.test(t1) && /distance is approximate/.test(t1) && !/Mapped by OpenStreetMap/.test(t1) && s1.credits.length === 0, t1.match(/.{60}Near Co.{160}/));
  var own = [{ gas: true, distanceKm: 1, operator: 'Map Co' }], s2 = st({ radiusKm: 25, pipelines: own, gasBackup: G });
  ok('a pipeline map that shows a line is never replaced', /Map Co/.test(JSON.stringify(s2.infra)) && !/Near Co/.test(JSON.stringify(s2.infra)) && s2.credits.length === 1);
  /* 2027-01-02, New Jersey: OpenStreetMap's nothing stood over Transco 4.4 mi away */
  var s3 = st({ radiusKm: 25, pipelines: [], gasBackup: G }), t3 = JSON.stringify(s3.infra);
  ok('a map that shows none does not stand over the federal record\'s line', /Near Co, 2 mi\./.test(t3) && /US Energy Information Administration/.test(t3) && !/No gas pipeline is mapped/.test(t3) && s3.credits.length === 0);
  var t4 = JSON.stringify(st({ radiusKm: 25, pipelines: [{ gas: false, hazardousLiquid: true, distanceKm: 0.4, operator: 'Oil Co' }], gasBackup: G }).infra);
  ok('a liquids line is not a gas line: the federal record is still read', /Near Co/.test(t4) && !/Oil Co/.test(t4));
  var s5 = st({ radiusKm: 25, pipelines: [], gasBackup: { status: 'read', source: G.source, pipelines: [] } });
  ok('none on either map: both are named', /No gas pipeline is mapped within 15\.5 mi \(OpenStreetMap and the US Energy Information Administration/.test(JSON.stringify(s5.infra)) && s5.credits.length === 1);
  ok('neither answered: not read', /Not read: the pipeline map did not answer/.test(JSON.stringify(st({ radiusKm: 25, pipelines: null }).infra)));
  ok('every hydrant publisher carries its terms and a box', BK.HYDRANTS.every(function (h) { return h.by && h.terms && h.box.length === 4 && h.box[0] < h.box[2] && h.box[1] < h.box[3]; }));
  console.log('tosmbackup: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL threw', e); process.exit(1); });
