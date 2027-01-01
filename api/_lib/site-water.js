/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   WATER AT A POINT, FROM THE PUBLIC RECORD (2026-12-09, Tommy: "build an API
   integration from the system that pulls fiber details from grid atlas, and
   water details, so we can see that detail in the property card").

   Three questions a site is asked before anybody drives to it, each answered
   by the federal service that owns the record, at ONE point:

     system    who supplies drinking water here: EPA's Community Water System
               service areas (the supplier's name, its PWSID, the people and
               connections it serves, and how EPA drew the area)
     flood     FEMA's National Flood Hazard Layer zone at the point (the layer
               Grid Atlas draws)
     surface   the nearest mapped waterway within 2 km: USGS's National
               Hydrography flowlines (Grid Atlas's Water layer)

   THE HONESTY RULE is the page's own: a service that did not answer is
   `failed` ("not read"), never "none"; "none" is said only when the service
   answered and had nothing at the point, and says what that does and does
   not mean (EPA's areas are incomplete; FEMA has not mapped everywhere).
   Nothing here is a will-serve: the water utility confirms supply, pressure
   and a connection. No capacity figure exists in any public record and none
   is invented.

   Pure parsers (systemOf, floodOf, surfaceOf) and one reader (read) with an
   injected fetchJson. Server only: the browser gets the answer. */
'use strict';

var VERSION = 1, SURFACE_M = 2000, NEAR_M = 600;
/* Each service is asked again when it is slow or drops the request: USGS answers the same
   question in 0.3 s or in 22 (measured 2026-12-09), and a second ask is nearly always the
   fast one. Short waits first; three asks at most. */
var WAITS = [5000, 6000, 8000];
var EPA = 'https://services.arcgis.com/cJ9YHowT8TU7DUyn/arcgis/rest/services/Water_System_Boundaries/FeatureServer/0';
var FEMA = 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28';
var NHD = 'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/6';
var SOURCES = {
  system: 'EPA Community Water System service areas',
  flood: 'FEMA National Flood Hazard Layer',
  surface: 'USGS National Hydrography Dataset'
};

function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 120); }
function num(v) { return v == null || v === '' || !isFinite(Number(v)) ? null : Number(v); }
function pick(a, names) { var i, k; for (i = 0; i < names.length; i++) for (k in a) if (Object.prototype.hasOwnProperty.call(a, k) && k.toLowerCase() === names[i].toLowerCase() && a[k] != null && a[k] !== '') return a[k]; return null; }
/* "CITY OF ROCKVILLE" → "City of Rockville": EPA's register is in capitals. */
function title(s) {
  s = str(s, 120); if (!s || s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).replace(/\b(Of|And|The|For)\b/g, function (w, x, i) { return i ? w.toLowerCase() : w; });
}
function https(u) { u = str(u, 300); return /^https:\/\/echo\.epa\.gov\/[^\s"'<>]+$/i.test(u) ? u : ''; }

function pointQuery(base, lat, lng, extra) {
  return base + '/query?f=json&geometry=' + encodeURIComponent(lng + ',' + lat) + '&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects' + (extra || '');
}
function feats(j) { if (!j || j.error || !Array.isArray(j.features)) throw new Error(j && j.error && j.error.message ? String(j.error.message).slice(0, 80) : 'no features in the answer'); return j.features; }

/* EPA: the system whose mapped area holds the point. Where areas overlap (a
   town inside a county system) the smallest is named and the others listed. */
function systemOf(j) {
  var rows = feats(j).map(function (f) { return f.attributes || {}; }).filter(function (a) { return pick(a, ['PWS_Name']); });
  if (!rows.length) return { status: 'none', note: 'EPA maps no public water system at this point. Its map is incomplete: a private well, or a system EPA has not mapped, reads the same.' };
  rows.sort(function (a, b) { return (num(pick(a, ['Area_SqKM'])) || 1e12) - (num(pick(b, ['Area_SqKM'])) || 1e12); });
  var a = rows[0], how = str(pick(a, ['Modification_Method']) || pick(a, ['Feature_Type']), 100);
  return { status: 'read', name: title(pick(a, ['PWS_Name'])), pwsid: str(pick(a, ['PWSID']), 16),
    population: num(pick(a, ['Population_Served_Count'])), connections: num(pick(a, ['Service_Connections_Count'])),
    areaType: str(pick(a, ['Service_Area_Type']), 60), basis: how,
    reportUrl: https(pick(a, ['Detailed_Facility_Report'])),
    others: rows.slice(1, 4).map(function (x) { return title(pick(x, ['PWS_Name'])); }) };
}

/* FEMA: the zone at the point. SFHA_TF 'T' is the 1%-a-year floodplain. */
function floodOf(j) {
  var rows = feats(j).map(function (f) { return f.attributes || {}; });
  if (!rows.length) return { status: 'unmapped', note: 'FEMA has no digital flood map at this point. That is not a finding of low risk.' };
  /* more than one polygon at an edge: the special flood hazard area wins */
  rows.sort(function (a, b) { return (str(pick(b, ['SFHA_TF'])) === 'T') - (str(pick(a, ['SFHA_TF'])) === 'T'); });
  var a = rows[0], zone = str(pick(a, ['FLD_ZONE']), 20), sub = str(pick(a, ['ZONE_SUBTY']), 80), sfha = str(pick(a, ['SFHA_TF'])) === 'T';
  var words = sfha ? 'inside the 1%-a-year floodplain (special flood hazard area)'
    : /0\.2 PCT/i.test(sub) ? 'inside the 0.2%-a-year (500-year) floodplain'
    : zone === 'D' ? 'flood hazard undetermined'
    : zone === 'X' ? 'outside the mapped floodplain (minimal hazard)' : (sub ? sub.toLowerCase() : 'mapped');
  return { status: 'read', zone: zone, subtype: sub, sfha: sfha, words: words, panel: str(pick(a, ['DFIRM_ID']), 12) };
}

/* FEMA over the WHOLE LOT (2027-01-01: a study said "outside the floodplain" off the address pin, and most of the lot was
   in zone AE, the battery's first spot included). ring is [[lat,lng],…], as api/parcel.js gives it. Which zones touch the
   lot, never how much of it: a figure needs the shapes, and FEMA can take minutes to send them. Not read is said. */
function lotFloodOf(j) {
  var rows = feats(j).map(function (f) { return f.attributes || {}; }), hit = [], other = false;
  if (!rows.length) return { status: 'unmapped' };
  rows.forEach(function (a) {
    var zone = str(pick(a, ['FLD_ZONE']), 20), sub = str(pick(a, ['ZONE_SUBTY']), 80);
    if (str(pick(a, ['SFHA_TF'])) === 'T') { zone += /FLOODWAY/i.test(sub) ? ' floodway' : ''; if (zone && hit.indexOf(zone) < 0) hit.push(zone); } else other = true;
  });
  return { status: 'read', sfha: hit.length > 0, zones: hit.sort(), whole: hit.length > 0 && !other };
}
/* An outline of hundreds of corners makes an address no service takes. The corner that changes the shape least goes first;
   every nth corner would not do (51 Pennwood Place, 611 corners: that cut off the edge that is in zone AE). */
function thin(pts, most) {
  pts = pts.slice();
  function area(i) { var n = pts.length, a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); }
  while (pts.length > most) { var k = 0, m = Infinity, i, v; for (i = 0; i < pts.length; i++) { v = area(i); if (v < m) { m = v; k = i; } } pts.splice(k, 1); }
  return pts;
}
function lotFlood(ring, deps) {
  var pts = thin((ring || []).map(function (p) { return [Number(p[1].toFixed(6)), Number(p[0].toFixed(6))]; }), 120);
  if (pts.length < 3) return Promise.resolve({ status: 'failed' });
  pts.push(pts[0]);
  var url = FEMA + '/query?f=json&geometryType=esriGeometryPolygon&inSR=4326&spatialRel=esriSpatialRelIntersects&returnGeometry=false&outFields=FLD_ZONE,ZONE_SUBTY,SFHA_TF&geometry=' + encodeURIComponent(JSON.stringify({ rings: [pts], spatialReference: { wkid: 4326 } }));
  var waits = deps.waits || WAITS;
  function go(i) { return Promise.resolve().then(function () { return deps.fetchJson(url, { timeoutMs: waits[i] }); }).then(lotFloodOf).then(null, function () { return i + 1 < waits.length ? go(i + 1) : { status: 'failed' }; }); }
  return go(0);
}

/* metres from a point to a segment, on a flat patch around the point */
function segM(lat, lng, a, b) {
  var k = 111320, kx = k * Math.cos(lat * Math.PI / 180);
  var ax = (a[0] - lng) * kx, ay = (a[1] - lat) * k, bx = (b[0] - lng) * kx, by = (b[1] - lat) * k;
  var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  var x = ax + t * dx, y = ay + t * dy;
  return Math.sqrt(x * x + y * y);
}
/* open water only: NHD's pipelines, underground conduits and connectors are not surface water */
var FTYPE = { 460: 'stream or river', 558: 'river or lake (its centre line)', 336: 'canal or ditch', 566: 'coastline' };
/* USGS: the nearest mapped flowline, and the nearest NAMED one when the
   nearest has no name. */
function surfaceOf(j, lat, lng) {
  var best = null, named = null;
  feats(j).forEach(function (f) {
    var a = f.attributes || {}, paths = f.geometry && Array.isArray(f.geometry.paths) ? f.geometry.paths : [], d = Infinity, i, k;
    for (i = 0; i < paths.length; i++) for (k = 1; k < paths[i].length; k++) d = Math.min(d, segM(lat, lng, paths[i][k - 1], paths[i][k]));
    if (!isFinite(d)) return;
    var kind = FTYPE[num(pick(a, ['FTYPE']))]; if (!kind) return;
    var row = { name: str(pick(a, ['GNIS_NAME']), 80), kind: kind, distanceM: Math.round(d) };
    if (!best || row.distanceM < best.distanceM) best = row;
    if (row.name && (!named || row.distanceM < named.distanceM)) named = row;
  });
  if (!best) return { status: 'none', withinM: SURFACE_M, note: 'No mapped waterway within ' + (SURFACE_M / 1000) + ' km.' };
  var out = { status: 'read', name: best.name, kind: best.kind, distanceM: best.distanceM, withinM: SURFACE_M };
  if (!best.name && named) out.named = { name: named.name, distanceM: named.distanceM };
  return out;
}

function failed(e) { return { status: 'failed', note: 'not read: ' + str(e && e.message || 'the service did not answer', 80) }; }

/* One point, three services at once; each stands or fails on its own. */
function read(lat, lng, deps) {
  var waits = deps.waits || WAITS;
  /* ask, and ask again on a timeout, a dropped request or an error body */
  function get(url) {
    function go(i) {
      return Promise.resolve().then(function () { return deps.fetchJson(url, { timeoutMs: waits[i] }); }).then(function (j) {
        if (j && j.error) throw new Error(str(j.error.message || 'the service returned an error', 80));
        return j;
      }).then(null, function (e) { if (i + 1 < waits.length) return go(i + 1); throw e; });
    }
    return go(0);
  }
  var sys = Promise.resolve().then(function () { return get(pointQuery(EPA, lat, lng, '&returnGeometry=false&resultRecordCount=8&outFields=' + encodeURIComponent('PWSID,PWS_Name,Population_Served_Count,Service_Connections_Count,Service_Area_Type,Modification_Method,Feature_Type,Detailed_Facility_Report,Area_SqKM'))); }).then(systemOf).then(null, failed);
  var fl = Promise.resolve().then(function () { return get(pointQuery(FEMA, lat, lng, '&returnGeometry=false&outFields=FLD_ZONE,ZONE_SUBTY,SFHA_TF,DFIRM_ID')); }).then(floodOf).then(null, failed);
  /* a crowded 2 km can hold more flowlines than one answer carries, and they are not sorted by distance: ask again nearer */
  function waterways(m) { return get(pointQuery(NHD, lat, lng, '&distance=' + m + '&units=esriSRUnit_Meter&returnGeometry=true&outSR=4326&maxAllowableOffset=0.0002&resultRecordCount=200&where=' + encodeURIComponent('FTYPE IN (460,558,336,566)') + '&outFields=GNIS_NAME,FTYPE')); }
  var su = Promise.resolve().then(function () { return waterways(SURFACE_M); }).then(function (j) {
    if (!(j && j.exceededTransferLimit)) return surfaceOf(j, lat, lng);
    return waterways(NEAR_M).then(function (k) {
      if (k && k.exceededTransferLimit) throw new Error('too many waterways to read at this point');
      var near = surfaceOf(k, lat, lng); if (near.status === 'read') return near;
      var far = surfaceOf(j, lat, lng); return far;   /* nothing inside the near ring: the wide answer's nearest stands */
    });
  }).then(null, failed);
  return Promise.all([sys, fl, su]).then(function (r) {
    return { v: VERSION, system: r[0], flood: r[1], surface: r[2], sources: SOURCES,
      whole: r[0].status !== 'failed' && r[1].status !== 'failed' && r[2].status !== 'failed' };
  });
}

module.exports = { VERSION: VERSION, SURFACE_M: SURFACE_M, SOURCES: SOURCES, systemOf: systemOf, floodOf: floodOf, lotFloodOf: lotFloodOf, lotFlood: lotFlood, thin: thin, surfaceOf: surfaceOf, read: read, title: title };
