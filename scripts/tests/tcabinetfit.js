/* scripts/tests/tcabinetfit.js — how many cabinets stand on a lot, where a layout puts them, and the ground it keeps off.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   Made-up lots, no network. */
'use strict';
var assert = require('assert'), F = require('../_lib/cabinet-fit'), Z = require('../_lib/lot-hazards'), DRAW = require('../_lib/site-package-drawing'), BK = require('../../api/_lib/osm-backup');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; } function eq(a, b, m) { assert.deepStrictEqual(a, b, m); n++; }
var LAT = 41, K = Math.cos(LAT * Math.PI / 180) * 364567, CAB = { w: 4.3, h: 3.6 };
/* a ring given in feet from the lot's south-west corner */
function ll(list) { return list.map(function (p) { return [-88 + p[0] / K, LAT + p[1] / 364567]; }); }
function box(x0, y0, x1, y1) { return ll([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); }
function apart(list) { return list.every(function (a, i) { return list.every(function (b, j) { return j <= i || Math.abs(a.x - b.x) >= CAB.w - 0.02 || Math.abs(a.y - b.y) >= CAB.h - 0.02; }); }); }

/* ── the count ── */
var bare = { lots: [box(0, 0, 100, 60)], cabinet: CAB };
/* 80 x 40 ft inside 10 ft clear: 18 cabinets a row, double rows 7.2 ft deep every 17.2 ft: two doubles and the single that still fits */
ok(F.count(bare, 10) >= 72 && F.count(bare, 10) <= 110, 'a 100 x 60 ft lot at 10 ft clear holds ' + F.count(bare, 10));
ok(F.count(bare, 3) >= F.count(bare, 5) && F.count(bare, 5) >= F.count(bare, 10), 'less clearance never holds fewer');
eq(F.count({ lots: [box(0, 0, 20, 20)], cabinet: CAB }, 10), 0, 'a lot with nothing left inside the clearance holds none');
var split = { lots: [box(0, 0, 50, 60), box(50, 0, 100, 60)], cabinet: CAB };
eq(F.count(split, 10), F.count(bare, 10), 'two lots side by side are one property: the line they share is no lot line');

/* ── the layout ── */
var built = { lots: [box(0, 0, 200, 150)], buildings: [box(20, 20, 90, 130)], cabinet: CAB }, p = F.place(built, 31);
eq([p.cabinets.length, p.clearFt, p.off], [31, 10, 0], 'every cabinet asked for stands, on the lot and off the building');
ok(p.lotFt >= 10 && p.buildingFt >= 10 && apart(p.cabinets), 'at the clearance or more, none on another: ' + p.lotFt + ' / ' + p.buildingFt);
eq(F.measure(built, p.cabinets), { off: 0, lotFt: p.lotFt, buildingFt: p.buildingFt }, 'and the clearance said is the one measured on the outlines');
ok(p.pads.length >= 1 && p.pads.every(function (d) { return d.w > CAB.w && d.h > CAB.h; }), 'each run of cabinets has its pad');
var none = F.place(built, 9999);
ok(none.cabinets === null && none.tried.length === 3 && none.tried[2].fit > 0, 'a battery that does not fit is not placed, and what fits at each clearance is said: ' + JSON.stringify(none.tried));
var thin = F.place({ lots: [box(0, 0, 200, 20)], cabinet: CAB }, 20);
ok(thin.clearFt === 5 && thin.lotFt >= 5 && thin.lotFt < 10, 'a narrow strip is placed at less, and says so: ' + thin.lotFt);
var at = F.place({ lots: [box(0, 0, 400, 400)], cabinet: CAB, at: ll([[320, 320]])[0] }, 20), mx = at.cabinets.reduce(function (s, c) { return s + c.x / 20; }, 0), my = at.cabinets.reduce(function (s, c) { return s + c.y / 20; }, 0);
ok(Math.abs(mx - 320) < 12 && Math.abs(my - 320) < 12, 'a spot a person gave is where it stands: ' + Math.round(mx) + ', ' + Math.round(my));
var sl = F.place({ lots: [ll([[0, 0], [200, 120], [165, 178], [-35, 58]])], cabinet: CAB }, 60);
ok(sl.cabinets && sl.off === 0 && sl.lotFt >= 10, 'a lot that lies at an angle is laid out along its own line: ' + sl.rot);
eq(F.measure({ lots: [box(0, 0, 50, 50)], cabinet: CAB }, [{ x: 60, y: 20 }]).off, 1, 'a cabinet off the lot is counted');

/* ── the ground kept off ── */
var road = Z.features([{ type: 'way', tags: { highway: 'residential', name: 'Sample Rd' }, geometry: ll([[100, -20], [100, 170]]).map(function (q) { return { lon: q[0], lat: q[1] }; }) }]);
eq([road[0].kind, road[0].name], ['road', 'Sample Rd'], 'a road is read with its name');
var open = { lots: [box(0, 0, 200, 150)], cabinet: CAB }, kept = Object.assign({ avoid: Z.avoid(road) }, open), q = F.place(kept, 60);
ok(q.cabinets.every(function (c) { return Math.abs(c.x - 100) >= 18 + CAB.w / 2 - 0.1; }) && q.off === 0, 'no cabinet stands on the road or within its half width');
ok(F.count(kept, 10) < F.count(open, 10), 'and the count is what is left beside it');
ok(F.measure(kept, [{ x: 100, y: 75 }]).off === 1, 'a layout a person gave that stands on it is caught');
function way(tags, pts) { return { type: 'way', tags: tags, geometry: ll(pts || [[0, 0], [10, 10]]).map(function (w) { return { lon: w[0], lat: w[1] }; }) }; }
eq(Z.features([way({ highway: 'footway' }), way({ highway: 'service' }), way({ highway: 'service', service: 'parking_aisle' }), way({ highway: 'primary' }), way({ highway: 'residential', tunnel: 'yes' }), way({ waterway: 'stream' }), way({ waterway: 'stream', tunnel: 'culvert' }), way({ man_made: 'pipeline', location: 'underground', operator: 'X' }), way({ power: 'line' }), way({ railway: 'rail' })]).map(function (x) { return x.kind; }),
  ['drive', 'aisle', 'highway', 'stream', 'pipeline', 'power', 'rail'], 'a path, a tunnel and a culvert are not in the way; a buried pipe is');
var ends = ll([[0, 0], [40, 0], [40, 40], [0, 40]]), g = function (a) { return a.map(function (w) { return { lon: w[0], lat: w[1] }; }); };
var lake = Z.features([{ type: 'relation', tags: { natural: 'water', name: 'Pond' }, members: [{ role: 'outer', geometry: g([ends[0], ends[1], ends[2]]) }, { role: 'outer', geometry: g([ends[0], ends[3], ends[2]]) }, { role: 'inner', geometry: g(ends) }] }]);
ok(lake.length === 1 && lake[0].ring && lake[0].ring.length === 4, 'a pond drawn in two pieces is one outline');
ok(F.measure(Object.assign({ avoid: Z.avoid(lake) }, open), [{ x: 20, y: 20 }, { x: 46, y: 20 }, { x: 80, y: 20 }]).off === 2, 'nothing stands in it or on its edge');
eq(Z.avoid(Z.features([way({ highway: 'service', service: 'parking_aisle' })])), [], 'the lot\u2019s own parking aisle is said and not kept off');
eq(Z.words(road, [box(0, 0, 200, 150)]).map(function (w) { return [w.kind, w.halfFt, w.names]; }), [['road', 18, ['Sample Rd']]], 'what crosses the lot is named');
eq(Z.words(road, [box(300, 0, 400, 150)]), [], 'and what does not is left out');
var back = Z.backup({ roads: [{ attributes: { MTFCC: 'S1400', NAME: 'Main St' }, geometry: { paths: [ll([[0, 0], [9, 9]])] } }], water: [{ attributes: {}, geometry: { rings: [ends.concat([ends[0]])] } }], streams: null, gas: [{ attributes: { Operator: 'Gas Co' }, geometry: { paths: [ll([[0, 0], [9, 9]])] } }] }, BK.roadTags);
eq(back.map(function (x) { return x.kind + ':' + x.name; }), ['road:Main St', 'pipeline:Gas Co', 'water:'], 'the government\u2019s records read into the same shape');
ok(/way\["man_made"="pipeline"\]\(40\.99\d+,-88\.00\d+,41\.00\d+,-87\.99\d+\);/.test(Z.query(Z.boxOf([box(0, 0, 200, 150)]))), 'the map is asked for the lot\u2019s own box');

/* ── the drawing made of it ── */
var PLAN = { battery: { kw: 1000, kwh: 4000, cabinets: 16 }, cabinet: { kw: 62.5, kwh: 250, w: 4.3, h: 3.6, label: 'BESS cabinet' }, at: null, place: null }, MAP = { osm: true };
function land(h, more) { return Object.assign({ lots: [{ apn: 'L1', ring: box(0, 0, 200, 150) }], buildings: [box(20, 20, 90, 130)], holesFrom: 1, avoid: [], hazards: h }, more || {}); }
function why(plan, l) { try { DRAW.compose(plan, l); } catch (e) { return e.refused ? e.message : 'not a refusal: ' + e.message; } return ''; }
var made = DRAW.compose(PLAN, land(MAP)), kinds = made.entities.reduce(function (m, e) { m[e.key || e.type] = (m[e.key || e.type] || 0) + 1; return m; }, {});
eq([kinds.bess, kinds.polygon, kinds.obstruction, kinds.poi, kinds.meter], [16, 1, 1, undefined, undefined], 'the lot, the building and the cabinets are drawn; a meter or a connection point nobody gave is not');
ok(made.entities.filter(function (e) { return e.key === 'bess'; }).every(function (e) { return e.kw === 62.5 && e.kwh === 250 && e.w === 4.3; }), 'each cabinet carries its own rating and size');
ok(/^the map of roads, water and pipelines did not answer, so no spot was chosen by rule\. /.test(why(PLAN, land({ osm: false }))) && /did not answer/.test(why(PLAN, land(null))), 'with no map no spot is chosen by rule: it once stood a battery in a pond');
ok(DRAW.compose(Object.assign({}, PLAN, { at: ll([[150, 75]])[0] }), land({ osm: false })).layout.cabinets.length === 16, 'a spot a person gave after looking is drawn');
ok(/needs 9000 cabinets and they do not fit on the lot: \d+ fit at 10 ft .*, \d+ fit at 5 ft .*, \d+ fit at 3 ft .* Nothing was drawn/.test(why(Object.assign({}, PLAN, { battery: { kw: 562500, kwh: 2250000, cabinets: 9000 } }), land(MAP))), 'a battery that does not fit is refused, with what does');
ok(/places 1 cabinets and the size needs 16/.test(why(Object.assign({}, PLAN, { place: [{ x: 1, y: 1 }] }), land(MAP))), 'and so is a layout that is not the size on file');
var blank = DRAW.compose(Object.assign({}, PLAN, { battery: null }), land(null));
ok(blank.layout === null && !blank.entities.some(function (e) { return e.key === 'bess'; }), 'no size on file: the lot and the building alone');
console.log('tcabinetfit: ' + n + ' checks passed');
