/* ═══════════════════════════════════════════════════════════════════════════════
   POST /api/parcel   —  the parcel under a point, as a ring the editor can draw
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Body:   { lat, lng, near?, publicOnly? }   finite numbers, WGS84; near:true also
                                              accepts the nearest lot within 100 ft
                                              (nearest:true, nearestFt) when the point is on none
   200:    { ok:true, ring:[[lat,lng],...], apn, owner, acres, zoning, county,
             source:'regrid'|'regrid-tiles'|'okmaps'|'cook'|'dupage'|'lake'|…, partial? }
           { ok:false, reason:'no parcel record here', tried:[...], note?,
             licensed:'asked'|'not-on-plan'|'not-configured' }
   401:    bad or missing Firebase ID token
   403:    the caller's tenant is not active (no omega_orgs record, pending,
           suspended, cancelled) — staff excepted
   400:    lat/lng missing, non-numeric or out of range
   405:    anything but POST

   WHO MAY ASK. A valid ID token is not enough: the web config is public and
   Google sign-in mints a token for any Google account, so the token only
   says "a person". omega_orgs/{orgId} is what says "one of ours", and its
   billing/current is what says how much they may cost. Every /api function
   resolves orgId AND reads billing before doing work; this one does it before
   the first upstream call. The county layers are open to any active tenant.
   Regrid — metered, paid per lookup — is only asked for a tier or add-on that
   carries it (REGRID_TIERS / the 'parcels' add-on / toolOverrides.parcel).

   THE CACHE. A parcel does not move. A hit is kept in parcel_cache/{key}, key
   = lat and lng to five places (about a metre), for CACHE_TTL_MS, and served
   before anyone upstream is asked: the same point twice costs nothing, and a
   loop is bounded by distinct points rather than by calls. A miss is NOT
   cached — a layer that was down for eight seconds must not become "no
   parcel" for thirty days. A cache write that fails is logged, not returned.

   WHY THIS IS A FUNCTION AND NOT A FETCH FROM THE PAGE. Regrid is a paid,
   per-lookup key: in a page it is in the source, the network tab and every
   tenant's cache. The county ArcGIS layers are free but most send no CORS
   headers, which is why clearsky-sitefinder goes through the Cloudflare worker
   for attributes. The editor needs the polygon, and this is the one place a
   key can live, so both sources sit behind the same token-checked door.

   LOOKUP ORDER. Regrid first when REGRID_TOKEN is set (every county, one
   schema), then whichever county layer's extent contains the point, then an
   honest "no parcel record here". A source that fails — timeout, 5xx, a moved
   layer — is skipped, not reported as "no parcel": the reason stays the same
   and `note` says who did not answer, so the HUD can tell a rural point from
   a county whose GIS is down.

   THE RING IS OPEN. The last vertex is NOT a repeat of the first (ArcGIS and
   GeoJSON both close their rings; that duplicate is stripped here). The caller
   closes it — finishPolyline in the editor repeats the first point itself.

   NOTHING UPSTREAM IS ECHOED. Not the Regrid token (it is only ever inside a
   URL that is never logged), not an upstream error body (a county error page
   or a Regrid 401 text is theirs, not ours), not the URL that was asked.
   ═══════════════════════════════════════════════════════════════════════════════ */
'use strict';
var A = require('./_lib/admin');
var MVT = require('./_lib/mvt');

var TIMEOUT_MS = 8000;

/* Tiers that carry the metered source. Names as api/tenant-billing.js
   TIERS spells them; trial and standard get the county layers only. */
var REGRID_TIERS = ['deluxe', 'enterprise', 'partner', 'internal'];
var REGRID_ADDON = 'parcels';
var CACHE = 'parcel_cache';
var CACHE_TTL_MS = 30 * 24 * 3600 * 1000;

/* County layers: omega-parcel-sources.js is the ONE list, shared with the
   editor's View › Parcel Lines, which draws the same counties' lines on the
   map. A county that moves its layer (Cook did in 2026) is fixed there once.
   workers/comed-proxy-worker-v10.js keeps its own copy for attributes: it is
   a browser proxy that cannot require this file, so keep it in step. `owner:
   null` means the public layer carries no owner name at all — Cook's lives on
   the Assessor feed and is not fetched here. No layer is known to carry an
   acreage field, so acres are measured from the ring unless a field turns up
   (see acresFromAttrs).

   PARCELS is key → { url, idField, owner, label, bbox }, url being the
   polygon layer queried. bbox is [south, west, north, east] in degrees,
   rounded OUTWARD to 0.01 from the county extents in the Census TIGER county
   boundary file. They are a cheap pre-test — "could this point be in that
   county" — not the county line: Cook's box contains all of DuPage's and
   overlaps Lake's southern edge, so a point is asked of the tighter boxes
   first and Cook last (COUNTY_ORDER), and an empty answer from one moves on
   to the next. Verify a box against the layer's own fullExtent
   (<url>?f=json) before trusting it after a layer move. */
var PS = require('../omega-parcel-sources.js');
var PARCELS = PS.lookupLayers();
/* Asked in this order: tightest box first, Cook last (its box holds DuPage). */
var COUNTY_ORDER = PS.LOOKUP_ORDER.slice();

var REGRID_POINT = 'https://app.regrid.com/api/v2/parcels/point';
var ACRE_M2 = 4046.8564224;
var EARTH_R = 6371008.8;

/* ── pure helpers (exported below for scripts/tests/tparcel.js) ─────────── */

/* A number, or NaN. Number(null) and Number('') are 0, which would put a
   missing coordinate in the Gulf of Guinea rather than in a 400. */
function num(v) {
  if (typeof v === 'number') return isFinite(v) ? v : NaN;
  if (typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return Number(v);
  return NaN;
}

function inBox(lat, lng, b) {
  return lat >= b[0] && lat <= b[2] && lng >= b[1] && lng <= b[3];
}

/* Which county layers to ask, in order. Empty means no layer covers the point. */
function countiesAt(lat, lng) {
  var out = [];
  for (var i = 0; i < COUNTY_ORDER.length; i++) {
    if (inBox(lat, lng, PARCELS[COUNTY_ORDER[i]].bbox)) out.push(COUNTY_ORDER[i]);
  }
  return out;
}

/* Validate a ring of [lat,lng], drop the closing duplicate. null if it is not
   a polygon the editor could draw: fewer than three distinct vertices, or any
   vertex that is not a finite coordinate. A partial ring drawn as a boundary
   is worse than no boundary. */
function cleanRing(pts) {
  if (!Array.isArray(pts)) return null;
  var out = [];
  for (var i = 0; i < pts.length; i++) {
    var p = pts[i];
    if (!Array.isArray(p) || p.length < 2) return null;
    var la = num(p[0]), ln = num(p[1]);
    if (!(la >= -90 && la <= 90 && ln >= -180 && ln <= 180)) return null;
    out.push([la, ln]);
  }
  if (out.length > 1) {
    var f = out[0], l = out[out.length - 1];
    if (f[0] === l[0] && f[1] === l[1]) out.pop();
  }
  return out.length >= 3 ? out : null;
}

/* ArcGIS polygon {rings:[[[x,y],...],...]} with outSR=4326 → [[lat,lng],...].
   First ring only: ArcGIS puts the outer ring first and holes after it. A
   multipart parcel (two lots under one PIN) loses its second part here. */
function ringFromEsri(geom) {
  var rings = geom && geom.rings;
  if (!Array.isArray(rings) || !Array.isArray(rings[0])) return null;
  return cleanRing(rings[0].map(function (p) { return Array.isArray(p) ? [p[1], p[0]] : null; }));
}

/* GeoJSON Polygon / MultiPolygon → [[lat,lng],...]. Same first-ring rule. */
function ringFromGeoJson(geom) {
  if (!geom || !geom.coordinates) return null;
  var ring = null;
  if (geom.type === 'Polygon') ring = geom.coordinates[0];
  else if (geom.type === 'MultiPolygon') ring = geom.coordinates[0] && geom.coordinates[0][0];
  if (!Array.isArray(ring)) return null;
  return cleanRing(ring.map(function (p) { return Array.isArray(p) ? [p[1], p[0]] : null; }));
}

/* Shoelace on an equirectangular projection centred on the ring: metres east
   scaled by cos(mean latitude), metres north straight from latitude. Exact
   enough for a parcel — the error is second order in the ring's extent and a
   parcel is a few hundred metres across. Orientation does not matter. */
function ringAcres(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return null;
  var sum = 0, i;
  for (i = 0; i < ring.length; i++) sum += ring[i][0];
  var k = Math.cos((sum / ring.length) * Math.PI / 180);
  var xy = ring.map(function (p) {
    return [EARTH_R * (p[1] * Math.PI / 180) * k, EARTH_R * (p[0] * Math.PI / 180)];
  });
  var a = 0;
  for (i = 0; i < xy.length; i++) {
    var p = xy[i], q = xy[(i + 1) % xy.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  var acres = Math.abs(a) / 2 / ACRE_M2;
  return Math.round(acres * 1000) / 1000;
}

/* First attribute whose NAME matches one of the patterns, in pattern order,
   so an exact name beats a loose one. Layers disagree on schema and none is
   documented; this reads what is there rather than asserting a field. */
function fieldMatching(attrs, patterns) {
  if (!attrs || typeof attrs !== 'object') return undefined;
  var keys = Object.keys(attrs);
  for (var i = 0; i < patterns.length; i++) {
    for (var j = 0; j < keys.length; j++) {
      if (patterns[i].test(keys[j])) return attrs[keys[j]];
    }
  }
  return undefined;
}
function acresFromAttrs(attrs) {
  var v = num(fieldMatching(attrs, [/^(gis_?|ll_gis|calc_?|deed_?)?acres?$/i, /acre/i]));
  return v > 0 ? Math.round(v * 1000) / 1000 : null;
}
function zoningFromAttrs(attrs) {
  var v = fieldMatching(attrs, [/^zoning$/i, /^zone_?(class|code|dist|type)/i, /^zoning_?(code|class|desc)/i]);
  return str(v);
}
function str(v) {
  if (v == null) return null;
  var s = String(v).trim();
  return s ? s : null;
}

/* ArcGIS /query answer → the contract, or null when the layer has no parcel
   under the point. An ArcGIS error travels as 200 {error:{...}}; that is a
   miss here, and the caller's note says the layer did not answer. */
function fromEsri(j, key, lat, lng) {
  var cfg = PARCELS[key];
  if (!cfg || !j || typeof j !== 'object' || j.error) return null;
  var feats = Array.isArray(j.features) ? j.features : [], pick = null;
  for (var i = 0; i < feats.length && !pick; i++) {
    var a0 = feats[i].attributes || {};
    /* a layer's own non-lots (Maryland draws its rights-of-way as "ROW" polygons hundreds of acres across) */
    if (cfg.skip) {
      var sv = String(a0[cfg.skip.field] == null ? '' : a0[cfg.skip.field]).trim();
      if (cfg.skip.test != null && sv.toUpperCase() === String(cfg.skip.test).toUpperCase()) continue;
      /* Mississippi's road and water polygons carry a parcel number of zeros */
      if (cfg.skip.pattern && new RegExp(cfg.skip.pattern).test(sv)) continue;
    }
    /* a statewide layer's id-less polygons are road corridors and water, never a lot */
    if (cfg.requireId && !str(a0[cfg.idField])) continue;
    var r0 = ringFromEsri(feats[i].geometry);
    if (!r0) continue;
    /* with a point in hand, only the lot the point is on (a statewide layer can answer with a neighbour too) */
    if (lat != null && lng != null && feats.length > 1 && !PS.inRing(r0, lat, lng)) continue;
    pick = { f: feats[i], ring: r0 };
  }
  if (!pick) return null;
  var attrs = pick.f.attributes || {}, ring = pick.ring;
  var fieldAcres = acresFromAttrs(attrs);
  return Object.assign({
    ok: true,
    ring: ring,
    apn: str(attrs[cfg.idField]),
    owner: cfg.owner ? str(attrs[cfg.owner]) : null,
    acres: fieldAcres != null ? fieldAcres : ringAcres(ring),
    zoning: cfg.zoning === false ? null : zoningFromAttrs(attrs),
    county: (cfg.countyField && str(attrs[cfg.countyField])) || cfg.label,
    source: key
  }, aboutOf(cfg.about, attrs, cfg.owner));
}
/* What a layer's tax record says beside the outline, where the registry names the fields (New Jersey): the address, the
   town, the tax class in words, the building and its year. Only what is there; a year of 0 is no year. */
function aboutOf(ab, attrs, ownerField) {
  var out = {}, v, y;
  if (!ab) return out;
  if (str(attrs[ab.address])) out.address = str(attrs[ab.address]).slice(0, 120);
  if (str(attrs[ab.town])) out.town = str(attrs[ab.town]).slice(0, 80);
  if ((v = str(attrs[ab.use]))) { out.useClass = v.slice(0, 20); if (ab.uses && ab.uses[v.toUpperCase()]) out.use = ab.uses[v.toUpperCase()]; }
  if (str(attrs[ab.building])) out.building = str(attrs[ab.building]).slice(0, 80);
  y = num(attrs[ab.built]); if (y > 1600 && y < 2100) out.yearBuilt = y;
  if (ab.ownerNote && !(ownerField && str(attrs[ownerField]))) out.ownerNote = ab.ownerNote;
  return out;
}

/* ── A STATE'S OWN WMS (omega-parcel-sources.js WMS_LOOKUPS) ─────────────
   GetFeatureInfo at the point: the features under one pixel of a small map
   around it, as GeoJSON with their outlines. The lot is the one the point is
   ON. The service is view-only, so a hit from it is never kept in the cache. */
function wmsUrl(cfg, lat, lng) {
  var d = 0.0003;
  return cfg.url + '?' + [
    'service=WMS', 'version=1.1.1', 'request=GetFeatureInfo',
    'layers=' + encodeURIComponent(cfg.layer), 'query_layers=' + encodeURIComponent(cfg.layer), 'styles=',
    'srs=EPSG:4326', 'bbox=' + [lng - d, lat - d, lng + d, lat + d].join(','),
    'width=101', 'height=101', 'x=50', 'y=50', 'feature_count=10',
    'info_format=' + encodeURIComponent('application/json')
  ].join('&');
}
function fromWms(j, cfg, lat, lng) {
  var feats = j && Array.isArray(j.features) ? j.features : [];
  for (var i = 0; i < feats.length; i++) {
    var ring = ringFromGeoJson(feats[i].geometry);
    if (!ring || !PS.inRing(ring, lat, lng)) continue;
    var p = feats[i].properties || {}, fa = cfg.acresField ? num(p[cfg.acresField]) : NaN;
    return {
      ok: true,
      ring: ring,
      apn: str(p[cfg.idField]),
      owner: cfg.owner ? str(p[cfg.owner]) : null,
      acres: fa > 0 ? Math.round(fa * 1000) / 1000 : ringAcres(ring),
      zoning: null,
      county: (cfg.countyField && str(p[cfg.countyField])) || cfg.label,
      source: cfg.id
    };
  }
  return null;
}
/* ── THE NEAREST LOT, only when asked (body.near) ────────────────────────
   A geocoded address often lands on the road in front of the building: a
   point on no lot, and "no parcel" for a site that plainly has one. For a
   caller that says so (the portfolio screen; never the editor, where a click
   on a road means the road), a second pass asks the same public sources for
   the lots within NEAR_FT of the point and takes the nearest, and SAYS it:
   nearest:true with the distance. Two lots the same distance away (across
   the street from each other) are not told apart, so the answer is a lot to
   check by its parcel number, never a confirmation. */
var NEAR_FT = 100;
function edgeFt(ring, lat, lng) {
  var k = Math.cos(lat * Math.PI / 180), fy = 364000, fx = 364000 * k, best = Infinity;
  for (var i = 0; i < ring.length; i++) {
    var a = ring[i], b = ring[(i + 1) % ring.length];
    var ax = (a[1] - lng) * fx, ay = (a[0] - lat) * fy, bx = (b[1] - lng) * fx, by = (b[0] - lat) * fy;
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    var d = Math.sqrt(Math.pow(ax + t * dx, 2) + Math.pow(ay + t * dy, 2));
    if (d < best) best = d;
  }
  return best;
}
function nearUrl(key, lat, lng) {
  var dLat = NEAR_FT / 364000, dLng = dLat / Math.max(0.2, Math.cos(lat * Math.PI / 180));
  return PARCELS[key].url + '/query?' + [
    'geometry=' + [lng - dLng, lat - dLat, lng + dLng, lat + dLat].join(','),
    'geometryType=esriGeometryEnvelope', 'inSR=4326', 'spatialRel=esriSpatialRelIntersects',
    'outFields=*', 'returnGeometry=true', 'outSR=4326', 'f=json'
  ].join('&');
}
function nearest(cands, lat, lng) {
  var best = null;
  cands.forEach(function (c) { if (!c || !c.ring) return; var d = PS.inRing(c.ring, lat, lng) ? 0 : edgeFt(c.ring, lat, lng); if (d <= NEAR_FT && (!best || d < best.d)) best = { d: d, c: c }; });
  if (!best) return null;
  if (best.d > 0) { best.c.nearest = true; best.c.nearestFt = Math.round(best.d); }
  return best.c;
}
function fromEsriNear(j, key, lat, lng) {
  if (!j || typeof j !== 'object' || j.error) return null;
  var feats = Array.isArray(j.features) ? j.features : [];
  return nearest(feats.map(function (f) { return fromEsri({ features: [f] }, key); }), lat, lng);
}
function wmsNearUrl(cfg, lat, lng) {
  /* a wider map, so one pixel is about 14 ft and the service's own `buffer` (pixels) reaches NEAR_FT */
  var d = 0.002;
  return cfg.url + '?' + [
    'service=WMS', 'version=1.1.1', 'request=GetFeatureInfo',
    'layers=' + encodeURIComponent(cfg.layer), 'query_layers=' + encodeURIComponent(cfg.layer), 'styles=',
    'srs=EPSG:4326', 'bbox=' + [lng - d, lat - d, lng + d, lat + d].join(','),
    'width=101', 'height=101', 'x=50', 'y=50', 'feature_count=20', 'buffer=8',
    'info_format=' + encodeURIComponent('application/json')
  ].join('&');
}
function fromWmsNear(j, cfg, lat, lng) {
  var feats = j && Array.isArray(j.features) ? j.features : [];
  return nearest(feats.map(function (f) {
    var ring = ringFromGeoJson(f.geometry); if (!ring) return null;
    /* the one mapper: a ring the point is "in" is what fromWms reads, so hand it the ring's own first vertex */
    return fromWms({ features: [f] }, cfg, (ring[0][0] + ring[1][0] + ring[2][0]) / 3, (ring[0][1] + ring[1][1] + ring[2][1]) / 3) || null;
  }), lat, lng);
}

var NO_CACHE = {};
PS.WMS_LOOKUPS.forEach(function (w) { if (w.cache === false) NO_CACHE[w.id] = true; });

/* Regrid v2 point lookup → the contract. UNVERIFIED AGAINST A LIVE KEY: this
   is written to the documented v2 shape,
     { parcels: { type:'FeatureCollection', features:[ { geometry,
         properties: { fields: { parcelnumb, owner, gisacre, ll_gisacre,
                                 zoning, county, ... } } } ] } }
   and has only been exercised on that fixture. When a key exists, the first
   thing to do is hit the endpoint once and compare. */
function fromRegrid(j) {
  var fc = j && j.parcels;
  var f = fc && Array.isArray(fc.features) ? fc.features[0] : null;
  if (!f) return null;
  var flds = (f.properties && f.properties.fields) || {};
  var ring = ringFromGeoJson(f.geometry);
  if (!ring) return null;
  var acres = num(flds.gisacre) > 0 ? num(flds.gisacre)
            : num(flds.ll_gisacre) > 0 ? num(flds.ll_gisacre) : ringAcres(ring);
  return {
    ok: true,
    ring: ring,
    apn: str(flds.parcelnumb),
    owner: str(flds.owner),
    acres: Math.round(acres * 1000) / 1000,
    zoning: str(flds.zoning),
    county: str(flds.county),
    source: 'regrid'
  };
}

/* ── THE LOT OFF THE PARCEL TILES (2026-11-23) ───────────────────────────
   Tommy: "in our editor tool we have it pulling all the parcel data … so
   this should do the same". The editor's Parcel Lines are the licensed
   source's MAP TILES (api/parcel-tiles.js), a different subscription from
   the point lookup above: a key can carry the tiles and not the lookup, and
   then every county with no public layer (all of Oklahoma) answered "no
   parcel" while the editor drew its lot lines. The same tiles are served as
   vector tiles, which carry each outline, so when the point lookup gives
   nothing the lot is read out of the tile the point is in (api/_lib/mvt.js).

   A lot cut by the tile's edge is not the whole lot: a wider tile is asked
   (TILE_ZOOMS, about 0.4, 0.8 then 1.6 miles across), and one still cut at
   the widest is kept and SAID (`partial: true`), never passed off as whole.
   A tile carries few fields: the acres are measured off the outline, and
   zoning and county are left null rather than guessed. source:'regrid-tiles'.
   Exercised on tiles built in scripts/tests/tparcel.js; when it first runs
   against the live service, compare one lot with the editor's lines. */
var TILE_ROOT = 'https://tiles.regrid.com/api/v1/parcels/';
var TILE_ZOOMS = [16, 15, 14];
var TILE_TIMEOUT_MS = 5000;
function tileUrl(t, token) { return TILE_ROOT + t.z + '/' + t.x + '/' + t.y + '.mvt?token=' + encodeURIComponent(token); }
function getBytes(url, ms) {
  var ctl = new AbortController();
  var timer = setTimeout(function () { ctl.abort(); }, ms);
  return fetch(url, { method: 'GET', signal: ctl.signal,
    headers: { 'Accept': 'application/vnd.mapbox-vector-tile, application/x-protobuf, */*',
               'User-Agent': 'ClearSky-OMEGA parcel (https://clearskyomega.com)' }
  }).then(function (r) {
    if (r.status === 204 || r.status === 404) return null;          /* an empty tile: nothing mapped here */
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.arrayBuffer();
  }).then(function (ab) {
    clearTimeout(timer);
    if (!ab) return null;
    var buf = Buffer.from(ab);
    /* a tile stored gzipped and served without the header */
    if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) buf = require('zlib').gunzipSync(buf);
    return buf;
  }, function (err) { clearTimeout(timer); throw err; });
}
function prop(props, names) {
  for (var i = 0; i < names.length; i++) { var v = props[names[i]]; if (v != null && v !== '') return v; }
  return null;
}
function fromTile(buf, t, lat, lng) {
  if (!buf || !buf.length) return null;
  var hit = MVT.polygonAt(buf, t, lat, lng);
  if (!hit) return null;
  var ring = cleanRing(hit.ring);
  if (!ring) return null;
  var out = {
    ok: true,
    ring: ring,
    apn: str(prop(hit.props, ['parcelnumb', 'parcelnumb_no_formatting', 'apn'])),
    owner: str(prop(hit.props, ['owner'])),
    acres: ringAcres(ring),
    zoning: str(prop(hit.props, ['zoning'])),
    county: str(prop(hit.props, ['county'])),
    source: 'regrid-tiles'
  };
  if (hit.clipped) out.partial = true;
  return out;
}
/* the tile the point is in, wider while the lot is cut by its edge */
function fromTiles(lat, lng, token, fetchBytes) {
  var kept = null, i = 0;
  function next() {
    if (i >= TILE_ZOOMS.length) return Promise.resolve(kept);
    var t = MVT.tileOf(lat, lng, TILE_ZOOMS[i++]);
    return (fetchBytes || getBytes)(tileUrl(t, token), TILE_TIMEOUT_MS).then(function (buf) {
      var hit = fromTile(buf, t, lat, lng);
      if (hit && !hit.partial) return hit;
      if (hit) kept = hit; else if (!kept) return null;      /* nothing under the point at this zoom: a wider tile holds no more */
      return next();
    });
  }
  return next();
}

function countyUrl(key, lat, lng) {
  /* lat/lng are validated numbers by the time they get here, so string
     concatenation cannot carry anything but digits. */
  return PARCELS[key].url + '/query?' + [
    'geometry=' + lng + ',' + lat,
    'geometryType=esriGeometryPoint',
    'inSR=4326',
    'spatialRel=esriSpatialRelIntersects',
    'outFields=*',
    'returnGeometry=true',
    'outSR=4326',
    'f=json'
  ].join('&');
}
function regridUrl(lat, lng, token) {
  return REGRID_POINT + '?lat=' + lat + '&lon=' + lng + '&return_geometry=true'
       + '&token=' + encodeURIComponent(token);
}

/* ── upstream ───────────────────────────────────────────────────────────── */

/* One JSON GET with a hard ceiling. The error carries a status or 'timeout'
   and nothing else — the body is never read on a failure, so it cannot be
   passed on by accident. */
function getJson(url, ms) {
  var ctl = new AbortController();
  var timer = setTimeout(function () { ctl.abort(); }, ms);
  return fetch(url, {
    method: 'GET',
    signal: ctl.signal,
    headers: { 'Accept': 'application/json',
               'User-Agent': 'ClearSky-OMEGA parcel (https://clearskyomega.com)' }
  }).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(function (j) { clearTimeout(timer); return j; },
          function (err) { clearTimeout(timer); throw err; });
}

/* ── who may spend ──────────────────────────────────────────────────────── */

/* billing/current → may this tenant ask Regrid. An override wins either
   way, then the add-on, then the tier. */
function regridEntitled(bill) {
  bill = bill || {};
  var ov = bill.toolOverrides || {};
  if (ov.parcel === true) return true;
  if (ov.parcel === false) return false;
  if (Array.isArray(bill.addons) && bill.addons.indexOf(REGRID_ADDON) >= 0) return true;
  return REGRID_TIERS.indexOf(String(bill.tier || '')) >= 0;
}

/* The tenant record, then billing. Staff pass without either. A record with
   no status at all is active — the same reading omega-tenant.js gives it
   (T.status = o.status || 'active'), so a tenant seeded before the field
   existed is not locked out of its own map. */
function entitle(caller) {
  if (caller.staff) return Promise.resolve({ regrid: true });
  /* No Firestore credential on the server (admin.js degraded mode): the
     caller is still a verified Firebase identity, the county layers are open
     public data, and the metered source needs the entitlement this cannot
     read — so county only, and say so in the log. */
  if (typeof A.isDegraded === 'function' && A.isDegraded()) {
    console.warn('[parcel]', caller.orgId, 'degraded — county layers only (no Firestore credential)');
    return Promise.resolve({ regrid: false, degraded: true });
  }
  return A.db().collection('omega_orgs').doc(caller.orgId).get().then(function (s) {
    var org = s.exists ? (s.data() || {}) : null;
    if (!org || (org.status || 'active') !== 'active') throw A.httpError(403, 'tenant is not active');
    return A.billingOf(caller.orgId).then(function (bill) { return { regrid: regridEntitled(bill) }; });
  });
}

/* ── the cache ──────────────────────────────────────────────────────────── */

function cacheKey(lat, lng) { return lat.toFixed(5) + '_' + lng.toFixed(5); }

/* A live hit or null. Anything wrong with the read — no Firestore in a
   test, a malformed row — is a miss, never an error: the cache is a saving,
   not a source. */
/* THE RING IN THE CACHE (2026-11-23). Firestore refuses an array inside an
   array, and a ring is one ([[lat,lng],…]), so every write of a hit was
   refused and logged, the cache held nothing and the metered source was
   asked for the same point again and again. The ring is kept FLAT
   (ringFlat: [lat,lng,lat,lng,…]) and rebuilt on the way out; the answer's
   shape is unchanged. A row in the old shape (a test, an emulator) still reads. */
function packHit(hit) {
  var o = {}; Object.keys(hit).forEach(function (k) { if (k !== 'ring') o[k] = hit[k]; });
  if (Array.isArray(hit.ring)) { o.ringFlat = []; hit.ring.forEach(function (p) { o.ringFlat.push(p[0], p[1]); }); }
  return o;
}
function unpackHit(d) {
  if (!d || !Array.isArray(d.ringFlat)) return d;
  var o = {}, ring = []; Object.keys(d).forEach(function (k) { if (k !== 'ringFlat') o[k] = d[k]; });
  for (var i = 0; i + 1 < d.ringFlat.length; i += 2) ring.push([d.ringFlat[i], d.ringFlat[i + 1]]);
  o.ring = ring; return o;
}
function cached(key) {
  return Promise.resolve().then(function () {
    return A.db().collection(CACHE).doc(key).get();
  }).then(function (s) {
    var d = s && s.exists ? s.data() : null;
    if (!d || !d.hit || !(d.expiresAt > Date.now())) return null;
    return unpackHit(d.hit);
  }, function () { return null; });
}
function remember(key, hit) {
  return Promise.resolve().then(function () {
    return A.db().collection(CACHE).doc(key).set({
      hit: packHit(hit), cachedAt: new Date().toISOString(), expiresAt: Date.now() + CACHE_TTL_MS
    });
  }).catch(function (e) { console.warn('[parcel] cache write failed —', e && e.message); });
}

/* ── handler ────────────────────────────────────────────────────────────── */

module.exports = A.handler(function (req) {
  if (req.method !== 'POST') throw A.httpError(405, 'POST only');

  return A.authenticate(req).then(function (caller) {
    var b = req.body && typeof req.body === 'object' ? req.body : {};
    var lat = num(b.lat), lng = num(b.lng);
    if (!(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180))
      throw A.httpError(400, 'lat and lng are required as finite numbers (lat -90..90, lng -180..180)');

    /* publicOnly: a card being opened (Site Finder) asks the public layers and never the metered source, whatever the
       plan carries. Kept under a key of its own, so its answer never stands in for a licensed one. */
    var pub = b.publicOnly === true;
    var key = cacheKey(lat, lng) + (b.near === true ? '_n' : '') + (pub ? '_p' : '');     /* a nearest-lot answer is never served to a caller that did not ask for one */
    return entitle(caller).then(function (ent) {
      return cached(key).then(function (hit) {
        if (hit) {
          console.log('[parcel]', caller.orgId, hit.source, 'at', lat.toFixed(4), lng.toFixed(4), 'from cache');
          return hit;
        }
        return lookup(caller, pub ? { regrid: false, publicOnly: true } : ent, lat, lng, { near: b.near === true }).then(function (out) {
          /* Awaited, because a serverless function may be frozen the moment
             it answers; remember() never rejects, so it cannot fail the answer. */
          if (!out.ok || NO_CACHE[out.source]) return out;       /* a view-only source's outline is never kept */
          return remember(key, out).then(function () { return out; });
        });
      });
    });
  });
});

/* The chain itself: Regrid when the key exists AND the tenant is entitled,
   then whichever county layers cover the point, then the honest miss. */
function lookup(caller, ent, lat, lng, opts) {
  var near = !!(opts && opts.near);
  var tried = [], notes = [];
  function attempt(name, fn) {
    tried.push(name);
    return fn().catch(function (err) {
      /* The name of the source and whether it timed out — never its body,
         never the URL (the Regrid one has the token in it). */
      /* a refused key is said as that (the status only): "did not answer" read as an outage for a month */
      var m = /^HTTP (\d{3})$/.exec(String(err && err.message || ''));
      var why = err && err.name === 'AbortError' ? 'timed out' : m && (m[1] === '401' || m[1] === '403') ? 'refused the key (HTTP ' + m[1] + ')' : m ? 'did not answer (HTTP ' + m[1] + ')' : 'did not answer';
      notes.push(name + ' ' + why);
      return null;
    });
  }

  var chain = Promise.resolve(null);
  var token = process.env.REGRID_TOKEN;
  if (token && ent.regrid) {
    chain = chain.then(function () {
      return attempt('regrid', function () {
        return getJson(regridUrl(lat, lng, token), TIMEOUT_MS).then(fromRegrid);
      });
    });
  }
  countiesAt(lat, lng).forEach(function (key) {
    chain = chain.then(function (hit) {
      if (hit) return hit;
      return attempt(key, function () {
        return getJson(countyUrl(key, lat, lng), TIMEOUT_MS).then(function (j) { return fromEsri(j, key, lat, lng); });
      });
    });
  });

  /* a state that serves its parcels through its own WMS (Oklahoma) */
  PS.wmsAt(lat, lng).forEach(function (w) {
    chain = chain.then(function (hit) {
      if (hit) return hit;
      return attempt(w.id, function () {
        return getJson(wmsUrl(w, lat, lng), TIMEOUT_MS).then(function (j) { return fromWms(j, w, lat, lng); });
      });
    });
  });

  if (near) {
    /* the point is on no lot in any public source: the nearest lot within NEAR_FT, from the same sources */
    countiesAt(lat, lng).forEach(function (key) {
      chain = chain.then(function (hit) {
        if (hit) return hit;
        return attempt(key + ' (nearest)', function () { return getJson(nearUrl(key, lat, lng), TIMEOUT_MS).then(function (j) { return fromEsriNear(j, key, lat, lng); }); });
      });
    });
    PS.wmsAt(lat, lng).forEach(function (w) {
      chain = chain.then(function (hit) {
        if (hit) return hit;
        return attempt(w.id + ' (nearest)', function () { return getJson(wmsNearUrl(w, lat, lng), TIMEOUT_MS).then(function (j) { return fromWmsNear(j, w, lat, lng); }); });
      });
    });
  }

  if (token && ent.regrid) {
    /* the same key's parcel TILES, the editor's own lines, when the point lookup gave nothing */
    chain = chain.then(function (hit) {
      if (hit) return hit;
      return attempt('regrid-tiles', function () { return fromTiles(lat, lng, token); });
    });
  }

  return chain.then(function (hit) {
    console.log('[parcel]', caller.orgId, hit ? hit.source : 'none',
                'at', lat.toFixed(4), lng.toFixed(4), 'tried', tried.join(',') || '-',
                token && !ent.regrid ? '(regrid not in tier)' : '',
                notes.length ? '(' + notes.join('; ') + ')' : '');
    if (hit) return hit;
    var out = { ok: false, reason: 'no parcel record here', tried: tried };
    if (notes.length) out.note = notes.join('; ');
    /* whether the licensed source was asked, in a word: a point no public
       layer covers reads the same as a rural one otherwise, and nobody could
       tell a missing key or plan from a missing parcel. Never the key. */
    if (ent.publicOnly) return out;
    out.licensed = !token ? 'not-configured' : !ent.regrid ? 'not-on-plan' : 'asked';
    return out;
  });
}

/* ── THE SEAM ────────────────────────────────────────────────────────────
   Two groups, and the distinction matters to a reader:

   PURE — for scripts/tests/tparcel.js. Runnable with no network and no
   credential; which county a point belongs to, a ring turned into [lat,lng],
   acres measured off that ring.

   IMPURE — lookup/cached/remember, exported so /api/embed-layout.js can reach
   THIS chain and THIS cache instead of carrying a second copy of the source
   order, the timeouts and the "a source that failed is not 'no parcel'" rule.
   Regrid is metered and the county layers move (Cook did in 2026); two copies
   of that would drift and the second one would be the one serving the public.
   CLAUDE.md records what three copies of orgAlias() already cost.

   `lookup` takes a caller only to log an orgId — it makes no authorisation
   decision, which is why the public caller can pass a bare { orgId } and must
   do its own gating first. Same shape as site-plan.js's _helpers. */
module.exports._helpers = {
  lookup: lookup, cached: cached, remember: remember, entitle: entitle,
  num: num, countiesAt: countiesAt, cleanRing: cleanRing,
  ringFromEsri: ringFromEsri, ringFromGeoJson: ringFromGeoJson, ringAcres: ringAcres,
  fieldMatching: fieldMatching, acresFromAttrs: acresFromAttrs, zoningFromAttrs: zoningFromAttrs,
  fromEsri: fromEsri, fromRegrid: fromRegrid, countyUrl: countyUrl,
  regridEntitled: regridEntitled, cacheKey: cacheKey, fromWms: fromWms, wmsUrl: wmsUrl, NO_CACHE: NO_CACHE, NEAR_FT: NEAR_FT, edgeFt: edgeFt, nearest: nearest, fromEsriNear: fromEsriNear, fromWmsNear: fromWmsNear, fromTile: fromTile, fromTiles: fromTiles, tileUrl: tileUrl, TILE_ZOOMS: TILE_ZOOMS, packHit: packHit, unpackHit: unpackHit,
  PARCELS: PARCELS, COUNTY_ORDER: COUNTY_ORDER, TIMEOUT_MS: TIMEOUT_MS,
  REGRID_TIERS: REGRID_TIERS, REGRID_ADDON: REGRID_ADDON, CACHE: CACHE, CACHE_TTL_MS: CACHE_TTL_MS
};
