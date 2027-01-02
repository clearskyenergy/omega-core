/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   tutilityscrub.js — the Utilities desk's daily read (scripts/utility-scrub.js, scripts/_lib/utility-scrub.js).
   Every address, number and lot here is invented. */
'use strict';
var assert = require('assert'), path = require('path'), fs = require('fs');
var U = require('../_lib/utility-scrub'), RUN = require('../utility-scrub'), S = require('../_lib/land-screen'), HS = require('../../api/_lib/hosting-sources');
var passed = 0; function ok(name, v) { assert.ok(v, name); passed++; }
function eq(a, b, name) { assert.deepStrictEqual(a, b, name); passed++; }

/* ── the sheet ── */
var HEAD = ['Site ID', 'Intake Date', 'Site / Project Name', 'Street Address', 'City', 'State', 'ZIP', 'Parcel / Map Link', 'Qualification Status', 'Utility', 'Substation Name / Location', 'Feeder / Distance to Substation (mi)', 'Net Gen. Capacity, power OUT (MW)', 'Net Load Capacity, power IN (MW)', 'Meter Configuration', 'Planned Battery Power (MW)', 'General Notes'];
function line(o) { return HEAD.map(function (h) { return o[h] || ''; }); }
var base = { 'Street Address': '10 Sample St', City: 'Exampleton', State: 'NJ', ZIP: '07000', 'Meter Configuration': 'Behind-the-Meter (BTM)', 'Parcel / Map Link': 'County 123-456789 • 1 ac' };
function row(id, more) { return line(Object.assign({}, base, { 'Site ID': id }, more)); }
var cells = [['Title'], [], HEAD, row('T-1'), row('T-2', { Utility: 'ComEd' }), [], row('T-3', { 'Qualification Status': 'No-Go' }), row('T-4', { 'Planned Battery Power (MW)': '1.5', Utility: 'PSE&G' }), line({ 'Site ID': 'T-5' })];
var sites = U.fromSheet(cells, 'intake'), got = U.pick(sites);
eq(sites.map(function (s) { return [s.id, s.row]; }), [['T-1', 4], ['T-2', 5], ['T-3', 7], ['T-4', 8]], 'a blank row is counted, a row with no address is not a site');
eq(got.sites.map(function (s) { return s.id; }), ['T-1'], 'ComEd, No-Go and sized rows are left out');
eq(got.left.length, 3, 'and each is named');
eq(U.pick(sites, { all: true }).sites.length, 2, '--all reads a sized row too');
assert.throws(function () { U.fromSheet([['a', 'b']]); }, /no Site ID heading/); passed++;
eq(S.csvRows('a,b\n\nc,d\n', true).length, 3, 'csvRows keeps a blank row when asked'); eq(S.csvRows('a,b\n\nc,d\n').length, 2, 'and not otherwise');

/* ── the lot is the sheet's own number ── */
eq(U.lotNames('County 010-242691, 010-242692 • 20.09 ac'), ['010242691', '010242692']);
eq(U.lotNames('Active state parcel 71-09-18-256-013.000-026; retired parcel 71-09-18-426-001.000-026'), ['710918256013000026'], 'a retired number is not the lot');
ok('block and lots', U.lotNames('Block 30.04, project lots 1, 2 and 7').join() === 'block3004lot1,block3004lot2,block3004lot7');
/* however a person types it (2027-01-02) */
['Block: 12, Lot: 3', 'Block: 12 Lot: 3', 'Blk 12 Lot 3', 'Blk. 12, Lot 3', 'B 12 L 3', 'B12 L3', 'B12/L3', 'Block #12 Lot #3', 'Lot 3, Block 12', 'Lot 3 Block 12', 'Block(s) 12 Lot(s) 3', 'Block/Lot: 12/3', 'BLOCK 12 LOT 3', 'Tax Block 12, Tax Lot 3', 'Block No. 12 Lot No. 3', 'Block 12\nLot 3',
  'Block 12 Lot 3, 1.2 ac', 'Block 12 Lot 3, 25,000 SF', 'Block 12 Lot 3, 600 N Main St', 'Block 12, Lot 3, Anytown Township, NJ 07000'].forEach(function (t) { eq(U.lotNames(t), ['block12lot3'], t); });
eq(U.lotNames('Block 12, Lots 1-3; Block 14 Lots 5 & 6.01'), ['block12lot1', 'block12lot2', 'block12lot3', 'block14lot5', 'block14lot601'], 'ranges, and more than one block');
eq([U.lotNames('about one acre'), U.lotNames('Level B 12 Loading'), U.lotNames('Lot 3')], [[], [], []], 'a lot with no block is not a parcel number');
ok('a state id ends in the county\'s', U.idMatches('39165-16203760060', '16203760060') && !U.idMatches('39165-16203760061', '16203760060'));
ok('New Jersey writes town_block_lot', U.idMatches('0711_30.04_7', 'block3004lot7') && !U.idMatches('0711_30.04_17', 'block3004lot7'));
function box(x, y, w) { w = w || 0.001; return [[[x, y], [x + w, y], [x + w, y + w], [x, y + w], [x, y]]]; }
var P = { lat: 40.0005, lng: -75.0005, precision: 'exact' };
var near = { lots: [{ id: '123-456789', source: 'a', rings: box(-75.001, 40) }, { id: '123-456790', source: 'a', rings: box(-74.9999, 40) }, { id: '9-123-456789', source: 'b', rings: box(-75.001, 40) }, { id: '123-777777', source: 'a', rings: box(-74.99, 40) }, { id: '123-000001', source: 'a', rings: box(-75.0021, 40) }], failed: [] };
var lot = U.lotOf('123-456789, 123-456790, 123-777777, 123-999999', near, P, null);
eq(lot.ids, ['123-456789', '123-456790'], 'the touching lots are one property, drawn by one source');
eq([lot.left, lot.missing], [['123-777777'], ['123999999']], 'a far one is left out and a missing one is named');
/* two towns each have a Block 12 Lot 3: the one at the address is the site, the one over the line is not */
var towns = U.lotOf('Block 12 Lot 3', { lots: [{ id: '0711_12_3', source: 'nj', rings: box(-75.001, 40) }, { id: '0712_12_3', source: 'nj', rings: box(-74.99995, 40) }], failed: [] }, P, null);
eq([towns.ids, towns.left], [['0711_12_3'], []], 'a block and lot is one town\'s');
var pair = U.lotOf('Block 12 Lots 3, 4', { lots: [{ id: '0711_12_3', source: 'nj', rings: box(-75.001, 40).concat(box(-75.0021, 40)) }, { id: '0711_12_4', source: 'nj', rings: box(-74.9999, 40) }], failed: [] }, P, null);
eq(pair.ringIds, ['0711_12_3', '0711_12_3', '0711_12_4'], 'each outline keeps the number it belongs to');
ok('the nearest lot is never used', U.lotOf('', null, P, { ok: true, nearest: true, apn: 'X1', ring: [[40, -75], [40, -75.1], [40.1, -75]] }).ok === false && /neighbour/.test(U.lotOf('', null, P, { nearest: true, apn: 'X1', ring: [] }).why));
ok('a lot the sheet does not name never stands in for the one it does', U.lotOf('123-555555', near, P, { ok: true, apn: '123-456789', ring: [[40, -75], [40, -75.1], [40.1, -75]] }).ok === false);
ok('the point\'s own lot is used when the sheet names none', U.lotOf('about one acre', null, P, { ok: true, apn: 'Z', ring: [[40, -75.001], [40, -75], [40.001, -75]] }).by === 'point');

/* ── the maps, at the lot ── */
function map(rows, more) { return { sources: [Object.assign({ key: 'pseg', utility: 'PSE&G', outcome: 'ok', side: 'load', grain: 'service-point' }, more)].concat([{ key: 'bge', utility: 'BGE', outcome: 'ok', side: 'load', grain: 'grid-cell' }]), rows: rows }; }
var one = U.lotOf('123-456789', near, P, null);
var FT = 1 / 364000;
var m = U.atLot(map([{ u: 0, t: 'p', kw: 900, c: [40.0005, -75.0005] }, { u: 0, t: 'p', kw: 1500, c: [40.001 + 120 * FT, -75.0005] }, { u: 0, t: 'p', kw: 4000, c: [40.001 + 300 * FT, -75.0005] }, { u: 0, t: 'p', kw: 9000, c: [40.01, -75.0005] }]), one.rings);
eq([m.pseg.at.map(function (r) { return r.kw; }), m.pseg.near.map(function (r) { return r.kw; })], [[1500, 900], [4000]], 'within 150 ft of the wire is at the lot, as ComEd draws it; further is an option; far is nothing');

/* ── the judgement ── */
function host(o) { o = o || {}; return Object.assign({ coverage: 'read', best: 0, utility: { key: 'pseg', display: 'PSE&G', holding: 'PSEG' }, territory: { confident: true, candidates: [{ display: 'PSE&G', registryKey: 'pseg', name: 'Public Service' }] }, source: { grain: 'service-point', refreshed: '2026-11-30' }, verify: { viewerUrl: 'https://example.com/map' },
  circuits: [{ id: '', distanceM: 9, sides: { load: { kw: 900, band: null }, gen: { kw: 2000, queuedKw: 58, band: null } } }] }, o); }
function site(more) { return Object.assign({}, got.sites[0], more); }
function read(o) { return Object.assign({ at: '2027-01-01T08:00:00Z', geo: P, lot: one, map: m, host: host(), substation: { name: 'Hilltop', miles: 0.4 }, clear: { sqFt: 15000 } }, o); }
var j = U.judge(site(), read());
eq([j.status, j.propose, j.inKw, j.outKw, j.queueKw], ['proposed', { kw: 1500, kwh: 6000, cabinets: 24 }, 1500, 2000, 58], 'the largest figure at the lot, four hours');
ok('never said to be settled', /cabinets/.test(j.missing[0].what) && /not an approval/.test(j.rests) && j.missing.some(function (x) { return /own load/.test(x.what); }));
ok('a bigger one near it is said first', /^BIGGER OPTION: 4,000 kW/.test(j.notes[0]));
var fm = U.judge(site({ meter: 'Front-of-the-Meter (FTM)' }), read({ host: host({ circuits: [{ id: '', sides: { load: { kw: 900 }, gen: { kw: 1000, queuedKw: 200 } } }] }) }));
eq(fm.propose.kw, 800, 'front of the meter: the lower of power in and what is left of power out');
eq(U.judge(site({ meter: 'FTM' }), read({ host: host({ circuits: [{ sides: { load: { kw: 900 }, gen: null } }] }) })).propose, null, 'and no export, no front-of-meter size');

var cell = U.judge(site(), read({ map: U.atLot(map([{ u: 0, t: 'g', kw: 900, hi: 2700, c: [[[39.9, -75.1], [39.9, -74.9], [40.1, -74.9], [40.1, -75.1], [39.9, -75.1]]] }]), one.rings) }));
eq([cell.status, cell.propose, cell.inHi], ['ceiling', null, 2700], 'a map square is a ceiling, never a size');
ok('and its range is written as one', U.rowOf(cell)[7] === '900-2700 (published range)');
eq(U.judge(site(), read({ lot: { ok: false, ids: [], missing: [], left: [], why: 'x' }, map: null })).status, 'lot', 'no lot, no size');
eq(U.judge(site(), read({ lot: { ok: false, ids: [], missing: [], left: [], why: 'x' }, map: null })).propose, null);
/* a utility with a load map that leaves the circuit blank is not one that publishes no load */
var bare = { lot: one, map: U.atLot(map([]), one.rings), host: host({ circuits: [{ id: 'NJ01', distanceM: 7, sides: { load: null, gen: { kw: 2849, queuedKw: 2431 } } }] }) };
ok('a blank load figure is said as blank', /load map has no figure for circuit NJ01; it shows power OUT only here/.test(U.judge(site(), read(Object.assign({ loadMap: true }, bare))).missing[0].how) && /publishes power OUT only/.test(U.judge(site(), read(bare)).missing[0].how));
/* the question a study asks before it is made (feasibility-run.js) */
var c0 = U.asCheck(j, { kw: 1500 }), c1 = U.asCheck(j, { kw: 1600 }), c2 = U.asCheck(j, { kw: 1600, decision: { by: 'A Person', date: '2027-01-02', note: 'the utility said so' } });
eq([c0.status, c1.status, c2.status], ['proposed', 'stop', 'proposed'], 'over what is published at the lot stops, unless a person decided it');
ok('in words, with the decision kept', /^1,600 kW is more than the 1,500 kW PSE&G publishes at the lot\.$/.test(c1.stops[0].words) && /decided by A Person on 2027-01-02: the utility said so/.test(c2.notes[0]) && /a size can be proposed/.test(c0.title));
ok('and the study is told where that figure is', c0.sizedOn && c0.sizedOn.point === true && Math.abs(c0.sizedOn.at.lat - 40.001) < 0.001 && !c0.sizedOn.line, c0.sizedOn);
var c3 = U.asCheck(U.judge(site(), read({ lot: { ok: false, ids: [], missing: [], left: [], why: 'x' }, map: null })), { kw: 9000 });
eq([c3.status, c3.stops.length, c3.sizedOn], ['open', 0, null], 'what could not be read stops nothing and sizes nothing');
eq(U.asCheck(U.judge(site({ meter: 'FTM' }), read({ host: host({ circuits: [{ sides: { load: { kw: 900 }, gen: null } }] }) })), { kw: 500, meter: 'FTM' }).stops.map(function (x) { return x.code; }), ['no-export'], 'front of the meter with no export published');
var far = U.judge(site(), read({ map: U.atLot(map([]), one.rings), host: host({ circuits: [{ id: 'F1', distanceM: 300, sides: { load: { kw: 2765 }, gen: null } }] }) }));
eq([far.status, far.propose], ['far', null], 'a line that does not reach the lot never sizes it');
ok('and its distance is from the address, not the lot', /from the address/.test(far.rests) && /from the address/.test(U.rowOf(far)[11]));
var rival = U.judge(site(), read({ host: host({ circuits: [{ id: 'F1', distanceM: 300, sides: { load: { kw: 2765 }, gen: null } }] }), map: U.atLot(map([{ u: 1, t: 'g', kw: 2336, c: [[[39.9, -75.1], [39.9, -74.9], [40.1, -74.9], [40.1, -75.1], [39.9, -75.1]]] }]), one.rings) }));
eq([rival.status, rival.settled], ['utility', false], 'another company\'s map over the lot unsettles the utility');
ok('a bill settles it', /PSE&G or BGE/.test(rival.missing[0].how) && /bill/.test(rival.missing[0].who));
var open = U.judge(site(), read({ host: host({ territory: { confident: false, candidates: [{ display: 'PSE&G', registryKey: 'pseg' }, { display: 'Town Light', registryKey: 'x' }] } }) }));
eq([open.status, open.propose], ['utility', null], 'an unsettled utility is never sized on');
var gen = U.judge(site(), read({ map: null, host: host({ circuits: [{ sides: { load: null, gen: { kw: 16000, band: { minKw: 16000, maxKw: 20000 } } } }] }) }));
eq([gen.status, gen.inKw, U.rowOf(gen)[7], U.rowOf(gen)[8]], ['genonly', null, '', '16000-20000 (published range)'], 'power out is never read as power in; not published is blank');
var locked = U.judge(site(), read({ map: null, access: 'Closed to outside reads.', host: host({ coverage: 'unreachable', circuits: [] }) }));
ok('a shut map is said to be shut, never no capacity', locked.status === 'locked' && /Closed to outside reads/.test(locked.missing[0].how) && locked.inKw === null);
eq(U.judge(site(), read({ host: null })).status, 'unread'); eq(U.judge(site(), read({ geo: { lat: 1, lng: 1, precision: 'town' } })).status, 'place', 'a town is not the property');
var zero = U.judge(site(), read({ map: U.atLot(map([{ u: 0, t: 'p', kw: 0, c: [40.0005, -75.0005] }]), one.rings) }));
ok('zero published is a question, never a No-Go', zero.status === 'none' && zero.inKw === 0 && /never a No-Go/.test(zero.missing[0].how));
var nomap = U.judge(site(), read({ map: null, host: host({ coverage: 'no-public-map', circuits: [], territory: { confident: false, candidates: [{ display: 'Town Light', registryKey: 'x' }, { display: 'AEP Ohio', registryKey: 'aep-ohio', hosting: { status: 'verified' } }] } }) }));
ok('no map and no settled utility: the bill is asked first', nomap.status === 'nomap' && nomap.missing[1].who === 'whichever utility the bill names' && /AEP Ohio does/.test(nomap.missing[1].how));
ok('a person\'s utility is questioned, never changed', /Not changed/.test(U.judge(site({ utility: 'Other Power' }), read()).notes.join()) && !/Not changed/.test(U.judge(site({ utility: 'PSE&G' }), read()).notes.join()));

/* ── shared, kept, typed, asked ── */
var a = U.judge(site({ id: 'A' }), read()), b = U.judge(site({ id: 'B' }), read()); U.shared([a, b]);
ok('two sites on one point share it once', /^SHARED LINE/.test(a.notes[0]) && b.sharedWith[0] === 'A');
var t1 = [U.COLUMNS].concat(U.merge([j], null)); eq(t1[1][22], 'First reading'); eq(t1[1].length, U.COLUMNS.length);
eq(U.merge([j], t1)[0][22], 'No change');
var l2 = U.merge([Object.assign({}, locked, { id: 'T-1' })], t1)[0];
ok('yesterday\'s figure stands, marked, when today\'s map is shut', l2[7] === '1500' && /Not read today/.test(l2[22]) && /2027-01-01/.test(l2[22]));
ok('a changed figure is said', /Power IN published \(kW\) was 1500, now 1200/.test(U.merge([Object.assign({}, j, { inKw: 1200 })], t1)[0][22]));
var old2 = [U.COLUMNS, t1[1], U.COLUMNS.map(function (c, i) { return i === 0 ? 'T-7' : i === 21 ? '2026-12-31' : ''; })], nw = U.merge([j, Object.assign({}, j, { id: 'T-8' })], old2);
var sh = U.sheetOf(nw, old2, [{ id: 'T-7', why: 'already sized on the sheet' }]);
eq(sh.table.map(function (r) { return r[0]; }), ['Site ID', 'T-1', 'T-7', 'T-8'], 'a row keeps its place and a new one goes last');
ok('a site that left the list stays, marked', sh.table[2][2] === 'OFF THE LIST' && /already sized/.test(sh.table[2][22]));
eq(sh.writes.map(function (w) { return w.range; }), ['A3:X3', 'A4:X4', 'V2:W4'], 'only the rows that changed, and when each was read');
eq(U.sheetOf(nw, old2, [], true).table[2], old2[2], 'a run of a few sites marks nobody gone'); eq(U.sheetOf(nw, null).writes[0].range, 'A1:X3');
eq(U.COLUMNS.length, 24);
var outMap = U.atLot({ sources: [{ key: 'pseg', utility: 'PSE&G', outcome: 'ok', side: 'gen', grain: 'service-point' }], rows: [{ u: 0, t: 'p', kw: 0, kv: 13, c: [40.0005, -75.0005] }, { u: 0, t: 'p', kw: 12000, kv: 26, c: [40.0006, -75.0006] }] }, one.rings, 'gen');
var two = U.judge(site(), Object.assign(read(), { mapOut: outMap }));
ok('a 26 kV service on the lot with no power IN figure is said first, and the size stays the one that is published', two.propose && two.propose.kw === j.propose.kw && /^ANOTHER SERVICE ON THE LOT, 26 kV: 12,000 kW of power OUT and no power IN figure/.test(two.notes[0]) && two.missing.some(function (x) { return x.what === 'The service voltage' && /rate on one electric bill/.test(x.who); }) && !/ANOTHER SERVICE/.test(j.notes.join(' ')));
var f = U.fills(site(), j); eq(f.cells, { utility: 'PSE&G', substation: 'Hilltop', miles: 0.4, out: 2, in: 1.5 }, 'MW into blank cells'); eq(f.row, 4);
eq(U.fills(site({ utility: 'PSE&G', substation: 'x', miles: '1', out: '1', in: '1' }), j), null, 'a filled cell is never offered');
ok('a figure that is not at a confirmed lot is never offered', !U.fills(site(), far).cells.in && !U.fills(site(), rival).cells.in && /expected/.test(U.fills(site(), rival).cells.utility));
var q = U.asks([gen, Object.assign({}, gen, { id: 'T-9' })]); eq([q.length, q[0].sites.length], [1, 2], 'one question a utility');
eq(U.placeOf({ id: 'T-1', lot: '', notes: 'map: https://www.google.com/maps?q=41.658097,-86.219801&t=k' }, null).lat, 41.658097, 'a map link on the row locates it');
var typed = [U.COLUMNS, U.COLUMNS.map(function (c, i) { return i === 0 ? 'T-1' : i === 23 ? '40.123456, -75.654321' : ''; })];
eq(U.placeOf({ id: 'T-1', lot: '', notes: '' }, typed).lng, -75.654321, 'so does the Location column'); eq(U.placeOf({ id: 'T-2', lot: '', notes: '' }, typed), null);
typed[1][1] = '1 Sample St'; eq(U.placeOf({ id: 'T-1', address: '1 Sample St', lot: '', notes: '' }, typed, true).provider, 'the sheet');
eq(U.placeOf({ id: 'T-1', address: '9 Other Rd', lot: '', notes: '' }, typed, true), null, 'a point typed for one address is not used for another');
eq(U.placeOf({ id: 'T-1', lot: '', notes: 'maps?q=41.658097,-86.219801' }, null, true), null, 'a map link never goes ahead of the address lookup');
var md = U.markdown([j, far], got.left, 'now', [f]); ok('the report says what it is', /Proposed, not confirmed: 1,500 kW \/ 6,000 kWh/.test(md) && /Left out: T-2/.test(md));

/* ── the run, on a fake set of engines ── */
var asked = [], eng = { geocode: function (x) { asked.push(x); return Promise.resolve(P); }, parcel: function () { return Promise.resolve({ status: 200, body: { ok: true, nearest: true, apn: 'n', ring: [[40, -75], [40, -75.1], [40.1, -75]] } }); }, hosting: function (o) { asked.push(o.mode); return Promise.resolve({ status: 200, body: host() }); },
  substations: function () { return Promise.resolve({ list: [{ name: 'UNKNOWN123', distanceKm: 1, voltageKv: 138 }] }); }, lotsAround: function () { return Promise.resolve(near); }, lotMap: function () { return Promise.resolve(map([{ u: 0, t: 'p', kw: 1500, c: [40.0005, -75.0005] }])); }, clearOn: function () { return Promise.resolve({ ok: true, clear: { sqFt: 500 }, buildings: { read: false } }); } };
var wide = Object.assign({}, got.sites[0], { address: '10–14 Sample St, Ste 200, Exampleton, NJ 07000' });
RUN.run([wide], { make: function () { return eng; }, now: '2027-01-01T08:00:00Z' }).then(function (res) {
  eq(asked, ['10 Sample St, Exampleton, NJ 07000', 'storage'], 'a range and a suite are not sent to the geocoder, and a battery is asked about');
  eq([res.sites[0].status, res.sites[0].substation, res.sites[0].clearSqFt], ['proposed', '', null], 'an unnamed substation stays blank; a lot with unread buildings has no clear ground');
  ok('the CSV reads back', S.csvRows(RUN.csv(res.table)).length === 2);
  asked.length = 0; var fixed = U.COLUMNS.map(function (c, i) { return i === 0 ? wide.id : i === 1 ? wide.address : i === 23 ? '40.000500, -75.000500' : ''; });
  return RUN.run([wide], { make: function () { return eng; }, now: 'x', previous: [U.COLUMNS, fixed] });
}).then(function (res) {
  eq([asked, res.sites[0].place], [['storage'], '40.000500, -75.000500'], 'a location typed on the sheet is read there: no address lookup overrides it');
  return RUN.run([got.sites[0]], { make: function () { return Object.assign({}, eng, { hosting: function () { return Promise.reject(new Error('down')); } }); }, now: 'x' });
}).then(function (res) {
  eq(res.sites[0].status, 'unread', 'a dead service stops no run');
  ok('AEP\'s shut map is on the record for both companies', ['aep-ohio', 'im'].every(function (k) { return /closed/.test(HS.byKey(k).access.words); }));
  var src = fs.readFileSync(path.join(__dirname, '../_lib/utility-scrub.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../utility-scrub.js'), 'utf8');
  ok('no site, company or sheet of a customer is in the source', !/BESS-0|docs\.google|[A-Za-z0-9_-]{40,}/.test(src.replace(/[─=]{5,}/g, '')));
  console.log('tutilityscrub: ' + passed + ' checks passed');
}).catch(function (e) { console.error(e); process.exit(1); });
