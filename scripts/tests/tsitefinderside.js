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
  cut('natSide') + cut('natSideHtml') + cut('natRangeHtml') + cut('kwPillHtml') + '\nreturn { natSide: natSide, natSideHtml: natSideHtml, natRangeHtml: natRangeHtml, kwPillHtml: kwPillHtml };');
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
  return { id: row.id, feederId: row.feederId, circuit: row.circuit, comed: row.published, circ: { known: true, sellable: left, queue: row.queue || 0 } };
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
var dom = record('Dominion Energy', 'dominion', { id: '', ledgerId: 'dominion:@37.541,-77.436', name: 'Dominion line section', publishedKw: 4000, netKw: 4000, basis: 'gen', genKw: 4000, band: { lo: 4000, hi: 8000, t: 'Up to 8 MW' } });
assert.equal(dom.feederId, 'dominion:@37.541,-77.436', 'its ledger key is its own');
assert.match(text(P.natSideHtml(dom)), /^Generation side only\. Dominion Energy publishes what Dominion line section can take/);
assert.equal(text(P.natRangeHtml(dom)), 'Published as a range. Dominion Energy publishes a range here (Up to 8 MW), not one figure. The number on this card is the low end of that range; the top is 8,000 kW.');
assert.equal(text(P.kwPillHtml(dom, false, true)), '4,000 kW of generation capacity on Dominion line section');
var peco = record('PECO', 'peco', { id: '', ledgerId: 'peco:Q1', name: 'PECO quad Q1', publishedKw: 2500, netKw: 2500, basis: 'load', loadKw: 2500 });
assert.ok(P.natSide(peco).loadOnly);
assert.match(text(P.natSideHtml(peco)), /^Load side only\. PECO publishes what PECO quad Q1 can serve as new load \(2,500 kW\), and no generation figure, so nothing here says whether a battery can export\.$/);
assert.equal(P.natRangeHtml(peco), '', 'one figure, no range note');
assert.equal(text(P.kwPillHtml(peco, false, true)), '2,500 kW of load capacity on PECO quad Q1');
var bge = record('BGE', 'bge', { id: '', ledgerId: 'bge:T1', name: 'BGE grid block T1', publishedKw: 1500, netKw: 1500, basis: 'storage', genKw: 4000, loadKw: 1500, storageKw: 1500, band: { lo: 1500, hi: 6000, t: '1,500 kW to 6,000 kW across this grid cell' } });
assert.match(text(P.natSideHtml(bge)), /^The battery figure is the smaller of the two sides BGE publishes for BGE grid block T1: generation 4,000 kW and load 1,500 kW\./);
assert.match(text(P.natRangeHtml(bge)), /^Published as a range\. BGE publishes a range here \(1,500 kW to 6,000 kW across this grid cell\), not one figure\./);
assert.equal(text(P.kwPillHtml(bge, false, true)), '1,500 kW available on BGE grid block T1');
/* Dominion's lowest range starts at zero: never "No capacity" */
var low = record('Dominion Energy', 'dominion', { id: '', ledgerId: 'dominion:@38.303,-77.460', name: 'Dominion line section', publishedKw: 0, netKw: 0, basis: 'gen', genKw: 0, band: { lo: 0, hi: 1000, t: 'Up to 1 MW' } });
assert.equal(text(P.kwPillHtml(low, false, true)), 'Under 1,000 kW of generation capacity on Dominion line section');
assert.equal(text(P.kwPillHtml(low, false, false)), 'Under 1,000 kW'); assert.ok(/kwPill partial/.test(P.kwPillHtml(low, false, false)), 'not the colour of a full circuit');
assert.equal(text(P.natRangeHtml(low)), 'Published as a range. Dominion Energy publishes a range here (Up to 1 MW), not one figure. Its low end is 0 kW, so this card counts no capacity here; what is really there is somewhere up to 1,000 kW, and only the utility can say how much.');
assert.equal(text(P.kwPillHtml(record('Pepco', 'pepco', { id: '14860', publishedKw: 0, netKw: 0, basis: 'gen', genKw: 0 }), false, false)), 'No capacity', 'a published zero is still a zero');
[dom, peco, bge].forEach(function (r) { assert.ok(!/ComEd/.test(P.natSideHtml(r) + P.natRangeHtml(r))); });
assert.equal(P.natRangeHtml(two), '', 'a circuit with one figure has no range note');
assert.ok(/h \+= natSideHtml\(r\) \+ natRangeHtml\(r\);/.test(page), 'the card draws both');

/* ComEd itself gets no such note: its record is not a national reading */
assert.equal(P.natSideHtml({ id: 'site:1', feederId: 'E5310X', comed: { BESS_HC: 380, PV_HC_kW: 380, EV_HC_kW: 1350 }, circuit: { status: 'attributed' } }), '');

/* no card names ComEd as the utility to confirm with on another utility's wire */
assert.ok(!/the serving feeder with ComEd, then claim/.test(page), 'the hold warning names the record\'s own utility');
assert.ok(/'the serving feeder with ' \+ esc\(utilityName\(r\)\) \+ ', then claim\.'/.test(page));
assert.ok(!/The full ' \+\s*\(st\.known \? fmt\(st\.sellable\) \+ " kW" : "circuit"\) \+ ' is available\.<\/div>'\);\s*\} else/.test(page) || /publishes no capacity left on this circuit, so there is nothing to hold/.test(page), '"The full 0 kW is available." is gone');
assert.ok(/already counted, not subtracted/.test(page), 'a queue that is shown and not subtracted says so');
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
