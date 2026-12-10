/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   feasibility.js — the Feasibility 1 study of one Site Finder site
   (2026-12-10).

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
   "Go": the furthest it reaches is "Go to Feasibility 2", because capacity
   is confirmed only by the utility and fiber only by a carrier's quote.
   "No-go" is given only on a figure that was read and is under the floor.
   The floors are below, in one place, and each is printed with its
   decision. */
'use strict';

var DD = require('../../grid-atlas-dd.js');             /* the BESS and compute checklists, the ONE copy */
var ZW = require('../../omega-zoning-watch.js');        /* the zoning and legislation tracker's judge */

var VERSION = 1;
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
   through the screen first, else the reading the card already shows */
function powerOf(screen, card) {
  var h = screen && screen.hosting && screen.hosting.coverage === 'read' ? screen.hosting : null, c = card && card.circuit || {};
  var load = h && num(h.loadKw) != null ? num(h.loadKw) : num(c.loadKw), stor = h && num(h.storageKw) != null ? num(h.storageKw) : num(c.storageKw != null ? c.storageKw : c.freeKw);
  if (load == null && num(c.freeKw) != null) load = num(c.freeKw);
  return { loadKw: load, storageKw: stor, from: h ? 'the utility\'s published map, read for this study' : (num(c.freeKw) != null || num(c.loadKw) != null) ? 'the circuit reading on the site\'s card' : null,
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

function decideBess(power, flood, zoning, card) {
  var why = [], cond = [], d;
  var free = power.storageKw != null ? power.storageKw : power.loadKw;
  if (free == null) { d = 'unread'; why.push('The circuit\'s free capacity was not read for this site, so a battery cannot be judged yet. ' + (power.note || 'Read the circuit on the card, or ask the utility.')); }
  else if (free < FLOOR.bessKw) { d = 'no-go'; why.push('The circuit shows ' + kw(free) + ' free, under the ' + kw(FLOOR.bessKw) + ' floor for a commercial battery.'); }
  else { d = 'go'; why.push('The circuit shows ' + kw(free) + ' free (' + power.from + '), over the ' + kw(FLOOR.bessKw) + ' floor.'); }
  var pick = card && card.size || null;
  if (pick && num(pick.kw) != null) why.push('The sizer\'s battery for this site is ' + kw(num(pick.kw)) + (num(pick.kwh) != null ? ' / ' + Math.round(num(pick.kwh)).toLocaleString('en-US') + ' kWh' : '') + '.');
  if (d === 'go') {
    cond.push('Capacity is the utility\'s published figure, not a commitment: confirm it with a pre-application or the utility\'s own study.');
    if (flood.read && flood.hazard) cond.push('The point is in FEMA flood zone ' + flood.zone + ': elevation or another site on the lot is needed.');
    if (!flood.read) cond.push('The flood zone was not read: check FEMA\'s map before a layout.');
    if (zoning && zoning.bess && zoning.bess.status === 'risk') cond.push('A reported restriction on battery storage: ' + zoning.bess.note);
    cond.push('Service phase and the service size are not on file until a meter photo or a bill is in hand.');
  }
  return { key: 'bess', title: 'Battery storage', decision: d === 'go' && cond.length ? 'conditions' : d, reasons: why, conditions: cond, freeKw: free, size: pick && num(pick.kw) != null ? { kw: num(pick.kw), kwh: num(pick.kwh) } : null };
}
function decideCompute(power, fiber, flood, zoning) {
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
    cond.push('Space for the unit and its cooling on the lot is not judged in this study.');
  }
  return { key: 'compute', title: 'Compute', decision: d === 'go' && cond.length ? 'conditions' : d, reasons: why, conditions: cond, freeKw: free, unitItKw: unit, meterKw: unit ? Math.round(unit * FLOOR.pue) : null };
}
var WORDS = { go: 'Go to Feasibility 2', conditions: 'Go to Feasibility 2, with conditions', 'no-go': 'No-go', unread: 'Not enough read to decide' };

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

function compose(inp) {
  inp = inp || {};
  var card = inp.card || {}, screen = inp.screen || null, water = inp.water || null, parcel = inp.parcel || null, now = inp.now || new Date().toISOString();
  var power = powerOf(screen, card), flood = floodOf(water), fiber = screen && screen.fiber || null;
  var where = { state: str(card.state, 2).toUpperCase(), county: str(parcel && parcel.county || card.county, 80), countyFips: str(card.countyFips, 5), city: str(card.city, 80) };
  var zoning = null; try { zoning = zoningOf(inp.zoningData || null, where, now); } catch (e) { zoning = null; }
  var ev = evidenceOf(inp, power, flood), ckB = checklist('bess', ev, zoning && zoning.bess), ckC = checklist('compute', ev, zoning && zoning.compute);
  var bess = decideBess(power, flood, zoning, card), compute = decideCompute(power, fiber, flood, zoning);
  bess.words = WORDS[bess.decision]; compute.words = WORDS[compute.decision];
  bess.checklist = ckB; compute.checklist = ckC;

  var sections = [];
  /* power and the grid */
  var u = screen && screen.utility, p = screen && screen.power, m = screen && screen.market;
  sections.push({ key: 'power', title: 'Power and the grid', rows: [
    row('Serving utility', u && u.name ? u.name : str(card.utility, 120), u && u.basis === 'territory' ? 'By service territory' : ''),
    row('Circuit', power.circuit), row('Substation on that circuit', power.substation),
    row('Free for a battery (storage)', power.storageKw != null ? kw(power.storageKw) : '', power.from || power.note),
    row('Free for new load', power.loadKw != null ? kw(power.loadKw) : '', power.basis || ''),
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
  sections.push({ key: 'fiber', title: 'Fiber', rows: fiber ? [
    row('Outlook', { likely: 'Likely', plausible: 'Plausible: a lateral, not a build', unlikely: 'Unlikely', uncertain: 'Uncertain' }[fiber.verdict] || ''),
    row('Carriers reporting fiber here', fiber.carriersRead ? (fiber.carriers.length ? fiber.carriers.join(', ') : 'None reported at this address') : '', fiber.carriersNote || ''),
    row('1 Gbps symmetric', fiber.symmetric1g === true ? 'Reported' : fiber.symmetric1g === false ? 'Not reported' : ''),
    row('Nearest mapped route', fiber.route ? (fiber.route.operator || 'Unnamed route') + (fiber.route.mi != null ? ' · ' + fiber.route.mi + ' mi' : '') : ''),
    row('Lateral to build', fiber.lateralMi != null ? (Math.round(fiber.lateralMi * 10) / 10) + ' mi' + (fiber.lateralTo ? ' to ' + fiber.lateralTo : '') : ''),
    row('Nearest carrier hotel', fiber.carrierHotel ? fiber.carrierHotel + (fiber.carrierHotelMi != null ? ' · ' + fiber.carrierHotelMi + ' mi' : '') : '')] : [row('Fiber', '', 'The fiber check did not answer for this site.')],
    note: 'Reported and mapped, not confirmed. Carriers are what they report to the FCC; routes are published maps. A carrier\'s written quote confirms fiber.' });
  /* water */
  var sy = water && water.system || {}, su = water && water.surface || {};
  sections.push({ key: 'water', title: 'Water and flood', rows: water ? [
    row('Water supplier', sy.status === 'read' ? sy.name + (sy.pwsid ? ' (' + sy.pwsid + ')' : '') : '', sy.status === 'read' ? '' : str(sy.note, 200)),
    row('FEMA flood zone', flood.read ? flood.zone + (flood.hazard ? ' · special flood hazard area' : '') : '', flood.note),
    row('Nearest waterway', su.status === 'read' ? str(su.name, 120) + (num(su.distanceM) != null ? ' · ' + (num(su.distanceM) < 400 ? Math.round(num(su.distanceM) * 3.28084) + ' ft' : (Math.round(num(su.distanceM) / 160.9344) / 10) + ' mi') : '') : '', su.status === 'read' ? '' : str(su.note, 200))]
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
  return { v: VERSION, title: 'Feasibility 1 study', at: now, site: { address: str(card.address, 300), city: where.city, state: where.state, zip: str(card.zip, 12), lat: num(card.lat), lon: num(card.lon), type: str(card.type, 60) },
    decisions: [bess, compute], sections: sections, notRead: notRead, floors: FLOOR,
    disclaimer: 'A first screen from public data and the utility\'s published maps. It decides whether a site earns a second study; it confirms nothing. Capacity is confirmed by the utility, fiber by a carrier, zoning by the planning department, and every legal item by its owner.' };
}

module.exports = { VERSION: VERSION, FLOOR: FLOOR, WORDS: WORDS, compose: compose, powerOf: powerOf, floodOf: floodOf, evidenceOf: evidenceOf, decideBess: decideBess, decideCompute: decideCompute };
