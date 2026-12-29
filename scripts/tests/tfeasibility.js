/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   tfeasibility.js — the Feasibility 0 study (the go / no-go) and the Feasibility 1 deck (the PowerPoint): the composer's
   decisions, the deck's slides, the file the writer makes, and the door that gathers the readings. */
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

/* 3b. ON COMED A BATTERY IS JUDGED ON THE LOAD SIDE (2026-12-29, Tommy, of H321 in Albany, 0 kW of net generation capacity
   beside 2,810 kW of net load capacity: "Use net load"). The Site Finder sizes a ComEd battery on the load side
   (listing-circuit.js LOAD_SIZED), so the study judges it there too, and says what the generation side has as a
   condition. Every other utility is judged on its storage figure, as before. */
function comedScreen(h) { return { utility: { name: 'ComEd', key: 'comed', basis: 'territory' }, hosting: Object.assign({ coverage: 'read', queueNetted: false, circuit: 'H321', substation: 'S0662' }, h), errors: [] }; }
function powerRow(st, label) { return st.sections[0].rows.filter(function (x) { return x.label === label; })[0]; }
var h3 = F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 2810, genKw: 0, storageKw: 0, queuedKw: 34 }) }), hb = dec(h3, 'bess');
ok('H321: the battery is judged on its 2,810 kW of load capacity (it was a no-go at 0 kW)', hb.decision === 'conditions' && hb.freeKw === 2810 && hb.sizedOn === 'load', hb);
ok('the reason says which side the figure is', hb.reasons[0] === 'The circuit shows 2,810 kW of load capacity free (the utility\'s published map, read for this study), over the 100 kW floor.', hb.reasons);
ok('and what the generation side has', hb.reasons[1] === 'A battery here is judged on the load side, what it can charge at. The utility publishes no generation capacity on this circuit.', hb.reasons);
ok('export is a condition, named, never a no-go', hb.conditions.indexOf('No generation capacity is free on this circuit: ask the utility what discharging to the grid would take before a design relies on export.') === 1, hb.conditions);
ok('the facts carry both sides and which one the battery is judged on', h3.facts.batteryKw === 2810 && h3.facts.sizedOn === 'load' && h3.facts.genKw === 0 && h3.facts.loadKw === 2810 && h3.facts.storageKw === 0, h3.facts);
ok('the power section says which figure the battery\'s is', powerRow(h3, 'Free for a battery').value === '2,810 kW' && powerRow(h3, 'Free for a battery').note === 'The load side: what a battery can charge at. From the utility\'s published map, read for this study.', powerRow(h3, 'Free for a battery'));
ok('and has a row for the generation side, with its queue', powerRow(h3, 'Generation side').value === '0 kW' && powerRow(h3, 'Generation side').note === '34 kW of generation in the utility\'s queue', powerRow(h3, 'Generation side'));
ok('the summary names it as a strength and the generation side as a challenge', /2,810 kW of load capacity free/.test(h3.summary.strengths[0]) && h3.summary.challenges[0] === 'No generation capacity is free on the circuit: the battery is judged on the load side, and export is the utility\'s answer.', h3.summary);
ok('together: the battery and the unit share the load side', dec(h3, 'together').decision === 'conditions' && dec(h3, 'together').unitItKw === 1000 && dec(h3, 'together').batteryKw === 1510, dec(h3, 'together'));
/* the same reading on another utility's wire: the storage figure decides, as it did */
var ps = F.compose({ card: { state: 'NJ' }, screen: { utility: { name: 'PSE&G', key: 'pseg', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 2810, genKw: 0, storageKw: 0, queuedKw: 34, queueNetted: true, circuit: 'X1' }, errors: [] } });
ok('the same figures from PSE&G: still a no-go at 0 kW', dec(ps, 'bess').decision === 'no-go' && dec(ps, 'bess').freeKw === 0 && dec(ps, 'bess').sizedOn === '' && ps.facts.sizedOn === '' && ps.facts.batteryKw === 0, dec(ps, 'bess'));
ok('and its row is called the storage figure', powerRow(ps, 'Free for a battery').value === '0 kW' && /^The storage figure\./.test(powerRow(ps, 'Free for a battery').note));
ok('an everyday site is unchanged: the storage figure, no word about sides', dec(r, 'bess').sizedOn === '' && r.facts.sizedOn === '' && r.facts.batteryKw === 1200 && !/load side/.test(dec(r, 'bess').reasons.join(' ') + dec(r, 'bess').conditions.join(' ')));
/* the generation side beside the load side: said only where it is under what the battery is judged on */
var roomy = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 1200, genKw: 4000, storageKw: 1200, queuedKw: 500 }) }), 'bess');
ok('generation with room: no export condition', roomy.freeKw === 1200 && !/discharg/.test(roomy.conditions.join(' ')) && /The generation side shows 4,000 kW, with 500 kW of generation in the utility's queue\.$/.test(roomy.reasons[1]), roomy);
var thin = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 1200, genKw: 300, storageKw: 300, queuedKw: 0 }) }), 'bess');
ok('generation under the load side: the gap is the utility\'s answer', thin.freeKw === 1200 && thin.conditions.indexOf('The generation side has 300 kW free, under the 1,200 kW the battery is judged on: discharging to the grid above that is the utility\'s answer.') === 1, thin.conditions);
var qd = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 1500, genKw: 500, storageKw: 500, queuedKw: 600 }) }), 'bess');
ok('a queue that takes the generation side takes nothing off the load side', qd.freeKw === 1500 && qd.conditions.indexOf('No generation capacity is free on this circuit (the utility\'s queue takes what is published): ask the utility what discharging to the grid would take before a design relies on export.') === 1, qd.conditions);
var nog = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 900, storageKw: 900 }) }), 'bess');
ok('a generation side that was not read is said as not read, never as none', nog.freeKw === 900 && /The generation side was not read\.$/.test(nog.reasons[1]) && nog.conditions.indexOf('The generation side of the circuit was not read: ask the utility what the battery may discharge to the grid.') === 1, nog);
var tiny = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 40, genKw: 900, storageKw: 40 }) }), 'bess');
ok('40 kW of load capacity is a no-go, in those words', tiny.decision === 'no-go' && tiny.reasons[0] === 'The circuit shows 40 kW of load capacity free, under the 100 kW floor for a commercial battery.', tiny.reasons);
var w9 = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 0, genKw: 232, storageKw: 232 }) }), 'bess');
ok('no load capacity is a no-go whatever the both-ways figure says (ComEd\'s W109)', w9.decision === 'no-go' && w9.freeKw === 0, w9);
var blank = F.compose({ card: { state: 'IL' }, screen: comedScreen({ genKw: 400, storageKw: 400, queuedKw: 0 }) });
ok('ComEd with no load side published: the storage figure, and nothing claimed about the load side', dec(blank, 'bess').freeKw === 400 && dec(blank, 'bess').sizedOn === '' && blank.facts.sizedOn === '', dec(blank, 'bess'));
/* the utility's map did not answer for the study: the card's own word stands, and its figure is never read as a storage figure */
var oc = F.compose({ card: { state: 'IL', circuit: { id: 'H321', freeKw: 2810, sizedOn: 'load', genKw: 0, queuedKw: 34 } } }), ocb = dec(oc, 'bess');
ok('the card says its figure is the load side: judged there, from the card', ocb.freeKw === 2810 && ocb.sizedOn === 'load' && ocb.reasons[0] === 'The circuit shows 2,810 kW of load capacity free (the circuit reading on the site\'s card), over the 100 kW floor.' && oc.facts.storageKw == null && oc.facts.genKw === 0, ocb);
ok('with the generation side the card carries', ocb.conditions.indexOf('No generation capacity is free on this circuit: ask the utility what discharging to the grid would take before a design relies on export.') === 1, ocb.conditions);
var ocn = dec(F.compose({ card: { state: 'IL', circuit: { id: 'B1', freeKw: 600, sizedOn: 'load' } } }), 'bess');
ok('a card that carries no generation side says it was not read', ocn.freeKw === 600 && ocn.conditions.indexOf('The generation side of the circuit was not read: ask the utility what the battery may discharge to the grid.') === 1, ocn.conditions);
var both = F.compose({ card: { state: 'IL', circuit: { freeKw: 0, sizedOn: '' } }, screen: comedScreen({ loadKw: 2810, genKw: 0, storageKw: 0, queuedKw: 34 }) });
ok('the utility\'s own answer for the study wins over what the card held', dec(both, 'bess').freeKw === 2810 && dec(both, 'bess').sizedOn === 'load');
ok('the judge is on its third version', F.VERSION === 3, F.VERSION);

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
/* the deck on a ComEd circuit: the battery's figure is the load side, and the generation side has its own tile */
var deckLoad = JSON.stringify(DK.slides(F.compose({ level: 1, card: { state: 'IL', address: '939 Bunker Hill Rd, Albany, IL' }, screen: comedScreen({ loadKw: 2810, genKw: 0, storageKw: 0, queuedKw: 34 }) }), { brand: 'Test Capital' }));
ok('the deck says the battery\'s figure is published load capacity', /2,810 kW of published load capacity/.test(deckLoad) && !/of published room/.test(deckLoad));
ok('its key points name the load side and the generation side, never "Free for storage"', /LOAD SIDE: BATTERY AND NEW LOAD/.test(deckLoad) && /"GENERATION SIDE"/.test(deckLoad) && !/FREE FOR STORAGE/.test(deckLoad), deckLoad.slice(deckLoad.indexOf('What the Grid Shows'), deckLoad.indexOf('What the Grid Shows') + 900));
ok('and it carries the export condition', /No generation capacity is free on this circuit/.test(deckLoad));
ok('an everyday deck is unchanged', /FREE FOR STORAGE/.test(all) && /"FREE FOR NEW LOAD"/.test(all) && /of published room/.test(all) && !/LOAD SIDE: BATTERY AND NEW LOAD/.test(all));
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
    water: function () { return Promise.resolve({ whole: true, system: WATER.system, flood: WATER.flood, surface: WATER.surface, sources: { system: 'EPA', flood: 'FEMA', surface: 'USGS' } }); }
  };
  var out = await H.readFeasibility(null, 'x.example', 0, { lat: 40, lng: -83, card: { address: '1 Main St', state: 'OH', city: 'Columbus' } }, caller, { headers: {} }, deps);
  var s = out.study;
  ok('the door answers a study', s && s.title === 'Feasibility 0 study' && !out.deck);
  ok('the utility and the capacity come from the hosting door', /AEP Ohio/.test(JSON.stringify(s.sections[0])) && dec(s, 'compute').freeKw === 900);
  ok('fiber and water are in it', /Carrier A/.test(JSON.stringify(s.sections[3])) && /City Water/.test(JSON.stringify(s.sections[4])));
  ok('the market is resolved', s.sections[0].rows.some(function (x) { return x.label === 'Wholesale market' && x.value !== 'Not read'; }));
  ok('a parcel that failed is said, and the study still stands', /county layer down/.test(s.sections[1].note) && s.decisions.length === 3);
  var bad = null; try { await H.readFeasibility(null, 'x.example', 0, { card: {} }, caller, { headers: {} }, deps); } catch (err) { bad = err; }
  ok('no point is refused', bad && bad.status === 400);
  /* 6. the same door at level 1 answers the PowerPoint file */
  var JSZip = require(path.join(ROOT, 'vendor/screening-jszip.min.js')), asked = [];
  var deps1 = Object.assign({}, deps, { parcel: function () { return Promise.resolve({ status: 200, body: { ok: true, ring: [[40.0005, -83.0005], [40.0005, -82.9995], [39.9995, -82.9995], [39.9995, -83.0005]], apn: '010-1', acres: 2.5, county: 'Franklin', source: 'county' } }); },
    structures: function () { return Promise.resolve({ ok: true, list: [], source: 'test' }); },
    image: function (url) { asked.push(url); return asked.length === 1 ? Promise.resolve(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64')) : Promise.reject(new Error('down')); } });
  var o1 = await H.readFeasibility(null, 'x.example', 0, { level: 1, lat: 40, lng: -83, brand: 'Test <b>Capital', card: { address: '1 Main St', state: 'OH', city: 'Columbus' } }, caller, { headers: {} }, deps1);
  ok('level 1 answers the study and a .pptx', o1.study.title === 'Feasibility 1 study' && o1.deck && /\.pptx$/.test(o1.deck.name) && o1.deck.slides >= 20 && o1.deck.base64.length > 20000, o1.deck && o1.deck.name);
  ok('the lot was measured while its outline was in hand', o1.study.maps.site.lot.length === 4 && /sq ft is clear/.test(o1.study.testfit.constraints[0]), o1.study.testfit.constraints);
  ok('both aerials were asked for; one that fails never fails the deck', asked.length === 2);
  var zip = await JSZip.loadAsync(Buffer.from(o1.deck.base64, 'base64')), names = Object.keys(zip.files);
  ok('the file is a PowerPoint package: presentation, master, layout, theme, a slide part per slide', ['[Content_Types].xml', 'ppt/presentation.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/theme/theme1.xml'].every(function (n) { return names.indexOf(n) >= 0; }) && names.filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); }).length === o1.deck.slides);
  ok('the aerial that loaded is inside the file', names.filter(function (n) { return /^ppt\/media\/image\d+\.jpg$/.test(n); }).length === 1);
  var x1 = await zip.file('ppt/slides/slide1.xml').async('string');
  ok('the cover wears the brand as text, markup stripped', /Test\s+b\s*Capital/.test(x1) && !/<b>Capital/.test(x1));
  var bad1 = false;
  for (var i = 0; i < names.length; i++) if (/\.(xml|rels)$/.test(names[i])) { var xml = await zip.file(names[i]).async('string'); if (!/^<\?xml/.test(xml) || /[\u0000-\u0008]/.test(xml) || (xml.match(/</g) || []).length !== (xml.match(/>/g) || []).length) bad1 = true; }
  ok('every part is XML with its brackets balanced', !bad1);
  var empty = null; try { await PX.build({ slides: [] }); } catch (err) { empty = err; }
  ok('an empty deck is refused', !!empty);
  console.log('tfeasibility: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(function (err) { console.log('FAIL', err && err.stack || err); process.exit(1); });
