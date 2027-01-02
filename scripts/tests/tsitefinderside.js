/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * tsitefinderside.js — the Site Finder card says WHICH SIDE a utility's
 * figure is (2026-12-10, Tommy: "it needs to be apples to apples on how we
 * are doing it in comEd verses what we are showing in the other states"),
 * and what a battery can do with the two sides it publishes.
 *
 * THREE RULES, in the order they came:
 *
 * 1. A ZERO ON ONE SIDE IS SAID AS THAT SIDE'S ZERO (2026-12-23, Tommy, of
 *    H321 in Albany: "we need to properly reflect the net load capcity for
 *    bess"). ComEd publishes Estimated Net Generation Capacity and Estimated
 *    Net Load Capacity, and colours the circuit by a both-ways figure that is
 *    the smaller of them. A card never reads "No capacity" off that.
 *
 * 2. A BATTERY IS SIZED ON THE LOAD SIDE (2026-12-29, Tommy: "Use net load";
 *    then, of the other utilities that publish a load side: "Extend to others
 *    first"). On ComEd and on every utility the registry reads a load side
 *    from (listing-circuit.js LOAD_SIZED) the card's figure is the load side
 *    as published, and what the generation side has is said beside it: a fact
 *    about the circuit, with whom to ask, never a stop. A utility that
 *    publishes generation only keeps its figure and says "Generation side
 *    only". "net" is ComEd's own word and no other utility's.
 *
 * 3. NEVER A NO-GO FROM HOSTING CAPACITY ALONE (2026-12-29, the task Thomas
 *    set after 480-484 W 16th St in Chicago Heights on ComEd's F575: 790 kW of
 *    net load capacity, 0 kW of net generation capacity, and a card that read
 *    "No capacity" and "Not this one"). A circuit that reads as having nothing
 *    left is UNDER REVIEW: amber, what was read, whose figure it is, and its
 *    utility's own map to check it on (capStop). The STORAGE VERDICT says
 *    which battery the two sides describe: export-capable up to the smaller
 *    side; non-export behind the meter up to the load side; or the utility's
 *    pre-application report where the load side is nothing.
 *
 * The functions are cut out of clearsky-sitefinder.html and run on the record
 * shape api/_lib/listing-circuit.js applyTo() lays down, with the real ledger
 * (omega-capacity-ledger.js) saying why a circuit has nothing left.
 *
 *   node scripts/tests/tsitefinderside.js
 */
'use strict';
var fs = require('fs'), path = require('path'), assert = require('assert');
var ROOT = path.join(__dirname, '..', '..');
var page = fs.readFileSync(path.join(ROOT, 'clearsky-sitefinder.html'), 'utf8');
var LC = require(path.join(ROOT, 'api/_lib/listing-circuit'));
var LEDGER = require(path.join(ROOT, 'omega-capacity-ledger.js')).OmegaLedger;
assert.ok(LEDGER && typeof LEDGER.circuitStatus === 'function', 'the ledger loads');
/* one function of the page, by name: its line where it is written on one, else through its closing brace */
function cut(name) {
  var i = page.indexOf('\n  function ' + name + '(');
  assert.ok(i >= 0, name + ' is in the page'); i += 1;
  var line = page.slice(i, page.indexOf('\n', i));
  if (/\}\s*$/.test(line) && line.split('{').length === line.split('}').length) return line + '\n';
  return page.slice(i, page.indexOf('\n  }\n', i) + 4);
}
/* everything the card says about a circuit's capacity: which rows are ComEd's, which figure a row's is, the two sides,
   the stop, the generation side, the storage verdict, the notes and the pill */
var CARD = ['batteryView', 'isComed', 'basisOf', 'loadSized', 'sideNames', 'bothSides', 'bothName', 'bothWords', 'genQueueWords', 'loadQueueWords', 'capWords',
  'natSide', 'sideStop', 'capStop', 'genSide', 'storageVerdict', 'storageVerdictHtml', 'natSideHtml', 'natRangeHtml', 'verifyList', 'stationOf', 'verifyWords', 'verifyHtml',
  'stationHtml', 'softZero', 'kwPillHtml'];
function build(names, params) {
  return new Function(params.join(','), names.map(cut).join('') + '\nreturn { ' + names.map(function (n) { return n + ': ' + n; }).join(', ') + ' };');
}
function natOf(r) { return r && r.circuit && r.circuit.national ? r.circuit : null; }
function utilityName(r) { var n = natOf(r); return n ? (n.utility || 'The utility') : 'ComEd'; }
function circuitName(r) { var n = natOf(r); return n && (n.id || n.name) ? (n.id || n.name) : (r.feederId || ''); }
function wireName(r) { var n = circuitName(r); return /^nearest /.test(n) ? 'the ' + n : n; }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
function fmt(n) { return n == null ? '\u2014' : Math.round(n).toLocaleString('en-US'); }
var P = build(CARD, ['natOf', 'utilityName', 'circuitName', 'wireName', 'esc', 'fmt'])(natOf, utilityName, circuitName, wireName, esc, fmt);
function text(h) { return String(h).replace(/<[^>]+>/g, '').replace(/\u2019/g, "'"); }
/* the ledger's own word for why a circuit has nothing left (none · queue · claims), as the page asks it */
function stated(r) { r.cst = LEDGER.circuitStatus(r.circ); return r; }

/* the record as the server lays it: a reading → applyTo → the page's r.circuit / r.comed */
function record(utility, key, c) {
  var rd = { v: 1, hs: LC.REG, at: '2026-12-10T12:00:00.000Z', lat: 39.9, lon: -75.5, coverage: 'read', utility: utility, utilityKey: key, eiaId: '', confident: true, others: 0,
    circuit: Object.assign({ id: 'X9', ledgerId: key + ':X9', sub: 'S', grain: '', addressResolved: true, distanceM: 5, refreshed: '2026-10-02', queueNetted: false, queuedKw: null, genKw: null, loadKw: null, storageKw: null }, c) };
  var row = LC.applyTo({ id: 'crexi:t', lat: 39.9, lon: -75.5 }, rd);
  assert.ok(row.circuit && row.circuit.national, 'the reading is laid on the row');
  var left = Math.max(0, row.nameplate - (row.queue || 0));
  /* r.circ is the ledger's view of the circuit, as the page registers the row (registerRow): its figure, what is
     taken off it, and which published figure it is */
  return stated({ id: row.id, feederId: row.feederId, sub: row.sub, circuit: row.circuit, comed: row.published, addressResolved: row.circuit.addressResolved !== false,
    circ: { known: true, sellable: left, nameplate: row.nameplate, queue: row.queue || 0, basis: row.circuit.sized === 'load' ? 'load' : '' } });
}
/* the words the F575 card read, as it read them (a range's own note still says its low end counts as no capacity here) */
var REVIEW = /^Under review \u2014 /, NEVER = /No capacity|no capacity (left )?on|Not this one|Not for a battery|Nothing to do here|circuit is full/;
/* every sentence a card can say about one row, for the sweeps that hold the never-a-no-go rule */
function said(r) {
  var stop = P.capStop(r), gen = P.genSide(r), v = P.storageVerdict(r);
  return [P.kwPillHtml(r, false, false), P.kwPillHtml(r, false, true), P.natSideHtml(r), P.natRangeHtml(r), P.storageVerdictHtml(r), JSON.stringify(stop), JSON.stringify(gen), JSON.stringify(v)].join(' \u00a6 ');
}

/* GENERATION ONLY (SMECO, Potomac Edison, Dominion, Consumers, Duke in the Carolinas): the figure it publishes, said
   to be that side. No load side on the card, so no storage verdict: a blank is never read as a zero. */
var gen = record('SMECO', 'smeco', { publishedKw: 3500, netKw: 3500, basis: 'gen', genKw: 3500 });
assert.ok(P.natSide(gen).genOnly && !P.loadSized(gen)); assert.ok(!gen.circuit.sized);
assert.equal(text(P.natSideHtml(gen)), 'Generation side only. SMECO publishes what X9 can take from solar or a battery discharging (3,500 kW), and no figure for load, so nothing here says whether a battery can charge. Treat this figure as export only and ask SMECO about charging.');
assert.equal(text(P.kwPillHtml(gen, false, true)), '3,500 kW of generation capacity on X9', 'the pill does not call a generation figure "available" for a battery');
assert.equal(P.storageVerdict(gen), null); assert.equal(P.storageVerdictHtml(gen), ''); assert.equal(P.capStop(gen), null); assert.equal(P.genSide(gen), null);

/* TWO SIDES: THE BATTERY IS SIZED ON THE LOAD SIDE (Pepco Rockville 14859, read live 2026-12-10). It read "the battery
   figure is the smaller of the two sides" and "3,130 kW available" until 2026-12-29; the figure is the same here because
   load was the smaller side, and the card now says which side it is. */
var two = record('Pepco', 'pepco', { id: '14859', publishedKw: 3130, netKw: 3130, basis: 'storage', genKw: 10559, loadKw: 3130, storageKw: 3130, queuedKw: 0 });
assert.equal(two.circuit.sized, 'load', 'the server says the row is sized on the load side'); assert.ok(P.loadSized(two) && P.natSide(two).sized);
assert.equal(text(P.natSideHtml(two)), 'Sized on load capacity. Pepco publishes 3,130 kW of load capacity and 10,559 kW of generation capacity on 14859. The battery here is sized on the load side: what it can charge at.');
assert.ok(!/warnb/.test(P.natSideHtml(two)), 'nothing to ask: the generation side has room');
assert.equal(text(P.kwPillHtml(two, false, true)), '3,130 kW of load capacity on 14859'); assert.ok(/kwPill open/.test(P.kwPillHtml(two, false, true)));
assert.deepStrictEqual(P.genSide(two), { zero: false, line: 'Generation capacity 10,559 kW', open: '', why: 'Pepco publishes 3,130 kW of load capacity and 10,559 kW of generation capacity on 14859. The battery is sized on the load side.', tip: '' });
assert.deepStrictEqual(P.storageVerdict(two), { key: 'export', tone: 'ok', head: 'Export-capable battery: up to 3,130 kW', line: 'The smaller of 3,130 kW of load capacity and 10,559 kW of generation capacity on 14859.' });
assert.equal(P.storageVerdictHtml(two), '<div class="dcnFit dcnFit-ok" data-fit="export"><b>Storage verdict:</b> Export-capable battery: up to 3,130 kW<small>The smaller of 3,130 kW of load capacity and 10,559 kW of generation capacity on 14859.</small></div>');
assert.ok(!/\bnet\b/i.test(said(two)), '"net" is ComEd\'s own word: no other utility\'s card says it');
assert.equal(P.capStop(two), null);

/* THE LOAD FIGURE STANDS AT ANOTHER POINT (2027-01-02, JCP&L: a transformer 45 m off publishes generation alone, the nearest
   load figure is 290 m off; listing-circuit.js genAlone). The card says how far before it says what, and offers no
   battery on the generation figure. */
var apart = JSON.parse(JSON.stringify(two)); apart.circuit.loadAtM = 290;
assert.match(text(P.natSideHtml(apart)), /^Sized on load capacity\. Its load figure is from the nearest point that publishes one, about 950 ft from the address\. Pepco publishes 3,130 kW of load capacity/);
assert.doesNotMatch(text(P.natSideHtml(two)), /nearest point that publishes one/, 'nothing said where both sides stand at one place');
assert.match(fs.readFileSync(path.join(ROOT, 'portals/sitefinder-app/index.html'), 'utf8'), /typeof r\.circuit\.loadAtM === "number" \? " The load figure is from the nearest point that publishes one, about "/, 'the phone says it too');

/* THE LOAD SIDE IS ZERO (Delmarva DE0143, read live 2026-12-10: generation 3,893 kW, load 0 kW). Under review, amber,
   with what the other side still has and the utility's own map to check it on. It read "Not for a battery — no load
   capacity on DE0143, so it cannot charge": a verdict off a published estimate. */
var zero = record('Delmarva Power', 'delmarva', { id: 'DE0143', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 3893, loadKw: 0, storageKw: 0, queuedKw: 6 });
assert.ok(P.natSide(zero).loadZero && P.natSide(zero).sized); assert.equal(zero.cst.why, 'none');
assert.equal(text(P.natSideHtml(zero)), 'No load capacity, so no battery figure. Delmarva Power publishes 3,893 kW of generation capacity and 0 kW of load capacity on DE0143. A battery is sized on the load side, and as published there is nothing here to charge from: verify with Delmarva Power before a battery is ruled out. Solar alone still has the 3,893 kW.');
assert.ok(/class="note warnb"/.test(P.natSideHtml(zero)));
/* the pill names the side that is zero AND what the other side still has (2026-12-23), in the utility's own words */
assert.equal(text(P.kwPillHtml(zero, false, true)), 'No load capacity on DE0143 \u00b7 3,893 kW generation capacity');
assert.equal(text(P.kwPillHtml(zero, false, false)), 'No load \u00b7 3,893 kW generation');
assert.ok(/kwPill partial/.test(P.kwPillHtml(zero, false, false)) && !/blocked/.test(P.kwPillHtml(zero, false, false)), 'amber, never the red of a closed circuit');
var zs = P.capStop(zero);
assert.deepStrictEqual(zs, P.sideStop(zero), 'one side at zero is the stop that names the other side');
assert.equal(zs.side, 'load'); assert.equal(zs.kw, 3893); assert.equal(zs.label, 'No load capacity'); assert.equal(zs.sub, 'Load capacity 0 kW \u00b7 generation capacity 3,893 kW');
assert.equal(zs.head, 'Under review \u2014 Delmarva Power publishes 0 kW of load capacity on DE0143');
assert.equal(zs.next, 'Check DE0143 on Delmarva Power\u2019s own map, then ask Delmarva Power what charging there would take before ruling a battery out. Its 3,893 kW of generation capacity still fits solar.');
assert.equal(zs.hold, 'Delmarva Power publishes 0 kW of load capacity on DE0143, so there is nothing to hold for a battery until Delmarva Power confirms it.');
assert.equal(zs.why, 'Delmarva Power publishes 3,893 kW of generation capacity and 0 kW of load capacity on DE0143. As published, a battery has nothing to charge from there; solar alone has the 3,893 kW. A published map is an estimate: verify with Delmarva Power before ruling the site out.');
assert.equal(zs.tip, 'no load capacity on DE0143 \u00b7 3,893 kW of generation capacity \u00b7 verify with Delmarva Power');
assert.deepStrictEqual(P.storageVerdict(zero), { key: 'verify', tone: 'amber', head: 'Needs Delmarva Power pre-application and manual verification',
  line: 'Delmarva Power publishes 0 kW of load capacity on DE0143 and 3,893 kW of generation capacity. Verify on Delmarva Power\u2019s own map, then ask for a pre-application report: a published figure alone never rules a site out.' });
assert.ok(/class="dcnFit dcnFit-amber" data-fit="verify"/.test(P.storageVerdictHtml(zero)));

/* A UTILITY WHOSE LOAD SIDE THIS READING DOES NOT CARRY (FirstEnergy Ohio keeps its load side on a map of its own; this
   reading holds the battery map's figure, as every reading kept before 2026-12-29 does). The figure is the lookup's
   until the load side is read, and the card says so. Its queue takes what it publishes: under review, with the queue
   as Ohio Edison publishes it (the ledger holds only the 160 kW that came off the figure, and the card read "160 kW in
   queue" of a 610 kW queue). */
var own = record('Ohio Edison', 'ohio-edison', { id: 'AETNA # COLLEGE', publishedKw: 160, netKw: 0, basis: 'storage', storageKw: 160, queuedKw: 610 });
assert.ok(P.natSide(own).own && P.natSide(own).pending && !P.loadSized(own)); assert.equal(own.circuit.loadPending, true); assert.equal(own.cst.why, 'queue');
assert.equal(text(P.natSideHtml(own)), 'Ohio Edison publishes a battery figure of its own for AETNA # COLLEGE.' +
  'Load side not read yet. Ohio Edison publishes a load side, which a battery is sized on, and this card has not read it yet. Until it has, the figure here is the one described above; open the card again later.');
var os = P.capStop(own);
assert.equal(P.sideStop(own), null); assert.equal(os.review, true); assert.equal(os.label, 'Verify with Ohio Edison');
assert.equal(os.sub, '160 kW published \u00b7 610 kW in queue', 'the queue as its utility publishes it');
assert.equal(os.head, 'Under review \u2014 Ohio Edison\u2019s queue takes what it publishes on AETNA # COLLEGE');
assert.equal(os.next, 'Check AETNA # COLLEGE on Ohio Edison\u2019s own map, then ask Ohio Edison for a pre-application report before ruling this site out.');
assert.equal(os.hold, 'Ohio Edison\u2019s queue takes what it publishes on AETNA # COLLEGE, so there is nothing to hold until Ohio Edison confirms what is left.');
assert.equal(os.why, 'Ohio Edison publishes 160 kW on AETNA # COLLEGE and 610 kW is already in its queue, so nothing is left as published. A queue moves, and a published map is an estimate: verify with Ohio Edison before ruling the site out.');
assert.equal(text(P.kwPillHtml(own, false, false)), 'In the queue \u00b7 verify'); assert.equal(text(P.kwPillHtml(own, false, true)), "Taken by Ohio Edison's queue on AETNA # COLLEGE \u00b7 verify with Ohio Edison");
assert.ok(/kwPill partial/.test(P.kwPillHtml(own, false, false)), 'amber');
assert.equal(P.storageVerdict(own), null, 'no load side on the card yet, so no storage verdict');
[gen, zero, two, own].forEach(function (r) { assert.ok(!/ComEd/.test(said(r)), 'nothing on another utility\'s card speaks of ComEd'); });

/* BGE, PECO, Dominion (2026-12-10): no feeder is named, so the block, quad or line stands in for it; a range is said as a
   range. Made-up figures. */
assert.ok(/function circuitName\(r\) \{ var n = natOf\(r\); return n && \(n\.id \|\| n\.name\)/.test(page), 'the page names a feeder-less reading by what it is drawn from');
var dom = record('Dominion Energy', 'dominion', { id: '', addressResolved: false, ledgerId: 'dominion:@37.541,-77.436', name: 'Dominion line section', publishedKw: 4000, netKw: 4000, basis: 'gen', genKw: 4000, band: { lo: 4000, hi: 8000, t: 'Up to 8 MW' } });
assert.equal(dom.feederId, 'dominion:@37.541,-77.436', 'its ledger key is its own');
assert.match(text(P.natSideHtml(dom)), /^Generation side only\. Dominion Energy publishes what Dominion line section can take/);
assert.equal(text(P.natRangeHtml(dom)), 'Published as a range. Dominion Energy publishes a range here (Up to 8 MW), not one figure. The number on this card is the low end of that range; the top is 8,000 kW.');
assert.equal(text(P.kwPillHtml(dom, false, true)), '4,000 kW of generation capacity on Dominion line section \u00b7 Verify');
/* a load map only (PECO): the battery is sized on it, and nothing says what it can export */
var peco = record('PECO', 'peco', { id: '', addressResolved: false, ledgerId: 'peco:Q1', name: 'PECO quad Q1', publishedKw: 2500, netKw: 2500, basis: 'load', loadKw: 2500 });
assert.equal(peco.circuit.sized, 'load'); assert.ok(P.natSide(peco).sized && !P.natSide(peco).loadOnly);
assert.equal(text(P.natSideHtml(peco)), 'Sized on load capacity. PECO publishes 2,500 kW of load capacity on PECO quad Q1 and no generation figure, so nothing here says what a battery can discharge to the grid.');
assert.equal(P.natRangeHtml(peco), '', 'one figure, no range note');
assert.equal(text(P.kwPillHtml(peco, false, true)), '2,500 kW of load capacity on PECO quad Q1 \u00b7 Verify');
assert.equal(P.genSide(peco).line, 'Generation capacity not published'); assert.equal(P.genSide(peco).zero, false);
assert.deepStrictEqual(P.storageVerdict(peco), { key: 'load', tone: 'amber', head: 'Battery up to 2,500 kW of load capacity', line: 'PECO publishes no generation figure on PECO quad Q1: what a battery may export is PECO\u2019s answer.' });
/* BGE's load side can be a range, so a reading kept before the rule (the smaller side only) does not carry it whole: the
   row keeps the figure it had, says the load side is not read yet, and gives no storage verdict until it is */
var bge = record('BGE', 'bge', { id: '', addressResolved: false, ledgerId: 'bge:T1', name: 'BGE grid block T1', publishedKw: 1500, netKw: 1500, basis: 'storage', genKw: 4000, loadKw: 1500, storageKw: 1500, band: { lo: 1500, hi: 6000, t: '1,500 kW to 6,000 kW across this grid cell' } });
assert.ok(P.natSide(bge).pending && !P.loadSized(bge)); assert.ok(!bge.circuit.sized);
assert.equal(text(P.natSideHtml(bge)), 'The battery figure is the smaller of the two sides BGE publishes for BGE grid block T1: generation 4,000 kW and load 1,500 kW. A battery both charges and exports, so the smaller side sets it.' +
  'Load side not read yet. BGE publishes a load side, which a battery is sized on, and this card has not read it yet. Until it has, the figure here is the one described above; open the card again later.');
assert.match(text(P.natRangeHtml(bge)), /^Published as a range\. BGE publishes a range here \(1,500 kW to 6,000 kW across this grid cell\), not one figure\./);
assert.equal(text(P.kwPillHtml(bge, false, true)), '1,500 kW available on BGE grid block T1 \u00b7 Verify');
assert.equal(P.storageVerdict(bge), null);
/* Dominion's lowest range starts at zero: said as the range, to verify */
var low = record('Dominion Energy', 'dominion', { id: '', addressResolved: false, ledgerId: 'dominion:@38.303,-77.460', name: 'Dominion line section', publishedKw: 0, netKw: 0, basis: 'gen', genKw: 0, band: { lo: 0, hi: 1000, t: 'Up to 1 MW' } });
assert.equal(text(P.kwPillHtml(low, false, true)), 'Under 1,000 kW of generation capacity on Dominion line section \u00b7 Verify');
assert.equal(text(P.kwPillHtml(low, false, false)), 'Under 1,000 kW \u00b7 Verify'); assert.ok(/kwPill partial/.test(P.kwPillHtml(low, false, false)), 'not the colour of a full circuit');
assert.equal(text(P.natRangeHtml(low)), 'Published as a range. Dominion Energy publishes a range here (Up to 1 MW), not one figure. Its low end is 0 kW, so this card counts 0 kW here; what is really there is somewhere up to 1,000 kW, and only the utility can say how much.');
/* A PUBLISHED ZERO IS UNDER REVIEW, NEVER "No capacity" (2026-12-29): the figure is said as what it is, a published
   figure, with whom to verify it with. Amber. It read "No capacity", in red. */
var pz = record('Pepco', 'pepco', { id: '14860', publishedKw: 0, netKw: 0, basis: 'gen', genKw: 0 });
assert.equal(pz.cst.why, 'none'); assert.equal(pz.cst.label, '0 kW published');
assert.equal(text(P.kwPillHtml(pz, false, false)), '0 kW published \u00b7 verify'); assert.equal(text(P.kwPillHtml(pz, false, true)), '0 kW published on 14860 \u00b7 verify with Pepco');
assert.ok(/kwPill partial/.test(P.kwPillHtml(pz, false, false)) && !/blocked/.test(P.kwPillHtml(pz, false, false)));
assert.deepStrictEqual(P.capStop(pz), { review: true, label: 'Verify with Pepco', short: '0 kW published \u00b7 verify', long: '0 kW published on 14860 \u00b7 verify with Pepco', sub: '0 kW published on 14860',
  head: 'Under review \u2014 Pepco publishes 0 kW on 14860',
  next: 'Check 14860 on Pepco\u2019s own map, then ask Pepco for a pre-application report before ruling this site out.',
  hold: 'Pepco publishes 0 kW on 14860, so there is nothing to hold until Pepco confirms it.',
  why: 'Pepco publishes 0 kW on 14860. Nothing here was taken by a claim of ours. A published map is an estimate: verify with Pepco before ruling the site out.',
  tip: '0 kW published on 14860 \u00b7 verify with Pepco' });
[dom, peco, bge, low, pz].forEach(function (r) { assert.ok(!/ComEd/.test(said(r))); });
assert.equal(P.natRangeHtml(two), '', 'a circuit with one figure has no range note');
assert.ok(/h \+= verifyHtml\(r\) \+ natSideHtml\(r\) \+ natRangeHtml\(r\);/.test(page), 'the card draws all three');

/* COMED'S OWN ROWS SAY THEIR TWO SIDES TOO (2026-12-23), AND ARE SIZED ON THE LOAD SIDE (2026-12-29, "Use net load").
   ComEd's map prints net generation (PV_HC_kW) and net load (EV_HC_kW) and colours the circuit by BESS_HC, the smaller
   of the two. The card's figure is the net load capacity; r.circ is the ledger's view, with `basis` saying so. */
function comedRow(fid, a, extra) {
  var load = a.EV_HC_kW != null;
  var np = load ? a.EV_HC_kW : a.BESS_HC, q = load ? 0 : (a.Feeder_Q || 0);
  return stated(Object.assign({ id: 'site:' + fid, feederId: fid, addressResolved: true, comed: a,
    circ: { known: true, sellable: Math.max(0, np - q), nameplate: np, queue: q, basis: load ? 'load' : '' } }, extra || {}));
}
/* F575, 480-484 W 16TH ST, CHICAGO HEIGHTS, as ComEd's service answered on 2026-12-29: Feeder F575 (alias F3563) on
   substation TDC457 (alias S0589); net generation 0 kW, net load 790 kW, both ways 0 kW, nothing in queue, a battery
   profile on file. THE REGRESSION: this card read "No capacity", "Not this one — no capacity left on this circuit" and
   "0 kW circuit / 0 kW free", and a real site was called a no-go. Once as this page reads ComEd itself, once as the
   national door lays it. */
var F575 = { FDR: 'F575', Feeder: 'F575', FDR_N: 'F3563', Feeder_N: 'F3563', FDR_Q: 0, Feeder_Q: 0, SS: 'TDC457', SS_N: 'S0589', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Queue_RD: '11/24/2026' };
var f575 = comedRow('F575', F575, { sub: 'S0589' });
var f575nat = record('ComEd', 'comed', { id: 'F575', sub: 'S0589', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 0, loadKw: 790, storageKw: 0, queuedKw: 0 });
assert.equal(f575nat.comed.EV_HC_kW, 790); assert.equal(f575nat.comed.PV_HC_kW, 0); assert.equal(f575nat.comed.BESS_HC, 0); assert.equal(f575nat.circ.sellable, 790); assert.equal(f575nat.circuit.sized, 'load');
[f575, f575nat].forEach(function (r) {
  var s = P.natSide(r), g = P.genSide(r);
  assert.ok(P.loadSized(r) && s.sized && s.genZero && !s.loadZero, 'sized on the load side; the generation side is the zero');
  assert.equal(P.capStop(r), null, 'F575 is not a stop of any kind'); assert.equal(P.softZero(r), '');
  assert.equal(text(P.kwPillHtml(r, false, false)), '790 kW free', 'it read "No capacity"');
  assert.equal(text(P.kwPillHtml(r, false, true)), '790 kW of net load capacity on F575'); assert.ok(/kwPill open/.test(P.kwPillHtml(r, false, true)), 'green: a site to work');
  assert.deepStrictEqual(g, { zero: true, line: 'Net generation capacity 0 kW', open: 'no net generation capacity on F575 \u2014 ask ComEd about export',
    why: 'ComEd publishes 790 kW of net load capacity and 0 kW of net generation capacity on F575. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.', tip: 'no net generation capacity' });
  assert.equal(text(P.natSideHtml(r)), 'Sized on net load capacity. ComEd publishes 790 kW of net load capacity and 0 kW of net generation capacity on F575. The battery here is sized on the load side: what it can charge at. ' +
    'With none on the generation side, ask ComEd what discharging to the grid on F575 would take before a design relies on export.');
  assert.ok(/class="note warnb"/.test(P.natSideHtml(r)), 'in amber: something to ask before a design relies on export');
  /* the storage verdict, in the task's own second case: amber, non-export behind the meter up to the load side */
  assert.deepStrictEqual(P.storageVerdict(r), { key: 'nonexport', tone: 'amber', head: 'Non-export or limited-export battery behind the meter: up to 790 kW',
    line: '790 kW of net load capacity and 0 kW of net generation capacity on F575. Export needs a ComEd study.' });
  assert.equal(P.storageVerdictHtml(r), '<div class="dcnFit dcnFit-amber" data-fit="nonexport"><b>Storage verdict:</b> Non-export or limited-export battery behind the meter: up to 790 kW' +
    '<small>790 kW of net load capacity and 0 kW of net generation capacity on F575. Export needs a ComEd study.</small></div>');
  assert.ok(!NEVER.test(said(r)), 'none of the words that card read');
});
/* H321, 939 Bunker Hill Rd, Albany IL, as ComEd's service answered on 2026-12-23: net generation 0 kW, net load 2,810 kW,
   both ways 0 kW, 34.18 kW in queue. Once as this page reads ComEd itself, once as the national door lays it. */
var h321 = comedRow('H321', { FDR: 'H321', Feeder: 'H321', FDR_N: 'F3863', FDR_Q: 34.18, Feeder_Q: 34.18, SS: 'TSS132', SS_N: 'S0662', FDR_BP: 'No', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0, Queue_RD: '11/24/2026', BUFF_DIST: 150 }, { sub: 'S0662' });
var h321nat = record('ComEd', 'comed', { id: 'H321', sub: 'S0662', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 0, loadKw: 2810, storageKw: 0, queuedKw: 34.18 });
assert.equal(h321nat.comed.EV_HC_kW, 2810, 'the load side reaches the card under the name ComEd gives it'); assert.equal(h321nat.comed.PV_HC_kW, 0); assert.equal(h321nat.comed.BESS_HC, 0);
assert.equal(h321nat.circ.sellable, 2810, 'ComEd through the utility lookup: the listing is sized on the load side'); assert.equal(h321nat.circ.queue, 0); assert.equal(h321nat.circuit.sized, 'load');
[h321, h321nat].forEach(function (r) {
  var s = P.natSide(r), g = P.genSide(r);
  assert.ok(P.loadSized(r) && s.sized, 'the card\'s figure is the load side');
  assert.ok(s.genZero && !s.loadZero && !s.genQueued && !s.odd, 'and the generation side is the zero');
  assert.equal(P.softZero(r), '');
  assert.equal(P.sideStop(r), null, 'H321 is not a stop: it read "No generation capacity on H321" and sized no battery'); assert.equal(P.capStop(r), null);
  assert.equal(text(P.kwPillHtml(r, false, false)), '2,810 kW free', 'never "No capacity": the battery has ' + s.ev + ' kW to charge at');
  assert.equal(text(P.kwPillHtml(r, false, true)), '2,810 kW of net load capacity on H321', 'in the words ComEd\'s own map prints');
  assert.ok(/kwPill open/.test(P.kwPillHtml(r, false, true)), 'green: a site to work');
  assert.equal(g.zero, true); assert.equal(g.line, 'Net generation capacity 0 kW \u00b7 34 kW in queue', 'the line under the tiles: what the generation side has');
  assert.equal(g.open, 'no net generation capacity on H321 \u2014 ask ComEd about export');
  assert.equal(g.why, 'ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.');
  assert.equal(g.tip, 'no net generation capacity');
  assert.equal(text(P.natSideHtml(r)), 'Sized on net load capacity. ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321. The battery here is sized on the load side: what it can charge at. ' +
    'With none on the generation side, ask ComEd what discharging to the grid on H321 would take before a design relies on export. Its queue on this feeder is 34 kW of generation waiting to connect; that is not taken off the load side.');
  assert.ok(/class="note warnb"/.test(P.natSideHtml(r)), 'in amber: something to ask before a design relies on export');
  assert.ok(!P.bothSides(r), 'the circuit block does not call its figure the smaller of two sides');
  assert.equal(P.storageVerdict(r).key, 'nonexport'); assert.equal(P.storageVerdict(r).head, 'Non-export or limited-export battery behind the meter: up to 2,810 kW');
});
/* generation has room (ComEd's Z13783 at 7517 S Coles Ave in Chicago, read 2026-12-29: net generation 356.52 kW, net
   load 2,160 kW, both ways 356.52 kW, nothing in queue): the figure is the load side, and the storage verdict's first
   case says both sizes, the export-capable one and the non-export one */
var z13783 = comedRow('Z13783', { FDR: 'Z13783', Feeder: 'Z13783', FDR_N: 'F5715', FDR_Q: 0, Feeder_Q: 0, SS: 'TSS137', SS_N: 'S0667', PV_HC_kW: 356.52, EV_HC_kW: 2160, BESS_HC: 356.52 });
assert.equal(text(P.kwPillHtml(z13783, false, true)), '2,160 kW of net load capacity on Z13783', 'it was 357 kW, the smaller side');
assert.deepStrictEqual(P.storageVerdict(z13783), { key: 'export', tone: 'ok', head: 'Export-capable battery: up to 357 kW',
  line: 'The smaller of 2,160 kW of net load capacity and 357 kW of net generation capacity on Z13783. A battery that does not export, or limits its export, can be sized up to the 2,160 kW of net load capacity.' });
assert.ok(/class="dcnFit dcnFit-ok" data-fit="export"/.test(P.storageVerdictHtml(z13783)));
var e5310 = comedRow('E5310X', { BESS_HC: 380, PV_HC_kW: 380, EV_HC_kW: 1350 });
assert.equal(text(P.kwPillHtml(e5310, false, true)), '1,350 kW of net load capacity on E5310X', 'it was 380 kW, the smaller side');
assert.equal(P.capStop(e5310), null); assert.equal(P.genSide(e5310).zero, false); assert.equal(P.genSide(e5310).line, 'Net generation capacity 380 kW'); assert.equal(P.genSide(e5310).open, '');
assert.equal(text(P.natSideHtml(e5310)), "Sized on net load capacity. ComEd publishes 1,350 kW of net load capacity and 380 kW of net generation capacity on E5310X. The battery here is sized on the load side: what it can charge at. Discharging more than the 380 kW to the grid is ComEd's to answer.");
assert.ok(!/warnb/.test(P.natSideHtml(e5310)));
/* the generation side is the larger one: nothing more to say than the two figures. The export-capable size is what the
   queue leaves of the generation side (3,714 less 200), and load is still the smaller. */
var c046 = comedRow('C046X', { PV_HC_kW: 3713.63, EV_HC_kW: 190, BESS_HC: 190, Feeder_Q: 200 });
assert.equal(text(P.kwPillHtml(c046, false, false)), '190 kW free', 'ComEd\'s C046X: 190 kW of net load capacity, and the 200 kW in its queue is generation, not taken off it (it read "No capacity")');
assert.ok(!P.natSide(c046).genQueued && !P.natSide(c046).genZero); assert.equal(P.genSide(c046).zero, false); assert.equal(P.genSide(c046).line, 'Net generation capacity 3,714 kW \u00b7 200 kW in queue');
assert.equal(text(P.natSideHtml(c046)), 'Sized on net load capacity. ComEd publishes 190 kW of net load capacity and 3,714 kW of net generation capacity on C046X. The battery here is sized on the load side: what it can charge at. Its queue on this feeder is 200 kW of generation waiting to connect; that is not taken off the load side.');
assert.deepStrictEqual(P.storageVerdict(c046), { key: 'export', tone: 'ok', head: 'Export-capable battery: up to 190 kW', line: 'The smaller of 190 kW of net load capacity and 3,514 kW of net generation capacity left on C046X.' });
/* the queue takes the generation side: said, with the queue's figure; the load side stands as published */
var queued = comedRow('C1', { PV_HC_kW: 300, EV_HC_kW: 1350, BESS_HC: 300, Feeder_Q: 400 });
assert.ok(P.natSide(queued).genQueued && !P.natSide(queued).genZero);
assert.equal(text(P.kwPillHtml(queued, false, true)), '1,350 kW of net load capacity on C1'); assert.equal(P.capStop(queued), null);
assert.equal(P.genSide(queued).zero, true); assert.equal(P.genSide(queued).line, 'Net generation capacity 300 kW \u00b7 400 kW in queue');
assert.equal(P.genSide(queued).open, 'no net generation capacity left on C1 \u2014 ask ComEd about export'); assert.equal(P.genSide(queued).tip, 'no net generation capacity left');
assert.equal(P.genSide(queued).why, 'ComEd publishes 1,350 kW of net load capacity and 300 kW of net generation capacity on C1, with 400 kW of generation already in its queue. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.');
assert.equal(text(P.natSideHtml(queued)), 'Sized on net load capacity. ComEd publishes 1,350 kW of net load capacity and 300 kW of net generation capacity on C1, and the 400 kW of generation already in its queue takes that side. The battery here is sized on the load side: what it can charge at. Ask ComEd what discharging to the grid on C1 would take before a design relies on export.');
assert.deepStrictEqual(P.storageVerdict(queued), { key: 'nonexport', tone: 'amber', head: 'Non-export or limited-export battery behind the meter: up to 1,350 kW',
  line: '1,350 kW of net load capacity and no net generation capacity left (300 kW published, taken by the queue or a restriction) on C1. Export needs a ComEd study.' });
/* no generation figure published at all: said as not published, never as a zero */
var nogen = comedRow('N1', { EV_HC_kW: 900, BESS_HC: 900 });
assert.equal(P.genSide(nogen).line, 'Net generation capacity not published'); assert.equal(P.genSide(nogen).zero, false); assert.equal(P.genSide(nogen).open, '');
assert.equal(text(P.natSideHtml(nogen)), 'Sized on net load capacity. ComEd publishes 900 kW of net load capacity on N1 and no generation figure, so nothing here says what a battery can discharge to the grid.');
assert.deepStrictEqual(P.storageVerdict(nogen), { key: 'load', tone: 'amber', head: 'Battery up to 900 kW of net load capacity', line: 'ComEd publishes no generation figure on N1: what a battery may export is ComEd\u2019s answer.' });
/* NO LOAD CAPACITY (ComEd's W109: generation 232 kW, load 0). Under review, never "Not for a battery": what was read,
   what the other side still has, and ComEd's own map to check it on */
var w109 = comedRow('W109', { PV_HC_kW: 232.2, EV_HC_kW: 0, BESS_HC: 232.2 });
assert.ok(!P.natSide(w109).odd, 'the both-ways figure is not the battery\'s, so it cannot disagree with it'); assert.ok(P.natSide(w109).loadZero);
var ws = P.capStop(w109);
assert.deepStrictEqual(ws, P.sideStop(w109));
assert.equal(ws.side, 'load'); assert.equal(ws.kw, 232.2); assert.equal(ws.label, 'No load capacity');
assert.equal(ws.sub, 'Net load capacity 0 kW \u00b7 net generation capacity 232 kW'); assert.equal(ws.head, 'Under review \u2014 ComEd publishes 0 kW of net load capacity on W109');
assert.equal(ws.next, 'Check W109 on ComEd\u2019s own map, then ask ComEd what charging there would take before ruling a battery out. Its 232 kW of net generation capacity still fits solar.');
assert.equal(ws.hold, 'ComEd publishes 0 kW of net load capacity on W109, so there is nothing to hold for a battery until ComEd confirms it.');
assert.equal(ws.why, 'ComEd publishes 232 kW of net generation capacity and 0 kW of net load capacity on W109. As published, a battery has nothing to charge from there; solar alone has the 232 kW. A published map is an estimate: verify with ComEd before ruling the site out.');
assert.equal(text(P.kwPillHtml(w109, false, true)), 'No load capacity on W109 \u00b7 232 kW net generation capacity'); assert.equal(text(P.kwPillHtml(w109, false, false)), 'No load \u00b7 232 kW generation');
assert.ok(/kwPill partial/.test(P.kwPillHtml(w109, false, true)), 'amber');
assert.equal(P.genSide(w109), null);
assert.equal(text(P.natSideHtml(w109)), 'No net load capacity, so no battery figure. ComEd publishes 232 kW of net generation capacity and 0 kW of net load capacity on W109. A battery is sized on the load side, and as published there is nothing here to charge from: verify with ComEd before a battery is ruled out. Solar alone still has the 232 kW.');
assert.deepStrictEqual(P.storageVerdict(w109), { key: 'verify', tone: 'amber', head: 'Needs ComEd pre-application and manual verification',
  line: 'ComEd publishes 0 kW of net load capacity on W109 and 232 kW of net generation capacity. Verify on ComEd\u2019s own map, then ask for a pre-application report: a published figure alone never rules a site out.' });
/* BOTH SIDES ZERO: the task's third case. Under review, amber, "0 kW published · verify"; never "No capacity left on
   D1", never red. */
var dead = comedRow('D1', { PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0 });
assert.equal(dead.cst.why, 'none'); assert.equal(P.sideStop(dead), null, 'no other side to name'); assert.equal(P.genSide(dead), null);
assert.equal(text(P.kwPillHtml(dead, false, true)), '0 kW published on D1 \u00b7 verify with ComEd'); assert.equal(text(P.kwPillHtml(dead, false, false)), '0 kW published \u00b7 verify');
assert.ok(/kwPill partial/.test(P.kwPillHtml(dead, false, true)) && !/blocked/.test(P.kwPillHtml(dead, false, true)), 'amber: it was the red of a closed circuit');
var ds = P.capStop(dead);
assert.equal(ds.review, true); assert.equal(ds.label, 'Verify with ComEd'); assert.equal(ds.head, 'Under review \u2014 ComEd publishes 0 kW of net load capacity on D1');
assert.equal(ds.next, 'Check D1 on ComEd\u2019s own map, then ask ComEd for a pre-application report before ruling this site out.');
assert.equal(ds.why, 'ComEd publishes 0 kW of net load capacity on D1. Nothing here was taken by a claim of ours. A published map is an estimate: verify with ComEd before ruling the site out.');
assert.equal(text(P.natSideHtml(dead)), 'No net load capacity, so no battery figure. ComEd publishes 0 kW of net generation capacity and 0 kW of net load capacity on D1. A battery is sized on the load side, and as published there is nothing here to charge from: verify with ComEd before a battery is ruled out.');
assert.deepStrictEqual(P.storageVerdict(dead), { key: 'verify', tone: 'amber', head: 'Needs ComEd pre-application and manual verification',
  line: 'ComEd publishes 0 kW of net load capacity on D1 and 0 kW of net generation capacity. Verify on ComEd\u2019s own map, then ask for a pre-application report: a published figure alone never rules a site out.' });
/* THE WHOLE LOAD SIDE IS HELD (the team's own claims took H321's 2,810 kW): nothing is left to sell, and the reason is
   the claims. That is our own ledger's fact, so the pin says "Claimed", not "Verify", and no storage verdict is drawn
   over a circuit a colleague's site holds; what the generation side has is still said, on its own line. */
var held = comedRow('H321', h321.comed, { sub: 'S0662' });
held.circ = { known: true, sellable: 0, nameplate: 2810, queue: 0, basis: 'load' }; stated(held);
assert.equal(held.cst.why, 'claims'); assert.ok(P.loadSized(held) && P.natSide(held).sized && P.natSide(held).genZero);
assert.equal(P.sideStop(held), null, 'a load side taken by our own claims is not a one-sided stop');
var hs = P.capStop(held);
assert.equal(hs.pin, 'Claimed'); assert.equal(hs.label, 'Claimed'); assert.equal(hs.head, 'Under review \u2014 our own claims hold all of H321');
assert.equal(hs.next, 'See who holds H321 on this card; a released claim frees its capacity.'); assert.equal(hs.hold, 'Our own claims already hold all of H321, so there is nothing more to hold.');
assert.equal(text(P.kwPillHtml(held, false, true)), 'Our own claims hold all of H321'); assert.equal(text(P.kwPillHtml(held, false, false)), 'Claimed \u00b7 0 kW left'); assert.ok(/kwPill partial/.test(P.kwPillHtml(held, false, true)));
assert.equal(P.genSide(held).line, 'Net generation capacity 0 kW \u00b7 34 kW in queue');
assert.equal(P.storageVerdictHtml(held), '', 'nothing to size on a circuit our own claims hold');
/* more promised than the circuit carries: our own ledger's fact too */
var over = comedRow('H321', h321.comed, { sub: 'S0662' });
over.circ = { known: true, sellable: -190, nameplate: 2810, queue: 0, basis: 'load', oversubscribed: true, overBy: 190 }; stated(over);
assert.equal(P.capStop(over).pin, 'Over'); assert.equal(P.capStop(over).head, 'Under review \u2014 more is promised on H321 than it carries');
assert.equal(P.capStop(over).next, 'Release a claim on H321 before anything more is filed there.'); assert.equal(text(P.kwPillHtml(over, false, false)), 'Oversubscribed');
assert.equal(P.storageVerdictHtml(over), '');
/* ComEd publishes no load side for a circuit (none did on 2026-12-29): the figure before the rule, and the words for it */
var noload = comedRow('B2', { PV_HC_kW: 400, BESS_HC: 400, Feeder_Q: 150 });
assert.ok(!P.loadSized(noload) && P.natSide(noload).own); assert.equal(text(P.kwPillHtml(noload, false, true)), '250 kW available on B2'); assert.equal(P.genSide(noload), null);
assert.equal(text(P.natSideHtml(noload)), 'ComEd publishes a battery figure of its own for B2.'); assert.equal(P.storageVerdict(noload), null, 'a blank load side is never read as a zero');
/* A ROW STILL HOLDING THE FIGURE FROM BEFORE THE RULE (the ledger has not been told it is the load side) reads as it did
   that day, and never half of each: the page sizes such a row again from its record before any card is drawn (resizeRow,
   in tcomedsides.js), so this is only what a card says if that did not happen. Even then it is under review, not a no. */
var before = stated({ id: 'site:old', feederId: 'H321', addressResolved: true, comed: h321.comed, circ: { known: true, sellable: 0, nameplate: 0, queue: 34.18 } });
assert.ok(!P.loadSized(before)); assert.equal(P.sideStop(before).side, 'gen'); assert.equal(P.genSide(before), null);
assert.equal(text(P.kwPillHtml(before, false, true)), 'No generation capacity on H321 \u00b7 2,810 kW net load capacity');
assert.equal(P.sideStop(before).head, 'Under review \u2014 no generation capacity on H321 for a battery that exports');
assert.equal(P.sideStop(before).next, 'Ask ComEd what exporting on H321 would take. Its 2,810 kW of net load capacity still fits a load, or a battery that only charges.');
assert.equal(P.storageVerdict(before), null);
/* a row read before the sides were kept has none: nothing is invented, and its zero is a published figure to verify */
var bare = stated({ id: 'c6', feederId: 'H321', addressResolved: true, circ: { known: true, sellable: 0, nameplate: 0, queue: 0 } });
assert.equal(P.natSide(bare), null); assert.equal(P.natSideHtml(bare), ''); assert.equal(text(P.kwPillHtml(bare, false, false)), '0 kW published \u00b7 verify'); assert.ok(!P.bothSides(bare)); assert.equal(P.genSide(bare), null);
assert.equal(P.capStop(bare).why, 'ComEd publishes 0 kW on H321. Nothing here was taken by a claim of ours. A published map is an estimate: verify with ComEd before ruling the site out.'); assert.equal(P.storageVerdict(bare), null);
/* a held site keeps its own words */
assert.equal(text(P.kwPillHtml(h321, true, false)), 'You hold this');

/* THE SAME RULE ON EVERY UTILITY THAT PUBLISHES A LOAD SIDE (2026-12-29, "Extend to others first"). The same figures as
   H321, on Pepco's wire: 2,810 kW free, sized on the load side, and what the generation side has said beside it. It
   read "No generation · 2,810 kW load" and sized no battery. "net" is never its word. */
var pepco0 = record('Pepco', 'pepco', { id: '9', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 0, loadKw: 2810, storageKw: 0, queuedKw: 34.18 });
assert.equal(pepco0.circ.sellable, 2810, 'sized on the load side'); assert.ok(P.loadSized(pepco0)); assert.equal(pepco0.circuit.sized, 'load', 'and the answer says it is');
assert.equal(P.capStop(pepco0), null);
assert.equal(text(P.kwPillHtml(pepco0, false, false)), '2,810 kW free'); assert.equal(text(P.kwPillHtml(pepco0, false, true)), '2,810 kW of load capacity on 9');
assert.ok(/kwPill open/.test(P.kwPillHtml(pepco0, false, true)));
assert.deepStrictEqual(P.genSide(pepco0), { zero: true, line: 'Generation capacity 0 kW \u00b7 34 kW in queue', open: 'no generation capacity on 9 \u2014 ask Pepco about export',
  why: 'Pepco publishes 2,810 kW of load capacity and 0 kW of generation capacity on 9. The battery is sized on the load side; ask Pepco what discharging to the grid there would take.', tip: 'no generation capacity' });
assert.equal(text(P.natSideHtml(pepco0)), 'Sized on load capacity. Pepco publishes 2,810 kW of load capacity and 0 kW of generation capacity on 9. The battery here is sized on the load side: what it can charge at. ' +
  'With none on the generation side, ask Pepco what discharging to the grid on 9 would take before a design relies on export. Its queue on this feeder is 34 kW of generation waiting to connect; that is not taken off the load side.');
assert.deepStrictEqual(P.storageVerdict(pepco0), { key: 'nonexport', tone: 'amber', head: 'Non-export or limited-export battery behind the meter: up to 2,810 kW', line: '2,810 kW of load capacity and 0 kW of generation capacity on 9. Export needs a Pepco study.' });
assert.ok(!P.bothSides(pepco0), 'its circuit block does not call its figure the smaller of two sides'); assert.ok(!/\bnet\b/i.test(said(pepco0)));
/* the queue takes the generation side: the load side stands */
var pq = record('Delmarva Power', 'delmarva', { id: 'DE7', publishedKw: 300, netKw: 0, basis: 'storage', genKw: 300, loadKw: 1350, storageKw: 300, queuedKw: 400 });
assert.ok(P.natSide(pq).genQueued && !P.natSide(pq).genZero);
assert.equal(text(P.kwPillHtml(pq, false, true)), '1,350 kW of load capacity on DE7'); assert.equal(P.capStop(pq), null);
assert.equal(P.genSide(pq).line, 'Generation capacity 300 kW \u00b7 400 kW in queue'); assert.equal(P.genSide(pq).open, 'no generation capacity left on DE7 \u2014 ask Delmarva Power about export');
assert.equal(text(P.natSideHtml(pq)), 'Sized on load capacity. Delmarva Power publishes 1,350 kW of load capacity and 300 kW of generation capacity on DE7, and the 400 kW of generation already in its queue takes that side. The battery here is sized on the load side: what it can charge at. Ask Delmarva Power what discharging to the grid on DE7 would take before a design relies on export.');
assert.deepStrictEqual(P.storageVerdict(pq), { key: 'nonexport', tone: 'amber', head: 'Non-export or limited-export battery behind the meter: up to 1,350 kW',
  line: '1,350 kW of load capacity and no generation capacity left (300 kW published, taken by the queue or a restriction) on DE7. Export needs a Delmarva Power study.' });
/* a battery figure that is not the smaller side cannot disagree with a figure that is the load side (it read "The
   figures do not agree"): the load side is zero, and that is what the card says */
var oddRow = record('Pepco', 'pepco', { id: '77', publishedKw: 232, netKw: 232, basis: 'storage', genKw: 232, loadKw: 0, storageKw: 232 });
assert.ok(!P.natSide(oddRow).odd && P.natSide(oddRow).loadZero); assert.equal(oddRow.circ.sellable, 0);
assert.equal(P.capStop(oddRow).head, 'Under review \u2014 Pepco publishes 0 kW of load capacity on 77');
assert.equal(text(P.natSideHtml(oddRow)), 'No load capacity, so no battery figure. Pepco publishes 232 kW of generation capacity and 0 kW of load capacity on 77. A battery is sized on the load side, and as published there is nothing here to charge from: verify with Pepco before a battery is ruled out. Solar alone still has the 232 kW.');
/* a zero that is not confirmed for the address keeps its own words: verified first, not explained */
var unsure = record('Delmarva Power', 'delmarva', { id: 'DE9', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 500, loadKw: 0, storageKw: 0, addressResolved: false, distanceM: 140 });
assert.equal(P.softZero(unsure), 'Delmarva Power publishes 0 kW on DE9, which is not confirmed for this address: verify it');
assert.equal(text(P.kwPillHtml(unsure, false, false)), '0 kW published \u00b7 Verify', 'a zero the utility did not resolve at the address is verified first, not explained');
/* ... and a load side that IS there is the figure, resolved or not, with the Verify mark */
var unsureLoad = record('Delmarva Power', 'delmarva', { id: 'DE9', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 0, loadKw: 500, storageKw: 0, addressResolved: false, distanceM: 140 });
assert.equal(P.softZero(unsureLoad), ''); assert.equal(text(P.kwPillHtml(unsureLoad, false, false)), '500 kW free \u00b7 Verify');

/* A UTILITY NOT ON THE LIST (nobody has read what its load side is: a made-up one stands in) keeps the smaller of its
   two sides as its battery figure, as every utility did. Its one-sided zero is still under review, never a no. */
var other0 = record('Stand-in Light', 'stand-in', { id: 'Z1', publishedKw: 0, netKw: 0, basis: 'storage', genKw: 0, loadKw: 2810, storageKw: 0, queuedKw: 34.18 });
assert.equal(other0.circ.sellable, 0, 'not sized on the load side'); assert.ok(!P.loadSized(other0)); assert.ok(!other0.circuit.sized, 'and the answer does not say it is');
var ps = P.capStop(other0);
assert.equal(ps.side, 'gen'); assert.equal(ps.kw, 2810); assert.equal(ps.label, 'No generation capacity');
assert.equal(text(P.kwPillHtml(other0, false, false)), 'No generation \u00b7 2,810 kW load'); assert.equal(text(P.kwPillHtml(other0, false, true)), 'No generation capacity on Z1 \u00b7 2,810 kW load capacity');
assert.ok(/kwPill partial/.test(P.kwPillHtml(other0, false, true)) && !/blocked/.test(P.kwPillHtml(other0, false, true)), 'amber, not red');
assert.equal(ps.sub, 'Load capacity 2,810 kW \u00b7 generation capacity 0 kW'); assert.equal(ps.head, 'Under review \u2014 no generation capacity on Z1 for a battery that exports');
assert.equal(ps.next, 'Ask Stand-in Light what exporting on Z1 would take. Its 2,810 kW of load capacity still fits a load, or a battery that only charges.');
assert.equal(ps.hold, 'There is no generation capacity on Z1, so there is nothing to hold for a battery that exports.');
assert.equal(ps.why, 'Stand-in Light publishes 0 kW of generation capacity and 2,810 kW of load capacity on Z1. A battery that exports has nothing to work with there; a load, or a battery that only charges, has the 2,810 kW.');
assert.equal(ps.tip, 'no generation capacity on Z1 \u00b7 2,810 kW of load capacity');
assert.equal(text(P.natSideHtml(other0)), 'No generation capacity, so no battery figure. Stand-in Light publishes 0 kW for generation and 2,810 kW for new load on Z1. A battery both charges and exports, so the smaller side sets its figure. A load alone still has the 2,810 kW.');
assert.ok(P.bothSides(other0), 'its circuit block calls its figure the battery\'s, both ways'); assert.equal(P.genSide(other0), null); assert.equal(P.storageVerdict(other0), null);
var otherOdd = record('Stand-in Light', 'stand-in', { id: '77', publishedKw: 232, netKw: 232, basis: 'storage', genKw: 232, loadKw: 0, storageKw: 232 });
assert.ok(P.natSide(otherOdd).odd && !P.natSide(otherOdd).loadZero, 'there a battery figure that is NOT the smaller side is said to disagree, never explained away');
assert.match(text(P.natSideHtml(otherOdd)), /^The figures do not agree\. Stand-in Light publishes 232 kW as the battery figure for 77, beside 232 kW for generation and 0 kW for new load\. A battery both charges and exports, so the smaller side would make it 0 kW\. Verify with Stand-in Light before sizing anything here\.$/);
/* Settings > Circuit product on Large load or Solar: the page is reading ONE side on purpose, so ComEd's own rows carry no
   battery sentence. A national row's figure is the national door's, whatever the setting. */
global.SET = { use: 'ev' };
assert.equal(P.natSide(h321), null); assert.equal(P.sideStop(h321), null); assert.equal(P.natSideHtml(h321), ''); assert.equal(P.genSide(h321), null); assert.equal(P.storageVerdictHtml(h321), '');
assert.ok(P.natSide(h321nat).genZero, 'the national door answers for a battery whatever the map is shading');
global.SET = { use: 'bess' }; assert.ok(P.natSide(h321).genZero);
delete global.SET; assert.ok(P.natSide(h321).genZero, 'battery is the default');

/* NEVER A NO-GO FROM HOSTING CAPACITY ALONE: the sweep. Every row above, in every way a circuit comes to nothing, says
   none of the words the F575 card read; every stop is "Under review"; no pill is the red of a closed circuit. */
var ROWS = { gen: gen, two: two, zero: zero, own: own, dom: dom, peco: peco, bge: bge, low: low, pz: pz, f575: f575, f575nat: f575nat, h321: h321, h321nat: h321nat, z13783: z13783, e5310: e5310, c046: c046,
  queued: queued, nogen: nogen, w109: w109, dead: dead, held: held, over: over, noload: noload, before: before, bare: bare, pepco0: pepco0, pq: pq, oddRow: oddRow, unsure: unsure, unsureLoad: unsureLoad, other0: other0, otherOdd: otherOdd };
Object.keys(ROWS).forEach(function (k) {
  var r = ROWS[k], all = said(r), stop = P.capStop(r), v = P.storageVerdict(r);
  assert.ok(!NEVER.test(all), k + ': none of "No capacity", "Not this one", "Not for a battery", "the circuit is full": ' + (NEVER.exec(all) || [''])[0]);
  assert.ok(!/kwPill blocked/.test(all), k + ': never the red pill');
  if (r.circ.known && !(r.circ.sellable > 0)) { assert.ok(stop, k + ': a circuit with nothing left is a review state'); assert.ok(REVIEW.test(stop.head), k + ': ' + stop.head); assert.ok(stop.next && stop.hold && stop.why && stop.tip, k + ': every surface has its words'); }
  else assert.equal(stop, null, k + ': a circuit with room is no stop');
  if (v) { assert.ok(v.tone === 'ok' || v.tone === 'amber', k + ': a storage verdict is green or amber, never red'); assert.ok(/^(export|nonexport|load|verify)$/.test(v.key)); }
});
/* the card, the verdict, the meter and the search line all ask the ONE pair of rules: a stop, else the generation side */
assert.ok(/var stop = softZero\(r\) \? null : capStop\(r\);/.test(page), 'the card');
assert.ok(/var gen = stop \|\| softZero\(r\) \? null : genSide\(r\);/.test(page), 'and its generation line');
assert.ok(/var sub = far \? far\.line\s+: stop \? stop\.sub/.test(page) && /stop \? stop\.label/.test(page), 'its sub-line and its badge');
/* and the two sides are said under the tiles whether or not a battery was sized: they are why none is */
assert.ok(/\(r\.sz\.kw == null && !stop \? '' : '<div class="kwsub">' \+ sub \+ '<\/div>'\)/.test(page), 'the sub-line shows on a one-sided circuit with no battery sized');
assert.ok(/\(gen \? '<div class="kwsub' \+ \(gen\.zero \? ' gz' : ''\) \+ '">' \+ esc\(gen\.line\) \+ '<\/div>' : ''\)/.test(page), 'the generation side has its own line under the tiles, amber where it has nothing');
assert.ok(/\.kwsub\.gz\{[^}]*color:/.test(page), 'and the amber has a style');
assert.ok(/if \(d\.stop\) return d\.stop\.next;/.test(page) && /d\.stop \? esc\(d\.stop\.head\)/.test(page), 'the verdict and its next step');
assert.ok(/meterHtml\(r\.circ, false, stop\)/.test(page) && /meterHtml\(st, true, softZero\(r\) \? null : capStop\(r\)\)/.test(page), 'the meter on the card and in the panel');
assert.ok(/var stop = capStop\(asRow\), onLoad = loadSized\(asRow\);/.test(page) && /var gen = stop \|\| !\(st\.sellable > 0\) \? null : genSide\(asRow\);/.test(page) &&
  /why: \(reached \? reached\.why \+ \" \" : \"\"\) \+ \(stop \? stop\.why : gen \? gen\.why : cs\.note\)/.test(page), 'the searched address: a circuit that stops short of it, then the stop, else the generation side of an open circuit, else the ledger\'s reason');
/* the storage verdict is drawn on the verdict, straight under its head, and the review states have the amber of a thing to check */
assert.ok(/storageVerdictHtml\(r\)/.test(cut('decisionHtml')), 'the verdict draws the storage verdict');
assert.ok(/\.dcnFit-amber\{[^}]*\}/.test(page) && /\.dcnFit\{[^}]*\}/.test(page), 'and it has a style');
assert.ok(/verifyMapLink\(r\)/.test(cut('decisionHtml')), 'with the utility\'s own map to verify the figure on');
/* THE VERDICT, run. "Not this one — no capacity left on this circuit" and "Nothing to do here — the circuit is full" were
   what F575 and H321 read; "Not for a battery that exports" from 2026-12-23 to 2026-12-29. Both are sites to work now,
   with one more thing to confirm, and NOTHING about hosting capacity is a blocker any more: a circuit with nothing on
   either side is under review, with its utility's map and a pre-application report as the next step. */
(function () {
  var names = ['batteryView', 'isComed', 'basisOf', 'loadSized', 'sideNames', 'bothName', 'natSide', 'sideStop', 'capStop', 'genSide', 'verifyList', 'softZero', 'decision', 'nextStep'];
  var D = build(names, ['natOf', 'utilityName', 'circuitName', 'wireName', 'esc', 'fmt', 'phaseOf', '_estimates', 'fitBest'])(natOf, utilityName, circuitName, wireName, esc, fmt, function () { return { confirmed: true }; }, {}, function () { return null; });
  [f575, f575nat, h321, h321nat, pepco0].forEach(function (r) {
    var d = D.decision(r), wire = circuitName(r), who = utilityName(r), net = who === 'ComEd' ? 'net ' : '';
    assert.deepStrictEqual(d.blockers, [], 'nothing blocks it'); assert.equal(d.stop, null, 'and it is not a stop');
    assert.equal(d.opens[0], 'no ' + net + 'generation capacity on ' + wire + ' \u2014 ask ' + who + ' about export', 'what the generation side has is the first thing to confirm');
    assert.equal(D.nextStep(r, d, null, null), 'Load your supplier pricing so this can size a real product.', 'the next step is the ordinary one for a site to work');
  });
  var dq = D.decision(queued);
  assert.equal(dq.stop, null); assert.equal(dq.opens[0], 'no net generation capacity left on C1 \u2014 ask ComEd about export');
  assert.ok(D.decision(e5310).opens.every(function (o) { return !/generation/.test(o); }), 'a generation side with room is nothing to confirm');
  var dw = D.decision(w109);
  assert.deepStrictEqual(dw.blockers, []); assert.equal(dw.stop.head, 'Under review \u2014 ComEd publishes 0 kW of net load capacity on W109');
  assert.equal(D.nextStep(w109, dw, null, null), 'Check W109 on ComEd\u2019s own map, then ask ComEd what charging there would take before ruling a battery out. Its 232 kW of net generation capacity still fits solar.');
  /* a utility off the list: its one-sided circuit is under review too */
  var dp = D.decision(other0);
  assert.deepStrictEqual(dp.blockers, []); assert.equal(dp.stop.head, 'Under review \u2014 no generation capacity on Z1 for a battery that exports');
  assert.equal(D.nextStep(other0, dp, null, null), 'Ask Stand-in Light what exporting on Z1 would take. Its 2,810 kW of load capacity still fits a load, or a battery that only charges.');
  /* nothing on either side: it read blockers ["no capacity left on this circuit"] and "Nothing to do here — the circuit is full" */
  var dd = D.decision(dead);
  assert.deepStrictEqual(dd.blockers, [], 'hosting capacity alone never blocks a site'); assert.equal(dd.stop.head, 'Under review \u2014 ComEd publishes 0 kW of net load capacity on D1');
  assert.equal(D.nextStep(dead, dd, null, null), 'Check D1 on ComEd\u2019s own map, then ask ComEd for a pre-application report before ruling this site out.');
  var dh = D.decision(held);
  assert.deepStrictEqual(dh.blockers, []); assert.equal(D.nextStep(held, dh, null, null), 'See who holds H321 on this card; a released claim frees its capacity.');
  var du = D.decision(unsure);
  assert.equal(du.stop, null); assert.deepStrictEqual(du.blockers, []); assert.ok(/verify it$/.test(du.opens[0]), 'a zero not confirmed for the address is something to verify, as before');
  /* every row: no blocker, and where there is a stop its next step is the stop's own */
  Object.keys(ROWS).forEach(function (k) {
    var d = D.decision(ROWS[k]);
    assert.deepStrictEqual(d.blockers, [], k + ': hosting capacity is never a blocker');
    if (d.stop) { assert.ok(REVIEW.test(d.stop.head), k); assert.equal(D.nextStep(ROWS[k], d, null, null), d.stop.next, k); }
  });
  assert.ok(!/blockers\.push/.test(cut('decision')), 'and the page has no way to make one from a circuit');
})();

/* no card names ComEd as the utility to confirm with on another utility's wire */
assert.ok(!/the serving feeder with ComEd, then claim/.test(page), 'the hold warning names the record\'s own utility');
assert.ok(/'the serving feeder with ' \+ esc\(utilityName\(r\)\) \+ ', then claim\.'/.test(page));
assert.ok(/\? esc\(capStop\(r\)\.hold\)\s*: esc\(utilityName\(r\)\) \+ ' publishes 0 kW on this circuit, so there is nothing to hold until that is verified\.'\)/.test(page), '"The full 0 kW is available." is gone: a circuit with nothing left says whose figure that is and that it is verified first');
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
