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

  /* 10 THE LOT'S CLEAR GROUND (--space, 2026-12-29). A stand-in lot 200 × 150 ft with one 40 × 50 ft building on it. */
  var SP = require('../../api/_lib/portfolio/assess-space'), FT = 1 / 364000, COS = Math.cos(41.5 * Math.PI / 180);
  function at(x, y) { return [41.5 + y * FT, -88.1 + x * FT / COS]; }
  var RING = [at(0, 0), at(200, 0), at(200, 150), at(0, 150)], BLDG = [at(20, 20), at(60, 20), at(60, 70), at(20, 70), at(20, 20)];
  function fema(over) { var j = { features: [{ attributes: { SQFEET: 2000 }, geometry: { rings: [BLDG.map(function (p) { return [p[1], p[0]]; })] } }] }; Object.keys(over || {}).forEach(function (k) { j[k] = over[k]; }); return j; }
  var PARCEL = { ok: true, ring: RING, apn: '30-07-21-400-012', owner: 'Stand-in Owner LLC', acres: 0.69, county: 'Will', source: 'will' };
  /* the REAL engines, offline: their own parcel reader stood in, the building record on a stand-in fetch */
  function real(parcelBody, femaAnswer) {
    var asked = { parcel: [], fetch: 0 };
    var eng = require('../_lib/site-engines').make({ fetch: function () { asked.fetch++; return femaAnswer instanceof Error ? Promise.reject(femaAnswer) : Promise.resolve({ ok: femaAnswer !== 500, status: femaAnswer === 500 ? 500 : 200, json: function () { return Promise.resolve(femaAnswer); } }); } });
    eng.parcel = function (body) { asked.parcel.push(body); return Promise.resolve(typeof parcelBody === 'number' ? { status: parcelBody, body: { error: 'the lookup is down' } } : { status: 200, body: parcelBody }); };
    eng.asked = asked; return eng;
  }
  /* 10a the engines answer the platform's own measure of that lot, and never its outline */
  var lotEng = real(PARCEL, fema()), lot1 = await lotEng.space(41.5, -88.1);
  var direct = SP.measure(RING, { ok: true, list: [{ ring: BLDG }], source: 'FEMA USA Structures' }, {});
  ok(direct.ok === true && direct.buildings.count === 1 && direct.clear.sqFt > 0 && direct.clear.sqFt < direct.lotSqFt, 'the stand-in lot measures: ' + direct.clear.sqFt + ' of ' + direct.lotSqFt + ' sq ft clear');
  ok(lot1.ok === true && JSON.stringify(lot1.space) === JSON.stringify(direct), 'the engines hand back assess-space.js’s own summary, figure for figure');
  ok(lotEng.asked.parcel.length === 1 && lotEng.asked.parcel[0].near === true && lotEng.asked.parcel[0].lat === 41.5 && lotEng.asked.fetch === 1, 'one lot asked through the engines’ own parcel reader (the nearest lot allowed, and said), one read of the building record');
  ok(lot1.apn === '30-07-21-400-012' && lot1.footprints.found === 1 && lot1.footprints.partial === false && JSON.stringify(lot1).indexOf('ring') < 0 && JSON.stringify(lot1).indexOf(String(RING[1][0])) < 0, 'the lot as the assessment keeps it, how many buildings the record found, and no outline');
  /* 10b the power check with space: the three cells, in the measure's own terms */
  var LOT = { id: 'L1', county: 'Will', state: 'IL', apn: '30-07-21-400-012', lat: 41.5, lng: -88.1, acres: 0.69 };
  function withLot(eng) { var c = { n: 0 }; var x = engines({ space: function (la, ln) { c.n++; return eng.space(la, ln); } }); x.lots = c; return x; }
  var eL = withLot(lotEng), rL = await LP.check(LOT, eL, { bulk: [], now: '2026-01-05T00:00:00Z', space: true }), aL = LP.apply(LOT, rL);
  var ACRES = Math.round(direct.clear.sqFt / 43560 * 100) / 100;
  ok(rL.usable.measured === true && rL.usable.clearSqFt === direct.clear.sqFt && aL.row.usableAcres === ACRES && ACRES > 0 && ACRES < 0.69, 'usableAcres is the measure’s clear square feet in acres, two decimals: ' + aL.row.usableAcres);
  ok(aL.row.usableAt === '2026-01-05T00:00:00Z' && aL.row.powerAt === '2026-01-05' && aL.differs.length === 0 && eL.lots.n === 1 && eL.calls.substations === 1, 'the time it was measured, beside the power check it ran with');
  ok(/sq ft on the public record, clear of the lot line by 10 ft and of the 1 building on the lot by 10 ft/.test(aL.row.usableNote) && /parcel 30-07-21-400-012/.test(aL.row.usableNote) && /parking, paving, easements, slope and the zoning setback are not read/.test(aL.row.usableNote), 'one sentence: what the figure is and what it is not: ' + aL.row.usableNote);
  ok(JSON.stringify(rL.usable).indexOf('Stand-in Owner') < 0 && JSON.stringify(rL.usable).indexOf(String(RING[1][0])) < 0 && rL.usable.lot.apn === '30-07-21-400-012' && rL.usable.buildings.source === 'FEMA USA Structures', 'the reading keeps which lot and which record, never the owner or the outline');
  var eNo = withLot(lotEng), rNo = await LP.check(LOT, eNo, { bulk: [], now: '2026-01-05T00:00:00Z' }), aNo = LP.apply(LOT, rNo);
  ok(eNo.lots.n === 0 && rNo.usable === undefined && !('usableAcres' in aNo.row) && !('usableNote' in aNo.row) && !('usableAt' in aNo.row), 'without --space no lot is asked and no cell is written');
  var rBare = await LP.check(LOT, engines(), { bulk: [], space: true });
  ok(rBare.usable.measured === false && /no lot measure/.test(rBare.usable.reason) && !('usableAcres' in LP.apply(LOT, rBare).row) && rBare.substations.length === 2, 'engines with no lot measure say so; the power is still read');
  /* 10c a cell a person wrote is never overwritten */
  var typed = LP.apply(Object.assign({}, LOT, { usableAcres: '0.9' }), rL);
  ok(typed.row.usableAcres === '0.9' && !typed.row.usableNote && !typed.row.usableAt && typed.differs.map(function (d) { return d.field; }).join() === 'usableAcres' && typed.differs[0].read === String(ACRES), 'a typed figure stands, no sentence or time is put beside it, and the different reading is named');
  ok(LP.apply(Object.assign({}, LOT, { usableAcres: String(ACRES), usableNote: 'mine' }), rL).differs.length === 0, 'the same figure on the sheet is no difference');
  var noted = LP.apply(Object.assign({}, LOT, { usableNote: 'walked it in March' }), rL);
  ok(noted.row.usableAcres === ACRES && noted.row.usableNote === 'walked it in March' && noted.row.usableAt === '2026-01-05T00:00:00Z' && noted.differs.map(function (d) { return d.field; }).join() === 'usableNote', 'a typed sentence stands beside a figure the reading wrote, and is named as not this reading’s');
  /* 10d the parcel does not answer: blanks and the reason, never a zero */
  var missEng = real({ ok: false, reason: 'no parcel record here', tried: ['will'], licensed: 'not-configured' }, fema());
  var rMiss = await LP.check(LOT, withLot(missEng), { bulk: [], now: '2026-01-05T00:00:00Z', space: true }), aMiss = LP.apply(LOT, rMiss);
  ok(rMiss.usable.measured === false && /parcel under the point was not read/.test(rMiss.usable.reason) && /public parcel layer here \(will\) has none/.test(rMiss.usable.reason) && /licensed parcel source is not switched on/.test(rMiss.usable.reason), 'no lot: the lookup’s own reason, and which sources were asked: ' + rMiss.usable.reason);
  ok(!('usableAcres' in aMiss.row) && !('usableNote' in aMiss.row) && !('usableAt' in aMiss.row) && missEng.asked.fetch === 0 && aMiss.row.powerAt === '2026-01-05' && !!aMiss.row.utility && aMiss.row.utility === ap.row.utility, 'the three cells stay blank (never 0), no building is asked for, and the power check stands');
  var rDown = await LP.check(LOT, withLot(real(502, fema())), { bulk: [], space: true });
  ok(rDown.usable.measured === false && /the lookup is down/.test(rDown.usable.reason), 'a lookup that fails is said to have failed');
  var rThrew = await LP.check(LOT, engines({ space: function () { return Promise.reject(new Error('socket hang up')); } }), { bulk: [], space: true });
  ok(rThrew.usable.measured === false && /the lot was not read: socket hang up/.test(rThrew.usable.reason) && rThrew.substations.length === 2 && rThrew.hosting.coverage === 'read', 'an engine that throws fails the lot alone');
  var rNowhere = await LP.check({ id: 'p4', apn: '1' }, withLot(lotEng), { space: true });
  ok(rNowhere.located === null && rNowhere.usable.measured === false && /not located/.test(rNowhere.usable.reason), 'a row that is not located has no lot read');
  /* 10e the buildings do not answer, or only part of them: no figure, because it would be an upper bound */
  var rNoB = await LP.check(LOT, withLot(real(PARCEL, 500)), { bulk: [], space: true }), rCut = await LP.check(LOT, withLot(real(PARCEL, fema({ exceededTransferLimit: true }))), { bulk: [], space: true });
  var rGone = await LP.check(LOT, withLot(real(PARCEL, new Error('down'))), { bulk: [], space: true });
  ok(rNoB.usable.measured === false && /building footprints on the lot were not read \(FEMA USA Structures did not answer/.test(rNoB.usable.reason) && /upper bound/.test(rNoB.usable.reason) && !('usableAcres' in LP.apply(LOT, rNoB).row), 'the building record refused: ' + rNoB.usable.reason);
  ok(rGone.usable.measured === false && /were not read/.test(rGone.usable.reason) && rCut.usable.measured === false && /cut its answer short/.test(rCut.usable.reason) && !('usableAcres' in LP.apply(LOT, rCut).row), 'the record down, or its answer cut short, is no figure either');
  /* 10f whose lot it is, and a whole reading of it (the engines' answer, stood in) */
  function ans(over, space) {
    var a = { ok: true, apn: '30-07-21-400-012', acres: 0.69, source: 'will', at: 'x', footprints: { found: 1, partial: false },
      space: { v: 1, ok: true, lotSqFt: 30000, buildings: { read: true, count: 1, sqFt: 2000, source: 'Stand-in building record' }, openSqFt: 28000, setbackFt: 10, buildingClearFt: 10, clear: { sqFt: 21780, rect: { wFt: 132, dFt: 64 }, runs: {}, gridFt: 4, coarsened: false } } };
    Object.keys(over || {}).forEach(function (k) { a[k] = over[k]; }); Object.keys(space || {}).forEach(function (k) { a.space[k] = space[k]; });
    return a;
  }
  function use(row, a, pt) { return LP.usableOf(row, a, 't', pt || { lat: 41.5, lng: -88.1, basis: 'sheet' }); }
  ok(use(LOT, ans()).acres === 0.5 && use(LOT, ans()).measured === true, 'half an acre of square feet is 0.5 ac');
  var other = use(Object.assign({}, LOT, { apn: '30-07-21-400-099' }), ans());
  ok(other.measured === false && /is parcel 30-07-21-400-012 and the sheet says 30-07-21-400-099/.test(other.reason) && other.lot.apn === '30-07-21-400-012', 'another parcel number under the point: not this row’s lot, both numbers named');
  ok(use(Object.assign({}, LOT, { apn: '3007214000120000' }), ans()).measured && use(Object.assign({}, LOT, { apn: '30 07 21 400 012' }), ans({ apn: '3007214000120000' })).measured && !use(Object.assign({}, LOT, { apn: '30-07' }), ans()).measured, 'one parcel number written two ways is one parcel; a fragment is not');
  var near = ans({ nearest: true, nearestFt: 14 }), road = use(Object.assign({}, LOT, { apn: '' }), near), onIt = use(LOT, near);
  ok(road.measured === false && /on no lot/.test(road.reason) && /about 14 ft away/.test(road.reason) && /parcel 30-07-21-400-012, 0\.69 ac on the record/.test(road.reason) && !/geocode cell/.test(road.reason), 'the nearest lot with no number to confirm it is named, not written');
  ok(onIt.measured === true && /the row’s point is about 14 ft off it/.test(LP.usableNote(onIt)), 'the nearest lot the row’s own parcel number confirms is written, and the sentence says the point is off it');
  var byAddr = use(Object.assign({}, LOT, { apn: '' }), ans(), { lat: 41.5, lng: -88.1, basis: 'geocoded' }), bySheet = use(Object.assign({}, LOT, { apn: '', geocode: 'address match · census' }), ans());
  ok(byAddr.measured === false && /placed by its address/.test(byAddr.reason) && /clear its geocode cell/.test(byAddr.reason) && bySheet.measured === false && /placed by its address/.test(bySheet.reason), 'an address match puts a row on its street: with no number to confirm the lot, none is written');
  ok(use(LOT, ans(), { lat: 41.5, lng: -88.1, basis: 'geocoded' }).measured === true && use(Object.assign({}, LOT, { apn: '' }), ans()).measured === true && use(LOT, ans({ apn: null })).measured === true, 'the parcel number confirms an address match; the sheet’s own coordinates on a lot need none');
  ok(!use(LOT, ans({ partial: true })).measured && /outline was cut short/.test(use(LOT, ans({ partial: true })).reason) && !use(LOT, ans({ space: { v: 1, ok: false, reason: 'the parcel record carries no outline' } })).measured && /carries no outline/.test(use(LOT, ans({ space: { v: 1, ok: false, reason: 'the parcel record carries no outline' } })).reason), 'part of an outline, or none, is no measure');
  ok(!use(LOT, ans({ footprints: { found: 3, partial: false } })).measured && /shows 3 buildings on the lot and the measure counted 1/.test(use(LOT, ans({ footprints: { found: 3, partial: false } })).reason) && !use(LOT, ans({}, { buildings: { read: false, reason: 'no answer' } })).measured, 'more buildings on the record than the measure counted, or none read, is no figure');
  var zero = use(LOT, ans({}, { clear: { sqFt: 0, rect: null, runs: {}, gridFt: 4, coarsened: false } })), aZero = LP.apply(LOT, { id: 'L1', at: '2026-01-05T00:00:00Z', notes: [], located: { lat: 41.5, lng: -88.1, basis: 'sheet' }, usable: zero, power: false });
  ok(zero.measured === true && aZero.row.usableAcres === 0 && /; no clear rectangle \(/.test(aZero.row.usableNote) && LS.screenRow(aZero.row, LS.cleanTerms({ screen: { minUsableAcres: 0.4 } })).reasons.join().indexOf('0 ac of usable ground') >= 0, 'a lot measured with nothing clear is a zero, written, and the screen reads it as a fact');
  ok(/measured on a 16 ft grid, so the figure is conservative/.test(LP.usableNote(use(LOT, ans({}, { clear: { sqFt: 21780, rect: { wFt: 132, dFt: 64 }, runs: {}, gridFt: 16, coarsened: true } })))) && aZero.row.powerAt === undefined, 'a coarser grid is said; a lot read alone stamps no power check');
  var bare = use(LOT, ans({ footprints: { found: 0, partial: false } }, { buildings: { read: true, count: 0, sqFt: 0, source: 'Stand-in building record' } }));
  ok(bare.measured === true && /clear of the lot line by 10 ft, with no building on the record for the lot; /.test(LP.usableNote(bare)) && /the distance is a screening assumption/.test(LP.usableNote(bare)), 'a lot with no building on the record says so');
  ok(/no measure came back/.test(use(LOT, ans({ space: null })).reason) && !use(LOT, ans({}, { clear: { rect: null, runs: {}, gridFt: 4 } })).measured && !use(LOT, null).measured && /gave no answer/.test(use(LOT, null).reason), 'an answer with no figure in it is not a figure');

  /* 10g the command: --space also reads the lot of a parcel checked before, alone, the untried first; the rest as it was */
  var lotCsv = 'id,lat,lng,powerAt,usableAcres,hostingKw,myNote\nA,41.5,-88.1,,,,\nB,41.5,-88.1,2026-01-01,,700,keep me\nC,41.5,-88.1,2026-01-01,0.9,,\nD,41.7,-88.1,2026-01-01,,,\nE,41.5,-88.1,2026-01-01,,,\nF,41.5,-88.1,2026-01-01,,,\n';
  var lotBook = { B: { id: 'B', at: '2026-01-01T00:00:00Z', notes: [], substations: [{ name: 'Kept Sub' }] }, D: { id: 'D', at: '2026-01-01T00:00:00Z', notes: [], usable: { measured: false, at: '2026-01-03T00:00:00Z', reason: 'earlier' } }, F: { id: 'F', at: '2026-01-01T00:00:00Z', notes: [], usable: { measured: false, at: '2026-01-02T00:00:00Z', reason: 'earlier' } } };
  function lotDir() { var d = fs.mkdtempSync(path.join(os.tmpdir(), 'tlandpower-lot-')); fs.writeFileSync(path.join(d, 'candidates.csv'), lotCsv); fs.writeFileSync(path.join(d, 'power.json'), JSON.stringify(lotBook)); return d; }
  function lotEngines() { var c = { n: 0 }; var x = engines({ space: function (la) { c.n++; return Promise.resolve(la === 41.7 ? { ok: false, reason: 'the public parcel layer here (will) has none under the point', at: 'x' } : ans()); } }); x.lots = c; return x; }
  var d1 = lotDir(), c1 = path.join(d1, 'candidates.csv'), e10 = lotEngines();
  var run1 = await CLI.run({ candidates: c1, terms: {}, limit: 10, bulk: [], now: '2026-01-05T00:00:00Z', space: true }, e10);
  ok(run1.done.map(function (x) { return x.id; }).join() === 'A,B,E,F,D' && e10.lots.n === 5 && e10.calls.substations === 1 && e10.calls.hosting === 1, 'the unchecked parcel in full, then the lots never tried, then those tried before, oldest first; the parcel with a figure is left alone: ' + run1.done.map(function (x) { return x.id; }).join());
  var s1 = LS.parseCsv(fs.readFileSync(c1, 'utf8')), b1 = JSON.parse(fs.readFileSync(path.join(d1, 'power.json'), 'utf8'));
  ok(s1[0].powerAt === '2026-01-05' && s1[0].usableAcres === '0.5' && s1[1].usableAcres === '0.5' && s1[1].usableAt === '2026-01-05T00:00:00Z' && /sq ft on the public record/.test(s1[1].usableNote), 'the figure, its sentence and its time are on the sheet');
  ok(s1[1].powerAt === '2026-01-01' && s1[1].hostingKw === '700' && s1[1].myNote === 'keep me' && s1[1].substation === '' && s1[1].utility === '' && s1[1].hostingNote === '', 'a lot read alone leaves the day the power was checked and every power cell as they were');
  ok(s1[2].usableAcres === '0.9' && s1[2].usableNote === '' && s1[3].usableAcres === '' && s1[3].usableNote === '' && s1[3].usableAt === '', 'a typed figure stands; a lot that was not read stays blank, never 0');
  ok((b1.B.substations || [{}])[0].name === 'Kept Sub' && b1.B.at === '2026-01-01T00:00:00Z' && b1.B.usable.measured === true && b1.B.usable.acres === 0.5 && b1.B.power === undefined, 'the lot joins the power reading already kept for the parcel');
  ok(b1.D.usable.measured === false && b1.D.usable.at === '2026-01-05T00:00:00Z' && /parcel under the point was not read: the public parcel layer here \(will\) has none/.test(b1.D.usable.reason) && b1.C === undefined, 'power.json says why a lot has no figure');
  var rep1 = CLI.report(run1);
  ok(run1.lots.measured === 4 && run1.lots.unread === 1 && run1.lots.waiting === 0 && /- B · lot only \(the power on the sheet stands\) · lot 0\.5 ac clear/.test(rep1) && /- D · lot only .* lot not measured: the parcel under the point was not read/.test(rep1) && /Lots: 4 measured on this run; 1 on the sheet could not be read \(power\.json says why/.test(rep1) && !/not reached yet/.test(rep1) && /never a site plan/.test(rep1), 'the report says each lot, and what the figure is');
  ok(/- A · Unnamed on the federal record \(id 4242\) 34\.5 kV 0\.35 mi · [^·]+ · published .* · lot 0\.5 ac clear/.test(rep1), 'a parcel read in full says its power and its lot on one line');
  var sameDay = await CLI.run({ candidates: c1, terms: {}, limit: 10, bulk: [], now: '2026-01-05T09:00:00Z', space: true }, lotEngines());
  var nextDay = await CLI.run({ candidates: c1, terms: {}, limit: 10, bulk: [], now: '2026-01-06T00:00:00Z', space: true }, lotEngines());
  ok(sameDay.done.length === 0 && /Power check: 0 parcels read/.test(CLI.report(sameDay)) && sameDay.lots.unread === 1 && nextDay.done.map(function (x) { return x.id; }).join() === 'D' && nextDay.done[0].read.power === false, 'a lot that could not be read is not asked for again the same day; a later day tries it once more');
  var d2 = lotDir(), c2 = path.join(d2, 'candidates.csv'), e11 = lotEngines(), run2 = await CLI.run({ candidates: c2, terms: {}, limit: 2, bulk: [], dryRun: true, space: true }, e11);
  ok(run2.done.map(function (x) { return x.id; }).join() === 'A,B' && fs.readFileSync(c2, 'utf8') === lotCsv && fs.readFileSync(path.join(d2, 'power.json'), 'utf8') === JSON.stringify(lotBook) && !fs.existsSync(c2 + '.bak'), 'the limit counts the lots too, and a dry run writes nothing');
  ok(run2.lots.measured === 2 && run2.lots.unread === 2 && run2.lots.waiting === 1 && /2 on the sheet could not be read/.test(CLI.report(run2)) && /1 not reached yet \(run --space again\)/.test(CLI.report(run2)), 'and the report counts the lots tried without a figure apart from those not reached yet');
  var e12 = lotEngines(), run3 = await CLI.run({ candidates: c2, terms: {}, limit: 10, bulk: [], now: '2026-01-06T00:00:00Z' }, e12), s3 = LS.parseCsv(fs.readFileSync(c2, 'utf8'));
  ok(run3.done.map(function (x) { return x.id; }).join() === 'A' && e12.lots.n === 0 && run3.lots === undefined && s3[0].usableAcres === '' && !/Lots:|lot /.test(CLI.report(run3)), 'without --space the command reads what it always read and says nothing of lots');
  var run4 = await CLI.run({ candidates: c1, terms: {}, limit: 10, bulk: [], id: 'B', single: true, now: '2026-02-02T00:00:00Z' }, lotEngines()), b4 = JSON.parse(fs.readFileSync(path.join(d1, 'power.json'), 'utf8'));
  ok(run4.done.length === 1 && b4.B.at === '2026-02-02T00:00:00Z' && b4.B.substations.length === 2 && (b4.B.usable || {}).acres === 0.5 && LS.parseCsv(fs.readFileSync(c1, 'utf8'))[1].usableAcres === '0.5', 'a later power check without --space keeps the lot reading an earlier run made');
  /* a figure a person cleared is measured afresh on the next run, the same day too: only a lot that could not be read waits */
  var d3 = lotDir(), c3 = path.join(d3, 'candidates.csv');
  await CLI.run({ candidates: c3, terms: {}, limit: 10, bulk: [], now: '2026-01-05T00:00:00Z', space: true }, lotEngines());
  var cleared = LS.parseCsv(fs.readFileSync(c3, 'utf8')); cleared[1].usableAcres = ''; cleared[1].usableNote = 'walked it in March'; cleared[1].usableAt = '';
  fs.writeFileSync(c3, LS.toSheet(cleared));
  var afresh = await CLI.run({ candidates: c3, terms: {}, limit: 10, bulk: [], now: '2026-01-05T10:00:00Z', space: true }, lotEngines()), s5 = LS.parseCsv(fs.readFileSync(c3, 'utf8')), b5 = JSON.parse(fs.readFileSync(path.join(d3, 'power.json'), 'utf8'));
  ok(afresh.done.map(function (x) { return x.id; }).join() === 'B' && afresh.done[0].read.power === false && s5[1].usableAcres === '0.5' && s5[1].usableAt === '2026-01-05T10:00:00Z' && s5[1].powerAt === '2026-01-01', 'a figure a person cleared is measured afresh on the next run, the same day too');
  ok(s5[1].usableNote === 'walked it in March' && ((b5.B.usable || {}).differs || [{}])[0].field === 'usableNote' && (b5.B.substations || [{}])[0].name === 'Kept Sub' && /- B · lot only .* · DIFFERS from the sheet: usableNote/.test(CLI.report(afresh)), 'and what a lot read alone found different on the sheet is kept with it, in power.json and in the report');

  /* 10h the library still measures nothing itself: it reads the screen's own helpers and the ONE rule for a circuit's name */
  var libSrc = fs.readFileSync(path.join(__dirname, '..', '_lib', 'land-power.js'), 'utf8');
  ok((libSrc.match(/require\([^)]*\)/g) || []).join() === 'require(\'./land-screen\'),require(\'../../omega-grid-verdict.js\')' && /eng\.space\(/.test(libSrc) && !/https?:\/\//.test(libSrc + fs.readFileSync(path.join(__dirname, '..', 'land-power.js'), 'utf8')), 'the lot is measured by the engines handed in');
  lotEng.close();
  console.log('tlandpower: ' + n + ' checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
