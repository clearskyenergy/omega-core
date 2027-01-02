/* scripts/tests/tfeasibilityrun.js — the Dev Co desk's run: an address in, a go / no-go and the deck out.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   Offline: the engines are stand-ins with the real engines' shapes. The study, the judge and
   the deck writer are the real ones; their own rules are held by tfeasibility.js. */
'use strict';
var assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; }
/* the door loads the shared auth module, which loads the Firebase SDK: this test reads no database */
var Module = require('module'), load = Module._load;
Module._load = function (name) { if (name === 'firebase-admin') { try { return load.apply(this, arguments); } catch (e) { return {}; } } return load.apply(this, arguments); };
var FR = require('../feasibility-run'), BF = require('../_lib/bess-fixtures');

function engines(over) {
  var calls = { geocode: 0, atlas: 0, hosting: 0, parcel: 0, network: 0, water: 0, vicinity: 0 };
  var e = {
    calls: calls, caller: { uid: 'local-script', orgId: 'clearsky-usa.com', staff: true },
    geocode: function (a) { calls.geocode++; return Promise.resolve(/Somewhere/.test(a) ? { lat: 40, lng: -83, precision: 'area', resolved: 'Columbus, OH', provider: 'census' } : { lat: 40, lng: -83, precision: 'exact', resolved: a, provider: 'census' }); },
    atlas: function () { calls.atlas++; return Promise.resolve({ status: 200, body: { lat: 40, lng: -83, substations: [{ name: 'Hilltop', voltageKv: 138, distanceKm: 2 }] } }); },
    hosting: function () { calls.hosting++; return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { display: 'AEP Ohio', key: 'aep' }, best: { loadKw: 900, storageKw: 1200, id: 'F12' } } }); },
    parcel: function () { calls.parcel++; return Promise.reject(new Error('county layer down')); },
    network: function () { calls.network++; return Promise.resolve({ status: 200, body: { fcc: { status: 'ok', providers: [{ name: 'Carrier A', down: 1000, up: 1000 }] }, fiber: { verdict: 'likely' } } }); },
    water: function () { calls.water++; return Promise.resolve({ whole: true, system: null, flood: { zone: 'X', sfha: false }, surface: null, sources: {} }); },
    vicinity: function () { calls.vicinity++; return Promise.resolve(BF.vicinity()); }
  };
  Object.keys(over || {}).forEach(function (k) { e[k] = over[k]; });
  return e;
}
var out = fs.mkdtempSync(path.join(os.tmpdir(), 'tfeasrun-'));
var noImage = function () { return Promise.reject(new Error('offline')); };

(async function () {
  /* 1 an address that is the property: the study, the memo and the deck, in a folder of its own */
  var e = engines(), r = await FR.run({ address: '1 Main St, Columbus, OH 43215', brand: 'Stand-in Dev Co', out: out, image: noImage, now: '2026-01-05T00:00:00Z' }, e);
  ok(e.calls.geocode === 1 && e.calls.atlas === 1 && e.calls.hosting === 1 && e.calls.parcel === 1 && e.calls.network === 1 && e.calls.water === 1 && e.calls.vicinity === 1, 'every engine is asked once, through the hands it was given');
  ok(r.level === 1 && /2026-01-05-1-main-st-columbus-oh-43215$/.test(r.dir) && fs.existsSync(path.join(r.dir, 'study.json')) && fs.existsSync(path.join(r.dir, 'go-no-go.md')), 'the folder, the study and the memo');
  ok(r.deck && /Feasibility 1 - 1 Main St, Columbus, OH 43215\.pptx$/.test(r.deck) && fs.readFileSync(r.deck).slice(0, 2).toString() === 'PK' && r.slides > 20, 'the deck is a PowerPoint file: ' + r.slides + ' slides');
  var st = JSON.parse(fs.readFileSync(path.join(r.dir, 'study.json'), 'utf8'));
  ok(st.site && st.decisions.length === 3 && r.cases.length === 3 && r.cases[0].key === 'bess' && r.cases[0].primary === true, 'three cases, the battery first');
  ok(r.words === st.recommendation.words && r.decision === st.recommendation.decision && r.text === st.recommendation.text, 'the answer is the study\'s own recommendation, word for word');
  ok(r.decision && !/^go$/i.test(r.decision) && !/^go$/i.test(r.words.trim()), 'never a plain Go: ' + r.words);
  var md = r.memo;
  ok(md.indexOf('## Recommendation: ' + st.recommendation.words) > 0 && /Stand-in Dev Co/.test(md) && /located by address match \(census\) at 40\.00000, -83\.00000/.test(md), 'the memo leads with the recommendation, the brand given and how the site was located');
  ok(/Battery storage \(the primary case\)/.test(md) && /### Compute/.test(md) && /## Data gaps/.test(md) && /## Not read in this study/.test(md) && /nothing here is an offer or a commitment/.test(md), 'each case, the gaps and what was not read');
  ok(st.decisions.every(function (d) { return md.indexOf(d.words) > 0 && (d.reasons || []).every(function (x) { return md.indexOf(x) > 0; }); }), 'every reason in the memo is the study\'s');
  ok(JSON.stringify(st).indexOf('OH') > 0 && st.site.address === '1 Main St, Columbus, OH 43215', 'the state is read off the address');

  /* 2 an address that is only the middle of its area is refused, and nothing is read or written */
  var e2 = engines(), bad = null, before = fs.readdirSync(out).length;
  try { await FR.run({ address: 'Somewhere Rd, Columbus, OH', out: out }, e2); } catch (err) { bad = err; }
  ok(bad && bad.notLocated && /not to the property itself/.test(bad.message) && /--lat and --lng/.test(bad.message), 'refused, with what to do: ' + (bad && bad.message.slice(0, 90)));
  ok(e2.calls.atlas === 0 && e2.calls.hosting === 0 && fs.readdirSync(out).length === before, 'no engine is asked and no folder is made');
  var none = null; try { await FR.run({ out: out }, engines()); } catch (err) { none = err; }
  ok(none && none.usage, 'no address and no point is a usage error');

  /* 3 coordinates given: no geocoder, level 0 has no deck */
  var e3 = engines(), r3 = await FR.run({ lat: '40.1', lng: '-83.1', level: '0', out: out, now: '2026-01-05T00:00:00Z' }, e3);
  ok(e3.calls.geocode === 0 && r3.level === 0 && !r3.deck && /located by coordinates given/.test(r3.memo) && /Feasibility 0 study/.test(r3.memo), 'a point from the county viewer; Feasibility 0 is the go / no-go alone');
  ok(/40-10000--83-10000$/.test(r3.dir) || /40-10000-83-10000$/.test(r3.dir), 'the folder is named for the point: ' + path.basename(r3.dir));

  /* 4 an engine that fails is said in the study, and the study still stands */
  var e4 = engines({ hosting: function () { return Promise.reject(new Error('timed out')); } }), r4 = await FR.run({ lat: 40, lng: -83, level: 0, out: out, now: '2026-01-06T00:00:00Z' }, e4);
  ok(r4.cases.length === 3 && /timed out|did not answer|not read/i.test(r4.memo), 'the capacity that was not read is said, never a figure');

  /* 4b the battery's own study: the gates in the memo and the board's row beside it */
  var e5 = engines({ hosting: function () { return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { display: 'ComEd', key: 'comed' }, best: { loadKw: 2800, storageKw: 3500, id: 'W4512' } } }); } });
  var r5 = await FR.run({ lat: BF.LAT, lng: BF.LNG, scope: 'bess', kw: '2000', kwh: '8000', out: out, now: '2026-01-07T00:00:00Z' }, e5);
  var st5 = JSON.parse(fs.readFileSync(path.join(r5.dir, 'study.json'), 'utf8'));
  ok(r5.level === 0 && r5.scope === 'bess' && !r5.deck && r5.cases.length === 1 && r5.cases[0].key === 'bess', 'scope bess is a Feasibility 0 of the battery alone');
  ok(r5.gate && r5.words === r5.gate.label && !/^go$/i.test(r5.words.trim()) && /## The gates: /.test(r5.memo) && /### Gate 1: /.test(r5.memo) && /### Final Gate: /.test(r5.memo), 'the memo carries the gates and their verdict: ' + r5.words);
  ok(st5.qualification.gates[0].checks.every(function (k) { return r5.memo.indexOf(k.label) > 0; }), 'every Gate 1 check is in the memo, in the study\'s words');
  var rowCsv = fs.readFileSync(r5.row, 'utf8').split('\r\n');
  ok(/board-row\.csv$/.test(r5.row) && rowCsv.length === 3 && rowCsv[0].indexOf('Planned battery MW') > 0 && /(^|,)2(,|$)/.test(rowCsv[1]), 'the board\'s row is written beside the memo, the sizer\'s battery in it');
  var lvl = null; try { await FR.run({ lat: 40, lng: -83, scope: 'bess', level: '1', out: out }, engines()); } catch (err) { lvl = err; }
  ok(lvl && lvl.usage, 'the battery\'s own study is refused at level 1');

  /* 5 the size is cleared against ComEd's map before anything is written (2026-12-30) */
  function second() { var e = engines(); e.caller = Object.assign({}, e.caller, { uid: 'second-caller' }); return e; }
  var asked = null, verdict = { status: 'stop', stops: [{ code: 'bigger-line-near', words: 'A bigger line is close.' }], notes: ['No export.'], lines: [{ line: 'ZZ1' }] };
  var check = function (site) { asked = site; return Promise.resolve(verdict); }, before = fs.readdirSync(out).length, refused = null;
  try { await FR.run({ address: '1 Test St, Chicago, IL 60608', lat: 41.86, lng: -87.67, kw: '280', kwh: '1120', out: out, image: noImage, now: '2026-01-08T00:00:00Z', checkSize: check, meter: 'FTM', decision: { line: 'ZZ1', basis: 'net-load' } }, second()); } catch (err) { refused = err; }
  ok(refused && refused.sizeStopped && /not cleared, so no study was made\. A bigger line is close/.test(refused.message) && fs.readdirSync(out).length === before, 'a stated size that does not stand: refused, and nothing written');
  ok(asked.kw === 280 && asked.kwh === 1120 && asked.decision.line === 'ZZ1' && asked.meter === 'FTM' && asked.decision.basis === 'net-load', 'the check is asked about the size, the side of the meter and the decision given');
  var r6 = await FR.run({ address: '1 Test St, Chicago, IL 60608', lat: 41.86, lng: -87.67, level: 0, out: out, now: '2026-01-08T00:00:00Z', checkSize: check }, second());
  ok(/^# ComEd lines at this lot: STOP/.test(r6.memo) && r6.sizeCheck.status === 'stop' && fs.existsSync(path.join(r6.dir, 'size-check.json')), 'no size stated: the study runs and its memo opens with the lines');
  asked = null; await FR.run({ address: '1 Main St, Columbus, OH 43215', lat: 40, lng: -83, level: 0, kw: 500, out: out, now: '2026-01-08T00:00:00Z', checkSize: check }, second());
  ok(asked === null, 'another state is never asked of ComEd');
  verdict = { status: 'stop', stops: [{ code: 'no-line', words: 'x' }], notes: [], lines: [] };
  ok((await FR.run({ address: '1 Test St, Peoria, IL 61602', lat: 40.7, lng: -89.6, level: 0, kw: 500, out: out, now: '2026-01-08T00:00:00Z', checkSize: check }, second())).sizeCheck === null, 'Illinois ground with no ComEd line near is another utility\'s, never a failed size');

  /* 5b New Jersey (2027-01-01): a load question does not read the generation side there, so the door is asked about the
     battery as well, at the same point, and the utility's map is read across the lot */
  function njDoor(asks, fail) { return function (b) {
    asks.push(b); if (fail && b.mode === 'storage') return Promise.reject(new Error('timed out'));
    var bat = b.mode === 'storage' ? { sizedOn: 'load', kw: 600, publishedKw: 600, queuedKw: null, exportKw: 250, genKw: 250, genQueuedKw: 2734, genQueue: 'netted', capKw: null } : { sizedOn: 'load', kw: 600, publishedKw: 600, queuedKw: null, exportKw: null, genKw: null, genQueuedKw: null, capKw: null, genNotAsked: true };
    return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { display: 'PSE&G', key: 'pseg' }, best: 0, battery: bat, circuits: [{ id: '', name: 'nearest service point', ledgerId: 'pseg:40.5,-74.3', loadKw: 600, genKw: b.mode === 'storage' ? 250 : null, publishedKw: 600, queuedKw: null, notes: [], sides: {} }] } });
  }; }
  var ring = [[40.5000, -74.3010], [40.5000, -74.3000], [40.5010, -74.3000], [40.5010, -74.3010]], views = [];
  function njEngines(asks, fail) { return engines({ hosting: njDoor(asks, fail), caller: { uid: 'nj-' + asks.length + (fail ? 'f' : ''), orgId: 'clearsky-usa.com', staff: true },
    parcel: function () { return Promise.resolve({ status: 200, body: { ok: true, apn: '1205_1_1', acres: 2, source: 'nj', county: 'MIDDLESEX', ring: ring } }); },
    lotMap: function (v, ms, side) { views.push(side); if (side === 'gen') return Promise.resolve({ sources: [{ key: 'pseg', side: 'gen', outcome: 'ok', utility: 'PSE&G' }], rows: [{ t: 'p', c: [40.5005, -74.3005], kw: 250, kv: 13, u: 0 }, { t: 'p', c: [40.5004, -74.3003], kw: 12000, kv: 26, u: 0 }] }); return Promise.resolve({ sources: [{ key: 'pseg', side: 'load', outcome: 'ok', utility: 'PSE&G' }, { key: 'jcpl', side: 'load', outcome: 'ok', utility: 'JCP&L' }],
      rows: [{ t: 'p', c: [40.5005, -74.3005], kw: 600, u: 0 }, { t: 'p', c: [40.5008, -74.3004], kw: 1030, u: 0 }, { t: 'p', c: [40.5006, -74.3006], kw: 9999, u: 1 }] }); } }); }
  var a1 = [], rn = await FR.run({ address: '1 Test Ave, Edison, NJ 08837', lat: 40.5005, lng: -74.3005, level: 0, scope: 'bess', out: out, now: '2027-01-01T00:00:00Z' }, njEngines(a1)), sn = fs.readFileSync(path.join(rn.dir, 'study.json'), 'utf8');
  ok(a1.map(function (b) { return b.mode; }).join() === 'load,storage' && a1[0].lat === a1[1].lat, 'a load question, then the battery\'s at the same point');
  ok(JSON.parse(sn).facts.genKw === 250 && /DER queue 2,734 kW/.test(sn) && !/generation side was not read/.test(sn), 'the generation side New Jersey publishes is in the study');
  ok(views.join() === 'load,gen' && /2 service points, from 600 to 1,030 kW/.test(sn) && /1,030 kW against 600 kW/.test(sn) && !/9,999/.test(sn), 'the rest of the lot is read on its own utility\'s map, and another utility\'s never stands in');
  ok(/Find the service voltage first: the rate on the electric bill says it\. PSE&G also shows a service point on the lot at 26 kV, with 12,000 kW of room for power sent back and no load figure/.test(sn) && JSON.parse(sn).facts.genKw === 250, 'a service at another voltage on the lot is asked about first, and never becomes the figure');
  var a2 = [], rf = await FR.run({ address: '1 Test Ave, Edison, NJ 08837', lat: 40.5005, lng: -74.3005, level: 0, scope: 'bess', out: out, now: '2027-01-02T00:00:00Z' }, njEngines(a2, true)), sf = fs.readFileSync(path.join(rf.dir, 'study.json'), 'utf8');
  ok(a2.length === 2 && JSON.parse(sf).facts.batteryKw === 600 && /generation side (of the circuit )?was not read/.test(sf), 'the second answer fails: the first stands, and the side is said as not read');

  /* 5c the size first, for every other utility (2027-01-02): the Utilities desk's reader is asked about the lot */
  var U = require('../_lib/utility-scrub'), lotAsked = null, told = function (o) { return function (x) { lotAsked = x; return Promise.resolve(Object.assign({ title: 'PSE&G at this lot: a size can be proposed', status: 'proposed', stops: [], options: [], notes: ['PROPOSED, not confirmed: 1,030 kW / 4,120 kWh.', 'BIGGER OPTION: 2,900 kW, about 351 ft from the lot.'], lines: [], sizedOn: { line: '', point: true, onLot: true, ft: 0, at: { lat: 40.5008, lng: -74.3004 } } }, o)); }; };
  before = fs.readdirSync(out).length; refused = null;
  try { await FR.run({ address: '1 Test Ave, Edison, NJ 08837', lat: 40.5005, lng: -74.3005, level: 0, scope: 'bess', kw: 2000, kwh: 8000, pins: ['Block 12', 'Lot 3'], meter: 'BTM', out: out, now: '2027-01-03T00:00:00Z', checkLot: told({ status: 'stop', stops: [{ code: 'over-the-lot', words: '2,000 kW is more than the 1,030 kW PSE&G publishes at the lot.' }] }) }, njEngines([])); } catch (err) { refused = err; }
  ok(refused && refused.sizeStopped && /not cleared, so no study was made\. 2,000 kW is more than the 1,030 kW PSE&G publishes at the lot\. BIGGER OPTION: 2,900 kW/.test(refused.message) && fs.readdirSync(out).length === before, 'a New Jersey size over the lot\'s figure is refused as an Illinois one is, and nothing is written');
  ok(lotAsked.lot === 'Block 12, Lot 3' && lotAsked.kw === 2000 && lotAsked.meter === 'BTM' && lotAsked.geo.precision === 'exact', 'the reader is asked at the located point, by the parcel number as it was typed');
  var a3 = [], rs = await FR.run({ address: '1 Test Ave, Edison, NJ 08837', lat: 40.5005, lng: -74.3005, level: 0, scope: 'bess', kw: 600, kwh: 2400, out: out, now: '2027-01-04T00:00:00Z', checkLot: told({}) }, Object.assign(njEngines(a3), { caller: { uid: 'nj-sized', orgId: 'clearsky-usa.com', staff: true } })), ss = fs.readFileSync(path.join(rs.dir, 'study.json'), 'utf8');
  ok(a3.length === 2 && a3.every(function (b) { return b.lat === 40.5008 && b.lng === -74.3004; }) && /judged on the published point with the most load capacity on the lot, which the battery is sized on/.test(ss), 'and the study is judged on the point the size stands on');
  ok(/^# PSE&G at this lot: a size can be proposed/.test(rs.memo) && rs.sizeCheck.status === 'proposed' && !/ComEd/.test(rs.memo), 'the memo opens with what the utility publishes, in its own name');

  /* 5d what a person knows of the hookup reaches the study: New Jersey's storage payment turns on the side of the meter and the host's peak */
  var hook = function (day, x) { return FR.run(Object.assign({ address: '1 Test Ave, Edison, NJ 08837', lat: 40.5005, lng: -74.3005, level: 0, scope: 'bess', kw: 600, kwh: 2400, out: out, now: day + 'T00:00:00Z', checkLot: told({}) }, x), Object.assign(njEngines([]), { caller: { uid: 'nj-hook-' + day, orgId: 'clearsky-usa.com', staff: true } })); };
  var h0 = await hook('2027-01-05', {}), h1 = await hook('2027-01-06', { meter: 'btm', hostPeak: '3000' }), h2 = await hook('2027-01-07', { meter: 'BTM', hostPeak: '450' });
  ok(/Still needed: which side of the meter the battery connects on; the host's peak load share/.test(h0.memo), 'with neither given, the study still asks for both');
  ok(/host's peak of 3,000 kW is over the line/.test(h1.memo) && !/Still needed: which side of the meter/.test(h1.memo), 'a host over the line: the payment is not this battery\'s, and the study says so');
  ok(/fits Block 1|fits this battery/.test(h2.memo) && !/Still needed: which side of the meter/.test(h2.memo), 'a host under it: the battery fits the block');
  var badPeak = null; try { await hook('2027-01-08', { hostPeak: '3 MW' }); } catch (err) { badPeak = err; }
  ok(badPeak && badPeak.usage && /number of kW/.test(badPeak.message), 'a peak that is not a number of kW is refused, never read as blank');

  /* 5e the site package's own folder says where the battery stands, and the study marks that spot */
  var pk = path.join(out, 'pack'), pkg = function (x) { fs.mkdirSync(pk, { recursive: true }); fs.writeFileSync(path.join(pk, 'package.json'), JSON.stringify(x)); }, no = async function (day) { try { await hook(day, { drawing: pk }); return null; } catch (err) { return err; } };
  pkg({ placed: { at: [-74.3003, 40.5006], cabinets: 7, sheet: 'EE 1.0 SITE LAYOUT' } });
  var hd = JSON.parse(fs.readFileSync(path.join((await hook('2027-01-09', { drawing: pk })).dir, 'study.json'), 'utf8'));
  ok(hd.maps.site.battery && hd.maps.site.battery.cabinets === 7 && hd.maps.site.battery.at[0] > 0 && hd.maps.site.battery.at[0] < 1, 'the battery is marked where the drawing stands it');
  pkg({ placed: { at: [-74.4, 40.6], cabinets: 7 } }); var far = await no('2027-01-10'); pkg({}); var none = await no('2027-01-11');
  ok(far && far.usage && /another site's drawing/.test(far.message) && none && none.usage && /stands no battery on the lot/.test(none.message), 'another site\'s drawing, or one with no battery, is refused');

  /* 6 this file judges nothing and names nobody */
  var src = fs.readFileSync(path.join(__dirname, '..', 'feasibility-run.js'), 'utf8');
  ok(!/https?:\/\//.test(src) && !/FLOOR|freeKw\s*[<>]|no-go'/.test(src), 'no service address and no threshold of its own');
  ok(!/Wolf|WIP|Solela/.test(src) && /--brand/.test(src), 'whose study it is comes from the argument, never the code');
  /* 6 the study is judged on the line the size check chose, not the one the study point happens to rank first (2026-12-30) */
  var cc = function (id, load, gen) { return { id: id, name: id, alias: '', substation: 'S1', substationName: 'T1', genKw: gen, loadKw: load, storageKw: Math.min(load, gen), publishedKw: load, queuedKw: null, notes: [], sides: {} }; };
  var who6 = 0, askedAt = [], door = function (b) {
    askedAt.push([b.lat, b.circuit]); var list = b.lat === 41.9 ? [cc('ZZ9', 1610, 655)] : [cc('ZZ1', 1240, 285), cc('ZZ2', 900, 0)], hit = list.map(function (x) { return x.id; }).indexOf(b.circuit);
    return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { display: 'ComEd', key: 'comed' }, circuits: list, best: Math.max(0, hit), battery: null, asked: b.circuit ? { circuit: b.circuit, used: hit >= 0 } : null } });
  };
  var sized = function (l) { return function () { return Promise.resolve({ status: 'clear', stops: [], options: [], notes: [], lines: [l], sizedOn: l }); }; };
  var run6 = function (l) { return FR.run({ address: '1 Test St, Chicago, IL 60608', lat: 41.86, lng: -87.67, level: 0, scope: 'bess', kw: 500, out: out, now: '2026-01-09T00:00:00Z', checkSize: sized(l) }, engines({ hosting: door, caller: { uid: 'local-script-' + (++who6), orgId: 'clearsky-usa.com', staff: true } })); };
  var r9 = await run6({ line: 'ZZ9', load: 1610, generation: 655, onLot: true, ft: 0, at: { lat: 41.9, lng: -87.6 } }), s9 = fs.readFileSync(path.join(r9.dir, 'study.json'), 'utf8');
  ok(JSON.parse(s9).facts.circuit === 'ZZ9' && s9.indexOf('ZZ1') < 0 && /1,610 kW/.test(s9), 'the size line is judged even where the study point does not publish it, and no other line is named');
  ok(askedAt.length === 2 && askedAt[0][1] === 'ZZ9' && askedAt[1][0] === 41.9 && /crosses another part of the lot/.test(s9), 'the door is asked for it by name, then where the line is; the study says so');
  var s10 = fs.readFileSync(path.join((await run6({ line: 'ZZ9', load: 1610, generation: 0, onLot: false, ft: 340, at: { lat: 41.9, lng: -87.6 } })).dir, 'study.json'), 'utf8');
  ok(/not on the lot: it is about 340 ft away, and ComEd must agree to extend it/.test(s10), 'a line off the lot says so');
  var s11 = fs.readFileSync(path.join((await run6({ line: 'ZZ2', load: 900, generation: 0, onLot: true, ft: 0, at: { lat: 41.86, lng: -87.67 } })).dir, 'study.json'), 'utf8');
  ok(JSON.parse(s11).facts.circuit === 'ZZ2' && s11.indexOf('ZZ1') < 0, 'a line at the point that ranks second is still the one judged');
  var s12 = fs.readFileSync(path.join((await run6({ line: 'ZZ7', load: 900, generation: 0, onLot: true, ft: 0, at: { lat: 41.86, lng: -87.67 } })).dir, 'study.json'), 'utf8');
  ok(s12.indexOf('ZZ1') < 0 && /hosting-capacity|not read/i.test(s12), 'a size line the door cannot find is not read, never another line in its place');

  console.log('tfeasibilityrun: ' + n + ' checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
