/* scripts/tests/tgridscreen.js — the Grid Atlas screen of a portfolio site
   (api/_lib/portfolio/grid-screen.js) and where it lands (diligence.js
   change('screen')). © 2025–2026 ClearSky Energy Solutions LLC.
   Proprietary and Confidential.

   Offline: the three handlers are stubs answering the shapes the real ones
   answer (api/grid-atlas.js, api/network-proximity.js,
   api/hosting-capacity.js, read 2026-10-25), so nothing reaches a network. */
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..', '..');
/* firebase-admin is intercepted at load, as thostingsources.js does: CI runs
   this with no npm install (tests.yml), and api/_lib/admin.js requires it at
   load. Nothing here reaches Firestore or Auth. */
(function () {
  var Module = require('module'), _load = Module._load;
  function noFirebase() { throw new Error('firebase-admin is a stand-in in this test'); }
  var FAKE_ADMIN = { apps: [], initializeApp: function () { FAKE_ADMIN.apps.push({}); }, credential: { cert: function (k) { return k; } }, firestore: noFirebase, auth: noFirebase };
  Module._load = function (request) { return request === 'firebase-admin' ? FAKE_ADMIN : _load.apply(this, arguments); };
  try { require('../../api/_lib/admin.js'); } finally { Module._load = _load; }
}());
var G = require('../../api/_lib/portfolio/grid-screen'), D = require('../../api/_lib/portfolio/diligence');
var SRC = fs.readFileSync(path.join(ROOT, 'api/_lib/portfolio/grid-screen.js'), 'utf8');
var NOW = '2026-10-25T15:00:00.000Z';
var passed = 0, failed = 0, queue = [];
function test(name, fn) { queue.push([name, fn]); }

/* the real handlers' answers, cut to what the screen reads */
function atlasOk(extra) {
  return { status: 200, body: Object.assign({ lat: 41.8781, lng: -87.6298, geocode: { provider: 'census', precision: 'exact', queried: '233 S Wacker Dr, Chicago, IL 60606' }, resolvedAddress: '233 S Wacker Dr, Chicago, IL 60606',
    substations: [{ name: 'TSS 55 Ohio', lat: 41.89, lng: -87.63, distanceKm: 2.25, voltageKv: 138, owner: 'ComEd' }, { name: 'Far', distanceKm: 9, voltageKv: 34.5 }], lines: [], sources: { substations: 'HIFLD substations (mirror)' } }, extra || {}) };
}
function networkSkipped() {
  return { status: 200, body: { fcc: { status: 'skipped', fiber: null, providers: [], note: 'not checked — FCC_BB_KEY is not set' },
    facilities: { status: 'ok', nearestMajor: { name: 'Equinix CH1', mi: 0.3, nets: 250 }, nearestCarrier: { name: 'Equinix CH1', mi: 0.3 } },
    fiber: { verdict: 'likely', lateral: { mi: 0.3, to: 'carrier facility Equinix CH1', basis: 'construction only' } } } };
}
function networkRead() {
  var n = networkSkipped();
  n.body.fcc = { status: 'ok', fiber: true, providers: [{ name: 'Lumen', down: 10000, up: 10000 }, { name: 'Comcast Business', down: 1000, up: 35 }, { name: 'Lumen', down: 1000, up: 1000 }], note: '2 fiber ISPs' };
  n.body.publicFiber = { status: 'ok', routes: [{ operator: 'Uniti', name: 'Wholesale dark fiber', mapped_distance_m: 1006, operational_status: 'Unknown' }, { operator: 'Centranet', mapped_distance_m: 1800 }], counts_in_radius: { routes: 5 } };
  return n;
}
function hostingRead() {
  return { status: 200, body: { utility: { key: 'comed', display: 'ComEd', eiaId: '4110' }, coverage: 'read', source: { key: 'comed', label: 'ComEd hosting capacity (feeder)' },
    /* the door's real shape: `best` is an INDEX into circuits (api/hosting-capacity.js compose) */
    best: 0, circuits: [{ id: 'D553', name: 'D553', substation: 'TSS 55', kv: 12.5, genKw: 900, loadKw: 2400, storageKw: 1500, publishedKw: 2400, basis: 'load', refreshed: '2026-09', notes: [] }],
    territory: { confident: true, candidates: [{ display: 'ComEd' }] }, verify: { viewerUrl: 'https://example.com/map', label: 'ComEd’s map' } } };
}
function stubs(over) {
  var calls = { atlas: [], network: [], hosting: [] };
  var deps = Object.assign({
    atlas: function (b) { calls.atlas.push(b); return Promise.resolve(atlasOk()); },
    network: function (b) { calls.network.push(b); return Promise.resolve(networkSkipped()); },
    hosting: function (b) { calls.hosting.push(b); return Promise.resolve(hostingRead()); },
    fcc: { keySet: false, left: 0 }
  }, over || {});
  return { deps: deps, calls: calls };
}
var SITE = { siteId: 's_chi', name: 'Wacker garage', address: { street: '233 S Wacker Dr', city: 'Chicago', state: 'IL', zip: '60606' } };

test('G01 where the site is: the record\'s coordinates, else its street with a city or ZIP; nothing to locate is said', function () {
  assert.deepEqual(G.locationOf({ lat: 41.1, lng: -87.2 }), { lat: 41.1, lng: -87.2 });
  assert.deepEqual(G.locationOf(SITE), { address: '233 S Wacker Dr, Chicago, IL 60606' });
  assert.deepEqual(G.locationOf({ address: '233 S Wacker Dr', city: 'Chicago', state: 'IL' }), { address: '233 S Wacker Dr, Chicago, IL' });
  assert.ok(/No street address/.test(G.locationOf({ city: 'Chicago' }).error));
  assert.ok(G.locationOf({ lat: 0, lng: 0, address: { street: '1 A St', zip: '60606' } }).address, '0,0 is not a point');
});

test('G02 the grid atlas answer: the nearest substation in miles with its kV; an approximate match is usable for nothing', function () {
  var a = G.fromAtlas(atlasOk());
  assert.equal(a.ok, true); assert.deepEqual(a.power, { substation: 'TSS 55 Ohio', kv: 138, distanceMi: 1.4, owner: 'ComEd' });
  assert.equal(a.located.usable, true); assert.equal(a.located.precision, 'exact'); assert.equal(a.source, 'HIFLD substations (mirror)');
  var ap = G.fromAtlas(atlasOk({ geocode: { precision: 'area', note: 'city centre only' } }));
  assert.equal(ap.located.usable, false); assert.equal(ap.located.approximate, true);
  assert.equal(G.fromAtlas(atlasOk({ geocode: null })).located.precision, 'coordinates');
  assert.equal(G.fromAtlas(atlasOk({ substations: [] })).power, null);
  assert.equal(G.fromAtlas({ status: 422, body: { error: 'Address needs a city' } }).ok, false);
  assert.equal(G.fromAtlas({ status: 200, body: { lat: '41.8', lng: null } }).ok, false, 'a point that is not a number is no point');
});

test('G03 the network answer: carriers only from the FCC read at the address; the key unset says carrier names need it; 1 Gbps symmetric from the speeds; the carrier hotel from PeeringDB', function () {
  var n = G.fromNetwork(networkSkipped());
  assert.deepEqual(n.fiber.carriers, []); assert.equal(n.fiber.carriersRead, false); assert.equal(n.fiber.carriersStatus, 'needs-key');
  assert.equal(n.fiber.carriersNote, 'carrier names need the FCC key'); assert.equal(n.fiber.symmetric1g, null, 'not read is not "no"');
  assert.equal(n.fiber.carrierHotel, 'Equinix CH1'); assert.equal(n.fiber.carrierHotelMi, 0.3); assert.equal(n.fiber.lateralMi, 0.3);
  assert.equal(n.sources.fcc, null); assert.equal(n.sources.peeringdb, 'PeeringDB');
  var r = G.fromNetwork(networkRead());
  assert.deepEqual(r.fiber.carriers, ['Lumen', 'Comcast Business'], 'one name once'); assert.equal(r.fiber.symmetric1g, true); assert.equal(r.fiber.symmetricCount, 2); assert.equal(r.sources.fcc, 'FCC broadband data (BDC)');
  /* the nearest MAPPED route reaches the record (Chandler OK, 2026-11-11:
     a wholesale route 1 km out never reached the diligence report) */
  assert.deepEqual(r.fiber.route, { operator: 'Uniti', mi: 0.63, status: 'Unknown' }, 'the nearest published route, in miles');
  assert.equal(r.fiber.routesIn25km, 5);
  var noPf = networkRead(); delete noPf.body.publicFiber;
  assert.equal(G.fromNetwork(noPf).fiber.route, null, 'no inventory answer: null, never a zero');
  var noSym = networkRead(); noSym.body.fcc.providers = [{ name: 'Comcast Business', down: 1000, up: 35 }];
  assert.equal(G.fromNetwork(noSym).fiber.symmetric1g, false);
  /* the keyless BDC road: carriers named, no advertised speeds — 1 Gbps
     symmetric is NOT READ (null), never a false "no" (Williams Food) */
  var keyless = networkRead(); keyless.body.fcc = { status: 'ok', fiber: true, basis: 'mass-market',
    providers: [{ name: 'ImOn Communications LLC', down: null, up: null }, { name: 'AT&T Oklahoma', down: null, up: null }], note: '2 providers report fiber (keyless)' };
  var kl = G.fromNetwork(keyless);
  assert.deepEqual(kl.fiber.carriers, ['ImOn Communications LLC', 'AT&T Oklahoma'], 'keyless road still names the carriers');
  assert.equal(kl.fiber.carriersRead, true);
  assert.equal(kl.fiber.symmetric1g, null, 'no speeds on the road: symmetric is unread, not "no"');
  assert.equal(kl.fiber.symmetricCount, null, 'and the count is unread too');
  var lim = networkSkipped(); lim.body.fcc = { status: 'failed', providers: [], note: 'not checked — FCC rate limit reached' };
  assert.equal(G.fromNetwork(lim).fiber.carriersNote, 'carrier names not read: FCC rate limit reached');
  assert.equal(G.fromNetwork({ status: 504, body: { error: 'timed out' } }).ok, false);
});

test('G04 the hosting answer: the utility by territory, and the load hosting figure only where the utility publishes it at the point', function () {
  var h = G.fromHosting(hostingRead());
  assert.deepEqual(h.utility, { name: 'ComEd', key: 'comed', eiaId: '4110', basis: 'territory' });
  assert.equal(h.hosting.coverage, 'read'); assert.equal(h.hosting.loadKw, 2400); assert.equal(h.hosting.circuit, 'D553'); assert.equal(h.hosting.source, 'ComEd hosting capacity (feeder)');
  assert.equal(h.hosting.genKw, 900); assert.equal(h.hosting.storageKw, 1500); assert.equal(h.hosting.direct, true); assert.equal(h.hosting.verify, null); assert.equal(h.hosting.link.url, 'https://example.com/map');
  var none = G.fromHosting({ status: 200, body: { utility: { key: 'midamerican', display: 'MidAmerican Energy' }, coverage: 'none', note: 'not published' } });
  assert.equal(none.hosting.coverage, 'none'); assert.equal(none.hosting.loadKw, undefined); assert.equal(none.utility.name, 'MidAmerican Energy');
  /* no figure from the utility's own feed: said, with the utility named, never a number */
  assert.equal(none.hosting.direct, false); assert.ok(/^Verify with MidAmerican Energy: no hosting capacity figure was read from the utility’s own feed/.test(none.hosting.verify));
  /* THE REAL DOOR: compose() answers `best` as an index, and the figure is taken (it never was before 2026-12-10) */
  var HC = require('../../api/hosting-capacity.js')._helpers, HS = require('../../api/_lib/hosting-sources'), e = HS.byKey('pepco');
  var ans = HC.compose({ unit: { kw: 75, kwh: 0, name: 'Compute load' } }, 'load', { candidates: [{ registryKey: 'pepco', display: e.display, eiaId: e.eiaIds[0] }, { registryKey: 'smeco', display: 'A second utility' }], states: ['MD'], confident: false, source: 't' },
    [{ entry: e, r: { outcome: 'features', circuits: [{ id: '15001', name: '', substation: 'Sub 1', kv: 13, genKw: 700, loadKw: null, storageKw: null, basis: 'gen', publishedKw: 700, queuedKw: null, queueNetted: false, band: { minKw: 0, maxKw: 700, text: 'Up to 700 kW' }, upstream: {}, distanceM: 12, refreshed: '2026-10', notes: ['restricted feeder nearby'] }],
      source: { key: 'pepco', label: 'Pepco hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 12 } } }], [], 38.9, -77);
  assert.equal(typeof ans.best, 'number');
  var real = G.fromHosting({ status: 200, body: ans }).hosting;
  assert.equal(real.coverage, 'read'); assert.equal(real.genKw, 700); assert.equal(real.loadKw, null, 'a generation-only map gives no load figure, never a zero'); assert.equal(real.circuit, '15001');
  assert.equal(real.band.text, 'Up to 700 kW'); assert.deepEqual(real.notes, ['restricted feeder nearby']); assert.equal(real.confident, false); assert.ok(/confirm the serving utility with a bill/.test(real.verify));
  /* BOTH SIDES AND BOTH NAMES (2026-12-29, Tommy, with ComEd's map for 480-484 W 16th St in Chicago Heights: "we show the
     subtation and the feeder etc we are not giving accurate deatils"). ComEd's F575 record through the registry's own
     reader and the real door: the screen keeps the load side (790 kW) beside the generation side (0 kW), never one figure
     for both; `substation` stays ComEd's alias, and the name ComEd's map leads with rides beside it with the feeder's
     alias and the battery profile. */
  var ce = HS.byKey('comed');
  var f575 = HS.normalize(ce, ce, [{ layer: ce.layers[0], features: [{ attributes: { FDR: 'F575', FDR_N: 'F3563', FDR_Q: 0, SS: 'TDC457', SS_N: 'S0589', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Queue_RD: '11/24/2026' }, geometry: null }] }], { lat: 41.5024, lng: -87.647, mode: 'storage' });
  var cans = HC.compose({ unit: { kw: 500, kwh: 2000, name: 'Battery' } }, 'storage', { candidates: [{ registryKey: 'comed', display: ce.display, eiaId: ce.eiaIds[0] }], states: ['IL'], confident: true, source: 't' },
    [{ entry: ce, r: { outcome: 'features', circuits: f575, source: { key: 'comed', label: 'ComEd hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 0 } } }], [], 41.5024, -87.647);
  var c575 = G.fromHosting({ status: 200, body: cans }).hosting;
  assert.equal(c575.coverage, 'read'); assert.equal(c575.loadKw, 790); assert.equal(c575.genKw, 0); assert.equal(c575.storageKw, 0);
  assert.equal(c575.circuit, 'F575'); assert.equal(c575.circuitAlias, 'F3563'); assert.equal(c575.substation, 'S0589'); assert.equal(c575.substationName, 'TDC457'); assert.equal(c575.batteryProfile, 'Yes');
  assert.equal(real.circuitAlias, null, 'a utility with one name for its circuit carries no alias'); assert.equal(real.substationName, null); assert.equal(real.batteryProfile, null);
  /* A BATTERY IS SIZED ON THE LOAD SIDE (2026-12-29: "Yes, use net load"). The door says how a battery is sized at the
     circuit it answers with, and the screen keeps it: 790 kW of room on F575's load side, nothing to send back. The
     screen asks a LOAD question (a compute unit) and the block rides on that answer too. A generation-only map carries
     none. Nothing is worked out in the screen's own library. */
  assert.deepEqual(c575.battery, { sizedOn: 'load', kw: 790, publishedKw: 790, queuedKw: null, queue: null, exportKw: 0, genKw: 0, genQueuedKw: 0, genQueue: 'subtract', capKw: null });
  var f575load = HS.normalize(ce, ce, [{ layer: ce.layers[0], features: [{ attributes: { FDR: 'F575', FDR_N: 'F3563', FDR_Q: 0, SS: 'TDC457', SS_N: 'S0589', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Queue_RD: '11/24/2026' }, geometry: null }] }], { lat: 41.5024, lng: -87.647, mode: 'load' });
  var lans = HC.compose({ unit: { kw: 75, kwh: 0, name: 'Compute load' } }, 'load', { candidates: [{ registryKey: 'comed', display: ce.display, eiaId: ce.eiaIds[0] }], states: ['IL'], confident: true, source: 't' },
    [{ entry: ce, r: { outcome: 'features', circuits: f575load, source: { key: 'comed', label: 'ComEd hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 0 } } }], [], 41.5024, -87.647);
  assert.equal(lans.verdict.circuit.sized, undefined, 'a load question is judged as it always was');
  assert.deepEqual(G.fromHosting({ status: 200, body: lans }).hosting.battery, c575.battery, 'the same block on the screen’s own load question');
  assert.equal(real.battery, null, 'a generation-only map: no load side, no block'); assert.equal(h.hosting.battery, null, 'an answer that carries no block keeps none');
  assert.equal(G.fromHosting({ status: 200, body: Object.assign({}, cans, { battery: { sizedOn: 'load', kw: 'x' } }) }).hosting.battery, null, 'a block without a figure is no block');
  /* a generation side whose map did not answer is kept as that, never as "not published"; a figure that was read never carries the mark */
  var missed = Object.assign({}, cans.battery, { exportKw: null, genKw: null, genQueuedKw: null, genQueue: null, genUnanswered: true });
  assert.equal(G.fromHosting({ status: 200, body: Object.assign({}, cans, { battery: missed }) }).hosting.battery.genUnanswered, true);
  assert.equal(G.fromHosting({ status: 200, body: Object.assign({}, cans, { battery: Object.assign({}, cans.battery, { genUnanswered: true }) }) }).hosting.battery.genUnanswered, undefined, 'a generation side that was read is not unanswered');
  assert.equal(c575.battery.genUnanswered, undefined);
  /* THE SCREEN ASKS ABOUT A LOAD, and a load question reads only its own layers. Where the utility publishes the
     generation side on layers of its own (Atlantic City Electric: the hosting capacity and restriction layers are a
     generation or a battery question's), the screen's answer never read it: kept as NOT ASKED, never "not published"
     and never "did not answer". Through the registry's own reader and the real door. */
  var ae = HS.byKey('ace'), GL = [39.7029, -75.1118], gpath = { paths: [[[GL[1] - 0.001, GL[0] + 7 / 111320], [GL[1] + 0.001, GL[0] + 7 / 111320]]] };
  var aload = HS.normalize(ae, ae, [{ layer: HS.layersFor(ae, 'load')[0], features: [{ attributes: { FEEDERID: 'NJ0748', Capacity_MW: 5.86 }, geometry: gpath }] }], { lat: GL[0], lng: GL[1], mode: 'load' });
  assert.equal(HS.layersFor(ae, 'load').length, 1, 'ACE: one layer answers a load question');
  var aans = HC.compose({ unit: { kw: 75, kwh: 0, name: 'Compute load' } }, 'load', { candidates: [{ registryKey: 'ace', display: ae.display, eiaId: ae.eiaIds[0] }], states: ['NJ'], confident: true, source: 't' },
    [{ entry: ae, r: { outcome: 'features', circuits: aload, source: { key: 'ace', label: 'ACE hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 7 } } }], [], GL[0], GL[1]);
  var ascr = G.fromHosting({ status: 200, body: aans }).hosting;
  assert.equal(ascr.loadKw, 5860); assert.equal(ascr.genKw, null, 'no generation figure is on a load answer here, and none is made up');
  assert.deepEqual(ascr.battery, { sizedOn: 'load', kw: 5860, publishedKw: 5860, queuedKw: null, queue: null, exportKw: null, genKw: null, genQueuedKw: null, genQueue: null, capKw: null, genNotAsked: true });
  assert.equal(G.fromHosting({ status: 200, body: Object.assign({}, cans, { battery: Object.assign({}, cans.battery, { genNotAsked: true }) }) }).hosting.battery.genNotAsked, undefined, 'a generation side that was read is not "not asked"');
  /* and a generation figure that rode in on such an answer is not taken as the generation side: the question did not
     read its queue or its restriction, so it would be half a reading */
  var half = aload.map(function (c) { return Object.assign({}, c, { sides: Object.assign({}, c.sides, { gen: { kw: 3353, band: null, queuedKw: null, queue: null, capKw: null, capNote: null } }) }); });
  var hans = HC.compose({ unit: { kw: 75, kwh: 0, name: 'Compute load' } }, 'load', { candidates: [{ registryKey: 'ace', display: ae.display, eiaId: ae.eiaIds[0] }], states: ['NJ'], confident: true, source: 't' },
    [{ entry: ae, r: { outcome: 'features', circuits: half, source: { key: 'ace', label: 'ACE hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 7 } } }], [], GL[0], GL[1]);
  assert.equal(hans.battery.exportKw, null); assert.equal(hans.battery.genKw, null); assert.equal(hans.battery.genNotAsked, true, 'half a generation reading is not a generation side');
  /* a load map a battery question does not read (Rockland's EV headroom): the door gives no block, so the screen keeps none */
  var re = HS.byKey('reco'), MT = [41.0468, -74.0229], mpath = { paths: [[[MT[1] - 0.001, MT[0] + 20 / 111320], [MT[1] + 0.001, MT[0] + 20 / 111320]]] };
  var rload = HS.normalize(re, re, HS.layersFor(re, 'load').map(function (l, i) { return { layer: l, features: [{ attributes: i === 0 ? { CIRCUIT: '29-9-13', SUBSTATION: '29A', LOCAL_VOLTAGE: 13.2, PV_SECTION: 2.3, QUEUED_DER: 0 } : { CIRCUIT: '29-9-13', EV_HEADROOM: 3.1 }, geometry: mpath }] }; }), { lat: MT[0], lng: MT[1], mode: 'load' });
  var rans = HC.compose({ unit: { kw: 75, kwh: 0, name: 'Compute load' } }, 'load', { candidates: [{ registryKey: 'reco', display: re.display, eiaId: re.eiaIds[0] }], states: ['NJ'], confident: true, source: 't' },
    [{ entry: re, r: { outcome: 'features', circuits: rload, source: { key: 'reco', label: 'Rockland hosting capacity', grain: 'line-section', addressResolved: true, distanceM: 20 } } }], [], MT[0], MT[1]);
  var rscr = G.fromHosting({ status: 200, body: rans });
  assert.equal(rscr.hosting.loadKw, 3100, 'the screen keeps the answer to its own question'); assert.equal(rscr.hosting.genKw, 2300); assert.equal(rscr.utility.key, 'reco');
  assert.equal(rans.battery, null); assert.equal(rscr.hosting.battery, null, 'EV headroom is never called the battery’s load side');
  /* a screen kept before the fix is read again */
  assert.equal(G.hostingCurrent({ hosting: { coverage: 'read', note: 'x' } }), false); assert.equal(G.hostingCurrent({ hosting: real }), true); assert.equal(G.hostingCurrent({ hosting: null }), true);
  /* the rate book by ZIP only when it knows the ZIP itself: never its fallback or a state default */
  assert.equal(G.utilityByZip('60601').key, 'comed'); assert.equal(G.utilityByZip('00000'), null); assert.equal(G.utilityByZip('90012'), null, 'a state default (PG&E for Los Angeles) is not the ZIP’s utility');
  assert.equal(G.utilityByZip('12'), null);
});

test('G05 one site in two phases: the grid, then fiber and hosting in parallel at the point; errors are answers, never a throw', async function () {
  var st = stubs(), a = await G.step(SITE, null, st.deps, { now: NOW });
  assert.equal(a.phase, 'grid'); assert.equal(a.done, false); assert.equal(st.calls.atlas.length, 1); assert.deepEqual(st.calls.atlas[0], { address: '233 S Wacker Dr, Chicago, IL 60606', radiusKm: 25 });
  assert.equal(st.calls.network.length, 0, 'phase one asks the grid only');
  var b = await G.step(SITE, a.screen, st.deps, { now: NOW, unitKw: 450 });
  assert.equal(b.done, true); assert.deepEqual(st.calls.network[0], { lat: 41.8781, lng: -87.6298 });
  assert.equal(st.calls.hosting[0].mode, 'load'); assert.equal(st.calls.hosting[0].unit.kw, 450);
  var sc = b.screen;
  assert.equal(sc.complete, true); assert.equal(sc.at, NOW); assert.equal(sc.power.kv, 138); assert.equal(sc.fiber.carriersStatus, 'needs-key'); assert.equal(sc.hosting.loadKw, 2400); assert.equal(sc.utility.key, 'comed');
  assert.deepEqual(sc.errors, []);
  /* a handler that fails leaves an error, and the rest still lands */
  var bad = stubs({ network: function () { return Promise.resolve({ status: 504, body: { error: 'timed out' } }); } });
  var whole = await G.run(SITE, bad.deps, { now: NOW });
  assert.equal(whole.fiber, null); assert.equal(whole.errors[0].source, 'network-proximity'); assert.equal(whole.hosting.loadKw, 2400);
  /* the atlas cannot place it: done, and said */
  var lost = stubs({ atlas: function () { return Promise.resolve({ status: 422, body: { error: 'Address needs a city, state or ZIP' } }); } });
  whole = await G.run(SITE, lost.deps, { now: NOW });
  assert.equal(whole.complete, true); assert.equal(whole.located, null); assert.ok(/needs a city/.test(whole.errors[0].message)); assert.equal(lost.calls.network.length, 0);
  /* an approximate match stops before the network */
  var approx = stubs({ atlas: function () { return Promise.resolve(atlasOk({ geocode: { precision: 'area', note: 'ZIP centroid' } })); } });
  whole = await G.run(SITE, approx.deps, { now: NOW });
  assert.equal(approx.calls.network.length, 0); assert.ok(/matched only approximately/.test(whole.notes[0]));
  /* a handler that throws, or rejects, is an answer too */
  var boom = stubs({ hosting: function () { throw new Error('boom'); }, network: function () { return Promise.reject(Object.assign(new Error('nope'), { status: 403 })); } });
  whole = await G.run(SITE, boom.deps, { now: NOW });
  assert.deepEqual(whole.errors.map(function (e) { return e.source; }).sort(), ['hosting-capacity', 'network-proximity']); assert.equal(whole.power.kv, 138);
  /* nothing to locate */
  whole = await G.run({ name: 'No address' }, stubs().deps, { now: NOW });
  assert.equal(whole.errors[0].source, 'location');
});

test('G06 the FCC allowance: with the key set and today\'s lookups used up, the network check is not called and the note says when the names come', async function () {
  var st = stubs({ fcc: { keySet: true, left: 0 } }), whole = await G.run(SITE, st.deps, { now: NOW });
  assert.equal(st.calls.network.length, 0); assert.equal(whole.fiber.carriersStatus, 'limit'); assert.ok(/used up/.test(whole.fiber.carriersNote)); assert.equal(st.calls.hosting.length, 1);
  st = stubs({ fcc: { keySet: true, left: 12 }, network: function () { return Promise.resolve(networkRead()); } });
  whole = await G.run(SITE, st.deps, { now: NOW });
  assert.equal(whole.fccSpent, true); assert.deepEqual(whole.fiber.carriers, ['Lumen', 'Comcast Business']);
  st = stubs(); whole = await G.run(SITE, st.deps, { now: NOW });
  assert.equal(whole.fccSpent, false, 'no key: no FCC lookup is spent'); assert.equal(st.calls.network.length, 1);
  assert.equal(G.FCC_DAILY_CAP < 100, true, 'under the FCC’s 100 a day');
});

test('G07 the in-process call: the handler\'s own answer, a thrown error as an answer, a deadline as a 504', async function () {
  var ok = await G.invoke(function (req, res) { res.status(200).json({ hi: req.body.x }); }, { body: { x: 1 } }, 1000);
  assert.deepEqual(ok, { status: 200, body: { hi: 1 } });
  var thrown = await G.invoke(function () { var e = new Error('No'); e.status = 403; throw e; }, {}, 1000);
  assert.equal(thrown.status, 403); assert.equal(thrown.body.error, 'No');
  var rejected = await G.invoke(function () { return Promise.reject(Object.assign(new Error('Plan'), { status: 402 })); }, {}, 1000);
  assert.equal(rejected.status, 402);
  var slow = await G.invoke(function () { return new Promise(function () {}); }, {}, 20);
  assert.equal(slow.status, 504);
});

test('G08 it lands through the diligence\'s own rule, and it reads nothing it must not: no fabricated fiber layer, no licensed geometry, no key', async function () {
  var whole = await G.run(SITE, stubs({ network: function () { return Promise.resolve(networkRead()); } }).deps, { now: NOW });
  var cfg = D.normalizeConfig(null), r = D.change(null, 'screen', { screen: whole }, { site: SITE, config: cfg, now: NOW, by: 'thomas@solelacapital.com', canEdit: true });
  assert.deepEqual(r.event.moved.sort(), ['fiber', 'interconnection', 'power']);
  assert.deepEqual(r.diligence.gates.fiber.value.carriers, ['Lumen', 'Comcast Business']); assert.equal(r.diligence.gates.interconnection.value.utility, 'ComEd');
  var code = SRC.replace(/\/\*[\s\S]*?\*\//g, '');
  ['geodataviewer', 'fiber_verified', 'fiber_estimated', 'll_backbone', 'FIBER_VENDOR', 'FCC_BB_KEY', 'process.env', 'fetch(', 'require(\'https\')', 'require(\'http\')'].forEach(function (w) { assert.ok(code.indexOf(w) < 0, 'grid-screen reads ' + w); });
  assert.deepEqual(code.match(/require\([^)]*\)/g), ["require('../utility-rates')", "require('../../../omega-iso-market.js')"],
    'the handlers are handed in; the library requires only the rate book and the pure, keyless market resolver');
  assert.ok(whole.market && whole.market.iso === 'pjm' && whole.market.basis === 'utility', 'the screen resolves the market off the serving utility (ComEd → PJM)');
  assert.ok(SRC.indexOf('© 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.') > 0);
});

(async function () {
  for (var i = 0; i < queue.length; i++) {
    try { await queue[i][1](); passed++; console.log('PASS ' + queue[i][0]); }
    catch (e) { failed++; console.log('FAIL ' + queue[i][0] + '\n     ' + (e && e.stack || e).split('\n').slice(0, 4).join('\n     ')); }
  }
  console.log('grid screen: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
