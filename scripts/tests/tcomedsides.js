/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * tcomedsides.js — ComEd publishes TWO sides, and the Site Finder says each
 * under ComEd's own name and SIZES THE BATTERY ON THE LOAD SIDE.
 *
 * 2026-12-23, Tommy, of 939 Bunker Hill Rd in Albany: "make sure in the site
 * finder that the information here is correct, we need to properly reflect
 * the net load capcity for bess". ComEd's map prints, for circuit H321:
 *     Estimated Net Generation Capacity   0 kW       (PV_HC_kW)
 *     Estimated Net Load Capacity     2,810 kW       (EV_HC_kW)
 * and colours the circuit by BESS_HC, which is the smaller of the two (0).
 * The Site Finder labelled BESS_HC "Estimated Net Load Capacity", so the card
 * read 0 kW of net load capacity, "No capacity" and "the circuit is full" on
 * a circuit with 2,810 kW of it. That day each side got its own name and the
 * battery's figure stayed the smaller of the two.
 *
 * 2026-12-29, Tommy, asked whether a battery there should be sized on the net
 * load capacity or stay at the both-ways figure: "Use net load". So on
 * ComEd's wire the battery's figure is ComEd's Estimated Net Load Capacity as
 * its map prints it (H321: 2,810 kW), the queue (generation waiting to
 * connect) is not taken off it, and the card still says what the generation
 * side has: as a fact about the circuit, never as "No capacity".
 *
 * What this file holds, each piece failing when its fix is taken out:
 *   1. omega-comed-layers.js: the headings (net load is EV_HC_kW, never
 *      BESS_HC), the order ComEd's own popup prints them in, the reader of
 *      ComEd's December 2026 names (FDR_Q, Queue_RD), and the sizing rule.
 *   2. THE ONE RULE in its three places: the map's reader in the browser
 *      (omega-comed-layers.js sizeOf), the server's listing pass
 *      (circuit-attribution.js sizeOf) and ComEd answering through the
 *      utility lookup (listing-circuit.js applyTo). One record, one answer.
 *   3. clearsky-sitefinder.html: the record block, the three product rows,
 *      the meter, the pins, the chips, the lookup headline, the side note, a
 *      row sized before the rule, the packet.
 *   4. clearsky-cost-estimator.html: the packet's three capacity figures and
 *      which of them sizes the battery, old packets included.
 *   5. omega-capacity-ledger.js: WHY a circuit has nothing left, and which
 *      published figure a circuit's is (`basis`).
 *   6. portals/sitefinder-app: the phone's pill, pin and generation line.
 * The card's sentences themselves are in tsitefinderside.js; the whole flow
 * in Chromium is scripts/test-sitefinder-ui.js and test-sitefinder-app.js.
 *
 *   node scripts/tests/tcomedsides.js
 */
'use strict';
var fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
var ROOT = path.join(__dirname, '..', '..');
function read(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
/* firebase-admin is intercepted at load, as thostingsources.js and tgridatlashosting.js do: CI runs this with no
   npm install (tests.yml), and api/_lib/admin.js, which the score engine (api/site-score.js) loads, requires it at
   load. Nothing here reaches Firestore or Auth. */
(function () {
  var Module = require('module'), _load = Module._load;
  function noFirebase() { throw new Error('firebase-admin is a stand-in in this test'); }
  var FAKE_ADMIN = { apps: [], initializeApp: function () { FAKE_ADMIN.apps.push({}); }, credential: { cert: function (k) { return k; } }, firestore: noFirebase, auth: noFirebase };
  Module._load = function (request) { return request === 'firebase-admin' ? FAKE_ADMIN : _load.apply(this, arguments); };
  try { require(path.join(ROOT, 'api/_lib/admin.js')); } finally { Module._load = _load; }
}());
var page = read('clearsky-sitefinder.html'), layers = read('omega-comed-layers.js'), estimator = read('clearsky-cost-estimator.html'),
  phone = read('portals/sitefinder-app/index.html'), ledgerSrc = read('omega-capacity-ledger.js'),
  CS = require(path.join(ROOT, 'api/_lib/comed-service')), CA = require(path.join(ROOT, 'api/_lib/circuit-attribution')), LC = require(path.join(ROOT, 'api/_lib/listing-circuit'));
function cutFrom(src, name, where) {
  var i = src.indexOf('  function ' + name + '(');
  assert.ok(i >= 0, name + ' is in ' + where);
  var j = src.indexOf('\n  }\n', i);
  return src.slice(i, j + 4);
}
function lineFrom(src, name, where) { var i = src.indexOf('  function ' + name + '('); assert.ok(i >= 0, name + ' is in ' + where); return src.slice(i, src.indexOf('\n', i) + 1); }
function cut(name) { return cutFrom(page, name, 'the page'); }
function oneLine(name) { return lineFrom(page, name, 'the page'); }
function text(h) { return String(h).replace(/<[^>]+>/g, ' ').replace(/&mdash;/g, '—').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/’/g, "'").trim(); }
function fmt(n) { return n == null ? '—' : Math.round(n).toLocaleString('en-US'); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function g(k, v) { return '<div class="lab">' + k + '</div><div class="val">' + v + '</div>'; }
function natOf(r) { return r && r.circuit && r.circuit.national ? r.circuit : null; }
function utilityName(r) { var n = natOf(r); return n ? (n.utility || 'The utility') : 'ComEd'; }
function circuitName(r) { var n = natOf(r); return n && (n.id || n.name) ? (n.id || n.name) : (r.feederId || ''); }
function wireName(r) { var n = circuitName(r); return /^nearest /.test(n) ? 'the ' + n : n; }
function newLedger() { var b = { setTimeout: function () {}, console: console }; vm.runInNewContext(ledgerSrc, b); return b.OmegaLedger; }

/* H321 as ComEd's December 2026 service answered on 2026-12-23, and as the same-origin proxy hands it to the page
   (comed-service.js legacy(): the names ComEd used before, beside the ones it uses now) */
var H321 = { FDR: 'H321', FDR_N: 'F3863', FDR_Q: 34.18, SS: 'TSS132', FDR_BP: 'No', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0, SS_N: 'S0662', Queue_RD: '11/24/2026', BUFF_DIST: 150 };
/* the one ComEd circuit whose both-ways figure is not the smaller side: generation 232.2 kW, no load capacity */
var W109 = { FDR: 'W109', SS_N: 'S0100', FDR_Q: 0, PV_HC_kW: 232.2, EV_HC_kW: 0, BESS_HC: 232.2 };
function proxied(a) { return CS.legacy({ features: [{ attributes: JSON.parse(JSON.stringify(a)) }] }).features[0].attributes; }

/* ── 1. omega-comed-layers.js ─────────────────────────────────────────── */
var box = { window: {} }; vm.createContext(box); vm.runInContext(layers, box);
var LAY = box.window.OmegaComEdLayers;
assert.ok(LAY && LAY.COMED_LABELS, 'the layer module loads');
var LB = LAY.COMED_LABELS;
/* ComEd's own popup, word for word: "Estimated Net Generation Capacity: {PV_HC_KW}", "Estimated Net Load Capacity: {EV_HC_KW}" */
assert.equal(LB.PV_HC_KW, 'Estimated Net Generation Capacity');
assert.equal(LB.EV_HC_KW, 'Estimated Net Load Capacity', 'net load capacity is ComEd\'s LOAD figure');
assert.notEqual(LB.BESS_HC, 'Estimated Net Load Capacity', 'and never its both-ways figure, which is the smaller of the two sides');
assert.equal(LB.BESS_HC, 'Estimated Hosting Capacity, both ways (map colour)', 'the figure ComEd colours its map by is no longer called the battery\'s');
Object.keys(LB).forEach(function (k) { if (k !== 'EV_HC_KW') assert.ok(!/net load/i.test(LB[k]), k + ' is not called net load'); });
Object.keys(LB).forEach(function (k) { assert.ok(!/battery$/i.test(LB[k]), k + ' is not called the battery figure: the battery is sized on the load side'); });
assert.equal(LB.FDR_Q, 'Feeder DER in Queue'); assert.equal(LB.FEEDER_Q, LB.FDR_Q, 'the renamed field and the old one read the same');
assert.equal(LB.FDR, LB.FEEDER); assert.equal(LB.FDR_N, LB.FEEDER_N); assert.equal(LB.QUEUE_RD, 'Queue Report Refresh Date');
assert.equal(LB.SS, 'Substation'); assert.equal(LB.SS_N, 'Substation Alias');
/* the order the map prints them in: the feeder, its two sides, then the both-ways figure and the rest */
var ORD = Array.prototype.slice.call(LAY.COMED_ORDER);
assert.ok(ORD.indexOf('PV_HC_KW') < ORD.indexOf('EV_HC_KW') && ORD.indexOf('EV_HC_KW') < ORD.indexOf('BESS_HC') && ORD.indexOf('BESS_HC') < ORD.indexOf('FDR_Q'));
assert.ok(ORD.indexOf('FDR') === 0 && ORD.indexOf('FDR_N') < ORD.indexOf('PV_HC_KW'));
ORD.forEach(function (k) { assert.ok(LB[k], 'every heading in the order has its words: ' + k); });

/* the page's own reader of a ComEd record */
var interpret = new Function(cutFrom(layers, 'interpret', 'omega-comed-layers.js') + '\nreturn interpret;')();
var raw = interpret(JSON.parse(JSON.stringify(H321)));   /* ComEd's names alone, as the Cloudflare hop gives them */
assert.equal(raw.feeder, 'H321'); assert.equal(raw.sub, 'S0662');
assert.equal(raw.pv, 0); assert.equal(raw.ev, 2810, 'the load side is read'); assert.equal(raw.bess, 0);
assert.equal(raw.queue, 34.18, 'FDR_Q is the queue (it read as no queue after ComEd renamed Feeder_Q)');
assert.equal(raw.refreshed, '11/24/2026', 'Queue_RD is the queue report\'s date');
assert.equal(raw.buff, 150);
var both = interpret(proxied(H321));
assert.equal(both.queue, 34.18); assert.equal(both.feeder, 'H321'); assert.equal(both.a.Feeder_Q, 34.18, 'the whole record rides on the row');

/* THE BATTERY IS SIZED ON THE LOAD SIDE ("Use net load"). The column a battery reads is ComEd's net load capacity,
   and nothing is taken off it: the queue is kept beside it (derQueue), for the generation side. */
function plain(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
assert.deepEqual(plain(LAY.FIELD), { bess: 'EV_HC_kW', ev: 'EV_HC_kW', pv: 'PV_HC_kW' }, 'Battery and Large load read the same column');
var cap = LAY.capacityOf(both);
assert.equal(cap.nameplate, 2810, 'H321: a battery is sized on its 2,810 kW of net load capacity (it was 0)'); assert.equal(cap.queue, 0, 'the queue is not taken off the load side');
assert.equal(cap.derQueue, 34.18, 'and is still known'); assert.equal(cap.sized, 'load'); assert.equal(cap.feederId, 'H321'); assert.equal(cap.sub, 'S0662');
assert.deepEqual(plain(LAY.sizeOf({ ev: 2810, pv: 0, bess: 0, queue: 34.18 })), { nameplate: 2810, queue: 0, derQueue: 34.18, sized: 'load' });
assert.deepEqual(plain(LAY.sizeOf({ ev: 0, pv: 232.2, bess: 232.2, queue: 0 })), { nameplate: 0, queue: 0, derQueue: 0, sized: 'load' }, 'W109: no load capacity is no battery, whatever the both-ways figure says');
assert.deepEqual(plain(LAY.sizeOf({ ev: null, pv: 600, bess: 600, queue: 100 })), { nameplate: 600, queue: 100, derQueue: 100, sized: 'storage' }, 'no load side published: the both-ways figure less the queue, as before');
assert.deepEqual(plain(LAY.sizeOf({ ev: '', pv: 600, bess: 600, queue: 100 })).sized, 'storage', 'a blank is not a zero');
assert.equal(LAY.sizeOf({ ev: null, pv: null, bess: null, queue: 5 }), null, 'nothing published is no figure');
assert.equal(LAY.sizeOf(null), null);
/* Settings, Circuit product: Solar is the generation side less the queue; Large load is the load side */
assert.deepEqual(plain(LAY.sizeOf({ ev: 2810, pv: 900, bess: 900, queue: 250 }, 'pv')), { nameplate: 900, queue: 250, derQueue: 250, sized: 'gen' });
assert.deepEqual(plain(LAY.sizeOf({ ev: 2810, pv: 900, bess: 900, queue: 250 }, 'ev')), { nameplate: 2810, queue: 0, derQueue: 250, sized: 'load' });
assert.equal(LAY.sizeOf({ ev: null, pv: 900, bess: 900, queue: 0 }, 'ev'), null, 'Large load with no load side published has no figure');
/* any record in ComEd's shape, under its new names, its old ones or the Site Finder's one form */
assert.equal(LAY.sizeOfRecord(H321).nameplate, 2810); assert.equal(LAY.sizeOfRecord(H321).derQueue, 34.18, 'FDR_Q');
assert.equal(LAY.sizeOfRecord(proxied(H321)).derQueue, 34.18, 'Feeder_Q');
assert.deepEqual(plain(LAY.sizeOfRecord({ FEEDER: 'H321', SS_N: 'S0662', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0, Feeder_Q: 34 })), { nameplate: 2810, queue: 0, derQueue: 34, sized: 'load' });
assert.equal(LAY.sizeOfRecord({ FEEDER: 'B1', BESS_HC: 5 }).sized, 'storage'); assert.equal(LAY.sizeOfRecord(null), null);

/* ── 2. THE ONE RULE, IN ITS THREE PLACES ─────────────────────────────── */
/* The map's reader (the browser), the listing pass (the server) and ComEd answering through the utility lookup each
   set a row's figure. A record must come out of all three the same: its nameplate, what is taken off it, and whether
   the figure is the load side. */
function viaDoor(a) {
  var q = a.Feeder_Q == null ? null : a.Feeder_Q, stor = a.BESS_HC;
  var ans = { version: 't', point: { lat: 41.771977, lng: -90.227478 }, territory: { candidates: [{ display: 'ComEd', registryKey: 'comed' }], confident: true },
    utility: { key: 'comed', display: 'ComEd' }, coverage: 'read', mode: 'storage', source: { key: 'comed', label: 'ComEd', grain: 'feeder', addressResolved: true, distanceM: 5, refreshed: '2026-11-24' },
    circuits: [{ id: a.Feeder, ledgerId: a.Feeder, substation: a.SS_N || '', publishedKw: stor, queuedKw: q, queueNetted: false, basis: 'storage', genKw: a.PV_HC_kW, loadKw: a.EV_HC_kW, storageKw: stor, distanceM: 5 }], best: 0,
    body: { grain: 'feeder' }, verdict: { verdict: { key: 'unsized' }, circuit: { netKw: stor == null ? null : Math.max(0, stor - (q || 0)) } } };
  var laid = LC.applyTo({ id: 'crexi:1', lat: 41.77198, lon: -90.22748, state: 'IL' }, LC.reading(ans, '2026-12-29T10:00:00.000Z'));
  return laid.circuit && laid.circuit.status === 'attributed' ? { nameplate: laid.nameplate, queue: laid.queue, load: laid.circuit.sized === 'load' } : null;
}
var CASES = [{ n: 'H321', a: { Feeder: 'H321', SS_N: 'S0662', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0, Feeder_Q: 34 }, want: { nameplate: 2810, queue: 0, load: true } },
  { n: 'W109', a: { Feeder: 'W109', SS_N: 'S1', PV_HC_kW: 232, EV_HC_kW: 0, BESS_HC: 232, Feeder_Q: 0 }, want: { nameplate: 0, queue: 0, load: true } },
  { n: 'generation is the smaller side', a: { Feeder: 'R6514', SS_N: 'S2', PV_HC_kW: 420, EV_HC_kW: 4910, BESS_HC: 420, Feeder_Q: 0 }, want: { nameplate: 4910, queue: 0, load: true } },
  { n: 'load is the smaller side, with a queue', a: { Feeder: 'C2', SS_N: 'S3', PV_HC_kW: 2000, EV_HC_kW: 900, BESS_HC: 900, Feeder_Q: 100 }, want: { nameplate: 900, queue: 0, load: true } },
  { n: 'a queue larger than the generation side', a: { Feeder: 'Q1', SS_N: 'S4', PV_HC_kW: 500, EV_HC_kW: 1500, BESS_HC: 500, Feeder_Q: 600 }, want: { nameplate: 1500, queue: 0, load: true } },
  { n: 'nothing on either side', a: { Feeder: 'D1', SS_N: 'S5', PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0, Feeder_Q: 0 }, want: { nameplate: 0, queue: 0, load: true } },
  { n: 'no load side published', a: { Feeder: 'B2', SS_N: 'S6', PV_HC_kW: 400, EV_HC_kW: null, BESS_HC: 400, Feeder_Q: 150 }, want: { nameplate: 400, queue: 150, load: false } }
];
CASES.forEach(function (c) {
  var b = LAY.sizeOfRecord(c.a, 'bess'), s = CA.sizeOf(c.a), d = viaDoor(c.a);
  assert.deepEqual({ nameplate: b.nameplate, queue: b.queue, load: b.sized === 'load' }, c.want, c.n + ': the map\'s reader');
  assert.deepEqual({ nameplate: s.nameplate, queue: s.queue, load: s.sized === 'load' }, c.want, c.n + ': the listing pass');
  assert.deepEqual(d, c.want, c.n + ': ComEd through the utility lookup');
});
/* THE RULE REACHES EVERY UTILITY THAT PUBLISHES A LOAD SIDE (2026-12-29, Tommy: "Extend to others first"): the list
   is the registry's verified utilities that publish one, by name, so a utility joins it on purpose. The eight that
   publish generation only are never on it: there is no load side to size a battery on. */
var HSR = require(path.join(ROOT, 'api/_lib/hosting-sources'));
assert.deepEqual(plain(LC.LOAD_SIZED), ['comed', 'ameren-il', 'pseg', 'jcpl', 'ace', 'reco', 'pepco', 'delmarva', 'bge', 'peco', 'ohio-edison', 'cei', 'toledo-edison', 'aep-ohio', 'duke-ohio', 'aes-ohio',
  'im', 'dte', 'pge', 'sce', 'sdge', 'ladwp', 'eversource-ct', 'ui', 'eversource-ma']);
LC.LOAD_SIZED.forEach(function (k) { var e = HSR.byKey(k); assert.ok(e && e.status === 'verified' && e.publishes && e.publishes.load, k + ' is a verified utility that publishes a load side'); });
['potomac-edison', 'smeco', 'dominion', 'consumers', 'duke-carolinas', 'duke-progress', 'ngrid-ma', 'ri-energy'].forEach(function (k) {
  var e = HSR.byKey(k); assert.ok(e && LC.LOAD_SIZED.indexOf(k) < 0 && !LC.loadSized(k), k + ' publishes generation only: never sized on a load side it does not publish');
});
/* THE NATIONAL DOOR IS THE FOURTH PLACE (2026-12-29, Tommy, asked whether Omega Prime, Grid Check and the portfolio
   screen should judge a battery on net load as the Site Finder does: "Yes, use net load"). The same record through
   the registry's own reader and the REAL door: the room the door judges a battery on is the figure the Site Finder
   sizes the row on, it says which side that is the same way, and the Site Finder laying the door's real answer on a
   row reads what it always read. A circuit with room on the load side is never a stop because the generation side has
   none: it fits, with the generation side said as a condition. */
var HCD = require(path.join(ROOT, 'api/hosting-capacity.js'))._helpers, GVE = require(path.join(ROOT, 'api/_lib/grid-verdict')), CE = HSR.byKey('comed');
function doorOf(a, mode) {
  var rec = { FDR: a.Feeder, SS_N: a.SS_N, PV_HC_kW: a.PV_HC_kW, BESS_HC: a.BESS_HC, FDR_Q: a.Feeder_Q, Queue_RD: '11/24/2026' };
  if (a.EV_HC_kW != null) rec.EV_HC_kW = a.EV_HC_kW;
  var circuits = HSR.normalize(CE, CE, [{ layer: CE.layers[0], features: [{ attributes: rec, geometry: null }] }], { lat: 41.771977, lng: -90.227478, mode: mode || 'storage' });
  return HCD.compose({ unit: { kw: 250, kwh: 1000, name: 'Battery' } }, mode || 'storage', { candidates: [{ registryKey: 'comed', display: CE.display, eiaId: CE.eiaIds[0] }], states: ['IL'], confident: true, source: 't' },
    [{ entry: CE, r: { outcome: 'features', circuits: circuits, source: { key: 'comed', label: 'ComEd hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 5, refreshed: '2026-11-24' } } }], [], 41.771977, -90.227478);
}
CASES.forEach(function (c) {
  var ans = doorOf(c.a), vc = ans.verdict.circuit, vv = ans.verdict.verdict, room = c.want.nameplate - c.want.queue;
  assert.equal(vc.netKw, room, c.n + ': the room the national door judges a battery on is the Site Finder\'s figure');
  assert.equal(vc.sized === 'load', c.want.load, c.n + ': and it says which side that is');
  var laid = LC.applyTo({ id: 'crexi:1', lat: 41.77198, lon: -90.22748, state: 'IL' }, LC.reading(ans, '2026-12-29T10:00:00.000Z'));
  assert.deepEqual({ nameplate: laid.nameplate, queue: laid.queue, load: laid.circuit.sized === 'load' }, c.want, c.n + ': the Site Finder lays the door\'s real answer as it always did');
  if (c.want.load) {
    assert.equal(ans.battery.sizedOn, 'load'); assert.equal(ans.battery.kw, room, c.n + ': the door\'s battery block is the same figure');
    /* what is left to send back is the Site Finder's own reading of the generation side */
    assert.equal(ans.battery.exportKw, laid.circuit.gen ? laid.circuit.gen.leftKw : null, c.n + ': and what the generation side has left is the row\'s');
    assert.equal(vc.exportKw, ans.battery.exportKw);
    /* 250 kW asked: it fits wherever the load side carries it, and a generation side that cannot carry it is amber */
    assert.equal(vv.key, room >= 250 ? 'fits' : 'study', c.n + ': ' + vv.key + ' / ' + vc.say);
    assert.equal(vv.caution === true, room >= 250 && !(ans.battery.exportKw >= 250), c.n + ': a condition where the unit could not export at its full size');
    assert.ok(room < 250 || !/No capacity|circuit is full|No-Go|no-go/i.test(vc.say + ' ' + vv.say), c.n + ': never a stop from the generation side: ' + vc.say);
  } else {
    assert.equal(ans.battery, null, c.n + ': no load side, no battery block'); assert.equal(vc.sized, undefined); assert.equal(vv.caution, undefined);
  }
});
/* an export question at the same circuit is judged as it always was: the load-side rule is a battery's alone */
var ex = doorOf(CASES[0].a, 'export');
assert.equal(ex.verdict.circuit.sized, undefined); assert.equal(ex.verdict.circuit.netKw, 0); assert.equal(ex.verdict.verdict.key, 'study');
/* ONE reading of each side: the engine's (what the door judges and Prime, Grid Check and Site Plan show) and the
   Site Finder's (what a listing's row carries) give the same room and the same amount left to send back */
[{ load: { kw: 5860 }, gen: { kw: 3363, queuedKw: 2438, queue: 'subtract', capKw: 50, capNote: 'restricted to 50 kW of new DER' } },
  { load: { kw: 5030 }, gen: { kw: 3363, queuedKw: 2438, queue: 'subtract', capKw: 4000, capNote: 'restricted' } },
  { load: { kw: 3130 }, gen: { kw: 500, queuedKw: 800, queue: 'subtract' } },
  { load: { kw: 1270 }, gen: { kw: 4573, queuedKw: 54, queue: 'netted' } },
  { load: { kw: 409 }, gen: { kw: 125, queuedKw: 4022, queue: 'context' } },
  { load: { kw: 900, queuedKw: 300, queue: 'context', band: { minKw: 900, maxKw: 2700, text: '900 kW to 2,700 kW' } }, gen: { kw: 5400, queuedKw: 40, queue: 'context' } },
  { load: { kw: 2000, queuedKw: 600, queue: 'subtract' }, gen: { kw: 0 } },
  { load: { kw: 0, queuedKw: 150, queue: 'context' }, gen: { kw: 6297, queuedKw: 0, queue: 'context' } },
  { load: { kw: 3900 }, gen: null }
].forEach(function (sd, i) {
  var l = Object.assign({ band: null, queuedKw: null, queue: null }, sd.load), gs = sd.gen ? Object.assign({ band: null, queuedKw: null, queue: null, capKw: null, capNote: null }, sd.gen) : null;
  var a = { version: 't', point: { lat: 39.7, lng: -75.1 }, territory: { candidates: [{ display: 'Pepco', registryKey: 'pepco' }], confident: true }, utility: { key: 'pepco', display: 'Pepco' }, coverage: 'read', mode: 'storage',
    source: { key: 'pepco', label: 'Pepco', grain: 'line-section', addressResolved: true, distanceM: 5, refreshed: '2026-12-18' },
    circuits: [{ id: 'X' + i, ledgerId: 'pepco:X' + i, substation: '', publishedKw: 1, queuedKw: null, queueNetted: false, basis: 'storage', genKw: gs ? gs.kw : null, loadKw: l.kw, storageKw: 1, distanceM: 5, sides: { load: l, gen: gs, own: false } }], best: 0,
    body: { grain: '' }, verdict: { verdict: { key: 'unsized' }, circuit: { netKw: 1 } } };
  var row = LC.applyTo({ id: 'crexi:s' + i, lat: 39.7, lon: -75.1 }, LC.reading(a, '2026-12-29T10:00:00.000Z')), eL = GVE.loadSide(l), eG = GVE.genSide(gs);
  assert.equal(row.circuit.sized, 'load', 'side case ' + i);
  assert.equal(eL.roomKw, row.nameplate - row.queue, 'side case ' + i + ': the engine\'s room on the load side is the row\'s figure');
  assert.equal(eG ? eG.leftKw : null, row.circuit.gen ? row.circuit.gen.leftKw : null, 'side case ' + i + ': and what the generation side has left is the row\'s');
  assert.equal(!!(eG && eG.capBinds), !!(row.circuit.gen && row.circuit.gen.capBinds), 'side case ' + i + ': a restriction binds in both or in neither');
});

/* ── 3. the page ──────────────────────────────────────────────────────── */
var LEDGER = newLedger();
global.window = { OmegaIsoMarket: require(path.join(ROOT, 'omega-iso-market.js')) };
var probe = null;
var SIDES = cut('batteryView') + cut('isComed') + cut('sideNames') + cut('basisOf') + oneLine('loadSized') + cut('resizeRow') + cut('registerRow') + cut('bothSides') + cut('natSide') +
  cut('genQueueWords') + cut('loadQueueWords') + cut('capWords') + oneLine('bothName') + cut('bothWords') + cut('genCell') + cut('genQueueCell') + cut('loadQueueCell') +
  cut('sideStop') + cut('capStop') + oneLine('offComed') + cut('verifyMapLink') + '  var COMED_OWN_MAP = "https://experience.arcgis.com/experience/00681790435241dea4bc44922e57151c";\n' + cut('comedOwnUrl') + cut('comedNames') + cut('subLabel') + oneLine('subShort') + cut('feederLabel') +
  cut('genSide') + cut('natSideHtml');
var make = new Function('LAY', 'L', 'g', 'esc', 'fmt', 'natOf', 'utilityName', 'circuitName', 'wireName', 'MARKET_TAG', 'isSample', 'verifyList', 'utilityNote', 'OFF_HEAD',
  cut('comedRecordHtml') + cut('othersOf') + cut('othersHtml') + cut('productRowsHtml') + cut('meterHtml') + cut('distLabel') + cut('sameSides') + cut('siteTags') + cut('utilityChipHtml') + cut('tagChipsHtml') + SIDES + cut('viabilityAt') +
  '\nreturn { comedRecordHtml: comedRecordHtml, productRowsHtml: productRowsHtml, meterHtml: meterHtml, distLabel: distLabel, sameSides: sameSides, tagChipsHtml: tagChipsHtml, natSide: natSide, sideStop: sideStop, genSide: genSide,' +
  ' natSideHtml: natSideHtml, viabilityAt: viabilityAt, capStop: capStop, verifyMapLink: verifyMapLink, comedNames: comedNames, subLabel: subLabel, subShort: subShort, feederLabel: feederLabel, othersOf: othersOf, isComed: isComed, basisOf: basisOf, loadSized: loadSized, resizeRow: resizeRow, registerRow: registerRow, bothSides: bothSides, sideNames: sideNames };');
var P = make({ COMED_LABELS: LB, COMED_ORDER: ORD, capacityOf: LAY.capacityOf, sizeOfRecord: LAY.sizeOfRecord, inTerritory: function () { return true; }, probePoint: function (lat, lon, cb) { cb(null, probe); } },
  LEDGER, g, esc, fmt, natOf, utilityName, circuitName, wireName, { pjm: 'PJM' }, function () { return false; }, function () { return []; }, function () { return 'outside'; }, 'off');

/* the record block: ComEd's popup order; a field the proxy hands back under two names is one line */
function lines(h) { var out = [], re = /<div class="lab">(.*?)<\/div><div class="val">(.*?)<\/div>/g, m; while ((m = re.exec(h))) out.push(text(m[1]) + ': ' + text(m[2])); return out; }
var rec = P.comedRecordHtml(proxied(H321), 1, 'ComEd', false);
assert.deepEqual(lines(rec), ['Feeder: H321', 'Feeder Alias: F3863', 'Estimated Net Generation Capacity: 0', 'Estimated Net Load Capacity: 2810', 'Estimated Hosting Capacity, both ways (map colour): 0',
  'Feeder DER in Queue: 34.18', 'Battery Profile exists?: No', 'Substation: TSS132', 'Substation Alias: S0662', 'Queue Report Refresh Date: 11/24/2026', 'Buffer distance: 150'],
  'ComEd\'s record reads against ComEd\'s map line for line');
assert.match(text(rec), /Every field ComEd returned for the circuit covering this point, unmodified and in ComEd's own wording\. Its map prints the net generation and net load figures and colours the circuit by the smaller of the two; a battery here is sized on the net load figure\./);
/* the same circuit as the utility lookup lays it (an address west of the area the page reads from ComEd's map itself):
   the lookup's own fields are never called ComEd's unmodified record, and its distance is not ComEd's buffer */
var laid = P.comedRecordHtml({ FEEDER: 'H321', SS_N: 'S0662', BESS_HC: 0, PV_HC_kW: 0, EV_HC_kW: 2810, Feeder_Q: 34, BUFF_DIST: 0 }, 0, 'ComEd', true);
assert.deepEqual(lines(laid), ['Feeder: H321', 'Estimated Net Generation Capacity: 0', 'Estimated Net Load Capacity: 2810', 'Estimated Hosting Capacity, both ways (map colour): 0', 'Feeder DER in Queue: 34',
  'Substation Alias: S0662', 'Distance to the circuit (ft): 0']);
assert.ok(!/Every field ComEd returned|unmodified/.test(text(laid)));
assert.match(text(laid), /What ComEd publishes for the circuit at this point, under the same headings as every other utility here\. Quote the feeder above when you call\. ComEd's own map prints the net generation and net load figures and colours the circuit by the smaller of the two; a battery here is sized on the net load figure\./);
/* another utility: its substation is a substation, and nothing speaks of ComEd or of sizing on the load side */
var other = P.comedRecordHtml({ FEEDER: '14859', SS_N: 'Rockville', BESS_HC: 3130, PV_HC_kW: 10559, EV_HC_kW: 3130, BUFF_DIST: 16 }, 0, 'Pepco', true);
assert.ok(lines(other).indexOf('Substation: Rockville') >= 0); assert.ok(!/ComEd/.test(text(other))); assert.ok(!/sized on the net load/.test(text(other)));
/* 2027-01-01: with both sides published the smaller one is not the battery's figure (the battery is sized on the load side), and "net" is ComEd's word */
assert.ok(lines(other).indexOf('Estimated Hosting Capacity, both ways: 3130') >= 0, 'the smaller of its two sides, and "map colour" is a fact about ComEd\'s map');
assert.ok(lines(other).indexOf('Estimated Generation Capacity: 10559') >= 0 && lines(other).indexOf('Estimated Load Capacity: 3130') >= 0 && !/\bnet\b/i.test(text(other)), 'its two sides, in no word of ComEd\'s');
assert.ok(lines(P.comedRecordHtml({ FEEDER: '7', BESS_HC: 900, PV_HC_kW: 900 }, 0, 'Dominion', true)).indexOf('Estimated Hosting Capacity, battery: 900') >= 0, 'one side published: that is the battery\'s figure');
assert.match(text(P.comedRecordHtml({ FEEDER: '', BESS_HC: 0, PV_HC_kW: 0, EV_HC_kW: 600 }, 0, 'PSE&G', true)), /names no circuit here: quote the address when you call/);
assert.ok(!/map colour/.test(text(other)));
assert.ok(/comedRecordHtml\(r\.comed, r\.comedCovering, isComed\(r\) \? "ComEd" : utilityName\(r\), !!natOf\(r\), r\.comedOthers, r\.reach\)/.test(page), 'the block is told a ComEd row by the row itself, not by how the lookup spelled the name');
assert.equal(P.distLabel({ circuit: { national: true } }), 'Distance to the circuit'); assert.equal(P.distLabel({ circuit: { status: 'attributed' } }), 'Buffer distance'); assert.equal(P.distLabel({}), 'Buffer distance');

/* the three product rows. Sized on the load side, that row is the one in bold and says it sizes the battery, and
   the both-ways figure is no longer called the battery's */
function bold(h) { var m = /<div class="lab">([^<]*)<\/div><div class="val"><b>/.exec(h); return m ? text(m[1]) : ''; }
var rowsLoad = P.productRowsHtml(H321, { load: 'net load capacity', gen: 'net generation capacity' }, true);
assert.deepEqual(lines(rowsLoad), ['Net generation capacity · discharging: 0 kW', 'Net load capacity · charging · sizes the battery: 2,810 kW', 'Both ways · the smaller of the two: 0 kW']);
assert.equal(bold(rowsLoad), 'Net load capacity · charging · sizes the battery', 'the figure the battery is sized on is the one in bold');
assert.deepEqual(lines(P.productRowsHtml(W109, null, true)).slice(1), ['Net load capacity · charging · sizes the battery: 0 kW', 'Both ways: 232 kW'], 'W109: a both-ways figure that is not the smaller of the two sides is not called it');
/* every other utility, and ComEd with no load side published: the smaller side is the battery's, as before */
var rowsOld = P.productRowsHtml({ BESS_HC: 420, PV_HC_kW: 420, EV_HC_kW: 4910 });
assert.deepEqual(lines(rowsOld), ['Net generation capacity · discharging: 420 kW', 'Net load capacity · charging: 4,910 kW', 'Battery, both ways · the smaller: 420 kW'], 'ComEd\'s words are the default');
assert.equal(bold(rowsOld), 'Battery, both ways · the smaller');
assert.deepEqual(lines(P.productRowsHtml({ BESS_HC: 160 }, { load: 'load capacity', gen: 'generation capacity' })), ['Generation capacity · discharging: Not published', 'Load capacity · charging: Not published', 'Battery, both ways: 160 kW'],
  'a missing side is said, never a zero; a battery figure of the utility\'s own is not "the smaller"');
assert.deepEqual(lines(P.productRowsHtml({ BESS_HC: 160 }, null, true)).slice(2), ['Battery, both ways: 160 kW'], 'a card cannot be sized on a load side that is not published');
assert.equal(P.productRowsHtml({ FEEDER: 'X' }), '', 'no figure, no rows');

/* the meter. A circuit sized on its load side says so; a 0 kW figure draws no bar (it drew a full bar of "still for
   sale" green); a one-sided stop on another utility's circuit says the figure is the two-way one */
var mLoad = P.meterHtml({ known: true, nameplate: 2810, queue: 0, firm: 0, soft: 0, sellable: 2810, oversubscribed: false, basis: 'load' }, false, null);
assert.equal(text(mLoad), '2,810 kW load side 2,810 kW free'); assert.ok(!/class="seg q"/.test(mLoad), 'no queue is drawn against the load side');
var st0 = { known: true, nameplate: 0, queue: 0, firm: 0, soft: 0, sellable: 0, oversubscribed: false };
var m0 = P.meterHtml(st0, false, { side: 'gen', kw: 2810 });
assert.ok(!/class="seg/.test(m0), 'no bar on a 0 kW figure'); assert.equal(text(m0), '0 kW both ways 0 kW free · 2,810 kW load side');
assert.ok(/class="track" style="background:#e3e7ec"/.test(m0), 'and the empty track is grey, not the green of capacity still for sale');
var m0q = P.meterHtml({ known: true, nameplate: 0, queue: 34.18, firm: 0, soft: 0, sellable: 0, oversubscribed: false }, false, { side: 'gen', kw: 2810 });
assert.ok(!/class="seg/.test(m0q), 'a queue on a 0 kW figure is not a full bar of queue'); assert.ok(/background:#e3e7ec/.test(m0q));
assert.equal(text(P.meterHtml(st0, false, { side: 'load', kw: 3893 })), '0 kW both ways 0 kW free · 3,893 kW generation side');
assert.equal(text(P.meterHtml(Object.assign({}, st0, { basis: 'load' }), false, { side: 'load', kw: 232 })), '0 kW load side 0 kW free · 232 kW generation side', 'W109 on the load side');
assert.equal(text(P.meterHtml(st0, false, null)), '0 kW circuit 0 kW free'); assert.ok(!/class="seg/.test(P.meterHtml(st0, false, null)));
var m1 = P.meterHtml({ known: true, nameplate: 1000, queue: 250, firm: 0, soft: 0, sellable: 750, oversubscribed: false }, false, null);
assert.ok(/class="seg q" style="width:25%"/.test(m1), 'a circuit with a figure still draws its queue'); assert.equal(text(m1), '1,000 kW circuit 750 kW free');
assert.equal(text(P.meterHtml({ known: false }, false, null)), 'Circuit capacity unknown —');

/* WHICH ROWS ARE COMED'S, and so sized on the load side. A row the lookup answered says so by the lookup's own key;
   a row with no answer on it (a starred site) by its circuit's key: ComEd's feeder is bare, every other utility's
   sits behind that utility's name and a colon. */
assert.equal(P.isComed({ feederId: 'H321' }), true); assert.equal(P.isComed({ feederId: 'pepco:14859' }), false, 'a starred Pepco site is not ComEd\'s');
assert.equal(P.isComed({ feederId: 'H321', circuit: { national: true, utilityKey: 'comed', utility: 'ComEd' } }), true);
assert.equal(P.isComed({ feederId: 'pseg:1', circuit: { national: true, utilityKey: 'pseg', utility: 'PSE&G' } }), false);
assert.equal(P.isComed({ feederId: 'x', circuit: { national: true, utility: 'Commonwealth Edison' } }), true, 'an answer kept before the key was carried is told by its name');
assert.equal(P.isComed({ feederId: 'x', circuit: { national: true, utilityKey: 'pepco', utility: 'ComEd' } }), false, 'the key wins over a name');
assert.deepEqual(P.sideNames({ feederId: 'H321' }), { load: 'net load capacity', gen: 'net generation capacity' }, '"net" is ComEd\'s word');
assert.deepEqual(P.sideNames({ feederId: 'pepco:1' }), { load: 'load capacity', gen: 'generation capacity' });

/* A ROW SIZED BEFORE THE RULE IS SIZED AGAIN FROM ITS OWN RECORD: a starred site saved at 0 kW, a listing the worker
   has not read again. No card waits for a re-read. */
var star = { id: 's', feederId: 'H321', nameplate: 0, queue: 34.18, comed: proxied(H321) };
assert.equal(P.resizeRow(star), true); assert.equal(star.nameplate, 2810); assert.equal(star.queue, 0); assert.equal(star.sized, 'load'); assert.equal(P.basisOf(star), 'load');
assert.equal(P.resizeRow(star), false, 'once');
var pep = { id: 'p', feederId: 'pepco:14859', nameplate: 0, queue: 0, comed: { FEEDER: '14859', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0 } };
assert.equal(P.resizeRow(pep), false, 'another utility\'s row keeps the smaller side'); assert.equal(pep.nameplate, 0); assert.equal(P.basisOf(pep), '');
var blank = { id: 'b', feederId: 'B1', nameplate: 5, queue: 0, comed: { FEEDER: 'B1', BESS_HC: 5 } };
assert.equal(P.resizeRow(blank), false, 'no load side on the record: nothing to size on'); assert.equal(blank.nameplate, 5);
assert.equal(P.resizeRow({ id: 'n', feederId: 'H321', nameplate: 0 }), false, 'no record, no change');
assert.equal(P.basisOf({ circuit: { sized: 'load' } }), 'load', 'the server\'s word for a row it sized'); assert.equal(P.basisOf({ circuit: { sized: 'storage' } }), '');
/* the ledger keeps the first figure it is given for a circuit, except that a load-side figure replaces one nobody
   vouched for as that; and never the other way round */
LEDGER.setFeeder('H321', { nameplate: 0, queue: 34.18, sub: 'S0662' });
assert.equal(LEDGER.feederState('H321').sellable, 0); assert.equal(LEDGER.feederState('H321').basis, '');
P.registerRow(star, false);
assert.equal(LEDGER.feederState('H321').sellable, 2810, 'the 0 kW a browser kept from before the rule is replaced'); assert.equal(LEDGER.feederState('H321').basis, 'load'); assert.equal(LEDGER.feederState('H321').queue, 0);
P.registerRow({ feederId: 'H321', nameplate: 0, queue: 34.18 }, false);
assert.equal(LEDGER.feederState('H321').sellable, 2810, 'an unmarked figure never replaces the load side');
P.registerRow({ feederId: 'H321', nameplate: 2700, queue: 0, sized: 'load' }, true);
assert.equal(LEDGER.feederState('H321').nameplate, 2700, 'a fresh read of the utility does'); LEDGER.setFeeder('H321', { nameplate: 2810, queue: 0, sub: 'S0662', basis: 'load' });

/* THE CARD'S TWO SIDES. Sized on the load side, H321 is not stopped by its generation side: its figure stands, and
   the generation side is said beside it. */
function card(a, fid, extra) { var r = Object.assign({ id: 'c:' + fid, addr: '939 Bunker Hill Rd', feederId: fid, comed: a }, extra || {}); r.circ = LEDGER.feederState(fid, r.id); return r; }
var h = card(proxied(H321), 'H321');
assert.equal(P.loadSized(h), true); assert.equal(P.bothSides(h), false, 'the card\'s figure is not the smaller of two sides');
var ns = P.natSide(h);
assert.equal(ns.sized, true); assert.equal(ns.genZero, true); assert.equal(ns.odd, false); assert.equal(ns.ev, 2810); assert.equal(ns.pv, 0); assert.equal(ns.queue, 34.18);
assert.equal(P.sideStop(h), null, 'a circuit with 2,810 kW of load capacity is not a stop');
var gs = P.genSide(h);
assert.equal(gs.zero, true); assert.equal(gs.line, 'Net generation capacity 0 kW \u00b7 34 kW in queue');
assert.equal(gs.open, 'no net generation capacity on H321 \u2014 ask ComEd about export', 'one more thing to confirm, never a stop');
assert.equal(gs.why, 'ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.');
assert.equal(gs.tip, 'no net generation capacity');
assert.equal(text(P.natSideHtml(h)), 'Sized on net load capacity. ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321. The battery here is sized on the load side: what it can charge at. ' +
  'With none on the generation side, ask ComEd what discharging to the grid on H321 would take before a design relies on export. Its queue on this feeder is 34 kW of generation waiting to connect; that is not taken off the load side.');
assert.ok(/class="note warnb"/.test(P.natSideHtml(h)), 'in amber: a fact to act on');
/* generation has room: no warning, one line */
LEDGER.setFeeder('R6514', { nameplate: 4910, queue: 0, sub: 'S0682', basis: 'load' });
var r6 = card({ FEEDER: 'R6514', PV_HC_kW: 420, EV_HC_kW: 4910, BESS_HC: 420, Feeder_Q: 0 }, 'R6514');
assert.equal(P.sideStop(r6), null); assert.equal(P.genSide(r6).zero, false); assert.equal(P.genSide(r6).line, 'Net generation capacity 420 kW'); assert.equal(P.genSide(r6).open, '');
assert.equal(text(P.natSideHtml(r6)), 'Sized on net load capacity. ComEd publishes 4,910 kW of net load capacity and 420 kW of net generation capacity on R6514. The battery here is sized on the load side: what it can charge at. Discharging more than the 420 kW to the grid is ComEd\'s to answer.');
assert.ok(!/warnb/.test(P.natSideHtml(r6)));
/* the queue takes the generation side: said, with whom to ask; the load side is untouched */
LEDGER.setFeeder('Q1', { nameplate: 1500, queue: 0, sub: 'S4', basis: 'load' });
var q1 = card({ FEEDER: 'Q1', PV_HC_kW: 500, EV_HC_kW: 1500, BESS_HC: 500, Feeder_Q: 600 }, 'Q1');
assert.equal(P.sideStop(q1), null); assert.equal(P.genSide(q1).zero, true); assert.equal(P.genSide(q1).line, 'Net generation capacity 500 kW \u00b7 600 kW in queue');
assert.equal(P.genSide(q1).open, 'no net generation capacity left on Q1 \u2014 ask ComEd about export');
assert.match(text(P.natSideHtml(q1)), /^Sized on net load capacity\. ComEd publishes 1,500 kW of net load capacity and 500 kW of net generation capacity on Q1, and the 600 kW of generation already in its queue takes that side\./);
/* W109: nothing to charge from is a stop, and names what generation still has */
LEDGER.setFeeder('W109', { nameplate: 0, queue: 0, sub: 'S0100', basis: 'load' });
var w = card(proxied(W109), 'W109');
var ws = P.sideStop(w);
assert.equal(ws.side, 'load'); assert.equal(ws.kw, 232.2); assert.equal(ws.long, 'No load capacity on W109 \u00b7 232 kW net generation capacity'); assert.equal(ws.short, 'No load \u00b7 232 kW generation');
assert.equal(P.genSide(w), null, 'a card with no load capacity has no figure to qualify');
/* NEVER A NO-GO FROM HOSTING CAPACITY ALONE (2026-12-29): the stop is a review, with the utility's own map to check
   it on. It read "Not for a battery \u2014 no load capacity on W109, so it cannot charge". */
assert.equal(ws.head, 'Under review \u2014 ComEd publishes 0 kW of net load capacity on W109');
assert.equal(ws.hold, 'ComEd publishes 0 kW of net load capacity on W109, so there is nothing to hold for a battery until ComEd confirms it.');
assert.equal(ws.next, 'Check W109 on ComEd\u2019s own map, then ask ComEd what charging there would take before ruling a battery out. Its 232 kW of net generation capacity still fits solar.');
assert.match(ws.why, /A published map is an estimate: verify with ComEd before ruling the site out\.$/);
assert.deepEqual(P.capStop(w), ws, 'the one state every reader asks is the side\'s own stop where one side stands');
assert.equal(text(P.verifyMapLink(w)), 'Verify on ComEd map'); assert.match(P.verifyMapLink(w), /href="https:\/\/experience\.arcgis\.com\/experience\/00681790435241dea4bc44922e57151c"/);
assert.match(P.verifyMapLink(w), /target="_blank" rel="noopener noreferrer"/);
assert.equal(text(P.natSideHtml(w)), 'No net load capacity, so no battery figure. ComEd publishes 232 kW of net generation capacity and 0 kW of net load capacity on W109. A battery is sized on the load side, and as published there is nothing here to charge from: verify with ComEd before a battery is ruled out. Solar alone still has the 232 kW.');
/* nothing on either side: no side to name, and still never "No capacity": under review, to verify with ComEd */
LEDGER.setFeeder('D1', { nameplate: 0, queue: 0, sub: 'S5', basis: 'load' });
var d1 = card({ FEEDER: 'D1', PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0 }, 'D1');
assert.equal(P.sideStop(d1), null); assert.equal(P.genSide(d1), null);
var ds = P.capStop(d1);
assert.equal(ds.review, true); assert.equal(ds.side, undefined); assert.equal(ds.label, 'Verify with ComEd'); assert.equal(ds.short, '0 kW published \u00b7 verify');
assert.equal(ds.long, '0 kW published on D1 \u00b7 verify with ComEd'); assert.equal(ds.head, 'Under review \u2014 ComEd publishes 0 kW of net load capacity on D1');
assert.equal(ds.hold, 'ComEd publishes 0 kW of net load capacity on D1, so there is nothing to hold until ComEd confirms it.');
assert.equal(ds.next, 'Check D1 on ComEd\u2019s own map, then ask ComEd for a pre-application report before ruling this site out.');
assert.match(ds.why, /A published map is an estimate: verify with ComEd before ruling the site out\.$/);
/* a circuit with room has no stop at all */
assert.equal(P.capStop(h), null); assert.equal(P.capStop(r6), null);
/* another utility's card is unchanged: the smaller side is its battery figure, and a zero names its side */
LEDGER.setFeeder('pepco:9', { nameplate: 0, queue: 0, sub: 'Rockville' });
var pp = card({ FEEDER: '9', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0 }, 'pepco:9', { circuit: { national: true, utility: 'Pepco', utilityKey: 'pepco', id: '9', basis: 'storage' } });
assert.equal(P.loadSized(pp), false); assert.equal(P.genSide(pp), null);
assert.equal(P.sideStop(pp).long, 'No generation capacity on 9 \u00b7 2,810 kW load capacity', 'Pepco: still not a battery site, and never "net"');
assert.match(text(P.natSideHtml(pp)), /^No generation capacity, so no battery figure\. Pepco publishes 0 kW for generation and 2,810 kW for new load on 9\. A battery both charges and exports, so the smaller side sets its figure\./);

/* THE MAP PIN. H321 is the plain figure now, and its tooltip says which side the figure is and that generation has
   none. A circuit with no load capacity is amber and reads what generation still has; a circuit with nothing either
   way is amber "Verify" (2026-12-29: never struck out on a published figure alone); another utility's one-sided
   circuit is amber as it was. */
var PIN = new Function('natOf', 'utilityName', 'circuitName', 'wireName', 'esc', 'fmt', 'SEEN', 'SET', 'softZero', 'window', 'L', 'LAY',
  SIDES + oneLine('pinLabel') + oneLine('sidePinLabel') + cut('markerHtml') +
  oneLine('listingHasKw') + oneLine('listingStation') + cut('listingTitle') + cut('listingTabIcon') +
  '\nreturn { markerHtml: markerHtml, listingTabIcon: listingTabIcon, sidePinLabel: sidePinLabel };')(
  natOf, utilityName, circuitName, wireName, esc, fmt, {}, { use: 'bess' }, function () { return ''; }, { L: { divIcon: function (o) { return o; } } }, LEDGER, LAY);
function pinOf(html) { var m = /^<div class="([^"]*)" title="([^"]*)">(.*)<\/div>$/.exec(html); assert.ok(m, 'a pin: ' + html); return { cls: m[1].split(' '), title: m[2], text: text(m[3]) }; }
var sitePin = pinOf(PIN.markerHtml(h, ''));
assert.equal(sitePin.text, '2,810 kW', 'the pin reads the battery\'s figure: the net load capacity'); assert.deepEqual(sitePin.cls, ['mkb'], 'the plain teal figure: not amber, not struck out');
assert.equal(sitePin.title, '939 Bunker Hill Rd \u00b7 2,810 kW of net load capacity on H321 \u00b7 no net generation capacity');
var w109Pin = pinOf(PIN.markerHtml(w, ''));
assert.equal(w109Pin.text, 'Gen 232 kW'); assert.ok(w109Pin.cls.indexOf('sided') >= 0 && w109Pin.cls.indexOf('blocked') < 0, 'amber');
assert.equal(w109Pin.title, '939 Bunker Hill Rd \u00b7 no load capacity on W109 \u00b7 232 kW of net generation capacity \u00b7 verify with ComEd');
var r6Pin = pinOf(PIN.markerHtml(r6, ''));
assert.equal(r6Pin.text, '4,910 kW'); assert.equal(r6Pin.title, '939 Bunker Hill Rd \u00b7 4,910 kW of net load capacity on R6514', 'generation has room: nothing more to say');
var pepPin = pinOf(PIN.markerHtml(pp, ''));
assert.equal(pepPin.text, 'Load 2,810 kW', 'another utility\'s one-sided circuit reads what its load side has, in amber'); assert.ok(pepPin.cls.indexOf('sided') >= 0);
var genPin = pinOf(PIN.markerHtml({ id: 's2', addr: 'x', comed: { FEEDER: 'DE0143', PV_HC_kW: 3893, EV_HC_kW: 0, BESS_HC: 0 }, circuit: { national: true, utility: 'Delmarva Power', id: 'DE0143', basis: 'storage' },
  circ: { known: true, nameplate: 0, queue: 0, sellable: 0, oversubscribed: false } }, ''));
assert.equal(genPin.text, 'Gen 3,893 kW'); assert.ok(genPin.cls.indexOf('sided') >= 0);
var deadPin = pinOf(PIN.markerHtml(d1, ''));
assert.equal(deadPin.text, 'Verify', 'nothing either way is to verify: it was the struck-out 0 kW'); assert.ok(deadPin.cls.indexOf('sided') >= 0 && deadPin.cls.indexOf('blocked') < 0, 'amber, never struck out');
assert.equal(deadPin.title, '939 Bunker Hill Rd \u00b7 0 kW published on D1 \u00b7 verify with ComEd');
assert.ok(!/class="mkb[^"]*blocked/.test(cut('markerHtml')) && !/" blocked"/.test(cut('markerHtml')), 'the site pin has no struck-out state left');
assert.match(page, /\.mkb\.sided\{background:#A36514\}/, 'the amber has a style'); assert.ok(!/\.mkb\.sided\{[^}]*line-through/.test(page), 'and is never struck out');
/* a listing's pin, from the server's compact pin: [4] the figure; [13] which side still has capacity where the other
   is at zero (1 load, 2 generation) and [14] its kW; [15] 1 where the figure is the load side, [16] the generation side */
function listPin(p) { return pinOf(PIN.listingTabIcon(p).html); }
var lp = listPin(['crexi:939', 41.77198, -90.22748, 0, 2810, 0, 2, 0, 1, 0, 3, 0, null, 0, null, 1, 0]);
assert.equal(lp.text, '2,810 kW'); assert.deepEqual(lp.cls, ['mkb'], 'H321\'s listing is the plain figure');
assert.equal(lp.title, '2,810 kW of net load capacity on the circuit (net generation capacity 0 kW), from ComEd\'s hosting capacity map. Pin is a street position, not the lot. For sale.');
assert.match(listPin(['x:9', 41.8, -87.6, 0, 900, 0, 2, 0, 1, 0, 3, 0, null, 0, null, 1, null]).title, /^900 kW of net load capacity on the circuit, from ComEd's hosting capacity map\./, 'a generation side that is not published is not written as 0');
var lw = listPin(['x:8', 41.8, -87.6, 0, 0, 0, 2, 0, 1, 0, 3, 0, null, 2, 232, 1, 232]);
assert.equal(lw.text, 'Gen 232 kW'); assert.ok(lw.cls.indexOf('sided') >= 0, 'a load side at zero is still amber');
/* another utility's pin sized on ITS load side (2026-12-29, "Extend to others first"): the same sentence without
   "net", which is ComEd's own word for its two figures */
var ld = listPin(['x:10', 39.1, -75.5, 0, 5030, 0, 2, 0, 1, 1, 2, 0, null, 0, null, 1, 9000]);
assert.equal(ld.text, '5,030 kW'); assert.deepEqual(ld.cls, ['mkb']);
assert.equal(ld.title, '5,030 kW of load capacity on the circuit (generation capacity 9,000 kW), from its utility\'s published hosting capacity. Pin is a street position, not the lot. For sale.');
/* a pin read under the earlier rule, or a utility that publishes generation only: as it was */
var lo = listPin(['x:7', 39.1, -75.5, 0, 0, 0, 2, 0, 1, 1, 2, 0, null, 1, 2810]);
assert.equal(lo.text, 'Load 2,810 kW'); assert.ok(lo.cls.indexOf('sided') >= 0 && lo.cls.indexOf('blocked') < 0);
assert.match(lo.title, /^No generation capacity on the circuit, and 2,810 kW of load capacity, from its utility's published hosting capacity\. As published, nothing for a battery that charges and exports there: verify with the utility\./);
var lg = listPin(['x:1', 39.1, -75.5, 1, 0, 0, 2, 1, 1, 1, 2, 0, null, 2, 3893]);
assert.equal(lg.text, 'Gen 3,893 kW'); assert.match(lg.title, /^No load capacity on the circuit, and 3,893 kW of generation capacity, from its utility's published hosting capacity\. As published, nothing for a battery that charges and exports there: verify with the utility\. Pin is on the parcel/);
var l0 = listPin(['x:2', 41.8, -87.6, 0, 0, 0, 2, 0, 1, 0, 3, 0, null]);
assert.equal(l0.text, '0 kW Verify', 'a pin with nothing published as left carries the Verify chip'); assert.ok(l0.cls.indexOf('sided') >= 0 && l0.cls.indexOf('blocked') < 0, 'amber: it was the struck-out 0 kW');
assert.equal(l0.title, '0 kW left on the circuit as published, from ComEd\'s hosting capacity map. Verify with the utility before ruling this site out. Pin is a street position, not the lot. For sale.');
var l1 = listPin(['x:3', 41.8, -87.6, 0, 620, 0, 2, 0, 1, 0, 3, 0, null]);
assert.equal(l1.text, '620 kW'); assert.deepEqual(l1.cls, ['mkb']);
[sitePin, w109Pin, r6Pin, pepPin, genPin, lp, lw, lo, lg, l1].forEach(function (x) { assert.match(x.text, /\d kW$/, 'a pill with a figure ends in the kW figure: ' + x.text); });
[deadPin, l0].forEach(function (x) { assert.match(x.text, /Verify$/, 'and one with nothing published as left says Verify: ' + x.text); });

/* ── 3b. THE REGRESSION FIXTURE: 480-484 W 16TH ST, CHICAGO HEIGHTS ──────
   2026-12-29, Tommy, with ComEd's own map beside the Site Finder's card: "we need to make sure the details of net
   load capacity is correct and we show the subtation and the feeder etc we are not giving accurate deatils and this
   is a huge issue", and of the card: "we need to make sure we are putting in the score card the right data to
   select if we can put a battery on that site and what size". ComEd's record for the circuit, read live that day:
       Feeder F575 · Feeder Alias F3563 · Substation TDC457 · Substation Alias S0589 · Battery Profile exists? Yes
       Estimated Net Generation Capacity 0 kW · Estimated Net Load Capacity 790 kW · Feeder DER in Queue 0 kW
   The card read "No capacity", 0 kW, "Not this one", energy score 3, "F575 · S0589" and headed BESS_HC (0) "Estimated
   Net Load Capacity". What must hold: 790 kW in all three readers, an open card that is no stop, the generation side
   said in amber, the feeder and the substation each under ComEd's own name with its alias, and the score card sized
   on the 790 kW. */
var F575 = { FDR: 'F575', FDR_N: 'F3563', FDR_Q: 0, SS: 'TDC457', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, SS_N: 'S0589', Queue_RD: '11/24/2026', BUFF_DIST: 150, ORIG_FID: 2167 };
var f575 = proxied(F575);
/* the three readers */
assert.deepEqual(plain(LAY.sizeOfRecord(F575)), { nameplate: 790, queue: 0, derQueue: 0, sized: 'load' }, 'the map\'s reader: 790 kW, the net load capacity');
var s575 = CA.sizeOf(f575); assert.deepEqual({ nameplate: s575.nameplate, queue: s575.queue, sized: s575.sized }, { nameplate: 790, queue: 0, sized: 'load' }, 'the listing pass');
assert.deepEqual(viaDoor({ Feeder: 'F575', SS_N: 'S0589', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Feeder_Q: 0 }), { nameplate: 790, queue: 0, load: true }, 'ComEd through the utility lookup');
/* the server keeps ComEd's four names and its battery profile with the figures */
assert.deepEqual(plain(CA.publishedOf(f575, 'F575')), { FEEDER: 'F575', SS_N: 'S0589', Feeder_N: 'F3563', SS: 'TDC457', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Feeder_Q: 0 });
assert.deepEqual(plain(CA.publishedOf({ Feeder: 'B1', SS_N: 'S1', BESS_HC: 5 }, 'B1')), { FEEDER: 'B1', SS_N: 'S1', BESS_HC: 5 }, 'a name ComEd did not send is not written');
assert.match(CS.pointQueryUrl({ lat: 41.5, lon: -87.6 }, 75, 46), /outFields=FDR%2CFDR_N%2CSS%2CSS_N%2CBESS_HC%2CPV_HC_kW%2CEV_HC_kW%2CFDR_Q%2CFDR_BP%2CQueue_RD(&|$)/, 'the server\'s read asks ComEd for the substation and the battery profile too');
assert.ok(/outFields=" \+ encodeURIComponent\("OBJECTID,Feeder,Feeder_N,SS,SS_N,BESS_HC,PV_HC_kW,EV_HC_kW,Feeder_Q,FDR_BP"\)|"OBJECTID,Feeder,Feeder_N,SS,SS_N,BESS_HC,PV_HC_kW,EV_HC_kW,Feeder_Q,FDR_BP"/.test(layers), 'and so does the map\'s own read');
/* the card */
LEDGER.setFeeder('F575', { nameplate: 790, queue: 0, sub: 'S0589', basis: 'load' });
var c575 = card(f575, 'F575', { addr: '484 W 16th St', sub: 'S0589' }); c575.cst = LEDGER.circuitStatus(c575.circ);
assert.equal(c575.circ.sellable, 790); assert.equal(c575.cst.key, 'open'); assert.equal(P.loadSized(c575), true);
assert.equal(P.capStop(c575), null, 'no stop of any kind: it read "Not this one \u2014 no capacity left on this circuit"'); assert.equal(P.sideStop(c575), null);
var g575 = P.genSide(c575);
assert.equal(g575.zero, true); assert.equal(g575.line, 'Net generation capacity 0 kW'); assert.equal(g575.open, 'no net generation capacity on F575 \u2014 ask ComEd about export');
assert.match(text(P.natSideHtml(c575)), /^Sized on net load capacity\. ComEd publishes 790 kW of net load capacity and 0 kW of net generation capacity on F575\./);
/* ... names the circuit and the substation as ComEd does. `sub` is ComEd's ALIAS and is never printed as the substation */
assert.deepEqual(P.comedNames(c575), { sub: 'TDC457', subAlias: 'S0589', feederAlias: 'F3563', profile: 'Yes' });
assert.equal(P.subLabel(c575), 'TDC457 \u00b7 alias S0589'); assert.equal(P.subShort(c575), 'TDC457'); assert.equal(P.feederLabel(c575), 'F575 \u00b7 alias F3563');
var aliasOnly = card({ FEEDER: 'F575', SS_N: 'S0589', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0 }, 'F575', { sub: 'S0589' });
assert.equal(P.subLabel(aliasOnly), 'alias S0589', 'a row read before the names were kept says that it is the alias'); assert.equal(P.subShort(aliasOnly), 'alias S0589'); assert.equal(P.feederLabel(aliasOnly), 'F575');
assert.equal(P.subLabel(card(null, 'F575', { sub: 'S0589' })), 'alias S0589', 'and so does a row with no record at all');
assert.equal(P.subLabel(Object.assign({}, pp, { sub: 'Rockville' })), 'Rockville', 'another utility\'s substation is the one name it publishes'); assert.equal(P.feederLabel(pp), '9');
/* ... prints ComEd's record line for line as ComEd's popup does (ORIG_FID is ComEd's internal row number) */
assert.deepEqual(lines(P.comedRecordHtml(f575, 2, 'ComEd', false)), ['Feeder: F575', 'Feeder Alias: F3563', 'Estimated Net Generation Capacity: 0', 'Estimated Net Load Capacity: 790',
  'Estimated Hosting Capacity, both ways (map colour): 0', 'Feeder DER in Queue: 0', 'Battery Profile exists?: Yes', 'Substation: TDC457', 'Substation Alias: S0589', 'Queue Report Refresh Date: 11/24/2026', 'Buffer distance: 150']);
/* ... and names the OTHER circuits ComEd draws over the point (its map says "2 of 2"), each with its figures */
var F573 = proxied({ FDR: 'F573', FDR_N: 'F3561', FDR_Q: 11610.16, SS: 'TDC457', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 610, BESS_HC: 0, SS_N: 'S0589' });
var others = P.othersOf([interpret(f575), interpret(F573)]);
assert.equal(others.length, 1, 'the headline circuit is not listed among the others');
assert.match(text(P.comedRecordHtml(f575, 2, 'ComEd', false, others)), /2 circuits cover this point; this is the one with the most headroom\. The other, as ComEd publishes it: ?F573 \u00b7 alias F3561 \u00b7 TDC457 ?Net load 610 kW \u00b7 net generation 0 kW \u00b7 11,610 kW in queue/);
assert.deepEqual(P.othersOf([interpret(f575)]), []); assert.deepEqual(P.othersOf(null), []);
/* ... its pin is the plain figure, and its tooltip says which side */
var pin575 = pinOf(PIN.markerHtml(c575, ''));
assert.equal(pin575.text, '790 kW'); assert.deepEqual(pin575.cls, ['mkb']); assert.equal(pin575.title, '484 W 16th St \u00b7 790 kW of net load capacity on F575 \u00b7 no net generation capacity');
assert.equal(text(P.verifyMapLink(c575)), 'Verify on ComEd map');
/* THE SCORE CARD is made by the server from what the page sends it: the ledger's state for the circuit. That is the
   net load capacity now, so the battery it sizes is the 790 kW; fed the both-ways figure (0 kW) it sized nothing. */
var SS = require(path.join(ROOT, 'api/site-score.js'))._helpers, WTS = require(path.join(ROOT, 'api/_lib/site-score')).mergeWeights(null);
var CLIENT = (function () { var w = {}; new Function('window', read('omega-site-score.js'))(w); return w.OmegaSiteScore; })();
function scoreOn(circ) { var row = { id: 'site:1', addr: '484 W 16th St', lat: 41.5024, lon: -87.647, state: 'IL' }, c = {}; c[row.id] = circ; return SS.scoreAll([row], c, 'bess', {}, WTS, [], {})[0]; }
var sent = { known: !!c575.circ.known, feederId: c575.circ.feederId, nameplate: c575.circ.nameplate, queue: c575.circ.queue, firm: c575.circ.firm, soft: c575.circ.soft, sellable: c575.circ.sellable, oversubscribed: c575.circ.oversubscribed, fromRecord: c575.circ.fromRecord };
assert.ok(CLIENT && typeof CLIENT.score === 'function', 'the page\'s score client loads');
assert.deepEqual([sent.known, sent.feederId, sent.nameplate, sent.queue, sent.sellable], [true, 'F575', 790, 0, 790], 'what the score service is sent for F575');
var on790 = scoreOn(sent), on0 = scoreOn(Object.assign({}, sent, { nameplate: 0, sellable: 0 }));
assert.equal(on790.kw, 790, 'the score card sizes the battery on ComEd\'s net load capacity'); assert.equal(on790.kwh, 3160); assert.equal(on790.circuitCeiling, 790); assert.equal(on790.binds, 'circuit');
assert.equal(on0.kw, 0, 'on the both-ways figure it sized nothing: the card that called this site a no-go'); assert.equal(on0.score, 0);
assert.ok(on790.score > on0.score + 20, 'and the energy score follows: ' + on790.score + ' against ' + on0.score);

/* the chips: the utility is named once (the card read "ComEd · ComEd · PJM") */
function chips(r) { var out = [], re = /<span class="tagChip"[^>]*>(.*?)<\/span>/g, m, hh = P.tagChipsHtml(r); while ((m = re.exec(hh))) out.push(text(m[1])); return out; }
assert.deepEqual(chips({ state: 'IL', circuit: { national: true, utility: 'ComEd', id: 'H321' }, utility: { confident: true } }), ['ComEd', 'PJM']);
assert.deepEqual(chips({ state: 'IL', circuit: { national: true, utility: 'Commonwealth Edison' }, utility: { confident: true } }), ['Commonwealth Edison', 'PJM'], 'under its long name too');
assert.deepEqual(chips({ state: 'IL', circuit: { national: true, utility: 'ComEd' }, utility: { confident: false } }), ['ComEd · confirm', 'PJM']);
assert.deepEqual(chips({ state: 'MD', circuit: { national: true, utility: 'Pepco' }, utility: { confident: true } }), ['Pepco', 'PJM'], 'another utility keeps its market tag');
assert.deepEqual(chips({ tags: ['ComEd', 'PJM'] }), ['ComEd', 'PJM'], 'a listing\'s own tags are untouched');

/* THE LOOKUP'S HEADLINE for a searched ComEd address. It read "No capacity left on this circuit", then (2026-12-23)
   "No generation capacity on H321". It is the battery's figure now, named as the load side. */
var LOOK = newLedger();
var PL = make({ COMED_LABELS: LB, COMED_ORDER: ORD, capacityOf: LAY.capacityOf, sizeOfRecord: LAY.sizeOfRecord, inTerritory: function () { return true; }, probePoint: function (lat, lon, cb) { cb(null, probe); } },
  LOOK, g, esc, fmt, natOf, utilityName, circuitName, wireName, { pjm: 'PJM' }, function () { return false; }, function () { return []; }, function () { return 'outside'; }, 'off');
function look(a) { probe = { rows: [interpret(a)], layerId: 75, addressResolved: true, grain: '' }; var v = null; PL.viabilityAt(41.9, -88.3, 'an address', function (x) { v = x; }); return v; }
var v = look(proxied(H321));
assert.equal(v.headline, '2,810 kW of net load capacity on this circuit');
assert.equal(v.why, 'ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.');
assert.equal(v.sided, true); assert.equal(v.ok, true, 'a site for a battery'); assert.equal(v.feederId, 'H321'); assert.equal(v.key, 'open'); assert.equal(v.state.sellable, 2810); assert.equal(v.state.basis, 'load');
/* the whole load side then held by a colleague's site: nothing is left, and the reason given is the claim, never the
   generation side (which is why nothing is left on no circuit) and never a one-sided "No generation capacity" */
var heldErr = 'not called'; LOOK.reserve({ feederId: 'H321', siteId: 'site:colleague', kw: 2810, status: 'reserved' }, function (e) { heldErr = e; });
assert.equal(heldErr, null, 'the whole 2,810 kW can be held: ' + (heldErr && heldErr.message));
v = look(proxied(H321));
assert.equal(v.state.sellable, 0); assert.equal(v.ok, false); assert.equal(v.headline, 'Our own claims hold all of H321', 'it read "No capacity left on this circuit"');
assert.equal(v.status.why, 'claims'); assert.equal(v.why, v.status.note, 'the ledger\'s reason'); assert.ok(v.why && !/generation/i.test(v.why), 'not the generation side: ' + v.why); assert.equal(v.sided, true, 'the stop\'s sentence is the line under the headline');
LOOK.load([]);
v = look(proxied(H321)); assert.equal(v.state.sellable, 2810, 'released, it is open again'); assert.equal(v.sided, true);
/* nothing to charge from: the stop, with what generation still has */
v = look(proxied(W109));
assert.equal(v.headline, 'No load capacity on W109 \u00b7 232 kW net generation capacity'); assert.equal(v.ok, false); assert.equal(v.sided, true);
assert.equal(v.why, 'ComEd publishes 232 kW of net generation capacity and 0 kW of net load capacity on W109. As published, a battery has nothing to charge from there; solar alone has the 232 kW. A published map is an estimate: verify with ComEd before ruling the site out.');
/* neither side: what ComEd publishes, and to verify with ComEd. Never "No capacity left on this circuit" */
v = look({ FDR: 'D1', SS_N: 'S1', PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0, FDR_Q: 0 });
assert.equal(v.headline, '0 kW published on D1 \u00b7 verify with ComEd'); assert.equal(v.sided, true); assert.equal(v.ok, false); assert.equal(v.status.why, 'none');
assert.equal(v.why, 'ComEd publishes 0 kW of net load capacity on D1. Nothing here was taken by a claim of ours. A published map is an estimate: verify with ComEd before ruling the site out.', 'the utility and the figure by name: the ledger\'s own note can name neither');
/* room on both sides: the load side is the figure, and generation is said */
v = look({ FDR: 'R6514', SS_N: 'S0682', PV_HC_kW: 420, EV_HC_kW: 4910, BESS_HC: 420, FDR_Q: 0 });
assert.equal(v.headline, '4,910 kW of net load capacity on this circuit', 'it was 420 kW, the smaller side'); assert.equal(v.ok, true);
assert.equal(v.why, 'ComEd publishes 4,910 kW of net load capacity and 420 kW of net generation capacity on R6514. The battery is sized on the load side.');
/* the queue is generation: it takes nothing off the load side, and is said where it takes the generation side */
v = look({ FDR: 'Q1', SS_N: 'S4', PV_HC_kW: 500, EV_HC_kW: 1500, BESS_HC: 500, FDR_Q: 600 });
assert.equal(v.headline, '1,500 kW of net load capacity on this circuit'); assert.equal(v.state.queue, 0); assert.equal(v.key, 'open');
assert.equal(v.why, 'ComEd publishes 1,500 kW of net load capacity and 500 kW of net generation capacity on Q1, with 600 kW of generation already in its queue. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.');
/* no load side published: the figure before the rule, and no claim about the load side */
v = look({ FDR: 'B2', SS_N: 'S6', PV_HC_kW: 400, EV_HC_kW: null, BESS_HC: 400, FDR_Q: 150 });
assert.equal(v.headline, '250 kW available on this circuit'); assert.equal(v.state.basis, '');
/* the box this page reads ComEd's map inside is rough: its headline says nothing of whose territory a point is in */
assert.ok(!/Outside ComEd \\u2014 the serving utility/.test(page) && !/outside ComEd\\u2019s map\./.test(page), 'no headline or note calls an address outside ComEd by the page\'s rough box');
assert.ok(/"The serving utility is read on the card"/.test(page));
assert.ok(!/\\u201cRead from the utility\\u201d/.test(page), 'the note names no heading the card does not have');

/* the card opened on a listing: ComEd's live record replaces sides the row did not carry, and the row is sized again from it */
assert.equal(P.sameSides({ PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0 }, { PV_HC_kW: '0', EV_HC_kW: 2810.0, BESS_HC: 0, FDR: 'H321' }), true);
assert.equal(P.sameSides({ BESS_HC: 0 }, { PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0 }), false, 'a row with the both-ways figure alone is not the same as one with its sides');
assert.equal(P.sameSides(null, { BESS_HC: 0 }), false);
assert.ok(/String\(live\.feederId\) === String\(circuitName\(r\)\)[\s\S]{0,200}!sameSides\(r\.comed, rec\.a\)[\s\S]{0,200}r\.comed = rec\.a;/.test(page), 'verifyRecord lays ComEd\'s live record on the card it confirmed');
/* a listing the worker attributed arrives with its sides, and the card reads them */
assert.ok(/else if \(r && r\.published && r\.circuit && r\.circuit\.status === 'attributed'\) r\.comed = r\.published;/.test(page), 'catalogRow lays the row\'s published sides');
/* every row is sized again and registered where it is prepared for a card */
assert.ok(/function enrich\(r\) \{[\s\S]{0,400}resizeRow\(r\);\s*registerRow\(r, false\);/.test(page), 'enrich sizes a row kept from before the rule, and registers it');
/* a known-empty circuit is not a lack of data */
assert.ok(/'No battery is sized here\. ' \+ esc\(r\.cst\.note\)/.test(page));
/* a card its utility answered for no longer carries the note written before anybody answered */
assert.ok(/if \(r\.lookupNote && \(r\.lookupFailed \|\| !\(natOf\(r\) && natOf\(r\)\.utility\)\)\)/.test(page));
/* the page no longer says anywhere that the smaller side sizes ComEd's battery */
assert.ok(!/function queueLine\(/.test(page), 'the unused sentence "your battery is sized against what is left after the queue" is gone');

/* the packet the estimator opens on: three figures, each under its own name, and which of them sizes the battery */
assert.ok(/batteryKw: prov\(comed\.BESS_HC,/.test(page), 'batteryKw is the two-way figure');
assert.ok(/netLoadKw: prov\(comed\.EV_HC_kW,/.test(page), 'netLoadKw is ComEd\'s net load capacity (it carried BESS_HC)');
assert.ok(/netGenerationKw: prov\(comed\.PV_HC_kW,/.test(page));
assert.ok(!/netLoadKw: prov\(comed\.BESS_HC/.test(page));
assert.ok(/sizedOn: loadSized\(r\) \? "load" : ""/.test(page), 'and the packet says the battery is sized on the load side');
assert.ok(/sellableKw: prov\(st\.sellable, loadSized\(r\) \? "computed: net load capacity minus holds"/.test(page), 'what is sellable is the load side less our own holds');

/* ── 4. the estimator reads the packet, an older one included ─────────── */
var pc = (function () {
  var i = estimator.indexOf('function packetCapacity('); assert.ok(i >= 0, 'packetCapacity is in the estimator');
  return new Function(estimator.slice(i, estimator.indexOf('\n}\n', i) + 3) + '\nreturn packetCapacity;')();
})();
function val(x) { return { value: x, source: 'utility published' }; }
var now = pc({ sizedOn: 'load', batteryKw: val(0), netLoadKw: val(2810), netGenerationKw: val(0), loadSideKw: val(2810) });
assert.equal(now.gen.value, 0); assert.equal(now.load.value, 2810); assert.equal(now.battery.value, 0); assert.equal(now.sizedOnLoad, true, 'the load row is the one the size comes from');
/* a packet from 2026-12-23 to 2026-12-29: three figures, and the both-ways one was the battery's */
var mid = pc({ batteryKw: val(0), netLoadKw: val(2810), netGenerationKw: val(0), loadSideKw: val(2810) });
assert.equal(mid.load.value, 2810); assert.equal(mid.battery.value, 0); assert.equal(mid.sizedOnLoad, false);
/* a packet written before 2026-12-23 has no batteryKw: its netLoadKw WAS the battery figure and its loadSideKw the load side */
var old = pc({ sizedOn: 'load', netLoadKw: val(0), netGenerationKw: val(0), loadSideKw: val(2810) });
assert.equal(old.load.value, 2810, 'an old packet\'s load side is still read as the load side'); assert.equal(old.battery.value, 0); assert.equal(old.gen.value, 0);
assert.equal(old.sizedOnLoad, false, 'and it is never read as sized on the load side, whatever else it carries');
assert.deepEqual(pc(null), { gen: undefined, load: undefined, battery: undefined, sizedOnLoad: false });
assert.ok(/capRow\("Net generation capacity", sides\.gen\)[\s\S]{0,160}capRow\("Net load capacity", sides\.load, sides\.sizedOnLoad \? "the battery is sized on this" : ""\)[\s\S]{0,160}capRow\(sides\.sizedOnLoad \? "Both ways \(the smaller side\)" : "Battery, both ways", sides\.battery\)/.test(estimator),
  'the estimator prints the three under their own names, and marks the one the battery is sized on');

/* ── 5. the ledger says WHY nothing is left, and which figure a circuit's is ── */
function status(np, q, firm, basis) { return LEDGER.circuitStatus({ known: true, nameplate: np, queue: q, firm: firm || 0, soft: 0, sellable: Math.max(0, np - q - (firm || 0)), oversubscribed: false, basis: basis || '' }); }
var zero = status(0, 0);
assert.equal(zero.key, 'closed', 'the filters and the pin still read one key'); assert.equal(zero.label, '0 kW published', 'a published figure, said as one: it read "No capacity"');
assert.equal(zero.why, 'none'); assert.equal(zero.color, '#c98a2b', 'amber: a figure to verify with the utility, never the red of a dead circuit');
assert.equal(zero.note, 'The utility\'s published figure for this circuit is 0 kW. Nothing here was taken by a claim of ours.');
assert.equal(status(0, 34.18).label, '0 kW published', 'a queue on a 0 kW figure took nothing either'); assert.equal(status(0, 34.18).why, 'none');
var zl = status(0, 0, 0, 'load');
assert.equal(zl.label, '0 kW published'); assert.equal(zl.note, 'The utility publishes 0 kW of load capacity on this circuit, so a battery has nothing to charge from. Nothing here was taken by a claim of ours.');
var queued = status(200, 300);
assert.equal(queued.key, 'closed'); assert.equal(queued.label, 'Taken by the queue'); assert.equal(queued.why, 'queue'); assert.equal(queued.color, '#c98a2b'); assert.equal(queued.note, 'The utility publishes 200 kW here and 300 kW is already in its queue, so nothing is left to sell.');
var taken = status(500, 100, 400);
assert.equal(taken.key, 'closed'); assert.equal(taken.label, 'Circuit taken'); assert.equal(taken.why, 'claims'); assert.equal(taken.color, '#e0533d', 'our own claims are the ledger\'s own fact'); assert.equal(taken.note, 'Nothing left to sell here. Existing claims consume the circuit.');
[zero, zl, queued].forEach(function (s) { assert.ok(!/claims consume/.test(s.note), 'only our own claims are called claims'); });
assert.equal(status(500, 100).key, 'queued'); assert.equal(status(500, 0).key, 'open'); assert.equal(status(2810, 0, 0, 'load').key, 'open');
/* `basis`: the word is set with the figure, cleared by a figure set without it, and a colleague's shared record
   carries it only when the page that wrote the figure wrote the word in the same breath (basisAt === readAt): a page
   from before the rule merges its own figure over the record and leaves a word that no longer describes it */
var LG = newLedger();
LG.setFeeder('F1', { nameplate: 2810, queue: 0, sub: 'S', basis: 'load' }); assert.equal(LG.feederState('F1').basis, 'load'); assert.equal(LG.getFeeder('F1').basis, 'load');
LG.setFeeder('F1', { nameplate: 0, queue: 34 }); assert.equal(LG.feederState('F1').basis, '', 'a figure set without the word is not the load side');
LG.setFeeder('F1', { nameplate: 2810, queue: 0, basis: 'anything' }); assert.equal(LG.feederState('F1').basis, '', 'only the one word');
assert.equal(LG.sharedBasis({ basis: 'load', basisAt: 1700, readAt: 1700 }), 'load');
assert.equal(LG.sharedBasis({ basis: 'load', basisAt: 1700, readAt: 1900 }), '', 'the figure was written again by a page that does not know the word');
assert.equal(LG.sharedBasis({ basis: 'load', readAt: 1900 }), ''); assert.equal(LG.sharedBasis({ nameplate: 5, readAt: 1 }), ''); assert.equal(LG.sharedBasis(null), '');
assert.ok(/basis: f\.basis \|\| "", basisAt: readAt/.test(ledgerSrc), 'the word and its stamp are written with the figure');
assert.ok(/if \(have && have\.basis === "load" && basis !== "load"\) return;/.test(ledgerSrc), 'an unmarked shared figure never replaces a load-side one held here');

/* ── 6. the phone ─────────────────────────────────────────────────────── */
var PHONE_FN = lineFrom(phone, 'basisOf', 'the phone app') + lineFrom(phone, 'recordOf', 'the phone app') + cutFrom(phone, 'isComed', 'the phone app') + cutFrom(phone, 'resizeRow', 'the phone app') + cutFrom(phone, 'registerRow', 'the phone app') +
  lineFrom(phone, 'loadSized', 'the phone app') + lineFrom(phone, 'netWord', 'the phone app') + cutFrom(phone, 'sidesOf', 'the phone app') + cutFrom(phone, 'sideStop', 'the phone app') + cutFrom(phone, 'capStop', 'the phone app') + cutFrom(phone, 'namesLine', 'the phone app') + cutFrom(phone, 'genSide', 'the phone app') + cutFrom(phone, 'storageVerdict', 'the phone app') + cutFrom(phone, 'storageVerdictHtml', 'the phone app') + cutFrom(phone, 'pinHtml', 'the phone app');
var PHL = newLedger();
var PH = new Function('fmt', 'esc', 'L', 'LAY', PHONE_FN + '\nreturn { sideStop: sideStop, capStop: capStop, namesLine: namesLine, genSide: genSide, storageVerdict: storageVerdict, storageVerdictHtml: storageVerdictHtml, pinHtml: pinHtml, resizeRow: resizeRow, registerRow: registerRow, basisOf: basisOf, isComed: isComed, loadSized: loadSized };')(fmt, esc, PHL, LAY);
/* a listing the server sized on the load side: the plain figure, and one line for the generation side */
var listing = { id: 'crexi:939', lat: 41.77, lon: -90.22, feederId: 'H321', sub: 'S0662', nameplate: 2810, queue: 0, published: { FEEDER: 'H321', SS_N: 'S0662', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0, Feeder_Q: 34.18 }, circuit: { status: 'attributed', ladder: 4, sized: 'load' } };
PH.resizeRow(listing); PH.registerRow(listing); listing.circ = PHL.feederState('H321', listing.id);
assert.equal(listing.circ.sellable, 2810); assert.equal(PH.loadSized(listing), true);
assert.equal(PH.sideStop(listing), null, 'a circuit with 2,810 kW of load capacity is not a stop');
assert.deepEqual(PH.genSide(listing), { zero: true, line: 'Sized on net load capacity. Net generation capacity 0 kW, 34 kW in queue: ask the utility what discharging to the grid on H321 would take.' });
assert.equal(PH.pinHtml(listing, false), '<span class="">2,810 kW</span>'); assert.equal(PH.pinHtml(listing, true), '<span class="sel">2,810 kW</span>', 'the one being looked at stays navy');
/* the same listing as the worker left it before the rule (ladder 3, 0 kW): sized again from its own record on the phone */
var PHL2 = newLedger(), PH2 = new Function('fmt', 'esc', 'L', 'LAY', PHONE_FN + '\nreturn { resizeRow: resizeRow, registerRow: registerRow, sideStop: sideStop, pinHtml: pinHtml };')(fmt, esc, PHL2, LAY);
PHL2.setFeeder('H321', { nameplate: 0, queue: 34.18, sub: 'S0662' });   /* what this phone kept from before */
var stale = { id: 'crexi:939', lat: 41.77, lon: -90.22, feederId: 'H321', nameplate: 0, queue: 34.18, published: listing.published, circuit: { status: 'attributed', ladder: 3 } };
PH2.resizeRow(stale); PH2.registerRow(stale); stale.circ = PHL2.feederState('H321', stale.id);
assert.equal(stale.nameplate, 2810); assert.equal(stale.circ.sellable, 2810, 'the 0 kW this phone kept is replaced'); assert.equal(PH2.pinHtml(stale, false), '<span class="">2,810 kW</span>');
/* the whole load side held by the team's own claims: nothing left to sell, and the reason is the claims. Never the
   one-sided "No generation capacity on H321", which is what a zero on the both-ways figure used to say */
var heldPh = { id: 'crexi:939', lat: 41.77, lon: -90.22, feederId: 'H321', published: listing.published, circuit: { status: 'attributed', ladder: 4, sized: 'load' }, circ: { known: true, sellable: 0, nameplate: 2810, queue: 0, basis: 'load' } };
heldPh.cst = PHL.circuitStatus(heldPh.circ);   /* as the app sets it beside the state */
assert.equal(PH.loadSized(heldPh), true); assert.equal(PH.sideStop(heldPh), null, 'a load side taken by our own claims is not a one-sided stop');
assert.equal(heldPh.cst.why, 'claims'); assert.equal(PH.capStop(heldPh).long, 'Our own claims hold all of H321');
assert.equal(PH.pinHtml(heldPh, false), '<span class="side">Claimed</span>', 'it read a plain 0 kW: the reason is ours, so there is nothing to verify with the utility'); assert.equal(PH.genSide(heldPh).zero, true);
/* no load capacity: the stop, and the amber pin with what generation has */
var pw = { lat: 1, lon: 1, feederId: 'W109', nameplate: 0, queue: 0, published: { FEEDER: 'W109', PV_HC_kW: 232.2, EV_HC_kW: 0, BESS_HC: 232.2 }, circuit: { status: 'attributed', ladder: 4, sized: 'load' } };
PH.registerRow(pw); pw.circ = PHL.feederState('W109', 'w');
var pws = PH.sideStop(pw);
assert.equal(pws.side, 'load'); assert.equal(pws.long, 'No load capacity on W109 \u00b7 232 kW net generation capacity'); assert.equal(pws.short, 'No load \u00b7 232 kW generation');
assert.equal(pws.why, 'No battery is sized here: as published, a battery has nothing to charge from on W109. Its 232 kW of net generation capacity still fits solar. Verify with the utility before ruling a battery out.');
assert.equal(PH.pinHtml(pw, false), '<span class="side">Gen 232 kW</span>'); assert.equal(PH.genSide(pw), null);
/* ANOTHER UTILITY THAT PUBLISHES A LOAD SIDE IS SIZED ON IT TOO (2026-12-29, "Extend to others first"): the server says
   so (circuit.sized) and the phone registers the row's figure as the load side. No load capacity names its side ... */
var del = { lat: 1, lon: 1, published: { PV_HC_kW: 3893, EV_HC_kW: 0, BESS_HC: 0 }, circuit: { national: true, utility: 'Delmarva Power', utilityKey: 'delmarva', id: 'DE0143', basis: 'storage', sized: 'load' }, circ: { known: true, sellable: 0, nameplate: 0, queue: 0, basis: 'load' } };
del.cst = PHL.circuitStatus(del.circ);
var pl = PH.sideStop(del);
assert.equal(pl.long, 'No load capacity on DE0143 \u00b7 3,893 kW generation capacity', '"net" is ComEd\'s word, not another utility\'s'); assert.equal(pl.short, 'No load \u00b7 3,893 kW generation'); assert.equal(pl.side, 'load'); assert.equal(pl.kw, 3893);
assert.deepEqual(PH.capStop(del), pl);
assert.deepEqual(PH.storageVerdict(del), { key: 'verify', amber: true, head: 'Needs Delmarva Power pre-application and manual verification',
  line: '0 kW of load capacity is published on DE0143, and 3,893 kW of generation capacity. A published figure alone never rules a site out.' });
/* ... and Pepco's 2,810 kW of load capacity beside 0 kW of generation is a 2,810 kW circuit, as H321 is on ComEd's wire. It
   read "No generation capacity on 9", with no battery. */
var pep = { lat: 1, lon: 1, feederId: 'pepco:9', published: { PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0, Feeder_Q: 34.18 },
  circuit: { national: true, utility: 'Pepco', utilityKey: 'pepco', id: '9', basis: 'storage', sized: 'load', gen: { kw: 0, leftKw: 0, queuedKw: 34.18, queue: 'subtract' } }, circ: { known: true, sellable: 2810, nameplate: 2810, queue: 0, basis: 'load' } };
pep.cst = PHL.circuitStatus(pep.circ);
assert.equal(PH.loadSized(pep), true); assert.equal(PH.sideStop(pep), null); assert.equal(PH.capStop(pep), null); assert.equal(PH.pinHtml(pep, false), '<span class="">2,810 kW</span>');
assert.equal(PH.genSide(pep).zero, true); assert.ok(!/\bnet\b/i.test(PH.genSide(pep).line), PH.genSide(pep).line);
assert.deepEqual(PH.storageVerdict(pep), { key: 'nonexport', amber: true, head: 'Non-export or limited-export battery behind the meter: up to 2,810 kW', line: '2,810 kW of load capacity and 0 kW of generation capacity on 9. Export needs a Pepco study.' });
/* A UTILITY NOBODY SIZES ON THE LOAD SIDE (a made-up one: every real utility that publishes two sides is on the list) keeps
   the smaller side as its battery figure, and a zero on one side names that side. Amber, to ask about; never a no. */
var pg = PH.sideStop({ feederId: 'standin:9', published: { PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0 }, circuit: { national: true, utility: 'Stand-in Light', utilityKey: 'stand-in', id: '9', basis: 'storage' }, circ: { known: true, sellable: 0 } });
assert.equal(pg.side, 'gen'); assert.equal(pg.long, 'No generation capacity on 9 \u00b7 2,810 kW load capacity');
assert.equal(pg.why, 'No battery is sized here: a battery that exports has no generation capacity on 9. Its 2,810 kW of load capacity still fits a load, or a battery that only charges.');
assert.equal(PH.storageVerdict({ published: { PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0 }, circuit: { national: true, utility: 'Stand-in Light', utilityKey: 'stand-in', id: '9', basis: 'storage' }, circ: { known: true, sellable: 0 } }), null, 'no storage verdict on a row that is not sized on its load side');
var both0 = { lat: 1, lon: 1, feederId: 'X900', published: { PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0 }, circ: { known: true, sellable: 0, nameplate: 0, queue: 0 } }; both0.cst = PHL.circuitStatus(both0.circ);
assert.equal(PH.sideStop(both0), null, 'nothing on either side has no side to name');
/* NEVER A NO-GO FROM HOSTING CAPACITY ALONE (2026-12-29): ... and is still not "No capacity": to verify, in amber */
assert.deepEqual(PH.capStop(both0), { review: true, short: '0 kW published \u00b7 verify', long: '0 kW published on X900 \u00b7 verify with the utility',
  why: '0 kW is published on X900. Nothing here was taken by a claim of ours. A published map is an estimate: verify with the utility before ruling this site out.' });
assert.equal(PH.pinHtml(both0, false), '<span class="side">Verify</span>', 'it was a plain 0 kW');
/* the utility's queue takes what it publishes: said with the queue AS PUBLISHED (610 kW), not the 160 kW the ledger took
   off the figure. Under review, to verify. */
var inq = { lat: 1, lon: 1, feederId: 'ohio-edison:A1', published: { BESS_HC: 160, Feeder_Q: 610 }, circuit: { national: true, utility: 'Ohio Edison', utilityKey: 'ohio-edison', id: 'A1', basis: 'storage' }, circ: { known: true, sellable: 0, nameplate: 160, queue: 160 } };
inq.cst = PHL.circuitStatus(inq.circ);
assert.equal(inq.cst.why, 'queue');
assert.deepEqual(PH.capStop(inq), { review: true, short: 'In the queue \u00b7 verify', long: 'Taken by the utility\u2019s queue on A1 \u00b7 verify with the utility',
  why: '160 kW is published on A1 and 610 kW is already in the utility\u2019s queue, so nothing is left as published. A queue moves. A published map is an estimate: verify with the utility before ruling this site out.' });
assert.equal(PH.pinHtml(inq, false), '<span class="side">Verify</span>');
/* THE STORAGE VERDICT ON THE PHONE, the desktop's three cases, on a ledger of their own. F575 at 480-484 W 16th St,
   Chicago Heights: amber, non-export behind the meter up to its 790 kW of net load capacity. */
var PHL3 = newLedger(), PH3 = new Function('fmt', 'esc', 'L', 'LAY', PHONE_FN + '\nreturn { resizeRow: resizeRow, registerRow: registerRow };')(fmt, esc, PHL3, LAY);
function phoneRow3(fid, pub) {
  var r = { id: 'p:' + fid, lat: 1, lon: 1, feederId: fid, sub: pub.SS_N || '', published: pub, circuit: { status: 'attributed', ladder: 4, sized: 'load' } };
  var z = LAY.sizeOfRecord(pub, 'bess'); r.nameplate = z.nameplate; r.queue = z.queue;
  PH3.resizeRow(r); PH3.registerRow(r); r.circ = PHL3.feederState(fid, r.id); r.cst = PHL3.circuitStatus(r.circ); return r;
}
var f575p = phoneRow3('F575', { FEEDER: 'F575', Feeder_N: 'F3563', SS: 'TDC457', SS_N: 'S0589', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Feeder_Q: 0 });
assert.equal(f575p.circ.sellable, 790, 'F575 on the phone: 790 kW, the net load capacity'); assert.equal(PH.loadSized(f575p), true); assert.equal(PH.capStop(f575p), null);
assert.equal(PH.pinHtml(f575p, false), '<span class="">790 kW</span>', 'it was a 0 kW pin');
assert.deepEqual(PH.storageVerdict(f575p), { key: 'nonexport', amber: true, head: 'Non-export or limited-export battery behind the meter: up to 790 kW',
  line: '790 kW of net load capacity and 0 kW of net generation capacity on F575. Export needs a ComEd study.' });
assert.equal(PH.storageVerdictHtml(f575p), '<p class="note" id="storageVerdict" data-fit="nonexport" style="margin:8px 0 0;color:#A36514"><b>Storage verdict: Non-export or limited-export battery behind the meter: up to 790 kW.</b> ' +
  '790 kW of net load capacity and 0 kW of net generation capacity on F575. Export needs a ComEd study.</p>');
assert.equal(PH.namesLine(f575p), 'Circuit F575 (alias F3563) \u00b7 Substation TDC457 (alias S0589) \u00b7 Battery profile exists? Yes');
var z137p = phoneRow3('Z13783', { FEEDER: 'Z13783', Feeder_N: 'F5715', SS: 'TSS137', SS_N: 'S0667', PV_HC_kW: 356.52, EV_HC_kW: 2160, BESS_HC: 356.52, Feeder_Q: 0 });
assert.equal(z137p.circ.sellable, 2160);
assert.deepEqual(PH.storageVerdict(z137p), { key: 'export', amber: false, head: 'Export-capable battery: up to 357 kW',
  line: 'The smaller of 2,160 kW of net load capacity and 357 kW of net generation capacity on Z13783. A battery that does not export, or limits its export, can be sized up to the 2,160 kW.' });
assert.ok(!/color:#A36514/.test(PH.storageVerdictHtml(z137p)), 'not amber: nothing to ask');
var d1p = phoneRow3('D1P', { FEEDER: 'D1P', PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0 });
assert.deepEqual(PH.storageVerdict(d1p), { key: 'verify', amber: true, head: 'Needs ComEd pre-application and manual verification',
  line: '0 kW of net load capacity is published on D1P, and 0 kW of net generation capacity. A published figure alone never rules a site out.' });
assert.equal(PH.storageVerdict({ feederId: 'B2', published: { PV_HC_kW: 400, BESS_HC: 400 }, circ: { known: true, sellable: 250, nameplate: 400, queue: 150 } }), null, 'a blank load side is never read as a zero');
assert.equal(PH.storageVerdictHtml(heldPh), '', 'nothing to size on a circuit our own claims hold');
assert.ok(/id="storageVerdict"/.test(phone) && /storageVerdictHtml\(r\)/.test(phone), 'and the site view draws it');
assert.equal(PH.capStop({ circ: { known: true, sellable: 420 } }), null); assert.equal(PH.capStop({ circ: { known: false } }), null);
/* the circuit and its substation as ComEd names them: the row's `sub` is ComEd's ALIAS and is never printed as the substation */
assert.equal(PH.namesLine({ feederId: 'F575', sub: 'S0589', published: { FEEDER: 'F575', Feeder_N: 'F3563', SS: 'TDC457', SS_N: 'S0589', FDR_BP: 'Yes', EV_HC_kW: 790 }, circuit: { status: 'attributed', ladder: 4 } }),
  'Circuit F575 (alias F3563) \u00b7 Substation TDC457 (alias S0589) \u00b7 Battery profile exists? Yes');
assert.equal(PH.namesLine({ feederId: 'H321', sub: 'S0662', published: { FEEDER: 'H321', SS_N: 'S0662', EV_HC_kW: 2810 }, circuit: { status: 'attributed', ladder: 4 } }), 'Circuit H321 \u00b7 Substation alias S0662', 'a row read before the names were kept says it is the alias');
assert.equal(PH.namesLine({ feederId: 'pepco:9', sub: 'Rockville', published: { EV_HC_kW: 5 }, circuit: { national: true, utility: 'Pepco', utilityKey: 'pepco', id: '9' } }), 'Circuit 9 \u00b7 Substation Rockville', 'another utility\'s substation is the one name it publishes');
assert.equal(PH.namesLine({ published: { EV_HC_kW: 5 } }), '');
assert.equal(PH.sideStop({ published: { BESS_HC: 0 }, circ: { known: true, sellable: 0 } }), null, 'a row without both sides says what it said before');
assert.equal(PH.sideStop({ feederId: 'x:1', published: { PV_HC_kW: 232.2, EV_HC_kW: 0, BESS_HC: 232.2 }, circ: { known: true, sellable: 0 } }), null, 'off the load side, a battery figure that is not the smaller of the two sides is left alone');
assert.equal(PH.sideStop({ published: { PV_HC_kW: 0, EV_HC_kW: 900 }, circuit: { national: true, utility: 'X', basis: 'gen' }, circ: { known: true, sellable: 0 } }), null, 'a generation-only reading has no load side to offer');
assert.equal(PH.pinHtml({ lat: 1, lon: 1, circ: { known: true, sellable: 420 } }, false), '<span class="">420 kW</span>');
assert.equal(PH.pinHtml({ lat: 1, lon: 1, published: { PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0 }, circ: { known: true, sellable: 0 } }, false), '<span class="side">Verify</span>');
assert.equal(PH.pinHtml({ lat: 1, lon: 1, circ: { known: false } }, false), '<span class="dim">\u2022</span>');
assert.equal(PH.pinHtml(del, false), '<span class="side">Gen 3,893 kW</span>');
assert.match(phone, /\.csPin span\.side\{background:#A36514\}/);
/* the phone registers what its own read of ComEd's map says the figure is */
assert.ok(/basis: cap\.sized === "load" \? "load" : ""/.test(phone), 'a circuit read on the phone is registered with which figure it is');
assert.ok(/id="genSide"/.test(phone), 'and the site view has a line for the generation side');
assert.ok(/id="wireNames"/.test(phone) && /id="verifyMap"/.test(phone), 'the names line and the utility\'s own map are on the site view');
assert.ok(!/"blocked"/.test(cutFrom(phone, 'pinHtml', 'the phone app')), 'the phone has no red pin either');

console.log('tcomedsides: ok');
