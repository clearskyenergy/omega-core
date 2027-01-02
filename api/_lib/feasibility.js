/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   feasibility.js — the Feasibility 0 study of one Site Finder site
   (2026-12-10; the Feasibility 0 / Feasibility 1 split 2026-12-14: this is
   the go / no-go, level 0; level 1 is the same readings under the
   Feasibility 1 deck's words, api/_lib/feasibility-deck.js).

   Tommy: "if i click on a site i should be able to run a due dilligence
   report it should call it a Feasibility 1 study and it should have a
   section for bess and a section for compute … connect to the grid atlas
   api's and the other engines needed to make a go no go decison … tells us
   about the ahj and the permitting and the fiber and the water and the
   parcel and costs".

   PURE. compose() takes what the engines READ at the site's point — the
   Grid Atlas screen (grid-screen.js: the nearest substation, the serving
   utility and its published capacity, fiber, the wholesale market), the
   water record (site-water.js), the parcel (api/parcel.js), the zoning
   tracker (omega-zoning-watch.js) and the two diligence checklists
   (grid-atlas-dd.js) — plus what the card itself holds (the circuit reading
   the rep sees, the battery the sizer picked, the listing's price), and
   answers a report: a decision for a battery and a decision for compute,
   each with its reasons, then the sections a person reads.

   THE HONESTY RULE is the platform's own: a figure is READ, or it is NOT
   READ and said so; nothing is defaulted. A first study never says a plain
   "Go": the furthest it reaches is "Go to Feasibility 1" (from a Feasibility
   1, "Go to Feasibility 2"), because capacity
   is confirmed only by the utility and fiber only by a carrier's quote.
   "No-go" is given only on a figure that was read and is under the floor.
   The floors are below, in one place, and each is printed with its
   decision.

   THE BATTERY STUDY AND ITS THREE GATES (2026-12-27, Tommy, of a developer's
   lead-qualification template: "I need the battery feasibility 0 study to do
   this … specifically for Bess"). Every study now carries `qualification`:
   the battery site's three gates, judged by bess-qualification.js from these
   same readings and from what site-vicinity.js read on and around the lot
   (`vicinity`: the jurisdiction, hydrants and roads, corridors, the
   neighbours, wetlands, soils, terrain, EPA's register). `scope: 'bess'`, at
   level 0, answers the battery alone: no compute, no fiber, the gate's
   verdict as the headline. Without `vicinity` the study reads as it always
   did, and each of those rows still says Not read. */
'use strict';

var DD = require('../../grid-atlas-dd.js');             /* the BESS and compute checklists, the ONE copy */
var ZW = require('../../omega-zoning-watch.js');        /* the zoning and legislation tracker's judge */
var Q = require('./bess-qualification.js');             /* a battery site's three gates, from the same readings */
var subName = require('../../omega-prime-project.js').subName;   /* a federal record with a number for a name, in words: the ONE rule */
var OSM = require('./osm.js');                          /* the ONE record of OpenStreetMap's credit and licence */
var LC = require('./listing-circuit');                  /* which utilities a battery is sized on the load side for: the ONE list (LOAD_SIZED) */
var LOTCAP = require('./lot-capacity');
var ST = require('./state-storage');                    /* what a state pays a battery, and whether it pays this one */

var VERSION = 4;   /* 4 (2026-12-29): the battery is judged on the load side where the Site Finder sizes it there (powerOf), and a published capacity figure alone never makes a no-go (verify) */
/* The floors a decision rests on. */
var FLOOR = {
  bessKw: 100,          /* under this much free capacity a commercial battery is not worth a study */
  computeItKw: 75,      /* the smallest compute unit: 75 kW of IT */
  pue: 1.3,             /* what that unit draws at the meter, as a multiple of its IT load */
  podsItKw: [75, 150, 350, 500, 750, 1000]
};
var SFHA = /^(A|AE|AH|AO|AR|A99|V|VE)\b/i;              /* FEMA's special flood hazard zones */

function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 300); }
function num(v) { var x = Number(v); return v == null || v === '' || !isFinite(x) ? null : x; }
function kw(n) { return Math.round(n).toLocaleString('en-US') + ' kW'; }
function row(label, value, note) { return { label: label, value: value == null || value === '' ? 'Not read' : String(value), note: note ? String(note) : '' }; }

/* the free capacity each side can use: the utility's own published figure
   through the screen first, else the reading the card already shows.

   WHICH SIDE A BATTERY IS JUDGED ON (2026-12-29, Tommy, of ComEd's H321, 0 kW of net generation capacity beside
   2,810 kW of net load capacity: "Use net load"). Where the serving utility is one the Site Finder sizes a battery
   on the load side for (listing-circuit.js LOAD_SIZED, the ONE list: ComEd), the battery's figure here is the load
   side too: what it can charge at. The generation side is kept beside it and said, never taken as the limit, and
   what discharging to the grid would take is a condition on the decision. Every other utility is judged as it was,
   on its storage figure. A card whose figure is the load side says so (circuit.sizedOn); that word stands only
   where the utility's map did not answer for this study, and the card's figure is then never read as a storage
   figure.

   THE STUDY ASKS THE DOOR ABOUT A LOAD, and reads the battery off the same answer (2026-12-29). So the load side is
   the battery's only where a load question reads the figure a battery is sized on (listing-circuit.js
   questionReads: not Rockland or United Illuminating, whose battery sides are on maps of their own; they are judged
   as they were). And the generation side comes from the door's own word for a battery at that circuit
   (hosting.battery: what is left after ITS queue, by its utility's rule), because a load question's `queuedKw` is a
   queue of load, and at some utilities it does not read the generation side at all: that is "not read", never a
   figure and never "none". Without that block the two published sides stand as they did. */
/* a circuit or a substation under both of its names, where the utility publishes two (ComEd: Feeder F575, Feeder
   Alias F3563; Substation TDC457, Substation Alias S0589) */
function named(name, alias, n) { var a = str(name, n), b = str(alias, 40); return a && b && a !== b ? a + ' (alias ' + b + ')' : a || b; }
/* MANY CIRCUITS AT ONE POINT (2026-12-29, Tommy, of 6100 S King Dr, where the card stood on Z13731 and the study
   judged Z13786: "this is a big no no"). ComEd publishes twelve there. The study is judged on the card's own circuit
   (the door is asked for it by name) and says how many are published, so one circuit's figure is never read as the
   address's. `circuitsOf` reads the door's answer; `circuitsWords` is the one sentence. */
function circuitsOf(body) {
  var cc = body && body.coverage === 'read' && Array.isArray(body.circuits) ? body.circuits : [], most = null;
  cc.forEach(function (x) { var k = x ? num(x.loadKw) : null; if (k != null && (!most || k > most.kw)) most = { circuit: str(x.id || x.name, 80), kw: k }; });
  return { count: cc.length, most: most, asked: body && body.asked && body.asked.circuit ? { circuit: str(body.asked.circuit, 80), used: body.asked.used === true, sized: body.asked.sized || null } : null };
}
function circuitsWords(cc, circuit, utility) {
  if (!cc) return '';
  var out = [], who = utility || 'the utility', z = cc.asked && cc.asked.used && cc.asked.sized || null;
  /* a utility that publishes points and names none of them: the point the size stands on, by what it is */
  if (z && z.point) return 'This study is judged on ' + cc.asked.circuit + ', which the battery is sized on. Which one serves the site is ' + who + '\'s answer.';
  /* the line a size check chose off the whole lot (scripts/feasibility-run.js), which this one point may not show */
  if (z) return 'This study is judged on ' + (circuit || cc.asked.circuit) + ', the line the battery is sized on' +
    (z.onLot === false ? '. It is not on the lot: it is about ' + z.ft + ' ft away, and ' + who + ' must agree to extend it.' : z.atPoint === false ? ', which crosses another part of the lot than the study point.' : '.') + ' Which circuit serves the site is ' + who + '\'s answer.';
  if (cc.asked && !cc.asked.used && cc.count) out.push('The site card\'s circuit, ' + cc.asked.circuit + ', is not among the circuits published at this point now, so this study reads ' + (circuit || 'the one published') + ' instead.');
  if (cc.count > 1) out.push(cc.count + ' circuits are published at this point; this study is judged on ' + (circuit || 'one of them') + (cc.asked && cc.asked.used ? ', the site card\'s' : '') + '.' +
    (cc.most && circuit && cc.most.circuit !== circuit ? ' The most load is on ' + cc.most.circuit + ', ' + kw(cc.most.kw) + '.' : '') + ' Which circuit serves the site is ' + who + '\'s answer.');
  return out.join(' ');
}
function powerOf(screen, card) {
  var h = screen && screen.hosting && screen.hosting.coverage === 'read' ? screen.hosting : null, c = card && card.circuit || {};
  var onCard = c.sizedOn === 'load';
  var load = h && num(h.loadKw) != null ? num(h.loadKw) : num(c.loadKw), stor = h && num(h.storageKw) != null ? num(h.storageKw) : num(c.storageKw != null ? c.storageKw : onCard ? null : c.freeKw);
  /* the door's own word for a battery at this circuit, where the screen kept one */
  var bt = h && h.battery && typeof h.battery === 'object' && h.battery.sizedOn === 'load' ? h.battery : null;
  /* the load side decides only where the figure and the word come from the same reading: the load question's own, or the
     battery question's beside it (site-catalog.js hostingFor: Rockland, whose load answer is EV headroom) */
  var apart = bt && num(bt.kw) != null && !LC.questionReads(screen.utility && screen.utility.key, 'load').load;
  var sizedOn = (h ? num(h.loadKw) != null && (apart || LC.questionReads(screen.utility && screen.utility.key, 'load').load) : onCard && (num(c.loadKw) != null || num(c.freeKw) != null)) ? 'load' : '';
  if (load == null && num(c.freeKw) != null) load = num(c.freeKw);
  var gen = bt ? num(bt.genKw) : (h ? num(h.genKw) : num(c.genKw)), queued = bt ? num(bt.genQueuedKw) : (h ? num(h.queuedKw) : num(c.queuedKw));
  /* a generation side the utility publishes at a place with no load figure (grid-screen.js generationOf): taken only where
     the load side's own reading carries none, and the place is said (genAt) where it is not the same circuit */
  var hh = screen && screen.hosting || null, side = hh && hh.generation && (bt ? num(bt.genKw) == null : gen == null) ? hh.generation : null, genAt = '';
  if (side) {
    gen = num(side.kw); queued = num(side.queuedKw);
    if (side.same !== true) genAt = 'read at ' + (side.circuit && !/^nearest /i.test(side.circuit) ? side.circuit : 'another point') + (num(side.distanceM) != null ? ', about ' + feetOf(side.distanceM) + ' from the study point' : '') + (h && num(h.distanceM) != null ? '; the load figure is from ' + (num(h.distanceM) > 0 ? 'a point about ' + feetOf(h.distanceM) + ' from it' : 'the study point') : '');
  }
  /* what is left on the generation side: the door's figure (its queue by its utility's rule, a restriction on new DER
     where one binds), else the published figure less the queue, unless the utility already took it off */
  var genFree = side ? num(side.leftKw) : bt ? num(bt.exportKw) : (gen == null ? null : Math.max(0, gen - (h && h.queueNetted === true ? 0 : queued || 0)));
  /* a utility that publishes points and no circuit name (PSE&G, JCP&L): the point is said as one, never as a circuit to ask for by name */
  var nm = named(h ? h.circuit : c.id, h ? h.circuitAlias : c.alias, 80), point = /^nearest /i.test(nm) ? nm : '';
  return { loadKw: load, storageKw: stor, genKw: gen, genFreeKw: genFree, queuedKw: queued, sizedOn: sizedOn, batteryKw: sizedOn ? (apart ? num(bt.kw) : load) : stor != null ? stor : load, genAt: genAt, from: h ? 'the utility\'s published map, read for this study' + (h.older === true ? ': its current service did not answer, so an OLDER copy was read, to be read again' : '') : (num(c.freeKw) != null || num(c.loadKw) != null) ? 'the circuit reading on the site\'s card' : null,
    circuit: point ? '' : nm, point: point, substation: h ? (h.substationName ? named(h.substationName, h.substation, 120) : str(h.substation, 120)) : (c.substation ? named(c.substation, c.substationAlias, 120) : c.substationAlias ? 'alias ' + str(c.substationAlias, 40) : ''),
    batteryProfile: str(h ? h.batteryProfile : c.batteryProfile, 8), utility: str(screen && screen.utility && screen.utility.name || card && card.utility, 120),
    basis: str(h && h.basis, 160), refreshed: str(h && h.refreshed, 40),
    note: !h && hh && hh.note ? str(hh.note, 300) : load == null && hh && hh.blank ? blankWords(hh, gen, genFree, queued, screen.utility && screen.utility.name) : '' };
}
function feetOf(m) { return (Math.round(num(m) * 3.28084 / 10) * 10 || 10).toLocaleString('en-US') + ' ft'; }
/* a circuit the utility maps with its load figure left blank: what it does and does not publish there */
function blankWords(hh, gen, free, queued, who) {
  return str(who || 'The utility', 120) + ' maps circuit ' + str(hh.blank, 80) + ' here and leaves its load figure blank, which is not a zero.' +
    (gen != null ? ' It does publish ' + kw(gen) + ' of generation capacity' + (queued > 0 ? ', with ' + kw(queued) + ' of generation in its queue' : '') + (free != null && free !== gen ? ', ' + kw(free) + ' left' : '') + ': that is what a battery could send out, not what it could charge at.' : '');
}
/* THE LOT'S OWN FIGURE, WHERE IT IS LOWER (2027-01-02, a New Jersey sweep: a study passed a battery on 4,214 kW at a point
   140 ft off while the lot's own point showed 0). The nearest point to a pin is not always on the lot. Where the same map was
   read across the lot (lot-capacity.js) and its best figure there is lower, the study is judged on the lot's, and says what
   the other one was. Where the lot shows MORE, the study keeps its figure and asks (lot-capacity.js words). Where the lot is
   only the nearest one to an address that lands in the street, it may be a neighbour's: its figure replaces nothing, and the
   difference is a condition (lotUnsure). */
function onLot(power, lot, parcel) {
  var top = lot && lot.on && lot.on.count > 0 && lot.truncated !== true ? num(lot.on.maxKw) : null;
  if (power.sizedOn !== 'load' || top == null || power.batteryKw == null || top >= power.batteryKw) return power;
  var was = power.batteryKw;
  if (parcel && parcel.nearest) return Object.assign({}, power, { lotUnsure: top });
  return Object.assign({}, power, { batteryKw: top, loadKw: power.loadKw === was ? top : power.loadKw, offLotKw: was });
}
function floodOf(water) {
  var f = water && water.flood || null;
  if (!f || f.status !== 'read') return { read: false, zone: '', hazard: null, note: f && f.note ? str(f.note, 200) : '' };
  var zone = str(f.zone, 20);
  return { read: true, zone: zone, hazard: f.sfha === true || SFHA.test(zone), note: str(f.words || f.note, 200) };
}
/* what the checklists take, from what was read; a thing not read is left out, and reads "unknown" there */
function evidenceOf(inp, power, flood, atlas) {
  var s = inp.screen || {}, ev = {}, p = s.power, f = s.fiber, w = inp.water || {};
  if (p) { ev.subMeasured = true; ev.subKm = p.distanceMi == null ? null : p.distanceMi * 1.609344; ev.subName = subName(p.substation); ev.subKv = p.kv; }
  if (s.utility && s.utility.name) { ev.utilityMeasured = true; ev.utility = s.utility.name; }
  if (s.market && s.market.iso) { ev.isoMeasured = true; ev.iso = s.market.label || s.market.iso; }
  if (flood.read) { ev.floodMeasured = true; ev.floodZone = flood.zone; ev.inFlood = !!flood.hazard; }
  if (f) {
    if (f.route && f.route.mi != null) { ev.fiberMeasured = true; ev.fiberKm = f.route.mi * 1.609344; }
    if (num(f.routesIn25km) != null) ev.fiberScreen = { routes: num(f.routesIn25km), facilities: f.carrierHotel ? 1 : 0, radiusKm: 25 };
    if (f.carriersRead) { ev.bdcMeasured = true; ev.bdcBlockFiber = (f.carriers || []).slice(0, 12); }
  }
  var su = w.surface;
  if (su && su.status === 'read' && num(su.distanceM) != null) { ev.waterMeasured = true; ev.waterKm = num(su.distanceM) / 1000; }
  /* the lines, the gas and the utility's own figure this study read: a checklist never calls "not read" what another page prints */
  if (atlas && atlas.linesRead) { ev.txMeasured = true; if (atlas.lines.length) { ev.txKm = atlas.lines[0].mi * 1.609344; ev.txKv = atlas.lines[0].kv; } }
  if (atlas && atlas.gasRead) { ev.gasMeasured = true; if (atlas.gas.length) ev.gasKm = atlas.gas[0].mi * 1.609344; }
  if (power.batteryKw != null || power.loadKw != null) ev.hosting = { read: true, kw: power.batteryKw != null ? power.batteryKw : power.loadKw, loadKw: power.loadKw, genKw: power.genKw, sized: power.sizedOn, exportKw: power.genFreeKw,
    exportState: power.genFreeKw != null && power.genFreeKw <= 0 ? 'none' : '', words: [power.loadKw != null ? kw(power.loadKw) + ' load' : '', power.genKw != null ? kw(power.genKw) + ' generation' : '', power.sizedOn !== 'load' && power.storageKw != null ? kw(power.storageKw) + ' storage' : ''].filter(Boolean).join(' · ') };
  if (power.loadKw != null) ev.targetMw = Math.max(0.075, power.loadKw / 1000);
  return ev;
}
/* the checklist's own words speak of the Grid Atlas screen ("enable the layer"); in a printed study a reading that was not taken says only that */
function plain(it) {
  if (it.status === 'unknown') return 'Not read in this study.';
  if (it.status === 'open' && /^Evidence needed: run "/.test(it.note)) return 'Evidence needed: the published fiber inventory screened at this point, in Grid Atlas.';
  /* the words that point at the Grid Atlas page, or at a tool, say nothing on paper */
  return it.note.replace(/\s*\((?:portal )?link[^)]*above\)/, '').replace(/\s*\(the platform[^)]*\)/, '');
}
function checklist(key, ev, zoning) {
  var r = DD.run(key, zoning ? Object.assign({}, ev, { zoning: { local: zoning.local, state: zoning.state } }) : ev);
  if (!r) return null;
  return { title: r.title, readiness: r.readiness, verdict: r.verdict, tally: r.tally,
    sections: r.sections.map(function (sec) {
      return { name: sec.name, items: sec.items.map(function (it) { return { label: str(it.label, 200), status: it.status, value: str(it.value, 120), note: str(plain(it), 400) }; }) };
    }) };
}
/* the items a person still has to produce, by the checklist's own words */
function openItems(list) {
  var out = [];
  (list && list.sections || []).forEach(function (sec) { sec.items.forEach(function (it) { if (it.status === 'open') out.push({ section: sec.name, label: it.label, need: it.note.replace(/^Evidence needed:\s*/, '') }); }); });
  return out;
}

/* The words a decision wears. A Feasibility 0 sends a site on to Feasibility 1,
   a Feasibility 1 to Feasibility 2: never a plain "Go". */
var NEXT = { 0: 'Feasibility 1', 1: 'Feasibility 2' };
function wordsFor(level) {
  var n = NEXT[level] || NEXT[0];
  return { go: 'Go to ' + n, conditions: 'Go to ' + n + ', with conditions', verify: 'Under review: verify with the utility', 'no-go': 'No-go', unread: 'Not enough read to decide' };
}
var WORDS = wordsFor(0);
var TITLES = { 0: 'Feasibility 0 study', 1: 'Feasibility 1 study' };
var BESS = { title: 'Battery Feasibility 0 study', subtitle: 'Battery storage site qualification', next: 'Gate 1', gapsTitle: 'Data Gaps: What a Person Still Produces' };
/* the gate's verdict, in the study's own decision classes: never a plain go */
var GATE_CLASS = { conditional: 'conditions', 'no-go': 'no-go', hold: 'hold', screening: 'unread', verify: 'verify' };
/* THE BATTERY IS THE PRIMARY CASE (2026-12-14, Tommy: "a go no go for battery
   or compute or battery and compute together but primarily is battery for the
   voltus contract"). The programme is named; its terms are the contract's and
   are never restated here. */
var NOTICE = ['This document is confidential and meant for internal use by its recipient.', 'It is written from public data and the utility\'s published maps, to show how the site reads as a battery and compute opportunity.', 'It is not intended, in this format, for sales, marketing or investor communications.'];
var PROGRAM = { name: 'Voltus', words: 'The battery is the primary case: it is the asset enrolled in the Voltus program. The program\'s terms are the contract\'s own and are not restated in this study.' };

/* HOSTING CAPACITY ALONE IS NEVER A NO-GO (2026-12-29, Tommy, of 480-484 W 16th St in Chicago Heights, which a
   study called a no-go at 0 kW while ComEd's own map published 790 kW of net load capacity: "the tool must never
   auto-declare a site No-Go from hosting capacity alone. Hosting capacity is verified manually first"). A
   utility's published map is an estimate. A figure that was read and is under a floor is `verify`: under review,
   with the utility's own map and a pre-application report as what settles it. No case below answers `no-go` from
   a capacity figure; the one no-go left in a study is the lot's (the gates: a lot read whole that fits no
   enclosure). */
function verifyWords(power) {
  var u = power.utility || 'the utility';
  return 'A published map is an estimate and never rules a site out on its own: verify the circuit with ' + u + ' (its own hosting-capacity map at the address, then a pre-application report) before the site is ruled in or out.';
}
/* What the circuit shows, as the phrases a sentence joins: a battery judged on the load side names that side and
   the generation side; any other reading says what it said before. */
function capWords(power, fresh) {
  var load = fresh ? ' free for new load' : ' free for load';
  if (power.sizedOn === 'load') return [kw(power.batteryKw != null ? power.batteryKw : power.loadKw) + ' of load capacity free, which a battery is judged on', power.batteryKw != null && power.loadKw != null && power.batteryKw !== power.loadKw ? kw(power.loadKw) + load : '', power.genKw != null ? kw(power.genKw) + ' on the generation side' : 'a generation side that was not read'].filter(Boolean);
  return [power.storageKw != null ? kw(power.storageKw) + ' free for storage' : '', power.loadKw != null ? kw(power.loadKw) + load : ''].filter(Boolean);
}
/* What the generation side has, in one sentence, for a battery judged on the load side. */
function genWords(power) {
  if (power.genKw == null) return 'The generation side was not read.';
  var at = power.genAt ? ' (' + power.genAt + ')' : '';
  if (power.genKw === 0) return 'The utility publishes no generation capacity ' + (power.lotOut ? 'where the battery is judged' : 'on this circuit') + at + '.' + (power.lotOut ? ' It does show ' + kw(power.lotOut.kw) + (power.lotOut.kv ? ' at ' + power.lotOut.kv + ' kV' : ' at another service point') + ' on the same lot, with no load figure.' : '');
  return 'The generation side shows ' + kw(power.genKw) + (power.queuedKw > 0 ? ', with ' + kw(power.queuedKw) + ' of generation in the utility\'s queue' : '') + at + '.';
}
function decideBess(power, flood, zoning, card) {
  var why = [], cond = [], d, onLoad = power.sizedOn === 'load';
  /* the side the battery is sized on (powerOf); a caller's own reading without the word is read as it always was */
  var free = power.batteryKw !== undefined ? power.batteryKw : power.storageKw != null ? power.storageKw : power.loadKw;
  var of = onLoad ? ' of load capacity' : '';
  if (free == null) { d = 'unread'; why.push('The circuit\'s free capacity was not read for this site, so a battery cannot be judged yet. ' + (power.note || 'Read the circuit on the card, or ask the utility.')); }
  else if (free < FLOOR.bessKw) { d = 'verify'; why.push('The utility\'s published map shows ' + kw(free) + of + ' free on the circuit, under the ' + kw(FLOOR.bessKw) + ' floor for a commercial battery.'); }
  else { d = 'go'; why.push('The circuit shows ' + kw(free) + of + ' free (' + power.from + '), over the ' + kw(FLOOR.bessKw) + ' floor.'); }
  if (onLoad && free != null) why.push('A battery here is judged on the load side, what it can charge at. ' + genWords(power));
  if (d === 'verify') {
    why.push(verifyWords(power));
    cond.push('Check the circuit' + (power.circuit ? ' (' + power.circuit + ')' : '') + ' on ' + (power.utility || 'the utility') + '\'s own hosting-capacity map at the address.');
    cond.push('Ask ' + (power.utility || 'the utility') + ' for a pre-application report: it gives the figure, the queue ahead and the upgrade, if any.');
    if (power.lotService) cond.unshift(power.lotService);
    if (power.lotAsk) cond.push(power.lotAsk);
    cond.push('Until that answer is in hand the site is neither ruled in nor ruled out on capacity.');
  }
  var pick = card && card.size || null;
  if (pick && num(pick.kw) != null) why.push('The battery sized for this site is ' + kw(num(pick.kw)) + (num(pick.kwh) != null ? ' / ' + Math.round(num(pick.kwh)).toLocaleString('en-US') + ' kWh' : '') + '.');
  if (d === 'go') {
    cond.push('Capacity is the utility\'s published figure, not a commitment: confirm it with a pre-application or the utility\'s own study.');
    if (power.lotService) cond.unshift(power.lotService);
    if (power.lotAsk) cond.push(power.lotAsk);
    /* judged on the load side: what the battery may send back is the utility's answer wherever the generation side has less than the battery's size */
    if (onLoad) {
      if (power.genFreeKw == null) cond.push('The generation side of the circuit was not read: ask the utility what the battery may discharge to the grid.');
      else if (power.genFreeKw <= 0) cond.push('No generation capacity is free ' + (power.lotOut ? 'where the battery is judged' : 'on this circuit') + (power.genKw > 0 ? ' (the utility\'s queue takes what is published)' : '') + ': ask the utility what discharging to the grid would take before a design relies on export.');
      else if (power.genFreeKw < free) cond.push('The generation side has ' + kw(power.genFreeKw) + ' free, under the ' + kw(free) + ' the battery is judged on: discharging to the grid above that is the utility\'s answer.');
    }
    if (flood.read && flood.hazard) cond.push('The point is in FEMA flood zone ' + flood.zone + ': elevation or another site on the lot is needed.');
    if (!flood.read) cond.push('The flood zone was not read: check FEMA\'s map before a layout.');
    if (zoning && zoning.bess && zoning.bess.status === 'risk') cond.push('A reported restriction on battery storage: ' + zoning.bess.note);
    cond.push('Service phase and the service size are not on file until a meter photo or a bill is in hand.');
  }
  return { key: 'bess', title: 'Battery storage', primary: true, program: PROGRAM.name, decision: d === 'go' && cond.length ? 'conditions' : d, reasons: why, conditions: cond, freeKw: free, sizedOn: onLoad ? 'load' : '', size: pick && num(pick.kw) != null ? { kw: num(pick.kw), kwh: num(pick.kwh) } : null };
}
function decideCompute(power, fiber, flood, zoning, space) {
  var why = [], cond = [], d, need = FLOOR.computeItKw * FLOOR.pue, free = power.loadKw, unit = null;
  if (free == null) { d = 'unread'; why.push('The load the circuit can still take was not read for this site, so compute cannot be judged yet. ' + (power.note || 'Read the circuit on the card, or ask the utility.')); }
  else if (free < need) {
    d = 'verify'; why.push('The utility\'s published map shows ' + kw(free) + ' of load free on the circuit; the smallest compute unit (' + FLOOR.computeItKw + ' kW of IT) draws about ' + kw(need) + ' at the meter.');
    why.push(verifyWords(power));
    cond.push('A new service for compute is ' + (power.utility || 'the utility') + '\'s answer: ask for its will-serve letter before the site is ruled out.');
  }
  else {
    d = 'go';
    FLOOR.podsItKw.forEach(function (it) { if (it * FLOOR.pue <= free) unit = it; });
    why.push('The circuit shows ' + kw(free) + ' of load free (' + power.from + '). The largest single unit that fits is ' + unit.toLocaleString('en-US') + ' kW of IT, about ' + kw(unit * FLOOR.pue) + ' at the meter (PUE ' + FLOOR.pue + ').');
  }
  if (d === 'go') {
    cond.push('Capacity is the utility\'s published figure, not a commitment: a new service for compute needs the utility\'s will-serve letter.');
    if (!fiber) cond.push('Fiber was not read. Fiber is the hard gate for compute: no carrier, no site.');
    else if (fiber.verdict === 'unlikely') cond.push('Fiber looks UNLIKELY from the public record. It is the hard gate for compute: get a carrier\'s written answer before anything else is spent.');
    else if (fiber.verdict === 'likely' || fiber.verdict === 'plausible') cond.push('Fiber looks ' + fiber.verdict + ' from the public record' + (fiber.lateralMi != null ? ', with about ' + (Math.round(fiber.lateralMi * 10) / 10) + ' mi of lateral to build' : '') + '. It is reported and mapped, never confirmed: a carrier\'s written quote confirms it.');
    else cond.push('The fiber outlook is uncertain from the public record: ask the carriers named below.');
    if (flood.read && flood.hazard) cond.push('The point is in FEMA flood zone ' + flood.zone + ': a compute unit needs ground out of it.');
    if (zoning && zoning.compute && zoning.compute.status === 'risk') cond.push('A reported restriction on data centers: ' + zoning.compute.note);
    var sp = spaceWords(space);
    cond.push(sp.fits === false ? 'Space: ' + sp.words : sp.fits === true ? 'Space: ' + sp.words + ' Parking, paving, easements and the zoning setback are not read.' : 'Space for the unit and its cooling on the lot is not judged in this study.');
  }
  return { key: 'compute', title: 'Compute', decision: d === 'go' && cond.length ? 'conditions' : d, reasons: why, conditions: cond, freeKw: free, unitItKw: unit, meterKw: unit ? Math.round(unit * FLOOR.pue) : null };
}
/* A battery and compute on the one circuit, THE BATTERY FIRST: where the sizer has set the battery, the
   compute unit is the largest that fits the load the battery leaves; where no battery is sized yet, the
   largest unit that still leaves the battery its floor. Counted at the same hour; a charging schedule that
   keeps off the unit's peak is not modelled. */
function decideTogether(power, bess, compute) {
  var why = [], cond = [], d, unit = null, left = null, batt = null, need = FLOOR.computeItKw * FLOOR.pue, sized = bess.size && num(bess.size.kw) != null ? num(bess.size.kw) : null;
  if (bess.decision === 'unread' || compute.decision === 'unread') { d = 'unread'; why.push('Both sides of the circuit must be read to judge a battery and compute on one service: ' + (bess.decision === 'unread' && compute.decision === 'unread' ? 'neither was' : bess.decision === 'unread' ? 'the storage side was not' : 'the load side was not') + '.'); }
  else if (bess.decision === 'no-go' || compute.decision === 'no-go') { d = 'no-go'; why.push(bess.decision === 'no-go' && compute.decision === 'no-go' ? 'Neither a battery nor compute clears its floor here, so the two together are a no-go.' : (bess.decision === 'no-go' ? 'A battery' : 'Compute') + ' alone does not clear its floor here, so the two together are a no-go.'); }
  /* one of them reads under its floor on the published map: the two together wait on the utility as that one does */
  else if (bess.decision === 'verify' || compute.decision === 'verify') { d = 'verify'; why.push((bess.decision === 'verify' && compute.decision === 'verify' ? 'Neither a battery nor compute clears its floor' : (bess.decision === 'verify' ? 'A battery' : 'Compute') + ' alone does not clear its floor') + ' on the utility\'s published map, so the two together wait on the utility\'s answer.'); why.push(verifyWords(power)); }
  else if (sized != null) {
    FLOOR.podsItKw.forEach(function (it) { if (power.loadKw - sized - it * FLOOR.pue >= 0) unit = it; });
    if (unit == null) { d = 'verify'; why.push('The battery comes first. On the utility\'s published map the ' + kw(sized) + ' battery sized for this site leaves ' + kw(Math.max(0, power.loadKw - sized)) + ' of the ' + kw(power.loadKw) + ' of load free, and the smallest compute unit draws about ' + kw(need) + ': on the published figure it is the battery alone here, or a smaller battery.'); why.push('What the circuit can carry is ' + (power.utility || 'the utility') + '\'s to confirm; a published figure alone does not rule the two out.'); }
    else {
      d = 'go'; batt = sized; left = Math.round(power.loadKw - unit * FLOOR.pue);
      why.push('The battery comes first: the ' + kw(sized) + ' battery sized for this site leaves ' + kw(power.loadKw - sized) + ' of the ' + kw(power.loadKw) + ' of load free.');
      why.push('The largest compute unit that fits beside it is ' + unit.toLocaleString('en-US') + ' kW of IT, about ' + kw(unit * FLOOR.pue) + ' at the meter.');
    }
  } else {
    FLOOR.podsItKw.forEach(function (it) { if (power.loadKw - it * FLOOR.pue >= FLOOR.bessKw) unit = it; });
    if (unit == null) { d = 'verify'; why.push('The utility\'s published map shows ' + kw(power.loadKw) + ' of load free. With the smallest compute unit drawing about ' + kw(need) + ', under ' + kw(FLOOR.bessKw) + ' is left for a battery to charge on: on the published figure it is one or the other here, not both.'); why.push('What the circuit can carry is ' + (power.utility || 'the utility') + '\'s to confirm; a published figure alone does not rule the two out.'); }
    else {
      /* the battery's own side caps it: the storage figure, unless the battery is judged on the load side (then the load left is the cap) */
      var roof = power.sizedOn === 'load' ? (power.batteryKw != null && power.batteryKw < power.loadKw ? power.batteryKw : null) : power.storageKw;
      d = 'go'; left = Math.round(power.loadKw - unit * FLOOR.pue); batt = Math.round(Math.min(left, roof != null ? roof : left));
      why.push('No battery is sized yet. The largest compute unit that still leaves the battery its floor is ' + unit.toLocaleString('en-US') + ' kW of IT (about ' + kw(unit * FLOOR.pue) + ' at the meter), leaving ' + kw(left) + ' of load for the battery to charge on.');
      why.push('That leaves room for a battery of up to ' + kw(batt) + (roof != null ? ' (the ' + (power.sizedOn === 'load' ? 'battery\'s charging' : 'storage') + ' side shows ' + kw(roof) + ' free)' : '') + '. Set the battery in the sizer and the compute unit is fitted to what it leaves.');
    }
  }
  if (d === 'go') {
    cond.push('Every condition on the battery and on compute applies.');
    cond.push('Whether the two share one service or take two is the utility\'s answer; this study counts both on the one circuit.');
    cond.push('The battery\'s charging and the compute load are counted at the same hour. A charging schedule that keeps off the unit\'s peak could carry more; it is not modelled here.');
  }
  return { key: 'together', title: 'Battery and compute together', decision: d === 'go' && cond.length ? 'conditions' : d, reasons: why, conditions: cond, unitItKw: unit, meterKw: unit ? Math.round(unit * FLOOR.pue) : null, leftKw: left, batteryKw: batt, batterySized: sized != null && d === 'go' };
}
/* THE LOT COMES BEFORE THE CIRCUIT (2026-12-30, 6100 S King Dr: a Feasibility 1 said "take the site on for the battery",
   in green, on a lot the same study measured with no clear ground). The gates judge the space (bess-qualification.js);
   a study of the battery and compute takes that word: no enclosure on a lot not settled yet holds every case that needs
   one, no enclosure on a lot read whole is the no-go, and a lot not measured is a condition, said. Compute is held or
   refused only where the clear ground has no room for the same enclosure: a unit is no smaller. */
var NOFIT = 'On hold: no enclosure fits the lot as read';
function lotFirst(gate, design, sp, space, bess, compute, together) {
  if (!gate) return;
  var r = space && space.ok === true && space.clear && space.clear.rect || null, tiny = !r || Math.max(r.wFt, r.dFt) < 20 || Math.min(r.wFt, r.dFt) < 8;
  var hit = function (d) { d.reasons.unshift(gate.reasons[0]); };
  if (gate.noFit && isOn(bess)) {
    [bess].concat(tiny ? [compute] : [], [together]).forEach(function (d) { if (!isOn(d)) return; d.decision = 'hold'; d.noFit = true; hit(d); d.conditions.unshift(gate.next[0]); });
  } else if (gate.key === 'no-go') {
    [bess].concat(tiny ? [compute] : [], [together]).forEach(function (d) { d.decision = 'no-go'; hit(d); d.conditions = []; });
    if (tiny) compute.unitItKw = compute.meterKw = null;
    together.unitItKw = together.meterKw = together.batteryKw = null; together.batterySized = false;
  } else if (sp && sp.status === 'unknown' && isOn(bess)) bess.conditions.push('The lot was not measured, so whether a battery fits is not known yet.');
}
function isOn(d) { return d.decision === 'go' || d.decision === 'conditions'; }
/* ONE recommendation, the battery first */
function recommend(bess, compute, together, W) {
  var on = function (d) { return d.decision === 'go' || d.decision === 'conditions'; };
  if (on(bess)) {
    if (on(together)) return { key: 'together', decision: 'conditions', words: W.conditions, text: 'Take the site on for the battery, the primary case for the ' + PROGRAM.name + ' program, with a compute unit beside it on the same circuit.' };
    if (on(compute)) return { key: 'bess', decision: 'conditions', words: W.conditions, text: 'Take the site on for the battery, the primary case for the ' + PROGRAM.name + ' program. Compute also clears its floor alone, but the circuit does not carry both: the battery comes first.' };
    return { key: 'bess', decision: 'conditions', words: W.conditions, text: 'Take the site on for the battery alone, the primary case for the ' + PROGRAM.name + ' program. Compute ' + (compute.decision === 'no-go' ? 'does not clear its floor here.' : compute.decision === 'verify' ? 'reads under its floor on the utility\'s published map: a will-serve letter settles it.' : 'could not be judged.') };
  }
  if (bess.decision === 'unread') return { key: 'none', decision: 'unread', words: W.unread, text: 'The battery is the primary case and could not be judged: the circuit\'s free capacity was not read. Read it, then run the study again.' + (on(compute) ? ' Compute clears its floor on the load side.' : '') };
  /* the battery reads under its floor on the published map: under review, with the utility, never a no-go */
  if (bess.decision === 'verify') return { key: 'none', decision: 'verify', words: W.verify, text: 'The battery, the primary case for the ' + PROGRAM.name + ' program, reads under its floor on the utility\'s published map. That is an estimate, and hosting capacity is verified with the utility before a site is ruled in or out: check the circuit on the utility\'s own map at the address, then ask for a pre-application report.' + (on(compute) ? ' Compute alone clears its floor on the load side.' : '') };
  if (on(compute)) return { key: 'compute', decision: 'conditions', words: W.conditions, text: 'The battery, the primary case for the ' + PROGRAM.name + ' program, is a no-go on this lot. Compute alone clears its floor: take the site on only if a compute-only site is wanted.' };
  return { key: 'none', decision: 'no-go', words: W['no-go'], text: 'No-go for the battery, the primary case' + (compute.decision === 'no-go' ? ', and for compute.' : '; compute could not be judged.') };
}

/* the zoning tracker for the state (and the county when its FIPS is known), for each use */
function zoningOf(data, where, today) {
  function one(subject) {
    var j = ZW.judge(data, { state: where.state, county: where.countyFips || '', countyName: where.county || '', subject: subject, today: today }), r = j.rows || {};
    var worst = (r.local && r.local.status === 'risk') ? r.local : (r.state && r.state.status === 'risk') ? r.state : null;
    return { status: worst ? 'risk' : 'conditional', note: worst ? str(worst.note, 400) : '', local: r.local ? { status: r.local.status, value: str(r.local.value, 120), note: str(r.local.note, 400) } : null,
      state: r.state ? { status: r.state.status, value: str(r.state.value, 120), note: str(r.state.note, 400) } : null, asOf: j.asOf || '', disclaimer: str(j.disclaimer, 400) };
  }
  if (!where.state) return null;
  return { bess: one('bess'), compute: one('data-center') };
}

/* ── what the Grid Atlas read beside the substation: lines and gas (mapped, never a utility's record) ── */
function mi(km) { var x = num(km); return x == null ? null : Math.round(x * 0.621371 * 10) / 10; }
function atlasOf(a) {
  if (!a || typeof a !== 'object') return null;
  var lines = (Array.isArray(a.lines) ? a.lines : []).filter(function (l) { return l && num(l.voltageKv) != null && num(l.voltageKv) > 0 && num(l.distanceKm) != null; })
    .sort(function (x, y) { return x.distanceKm - y.distanceKm; }).slice(0, 3).map(function (l) { return { kv: num(l.voltageKv), mi: mi(l.distanceKm), owner: str(l.name, 80) }; });
  /* the federal pipeline map stands in where OpenStreetMap's did not answer or shows no gas line (osm-backup.js), and is
     named. "None mapped" is a finding, so it is never said off one volunteer map while the other shows a line. */
  var mapped = Array.isArray(a.pipelines), isGas = function (p) { return p && p.gas === true && num(p.distanceKm) != null; }, own = mapped ? a.pipelines.filter(isGas) : [];
  var bk = !own.length && a.gasBackup && a.gasBackup.status === 'read' ? a.gasBackup : null, fed = bk ? (bk.pipelines || []).filter(isGas) : [];
  var gas = (own.length ? own : fed)
    .sort(function (x, y) { return x.distanceKm - y.distanceKm; }).slice(0, 3).map(function (p) { return { mi: mi(p.distanceKm), diameterIn: num(p.diameterIn), operator: str(p.operator, 80), gathering: p.gathering === true }; });
  return { lines: lines, gas: gas, gasRead: mapped || !!bk, gasFrom: bk && (fed.length || !mapped) ? str(bk.source, 120) : '', gasNone: mapped && bk && !fed.length ? 'OpenStreetMap and ' + str(bk.source, 120) : '', linesRead: Array.isArray(a.lines), radiusMi: mi(num(a.radiusKm) != null ? a.radiusKm : 25) };
}
/* ── THE AERIALS (pure): one Web-Mercator frame around a point, so a pin, the lot's outline and a to-scale
   block land on the picture by one linear rule. The picture is Esri World Imagery's export, credited where
   it is shown; the lot's outline rides the answer to be drawn and is never stored. ── */
var MAP = { w: 960, h: 720, credit: 'Imagery © Esri', tile: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/', maxZoom: 19, maxTiles: 30 };
function mercX(lon) { return 6378137 * lon * Math.PI / 180; }
function mercY(lat) { return 6378137 * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
function mapFrame(lat, lon, halfM) {
  var k = Math.cos(lat * Math.PI / 180) || 1, hw = halfM / k, hh = hw * MAP.h / MAP.w, cx = mercX(lon), cy = mercY(lat);
  var box = [cx - hw, cy - hh, cx + hw, cy + hh];
  /* THE PICTURE IS THE MAP'S OWN TILES (2026-12-29, Tommy: "the aerial photo isn't showing on the feasibility study"):
     the frame is laid from the same World Imagery tiles the Site Finder's satellite map draws, each placed by its
     share of the frame (it may hang over an edge, and is clipped there), never the service's one-picture export. */
  var O = 20037508.342789244, z = Math.max(0, Math.min(MAP.maxZoom, Math.floor(Math.log(1024 * 2 * O / 256 / (2 * hw)) / Math.LN2))), side = 2 * O / Math.pow(2, z), last = Math.pow(2, z) - 1, tiles = [];
  var x0 = Math.floor((box[0] + O) / side), x1 = Math.floor((box[2] + O) / side), y0 = Math.floor((O - box[3]) / side), y1 = Math.floor((O - box[1]) / side), f5 = function (v) { return Math.round(v * 100000) / 100000; };
  for (var ty = Math.max(0, y0); ty <= Math.min(last, y1) && tiles.length < MAP.maxTiles; ty++) for (var tx = Math.max(0, x0); tx <= Math.min(last, x1) && tiles.length < MAP.maxTiles; tx++)
    tiles.push({ url: MAP.tile + z + '/' + ty + '/' + tx, x: f5((tx * side - O - box[0]) / (2 * hw)), y: f5((box[3] - (O - ty * side)) / (2 * hh)), w: f5(side / (2 * hw)), h: f5(side / (2 * hh)) });
  return { halfM: halfM, tiles: tiles, widthFt: Math.round(2 * halfM * 3.28084), w: MAP.w, h: MAP.h, credit: MAP.credit,
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=' + box.map(function (v) { return v.toFixed(2); }).join(',') + '&bboxSR=3857&imageSR=3857&size=' + MAP.w + ',' + MAP.h + '&format=jpg&f=image',
    pt: function (la, lo) { return [(mercX(lo) - box[0]) / (2 * hw), (box[3] - mercY(la)) / (2 * hh)]; } };
}
/* a parcel layer that prints its county in capitals: UNION reads Union, CAPE MAY reads Cape May */
function countyAs(s) { return s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }) : s; }
/* where a drawing already stands the battery: { lat, lon, cabinets, sheet }, or nothing */
function drawnOf(d) {
  if (!d || num(d.lat) == null || num(d.lon) == null) return null;
  return { lat: num(d.lat), lon: num(d.lon), cabinets: num(d.cabinets), sheet: str(d.sheet, 40) };
}
function mapsOf(lat, lon, ring, atlas, power, drawn) {
  if (lat == null || lon == null) return null;
  var r3 = function (p) { return [Math.round(p[0] * 10000) / 10000, Math.round(p[1] * 10000) / 10000]; };
  var okRing = Array.isArray(ring) && ring.length >= 3 ? ring.filter(function (p) { return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]); }).slice(0, 400) : null, half = 110, clat = lat, clon = lon;
  if (okRing && okRing.length >= 3) {
    var la = okRing.map(function (p) { return p[0]; }), lo = okRing.map(function (p) { return p[1]; });
    var n = Math.max.apply(null, la), s = Math.min.apply(null, la), e = Math.max.apply(null, lo), w = Math.min.apply(null, lo);
    clat = (n + s) / 2; clon = (e + w) / 2;
    var hx = (e - w) / 2 * 111320 * Math.cos(clat * Math.PI / 180), hy = (n - s) / 2 * 110540;
    half = Math.min(2500, Math.max(70, Math.max(hx, hy * MAP.w / MAP.h) * 1.35));
  } else okRing = null;
  var sf = mapFrame(clat, clon, half), site = { url: sf.url, tiles: sf.tiles, w: sf.w, h: sf.h, credit: sf.credit, widthFt: sf.widthFt, pin: r3(sf.pt(lat, lon)), lot: okRing ? okRing.map(function (p) { return r3(sf.pt(p[0], p[1])); }) : null };
  var D = drawnOf(drawn), dp = D ? r3(sf.pt(D.lat, D.lon)) : null;
  if (dp && dp[0] > 0 && dp[0] < 1 && dp[1] > 0 && dp[1] < 1) site.battery = { at: dp, cabinets: D.cabinets, sheet: D.sheet };
  var subs = (atlas && Array.isArray(atlas.substations) ? atlas.substations : []).filter(function (x) { return x && num(x.lat) != null && num(x.lng != null ? x.lng : x.lon) != null && num(x.distanceKm) != null; }).slice(0, 4);
  var far = subs.length ? num(subs[0].distanceKm) * 1000 : (power && num(power.distanceMi) != null ? num(power.distanceMi) * 1609.344 : 1500);
  var rf = mapFrame(lat, lon, Math.min(20000, Math.max(1200, far * 1.5))), marks = [];
  subs.forEach(function (x) { var p = rf.pt(num(x.lat), num(x.lng != null ? x.lng : x.lon)); if (p[0] > 0.03 && p[0] < 0.97 && p[1] > 0.05 && p[1] < 0.95) marks.push({ at: r3(p), kind: 'substation', label: (num(x.voltageKv) ? num(x.voltageKv) + ' kV ' : '') + (/^Unnamed /.test(subName(x.name)) ? str(subName(x.name), 40) : 'substation' + (x.name && !/^substation$/i.test(x.name) ? ' · ' + str(x.name, 40) : '')) }); });
  return { site: site, region: { url: rf.url, tiles: rf.tiles, w: rf.w, h: rf.h, credit: rf.credit, widthMi: Math.round(rf.halfM * 2 / 1609.344 * 10) / 10, pin: r3(rf.pt(lat, lon)), marks: marks } };
}
/* the lot, from assess-space's measure (the door runs it while the outline is in hand) */
function spaceWords(space) {
  if (!space || space.ok !== true) return { measured: false, fits: null, words: space && space.reason ? 'The lot was not measured: ' + str(space.reason, 160) + '.' : 'The lot was not measured.' };
  var c = space.clear || {}, b = space.buildings || {}, pad = space.padFt || null, n = function (v) { return Math.round(v).toLocaleString('en-US'); };
  var base = 'The lot is ' + n(space.lotSqFt) + ' sq ft' + (b.read ? ' with ' + b.count + ' building' + (b.count === 1 ? '' : 's') + ' on ' + n(b.sqFt) + ' sq ft' : ' (the buildings were not read)') + '; ' + n(c.sqFt || 0) + ' sq ft is clear of the lot line by ' + space.setbackFt + ' ft' + (b.read ? ' and of the buildings by ' + space.buildingClearFt + ' ft' : '') + (c.rect ? ', the largest clear rectangle about ' + c.rect.wFt + ' × ' + c.rect.dFt + ' ft' : '') + '.';
  var fit = pad && space.fits != null ? (space.fits ? ' A ' + pad.w + ' × ' + pad.d + ' ft pad, the upper bound for a compute unit and its coolers, fits that clear ground.' : ' No clear rectangle of ' + pad.w + ' × ' + pad.d + ' ft, the upper bound for a compute unit and its coolers, is on the record.') : '';
  return { measured: true, fits: pad ? space.fits : null, words: base + fit, clearSqFt: c.sqFt || 0, rect: c.rect || null };
}
/* What a first study does not read, and who produces it: the data gaps the next study closes. */
function gapsOf(st) {
  var g = [];
  function add(item, why, who) { g.push({ item: item, why: why, who: who }); }
  add('Utility capacity confirmation', 'The capacity here is the utility\'s published figure. A pre-application report or the utility\'s study confirms how much power, and by when.', 'The serving utility');
  add('Service record', 'Service size, phase and voltage are not on file until a meter photo, the one-line or twelve months of bills are in hand.', 'The site host');
  if (st.incentives && st.incentives.verdict === 'depends') add('Meter side and the host\'s peak load', 'They decide whether ' + st.incentives.title + ' pay this battery. Still needed: ' + st.incentives.needs.join('; ') + '.', 'The site host\'s supply bill and the design');
  if (st.fiberOpen && !st.bessOnly) add('Carrier quote for fiber', 'Fiber is reported and mapped, never confirmed. A carrier\'s written quote, with the lateral and its cost, is the gate for compute.', 'The carriers named in this study');
  add('Zoning verification', 'Whether a battery' + (st.bessOnly ? '' : ' or a compute unit') + ' is a permitted use is the planning department\'s answer, in writing.', st.ahj || 'The authority having jurisdiction');
  add('ALTA survey and title', 'The lot line, easements and encumbrances are the survey\'s and the title commitment\'s; the parcel record is neither.', 'Surveyor and title company');
  add('Phase I environmental site assessment', 'Environmental conditions on the lot are not read from public data.', 'Environmental consultant');
  var vw = st.vic || null;
  add('Wetlands and waters', vw && vw.wetlands.read ? 'The National Wetlands Inventory was read as a desktop screen: ' + vw.wetlands.said + '. It is drawn from aerial photographs: a wetland scientist delineates the line where any are mapped or the ground looks wet.' : 'Wetlands are not read in this study. A desktop review of the National Wetlands Inventory, then a wetland biologist where any are mapped.', 'Environmental consultant');
  add('Topography and geotechnical', vw && (vw.terrain.read || vw.soils.read) ? 'Read as a desktop screen only' + (vw.terrain.read ? ': ' + vw.terrain.said : '') + (vw.soils.read ? (vw.terrain.read ? '; soil survey ' : ': soil survey ') + vw.soils.said : '') + '. Grade for the pads, drainage and bearing capacity are the survey\'s and the borings\'.' : 'Grade, drainage and bearing capacity for the pads are not read.', 'Civil and geotechnical engineers');
  add('Site access and logistics', vw && vw.access.read ? 'The roads at the lot were read from the map: ' + vw.access.said + '. Access for delivery and a crane, and the route for the service conductors, are judged on a site walk.' : 'Access for delivery and a crane, and the route for the service conductors, are judged on a site walk.', 'A site walk');
  if (!st.floodRead) add('Flood zone', 'FEMA\'s map did not answer for this point.', 'FEMA\'s map service');
  if (!st.parcelRead) add('Parcel record', 'The parcel under the point was not read, so the lot, its owner and its zoning are not on file.', 'The county assessor');
  if (!st.waterRead) add('Water supplier', 'The water supplier of record was not read.', 'The local water utility');
  add('Natural hazard and community data', 'FEMA\'s National Risk Index, workforce and emergency services are not read in this study.', 'Desktop review');
  return g;
}

/* What site-vicinity.js read, in the review's own words: `read` when the service answered (a finding, or a clean
   "none mapped", which never means none exists), else the service's own reason. One wording, used by the review,
   the summary and the data gaps. */
function vicinityWords(vic) {
  if (!vic) return null;
  function miss(part, fallback) { return 'Not read: ' + (part && part.note ? str(part.note, 200) : fallback); }
  function up(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
  var w = vic.wetlands, t = vic.terrain, s = vic.soils, r = vic.records, out = {};
  var on = w && w.status === 'read' && Array.isArray(w.on) ? w.on : [], near = w && w.status === 'read' && Array.isArray(w.near) ? w.near : [];
  if (on.length || near.length) {
    var cov = w.cover && w.cover.words ? w.cover : null, said = on.length ? on.length + ' mapped on the lot' + (cov ? ', ' + cov.words : '') + ' (' + on.slice(0, 2).map(function (x) { return x.type + (x.acres != null ? ', ' + x.acres + ' ac' + (cov ? ' in all' : '') : ''); }).join('; ') + ')' : 'none on the lot, the nearest mapped ' + near[0].ft + ' ft from it (' + near[0].type + ')';
    out.wetlands = { read: true, value: on.length ? on.length + ' mapped on the lot' + (cov && cov.sqFt ? ', ' + (cov.pct < 1 ? 'under 1' : 'about ' + Math.round(cov.pct)) + '% of it' : '') : 'Mapped ' + near[0].ft + ' ft from the lot', said: said, note: up(said) + '. ' + str(w.note, 300) };
  } else if (w && w.status === 'none') out.wetlands = { read: true, value: 'None mapped on or within ' + w.withinFt + ' ft', said: 'none mapped on the ' + (w.basis || 'lot') + ' or within ' + w.withinFt + ' ft', note: str(w.note, 300) };
  else out.wetlands = { read: false, value: '', said: '', note: miss(w, 'the National Wetlands Inventory did not answer.') };
  var soil = s && s.status === 'read' && s.unit ? s.unit + (s.drainage ? ', ' + s.drainage.toLowerCase() : '') : '';
  out.soils = { read: !!soil, said: soil };
  if (t && t.status === 'read') {
    var tv = t.reliefFt + ' ft of relief across the ' + (t.basis || 'lot') + (t.gradePct != null ? ', about ' + t.gradePct + '%' : '') + (t.falls ? ', falling to the ' + t.falls : ''), el = Math.round(t.elevationFt).toLocaleString('en-US');
    out.terrain = { read: true, value: tv, said: tv + ', at about ' + el + ' ft', note: 'At about ' + el + ' ft above sea level (USGS, ' + t.points + ' points). ' + (soil ? 'Soil survey: ' + soil + '. ' : '') + str(t.note, 200) };
  } else out.terrain = { read: false, value: '', said: '', note: miss(t, 'the elevation service did not answer.') + (soil ? ' Soil survey: ' + soil + '.' : '') };
  var list = r && r.status === 'read' && Array.isArray(r.list) ? r.list : [], close = list.filter(function (x) { return x.ft != null; });
  out.records = { read: !!r && (r.status === 'read' || r.status === 'none'),
    said: list.length ? 'EPA\'s register lists ' + list.length + ' regulated site' + (list.length === 1 ? '' : 's') + ' within a quarter mile' + (close.length ? ', the nearest ' + close[0].ft + ' ft away' : '') : r && r.status === 'none' ? 'EPA\'s register lists no regulated site within a quarter mile' : '' };
  return out;
}

function compose(inp) {
  inp = inp || {};
  var level = inp.level === 1 ? 1 : 0, W = wordsFor(level);
  var card = inp.card || {}, screen = inp.screen || null, water = inp.water || null, parcel = inp.parcel || null, now = inp.now || new Date().toISOString();
  var power = onLot(powerOf(screen, card), inp.lotCapacity, inp.parcel), lotCap = LOTCAP.words(inp.lotCapacity, power.batteryKw, power.offLotKw, power.lotUnsure != null, power.genFreeKw),
    many = [circuitsWords(inp.circuits, power.point || screen && screen.hosting && str(screen.hosting.circuit, 80), power.utility), lotCap ? lotCap.words : ''].filter(Boolean).join(' '), flood = floodOf(water), fiber = screen && screen.fiber || null, atlas = atlasOf(inp.atlas), space = inp.space || null, sw = spaceWords(space);
  /* the county the point is in, by its FIPS, is the Census's answer (site-vicinity.js); the tracker's local measures are matched by it */
  if (lotCap) { power.lotWords = lotCap.words; power.lotAsk = lotCap.ask; power.lotService = lotCap.service; power.lotOut = lotCap.out; }
  var vic = inp.vicinity || null, vj = vic && vic.jurisdiction && vic.jurisdiction.status === 'read' ? vic.jurisdiction : null, B = inp.scope === 'bess' && level === 0;
  var where = { state: str(card.state || (vj && vj.state), 2).toUpperCase(), county: countyAs(str(parcel && parcel.county || (vj && vj.county && vj.county.name) || card.county, 80)), countyFips: str(card.countyFips || (vj && vj.county && vj.county.fips), 5), city: str(card.city, 80) };
  var zoning = null; try { zoning = zoningOf(inp.zoningData || null, where, now); } catch (e) { zoning = null; }
  /* THE THREE GATES, from these same readings (bess-qualification.js): carried by every study, the headline of the battery's own */
  var qual = null;
  try {
    qual = Q.judge({ now: now, card: Object.assign({}, card, { state: where.state, county: where.county, countyFips: where.countyFips }), floorKw: FLOOR.bessKw, power: power, screen: screen || {}, flood: flood, parcel: parcel,
      space: space, spaceStatute: inp.spaceStatute || null, vicinity: vic, zoningData: inp.zoningData || null, gas: atlas && atlas.gas.length ? atlas.gas[0] : null });
  } catch (e) { qual = null; }
  var gate = qual ? qual.verdict : null, g1 = {}, jq = qual && qual.jurisdiction.read ? qual.jurisdiction : null, vw = vicinityWords(vic);
  if (qual) qual.gates[0].checks.forEach(function (k) { g1[k.key] = k; });
  if (vw) vw.access = g1.access && g1.access.status !== 'unknown' ? { read: true, value: g1.access.value, said: g1.access.value, note: (vic.around && vic.around.status === 'read' ? 'The roads are mapped by OpenStreetMap contributors.' : 'The roads are from US Census Bureau records.') + ' Delivery, the crane and the fire lane are judged on the site plan and a site walk.' }
    : { read: false, value: '', said: '', note: 'Not read: ' + (vic.around && vic.around.note ? str(vic.around.note, 200) : 'the roads at the lot were not read.') };
  var ev = evidenceOf(inp, power, flood, atlas), mwOf = function (k) { return k == null ? {} : { targetMw: Math.round(k) / 1000 }; };
  /* where the lot's own jurisdiction is known, the battery's own study takes the permitting gate's word (whose measure it is), not the county-wide one */
  var bess = decideBess(power, flood, B && jq ? null : zoning, card), compute = decideCompute(power, fiber, flood, zoning, space), together = decideTogether(power, bess, compute);
  /* each checklist is asked about the equipment this study carries, not about the circuit's own size */
  var ckB = checklist('bess', Object.assign({}, ev, mwOf(bess.size ? bess.size.kw : null)), zoning && zoning.bess), ckC = checklist('compute', Object.assign({}, ev, mwOf(compute.meterKw)), zoning && zoning.compute);
  if (!B) lotFirst(gate, qual && qual.design, g1.space, space, bess, compute, together);
  /* compute alone, short on the card's circuit while another at the point carries more: said, never left as the address's answer */
  if (compute.decision === 'verify' && inp.circuits && inp.circuits.most && power.loadKw != null && inp.circuits.most.kw > power.loadKw) compute.conditions.push('Another circuit published at this point, ' + inp.circuits.most.circuit + ', shows ' + kw(inp.circuits.most.kw) + ' of load: ask ' + (power.utility || 'the utility') + ' whether it can serve the site.');
  [bess, compute, together].forEach(function (d) { d.words = d.noFit ? NOFIT : W[d.decision]; });
  bess.checklist = ckB; compute.checklist = ckC;
  var rec = recommend(bess, compute, together, W);
  if (bess.noFit) rec = { key: together.noFit ? 'together' : 'bess', decision: 'hold', noFit: true, words: NOFIT, ask: gate.next[0], text: [gate.reasons[0], gate.words.split(' Nothing here is')[0], gate.next[0]].join(' ') };
  else if (!B && gate && gate.key === 'no-go') rec.text = gate.reasons[0] + ' ' + rec.text;
  if (B && gate) {
    /* THE BATTERY ALONE: the gate's verdict is the headline. A space no-go is a figure that was read (the lot's clear
       ground) under its floor (room for one enclosure), the same rule as capacity. */
    var pm = g1.permitting;
    if (gate.key === 'no-go' && bess.decision !== 'no-go') { bess.decision = 'no-go'; bess.reasons = bess.reasons.concat(gate.reasons); bess.conditions = []; }
    else if (gate.key === 'hold') bess.conditions.unshift(gate.reasons[0]);
    else if (bess.decision === 'conditions') {
      if (gate.key === 'screening') bess.conditions.unshift(gate.reasons[gate.reasons.length - 1]);
      if (jq && pm && pm.status === 'conditional' && pm.value && !/^None on file/.test(pm.value)) bess.conditions.push('Permitting: ' + pm.value + '.');
    }
    /* one vocabulary on the battery's own study: the board's (never a plain Go) */
    bess.words = gate.label; bess.gate = { key: gate.key, label: gate.label };
    rec = { key: 'bess', decision: GATE_CLASS[gate.key] || 'unread', words: gate.label, text: gate.reasons.concat([gate.words]).join(' ') };
  }

  var sections = [];
  /* power and the grid */
  var u = screen && screen.utility, p = screen && screen.power, m = screen && screen.market;
  sections.push({ key: 'power', title: 'Power and the grid', rows: [
    row('Serving utility', u && u.name ? u.name : str(card.utility, 120), u && u.basis === 'territory' ? 'By service territory' : ''),
    row('Circuit', power.circuit || (power.point ? 'No circuit is named on the utility\'s map: read at the ' + power.point : ''), many), row('Substation on that circuit', power.substation),
    /* which figure it is, then where it was read: two sentences, never one run into the other */
    row('Free for a battery', power.batteryKw != null ? kw(power.batteryKw) : '', [power.sizedOn === 'load' ? 'The load side: what a battery can charge at.' : power.storageKw != null ? 'The storage figure.' : '',
      power.from ? 'From ' + power.from + '.' : (power.note || '')].filter(Boolean).join(' ')),
    row('Free for new load', power.loadKw != null ? kw(power.loadKw) : '', power.basis || ''),
    row('Generation side', power.genKw != null ? kw(power.genKw) : '', power.genKw != null && power.queuedKw > 0 ? kw(power.queuedKw) + ' of generation in the utility\'s queue' : ''),
    row('Nearest transmission substation', p ? subName(p.substation) + (p.kv != null ? ' · ' + p.kv + ' kV' : '') + (p.distanceMi != null ? ' · ' + p.distanceMi + ' mi' : '') : '', p && p.owner ? 'Owner of record: ' + p.owner : ''),
    row('Wholesale market', m ? m.label || m.iso : '', m ? str(m.words, 300) : ''),
    row('Capacity figure as of', power.refreshed)],
    note: 'Published and screened, never confirmed. The utility confirms capacity.' });
  /* the parcel */
  var pr = parcel && parcel.ok ? parcel : null;
  sections.push({ key: 'parcel', title: 'The parcel', rows: [
    row('Address', str(card.address, 300)), row('Parcel number', pr ? pr.apn : str(card.pin, 60)),
    row('County', where.county), row('Lot', pr && pr.acres != null ? pr.acres + ' acres' : num(card.lotAcres) != null ? num(card.lotAcres) + ' acres' : ''),
    row('Building', num(card.sqft) != null ? Math.round(num(card.sqft)).toLocaleString('en-US') + ' sq ft' : '', str(card.type, 60)),
    row('Zoning on the parcel record', pr ? pr.zoning : ''), row('Owner of record', pr && pr.owner ? pr.owner : str(card.owner, 160))],
    note: pr ? 'From ' + (pr.source === 'regrid' || pr.source === 'regrid-tiles' ? 'the licensed parcel source' : 'the county\'s public parcel layer') + (pr.nearest ? ', the nearest lot to the point (' + Math.round(pr.nearestFt || 0) + ' ft)' : '') + '.'
      : 'The parcel was not read' + (parcel && parcel.reason ? ': ' + str(parcel.reason, 300) : '') + '.' });
  /* the authority and the permits */
  var permits = [];
  openItems(ckB).concat(B ? [] : openItems(ckC)).forEach(function (o) { if (/permit|zoning|fire|NFPA|code|setback|noise|environment|wetland|use/i.test(o.label + ' ' + o.need) && !permits.some(function (x) { return x.label === o.label; })) permits.push(o); });
  sections.push({ key: 'ahj', title: 'Authority having jurisdiction and permitting', rows: [
    jq ? row('Municipality', jq.type === 'unincorporated' ? 'None: unincorporated ' + jq.county : jq.ahj, jq.words + ' From the US Census Bureau\'s boundaries: an annexation newer than the boundary file is the clerk\'s answer.')
      : row('Municipality', where.city, 'If the lot is inside the municipality\'s limits, its building and zoning departments are the authority; if it is unincorporated, the county is. The parcel record does not say which: confirm with a call.'),
    row('County', where.county), row('State', where.state),
    row('Zoning on the parcel record', pr ? pr.zoning : '', 'The zoning code is the record\'s; whether a battery' + (B ? '' : ' or a compute unit') + ' is a permitted use there is the planning department\'s answer.'),
    row('Reported local measures: battery storage', zoning && zoning.bess.local ? zoning.bess.local.value : '', zoning && zoning.bess.local ? zoning.bess.local.note : ''),
    row('Reported state measures: battery storage', zoning && zoning.bess.state ? zoning.bess.state.value : '', zoning && zoning.bess.state ? zoning.bess.state.note : '')]
    .concat(B ? (jq && g1.permitting && g1.permitting.status !== 'unknown' ? [row('Moratoria that reach this lot', g1.permitting.value.split(' · about ')[0], g1.permitting.note.split(' Timeline:')[0])] : [])
      .concat([row('Estimated permitting time', qual && qual.timeline.months != null ? 'About ' + qual.timeline.months + ' months' : '', qual ? qual.timeline.words : '')]) : [
    row('Reported local measures: data centers', zoning && zoning.compute.local ? zoning.compute.local.value : '', zoning && zoning.compute.local ? zoning.compute.local.note : ''),
    row('Reported state measures: data centers', zoning && zoning.compute.state ? zoning.compute.state.value : '', zoning && zoning.compute.state ? zoning.compute.state.note : '')]),
    list: permits.slice(0, 14).map(function (o) { return o.label + ': ' + o.need; }), listTitle: 'Permits and approvals still to produce',
    note: zoning ? zoning.bess.disclaimer : 'The zoning and legislation tracker was not read.' });
  /* fiber */
  var OUTLOOK = { likely: 'Likely', plausible: 'Plausible: a lateral, not a build', unlikely: 'Unlikely', uncertain: 'Uncertain' };
  if (!B) sections.push({ key: 'fiber', title: 'Fiber', rows: fiber ? [
    row('Outlook', OUTLOOK[fiber.verdict] || ''),
    row('Carriers reporting fiber here', fiber.carriersRead ? ((fiber.carriers || []).length ? fiber.carriers.join(', ') : 'None reported at this address') : '', fiber.carriersNote || ''),
    row('1 Gbps symmetric', fiber.symmetric1g === true ? 'Reported' : fiber.symmetric1g === false ? 'Not reported' : ''),
    row('Nearest mapped route', fiber.route ? (fiber.route.operator || 'Unnamed route') + (fiber.route.mi != null ? ' · ' + fiber.route.mi + ' mi' : '') : ''),
    row('Lateral to build', fiber.lateralMi != null ? (Math.round(fiber.lateralMi * 10) / 10) + ' mi' + (fiber.lateralTo ? ' to ' + fiber.lateralTo : '') : ''),
    row('Nearest carrier hotel', fiber.carrierHotel ? fiber.carrierHotel + (fiber.carrierHotelMi != null ? ' · ' + fiber.carrierHotelMi + ' mi' : '') : '')] : [row('Fiber', '', 'The fiber check did not answer for this site.')],
    note: 'Reported and mapped, not confirmed. Carriers are what they report to the FCC; routes are published maps. A carrier\'s written quote confirms fiber.' });
  /* water */
  var sy = water && water.system || {}, su = water && water.surface || {};
  var waterway = su.status === 'read' ? (str(su.name, 120) || 'an unnamed waterway') + (num(su.distanceM) != null ? ' · ' + (num(su.distanceM) < 400 ? Math.round(num(su.distanceM) * 3.28084) + ' ft' : (Math.round(num(su.distanceM) / 160.9344) / 10) + ' mi') : '') : '';
  sections.push({ key: 'water', title: 'Water and flood', rows: water ? [
    row('Water supplier', sy.status === 'read' ? sy.name + (sy.pwsid ? ' (' + sy.pwsid + ')' : '') : '', sy.status === 'read' ? '' : str(sy.note, 200)),
    row('FEMA flood zone', flood.read ? flood.zone + (flood.hazard ? ' · special flood hazard area' : '') : '', flood.note),
    row('Nearest waterway', waterway, su.status === 'read' ? '' : str(su.note, 200))]
    : [row('Water', '', 'The water record did not answer for this site.')],
    note: 'Public record (EPA, FEMA, USGS). The supplier confirms supply and a connection.' });
  /* costs: what the card holds, said as the card's */
  var costs = Array.isArray(card.costs) ? card.costs.slice(0, 12).map(function (c) { return row(str(c.label, 80), str(c.value, 80), str(c.note, 200)); }) : [];
  sections.push({ key: 'costs', title: 'Costs', rows: costs.length ? costs : [row('Costs', '', 'Nothing priced on this site yet: use Price this site on its card.')],
    note: 'The listing\'s price is the listing\'s; an installed-cost estimate is a screening figure from the site\'s card, not a quote.' });

  var notRead = [];
  (screen && screen.errors || []).forEach(function (e) { if (B && e.source === 'fiber') return; notRead.push(str(e.source, 40) + ': ' + str(e.message, 200)); });
  if (!screen) notRead.push('The Grid Atlas screen did not run.');
  if (!water) notRead.push('The water record was not read.');
  if (!pr) notRead.push('The parcel was not read.');
  if (vic && qual) qual.notRead.forEach(function (x) { notRead.push(str(x, 240)); });
  if (B && !qual) notRead.push('The gates could not be judged.');

  /* ── THE PRESENTATION (2026-12-14, Tommy, of a developer's Feasibility 0 deck: "I want it to look like
     this"): the same readings, said the way a go / no-go deck says them. Nothing below is a new reading. ── */
  var NR = 'Not read';
  var lat = num(card.lat), lon = num(card.lon), acres = pr && pr.acres != null ? pr.acres : num(card.lotAcres);
  var utilName = u && u.name ? u.name : str(card.utility, 120);
  var fiberLine = fiber ? (OUTLOOK[fiber.verdict] || 'Uncertain') + (fiber.carriersRead && (fiber.carriers || []).length ? '; ' + fiber.carriers.slice(0, 4).join(', ') + ' report' + (fiber.carriers.length === 1 ? 's' : '') + ' fiber here' : '') + (fiber.lateralMi != null ? '; about ' + (Math.round(fiber.lateralMi * 10) / 10) + ' mi of lateral' : '') + '. Reported and mapped, not confirmed.' : 'Not read: the fiber check did not answer.';
  var gasBy = atlas && atlas.gasFrom ? 'From ' + atlas.gasFrom + ': transmission lines drawn at national scale, so the distance is approximate.' : 'Mapped by OpenStreetMap contributors, not an operator\'s record.';
  var gasLine = !atlas || !atlas.gasRead ? 'Not read: the pipeline map did not answer.' : atlas.gas.length ? 'Nearest mapped gas pipeline ' + atlas.gas[0].mi + ' mi away' + (atlas.gas[0].diameterIn ? ', ' + atlas.gas[0].diameterIn + ' in' : '') + (atlas.gas[0].operator ? ' (' + atlas.gas[0].operator + ')' : '') + '. ' + gasBy : 'No gas pipeline is mapped within ' + atlas.radiusMi + ' mi (' + (atlas.gasNone || atlas.gasFrom || 'OpenStreetMap') + '). That is not evidence none exists: the local gas utility answers for distribution mains.';
  var powerLine = (utilName ? utilName + '. ' : '') + (capWords(power).length ? 'The circuit' + (power.circuit ? ' ' + power.circuit : '') + ' shows ' + capWords(power).join(' and ') + ' (' + power.from + ').' + (many ? ' ' + many : '') : 'The circuit\'s free capacity was not read.');
  var marketLine = m ? (m.words && str(m.words, 240).indexOf(m.label || m.iso) === 0 ? str(m.words, 240) : (m.label || m.iso) + (m.words ? ': ' + str(m.words, 240) : '')) : 'The wholesale market was not resolved.';
  var zoneRisk = [];
  if (B && jq) { if (g1.permitting && g1.permitting.status === 'risk') zoneRisk.push(g1.permitting.value + ': ' + g1.permitting.note.split(' Tracker as of')[0]); }
  else if (zoning) [['battery storage', zoning.bess]].concat(B ? [] : [['data centers', zoning.compute]]).forEach(function (z) { if (z[1].status === 'risk') zoneRisk.push('A reported restriction on ' + z[0] + ': ' + z[1].note); });

  var summary = {
    objective: [
      B ? 'This study qualifies ' + (str(card.address, 300) || 'the site') + ' for a battery: the circuit, the lot, and the three gates a battery site is taken through. ' + PROGRAM.words
        : 'This study evaluates ' + (str(card.address, 300) || 'the site') + ' for a battery, for a compute unit, and for the two together on the one circuit. ' + PROGRAM.words,
      'It is a quick study from public data and the utility\'s published maps, read on the day it was run. Its purpose is to identify the critical feasibility elements before deeper technical diligence and real-estate work continue in ' + (B ? 'the gates' : NEXT[level]) + '.'],
    analysis: [
      { label: 'Size', text: acres != null ? acres + ' acres on the parcel record' + (sw.measured ? '; about ' + Math.round(sw.clearSqFt).toLocaleString('en-US') + ' sq ft clear of the lot line and the buildings' : '') + ' (to confirm by an ALTA survey).' : 'The lot was not read.' },
      { label: 'Energy potential', text: powerLine + (p ? ' Nearest transmission substation: ' + subName(p.substation) + (p.kv != null ? ', ' + p.kv + ' kV' : '') + (p.distanceMi != null ? ', ' + p.distanceMi + ' mi' : '') + '.' : '') },
      { label: 'Natural gas', text: gasLine },
      { label: 'Flood risk', text: flood.read ? 'FEMA zone ' + flood.zone + (flood.hazard ? ', a special flood hazard area.' : ', outside the special flood hazard area.') : 'Not read: FEMA\'s map did not answer.' },
      { label: 'Environmental constraints', text: (vw ? (vw.wetlands.read ? 'National Wetlands Inventory: ' + vw.wetlands.said + '. ' : 'Wetlands were not read. ') + (vw.records.said ? vw.records.said + '. ' : '') + 'A desktop screen, not a delineation or a Phase I. ' : 'Wetlands and environmental conditions are not read in this study. ') + (waterway ? 'Nearest mapped waterway: ' + waterway + '. ' : '') + 'A Phase I ESA should be performed.' }]
      .concat(B ? [{ label: 'Jurisdiction', text: qual ? qual.jurisdiction.words + ' ' + qual.timeline.words : 'Not read.' }] : [{ label: 'Fiber', text: fiberLine }])
      .concat([{ label: 'Market', text: marketLine }]),
    strengths: [], challenges: [], recommendation: rec.text, decision: rec.words };
  var S = summary.strengths, C = summary.challenges;
  if (bess.noFit) C.push(gate.reasons[0]);
  if (isOn(bess) || bess.noFit) S.push('The circuit clears the battery\'s floor: ' + kw(bess.freeKw) + (bess.sizedOn === 'load' ? ' of load capacity' : '') + ' free on the utility\'s published figure.');
  if (bess.sizedOn === 'load' && bess.decision !== 'unread' && bess.decision !== 'no-go' && power.genFreeKw != null && power.genFreeKw <= 0) C.push('No generation capacity is free ' + (power.lotOut ? 'where the battery is judged' : 'on the circuit') + ': the battery is judged on the load side, and export is the utility\'s answer.');
  if (!B && compute.unitItKw) S.push('The load side carries a compute unit of ' + compute.unitItKw.toLocaleString('en-US') + ' kW of IT (about ' + kw(compute.meterKw) + ' at the meter).');
  if (!B && together.unitItKw) S.push('Both fit the one circuit: a battery of ' + (together.batterySized ? '' : 'up to ') + kw(together.batteryKw) + ' with ' + together.unitItKw.toLocaleString('en-US') + ' kW of IT beside it.');
  if (flood.read && !flood.hazard) S.push('Outside FEMA\'s special flood hazard area (zone ' + flood.zone + ').');
  if (!B && fiber && (fiber.verdict === 'likely' || fiber.verdict === 'plausible')) S.push('Fiber looks ' + fiber.verdict + ' from the public record.');
  /* the battery's own study: what the gates read in the site's favour, and against it, each in the check's own words */
  if (B) ['space', 'hydrant', 'access'].forEach(function (k) { if (g1[k] && g1[k].status === 'pass' && g1[k].value) S.push(g1[k].label + ': ' + g1[k].value + '.'); });
  if (p && p.distanceMi != null && p.distanceMi <= 2) S.push('A transmission substation ' + p.distanceMi + ' mi away' + (p.kv != null ? ' at ' + p.kv + ' kV' : '') + '.');
  if (!B && sw.fits === true) S.push('Clear ground on the record for a compute pad.');
  if (bess.decision === 'no-go') C.push(gate && gate.key === 'no-go' ? gate.reasons[gate.reasons.length - 1] : bess.reasons[0]);
  /* read under a floor on the published map: named as what it is, something to verify with the utility */
  if (bess.decision === 'verify') C.push(bess.reasons[0] + ' To verify with ' + (power.utility || 'the utility') + ', not a no-go.');
  if (!B && compute.decision === 'no-go' && C.indexOf(compute.reasons[0]) < 0) C.push(compute.reasons[0]);
  if (!B && compute.decision === 'verify' && bess.decision !== 'verify') C.push(compute.reasons[0] + ' To verify with ' + (power.utility || 'the utility') + ', not a no-go.');
  if (!B && (together.decision === 'no-go' || together.decision === 'verify') && isOn(bess) && isOn(compute)) C.push(together.reasons[0]);
  if (B) ['space', 'underground', 'hydrant', 'access', 'environmental'].forEach(function (k) { if (g1[k] && g1[k].status === 'conditional' && g1[k].value && C.length < 6) C.push(g1[k].label + ': ' + g1[k].value + '.'); });
  if (power.storageKw == null && power.loadKw == null) C.push('The circuit\'s free capacity was not read: nothing can be decided until it is.');
  else C.push('Capacity is the utility\'s published figure, not a commitment, until a pre-application or study confirms it.');
  if (flood.read && flood.hazard) C.push('The point is in FEMA flood zone ' + flood.zone + '.');
  if (B) { /* fiber is not a battery's gate */ }
  else if (!fiber) C.push('Fiber was not read; it is the hard gate for compute.');
  else if (fiber.verdict === 'unlikely') C.push('Fiber looks unlikely from the public record; it is the hard gate for compute.');
  else if (fiber.verdict !== 'likely') C.push('Fiber is not confirmed; a carrier\'s quote is the gate for compute.');
  zoneRisk.forEach(function (z) { C.push(z); });
  if (!B && sw.fits === false && !compute.noFit && !(gate && gate.key === 'no-go')) C.push('No clear rectangle for a compute pad is on the record.');
  C.push(B ? 'The survey, the title work, the zoning determination and the host\'s terms are open: Gate 1 names each and who produces it.' : 'Zoning, wetlands, survey and environmental items are open until ' + NEXT[level] + '.');

  function said(v) { return !!v && !/^[\s\u2014\u2013-]*$/.test(v); }
  var ahjWords = (jq ? jq.ahj : (where.city ? where.city + ' (if the lot is inside its limits) or ' : '') + (where.county ? String(where.county).replace(/\s+County$/i, '') + ' County' : 'the county')) + ' for zoning and building permits; the fire marshal for the battery\'s fire code review; ' + (utilName || 'the serving utility') + ' for interconnection and service.';
  var stateRule = Q.STATE_RULES[where.state], stateUse = stateRule && stateRule.use || null;
  var review = [
    row('Coordinates', lat != null && lon != null ? lat.toFixed(5) + ', ' + lon.toFixed(5) : ''),
    row('Assemblage', pr || acres != null ? 'Parcel ' + (pr && pr.apn ? pr.apn : str(card.pin, 60) || 'number not read') + ' · ' + (acres != null ? acres + ' acres' : 'size not read') : '', pr && pr.owner ? 'Owner of record: ' + pr.owner : ''),
    num(card.sqft) == null && !card.type && space && space.ok === true && space.buildings && space.buildings.read && space.buildings.count > 0
      ? row(space.buildings.count === 1 ? 'Building' : 'Buildings', space.buildings.count + ' on ' + Math.round(space.buildings.sqFt).toLocaleString('en-US') + ' sq ft', 'From FEMA\'s map of structures, by footprint.')
      : row('Building', num(card.sqft) != null ? Math.round(num(card.sqft)).toLocaleString('en-US') + ' sq ft' + (card.type ? ' · ' + str(card.type, 60) : '') : str(card.type, 60)),
    row('AHJ(s)', ahjWords, jq ? jq.words : 'The parcel record does not say whether the lot is incorporated: confirm with a call.'),
    row('Current zoning', pr && pr.zoning ? pr.zoning : '', 'The code is the parcel record\'s. Whether a battery' + (B ? '' : ' or a compute unit') + ' is a permitted use is the planning department\'s answer.' + (stateUse ? ' ' + stateUse.words + ' (' + stateUse.cite + '). ' + stateUse.rest : '')),
    B && jq && g1.permitting && g1.permitting.status !== 'unknown' ? row('Moratoria that reach this lot', g1.permitting.value.split(' · about ')[0], g1.permitting.note.split(' Timeline:')[0])
      : row('Reported measures: battery storage', zoning ? [zoning.bess.local && zoning.bess.local.value, zoning.bess.state && zoning.bess.state.value].filter(said).join(' · ') : '', zoning && zoning.bess.status === 'risk' ? zoning.bess.note : '')]
    .concat(B ? [] : [row('Reported measures: data centers', zoning ? [zoning.compute.local && zoning.compute.local.value, zoning.compute.state && zoning.compute.state.value].filter(said).join(' · ') : '', zoning && zoning.compute.status === 'risk' ? zoning.compute.note : '')])
    .concat([
    row('Space on the lot', sw.measured ? (B ? spaceWords(Object.assign({}, space, { padFt: null })).words : sw.words) : '', sw.measured ? 'Clear ground is the public record\'s: parking, paving, easements and the zoning setback are not read.' : sw.words),
    row('Floodplain', flood.read ? 'Zone ' + flood.zone + (flood.hazard ? ', a special flood hazard area' : ', outside the special flood hazard area') : '', flood.note),
    /* a row the vicinity answers says what was read; without it each still says what a first study does not read */
    vw ? row('Wetlands', vw.wetlands.value, vw.wetlands.note) : row('Wetlands', '', 'Not read in a Feasibility ' + level + '. ' + (waterway ? 'Nearest mapped waterway: ' + waterway + '.' : '')),
    vw ? row('Topography', vw.terrain.value, vw.terrain.note) : row('Topography', '', 'Not read in a Feasibility ' + level + ': a site walk and a survey.'),
    vw ? row('Site access', vw.access.value, vw.access.note) : row('Site access', '', 'Not read in a Feasibility ' + level + ': a site walk.')])
    .concat(B && g1.hydrant ? [row('Fire hydrant', g1.hydrant.status === 'unknown' ? '' : g1.hydrant.value, g1.hydrant.status === 'unknown' ? 'Not read: ' + g1.hydrant.note : (vic && vic.around && vic.around.status === 'read' ? 'Mapped by OpenStreetMap contributors' : 'Published by ' + ((vic && vic.aroundBackup || {}).hydrantsBy || 'the water utility')) + '; the fire marshal and the water utility confirm.')] : [])
    .concat([row('National Risk Index', '', 'Not read in a Feasibility ' + level + '.')]);

  /* WHAT THE STATE PAYS A BATTERY (2027-01-01, New Jersey's Garden State Energy Storage Program): state-storage.js's own judgement of the
     battery this study carries (the sizer's, else the circuit's room at four hours), on the meter side and the host's peak a person put on the
     card. null where the state has no record there, and the study is then what it always was. */
  var incKw = bess.size && bess.size.kw != null ? bess.size.kw : null, incentives = null;
  try { incentives = ST.judge({ state: where.state, utility: utilName, utilityKey: u && u.key, meter: card.meter, hostPeakKw: card.hostPeakKw, kw: incKw, kwh: incKw != null ? (bess.size.kwh != null ? bess.size.kwh : incKw * 4) : null }); } catch (e) { incentives = null; }
  if (incentives && incentives.verdict === 'eligible') S.push(incentives.brief);
  if (incentives && incentives.ownBill) S.push(incentives.ownBill);
  /* where the state itself says a battery is permitted (the gates' own record of the law): said on a lot big enough for it, and always as the
     municipality's to confirm, because the district is not on a parcel record that names none */
  if (stateUse && acres != null && acres >= stateUse.acres) S.push('State law permits battery storage in an industrial or commercial district on ' + stateUse.acres + ' or more contiguous acres under one owner. This lot is ' + acres + ' acres: ' + (jq && jq.ahj || 'the municipality') + ' confirms its district.');
  if (incentives && incentives.verdict !== 'eligible') C.push(incentives.brief);

  var infra = [
    { key: 'power', title: 'Power', points: [
      utilName ? 'The site is in ' + utilName + '\'s service territory' + (u && u.basis === 'territory' ? ' (by the territory map)' : '') + '.' : 'The serving utility was not read.',
      capWords(power).length ? 'Circuit' + (power.circuit ? ' ' + power.circuit : '') + (power.substation ? ' from ' + power.substation : '') + ': ' + capWords(power, true).join(', ') + (power.refreshed ? ', as of ' + power.refreshed : '') + '.' + (many ? ' ' + many : '') : 'The circuit\'s free capacity was not read.' + (power.note ? ' ' + power.note : ''),
      p ? 'Nearest transmission substation: ' + subName(p.substation) + (p.kv != null ? ', ' + p.kv + ' kV' : '') + (p.distanceMi != null ? ', ' + p.distanceMi + ' mi' : '') + (p.owner ? ' (' + p.owner + ')' : '') + '.' : 'The nearest transmission substation was not read.']
      .concat(atlas && atlas.lines.length ? ['Nearest transmission lines: ' + atlas.lines.map(function (l) { return l.kv + ' kV at ' + l.mi + ' mi'; }).join('; ') + '.'] : [])
      .concat(['Wholesale market: ' + marketLine, 'Further diligence with the utility is recommended to confirm capacity, the interconnection path, costs and any upgrade.']) },
    { key: 'water', title: 'Water and sewer', points: [
      sy.status === 'read' ? 'Public water: ' + sy.name + (sy.pwsid ? ' (' + sy.pwsid + ')' : '') + ' is the supplier of record. The supplier confirms supply and a connection.' : 'The water supplier was not read.',
      waterway ? 'Nearest mapped waterway: ' + waterway + '.' : 'The nearest waterway was not read.',
      'Sewer is not read in this study.'] },
    { key: 'gas', title: 'Natural gas', points: !atlas || !atlas.gasRead ? ['Not read: the pipeline map did not answer.'] : atlas.gas.length ? atlas.gas.map(function (g) { return (g.diameterIn ? g.diameterIn + ' in ' : '') + (g.gathering ? (g.diameterIn ? 'gathering ' : 'Gathering ') : '') + (g.diameterIn || g.gathering ? 'gas' : 'Gas') + ' pipeline' + (g.operator ? ', ' + g.operator : '') + ', ' + g.mi + ' mi.'; }).concat([gasBy + ' A tap is the operator\'s answer.']) : [gasLine] },
    { key: 'fiber', title: 'Fiber', points: fiber ? [fiberLine].concat(fiber.route ? ['Nearest mapped route: ' + (fiber.route.operator || 'unnamed') + (fiber.route.mi != null ? ', ' + fiber.route.mi + ' mi' : '') + '.'] : []).concat(fiber.carrierHotel ? ['Nearest carrier hotel: ' + fiber.carrierHotel + (fiber.carrierHotelMi != null ? ', ' + fiber.carrierHotelMi + ' mi' : '') + '.'] : []) : ['Not read: the fiber check did not answer.'] }];
  if (B) {
    var fa = vic && vic.around && vic.around.status === 'read' ? vic.around : null, fb = !fa && vic && vic.aroundBackup && vic.aroundBackup.status === 'read' ? vic.aroundBackup : null;
    if (fb) fa = fb;
    infra = infra.filter(function (g) { return g.key !== 'fiber'; }).concat([{ key: 'fire', title: 'Fire and access', points: !fa ? ['Not read: ' + (vic && vic.around && vic.around.note ? str(vic.around.note, 200) : 'the hydrants and the roads at the lot were not read.')] : [
      g1.hydrant && g1.hydrant.value ? 'Hydrant: ' + g1.hydrant.value + '.' : 'Hydrant: not read. ' + (fb && fb.hydrantNote ? fb.hydrantNote + ' ' : '') + 'The water utility\'s map, or a look along the street, answers it.',
      g1.access && g1.access.value ? 'Road: ' + g1.access.value + '.' : 'Road: not read.',
      fa.fireStation ? (fb ? 'Nearest fire or ambulance station on record: ' : 'Nearest mapped fire station: ') + (fa.fireStation.name || 'unnamed') + ', ' + fa.fireStation.mi + ' mi.' : fb ? 'Fire station: not read.' : 'No fire station is mapped within five miles, which is not evidence none serves the lot.',
      (fb ? 'OpenStreetMap did not answer: read from ' + fb.sources.join('; ') + '.' : 'Mapped by OpenStreetMap contributors.') + ' The fire marshal decides hydrant spacing and the fire lane on the site plan.'] }]);
  }

  var ON_CIRCUIT = ' on the circuit; no enclosure fits the lot as read', battKw = bess.size ? bess.size.kw : null;
  var dz = qual ? qual.design : null;
  var layout = B && dz && dz.fit != null ? ['Planning layout: room for ' + dz.fit + ' ' + dz.unit + (dz.fit === 1 ? '' : 's') + (dz.rect ? ' in the largest clear rectangle, about ' + dz.rect.wFt + ' × ' + dz.rect.dFt + ' ft' : '') + (dz.need != null ? '; the battery as sized needs about ' + dz.need : '') + (dz.fitStatute != null && dz.statute ? '; ' + dz.fitStatute + ' at the setbacks of ' + dz.statute.cite : '') + '.', dz.words] : [];
  var testfit = {
    constraints: [B && sw.measured ? spaceWords(Object.assign({}, space, { padFt: null })).words : sw.words].concat(flood.read && flood.hazard ? ['The point is in FEMA flood zone ' + flood.zone + ': pads need ground out of it.'] : [])
      .concat(vw && vw.wetlands.read ? ['Wetlands: ' + vw.wetlands.said + ' (National Wetlands Inventory, not a delineation).', 'Easements, parking and the zoning setback are not read: the layout is confirmed on a survey.'] : ['Wetlands, easements, parking and the zoning setback are not read: the layout is confirmed on a survey.']),
    bess: [
      bess.decision === 'no-go' || bess.decision === 'unread' || bess.decision === 'verify' ? bess.reasons[0] : (battKw != null ? 'The battery as sized: ' + kw(battKw) + (bess.size.kwh != null ? ' / ' + Math.round(bess.size.kwh).toLocaleString('en-US') + ' kWh' : '') + ', on ' + kw(bess.freeKw) + ' of free capacity.' : 'No battery is sized yet; the circuit carries up to ' + kw(bess.freeKw) + '. Set the size in the sizer on the site\'s card.'),
      bess.noFit ? 'No enclosure fits the lot as read, at a 20 × 8 ft reference size. The maker\'s own footprint and fire-code separation are its submittal.' : 'The battery\'s enclosure footprint and its fire-code separation are the maker\'s submittal and are not judged here.'].concat(layout),
    compute: B ? [] : [
      compute.unitItKw ? 'One unit of ' + compute.unitItKw.toLocaleString('en-US') + ' kW of IT, about ' + kw(compute.meterKw) + ' at the meter at PUE ' + FLOOR.pue + ' (air-cooled, a conservative figure).' : compute.reasons[0],
      'Units considered: ' + FLOOR.podsItKw.map(function (x) { return x.toLocaleString('en-US'); }).join(', ') + ' kW of IT; the largest single unit the load side carries is chosen.'],
    totals: B ? ['Battery: ' + (gate && gate.noFit ? (battKw != null ? kw(battKw) : 'up to ' + kw(bess.freeKw)) + ' on the circuit; no enclosure fits the lot as read' : bess.decision === 'conditions' || bess.decision === 'go' ? (battKw != null ? kw(battKw) : 'up to ' + kw(bess.freeKw)) : bess.words)] : [
      'Battery alone: ' + (isOn(bess) || bess.noFit ? (battKw != null ? kw(battKw) : 'up to ' + kw(bess.freeKw)) + (bess.noFit ? ON_CIRCUIT : '') : bess.words),
      'Compute alone: ' + (compute.unitItKw ? compute.unitItKw.toLocaleString('en-US') + ' kW of IT (' + kw(compute.meterKw) + ' at the meter)' + (compute.noFit ? ON_CIRCUIT : '') : compute.words),
      'Together: ' + (together.unitItKw ? 'a battery of ' + (together.batterySized ? '' : 'up to ') + kw(together.batteryKw) + ' with ' + together.unitItKw.toLocaleString('en-US') + ' kW of IT (' + kw(together.meterKw) + ' at the meter)' + (together.noFit ? ON_CIRCUIT : '') : together.words)],
    disclaimer: 'Test fitting at this level is indicative and conservative. It is directional, not investment grade, until deeper technical diligence. Other designs can raise or lower the site\'s capacity.' };

  var regional = {
    market: [marketLine].concat(B ? [] : fiber && fiber.carrierHotel ? ['Nearest carrier hotel: ' + fiber.carrierHotel + (fiber.carrierHotelMi != null ? ', ' + fiber.carrierHotelMi + ' mi' : '') + '.'] : ['No carrier hotel was named near the site in this study.']),
    advantages: S.slice(0, 6),
    challenges: zoneRisk.concat(zoning ? [zoning.bess.disclaimer] : ['The zoning and legislation tracker was not read.']).concat([incentives ? 'Public sentiment and workforce are not read in this study.' : 'Public sentiment, workforce and incentives are not read in this study.']) };

  return { v: VERSION, level: level, scope: B ? 'bess' : 'all', title: B ? BESS.title : TITLES[level], subtitle: B ? BESS.subtitle : 'Battery storage and compute evaluation', next: B ? BESS.next : NEXT[level], gapsTitle: B ? BESS.gapsTitle : '', at: now,
    qualification: qual,
    site: { address: str(card.address, 300), city: where.city || (jq && jq.type !== 'unincorporated' ? jq.ahj : ''), county: where.county, state: where.state, zip: str(card.zip, 12), lat: lat, lon: lon, type: str(card.type, 60) },
    maps: mapsOf(lat, lon, inp.ring, inp.atlas, p, card.drawn), program: PROGRAM, decisions: B ? [bess] : [bess, compute, together], recommendation: rec, summary: summary, review: review, infra: infra, testfit: testfit, regional: regional, incentives: incentives || undefined,
    gaps: gapsOf({ fiberOpen: !fiber || fiber.verdict !== 'confirmed', floodRead: flood.read, parcelRead: !!pr, waterRead: sy.status === 'read', incentives: incentives, vic: vw, bessOnly: B, ahj: jq ? jq.ahj : '' }),
    facts: { stateUse: stateUse ? stateUse.words + ' (' + stateUse.cite + ')' : '', utility: utilName, storageKw: power.storageKw, loadKw: power.loadKw, genKw: power.genKw, batteryKw: power.batteryKw, sizedOn: power.sizedOn, lotOut: power.lotOut || null, circuit: power.circuit, capacityFrom: power.from || '', market: m ? m.label || m.iso : '', acres: acres, zoning: pr && pr.zoning || '', gas: atlas ? atlas.gas : null, gasRead: !!(atlas && atlas.gasRead), lines: atlas ? atlas.lines : [], substation: p || null, fiber: fiber ? { verdict: fiber.verdict, carriers: (fiber.carriers || []).slice(0, 8), lateralMi: fiber.lateralMi != null ? fiber.lateralMi : null } : null, flood: flood, spaceFits: sw.fits, permits: permits.slice(0, 14) },
    sections: sections, notRead: notRead, floors: FLOOR,
    /* WHAT A SOURCE'S LICENCE ASKS TO BE PRINTED WITH ITS FACTS (osm.js). What was read around the lot carries its own
       list; the Grid Atlas's pipelines are OpenStreetMap's as well. A map that did not answer left no fact here and is
       not credited. The page and the deck print these words; neither writes its own. */
    credits: [OSM.credit((vic && vic.around && vic.around.status === 'read' && vic.around.credit && vic.around.credit.what || []).concat(atlas && atlas.gasRead && !atlas.gasFrom ? ['gas pipelines'] : []))].filter(Boolean),
    notice: NOTICE.join(' '), noticeParas: NOTICE,
    disclaimer: 'A first screen from public data and the utility\'s published maps. It decides whether a site earns the next study; it confirms nothing. Capacity is confirmed by the utility, fiber by a carrier, zoning by the planning department, and every legal item by its owner.' };
}

module.exports = { VERSION: VERSION, FLOOR: FLOOR, WORDS: WORDS, NEXT: NEXT, TITLES: TITLES, BESS: BESS, PROGRAM: PROGRAM, vicinityWords: vicinityWords, wordsFor: wordsFor, compose: compose, powerOf: powerOf, circuitsOf: circuitsOf, circuitsWords: circuitsWords, floodOf: floodOf, evidenceOf: evidenceOf, decideBess: decideBess, decideCompute: decideCompute, decideTogether: decideTogether, recommend: recommend, gapsOf: gapsOf, spaceWords: spaceWords, atlasOf: atlasOf, mapFrame: mapFrame, mapsOf: mapsOf, MAP: MAP };
