/* scripts/_lib/site-package.js — a site's package for the Land desk: what its 10% drawing is asked to draw and what the owner pitch deck says. Pure.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-29: "cole should be able to develop for the site a 10%
   drawing like we put into the system already for these projects as well as a
   sales ppt pitch deck to the site owner".

   This file holds the judgement and the words, and nothing that reaches a
   browser, a network or a disk:
     site()       the site file, read strictly: a blank is a blank, a value
                  that is not what its field takes is refused in words
     fromParcel() the same site read off one row of the land book's screen
     tenant()     the tenant's details, off the Mac's own agreement file
     plan()       what the 10% set is asked to draw and to print: the cabinets
                  the size on file needs, or the lot as it stands when no size
                  is on file. There is no default battery
     drawn()      what the finished drawing says of itself: what was read,
                  what is missing, where the record and the drawing differ
     deck()       the owner pitch deck's CONTENT: every slide, every line and
                  every speaker note, built from the site, the tenant and the
                  drawing's own figures. The writer only lays it out.
     manifest()   the folder's package.json

   The rules it keeps, the Land desk's own:
     * everything is a DRAFT. Nothing is sent, mailed or posted from here;
       first contact with an owner and any number are Thomas's approvals;
     * a figure is the record's or is said to be missing. The deck prints no
       number that was not in the site file, the tenant's file, the drawing
       or the date; a blank is a line to fill, never a default;
     * the brand is the tenant's name and nothing else. With no tenant there
       is no deck, and that is said in words;
     * no party is named here: the tenant, the owner and the terms are files
       on the Mac. */
'use strict';
var HA = require('./host-agreement');

/* the cabinet a drawing stands on when the site file names no other: the unit the size check counts in (size-check.js) */
var CABINET = { kw: 62.5, kwh: 250, w: 4.3, h: 3.6, label: 'BESS cabinet' };
var PREPARED_BY = 'ClearSky Energy Solutions LLC';
var APPROVALS = ['first contact with an owner', 'any number'];
var FOOTER = 'DRAFT. Not sent. For Thomas\'s approval before anything goes to the owner.';
var OWNER_UNKNOWN = 'the property owner';
var NAMES = { pdf: '10 Percent Design.pdf', dxf: '10 Percent Design.dxf', sheets: '10 Percent Design.pptx', deck: 'Owner pitch - DRAFT.pptx', manifest: 'package.json' };
var NO_TENANT = 'No tenant was named, so there is no owner pitch deck: its brand is the tenant\'s name and nothing else, and there is no default. Name one with --tenant.';
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
function blank(v) { return str(v) === ''; }
function refuse(words) { return Object.assign(new Error(words), { refused: true }); }
function slug(s) { return str(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'site'; }
/* a number as the record has it; only a whole thousand gets its commas */
function fmt(n) { n = Number(n); return n === Math.round(n) && Math.abs(n) >= 1000 ? n.toLocaleString('en-US') : String(n); }
function dayOf(now) { var d = now ? new Date(now) : new Date(); return isNaN(d) ? str(now).slice(0, 10) : d.toISOString().slice(0, 10); }
function longDay(day) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(day)); return m ? MONTHS[Number(m[2]) - 1] + ' ' + Number(m[3]) + ', ' + m[1] : str(day); }
function list(a) { return a.filter(Boolean).join(', '); }
function digits(v) { return str(v).replace(/[^0-9a-z]/gi, '').toLowerCase(); }

/* ── the site ──────────────────────────────────────────────────────── */
function positive(raw, key, what) {
  if (blank(raw[key])) return null;
  var n = Number(String(raw[key]).replace(/,/g, ''));
  if (!isFinite(n) || n <= 0) throw refuse(what + ' on the site file is "' + str(raw[key]) + '", which is not a number above zero. Leave it out when it is not on file.');
  return n;
}
/* an outline a person or a county gave: [[lon, lat], ...] */
function ring(r, what) {
  if (!Array.isArray(r) || r.length < 3 || r.some(function (p) { return !Array.isArray(p) || !isFinite(p[0]) || !isFinite(p[1]) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90; })) throw refuse(what + ' on the site file is not a list of outlines, each [[lon, lat], ...] with three corners or more.');
  return r.map(function (p) { return [Number(p[0]), Number(p[1])]; });
}
function rings(raw, key, what) { if (raw[key] == null) return []; if (!Array.isArray(raw[key])) throw refuse(what + ' on the site file is not a list of outlines.'); return raw[key].map(function (r) { return ring(r, what); }); }
/* the arrangement, in the office's two letters or in the tracker's words */
function arrangement(v) {
  var k = str(v).toUpperCase();
  if (/^FTM$|FRONT[- ]OF[- ]THE[- ]METER/.test(k)) return 'FOM';
  if (/BEHIND[- ]THE[- ]METER/.test(k)) return 'BTM';
  return k;
}
/* raw: { id, name, address, lat, lon, acres?, owner?, utility?, substation?, apn?, batteryKw?, batteryKwh?, kind?, terms?,
     confirmed?: true once a person has confirmed the size, lots? / buildings? / avoid?: outlines to use in place of (avoid: on top of) the records',
     at?: [lon, lat] where the battery should stand, place?: [[x, y], ...] each cabinet's middle in feet from the first corner of the first lot,
     cabinet?: { kw, kwh, w, h, label } } */
function site(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw refuse('The site file is not a JSON object with the site in it.');
  var lonRaw = !blank(raw.lon) ? raw.lon : raw.lng, hasLat = !blank(raw.lat), hasLon = !blank(lonRaw), lat = Number(raw.lat), lon = Number(lonRaw);
  if (hasLat !== hasLon) throw refuse('The site file has one coordinate and not the other. Give both lat and lon, or neither and an address.');
  if (hasLat && (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)))
    throw refuse('lat and lon on the site file are not a place: ' + str(raw.lat) + ', ' + str(lonRaw) + '.');
  var kind = arrangement(raw.kind);
  if (kind && kind !== 'FOM' && kind !== 'BTM') throw refuse('kind on the site file is "' + str(raw.kind) + '". It is FOM or BTM, or left out when it is not on file.');
  if (raw.terms != null && (typeof raw.terms !== 'object' || Array.isArray(raw.terms))) throw refuse('terms on the site file is not an object of the agreement\'s own fields.');
  var terms = {};
  Object.keys(raw.terms || {}).forEach(function (k) { if (!blank(raw.terms[k]) && typeof raw.terms[k] !== 'object') terms[k] = raw.terms[k]; });
  var s = {
    id: str(raw.id), name: str(raw.name), address: str(raw.address), lat: hasLat ? lat : null, lon: hasLon ? lon : null,
    acres: positive(raw, 'acres', 'acres'), owner: str(raw.owner), utility: str(raw.utility), substation: str(raw.substation), apn: str(raw.apn),
    batteryKw: positive(raw, 'batteryKw', 'batteryKw'), batteryKwh: positive(raw, 'batteryKwh', 'batteryKwh'), kind: kind, terms: terms,
    confirmed: raw.confirmed === true, lots: rings(raw, 'lots', 'lots'), buildings: raw.buildings == null ? null : rings(raw, 'buildings', 'buildings'), avoid: rings(raw, 'avoid', 'avoid'), at: null, place: null, cabinet: null
  };
  if (raw.at != null) { if (!Array.isArray(raw.at) || raw.at.length !== 2 || !isFinite(raw.at[0]) || !isFinite(raw.at[1])) throw refuse('at on the site file is not [lon, lat].'); s.at = [Number(raw.at[0]), Number(raw.at[1])]; }
  if (raw.place != null) {
    if (!Array.isArray(raw.place) || raw.place.some(function (p) { return !Array.isArray(p) || !isFinite(p[0]) || !isFinite(p[1]); })) throw refuse('place on the site file is not a list of [x, y] in feet.');
    s.place = raw.place.map(function (p) { return { x: Number(p[0]), y: Number(p[1]), rot: Number(p[2]) || 0 }; });
  }
  if (raw.cabinet != null) { var c = {}; ['kw', 'kwh', 'w', 'h'].forEach(function (k) { c[k] = positive(raw.cabinet, k, 'the cabinet\'s ' + k); if (c[k] == null) throw refuse('The cabinet on the site file needs its kW, kWh, width and depth in feet.'); }); c.label = str(raw.cabinet.label) || CABINET.label; s.cabinet = c; }
  if (!s.address && s.lat == null) throw refuse('The site has no address and no coordinates, so there is nothing to locate.');
  if (!s.name) s.name = s.address || (s.apn ? 'Parcel ' + s.apn : 'Site at ' + s.lat + ', ' + s.lon);
  if (!s.id) s.id = slug(s.name);
  return s;
}
/* what of the site is on file, by its field's own name */
function onFile(s) {
  var f = [];
  if (s.address) f.push('address'); if (s.lat != null) f.push('coordinates'); if (s.acres) f.push('acres'); if (s.owner) f.push('owner of record');
  if (s.apn) f.push('parcel number'); if (s.utility) f.push('utility'); if (s.substation) f.push('substation'); if (s.batteryKw) f.push('battery kW');
  if (s.batteryKwh) f.push('battery kWh'); if (s.kind) f.push('FOM or BTM'); if (Object.keys(s.terms).length) f.push('terms');
  return f;
}

/* One parcel of the land book, as its screen has it. The per-site figure the
   screen carries is the contract's largest battery a site, never a size set
   for this parcel, so it is said and it is not drawn. */
function fromParcel(screen, id) {
  var rows = screen && Array.isArray(screen.rows) ? screen.rows : null, want = str(id).toLowerCase();
  if (!rows) throw refuse('The land book has no screen to read a parcel from. Run the land screen first.');
  var row = rows.filter(function (r) { return r && str(r.id).toLowerCase() === want; })[0];
  if (!row) throw refuse('No parcel "' + str(id) + '" is in the land book\'s screen (' + rows.length + ' parcel' + (rows.length === 1 ? '' : 's') + ' there).');
  var place = list([str(row.county) ? str(row.county).replace(/\s+county$/i, '') + ' County' : '', str(row.state)]);
  var raw = { id: row.id, address: row.address, lat: row.lat, lon: row.lng, acres: row.acres, owner: row.owner, utility: row.utility, substation: row.substation, apn: row.apn };
  raw.name = str(row.address) || ('Parcel ' + (str(row.apn) || str(row.id)) + (place ? ', ' + place : ''));
  var notes = { read: [], gaps: [] }, verdict = str(row.verdict);
  notes.read.push('land book screen' + (str(screen.at) ? ' of ' + str(screen.at).slice(0, 10) : '') + ': parcel ' + str(row.id) + (verdict ? ', verdict ' + verdict : ''));
  if (verdict === 'out') notes.gaps.push('the land book\'s screen puts this parcel OUT' + (Array.isArray(row.reasons) && row.reasons.length ? ': ' + row.reasons.map(str).join('; ') : '') + '. The package was made all the same; read that before it is used.');
  else if (verdict === 'needs-facts') notes.gaps.push('the land book\'s screen says this parcel needs facts' + (Array.isArray(row.missing) && row.missing.length ? ': ' + row.missing.map(str).join(', ') : '') + '.');
  if (Number(row.siteKw) > 0) notes.read.push('the screen\'s per-site figure (' + fmt(Number(row.siteKw)) + ' kW) is the contract\'s largest battery a site, not a size set for this parcel: it is not drawn');
  return { raw: raw, row: row, read: notes.read, gaps: notes.gaps };
}

/* ── the tenant ────────────────────────────────────────────────────── */
/* file: the Mac's agreement file ({ tenants: [{ key, name, attn, email, phone, web, ... }] }); key: who the package is for */
function tenant(file, key) {
  key = str(key);
  if (!key) return null;
  var all = file && Array.isArray(file.tenants) ? file.tenants : null;
  if (!all) throw refuse('The tenants are not on file: the agreement file has no tenants list.');
  var t = all.filter(function (x) { return x && str(x.key).toLowerCase() === key.toLowerCase(); })[0];
  if (!t) throw refuse('No tenant "' + key + '" is on file. The keys on file: ' + (all.map(function (x) { return str(x && x.key); }).filter(Boolean).join(', ') || 'none') + '.');
  if (!str(t.name)) throw refuse('Tenant "' + key + '" has no name on file, and the deck\'s brand is the tenant\'s name and nothing else.');
  return { key: str(t.key), name: str(t.name), legalName: str(t.legalName), attn: str(t.attn), email: str(t.email), phone: str(t.phone), web: str(t.web) };
}

/* ── what the set is asked to draw ─────────────────────────────────── */
/* s: site(); t: tenant() or null. → what is drawn and printed, and what that says of the record */
function plan(s, t) {
  var read = [], gaps = [], notes = [], C = s.cabinet || CABINET, battery = null, tag = 'NO BATTERY SIZED';
  if (s.batteryKw) {
    var kwh = s.batteryKwh, n = Math.max(Math.ceil(s.batteryKw / C.kw - 1e-9), kwh ? Math.ceil(kwh / C.kwh - 1e-9) : 0);
    if (!kwh) { kwh = s.batteryKw * C.kwh / C.kw; gaps.push('battery kWh not on file: drawn at the cabinet\'s own ' + fmt(C.kwh / C.kw) + ' hours, ' + fmt(kwh) + ' kWh.'); }
    battery = { kw: s.batteryKw, kwh: kwh, cabinets: n };
    tag = s.confirmed ? '' : 'PROPOSED SIZE';
    read.push('battery: ' + fmt(s.batteryKw) + ' kW' + (s.batteryKwh ? ' / ' + fmt(s.batteryKwh) + ' kWh' : '') + ', on file for the site; ' + n + ' cabinets of ' + C.kw + ' kW / ' + fmt(C.kwh) + ' kWh, ' + C.w + ' x ' + C.h + ' ft');
    notes.push((s.confirmed ? '' : 'PROPOSED SIZE, NOT CONFIRMED. ') + n + ' CABINETS OF ' + C.kw + ' kW / ' + fmt(C.kwh) + ' kWh' + (n * C.kw > battery.kw + 0.01 || n * C.kwh > kwh + 0.01 ? ', HELD BY THEIR CONTROLS TO ' + fmt(battery.kw) + ' kW / ' + fmt(kwh) + ' kWh' : '') + '.');
    if (!s.confirmed) gaps.push('the size is not confirmed: every sheet is tagged PROPOSED SIZE.');
  } else {
    gaps.push('battery size not on file: the set shows the lot as it stands, tagged NO BATTERY SIZED. No battery is drawn.' + (s.batteryKwh ? ' The ' + fmt(s.batteryKwh) + ' kWh on file is not drawn without its kW.' : ''));
    notes.push('NO BATTERY IS SIZED FOR THIS SITE. THE SET SHOWS THE LOT AS IT STANDS.');
  }
  if (s.kind) { read.push('arrangement: ' + ARRANGEMENT[s.kind].label + ', from the site\'s ' + s.kind + ' mark'); if (battery) notes.push((s.kind === 'BTM' ? 'THE BATTERY CONNECTS BEHIND THE CUSTOMER\'S METER.' : 'THE BATTERY CONNECTS IN FRONT OF THE CUSTOMER\'S METER, ON ITS OWN SERVICE.') + ' THE METER AND THE POINT OF INTERCONNECTION ARE NOT LOCATED YET.'); }
  else gaps.push('FOM or BTM not on file: the set does not name the arrangement.');
  /* a site with no name of its own is the address, and the set's cover prints the name over the address: it is titled by its parcel number instead */
  var name = s.name;
  if (s.address && s.name === s.address) {
    if (s.apn) { name = 'Parcel ' + s.apn; gaps.push('project name not on file: the set is titled by its parcel number.'); }
    else gaps.push('project name not on file: the set is titled by its address, so the cover prints the address twice.');
  }
  return {
    name: name, address: s.address, jobNo: s.id.length <= 24 ? s.id : '', battery: battery, cabinet: C, tag: tag, notes: notes, at: s.at, place: s.place,
    /* the client and the developer are the tenant; the host is the owner of record */
    customer: t ? t.name : '', electrical: { utility: s.utility, apn: s.apn },
    tenPct: { developer: t ? t.name : '', preparedBy: PREPARED_BY, parcelOwner: s.owner },
    read: read, gaps: gaps
  };
}

/* the buildings the drawing was checked against */
function buildingsOf(d) {
  var b = (d && d.buildings) || {}, n = Number(b.count) || 0;
  return { count: n, given: b.given === true, found: n > 0, none: b.read === true && n === 0 };
}

/* the roads, water, pipelines and overhead lines the layout kept off. h: { source, osm, read: { roads, water, pipelines }, on: [{ kind, word, halfFt, names }] } */
var OSM = require('../../api/_lib/osm');
function hazardsOf(h) {
  h = h || {}; var r = h.read || {}, read = [], gaps = [], all = h.on || [], on = all.filter(function (x) { return x.halfFt > 0; }), missing = [['roads', r.roads], ['water', r.water], ['pipelines', r.pipelines]].filter(function (x) { return !x[1]; }).map(function (x) { return x[0]; });
  if (h.source) read.push('kept clear of: ' + (on.length ? on.map(function (x) { return x.word + (x.names.length ? ' (' + x.names.slice(0, 3).join(', ') + ')' : '') + ', ' + x.halfFt + ' ft each side'; }).join('; ') : 'nothing mapped on the lot') + ', from ' + h.source + (h.osm ? '. ' + OSM.CREDIT.line : ''));
  if (missing.length) gaps.push('the map of ' + missing.join(' and ') + ' did not answer: the layout does not know whether any cross the lot. Look at the aerial.');
  else if (!h.osm) gaps.push('OpenStreetMap did not answer: public roads, mapped water and gas transmission lines were read from the government\'s records, which leave out private drives, ponds and local pipes. Look at the aerial.');
  if (on.some(function (x) { return x.kind === 'pipeline'; })) gaps.push('a pipeline is mapped on this lot: its easement is on the title, not on the map. Settle it before the layout is used.');
  if (all.length > on.length) gaps.push('the lot\'s own parking aisles are mapped and the layout does not keep off them: say what parking is lost.');
  return { read: read, gaps: gaps, whole: !missing.length && h.osm === true };
}

/* ── what the finished drawing says of itself ──────────────────────── */
/* d: the drawing's own summary, as scripts/_lib/site-package-drawing.js hands it back:
   { size, sheets: [{ number, title, photo, flat, credit, text }], facts: { kw, kwh, bessCount, equipCount, footSqFt, lotAcres, ... },
     units: [{ key, label, count, w, h, same }], lots: [{ apn, source }], lot: { acres, nearest, nearestFt } | null,
     buildings: { read, count, near, given }, placed: { cabinets, lotFt, buildingFt, given, tried, clearFt } | null, typed: { ... }, errors: [] } */
/* whose photograph a sheet says it prints, by the name of the source; the sheet's own words when it is neither of the two the page asks */
function photoSource(credit) {
  var c = str(credit);
  return /esri/i.test(c) ? 'Esri World Imagery' : /geological survey|national map/i.test(c) ? 'U.S. Geological Survey, The National Map' : c.replace(/\.$/, '');
}
function drawn(s, p, d) {
  var read = [], gaps = [], f = d.facts || {}, sheets = d.sheets || [];
  read.push('drawing: the Omega Maximus 10% design set, ' + sheets.length + ' sheet' + (sheets.length === 1 ? '' : 's') + (d.size ? ', ' + d.size : '') + ', made by the editor\'s own sheet modules');
  var lots = d.lots || [], ids = lots.map(function (l) { return str(l.apn); }).filter(Boolean), L = d.lot || {};
  read.push('lot line' + (lots.length === 1 ? '' : 's') + ': ' + (lots.length && str(lots[0].source) ? str(lots[0].source) : 'the parcel record') + (ids.length ? ', parcel number' + (ids.length === 1 ? ' ' : 's ') + ids.join(', ') : '') + (L.acres ? ', ' + L.acres + ' acres on the record' : '') + '. A tax map, not a survey');
  if (L.nearest) gaps.push('the point is on no lot: the nearest lot' + (L.nearestFt ? ', ' + L.nearestFt + ' ft away,' : '') + ' was drawn. Check that it is the site\'s.');
  (L.missing || []).forEach(function (m) { gaps.push('parcel number ' + m + ' on file was not found on the county\'s map: it is not drawn, so the lot may be larger than shown.'); });
  (L.left || []).forEach(function (m) { gaps.push('parcel ' + m + ' on file does not adjoin the rest of the property: it is not drawn.'); });
  if (!L.byNumber && s.apn && ids.length && !ids.some(function (i) { return s.apn.split(/[,;]/).concat(s.apn).some(function (x) { return digits(x) === digits(i.replace(/, part \d+$/, '')); }); })) gaps.push('the parcel number on file (' + s.apn + ') is not the one the parcel record gives at the point (' + ids.join(', ') + '): the lot drawn may not be the site\'s. The number on file is the one printed.');
  if (f.lotAcres && s.acres && Math.abs(Number(f.lotAcres) - s.acres) > Math.max(0.05, s.acres * 0.1))
    gaps.push('the lot as drawn measures ' + f.lotAcres + ' acres; the record on file says ' + s.acres + '.');
  var b = buildingsOf(d), pl = d.placed;
  if (b.given) read.push('buildings: ' + b.count + ' outline' + (b.count === 1 ? '' : 's') + ' on the site file');
  else if (b.found) read.push('buildings: ' + b.count + ' on or beside the lot, FEMA USA Structures');
  else if (b.none) gaps.push('buildings: FEMA\'s record has none on this lot. Look at the aerial: the record misses new and small buildings.');
  else gaps.push('buildings: the record did not answer, so the layout was checked against the lot line alone. Look at the aerial before the drawing is used.');
  if (pl) {
    var hz = hazardsOf(d.hazards); read = read.concat(hz.read); gaps = gaps.concat(hz.gaps);
    read.push('placement: ' + pl.cabinets + ' cabinets, ' + (pl.given ? 'where the site file puts them' : 'laid out by rule in double rows') + ', ' + pl.lotFt + ' ft from the lot line' + (pl.buildingFt != null ? ' and ' + pl.buildingFt + ' ft from the nearest building on record' : '') + ', measured');
    var full = (pl.tried || []).filter(function (x) { return x.clearFt === pl.clearFt; })[0];
    if (full) read.push('room: ' + fmt(full.fit) + ' cabinets fit at ' + full.clearFt + ' ft clear, in double rows with aisles');
    if (Math.min(pl.lotFt, pl.buildingFt == null ? 1e9 : pl.buildingFt) < 9.95) gaps.push('the cabinets stand closer than 10 ft to the lot line or a building: the fire marshal must accept it.');
    gaps.push('parking, private drives that no map shows, doors, trees, slopes, easements and setbacks are not read. Look at the site layout sheet before it is used, and give the spot (at) to move it.');
  }
  /* the battery drawn against the battery on file */
  if (s.batteryKw && Number(f.kw) && (Math.abs(s.batteryKw - Number(f.kw)) > 0.5 || (s.batteryKwh && Math.abs(s.batteryKwh - Number(f.kwh)) > 0.5)))
    gaps.push('the battery on file is ' + fmt(s.batteryKw) + ' kW' + (s.batteryKwh ? ' / ' + fmt(s.batteryKwh) + ' kWh' : '') + '; the sheets say ' + fmt(f.kw) + ' kW / ' + fmt(f.kwh) + ' kWh.');
  var numbers = function (l) { return l.map(function (x) { return x.number; }).join(', '); };
  var without = sheets.filter(function (x) { return x.wantsPhoto && !x.photo; }), flat = sheets.filter(function (x) { return x.photo && x.flat; }), withPhoto = sheets.filter(function (x) { return x.photo && !x.flat; });
  /* each sheet's photograph by the source the sheet itself credits */
  if (withPhoto.length) {
    var by = [], at = {};
    withPhoto.forEach(function (x) { var src = photoSource(x.credit) || 'source not read off the sheet'; if (at[src] == null) { at[src] = by.length; by.push({ src: src, list: [] }); } by[at[src]].list.push(x); });
    read.push('aerial photograph: ' + by.map(function (g) { return g.src + ' (' + numbers(g.list) + ')'; }).join('; '));
    if (withPhoto.some(function (x) { return !photoSource(x.credit); })) gaps.push('the credit of the photograph on ' + numbers(withPhoto.filter(function (x) { return !photoSource(x.credit); })) + ' could not be read off the sheet: check it there before the drawing is used.');
  }
  if (without.length) gaps.push('no aerial photograph answered for ' + numbers(without) + ': the sheet says so.');
  if (flat.length) gaps.push('the photo service answered ' + numbers(flat) + ' with a blank picture (it has nothing at that scale): ' + (flat.length === 1 ? 'the sheet shows the linework alone and still prints' : 'those sheets show the linework alone and still print') + ' the imagery credit.');
  /* the lettering: every piece of text on every sheet, measured where the browser drew it (the driver's lettering()) */
  var measured = sheets.filter(function (x) { return x.text; }), pieces = 0, faults = 0;
  var some = function (l) { return l.slice(0, 3).map(function (x) { return '"' + str(x) + '"'; }).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : ''); };
  measured.forEach(function (x) {
    var t = x.text, over = t.over || [], struck = t.struck || [], out = t.out || [], said = [];
    pieces += Number(t.n) || 0;
    if (over.length) said.push('text is printed over text in ' + over.length + ' place' + (over.length === 1 ? '' : 's') + ' (' + some(over) + ')');
    if (struck.length) said.push('a line runs through ' + struck.length + ' piece' + (struck.length === 1 ? '' : 's') + ' of text, or the text runs out of its box (' + some(struck) + ')');
    if (out.length) said.push(out.length + ' piece' + (out.length === 1 ? '' : 's') + ' of text run' + (out.length === 1 ? 's' : '') + ' off the sheet (' + some(out) + ')');
    if (said.length) { faults++; gaps.push('lettering on ' + x.number + ': ' + said.join('; ') + '. Look at the sheet before the drawing is used.'); }
  });
  if (sheets.length && measured.length < sheets.length) gaps.push('the lettering of ' + numbers(sheets.filter(function (x) { return !x.text; })) + ' was not measured.');
  else if (sheets.length && !faults) read.push('lettering: all ' + fmt(pieces) + ' pieces of text on the ' + sheets.length + ' sheets, measured as drawn: none is printed over another, struck through by a line or off its sheet');
  /* a label with no clear place is left off by the set, never printed over something: the set says which */
  [['site', /SITE LAYOUT/], ['bess', /BESS LAYOUT/]].forEach(function (k) {
    var off = ((d.lettering || {})[k[0]] || {}).off || [], sh = sheets.filter(function (x) { return k[1].test(x.title); })[0];
    if (off.length) gaps.push((sh ? sh.number : 'a layout sheet') + ' had no clear place for ' + off.length + ' label' + (off.length === 1 ? '' : 's') + ' (' + some(off) + '): ' + (off.length === 1 ? 'it was' : 'they were') + ' left off rather than printed over something.');
  });
  var mk = d.marked, turned = !!(pl && pl.turned);
  if (mk && (d.units || []).length && !turned && (!mk.site || !mk.bess)) gaps.push('the units could not be matched on the ' + (!mk.site && !mk.bess ? 'layout sheets' : !mk.site ? 'site layout sheet' : 'equipment layout sheet') + ', so the deck points at nothing there.');
  var typed = d.typed || {}, not = [];
  if (!typed.utility) not.push('utility'); if (!typed.apn) not.push('parcel number'); if (!typed.parcelOwner) not.push('parcel owner or host'); if (!typed.developer) not.push('developer'); if (!typed.address) not.push('address');
  if (not.length) gaps.push('not on file, so the set prints "Not on the project": ' + not.join(', ') + '.');
  gaps.push('the set\'s other fields (EPC, approved by, meter numbers, code editions, climate and loads) are not on file: each prints "Not on the project". The battery units on each meter and the protection settings are not on file either, so the single-line shows one system and no settings table.');
  (d.errors || []).forEach(function (e) { gaps.push('the sheets reported an error while drawing: ' + str(e)); });
  return { read: read, gaps: gaps };
}

/* ── the owner pitch deck: its content ─────────────────────────────── */
var PLAIN = {
  bess: ['battery storage cabinet', 'an outdoor cabinet that holds the batteries'],
  transformer: ['transformer', 'matches the system\'s voltage to the utility\'s line'],
  disco: ['AC disconnect', 'a switch that isolates the system'],
  panel: ['switchgear', 'the system\'s main electrical panel'],
  meter: ['revenue meter', 'measures the energy in and out'],
  poi: ['point of interconnection', 'where the system ties to the utility\'s line'],
  pcs: ['inverter', 'converts between the batteries and the grid']
};
/* the lease terms a deck may print: the agreement form's own fields, in plain words, each with its unit */
var TERM_LINES = [
  ['termOption', 'Term', ''], ['baseAnnualRent', 'Base annual rent', '$ a year'], ['ratePerSqFt', 'Ground lease rate', '$ per sq ft a year'],
  ['footprintSqFt', 'Project site footprint', 'sq ft'], ['escalationPct', 'Annual escalation', '%'], ['years11to20', 'Later-year performance terms', ''],
  ['btmFixedFee', 'Fixed annual host fee', '$ a year'], ['btmSharePct', 'Share of net demand and energy savings', '%'],
  ['computeAnnualFee', 'Compute incremental annual fee', '$ a year'], ['computePerSqFt', 'Compute fee', '$ per sq ft']
];
var PLAIN_TERMS = [['rent', 'Rent'], ['term', 'Term'], ['escalator', 'Escalator']];
var FILL_TERMS = ['Rent', 'Term', 'Escalator'];
/* The arrangement, said to an owner the way Thomas puts it: front of the meter is a lease payment for the space and
   nothing else for the owner to do; behind the meter may also lower the owner's own utility bill, and we still lease
   the space. Words only. A rent or a saving is a figure, and a figure is the site's terms' to give. */
var ARRANGEMENT = {
  FOM: { label: 'Front of the meter', build: 'the system connects to the utility\'s line on its own meter',
    receive: 'A lease payment for the space the system stands on, and nothing else for you to do.',
    said: 'a lease payment for the space and nothing else for the owner to do',
    more: '"Nothing else to do" is about the system once it stands: what is asked of the owner before the lease is on "What we need from you".' },
  BTM: { label: 'Behind the meter', build: 'the system connects on the property\'s side of the utility meter',
    receive: 'We lease the space the system stands on, and the system may also lower your own utility bill.',
    said: 'it may also lower the owner\'s own utility bill, and we still lease the space',
    more: 'No saving is promised.' }
};
function termLines(terms) {
  var printed = HA.values(terms), lines = [], used = {}, by = {};
  HA.FIELDS.forEach(function (f) { by[f.key] = f; });
  TERM_LINES.forEach(function (r) {
    var k = r[0], v = printed[k];
    if (blank(terms[k]) || blank(v)) return;      /* only what was typed: the agreement's own worked-out rent is not a line here */
    used[k] = 1;
    if (by[k].words) v = by[k].words[v] || v;
    lines.push({ label: r[1], value: r[2].charAt(0) === '$' ? '$' + v + r[2].slice(1) : r[2] === '%' ? v + '%' : r[2] ? v + ' ' + r[2] : v });
  });
  PLAIN_TERMS.forEach(function (r) { if (!blank(terms[r[0]])) { used[r[0]] = 1; lines.push({ label: r[1], value: str(terms[r[0]]) }); } });
  return { lines: lines, unused: Object.keys(terms).filter(function (k) { return !used[k]; }) };
}

/* s: site(); t: tenant() (required); d: the drawing's summary, or null when none was made;
   o: { at: 'YYYY-MM-DD', siteFrom: where the site was read, tenantFrom: where the tenant was read, pictures: { site: { system }, bess: { marks } } }
   → { title, brand, footer, slides: [{ key, title, blocks, picture, caption, marker, keyed, notes }], gaps }
   blocks: { t: 'fact', label, value } | { t: 'bullet', text, n } | { t: 'para', text } | { t: 'mark', text } | { t: 'fill', label } | { t: 'todo', text }
   marker: the words on the box that marks the system on the site picture, when the picture carries where it is;
   keyed: the unit lines (n) are tagged with the same numbers as the equipment picture's marks */
function deck(s, t, d, o) {
  if (!t || !str(t.name)) throw refuse(NO_TENANT);
  o = o || {};
  var f = (d && d.facts) || {}, pics = o.pictures || {}, gaps = [], slides = [], when = longDay(o.at || dayOf());
  var siteFrom = str(o.siteFrom) || 'the site file', tenantFrom = str(o.tenantFrom) || 'the tenant\'s file';
  function slide(key, title, blocks, notes, extra) { var x = Object.assign({ key: key, title: title, blocks: blocks, notes: notes }, extra || {}); slides.push(x); return x; }
  function contact(blocks, missing) {
    [['Contact', t.attn, 'contact name'], ['Email', t.email, 'email'], ['Phone', t.phone, 'phone'], ['Web', t.web, 'web address']].forEach(function (r) {
      if (r[1]) blocks.push({ t: 'fact', label: r[0], value: r[1] }); else { blocks.push({ t: 'fill', label: r[0] }); missing.push(r[2]); }
    });
  }

  /* cover */
  var owner = s.owner || OWNER_UNKNOWN;
  slide('cover', 'Battery energy storage on your property', [], [
    'Read: the tenant\'s name from ' + tenantFrom + '; the address from ' + siteFrom + '; the date is the day this draft was made.',
    s.owner ? 'Read: the owner of record from ' + siteFrom + ', printed as the record has it. Check the name and how the owner is addressed.' : 'Missing: the owner of record is not on file, so the cover says "' + OWNER_UNKNOWN + '".',
    'This deck is a draft. First contact with an owner is Thomas\'s approval.'
  ], { brand: t.name, place: s.address || s.name, preparedFor: 'Prepared for ' + owner, date: when, draft: 'DRAFT' });
  if (!s.owner) gaps.push('owner of record not on file: the deck is prepared for "' + OWNER_UNKNOWN + '".');

  /* who we are */
  var who = [{ t: 'fact', label: 'Company', value: t.name }], whoMissing = [];
  if (t.legalName && t.legalName !== t.name) who.push({ t: 'fact', label: 'Legal name', value: t.legalName });
  contact(who, whoMissing);
  who.push({ t: 'todo', text: 'To write (Thomas): who we are, in our own words. Nothing about the company is on file beyond its name and contact.' });
  slide('who', 'Who we are', who, [
    'Read: the company, contact and web lines are from ' + tenantFrom + ', and nothing else is.',
    whoMissing.length ? 'Missing from the tenant\'s file: ' + whoMissing.join(', ') + '. Each is a blank line to fill.' : 'Nothing is missing from the tenant\'s contact lines.',
    'To write: any description of the company. No history, project count or capacity built is on file, so none is claimed.'
  ]);
  if (whoMissing.length) gaps.push('the tenant\'s ' + whoMissing.join(', ') + ' ' + (whoMissing.length === 1 ? 'is not on file: a blank line' : 'are not on file: blank lines') + ' on the deck.');
  gaps.push('who we are: only the tenant\'s name, contact and web are on file; the rest is a marked line for Thomas to write.');

  /* your property */
  var prop = [], propNotes = [], apn = s.apn || (d && d.lots || []).map(function (l) { return str(l.apn); }).filter(Boolean).join(', ');
  if (s.address) prop.push({ t: 'fact', label: 'Address', value: s.address });
  if (apn) prop.push({ t: 'fact', label: 'Parcel number', value: apn });
  if (s.acres) { prop.push({ t: 'fact', label: 'Lot', value: s.acres + ' acres, on the record' }); propNotes.push('Read: the acres from ' + siteFrom + '.'); }
  else if (f.lotAcres) { prop.push({ t: 'fact', label: 'Lot', value: f.lotAcres + ' acres, measured from the parcel line as drawn' }); propNotes.push('Read: the acres are measured from the lot line on the drawing (the parcel record, a tax map and not a survey).'); }
  else { prop.push({ t: 'fill', label: 'Lot (acres)' }); propNotes.push('Missing: the lot\'s acres are not on file and no lot line is drawn.'); gaps.push('acres not on file and no lot line drawn: a blank line on the deck.'); }
  if (d && f.footSqFt) { prop.push({ t: 'fact', label: 'Equipment as drawn', value: fmt(Number(f.footSqFt)) + ' sq ft of equipment pads' }); propNotes.push('Read: the equipment footprint is the drawing\'s own figure, the pads only. It is the concept\'s, not a sized system\'s land take, and the leased area is the agreement\'s to set.'); }
  if (!d) { prop.push({ t: 'todo', text: 'To add: the aerial and the layout. No drawing was made for this deck.' }); propNotes.push('Missing: no drawing was made in this run, so there is no aerial and no figure from it.'); gaps.push('no drawing in this run: the deck has no aerial and no figure from the drawing.'); }
  else if (!d.placed) { prop.push({ t: 'todo', text: 'To review: where the system would stand. No battery is sized or drawn yet.' }); propNotes.push('Missing: a battery size, so no system is drawn on the lot.'); }
  else {
    var bd = buildingsOf(d), checked = bd.found || bd.none;
    prop.push({ t: 'para', text: 'The layout shows where the system could stand on the lot' + (bd.found ? ', off the buildings on record' : '') + '. Its place is a concept and can move.' });
    propNotes.push(checked ? 'Read: the layout was measured against the parcel line and ' + (bd.found ? 'the building footprints on record' : 'building footprints, of which the record has none here') + '. It knows nothing of parking, trees, slopes, setbacks, easements or access: look at the aerial.'
      : 'Missing: the building footprints did not answer, so the placement was checked against the parcel line alone. Look at the aerial.');
  }
  var marker = d && pics.site && pics.site.system ? 'System, as drawn' : '';
  /* the photograph is credited in the words its own sheet prints; the picture is cut from the plan, so the caption has to carry them */
  var credit = d && d.photoOnSite ? str(d.siteCredit) : '';
  var cap1 = !d ? '' : pics.site ? 'Concept layout' + (d.photoOnSite ? ' on the aerial photograph' : '') + '.' + (marker ? ' The box marks where the system stands on the drawing.' : '') + ' The lot line is the county parcel record, a tax map and not a survey.' +
    (d.photoOnSite ? (credit ? ' Aerial: ' + credit.replace(/\.$/, '') + '.' : ' The aerial is credited on the drawing\'s site layout sheet.') : '') : '';
  if (d && pics.site && d.photoOnSite && !credit) gaps.push('the aerial\'s credit could not be read off the site layout sheet: put it on the deck\'s caption before the deck is used.');
  if (d && !pics.site) { propNotes.push('Missing: the picture of the site layout sheet.'); gaps.push('the site layout picture is missing from the deck.'); }
  else if (d && !d.photoOnSite) propNotes.push('Missing: the aerial photograph did not answer, so the layout is on blank ground.');
  if (d && pics.site) propNotes.push('Read: the picture is the plan from the drawing\'s own site layout sheet' + (d.siteSheet ? ' (' + d.siteSheet + ')' : '') + '.');
  if (d && pics.site && !marker) propNotes.push('Missing: a mark on the picture for where the system stands. The units could not be matched on the sheet, so nothing is pointed at.');
  slide('property', 'Your property', prop, propNotes, { picture: pics.site ? 'site' : '', caption: cap1, marker: marker });

  /* what we would build */
  var build = [], buildNotes = [], sizeOnFile = !!(s.batteryKw && s.batteryKwh && d && Math.abs(Number(f.kw) - s.batteryKw) < 0.51 && Math.abs(Number(f.kwh) - s.batteryKwh) < 0.51);
  if (d && (d.units || []).length) {
    d.units.forEach(function (u, i) { var w = PLAIN[u.key]; build.push({ t: 'bullet', n: i + 1, text: u.count + ' × ' + (w ? w[0] + ': ' + w[1] : str(u.label)) }); });
    buildNotes.push('Read: the units are the ones on the drawing, in its order, described in plain words. No performance, noise or safety figure is on file, so none is given.');
  } else { build.push({ t: 'todo', text: 'To add: the units, from the drawing.' }); buildNotes.push(d ? 'Missing: no battery is sized, so none is drawn and no unit is listed.' : 'Missing: no drawing was made in this run, so the units are not listed.'); }
  if (sizeOnFile) { build.push({ t: 'fact', label: s.confirmed ? 'Battery size' : 'Battery size (proposed)', value: fmt(f.kw) + ' kW / ' + fmt(f.kwh) + ' kWh' }); buildNotes.push('Read: the battery size is on file for the site and is the size drawn.' + (s.confirmed ? '' : ' It is proposed: nobody has confirmed it.')); }
  else {
    build.push({ t: 'fill', label: 'Battery size' });
    buildNotes.push('Missing: a battery size ' + (s.batteryKw ? 'that is on file in full and drawn as filed' : 'on file') + '. The drawing shows ' + (d && f.kw ? fmt(f.kw) + ' kW / ' + fmt(f.kwh) + ' kWh, which is not the figure on file' : 'none') + ', so the deck leaves the line blank.');
    gaps.push('battery size not on file in full: a blank line on the deck.');
  }
  var arr = ARRANGEMENT[s.kind] || null;
  if (arr) build.push({ t: 'fact', label: 'Arrangement', value: arr.label + ': ' + arr.build });
  else buildNotes.push('Missing: FOM or BTM is not on file, so the arrangement is not named.');
  build.push({ t: 'para', text: 'The final equipment, its size and where it stands follow the engineering design and the utility\'s review.' });
  if (d && pics.bess) buildNotes.push('Read: the picture is the plan from the drawing\'s own layout sheet' + (d.bessSheet ? ' (' + d.bessSheet + ')' : '') + '.');
  var keyed = !!(d && pics.bess && (pics.bess.marks || []).length && pics.bess.marks.length === (d.units || []).length);
  slide('build', 'What we would build', build, buildNotes, { picture: pics.bess ? 'bess' : '', keyed: keyed, caption: pics.bess ? 'The equipment as drawn, to scale. North is up.' + (keyed ? ' The numbered tags match the list.' : '') : '' });

  /* what you receive */
  var tl = termLines(s.terms), recv = [], recvNotes = [];
  /* which arrangement it is, in plain words, when the site is marked; a site with no mark is told neither */
  if (arr) {
    recv.push({ t: 'fact', label: arr.label, value: arr.receive });
    recvNotes.push('Read: the site is marked ' + s.kind + ' in ' + siteFrom + '. ' + arr.label + ' is said the way Thomas puts it: ' + arr.said + '. No figure is given unless it is in the site\'s terms. ' + arr.more);
  }
  if (tl.lines.length) {
    recv.push({ t: 'mark', text: 'Proposed, subject to the signed agreement' });
    tl.lines.forEach(function (l) { recv.push({ t: 'fact', label: l.label + ' (proposed)', value: l.value }); });
    recvNotes.push('Read: every figure here is from the site\'s terms in ' + siteFrom + ', printed as typed. Any number is Thomas\'s approval before it reaches an owner.');
    if (tl.unused.length) { recvNotes.push('Not printed: ' + tl.unused.join(', ') + '.'); gaps.push('terms on file that the deck does not print: ' + tl.unused.join(', ') + '.'); }
  } else {
    FILL_TERMS.forEach(function (l) { recv.push({ t: 'fill', label: l }); });
    recv.push({ t: 'todo', text: 'To fill (Thomas): the lease terms. None are on file for this site.' });
    recvNotes.push('Missing: the site\'s terms are not on file, so rent, term and escalator are blank lines. No figure is suggested.');
    gaps.push('lease terms not on file: blank lines on "What you receive".');
  }
  recv.push({ t: 'para', text: 'The signed agreement governs. Nothing on this page is an offer.' });
  slide('receive', 'What you receive', recv, recvNotes);

  /* how it works */
  slide('how', 'How it works', [
    { t: 'bullet', text: 'Letter of intent: a short letter that sets out the main terms we intend to agree.' },
    { t: 'bullet', text: 'Diligence: we study the site, its title and survey, and what the utility can connect.' },
    { t: 'bullet', text: 'Lease: we sign the site host agreement, which sets the rent, the term and each side\'s duties.' },
    { t: 'bullet', text: 'Permits and interconnection: we apply for the local permits and for the utility\'s approval to connect.' },
    { t: 'bullet', text: 'Construction: the system is built.' },
    { t: 'bullet', text: 'Operation: the system runs through the term, and rent is paid as the agreement sets out.' }
  ], ['Read: nothing. These are the steps in order, in plain words.', 'Missing: how long each step takes. No duration is on file, so none is given.']);

  /* what we need from you */
  slide('need', 'What we need from you', [
    { t: 'bullet', text: 'A letter of authorization, so that the utility can be asked what it can connect at your property.' },
    { t: 'bullet', text: 'Access for a site survey.' },
    { t: 'bullet', text: 'A signed letter of intent.' }
  ], ['Read: nothing. These are the three things asked of the owner.', 'A request to the utility is Thomas\'s approval, as is the letter of intent\'s every figure.']);

  /* next step and contact */
  var next = [{ t: 'para', text: 'The next step is a conversation: your questions first, then the letter of intent.' }, { t: 'fact', label: 'Company', value: t.name }], nextMissing = [];
  contact(next, nextMissing);
  slide('next', 'Next step and contact', next, ['Read: the contact lines are from ' + tenantFrom + '.', nextMissing.length ? 'Missing from the tenant\'s file: ' + nextMissing.join(', ') + '.' : 'Nothing is missing from the contact lines.']);

  return { title: 'Owner pitch - DRAFT', brand: t.name, footer: FOOTER, date: when, slides: slides, gaps: gaps };
}

/* every word a deck's content carries, for a reader that checks it; face: only what a slide shows, the speaker notes left out */
function wordsOf(model, face) {
  var out = [model.title, model.brand, model.footer, model.date];
  (model.slides || []).forEach(function (x) {
    out.push(x.title, x.brand, x.place, x.preparedFor, x.date, x.draft, x.caption, x.marker);
    (x.blocks || []).forEach(function (b) { out.push(b.label, b.value, b.text); });
    if (!face) (x.notes || []).forEach(function (n) { out.push(n); });
  });
  return out.filter(function (v) { return v != null && v !== ''; }).map(String);
}

/* ── the folder's package.json ─────────────────────────────────────── */
function manifest(x) {
  return { ok: true, at: x.at, status: 'draft', approvals: APPROVALS.slice(), dir: x.dir, site: { id: x.site.id, name: x.site.name, address: x.site.address },
    tenant: x.tenant || '', placed: x.placed || undefined, files: x.files, read: x.read, gaps: x.gaps };
}
function folder(s, day) { return day + '-' + slug(s.name || s.address || s.id); }

module.exports = { hazardsOf: hazardsOf, CABINET: CABINET, site: site, onFile: onFile, fromParcel: fromParcel, tenant: tenant, plan: plan, drawn: drawn, deck: deck, wordsOf: wordsOf, termLines: termLines, manifest: manifest, folder: folder,
  refuse: refuse, slug: slug, fmt: fmt, dayOf: dayOf, longDay: longDay, str: str, APPROVALS: APPROVALS, FOOTER: FOOTER, NAMES: NAMES, NO_TENANT: NO_TENANT, OWNER_UNKNOWN: OWNER_UNKNOWN };
