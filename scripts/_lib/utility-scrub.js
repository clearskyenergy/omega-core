/* scripts/_lib/utility-scrub.js — what is still missing before a battery can be sized, for a site outside ComEd. One rule.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2027-01-01: "for the new sites outside of comed we didnt size a lot
   of the systems, this is due to lack of information. make an agent that scrubs
   every day ... for data points to get those accurate details on those
   utilities so we can size a bess sysytem properly".

   ComEd's sites have scripts/site-size-check.js. Every other utility's were
   "read by hand", which in practice meant not read. This judges them by the SAME
   sizing rule (docs/SITE-INTAKE-WORKFLOW.md), and says which fact stops it:
     * the size is the largest net load capacity (power IN) a utility publishes
       AT THE LOT, never at a pin;
     * the lot is the one the sheet names by parcel number. An address lands in
       the street and the nearest lot may be the neighbour's: it is never used;
     * ComEd draws a line as the ground 150 ft either side of its wire, and a
       lot that ground touches is "on the line". Others draw the wire or a point
       on it, so the same 150 ft is the same rule here;
     * a grid CELL is not a line: it says the most some circuit in the square
       takes, not which one serves the lot. It is a ceiling to take to the
       utility, never a size. So is a range, whose low end is what is read;
     * who the utility IS has to be settled. Where another company's map covers
       the lot and the named one's does not reach it, a bill settles it;
     * generation (power OUT) is never used as a load figure;
     * not published is blank, never 0; not read today is never "not published";
     * sites on one line share it once.
   What comes out is at most PROPOSED: how many cabinets fit is measured by a
   person or the drawing, and the utility's own study approves a connection.

   PURE: the readings are handed in (scripts/utility-scrub.js asks for them). */
'use strict';
var GAP = require('../../omega-lot-gap'), LT = require('../../api/_lib/lot-capacity');
var BAND_FT = GAP.BAND_FT || 150, CABINET_KW = 62.5, HOURS = 4, JOIN_FT = 90, LOT_REACH_FT = 1500;

function str(v) { return v == null ? '' : String(v).trim(); }
function num(v) { if (v == null || str(v) === '') return null; var x = Number(str(v).replace(/,/g, '')); return isFinite(x) ? x : null; }
function n(v) { return (Math.round(v * 10) / 10).toLocaleString('en-US'); }
function key(v) { return str(v).toLowerCase().replace(/[^a-z0-9]/g, ''); }
function comed(u) { return /com\s*ed\b|commonwealth edison/i.test(str(u)); }

/* ── the sheet ─────────────────────────────────────────────────────────────
   Any intake sheet whose heading row carries "Site ID" and a street address: the
   headings are found by their words, wherever they stand, as jarvis_intake.py does. */
var HEADS = { id: ['siteid'], name: ['siteprojectname', 'sitename', 'projectname'], street: ['streetaddress', 'address'], city: ['city'], state: ['state'], zip: ['zip', 'postalcode'], lot: ['parcel'], status: ['qualificationstatus', 'status'],
  utility: ['utility'], substation: ['substation'], miles: ['feeder'], out: ['netgencapacity', 'netgenerationcapacity'], in: ['netloadcapacity'], meter: ['meterconfiguration'], mw: ['plannedbatterypower'], notes: ['generalnotes'] };
function fromSheet(cells, name) {
  var head = -1, out = [], c = {};
  (cells || []).forEach(function (r, i) { if (head < 0 && r.some(function (x) { return key(x) === 'siteid'; })) head = i; });
  if (head < 0) throw new Error('this is not an intake sheet: no Site ID heading');
  var H = cells[head].map(key);
  Object.keys(HEADS).forEach(function (k) { c[k] = -1; HEADS[k].forEach(function (w) { if (c[k] < 0) c[k] = H.findIndex(function (h) { return h.indexOf(w) === 0; }); }); });
  if (c.street < 0) throw new Error('this intake sheet has no street address heading');
  cells.slice(head + 1).forEach(function (r, i) {
    var s = { sheet: str(name), row: head + i + 2 };
    Object.keys(HEADS).forEach(function (k) { s[k] = c[k] < 0 ? '' : str(r[c[k]]); });
    if (!s.street || !s.id) return;
    s.address = [s.street, s.city, (s.state + ' ' + s.zip).trim()].filter(Boolean).join(', ');
    out.push(s);
  });
  return out;
}
/* which rows this desk works: outside ComEd, not a No-Go, and no size stated. Everything left out is named. */
function pick(sites, o) {
  var take = [], left = [], all = o && o.all;
  sites.forEach(function (s) {
    if (/^no.?go$/i.test(s.status)) left.push({ id: s.id, why: 'No-Go' });
    else if (comed(s.utility)) left.push({ id: s.id, why: 'ComEd: the size check reads it' });
    else if (num(s.mw) > 0 && !all) left.push({ id: s.id, why: 'already sized on the sheet' });
    else take.push(s);
  });
  return { sites: take, left: left };
}

/* ── the lot ───────────────────────────────────────────────────────────────
   The parcel numbers a cell names. A clause that says a number is retired, excluded or somebody else's is not the
   lot. New Jersey writes Block and Lot; its public layer writes town_block_lot. */
function lotNames(text) {
  var out = [], add = function (v) { v = key(v); if (v && out.indexOf(v) < 0) out.push(v); };
  str(text).split(/[;•|]|\.\s|,(?=\s*[A-Za-z])/).forEach(function (part) {
    /* the word rules out the numbers that stand after it, in its own clause */
    var clause = part.split(/\b(?:retired|exclud\w*|not owned|unrelated|separate|screen|related to|doc(?:ument)?\b|deed|recorded|sf\b.*)/i)[0], m, re = /[0-9A-Z][0-9A-Z.\-\/_()]*[0-9A-Z)]/gi;
    while ((m = re.exec(clause))) { var k = key(m[0]); if (/^\d{1,4}$|^b\d+l\d+$/.test(k) || k.length < 7 || (k.match(/\d/g) || []).length < 5) continue; add(m[0]); }
  });
  blockLots(text).forEach(function (b) { add('block' + b.block + 'lot' + b.lot); });
  return out;
}
/* BLOCK AND LOT, HOWEVER A PERSON TYPES IT (2027-01-02: "Block: 101, Lot: 18", "Blk 101 Lot 18", "B 101 L 18", "Lot 18,
   Block 101" and "Block/Lot 101/18" all read as no parcel number at all, and the site was then said to name none).
   → [{ block, lot }], every lot a block names; "lots 1-3" is three lots. */
function blockLots(text) {
  var out = [], had = {}, block = '', mode = '', waiting = [], lots = 0;
  /* a measurement beside the number is not another lot: "Lot 18, 1.2 ac", "Lot 18, 25,000 SF" */
  var t = str(text).replace(/\d[\d,]*(?:\.\d+)?\s*(?:\+\/-\s*)?(?:ac(?:res?)?|sf|sq\.?\s*f(?:ee)?t|sq|ft|feet|kwh?|mwh?|%)(?![a-z])/gi, ' ')
    .replace(/\b(?:block|blk)\s*(?:\/|&|and)\s*lot[\s:#]*(\d+(?:\.\d+)?)\s*[\/\\_-]\s*(\d+(?:\.\d+)?)/gi, ' block $1 lot $2 ');
  if (!/\b(?:block|blk)/i.test(t)) t = t.replace(/(^|[\s,;(])b\.?\s*(\d+(?:\.\d+)?)[\s,\/-]*l\.?\s*(\d+(?:\.\d+)?)(?![\w.])/gi, '$1 block $2 lot $3 ');
  var put = function (b, l) { var k = b + '|' + l; if (b && !had[k]) { had[k] = true; out.push({ block: b, lot: l }); } };
  var words = t.replace(/\(s\)/gi, 's').match(/\d+(?:\.\d+)?(?![\w.]*[a-z])|[a-z][a-z']*|\d\w*|[-\u2013&,;\u2022]/gi) || [], i, w, next, k;
  var isNo = function (x) { return /^\d+(?:\.\d+)?$/.test(x || ''); }, joins = function (x) { return x == null || /^(?:[-\u2013&,;\u2022]|and|to|through|in|of|lots?|lt|blocks?|blk|tax|qual\w*)$/i.test(x); };
  for (i = 0; i < words.length; i++) {
    w = words[i]; next = words[i + 1];
    if (/^(?:blocks?|blk)$/i.test(w)) { mode = 'block'; continue; }
    if (/^(?:lots?|lt)$/i.test(w)) { mode = 'lot'; lots = 0; continue; }
    if (/^(?:no|number|s|and|&|,|tax)$/i.test(w)) continue;
    if (/^[;\u2022]$/.test(w)) { mode = ''; continue; }
    if (isNo(w) && mode === 'block') { block = w; mode = ''; waiting.forEach(function (l) { put(block, l); }); waiting = []; continue; }
    /* the first number after "lot" is a lot; the ones after it are, unless a word follows ("Lot 18, 600 N Main St") */
    if (isNo(w) && mode === 'lot' && (!lots || joins(next))) {
      var upTo = /^(?:-|\u2013|to|through)$/i.test(next || '') && isNo(words[i + 2]) ? Number(words[i + 2]) : null, list = [w];
      if (upTo != null && upTo > Number(w) && upTo - Number(w) <= 40) { for (k = Number(w) + 1; k <= upTo; k++) list.push(String(k)); i += 2; }
      lots++; list.forEach(function (l) { if (block) put(block, l); else waiting.push(l); });
      continue;
    }
    mode = '';
  }
  return out;
}
function idMatches(id, want) {
  var k = key(id), nj = /^block([\d]+)lot(\d+)$/.exec(want);
  if (nj) { var p = str(id).split('_'); return p.length >= 3 && key(p[1]) === nj[1] && key(p[2]) === nj[2]; }
  return k === want || (want.length >= 8 && k.slice(-want.length) === want) || (k.length >= 8 && want.slice(-k.length) === k);
}
function ringsGap(a, b) { return GAP.gapFt(a, b); }
/* near: lotsAround's answer, point: {lat,lng}, at: the parcel engine's own answer at the point
   → { ok, ids[], rings, acresFrom, missing[], left[], why } */
function lotOf(text, near, point, at) {
  var want = lotNames(text), pin = [[[point.lng, point.lat], [point.lng, point.lat]]], found = [], used = {};
  if (!want.length) {
    if (at && at.ring && !at.nearest) return { ok: true, by: 'point', ids: [str(at.apn)], rings: [at.ring.map(function (p) { return [p[1], p[0]]; }).concat([[at.ring[0][1], at.ring[0][0]]])], missing: [], left: [] };
    return { ok: false, ids: [], rings: [], missing: [], left: [], why: at && at.nearest ? 'the address lands in the street and the sheet names no parcel number; the nearest lot (' + str(at.apn) + ') may be a neighbour\'s' : 'no public parcel outline at the address and no parcel number on the sheet' };
  }
  /* a county's layer and its state's draw the same lot twice: one source only, the one that knows most of the numbers */
  var hits = {};
  (near && near.lots || []).forEach(function (l) {
    var k = l.source + '|' + l.id;
    if (used[k] || !want.some(function (w) { return idMatches(l.id, w); })) return; used[k] = true;
    (hits[l.source] = hits[l.source] || []).push({ id: l.id, rings: l.rings, ft: ringsGap(l.rings, pin) });
  });
  Object.keys(hits).forEach(function (k) { if (hits[k].length > found.length) found = hits[k]; });
  var missing = want.filter(function (w) { return !found.some(function (f) { return idMatches(f.id, w); }); });
  /* the same lot written two ways on the sheet is not a second, missing lot */
  missing = missing.filter(function (w) { var nj = /^block(\d+)lot(\d+)$/.exec(w); return !(nj && found.some(function (f) { return f.id.split('_').length >= 3; })) || !want.some(function (x) { return x !== w && x.slice(-(nj[1] + nj[2]).length) === nj[1] + nj[2]; }); });
  if (!found.length) return { ok: false, ids: [], rings: [], missing: missing, left: [], why: near && near.failed && near.failed.length && !(near.lots || []).length ? 'the county parcel layer did not answer today' : 'none of the parcel numbers on the sheet is in the public parcel layer near this address' };
  /* the lots that make one property with the one nearest the address; a named lot across town is not the site */
  found.sort(function (a, b) { return a.ft - b.ft; });
  /* every New Jersey town numbers its own blocks, so Block 101 Lot 18 is a lot in each: the town is the one the nearest match is in */
  if (want.some(function (w) { return /^block\d+lot\d+$/.test(w); }) && /^\d{4}_/.test(str(found[0].id))) { var town = str(found[0].id).slice(0, 5); found = found.filter(function (f) { return !/^\d{4}_/.test(str(f.id)) || str(f.id).slice(0, 5) === town; }); }
  if (found[0].ft > LOT_REACH_FT) return { ok: false, ids: [], rings: [], missing: missing, left: found.map(function (f) { return f.id; }), why: 'the parcel the sheet names is about ' + n(Math.round(found[0].ft)) + ' ft from the address' };
  var group = [found[0]], rest = found.slice(1), grew = true;
  while (grew) { grew = false; rest = rest.filter(function (f) { if (group.some(function (g) { return ringsGap(g.rings, f.rings) <= JOIN_FT; })) { group.push(f); grew = true; return false; } return true; }); }
  return { ok: true, by: 'number', ids: group.map(function (f) { return f.id; }), rings: [].concat.apply([], group.map(function (f) { return f.rings; })), ringIds: [].concat.apply([], group.map(function (f) { return f.rings.map(function () { return f.id; }); })), missing: missing, left: rest.map(function (f) { return f.id; }) };
}

/* ── the utilities' maps, at the lot ─────────────────────────────────────── */
function kindOf(r) { return r.t === 'g' ? 'cell' : r.t === 'l' ? 'line' : 'point'; }
function pointOf(r) { var p = r.t === 'p' ? r.c : (r.c && r.c[0] && (r.t === 'g' ? r.c[0][0] : r.c[0][0])); return p ? [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5] : null; }
/* map: hosting-layer's { sources, rows } for the lot's own view → { byUtility: { key: { utility, answered, truncated, grain, at[], near[] } } } */
function atLot(map, lot, side) {
  var by = {}, want = side || 'load';
  (map && map.sources || []).forEach(function (s, i) {
    if (s.side && s.side !== want) return;
    var u = by[s.key] = by[s.key] || { key: s.key, utility: s.utility, answered: false, failed: false, truncated: false, grain: s.grain, at: [], near: [] };
    if (s.outcome !== 'ok') { u.failed = true; return; }
    u.answered = true; u.truncated = u.truncated || s.truncated === true;
    (map.rows || []).forEach(function (r) {
      if (r.u !== i) return;
      var kw = num(r.kw), shape = LT.shapeOf(r); if (kw == null || !shape.length) return;
      var ft = GAP.gapFt(lot, shape), row = { kw: kw, hi: num(r.hi), id: str(r.id), sub: str(r.sub), ft: Math.round(ft), kind: kindOf(r), p: pointOf(r), kv: num(r.kv) };
      if (row.kind === 'cell' ? ft === 0 : ft <= BAND_FT) u.at.push(row); else if (ft <= LT.NEAR_FT) u.near.push(row);
    });
  });
  Object.keys(by).forEach(function (k) { [by[k].at, by[k].near].forEach(function (l) { l.sort(function (a, b) { return b.kw - a.kw || a.ft - b.ft; }); }); });
  return by;
}

/* ── one site ──────────────────────────────────────────────────────────────
   read: { geo, lot (lotOf), map (atLot), host (the national door's body), substation {name, miles, kv}, clear {sqFt, acres, buildings}, access, at }
   → { id, status, utility, settled, inKw, outKw, queueKw, line, where, missing[], notes[], propose } */
var STATUS = { proposed: 'PROPOSED SIZE', ceiling: 'CEILING ONLY', none: 'NO ROOM PUBLISHED', genonly: 'POWER OUT ONLY', nomap: 'NO PUBLIC MAP', locked: 'MAP DID NOT ANSWER', lot: 'LOT NOT CONFIRMED', utility: 'UTILITY NOT CONFIRMED', far: 'NO LINE AT THE LOT', place: 'ADDRESS NOT LOCATED', unread: 'NOT READ TODAY' };
function judge(site, read) {
  var o = { place: read.geo && read.geo.precision === 'exact' ? read.geo.lat.toFixed(6) + ', ' + read.geo.lng.toFixed(6) : '', id: site.id, sheet: site.sheet, row: site.row, address: site.address, at: read.at, status: '', utility: '', utilityKey: '', settled: false, substation: read.substation && !/^(unknown|not available|tap)/i.test(str(read.substation.name)) ? str(read.substation.name) : '', miles: read.substation ? read.substation.miles : null, inKw: null, inHi: null, fromLot: false, outKw: null, outHi: null, queueKw: null, line: '', feet: null, lineKind: '', mapUrl: '', lot: (read.lot && read.lot.ids || []).join(', '), lotOk: !!(read.lot && read.lot.ok), clearSqFt: read.clear ? read.clear.sqFt : null, propose: null, rests: '', missing: [], notes: [], lineKey: '' };
  var need = function (what, who, how) { o.missing.push({ what: what, who: who, how: how }); }, h = read.host || {}, t = h.territory || {}, cands = t.candidates || [], c = h.circuits && h.circuits[h.best] || null;
  if (!read.geo || read.geo.precision !== 'exact') {
    o.status = 'place'; need('The property\'s location', 'this desk', 'The address did not resolve to the property itself. Find it on the county\'s own viewer and type its coordinates in the Location column of this sheet; the next run uses them.'); return o;
  }
  if (!read.host) { o.status = 'unread'; need('The utility\'s figures', 'this desk', 'The hosting-capacity lookup did not answer. It is asked again tomorrow.'); return o; }
  o.utility = h.utility && h.utility.display || ''; o.utilityKey = h.utility && h.utility.key || ''; o.settled = t.confident === true && !!o.utilityKey;
  o.mapUrl = h.verify && h.verify.viewerUrl || '';
  var who = o.utility || 'the serving utility', mine = read.map && read.map[o.utilityKey] || null;
  /* another company's map covers the lot and this one's has nothing within reach of it */
  var rivals = Object.keys(read.map || {}).map(function (k) { return read.map[k]; }).filter(function (u) { return u.key !== o.utilityKey && u.at.length; });
  if (o.settled && rivals.length && mine && mine.answered && !mine.at.length && !mine.near.length) {
    o.settled = false;
    o.notes.push(rivals.map(function (u) { return u.utility; }).join(' and ') + ' publishes figures over this lot (' + rivals.map(function (u) { return n(u.at[0].kw) + ' kW' + (u.at[0].kind === 'cell' ? ' in its map square' : ''); }).join(', ') + ') and ' + who + ' publishes nothing within ' + LT.NEAR_FT + ' ft of it, so the territory map alone does not settle whose wire this is.');
  }
  if (!o.settled) {
    var names = cands.filter(function (x) { return !x.weak; }).map(function (x) { return x.display; }); rivals.forEach(function (u) { if (names.indexOf(u.utility) < 0) names.push(u.utility); });
    need('Which utility serves the meter', 'the owner (one electric bill), or the utility', names.length ? 'It could be ' + names.join(' or ') + '.' : 'No public territory map names one utility here.');
  }
  if (site.utility && o.settled && !sameUtility(site.utility, h.utility, cands)) o.notes.push('The sheet says ' + site.utility + '; the published map says ' + o.utility + '. Not changed: a person settles it.');
  if (!o.lotOk) need('The lot', 'this desk, then the site team', cap(read.lot && read.lot.why || 'the lot was not found') + '.');
  if (read.lot && read.lot.ok && read.lot.missing.length) o.notes.push('Parcel number' + (read.lot.missing.length > 1 ? 's' : '') + ' on the sheet not found in the public layer: ' + read.lot.missing.slice(0, 6).join(', ') + (read.lot.missing.length > 6 ? ' and ' + (read.lot.missing.length - 6) + ' more' : '') + '. The reading covers the rest.');
  if (read.lot && read.lot.left && read.lot.left.length) o.notes.push('Named on the sheet but not touching the site, so left out: ' + read.lot.left.slice(0, 6).join(', ') + '.');
  /* power out, as published at the point */
  var gen = c && c.sides && c.sides.gen;
  if (gen && gen.kw != null) { o.outKw = gen.kw; o.outHi = gen.band && gen.band.maxKw > gen.kw ? gen.band.maxKw : null; o.queueKw = gen.queuedKw == null ? null : gen.queuedKw; }
  var top = mine && mine.at[0] || null, near = mine && mine.near[0] || null, load = c && c.sides && c.sides.load && c.sides.load.kw != null ? c.sides.load : null;
  if (h.coverage === 'unreachable' || (mine && mine.failed && !mine.answered && !load)) {
    o.status = 'locked'; need('Power IN and power OUT', who, (read.access || who + '\'s map did not answer today. That is not "no capacity".') + (o.mapUrl ? ' A person can open it: ' + o.mapUrl : ''));
  } else if (h.coverage === 'no-public-map' || !o.utilityKey) {
    o.status = 'nomap';
    var maps = cands.filter(function (x) { return !x.weak && x.registryKey !== o.utilityKey && x.hosting && x.hosting.status === 'verified'; }).map(function (x) { return x.display; });
    if (o.settled) need('Power IN and power OUT', who, who + ' publishes no hosting-capacity map for this address. Its pre-application report is the way to the figure.');
    else need('Power IN and power OUT', 'whichever utility the bill names', (o.utility || 'The likely utility') + ' publishes no map.' + (maps.length ? ' ' + maps.join(' and ') + ' does, so the bill decides whether there is a figure to read.' : ' The pre-application report is the way to the figure.'));
  } else if (!load && !top) {
    /* a utility with a load map that leaves this circuit blank is not one that publishes no load */
    if (o.outKw != null) { o.status = 'genonly'; need('Power IN (net load capacity)', who, (read.loadMap ? who + '\'s load map has no figure for ' + (c && c.id ? 'circuit ' + c.id : 'this place') + '; it shows power OUT only here' : who + ' publishes power OUT only') + ', and a battery is sized on power IN. Ask in the pre-application report.'); }
    else { o.status = 'far'; need('Power IN and power OUT', who, who + '\'s map has no figure at this address. Ask in the pre-application report.'); }
  } else {
    var on = o.lotOk ? top : null;
    if (on) { o.fromLot = true; o.lineAt = on.p; o.inKw = on.kw; o.inHi = on.hi != null && on.hi > on.kw ? on.hi : null; o.line = on.id || (on.kind === 'point' ? 'unnamed service point' : on.kind === 'cell' ? 'map square' : 'unnamed line'); o.feet = on.ft; o.lineKind = on.kind; if (on.sub && !o.substation) o.substation = on.sub; o.lineKey = o.utilityKey + ':' + (on.id || (on.p || []).join(',')); }
    else if (load) { o.inKw = load.kw; o.inHi = load.band && load.band.maxKw > load.kw ? load.band.maxKw : null; o.line = c.id || c.cell || c.name || ''; o.feet = c.distanceM == null ? null : Math.round(c.distanceM * 3.28084); o.lineKind = /cell/.test(h.source && h.source.grain || '') ? 'cell' : 'line'; if (o.lineKind === 'line') o.line = c.id || ''; o.lineKey = o.utilityKey + ':' + (c.id || c.cell || o.line); }
    if (on && near && near.kw >= on.kw + CABINET_KW) o.notes.unshift('BIGGER OPTION: ' + (near.id ? near.id + ', ' : '') + n(near.kw) + ' kW, about ' + n(near.ft) + ' ft from the lot. Using it needs ' + who + ' to approve it and extend it.');
    /* a service at another voltage on the same lot, with room for power out and no load figure: which one the bill is for comes first (lot-capacity.js) */
    var outs = read.mapOut && read.mapOut[o.utilityKey], big = on && outs && outs.at.filter(function (x) { return x.ft === 0 && x.kind === 'point' && x.kw > (o.outKw || 0) && !mine.at.some(function (l) { return String(l.p) === String(x.p); }); })[0];
    if (big) { o.notes.unshift('ANOTHER SERVICE ON THE LOT' + (big.kv ? ', ' + big.kv + ' kV' : '') + ': ' + n(big.kw) + ' kW of power OUT and no power IN figure. The size here is for the ' + (on.kv ? on.kv + ' kV' : 'other') + ' service.'); need('The service voltage', 'the owner (the rate on one electric bill)', 'If the building is served ' + (big.kv ? 'at ' + big.kv + ' kV' : 'from the other service point') + ', the size and the power OUT both change: ask ' + who + ' for both figures there.'); }
    if (mine && mine.truncated) o.notes.push(who + ' cut its answer short, so a line may be missing.');
    if (on && on.kind !== 'cell' && o.outKw != null && !c.addressResolved && c.id && on.id && c.id !== on.id) o.notes.push('The power OUT is for ' + c.id + ', the nearest line; the power IN is for ' + on.id + '.');
    if (!o.lotOk) o.status = 'lot';
    else if (!on) { o.status = 'far'; need('A line that reaches the lot', who, 'The nearest published figure, ' + n(o.inKw) + ' kW' + (o.line ? ' on ' + o.line : '') + ', is' + (o.feet == null ? '' : ' about ' + n(o.feet) + ' ft from the address and') + ' not within ' + BAND_FT + ' ft of the lot. Ask whether the site is served from it.'); }
    else if (on.kw < CABINET_KW) { o.status = 'none'; need('Whether the utility will allow any battery here', who, 'The map shows ' + n(on.kw) + ' kW of power IN' + (o.inHi ? ' at the low end of a range up to ' + n(o.inHi) + ' kW' : '') + ', less than one cabinet. A published figure is never a No-Go by itself: ask for the pre-application report.'); }
    else if (on.kind === 'cell' || o.inHi) { o.status = 'ceiling'; need('The circuit that serves the lot, and its own figure', who, 'The map gives ' + n(on.kw) + ' kW' + (o.inHi ? ' to ' + n(o.inHi) + ' kW' : '') + ' for ' + (on.kind === 'cell' ? 'a square of the map, not for a circuit' : 'a range') + '. It is the most to ask about, not a size.'); }
    else if (!o.settled) o.status = 'utility';
    else {
      o.status = 'proposed'; o.propose = { kw: on.kw, kwh: on.kw * HOURS, cabinets: Math.ceil(on.kw / CABINET_KW - 1e-9) };
      need('How many cabinets fit', 'Cole (the 10% drawing)', n(on.kw) + ' kW needs ' + o.propose.cabinets + ' cabinets of ' + CABINET_KW + ' kW. ' + (o.clearSqFt == null ? 'The clear ground on the lot is not read.' : 'The public record shows about ' + n(o.clearSqFt) + ' sq ft clear of buildings; parking, easements and setbacks are not read.'));
    }
  }
  /* the utility question outranks a ceiling or a distance, but never hides what was read */
  if (!o.settled && (o.status === 'ceiling' || o.status === 'far' || o.status === 'none')) o.status = 'utility';
  if (o.status === 'unread' || !o.status) o.status = o.status || 'unread';
  if (!/front|\bf[to]m\b/i.test(site.meter)) need('The building\'s own load', 'the owner (12 months of bills, interval data if there is any)', 'Behind the meter, the bills decide what the battery earns.');
  else if (o.propose) { var left = o.outKw == null ? null : Math.max(0, o.outKw - (o.queueKw || 0)); if (left == null || left < CABINET_KW) { o.status = 'ceiling'; o.propose = null; need('Power OUT for a front-of-meter battery', who, 'A front-of-meter battery sells to the grid, and no room to export is published at the lot.'); } else if (left < o.propose.kw) { o.propose = { kw: left, kwh: left * HOURS, cabinets: Math.ceil(left / CABINET_KW - 1e-9) }; } }
  o.rests = o.inKw == null ? '' : who + '\'s published map' + (h.source && (load && load.refreshed || h.source.refreshed) ? ', its data of ' + (load && load.refreshed || h.source.refreshed) : '') + (o.lineKind === 'cell' ? ', a map square' : o.line ? ', ' + o.line : '') + (o.feet == null ? '' : o.feet < 10 ? ', at the lot' : ', about ' + n(o.feet) + ' ft ' + (o.fromLot ? 'from the lot' : 'from the address')) + '. Published estimate, not an approval.';
  if (h.station && h.station.note) o.notes.push(h.station.note);
  return o;
}
/* THE SAME QUESTION A COMED SIZE IS ASKED BEFORE A STUDY IS MADE (site-size-check.js), for everybody else: does the size
   somebody typed stand on what the utility publishes at the lot? o: judge's answer; want: { kw, decision }.
   Stopped only on a figure read AT THE LOT that the size is over (a person's recorded decision stands over it); what
   could not be read is said and stops nothing, because it is not evidence against the size. Never `clear`: outside ComEd
   a size is PROPOSED until the utility answers. → the shape feasibility-run.js reads. */
function asCheck(o, want) {
  var w = want || {}, kw = num(w.kw), d = w.decision && str(w.decision.by) && str(w.decision.note) ? w.decision : null, who = o.utility || 'The utility', stops = [], notes = [];
  var top = o.propose ? o.propose.kw : o.fromLot && o.settled && o.lotOk ? o.inKw : null, ftm = /front|\bf[to]m\b/i.test(str(w.meter));
  if (kw != null && top != null && kw > top && !d) stops.push({ code: 'over-the-lot', words: n(kw) + ' kW is more than the ' + n(top) + ' kW ' + who + ' publishes at the lot' + (ftm && o.outKw != null && top < o.inKw ? ' for a battery that charges and exports' : '') + (o.lineKind === 'cell' ? ' (the most in its map square)' : '') + '.' });
  if (ftm && !o.propose && o.fromLot && (o.outKw == null || Math.max(0, o.outKw - (o.queueKw || 0)) < CABINET_KW) && !d) stops.push({ code: 'no-export', words: 'A front-of-meter battery sells to the grid, and ' + who + ' publishes no room to export at the lot.' });
  if (d) notes.push('The size was decided by ' + str(d.by) + (str(d.date) ? ' on ' + str(d.date) : '') + ': ' + str(d.note));
  if (o.propose) notes.push('PROPOSED, not confirmed: ' + n(o.propose.kw) + ' kW / ' + n(o.propose.kwh) + ' kWh. ' + o.rests); else notes.push((STATUS[o.status] || o.status) + '.' + (o.rests ? ' ' + o.rests : ''));
  o.notes.forEach(function (x) { notes.push(x); }); o.missing.forEach(function (m) { notes.push('Missing: ' + m.what + ' (' + m.who + '). ' + m.how); });
  var on = o.propose && o.lineAt && o.lineKind !== 'cell' ? { line: o.lineKind === 'line' ? o.line : '', point: o.lineKind === 'point', onLot: o.feet === 0, ft: o.feet, at: { lat: o.lineAt[0], lng: o.lineAt[1] } } : null;
  return { title: who + ' at this lot: ' + (stops.length ? 'STOP, a person decides before a size is used' : o.propose ? 'a size can be proposed' : 'no size can be proposed yet'), status: stops.length ? 'stop' : o.propose ? 'proposed' : 'open', stops: stops, options: [], notes: notes, lines: [], sizedOn: on && (on.point || on.line) ? on : null, reading: o };
}
function cap(s) { s = str(s); return s.charAt(0).toUpperCase() + s.slice(1); }
function sameUtility(said, u, cands) {
  var k = key(said), names = [u && u.display, u && u.holding].concat((cands || []).filter(function (c) { return c.registryKey === (u && u.key); }).map(function (c) { return c.name; }));
  return names.some(function (x) { var y = key(x); return y && (k.indexOf(y) >= 0 || y.indexOf(k) >= 0); });
}
/* sites sized on one line: together they may not state more than it takes */
function shared(rows) {
  var by = {};
  rows.forEach(function (r) { if (r.lineKey && r.inKw != null && r.lineKind !== 'cell') (by[r.lineKey] = by[r.lineKey] || []).push(r); });
  Object.keys(by).forEach(function (k) { var g = by[k]; if (g.length > 1) g.forEach(function (r) { r.sharedWith = g.filter(function (x) { return x !== r; }).map(function (x) { return x.id; }); r.notes.unshift('SHARED LINE: ' + (r.line || 'this line') + ' is also the line for ' + r.sharedWith.join(', ') + '. Its ' + n(r.inKw) + ' kW counts once between them.'); }); });
  return rows;
}

/* ── the desk's own sheet ──────────────────────────────────────────────────
   One row a site, replaced every run. What was read before is kept, marked, when today's read failed. */
var COLUMNS = ['Site ID', 'Address', 'Where it stands', 'Utility', 'Utility confirmed', 'Substation', 'Miles', 'Power IN published (kW)', 'Power OUT published (kW)', 'Queued ahead, generation (kW)', 'Line', 'Feet away', 'Parcel read', 'Parcel confirmed', 'Clear ground (sq ft)', 'Proposed size (kW)', 'Proposed size (kWh)', 'What it rests on', 'Still missing, and who closes it', 'Notes', 'Utility\'s own map', 'Last read', 'Changed since last run', 'Location (lat, lng)'];
function rowOf(o) {
  var v = function (x) { return x == null ? '' : x; };
  return [o.id, o.address, STATUS[o.status] || o.status, o.utility + (o.utility && !o.settled ? ' (expected)' : ''), o.settled ? 'Yes' : 'No', o.substation, v(o.miles), o.inHi ? o.inKw + '-' + o.inHi + ' (published range)' : v(o.inKw), o.outHi ? o.outKw + '-' + o.outHi + ' (published range)' : v(o.outKw), v(o.queueKw), o.line, o.feet == null ? '' : o.feet + (o.fromLot ? ' from the lot' : ' from the address'), o.lot, o.lotOk ? 'Yes' : 'No', v(o.clearSqFt), o.propose ? o.propose.kw : '', o.propose ? o.propose.kwh : '', o.rests,
    o.missing.map(function (m, i) { return (i + 1) + '. ' + m.what + ' (' + m.who + '): ' + m.how; }).join('\n'), o.notes.join('\n'), o.mapUrl, str(o.at).slice(0, 10), o.changed || '', o.place].map(function (x) { return x; });
}
var WATCH = [2, 3, 7, 8, 9, 10, 15];
/* previous: this sheet's own rows from the last run (cells, headings first) */
function merge(rows, previous) {
  var was = {}, head = previous && previous[0] ? previous[0].map(str) : null, at = {};
  if (head) { COLUMNS.forEach(function (c, i) { at[i] = head.indexOf(c); }); previous.slice(1).forEach(function (r) { var id = str(r[at[0]]); if (id) was[id] = COLUMNS.map(function (c, i) { return at[i] < 0 ? '' : str(r[at[i]]); }); }); }
  return rows.map(function (o) {
    var now = rowOf(o).map(String), old = was[o.id];
    if (!old) { now[22] = head ? 'New on this sheet' : 'First reading'; return now; }
    /* today's map did not answer: yesterday's figure stands, said to be yesterday's */
    if ((o.status === 'locked' || o.status === 'unread' || o.status === 'place') && old[7] !== '' && /\d/.test(old[7])) { var kept = old.slice(); kept[22] = 'Not read today: ' + STATUS[o.status].toLowerCase() + '. The figures are from ' + old[21] + '.'; kept[18] = now[18]; return kept; }
    if (!now[23]) now[23] = old[23];
    var diff = WATCH.filter(function (i) { return old[i] !== now[i]; }).map(function (i) { return COLUMNS[i] + ' was ' + (old[i] || 'blank') + ', now ' + (now[i] || 'blank'); });
    now[22] = diff.join('; ') || 'No change';
    return now;
  });
}
/* the desk's sheet as it should read now, and the fewest writes that make it so. A row keeps its place: a site that is
   sized, closed or taken off the intake sheet stays, marked, because somebody may still be reading it. */
function sheetOf(merged, previous, left, only) {
  var end = 'X', full = function (row, i) { return { range: 'A' + (i + 1) + ':' + end + (i + 1), values: [row] }; };
  if (!previous || !previous.length || COLUMNS.some(function (c, i) { return str(previous[0][i]) !== c; })) { var fresh = [COLUMNS].concat(merged); return { table: fresh, writes: [{ range: 'A1:' + end + fresh.length, values: fresh }] }; }
  var now = {}, why = {}, used = {}, writes = []; merged.forEach(function (r) { now[r[0]] = r; }); (left || []).forEach(function (l) { why[l.id] = l.why; });
  var table = [COLUMNS].concat(previous.slice(1).map(function (p) { return COLUMNS.map(function (c, i) { return str(p[i]); }); }).filter(function (p) { return p[0]; }).map(function (old) {
    var r = now[old[0]]; if (r && !used[old[0]]) { used[old[0]] = true; return r; }
    if (only || r) return old;
    var gone = old.slice(); gone[2] = 'OFF THE LIST'; gone[22] = 'Off the list: ' + (why[old[0]] || 'not on an intake sheet any more') + '. The figures are from ' + old[21] + '.'; return gone;
  }));
  merged.forEach(function (r) { if (!used[r[0]]) { used[r[0]] = true; table.push(r); } });
  table.forEach(function (r, i) { var p = previous[i]; if (i && (!p || r.some(function (v, j) { return j !== 21 && j !== 22 && str(v) !== str(p[j]); }))) writes.push(full(r, i)); });
  if (table.length > 1) writes.push({ range: 'V2:W' + table.length, values: table.slice(1).map(function (r) { return [r[21], r[22]]; }) });
  return { table: table, writes: writes };
}
/* where a person or the desk said the property is: this sheet's Location column, which wins over an address lookup (one
   landed 1,600 ft from its own lot, and a correction typed here did not hold) while the address is the one it was typed
   for; else, for an address no geocoder resolves, a map link somebody put on the intake row */
function placeOf(site, previous, typedOnly) {
  var head = previous && previous[0] ? previous[0].map(str) : [], i = head.indexOf('Site ID'), j = head.indexOf('Location (lat, lng)'), row = i < 0 || j < 0 ? null : previous.slice(1).filter(function (r) { return str(r[i]) === site.id; })[0], k = head.indexOf('Address');
  if (row && k >= 0 && site.address && str(row[k]) !== str(site.address)) row = null;
  var m = /^(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})$/.exec(row ? str(row[j]) : '') || !typedOnly && /maps[^\s]*?[?&@/](?:q=|query=)?(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})/.exec(site.lot + ' ' + site.notes), la = m && Number(m[1]), ln = m && Number(m[2]);
  return m && la > 24 && la < 50 && ln > -125 && ln < -66 ? { lat: la, lng: ln, precision: 'exact', provider: 'the sheet' } : null;
}
/* what may be typed into the intake sheet: blank cells only, and only what is settled. Miles to the SUBSTATION. */
function fills(site, o) {
  var f = {}, mw = function (kw) { return Math.round(kw) / 1000; };
  if (!site.utility && o.utility) f.utility = o.settled ? o.utility : o.utility + ' (expected)';
  if (!site.substation && o.substation) f.substation = o.substation;
  if (!site.miles && o.miles != null) f.miles = o.miles;
  if (o.settled && o.lotOk && (o.status === 'proposed' || o.status === 'ceiling' || o.status === 'none' || o.status === 'genonly')) {
    if (!site.out && o.outKw != null) f.out = o.outHi ? mw(o.outKw) + '-' + mw(o.outHi) + ' (published range)' : mw(o.outKw);
    if (!site.in && o.inKw != null && o.status !== 'genonly') f.in = o.inHi ? mw(o.inKw) + '-' + mw(o.inHi) + ' (published range)' : mw(o.inKw);
  }
  return Object.keys(f).length ? { id: o.id, sheet: site.sheet, row: site.row, cells: f } : null;
}
/* one question a utility, with every site it covers: nobody asks the same company nine times */
function asks(rows) {
  var by = {};
  rows.forEach(function (o) { o.missing.forEach(function (m) { if (!o.utility || m.who !== o.utility) return; var k = o.utility + '|' + m.what; (by[k] = by[k] || { utility: o.utility, what: m.what, map: o.mapUrl, sites: [] }).sites.push(o.id); }); });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.sites.length - a.sites.length; });
}
function markdown(rows, left, at, typed) {
  var count = {}, t = ['# Utility data, sites outside ComEd', '', 'Read ' + at + '. ' + rows.length + ' site' + (rows.length === 1 ? '' : 's') + ' with no size.', ''];
  rows.forEach(function (o) { count[o.status] = (count[o.status] || 0) + 1; });
  Object.keys(STATUS).forEach(function (k) { if (count[k]) t.push('- ' + STATUS[k] + ': ' + count[k]); });
  var q = asks(rows); if (q.length) { t.push('', '## What to ask each utility, once', ''); q.forEach(function (a) { t.push('- **' + a.utility + '**: ' + a.what + ', for ' + a.sites.length + ' site' + (a.sites.length === 1 ? '' : 's') + ' (' + a.sites.join(', ') + ').'); }); }
  if (typed && typed.length) { t.push('', '## Blank cells the intake sheet can take', ''); typed.forEach(function (f) { t.push('- ' + f.id + ', row ' + f.row + ': ' + Object.keys(f.cells).map(function (k) { return k + ' = ' + f.cells[k]; }).join(' · ')); }); }
  rows.forEach(function (o) {
    t.push('', '## ' + (STATUS[o.status] || o.status) + ' · ' + o.id + ' · ' + o.address, '');
    if (o.propose) t.push('- **Proposed, not confirmed: ' + n(o.propose.kw) + ' kW / ' + n(o.propose.kwh) + ' kWh.** ' + o.rests);
    else if (o.inKw != null) t.push('- Power IN ' + n(o.inKw) + (o.inHi ? ' to ' + n(o.inHi) : '') + ' kW. ' + o.rests);
    if (o.outKw != null) t.push('- Power OUT ' + n(o.outKw) + (o.outHi ? ' to ' + n(o.outHi) : '') + ' kW' + (o.queueKw != null ? ', ' + n(o.queueKw) + ' kW queued' : '') + '.');
    t.push('- Utility: ' + (o.utility || 'not known') + (o.settled ? '' : ', not confirmed') + '. Lot: ' + (o.lotOk ? o.lot : 'not confirmed') + '.');
    o.notes.forEach(function (s) { t.push('- ' + s); }); o.missing.forEach(function (m) { t.push('- Missing: **' + m.what + '**. Who: ' + m.who + '. ' + m.how); });
  });
  if (left && left.length) t.push('', 'Left out: ' + left.map(function (l) { return l.id + ' (' + l.why + ')'; }).join('; ') + '.');
  return t.join('\n') + '\n';
}
module.exports = { placeOf: placeOf, sheetOf: sheetOf, BAND_FT: BAND_FT, CABINET_KW: CABINET_KW, STATUS: STATUS, COLUMNS: COLUMNS, fromSheet: fromSheet, pick: pick, lotNames: lotNames, blockLots: blockLots, asCheck: asCheck, idMatches: idMatches, lotOf: lotOf, atLot: atLot, judge: judge, shared: shared, rowOf: rowOf, merge: merge, fills: fills, asks: asks, markdown: markdown };
