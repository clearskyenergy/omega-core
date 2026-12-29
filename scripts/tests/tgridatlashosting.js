/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * tgridatlashosting.js — Grid Atlas draws the utility's own published
 * hosting capacity at the pin (2026-12-10, Tommy: "i want to make sure this
 * data all gets reflected ... when we use the grid atlas, this data is all
 * very important"). The page's functions are cut out of grid-atlas.html and
 * run on answers composed by the REAL national door (api/hosting-capacity.js
 * compose), so the page reads the door's own shape: `best` is an index.
 *
 *   node scripts/tests/tgridatlashosting.js
 */
'use strict';
var fs = require('fs'), path = require('path'), assert = require('assert');
var ROOT = path.join(__dirname, '..', '..');
var page = fs.readFileSync(path.join(ROOT, 'grid-atlas.html'), 'utf8');
/* firebase-admin is intercepted at load, as thostingsources.js does: CI runs
   this with no npm install (tests.yml), and api/_lib/admin.js requires it at
   load. Nothing here reaches Firestore or Auth. */
(function () {
  var Module = require('module'), _load = Module._load;
  function noFirebase() { throw new Error('firebase-admin is a stand-in in this test'); }
  var FAKE_ADMIN = { apps: [], initializeApp: function () { FAKE_ADMIN.apps.push({}); }, credential: { cert: function (k) { return k; } }, firestore: noFirebase, auth: noFirebase };
  Module._load = function (request) { return request === 'firebase-admin' ? FAKE_ADMIN : _load.apply(this, arguments); };
  try { require(path.join(ROOT, 'api/_lib/admin.js')); } finally { Module._load = _load; }
}());
var HC = require(path.join(ROOT, 'api/hosting-capacity.js'))._helpers, HS = require(path.join(ROOT, 'api/_lib/hosting-sources'));
var DD = require(path.join(ROOT, 'grid-atlas-dd.js'));
function cut(name) {
  var i = page.indexOf('\nfunction ' + name + '(');
  assert.ok(i >= 0, name + ' is in the page');
  var j = page.indexOf('\n}\n', i);
  return page.slice(i, j + 3);
}
var win = {}; (function () { var window = win; /* the shared client, as the page loads it */
  new Function('window', fs.readFileSync(path.join(ROOT, 'omega-grid-verdict.js'), 'utf8').replace("typeof window !== 'undefined' ? window : this", 'window'))(win); })();
assert.ok(win.OmegaGridVerdict && win.OmegaGridVerdict.whoServes, 'the shared client loads');
var hcState = { k: 'p', res: null, err: null, loading: false };
var P = new Function('window', 'OmegaGridVerdict', 'hcState', 'esc', 'infoRow',
  cut('hcKw') + cut('hcHttps') + cut('hcBothWays') + cut('hcSized') + cut('hcSummary') + cut('hcBlock') + '\nreturn { hcSummary: hcSummary, hcBlock: hcBlock, hcBothWays: hcBothWays };')(
  win, win.OmegaGridVerdict, hcState, function (s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); },
  function (c, a, b, d) { return '<row>' + a + ' | ' + b + ' | ' + d + '</row>'; });
function text(h) { return String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/’/g, "'"); }
var n = 0; function ok(c, m) { assert.ok(c, m); n++; }

/* 1. a utility whose own map answers at the point: every side it publishes, its circuit, its queue, the source */
var e = HS.byKey('pepco');
var read = HC.compose({}, 'storage', { candidates: [{ registryKey: 'pepco', display: e.display, eiaId: e.eiaIds[0] }], states: ['MD'], confident: true, source: 't' },
  [{ entry: e, r: { outcome: 'features', circuits: [{ id: '15001', name: '', substation: 'Sub 1', kv: 13, genKw: 900, loadKw: 2400, storageKw: 900, basis: 'storage', publishedKw: 900, queuedKw: null, queueNetted: false, band: null, upstream: {}, distanceM: 12, refreshed: '2026-10', notes: ['a restriction applies'] }],
    source: { key: 'pepco', label: 'Pepco hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 12, refreshed: '2026-10' } } }], [], 38.9, -77);
ok(typeof read.best === 'number', 'the door answers best as an index');
var sm = P.hcSummary(read);
ok(sm.read === true && sm.kw === 900 && sm.utility === 'Pepco', 'the summary is the utility’s own figure');
/* each side by name, the load side first; a storage figure that is the smaller of the two is not said a third time (2026-12-29) */
ok(/^Pepco: 2,400 kW load, 900 kW generation on 15001$/.test(sm.words), sm.words);
ok(sm.loadKw === 2400 && sm.genKw === 900, 'the sides ride beside the figure for the checklist');
hcState.res = read; var t = text(P.hcBlock());
ok(/Load hosting · charging \| the utility's own figure \| 2,400 kW/.test(t) && /Generation hosting · discharging \| the utility's own figure \| 900 kW/.test(t), 'each side is a row');
ok(/Storage, both ways \| the smaller of the two sides \| 900 kW/.test(t) && !/Storage hosting \|/.test(t), 'the storage figure says it is the smaller side');
ok(t.indexOf('Load hosting') < t.indexOf('Generation hosting') && t.indexOf('Generation hosting') < t.indexOf('Storage, both ways'), 'the load side leads');
ok(/A battery charges on the load side\. Pepco publishes 2,400 kW of load capacity and 900 kW of generation capacity here: a battery that does not export, or limits its export, could charge at up to 2,400 kW; exporting to the grid needs the utility's study\./.test(t), t.slice(0, 900));
ok(/Queue on the circuit \| not published \| —/.test(t), 'a queue the utility does not publish is not a zero');
ok(/a restriction applies/.test(t) && /Source: Pepco hosting capacity · refreshed 2026-10 · 12 m from the pin/.test(t), 'notes and the source');
ok(/NOT a will-serve letter or a study/.test(t), 'a published figure is never a confirmation');
ok(/Check it on Pepco's hosting capacity map/.test(t), 'the utility’s own map is linked');

/* 2. a utility that publishes nothing (West Virginia): Verify, the server's sentence, never a number */
var none = HC.compose({}, 'storage', { candidates: [{ registryKey: 'appalachian', display: 'Appalachian Power', eiaId: '733' }], states: ['WV'], confident: true, source: 't' }, [], [], 38.35, -81.63);
var sv = P.hcSummary(none);
ok(sv.read === false && sv.kw === null && /^Verify with Appalachian Power/.test(sv.words), 'no figure from the feed says Verify');
hcState.res = none; var tn = text(P.hcBlock());
ok(/Verify with Appalachian Power\. No hosting capacity figure was read from the utility's own feed/.test(tn) && !/\d kW/.test(tn), 'Verify, and no kW');
ok(tn.indexOf(text(none.note)) >= 0, 'the door’s own sentence is shown');

/* 3. the door did not answer: said, nothing assumed; still asking: said */
hcState.res = null; hcState.err = 'The hosting capacity check returned 503';
ok(/did not answer \(The hosting capacity check returned 503\)\. Nothing is assumed: verify with the utility/.test(text(P.hcBlock())), 'an error is an answer');
hcState.err = null; hcState.loading = true; ok(/Asking the serving utility/.test(text(P.hcBlock())), 'loading is said'); hcState.loading = false;

/* 4. more than one utility mapped: the bill settles it */
var two = HC.compose({}, 'storage', { candidates: [{ registryKey: 'pepco', display: e.display, eiaId: e.eiaIds[0] }, { registryKey: 'smeco', display: 'SMECO', eiaId: '17637' }], states: ['MD'], confident: false, source: 't' },
  [{ entry: e, r: read.circuits.length ? { outcome: 'features', circuits: read.circuits, source: { key: 'pepco', label: 'Pepco hosting capacity' } } : null }], [], 38.9, -77);
hcState.res = two; ok(/Verify the serving utility with a bill/.test(text(P.hcBlock())) && P.hcSummary(two).unsure === true, 'an unsure territory says to confirm with a bill');

/* 5. the battery checklist's hosting item reads the same summary */
function item(ev) { var r = DD.run('bess', ev), out = null; r.sections.forEach(function (s) { s.items.forEach(function (i) { if (i.id === 'bs-host') out = i; }); }); return out; }
var base = {};
ok(item(base).status === 'open' && item(base).value === '☐', 'never asked: evidence a person produces');
var withRead = item({ hosting: { read: true, kw: 900, words: sm.words, unsure: false } });
ok(withRead.status === 'conditional' && withRead.value === sm.words && /NOT confirmed capacity/.test(withRead.note), 'a published figure is conditional, never a pass');
ok(item({ hosting: { read: true, kw: 0, words: 'Pepco: 0 kW storage on 15001' } }).status === 'risk', 'no remaining capacity is a risk');
ok(item({ hosting: { read: true, kw: 0, loadKw: 0, genKw: 0, words: 'Pepco: 0 kW load, 0 kW generation on 15001' } }).status === 'risk', 'and so is nothing on either side');
var ver = item({ hosting: { read: false, words: sv.words } });
ok(ver.status === 'open' && ver.value === 'Verify' && /^Verify with Appalachian Power/.test(ver.note), 'no feed: Verify, still open');

/* 5b. a figure the utility does not tie to the address (JCP&L's nearest transformer point) is its own figure, and to verify */
ok(sm.verify === false && !/not a figure confirmed for this address/.test(t), 'a circuit resolved at the address carries no Verify');
var j = HS.byKey('jcpl');
var near = HC.compose({}, 'storage', { candidates: [{ registryKey: 'jcpl', display: j.display, eiaId: j.eiaIds[0] }], states: ['NJ'], confident: true, source: 't' },
  [{ entry: j, r: { outcome: 'features', circuits: [{ id: '', name: 'nearest transformer point', genKw: 0, loadKw: 0, storageKw: 0, basis: 'storage', publishedKw: 0, queuedKw: null, queueNetted: false, distanceM: 43, notes: [] }] } }], [], 40.7114, -74.5554);
var sn = P.hcSummary(near);
ok(sn.read === true && sn.verify === true && /^JCP&L: 0 kW load, 0 kW generation on nearest transformer point$/.test(sn.words), sn.words);
hcState.res = near;
ok(/Verify with JCP&amp;L\. This is the nearest figure JCP&amp;L publishes(, \d+ m from the pin)?, not a figure confirmed for this address\./.test(text(P.hcBlock())), text(P.hcBlock()).slice(0, 600));
ok(/hcSm\.verify\?"; not confirmed for this address, verify"/.test(page), 'and the glance line says so');
hcState.res = null;

/* 5c. ONE SIDE AT ZERO IS NOT "NO REMAINING CAPACITY" (2026-12-29, Tommy, with ComEd's own map for 480-484 W 16th St in
   Chicago Heights: Feeder F575, Estimated Net Load Capacity 790 kW, Estimated Net Generation Capacity 0 kW). The record is
   ComEd's as its service answers, read by the registry's own reader and composed by the real door; Grid Atlas read it as
   "0 kW storage, 790 kW load" and its battery checklist as a risk with "no remaining capacity". */
var ce = HS.byKey('comed');
var F575 = { FDR: 'F575', FDR_N: 'F3563', FDR_Q: 0, SS: 'TDC457', SS_N: 'S0589', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Queue_RD: '11/24/2026' };
var norm = HS.normalize(ce, ce, [{ layer: ce.layers[0], features: [{ attributes: F575, geometry: null }] }], { lat: 41.5024, lng: -87.647, mode: 'storage' });
ok(norm.length === 1 && norm[0].id === 'F575' && norm[0].loadKw === 790 && norm[0].genKw === 0 && norm[0].storageKw === 0, 'the registry reads ComEd\u2019s record: ' + JSON.stringify(norm[0]).slice(0, 300));
var f575 = HC.compose({}, 'storage', { candidates: [{ registryKey: 'comed', display: ce.display, eiaId: ce.eiaIds[0] }], states: ['IL'], confident: true, source: 't' },
  [{ entry: ce, r: { outcome: 'features', circuits: norm, source: { key: 'comed', label: 'ComEd hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 0, refreshed: '2026-11-24' } } }], [], 41.5024, -87.647);
var sf = P.hcSummary(f575);
/* A BATTERY IS SIZED ON THE LOAD SIDE (2026-12-29, Tommy, asked whether the other tools should judge a battery on net
   load as the Site Finder does: "Yes, use net load"). The door judges F575 on its 790 kW of load capacity and the page
   reads that room off the door's own verdict: the checklist's figure is 790 kW, never the smaller side's 0. */
ok(f575.verdict.circuit.sized === 'load' && f575.verdict.circuit.netKw === 790 && f575.verdict.circuit['export'] === 'none', 'the door judges the battery on the load side: ' + JSON.stringify(f575.verdict.circuit).slice(0, 300));
ok(sf.read === true && sf.words === 'ComEd: 790 kW load, 0 kW generation on F575; a battery is sized on the load side, 790 kW', sf.words);
ok(sf.kw === 790 && sf.sized === 'load' && sf.exportKw === 0 && sf.exportState === 'none' && sf.loadKw === 790 && sf.genKw === 0, 'the battery\u2019s figure is the load side\u2019s room; both sides ride beside it');
hcState.res = f575; var tf = text(P.hcBlock());
ok(/Load hosting · charging \| the utility's own figure \| 790 kW/.test(tf) && /Generation hosting · discharging \| the utility's own figure \| 0 kW/.test(tf) && /Storage, both ways \| the smaller of the two sides \| 0 kW/.test(tf), tf.slice(0, 700));
ok(/A battery is sized on \| the load side \| 790 kW/.test(tf), 'the room a battery is sized on is a row of its own: ' + tf.slice(0, 900));
ok(/A battery here is sized on the load side: 790 kW\. The generation side has no room: a battery that does not export, or limits its export, fits, and sending power back to the grid needs the utility's study\./.test(tf), 'and the generation side is said as the condition');
ok(!/A battery charges on the load side\./.test(tf), 'said once, in the door\u2019s terms');
ok(/DER queued on the circuit \| generation waiting to connect; off the generation side, never the load side \| 0 kW/.test(tf) && !/Queue on the circuit \|/.test(tf), 'the DER queue is named as generation, never as a queue on the battery\u2019s figure');
var hostF = item({ hosting: { read: sf.read, kw: sf.kw, words: sf.words, unsure: sf.unsure, loadKw: sf.loadKw, genKw: sf.genKw, sized: sf.sized, exportKw: sf.exportKw, exportState: sf.exportState } });
ok(hostF.status === 'conditional' && hostF.value === sf.words, 'the checklist does not call 790 kW of load capacity a risk: ' + hostF.status);
ok(/^A battery is sized on the load side: about 790 kW of room at this point\. The generation side has no room: a battery that does not export, or limits its export, fits the load side; exporting to the grid needs the utility\u2019s study\. NOT confirmed capacity/.test(hostF.note) && !/no remaining capacity/.test(hostF.note), hostF.note);
ok(/hosting: hcSm\?\{read:hcSm\.read,kw:hcSm\.kw,words:hcSm\.words,unsure:hcSm\.unsure,loadKw:hcSm\.loadKw,genKw:hcSm\.genKw,sized:hcSm\.sized\|\|"",exportKw:hcSm\.exportKw==null\?null:hcSm\.exportKw,exportState:hcSm\.exportState\|\|"",restricted:hcSm\.restricted===true\}/.test(page), 'and the page hands the checklist both sides and how the battery is sized');
ok(sf.restricted === false && !/restricts new DER/.test(tf) && !/restricts new DER/.test(hostF.note), 'no restriction is said where the utility publishes none');
/* a circuit with room on both sides: the load side is the size, and what can be sent back is said without alarm */
var Z = { FDR: 'Z13783', FDR_N: 'F9001', FDR_Q: 57, SS: 'TSS 90', SS_N: 'S0090', PV_HC_kW: 357, EV_HC_kW: 2160, BESS_HC: 357, Queue_RD: '11/24/2026' };
var zAns = HC.compose({}, 'storage', { candidates: [{ registryKey: 'comed', display: ce.display, eiaId: ce.eiaIds[0] }], states: ['IL'], confident: true, source: 't' },
  [{ entry: ce, r: { outcome: 'features', circuits: HS.normalize(ce, ce, [{ layer: ce.layers[0], features: [{ attributes: Z, geometry: null }] }], { lat: 41.9, lng: -88.1, mode: 'storage' }),
    source: { key: 'comed', label: 'ComEd hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 0, refreshed: '2026-11-24' } } }], [], 41.9, -88.1);
var sz = P.hcSummary(zAns); hcState.res = zAns; var tz = text(P.hcBlock());
ok(sz.kw === 2160 && sz.exportKw === 300 && sz.words === 'ComEd: 2,160 kW load, 357 kW generation on Z13783; a battery is sized on the load side, 2,160 kW', sz.words + ' / ' + sz.exportKw);
ok(/A battery here is sized on the load side: 2,160 kW\. The generation side has about 300 kW of room to send power back; more than that needs the utility's study\./.test(tz), tz.slice(0, 900));
ok(/DER queued on the circuit \| generation waiting to connect; off the generation side, never the load side \| 57 kW/.test(tz), 'the queue is taken off the generation side: 357 less 57');
var hostZ = item({ hosting: { read: true, kw: sz.kw, words: sz.words, unsure: false, loadKw: sz.loadKw, genKw: sz.genKw, sized: sz.sized, exportKw: sz.exportKw, exportState: sz.exportState } });
ok(hostZ.status === 'conditional' && /^A battery is sized on the load side: about 2,160 kW of room at this point\. The generation side has about 300 kW of room to send power back; more than that needs the utility\u2019s study\. NOT confirmed capacity/.test(hostZ.note), hostZ.note);
/* the load side published and taken by the load queued: said as that, never as "none on the generation side" */
var taken = item({ hosting: { read: true, kw: 0, loadKw: 500, genKw: 900, sized: 'load', exportKw: 900, exportState: 'open', words: 'A utility: 500 kW load, 900 kW generation on X1' } });
ok(taken.status === 'conditional' && /^The load side, which a battery is sized on, is published here and the load already queued takes it: ask the utility what a place in that queue or an upgrade takes\. NOT confirmed capacity/.test(taken.note), taken.note);
/* A RESTRICTION ON NEW DER THAT BINDS (Atlantic City Electric's Glassboro circuit, as its service answers): the battery
   is sized on the load side, and whether the restriction also holds a battery that never exports is the utility's to
   say, so the page and the checklist ASK. Neither says such a battery simply fits. */
var ace = HS.byKey('ace');
var aceAns = HC.compose({}, 'storage', { candidates: [{ registryKey: 'ace', display: ace.display, eiaId: ace.eiaIds[0] }], states: ['NJ'], confident: true, source: 't' },
  [{ entry: ace, r: { outcome: 'features', circuits: [{ id: 'NJ0748', name: '', genKw: 0, loadKw: 5860, storageKw: 0, basis: 'storage', publishedKw: 0, queuedKw: 2448, queueNetted: true, distanceM: 0, notes: ['restricted to 0 kW of new DER'],
      sides: { load: { kw: 5860, band: null, queuedKw: null, queue: null }, gen: { kw: 3353, band: null, queuedKw: 2448, queue: 'subtract', capKw: 0, capNote: 'restricted to 0 kW of new DER' }, own: false } }],
    source: { key: 'ace', label: 'Atlantic City Electric hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 0 } } }], [], 39.7029, -75.1118);
var sr = P.hcSummary(aceAns); hcState.res = aceAns; var tr = text(P.hcBlock());
ok(aceAns.verdict.circuit.sized === 'load' && aceAns.verdict.circuit.gen.capBinds === true && aceAns.verdict.circuit['export'] === 'none', 'the door: ' + JSON.stringify(aceAns.verdict.circuit).slice(0, 400));
ok(sr.kw === 5860 && sr.restricted === true && sr.exportState === 'none', 'the summary carries the restriction: ' + JSON.stringify({ kw: sr.kw, restricted: sr.restricted, exportState: sr.exportState }));
ok(/The utility restricts new DER on this circuit to 0 kW: ask it whether that also holds a battery that does not export\./.test(tr), tr.slice(0, 1100));
var hostR = item({ hosting: { read: true, kw: sr.kw, words: sr.words, unsure: false, loadKw: sr.loadKw, genKw: sr.genKw, sized: sr.sized, exportKw: sr.exportKw, exportState: sr.exportState, restricted: sr.restricted } });
ok(hostR.status === 'conditional' && /exporting to the grid needs the utility\u2019s study\. The utility restricts new DER on this circuit: ask it whether that also holds a battery that does not export\. NOT confirmed capacity/.test(hostR.note), hostR.note);
hcState.res = null;
/* an answer the door did not size on the load side keeps the words it had */
var plainF = item({ hosting: { read: true, kw: 0, loadKw: 790, genKw: 0, words: 'ComEd: 790 kW load, 0 kW generation on F575' } });
ok(plainF.status === 'conditional' && /^The utility publishes capacity on the load side, which a battery charges from, and none on the generation side/.test(plainF.note), plainF.note);
/* the other way round: generation capacity and no load capacity is not a risk either, and says what charging takes */
var genOnly = item({ hosting: { read: true, kw: 0, loadKw: 0, genKw: 232, words: 'ComEd: 0 kW load, 232 kW generation on W109' } });
ok(genOnly.status === 'conditional' && /capacity on the generation side and none on the load side: charging from the grid needs the utility\u2019s study/.test(genOnly.note), genOnly.note);
/* a figure of the utility's own that is neither side is still said as a storage figure */
ok(P.hcBothWays({ storageKw: 500, genKw: 900, loadKw: 2400 }) === false && P.hcBothWays({ storageKw: 0, genKw: 0, loadKw: 790 }) === true && P.hcBothWays({ storageKw: 900, genKw: 900, loadKw: null }) === false, 'both ways only where the figure is the smaller of two published sides');
hcState.res = null;

/* 6. THE QUESTION IS ASKED (2026-12-10, Tommy, of a Basking Ridge pin: "grid atlas is also not findding it"). The page started no
   Firebase, so the door's token was never there and no pin was ever asked. The pin now waits for the session this browser holds. */
ok(/hcAuthStart\(\);/.test(page) && /fb\.initializeApp\(c\)/.test(page), 'the page reads the session this browser already holds');
ok(!/<script[^>]+omega-tenant\.js/.test(page), 'and still loads no tenant runtime');
function ensureWith(user, hosting) {
  var st = { k: null, res: null, err: null, loading: false }, timers = [], analyzed = 0, asked = [];
  var auth = { ready: false, user: null, waiters: [] }, pin = { lat: 40.7114, lng: -74.5554 };
  var E = new Function('window', 'hcAuth', 'pinLatLng', 'analyze', 'setTimeout', 'getState', 'setState',
    cut('hcAuthDone') + cut('hcWhenAuth') + cut('hcKey') + cut('hcEnsure').replace(/hcState=\{/g, 'hcState=setState({').replace(/loading:true\};/, 'loading:true});') +
    '\nvar hcState=getState();\nreturn { ensure: function (ll) { hcState = getState(); hcEnsure(ll); }, done: hcAuthDone };')(
    { OmegaGridVerdict: { hosting: function (b) { asked.push(b); return hosting(b); } } }, auth, pin, function () { analyzed++; },
    function (fn) { timers.push(fn); }, function () { return st; }, function (o) { st = o; return st; });
  return { E: E, pin: pin, asked: asked, st: function () { return st; }, analyzed: function () { return analyzed; }, auth: function () { E.done(user); },
    flush: function () { while (timers.length) timers.shift()(); return new Promise(function (r) { setImmediate(r); }); } };
}
var signedIn = ensureWith({ uid: 'u' }, function () { return Promise.resolve(read); });
signedIn.E.ensure(signedIn.pin);
ok(signedIn.asked.length === 0 && signedIn.st().loading === true, 'before the session is known the pin waits, and says it is asking');
signedIn.auth();
var signedOut = ensureWith(null, function () { throw new Error('never asked'); });
signedOut.auth(); signedOut.E.ensure(signedOut.pin);
Promise.all([signedIn.flush(), signedOut.flush()]).then(function () {
  ok(signedIn.asked.length === 1 && signedIn.asked[0].lat === 40.7114 && signedIn.asked[0].mode === 'storage', 'signed in: the door is asked once, at the pin');
  ok(signedIn.st().res === read && signedIn.st().loading === false && signedIn.analyzed() === 1, 'and the answer is drawn');
  ok(signedOut.asked.length === 0 && signedOut.st().signIn === true && signedOut.st().loading === false, 'signed out: nothing is asked');
  hcState.res = null; hcState.err = 'sign in to read it'; hcState.signIn = true;
  ok(/^ Utility hosting capacity at this point Sign in to read the serving utility's published hosting capacity at this point\. Nothing is assumed: verify with the utility\. $/.test(text(P.hcBlock())), 'and the panel says to sign in');
  hcState.signIn = false; hcState.err = null;

  /* 7. a voltage HIFLD does not have (-999999) is no voltage: the glance line once read "substation 1.5 km (-999999 kV)" */
  var kvOf = new Function(cut('kvOf') + '\nreturn kvOf;')();
  ok(kvOf(-999999) === 0 && kvOf('-999999') === 0 && kvOf(0) === 0 && kvOf(null) === 0 && kvOf('UNDER 100') === 0, 'an unknown voltage is 0');
  ok(kvOf(138) === 138 && kvOf('34.5') === 34.5, 'a real one is itself');
  ok(!/\+\(sub\.f\.props\.MAX_VOLT\|\|/.test(page) && /var subV=sub\?\(kvOf\(sub\.f\.props\.MAX_VOLT\)/.test(page), 'the pin reads the substation voltage through it');

  /* 8. Map / Satellite is on the map, not only under Settings */
  ok(/d\.id="mapBase"/.test(page) && /data-b="photo"[^>]*>Satellite<\/button>/.test(page) && /map\.addControl\(new MapBaseCtl\(\)\)/.test(page), 'the map carries a Satellite button');

  console.log('tgridatlashosting: ' + n + ' checks passed');
}).catch(function (e) { console.error(e); process.exit(1); });
