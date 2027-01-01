/* scripts/_lib/land-screen.js — the land desk's screen, pure.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   One rule for "is this parcel worth a landman's time for a front-of-meter
   battery under a capacity contract": the contract's own terms (which PJM
   zones it buys in, the largest battery it takes per site, how long site
   control must run) come from a TERMS file the caller hands in, never from
   this repository: a counterparty's agreement is its confidential document.
   What is here is the arithmetic and the words.

   The verdict words are the only ones:
     screen-pass   every screened fact is on the record and inside the terms
     needs-facts   a fact the screen needs is blank; `missing` names each
     out           a fact on the record puts it outside; `reasons` says which
   Nothing is ever "qualified": a pass is a parcel worth calling the owner
   about. Interconnection capacity is the utility's to say and is not judged
   here. A blank is a blank: no fact is defaulted.

   USABLE GROUND is asked only when the terms carry `screen.minUsableAcres`
   (Thomas, 2026-12-29: "... looks for FOM projects and finds parcles that has
   at least .25 acre of usable land ..."). It is the lot's ground clear of the
   lot line and of the buildings, as the power check's --space measured it
   (scripts/land-power.js) or a person wrote it: the sheet's usableAcres. A
   lot's total acreage is another fact and never stands in for it. Terms
   without the threshold screen exactly as they did before it existed. */
'use strict';

var EARTH_MI = 3958.7613;
function rad(d) { return d * Math.PI / 180; }
function miles(aLat, aLng, bLat, bLng) {
  var dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_MI * Math.asin(Math.min(1, Math.sqrt(h)));
}
function num(v) { if (v == null || v === '') return null; var n = Number(String(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) && String(v).replace(/[^0-9]/g, '') !== '' ? n : null; }
function str(v) { return v == null ? '' : String(v).trim(); }

/* The serving utility names its PJM transmission zone only where the utility
   IS the zone's own company. A co-op or a city inside a zone is left blank:
   the desk records the zone with its source, or the row needs the fact. */
var UTILITY_ZONE = [
  { re: /comed|commonwealth edison/i, zone: 'COMED' },
  { re: /dominion energy (virginia|north carolina)|virginia electric (and|&) power/i, zone: 'DOM' },
  { re: /\baep\b|american electric power|appalachian power|indiana michigan power|kentucky power|kingsport power|wheeling power|ohio power/i, zone: 'AEP' }
];
function zoneKey(v) {
  var s = str(v).toUpperCase().replace(/[^A-Z]/g, '');
  if (!s) return '';
  if (s === 'COMED' || s === 'CE') return 'COMED';
  if (s === 'DOM' || s === 'DOMINION') return 'DOM';
  if (s === 'AEP') return 'AEP';
  return s;
}
function zoneOf(row) {
  var z = zoneKey(row.pjmZone);
  if (z) return { zone: z, basis: 'recorded' };
  var u = str(row.utility);
  for (var i = 0; i < UTILITY_ZONE.length; i++) if (UTILITY_ZONE[i].re.test(u)) return { zone: UTILITY_ZONE[i].zone, basis: 'utility' };
  return { zone: '', basis: '' };
}

/* The screening assumptions are the desk's, changeable in the terms file
   (`screen`), and every output says they are assumptions. */
var SCREEN_DEFAULTS = { minAcres: 2, maxSubstationMiles: 1, floodOut: ['AE', 'A', 'AO', 'AH', 'VE', 'V', 'FLOODWAY'] };

function cleanTerms(t) {
  t = t || {};
  var zones = (t.zones || []).map(zoneKey).filter(Boolean);
  var s = t.screen || {};
  var out = {
    contract: str(t.contract),
    zones: zones,
    maxIcapKw: num(t.maxIcapKw),
    leaseThrough: t.leaseThrough || {},
    caps: t.caps || {},
    screen: {
      minAcres: num(s.minAcres) != null ? num(s.minAcres) : SCREEN_DEFAULTS.minAcres,
      maxSubstationMiles: num(s.maxSubstationMiles) != null ? num(s.maxSubstationMiles) : SCREEN_DEFAULTS.maxSubstationMiles,
      floodOut: (s.floodOut || SCREEN_DEFAULTS.floodOut).map(function (x) { return str(x).toUpperCase(); }),
      /* the battery the desk wants the utility's PUBLISHED capacity to cover; blank is "not asked", never a default */
      minSiteKw: num(s.minSiteKw)
    }
  };
  /* the clear ground a parcel must have (acres). On the terms only when the terms file carries it: absent is
     "not asked", and terms that never named it are the terms they were, key for key */
  var usable = num(s.minUsableAcres);
  if (usable != null) out.screen.minUsableAcres = usable;
  return out;
}

function screenRow(row, terms) {
  var T = terms, missing = [], reasons = [];
  var z = zoneOf(row);
  if (!z.zone) missing.push('PJM zone (record it with its source, or the serving utility)');
  else if (T.zones.length && T.zones.indexOf(z.zone) < 0) reasons.push('zone ' + z.zone + ' is not one the contract buys in');

  var acres = num(row.acres);
  if (acres == null) missing.push('acreage');
  else if (acres < T.screen.minAcres) reasons.push(acres + ' ac is under the ' + T.screen.minAcres + ' ac screen');

  /* USABLE GROUND (Thomas, 2026-12-29: "... finds parcles that has at least .25 acre of usable land ..."), only
     when the terms ask for it. The figure is the sheet's usableAcres: the lot's ground clear of the lot line and
     of the buildings, as the power check measured it or a person wrote it. A blank is a missing fact and is
     named; the acreage above is the size of the whole lot, a different fact, and never answers for it. */
  var asksUsable = T.screen.minUsableAcres != null, usable = asksUsable ? num(row.usableAcres) : null;
  if (asksUsable) {
    if (usable == null) missing.push('usable ground: the lot’s clear ground has not been measured (run the power check with --space; where a lot could not be read, power.json says why)');
    else if (usable < T.screen.minUsableAcres) reasons.push(usable + ' ac of usable ground is under the ' + T.screen.minUsableAcres + ' ac screen');
  }

  var lat = num(row.lat), lng = num(row.lng), sLat = num(row.subLat), sLng = num(row.subLng), dist = null;
  if (lat == null || lng == null) missing.push('parcel coordinates');
  if (!str(row.substation) || sLat == null || sLng == null) missing.push('nearest substation with coordinates');
  if (lat != null && lng != null && sLat != null && sLng != null) {
    dist = Math.round(miles(lat, lng, sLat, sLng) * 100) / 100;
    if (dist > T.screen.maxSubstationMiles) reasons.push(dist + ' mi to ' + str(row.substation) + ' is over the ' + T.screen.maxSubstationMiles + ' mi screen');
  }

  var flood = str(row.floodZone).toUpperCase();
  if (!flood) missing.push('FEMA flood zone');
  else if (T.screen.floodOut.indexOf(flood) >= 0) reasons.push('FEMA zone ' + flood);

  if (!str(row.zoning)) missing.push('zoning');
  var owner = str(row.owner);
  if (!owner) missing.push('owner of record');
  if (owner && !str(row.ownerMailing)) missing.push('owner mailing address');

  /* POWER, as the power check recorded it (scripts/land-power.js): the utility's own published figure for a
     battery at this point, where it publishes one. It orders the list and is said in words; it is never a
     verdict, because a hosting-capacity map is a screening figure and the utility's study is the answer. */
  var hostKw = num(row.hostingKw), power = { checked: !!str(row.powerAt), word: '', rank: 1 };
  /* which side the figure is on, said where a battery is sized on the load side (land-power.js, 2026-12-29) */
  var pub = hostKw == null ? '' : 'published ' + Math.round(hostKw) + ' kW' + (str(row.hostingSide) === 'load' ? ' on the load side' : '');
  if (!power.checked) power.word = 'power not checked';
  else if (hostKw == null) power.word = str(row.hostingNote) ? 'no published figure read' : 'no published figure';
  else if (T.screen.minSiteKw == null) power.word = pub;
  else if (hostKw >= T.screen.minSiteKw) { power.word = pub + ' covers ' + T.screen.minSiteKw + ' kW'; power.rank = 0; }
  else { power.word = pub + ' is under ' + T.screen.minSiteKw + ' kW (a study decides)'; power.rank = 2; }

  var verdict = reasons.length ? 'out' : (missing.length ? 'needs-facts' : 'screen-pass');
  var through = z.zone && T.leaseThrough[z.zone] ? str(T.leaseThrough[z.zone]) : '';
  var out = {
    id: str(row.id), address: str(row.address), county: str(row.county), state: str(row.state), apn: str(row.apn),
    zone: z.zone, zoneBasis: z.basis, acres: acres, substation: str(row.substation), subKv: num(row.subKv), substationMiles: dist,
    floodZone: flood, zoning: str(row.zoning), owner: owner, ownerMailing: str(row.ownerMailing), utility: str(row.utility),
    landUse: str(row.landUse), lat: lat, lng: lng,
    hostingKw: hostKw, hostingSide: str(row.hostingSide), hostingAsOf: str(row.hostingAsOf), hostingNote: str(row.hostingNote),
    utilityNote: str(row.utilityNote), powerAt: str(row.powerAt), power: power.word, powerRank: power.rank,
    verdict: verdict, reasons: reasons, missing: missing,
    siteKw: verdict === 'out' ? 0 : (T.maxIcapKw || null),
    leaseThrough: through, source: str(row.source)
  };
  /* the figure, its sentence and its time ride the row only when the question was asked: a screen that does not
     ask it writes the rows it always wrote */
  if (asksUsable) { out.usableAcres = usable; out.usableNote = str(row.usableNote); out.usableAt = str(row.usableAt); }
  return out;
}

function rank(a, b) {
  var order = { 'screen-pass': 0, 'needs-facts': 1, 'out': 2 };
  if (order[a.verdict] !== order[b.verdict]) return order[a.verdict] - order[b.verdict];
  if (a.missing.length !== b.missing.length) return a.missing.length - b.missing.length;
  if (a.powerRank !== b.powerRank) return a.powerRank - b.powerRank;
  var da = a.substationMiles == null ? 1e9 : a.substationMiles, db = b.substationMiles == null ? 1e9 : b.substationMiles;
  if (da !== db) return da - db;
  return (b.acres || 0) - (a.acres || 0);
}

function screen(rows, termsIn) {
  var T = cleanTerms(termsIn);
  var out = (rows || []).map(function (r) { return screenRow(r, T); }).sort(rank);
  var byZone = {};
  out.forEach(function (r) {
    var k = r.zone || 'unknown';
    var z = byZone[k] || (byZone[k] = { zone: k, pass: 0, needsFacts: 0, out: 0, passKw: 0, capKw: T.caps[k] != null ? num(T.caps[k]) : null });
    if (r.verdict === 'screen-pass') { z.pass++; z.passKw += r.siteKw || 0; }
    else if (r.verdict === 'needs-facts') z.needsFacts++;
    else z.out++;
  });
  return { terms: T, rows: out, zones: Object.keys(byZone).sort().map(function (k) { return byZone[k]; }) };
}

/* A small CSV reader and writer: quoted cells, doubled quotes, CRLF. */
/* the cells as they stand, a row an array; parseCsv reads the first row as the headings */
/* keepBlank: a caller that reports the sheet's own row numbers needs the empty rows counted */
function csvRows(text, keepBlank) {
  var rows = [], row = [], cell = '', q = false, i, c;
  text = String(text || '').replace(/^\uFEFF/, '');
  for (i = 0; i < text.length; i++) {
    c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (keepBlank || row.some(function (x) { return x !== ''; })) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some(function (x) { return x !== ''; })) rows.push(row);
  return rows;
}
function parseCsv(text) {
  var rows = csvRows(text);
  if (!rows.length) return [];
  var head = rows[0].map(function (h) { return h.trim(); });
  return rows.slice(1).map(function (r) { var o = {}; head.forEach(function (h, j) { o[h] = r[j] == null ? '' : r[j]; }); return o; });
}
function csvCell(v) { v = v == null ? '' : (Array.isArray(v) ? v.join('; ') : String(v)); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
var OUT_COLUMNS = ['id', 'verdict', 'zone', 'state', 'county', 'address', 'apn', 'acres', 'substation', 'subKv', 'substationMiles', 'power', 'hostingKw', 'hostingSide', 'hostingAsOf', 'floodZone', 'zoning', 'landUse', 'utility', 'owner', 'ownerMailing', 'siteKw', 'leaseThrough', 'reasons', 'missing', 'hostingNote', 'utilityNote', 'powerAt', 'source'];
/* The table's columns. The usable-ground columns join it only when the rows carry them, which is only when the
   terms asked the question (screenRow): the figure beside the lot's acreage, its sentence and its time with the
   other notes. A screen that does not ask writes the table it always wrote. */
function outColumns(rows) {
  if (!(rows || []).some(function (r) { return r && Object.prototype.hasOwnProperty.call(r, 'usableAcres'); })) return OUT_COLUMNS;
  var cols = OUT_COLUMNS.slice();
  cols.splice(cols.indexOf('acres') + 1, 0, 'usableAcres');
  cols.splice(cols.indexOf('powerAt') + 1, 0, 'usableNote', 'usableAt');
  return cols;
}
function toCsv(rows) { var cols = outColumns(rows); return [cols.join(',')].concat(rows.map(function (r) { return cols.map(function (k) { return csvCell(r[k]); }).join(','); })).join('\n') + '\n'; }

var IN_COLUMNS = ['id', 'address', 'county', 'state', 'apn', 'lat', 'lng', 'acres', 'zoning', 'floodZone', 'utility', 'pjmZone', 'substation', 'subLat', 'subLng', 'subKv', 'owner', 'ownerMailing', 'source',
  /* what the intake and the power check add (scripts/land-intake.js, scripts/land-power.js); a sheet without them still reads */
  'landUse', 'geocode', 'subOwner', 'utilityNote', 'hostingKw', 'hostingSide', 'hostingAsOf', 'hostingNote', 'powerAt',
  /* the lot's clear ground, its one sentence and when it was measured (the power check's --space, or a person) */
  'usableAcres', 'usableNote', 'usableAt'];

/* The candidate sheet, written back: the known columns in order, then any column a person added, kept. */
function sheetColumns(rows) {
  var cols = IN_COLUMNS.slice(), seen = {};
  cols.forEach(function (c) { seen[c] = true; });
  (rows || []).forEach(function (r) { Object.keys(r || {}).forEach(function (k) { if (!seen[k] && k) { seen[k] = true; cols.push(k); } }); });
  return cols;
}
function toSheet(rows) {
  var cols = sheetColumns(rows);
  return [cols.join(',')].concat((rows || []).map(function (r) { return cols.map(function (k) { return csvCell(r[k]); }).join(','); })).join('\n') + '\n';
}

function summary(res) {
  var T = res.terms, L = [];
  var n = { pass: 0, needs: 0, out: 0 };
  res.rows.forEach(function (r) { if (r.verdict === 'screen-pass') n.pass++; else if (r.verdict === 'needs-facts') n.needs++; else n.out++; });
  L.push('# Land screen' + (T.contract ? ' · ' + T.contract : ''));
  L.push('');
  L.push(res.rows.length + ' parcels read: ' + n.pass + ' screen-pass, ' + n.needs + ' needs-facts, ' + n.out + ' out.');
  L.push('');
  L.push('Terms (from the terms file): zones ' + (T.zones.join(', ') || 'not on file') + '; largest battery per site ' + (T.maxIcapKw != null ? T.maxIcapKw + ' kW' : 'not on file') + '.');
  L.push('Screening assumptions (the desk’s, not the contract’s): at least ' + T.screen.minAcres + ' ac, within ' + T.screen.maxSubstationMiles + ' mi of a substation, outside FEMA zones ' + T.screen.floodOut.join('/') + '.');
  /* the usable-ground assumption is said only where it is applied */
  var asksUsable = T.screen.minUsableAcres != null;
  if (asksUsable) L.push('Usable ground (the desk’s assumption too): at least ' + T.screen.minUsableAcres + ' ac clear of the lot line and of the buildings on the lot, as the power check’s --space measured it on the public record or a person wrote it; ' +
    res.rows.filter(function (r) { return r.usableAcres != null; }).length + ' of ' + res.rows.length + ' parcels carry a figure. Parking, paving, easements and the zoning setback are not read, and a lot’s total acreage never stands in for it.');
  L.push('A pass is a parcel worth calling the owner about. Interconnection capacity is the utility’s to say and is not judged here.');
  var checked = res.rows.filter(function (r) { return r.powerAt; }).length, withKw = res.rows.filter(function (r) { return r.hostingKw != null; }).length;
  L.push('Power: ' + checked + ' of ' + res.rows.length + ' parcels checked (the nearest substation on the federal record, the serving utility, and the utility’s published capacity where it publishes one); ' + withKw + ' carry a published figure' + (T.screen.minSiteKw != null ? ', read against ' + T.screen.minSiteKw + ' kW' : '') + '. A published figure is a screening figure, never a will-serve.');
  L.push('');
  L.push('| zone | screen-pass | kW at the per-site maximum | cap on file | needs-facts | out |');
  L.push('|---|---|---|---|---|---|');
  res.zones.forEach(function (z) { L.push('| ' + z.zone + ' | ' + z.pass + ' | ' + (z.passKw || 0) + ' | ' + (z.capKw != null ? z.capKw + ' kW' : 'not on file') + ' | ' + z.needsFacts + ' | ' + z.out + ' |'); });
  L.push('');
  L.push('## Next by parcel');
  res.rows.slice(0, 40).forEach(function (r) {
    var what = r.verdict === 'screen-pass' ? 'owner outreach (an APPROVAL packet first)' : r.verdict === 'needs-facts' ? 'find: ' + r.missing.join('; ') : r.reasons.join('; ');
    L.push('- ' + (r.id || r.apn || r.address) + ' · ' + r.verdict + ' · ' + (r.zone || 'zone unknown') + ' · ' + (r.acres != null ? r.acres + ' ac' : 'acres unknown') +
      (asksUsable ? ' · ' + (r.usableAcres != null ? r.usableAcres + ' ac usable' : 'usable ground not measured') : '') +
      (r.substationMiles != null ? ' · ' + r.substationMiles + ' mi to ' + r.substation : '') + (r.power ? ' · ' + r.power : '') + ' → ' + what);
  });
  return L.join('\n') + '\n';
}

/* ── THE INTAKE: a parcel list from somewhere else, into the candidate sheet ─────────────────
   A county assessor's or GIS office's download today; a licensed property-data export (Reonomy,
   once Thomas subscribes) tomorrow. ONE mapper, tolerant of the headings such lists use, and it
   says which columns it did not understand instead of guessing. It carries the land facts and the
   owner of RECORD with a mailing address; a phone number or a personal email in an export is
   never carried onto the sheet (first contact is an approved letter, and a paid contact field is
   the subscriber's to use under that service's terms, not the desk's). Coordinates are taken only
   when they are latitude and longitude inside the lower 48: a county's state-plane X and Y are not. */
function hkey(h) { return String(h == null ? '' : h).toLowerCase().replace(/[^a-z0-9]/g, ''); }
var ALIASES = {
  apn: ['apn', 'parcelnumber', 'parcelid', 'parcelno', 'parcelnum', 'pin', 'pin10', 'pin14', 'taxid', 'taxparcelnumber', 'taxparcelid', 'assessorparcelnumber', 'parcelidentificationnumber', 'parcel', 'gpin', 'parid'],
  address: ['address', 'siteaddress', 'propertyaddress', 'situsaddress', 'situs', 'streetaddress', 'fulladdress', 'propertylocation', 'locationaddress', 'physicaladdress', 'address1', 'addressline1'],
  city: ['city', 'addresscity', 'sitecity', 'propertycity', 'situscity', 'municipality', 'town'],
  state: ['state', 'addressstate', 'sitestate', 'propertystate', 'situsstate', 'st'],
  zip: ['zip', 'zipcode', 'addresspostalcode', 'sitezip', 'propertyzip', 'situszip', 'postalcode'],
  county: ['county', 'countyname'],
  lat: ['latitude', 'lat', 'centroidlat', 'centroidlatitude', 'ycoord', 'y'],
  lng: ['longitude', 'lng', 'lon', 'long', 'centroidlon', 'centroidlng', 'centroidlongitude', 'xcoord', 'x'],
  acres: ['acres', 'acreage', 'lotsizeacres', 'lotacres', 'lotareaacres', 'lotsizeac', 'gisacres', 'calcacres', 'calculatedacres', 'deededacres', 'landacres', 'totalacres', 'legalacres', 'parcelacres'],
  lotSf: ['lotsizesf', 'lotsizesqft', 'lotsqft', 'lotsf', 'lotareasqft', 'lotareasf', 'landsqft', 'landsf', 'lotsizesquarefeet', 'lotsquarefeet'],
  zoning: ['zoning', 'zoningcode', 'zoningclass', 'zoningdescription', 'zone', 'zoningdistrict'],
  landUse: ['landuse', 'landusecode', 'landusedescription', 'propertytype', 'assettype', 'usecode', 'usedescription', 'propertyclass', 'classdescription', 'propertyuse', 'propertysubtype', 'usetype', 'lotusecategory'],
  floodZone: ['floodzone', 'femafloodzone', 'fldzone', 'firmzone'],
  owner: ['owner', 'ownername', 'owner1', 'ownername1', 'reportedowner', 'reportedownername', 'ownerfullname', 'ownerofrecord', 'taxpayer', 'taxpayername', 'deedowner', 'recordedowner'],
  mail: ['owneraddress', 'mailingaddress', 'ownermailingaddress', 'taxpayeraddress', 'mailaddress', 'ownermailaddress', 'mailingaddress1', 'owneraddress1', 'mailingstreet', 'reportedmailingaddress', 'reportedmailingaddressline1'],
  mailCity: ['mailingcity', 'reportedmailingaddresscity', 'ownercity', 'mailcity', 'taxpayercity', 'ownermailingcity'],
  mailState: ['mailingstate', 'reportedmailingaddressstate', 'ownerstate', 'mailstate', 'taxpayerstate', 'ownermailingstate'],
  mailZip: ['mailingzip', 'reportedmailingaddresspostalcode', 'ownerzip', 'mailzip', 'taxpayerzip', 'mailingzipcode', 'ownermailingzip', 'ownerzipcode']
};
/* never carried, whatever the export calls them */
var PERSONAL = /phone|mobile|cell|email|e-mail|linkedin|facebook|contactname|contact\d|dob|birth|ssn/i;
var BY_ALIAS = {};
Object.keys(ALIASES).forEach(function (f) { ALIASES[f].forEach(function (a) { BY_ALIAS[a] = f; }); });
function fieldFor(header) { return BY_ALIAS[hkey(header)] || ''; }
function parcelId(r) {
  var apn = str(r.apn).replace(/[^A-Za-z0-9]/g, '').toUpperCase(), st = str(r.state).toUpperCase().slice(0, 2), co = str(r.county).replace(/\s+county$/i, '').replace(/[^A-Za-z]/g, '').toUpperCase();
  if (apn) return [st || 'XX', co || 'NA', apn].join('-');
  var a = str(r.address).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  return a ? [st || 'XX', 'ADDR', a.replace(/ /g, '-').slice(0, 60)].join('-') : '';
}
function fromExport(rows, opts) {
  opts = opts || {};
  var label = str(opts.source) || 'an imported list', day = str(opts.date).slice(0, 10), out = [], headers = {}, unmapped = {}, withheld = {}, notes = [], lotAreaAsked = false;
  (rows || []).forEach(function (raw, n) {
    var got = {};
    Object.keys(raw || {}).forEach(function (h) {
      var f = fieldFor(h);
      if (hkey(h) === 'lotarea') { headers[h] = opts.lotAreaUnit === 'acres' || opts.lotAreaUnit === 'sf' ? 'lot area (' + opts.lotAreaUnit + ')' : ''; if (!headers[h]) unmapped[h] = true; return; }
      headers[h] = f;
      if (!f) { if (PERSONAL.test(h)) withheld[h] = true; else unmapped[h] = true; return; }
      if (got[f] == null || got[f] === '') got[f] = str(raw[h]);
    });
    var r = {};
    r.apn = got.apn || ''; r.county = (got.county || str(opts.county)).replace(/\s+county$/i, ''); r.state = (got.state || str(opts.state)).toUpperCase().slice(0, 2);
    r.address = [got.address, got.city, [r.state, got.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    if (!got.address) r.address = '';
    var acres = num(got.acres), sf = num(got.lotSf), how = '';
    /* a "lot area" with no unit in its heading (Reonomy's lot_area) is taken only when the person says the unit */
    var bare = null; Object.keys(raw || {}).forEach(function (h) { if (hkey(h) === 'lotarea' && bare == null) bare = num(raw[h]); });
    if (acres == null && sf == null && bare != null) { if (opts.lotAreaUnit === 'acres') acres = bare; else if (opts.lotAreaUnit === 'sf') sf = bare; else lotAreaAsked = true; }
    if (acres == null && sf != null && sf > 0) { acres = Math.round(sf / 43560 * 100) / 100; how = ' (acres from the lot’s square feet)'; }
    r.acres = acres == null ? '' : acres;
    var la = num(got.lat), lo = num(got.lng);
    if (la != null && lo != null && la >= 24 && la <= 50 && lo >= -125 && lo <= -66) { r.lat = la; r.lng = lo; }
    else { r.lat = ''; r.lng = ''; if (la != null || lo != null) notes.push('row ' + (n + 1) + ': the list’s coordinates are not latitude and longitude, left blank'); }
    r.zoning = got.zoning || ''; r.landUse = got.landUse || ''; r.floodZone = (got.floodZone || '').toUpperCase();
    r.owner = got.owner || '';
    r.ownerMailing = got.mail ? [got.mail, got.mailCity, [got.mailState, got.mailZip].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';
    r.source = label + (day ? ' ' + day : '') + how;
    r.id = parcelId(r);
    if (!r.id) { notes.push('row ' + (n + 1) + ': no parcel number and no address, not taken'); return; }
    out.push(r);
  });
  if (lotAreaAsked) notes.push('the list has a lot area with no unit in its heading: say which with --lot-area-unit acres|sf, or the acreage stays blank');
  return { rows: out, unmapped: Object.keys(unmapped), withheld: Object.keys(withheld), mapped: Object.keys(headers).filter(function (h) { return headers[h]; }).map(function (h) { return h + ' → ' + headers[h]; }), notes: notes };
}
/* Onto the sheet: a parcel already there is found by its id and only its BLANKS are filled. A fact a person
   read and wrote down is never overwritten by a list; where the list disagrees, that is reported. */
var FILLABLE = ['address', 'county', 'state', 'apn', 'lat', 'lng', 'acres', 'zoning', 'landUse', 'floodZone', 'owner', 'ownerMailing'];
function same(a, b) { var x = num(a), y = num(b); if (x != null && y != null) return Math.abs(x - y) < 0.011; return hkey(a) === hkey(b); }
function merge(existing, incoming) {
  var rows = (existing || []).map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; }); return o; });
  var byId = {}, added = 0, filled = 0, conflicts = [];
  rows.forEach(function (r) { var k = str(r.id) || parcelId(r); if (k) byId[k.toUpperCase()] = r; var p = parcelId(r); if (p && !byId[p.toUpperCase()]) byId[p.toUpperCase()] = r; });
  (incoming || []).forEach(function (n) {
    var k = (str(n.id) || parcelId(n)).toUpperCase(), have = byId[k];
    if (!have) { var c = {}; Object.keys(n).forEach(function (x) { c[x] = n[x]; }); rows.push(c); byId[k] = c; added++; return; }
    var touched = false;
    FILLABLE.forEach(function (f) {
      var nv = n[f], hv = have[f];
      if (nv == null || nv === '') return;
      if (hv == null || hv === '') { have[f] = nv; touched = true; }
      else if (!same(hv, nv)) conflicts.push({ id: str(have.id) || k, field: f, onSheet: String(hv), inList: String(nv) });
    });
    if (touched) { filled++; if (str(n.source) && str(have.source).indexOf(str(n.source)) < 0) have.source = [str(have.source), str(n.source)].filter(Boolean).join(' | '); }
  });
  return { rows: rows, added: added, filled: filled, conflicts: conflicts };
}

module.exports = { screen: screen, screenRow: screenRow, cleanTerms: cleanTerms, zoneOf: zoneOf, miles: miles, parseCsv: parseCsv, csvRows: csvRows, toCsv: toCsv, summary: summary, IN_COLUMNS: IN_COLUMNS, OUT_COLUMNS: OUT_COLUMNS, SCREEN_DEFAULTS: SCREEN_DEFAULTS,
  sheetColumns: sheetColumns, toSheet: toSheet, fromExport: fromExport, merge: merge, parcelId: parcelId, fieldFor: fieldFor, num: num, str: str };
