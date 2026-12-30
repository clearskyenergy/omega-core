/* scripts/_lib/land-power.js — the land desk's power check for one parcel.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-22: "find sites that would meet the needs of that voltus
   contract and have power nearby so it needs to also then look at the utility
   and maps or nearby substations". For one row of the candidate sheet:

     1. WHERE it is: the row's own coordinates, else its address through the
        platform's geocoder, kept only when the match is the property itself
        (an area-centre match is another place and is left blank);
     2. the NEAREST SUBSTATION on the federal record, with its voltage and its
        owner of record where the record gives them;
     3. the SERVING UTILITY from the territory layers, written down only when
        they name one with confidence; more than one is said, never picked;
     4. what the utility's OWN hosting-capacity map publishes at the point,
        through the national door, where that utility's map may be read in a
        batch (listing-circuit.js BULK, and ComEd through its own service).
        Anywhere else the read is one parcel at a time, asked for by name;
     5. when asked (--space), the LOT under the point and what is clear on it.
        Thomas, 2026-12-29: "... looks for FOM projects and finds parcles that
        has at least .25 acre of usable land ...". The parcel, the buildings
        on it and the platform's own space measure, written as usableAcres
        with one sentence and the time (the lot's clear ground, below).

   The figure written on the row is the BATTERY's (2026-12-29, Thomas: "Yes,
   use net load"): the room on the load side where the door sizes a battery
   there, with what the generation side has left said beside it. Until then a
   parcel whose generation side was full read "published 0 kW" and ranked
   last with megawatts of load capacity on its circuit.

   The engines are the platform's own (site-engines.js), handed in, so this
   file holds no lookup and no registry of its own. A fact a person already
   wrote on the sheet is never overwritten: a different reading is REPORTED.
   Nothing here is a verdict: a published figure is a screening figure. */
'use strict';
var LS = require('./land-screen');
/* a circuit's and a substation's names as the utility prints them: the ONE rule Omega Prime and Grid Check read */
var NAMES = require('../../omega-grid-verdict.js').OmegaGridVerdict.names;
var num = LS.num, str = LS.str;
var KM_MI = 0.621371, ACRE_SF = 43560;   /* square feet in an acre */

/* the utilities whose map may be read for every row; passed in so this file names none */
function allowedSet(bulk) { var o = { comed: true }; (bulk || []).forEach(function (k) { o[k] = true; }); return o; }
function strongOf(terr) { var c = terr && terr.candidates || [], s = c.filter(function (x) { return !x.weak; }); return s.length ? s : c; }
function mayBatch(terr, allowed) {
  var keyed = strongOf(terr).filter(function (c) { return c.registryKey; });
  return keyed.every(function (c) { return allowed[c.registryKey]; });
}

/* ── THE LOT'S CLEAR GROUND (Thomas, 2026-12-29: "... looks for FOM projects and finds parcles that has at
   least .25 acre of usable land ..."). A lot's acreage says how big it is, not how much of it is free. What is
   free is the platform's own measure (api/_lib/portfolio/assess-space.js, reached through the engines): the
   ground inside the lot line and off the buildings on FEMA's record, each by the measure's stated distance.
   This part decides one thing: whether what came back is a WHOLE reading of THIS ROW'S lot. Then the figure is
   written. When the parcel or the buildings were not read, the outline or the building record was cut short, or
   the lot under the point cannot be taken for the row's (another parcel number; with no number to compare, a lot
   that is only the nearest one, or one an address match landed on), the cells stay blank and the reading says
   why. Never a zero for "not read": a zero is a lot that was measured and has nothing clear. ── */
function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
/* a parcel number as two records write it: punctuation and case aside, and one record may drop digits the other
   leads or ends with (a county's ten digits, an assessor's fourteen; a spreadsheet's lost leading zero) */
function apnKey(v) { return str(v).replace(/[^A-Za-z0-9]/g, '').toUpperCase(); }
function sameApn(a, b) {
  if (a === b) return true;
  var s = a.length <= b.length ? a : b, l = s === a ? b : a;
  return s.length >= 6 && (l.indexOf(s) === 0 || l.lastIndexOf(s) === l.length - s.length);
}
/* p: the engines' answer (the parcel as the assessment keeps it, the measure's summary on `space`, `footprints`).
   pt: where the row was located (check). → { measured, at, lot, reason? | acres, clearSqFt, lotSqFt, buildings, … } */
function usableOf(row, p, at, pt) {
  var u = { measured: false, at: at };
  function no(why) { u.reason = why; return u; }
  if (!p || p.ok !== true) return no('the parcel under the point was not read: ' + (str(p && p.reason) || 'the parcel lookup gave no answer'));
  u.lot = { apn: str(p.apn), acres: num(p.acres), source: str(p.source) };
  if (p.nearest) u.lot.nearestFt = num(p.nearestFt);
  /* WHOSE LOT IT IS comes first: a clean measure of the lot next door is not this row's figure. The parcel number
     settles it either way. With none to compare, the lot under the sheet's own coordinates is the row's. A lot
     that is only the nearest to the point, or one an address match landed on (a match puts a point on the street,
     as often beside the lot across it), is named and left for a person to confirm. */
  var mine = apnKey(row.apn), theirs = apnKey(p.apn), same = mine && theirs ? sameApn(mine, theirs) : null;
  if (same === false) return no('the lot under the point is parcel ' + str(p.apn) + ' and the sheet says ' + str(row.apn) + ': another lot’s clear ground is not written (check the row’s coordinates against the county’s viewer; if the two are one parcel written two ways, write the sheet’s the county’s way)');
  if (same !== true) {
    var byAddress = !!(pt && pt.basis === 'geocoded') || /^address match/i.test(str(row.geocode));
    var found = (str(p.apn) ? 'parcel ' + str(p.apn) : 'a lot with no parcel number on the record') + (u.lot.acres != null ? ', ' + u.lot.acres + ' ac on the record' : '');
    var how = 'if that is the row’s lot, write its parcel number on the row (the county’s viewer shows it); if not, put the parcel’s own coordinates on the row' + (byAddress ? ' and clear its geocode cell' : '');
    if (p.nearest) return no('the point is on no lot (a road or a right-of-way), and the nearest lot' + (u.lot.nearestFt != null ? ', about ' + u.lot.nearestFt + ' ft away' : '') + ', is ' + found + ', which nothing on the row confirms: ' + how);
    if (byAddress) return no('the row was placed by its address, and an address match puts a point on the street, not on the lot: the lot found there is ' + found + ', which nothing on the row confirms: ' + how);
  }
  var sp = p.space, clear = sp && sp.ok === true && sp.clear ? num(sp.clear.sqFt) : null;
  if (clear == null || clear < 0) return no('the lot was not measured: ' + (str(sp && sp.reason) || 'no measure came back'));
  if (p.partial) return no('the lot’s outline was cut short where it was read, so its clear ground would be a lower bound: none is written');
  var b = sp.buildings || {}, f = p.footprints || {};
  if (b.read !== true) return no('the building footprints on the lot were not read (' + (str(b.reason) || 'no answer') + '): clear ground without them would be an upper bound, so none is written');
  if (f.partial) return no('the building record cut its answer short here, so not every building on the lot was read: no clear ground is written');
  if (num(f.found) != null && f.found > b.count) return no('the building record shows ' + f.found + ' buildings on the lot and the measure counted ' + b.count + ': its clear ground would be overstated, so none is written');
  /* the figure: the measure's clear square feet, in acres, two decimals */
  u.measured = true; u.clearSqFt = clear; u.acres = Math.round(clear / ACRE_SF * 100) / 100; u.lotSqFt = sp.lotSqFt;
  u.buildings = { count: b.count, sqFt: b.sqFt, source: str(b.source) }; u.setbackFt = sp.setbackFt; u.buildingClearFt = sp.buildingClearFt;
  u.rect = sp.clear.rect || null; u.gridFt = sp.clear.gridFt; if (sp.clear.coarsened) u.coarsened = true;
  return u;
}
/* the one sentence beside the figure: what it is, in the measure's own terms, and what it is not */
function usableNote(u) {
  var n = u.buildings.count, lot = u.lot || {};
  return fmt(u.clearSqFt) + ' sq ft on the public record, clear of the lot line by ' + u.setbackFt + ' ft' +
    (n ? ' and of the ' + n + ' building' + (n === 1 ? '' : 's') + ' on the lot by ' + u.buildingClearFt + ' ft' : ', with no building on the record for the lot') +
    '; ' + (u.rect ? 'the largest clear rectangle is about ' + u.rect.wFt + ' × ' + u.rect.dFt + ' ft' : 'no clear rectangle') +
    ' (' + [u.buildings.source, 'the lot is ' + fmt(u.lotSqFt) + ' sq ft', lot.apn ? 'parcel ' + lot.apn : '', lot.nearestFt != null ? 'the row’s point is about ' + lot.nearestFt + ' ft off it' : '',
      u.coarsened ? 'measured on a ' + u.gridFt + ' ft grid, so the figure is conservative' : ''].filter(Boolean).join('; ') + ')' +
    '; parking, paving, easements, slope and the zoning setback are not read, and ' + (n ? 'the two distances are screening assumptions' : 'the distance is a screening assumption') + ', not the jurisdiction’s rule';
}
function lot(row, pt, eng, read) {
  if (typeof eng.space !== 'function') { read.usable = { measured: false, at: read.at, reason: 'these engines carry no lot measure' }; return Promise.resolve(); }
  return Promise.resolve().then(function () { return eng.space(pt.lat, pt.lng); })
    .then(function (ans) { read.usable = usableOf(row, ans, read.at, pt); },
      function (e) { read.usable = { measured: false, at: read.at, reason: 'the lot was not read: ' + (str(e && e.message).slice(0, 140) || 'no answer') }; });
}

/* opts.space: also read the lot (--space). opts.power === false with it: a parcel whose power was read on an
   earlier run and whose lot was not, so the lot alone is read and the power on the sheet is left as it stands. */
function check(row, eng, opts) {
  opts = opts || {};
  var allowed = allowedSet(opts.bulk), read = { id: str(row.id), at: opts.now || new Date().toISOString(), notes: [], tried: [] };
  var lotOnly = !!opts.space && opts.power === false;
  if (lotOnly) read.power = false;
  var lat = num(row.lat), lng = num(row.lng);
  var located = lat != null && lng != null ? Promise.resolve({ lat: lat, lng: lng, basis: 'sheet' })
    : !str(row.address) ? Promise.resolve(null)
    : eng.geocode(str(row.address)).then(function (g) {
        if (!g || g.precision !== 'exact') { read.notes.push('the address did not resolve to the property itself (' + (g && g.precision || 'no match') + '): add the parcel’s coordinates from the county viewer'); return null; }
        return { lat: g.lat, lng: g.lng, basis: 'geocoded', resolved: g.resolved, provider: g.provider };
      }, function (e) { read.notes.push('the address was not found: ' + str(e && e.message).slice(0, 140)); return null; });
  return located.then(function (pt) {
    if (!pt) {
      read.located = null; if (lat == null && !str(row.address)) read.notes.push('no coordinates and no address on the row');
      if (opts.space) read.usable = { measured: false, at: read.at, reason: 'the parcel was not located, so its lot was not read' };
      return read;
    }
    read.located = pt;
    if (lotOnly) return lot(row, pt, eng, read).then(function () { return read; });
    var radiusKm = num(opts.radiusKm) || 8;
    var pSub = eng.substations(pt.lat, pt.lng, radiusKm).then(function (s) {
      read.substationSource = s.source;
      if (!s.list) { read.notes.push('the substation record did not answer'); return; }
      read.substations = s.list.slice(0, 3).map(function (x) {
        /* the federal record names many substations UNKNOWN<its id>: that is said as it is, never dressed up as a name */
        var nm = str(x.name), unk = /^UNKNOWN\s*(\d+)$/i.exec(nm);
        return { name: unk ? 'Unnamed on the federal record (id ' + unk[1] + ')' : (nm || 'Unnamed substation'), lat: Math.round(num(x.lat) * 1e6) / 1e6, lng: Math.round(num(x.lng) * 1e6) / 1e6,
          kv: num(x.voltageKv), owner: /^NOT AVAILABLE$/i.test(str(x.owner)) ? '' : str(x.owner), miles: Math.round(num(x.distanceKm) * KM_MI * 100) / 100 };
      });
      if (!read.substations.length) read.notes.push('no substation on the federal record within ' + radiusKm + ' km');
    }, function () { read.notes.push('the substation record did not answer'); });
    var pTerr = eng.territory(pt.lat, pt.lng).then(function (t) {
      var strong = strongOf(t).filter(function (c) { return !c.unassigned; });
      read.territory = { confident: t.confident === true, approximate: !!t.approximate, partial: !!t.partial,
        candidates: strong.slice(0, 5).map(function (c) { return { name: str(c.display || c.name), key: c.registryKey || '', eiaId: c.eiaId || '' }; }) };
      return t;
    }, function () { read.notes.push('the territory layers did not answer'); return null; });
    var pPower = Promise.all([pSub, pTerr]).then(function (r) {
      var terr = r[1];
      if (!terr) return read;
      if (opts.hosting === false) { read.hosting = { coverage: 'not-asked', note: 'the published capacity was not asked for on this run' }; return read; }
      if (!opts.single && !mayBatch(terr, allowed)) {
        read.hosting = { coverage: 'single-only', note: 'this utility’s map is read one parcel at a time: run the power check for this parcel by name' };
        return read;
      }
      return eng.hosting({ lat: pt.lat, lng: pt.lng, mode: 'storage', unit: { kw: num(opts.siteKw) || 0, kwh: 0, name: 'Battery' } }).then(function (resp) {
        var h = eng.fromHosting(resp);
        if (!h.ok) { read.notes.push('the hosting-capacity door did not answer: ' + str(h.error)); return read; }
        read.hosting = h.hosting; if (h.utility) read.utility = h.utility;
        return read;
      });
    });
    /* The lot is read AFTER the power, never beside it: its measure is arithmetic on this thread, and a long one
       would hold up answers still on their way and make a source look as if it had not answered. A lot that
       cannot be read fails only itself. */
    return pPower.then(function () { return opts.space ? lot(row, pt, eng, read) : null; }).then(function () { return read; });
  });
}

/* The room for a battery on the load side, where the door judges it there (grid-screen.js batteryOf); null where it does not. */
function batteryOf(h) { var b = h && h.battery; return b && b.sizedOn === 'load' && num(b.kw) != null ? b : null; }
function batteryWords(b) {
  return 'a battery is sized on the load side: ' + Math.round(b.kw) + ' kW, ' + (b.exportKw == null
    ? (b.genUnanswered ? 'the generation side did not answer this time' : b.genNotAsked ? 'the generation side was not read' : 'what it can send back is not published')
    : b.exportKw > 0 ? 'about ' + Math.round(b.exportKw) + ' kW to send back' : 'nothing to send back');
}

/* What the reading adds to the row. Blanks are filled; a fact already on the sheet stays, and a different reading is named. */
function apply(row, read) {
  var out = {}, differs = [], k;
  for (k in row) if (Object.prototype.hasOwnProperty.call(row, k)) out[k] = row[k];
  function fill(field, value, always) {
    if (value == null || value === '') return;
    if (always || out[field] == null || out[field] === '') { out[field] = value; return; }
    var a = num(out[field]), b = num(value);
    if (a != null && b != null ? Math.abs(a - b) > 0.0005 : String(out[field]).trim().toLowerCase() !== String(value).trim().toLowerCase())
      differs.push({ field: field, onSheet: String(out[field]), read: String(value) });
  }
  var pt = read.located;
  if (pt && pt.basis === 'geocoded') { fill('lat', Math.round(pt.lat * 1e6) / 1e6); fill('lng', Math.round(pt.lng * 1e6) / 1e6); fill('geocode', 'address match · ' + str(pt.provider), true); }
  var s = read.substations && read.substations[0];
  if (s) { fill('substation', s.name); fill('subLat', s.lat); fill('subLng', s.lng); fill('subKv', s.kv); fill('subOwner', s.owner); }
  var t = read.territory, names = t ? t.candidates.map(function (c) { return c.name; }).filter(Boolean) : [];
  if (t && t.confident && names.length === 1) { fill('utility', names[0]); out.utilityNote = ''; }
  else if (names.length) out.utilityNote = 'the territory maps name ' + names.join(', ') + ': confirm the serving utility with a bill';
  else if (t) out.utilityNote = 'the territory maps name no utility here';
  var h = read.hosting;
  if (h) {
    if (h.coverage === 'read') {
      var bt = batteryOf(h), nm = NAMES({ id: h.circuit, alias: h.circuitAlias, substation: h.substation, substationName: h.substationName }, read.utility && read.utility.key);
      var kw = bt ? bt.kw : h.storageKw != null ? h.storageKw : h.genKw != null ? h.genKw : h.loadKw != null ? h.loadKw : h.publishedKw;
      var side = bt ? 'load' : h.storageKw != null ? 'storage' : h.genKw != null ? 'generation (export)' : h.loadKw != null ? 'load' : str(h.side);
      out.hostingKw = kw == null ? '' : Math.round(kw); out.hostingSide = side; out.hostingAsOf = str(h.refreshed);
      var parts = [];
      /* the both-ways figure is not the battery's where the battery is sized on the load side */
      if (!bt && h.storageKw != null) parts.push('storage ' + Math.round(h.storageKw) + ' kW');
      if (h.genKw != null) parts.push('generation ' + Math.round(h.genKw) + ' kW');
      if (h.loadKw != null) parts.push('load ' + Math.round(h.loadKw) + ' kW');
      out.hostingNote = [str(h.source) || 'the utility’s published map', nm.id ? 'circuit ' + nm.id + (nm.other ? ' (' + nm.other + ')' : '') : '', nm.substation ? 'substation ' + nm.substation : '', parts.join(', '), bt ? batteryWords(bt) : '',
        h.queuedKw != null ? 'queue ' + Math.round(h.queuedKw) + ' kW' + (h.queueNetted ? ' (already netted)' : '') : 'queue not published', h.verify || ''].filter(Boolean).join(' · ');
    } else {
      out.hostingKw = ''; out.hostingSide = ''; out.hostingAsOf = '';
      out.hostingNote = [str(h.note), str(h.verify)].filter(Boolean).join(' ').slice(0, 400) || 'no published figure';
    }
  }
  /* THE LOT: three cells, one reading, blanks only. A figure already on the sheet stands and a different reading
     is named. The sentence and the time describe the figure THIS reading wrote, so they are offered only beside
     it: never next to a figure a person typed, and a sentence or a time already there stands too (and is named,
     because it is then not this figure's). Nothing measured, nothing written. */
  var u = read.usable;
  if (u && u.measured) {
    var wrote = out.usableAcres == null || out.usableAcres === '';
    fill('usableAcres', u.acres);
    if (wrote) { fill('usableNote', usableNote(u)); fill('usableAt', str(u.at)); }
  }
  /* a lot read on its own is not a power check: the day the power was read stands */
  if (read.power !== false) out.powerAt = str(read.at).slice(0, 10);
  return { row: out, differs: differs };
}

module.exports = { check: check, apply: apply, mayBatch: mayBatch, allowedSet: allowedSet, batteryOf: batteryOf, batteryWords: batteryWords,
  usableOf: usableOf, usableNote: usableNote };
