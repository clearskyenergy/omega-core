/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   The grid verdict for ONE site against ONE unit (docs/GUIDED-SITE-FLOW.md,
   2026-10-16, Tommy: "that's how the Grid Atlas should work, and we should
   have the Grid Atlas built into the editor"). Site Map's Grid panel and
   Omega Prime send the nearest substation (from the Grid Atlas service) and
   the unit chosen in the BESS Guided Build to the national door
   (api/hosting-capacity.js), which reads the circuit at the parcel off the
   serving utility's own published map and judges it here, in-process;
   POST /api/grid-verdict is the same engine for a caller that already
   holds a circuit. This answers the substation's chip and the circuit's
   verdict — Fits / Fits only smaller / Needs a study — in words a rep can
   say to a client. Pure, ES5, no I/O. Eligibility logic, so it lives here
   and never in the page (CLAUDE.md, IP protection): the distances, voltage
   classes and the smallest unit worth offering do not leave this side.

   What it never does: invent a figure. A circuit with no published hosting
   is a study, never a fit; a substation with no voltage on record says so;
   the queue is SUBTRACTED, because the utility publishes hosting gross of
   the DER already waiting on the feeder.

   National sources (api/hosting-capacity.js, 2026-10-17) add four honest
   variations, all optional, none changing the ComEd sentence above:
     queuedKw null    the queue is not published with this figure: nothing
                      is subtracted and the sentence says so (never a 0);
     queueNetted      the utility's figure is already net of its queue: it
                      is shown, not subtracted twice;
     band             a published range is judged at its low end;
     basis 'gen'|'load' for a battery: judged, but the sentence says which
                      side was published and that it is not a storage figure.

   A BATTERY IS JUDGED ON THE LOAD SIDE (2026-12-29, Tommy, of ComEd's F575
   in Chicago Heights, 790 kW of net load capacity beside no net generation
   capacity, read here as "about 0 kW of room"; asked whether Omega Prime,
   Grid Check and the portfolio screen should judge a battery on net load as
   the Site Finder does: "Yes, use net load"). A two-sided utility's battery
   figure is the SMALLER of its load and generation sides, so a circuit a
   battery could charge from read as having no room when only its export
   side was short. Where the door says the utility's battery is sized on the
   load side (the circuit's `sized: 'load'`, from the ONE list,
   listing-circuit.js LOAD_SIZED) and hands that side over whole (`load`),
   the room judged IS the load side as the utility publishes it:

     - a range is judged at its low end, as everywhere;
     - a queue comes off the side it is waiting on. The queue published with
       a hosting figure is GENERATION waiting to connect, so it is never
       taken off the load side; a queue of LOAD comes off it where that
       utility's rule subtracts one, and is shown beside it where the rule
       shows one beside;
     - Fits / Fits only smaller / Needs a study are decided on that room,
       with the same thresholds;
     - what the GENERATION side has is said after it, never as the stop: as
       published, less its queue by that utility's rule, held to a
       restriction on new DER where one binds (`gen`). A unit that fits the
       load side and not the generation side still Fits, and the verdict
       carries `caution` so a page shows it as a condition (amber): a
       battery that does not export, or limits its export, fits; sending
       power back to the grid is the utility's study. A generation side not
       published at this circuit, or whose map did not answer, says so.

   The both-ways figure this replaces as the judgement stays on the answer,
   judged by the rule above it (`both`: published, queue, net), for whoever
   keeps it (the Site Finder's readings) and for the page to show.

   BOTH SIDES SAID, for a caller that hands over a two-sided battery figure
   WITHOUT `sized` (POST /api/grid-verdict with a circuit of its own): the
   room is that figure, and where it does not carry the unit and a load side
   larger than it is on the circuit (loadKw, genKw), the sentence says what
   the load side carries. That path changes no state and no figure. The door
   no longer takes it: every utility it reads two sides from is load-sized.

   None of the three states is a no-go. */
'use strict';

/* v2 (2026-12-29): a battery is judged on the load side where the door says so. A record judged under v1 was
   judged on the smaller of the two sides less the queue. */
var VERSION = 'grid-verdict-v2';
var KM_PER_MILE = 1.609344;

/* A run of a mile or less is a short tap; past five miles the line is a
   cost of its own. Measured straight-line, so these are screening bands. */
var RUN = [
  { maxKm: 1.6, key: 'short', word: 'Short run' },
  { maxKm: 8, key: 'moderate', word: 'Moderate run' },
  { maxKm: Infinity, key: 'long', word: 'Long run' }
];
/* The lowest substation class that usually takes a project this size.
   A distribution-connected unit up to 5 MW rides a feeder out of any
   distribution substation, so any recorded voltage serves it. */
var VOLTAGE = [
  { maxMw: 5, minKv: 0 },
  { maxMw: 20, minKv: 34.5 },
  { maxMw: 100, minKv: 69 },
  { maxMw: Infinity, minKv: 138 }
];
/* Below this a smaller unit is not a product worth offering on this
   circuit; it is a study. */
var SMALLEST_OFFER_KW = 250;
/* A fit that leaves less than this share of the room is said to be thin. */
var THIN_SHARE = 0.10;

function num(v) { if (v === null || v === undefined || v === '') return null; var n = +v; return isFinite(n) ? n : null; }
function round(n) { return n == null ? null : Math.round(n); }
function kwWords(kw) {
  if (kw == null) return '';
  return kw >= 1000 ? (Math.round(kw / 100) / 10).toLocaleString('en-US') + ' MW' : Math.round(kw).toLocaleString('en-US') + ' kW';
}
function kwFull(kw) { return Math.round(kw).toLocaleString('en-US') + ' kW'; }

function unitOf(u) {
  u = u || {};
  var kw = num(u.kw), kwh = num(u.kwh);
  return { kw: kw != null && kw > 0 ? kw : null, kwh: kwh != null && kwh > 0 ? kwh : null,
           name: String(u.name || '').slice(0, 120) };
}

function substation(s, unit) {
  if (!s || typeof s !== 'object') return null;
  var km = num(s.km);
  if (km == null && num(s.miles) != null) km = num(s.miles) * KM_PER_MILE;
  var kv = num(s.kv);
  if (kv != null && kv <= 0) kv = null;
  var out = { name: String(s.name || 'Substation').slice(0, 120), kv: kv,
              km: km == null ? null : Math.round(km * 100) / 100,
              miles: km == null ? null : Math.round(km / KM_PER_MILE * 100) / 100 };
  var run = null, i;
  if (km != null) for (i = 0; i < RUN.length; i++) if (km <= RUN[i].maxKm) { run = RUN[i]; break; }
  var mw = unit.kw != null ? unit.kw / 1000 : null, need = null;
  if (mw != null) for (i = 0; i < VOLTAGE.length; i++) if (mw <= VOLTAGE[i].maxMw) { need = VOLTAGE[i].minKv; break; }
  var volt = kv == null ? 'unknown' : (need == null ? 'unknown' : (kv >= need ? 'right' : 'low'));
  var size = mw != null ? ' for ' + kwWords(unit.kw) : '';
  var parts = [];
  if (run) parts.push(run.word);
  else parts.push('Distance not measured');
  if (volt === 'right') parts.push('right voltage' + size);
  else if (volt === 'low') parts.push(kv + ' kV is light' + size);
  else parts.push(kv == null ? 'voltage not on record' : 'voltage on record, unit not chosen');
  var state = !run || run.key === 'long' || volt === 'low' ? 'risk'
    : (run.key === 'moderate' || volt === 'unknown' ? 'ok' : 'good');
  out.run = run ? run.key : null;
  out.voltage = volt;
  out.state = state;
  out.chip = parts.join(' · ');
  out.why = run && run.key === 'long' ? 'Past five miles the line to the grid is a cost of its own.'
    : (volt === 'low' ? 'A project this size usually connects at ' + need + ' kV or more.'
    : (volt === 'unknown' ? 'Confirm the substation voltage with the utility.' : 'Near is not the same as available: check the circuit.'));
  return out;
}

/* A published range (JCP&L's "Less than 100 kW AC", LADWP's kVA bins) is
   judged at its LOW end; the high end is never read as room. */
function bandOf(b) {
  if (!b || typeof b !== 'object') return null;
  var lo = num(b.minKw), hi = num(b.maxKw);
  if (lo == null || lo < 0) return null;
  return { minKw: round(lo), maxKw: hi == null || hi < lo ? null : round(hi), text: String(b.text || '').slice(0, 40) };
}
function bandWords(b) {
  return b.maxKw == null ? kwFull(b.minKw) + ' or more' : Math.round(b.minKw).toLocaleString('en-US') + '–' + kwFull(b.maxKw);
}
var BASES = ['storage', 'gen', 'load'];
var MODES = ['storage', 'export', 'load'];

/* WHAT THE GENERATION SIDE HAS, beside a battery judged on the load side:
   as published (a range at its low end), less its queue by that utility's
   rule (subtract: taken off; context: a feeder's queue shown beside a
   section's figure; netted: already inside the figure), and no more than a
   restriction on new DER where one binds. null where no generation figure
   was read at this circuit. The Site Finder's rule for the same side
   (listing-circuit.js genSide). */
function genOf(g) {
  if (!g || typeof g !== 'object') return null;
  var band = bandOf(g.band), kw = num(g.kw);
  if (kw == null && band) kw = band.minKw;
  if (kw == null || kw < 0) return null;
  var q = num(g.queuedKw);
  if (q != null && q < 0) q = 0;
  var rule = q == null ? '' : (g.queue === 'context' || g.queue === 'netted' ? g.queue : 'subtract');
  var left = rule === 'subtract' ? Math.max(0, kw - q) : kw, cap = num(g.capKw), binds = false;
  if (cap != null && cap < 0) cap = null;
  if (cap != null && left > cap) { left = cap; binds = true; }
  return { kw: round(kw), leftKw: round(left), queuedKw: q == null ? null : round(q), queue: rule, capKw: cap == null ? null : round(cap), capBinds: binds, band: band };
}
/* THE LOAD SIDE AS A BATTERY IS JUDGED ON IT: as published (a range at its
   low end), less a queue of LOAD where the utility's rule subtracts one. A
   queue the utility already netted (netted) or shows beside a section's
   figure (context) is said and never subtracted; the DER queue is
   generation and never comes off this side. null where no load figure was
   read. roomKw is the room; the door picks between circuits the same
   distance away by it, and the portfolio screen keeps it. */
function loadOf(L) {
  if (!L || typeof L !== 'object') return null;
  var band = bandOf(L.band), kw = num(L.kw);
  if (kw == null && band) kw = band.minKw;
  if (kw == null || kw < 0) return null;
  var q = num(L.queuedKw);
  if (q != null && q < 0) q = 0;
  var rule = q == null ? '' : (L.queue === 'context' || L.queue === 'netted' ? L.queue : 'subtract');
  return { kw: kw, roomKw: rule === 'subtract' ? Math.max(0, kw - q) : kw, queuedKw: q, queue: rule, band: band };
}
function genHow(g) {
  var s = g.band ? 'published as a band of ' + bandWords(g.band) + ', judged at its low end' : kwFull(g.kw) + ' published';
  if (g.queue === 'subtract') s += g.queuedKw > 0 ? ', less ' + kwFull(g.queuedKw) + ' already queued' : ', none queued';
  else if (g.queue === 'netted') s += ', net of the queue as published' + (g.queuedKw > 0 ? ', ' + kwFull(g.queuedKw) + ' queued' : '');
  else if (g.queue === 'context') s += '; ' + kwFull(g.queuedKw) + ' is queued on the whole feeder, shown beside it';
  if (g.capBinds) s += ', held to ' + kwFull(g.capKw) + ' by the utility\'s restriction on new DER';
  return s;
}

function circuit(c, unit) {
  var base = { state: 'study', label: 'Needs a study' };
  if (!c || typeof c !== 'object') {
    base.say = 'No hosting map answered at this parcel, so the circuit has to be asked of the utility.';
    base.reason = 'no-circuit';
    return base;
  }
  /* A queue the utility does not publish is UNKNOWN, never zero: null (or
     absent) says so in the sentence and subtracts nothing. A queue the
     utility has already netted out of its figure (queueNetted) is shown and
     not subtracted twice. */
  var published = num(c.publishedKw), queued = num(c.queuedKw);
  var queueKnown = queued != null;
  if (queueKnown && queued < 0) queued = 0;
  var netted = queueKnown && c.queueNetted === true;
  var band = bandOf(c.band);
  var basis = BASES.indexOf(c.basis) >= 0 ? c.basis : null;
  var mode = MODES.indexOf(c.mode) >= 0 ? c.mode : null;
  if (published == null && band) published = band.minKw;
  var storageAsk = !mode || mode === 'storage';
  /* A BATTERY JUDGED ON THE LOAD SIDE (the header's rule). The figure, its
     range and its queue become the load side's own; the both-ways figure
     handed in is judged by the rule it always was and kept beside it. A
     load side that is not a figure leaves everything as it was handed in. */
  var L = storageAsk && c.sized === 'load' ? loadOf(c.load) : null;
  var onLoad = !!L, both = null, beside = null;
  if (L) {
    if (published != null) both = { publishedKw: round(published), queuedKw: queueKnown ? round(queued) : null, queueNetted: netted,
      netKw: round(netted || !queueKnown ? published : Math.max(0, published - queued)), band: band, basis: basis };
    published = L.kw; band = L.band;
    /* a queue of load its utility shows beside the figure is said, never subtracted */
    beside = L.queue === 'context' ? L.queuedKw : null;
    queueKnown = L.queue === 'subtract' || L.queue === 'netted'; queued = queueKnown ? L.queuedKw : null;
    netted = L.queue === 'netted';
  }
  var out = { utility: String(c.utility || '').slice(0, 60), id: String(c.id || c.feeder || '').slice(0, 40),
              substation: String(c.substation || c.sub || '').slice(0, 80),
              publishedKw: round(published), queuedKw: queueKnown ? round(queued) : null,
              addressResolved: c.addressResolved === true, grain: String(c.grain || '').slice(0, 80),
              queueNetted: netted, basis: basis, band: band, source: String(c.source || '').slice(0, 80) };
  var gen = onLoad ? genOf(c.gen) : null;
  if (onLoad) {
    out.sized = 'load'; out.gen = gen; out.both = both;
    if (beside != null) out.loadQueueBesideKw = round(beside);
  }
  if (published == null) {
    out.state = 'study'; out.label = 'Needs a study'; out.reason = 'no-published-figure';
    out.netKw = null; out.headroomKw = null;
    out.say = 'The utility publishes no hosting figure for this circuit; it needs a study.';
    return out;
  }
  var net = netted || !queueKnown ? published : Math.max(0, published - queued);
  out.netKw = round(net);
  out.headroomKw = unit.kw != null ? round(net - unit.kw) : null;
  var circ = out.id ? 'Circuit ' + out.id : 'The circuit';
  /* the room first, the headline after: a rep never reads the oversold number first */
  var pub = band ? 'published as a band of ' + bandWords(band) + ', judged at its low end' : kwFull(published) + ' published';
  var room;
  if (onLoad) {
    /* the load side: its own queue, where it has one, by its own rule; the DER queue is the generation side's */
    room = circ + ' has about ' + kwFull(net) + ' of room on the load side, which a battery is sized on: ' + pub +
      (netted ? ', net of the load already queued as published' + (queued > 0 ? ' (' + kwFull(queued) + ' queued)' : '')
        : (queueKnown ? ', less ' + kwFull(queued) + ' of load already queued' : '')) + '.' +
      (beside != null ? ' ' + kwFull(beside) + ' of load is queued on the whole feeder, shown beside the figure and not subtracted.' : '');
  } else {
    room = netted ? circ + ' has about ' + kwFull(net) + ' of room: ' + pub + ', net of the queue as published' + (queued > 0 ? ' (' + kwFull(queued) + ' queued)' : '') + '.'
      : (!queueKnown ? circ + ' has about ' + kwFull(net) + ' of room: ' + pub + '; no queue is published with this figure, so nothing was subtracted.'
      : circ + ' has about ' + kwFull(net) + ' of room: ' + pub + ', less ' + kwFull(queued) + ' already queued.');
  }
  /* sideUnanswered: the other side IS published but its layer did not answer
     this time (api/hosting-capacity.js partial reading) — said so, never
     "not published" */
  var missed = c.sideUnanswered === true;
  /* A one-direction figure for a battery is judged, but never read as a
     storage figure: it says which side the utility published. A battery
     judged on the load side says what the generation side has instead. */
  var direction = onLoad ? '' : (basis === 'gen' && storageAsk ? (missed ? ' Only the generation (export) side answered for this circuit; the charging side did not this time, so this is not a storage figure yet.'
      : ' Published for generation (export) only; the charging side is not published for this circuit, so this is not a storage figure.')
    : (basis === 'load' && storageAsk ? (missed ? ' Only the load (charging) side answered for this circuit; the export side did not this time, so this is not a storage figure yet.'
      : ' Published for load (charging) only; the export side is not published for this circuit, so this is not a storage figure.') : ''));
  if (direction) out.direction = basis === 'gen' ? 'gen-only' : 'load-only';
  /* both sides, where the load side is the larger and the room judged is short (the header's rule) */
  var loadSide = num(c.loadKw), genSide = num(c.genKw);
  var sides = !onLoad && storageAsk && basis === 'storage' && loadSide != null && genSide != null && loadSide > net
    ? ' ' + (out.utility || 'The utility') + ' publishes ' + kwFull(loadSide) + ' of load capacity and ' + kwFull(genSide) + ' of generation capacity on this circuit: a battery that does not export, or limits its export, could charge at up to ' + kwFull(loadSide) + '; export needs the utility\'s study.' : '';
  function twoSided() { out.loadKw = round(loadSide); out.genKw = round(genSide); out.nonExportKw = round(loadSide); return sides; }
  /* THE GENERATION SIDE, after the judgement and never as it: what sending
     power back has. `fitsUnit`: the unit fits the load side, so the words
     say what THAT unit could export. out.export: none | limited | full |
     open (room, and no fitting unit to hold it against) | unknown. */
  function exportSay(fitsUnit) {
    if (!onLoad) return '';
    if (!gen) {
      out['export'] = 'unknown'; out.exportKw = null;
      /* published, and its map did not answer this time: the pages say so beside the rows, never "no figure" */
      if (missed) out.genUnanswered = true;
      return missed ? ' The generation side did not answer this time, so what the circuit can take back is not known yet; ask again.'
        : ' No generation figure is published for this circuit, so sending power back to the grid needs the utility\'s study.';
    }
    out.exportKw = gen.leftKw;
    var how = genHow(gen);
    /* A RESTRICTION ON NEW DER THAT BINDS is the utility's own limit on the circuit, not only a figure with no
       room: whether it also holds a battery that never exports is the utility's to say, so the words ask */
    var held = gen.capBinds ? ' The restriction is the utility\'s on new DER on this circuit: ask it whether it also holds a battery that does not export.' : '';
    if (gen.leftKw <= 0) {
      out['export'] = 'none';
      return ' The generation side has no room (' + how + '): a battery here does not export, or limits its export, and sending power back to the grid needs the utility\'s study.' + held;
    }
    var has = ' The generation side has about ' + kwFull(gen.leftKw) + ' of room (' + how + ')';
    out['export'] = unit.kw == null ? 'open' : (gen.leftKw >= unit.kw ? 'full' : 'limited');
    if (!fitsUnit) return has + '.' + held;
    return out['export'] === 'full' ? has + ', so the unit could also export at its full size.'
      : has + ': the unit could export up to that, and more needs the utility\'s study.' + held;
  }
  if (unit.kw == null) {
    out.state = net >= SMALLEST_OFFER_KW ? 'unsized' : 'study';
    out.label = out.state === 'study' ? 'Needs a study' : 'Choose a unit';
    out.say = room + (out.state === 'study' ? ' That is too little to offer a unit without a study.' + (sides ? twoSided() : '') : ' Choose a unit in the BESS Guided Build to judge it.') + exportSay(false) + direction;
    out.reason = out.state === 'study' ? 'too-little-room' : 'no-unit';
    return out;
  }
  if (net >= unit.kw) {
    out.state = 'fits'; out.label = 'Fits';
    out.thin = (net - unit.kw) < net * THIN_SHARE;
    out.say = room + ' The ' + kwWords(unit.kw) + ' unit fits with ' + kwFull(net - unit.kw) + ' to spare' + (out.thin ? ', a thin margin' : '') + '.' + exportSay(true);
  } else if (net >= SMALLEST_OFFER_KW) {
    out.state = 'smaller'; out.label = 'Fits only smaller';
    out.maxKw = Math.floor(net / 10) * 10;
    out.say = room + ' The ' + kwWords(unit.kw) + ' unit does not fit; a unit up to about ' + kwFull(out.maxKw) + ' would.' + (sides ? twoSided() : '') + exportSay(false);
  } else {
    out.state = 'study'; out.label = 'Needs a study'; out.reason = 'too-little-room';
    out.say = room + ' That is too little for the ' + kwWords(unit.kw) + ' unit; it needs a study or a service upgrade.' + (sides ? twoSided() : '') + exportSay(false);
  }
  out.say += direction;
  if (!out.addressResolved) out.say += ' This is the best circuit in the surrounding block, not confirmed for this parcel.';
  return out;
}

function judge(input) {
  input = input || {};
  var unit = unitOf(input.unit);
  var sub = substation(input.substation, unit);
  var circ = circuit(input.circuit, unit);
  var v = { key: circ.state, label: circ.label, say: circ.say };
  if (sub && circ.state === 'fits' && sub.state === 'risk') v.say += ' The substation is a caution: ' + sub.why;
  /* a unit that fits the load side while the generation side does not carry it (or is not known) fits WITH A
     CONDITION: the page shows it as one, never as a clean fit and never as a stop */
  if (circ.sized === 'load' && circ.state === 'fits' && circ['export'] !== 'full') v.caution = true;
  return { version: VERSION, unit: unit, substation: sub, circuit: circ, verdict: v };
}

/* loadSide / genSide: the two sides as a battery is judged on them, for the door's choice between circuits and
   for a reader that keeps the room beside its own record (the portfolio screen) */
module.exports = { judge: judge, VERSION: VERSION, loadSide: loadOf, genSide: genOf, _t: { substation: substation, circuit: circuit } };
