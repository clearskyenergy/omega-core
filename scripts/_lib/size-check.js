/* scripts/_lib/size-check.js — is the battery size on a site the size ComEd's map supports? One rule.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-30, of one site: the sheet, the study, the 10% drawing and
   the underwriting all carried its own small line, and a line five times
   bigger ran a short way off the lot: "make sure these mistakes never happen again,
   i cant be looking over my shoulder every time". The small size was the right
   reading of the line ON the lot; nobody was told about the bigger one beside
   it, and nothing stopped four documents being built before anybody decided.

   So before any document is built or sent, a site's size is judged here:
     * THE SIZING RULE (Thomas, 2026-12-30: "raise them to max what bess we
       can put"; it replaces the one of the day before, which took the line
       that exports most and so left the far bigger one unused): the size
       is the LARGEST net load capacity of any line whose published area
       covers any part of the LOT (the county's outline, never a pin), cut
       only by how many cabinets physically fit. Export is said beside it and
       never picks a smaller line. Energy is that size x 4 hours.
     * how many fit is MEASURED on the lot and recorded with its reason
       ({ cabinets, note }); until it is, the check says so, and a finished
       package does not pass without it.
     * and every line near the lot (or on it) that takes at least one more
       cabinet (62.5 kW) is an OPTION, said FIRST with how far it is: that is
       the thing nobody was told.
     * FRONT OF THE METER (Thomas, 2026-12-30: "we should be finding the best
       feeder to connect to for the FOM and on that parcel"): the battery sells
       to the grid, so it must charge AND export. The size is the most any one
       line on the lot carries BOTH ways: the lower of its net load and its net
       generation less what is queued ahead. The line that takes the most is
       not the best line when it lets nothing out; with no export on the lot
       there is no front-of-meter size, and the check stops.
       A person may size one on NET LOAD CAPACITY (power in) all the same: the
       decision says so ({ basis: 'net-load', ... }), and every such size is
       marked as net load capacity that needs ComEd's export approval.
   A site is `clear`, or it is `stop` with the reason in words. The one thing
   that clears another size is a DECISION a person made and the site's record
   carries: { line, by, date, note }. A decision on a line sizes the site to
   that line; a smaller size stands only when the decision names it too (kw).
   (A site at its old small size once read clear, because the decision to bring
   the bigger line in excused it.) This file never makes that decision,
   never changes a size, and never cuts one to a guess of the host's load.

   EVERY OTHER UTILITY (Thomas, 2027-01-01, over a tracker with the sites
   outside ComEd left blank: "this should never happen, if data is missing
   that cole doesnt have access to it should automatically flag that and send a
   request urgent to reese at the utility desk"). Their maps are not read here:
   the Utilities desk's sheet or a person reading the utility's own public page
   records a READING, and the same rule judges it. A reading is
     { utility, line, load, generation, queue, ft, source, date }
   with load and generation in kW; load may be a published range "0-900",
   which is sized on its LOW end. A size on one is PROPOSED until a person
   confirms it. No reading, no load figure, or nothing published is a GAP
   (gaps(), below): named, with what to ask, and sent the same run. It is never
   a blank nobody was told about, and never a figure made up.

   ComEd draws each line as an area 150 ft either side of it (BUFF_DIST). The
   distance is omega-lot-gap.js's, the one Site Finder prints: a straight line
   from the lot to the wire, never a construction route.

   PURE: the readings are handed in (scripts/site-size-check.js asks ComEd). */
'use strict';
var GAP = require('../../omega-lot-gap');
var NEAR_M = 150, TOL_KW = 1, CABINET_KW = 62.5, REACH_FT = 1500;

function num(v) { if (v == null || v === '') return null; var x = Number(String(v).replace(/,/g, '')); return isFinite(x) ? x : null; }
function kw(v) { return (Math.round(v * 100) / 100).toLocaleString('en-US') + ' kW'; }
function str(v) { return v == null ? '' : String(v).trim(); }

/* where a line can be asked about by name: the corner of its published ground nearest the lot */
function askAt(lot, rings) {
  var c = lot[0].reduce(function (s, p) { return [s[0] + p[0] / lot[0].length, s[1] + p[1] / lot[0].length]; }, [0, 0]), k = Math.cos(c[1] * Math.PI / 180), best = null;
  rings.forEach(function (r) { r.forEach(function (p) { var d = Math.pow((p[0] - c[0]) * k, 2) + Math.pow(p[1] - c[1], 2); if (!best || d < best.d) best = { d: d, p: p }; }); });
  return best ? { lat: best.p[1], lng: best.p[0] } : null;
}
/* ComEd's features → one row a line, the lines on the lot first, biggest first */
function lines(lot, features) {
  var by = {};
  (features || []).forEach(function (f) {
    var a = f && f.attributes || {}, rings = f && f.geometry && f.geometry.rings, id = str(a.Feeder || a.FDR), load = num(a.EV_HC_kW), ft;
    if (!id || !rings || !rings.length) return;
    ft = GAP.wireFt(lot, rings);
    var row = { line: id, alias: str(a.Feeder_N || a.FDR_N), substation: str(a.SS), load: load, generation: num(a.PV_HC_kW), queue: num(a.Feeder_Q != null ? a.Feeder_Q : a.FDR_Q), onLot: ft === 0, ft: ft, at: askAt(lot, rings) };
    if (!by[id] || row.ft < by[id].ft) by[id] = row;
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (b.onLot - a.onLot) || ((b.load || 0) - (a.load || 0)); });
}
/* a recorded reading of another utility's map → the same row ComEd's features make. A range is its low end. */
function fromReading(g) {
  if (!g) return { ok: false, code: 'no-reading', error: 'No reading of the utility\'s own figures is on file.' };
  var who = str(g.utility), low = function (v) { var m = /^\s*([\d,.]+)\s*(?:-|–|to)\s*([\d,.]+)\s*$/.exec(String(v == null ? '' : v)); return m ? { kw: num(m[1]), band: m[1] + '-' + m[2] } : { kw: num(v), band: '' }; };
  if (!who || !str(g.source) || !str(g.date)) return { ok: false, code: 'reading-incomplete', utility: who, error: 'The reading needs the utility, where it was read and the date.' };
  var l = low(g.load), o = low(g.generation), ft = num(g.ft) || 0;
  if (l.kw == null) return { ok: false, code: 'no-load', utility: who, error: who + ' publishes no net load capacity (power in) here' + (o.kw != null ? '; it publishes ' + kw(o.kw) + ' out, and a battery behind the meter is not sized on that' : '') + '.' };
  return { ok: true, utility: who, reading: g, lines: [{ line: str(g.line) || 'unnamed service point', alias: '', substation: str(g.substation), load: l.kw, band: l.band, generation: o.kw, queue: num(g.queue), onLot: ft <= 150, ft: ft, at: null }] };
}
function name(l) { return l.line + (l.alias ? ' (' + l.alias + ')' : ''); }
function same(l, id) { id = str(id).toUpperCase(); return !!id && (l.line.toUpperCase() === id || l.alias.toUpperCase() === id); }

function front(site) { return /front|\bf[to]m\b/i.test(str(site.meter)); }
/* what one line carries: in, or for a front-of-meter battery the lower of in and what is left of out */
function carries(l, ftm) { return !ftm ? l.load : l.load == null ? null : Math.max(0, Math.min(l.load, (l.generation || 0) - (l.queue || 0))); }

/* site: { id, address, meter, kw, kwh, hours, notSized, decision: { line, by, date, note } }
   read: { ok, lot, features, error, truncated } → { status, stops[], notes[], lines[], sizedOn } */
function judge(site, read) {
  var out = { id: str(site.id), address: str(site.address), kw: num(site.kw), kwh: num(site.kwh), meter: front(site) ? 'FTM' : 'BTM', status: 'stop', stops: [], options: [], notes: [], lines: [], sizedOn: null };
  function stop(code, words) { out.stops.push({ code: code, words: words }); }
  var onLoad = front(site) && !!(site.decision && /^net.?load$/i.test(str(site.decision.basis)));
  if (onLoad) out.basis = 'net-load';
  var ftm = out.meter === 'FTM' && !onLoad, can = function (l) { return carries(l, ftm); }, does = ftm ? ' carries both ways' : ' takes';
  var d = site.decision && str(site.decision.line) ? site.decision : null, hours = num(site.hours) || 4;
  if (read && read.utility) out.utility = read.utility;
  var who = out.utility || 'ComEd', other = !!out.utility;
  if (!read || !read.ok) { stop((read && read.code) || 'not-read', (read && read.error) || 'ComEd was not read for this site.'); return out; }
  if (read.truncated) stop('part-read', 'ComEd cut its answer short, so a line may be missing.');
  out.lines = read.lines || lines(read.lot, read.features);
  /* another utility's reading is the nearest line it publishes: it may stand off the lot, and is said to */
  var on = out.lines.filter(function (l) { return (l.onLot || (other && l.ft <= REACH_FT)) && l.load != null; }), chosen = null;
  var best = on.slice().sort(function (a, b) { return (can(b) - can(a)) || (b.load - a.load) || ((b.generation || 0) - (a.generation || 0)); })[0] || null;
  var fit = site.fit && num(site.fit.cabinets) != null ? num(site.fit.cabinets) : null;
  if (d && str(d.line)) {
    chosen = out.lines.filter(function (l) { return same(l, d.line); })[0] || null;
    if (!chosen) stop('decided-line-missing', 'The decision names ' + str(d.line) + ', which ' + who + ' does not publish on or within about 640 ft of this lot.');
    if (!str(d.by) || !str(d.date) || !str(d.note)) stop('decision-incomplete', 'A decision needs who made it, the date and the reason.');
  } else if (!best) stop('no-line', other ? 'The nearest line ' + who + ' publishes is about ' + out.lines[0].ft + ' ft from the lot, too far to size on.' : 'No ComEd line with a published figure covers this lot.');
  else chosen = best;
  /* what else is there: never a stop, always said first */
  out.options = out.lines.filter(function (l) { return l !== chosen && l.load != null && can(l) >= (chosen ? can(chosen) : 0) + CABINET_KW; }).sort(function (a, b) { return can(b) - can(a); });
  if (chosen) {
    out.sizedOn = chosen;
    var cap = out.limit = can(chosen);
    if (other && !ftm && cap < CABINET_KW) { stop('no-capacity', who + ' publishes ' + kw(cap) + ' of net load capacity (power in)' + (chosen.band ? ', the low end of ' + chosen.band + ' kW,' : '') + ' at ' + name(chosen) + ': less than one cabinet. It is a published estimate to verify with ' + who + ', never a No-Go.'); return out; }
    if (ftm && cap < CABINET_KW) stop('no-export', 'No line on the lot lets a front-of-meter battery discharge: ' + name(chosen) + ' publishes ' + kw(chosen.generation || 0) + ' out' + (chosen.queue > 0 ? ' with ' + kw(chosen.queue) + ' queued ahead' : '') + '. ' + who + ' must approve export before a front-of-meter size is stated.');
    var most = fit != null && fit * CABINET_KW < cap ? fit * CABINET_KW : cap;
    if (fit != null && !str(site.fit.note)) stop('fit-incomplete', 'The number of cabinets that fit needs how it was measured.');
    if (fit != null) out.notes.push(fit.toLocaleString('en-US') + ' cabinets fit (' + kw(fit * CABINET_KW) + '): ' + str(site.fit.note) + '.');
    else if (out.kw > 0) { out.fitOpen = Math.ceil(out.kw / CABINET_KW - 1e-9); out.notes.push('NOT CHECKED: whether ' + out.fitOpen.toLocaleString('en-US') + ' cabinets fit on the lot.'); }
    if (site.notSized) out.notes.push('No size is stated: ' + str(site.notSized));
    else if (out.kw == null) { if (!(ftm && cap < CABINET_KW)) stop('no-size', 'No size is stated. ' + name(chosen) + does + ' ' + kw(cap) + '.'); }
    else if (out.kw > cap + TOL_KW) stop('over', 'The stated ' + kw(out.kw) + ' is more than ' + name(chosen) + does + ' (' + kw(cap) + ').');
    else if (out.kw > most + TOL_KW) stop('no-room', 'The stated ' + kw(out.kw) + ' needs ' + Math.ceil(out.kw / CABINET_KW - 1e-9) + ' cabinets and ' + fit + ' fit.');
    /* where room is the limit, a size within one cabinet of it is the limit */
    else if (out.kw < most - (most < cap ? CABINET_KW : TOL_KW)) {
      if (d && num(d.kw) != null && Math.abs(num(d.kw) - out.kw) <= TOL_KW) out.notes.push('Sized under ' + name(chosen) + ' (' + kw(cap) + '): ' + str(d.note));
      else stop('under', 'The stated ' + kw(out.kw) + ' is less than the line it is sized on' + does + ': ' + name(chosen) + ', ' + kw(cap) + (most < cap ? ', and ' + kw(most) + ' fits' : '') + '. Change the size, record the smaller size and why, or check it with the sites that share the line.');
    }
    if (other) { out.proposed = true; out.notes.unshift('PROPOSED: sized on ' + who + '\'s published figure for ' + name(chosen) + (chosen.band ? ', the low end of ' + chosen.band + ' kW' : '') + ' (' + str(read.reading.source) + ', read ' + str(read.reading.date) + '). An estimate, not an approval. A person confirms the size.'); }
    if (other && !chosen.onLot) out.notes.push(name(chosen) + ' is about ' + chosen.ft + ' ft from the lot. ' + who + ' must confirm it serves this site. Every document says so.');
    else if (!chosen.onLot) out.notes.push(name(chosen) + ' is not on the lot. It is about ' + chosen.ft + ' ft away and ComEd must approve it and extend it. Every document says so, and the extension is priced or said to be unpriced.');
    if (onLoad) out.notes.unshift('NET LOAD CAPACITY (power in): the size is what ' + name(chosen) + ' can take, not what it lets out. Net generation capacity (power out) is ' + kw(chosen.generation || 0) + (chosen.queue > 0 ? ' with ' + kw(chosen.queue) + ' queued ahead' : '') + ', so it NEEDS ' + who.toUpperCase() + ' EXPORT APPROVAL. Every document says both.');
    else if (ftm) out.notes.push('Front of the meter on ' + name(chosen) + ': ' + kw(chosen.load) + ' in, ' + kw(chosen.generation || 0) + ' out. Both are ' + who + '\'s published estimates, not an approval.');
    else if (other && chosen.generation == null) out.notes.push(who + ' publishes no net generation capacity (power out) for ' + name(chosen) + '.');
    else if (!(chosen.generation > 0)) out.notes.push(name(chosen) + ' allows no export. The battery discharges only into the building, so the host\'s own peak load decides how much of it earns. Get the bills first.');
    else if (out.kw != null && chosen.generation < out.kw) out.notes.push('Export on ' + name(chosen) + ' is ' + kw(chosen.generation) + ', less than the battery. The rest needs host load.');
    if (chosen.queue > 0) out.notes.push(kw(chosen.queue) + ' of generation is queued on ' + name(chosen) + '.');
  }
  if (out.kw != null && out.kwh != null && Math.abs(out.kwh - out.kw * hours) > Math.max(1, out.kw * 0.005)) stop('energy', 'The stated ' + out.kwh.toLocaleString('en-US') + ' kWh is not ' + kw(out.kw) + ' × ' + hours + ' h.');
  out.status = out.stops.length ? 'stop' : 'clear';
  return out;
}

/* Sites sized on one line share it: together they may not state more than it takes. */
function shared(rows) {
  var by = {};
  rows.forEach(function (r) { if (r.sizedOn && r.kw > 0) { var k = (r.utility || '') + '|' + r.sizedOn.line; if (r.sizedOn.line !== 'unnamed service point') (by[k] = by[k] || []).push(r); } });
  Object.keys(by).forEach(function (k) {
    var g = by[k], sum = g.reduce(function (s, r) { return s + r.kw; }, 0), l = g[0].sizedOn, cap = Math.min.apply(null, g.map(function (r) { return r.limit; }));
    if (g.length < 2) return;
    g.forEach(function (r) {
      var with_ = g.filter(function (o) { return o !== r; }).map(function (o) { return o.id || o.address; }).join(', ');
      /* a line split between sites and used in full is why each one is smaller than it */
      /* (split in whole cabinets, what is left of another utility's line is under one) */
      if (Math.abs(sum - cap) <= TOL_KW || (r.proposed && sum < cap && cap - sum < CABINET_KW)) { r.stops = r.stops.filter(function (s) { return s.code !== 'under'; }); r.status = r.stops.length ? 'stop' : 'clear'; }
      if (sum > cap + TOL_KW) { r.stops.push({ code: 'shared-over', words: name(l) + ' is shared with ' + with_ + '. Together they state ' + kw(sum) + ' and it carries ' + kw(cap) + '.' }); r.status = 'stop'; }
      else r.notes.push(name(l) + ' is shared with ' + with_ + ' (' + kw(sum) + ' of ' + kw(cap) + ').');
    });
  });
  return rows;
}

/* Does a document state the size that was checked? Both figures, in kW/kWh or MW/MWh. */
function states(text, k, unit) {
  var re = new RegExp('(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k|M)' + unit + '(?![a-z])', 'g'), m, v;
  while ((m = re.exec(text))) { v = Number(m[1].replace(/,/g, '')) * (m[2] === 'M' ? 1000 : 1); if (Math.abs(v - k) <= Math.max(TOL_KW, k * 0.0005)) return true; }
  return false;
}
function judgeText(row, file, text) {
  if (!str(text)) return 'could not be read';
  var miss = [];
  if (row.kw != null && !states(text, row.kw, 'W')) miss.push(kw(row.kw));
  if (row.kwh != null && !states(text, row.kwh, 'Wh')) miss.push(row.kwh.toLocaleString('en-US') + ' kWh');
  if (miss.length) return 'does not state ' + miss.join(' or ');
  /* a study built on another size may name the right one once, as an option: the size stated MOST is
     the size it was built on. The 250 kWh of one cabinet is not a site's size. */
  if (row.kwh != null) {
    var by = {}, re = /(\d[\d,]*(?:\.\d+)?)\s*(k|M)Wh(?![a-z])/g, m, v, right = 0, top = null;
    while ((m = re.exec(text))) {
      v = Number(m[1].replace(/,/g, '')) * (m[2] === 'M' ? 1000 : 1);
      if (Math.abs(v - row.kwh) <= Math.max(TOL_KW, row.kwh * 0.0005)) right++;
      else if (v !== CABINET_KW * 4) by[v] = (by[v] || 0) + 1;
    }
    Object.keys(by).forEach(function (k) { if (top == null || by[k] > by[top]) top = k; });
    if (top != null && by[top] > right) return 'states ' + Number(top).toLocaleString('en-US') + ' kWh more often than ' + row.kwh.toLocaleString('en-US') + ' kWh, so it was built on another size';
  }
  return '';
}

/* Site Finder's own export (its CSV, parsed) beside the checked rows. ComEd at the lot lines is the
   authority; a difference is said FIRST, never averaged and never a stop by itself: a bigger line on the
   lot already stops the site, and Site Finder has twice named a line that is not there. */
function siteFinder(rows, sites, cells) {
  var H = (cells[0] || []).map(function (h) { return str(h).toLowerCase(); }), at = function (r, k) { return str(r[H.indexOf(k)]); };
  if (H.indexOf('address') < 0 || H.indexOf('load_capacity_kw') < 0) throw new Error('this is not a Site Finder export: no address or load_capacity_kw heading');
  var skip = { n: 1, s: 1, e: 1, w: 1, north: 1, south: 1, east: 1, west: 1, st: 1, ave: 1, dr: 1, blvd: 1, hwy: 1, rd: 1, ln: 1, street: 1, avenue: 1, drive: 1, boulevard: 1, and: 1 };
  function street(a) { var w = str(a).toLowerCase().split(',')[0].match(/[a-z0-9]+/g) || []; return { nums: w.filter(function (x) { return /^\d+$/.test(x); }), name: w.filter(function (x) { return !/^\d+$/.test(x) && !skip[x]; }).join(' ') }; }
  var other = [];
  cells.slice(1).forEach(function (r) {
    var a = at(r, 'address'), s = street(a), load = num(at(r, 'load_capacity_kw')), pin = at(r, 'pin'), hit = -1;
    if (!a) return;
    sites.forEach(function (x, i) { var y = street(x.address); if (hit < 0 && ((pin && (x.pins || []).indexOf(pin) >= 0) || (y.name === s.name && y.nums.indexOf(s.nums[0]) >= 0))) hit = i; });
    if (hit < 0) { other.push(a + (load != null ? ' (' + kw(load) + ' on ' + at(r, 'circuit') + ')' : '')); return; }
    var row = rows[hit], c = row.sizedOn;
    if (!c || load == null || Math.abs(load - c.load) <= TOL_KW) return;
    var there = row.lines.filter(function (l) { return same(l, at(r, 'circuit')) || same(l, at(r, 'feeder_alias')); })[0];
    (row.differs = row.differs || []).push('SITE FINDER DIFFERS at ' + a + ': ' + kw(load) + ' on ' + at(r, 'circuit') + '. This check reads ' + name(c) + ', ' + kw(c.load) + '. '
      + (there ? 'ComEd publishes ' + name(there) + (there.onLot ? ' on this lot' : ' about ' + there.ft + ' ft away') + ' at ' + kw(there.load || 0) + '.' : 'ComEd publishes no such line on or near this lot.'));
  });
  return other;
}

/* the options, one sentence each, biggest first */
function optionWords(r) {
  return (r.options || []).slice(0, 3).map(function (l) {
    if (r.meter === 'FTM' && r.basis !== 'net-load') return 'BIGGER OPTION: ' + name(l) + ' carries ' + kw(carries(l, true)) + ' both ways' + (l.onLot ? ' and is on the lot.' : ', about ' + l.ft + ' ft from the lot. Using it needs ComEd to approve it and extend it.');
    return 'BIGGER OPTION: ' + name(l) + ' takes ' + kw(l.load) + (l.onLot ? ' and is on the lot, but allows ' + (l.generation > 0 ? 'only ' + kw(l.generation) + ' of' : 'no') + ' export.' : ', about ' + l.ft + ' ft from the lot. Using it needs ComEd to approve it and extend it.');
  });
}
/* the parcel numbers a tracker cell names, in Cook County's form. "-001-0000 through -011-0000" is every
   lot between; "-014-0000" after a full number shares its first three parts; a number the cell tells the
   reader to exclude, or a neighbour's "Key PIN" named after the lot's own, is not the lot. */
function pinsIn(text) {
  var out = [], stem = '', last = 0, re = /(\d\d-\d\d-\d{3})-(\d{3})-(\d{4})|(through|to|thru)?\s*(?:^|[\s,/])-(\d{3})-(\d{4})/gi, m, n, i, clause;
  text = String(text == null ? '' : text);
  while ((m = re.exec(text))) {
    clause = text.slice(0, m.index).split(/[;|]|\.\s/).pop();
    if (/exclud|do not (add|count)|not owned|unrelated/i.test(clause)) { stem = ''; continue; }
    if (m[1]) {
      if (out.length && /key pin\s*$/i.test(clause)) { stem = ''; continue; }
      stem = m[1]; last = Number(m[2]); out.push(m[0]);
    } else if (stem) {
      n = Number(m[5]);
      if (m[4]) for (i = last + 1; i < n && n - last < 200; i++) out.push(stem + '-' + ('00' + i).slice(-3) + '-' + m[6]);
      out.push(stem + '-' + m[5] + '-' + m[6]); last = n;
    }
  }
  return out.filter(function (p, k) { return out.indexOf(p) === k; });
}
/* the intake tracker's rows (parsed CSV cells) → { sites, skipped }. Sizes are the sheet's, MW and MWh. */
function fromTracker(cells, decisions, readings) {
  var key = function (v) { return String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]/g, ''); }, head = -1, sites = [], skipped = [];
  cells.forEach(function (r, i) { if (head < 0 && r.some(function (c) { return key(c) === 'siteid'; })) head = i; });
  if (head < 0) throw new Error('this is not the intake tracker: no Site ID heading');
  var H = cells[head].map(key), col = function (k) { var i; for (i = 0; i < H.length; i++) if (H[i].indexOf(k) === 0) return i; throw new Error('the tracker has no "' + k + '" column'); };
  var c = { id: col('siteid'), street: col('streetaddress'), city: col('city'), state: col('state'), zip: col('zip'), map: col('parcel'), status: col('qualificationstatus'), utility: col('utility'), meter: H.findIndex(function (h) { return h.indexOf('meterconfiguration') === 0; }), mw: col('plannedbatterypower'), hours: col('duration'), mwh: col('plannedbatteryenergy') };
  cells.slice(head + 1).forEach(function (r) {
    var g = function (k) { return String(r[c[k]] == null ? '' : r[c[k]]).trim(); }, u = g('utility');
    if (!g('street')) return;
    if (/^no.?go$/i.test(g('status'))) { skipped.push({ id: g('id'), why: 'No-Go' }); return; }
    var rd = (readings || {})[g('id')] || null, addr = [g('street'), g('city'), (g('state') + ' ' + g('zip')).trim()].filter(Boolean).join(', ');
    if (u && !/com\s*ed|commonwealth edison/i.test(u) && !rd) { skipped.push({ id: g('id'), address: addr, utility: u, gap: true, why: u + ', no reading on file: an urgent request to the Utilities desk' }); return; }
    var mw = num(g('mw')), mwh = num(g('mwh')), k = function (v) { return v == null ? null : Math.round(v * 1e5) / 100; };
    /* the sheet prints 0.9375 as 0.94: where the energy says which, that is the size */
    var hrs = num(g('hours')) || 4, dec = (g('mw').split('.')[1] || '').length;
    if (mw != null && mwh != null && Math.abs(mw - mwh / hrs) <= 0.5 * Math.pow(10, -dec) + 1e-9) mw = mwh / hrs;
    var dn = (decisions || {})[g('id')] || null;
    sites.push({ id: g('id'), address: addr, utility: u, reading: rd, pins: pinsIn(g('map')).length ? pinsIn(g('map')) : ((dn && dn.pins) || []), meter: g('meter'), kw: k(mw), kwh: k(mwh), decision: dn && dn.line ? dn : null, fit: (dn && dn.fit) || null });
  });
  return { sites: sites, skipped: skipped };
}
/* what the Utilities desk must chase, the same run: one row a site whose power in is not on file.
   skipped is fromTracker's: a row with no reading at all. */
function gaps(rows, skipped) {
  var CHASE = { 'no-reading': 1, 'reading-incomplete': 1, 'no-load': 1, 'no-capacity': 1, 'no-line': 1, 'not-read': 1 };
  return (skipped || []).filter(function (s) { return s.gap; }).map(function (s) { return { id: s.id, address: s.address, utility: s.utility, missing: 'No reading of the utility\'s own figures is on file.' }; })
    .concat((rows || []).filter(function (r) { return r.stops.some(function (s) { return CHASE[s.code]; }); }).map(function (r) {
      return { id: r.id, address: r.address, utility: r.utility || 'ComEd', missing: r.stops.filter(function (s) { return CHASE[s.code]; })[0].words };
    }));
}
function gapsMarkdown(list, at) {
  if (!list.length) return '';
  return ['# URGENT: utility data missing, ' + list.length + ' site' + (list.length === 1 ? '' : 's'), '', 'Raised ' + at + ' by the size check. Each needs the net load capacity (power in), the net generation capacity (power out) and the line that serves the meter. None can be sized until then.', '']
    .concat(list.map(function (g) { return '- **' + g.id + '** · ' + g.address + ' · ' + (g.utility || 'utility not known') + ': ' + g.missing; })).join('\n') + '\n';
}
function markdown(rows, at) {
  var stop = rows.filter(function (r) { return r.status === 'stop'; }), t = ['# Size check', '', 'ComEd read ' + at + ' at the county lot lines; any other utility from its recorded reading. ' + (rows.length - stop.length) + ' clear, ' + stop.length + ' stopped, ' + rows.filter(function (r) { return (r.options || []).length; }).length + ' with a bigger line to decide on.', '', 'A stopped site gets no study, drawing, underwriting or deck until its reason is closed.', ''];
  stop.concat(rows.filter(function (r) { return r.status === 'clear'; })).forEach(function (r) {
    t.push('## ' + (r.status === 'stop' ? 'STOP' : 'CLEAR') + ' · ' + [r.id, r.address].filter(Boolean).join(' · ') + (r.kw != null ? ' · ' + kw(r.kw) + (r.kwh != null ? ' / ' + r.kwh.toLocaleString('en-US') + ' kWh' : '') : '') + (r.proposed ? ' · PROPOSED' : '') + (r.meter === 'FTM' ? ' · front of meter' + (r.basis === 'net-load' ? ', NET LOAD CAPACITY, needs ComEd export approval' : '') : ''), '');
    r.stops.forEach(function (s) { t.push('- **' + s.words + '**'); }); (r.differs || []).concat(optionWords(r)).forEach(function (s) { t.push('- **' + s + '**'); }); r.notes.forEach(function (s) { t.push('- ' + s); });
    if (r.lines.length) { t.push('', '| Line | In (kW) | Out (kW) | Queue (kW) | Where |', '|---|---|---|---|---|'); r.lines.slice(0, 12).forEach(function (l) { t.push('| ' + [name(l), l.load == null ? '–' : l.load.toLocaleString('en-US'), l.generation == null ? '–' : l.generation.toLocaleString('en-US'), l.queue == null ? '–' : l.queue.toLocaleString('en-US'), l.onLot ? 'on the lot' : 'about ' + l.ft + ' ft away'].join(' | ') + ' |'); }); }
    t.push('');
  });
  return t.join('\n');
}
module.exports = { NEAR_M: NEAR_M, lines: lines, fromReading: fromReading, gaps: gaps, gapsMarkdown: gapsMarkdown, carries: carries, judge: judge, shared: shared, judgeText: judgeText, pinsIn: pinsIn, fromTracker: fromTracker, optionWords: optionWords, siteFinder: siteFinder, markdown: markdown, num: num };
