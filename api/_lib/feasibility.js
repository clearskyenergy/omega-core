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
   decision. */
'use strict';

var DD = require('../../grid-atlas-dd.js');             /* the BESS and compute checklists, the ONE copy */
var ZW = require('../../omega-zoning-watch.js');        /* the zoning and legislation tracker's judge */
var LC = require('./listing-circuit');                  /* which utilities a battery is sized on the load side for: the ONE list (LOAD_SIZED) */

var VERSION = 3;   /* 3 (2026-12-29): the battery is judged on the load side where the Site Finder sizes it there (powerOf) */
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
   figure. */
function powerOf(screen, card) {
  var h = screen && screen.hosting && screen.hosting.coverage === 'read' ? screen.hosting : null, c = card && card.circuit || {};
  var onCard = c.sizedOn === 'load';
  var load = h && num(h.loadKw) != null ? num(h.loadKw) : num(c.loadKw), stor = h && num(h.storageKw) != null ? num(h.storageKw) : num(c.storageKw != null ? c.storageKw : onCard ? null : c.freeKw);
  /* the load side decides only where the figure and the word come from the same reading */
  var sizedOn = (h ? num(h.loadKw) != null && LC.loadSized(screen.utility && screen.utility.key) : onCard && (num(c.loadKw) != null || num(c.freeKw) != null)) ? 'load' : '';
  if (load == null && num(c.freeKw) != null) load = num(c.freeKw);
  var gen = h ? num(h.genKw) : num(c.genKw), queued = h ? num(h.queuedKw) : num(c.queuedKw);
  /* what is left on the generation side: the published figure less the queue, unless the utility already took it off */
  var genFree = gen == null ? null : Math.max(0, gen - (h && h.queueNetted === true ? 0 : queued || 0));
  return { loadKw: load, storageKw: stor, genKw: gen, genFreeKw: genFree, queuedKw: queued, sizedOn: sizedOn, batteryKw: sizedOn ? load : stor != null ? stor : load, from: h ? 'the utility\'s published map, read for this study' : (num(c.freeKw) != null || num(c.loadKw) != null) ? 'the circuit reading on the site\'s card' : null,
    circuit: str(h && h.circuit || c.id, 80), substation: str(h && h.substation || c.substation, 120), basis: str(h && h.basis, 160), refreshed: str(h && h.refreshed, 40),
    note: !h && screen && screen.hosting && screen.hosting.note ? str(screen.hosting.note, 300) : '' };
}
function floodOf(water) {
  var f = water && water.flood || null;
  if (!f || f.status !== 'read') return { read: false, zone: '', hazard: null, note: f && f.note ? str(f.note, 200) : '' };
  var zone = str(f.zone, 20);
  return { read: true, zone: zone, hazard: f.sfha === true || SFHA.test(zone), note: str(f.words || f.note, 200) };
}
/* what the checklists take, from what was read; a thing not read is left out, and reads "unknown" there */
function evidenceOf(inp, power, flood) {
  var s = inp.screen || {}, ev = {}, p = s.power, f = s.fiber, w = inp.water || {};
  if (p) { ev.subMeasured = true; ev.subKm = p.distanceMi == null ? null : p.distanceMi * 1.609344; ev.subName = p.substation; ev.subKv = p.kv; }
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
  if (power.loadKw != null) ev.targetMw = Math.max(0.075, power.loadKw / 1000);
  return ev;
}
/* the checklist's own words speak of the Grid Atlas screen ("enable the layer"); in a printed study a reading that was not taken says only that */
function plain(it) {
  if (it.status === 'unknown') return 'Not read in this study.';
  if (it.status === 'open' && /^Evidence needed: run "/.test(it.note)) return 'Evidence needed: the published fiber inventory screened at this point, in Grid Atlas.';
  return it.note;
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
  return { go: 'Go to ' + n, conditions: 'Go to ' + n + ', with conditions', 'no-go': 'No-go', unread: 'Not enough read to decide' };
}
var WORDS = wordsFor(0);
var TITLES = { 0: 'Feasibility 0 study', 1: 'Feasibility 1 study' };
/* THE BATTERY IS THE PRIMARY CASE (2026-12-14, Tommy: "a go no go for battery
   or compute or battery and compute together but primarily is battery for the
   voltus contract"). The programme is named; its terms are the contract's and
   are never restated here. */
var NOTICE = ['This document is confidential and meant for internal use by its recipient.', 'It is written from public data and the utility\'s published maps, to show how the site reads as a battery and compute opportunity.', 'It is not intended, in this format, for sales, marketing or investor communications.'];
var PROGRAM = { name: 'Voltus', words: 'The battery is the primary case: it is the asset enrolled in the Voltus program. The program\'s terms are the contract\'s own and are not restated in this study.' };

/* What the circuit shows, as the phrases a sentence joins: a battery judged on the load side names that side and
   the generation side; any other reading says what it said before. */
function capWords(power, fresh) {
  var load = fresh ? ' free for new load' : ' free for load';
  if (power.sizedOn === 'load') return [kw(power.loadKw) + ' of load capacity free, which a battery is judged on', power.genKw != null ? kw(power.genKw) + ' on the generation side' : 'a generation side that was not read'];
  return [power.storageKw != null ? kw(power.storageKw) + ' free for storage' : '', power.loadKw != null ? kw(power.loadKw) + load : ''].filter(Boolean);
}
/* What the generation side has, in one sentence, for a battery judged on the load side. */
function genWords(power) {
  if (power.genKw == null) return 'The generation side was not read.';
  if (power.genKw === 0) return 'The utility publishes no generation capacity on this circuit.';
  return 'The generation side shows ' + kw(power.genKw) + (power.queuedKw > 0 ? ', with ' + kw(power.queuedKw) + ' of generation in the utility\'s queue' : '') + '.';
}
function decideBess(power, flood, zoning, card) {
  var why = [], cond = [], d, onLoad = power.sizedOn === 'load';
  /* the side the battery is sized on (powerOf); a caller's own reading without the word is read as it always was */
  var free = power.batteryKw !== undefined ? power.batteryKw : power.storageKw != null ? power.storageKw : power.loadKw;
  var of = onLoad ? ' of load capacity' : '';
  if (free == null) { d = 'unread'; why.push('The circuit\'s free capacity was not read for this site, so a battery cannot be judged yet. ' + (power.note || 'Read the circuit on the card, or ask the utility.')); }
  else if (free < FLOOR.bessKw) { d = 'no-go'; why.push('The circuit shows ' + kw(free) + of + ' free, under the ' + kw(FLOOR.bessKw) + ' floor for a commercial battery.'); }
  else { d = 'go'; why.push('The circuit shows ' + kw(free) + of + ' free (' + power.from + '), over the ' + kw(FLOOR.bessKw) + ' floor.'); }
  if (onLoad && free != null) why.push('A battery here is judged on the load side, what it can charge at. ' + genWords(power));
  var pick = card && card.size || null;
  if (pick && num(pick.kw) != null) why.push('The sizer\'s battery for this site is ' + kw(num(pick.kw)) + (num(pick.kwh) != null ? ' / ' + Math.round(num(pick.kwh)).toLocaleString('en-US') + ' kWh' : '') + '.');
  if (d === 'go') {
    cond.push('Capacity is the utility\'s published figure, not a commitment: confirm it with a pre-application or the utility\'s own study.');
    /* judged on the load side: what the battery may send back is the utility's answer wherever the generation side has less than the battery's size */
    if (onLoad) {
      if (power.genFreeKw == null) cond.push('The generation side of the circuit was not read: ask the utility what the battery may discharge to the grid.');
      else if (power.genFreeKw <= 0) cond.push('No generation capacity is free on this circuit' + (power.genKw > 0 ? ' (the utility\'s queue takes what is published)' : '') + ': ask the utility what discharging to the grid would take before a design relies on export.');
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
  else if (free < need) { d = 'no-go'; why.push('The circuit shows ' + kw(free) + ' of load free; the smallest compute unit (' + FLOOR.computeItKw + ' kW of IT) draws about ' + kw(need) + ' at the meter.'); }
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
    if (zoning && zoning.compute && zoning.compute.status === 'risk') cond.push('A reported restriction on data centres: ' + zoning.compute.note);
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
  else if (sized != null) {
    FLOOR.podsItKw.forEach(function (it) { if (power.loadKw - sized - it * FLOOR.pue >= 0) unit = it; });
    if (unit == null) { d = 'no-go'; why.push('The battery comes first. The sizer\'s ' + kw(sized) + ' battery leaves ' + kw(Math.max(0, power.loadKw - sized)) + ' of the ' + kw(power.loadKw) + ' of load free, and the smallest compute unit draws about ' + kw(need) + ': the battery alone here, or a smaller battery.'); }
    else {
      d = 'go'; batt = sized; left = Math.round(power.loadKw - unit * FLOOR.pue);
      why.push('The battery comes first: the sizer\'s ' + kw(sized) + ' battery leaves ' + kw(power.loadKw - sized) + ' of the ' + kw(power.loadKw) + ' of load free.');
      why.push('The largest compute unit that fits beside it is ' + unit.toLocaleString('en-US') + ' kW of IT, about ' + kw(unit * FLOOR.pue) + ' at the meter.');
    }
  } else {
    FLOOR.podsItKw.forEach(function (it) { if (power.loadKw - it * FLOOR.pue >= FLOOR.bessKw) unit = it; });
    if (unit == null) { d = 'no-go'; why.push('The circuit shows ' + kw(power.loadKw) + ' of load free. With the smallest compute unit drawing about ' + kw(need) + ', under ' + kw(FLOOR.bessKw) + ' is left for a battery to charge on: one or the other here, not both.'); }
    else {
      /* the battery's own side caps it: the storage figure, unless the battery is judged on the load side (then the load left is the cap) */
      var roof = power.sizedOn === 'load' || power.storageKw == null ? null : power.storageKw;
      d = 'go'; left = Math.round(power.loadKw - unit * FLOOR.pue); batt = Math.round(Math.min(left, roof != null ? roof : left));
      why.push('No battery is sized yet. The largest compute unit that still leaves the battery its floor is ' + unit.toLocaleString('en-US') + ' kW of IT (about ' + kw(unit * FLOOR.pue) + ' at the meter), leaving ' + kw(left) + ' of load for the battery to charge on.');
      why.push('That leaves room for a battery of up to ' + kw(batt) + (roof != null ? ' (the storage side shows ' + kw(roof) + ' free)' : '') + '. Set the battery in the sizer and the compute unit is fitted to what it leaves.');
    }
  }
  if (d === 'go') {
    cond.push('Every condition on the battery and on compute applies.');
    cond.push('Whether the two share one service or take two is the utility\'s answer; this study counts both on the one circuit.');
    cond.push('The battery\'s charging and the compute load are counted at the same hour. A charging schedule that keeps off the unit\'s peak could carry more; it is not modelled here.');
  }
  return { key: 'together', title: 'Battery and compute together', decision: d === 'go' && cond.length ? 'conditions' : d, reasons: why, conditions: cond, unitItKw: unit, meterKw: unit ? Math.round(unit * FLOOR.pue) : null, leftKw: left, batteryKw: batt, batterySized: sized != null && d === 'go' };
}
/* ONE recommendation, the battery first */
function recommend(bess, compute, together, W) {
  var on = function (d) { return d.decision === 'go' || d.decision === 'conditions'; };
  if (on(bess)) {
    if (on(together)) return { key: 'together', decision: 'conditions', words: W.conditions, text: 'Take the site on for the battery, the primary case for the ' + PROGRAM.name + ' program, with a compute unit beside it on the same circuit.' };
    if (on(compute)) return { key: 'bess', decision: 'conditions', words: W.conditions, text: 'Take the site on for the battery, the primary case for the ' + PROGRAM.name + ' program. Compute also clears its floor alone, but the circuit does not carry both: the battery comes first.' };
    return { key: 'bess', decision: 'conditions', words: W.conditions, text: 'Take the site on for the battery alone, the primary case for the ' + PROGRAM.name + ' program. Compute ' + (compute.decision === 'no-go' ? 'does not clear its floor here.' : 'could not be judged.') };
  }
  if (bess.decision === 'unread') return { key: 'none', decision: 'unread', words: W.unread, text: 'The battery is the primary case and could not be judged: the circuit\'s free capacity was not read. Read it, then run the study again.' + (on(compute) ? ' Compute clears its floor on the load side.' : '') };
  if (on(compute)) return { key: 'compute', decision: 'conditions', words: W.conditions, text: 'The battery, the primary case for the ' + PROGRAM.name + ' program, is a no-go on this circuit. Compute alone clears its floor: take the site on only if a compute-only site is wanted.' };
  return { key: 'none', decision: 'no-go', words: W['no-go'], text: 'No-go: the circuit does not clear the floor for the battery, the primary case' + (compute.decision === 'no-go' ? ', or for compute.' : '; compute could not be judged.') };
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
  var gas = (Array.isArray(a.pipelines) ? a.pipelines : []).filter(function (p) { return p && p.gas === true && num(p.distanceKm) != null; })
    .sort(function (x, y) { return x.distanceKm - y.distanceKm; }).slice(0, 3).map(function (p) { return { mi: mi(p.distanceKm), diameterIn: num(p.diameterIn), operator: str(p.operator, 80), gathering: p.gathering === true }; });
  return { lines: lines, gas: gas, gasRead: Array.isArray(a.pipelines), linesRead: Array.isArray(a.lines), radiusMi: mi(num(a.radiusKm) != null ? a.radiusKm : 25) };
}
/* ── THE AERIALS (pure): one Web-Mercator frame around a point, so a pin, the lot's outline and a to-scale
   block land on the picture by one linear rule. The picture is Esri World Imagery's export, credited where
   it is shown; the lot's outline rides the answer to be drawn and is never stored. ── */
var MAP = { w: 960, h: 720, credit: 'Imagery © Esri' };
function mercX(lon) { return 6378137 * lon * Math.PI / 180; }
function mercY(lat) { return 6378137 * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
function mapFrame(lat, lon, halfM) {
  var k = Math.cos(lat * Math.PI / 180) || 1, hw = halfM / k, hh = hw * MAP.h / MAP.w, cx = mercX(lon), cy = mercY(lat);
  var box = [cx - hw, cy - hh, cx + hw, cy + hh];
  return { halfM: halfM, widthFt: Math.round(2 * halfM * 3.28084), w: MAP.w, h: MAP.h, credit: MAP.credit,
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=' + box.map(function (v) { return v.toFixed(2); }).join(',') + '&bboxSR=3857&imageSR=3857&size=' + MAP.w + ',' + MAP.h + '&format=jpg&f=image',
    pt: function (la, lo) { return [(mercX(lo) - box[0]) / (2 * hw), (box[3] - mercY(la)) / (2 * hh)]; } };
}
function mapsOf(lat, lon, ring, atlas, power) {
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
  var sf = mapFrame(clat, clon, half), site = { url: sf.url, w: sf.w, h: sf.h, credit: sf.credit, widthFt: sf.widthFt, pin: r3(sf.pt(lat, lon)), lot: okRing ? okRing.map(function (p) { return r3(sf.pt(p[0], p[1])); }) : null };
  var subs = (atlas && Array.isArray(atlas.substations) ? atlas.substations : []).filter(function (x) { return x && num(x.lat) != null && num(x.lng != null ? x.lng : x.lon) != null && num(x.distanceKm) != null; }).slice(0, 4);
  var far = subs.length ? num(subs[0].distanceKm) * 1000 : (power && num(power.distanceMi) != null ? num(power.distanceMi) * 1609.344 : 1500);
  var rf = mapFrame(lat, lon, Math.min(20000, Math.max(1200, far * 1.5))), marks = [];
  subs.forEach(function (x) { var p = rf.pt(num(x.lat), num(x.lng != null ? x.lng : x.lon)); if (p[0] > 0.03 && p[0] < 0.97 && p[1] > 0.05 && p[1] < 0.95) marks.push({ at: r3(p), kind: 'substation', label: (num(x.voltageKv) ? num(x.voltageKv) + ' kV ' : '') + 'substation' + (x.name && !/^substation$/i.test(x.name) ? ' · ' + str(x.name, 40) : '') }); });
  return { site: site, region: { url: rf.url, w: rf.w, h: rf.h, credit: rf.credit, widthMi: Math.round(rf.halfM * 2 / 1609.344 * 10) / 10, pin: r3(rf.pt(lat, lon)), marks: marks } };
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
  if (st.fiberOpen) add('Carrier quote for fiber', 'Fiber is reported and mapped, never confirmed. A carrier\'s written quote, with the lateral and its cost, is the gate for compute.', 'The carriers named in this study');
  add('Zoning verification', 'Whether a battery or a compute unit is a permitted use is the planning department\'s answer, in writing.', 'The authority having jurisdiction');
  add('ALTA survey and title', 'The lot line, easements and encumbrances are the survey\'s and the title commitment\'s; the parcel record is neither.', 'Surveyor and title company');
  add('Phase I environmental site assessment', 'Environmental conditions on the lot are not read from public data.', 'Environmental consultant');
  add('Wetlands and waters', 'Wetlands are not read in this study. A desktop review of the National Wetlands Inventory, then a wetland biologist where any are mapped.', 'Environmental consultant');
  add('Topography and geotechnical', 'Grade, drainage and bearing capacity for the pads are not read.', 'Civil and geotechnical engineers');
  add('Site access and logistics', 'Access for delivery and a crane, and the route for the service conductors, are judged on a site walk.', 'A site walk');
  if (!st.floodRead) add('Flood zone', 'FEMA\'s map did not answer for this point.', 'FEMA\'s map service');
  if (!st.parcelRead) add('Parcel record', 'The parcel under the point was not read, so the lot, its owner and its zoning are not on file.', 'The county assessor');
  if (!st.waterRead) add('Water supplier', 'The water supplier of record was not read.', 'The local water utility');
  add('Natural hazard and community data', 'FEMA\'s National Risk Index, workforce and emergency services are not read in this study.', 'Desktop review');
  return g;
}

function compose(inp) {
  inp = inp || {};
  var level = inp.level === 1 ? 1 : 0, W = wordsFor(level);
  var card = inp.card || {}, screen = inp.screen || null, water = inp.water || null, parcel = inp.parcel || null, now = inp.now || new Date().toISOString();
  var power = powerOf(screen, card), flood = floodOf(water), fiber = screen && screen.fiber || null, atlas = atlasOf(inp.atlas), space = inp.space || null, sw = spaceWords(space);
  var where = { state: str(card.state, 2).toUpperCase(), county: str(parcel && parcel.county || card.county, 80), countyFips: str(card.countyFips, 5), city: str(card.city, 80) };
  var zoning = null; try { zoning = zoningOf(inp.zoningData || null, where, now); } catch (e) { zoning = null; }
  var ev = evidenceOf(inp, power, flood), ckB = checklist('bess', ev, zoning && zoning.bess), ckC = checklist('compute', ev, zoning && zoning.compute);
  var bess = decideBess(power, flood, zoning, card), compute = decideCompute(power, fiber, flood, zoning, space), together = decideTogether(power, bess, compute);
  [bess, compute, together].forEach(function (d) { d.words = W[d.decision]; });
  bess.checklist = ckB; compute.checklist = ckC;
  var rec = recommend(bess, compute, together, W);

  var sections = [];
  /* power and the grid */
  var u = screen && screen.utility, p = screen && screen.power, m = screen && screen.market;
  sections.push({ key: 'power', title: 'Power and the grid', rows: [
    row('Serving utility', u && u.name ? u.name : str(card.utility, 120), u && u.basis === 'territory' ? 'By service territory' : ''),
    row('Circuit', power.circuit), row('Substation on that circuit', power.substation),
    /* which figure it is, then where it was read: two sentences, never one run into the other */
    row('Free for a battery', power.batteryKw != null ? kw(power.batteryKw) : '', [power.sizedOn === 'load' ? 'The load side: what a battery can charge at.' : power.storageKw != null ? 'The storage figure.' : '',
      power.from ? 'From ' + power.from + '.' : (power.note || '')].filter(Boolean).join(' ')),
    row('Free for new load', power.loadKw != null ? kw(power.loadKw) : '', power.basis || ''),
    row('Generation side', power.genKw != null ? kw(power.genKw) : '', power.genKw != null && power.queuedKw > 0 ? kw(power.queuedKw) + ' of generation in the utility\'s queue' : ''),
    row('Nearest transmission substation', p ? p.substation + (p.kv != null ? ' · ' + p.kv + ' kV' : '') + (p.distanceMi != null ? ' · ' + p.distanceMi + ' mi' : '') : '', p && p.owner ? 'Owner of record: ' + p.owner : ''),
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
  openItems(ckB).concat(openItems(ckC)).forEach(function (o) { if (/permit|zoning|fire|NFPA|code|setback|noise|environment|wetland|use/i.test(o.label + ' ' + o.need) && !permits.some(function (x) { return x.label === o.label; })) permits.push(o); });
  sections.push({ key: 'ahj', title: 'Authority having jurisdiction and permitting', rows: [
    row('Municipality', where.city, 'If the lot is inside the municipality\'s limits, its building and zoning departments are the authority; if it is unincorporated, the county is. The parcel record does not say which: confirm with a call.'),
    row('County', where.county), row('State', where.state),
    row('Zoning on the parcel record', pr ? pr.zoning : '', 'The zoning code is the record\'s; whether a battery or a compute unit is a permitted use there is the planning department\'s answer.'),
    row('Reported local measures: battery storage', zoning && zoning.bess.local ? zoning.bess.local.value : '', zoning && zoning.bess.local ? zoning.bess.local.note : ''),
    row('Reported state measures: battery storage', zoning && zoning.bess.state ? zoning.bess.state.value : '', zoning && zoning.bess.state ? zoning.bess.state.note : ''),
    row('Reported local measures: data centres', zoning && zoning.compute.local ? zoning.compute.local.value : '', zoning && zoning.compute.local ? zoning.compute.local.note : ''),
    row('Reported state measures: data centres', zoning && zoning.compute.state ? zoning.compute.state.value : '', zoning && zoning.compute.state ? zoning.compute.state.note : '')],
    list: permits.slice(0, 14).map(function (o) { return o.label + ': ' + o.need; }), listTitle: 'Permits and approvals still to produce',
    note: zoning ? zoning.bess.disclaimer : 'The zoning and legislation tracker was not read.' });
  /* fiber */
  var OUTLOOK = { likely: 'Likely', plausible: 'Plausible: a lateral, not a build', unlikely: 'Unlikely', uncertain: 'Uncertain' };
  sections.push({ key: 'fiber', title: 'Fiber', rows: fiber ? [
    row('Outlook', OUTLOOK[fiber.verdict] || ''),
    row('Carriers reporting fiber here', fiber.carriersRead ? ((fiber.carriers || []).length ? fiber.carriers.join(', ') : 'None reported at this address') : '', fiber.carriersNote || ''),
    row('1 Gbps symmetric', fiber.symmetric1g === true ? 'Reported' : fiber.symmetric1g === false ? 'Not reported' : ''),
    row('Nearest mapped route', fiber.route ? (fiber.route.operator || 'Unnamed route') + (fiber.route.mi != null ? ' · ' + fiber.route.mi + ' mi' : '') : ''),
    row('Lateral to build', fiber.lateralMi != null ? (Math.round(fiber.lateralMi * 10) / 10) + ' mi' + (fiber.lateralTo ? ' to ' + fiber.lateralTo : '') : ''),
    row('Nearest carrier hotel', fiber.carrierHotel ? fiber.carrierHotel + (fiber.carrierHotelMi != null ? ' · ' + fiber.carrierHotelMi + ' mi' : '') : '')] : [row('Fiber', '', 'The fiber check did not answer for this site.')],
    note: 'Reported and mapped, not confirmed. Carriers are what they report to the FCC; routes are published maps. A carrier\'s written quote confirms fiber.' });
  /* water */
  var sy = water && water.system || {}, su = water && water.surface || {};
  var waterway = su.status === 'read' ? str(su.name, 120) + (num(su.distanceM) != null ? ' · ' + (num(su.distanceM) < 400 ? Math.round(num(su.distanceM) * 3.28084) + ' ft' : (Math.round(num(su.distanceM) / 160.9344) / 10) + ' mi') : '') : '';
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
  (screen && screen.errors || []).forEach(function (e) { notRead.push(str(e.source, 40) + ': ' + str(e.message, 200)); });
  if (!screen) notRead.push('The Grid Atlas screen did not run.');
  if (!water) notRead.push('The water record was not read.');
  if (!pr) notRead.push('The parcel was not read.');

  /* ── THE PRESENTATION (2026-12-14, Tommy, of a developer's Feasibility 0 deck: "I want it to look like
     this"): the same readings, said the way a go / no-go deck says them. Nothing below is a new reading. ── */
  var NR = 'Not read';
  var lat = num(card.lat), lon = num(card.lon), acres = pr && pr.acres != null ? pr.acres : num(card.lotAcres);
  var utilName = u && u.name ? u.name : str(card.utility, 120);
  var fiberLine = fiber ? (OUTLOOK[fiber.verdict] || 'Uncertain') + (fiber.carriersRead && (fiber.carriers || []).length ? '; ' + fiber.carriers.slice(0, 4).join(', ') + ' report' + (fiber.carriers.length === 1 ? 's' : '') + ' fiber here' : '') + (fiber.lateralMi != null ? '; about ' + (Math.round(fiber.lateralMi * 10) / 10) + ' mi of lateral' : '') + '. Reported and mapped, not confirmed.' : 'Not read: the fiber check did not answer.';
  var gasLine = !atlas || !atlas.gasRead ? 'Not read: the pipeline map did not answer.' : atlas.gas.length ? 'Nearest mapped gas pipeline ' + atlas.gas[0].mi + ' mi away' + (atlas.gas[0].diameterIn ? ', ' + atlas.gas[0].diameterIn + ' in' : '') + (atlas.gas[0].operator ? ' (' + atlas.gas[0].operator + ')' : '') + '. Mapped by OpenStreetMap contributors, not an operator\'s record.' : 'No gas pipeline is mapped within ' + atlas.radiusMi + ' mi (OpenStreetMap). That is not evidence none exists: the local gas utility answers for distribution mains.';
  var powerLine = (utilName ? utilName + '. ' : '') + (capWords(power).length ? 'The circuit' + (power.circuit ? ' ' + power.circuit : '') + ' shows ' + capWords(power).join(' and ') + ' (' + power.from + ').' : 'The circuit\'s free capacity was not read.');
  var marketLine = m ? (m.label || m.iso) + (m.words ? ': ' + str(m.words, 240) : '') : 'The wholesale market was not resolved.';
  var zoneRisk = [];
  if (zoning) [['battery storage', zoning.bess], ['data centres', zoning.compute]].forEach(function (z) { if (z[1].status === 'risk') zoneRisk.push('A reported restriction on ' + z[0] + ': ' + z[1].note); });

  var summary = {
    objective: [
      'This study evaluates ' + (str(card.address, 300) || 'the site') + ' for a battery, for a compute unit, and for the two together on the one circuit. ' + PROGRAM.words,
      'It is a quick study from public data and the utility\'s published maps, read on the day it was run. Its purpose is to identify the critical feasibility elements before deeper technical diligence and real-estate work continue in ' + NEXT[level] + '.'],
    analysis: [
      { label: 'Size', text: acres != null ? acres + ' acres on the parcel record' + (sw.measured ? '; about ' + Math.round(sw.clearSqFt).toLocaleString('en-US') + ' sq ft clear of the lot line and the buildings' : '') + ' (to confirm by an ALTA survey).' : 'The lot was not read.' },
      { label: 'Energy potential', text: powerLine + (p ? ' Nearest transmission substation: ' + p.substation + (p.kv != null ? ', ' + p.kv + ' kV' : '') + (p.distanceMi != null ? ', ' + p.distanceMi + ' mi' : '') + '.' : '') },
      { label: 'Natural gas', text: gasLine },
      { label: 'Flood risk', text: flood.read ? 'FEMA zone ' + flood.zone + (flood.hazard ? ', a special flood hazard area.' : ', outside the special flood hazard area.') : 'Not read: FEMA\'s map did not answer.' },
      { label: 'Environmental constraints', text: 'Wetlands and environmental conditions are not read in this study. ' + (waterway ? 'Nearest mapped waterway: ' + waterway + '. ' : '') + 'A Phase I ESA should be performed.' },
      { label: 'Fiber', text: fiberLine },
      { label: 'Market', text: marketLine }],
    strengths: [], challenges: [], recommendation: rec.text, decision: rec.words };
  var S = summary.strengths, C = summary.challenges;
  if (bess.decision === 'conditions' || bess.decision === 'go') S.push('The circuit clears the battery\'s floor: ' + kw(bess.freeKw) + (bess.sizedOn === 'load' ? ' of load capacity' : '') + ' free on the utility\'s published figure.');
  if (bess.sizedOn === 'load' && bess.decision !== 'unread' && bess.decision !== 'no-go' && power.genFreeKw != null && power.genFreeKw <= 0) C.push('No generation capacity is free on the circuit: the battery is judged on the load side, and export is the utility\'s answer.');
  if (compute.unitItKw) S.push('The load side carries a compute unit of ' + compute.unitItKw.toLocaleString('en-US') + ' kW of IT (about ' + kw(compute.meterKw) + ' at the meter).');
  if (together.unitItKw) S.push('Both fit the one circuit: a battery of ' + (together.batterySized ? '' : 'up to ') + kw(together.batteryKw) + ' with ' + together.unitItKw.toLocaleString('en-US') + ' kW of IT beside it.');
  if (flood.read && !flood.hazard) S.push('Outside FEMA\'s special flood hazard area (zone ' + flood.zone + ').');
  if (fiber && (fiber.verdict === 'likely' || fiber.verdict === 'plausible')) S.push('Fiber looks ' + fiber.verdict + ' from the public record.');
  if (p && p.distanceMi != null && p.distanceMi <= 2) S.push('A transmission substation ' + p.distanceMi + ' mi away' + (p.kv != null ? ' at ' + p.kv + ' kV' : '') + '.');
  if (sw.fits === true) S.push('Clear ground on the record for a compute pad.');
  if (bess.decision === 'no-go') C.push(bess.reasons[0]);
  if (compute.decision === 'no-go') C.push(compute.reasons[0]);
  if (together.decision === 'no-go' && bess.decision !== 'no-go' && compute.decision !== 'no-go') C.push(together.reasons[0]);
  if (power.storageKw == null && power.loadKw == null) C.push('The circuit\'s free capacity was not read: nothing can be decided until it is.');
  else C.push('Capacity is the utility\'s published figure, not a commitment, until a pre-application or study confirms it.');
  if (flood.read && flood.hazard) C.push('The point is in FEMA flood zone ' + flood.zone + '.');
  if (!fiber) C.push('Fiber was not read; it is the hard gate for compute.');
  else if (fiber.verdict === 'unlikely') C.push('Fiber looks unlikely from the public record; it is the hard gate for compute.');
  else if (fiber.verdict !== 'likely') C.push('Fiber is not confirmed; a carrier\'s quote is the gate for compute.');
  zoneRisk.forEach(function (z) { C.push(z); });
  if (sw.fits === false) C.push('No clear rectangle for a compute pad is on the record.');
  C.push('Zoning, wetlands, survey and environmental items are open until ' + NEXT[level] + '.');

  function said(v) { return !!v && !/^[\s\u2014\u2013-]*$/.test(v); }
  var ahjWords = (where.city ? where.city + ' (if the lot is inside its limits) or ' : '') + (where.county ? where.county + ' County' : 'the county') + ' for zoning and building permits; the fire marshal for the battery\'s fire code review; ' + (utilName || 'the serving utility') + ' for interconnection and service.';
  var review = [
    row('Coordinates', lat != null && lon != null ? lat.toFixed(5) + ', ' + lon.toFixed(5) : ''),
    row('Assemblage', pr || acres != null ? 'Parcel ' + (pr && pr.apn ? pr.apn : str(card.pin, 60) || 'number not read') + ' · ' + (acres != null ? acres + ' acres' : 'size not read') : '', pr && pr.owner ? 'Owner of record: ' + pr.owner : ''),
    row('Building', num(card.sqft) != null ? Math.round(num(card.sqft)).toLocaleString('en-US') + ' sq ft' + (card.type ? ' · ' + str(card.type, 60) : '') : str(card.type, 60)),
    row('AHJ(s)', ahjWords, 'The parcel record does not say whether the lot is incorporated: confirm with a call.'),
    row('Current zoning', pr && pr.zoning ? pr.zoning : '', 'The code is the parcel record\'s. Whether a battery or a compute unit is a permitted use is the planning department\'s answer.'),
    row('Reported measures: battery storage', zoning ? [zoning.bess.local && zoning.bess.local.value, zoning.bess.state && zoning.bess.state.value].filter(said).join(' · ') : '', zoning && zoning.bess.status === 'risk' ? zoning.bess.note : ''),
    row('Reported measures: data centres', zoning ? [zoning.compute.local && zoning.compute.local.value, zoning.compute.state && zoning.compute.state.value].filter(said).join(' · ') : '', zoning && zoning.compute.status === 'risk' ? zoning.compute.note : ''),
    row('Space on the lot', sw.measured ? sw.words : '', sw.measured ? 'Clear ground is the public record\'s: parking, paving, easements and the zoning setback are not read.' : sw.words),
    row('Floodplain', flood.read ? 'Zone ' + flood.zone + (flood.hazard ? ', a special flood hazard area' : ', outside the special flood hazard area') : '', flood.note),
    row('Wetlands', '', 'Not read in a Feasibility 0. ' + (waterway ? 'Nearest mapped waterway: ' + waterway + '.' : '')),
    row('Topography', '', 'Not read in a Feasibility 0: a site walk and a survey.'),
    row('Site access', '', 'Not read in a Feasibility 0: a site walk.'),
    row('National Risk Index', '', 'Not read in a Feasibility 0.')];

  var infra = [
    { key: 'power', title: 'Power', points: [
      utilName ? 'The site is in ' + utilName + '\'s service territory' + (u && u.basis === 'territory' ? ' (by the territory map)' : '') + '.' : 'The serving utility was not read.',
      capWords(power).length ? 'Circuit' + (power.circuit ? ' ' + power.circuit : '') + (power.substation ? ' from ' + power.substation : '') + ': ' + capWords(power, true).join(', ') + (power.refreshed ? ', as of ' + power.refreshed : '') + '.' : 'The circuit\'s free capacity was not read.' + (power.note ? ' ' + power.note : ''),
      p ? 'Nearest transmission substation: ' + p.substation + (p.kv != null ? ', ' + p.kv + ' kV' : '') + (p.distanceMi != null ? ', ' + p.distanceMi + ' mi' : '') + (p.owner ? ' (' + p.owner + ')' : '') + '.' : 'The nearest transmission substation was not read.']
      .concat(atlas && atlas.lines.length ? ['Nearest transmission lines: ' + atlas.lines.map(function (l) { return l.kv + ' kV at ' + l.mi + ' mi'; }).join('; ') + '.'] : [])
      .concat(['Wholesale market: ' + marketLine, 'Further diligence with the utility is recommended to confirm capacity, the interconnection path, costs and any upgrade.']) },
    { key: 'water', title: 'Water and sewer', points: [
      sy.status === 'read' ? 'Public water: ' + sy.name + (sy.pwsid ? ' (' + sy.pwsid + ')' : '') + ' is the supplier of record. The supplier confirms supply and a connection.' : 'The water supplier was not read.',
      waterway ? 'Nearest mapped waterway: ' + waterway + '.' : 'The nearest waterway was not read.',
      'Sewer is not read in this study.'] },
    { key: 'gas', title: 'Natural gas', points: !atlas || !atlas.gasRead ? ['Not read: the pipeline map did not answer.'] : atlas.gas.length ? atlas.gas.map(function (g) { return (g.diameterIn ? g.diameterIn + ' in ' : '') + (g.gathering ? 'gathering ' : '') + 'gas pipeline' + (g.operator ? ', ' + g.operator : '') + ', ' + g.mi + ' mi.'; }).concat(['Mapped by OpenStreetMap contributors, not an operator\'s record. A tap is the operator\'s answer.']) : [gasLine] },
    { key: 'fiber', title: 'Fiber', points: fiber ? [fiberLine].concat(fiber.route ? ['Nearest mapped route: ' + (fiber.route.operator || 'unnamed') + (fiber.route.mi != null ? ', ' + fiber.route.mi + ' mi' : '') + '.'] : []).concat(fiber.carrierHotel ? ['Nearest carrier hotel: ' + fiber.carrierHotel + (fiber.carrierHotelMi != null ? ', ' + fiber.carrierHotelMi + ' mi' : '') + '.'] : []) : ['Not read: the fiber check did not answer.'] }];

  var battKw = bess.size ? bess.size.kw : null;
  var testfit = {
    constraints: [sw.words].concat(flood.read && flood.hazard ? ['The point is in FEMA flood zone ' + flood.zone + ': pads need ground out of it.'] : []).concat(['Wetlands, easements, parking and the zoning setback are not read: the layout is confirmed on a survey.']),
    bess: [
      bess.decision === 'no-go' || bess.decision === 'unread' ? bess.reasons[0] : (battKw != null ? 'The sizer\'s battery: ' + kw(battKw) + (bess.size.kwh != null ? ' / ' + Math.round(bess.size.kwh).toLocaleString('en-US') + ' kWh' : '') + ', on ' + kw(bess.freeKw) + ' of free capacity.' : 'No battery is sized yet; the circuit carries up to ' + kw(bess.freeKw) + '. Set the size in the sizer on the site\'s card.'),
      'The battery\'s enclosure footprint and its fire-code separation are the maker\'s submittal and are not judged here.'],
    compute: [
      compute.unitItKw ? 'One unit of ' + compute.unitItKw.toLocaleString('en-US') + ' kW of IT, about ' + kw(compute.meterKw) + ' at the meter at PUE ' + FLOOR.pue + ' (air-cooled, a conservative figure).' : compute.reasons[0],
      'Units considered: ' + FLOOR.podsItKw.map(function (x) { return x.toLocaleString('en-US'); }).join(', ') + ' kW of IT; the largest single unit the load side carries is chosen.'],
    totals: [
      'Battery alone: ' + (bess.decision === 'conditions' || bess.decision === 'go' ? (battKw != null ? kw(battKw) : 'up to ' + kw(bess.freeKw)) : bess.words),
      'Compute alone: ' + (compute.unitItKw ? compute.unitItKw.toLocaleString('en-US') + ' kW of IT (' + kw(compute.meterKw) + ' at the meter)' : compute.words),
      'Together: ' + (together.unitItKw ? 'a battery of ' + (together.batterySized ? '' : 'up to ') + kw(together.batteryKw) + ' with ' + together.unitItKw.toLocaleString('en-US') + ' kW of IT (' + kw(together.meterKw) + ' at the meter)' : together.words)],
    disclaimer: 'Test fitting at this level is indicative and conservative. It is directional, not investment grade, until deeper technical diligence. Other designs can raise or lower the site\'s capacity.' };

  var regional = {
    market: [marketLine].concat(fiber && fiber.carrierHotel ? ['Nearest carrier hotel: ' + fiber.carrierHotel + (fiber.carrierHotelMi != null ? ', ' + fiber.carrierHotelMi + ' mi' : '') + '.'] : ['No carrier hotel was named near the site in this study.']),
    advantages: S.slice(0, 6),
    challenges: zoneRisk.concat(zoning ? [zoning.bess.disclaimer] : ['The zoning and legislation tracker was not read.']).concat(['Public sentiment, workforce and incentives are not read in this study.']) };

  return { v: VERSION, level: level, title: TITLES[level], subtitle: 'Battery storage and compute evaluation', next: NEXT[level], at: now,
    site: { address: str(card.address, 300), city: where.city, county: where.county, state: where.state, zip: str(card.zip, 12), lat: lat, lon: lon, type: str(card.type, 60) },
    maps: mapsOf(lat, lon, inp.ring, inp.atlas, p), program: PROGRAM, decisions: [bess, compute, together], recommendation: rec, summary: summary, review: review, infra: infra, testfit: testfit, regional: regional,
    gaps: gapsOf({ fiberOpen: !fiber || fiber.verdict !== 'confirmed', floodRead: flood.read, parcelRead: !!pr, waterRead: sy.status === 'read' }),
    facts: { utility: utilName, storageKw: power.storageKw, loadKw: power.loadKw, genKw: power.genKw, batteryKw: power.batteryKw, sizedOn: power.sizedOn, circuit: power.circuit, capacityFrom: power.from || '', market: m ? m.label || m.iso : '', acres: acres, zoning: pr && pr.zoning || '', gas: atlas ? atlas.gas : null, gasRead: !!(atlas && atlas.gasRead), lines: atlas ? atlas.lines : [], substation: p || null, fiber: fiber ? { verdict: fiber.verdict, carriers: (fiber.carriers || []).slice(0, 8), lateralMi: fiber.lateralMi != null ? fiber.lateralMi : null } : null, flood: flood, spaceFits: sw.fits, permits: permits.slice(0, 14) },
    sections: sections, notRead: notRead, floors: FLOOR,
    notice: NOTICE.join(' '), noticeParas: NOTICE,
    disclaimer: 'A first screen from public data and the utility\'s published maps. It decides whether a site earns the next study; it confirms nothing. Capacity is confirmed by the utility, fiber by a carrier, zoning by the planning department, and every legal item by its owner.' };
}

module.exports = { VERSION: VERSION, FLOOR: FLOOR, WORDS: WORDS, NEXT: NEXT, TITLES: TITLES, PROGRAM: PROGRAM, wordsFor: wordsFor, compose: compose, powerOf: powerOf, floodOf: floodOf, evidenceOf: evidenceOf, decideBess: decideBess, decideCompute: decideCompute, decideTogether: decideTogether, recommend: recommend, gapsOf: gapsOf, spaceWords: spaceWords, atlasOf: atlasOf, mapFrame: mapFrame, mapsOf: mapsOf, MAP: MAP };
