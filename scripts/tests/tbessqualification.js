/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   tbessqualification.js — the three gates a battery site is taken through (api/_lib/bess-qualification.js) and the
   battery's own Feasibility 0 study built on them (api/_lib/feasibility.js, scope 'bess').

   What is held: every check answers from what was READ and says so when it was not; a No-Go only on a lot that was
   read whole and fits no enclosure, NEVER on the utility's published capacity (2026-12-29: a capacity figure under
   the floor is verified with the utility, and the site stays in screening); a moratorium holds a site only when the lot is inside the jurisdiction that adopted it; the row the board
   takes carries only the board's own labels; and no commercial term (a rent, a contract price, a customer) is in core. */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
var Q = require(path.join(ROOT, 'api/_lib/bess-qualification.js')), F = require(path.join(ROOT, 'api/_lib/feasibility.js'));
var SP = require(path.join(ROOT, 'api/_lib/portfolio/assess-space.js')), BF = require(path.join(ROOT, 'scripts/_lib/bess-fixtures.js'));
var ZD = require(path.join(ROOT, 'data/zoning/measures.json'));
var pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' ' + JSON.stringify(extra).slice(0, 900) : '')); } }
function plain(x) { return JSON.parse(JSON.stringify(x)); }
function by(q, gate) { var o = {}; q.gates[gate || 0].checks.forEach(function (k) { o[k.key] = k; }); return o; }
function row(q, title) { var i = q.crm.header.indexOf(title); return i < 0 ? undefined : q.crm.row[i]; }

var NOW = '2026-12-27T00:00:00Z', RING = BF.ring();
var SPACE = plain(SP.measure(RING, { ok: true, list: [], source: 'test' }, {})), SPACE50 = plain(SP.measure(RING, { ok: true, list: [], source: 'test' }, { setbackFt: 50 }));
var POWER = BF.POWER, FLOOD = BF.FLOOD;
/* ONE copy of the "everything read" input: the fixtures' (the Monday send's test judges the same site) */
function inp(over) { return BF.judgeInput(Object.assign({ now: NOW, space: SPACE, spaceStatute: SPACE50 }, over || {})); }

/* 1. the board: the tracking board's own columns, and nothing of a contract's */
var B = Q.BOARD, titles = B.columns.map(function (c) { return c.title; });
ok('eight groups, in the pipeline\'s order', Object.keys(B.groups).join() === 'intake,g1,g2,lease,fg,epc,build,hold');
ok('every column has a title and a type the door knows', B.columns.every(function (c) { return c.title && /^(name|text|long_text|numbers|status|dropdown|date|link|location|people)$/.test(c.type); }));
ok('no title twice', titles.filter(function (t, i) { return titles.indexOf(t) !== i; }).length === 0);
ok('a status or dropdown the study writes lists its labels', B.columns.every(function (c) { return c.skip || !/^(status|dropdown)$/.test(c.type) || (Array.isArray(c.labels) && c.labels.length > 0); }));
ok('the gate columns are there: fifteen for Gate 1', titles.filter(function (t) { return /^G1: /.test(t); }).length >= 15 && titles.filter(function (t) { return /^G2: /.test(t); }).length >= 3 && titles.filter(function (t) { return /^FG: /.test(t); }).length >= 5);
var priced = B.columns.filter(function (c) { return /Voltus|VPP|rent|Lease term|estimate|fee/i.test(c.title); });
ok('a column that carries a contract\'s price or a rent is a person\'s, or lists only neutral labels', priced.length >= 6 && priced.every(function (c) { return c.skip || (c.labels || []).every(function (l) { return !/[$\d]/.test(l); }) && c.type !== 'numbers'; }), priced);
var SRC = fs.readFileSync(path.join(ROOT, 'api/_lib/bess-qualification.js'), 'utf8');
ok('core names no tenant and no customer', !/Wolf|\bWIP\b|Solela|Francis/i.test(SRC));
ok('no rent, lease price or programme price is in core', !/\$\s?\d[\d,.]*\s*(\/|per)\s*(sq|kW-?(yr|year|month)|MW-?(day|yr|year))/i.test(SRC) && !/rent[^.\n]{0,40}\$\s?\d/i.test(SRC));
ok('what is reported research says when it was read', /^\d{4}-\d{2}-\d{2}$/.test(Q.READ) && Q.REFERENCE && Q.STATUTES);

/* 2. everything read: the site goes into Gate 1 with conditions, never a plain Go */
var q = Q.judge(inp()), g = by(q);
ok('three gates: 15, 2 and 5 checks', q.gates.length === 3 && q.gates[0].checks.length === 15 && q.gates[1].checks.length === 2 && q.gates[2].checks.length === 5);
ok('no note is cut through a word or a sentence', q.gates.every(function (G) { return G.checks.every(function (k) { return /[.:\u2026]$/.test(k.note) && k.note.length <= 1200; }); }), q.gates.map(function (G) { return G.checks.filter(function (k) { return !/[.:\u2026]$/.test(k.note); }).map(function (k) { return k.key + ' …' + k.note.slice(-30); }); }));
ok('the jurisdiction\'s known items are a list of their own, never crammed into a cell', q.zpd.length >= 3 && q.gates[1].checks[1].note.length < 300 && /listed with this gate/.test(q.gates[1].checks[1].note) && q.crm.columns.some(function (x) { return x.column === 'G2: ZPD open issues' && x.value.split('\n').length === q.zpd.length; }));
ok('every check says what it is, where it stands and why', q.gates.every(function (G) { return G.checks.every(function (k) { return k.n > 0 && k.key && k.label && k.record && /^(pass|conditional|risk|open|unknown)$/.test(k.status) && k.note.length > 20; }); }));
ok('the tally adds up', q.gates.every(function (G) { var t = G.tally; return t.pass + t.conditional + t.risk + t.open + t.unknown === G.checks.length; }));
ok('the verdict is a Conditional Go into Gate 1', q.verdict.key === 'conditional' && q.verdict.label === 'Conditional Go' && q.verdict.group === 'g1' && q.verdict.groupTitle === B.groups.g1 && q.verdict.next.length >= 3, q.verdict);
var VERDICTS = (SRC.slice(SRC.indexOf('function verdictOf'), SRC.indexOf('function crmOf')).match(/label = '[^']+'/g) || []).map(function (x) { return x.slice(9, -1); });
VERDICTS = VERDICTS.filter(function (x, i) { return VERDICTS.indexOf(x) === i; });
ok('no verdict the library can give is a plain Go (the board\'s Go label is a person\'s to set)', VERDICTS.sort().join('|') === 'Active / Screening|Conditional Go|No-Go|On Hold', VERDICTS);
ok('capacity is the utility\'s published figure, and is said not to be a commitment', g.capacity.status === 'pass' && /3,500 kW/.test(g.capacity.value) && /not a commitment/.test(g.capacity.note));
ok('the lot is unincorporated Kane County, under the state\'s siting statute', q.jurisdiction.type === 'unincorporated' && q.jurisdiction.ahj === 'Kane County' && q.jurisdiction.statute && /5-12024/.test(q.jurisdiction.statute.cite));
ok('space is measured twice: the fire code\'s clearances and the statute\'s setbacks', g.space.status === 'pass' && q.design.fit > q.design.fitStatute && q.design.fitStatute > 0 && /50 ft from the lot lines/.test(g.space.note), q.design);
ok('a pipeline mapped across the lot is a condition, and the one-call request is named', g.underground.status === 'conditional' && /JULIE/.test(g.underground.note));
ok('a hydrant inside the model code\'s distance passes, with whose rule it is', g.hydrant.status === 'pass' && /IFC 507\.5\.1/.test(g.hydrant.note) && /fire marshal/.test(g.hydrant.note));
ok('the far corner of the lot needs its own fire lane', g.access.status === 'conditional' && /150 ft/.test(g.access.note));
ok('no moratorium on file is conditional, never a pass', g.permitting.status === 'conditional' && /None on file for Kane County/.test(g.permitting.value) && /not a finding that none exists/.test(g.permitting.note));
ok('the statute\'s clock gives the timeline', q.timeline.months === 5 && /60 days/.test(q.timeline.words));
ok('documents a person produces are open, each with what stands in meanwhile', ['plat', 'title', 'topo', 'geotech', 'host-terms'].every(function (k) { return g[k].status === 'open'; }) && /Drummer/.test(g.geotech.note) && /3\.1 ft of relief/.test(g.topo.note));
ok('a desktop screen never says no environmental study is needed', g.environmental.status !== 'pass' && /Phase I/.test(g.environmental.note));
ok('the owner of record is a tax record, not title', g.ownership.status === 'conditional' && /not title/.test(g.ownership.note));
ok('the host\'s terms are a person\'s: nothing is offered from the study', /nothing is offered or recorded/.test(g['host-terms'].note) && !/\$/.test(g['host-terms'].note));
ok('Gate 2 and the Final Gate are a person\'s, each with what the study hands over', by(q, 1).design.status === 'open' && by(q, 1).zpd.status === 'open' && q.zpd.length >= 3 && q.gates[2].checks.every(function (k) { return k.status === 'open'; }));

/* 3. the row the board takes: the board's own columns and labels, nothing else */
var colBy = {}; B.columns.forEach(function (c) { colBy[c.title] = c; });
ok('the row is the board\'s header, column for column, led by the group', q.crm.header.join('|') === ['Group'].concat(titles).join('|') && q.crm.row.length === titles.length + 1 && q.crm.row[0] === B.groups.g1);
ok('every value is the column\'s own kind', q.crm.columns.every(function (x) {
  var c = colBy[x.column]; if (!c || c.skip) return false;
  if (c.type === 'status' || c.type === 'dropdown') return c.labels.indexOf(x.value) >= 0;
  if (c.type === 'numbers') return typeof x.value === 'number' && isFinite(x.value);
  if (c.type === 'location' && typeof x.value === 'object') return isFinite(x.value.lat) && isFinite(x.value.lng) && typeof x.value.address === 'string';
  return typeof x.value === 'string' && x.value.length > 0;
}), q.crm.columns.filter(function (x) { var c = colBy[x.column]; return !c || c.skip || (/status|dropdown/.test(c.type) && c.labels.indexOf(x.value) < 0) || (/text/.test(c.type) && typeof x.value !== 'string'); }));
ok('the address is a place on the map, and a line of text in the file', row(q, 'Address') === '1 Main St, Elburn, IL 60119' && q.crm.columns.filter(function (x) { return x.column === 'Address'; })[0].value.lat === BF.LAT);
ok('a person\'s columns and the priced ones are left blank', B.columns.filter(function (c) { return c.skip; }).every(function (c) { return row(q, c.title) === ''; }));
ok('the status, the battery and the market are in it', row(q, 'Go/No-Go status') === 'Conditional Go' && row(q, 'Planned battery MW') === 2 && row(q, 'MWh') === 8 && row(q, 'Duration hrs') === 4 && row(q, 'In PJM') === 'Yes' && row(q, 'PJM zone') === 'ComEd' && row(q, 'Available hosting capacity (MW)') === 3.5);
ok('the jurisdiction and the timeline are in it', row(q, 'G1: Jurisdiction type') === 'Unincorporated County (5-12024)' && row(q, 'G1: Est. permit timeline (mos)') === 5 && row(q, 'G1: Utility capacity map') === 'Pass');
ok('the link to the site is the door\'s to add, never the study\'s', row(q, 'Site Folder / ClearSky Link') === '');
ok('the item is named for the site', typeof q.crm.item === 'string' && /1 Main St/.test(q.crm.item) && q.crm.group === 'g1');

/* 4. nothing read: still screening, never a No-Go */
var e = Q.judge({ now: NOW, card: { state: 'IL' }, floorKw: 100, zoningData: ZD }), ge = by(e);
ok('nothing read is Active / Screening', e.verdict.key === 'screening' && e.verdict.label === 'Active / Screening' && e.verdict.group === 'intake');
ok('a check with nothing read is unknown or open, never pass or fail', e.gates[0].checks.every(function (k) { return k.status === 'unknown' || k.status === 'open'; }), e.gates[0].checks.filter(function (k) { return k.status !== 'unknown' && k.status !== 'open'; }));
ok('the county not resolved is said, and is not "none on file"', ge.permitting.status === 'unknown' && /county the lot is in was not resolved/.test(ge.permitting.note));
ok('a state the tracker does not cover is said', /does not cover TX yet/.test(by(Q.judge({ now: NOW, card: { state: 'TX' }, zoningData: ZD })).permitting.note));
ok('what was not read is listed', e.notRead.length === 1 && /around the lot was not read/.test(e.notRead[0]) && /tracker was not read/.test(by(Q.judge({ now: NOW, card: { state: 'IL' } })).permitting.note));
var half = Q.judge(inp({ vicinity: BF.vicinity({ around: BF.failed('OpenStreetMap'), wetlands: BF.failed('The National Wetlands Inventory') }) })), gh = by(half);
ok('a part that failed leaves its checks unread, with the service\'s own reason', gh.hydrant.status === 'unknown' && gh.access.status === 'unknown' && /did not answer/.test(gh.hydrant.note) && half.verdict.key === 'conditional');
ok('and the environmental check says what it could not read', /wetland/i.test(gh.environmental.note) && gh.environmental.status !== 'pass');

/* 5. HOSTING CAPACITY IS NEVER A NO-GO ON ITS OWN (2026-12-29, Tommy: "the tool must never auto-declare a site No-Go
   from hosting capacity alone. Hosting capacity is verified manually first"). A figure that was read and is under
   the floor is a condition a person clears with the utility, and the site stays in screening. */
var low = Q.judge(inp({ power: Object.assign({}, POWER, { storageKw: 60, loadKw: 60 }) })), gl = by(low).capacity;
ok('capacity under the floor is verified with the utility, with the figure, and is never a No-Go', low.verdict.key === 'verify' && low.verdict.label === 'Active / Screening' && low.verdict.group === 'intake' && /60 kW/.test(low.verdict.reasons.join(' ')) &&
  /does not rule a site out on its own/.test(low.verdict.reasons.join(' ')) && row(low, 'Go/No-Go status') === 'Active / Screening' && /verified with the utility before a site is ruled in or out/.test(low.verdict.words), low.verdict);
ok('its check is a condition, never a fail, and says what clears it', gl.status === 'conditional' && gl.short === true && row(low, 'G1: Utility capacity map') === 'Conditional' && /Verify it with ComEd: its own hosting-capacity map at the address, then a pre-application report on circuit W4512\./.test(gl.note), gl);
ok('and the first next step is that verification', /^Verify it with ComEd/.test(low.verdict.next[0]) && low.verdict.next.filter(function (x) { return /pre-application/.test(x); }).length === 1, low.verdict.next);
/* no capacity figure, on either side, on any reading, reaches No-Go or a failed check */
var caps = [];
[0, 1, 50, 99, 100, 5000].forEach(function (kw) {
  [{ storageKw: kw, loadKw: kw }, { storageKw: 0, loadKw: kw }, { storageKw: kw, loadKw: 0 }, { storageKw: null, loadKw: kw },
   { storageKw: 0, loadKw: kw, genKw: 0, genFreeKw: 0, batteryKw: kw, sizedOn: 'load' }, { storageKw: kw, loadKw: 0, genKw: kw, genFreeKw: kw, batteryKw: 0, sizedOn: 'load' }].forEach(function (pw) {
    var j = Q.judge(inp({ power: Object.assign({}, POWER, pw) })); caps.push([kw, by(j).capacity.status, j.verdict.label, row(j, 'Go/No-Go status'), row(j, 'G1: Utility capacity map')]);
  });
});
ok('no capacity figure makes a No-Go or a failed capacity check', caps.every(function (x) { return x[1] !== 'risk' && x[2] !== 'No-Go' && x[3] !== 'No-Go' && x[4] !== 'Fail'; }), caps.filter(function (x) { return x[1] === 'risk' || x[2] === 'No-Go' || x[4] === 'Fail'; }));
ok('the gates\' own source gives a No-Go to the lot alone', /if \(sp\.status === 'risk'\) \{\s*key = 'no-go'/.test(SRC) && !/cap0\.status === 'risk'/.test(SRC));

/* 5a. THE SIDE A BATTERY IS JUDGED ON, AND BOTH SIDES SAID. The regression fixture: ComEd's F575 / F3563 at TDC457 /
   S0589 (480-484 W 16th St, Chicago Heights): net load capacity 790 kW, net generation capacity 0 kW, queue 0. The
   study read its both-ways figure (0 kW) and called the site a No-Go. */
var COMED = { name: 'ComEd', key: 'comed', basis: 'territory' };
function comedScreen(h) { return Object.assign(BF.screen(), { utility: COMED, hosting: Object.assign({ coverage: 'read', queuedKw: 0, direct: true, confident: true }, h) }); }
function gatesOn(h, card) { var sc = comedScreen(h), c = card || BF.card({ county: 'Kane', countyFips: '17089', size: null }); return Q.judge(inp({ screen: sc, card: c, power: F.powerOf(sc, c) })); }
var F575 = { loadKw: 790, genKw: 0, storageKw: 0, circuit: 'F575', circuitAlias: 'F3563', substation: 'S0589', substationName: 'TDC457', batteryProfile: 'Yes' };
var f575 = gatesOn(F575), g575 = by(f575).capacity;
ok('F575: the gates judge the battery on its 790 kW of net load capacity, not the 0 kW both ways', /^790 kW of load capacity \u00b7 0 kW of generation capacity/.test(g575.value) && row(f575, 'Available hosting capacity (MW)') === 0.79, g575.value);
ok('F575: amber, a battery that does not export or limits its export up to the load capacity; export needs ComEd\'s study', g575.status === 'conditional' && g575.short === false && row(f575, 'G1: Utility capacity map') === 'Conditional' &&
  /does not export, or limits its export, up to the load capacity: export needs ComEd\'s study/.test(g575.note), g575.note);
ok('F575: a Conditional Go into Gate 1, never a No-Go', f575.verdict.key === 'conditional' && f575.verdict.label === 'Conditional Go' && row(f575, 'Go/No-Go status') === 'Conditional Go', f575.verdict);
ok('F575: the circuit and the substation under both of their names', /circuit F575 \(alias F3563\) \u00b7 TDC457 \(alias S0589\)/.test(g575.value) && row(f575, 'Substation') === 'TDC457 (alias S0589)' && /on circuit F575 \(alias F3563\)/.test(f575.verdict.next[0]), [g575.value, f575.verdict.next[0]]);
/* the queue beside the figure: the study asks about a LOAD, whose own queue ComEd does not publish, so the DER queue
   ComEd prints on its map is the one the door carries with the battery (F573: 11,610 kW, once "queue not published") */
function queueSaid(bt, over) { return by(gatesOn(Object.assign({}, F575, { queuedKw: null, battery: Object.assign({ sizedOn: 'load', kw: 790, publishedKw: 790, queuedKw: null, queue: null, exportKw: 0, genKw: 0, genQueuedKw: null, genQueue: null, capKw: null }, bt) }, over))).capacity.value.split(' \u00b7 ').slice(4).join(' \u00b7 '); }
ok('F573: ComEd\'s DER queue is said, never "not published"', queueSaid({ genQueuedKw: 11610, genQueue: 'subtract' }) === 'DER queue 11,610 kW', queueSaid({ genQueuedKw: 11610, genQueue: 'subtract' }));
ok('F575: a queue of nothing is a queue of nothing', queueSaid({ genQueuedKw: 0, genQueue: 'subtract' }) === 'DER queue 0 kW');
ok('a figure already net of its queue, and a feeder\'s queue beside a section\'s figure, say so', queueSaid({ genQueuedKw: 500, genQueue: 'netted' }) === 'DER queue 500 kW (already netted)' && queueSaid({ genQueuedKw: 500, genQueue: 'context' }) === 'DER queue 500 kW (the feeder\'s, beside this figure)');
ok('a queue the question did not read is not "not published"', queueSaid({ exportKw: null, genKw: null, genNotAsked: true }) === 'DER queue not read' && queueSaid({ exportKw: null, genKw: null, genUnanswered: true }) === 'DER queue not read' && queueSaid({}) === 'DER queue not published');
ok('a queue of load is said beside it where the utility publishes one', queueSaid({ genQueuedKw: 40, genQueue: 'subtract', queuedKw: 120, queue: 'subtract' }) === 'DER queue 40 kW \u00b7 load queue 120 kW' && /load queue 120 kW \(the feeder's, beside this figure\)$/.test(queueSaid({ genQueuedKw: 40, genQueue: 'context', queuedKw: 120, queue: 'context' })));
ok('an answer with no word for a battery reads as it always did', queueSaid({ sizedOn: 'both' }, { queuedKw: 34 }) === 'queue 34 kW' && queueSaid({ sizedOn: 'both' }, { queuedKw: 34, queueNetted: true }) === 'queue 34 kW (already netted)' && queueSaid({ sizedOn: 'both' }) === 'queue not published');
var z137 = gatesOn({ loadKw: 2160, genKw: 356.52, storageKw: 356.52, circuit: 'Z13783', circuitAlias: 'F5715', substation: 'S0667', substationName: 'TSS137' }), gz = by(z137).capacity;
ok('Z13783: both sides above zero is a pass on the load side, and the export limit is the generation side', gz.status === 'pass' && /^2,160 kW of load capacity \u00b7 357 kW of generation capacity/.test(gz.value) && /a battery that exports is held to that, one that does not to the load capacity/.test(gz.note) && row(z137, 'Available hosting capacity (MW)') === 2.16, gz);
var dead = gatesOn({ loadKw: 0, genKw: 0, storageKw: 0, circuit: 'X900', substation: 'S1' }), gd = by(dead).capacity;
ok('nothing on either side: verify with ComEd, the site stays in screening, never a No-Go', dead.verdict.key === 'verify' && row(dead, 'Go/No-Go status') === 'Active / Screening' && gd.status === 'conditional' && /0 kW of load capacity, under the 100 kW floor/.test(gd.note) && /Verify it with ComEd/.test(gd.note), dead.verdict);
var big = gatesOn(F575, BF.card({ county: 'Kane', countyFips: '17089', size: { kw: 2000, kwh: 8000 } }));
ok('a planned battery larger than the load capacity is sized to the circuit, in those words', by(big).capacity.status === 'conditional' && /The planned battery \(2,000 kW\) is more than the 790 kW of load capacity the circuit shows/.test(by(big).capacity.note), by(big).capacity.note);
var TINY = BF.ring(24, 24), SPT = plain(SP.measure(TINY, { ok: true, list: [], source: 'test' }, {}));
var tight = Q.judge(inp({ space: SPT, spaceStatute: null }));
ok('a lot no enclosure fits is a No-Go on space', by(tight).space.status === 'risk' && tight.verdict.key === 'no-go', by(tight).space);
var cab = Q.judge(inp({ space: SPT, spaceStatute: null, card: BF.card({ countyFips: '17089', size: { kw: 250, kwh: 500 } }) }));
ok('but a cabinet-scale battery is not refused on an enclosure\'s footprint', by(cab).space.status === 'conditional' && cab.verdict.key !== 'no-go' && /outdoor cabinets/.test(by(cab).space.note));
var blind = Q.judge(inp({ space: plain(SP.measure(TINY, { ok: false, reason: 'the building footprints did not answer' }, {})), spaceStatute: null }));
ok('and never when the buildings on the lot were not read', by(blind).space.status !== 'risk' && blind.verdict.key !== 'no-go');
var nolot = Q.judge(inp({ space: null, spaceStatute: null, parcel: { ok: false, reason: 'no parcel layer answers here' } }));
ok('a lot that was not measured is unknown, with the parcel\'s reason', by(nolot).space.status === 'unknown' && /no parcel layer answers here/.test(by(nolot).space.note) && nolot.verdict.key === 'screening');

/* 6. a moratorium holds the lot only inside the jurisdiction that adopted it (the tracker matches by county) */
function at(j, fips, county) { return Q.judge(inp({ card: BF.card({ county: county, countyFips: fips, city: '' }), vicinity: BF.vicinity({ jurisdiction: j }) })); }
var WC = { status: 'read', state: 'IL', stateFips: '17', county: { name: 'DuPage', full: 'DuPage County', fips: '17043' }, incorporated: true, place: { name: 'West Chicago', full: 'West Chicago city', kind: 'city' }, subdivision: null, via: 'geocoder', source: 'US Census Bureau boundaries' };
var inside = at(WC, '17043', 'DuPage'), gi = by(inside);
ok('inside the city that adopted it: On Hold', gi.permitting.status === 'risk' && inside.verdict.key === 'hold' && inside.verdict.label === 'On Hold' && /West Chicago/.test(inside.verdict.reasons.join(' ')) && row(inside, 'Go/No-Go status') === 'On Hold' && row(inside, 'G1: Zoning status') === 'Blocker / Moratorium', gi.permitting);
ok('a municipality is outside the county statute, and its zoning controls', inside.jurisdiction.type === 'municipality' && inside.jurisdiction.statute === null && inside.timeline.months == null && row(inside, 'G1: Jurisdiction type') === 'Suburban Municipality');
var UN = Object.assign({}, WC, { incorporated: false, place: null }), outside = at(UN, '17043', 'DuPage'), go = by(outside);
ok('unincorporated land in the same county is not held by the city\'s moratorium, and is told it is nearby', go.permitting.status === 'conditional' && outside.verdict.key === 'conditional' && /NOT inside: [^.]*City of West Chicago/.test(go.permitting.note), go.permitting);
/* the tracker's Illinois research (2026-12-27): a city's pause holds a lot INSIDE that city and is only named to its neighbours */
var BT = Object.assign({}, WC, { place: { name: 'Batavia', full: 'Batavia city', kind: 'city' }, county: { name: 'Kane', full: 'Kane County', fips: '17089' } }), inBat = at(BT, '17089', 'Kane');
ok('Batavia\'s moratorium, as reported, holds a lot inside Batavia', by(inBat).permitting.status === 'risk' && inBat.verdict.label === 'On Hold' && /Batavia/.test(inBat.verdict.reasons.join(' ')) && /2027-06-20/.test(by(inBat).permitting.note), by(inBat).permitting);
ok('and unincorporated land in DuPage County is told of both cities, held by neither', /City of Batavia/.test(go.permitting.note) && go.permitting.status === 'conditional');
/* Michigan, on file for batteries only: a charter township's own moratorium is the lot's, by name AND kind */
function mi(place, sub) { var v = BF.vicinity(); v.jurisdiction = Object.assign({}, v.jurisdiction, { state: 'MI', stateFips: '26', county: { name: 'Kalamazoo', full: 'Kalamazoo County', fips: '26077' }, incorporated: !!place, place: place, subdivision: sub }); return Q.judge(inp({ vicinity: v, card: BF.card({ state: 'MI', county: 'Kalamazoo', countyFips: '26077', city: '' }) })); }
var OSH = { name: 'Oshtemo', full: 'Oshtemo charter township', kind: 'charter township' }, inOsh = mi(null, OSH), kOsh = by(inOsh).permitting;
ok('a lot in Oshtemo Township is held by "Oshtemo Charter Township", as reported', inOsh.jurisdiction.type === 'township' && inOsh.jurisdiction.ahj === 'Oshtemo Township' && kOsh.status === 'risk' && inOsh.verdict.label === 'On Hold' && /Oshtemo Charter Township/.test(inOsh.verdict.reasons.join(' ')), kOsh);
var inTex = mi(null, { name: 'Texas', full: 'Texas charter township', kind: 'charter township' }), kTex = by(inTex).permitting;
ok('the township next door is told of it and held by none of them', kTex.status === 'conditional' && /NOT inside: [^.]*Oshtemo Charter Township/.test(kTex.note) && /None on file for Texas Township/.test(kTex.value), kTex);
var inVil = mi({ name: 'Richland', full: 'Richland village', kind: 'village' }, { name: 'Richland', full: 'Richland township', kind: 'township' }), kVil = by(inVil).permitting;
ok('a village inside the township it is named for is neither held nor cleared by the township\'s measure: a person is asked', inVil.jurisdiction.type === 'municipality' && kVil.status === 'conditional' && inVil.verdict.label !== 'On Hold' && /Richland Township/.test(kVil.note) && !/NOT inside: [^.]*Richland Township/.test(kVil.note), kVil);
ok('a state on file for batteries only reads its battery records and says nothing of "no coverage"', !/no coverage|does not cover/i.test(kTex.note) && /Tracker as of 2026-12-27/.test(kTex.note));
var WH = Object.assign({}, WC, { place: { name: 'Wheaton', full: 'Wheaton city', kind: 'city' } });
ok('another city in that county is not held either', by(at(WH, '17043', 'DuPage')).permitting.status === 'conditional');
var noJur = Q.judge(inp({ card: BF.card({ county: 'DuPage', countyFips: '17043' }), vicinity: BF.vicinity({ jurisdiction: BF.failed('The Census boundary service') }) })), gn = by(noJur);
ok('with the jurisdiction not read a moratorium in the county is a question, not a hold', gn.permitting.status === 'conditional' && /reported in this county/.test(gn.permitting.value) && noJur.verdict.key !== 'hold', gn.permitting);
var GR = { status: 'read', state: 'IL', stateFips: '17', county: { name: 'Grundy', full: 'Grundy County', fips: '17063' }, incorporated: false, place: null, subdivision: null, via: 'geocoder', source: 'US Census Bureau boundaries' };
var gr = by(at(GR, '17063', 'Grundy'));
ok('a county moratorium older than the state statute is a question for the county, not a hold', gr.permitting.status === 'conditional' && /older than the state statute/.test(gr.permitting.value) && /5-12024/.test(gr.permitting.note), gr.permitting);
var CHI = { status: 'read', state: 'IL', stateFips: '17', county: { name: 'Cook', full: 'Cook County', fips: '17031' }, incorporated: true, place: { name: 'Chicago', full: 'Chicago city', kind: 'city' }, subdivision: null, via: 'geocoder', source: 'US Census Bureau boundaries' };
var chi = at(CHI, '17031', 'Cook');
ok('Chicago is its own jurisdiction type', chi.jurisdiction.type === 'chicago' && row(chi, 'G1: Jurisdiction type') === 'Chicago' && /Special Use|special use/.test(JSON.stringify(by(chi).zoning)));
var OH = { status: 'read', state: 'OH', stateFips: '39', county: { name: 'Franklin', full: 'Franklin County', fips: '39049' }, incorporated: false, place: null, subdivision: { name: 'Madison', full: 'Madison township', kind: 'township' }, via: 'geocoder', source: 'US Census Bureau boundaries' };
var oh = Q.judge(inp({ card: BF.card({ state: 'OH', county: 'Franklin', countyFips: '39049', address: '1 Main St, Columbus, OH' }), vicinity: BF.vicinity({ jurisdiction: OH }), screen: Object.assign(BF.screen(), { utility: { name: 'AEP Ohio', basis: 'utility' } }) }));
ok('outside Illinois no Illinois statute, fee or one-call centre is quoted', oh.jurisdiction.statute === null && !/ILCS|JULIE|ComEd/.test(JSON.stringify(oh.gates)) && row(oh, 'PJM zone') === 'AEP' && row(oh, 'ComEd rebate eligible') !== 'Yes', JSON.stringify(oh.gates).match(/.{60}(ILCS|JULIE|ComEd).{60}/));
ok('where townships zone, the township is named', oh.jurisdiction.type === 'township' && /Madison/.test(oh.jurisdiction.ahj));

/* 6b. New Jersey (2027-01-01): its own law, one-call centre, noise limit and interconnection rules, and none of Illinois's */
function njAt(place, sub, parcel, size) { return Q.judge(inp({ card: BF.card(Object.assign({ state: 'NJ', county: 'Middlesex', countyFips: '34023', address: '1 Test Ave, Edison, NJ 08837' }, size || {})), parcel: parcel || inp().parcel,
  vicinity: BF.vicinity({ jurisdiction: { status: 'read', state: 'NJ', stateFips: '34', county: { name: 'Middlesex', full: 'Middlesex County', fips: '34023' }, incorporated: !!place, place: place || null, subdivision: sub, via: 'geocoder', source: 'US Census Bureau boundaries' } }),
  screen: Object.assign(BF.screen(), { utility: { name: 'PSE&G', basis: 'utility' } }) })); }
var EDT = { name: 'Edison', full: 'Edison township', kind: 'township' }, nj = njAt(null, EDT), nk = by(nj), njWords = JSON.stringify([nj.gates, nj.zpd, nj.reference, nj.timeline, nj.verdict]);
ok('a New Jersey township is a municipality that zones its own land, and no county is named as the zoner', nj.jurisdiction.type === 'township' && nj.jurisdiction.ahj === 'Edison Township' && /a township is a municipality and zones its own land/.test(nj.jurisdiction.words) && !/where it does not, the county does/.test(njWords) && row(nj, 'G1: Jurisdiction type') === 'Suburban Municipality', nj.jurisdiction);
ok('no Illinois rule in any gate, item or reference of a New Jersey study', !/Illinois|ILCS|JULIE|ComEd|Ill\. Adm/.test(njWords), njWords.match(/.{80}(Illinois|ILCS|JULIE|ComEd).{80}/));
ok('the use the state law permits, its 10 acres against this lot\'s, and the variance where it does not reach', /10 or more contiguous acres/.test(nk.zoning.note) && /P\.L\.2026, c\.84/.test(nk.zoning.note) && /use variance/.test(nk.zoning.note) && nk.zoning.status === 'open' && row(nj, 'G1: Zoning status') === 'TBD', nk.zoning.note);
var pOf = function (ac) { return Object.assign({}, inp().parcel, { acres: ac, source: 'nj', owner: null }); };
ok('a lot under the 10 acres says so, and one over it still waits on the district', /9\.81 acres, under the 10/.test(by(njAt(null, EDT, pOf(9.81))).zoning.note) && /12\.5 acres: in an industrial or commercial district it meets that size/.test(by(njAt(null, EDT, pOf(12.5))).zoning.note) && by(njAt(null, EDT, pOf(12.5))).zoning.status === 'open');
ok('the statute\'s clock, the one-call centre, the noise limit and the interconnection rules are New Jersey\'s', nj.timeline.months === 6 && /120 days/.test(nj.timeline.words) && /New Jersey One Call \(811\)/.test(nk.underground.note) && nj.zpd.some(function (x) { return /N\.J\.A\.C\. 7:29/.test(x); }) && /N\.J\.A\.C\. 14:8-5/.test(njWords) && /letter of interpretation/.test(nk.environmental.note));
var noOwner = by(njAt(null, EDT, pOf(12), { owner: '' }));
ok('the owner the state layer withholds is said, with who names it; the plat is the state\'s layer', /withholds the owner/.test(noOwner.ownership.note) && /state parcel layer/.test(noOwner.plat.note));
ok('references are the lot\'s own state\'s and dated as read', nj.referenceRead === '2027-01-01' && nj.reference.every(function (x) { return !x.state || x.state === 'NJ'; }) && nj.reference.some(function (x) { return x.state === 'NJ'; }) && chi.reference.every(function (x) { return x.state !== 'NJ'; }) && chi.reference.some(function (x) { return x.state === 'IL'; }) && chi.referenceRead === Q.READ);
ok('the tracker holds the New Jersey law of September 9, 2026 as enacted', BF.zoning === undefined || JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'data', 'zoning', 'measures.json'), 'utf8')).records.some(function (r) { return r.state === 'NJ' && r.status === 'enacted' && /c\.84/.test(r.title) && r.sources[0].kind === 'primary'; }));

/* 7. the battery's own study: the gate is the headline, and the two never disagree */
function study(over, scope) {
  var i = inp(over);
  return F.compose({ scope: scope === undefined ? 'bess' : scope, now: NOW, card: i.card, screen: i.screen, water: BF.water(), parcel: i.parcel, zoningData: i.zoningData, ring: RING, space: i.space, spaceStatute: i.spaceStatute, vicinity: i.vicinity, atlas: { radiusKm: 25, substations: [], lines: [], pipelines: [] } });
}
var s = study();
ok('one case, the battery, headed by the gate\'s verdict', s.scope === 'bess' && s.decisions.length === 1 && s.recommendation.words === 'Conditional Go' && s.decisions[0].words === 'Conditional Go' && s.recommendation.decision === 'conditions');
ok('the recommendation is the gate\'s reasons, then what it means', s.recommendation.text.indexOf(s.qualification.verdict.reasons[0]) === 0 && /Nothing here is a commitment/.test(s.recommendation.text));
ok('the review reads the vicinity, with the same labels a study always has', ['Wetlands', 'Topography', 'Site access', 'Fire hydrant'].every(function (l) { return s.review.some(function (r) { return r.label === l && r.value !== 'Not read'; }); }));
ok('the gaps say what was read as a desktop screen and who still produces the rest', s.gaps.some(function (x) { return /Wetlands/.test(x.item) && /desktop screen/.test(x.why); }) && s.gaps.some(function (x) { return /Zoning/.test(x.item) && x.who === 'Kane County'; }) && s.gapsTitle.length > 10);
ok('the test fit is the battery\'s: the planning layout, no compute', s.testfit.compute.length === 0 && /Planning layout: room for \d+/.test(s.testfit.bess.join(' ')) && s.testfit.totals.length === 1);
ok('nothing is listed as not read when everything was', s.notRead.length === 0, s.notRead);
var sLow = study({ screen: Object.assign(BF.screen(), { hosting: { coverage: 'read', loadKw: 60, storageKw: 60, circuit: 'W1' } }) });
ok('capacity under the floor reads Active / Screening on the card and the headline: to verify, never a No-Go', sLow.recommendation.words === 'Active / Screening' && sLow.recommendation.decision === 'verify' && sLow.decisions[0].decision === 'verify' && sLow.decisions[0].words === 'Active / Screening' &&
  /verified with the utility before a site is ruled in or out/.test(sLow.recommendation.text) && !/No-?Go/i.test(JSON.stringify([sLow.recommendation, sLow.decisions[0].words, sLow.qualification.verdict.label, sLow.qualification.crm.row])), sLow.recommendation);
ok('and the summary names it as something to verify', sLow.summary.challenges.some(function (x) { return /60 kW/.test(x) && /To verify with ComEd, not a no-go\./.test(x); }), sLow.summary.challenges);
var s575 = study({ screen: comedScreen(F575), card: BF.card({ county: 'Kane', countyFips: '17089', size: { kw: 790, kwh: 3160 } }) });
ok('F575 through the battery\'s own study: a Conditional Go on 790 kW of load capacity', s575.recommendation.words === 'Conditional Go' && s575.decisions[0].decision === 'conditions' && s575.decisions[0].freeKw === 790 && s575.decisions[0].sizedOn === 'load' &&
  s575.facts.batteryKw === 790 && s575.facts.genKw === 0 && s575.facts.circuit === 'F575 (alias F3563)', [s575.recommendation, s575.facts.circuit]);
ok('with export as a condition, in the utility\'s name', s575.decisions[0].conditions.some(function (x) { return /No generation capacity is free on this circuit: ask the utility what discharging to the grid would take/.test(x); }), s575.decisions[0].conditions);
var sTight = study({ space: SPT, spaceStatute: null });
ok('a space No-Go overrides a battery that cleared capacity, and says why', sTight.recommendation.decision === 'no-go' && sTight.decisions[0].decision === 'no-go' && /fits the lot/.test(sTight.decisions[0].reasons.join(' ')) && sTight.summary.challenges.some(function (x) { return /fits the lot/.test(x); }), sTight.decisions[0]);
var sHold = study({ card: BF.card({ county: 'DuPage', countyFips: '17043', city: 'West Chicago' }), vicinity: BF.vicinity({ jurisdiction: WC }) });
ok('a moratorium in the lot\'s own city is On Hold, first among the conditions', sHold.recommendation.words === 'On Hold' && sHold.recommendation.decision === 'hold' && /West Chicago/.test(sHold.decisions[0].conditions[0]) && sHold.summary.challenges.some(function (x) { return /West Chicago/.test(x); }), sHold.decisions[0].conditions);
/* a lot that holds no enclosure leads the answer (2026-12-30, 6100 S King Dr: a Conditional Go with "room for 0 enclosures" down in a table) */
var nearLot = Object.assign({}, inp().parcel, { nearest: true, nearestFt: 40 }), sZero = study({ space: SPT, spaceStatute: null, parcel: nearLot }), vZ = sZero.qualification.verdict;
ok('no enclosure on the nearest lot: still a Conditional Go on the board, and the headline says it', vZ.label === 'Conditional Go' && vZ.noFit === true && /^Conditional Go, but no enclosure fits the lot as read$/.test(vZ.headline) && row(sZero.qualification, 'Go/No-Go status') === 'Conditional Go', vZ);
ok('it is the first reason, the first step and the recommendation\'s first sentence', /^No .*fits the lot as read: .*nearest lot to the point, not the one under it/.test(vZ.reasons[0]) && /^Confirm which lot is the site's/.test(vZ.next[0]) && sZero.recommendation.text.indexOf(vZ.reasons[0]) === 0 && /if this is the right one, no enclosure fits it and the site is a No-Go/.test(sZero.recommendation.text) && !/clears the first screen/.test(sZero.recommendation.text), sZero.recommendation);
ok('the test fit\'s total does not read as a battery that fits', /on the circuit; no enclosure fits the lot as read/.test(sZero.testfit.totals[0]), sZero.testfit.totals);
ok('a lot with room keeps the plain headline', s.qualification.verdict.headline === 'Conditional Go' && s.qualification.verdict.noFit === false && !/no enclosure/.test(s.testfit.totals[0]));
/* the federal record's numbered names, in words */
var scU = BF.screen(); scU.power = Object.assign({}, scU.power || { distanceMi: 0.2 }, { substation: 'UNKNOWN157336' });
var iU = inp({ screen: scU }), sU = F.compose({ scope: 'bess', now: NOW, card: iU.card, screen: scU, water: { surface: { status: 'read', name: '', distanceM: 640 } }, parcel: { ok: true, zoning: false }, zoningData: iU.zoningData, ring: RING, space: iU.space, vicinity: iU.vicinity,
  atlas: { radiusKm: 25, substations: [{ name: 'UNKNOWN157336', lat: BF.LAT + 0.002, lng: BF.LNG, distanceKm: 0.3 }], lines: [], pipelines: [] } }), tU = JSON.stringify([sU.summary, sU.sections, sU.review, sU.infra, sU.maps.region.marks, sU.qualification]);
ok('an unnamed substation reads as one, in the words and on the aerial', !/UNKNOWN\d/.test(tU) && /Unnamed substation \(HIFLD 157336\)/.test(JSON.stringify(sU.summary)) && /Unnamed substation \(HIFLD 157336\)/.test(JSON.stringify(sU.maps.region.marks)), sU.maps.region.marks);
ok('a creek with no name and a parcel with no zoning are never a blank or "false"', !/: · /.test(tU) && !/zoning false/.test(tU) && /no zoning on the parcel record/.test(tU), (tU.match(/.{40}(: · |zoning false).{30}/) || [])[0]);
var sBlind = study({ screen: { errors: [] }, card: BF.card({ countyFips: '17089', circuit: null }) });
ok('capacity not read is Active / Screening, never a decision', sBlind.recommendation.words === 'Active / Screening' && sBlind.recommendation.decision === 'unread' && sBlind.decisions[0].decision === 'unread');
var all = study({}, '');
ok('the three-case study keeps its shape and carries the gates', all.scope === 'all' && all.decisions.length === 3 && all.title === 'Feasibility 0 study' && all.qualification.gates.length === 3 && all.sections.some(function (x) { return x.key === 'fiber'; }));
ok('scope bess at level 1 is the three-case deck\'s study', F.compose({ scope: 'bess', level: 1, card: BF.card() }).decisions.length === 3);

console.log('tbessqualification: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
