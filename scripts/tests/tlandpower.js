/* scripts/tests/tlandpower.js — the Land desk's power check and its parcel intake.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   Offline: the engines are stand-ins with the real engines' shapes; the real
   ones are read by scripts/land-power.js. Stand-in figures only. */
'use strict';
var assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
var LS = require('../_lib/land-screen'), LP = require('../_lib/land-power'), CLI = require('../land-power'), IN = require('../land-intake');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; }
var G = require('../../api/_lib/portfolio/grid-screen');
/* the national door's own answer, with no network: firebase-admin is intercepted at load, as tgridscreen.js does (CI
   runs this with no npm install, and api/_lib/admin.js requires it at load) */
(function () {
  var Module = require('module'), _load = Module._load;
  function none() { throw new Error('firebase-admin is a stand-in in this test'); }
  var FAKE = { apps: [], initializeApp: function () { FAKE.apps.push({}); }, credential: { cert: function (k) { return k; } }, firestore: none, auth: none };
  Module._load = function (request) { return request === 'firebase-admin' ? FAKE : _load.apply(this, arguments); };
  try { require('../../api/_lib/admin.js'); } finally { Module._load = _load; }
}());
var HC = require('../../api/hosting-capacity')._helpers, HS = require('../../api/_lib/hosting-sources');
/* a circuit's record as ComEd publishes it, read by the registry and answered by the door on a battery's question */
function comedAnswer(attrs) {
  var ce = HS.byKey('comed'), circuits = HS.normalize(ce, ce, [{ layer: ce.layers[0], features: [{ attributes: attrs, geometry: null }] }], { lat: 41.5, lng: -87.6, mode: 'storage' });
  return HC.compose({ unit: { kw: 500, kwh: 0, name: 'Battery' } }, 'storage', { candidates: [{ registryKey: 'comed', display: ce.display, eiaId: ce.eiaIds[0] }], states: ['IL'], confident: true, source: 't' },
    [{ entry: ce, r: { outcome: 'features', circuits: circuits, source: { key: 'comed', label: 'ComEd hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 0 } } }], [], 41.5, -87.6);
}

function engines(over) {
  var calls = { geocode: 0, substations: 0, territory: 0, hosting: 0 };
  var e = {
    calls: calls,
    geocode: function (a) { calls.geocode++; return Promise.resolve(/Area/.test(a) ? { lat: 41, lng: -88, precision: 'area', provider: 'census' } : { lat: 41.5, lng: -88.1, precision: 'exact', provider: 'census', resolved: a }); },
    substations: function () { calls.substations++; return Promise.resolve({ source: 'hifld', list: [{ name: 'UNKNOWN4242', lat: 41.5051234567, lng: -88.1, distanceKm: 0.57, voltageKv: 34.5, owner: 'NOT AVAILABLE' }, { name: 'Far Sub', lat: 41.6, lng: -88.1, distanceKm: 11, voltageKv: 138, owner: 'A Co' }] }); },
    territory: function () { calls.territory++; return Promise.resolve({ confident: true, candidates: [{ display: 'ComEd', registryKey: 'comed', eiaId: '4110' }] }); },
    hosting: function () { calls.hosting++; return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { key: 'comed', display: 'ComEd' }, territory: { confident: true, candidates: [] }, best: 0,
      source: { label: 'Stand-in published map', refreshed: '2026-01-02' }, circuits: [{ id: 'C1', substation: 'S1', storageKw: 1500, genKw: 1500, loadKw: 900, queuedKw: 0, basis: 'storage' }] } }); },
    fromHosting: G.fromHosting
  };
  Object.keys(over || {}).forEach(function (k) { e[k] = over[k]; });
  return e;
}
var ROW = { id: 'p1', address: '1 Test Rd, Joliet, IL', county: 'Will', state: 'IL', lat: '', lng: '', acres: 4, utility: '', substation: '' };

(async function () {
  /* 1 one parcel: located by its address, the nearest substation, the utility, the published figure */
  var e = engines(), read = await LP.check(ROW, e, { bulk: [], now: '2026-01-05T00:00:00Z' }), ap = LP.apply(ROW, read);
  ok(read.located.basis === 'geocoded' && e.calls.geocode === 1, 'a row with no coordinates is located by its address');
  ok(ap.row.lat === 41.5 && /address match/.test(ap.row.geocode), 'the coordinates and how they were found are written');
  ok(/Unnamed on the federal record \(id 4242\)/.test(ap.row.substation) && ap.row.subKv === 34.5 && ap.row.subLat === 41.505123 && ap.row.subOwner === undefined, 'the nearest substation, its placeholder name said as one, no "NOT AVAILABLE" owner');
  ok(read.substations.length === 2 && read.substations[0].miles === 0.35, 'up to three are kept on the reading, nearest first, in miles');
  ok(ap.row.utility === 'ComEd' && ap.row.utilityNote === '', 'one utility named with confidence is written down');
  ok(ap.row.hostingKw === 1500 && ap.row.hostingSide === 'storage' && ap.row.hostingAsOf === '2026-01-02' && /circuit C1/.test(ap.row.hostingNote) && /load 900 kW/.test(ap.row.hostingNote), 'the published figure, its side, its date and its circuit');
  ok(ap.row.powerAt === '2026-01-05' && ap.differs.length === 0, 'the day it was checked');
  var sr = LS.screenRow(Object.assign({}, ap.row, { floodZone: 'X', zoning: 'I-1', owner: 'O', ownerMailing: 'M' }), LS.cleanTerms({ zones: ['COMED'], screen: { minSiteKw: 1000 } }));
  ok(sr.verdict === 'screen-pass' && /covers 1000 kW/.test(sr.power) && sr.powerRank === 0, 'the screen reads it: ' + sr.power);
  ok(LS.screenRow(Object.assign({}, ap.row, { hostingKw: 200 }), LS.cleanTerms({ screen: { minSiteKw: 1000 } })).powerRank === 2, 'a figure under the asked size ranks last and is never a verdict');
  ok(LS.screenRow(ROW, LS.cleanTerms({})).power === 'power not checked', 'an unchecked parcel says so');

  /* 1b THE FIGURE ON THE ROW IS THE BATTERY'S (2026-12-29, Thomas: "Yes, use net load"). ComEd's own records through
     the registry's reader, the real door and the screen's reader: a circuit whose generation side is full carries what a
     battery can charge at, says which side that is and what is left to send back, and never "0 kW" */
  function comedRow(attrs) { return LP.check(ROW, engines({ hosting: function () { return Promise.resolve({ status: 200, body: comedAnswer(attrs) }); } }), { bulk: [], now: '2026-01-05T00:00:00Z' }).then(function (r) { return { read: r, row: LP.apply(ROW, r).row }; }); }
  var f575 = await comedRow({ FDR: 'F575', FDR_N: 'F3563', FDR_Q: 0, SS: 'TDC457', SS_N: 'S0589', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Queue_RD: '11/24/2026' });
  ok(f575.row.hostingKw === 790 && f575.row.hostingSide === 'load', 'F575: 790 kW on the load side, not the 0 kW both ways: ' + f575.row.hostingKw + ' ' + f575.row.hostingSide);
  ok(/circuit F575 \(alias F3563\) · substation TDC457 \(alias S0589\)/.test(f575.row.hostingNote), 'the circuit and the substation under both of ComEd\'s names: ' + f575.row.hostingNote);
  ok(/generation 0 kW, load 790 kW · a battery is sized on the load side: 790 kW, nothing to send back/.test(f575.row.hostingNote) && !/storage 0 kW/.test(f575.row.hostingNote), 'both sides said, the both-ways figure is not the battery\'s: ' + f575.row.hostingNote);
  var s575 = LS.screenRow(f575.row, LS.cleanTerms({ screen: { minSiteKw: 500 } }));
  ok(s575.powerRank === 0 && s575.power === 'published 790 kW on the load side covers 500 kW', 'it ranks with the parcels that have power: ' + s575.power);
  var b575 = LS.screenRow(f575.row, LS.cleanTerms({ screen: { minSiteKw: 1000 } }));
  ok(b575.powerRank === 2 && b575.power === 'published 790 kW on the load side is under 1000 kW (a study decides)' && b575.verdict === s575.verdict, 'under the asked size it ranks last and is never a verdict: ' + b575.power);
  ok(LS.screenRow(f575.row, LS.cleanTerms({})).power === 'published 790 kW on the load side', 'with no asked size, the figure and its side');
  var z = await comedRow({ FDR: 'Z13783', FDR_N: 'F5715', FDR_Q: 0, SS: 'TSS137', SS_N: 'S0667', FDR_BP: 'No', PV_HC_kW: 356.52, EV_HC_kW: 2160, BESS_HC: 356.52, Queue_RD: '11/24/2026' });
  ok(z.row.hostingKw === 2160 && /2160 kW, about 357 kW to send back/.test(z.row.hostingNote), 'where the generation side has room, what can be sent back is said: ' + z.row.hostingNote);
  var q = await comedRow({ FDR: 'Z2', FDR_N: 'F2', FDR_Q: 500, SS: 'TSS1', SS_N: 'S1', FDR_BP: 'No', PV_HC_kW: 400, EV_HC_kW: 2160, BESS_HC: 400, Queue_RD: '11/24/2026' });
  ok(q.row.hostingKw === 2160 && /nothing to send back/.test(q.row.hostingNote), 'a generation queue is generation\'s: it takes nothing off what a battery can charge at');
  ok(LP.batteryWords({ kw: 10, exportKw: null, genUnanswered: true }) === 'a battery is sized on the load side: 10 kW, the generation side did not answer this time' &&
    /the generation side was not read$/.test(LP.batteryWords({ kw: 10, exportKw: null, genNotAsked: true })) && /what it can send back is not published$/.test(LP.batteryWords({ kw: 10, exportKw: null })), 'a generation side that was not read is never "not published"');
  ok(/published generation 0 kW, load 790 kW; a battery is sized on the load side: 790 kW, nothing to send back/.test(CLI.report({ done: [{ id: 'p1', read: f575.read }], left: 0 })), 'the command says the same');

  /* 2 what a person wrote stays; a different reading is named */
  var kept = LP.apply(Object.assign({}, ROW, { substation: 'Mill Road Sub', subKv: 12.5, utility: 'ComEd' }), read);
  ok(kept.row.substation === 'Mill Road Sub' && kept.row.subKv === 12.5, 'the sheet stands');
  ok(kept.differs.map(function (d) { return d.field; }).join() === 'substation,subKv', 'and the difference is reported: ' + JSON.stringify(kept.differs.map(function (d) { return d.field; })));

  /* 3 an address that is only the middle of its area is not the property */
  var e3 = engines(), r3 = await LP.check({ id: 'p3', address: 'Area Rd, Somewhere, IL' }, e3, {});
  ok(r3.located === null && e3.calls.substations === 0 && /did not resolve to the property/.test(r3.notes.join()), 'no power is read for another place');
  ok(LP.apply({ id: 'p3' }, r3).row.lat === undefined, 'and no coordinates are written');
  var r3b = await LP.check({ id: 'p4' }, engines(), {});
  ok(/no coordinates and no address/.test(r3b.notes.join()), 'a row with neither says so');

  /* 4 more than one utility is said, never picked */
  var e4 = engines({ territory: function () { return Promise.resolve({ confident: false, candidates: [{ display: 'A Electric', registryKey: 'comed' }, { display: 'B Co-op' }] }); } });
  var a4 = LP.apply(ROW, await LP.check(ROW, e4, { bulk: [] }));
  ok(!a4.row.utility && /A Electric, B Co-op/.test(a4.row.utilityNote) && /confirm the serving utility with a bill/.test(a4.row.utilityNote), 'two utilities: named, none written');

  /* 5 a utility outside the batch allowlist is not read in a batch */
  var e5 = engines({ territory: function () { return Promise.resolve({ confident: true, candidates: [{ display: 'Other Power', registryKey: 'other-power' }] }); } });
  var r5 = await LP.check(ROW, e5, { bulk: ['listed-utility'] });
  ok(e5.calls.hosting === 0 && r5.hosting.coverage === 'single-only', 'its map is not asked');
  ok(/one parcel at a time/.test(LP.apply(ROW, r5).row.hostingNote) && LP.apply(ROW, r5).row.hostingKw === '', 'and the row says how to ask');
  var r5b = await LP.check(ROW, e5, { bulk: ['listed-utility'], single: true });
  ok(e5.calls.hosting === 1 && r5b.hosting.coverage === 'read', 'one parcel, asked for by name, is read');
  ok(LP.mayBatch({ candidates: [{ registryKey: 'listed-utility' }, { registryKey: 'x', weak: true }] }, LP.allowedSet(['listed-utility'])), 'a weak candidate does not decide');
  ok(LP.mayBatch({ candidates: [{ display: 'No map Co-op' }] }, LP.allowedSet([])), 'a utility with no map on the registry has nothing to read');
  var e5c = engines(), r5c = await LP.check(ROW, e5c, { hosting: false });
  ok(e5c.calls.hosting === 0 && r5c.hosting.coverage === 'not-asked', '--no-hosting asks no map');

  /* 6 an engine that does not answer is said, and the rest stands */
  var e6 = engines({ substations: function () { return Promise.reject(new Error('down')); }, hosting: function () { return Promise.resolve({ status: 502, body: { error: 'timed out' } }); } });
  var r6 = await LP.check(ROW, e6, { bulk: [] }), a6 = LP.apply(ROW, r6);
  ok(/substation record did not answer/.test(r6.notes.join()) && /hosting-capacity door did not answer/.test(r6.notes.join()), 'both are named');
  ok(a6.row.utility === 'ComEd' && !a6.row.substation && a6.row.hostingKw === undefined, 'the utility is still written; nothing is invented for the rest');
  var e6b = engines({ hosting: function () { return Promise.resolve({ status: 200, body: { coverage: 'none', note: 'This utility publishes no hosting capacity.', utility: { display: 'ComEd' }, territory: { confident: true } } }); } });
  var a6b = LP.apply(ROW, await LP.check(ROW, e6b, { bulk: [] }));
  ok(a6b.row.hostingKw === '' && /publishes no hosting capacity/.test(a6b.row.hostingNote) && /Verify with ComEd/.test(a6b.row.hostingNote), 'no figure published is said in the utility\'s words, with who to verify with');

  /* 7 the command: only unchecked rows, the limit, the sheet rewritten with its extra columns kept, the previous sheet kept */
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tlandpower-')), cand = path.join(dir, 'candidates.csv');
  fs.writeFileSync(cand, 'id,address,lat,lng,myNote,powerAt\nA,,41.5,-88.1,keep me,\nB,,41.5,-88.1,,2026-01-01\nC,,41.5,-88.1,,\n');
  var e7 = engines(), res = await CLI.run({ candidates: cand, terms: {}, limit: 1, bulk: [], now: '2026-01-05T00:00:00Z' }, e7);
  ok(res.done.length === 1 && res.done[0].id === 'A' && res.left === 1 && e7.calls.geocode === 0, 'one unchecked row read, by its own coordinates; one left');
  var back = LS.parseCsv(fs.readFileSync(cand, 'utf8'));
  ok(back.length === 3 && back[0].myNote === 'keep me' && back[0].powerAt === '2026-01-05' && back[1].powerAt === '2026-01-01' && back[2].powerAt === '', 'the sheet is rewritten, a person\'s own column kept');
  ok(fs.existsSync(cand + '.bak') && JSON.parse(fs.readFileSync(path.join(dir, 'power.json'), 'utf8')).A.substations.length === 2, 'the previous sheet and every reading are kept');
  ok(/1 parcel read, 1 still to check/.test(CLI.report(res)) && /never a will-serve/.test(CLI.report(res)), 'the report says what it is');
  var dry = await CLI.run({ candidates: cand, terms: {}, limit: 5, bulk: [], dryRun: true }, engines());
  ok(dry.done.length === 1 && LS.parseCsv(fs.readFileSync(cand, 'utf8'))[2].powerAt === '', 'a dry run writes nothing');
  var one = await CLI.run({ candidates: cand, terms: {}, limit: 5, bulk: [], id: 'B', single: true, now: '2026-02-02T00:00:00Z' }, engines());
  ok(one.done.length === 1 && LS.parseCsv(fs.readFileSync(cand, 'utf8'))[1].powerAt === '2026-02-02', 'one parcel by name is read again');

  /* 8 the intake: headings understood, said when not, contact details never carried, blanks filled, the sheet stands */
  var list = path.join(dir, 'list.csv');
  fs.writeFileSync(list, 'address_line_1,address_city,address_state,address_postal_code,apn,county,latitude,longitude,lot_area,zoning,reported_owner_name,reported_mailing_address_line_1,reported_mailing_address_city,reported_mailing_address_state,reported_mailing_address_postal_code,contact_phone_1,contact_email_1,mystery\n' +
    '100 Mill Rd,Joliet,IL,60436,30-07-21-400-012,Will County,41.49,-88.12,217800,I-2,Mill Road Holdings LLC,PO Box 9,Naperville,IL,60540,555-0100,a@b.co,zzz\n' +
    '200 Mill Rd,Joliet,IL,60436,30-07-21-400-013,Will County,1054321,1876543,,I-2,Other LLC,,,,,,,\n');
  var ex = LS.fromExport(LS.parseCsv(fs.readFileSync(list, 'utf8')), { source: 'Stand-in export', date: '2026-01-05', lotAreaUnit: 'sf' });
  ok(ex.rows.length === 2 && ex.rows[0].id === 'IL-WILL-300721400012' && ex.rows[0].acres === 5 && ex.rows[0].owner === 'Mill Road Holdings LLC' && ex.rows[0].ownerMailing === 'PO Box 9, Naperville, IL 60540', 'a parcel, its acres from square feet, its owner of record and mailing address');
  ok(ex.withheld.join() === 'contact_phone_1,contact_email_1' && ex.unmapped.join() === 'mystery' && JSON.stringify(ex.rows).indexOf('555-0100') < 0 && JSON.stringify(ex.rows).indexOf('a@b.co') < 0, 'a phone and an email are never carried; an unknown column is named');
  ok(ex.rows[1].lat === '' && /not latitude and longitude/.test(ex.notes.join()), 'state-plane coordinates are not taken for latitude and longitude');
  var noUnit = LS.fromExport([{ apn: '1', state: 'IL', county: 'Will', lot_area: '217800' }], {});
  ok(noUnit.rows[0].acres === '' && /say which/.test(noUnit.notes.join()) && noUnit.unmapped.join() === 'lot_area', 'a lot area with no unit is not guessed');
  ok(LS.fromExport([{ 'Lot Size (Acres)': '3.5', 'Parcel ID': '9', State: 'VA' }], {}).rows[0].acres === 3.5 && LS.fromExport([{ note: 'x' }], {}).rows.length === 0, 'the usual headings read; a row with no parcel number and no address is not taken');
  fs.writeFileSync(cand, 'id,address,county,state,apn,acres,owner,zoning,myNote\nIL-WILL-300721400012,,Will,IL,30-07-21-400-012,4.8,,I-3,mine\n');
  var inRes = IN.run({ file: list, candidates: cand, source: 'Stand-in export', date: '2026-01-05', lotAreaUnit: 'sf' });
  var after = LS.parseCsv(fs.readFileSync(cand, 'utf8'));
  ok(inRes.merged.added === 1 && inRes.merged.filled === 1 && after.length === 2 && after[0].myNote === 'mine', 'one new parcel, one filled, a person\'s column kept');
  ok(after[0].owner === 'Mill Road Holdings LLC' && after[0].acres === '4.8' && after[0].zoning === 'I-3', 'blanks filled; what a person wrote stands');
  ok(inRes.merged.conflicts.map(function (c) { return c.field; }).join() === 'acres,zoning' && /The list disagrees with the sheet on 2 facts/.test(IN.report(inRes, {})), 'and the disagreement is reported');
  ok(IN.run({ file: list, candidates: cand, source: 'Stand-in export', lotAreaUnit: 'sf' }).merged.added === 0, 'a second intake adds nothing twice');

  /* 9 this file's engines are handed in: no lookup, registry or figure of its own */
  var src = fs.readFileSync(path.join(__dirname, '..', '_lib', 'land-power.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'land-power.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'land-intake.js'), 'utf8');
  ok(!/https?:\/\//.test(src) && !/\$\s?\d|per UCAP/i.test(src), 'no service address and no price in the source');
  var g = require('../../api/grid-atlas'), l1 = g._lookups(), l2 = g._lookups();
  ok(typeof l1.findSubstations === 'function' && typeof l1.geocode === 'function' && l1 !== l2 && l1.sources().substations === null, 'the grid screen hands a script its own lookups, on a closure of its own');
  var LC = require('../_lib/local-caller');
  process.env.VERCEL = '1'; var refused = null; try { LC.install(); } catch (err) { refused = err; } delete process.env.VERCEL;
  ok(refused && /refused on a server/.test(refused.message), 'the local caller is refused on a server');
  console.log('tlandpower: ' + n + ' checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
