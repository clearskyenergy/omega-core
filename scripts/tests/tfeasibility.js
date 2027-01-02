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

/* 3. HOSTING CAPACITY ALONE IS NEVER A NO-GO (2026-12-29, Tommy, of 480-484 W 16th St in Chicago Heights, called a
   no-go at 0 kW while ComEd's own map published 790 kW of net load capacity: "the tool must never auto-declare a
   site No-Go from hosting capacity alone. Hosting capacity is verified manually first"). A figure that was read and
   is under a floor is under review: verified with the utility, in those words, with what to ask for. */
var n = F.compose({ card: { state: 'OH', utility: 'Stand-in Power', circuit: { freeKw: 50 } } });
ok('50 kW free: every case is under review, none a no-go', n.decisions.every(function (d) { return d.decision === 'verify' && d.words === 'Under review: verify with the utility'; }), n.decisions.map(function (d) { return d.decision; }));
ok('the recommendation is to verify with the utility, not to drop the site', n.recommendation.decision === 'verify' && n.recommendation.words === 'Under review: verify with the utility' && /hosting capacity is verified with the utility before a site is ruled in or out/.test(n.recommendation.text), n.recommendation);
ok('the battery says the figure, that a published map is an estimate, and what settles it', dec(n, 'bess').reasons[0] === 'The utility\'s published map shows 50 kW free on the circuit, under the 100 kW floor for a commercial battery.' &&
  dec(n, 'bess').reasons[1] === 'A published map is an estimate and never rules a site out on its own: verify the circuit with Stand-in Power (its own hosting-capacity map at the address, then a pre-application report) before the site is ruled in or out.' &&
  dec(n, 'bess').conditions.length === 3 && /^Ask Stand-in Power for a pre-application report/.test(dec(n, 'bess').conditions[1]), dec(n, 'bess'));
ok('and it is a challenge to verify, never a no-go', n.summary.challenges.some(function (x) { return /50 kW/.test(x) && /To verify with Stand-in Power, not a no-go\./.test(x); }), n.summary.challenges);
var m = F.compose({ card: { state: 'OH' }, screen: { hosting: { coverage: 'read', loadKw: 90, storageKw: 400 }, errors: [] } });
ok('400 kW of storage and 90 kW of load: a battery, compute under review', dec(m, 'bess').decision === 'conditions' && dec(m, 'compute').decision === 'verify' && /will-serve letter/.test(dec(m, 'compute').conditions.join(' ')) && /reads under its floor on the utility\'s published map/.test(m.recommendation.text), m.recommendation);
/* no capacity figure, whatever it is and whoever publishes it, makes a no-go: in a case, in the recommendation, in the gates or on the board */
var swept = [];
[['comed', 'ComEd'], ['pseg', 'PSE&G'], ['dominion', 'Dominion Energy'], ['', '']].forEach(function (u) {
  [0, 1, 40, 97, 99, 100, 250, 2810].forEach(function (load) { [0, 40, 300, 5000, null].forEach(function (gen) { [0, 1, 2].forEach(function (lvl) {
    var st = F.compose({ level: lvl === 2 ? 1 : 0, scope: lvl === 1 ? 'bess' : '', card: { state: 'IL', size: lvl ? { kw: 500, kwh: 2000 } : null },
      screen: { utility: u[0] ? { name: u[1], key: u[0], basis: 'territory' } : null, hosting: { coverage: 'read', loadKw: load, genKw: gen, storageKw: gen == null ? load : Math.min(load, gen), queuedKw: 0, circuit: 'C1' }, errors: [] } });
    var said = [st.recommendation.decision, st.recommendation.words].concat(st.decisions.map(function (d) { return d.decision + ' ' + d.words; })).concat(st.qualification ? [st.qualification.verdict.label].concat(st.qualification.crm.row) : []).join(' | ');
    if (/no-?go/i.test(said.replace(/Go\/No-Go status/g, ''))) swept.push([u[0], load, gen, lvl, said.slice(0, 160)]);
  }); }); });
});
ok('no capacity figure makes a no-go, on any utility, either scope, either level', swept.length === 0, swept.slice(0, 4));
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
/* EVERY UTILITY THAT PUBLISHES A LOAD SIDE (2026-12-29, Tommy: "Extend to others first"): the same reading on PSE&G's
   wire is judged on the load side too (listing-circuit.js LOAD_SIZED, the ONE list) */
var ps = F.compose({ card: { state: 'NJ' }, screen: { utility: { name: 'PSE&G', key: 'pseg', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 2810, genKw: 0, storageKw: 0, queuedKw: 34, queueNetted: true, circuit: 'X1' }, errors: [] } });
ok('the same figures from PSE&G: judged on its 2,810 kW of load capacity', dec(ps, 'bess').decision === 'conditions' && dec(ps, 'bess').freeKw === 2810 && dec(ps, 'bess').sizedOn === 'load' && ps.facts.sizedOn === 'load' && ps.facts.batteryKw === 2810, dec(ps, 'bess'));
ok('and its row is called the load side', powerRow(ps, 'Free for a battery').value === '2,810 kW' && /^The load side: what a battery can charge at\./.test(powerRow(ps, 'Free for a battery').note));
/* a wire nobody sizes on the load side: its storage figure stands, and 0 kW of it is something to verify, never a no-go */
var other = F.compose({ card: { state: 'NJ' }, screen: { utility: { name: 'Stand-in Light', key: 'stand-in', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 2810, genKw: 0, storageKw: 0, queuedKw: 34, queueNetted: true, circuit: 'X1' }, errors: [] } });
ok('a utility not on that list keeps its storage figure, and 0 kW of it is under review', dec(other, 'bess').decision === 'verify' && dec(other, 'bess').freeKw === 0 && dec(other, 'bess').sizedOn === '' && other.facts.sizedOn === '' && other.facts.batteryKw === 0 &&
  /verify the circuit with Stand-in Light/.test(dec(other, 'bess').reasons.join(' ')), dec(other, 'bess'));
ok('and its row is called the storage figure', powerRow(other, 'Free for a battery').value === '0 kW' && /^The storage figure\./.test(powerRow(other, 'Free for a battery').note));
ok('with compute still judged on its load side, and said in the recommendation', dec(other, 'compute').decision === 'conditions' && other.recommendation.decision === 'verify' && / Compute alone clears its floor on the load side\.$/.test(other.recommendation.text), other.recommendation);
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
/* THE STUDY ASKS THE DOOR ABOUT A LOAD (2026-12-29), and reads a battery off the same answer. So the generation
   side comes from the door's own word for a battery at the circuit (hosting.battery), where the screen kept one: a
   load answer's queuedKw is a queue of LOAD (null on ComEd), and the DER queue is what comes off the generation side */
var Zb = { sizedOn: 'load', kw: 2160, publishedKw: 2160, queuedKw: null, exportKw: 300, genKw: 357, genQueuedKw: 57, capKw: null };
var blkS = F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 2160, genKw: 357, storageKw: 357, queuedKw: null, circuit: 'Z13783', battery: Zb }) }), blk = dec(blkS, 'bess');
ok('the DER queue comes off the generation side: 300 kW free of the 357 kW published', blk.freeKw === 2160 && blk.sizedOn === 'load' &&
  blk.conditions.indexOf('The generation side has 300 kW free, under the 2,160 kW the battery is judged on: discharging to the grid above that is the utility\'s answer.') === 1 &&
  /The generation side shows 357 kW, with 57 kW of generation in the utility's queue\.$/.test(blk.reasons[1]), blk);
var noBlk = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 2160, genKw: 357, storageKw: 357, queuedKw: null, circuit: 'Z13783' }) }), 'bess');
ok('a screen with no block keeps the two published sides as they were', noBlk.conditions.indexOf('The generation side has 357 kW free, under the 2,160 kW the battery is judged on: discharging to the grid above that is the utility\'s answer.') === 1, noBlk.conditions);
/* a restriction on new DER that binds is what is left on the generation side (Atlantic City Electric's NJ0748: 3,353 kW published, 2,448 kW queued, held to 50 kW) */
var capd = dec(F.compose({ card: { state: 'NJ' }, screen: { utility: { name: 'Atlantic City Electric', key: 'ace', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 5860, genKw: 3353, storageKw: 50, queuedKw: null, circuit: 'NJ0748',
  battery: { sizedOn: 'load', kw: 5860, publishedKw: 5860, queuedKw: null, exportKw: 50, genKw: 3353, genQueuedKw: 2448, capKw: 50 } }, errors: [] } }), 'bess');
ok('what is left on the generation side is the door\'s figure: 50 kW', capd.freeKw === 5860 && capd.conditions.indexOf('The generation side has 50 kW free, under the 5,860 kW the battery is judged on: discharging to the grid above that is the utility\'s answer.') === 1, capd.conditions);
/* NOT ASKED: at Atlantic City Electric a load question does not read the generation layers at all. The study says
   the generation side was not read, never that there is none and never a figure */
var naS = F.compose({ card: { state: 'NJ' }, screen: { utility: { name: 'Atlantic City Electric', key: 'ace', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 5860, genKw: null, storageKw: null, queuedKw: null, circuit: 'NJ0748',
  battery: { sizedOn: 'load', kw: 5860, publishedKw: 5860, queuedKw: null, exportKw: null, genKw: null, genQueuedKw: null, capKw: null, genNotAsked: true } }, errors: [] } }), na = dec(naS, 'bess');
ok('a generation side the question did not read: "not read", with the utility to ask', na.freeKw === 5860 && na.sizedOn === 'load' && /The generation side was not read\.$/.test(na.reasons[1]) &&
  na.conditions.indexOf('The generation side of the circuit was not read: ask the utility what the battery may discharge to the grid.') === 1 && naS.facts.genKw == null && !/No generation capacity/.test(JSON.stringify(naS)), na);
/* ROCKLAND AND UNITED ILLUMINATING: a load question there reads EV headroom or the EV map, which is not the charging
   side their battery maps publish. The study never calls that the battery's load side: judged as it was */
[['reco', 'Rockland Electric'], ['ui', 'United Illuminating']].forEach(function (u) {
  var st = F.compose({ card: { state: 'NJ' }, screen: { utility: { name: u[1], key: u[0], basis: 'territory' }, hosting: { coverage: 'read', loadKw: 3100, genKw: 2300, storageKw: null, queuedKw: null, circuit: '29-9-13' }, errors: [] } }), b = dec(st, 'bess');
  ok(u[1] + ': the load answer is not called the battery\'s load side', b.sizedOn === '' && st.facts.sizedOn === '' && !/load side|which a battery is judged on|of load capacity free/.test(b.reasons.join(' ') + b.conditions.join(' ')), b);
});
/* … and where the door was asked about the battery as well (2027-01-01), Rockland's charging side is the figure: its EV
   headroom (1,017 kW at this circuit) is the load a building could add, and was once the battery's size */
var rk = F.compose({ card: { state: 'NJ' }, screen: { utility: { name: 'Rockland Electric', key: 'reco', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 1017, genKw: 6858, storageKw: null, queuedKw: null, circuit: '49-2-13',
  battery: { sizedOn: 'load', kw: 6100, publishedKw: 6100, queuedKw: null, exportKw: 6858, genKw: 6858, genQueuedKw: 0, genQueue: 'context', capKw: null } }, errors: [] } }), rkb = dec(rk, 'bess');
ok('Rockland: the battery on what it can charge at, compute on the load', rkb.freeKw === 6100 && rkb.sizedOn === 'load' && rk.facts.loadKw === 1017 && /6,100 kW of load capacity free/.test(rkb.reasons[0]) && dec(rk, 'compute').freeKw === 1017 && !/not read/.test(rkb.reasons.join(' ')), rkb);
/* PSE&G and JCP&L publish points with no circuit name: the point is never printed as a circuit to ask for by name, and
   what the same map shows across the lot is said beside the one figure (lot-capacity.js) */
var LOT = { utility: 'PSE&G', what: 'service point', withinFt: 500, truncated: false, on: { count: 3, minKw: 0, maxKw: 0, id: '' }, near: { kw: 650, id: '', ft: 160 } };
var pgS = F.compose({ scope: 'bess', card: { state: 'NJ' }, lotCapacity: LOT, screen: { utility: { name: 'PSE&G', key: 'pseg', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 0, genKw: 0, storageKw: 0, queuedKw: null, circuit: 'nearest service point',
  battery: { sizedOn: 'load', kw: 0, publishedKw: 0, queuedKw: null, exportKw: 0, genKw: 0, genQueuedKw: 2734, genQueue: 'netted', capKw: null } }, errors: [] } }), pg = dec(pgS, 'bess'), pgW = JSON.stringify(pgS);
ok('an unnamed service point is said as one', pgS.facts.circuit === '' && !/on circuit nearest|\(nearest service point\)|circuit nearest service point/i.test(pgW) && /No circuit is named on the utility/.test(pgW), pgW.match(/.{60}nearest service point.{40}/g));
ok('0 kW at the lot with 650 kW beside it is under review, and says where the capacity is', pg.decision === 'verify' && /650 kW, about 160 ft off it: ask PSE&G whether the site can be served from there/.test(pg.conditions.join(' ')) && /On the lot itself PSE&G publishes 3 service points, 0 kW of load capacity each/.test(pgW) && /DER queue 2,734 kW \(already netted\)/.test(pgW), pg.conditions);
/* A SIDE READ AT A PLACE OF ITS OWN (2027-01-02, New Jersey). Atlantic City Electric maps a circuit and leaves its load
   blank; JCP&L's generation points and load points are two sets. What is published is said, with where it was read. */
var aceS = F.compose({ scope: 'bess', card: { state: 'NJ' }, screen: { utility: { name: 'Atlantic City Electric', key: 'ace', basis: 'territory' }, hosting: { coverage: 'read', blank: 'NJ0001', generation: { kw: 2849, leftKw: 418, queuedKw: 2431, queue: 'subtract', circuit: 'NJ0001', distanceM: 7, same: true }, note: '' }, errors: [] } }), aceW = JSON.stringify(aceS);
ok('a blank load figure is said, with what the circuit does publish, and is never a zero', dec(aceS, 'bess').decision === 'unread' && /maps circuit NJ0001 here and leaves its load figure blank, which is not a zero\. It does publish 2,849 kW of generation capacity, with 2,431 kW of generation in its queue, 418 kW left: that is what a battery could send out/.test(dec(aceS, 'bess').reasons.join(' ')) && /load figure not published \u00b7 2,849 kW of generation capacity \u00b7 DER queue 2,431 kW/.test(aceS.qualification.gates[0].checks[0].value), [dec(aceS, 'bess'), aceS.qualification.gates[0].checks[0].value]);
var jcS = F.compose({ scope: 'bess', card: { state: 'NJ' }, screen: { utility: { name: 'JCP&L', key: 'jcpl', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 900, circuit: 'nearest transformer point', distanceM: 290, battery: { sizedOn: 'load', kw: 900, publishedKw: 900, exportKw: null, genKw: null, genNotAsked: true },
  generation: { kw: 5827, leftKw: 5827, queuedKw: null, queue: null, circuit: 'nearest transformer point', distanceM: 45, same: false } }, errors: [] } }), jcB = dec(jcS, 'bess');
ok('a generation side from another point is said with both places, never "not read"', jcS.facts.genKw === 5827 && /The generation side shows 5,827 kW \(read at another point, about 150 ft from the study point; the load figure is from a point about 950 ft from it\)/.test(jcB.reasons.join(' ')) && !/generation side (of the circuit )?was not read/.test(JSON.stringify(jcS)), jcB);
ok('an older copy of a utility\'s map is said to be one', /OLDER copy was read, to be read again/.test(JSON.stringify(dec(F.compose({ card: { state: 'NJ' }, screen: { utility: { name: 'Atlantic City Electric', key: 'ace', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 900, older: true, circuit: 'NJ0001' }, errors: [] } }), 'bess'))));
/* THE LOT'S OWN FIGURE: the nearest point to a pin showed 4,214 kW and stood off the lot, whose own point showed 0 */
var far = { utility: { name: 'JCP&L', key: 'jcpl', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 4214, circuit: 'nearest transformer point', distanceM: 43, battery: { sizedOn: 'load', kw: 4214, publishedKw: 4214, exportKw: 100, genKw: 100 } }, errors: [] }, lotOf = function (max, count) { return { utility: 'JCP&L', what: 'service point', withinFt: 500, truncated: false, on: { count: count, minKw: max, maxKw: max, id: '' }, near: { kw: 4214, id: '', ft: 60 } }; };
var low = F.compose({ scope: 'bess', card: { state: 'NJ' }, lotCapacity: lotOf(0, 1), screen: far }), lowB = dec(low, 'bess');
ok('the lot\'s own lower figure is the one judged, and the nearer one is said', lowB.decision === 'verify' && lowB.freeKw === 0 && low.facts.batteryKw === 0 && /nearest the address shows 4,214 kW and is not on the lot, which shows 0 kW: ask JCP&L whether the site can be served from it/.test(lowB.conditions.join(' ')) && low.qualification.gates[0].checks[0].status === 'conditional', lowB);
var uns = F.compose({ scope: 'bess', card: { state: 'NJ' }, lotCapacity: lotOf(0, 1), parcel: { ok: true, apn: '1_2_3', nearest: true, nearestFt: 30 }, screen: Object.assign({}, far, { hosting: Object.assign({}, far.hosting, { battery: Object.assign({}, far.hosting.battery, { exportKw: 9000, genKw: 9000 }) }) }) }), unB = dec(uns, 'bess');
ok('the nearest lot to an address in the street replaces nothing: the difference is a condition', unB.freeKw === 4214 && /may be a neighbour\'s, shows 0 kW, and this study is judged on a service point near the address at 4,214 kW: confirm the parcel number/.test(unB.conditions.join(' ')) && uns.qualification.gates[0].checks[0].status === 'conditional', [unB, uns.qualification.gates[0].checks[0]]);
ok('a lot that shows more, shows none, or was cut short keeps the study\'s own figure', [lotOf(9000, 2), lotOf(null, 0), Object.assign(lotOf(0, 1), { truncated: true })].every(function (l) { return dec(F.compose({ scope: 'bess', card: { state: 'NJ' }, lotCapacity: l, screen: far }), 'bess').freeKw === 4214; }));
/* ANOTHER SERVICE ON THE LOT (2027-01-02): a 26 kV service point with room for power out and no load figure was dropped, and a plant read as one that cannot export */
var LCAP = require('../../api/_lib/lot-capacity'), sq = [[40, -75], [40, -74.99], [40.01, -74.99], [40.01, -75]], lp = { t: 'p', c: [40.005, -74.995], kw: 400, kv: 13 }, hi = { t: 'p', c: [40.006, -74.996], kw: 9000, kv: 26 }, hv = LCAP.read([lp], sq, { utility: 'PSE&G', out: [Object.assign({}, lp, { kw: 0 }), hi, { t: 'p', c: [40.5, -74.5], kw: 9999, kv: 69 }] });
ok('the other service on the lot is read, never one off it and never one the load map already answers', hv.out.kw === 9000 && hv.out.kv === 26 && hv.out.count === 1 && hv.on.maxKw === 400 && LCAP.read([lp, hi], sq, { out: [hi] }).out === null && LCAP.words(hv, 400, null, false, 9000).service === '', hv);
var hvS = F.compose({ scope: 'bess', card: { state: 'NJ' }, lotCapacity: hv, screen: { utility: { name: 'PSE&G', key: 'pseg', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 400, circuit: 'nearest service point', battery: { sizedOn: 'load', kw: 400, publishedKw: 400, exportKw: 0, genKw: 0 } }, errors: [] } }), hvB = dec(hvS, 'bess');
ok('its voltage is the first question, the size stays the load side\'s, and "no export" is never said of the whole lot', hvB.freeKw === 400 && hvB.conditions.slice(0, 2).some(function (c) { return /^Find the service voltage first: the rate on the electric bill says it\. PSE&G also shows a service point on the lot at 26 kV, with 9,000 kW/.test(c) && /judged on the lot's service points at 13 kV/.test(c); }) && /where the battery is judged\. It does show 9,000 kW at 26 kV on the same lot, with no load figure/.test(hvB.reasons.join(' ')) && hvS.facts.genKw === 0 && hvS.facts.lotOut.kw === 9000, hvB);
ok('FirstEnergy Ohio: its load map is what a battery is sized on there, as on the Site Finder', dec(F.compose({ card: { state: 'OH' }, screen: { utility: { name: 'Ohio Edison', key: 'ohio-edison', basis: 'territory' }, hosting: { coverage: 'read', loadKw: 2780, genKw: null, storageKw: null, circuit: 'CARROLL # BEACON JOURNAL' }, errors: [] } }), 'bess').sizedOn === 'load');
var tiny = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 40, genKw: 900, storageKw: 40 }) }), 'bess');
ok('40 kW of load capacity is under review, in those words, never a no-go', tiny.decision === 'verify' && tiny.reasons[0] === 'The utility\'s published map shows 40 kW of load capacity free on the circuit, under the 100 kW floor for a commercial battery.' &&
  tiny.conditions[0] === 'Check the circuit (H321) on ComEd\'s own hosting-capacity map at the address.' && tiny.conditions[2] === 'Until that answer is in hand the site is neither ruled in nor ruled out on capacity.', tiny);
var w9 = dec(F.compose({ card: { state: 'IL' }, screen: comedScreen({ loadKw: 0, genKw: 232, storageKw: 232 }) }), 'bess');
ok('no load capacity is under review whatever the both-ways figure says (ComEd\'s W109), never a no-go', w9.decision === 'verify' && w9.freeKw === 0 && /verify the circuit with ComEd/.test(w9.reasons.join(' ')), w9);
/* THE REGRESSION FIXTURE: ComEd's F575 / F3563 at TDC457 / S0589 (480-484 W 16th St, Chicago Heights). Net load capacity
   790 kW, net generation capacity 0 kW, queue 0, battery profile Yes. The study judged its both-ways figure, 0 kW. */
var f5 = F.compose({ card: { state: 'IL', size: { kw: 790, kwh: 3160 } }, screen: comedScreen({ loadKw: 790, genKw: 0, storageKw: 0, queuedKw: 0, circuit: 'F575', circuitAlias: 'F3563', substation: 'S0589', substationName: 'TDC457', batteryProfile: 'Yes' }) }), f5b = dec(f5, 'bess');
ok('F575: a battery goes on, on 790 kW of load capacity, with conditions (it was a no-go at 0 kW)', f5b.decision === 'conditions' && f5b.freeKw === 790 && f5b.sizedOn === 'load' && f5.recommendation.decision === 'conditions' && f5.facts.batteryKw === 790 && f5.facts.genKw === 0, f5b);
ok('F575: export is the condition, never the stop', f5b.conditions.indexOf('No generation capacity is free on this circuit: ask the utility what discharging to the grid would take before a design relies on export.') === 1, f5b.conditions);
ok('F575: the circuit and the substation under both of their names', powerRow(f5, 'Circuit').value === 'F575 (alias F3563)' && powerRow(f5, 'Substation on that circuit').value === 'TDC457 (alias S0589)' && f5.facts.circuit === 'F575 (alias F3563)', [powerRow(f5, 'Circuit'), powerRow(f5, 'Substation on that circuit')]);
ok('F575: the gates carry the same reading', f5.qualification.gates[0].checks[0].status === 'conditional' && /^790 kW of load capacity \u00b7 0 kW of generation capacity \u00b7 circuit F575 \(alias F3563\) \u00b7 TDC457 \(alias S0589\)/.test(f5.qualification.gates[0].checks[0].value), f5.qualification.gates[0].checks[0]);
ok('a circuit named once keeps its one name', powerRow(h3, 'Circuit').value === 'H321' && powerRow(h3, 'Substation on that circuit').value === 'S0662');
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
ok('the judge is on its fourth version', F.VERSION === 4, F.VERSION);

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
ok('a battery that takes the circuit: the two together are under review on the published figure, the battery alone goes on', dec(big, 'together').decision === 'verify' && /on the published figure it is the battery alone here, or a smaller battery/.test(dec(big, 'together').reasons[0]) &&
  big.recommendation.key === 'bess' && big.recommendation.decision === 'conditions' && /battery comes first/.test(big.recommendation.text), big.recommendation);
ok('150 kW of load: one or the other on the published figure, the battery first', (function (t) { return t.decision === 'verify' && /on the published figure it is one or the other here, not both/.test(t.reasons[0]); })(dec(F.compose({ card: { state: 'OH' }, screen: { hosting: { coverage: 'read', loadKw: 150, storageKw: 400 }, errors: [] } }), 'together')));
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
ok('the scope of work is on the slides', ['Executive Summary', 'Go / No-go', 'Opportunities and Constraints', 'Site Review', 'Concept Master Plan: Indicative Test Fit', 'Use Case Evaluation', 'Risks and Data Gaps', 'What Is Possible: Basis of Design', 'Buyers, End Users and Customers', 'Monetization Model and Off-ramps',
  'Power Story: What the Grid Shows', 'Power Story: Natural Gas Feasibility', 'Power Story: Preliminary Load Ramp', 'Permitting Plan and Sequence', 'Path to Power: First and Last kW Ready for Service', 'Business Case, Next Steps and Investment Tranches', 'Data Room Index', 'Feasibility Disclaimer'].every(has), deck.slides.length);
/* 2027-01-02: what a client reads. The ramp never says a battery exports what the map shows no room for; a county is written as a person writes it;
   the battery is marked where the drawing stands it; and a host too big for New Jersey's Block 1 is told what it has instead. */
var FB = { sizedOn: 'load' }, back = function (g) { return DK.rampOf({ facts: Object.assign({}, FB, { loadKw: 420, genKw: g }), program: { name: 'X' }, floors: { pue: 1.3 } }, { batteryKw: 420, computeMeterKw: null }).steps[0].note; };
ok('no room to send power back: the battery serves the building, and export is never claimed', /no room to send power back, so it serves the building/.test(back(0)) && /same kW back/.test(back(500)) && /send back 100 kW of it/.test(back(100)) && /was not read/.test(back(null)));
var NJC = Object.assign({ lat: 40, lon: -83 }, CARD, { state: 'NJ', county: '', city: '', sqft: null, type: '', meter: 'BTM', hostPeakKw: 3000, drawn: { lat: 40.0002, lon: -83.0001, cabinets: 7, sheet: 'EE 1.0' } });
var nj = F.compose({ level: 1, now: '2026-12-14T00:00:00Z', card: NJC, screen: SCREEN, water: WATER, parcel: Object.assign({}, PARCEL, { county: 'CAPE MAY' }), ring: [[40.0005, -83.0005], [40.0005, -82.9995], [39.9995, -82.9995], [39.9995, -83.0005]], atlas: { pipelines: [], lines: [] } }), njd = JSON.stringify(DK.slides(nj, { brand: 'Test Capital', preparedFor: 'Client Co' }));
ok('a county printed in capitals is written as a person writes it', nj.site.county === 'Cape May' && /Cape May County/.test(njd) && !/CAPE MAY/.test(njd), nj.site);
ok('the battery is marked where the drawing stands it, and no loose block is left to move', nj.maps.site.battery && nj.maps.site.battery.cabinets === 7 && /Battery: 7 cabinets, as on the 10% drawing/.test(njd) && !/Battery container 20 x 8 ft reference/.test(njd) && /marked where the 10% drawing stands it/.test(njd));
var tiny = F.compose({ level: 1, now: '2026-12-14T00:00:00Z', card: NJC, screen: SCREEN, water: WATER, parcel: Object.assign({}, PARCEL, { acres: 3 }), ring: null, atlas: null }), wide = F.compose({ level: 1, now: '2026-12-14T00:00:00Z', card: NJC, screen: SCREEN, water: WATER, parcel: Object.assign({}, PARCEL, { acres: 47 }), ring: null, atlas: null });
ok('New Jersey\'s land use law is a strength only on a lot of its size, always as the municipality\'s to confirm, and never another state\'s', /State law permits battery storage .* 10 or more contiguous acres under one owner\. This lot is 47 acres: .* confirms its district/.test(wide.summary.strengths.join(' ')) && !/State law permits/.test(tiny.summary.strengths.join(' ')) && /N\.J\.S\.A\. 40:55D-66\.11/.test(JSON.stringify(tiny.review)) && !/N\.J\.S\.A\./.test(JSON.stringify(s1)), wide.summary.strengths);
ok('with no drawing the block is still there to move', has('Battery container 20 x 8 ft reference') && has('move them to where the pads go') && !s1.maps.site.battery);
ok('a drawing off the photograph marks nothing', !F.compose({ level: 1, now: '2026-12-14T00:00:00Z', card: Object.assign({}, NJC, { drawn: { lat: 41, lon: -84 } }), screen: SCREEN, water: WATER, parcel: PARCEL, ring: null, atlas: null }).maps.site.battery);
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

/* 4e. THE LOT COMES BEFORE THE CIRCUIT (2026-12-30, 6100 S King Dr: "take the site on for the battery", in green, on a lot with no clear ground) */
function lotStudy(level, parcel, space, card, atlas) {
  return F.compose({ level: level, now: '2026-12-30T00:00:00Z', card: Object.assign({ state: 'IL', address: '6100 S King Dr, Chicago, IL', lat: 41.78, lon: -87.61, size: { kw: 560, kwh: 2240 } }, card), screen: comedScreen({ loadKw: 950, genKw: 0, storageKw: 0, queuedKw: 0 }),
    parcel: Object.assign({ ok: true, acres: 0.27 }, parcel), space: space, atlas: atlas || { radiusKm: 25, lines: [{ voltageKv: 138, distanceKm: 6.4 }], pipelines: [], gasBackup: null } });
}
var NOROOM = { ok: true, lotSqFt: 11620, buildings: { read: true, count: 1, sqFt: 9356 }, clear: { sqFt: 0, rect: null }, setbackFt: 10, buildingClearFt: 10, padFt: { w: 60, d: 50 }, fits: false };
[0, 1].forEach(function (lv) {
  var nf = lotStudy(lv, { nearest: true, nearestFt: 40 }, NOROOM), js = JSON.stringify([nf.decisions.map(function (d) { return [d.decision, d.words]; }), nf.recommendation, nf.summary]);
  ok('level ' + lv + ': no enclosure on an unsettled lot holds all three cases and leads the answer', nf.decisions.every(function (d) { return d.decision === 'hold' && d.noFit && /no enclosure fits the lot as read/.test(d.words) && /^No 20 × 8 ft enclosure fits/.test(d.reasons[0]); }) &&
    nf.recommendation.decision === 'hold' && /^No 20 × 8 ft/.test(nf.recommendation.text) && /Confirm which lot/.test(nf.recommendation.text) && !/Take the site on/.test(js) && /^No 20 × 8 ft/.test(nf.summary.challenges[0]), js.slice(0, 900));
  ok('level ' + lv + ': the test fit never states a size without it', nf.testfit.totals.every(function (x) { return /no enclosure fits the lot as read/.test(x); }), nf.testfit.totals);
  var ng = lotStudy(lv, {}, NOROOM, { size: { kw: 2000, kwh: 10000 }, circuit: null });
  ok('level ' + lv + ': no enclosure on a lot read whole is the no-go, for compute with no room as well', ng.qualification.verdict.key === 'no-go' && (ng.decisions.every(function (d) { return d.decision === 'no-go'; }) && ng.recommendation.decision === 'no-go' && /^No 20 × 8 ft/.test(ng.recommendation.text)) && ng.summary.challenges.filter(function (x) { return /^No 20 × 8 ft/.test(x); }).length === 1, [ng.qualification.verdict.key, ng.summary.challenges]);
});
var nfs = lotStudy(1, { nearest: true, nearestFt: 40 }, NOROOM), nfd = DK.slides(nfs, { brand: 'Test Capital' }), nfj = JSON.stringify(nfd);
ok('the deck says it on the go / no-go, the model, the off-ramps, the ramp and the schedule', !/Take the site on/.test(nfj) && !/Go to Feasibility 2, with conditions/.test(nfj) && (nfj.match(/Only if the lot is settled: no enclosure fits it as read/g) || []).length >= 4 && /The lot is confirmed and no enclosure fits it: stop/.test(nfj));
ok('and still carries the design, so the team has a draft to settle', /Phase 2/.test(nfj) && DK.designOf(nfs).batteryKw === 560);
ok('a lot not measured is said on the battery', /The lot was not measured, so whether a battery fits is not known yet/.test(dec(s1, 'bess').conditions.join(' ')));
/* the checklists take what the study read */
function ckItem(st, key, label) { var o = null; dec(st, key).checklist.sections.forEach(function (x) { x.items.forEach(function (i) { if (i.label === label) o = i; }); }); return o || {}; }
ok('the checklists carry the line, the utility\'s figure and the gas this study read', ckItem(nfs, 'bess', 'Transmission proximity & class').status === 'conditional' && /950 kW load/.test(ckItem(nfs, 'bess', 'Hosting capacity / feeder headroom').value) && /950 kW published/.test(ckItem(nfs, 'compute', 'Utility capacity vs facility load').value) &&
  ckItem(nfs, 'compute', 'Gas supply for on-site / bridge generation').status !== 'unknown', [ckItem(nfs, 'bess', 'Hosting capacity / feeder headroom'), ckItem(nfs, 'compute', 'Utility capacity vs facility load')]);
ok('what was not read is still not read', ckItem(F.compose({ level: 1, card: {} }), 'bess', 'Transmission proximity & class').status === 'unknown' && ckItem(F.compose({ level: 1, card: {} }), 'compute', 'Gas supply for on-site / bridge generation').status === 'unknown');
ok('no checklist line points at a page or the platform', !/link in Available|link above|the platform/.test(nfj + all));
/* who the authority is: one answer in the deck */
var city = F.compose({ level: 1, card: { state: 'IL', address: 'x' }, vicinity: { jurisdiction: { status: 'read', type: 'municipality', name: 'Chicago', place: { name: 'Chicago' }, county: { name: 'Cook County', fips: '17031' }, state: 'IL' } } }), cityJs = JSON.stringify(DK.slides(city, {}));
ok('a lot whose authority was read never says it is unknown', city.qualification.jurisdiction.read === true && cityJs.indexOf(city.qualification.jurisdiction.words) > 0 && !/does not say whether the lot is incorporated/.test(cityJs), city.qualification.jurisdiction);
ok('a Feasibility 1 never calls itself a Feasibility 0', !/in a Feasibility 0/.test(nfj + cityJs + all));
/* type and height: a table's words are the table's own size, and it stands above the footer */
[deck, nfd].forEach(function (dk, k) {
  var bad = [], tall = [];
  dk.slides.forEach(function (sl, i) { sl.els.forEach(function (x) { if (x.t !== 'table') return; var h = 0;
    x.rows.forEach(function (r) { h += r.h || x.rowH || 0.3; r.forEach(function (c) { (c && c.paras || []).forEach(function (p) { if ('size' in p && !p.size) bad.push(i + 1); }); }); }); if (x.y + h > 7.08) tall.push(i + 1); }); });
  ok('deck ' + k + ': no bullet falls back to the writer\'s own size, and no table reaches the footer', !bad.length && !tall.length, { bad: bad, tall: tall });
});

(function () {   /* 1000 E State Pkwy, 2026-12-30: a full site review one line too long stood on the footer */
  var full = F.compose({ level: 1, card: { state: 'IL', address: 'x' } }), n = 0, h = 0, y = 0;
  full.review = []; while (n++ < 13) full.review.push({ label: n === 13 ? 'AHJ(s)' : 'Row ' + n, value: 'What was read on the lot', note: new Array(n % 3 ? 30 : 50).join('words ') });
  DK.slides(full, {}).slides.forEach(function (sl) { sl.els.forEach(function (x) { if (x.t === 'table' && x.rows.length === 13 && x.rows[0][0].text === 'Row 1') { y = x.y; h = x.rows.reduce(function (a, r) { return a + r.h; }, 0); } }); });
  ok('a full site review still stands above the footer', h > 5.5 && y + h <= 6.97, [y, h]);
})();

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
    gas: function () { seen.gas = (seen.gas || 0) + 1; return Promise.resolve({ status: 'read', source: 'a stand-in record', radiusKm: 25, pipelines: [{ gas: true, distanceKm: 3.218, operator: 'Stand-in Gas' }] }); },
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
  /* the Grid Atlas with no pipeline map: the federal record is asked, and only then (osm-backup.js) */
  ok('no pipeline map: the gas backup is read and named', seen.gas > 0 && /Stand-in Gas, 2 mi\./.test(JSON.stringify(down.study.infra)) && /a stand-in record/.test(JSON.stringify(down.study.infra)));
  var c2 = { uid: 'u2', email: 'b@x.example', orgId: 'x.example' }, n0 = seen.gas, withPipes = await H.readFeasibility(null, 'x.example', 0, { lat: 40, lng: -83, card: { address: '1 Main St', state: 'OH' } }, c2, { headers: {} }, Object.assign({}, deps, { atlas: function () { return Promise.resolve({ status: 200, body: { substations: [], pipelines: [] } }); } }));
  /* 2027-01-02: OpenStreetMap's "none" once stood over a transmission line 4.4 mi away, in every New Jersey study */
  ok('a pipeline map that answered with none: the federal record is asked too', seen.gas > n0 && /Stand-in Gas, 2 mi\./.test(JSON.stringify(withPipes.study.infra)) && !/No gas pipeline is mapped/.test(JSON.stringify(withPipes.study.infra)));
  var n1 = seen.gas, withGas = await H.readFeasibility(null, 'x.example', 0, { lat: 40, lng: -83, card: { address: '1 Main St', state: 'OH' } }, Object.assign({}, c2, { uid: 'u3' }), { headers: {} }, Object.assign({}, deps, { atlas: function () { return Promise.resolve({ status: 200, body: { substations: [], pipelines: [{ gas: true, distanceKm: 1, operator: 'Mapped Gas' }] } }); } }));
  ok('a pipeline map that shows a gas line: no backup asked', seen.gas === n1 && /Mapped Gas/.test(JSON.stringify(withGas.study.infra)));
  var noAtlas = await H.readFeasibility(null, 'x.example', 0, { lat: 40, lng: -83, card: { address: '1 Main St', state: 'OH' } }, c2, { headers: {} }, Object.assign({}, deps, { atlas: function () { return Promise.reject(new Error('atlas down')); } }));
  ok('the Grid Atlas down altogether: gas is still read, and the atlas is still said not to have answered', /Stand-in Gas/.test(JSON.stringify(noAtlas.study.infra)) && /atlas down/.test(noAtlas.study.notRead.join('|')), noAtlas.study.notRead);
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
  ok('the card\'s aerial is laid from the map\'s own tiles too, never the export', !/World_Imagery\/MapServer\/export/.test(pageSrc) && /class="airMap"/.test(pageSrc));
  ok('a photograph that was not read says why on the study itself', /maps\.photo = \{ asked: tiles\.length/.test(pageSrc) && /pieces read/.test(pageSrc));
  /* whose study it is: the portal that serves the page names itself, then the workspace, then its domain */
  var bnSrc = /function brandName\(\) \{[\s\S]*?\n  \}/.exec(pageSrc)[0], bn = function (w) { return new Function('window', 'ORG', bnSrc + '; return brandName();')(w, 'example.com'); };
  ok('a customer\'s portal names the study, never the signed-in address\'s domain', bn({ OMEGA_PORTAL: { name: 'Portal Co' } }) === 'Portal Co' && bn({ CLEARSKY_CONFIG: { tenant: { name: 'Tenant Co' } } }) === 'Tenant Co' && bn({}) === 'example.com');
  ok('a county already called County is not called it twice', !/st\.site\.county \+ ' County'/.test(pageSrc));
  ok('the page writes the tiles into the study before it is drawn, and the map box needs no aspect-ratio', /feasPhotos\(d\.study, org\)\.then\(function \(\) \{ end\(feasHtml\(/.test(pageSrc) && /\.map\{[^}]*padding-top:75%/.test(pageSrc) && !/\.map\{[^}]*aspect-ratio/.test(pageSrc));
  var empty = null; try { await PX.build({ slides: [] }); } catch (err) { empty = err; }
  ok('an empty deck is refused', !!empty);
  /* MANY CIRCUITS AT ONE POINT (2026-12-29, 6100 S King Dr, Tommy: "this is a big no no"): ComEd's own figures, five of
     the twelve it publishes there, through the REAL door and the REAL study. The study is judged on the card's circuit. */
  var HD = require(path.join(ROOT, 'api/hosting-capacity.js'))._helpers, HS2 = require(path.join(ROOT, 'api/_lib/hosting-sources')), CE2 = HS2.byKey('comed'), askedFor = [];
  function kingDoor(x) {
    askedFor.push(x.circuit);
    var feats = [['Z13786', 950, 0, 0], ['Z13765', 910, 0, 0], ['Z13731', 560, 1350, 560], ['Z13755', 550, 1185, 550], ['Z13747', 100, 788, 100]].map(function (k) { return { attributes: { FDR: k[0], SS: 'TSS137', SS_N: 'S0667', EV_HC_kW: k[1], PV_HC_kW: k[2], BESS_HC: k[3], FDR_Q: 0 }, geometry: null }; });
    var cc = HS2.normalize(CE2, CE2, [{ layer: CE2.layers[0], features: feats }], { lat: 41.78383, lng: -87.61579, mode: x.mode });
    return Promise.resolve({ status: 200, body: HD.compose(x, x.mode, { candidates: [{ registryKey: 'comed', display: CE2.display, eiaId: CE2.eiaIds[0] }], states: ['IL'], confident: true, source: 't' },
      [{ entry: CE2, r: { outcome: 'features', circuits: cc, source: { key: 'comed', label: 'ComEd hosting capacity', grain: 'circuit', addressResolved: true, distanceM: 5 } } }], [], 41.78383, -87.61579) });
  }
  async function king(id, scope, uid) {
    return (await H.readFeasibility(null, 'x.example', 0, { scope: scope, lat: 41.78383, lng: -87.61579, card: { address: '6100 S King Dr', state: 'IL', city: 'Chicago', circuit: { id: id, freeKw: 560, sizedOn: 'load' } } }, { uid: uid, email: 'k@x.example', orgId: 'x.example' }, { headers: {} }, Object.assign({}, deps, { hosting: kingDoor }))).study;
  }
  var k1 = await king('Z13731', 'bess', 'king'), t1 = JSON.stringify(k1);
  ok('the study is judged on the card\'s circuit: 560 kW of load, 1,350 kW of generation', askedFor[0] === 'Z13731' && k1.facts.circuit === 'Z13731' && k1.facts.batteryKw === 560 && k1.facts.genKw === 1350, k1.facts);
  ok('and never another circuit\'s "no generation capacity"', !/No generation capacity|does not export/.test(t1) && k1.qualification.gates[0].checks.filter(function (c) { return c.key === 'capacity'; })[0].status === 'pass', k1.qualification.gates[0].checks[0]);
  ok('how many are published, and which serves the site is the utility\'s answer', /5 circuits are published at this point; this study is judged on Z13731, the site card's\. The most load is on Z13786, 950 kW\. Which circuit serves the site is ComEd's answer\./.test(t1), t1.match(/5 circuits[^"]{0,220}/));
  var k2 = await king('z 13731', '', 'king'), c2 = k2.decisions.filter(function (d) { return d.key === 'compute'; })[0];
  ok('the name matches case and spaces aside, and all three cases stand on one circuit', k2.facts.circuit === 'Z13731' && k2.facts.loadKw === 560 && c2.freeKw !== 950, k2.facts);
  var k3 = await king('Z99999', 'bess', 'king');
  ok('a card\'s circuit no longer published there is said, and the study reads the ranked one', k3.facts.circuit === 'Z13786' && /The site card's circuit, Z99999, is not among the circuits published at this point now, so this study reads Z13786 instead\./.test(JSON.stringify(k3)), k3.facts);
  var k4 = await king('', 'bess', 'king');
  ok('no circuit on the card: the door\'s own ranking, as before', k4.facts.circuit === 'Z13786' && /judged on Z13786\. Which/.test(JSON.stringify(k4)) && !/site card's/.test(JSON.stringify(k4)), k4.facts);
  var k5 = await king('Z13747', '', 'king2'), c5 = k5.decisions.filter(function (d) { return d.key === 'compute'; })[0];
  ok('compute short on the card\'s circuit names the one with more load', c5.decision !== 'verify' || /Another circuit published at this point, Z13786, shows 950 kW of load/.test(c5.conditions.join(' ')), c5);
  var plainAsk = await kingDoor({ mode: 'storage' }), junk = await kingDoor({ mode: 'storage', circuit: { id: 'Z13731' } });
  ok('the door with no circuit named, or not a name, answers as it always did', plainAsk.body.asked === null && junk.body.asked === null && plainAsk.body.best === junk.body.best);
  console.log('tfeasibility: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(function (err) { console.log('FAIL', err && err.stack || err); process.exit(1); });
