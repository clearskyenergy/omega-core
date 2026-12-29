/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   tfeasibility.js — the Feasibility 0 study (the go / no-go) and the Feasibility 1 deck (the PowerPoint): the composer's
   decisions, the deck's slides, the file the writer makes, and the door that gathers the readings. */
'use strict';
var path = require('path'), ROOT = path.join(__dirname, '..', '..');
var F = require(path.join(ROOT, 'api/_lib/feasibility.js'));
var BF = require(path.join(ROOT, 'scripts/_lib/bess-fixtures.js'));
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
ok('it is called the Feasibility 0 study', r.title === 'Feasibility 0 study' && r.level === 0);
ok('a battery, compute, and the two together', r.decisions.length === 3 && dec(r, 'bess') && dec(r, 'compute') && dec(r, 'together'));
ok('the battery is the primary case, for the Voltus program', dec(r, 'bess').primary === true && dec(r, 'bess').program === 'Voltus' && r.decisions[0].key === 'bess');
ok('battery goes on with conditions', dec(r, 'bess').decision === 'conditions' && /Feasibility 1/.test(dec(r, 'bess').words), dec(r, 'bess'));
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
ok('a flood hazard zone is a condition on both', fl.decisions.slice(0, 2).every(function (d) { return /flood zone AE/.test(d.conditions.join(' ')); }));
var nf = F.compose({ card: CARD, screen: Object.assign({}, SCREEN, { fiber: Object.assign({}, SCREEN.fiber, { verdict: 'unlikely' }) }), water: WATER, parcel: PARCEL });
ok('unlikely fiber is said as the hard gate for compute', /UNLIKELY/.test(dec(nf, 'compute').conditions.join(' ')) && !/UNLIKELY/.test(dec(nf, 'bess').conditions.join(' ')));
var np = F.compose({ card: CARD, screen: SCREEN, water: WATER, parcel: { ok: false, reason: 'no parcel layer here' } });
ok('a parcel miss says why', /no parcel layer here/.test(np.sections[1].note) && np.notRead.length === 1);

/* 4b. the two together, the battery first */
var tg = dec(r, 'together');
ok('together: the sizer\'s 500 kW battery first, then the largest unit on what it leaves (150 kW of IT on 400 kW)', tg.decision === 'conditions' && tg.batteryKw === 500 && tg.batterySized === true && tg.unitItKw === 150 && tg.meterKw === 195, tg);
ok('the recommendation is the battery with compute beside it', r.recommendation.key === 'together' && /Voltus/.test(r.recommendation.text) && /Feasibility 1/.test(r.recommendation.words), r.recommendation);
var un = F.compose({ card: { state: 'OH' }, screen: { hosting: { coverage: 'read', loadKw: 900, storageKw: 1200 }, errors: [] } });
ok('no battery sized: the largest unit that leaves the battery its floor', dec(un, 'together').unitItKw === 500 && dec(un, 'together').batteryKw === 250 && dec(un, 'together').batterySized === false, dec(un, 'together'));
var big = F.compose({ card: { state: 'OH', size: { kw: 850, kwh: 3400 } }, screen: { hosting: { coverage: 'read', loadKw: 900, storageKw: 1200 }, errors: [] } });
ok('a battery that takes the circuit: together is a no-go, the battery alone goes on', dec(big, 'together').decision === 'no-go' && big.recommendation.key === 'bess' && /battery comes first/.test(big.recommendation.text), big.recommendation);
ok('150 kW of load: one or the other, the battery first', dec(F.compose({ card: { state: 'OH' }, screen: { hosting: { coverage: 'read', loadKw: 150, storageKw: 400 }, errors: [] } }), 'together').decision === 'no-go');
ok('no battery, compute alone: said as the primary case failing', /primary case/.test(F.compose({ card: { state: 'OH' }, screen: { hosting: { coverage: 'read', loadKw: 900, storageKw: 50 }, errors: [] } }).recommendation.text));
ok('battery unread is never a go', un && F.compose({ card: { state: 'OH' } }).recommendation.decision === 'unread');
ok('nothing read: together is not enough read', dec(e, 'together').decision === 'unread');

/* 4c. the presentation: the summary, the review, the gaps, the aerials */
ok('the executive summary: objective, analysis, strengths, challenges, a recommendation', r.summary.objective.length === 2 && r.summary.analysis.length >= 6 && r.summary.strengths.length >= 3 && r.summary.challenges.length >= 1 && r.summary.recommendation === r.recommendation.text);
ok('the site review says what a Feasibility 0 does not read', ['Wetlands', 'Topography', 'Site access', 'National Risk Index'].every(function (l) { return r.review.some(function (x) { return x.label === l && x.value === 'Not read' && /Feasibility 0/.test(x.note); }); }));
ok('the data gaps name who produces each', r.gaps.length >= 9 && r.gaps.every(function (g) { return g.item && g.why && g.who; }));
var at = F.compose({ card: Object.assign({ lat: 40, lon: -83 }, CARD), screen: SCREEN, water: WATER, parcel: PARCEL, ring: [[40.0005, -83.0005], [40.0005, -82.9995], [39.9995, -82.9995], [39.9995, -83.0005]],
  atlas: { radiusKm: 25, substations: [{ name: 'Hilltop', voltageKv: 138, lat: 40.01, lng: -83.01, distanceKm: 1.4 }], lines: [{ voltageKv: 138, distanceKm: 1, name: 'AEP' }, { voltageKv: -999999, distanceKm: 0.2 }], pipelines: [{ gas: true, distanceKm: 3.2, diameterIn: 12, operator: 'Gas Co' }, { gas: false, distanceKm: 1 }] },
  space: { ok: true, lotSqFt: 108900, buildings: { read: true, count: 1, sqFt: 42000 }, clear: { sqFt: 38000, rect: { wFt: 180, dFt: 90 } }, setbackFt: 10, buildingClearFt: 10, padFt: { w: 60, d: 50 }, fits: true } });
ok('gas is the mapped pipeline, said as mapped; a liquids line is not gas', /12 in gas pipeline, Gas Co, 2 mi/.test(JSON.stringify(at.infra[2])) && /OpenStreetMap/.test(JSON.stringify(at.infra[2])) && at.facts.gas.length === 1);
ok('a line with no voltage on record is left out', at.facts.lines.length === 1 && at.facts.lines[0].kv === 138);
ok('no pipeline mapped is never "no gas"', /not evidence none exists/.test(JSON.stringify(F.compose({ card: CARD, atlas: { pipelines: [], lines: [] } }).infra[2])) && /Not read/.test(JSON.stringify(F.compose({ card: CARD }).infra[2])));
ok('the lot is measured and the pad judged', /fits that clear ground/.test(at.testfit.constraints[0]) && at.facts.spaceFits === true && /Space:/.test(dec(at, 'compute').conditions.join(' ')));
ok('the site aerial carries the lot line and the pin inside the picture', at.maps.site.lot.length === 4 && at.maps.site.lot.every(function (p) { return p[0] > 0 && p[0] < 1 && p[1] > 0 && p[1] < 1; }) && /server\.arcgisonline\.com/.test(at.maps.site.url) && /Esri/.test(at.maps.site.credit));
ok('the regional aerial marks the substation', at.maps.region.marks.length === 1 && /138 kV substation/.test(at.maps.region.marks[0].label));
ok('no point: no map', F.compose({ card: { state: 'OH' } }).maps === null);

/* 4d. the Feasibility 1 deck: the scope of work's slides, from the same readings */
var DK = require(path.join(ROOT, 'api/_lib/feasibility-deck.js')), PX = require(path.join(ROOT, 'api/_lib/pptx.js'));
var s1 = F.compose({ level: 1, now: '2026-12-14T00:00:00Z', card: Object.assign({ lat: 40, lon: -83 }, CARD), screen: SCREEN, water: WATER, parcel: PARCEL, ring: [[40.0005, -83.0005], [40.0005, -82.9995], [39.9995, -82.9995], [39.9995, -83.0005]], atlas: { pipelines: [], lines: [] } });
ok('level 1 is the Feasibility 1 study, and goes on to Feasibility 2', s1.title === 'Feasibility 1 study' && /Feasibility 2/.test(dec(s1, 'bess').words));
var deck = DK.slides(s1, { brand: 'Test Capital', preparedFor: 'Client Co' }), all = JSON.stringify(deck);
function has(t) { return all.indexOf(t) >= 0; }
ok('the scope of work is on the slides', ['Executive Summary', 'Go / No-go', 'Opportunities and Constraints', 'Site Review', 'Concept Master Plan: Indicative Test Fit', 'Use Case Evaluation', 'Risks and Data Gaps', 'What Is Possible: Basis of Design', 'Buyers, End Users and Customers', 'Monetisation Model and Off-ramps',
  'Power Story: What the Grid Shows', 'Power Story: Natural Gas Feasibility', 'Power Story: Preliminary Load Ramp', 'Permitting Plan and Sequence', 'Path to Power: First and Last kW Ready for Service', 'Business Case, Next Steps and Investment Tranches', 'Data Room Index', 'Feasibility Disclaimer'].every(has), deck.slides.length);
ok('the brand is the workspace\'s, the recommendations its own, and no other firm is named', has('Test Capital recommendations') && has('Prepared for: Client Co') && !/blackbird|clearsky|omega/i.test(all));
ok('what only people can produce is marked to develop, never invented', has('To develop in Feasibility 1') && !/\$[0-9]/.test(all.replace(/\$900,000/g, '')));
var d1 = DK.designOf(s1), rp = DK.rampOf(s1, d1);
ok('the design carried forward is the recommendation\'s: the 500 kW battery and 150 kW of IT', d1.batteryKw === 500 && d1.batterySized && d1.computeItKw === 150 && d1.computeMeterKw === 195, d1);
ok('the load ramp: the battery, then the unit, against the published free load', rp.steps.length === 2 && rp.steps[0].cumKw === 500 && rp.steps[1].cumKw === 695 && rp.steps[1].share === 77 && rp.freeKw === 900, rp);
ok('every duration is a planning assumption, said', has('planning assumption') && DK.PLAN.every(function (p) { return p.to > p.from; }));
ok('the gas demand is the unit\'s at the printed heat rate', has('42.1 MMBtu a day') && has('9,000 Btu per kWh'));
ok('the test fit carries the lot line and blocks to scale', deck.slides.some(function (sl) { return sl.els.some(function (x) { return x.t === 'poly' && x.pts.length === 4; }) && sl.els.some(function (x) { return /to scale, move me/.test(x.name || ''); }); }));
var nogo = DK.slides(F.compose({ level: 1, card: { state: 'OH', circuit: { freeKw: 50 } } }), {});
ok('a no-go and an unread site still make a deck', nogo.slides.length >= 20 && DK.slides(F.compose({ level: 1, card: {} }), {}).slides.length >= 20 && /No load ramp/.test(JSON.stringify(nogo)));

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
    water: function () { return Promise.resolve({ whole: true, system: WATER.system, flood: WATER.flood, surface: WATER.surface, sources: { system: 'EPA', flood: 'FEMA', surface: 'USGS' } }); },
    /* what stands on and around the lot (site-vicinity.js): a stand-in, so this test never reaches a network */
    vicinity: function (lat, lng, opts, deadline) { seen.vicinity = { lat: lat, lng: lng, ring: opts && opts.ring, built: opts && opts.built, deadline: deadline }; return Promise.resolve(BF.vicinity()); }
  }, seen = {};
  var out = await H.readFeasibility(null, 'x.example', 0, { lat: 40, lng: -83, card: { address: '1 Main St', state: 'OH', city: 'Columbus' } }, caller, { headers: {} }, deps);
  var s = out.study;
  ok('the door answers a study', s && s.title === 'Feasibility 0 study' && !out.deck);
  ok('the utility and the capacity come from the hosting door', /AEP Ohio/.test(JSON.stringify(s.sections[0])) && dec(s, 'compute').freeKw === 900);
  ok('fiber and water are in it', /Carrier A/.test(JSON.stringify(s.sections[3])) && /City Water/.test(JSON.stringify(s.sections[4])));
  ok('the market is resolved', s.sections[0].rows.some(function (x) { return x.label === 'Wholesale market' && x.value !== 'Not read'; }));
  ok('a parcel that failed is said, and the study still stands', /county layer down/.test(s.sections[1].note) && s.decisions.length === 3);
  var bad = null; try { await H.readFeasibility(null, 'x.example', 0, { card: {} }, caller, { headers: {} }, deps); } catch (err) { bad = err; }
  ok('no point is refused', bad && bad.status === 400);
  /* 5b. what stands around the lot is read beside the engines, on the same clock, and the gates ride every study */
  ok('the vicinity is asked at the point, with the lot and the buildings as promises and a deadline inside the function\'s limit',
    seen.vicinity && seen.vicinity.lat === 40 && typeof seen.vicinity.ring.then === 'function' && typeof seen.vicinity.built.then === 'function' && seen.vicinity.deadline > Date.now() && seen.vicinity.deadline < Date.now() + 60000);
  ok('every study carries the gates', s.qualification && s.qualification.gates.length === 3 && s.qualification.gates[0].checks.length === 15 && s.scope === 'all');
  ok('the review answers wetlands, topography and access from what was read', s.review.filter(function (x) { return /^(Wetlands|Topography|Site access)$/.test(x.label) && x.value !== 'Not read'; }).length === 3, s.review);
  var down = await H.readFeasibility(null, 'x.example', 0, { lat: 40, lng: -83, card: { address: '1 Main St', state: 'OH' } }, caller, { headers: {} }, Object.assign({}, deps, { vicinity: function () { return Promise.reject(new Error('the mirror is down')); } }));
  ok('a vicinity that fails is said and never fails the study', down.study.decisions.length === 3 && /around the lot: the mirror is down/.test(down.study.notRead.join(' | ')), down.study.notRead);
  /* 5c. the battery's own study: scope bess */
  var bdeps = Object.assign({}, deps, { hosting: function () { return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { display: 'ComEd', key: 'comed' }, best: { loadKw: 2800, storageKw: 3500, id: 'W4512' } } }); },
    parcel: function () { return Promise.resolve({ status: 200, body: { ok: true, ring: BF.ring(), apn: '11-05-100-001', acres: 2.75, county: 'Kane', owner: 'Stand-in Farms LLC', source: 'county' } }); },
    structures: function (ring) { seen.structures = ring; return Promise.resolve({ ok: true, list: [], near: [], partial: false, padFt: 300, source: 'test' }); } });
  var ob = await H.readFeasibility(null, 'x.example', 0, { scope: 'bess', lat: BF.LAT, lng: BF.LNG, card: BF.card() }, caller, { headers: {} }, bdeps), sb = ob.study, q = sb.qualification;
  ok('scope bess is the battery\'s own study', sb.scope === 'bess' && sb.title === 'Battery Feasibility 0 study' && sb.decisions.length === 1 && sb.decisions[0].key === 'bess' && sb.next === 'Gate 1');
  ok('its headline is the gate\'s verdict, never a plain Go', sb.recommendation.words === 'Conditional Go' && sb.recommendation.decision === 'conditions' && sb.decisions[0].gate.key === 'conditional' && !/^Go$/.test(sb.recommendation.words));
  ok('fiber is not a battery\'s section, gap or challenge', sb.sections.every(function (x) { return x.key !== 'fiber'; }) && sb.infra.every(function (x) { return x.key !== 'fiber'; }) && !/fiber/i.test(JSON.stringify([sb.gaps, sb.summary.challenges])));
  ok('the lot was measured at the statute\'s setbacks where one applies', q.design.statute && /5-12024/.test(q.design.statute.cite) && q.design.fitStatute != null && q.design.fitStatute < q.design.fit, q.design);
  ok('the buildings were read once, for the lot', Array.isArray(seen.structures) && seen.structures.length === 4);
  ok('the county is the Census\'s, by FIPS', q.jurisdiction.countyFips === '17089' && q.jurisdiction.type === 'unincorporated');
  ok('the board\'s row is ready', q.crm.header.length === q.crm.row.length && q.crm.header.length > 50 && q.crm.group === 'g1');
  var ol = await H.readFeasibility(null, 'x.example', 0, { scope: 'bess', level: 1, lat: BF.LAT, lng: BF.LNG, card: BF.card() }, caller, { headers: {} }, Object.assign({}, bdeps, { image: function () { return Promise.reject(new Error('down')); } }));
  ok('the battery\'s own study is a Feasibility 0: a level 1 keeps all three cases', ol.study.scope === 'all' && ol.study.decisions.length === 3 && ol.study.title === 'Feasibility 1 study');
  /* 6. the same door at level 1 answers the PowerPoint file */
  /* MANY CIRCUITS AT ONE POINT (2026-12-29, 6100 S King Dr: a No-Go printed beside a card showing 560 kW free). The figures are ComEd's own for that
     address on the day: twelve circuits, the door ranking them for the side it is asked about. The battery is judged on ITS circuit, never on the
     one with the most load. */
  var KING = [['Z13786', 950, 0, 0], ['Z13765', 910, 0, 0], ['Z13731', 560, 1350, 560], ['Z13755', 550, 1185, 550], ['Z13747', 100, 788, 100]];
  var kc1 = { uid: 'king1', email: 'k1@x.example', orgId: 'x.example' }, kc2 = { uid: 'king2', email: 'k2@x.example', orgId: 'x.example' };   /* the study is six a minute a person */
  var kingAsked = [], kingDoor = function (x) {
    kingAsked.push(x.mode);
    var cc = KING.map(function (k) { return { id: k[0], substation: 'S0667', loadKw: k[1], genKw: k[2], storageKw: k[3], queuedKw: x.mode === 'storage' ? 0 : null, basis: x.mode }; });
    cc.sort(function (a, b) { return x.mode === 'storage' ? b.storageKw - a.storageKw : b.loadKw - a.loadKw; });
    return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { display: 'ComEd', key: 'comed' }, circuits: cc, best: 0 } });
  };
  var kd = Object.assign({}, deps, { hosting: kingDoor }), kcard = function (id) { return { address: '6100 S King Dr', state: 'IL', city: 'Chicago', circuit: { id: id, substation: 'S0667', freeKw: 560 } }; };
  var king = (await H.readFeasibility(null, 'x.example', 0, { scope: 'bess', lat: 41.78383, lng: -87.61579, card: kcard('Z13731') }, kc1, { headers: {} }, kd)).study, kcap = king.qualification.gates[0].checks[0];
  ok('the door is asked for the battery\'s side and for the load side, apart', kingAsked.slice().sort().join() === 'load,storage', kingAsked.slice());
  ok('the battery is judged on the card\'s circuit: 560 kW, never the 0 kW of the circuit with the most load', king.facts.circuit === 'Z13731' && king.facts.storageKw === 560 && king.recommendation.decision !== 'no-go' && kcap.status === 'pass' && /560 kW free for storage · circuit Z13731/.test(kcap.value) && /queue 0 kW/.test(kcap.value), [king.facts, king.recommendation.decision, kcap.value]);
  ok('the load figure names the other circuit it was read on, and the count of circuits is said', king.facts.loadKw === 950 && king.facts.loadCircuit === 'Z13786' && king.facts.sharedLoadKw === 560 && /circuit Z13786[^.]*950 kW free for load/.test(JSON.stringify(king.summary)) && /publishes 5 circuits at this point; the battery is read on Z13731, the circuit on the site's card/.test(JSON.stringify(king.summary)));
  ok('no sentence gives the battery\'s circuit the other circuit\'s load, or the other way round', !/Z13786 shows 0 kW free for storage and 950/.test(JSON.stringify(king)) && !/Z13731 shows 560 kW free for storage and 950/.test(JSON.stringify(king)));
  ok('the county is named once ("Cook County County" was on a cover)', F.compose({ card: { state: 'IL', county: 'Cook County' } }).site.county === 'Cook');
  var king2 = (await H.readFeasibility(null, 'x.example', 0, { scope: 'bess', lat: 41.78383, lng: -87.61579, card: kcard('') }, kc1, { headers: {} }, kd)).study;
  ok('with no circuit on the card, the battery is read on the circuit with the most for storage', king2.facts.circuit === 'Z13731' && king2.facts.storageKw === 560 && /the one with the most free for storage/.test(JSON.stringify(king2.summary)));
  var king3 = (await H.readFeasibility(null, 'x.example', 0, { scope: 'bess', lat: 41.78383, lng: -87.61579, card: kcard('Z13747') }, kc1, { headers: {} }, kd)).study;
  ok('the card\'s circuit is the one judged, whatever the others show (Z13747: 100 kW, at the floor)', king3.facts.circuit === 'Z13747' && king3.facts.storageKw === 100, king3.facts);
  var king4 = (await H.readFeasibility(null, 'x.example', 0, { scope: 'bess', lat: 41.78383, lng: -87.61579, card: kcard('Z99999') }, kc1, { headers: {} }, kd)).study;
  ok('a card circuit the utility no longer publishes there is said, and the battery read on the best one', king4.facts.circuit === 'Z13731' && /The card names circuit Z99999, which the utility did not publish at this point/.test(JSON.stringify(king4)));
  var kingAll = (await H.readFeasibility(null, 'x.example', 0, { lat: 41.78383, lng: -87.61579, card: Object.assign(kcard('Z13731'), { size: { kw: 400, kwh: 1600 } }) }, kc1, { headers: {} }, kd)).study;
  ok('compute alone stands on the circuit with the most load, named; the two together are counted on the battery\'s circuit', /Circuit Z13786 shows 950 kW of load free/.test(dec(kingAll, 'compute').reasons[0]) && /leaves 160 kW of the 560 kW of load free/.test(dec(kingAll, 'together').reasons.join(' ')), [dec(kingAll, 'compute').reasons, dec(kingAll, 'together').reasons]);
  var kdown = Object.assign({}, deps, { hosting: function (x) { return x.mode === 'storage' ? Promise.reject(new Error('timed out')) : kingDoor(x); } });
  var king5 = (await H.readFeasibility(null, 'x.example', 0, { scope: 'bess', lat: 41.78383, lng: -87.61579, card: kcard('Z13731') }, kc2, { headers: {} }, kdown)).study;
  ok('the storage ask failing: the battery is still judged on the card\'s circuit, never on the one with the most load', king5.facts.circuit === 'Z13731' && king5.facts.storageKw === 560 && king5.recommendation.decision !== 'no-go', king5.facts);
  var king6 = (await H.readFeasibility(null, 'x.example', 0, { scope: 'bess', lat: 41.78383, lng: -87.61579, card: kcard('') }, kc2, { headers: {} }, kdown)).study;
  ok('and with no circuit on the card, on the one with the most for storage', king6.facts.circuit === 'Z13731' && king6.facts.storageKw === 560, king6.facts);
  var JSZip = require(path.join(ROOT, 'vendor/screening-jszip.min.js')), asked = [];
  var deps1 = Object.assign({}, deps, { parcel: function () { return Promise.resolve({ status: 200, body: { ok: true, ring: [[40.0005, -83.0005], [40.0005, -82.9995], [39.9995, -82.9995], [39.9995, -83.0005]], apn: '010-1', acres: 2.5, county: 'Franklin', source: 'county' } }); },
    structures: function () { return Promise.resolve({ ok: true, list: [], source: 'test' }); },
    image: function (url) { asked.push(url); return asked.length === 1 ? Promise.resolve(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64')) : Promise.reject(new Error('down')); } });
  var o1 = await H.readFeasibility(null, 'x.example', 0, { level: 1, lat: 40, lng: -83, brand: 'Test <b>Capital', card: { address: '1 Main St', state: 'OH', city: 'Columbus' } }, caller, { headers: {} }, deps1);
  ok('level 1 answers the study and a .pptx', o1.study.title === 'Feasibility 1 study' && o1.deck && /\.pptx$/.test(o1.deck.name) && o1.deck.slides >= 20 && o1.deck.base64.length > 20000, o1.deck && o1.deck.name);
  ok('the lot was measured while its outline was in hand', o1.study.maps.site.lot.length === 4 && /sq ft is clear/.test(o1.study.testfit.constraints[0]), o1.study.testfit.constraints);
  ok('both aerials were asked for tile by tile; one that fails never fails the deck', asked.length === o1.study.maps.site.tiles.length + o1.study.maps.region.tiles.length && asked.every(function (u) { return /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/\d+\/\d+\/\d+$/.test(u); }), asked.length);
  var tl = o1.study.maps.site.tiles, cover = function (a, lo, hi) { return Math.min.apply(null, tl.map(function (t) { return t[a]; })) <= lo && Math.max.apply(null, tl.map(function (t) { return t[a] + t[a === 'x' ? 'w' : 'h']; })) >= hi; };
  ok('the tiles cover the whole frame, and there are few of them', tl.length >= 4 && tl.length <= 30 && cover('x', 0, 1) && cover('y', 0, 1), tl.length);
  var z19 = F.mapFrame(41.8781, -87.6298, 70).tiles[0].url.match(/tile\/(\d+)\/(\d+)\/(\d+)$/);
  ok('a tile is named level / row / column, as the satellite map names it (Chicago at 19 is row 1948xx, column 1345xx)', z19[1] === '19' && /^1948\d\d$/.test(z19[2]) && /^1345\d\d$/.test(z19[3]), z19[0]);
  var zip = await JSZip.loadAsync(Buffer.from(o1.deck.base64, 'base64')), names = Object.keys(zip.files);
  ok('the file is a PowerPoint package: presentation, master, layout, theme, a slide part per slide', ['[Content_Types].xml', 'ppt/presentation.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/theme/theme1.xml'].every(function (n) { return names.indexOf(n) >= 0; }) && names.filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); }).length === o1.deck.slides);
  ok('the aerial that loaded is inside the file', names.filter(function (n) { return /^ppt\/media\/image\d+\.jpg$/.test(n); }).length === 1);
  var x1 = await zip.file('ppt/slides/slide1.xml').async('string');
  ok('the cover wears the brand as text, markup stripped', /Test\s+b\s*Capital/.test(x1) && !/<b>Capital/.test(x1));
  var bad1 = false;
  for (var i = 0; i < names.length; i++) if (/\.(xml|rels)$/.test(names[i])) { var xml = await zip.file(names[i]).async('string'); if (!/^<\?xml/.test(xml) || /[\u0000-\u0008]/.test(xml) || (xml.match(/</g) || []).length !== (xml.match(/>/g) || []).length) bad1 = true; }
  ok('every part is XML with its brackets balanced', !bad1);
  /* the aerial carried in the page: only the study's own tile addresses are read, a tile that fails is left out */
  var T0 = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/', askedA = [];
  var ae = await H.readAerial({ tiles: [T0 + '15/1/2', T0 + '15/1/2', T0 + '15/1/3', 'https://evil.example/tile/1/2/3', T0 + '15/1/2?x=1', 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=1', null] },
    { image: function (u) { askedA.push(u); return /\/3$/.test(u) ? Promise.reject(new Error('down')) : Promise.resolve(Buffer.from('jpeg')); } });
  ok('the aerial door reads only the satellite map\'s tiles, once each, and leaves out one that fails', askedA.length === 2 && Object.keys(ae.tiles).length === 1 && ae.tiles[T0 + '15/1/2'] === Buffer.from('jpeg').toString('base64'), [askedA, ae]);
  var many = []; for (var q = 0; q < 90; q++) many.push(T0 + '15/7/' + q);
  ok('sixty tiles a call', Object.keys((await H.readAerial({ tiles: many }, { image: function () { return Promise.resolve(Buffer.from('j')); } })).tiles).length === 60);
  var pageSrc = require('fs').readFileSync(path.join(ROOT, 'clearsky-sitefinder.html'), 'utf8');
  ok('a photograph that was not read says why on the study itself', /maps\.photo = \{ asked: tiles\.length/.test(pageSrc) && /pieces read/.test(pageSrc));
  ok('the page writes the tiles into the study before it is drawn, and the map box needs no aspect-ratio', /feasPhotos\(d\.study, org\)\.then\(function \(\) \{ end\(feasHtml\(/.test(pageSrc) && /\.map\{[^}]*padding-top:75%/.test(pageSrc) && !/\.map\{[^}]*aspect-ratio/.test(pageSrc));
  var empty = null; try { await PX.build({ slides: [] }); } catch (err) { empty = err; }
  ok('an empty deck is refused', !!empty);
  console.log('tfeasibility: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(function (err) { console.log('FAIL', err && err.stack || err); process.exit(1); });
