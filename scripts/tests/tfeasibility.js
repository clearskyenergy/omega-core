/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   tfeasibility.js — the Feasibility 1 study: the composer's decisions and the door that gathers the readings. */
'use strict';
var path = require('path'), ROOT = path.join(__dirname, '..', '..');
var F = require(path.join(ROOT, 'api/_lib/feasibility.js'));
var pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); } }
function dec(r, k) { return r.decisions.filter(function (d) { return d.key === k; })[0]; }

var SCREEN = { power: { substation: 'Hilltop', kv: 138, distanceMi: 1.2, owner: 'AEP' }, utility: { name: 'AEP Ohio', basis: 'territory' }, market: { iso: 'PJM', label: 'PJM', words: 'capacity market' },
  hosting: { coverage: 'read', loadKw: 900, storageKw: 1200, circuit: 'F12', substation: 'Hilltop' }, fiber: { verdict: 'likely', carriers: ['Carrier A'], carriersRead: true, route: { operator: 'Route Co', mi: 0.4 }, lateralMi: 0.4 }, errors: [] };
var WATER = { system: { status: 'read', name: 'City Water', pwsid: 'OH1' }, flood: { status: 'read', zone: 'X', sfha: false, words: 'outside the mapped floodplain' }, surface: { status: 'read', name: 'Creek', distanceM: 900 } };
var PARCEL = { ok: true, apn: '010-1', acres: 2.5, zoning: 'M-1', county: 'Franklin', owner: 'Owner LLC', source: 'county' };
var CARD = { address: '1 Main St, Columbus, OH', state: 'OH', city: 'Columbus', size: { kw: 500, kwh: 2000 }, costs: [{ label: 'Asking', value: '$900,000' }] };

/* 1. a site with everything read: both go on, never a bare "Go" */
var r = F.compose({ now: '2026-12-10T00:00:00Z', card: CARD, screen: SCREEN, water: WATER, parcel: PARCEL });
ok('it is called the Feasibility 1 study', r.title === 'Feasibility 1 study');
ok('a battery section and a compute section', r.decisions.length === 2 && dec(r, 'bess') && dec(r, 'compute'));
ok('battery goes on with conditions', dec(r, 'bess').decision === 'conditions' && /Feasibility 2/.test(dec(r, 'bess').words), dec(r, 'bess'));
ok('compute goes on with conditions', dec(r, 'compute').decision === 'conditions');
ok('no decision is a plain go', r.decisions.every(function (d) { return d.decision !== 'go'; }));
ok('compute names the largest unit that fits: 500 kW of IT on 900 kW', dec(r, 'compute').unitItKw === 500 && dec(r, 'compute').meterKw === 650, dec(r, 'compute'));
ok('the battery uses the storage figure', dec(r, 'bess').freeKw === 1200);
ok('the sizer\'s battery is named', /500 kW \/ 2,000 kWh/.test(dec(r, 'bess').reasons.join(' ')));
var keys = r.sections.map(function (s) { return s.key; });
ok('the sections: power, parcel, AHJ and permitting, fiber, water, costs', keys.join() === 'power,parcel,ahj,fiber,water,costs', keys);
ok('each decision carries its checklist', dec(r, 'bess').checklist && dec(r, 'compute').checklist && dec(r, 'compute').checklist.sections.length >= 3);
ok('the parcel section never invents an owner', r.sections[1].rows.some(function (x) { return x.label === 'Owner of record' && x.value === 'Owner LLC'; }));
ok('the card\'s costs are printed', r.sections[5].rows[0].value === '$900,000');
ok('nothing is listed as not read', r.notRead.length === 0, r.notRead);

/* 2. nothing read: no decision, said */
var e = F.compose({ card: { state: 'OH' } });
ok('nothing read is "not enough read", never a no-go', e.decisions.every(function (d) { return d.decision === 'unread'; }));
ok('what was not read is listed', e.notRead.length === 3, e.notRead);
ok('a missing value reads Not read', e.sections[0].rows.every(function (x) { return x.value === 'Not read'; }));

/* 3. a figure that was read and is under the floor is a no-go */
var n = F.compose({ card: { state: 'OH', circuit: { freeKw: 50 } } });
ok('50 kW free: no battery, no compute', n.decisions.every(function (d) { return d.decision === 'no-go'; }), n.decisions.map(function (d) { return d.decision; }));
var m = F.compose({ card: { state: 'OH' }, screen: { hosting: { coverage: 'read', loadKw: 90, storageKw: 400 }, errors: [] } });
ok('400 kW of storage and 90 kW of load: a battery, no compute', dec(m, 'bess').decision === 'conditions' && dec(m, 'compute').decision === 'no-go');
ok('the smallest compute unit needs about 98 kW at the meter', /98 kW/.test(dec(m, 'compute').reasons.join(' ')), dec(m, 'compute').reasons);

/* 4. conditions that matter are named */
var fl = F.compose({ card: CARD, screen: SCREEN, water: Object.assign({}, WATER, { flood: { status: 'read', zone: 'AE', sfha: true, words: 'inside' } }), parcel: PARCEL });
ok('a flood hazard zone is a condition on both', fl.decisions.every(function (d) { return /flood zone AE/.test(d.conditions.join(' ')); }));
var nf = F.compose({ card: CARD, screen: Object.assign({}, SCREEN, { fiber: Object.assign({}, SCREEN.fiber, { verdict: 'unlikely' }) }), water: WATER, parcel: PARCEL });
ok('unlikely fiber is said as the hard gate for compute', /UNLIKELY/.test(dec(nf, 'compute').conditions.join(' ')) && !/UNLIKELY/.test(dec(nf, 'bess').conditions.join(' ')));
var np = F.compose({ card: CARD, screen: SCREEN, water: WATER, parcel: { ok: false, reason: 'no parcel layer here' } });
ok('a parcel miss says why', /no parcel layer here/.test(np.sections[1].note) && np.notRead.length === 1);

/* 5. the door: gathers at the point, a part that fails is said and never fails the study */
(async function () {
  /* the door loads the shared auth module, which loads the Firebase SDK: this test reads no database, so a blank stands in where the SDK is not installed */
  var Module = require('module'), load = Module._load;
  Module._load = function (name) { if (name === 'firebase-admin') { try { return load.apply(this, arguments); } catch (e) { return {}; } } return load.apply(this, arguments); };
  var H = require(path.join(ROOT, 'api/site-catalog.js'))._helpers, caller = { uid: 'u1', email: 'a@x.example', orgId: 'x.example' };
  var deps = {
    atlas: function () { return Promise.resolve({ status: 200, body: { lat: 40, lng: -83, substations: [{ name: 'Hilltop', voltageKv: 138, distanceKm: 2 }] } }); },
    hosting: function () { return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { display: 'AEP Ohio', key: 'aep' }, best: { loadKw: 900, storageKw: 1200, id: 'F12' } } }); },
    parcel: function () { return Promise.reject(new Error('county layer down')); },
    network: function () { return Promise.resolve({ status: 200, body: { fcc: { status: 'ok', providers: [{ name: 'Carrier A', down: 1000, up: 1000 }] }, fiber: { verdict: 'likely' } } }); },
    water: function () { return Promise.resolve({ whole: true, system: WATER.system, flood: WATER.flood, surface: WATER.surface, sources: { system: 'EPA', flood: 'FEMA', surface: 'USGS' } }); }
  };
  var out = await H.readFeasibility(null, 'x.example', 0, { lat: 40, lng: -83, card: { address: '1 Main St', state: 'OH', city: 'Columbus' } }, caller, { headers: {} }, deps);
  var s = out.study;
  ok('the door answers a study', s && s.title === 'Feasibility 1 study');
  ok('the utility and the capacity come from the hosting door', /AEP Ohio/.test(JSON.stringify(s.sections[0])) && dec(s, 'compute').freeKw === 900);
  ok('fiber and water are in it', /Carrier A/.test(JSON.stringify(s.sections[3])) && /City Water/.test(JSON.stringify(s.sections[4])));
  ok('the market is resolved', s.sections[0].rows.some(function (x) { return x.label === 'Wholesale market' && x.value !== 'Not read'; }));
  ok('a parcel that failed is said, and the study still stands', /county layer down/.test(s.sections[1].note) && s.decisions.length === 2);
  var bad = null; try { await H.readFeasibility(null, 'x.example', 0, { card: {} }, caller, { headers: {} }, deps); } catch (err) { bad = err; }
  ok('no point is refused', bad && bad.status === 400);
  console.log('tfeasibility: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(function (err) { console.log('FAIL', err && err.stack || err); process.exit(1); });
