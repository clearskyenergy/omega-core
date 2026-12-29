/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * tsitefinderside.js — the Site Finder card says WHICH SIDE a utility's
 * figure is (2026-12-10, Tommy: "it needs to be apples to apples on how we
 * are doing it in comEd verses what we are showing in the other states").
 * ComEd publishes a battery figure of its own. Other utilities publish a
 * generation side and a load side (the battery figure is the smaller), or
 * generation only. The functions are cut out of clearsky-sitefinder.html and
 * run on the record shape api/_lib/listing-circuit.js applyTo() lays down.
 *
 *   node scripts/tests/tsitefinderside.js
 */
'use strict';
var fs = require('fs'), path = require('path'), assert = require('assert');
var ROOT = path.join(__dirname, '..', '..');
var page = fs.readFileSync(path.join(ROOT, 'clearsky-sitefinder.html'), 'utf8');
var LC = require(path.join(ROOT, 'api/_lib/listing-circuit'));
function cut(name) {
  var i = page.indexOf('  function ' + name + '(');
  assert.ok(i >= 0, name + ' is in the page');
  var j = page.indexOf('\n  }\n', i);
  return page.slice(i, j + 4);
}
var make = new Function('natOf', 'utilityName', 'circuitName', 'esc', 'fmt',
  cut('natSide') + cut('natSideHtml') + cut('natRangeHtml') + cut('verifyList') + cut('stationOf') + cut('verifyWords') + cut('verifyHtml') + cut('stationHtml') + cut('softZero') + cut('kwPillHtml') +
  '\nreturn { natSide: natSide, natSideHtml: natSideHtml, natRangeHtml: natRangeHtml, kwPillHtml: kwPillHtml, verifyList: verifyList, verifyHtml: verifyHtml, stationHtml: stationHtml, stationOf: stationOf };');
function natOf(r) { return r && r.circuit && r.circuit.national ? r.circuit : null; }
var P = make(natOf, function (r) { var n = natOf(r); return n ? (n.utility || 'The utility') : 'ComEd'; },
  function (r) { var n = natOf(r); return n && (n.id || n.name) ? (n.id || n.name) : (r.feederId || ''); },
  function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); },
  function (n) { return n == null ? '—' : Math.round(n).toLocaleString('en-US'); });
function text(h) { return String(h).replace(/<[^>]+>/g, '').replace(/’/g, "'"); }

/* the record as the server lays it: a reading → applyTo → the page's r.circuit / r.comed */
function record(utility, key, c) {
  var rd = { v: 1, hs: LC.REG, at: '2026-12-10T12:00:00.000Z', lat: 39.9, lon: -75.5, coverage: 'read', utility: utility, utilityKey: key, eiaId: '', confident: true, others: 0,
    circuit: Object.assign({ id: 'X9', ledgerId: key + ':X9', sub: 'S', grain: '', addressResolved: true, distanceM: 5, refreshed: '2026-10-02', queueNetted: false, queuedKw: null, genKw: null, loadKw: null, storageKw: null }, c) };
  var row = LC.applyTo({ id: 'crexi:t', lat: 39.9, lon: -75.5 }, rd);
  assert.ok(row.circuit && row.circuit.national, 'the reading is laid on the row');
  var left = Math.max(0, row.nameplate - (row.queue || 0));
  return { id: row.id, feederId: row.feederId, circuit: row.circuit, comed: row.published, addressResolved: row.circuit.addressResolved !== false, circ: { known: true, sellable: left, queue: row.queue || 0 } };
}

/* generation only (SMECO, Potomac Edison, Consumers, Duke in the Carolinas) */
var gen = record('SMECO', 'smeco', { publishedKw: 3500, netKw: 3500, basis: 'gen', genKw: 3500 });
assert.ok(P.natSide(gen).genOnly);
assert.match(text(P.natSideHtml(gen)), /^Generation side only\. SMECO publishes what X9 can take from solar or a battery discharging \(3,500 kW\), and no figure for load, so nothing here says whether a battery can charge\. Treat this figure as export only and ask SMECO about charging\.$/);
assert.equal(text(P.kwPillHtml(gen, false, true)), '3,500 kW of generation capacity on X9', 'the pill does not call a generation figure "available" for a battery');

/* the load side is zero (Delmarva DE0143, read live 2026-12-10) */
var zero = record('Delmarva Power', 'delmarva', { id: 'DE0143', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 3893, loadKw: 0, storageKw: 0, queuedKw: 6 });
assert.ok(P.natSide(zero).loadZero);
assert.match(text(P.natSideHtml(zero)), /^No load capacity, so no battery figure\. Delmarva Power publishes 3,893 kW for generation and 0 kW for new load on DE0143\. A battery both charges and exports, so the smaller side sets its figure\. Solar alone still has the 3,893 kW\.$/);
assert.equal(text(P.kwPillHtml(zero, false, true)), 'No load capacity on DE0143');

/* two sides, the smaller is the figure (Pepco Rockville 14859) */
var two = record('Pepco', 'pepco', { id: '14859', publishedKw: 3130, netKw: 3130, basis: 'storage', genKw: 10559, loadKw: 3130, storageKw: 3130, queuedKw: 0 });
assert.match(text(P.natSideHtml(two)), /^The battery figure is the smaller of the two sides Pepco publishes for 14859: generation 10,559 kW and load 3,130 kW\. A battery both charges and exports, so the smaller side sets it\.$/);
assert.equal(text(P.kwPillHtml(two, false, true)), '3,130 kW available on 14859');

/* a battery figure of the utility's own (FirstEnergy Ohio), as ComEd's is */
var own = record('Ohio Edison', 'ohio-edison', { id: 'AETNA # COLLEGE', publishedKw: 160, netKw: 0, basis: 'storage', storageKw: 160, queuedKw: 610 });
assert.ok(P.natSide(own).own);
assert.match(text(P.natSideHtml(own)), /^Ohio Edison publishes a battery figure of its own for AETNA # COLLEGE\.$/);
[gen, zero, two, own].forEach(function (r) { assert.ok(!/ComEd/.test(P.natSideHtml(r)), 'nothing on another utility\'s card speaks of ComEd'); });

/* BGE, PECO, Dominion (2026-12-10): no feeder is named, so the block, quad or line stands in for it; a range is said as a
   range; a load-only figure is never called "available" for a battery. Made-up figures. */
assert.ok(/function circuitName\(r\) \{ var n = natOf\(r\); return n && \(n\.id \|\| n\.name\)/.test(page), 'the page names a feeder-less reading by what it is drawn from');
var dom = record('Dominion Energy', 'dominion', { id: '', addressResolved: false, ledgerId: 'dominion:@37.541,-77.436', name: 'Dominion line section', publishedKw: 4000, netKw: 4000, basis: 'gen', genKw: 4000, band: { lo: 4000, hi: 8000, t: 'Up to 8 MW' } });
assert.equal(dom.feederId, 'dominion:@37.541,-77.436', 'its ledger key is its own');
assert.match(text(P.natSideHtml(dom)), /^Generation side only\. Dominion Energy publishes what Dominion line section can take/);
assert.equal(text(P.natRangeHtml(dom)), 'Published as a range. Dominion Energy publishes a range here (Up to 8 MW), not one figure. The number on this card is the low end of that range; the top is 8,000 kW.');
assert.equal(text(P.kwPillHtml(dom, false, true)), '4,000 kW of generation capacity on Dominion line section \u00b7 Verify');
var peco = record('PECO', 'peco', { id: '', addressResolved: false, ledgerId: 'peco:Q1', name: 'PECO quad Q1', publishedKw: 2500, netKw: 2500, basis: 'load', loadKw: 2500 });
assert.ok(P.natSide(peco).loadOnly);
assert.match(text(P.natSideHtml(peco)), /^Load side only\. PECO publishes what PECO quad Q1 can serve as new load \(2,500 kW\), and no generation figure, so nothing here says whether a battery can export\.$/);
assert.equal(P.natRangeHtml(peco), '', 'one figure, no range note');
assert.equal(text(P.kwPillHtml(peco, false, true)), '2,500 kW of load capacity on PECO quad Q1 \u00b7 Verify');
var bge = record('BGE', 'bge', { id: '', addressResolved: false, ledgerId: 'bge:T1', name: 'BGE grid block T1', publishedKw: 1500, netKw: 1500, basis: 'storage', genKw: 4000, loadKw: 1500, storageKw: 1500, band: { lo: 1500, hi: 6000, t: '1,500 kW to 6,000 kW across this grid cell' } });
assert.match(text(P.natSideHtml(bge)), /^The battery figure is the smaller of the two sides BGE publishes for BGE grid block T1: generation 4,000 kW and load 1,500 kW\./);
assert.match(text(P.natRangeHtml(bge)), /^Published as a range\. BGE publishes a range here \(1,500 kW to 6,000 kW across this grid cell\), not one figure\./);
assert.equal(text(P.kwPillHtml(bge, false, true)), '1,500 kW available on BGE grid block T1 \u00b7 Verify');
/* Dominion's lowest range starts at zero: never "No capacity" */
var low = record('Dominion Energy', 'dominion', { id: '', addressResolved: false, ledgerId: 'dominion:@38.303,-77.460', name: 'Dominion line section', publishedKw: 0, netKw: 0, basis: 'gen', genKw: 0, band: { lo: 0, hi: 1000, t: 'Up to 1 MW' } });
assert.equal(text(P.kwPillHtml(low, false, true)), 'Under 1,000 kW of generation capacity on Dominion line section \u00b7 Verify');
assert.equal(text(P.kwPillHtml(low, false, false)), 'Under 1,000 kW \u00b7 Verify'); assert.ok(/kwPill partial/.test(P.kwPillHtml(low, false, false)), 'not the colour of a full circuit');
assert.equal(text(P.natRangeHtml(low)), 'Published as a range. Dominion Energy publishes a range here (Up to 1 MW), not one figure. Its low end is 0 kW, so this card counts no capacity here; what is really there is somewhere up to 1,000 kW, and only the utility can say how much.');
assert.equal(text(P.kwPillHtml(record('Pepco', 'pepco', { id: '14860', publishedKw: 0, netKw: 0, basis: 'gen', genKw: 0 }), false, false)), 'No capacity', 'a published zero is still a zero');
[dom, peco, bge].forEach(function (r) { assert.ok(!/ComEd/.test(P.natSideHtml(r) + P.natRangeHtml(r))); });
assert.equal(P.natRangeHtml(two), '', 'a circuit with one figure has no range note');
assert.ok(/h \+= verifyHtml\(r\) \+ natSideHtml\(r\) \+ natRangeHtml\(r\);/.test(page), 'the card draws all three');

/* ComEd itself gets no such note: its record is not a national reading */
assert.equal(P.natSideHtml({ id: 'site:1', feederId: 'E5310X', comed: { BESS_HC: 380, PV_HC_kW: 380, EV_HC_kW: 1350 }, circuit: { status: 'attributed' } }), '');

/* no card names ComEd as the utility to confirm with on another utility's wire */
assert.ok(!/the serving feeder with ComEd, then claim/.test(page), 'the hold warning names the record\'s own utility');
assert.ok(/'the serving feeder with ' \+ esc\(utilityName\(r\)\) \+ ', then claim\.'/.test(page));
assert.ok(!/The full ' \+\s*\(st\.known \? fmt\(st\.sellable\) \+ " kW" : "circuit"\) \+ ' is available\.<\/div>'\);\s*\} else/.test(page) || /publishes no capacity left on this circuit, so there is nothing to hold/.test(page), '"The full 0 kW is available." is gone');
assert.ok(/already counted, not subtracted/.test(page), 'a queue that is shown and not subtracted says so');
/* CONFIRMED, OR TO VERIFY (2026-12-10, Tommy: "if the sites are not confirmd it should say verify for instance if its not a
   direct feed from the utility it needs to let us know"). The server gives the reasons (listing-circuit.js verifyOf); the
   page words them, on the pill and on the card. */
assert.deepStrictEqual(two.circuit.verify, [], 'a feeder the utility names, resolved at the address: a direct feed');
assert.equal(text(P.verifyHtml(two)), "Direct utility feed. Pepco's own published figure for 14859, resolved at this address.");
assert.ok(!/Verify/.test(P.kwPillHtml(two, false, true)), 'and its pill carries no mark');
assert.deepStrictEqual(dom.circuit.verify, ['feeder', 'range']);
assert.equal(text(P.verifyHtml(dom)), 'Verify with Dominion Energy. This figure is not confirmed for this address: Dominion Energy publishes this figure for a grid cell or line section (Dominion line section), not for a feeder confirmed at this address; Dominion Energy publishes a range, and the figure is its low end.');
assert.deepStrictEqual(peco.circuit.verify, ['feeder']); assert.deepStrictEqual(bge.circuit.verify, ['feeder', 'range']);
var near = record('Ohio Edison', 'ohio-edison', { id: 'REX HILL', publishedKw: 2190, netKw: 2190, basis: 'storage', storageKw: 2190, addressResolved: false, distanceM: 140 });
assert.deepStrictEqual(near.circuit.verify, ['address']);
assert.equal(text(P.verifyHtml(near)), 'Verify with Ohio Edison. This figure is not confirmed for this address: REX HILL is the nearest Ohio Edison publishes, not one resolved at this address.');
/* a grid cell that names a circuit is still the cell's figure (FirstEnergy and AEP in Ohio) */
var cell = record('AEP Ohio', 'aep-ohio', { id: '0001209', grain: 'grid-cell', publishedKw: 7339, netKw: 7339, basis: 'storage', storageKw: 7339, addressResolved: false });
assert.deepStrictEqual(cell.circuit.verify, ['feeder']);
assert.match(text(P.verifyHtml(cell)), /AEP Ohio publishes this figure for a grid cell or line section \(0001209\), not for a feeder confirmed at this address\.$/);
/* A POINT THE UTILITY RESOLVES AT THE ADDRESS IS A DIRECT FEED, feeder name or not (PSE&G's service point within 75 m:
   4,201 New Jersey listings read "Verify" for want of a feeder name the day the mark shipped) */
var sp = record('PSE&G', 'pseg', { id: '', ledgerId: 'pseg:@40.7,-74.1', name: '', grain: 'service-point', publishedKw: 800, netKw: 800, basis: 'gen', genKw: 800, addressResolved: true, distanceM: 20 });
assert.deepStrictEqual(sp.circuit.verify, []); assert.ok(!/Verify/.test(P.kwPillHtml(sp, false, false)));
assert.equal(text(P.verifyHtml(sp)), "Direct utility feed. PSE&amp;G's own published figure, resolved at this address.", 'and never shows the ledger\'s own key as a circuit name');
assert.equal(text(P.kwPillHtml(near, false, false)), '2,190 kW free · Verify');
var aged = record('SMECO', 'smeco', { publishedKw: 3500, netKw: 3500, basis: 'gen', genKw: 3500, refreshed: '2024-10-01' });
assert.deepStrictEqual(aged.circuit.verify, ['old']); assert.match(text(P.verifyHtml(aged)), /SMECO's map is over a year old \(2024-10-01\)\.$/);
/* ComEd's own rows: a circuit read from the block, not resolved at the address, is to verify too */
var comedBlock = { id: 'c', feederId: 'B7570', addressResolved: false, circ: { known: true, sellable: 302 } }, comedOwn = { id: 'c', feederId: 'B7570', addressResolved: true, circ: { known: true, sellable: 302 } };
assert.deepStrictEqual(P.verifyList(comedBlock), ['address']); assert.equal(text(P.kwPillHtml(comedBlock, false, false)), '302 kW free · Verify');
assert.deepStrictEqual(P.verifyList(comedOwn), []); assert.equal(text(P.verifyHtml(comedOwn)), "Direct utility feed. ComEd's own published figure for B7570, resolved at this address.");
/* NO CIRCUIT FIGURE, A TRANSMISSION STATION BESIDE THE ANSWER (West Virginia: Appalachian Power publishes no circuit map).
   Never a circuit: no kW, no "available", and it says Verify. Made-up station. */
var stnRow = LC.applyTo({ id: 'crexi:w', lat: 38.35, lon: -81.63 }, { v: 1, hs: LC.REG, at: '2026-12-10T12:00:00.000Z', lat: 38.35, lon: -81.63, coverage: 'no-public-map', utility: 'Appalachian Power', utilityKey: 'appalachian', eiaId: '733', confident: true, others: 0, circuit: null,
  station: { k: 'aep-tx', n: 'EXAMPLE STREET', st: 'WV', kv: [138], mw: 81.4, km: 2.4, on: '2026-10-13' } });
var stn = { id: 'crexi:w', feederId: stnRow.feederId, circuit: stnRow.circuit, circ: { known: false } };
assert.equal(stnRow.nameplate, null, 'a station is never a listing\'s kW'); assert.equal(stnRow.circuit.status, 'none'); assert.deepStrictEqual(stnRow.circuit.verify, ['station']);
assert.equal(text(P.kwPillHtml(stn, false, false)), 'Station 81.4 MW · Verify');
assert.equal(text(P.kwPillHtml(stn, false, true)), 'Station 81.4 MW load limit at EXAMPLE STREET, 1.5 mi · Verify');
assert.ok(/kwPill partial/.test(P.kwPillHtml(stn, false, false)), 'never the colour of an open circuit');
var sh = text(P.stationHtml(stn));
assert.match(sh, /Nearest transmission stationEXAMPLE STREET · 138 kVLoad hosting limit81\.4 MWDistance1\.5 miles/);
assert.ok(P.stationHtml(stn).indexOf('<div class="lab">Load hosting limit</div><div class="val">81.4 MW</div><div class="lab">Distance</div><div class="val">1.5 miles</div>') > 0, 'the card\'s own label and value cells, so they do not run together');
assert.match(sh, /Verify with Appalachian Power\. No circuit figure is published here\. The nearest AEP transmission station is EXAMPLE STREET \(138 kV\), about 1\.5 miles away: AEP publishes a load hosting limit of 81\.4 MW there \(2026-10-13\)\. This is a transmission station, not the distribution circuit at this address; it is a load figure, not a battery or export figure; and nothing says this site is served from it\. Verify with Appalachian Power\./);
assert.match(P.stationHtml(stn), /href="https:\/\/www\.arcgis\.com\/apps\/mapviewer\/index\.html\?webmap=[0-9a-f]+"/, 'and links AEP\'s own map');
assert.equal(P.stationHtml(two), '', 'a listing with a circuit shows no station');
/* BOTH LINKS (2026-12-14): our Capacity Finder and ComEd's own map (its December 2026 app since 2026-12-22). */
(function () {
  var src = require('fs').readFileSync(require('path').join(__dirname, '../../clearsky-sitefinder.html'), 'utf8');
  var m = /var COMED_OWN_MAP = [^\n]+\n\s*function comedOwnUrl\(r\) \{[\s\S]*?\n  \}/.exec(src);
  assert.ok(m, 'comedOwnUrl is on the page');
  var f = new Function(m[0] + '\nreturn comedOwnUrl;')();
  assert.equal(f({ lat: 41.80712, lon: -87.646244 }), 'https://experience.arcgis.com/experience/00681790435241dea4bc44922e57151c', 'ComEd\'s current public map (December 2026): the old viewer asks for a sign-in');
  assert.equal(f({}), f({ lat: 1, lon: 2 }), 'the new app takes no centre in its address');
  assert.ok(m[0].indexOf('webappviewer') < 0 && m[0].replace(/\/\*[\s\S]*?\*\//g, '').indexOf('marker') < 0, 'never the retired viewer, never a marker');
  assert.ok(/id="gaComEd"[\s\S]{0,900}id="gaComEdOwn"/.test(src), 'both links, ours first');
})();
console.log('tsitefinderside: ok');

/* NO FIGURE FROM THE UTILITY'S OWN FEED (2026-12-10; West Virginia): the nearest substation
   and its voltage from federal public data, said to be not the utility's, with Verify. */
(function () {
  var _ga = {};
  var mk = new Function('natOf', 'utilityName', 'esc', 'fmt', 'g', '_ga', 'utilityMapLink', 'offComed',
    cut('noUtilityFeed') + cut('gridAtlasHtml') + '\nreturn { noUtilityFeed: noUtilityFeed, gridAtlasHtml: gridAtlasHtml };');
  var Q = mk(natOf, function (r) { var n = natOf(r); return n ? (n.utility || 'The utility') : 'ComEd'; },
    function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); },
    function (n) { return n == null ? '—' : Math.round(n).toLocaleString('en-US'); },
    function (a, b) { return '<g>' + a + ': ' + b + '</g>'; }, _ga, function () { return ''; }, function () { return true; });
  var wv = { id: 'w1', lat: 38.35, lon: -81.63, circuit: { national: true, attempted: true, status: 'none', coverage: 'no-public-map', utility: 'Appalachian Power' } };
  var read = { id: 'p1', lat: 39.9, lon: -75.5, circuit: { national: true, status: 'attributed', utility: 'Pepco' } };
  assert.equal(Q.noUtilityFeed(wv), true); assert.equal(Q.noUtilityFeed(read), false);
  assert.equal(Q.noUtilityFeed({ id: 'c', lat: 41.9, lon: -87.6 }), false, 'a ComEd row is not this case');
  assert.equal(Q.noUtilityFeed(Object.assign({}, wv, { approx: true })), false, 'an area-centre pin is never read');
  _ga.w1 = { sum: { nearestSubKm: 2.4, nearestSubName: 'Kanawha', nearestSubKv: 138, maxKv: 345, substations: 3, lines: 2, findings: [] } };
  var h = text(Q.gridAtlasHtml(wv));
  assert.ok(/Nearest substation · federal public data/.test(h), h);
  assert.ok(/Not from the utility\. Appalachian Power publishes no figure for this point.*federal public data\. Verify with Appalachian Power\./.test(h), h);
  assert.ok(/Nearest substation: 2\.4 km/.test(h) && /Its voltage: 138 kV/.test(h) && /Nearest is Kanawha/.test(h), h);
  assert.ok(/Transmission proximity, not feeder capacity/.test(h), 'never read as capacity');
  _ga.p1 = _ga.w1;
  assert.ok(!/Not from the utility/.test(text(Q.gridAtlasHtml(read))), 'a listing its utility answered keeps the plain block');
  console.log('tsitefinderside: the no-feed block ok');
})();
