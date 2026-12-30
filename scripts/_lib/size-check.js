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
   A site is `clear`, or it is `stop` with the reason in words. The one thing
   that clears another size is a DECISION a person made and the site's record
   carries: { line, by, date, note }. This file never makes that decision,
   never changes a size, and never cuts one to a guess of the host's load.

   ComEd draws each line as an area 150 ft either side of it (BUFF_DIST). The
   distance is omega-lot-gap.js's, the one Site Finder prints: a straight line
   from the lot to the wire, never a construction route.

   PURE: the readings are handed in (scripts/site-size-check.js asks ComEd). */
'use strict';
var GAP = require('../../omega-lot-gap');
var NEAR_M = 150, TOL_KW = 1, CABINET_KW = 62.5;

function num(v) { if (v == null || v === '') return null; var x = Number(String(v).replace(/,/g, '')); return isFinite(x) ? x : null; }
function kw(v) { return (Math.round(v * 100) / 100).toLocaleString('en-US') + ' kW'; }
function str(v) { return v == null ? '' : String(v).trim(); }

/* ComEd's features → one row a line, the lines on the lot first, biggest first */
function lines(lot, features) {
  var by = {};
  (features || []).forEach(function (f) {
    var a = f && f.attributes || {}, rings = f && f.geometry && f.geometry.rings, id = str(a.Feeder || a.FDR), load = num(a.EV_HC_kW), ft;
    if (!id || !rings || !rings.length) return;
    ft = GAP.wireFt(lot, rings);
    var row = { line: id, alias: str(a.Feeder_N || a.FDR_N), substation: str(a.SS), load: load, generation: num(a.PV_HC_kW), queue: num(a.Feeder_Q != null ? a.Feeder_Q : a.FDR_Q), onLot: ft === 0, ft: ft };
    if (!by[id] || row.ft < by[id].ft) by[id] = row;
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (b.onLot - a.onLot) || ((b.load || 0) - (a.load || 0)); });
}
function name(l) { return l.line + (l.alias ? ' (' + l.alias + ')' : ''); }
function same(l, id) { id = str(id).toUpperCase(); return !!id && (l.line.toUpperCase() === id || l.alias.toUpperCase() === id); }

/* site: { id, address, kw, kwh, hours, notSized, decision: { line, by, date, note } }
   read: { ok, lot, features, error, truncated } → { status, stops[], notes[], lines[], sizedOn } */
function judge(site, read) {
  var out = { id: str(site.id), address: str(site.address), kw: num(site.kw), kwh: num(site.kwh), status: 'stop', stops: [], options: [], notes: [], lines: [], sizedOn: null };
  function stop(code, words) { out.stops.push({ code: code, words: words }); }
  var d = site.decision && str(site.decision.line) ? site.decision : null, hours = num(site.hours) || 4;
  if (!read || !read.ok) { stop('not-read', (read && read.error) || 'ComEd was not read for this site.'); return out; }
  if (read.truncated) stop('part-read', 'ComEd cut its answer short, so a line may be missing.');
  out.lines = lines(read.lot, read.features);
  var on = out.lines.filter(function (l) { return l.onLot && l.load != null; }), chosen = null;
  var best = on.slice().sort(function (a, b) { return (b.load - a.load) || ((b.generation || 0) - (a.generation || 0)); })[0] || null;
  var fit = site.fit && num(site.fit.cabinets) != null ? num(site.fit.cabinets) : null;
  if (d && str(d.line)) {
    chosen = out.lines.filter(function (l) { return same(l, d.line); })[0] || null;
    if (!chosen) stop('decided-line-missing', 'The decision names ' + str(d.line) + ', which ComEd does not publish on or within about 640 ft of this lot.');
    if (!str(d.by) || !str(d.date) || !str(d.note)) stop('decision-incomplete', 'A decision needs who made it, the date and the reason.');
  } else if (!best) stop('no-line', 'No ComEd line with a published figure covers this lot.');
  else chosen = best;
  /* what else is there: never a stop, always said first */
  out.options = out.lines.filter(function (l) { return l !== chosen && l.load != null && l.load >= (chosen ? chosen.load : 0) + CABINET_KW; }).sort(function (a, b) { return b.load - a.load; });
  if (chosen) {
    out.sizedOn = chosen;
    var most = fit != null && fit * CABINET_KW < chosen.load ? fit * CABINET_KW : chosen.load;
    if (fit != null && !str(site.fit.note)) stop('fit-incomplete', 'The number of cabinets that fit needs how it was measured.');
    if (fit != null) out.notes.push(fit.toLocaleString('en-US') + ' cabinets fit (' + kw(fit * CABINET_KW) + '): ' + str(site.fit.note) + '.');
    else if (out.kw > 0) { out.fitOpen = Math.ceil(out.kw / CABINET_KW - 1e-9); out.notes.push('NOT CHECKED: whether ' + out.fitOpen.toLocaleString('en-US') + ' cabinets fit on the lot.'); }
    if (site.notSized) out.notes.push('No size is stated: ' + str(site.notSized));
    else if (out.kw == null) stop('no-size', 'No size is stated. ' + name(chosen) + ' takes ' + kw(chosen.load) + '.');
    else if (out.kw > chosen.load + TOL_KW) stop('over', 'The stated ' + kw(out.kw) + ' is more than ' + name(chosen) + ' takes (' + kw(chosen.load) + ').');
    else if (out.kw > most + TOL_KW) stop('no-room', 'The stated ' + kw(out.kw) + ' needs ' + Math.ceil(out.kw / CABINET_KW - 1e-9) + ' cabinets and ' + fit + ' fit.');
    /* where room is the limit, a size within one cabinet of it is the limit */
    else if (out.kw < most - (most < chosen.load ? CABINET_KW : TOL_KW)) {
      if (d) out.notes.push('Sized under ' + name(chosen) + ' (' + kw(chosen.load) + '): ' + str(d.note));
      else stop('under', 'The stated ' + kw(out.kw) + ' is less than the line it is sized on takes: ' + name(chosen) + ', ' + kw(chosen.load) + (most < chosen.load ? ', and ' + kw(most) + ' fits' : '') + '. Change the size, record why it is smaller, or check it with the sites that share the line.');
    }
    if (!chosen.onLot) out.notes.push(name(chosen) + ' is not on the lot. It is about ' + chosen.ft + ' ft away and ComEd must approve it and extend it. Every document says so, and the extension is priced or said to be unpriced.');
    if (!(chosen.generation > 0)) out.notes.push(name(chosen) + ' allows no export. The battery discharges only into the building, so the host\'s own peak load decides how much of it earns. Get the bills first.');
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
  rows.forEach(function (r) { if (r.sizedOn && r.kw > 0) (by[r.sizedOn.line] = by[r.sizedOn.line] || []).push(r); });
  Object.keys(by).forEach(function (k) {
    var g = by[k], sum = g.reduce(function (s, r) { return s + r.kw; }, 0), l = g[0].sizedOn;
    if (g.length < 2) return;
    g.forEach(function (r) {
      var with_ = g.filter(function (o) { return o !== r; }).map(function (o) { return o.id || o.address; }).join(', ');
      /* a line split between sites and used in full is why each one is smaller than it */
      if (Math.abs(sum - l.load) <= TOL_KW) { r.stops = r.stops.filter(function (s) { return s.code !== 'under'; }); r.status = r.stops.length ? 'stop' : 'clear'; }
      if (sum > l.load + TOL_KW) { r.stops.push({ code: 'shared-over', words: name(l) + ' is shared with ' + with_ + '. Together they state ' + kw(sum) + ' and it takes ' + kw(l.load) + '.' }); r.status = 'stop'; }
      else r.notes.push(name(l) + ' is shared with ' + with_ + ' (' + kw(sum) + ' of ' + kw(l.load) + ').');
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
  return miss.length ? 'does not state ' + miss.join(' or ') : '';
}

/* the options, one sentence each, biggest first */
function optionWords(r) {
  return (r.options || []).slice(0, 3).map(function (l) {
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
function fromTracker(cells, decisions) {
  var key = function (v) { return String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]/g, ''); }, head = -1, sites = [], skipped = [];
  cells.forEach(function (r, i) { if (head < 0 && r.some(function (c) { return key(c) === 'siteid'; })) head = i; });
  if (head < 0) throw new Error('this is not the intake tracker: no Site ID heading');
  var H = cells[head].map(key), col = function (k) { var i; for (i = 0; i < H.length; i++) if (H[i].indexOf(k) === 0) return i; throw new Error('the tracker has no "' + k + '" column'); };
  var c = { id: col('siteid'), street: col('streetaddress'), city: col('city'), state: col('state'), zip: col('zip'), map: col('parcel'), status: col('qualificationstatus'), utility: col('utility'), mw: col('plannedbatterypower'), hours: col('duration'), mwh: col('plannedbatteryenergy') };
  cells.slice(head + 1).forEach(function (r) {
    var g = function (k) { return String(r[c[k]] == null ? '' : r[c[k]]).trim(); }, u = g('utility');
    if (!g('street')) return;
    if (/^no.?go$/i.test(g('status'))) { skipped.push({ id: g('id'), why: 'No-Go' }); return; }
    if (u && !/com\s*ed|commonwealth edison/i.test(u)) { skipped.push({ id: g('id'), why: u + ', not ComEd: its map is read by hand' }); return; }
    var mw = num(g('mw')), mwh = num(g('mwh')), k = function (v) { return v == null ? null : Math.round(v * 1e5) / 100; };
    /* the sheet prints 0.9375 as 0.94: where the energy says which, that is the size */
    var hrs = num(g('hours')) || 4, dec = (g('mw').split('.')[1] || '').length;
    if (mw != null && mwh != null && Math.abs(mw - mwh / hrs) <= 0.5 * Math.pow(10, -dec) + 1e-9) mw = mwh / hrs;
    var dn = (decisions || {})[g('id')] || null;
    sites.push({ id: g('id'), address: [g('street'), g('city'), (g('state') + ' ' + g('zip')).trim()].filter(Boolean).join(', '), pins: pinsIn(g('map')).length ? pinsIn(g('map')) : ((dn && dn.pins) || []), kw: k(mw), kwh: k(mwh), decision: dn && dn.line ? dn : null, fit: (dn && dn.fit) || null });
  });
  return { sites: sites, skipped: skipped };
}
function markdown(rows, at) {
  var stop = rows.filter(function (r) { return r.status === 'stop'; }), t = ['# ComEd size check', '', 'Read ' + at + ' at the county lot lines. ' + (rows.length - stop.length) + ' clear, ' + stop.length + ' stopped, ' + rows.filter(function (r) { return (r.options || []).length; }).length + ' with a bigger line to decide on.', '', 'A stopped site gets no study, drawing, underwriting or deck until its reason is closed.', ''];
  stop.concat(rows.filter(function (r) { return r.status === 'clear'; })).forEach(function (r) {
    t.push('## ' + (r.status === 'stop' ? 'STOP' : 'CLEAR') + ' · ' + [r.id, r.address].filter(Boolean).join(' · ') + (r.kw != null ? ' · ' + kw(r.kw) + (r.kwh != null ? ' / ' + r.kwh.toLocaleString('en-US') + ' kWh' : '') : ''), '');
    r.stops.forEach(function (s) { t.push('- **' + s.words + '**'); }); optionWords(r).forEach(function (s) { t.push('- **' + s + '**'); }); r.notes.forEach(function (s) { t.push('- ' + s); });
    if (r.lines.length) { t.push('', '| Line | In (kW) | Out (kW) | Queue (kW) | Where |', '|---|---|---|---|---|'); r.lines.slice(0, 12).forEach(function (l) { t.push('| ' + [name(l), l.load == null ? '–' : l.load.toLocaleString('en-US'), l.generation == null ? '–' : l.generation.toLocaleString('en-US'), l.queue == null ? '–' : l.queue.toLocaleString('en-US'), l.onLot ? 'on the lot' : 'about ' + l.ft + ' ft away'].join(' | ') + ' |'); }); }
    t.push('');
  });
  return t.join('\n');
}
module.exports = { NEAR_M: NEAR_M, lines: lines, judge: judge, shared: shared, judgeText: judgeText, pinsIn: pinsIn, fromTracker: fromTracker, optionWords: optionWords, markdown: markdown, num: num };
