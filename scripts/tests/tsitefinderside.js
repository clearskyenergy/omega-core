/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * tsitefinderside.js — the Site Finder card says WHICH SIDE a utility's
 * figure is (2026-12-10, Tommy: "it needs to be apples to apples on how we
 * are doing it in comEd verses what we are showing in the other states").
 * Utilities publish a generation side and a load side (the battery figure is
 * the smaller), generation only, or a battery figure of their own. ComEd
 * publishes both sides AND a both-ways figure that is the smaller of them
 * (2026-12-23, Tommy, of H321 in Albany: "we need to properly reflect the net
 * load capcity for bess"): a zero on one side is said as that side's zero,
 * with what the other side still has, never as "No capacity".
 *
 * ON COMED THE BATTERY IS SIZED ON THE LOAD SIDE (2026-12-29, Tommy, asked
 * whether a battery on H321 should be sized on its 2,810 kW of net load
 * capacity or stay at the two-way figure: "Use net load"). A ComEd card's
 * figure is ComEd's Estimated Net Load Capacity; its pill, its verdict and
 * its note say so, and say what the generation side has (as a fact about the
 * circuit, with whom to ask, never as a stop). Every other utility's card is
 * as it was: the smaller side is its battery figure.
 *
 * The functions are cut out of clearsky-sitefinder.html and run on the record
 * shape api/_lib/listing-circuit.js applyTo() lays down.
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
function oneLine(name) { var i = page.indexOf('  function ' + name + '('); assert.ok(i >= 0, name + ' is in the page'); return page.slice(i, page.indexOf('\n', i) + 1); }
/* which rows are ComEd's, which figure a row's is, and whether the card's figure is the load side: the page's own */
var SIDED = cut('isComed') + cut('basisOf') + oneLine('loadSized');
var make = new Function('natOf', 'utilityName', 'circuitName', 'esc', 'fmt',
  cut('batteryView') + SIDED + cut('sideNames') + cut('bothSides') + cut('natSide') + cut('sideStop') + cut('genSide') + cut('natSideHtml') + cut('natRangeHtml') + cut('verifyList') + cut('stationOf') + cut('verifyWords') + cut('verifyHtml') + cut('stationHtml') + cut('softZero') + cut('kwPillHtml') +
  '\nreturn { natSide: natSide, natSideHtml: natSideHtml, natRangeHtml: natRangeHtml, kwPillHtml: kwPillHtml, verifyList: verifyList, verifyHtml: verifyHtml, stationHtml: stationHtml, stationOf: stationOf, sideStop: sideStop, genSide: genSide, sideNames: sideNames, bothSides: bothSides, softZero: softZero, loadSized: loadSized, basisOf: basisOf, isComed: isComed };');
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
  /* r.circ is the ledger's view of the circuit, as the page registers the row (registerRow): its figure, what is
     taken off it, and which published figure it is */
  return { id: row.id, feederId: row.feederId, circuit: row.circuit, comed: row.published, addressResolved: row.circuit.addressResolved !== false,
    circ: { known: true, sellable: left, nameplate: row.nameplate, queue: row.queue || 0, basis: row.circuit.sized === 'load' ? 'load' : '' } };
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
/* the pill names the side that is zero AND what the other side still has (2026-12-23), in the utility's own words: "net" is ComEd's */
assert.equal(text(P.kwPillHtml(zero, false, true)), 'No load capacity on DE0143 \u00b7 3,893 kW generation capacity');
assert.equal(text(P.kwPillHtml(zero, false, false)), 'No load \u00b7 3,893 kW generation');
assert.ok(/kwPill partial/.test(P.kwPillHtml(zero, false, false)), 'amber, not the red of a circuit with nothing on either side');
assert.equal(P.sideStop(zero).head, 'Not for a battery \u2014 no load capacity on DE0143, so it cannot charge');
assert.equal(P.sideStop(zero).next, 'Ask Delmarva Power what charging on DE0143 would take. Its 3,893 kW of generation capacity still fits solar.');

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

/* COMED'S OWN ROWS SAY THEIR TWO SIDES TOO (2026-12-23), AND ARE SIZED ON THE LOAD SIDE (2026-12-29, "Use net load").
   ComEd's map prints net generation (PV_HC_kW) and net load (EV_HC_kW) and colours the circuit by BESS_HC, the smaller
   of the two. The card's figure is the net load capacity; r.circ is the ledger's view, with `basis` saying so. */
function comedRow(fid, a, extra) {
  var load = a.EV_HC_kW != null;
  var np = load ? a.EV_HC_kW : a.BESS_HC, q = load ? 0 : (a.Feeder_Q || 0);
  return Object.assign({ id: 'site:' + fid, feederId: fid, addressResolved: true, comed: a,
    circ: { known: true, sellable: Math.max(0, np - q), nameplate: np, queue: q, basis: load ? 'load' : '' } }, extra || {});
}
/* H321, 939 Bunker Hill Rd, Albany IL, as ComEd's service answered on 2026-12-23: net generation 0 kW, net load 2,810 kW,
   both ways 0 kW, 34.18 kW in queue. Once as this page reads ComEd itself, once as the national door lays it. */
var h321 = comedRow('H321', { FDR: 'H321', Feeder: 'H321', FDR_N: 'F3863', FDR_Q: 34.18, Feeder_Q: 34.18, SS: 'TSS132', SS_N: 'S0662', FDR_BP: 'No', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0, Queue_RD: '11/24/2026', BUFF_DIST: 150 }, { sub: 'S0662' });
var h321nat = record('ComEd', 'comed', { id: 'H321', sub: 'S0662', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 0, loadKw: 2810, storageKw: 0, queuedKw: 34.18 });
assert.equal(h321nat.comed.EV_HC_kW, 2810, 'the load side reaches the card under the name ComEd gives it'); assert.equal(h321nat.comed.PV_HC_kW, 0); assert.equal(h321nat.comed.BESS_HC, 0);
assert.equal(h321nat.circ.sellable, 2810, 'ComEd through the utility lookup: the listing is sized on the load side'); assert.equal(h321nat.circ.queue, 0); assert.equal(h321nat.circuit.sized, 'load');
[h321, h321nat].forEach(function (r) {
  var s = P.natSide(r), gen = P.genSide(r);
  assert.ok(P.loadSized(r) && s.sized, 'the card\'s figure is the load side');
  assert.ok(s.genZero && !s.loadZero && !s.genQueued && !s.odd, 'and the generation side is the zero');
  assert.equal(P.softZero(r), '');
  assert.equal(P.sideStop(r), null, 'H321 is not a stop: it read "No generation capacity on H321" and sized no battery');
  assert.equal(text(P.kwPillHtml(r, false, false)), '2,810 kW free', 'never "No capacity": the battery has ' + s.ev + ' kW to charge at');
  assert.equal(text(P.kwPillHtml(r, false, true)), '2,810 kW of net load capacity on H321', 'in the words ComEd\'s own map prints');
  assert.ok(/kwPill open/.test(P.kwPillHtml(r, false, true)), 'green: a site to work');
  assert.equal(gen.zero, true); assert.equal(gen.line, 'Net generation capacity 0 kW \u00b7 34 kW in queue', 'the line under the tiles: what the generation side has');
  assert.equal(gen.open, 'no net generation capacity on H321 \u2014 ask ComEd about export');
  assert.equal(gen.why, 'ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.');
  assert.equal(gen.tip, 'no net generation capacity');
  assert.equal(text(P.natSideHtml(r)), 'Sized on net load capacity. ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321. The battery here is sized on the load side: what it can charge at. ' +
    'With none on the generation side, ask ComEd what discharging to the grid on H321 would take before a design relies on export. Its queue on this feeder is 34 kW of generation waiting to connect; that is not taken off the load side.');
  assert.ok(/class="note warnb"/.test(P.natSideHtml(r)), 'in amber: something to ask before a design relies on export');
  assert.ok(!P.bothSides(r), 'the circuit block does not call its figure the smaller of two sides');
});
/* generation has room: the figure is still the load side, and the note says what the generation side has without a warning */
var e5310 = comedRow('E5310X', { BESS_HC: 380, PV_HC_kW: 380, EV_HC_kW: 1350 });
assert.equal(text(P.kwPillHtml(e5310, false, true)), '1,350 kW of net load capacity on E5310X', 'it was 380 kW, the smaller side');
assert.equal(P.sideStop(e5310), null); assert.equal(P.genSide(e5310).zero, false); assert.equal(P.genSide(e5310).line, 'Net generation capacity 380 kW'); assert.equal(P.genSide(e5310).open, '');
assert.equal(text(P.natSideHtml(e5310)), "Sized on net load capacity. ComEd publishes 1,350 kW of net load capacity and 380 kW of net generation capacity on E5310X. The battery here is sized on the load side: what it can charge at. Discharging more than the 380 kW to the grid is ComEd's to answer.");
assert.ok(!/warnb/.test(P.natSideHtml(e5310)));
/* the generation side is the larger one: nothing more to say than the two figures */
var c046 = comedRow('C046X', { PV_HC_kW: 3713.63, EV_HC_kW: 190, BESS_HC: 190, Feeder_Q: 200 });
assert.equal(text(P.kwPillHtml(c046, false, false)), '190 kW free', 'ComEd\'s C046X: 190 kW of net load capacity, and the 200 kW in its queue is generation, not taken off it (it read "No capacity")');
assert.ok(!P.natSide(c046).genQueued && !P.natSide(c046).genZero); assert.equal(P.genSide(c046).zero, false); assert.equal(P.genSide(c046).line, 'Net generation capacity 3,714 kW \u00b7 200 kW in queue');
assert.equal(text(P.natSideHtml(c046)), 'Sized on net load capacity. ComEd publishes 190 kW of net load capacity and 3,714 kW of net generation capacity on C046X. The battery here is sized on the load side: what it can charge at. Its queue on this feeder is 200 kW of generation waiting to connect; that is not taken off the load side.');
/* the queue takes the generation side: said, with the queue's figure; the load side stands as published */
var queued = comedRow('C1', { PV_HC_kW: 300, EV_HC_kW: 1350, BESS_HC: 300, Feeder_Q: 400 });
assert.ok(P.natSide(queued).genQueued && !P.natSide(queued).genZero);
assert.equal(text(P.kwPillHtml(queued, false, true)), '1,350 kW of net load capacity on C1'); assert.equal(P.sideStop(queued), null);
assert.equal(P.genSide(queued).zero, true); assert.equal(P.genSide(queued).line, 'Net generation capacity 300 kW \u00b7 400 kW in queue');
assert.equal(P.genSide(queued).open, 'no net generation capacity left on C1 \u2014 ask ComEd about export'); assert.equal(P.genSide(queued).tip, 'no net generation capacity left');
assert.equal(P.genSide(queued).why, 'ComEd publishes 1,350 kW of net load capacity and 300 kW of net generation capacity on C1, with 400 kW of generation already in its queue. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.');
assert.equal(text(P.natSideHtml(queued)), 'Sized on net load capacity. ComEd publishes 1,350 kW of net load capacity and 300 kW of net generation capacity on C1, and the 400 kW of generation already in its queue takes that side. The battery here is sized on the load side: what it can charge at. Ask ComEd what discharging to the grid on C1 would take before a design relies on export.');
/* no generation figure published at all: said as not published, never as a zero */
var nogen = comedRow('N1', { EV_HC_kW: 900, BESS_HC: 900 });
assert.equal(P.genSide(nogen).line, 'Net generation capacity not published'); assert.equal(P.genSide(nogen).zero, false); assert.equal(P.genSide(nogen).open, '');
assert.equal(text(P.natSideHtml(nogen)), 'Sized on net load capacity. ComEd publishes 900 kW of net load capacity on N1 and no generation figure, so nothing here says what a battery can discharge to the grid.');
/* no load capacity: that is a stop, and it names what generation still has (ComEd's W109: generation 232 kW, load 0) */
var w109 = comedRow('W109', { PV_HC_kW: 232.2, EV_HC_kW: 0, BESS_HC: 232.2 });
assert.ok(!P.natSide(w109).odd, 'the both-ways figure is not the battery\'s, so it cannot disagree with it'); assert.ok(P.natSide(w109).loadZero);
var ws = P.sideStop(w109);
assert.equal(ws.side, 'load'); assert.equal(ws.kw, 232.2); assert.equal(ws.label, 'No load capacity');
assert.equal(ws.sub, 'Net load capacity 0 kW \u00b7 net generation capacity 232 kW'); assert.equal(ws.head, 'Not for a battery \u2014 no load capacity on W109, so it cannot charge');
assert.equal(ws.next, 'Ask ComEd what charging on W109 would take. Its 232 kW of net generation capacity still fits solar.');
assert.equal(ws.hold, 'There is no load capacity on W109, so there is nothing to hold for a battery.');
assert.equal(text(P.kwPillHtml(w109, false, true)), 'No load capacity on W109 \u00b7 232 kW net generation capacity'); assert.equal(text(P.kwPillHtml(w109, false, false)), 'No load \u00b7 232 kW generation');
assert.ok(/kwPill partial/.test(P.kwPillHtml(w109, false, true)), 'amber, not the red of a circuit with nothing');
assert.equal(P.genSide(w109), null);
assert.equal(text(P.natSideHtml(w109)), 'No net load capacity, so no battery figure. ComEd publishes 232 kW of net generation capacity and 0 kW of net load capacity on W109. A battery is sized on the load side, and there is nothing here to charge from. Solar alone still has the 232 kW.');
/* both sides zero is a circuit with nothing: still "No capacity", still red */
var dead = comedRow('D1', { PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0 });
assert.equal(P.sideStop(dead), null); assert.equal(P.genSide(dead), null); assert.equal(text(P.kwPillHtml(dead, false, true)), 'No capacity left on D1'); assert.ok(/kwPill blocked/.test(P.kwPillHtml(dead, false, true)));
assert.equal(text(P.natSideHtml(dead)), 'No net load capacity, so no battery figure. ComEd publishes 0 kW of net generation capacity and 0 kW of net load capacity on D1. A battery is sized on the load side, and there is nothing here to charge from.');
/* THE WHOLE LOAD SIDE IS HELD (the team's own claims took H321's 2,810 kW): nothing is left to sell, and the reason is
   the claims. It is never "No generation capacity on H321", which is what a card said of a circuit whose both-ways
   figure was zero; what the generation side has is still said, on its own line. */
var held = comedRow('H321', h321.comed, { sub: 'S0662' });
held.circ = { known: true, sellable: 0, nameplate: 2810, queue: 0, basis: 'load' };
assert.ok(P.loadSized(held) && P.natSide(held).sized && P.natSide(held).genZero);
assert.equal(P.sideStop(held), null, 'a load side taken by our own claims is not a one-sided stop');
assert.equal(text(P.kwPillHtml(held, false, true)), 'No capacity left on H321'); assert.ok(/kwPill blocked/.test(P.kwPillHtml(held, false, true)));
assert.equal(P.genSide(held).line, 'Net generation capacity 0 kW \u00b7 34 kW in queue');
/* ComEd publishes no load side for a circuit (none did on 2026-12-29): the figure before the rule, and the words for it */
var noload = comedRow('B2', { PV_HC_kW: 400, BESS_HC: 400, Feeder_Q: 150 });
assert.ok(!P.loadSized(noload) && P.natSide(noload).own); assert.equal(text(P.kwPillHtml(noload, false, true)), '250 kW available on B2'); assert.equal(P.genSide(noload), null);
assert.equal(text(P.natSideHtml(noload)), 'ComEd publishes a battery figure of its own for B2.');
/* A ROW STILL HOLDING THE FIGURE FROM BEFORE THE RULE (the ledger has not been told it is the load side) reads as it did
   that day, and never half of each: the page sizes such a row again from its record before any card is drawn (resizeRow,
   in tcomedsides.js), so this is only what a card says if that did not happen */
var before = { id: 'site:old', feederId: 'H321', addressResolved: true, comed: h321.comed, circ: { known: true, sellable: 0, nameplate: 0, queue: 34.18 } };
assert.ok(!P.loadSized(before)); assert.equal(P.sideStop(before).side, 'gen'); assert.equal(P.genSide(before), null);
assert.equal(text(P.kwPillHtml(before, false, true)), 'No generation capacity on H321 \u00b7 2,810 kW net load capacity');
/* a row read before the sides were kept has none: nothing is invented, and it says what it said */
var bare = { id: 'c6', feederId: 'H321', addressResolved: true, circ: { known: true, sellable: 0, nameplate: 0, queue: 0 } };
assert.equal(P.natSide(bare), null); assert.equal(P.natSideHtml(bare), ''); assert.equal(text(P.kwPillHtml(bare, false, false)), 'No capacity'); assert.ok(!P.bothSides(bare)); assert.equal(P.genSide(bare), null);
/* a held site keeps its own words */
assert.equal(text(P.kwPillHtml(h321, true, false)), 'You hold this');

/* EVERY OTHER UTILITY'S CARD IS AS IT WAS: the smaller side is its battery figure, a zero on one side is said as that
   side's zero with what the other side still has, and "net" is never its word. The same figures as H321, on Pepco's wire. */
var pepco0 = record('Pepco', 'pepco', { id: '9', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 0, loadKw: 2810, storageKw: 0, queuedKw: 34.18 });
assert.equal(pepco0.circ.sellable, 0, 'not sized on the load side'); assert.ok(!P.loadSized(pepco0)); assert.ok(!pepco0.circuit.sized, 'and the answer does not say it is');
var ps = P.sideStop(pepco0);
assert.equal(ps.side, 'gen'); assert.equal(ps.kw, 2810); assert.equal(ps.label, 'No generation capacity');
assert.equal(text(P.kwPillHtml(pepco0, false, false)), 'No generation \u00b7 2,810 kW load'); assert.equal(text(P.kwPillHtml(pepco0, false, true)), 'No generation capacity on 9 \u00b7 2,810 kW load capacity');
assert.ok(/kwPill partial/.test(P.kwPillHtml(pepco0, false, true)) && !/blocked/.test(P.kwPillHtml(pepco0, false, true)), 'amber, not red');
assert.equal(ps.sub, 'Load capacity 2,810 kW \u00b7 generation capacity 0 kW'); assert.equal(ps.head, 'Not for a battery that exports \u2014 no generation capacity on 9');
assert.equal(ps.next, 'Ask Pepco what exporting on 9 would take. Its 2,810 kW of load capacity still fits a load, or a battery that only charges.');
assert.equal(ps.hold, 'There is no generation capacity on 9, so there is nothing to hold for a battery that exports.');
assert.equal(ps.why, 'Pepco publishes 0 kW of generation capacity and 2,810 kW of load capacity on 9. A battery that exports has nothing to work with there; a load, or a battery that only charges, has the 2,810 kW.');
assert.equal(ps.tip, 'no generation capacity on 9 \u00b7 2,810 kW of load capacity');
assert.equal(text(P.natSideHtml(pepco0)), 'No generation capacity, so no battery figure. Pepco publishes 0 kW for generation and 2,810 kW for new load on 9. A battery both charges and exports, so the smaller side sets its figure. A load alone still has the 2,810 kW.');
assert.ok(P.bothSides(pepco0), 'its circuit block calls its figure the battery\'s, both ways'); assert.equal(P.genSide(pepco0), null);
/* nothing left because the queue took the generation side */
var pq = record('Delmarva Power', 'delmarva', { id: 'DE7', publishedKw: 300, netKw: 0, basis: 'storage', genKw: 300, loadKw: 1350, storageKw: 300, queuedKw: 400 });
assert.ok(P.natSide(pq).genQueued && !P.natSide(pq).genZero);
assert.equal(text(P.kwPillHtml(pq, false, true)), 'No generation capacity left on DE7 \u00b7 1,350 kW load capacity');
assert.equal(P.sideStop(pq).sub, 'Load capacity 1,350 kW \u00b7 generation capacity 300 kW, 400 kW in queue');
assert.equal(text(P.natSideHtml(pq)), 'No generation capacity left, so no battery figure. Delmarva Power publishes 300 kW for generation and 1,350 kW for new load on DE7, and the 400 kW already in its queue takes the generation side. A battery both charges and exports, so the smaller side sets its figure. A load alone still has the 1,350 kW.');
/* a battery figure that is NOT the smaller side is said to disagree, never explained away */
var oddRow = record('Pepco', 'pepco', { id: '77', publishedKw: 232, netKw: 232, basis: 'storage', genKw: 232, loadKw: 0, storageKw: 232 });
assert.ok(P.natSide(oddRow).odd && !P.natSide(oddRow).loadZero);
assert.match(text(P.natSideHtml(oddRow)), /^The figures do not agree\. Pepco publishes 232 kW as the battery figure for 77, beside 232 kW for generation and 0 kW for new load\. A battery both charges and exports, so the smaller side would make it 0 kW\. Verify with Pepco before sizing anything here\.$/);
/* a figure that is not confirmed for the address keeps its own words */
var unsure = record('Delmarva Power', 'delmarva', { id: 'DE9', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 0, loadKw: 500, storageKw: 0, addressResolved: false, distanceM: 140 });
assert.ok(P.softZero(unsure)); assert.equal(text(P.kwPillHtml(unsure, false, false)), '0 kW published \u00b7 Verify', 'a zero the utility did not resolve at the address is verified first, not explained');
/* Settings > Circuit product on Large load or Solar: the page is reading ONE side on purpose, so ComEd's own rows carry no
   battery sentence. A national row's figure is the national door's, whatever the setting. */
global.SET = { use: 'ev' };
assert.equal(P.natSide(h321), null); assert.equal(P.sideStop(h321), null); assert.equal(P.natSideHtml(h321), ''); assert.equal(P.genSide(h321), null);
assert.ok(P.natSide(h321nat).genZero, 'the national door answers for a battery whatever the map is shading');
global.SET = { use: 'bess' }; assert.ok(P.natSide(h321).genZero);
delete global.SET; assert.ok(P.natSide(h321).genZero, 'battery is the default');
/* the card, the verdict, the meter and the search line all ask the ONE pair of rules: a stop, else the generation side */
assert.ok(/var stop = softZero\(r\) \? null : sideStop\(r\);/.test(page), 'the card');
assert.ok(/var gen = stop \|\| softZero\(r\) \? null : genSide\(r\);/.test(page), 'and its generation line');
assert.ok(/var sub = stop \? stop\.sub/.test(page) && /stop \? stop\.label/.test(page), 'its sub-line and its badge');
/* and the two sides are said under the tiles whether or not a battery was sized: they are why none is */
assert.ok(/\(r\.sz\.kw == null && !stop \? '' : '<div class="kwsub">' \+ sub \+ '<\/div>'\)/.test(page), 'the sub-line shows on a one-sided circuit with no battery sized');
assert.ok(/\(gen \? '<div class="kwsub' \+ \(gen\.zero \? ' gz' : ''\) \+ '">' \+ esc\(gen\.line\) \+ '<\/div>' : ''\)/.test(page), 'the generation side has its own line under the tiles, amber where it has nothing');
assert.ok(/\.kwsub\.gz\{[^}]*color:/.test(page), 'and the amber has a style');
assert.ok(/if \(d\.stop\) return d\.stop\.next;/.test(page) && /d\.stop \? esc\(d\.stop\.head\)/.test(page), 'the verdict and its next step');
assert.ok(/meterHtml\(r\.circ, false, stop\)/.test(page) && /meterHtml\(st, true, softZero\(r\) \? null : sideStop\(r\)\)/.test(page), 'the meter on the card and in the panel');
assert.ok(/var stop = sideStop\(asRow\), onLoad = loadSized\(asRow\);/.test(page) && /var gen = stop \|\| !\(st\.sellable > 0\) \? null : genSide\(asRow\);/.test(page) &&
  /why: stop \? stop\.why : gen \? gen\.why : cs\.note/.test(page), 'the searched address: the stop, else the generation side of an open circuit, else the ledger\'s reason');
/* THE VERDICT, run. "Not this one — no capacity left on this circuit" and "Nothing to do here — the circuit is full" were
   what H321 read on 2026-12-23; "Not for a battery that exports" from then to 2026-12-29. It is a site to work now, with
   one more thing to confirm. A circuit with nothing on either side still reads the first two. */
(function () {
  var mk = new Function('natOf', 'utilityName', 'circuitName', 'esc', 'fmt', 'phaseOf', '_estimates', 'fitBest',
    cut('batteryView') + SIDED + cut('sideNames') + cut('natSide') + cut('sideStop') + cut('genSide') + cut('verifyList') + cut('softZero') + cut('decision') + cut('nextStep') +
    '\nreturn { decision: decision, nextStep: nextStep };');
  var D = mk(natOf, function (r) { var n = natOf(r); return n ? (n.utility || 'The utility') : 'ComEd'; },
    function (r) { var n = natOf(r); return n && (n.id || n.name) ? (n.id || n.name) : (r.feederId || ''); },
    function (x) { return String(x); }, function (n) { return n == null ? '\u2014' : Math.round(n).toLocaleString('en-US'); },
    function () { return { confirmed: true }; }, {}, function () { return null; });
  [h321, h321nat].forEach(function (r) {
    var d = D.decision(r);
    assert.deepStrictEqual(d.blockers, [], 'nothing blocks it'); assert.equal(d.stop, null, 'and it is not a stop');
    assert.equal(d.opens[0], 'no net generation capacity on H321 \u2014 ask ComEd about export', 'what the generation side has is the first thing to confirm');
    assert.equal(D.nextStep(r, d, null, null), 'Load your supplier pricing so this can size a real product.', 'the next step is the ordinary one for a site to work');
  });
  var dq = D.decision(queued);
  assert.equal(dq.stop, null); assert.equal(dq.opens[0], 'no net generation capacity left on C1 \u2014 ask ComEd about export');
  assert.ok(D.decision(e5310).opens.every(function (o) { return !/generation/.test(o); }), 'a generation side with room is nothing to confirm');
  var dw = D.decision(w109);
  assert.deepStrictEqual(dw.blockers, []); assert.equal(dw.stop.head, 'Not for a battery \u2014 no load capacity on W109, so it cannot charge');
  assert.equal(D.nextStep(w109, dw, null, null), 'Ask ComEd what charging on W109 would take. Its 232 kW of net generation capacity still fits solar.');
  /* another utility's one-sided circuit is a stop, as it was */
  var dp = D.decision(pepco0);
  assert.deepStrictEqual(dp.blockers, [], 'one side at zero is not a blocker called "no capacity left on this circuit"');
  assert.equal(dp.stop.head, 'Not for a battery that exports \u2014 no generation capacity on 9');
  assert.equal(D.nextStep(pepco0, dp, null, null), 'Ask Pepco what exporting on 9 would take. Its 2,810 kW of load capacity still fits a load, or a battery that only charges.');
  var dd = D.decision(dead);
  assert.deepStrictEqual(dd.blockers, ['no capacity left on this circuit']); assert.equal(dd.stop, null);
  assert.equal(D.nextStep(dead, dd, null, null), 'Nothing to do here \u2014 the circuit is full.');
  var du = D.decision(unsure);
  assert.equal(du.stop, null); assert.deepStrictEqual(du.blockers, []); assert.ok(/verify it$/.test(du.opens[0]), 'a zero not confirmed for the address is something to verify, as before');
})();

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
