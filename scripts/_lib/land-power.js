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
        Anywhere else the read is one parcel at a time, asked for by name.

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
var KM_MI = 0.621371;

/* the utilities whose map may be read for every row; passed in so this file names none */
function allowedSet(bulk) { var o = { comed: true }; (bulk || []).forEach(function (k) { o[k] = true; }); return o; }
function strongOf(terr) { var c = terr && terr.candidates || [], s = c.filter(function (x) { return !x.weak; }); return s.length ? s : c; }
function mayBatch(terr, allowed) {
  var keyed = strongOf(terr).filter(function (c) { return c.registryKey; });
  return keyed.every(function (c) { return allowed[c.registryKey]; });
}

function check(row, eng, opts) {
  opts = opts || {};
  var allowed = allowedSet(opts.bulk), read = { id: str(row.id), at: opts.now || new Date().toISOString(), notes: [], tried: [] };
  var lat = num(row.lat), lng = num(row.lng);
  var located = lat != null && lng != null ? Promise.resolve({ lat: lat, lng: lng, basis: 'sheet' })
    : !str(row.address) ? Promise.resolve(null)
    : eng.geocode(str(row.address)).then(function (g) {
        if (!g || g.precision !== 'exact') { read.notes.push('the address did not resolve to the property itself (' + (g && g.precision || 'no match') + '): add the parcel’s coordinates from the county viewer'); return null; }
        return { lat: g.lat, lng: g.lng, basis: 'geocoded', resolved: g.resolved, provider: g.provider };
      }, function (e) { read.notes.push('the address was not found: ' + str(e && e.message).slice(0, 140)); return null; });
  return located.then(function (pt) {
    if (!pt) { read.located = null; if (lat == null && !str(row.address)) read.notes.push('no coordinates and no address on the row'); return read; }
    read.located = pt;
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
    return Promise.all([pSub, pTerr]).then(function (r) {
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
  out.powerAt = str(read.at).slice(0, 10);
  return { row: out, differs: differs };
}

module.exports = { check: check, apply: apply, mayBatch: mayBatch, allowedSet: allowedSet, batteryOf: batteryOf, batteryWords: batteryWords };
