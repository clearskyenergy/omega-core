/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   site-vicinity.js — WHAT STANDS ON AND AROUND A SITE, FROM THE PUBLIC RECORD
   (2026-12-27, Tommy, of a battery site's qualification gates: "it needs to
   use all the APIs and data we have from grid atlas and from site finder and
   the parcel information … if there is missing data go find it and make it
   work so that we can get through these gates").

   The Feasibility 0 study already read power, the parcel, fiber, water and
   flood. A battery site's first gate asks eight more things the platform had
   no reading for. Each is answered here by the public service that owns the
   record, at the site's own point and lot:

     jurisdiction  the county and the incorporated place (or none) the point
                   is in, and the county subdivision: the US Census Bureau's
                   boundaries. Who zones the lot follows from it.
     around        mapped fire hydrants and other fire water (tanks, ponds,
                   suction points), the roads the lot fronts on with their
                   mapped limits, the nearest fire station, pipelines, power
                   lines and rail on or beside the lot, streams and ditches
                   there, and the schools, places of worship, day care,
                   libraries and community centres a setback is measured
                   from: OpenStreetMap, through the Grid Atlas's own Overpass
                   client (never a second one). Its credit and licence are
                   osm.js's, the ONE record, and ride on the answer.
     neighbours    the buildings around the lot and what each is used for
                   (a residence, a school, a place of assembly): FEMA's USA
                   Structures, the door's one read of it shared with the
                   space analysis.
     wetlands      mapped wetlands on the lot and within 100 ft: the US Fish
                   and Wildlife Service's National Wetlands Inventory.
     soils         the soil map unit under the point: drainage, the depth to
                   the water table and to bedrock, hydric share, flooding
                   frequency: USDA NRCS's soil survey (Soil Data Access).
     terrain       the ground's elevation at the middle and the four
                   extremes of the lot: USGS's 3D Elevation Program.
     records       regulated environmental sites near the point (Superfund,
                   brownfields, hazardous-waste handlers, toxic releases):
                   EPA's facility registry map service.

   THE HONESTY RULE is the platform's own. A service that did not answer is
   `failed` ("not read"), never "none". "none" is said only when the service
   answered and had nothing there, and each `none` says what it does not
   mean: OpenStreetMap maps hydrants where a volunteer has walked, the
   wetlands inventory is drawn from aerial photographs, a soil survey is not
   a boring. Nothing here is a survey, a delineation, a locate or a fire
   marshal's answer; each reading says who confirms it.

   Pure parsers (jurisdictionOf, aroundOf, neighboursOf, wetlandsOf, soilsOf,
   terrainOf, recordsOf) and one reader (read) with injected clients. Server
   only: the browser gets the answer, never a service or a field name. */
'use strict';

var BK = require('./osm-backup');  /* what other public records hold of it when the map does not answer */
var OSM = require('./osm');        /* the ONE record of OpenStreetMap's credit and licence */

var VERSION = 2;                   /* 2: other fire water, waterways, community places, a road's height limit, the credit */
var FT = 3.28084, M_LAT = 110540, M_LNG = 111320;
/* how long each part may take. The elevation service answered in 13 to 29 s a point on the day it was checked
   (2026-12-27; a second or two is its usual), so it has as long as the map has: at 8 s it was simply never read. */
var WAIT = { jurisdiction: 9000, around: 20000, wetlands: 10000, soils: 9000, terrain: 20000, records: 9000 };
var BACKUP_MS = 8000;
var NEAR_FT = 100;                 /* "beside the lot": a wetland, a pipeline or a line this close is said */
var HYDRANT_FT = 400;              /* the model fire code's distance; the rule itself is bess-qualification.js's */
var NEIGHBOUR_FT = 300;            /* how far past the lot line the buildings are read */
var RECORDS_M = 402;               /* a quarter of a mile */

var CENSUS_GEO = 'https://geocoding.geo.census.gov/geocoder/geographies/coordinates';
var TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb';
var TIGER_LAYERS = { place: TIGER + '/Places_CouSub_ConCity_SubMCD/MapServer/4', subdivision: TIGER + '/Places_CouSub_ConCity_SubMCD/MapServer/1', county: TIGER + '/State_County/MapServer/1' };
var NWI = 'https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer/0';
var SDA = 'https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest';
var EPQS = 'https://epqs.nationalmap.gov/v1/json';
var EPA = 'https://geopub.epa.gov/arcgis/rest/services/EMEF/efpoints/MapServer';
/* EPA's layers, by the name each carries in the service (the reader checks the name it is answered) */
var EPA_LAYERS = [{ id: 0, key: 'superfund', label: 'Superfund site' }, { id: 5, key: 'brownfield', label: 'brownfield' }, { id: 4, key: 'hazwaste', label: 'hazardous-waste handler' }, { id: 1, key: 'toxics', label: 'toxic-release reporter' }];
var SOURCES = {
  jurisdiction: 'US Census Bureau boundaries',
  around: 'OpenStreetMap contributors',
  neighbours: 'FEMA USA Structures',
  wetlands: 'US Fish and Wildlife Service, National Wetlands Inventory',
  soils: 'USDA NRCS soil survey (Soil Data Access)',
  terrain: 'USGS 3D Elevation Program',
  records: 'EPA facility registry'
};
var STATE_FIPS = { '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL', '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME', '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND', '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT', '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI', '56': 'WY', '72': 'PR' };

function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 120); }
function num(v) { return v == null || v === '' || !isFinite(Number(v)) ? null : Number(v); }
function ft(m) { return Math.round(m * FT); }
function failed(what, e) { return { status: 'failed', note: what + ' did not answer' + (e ? ' (' + str(e && e.message || e, 60) + ')' : '') + '.' }; }
/* a key by its last part, whatever the service prefixes it with ("Wetlands.ACRES", "ACRES") */
function pick(a, names) {
  var i, k, low;
  for (i = 0; i < names.length; i++) for (k in a) if (Object.prototype.hasOwnProperty.call(a, k)) {
    low = k.toLowerCase(); if ((low === names[i] || low.slice(-(names[i].length + 1)) === '.' + names[i]) && a[k] != null && a[k] !== '') return a[k];
  }
  return null;
}

/* ── geometry, in metres about one origin (a lot is under a mile across) ── */
function projector(lat0, lng0) { var k = Math.cos(lat0 * Math.PI / 180) || 1; return function (lat, lng) { return [(lng - lng0) * M_LNG * k, (lat - lat0) * M_LAT]; }; }
function segDist(p, a, b) {
  var dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  var x = a[0] + t * dx - p[0], y = a[1] + t * dy - p[1];
  return Math.sqrt(x * x + y * y);
}
function inRing(p, ring) {
  var inside = false;
  for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    var a = ring[i], b = ring[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function edgeDist(p, ring) { var d = Infinity; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) d = Math.min(d, segDist(p, ring[j], ring[i])); return d; }
/* how far a point is from the lot: 0 on it */
function lotDist(p, ring) { return inRing(p, ring) ? 0 : edgeDist(p, ring); }
function cross(a, b, c, d) {
  function o(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
  var d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
/* a line (or an outline) against the lot: 0 when it is on or across it, else the gap between them */
function lineLotDist(line, ring) {
  var i, j, k, d = Infinity;
  for (i = 0; i < line.length; i++) { if (inRing(line[i], ring)) return 0; d = Math.min(d, edgeDist(line[i], ring)); }
  for (i = 1; i < line.length; i++) for (j = 0, k = ring.length - 1; j < ring.length; k = j++) { if (cross(line[i - 1], line[i], ring[k], ring[j])) return 0; }
  for (j = 0; j < ring.length; j++) for (i = 1; i < line.length; i++) d = Math.min(d, segDist(ring[j], line[i - 1], line[i]));
  return d;
}
function pointLineDist(p, line) { if (line.length === 1) return Math.sqrt(Math.pow(p[0] - line[0][0], 2) + Math.pow(p[1] - line[0][1], 2)); var d = Infinity; for (var i = 1; i < line.length; i++) d = Math.min(d, segDist(p, line[i - 1], line[i])); return d; }
function compass(dx, dy) { var a = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360; return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(a / 45) % 8]; }
/* the lot as the readers use it: its outline in metres, its middle, its reach */
function frame(lat, lng, ring) {
  var ok = Array.isArray(ring) && ring.length >= 3 ? ring.filter(function (p) { return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]); }) : [];
  if (ok.length < 3) return { lat: lat, lng: lng, proj: projector(lat, lng), ring: null, pt: [0, 0], reachM: 0, box: null };
  var la = ok.map(function (p) { return p[0]; }), lo = ok.map(function (p) { return p[1]; });
  var box = { s: Math.min.apply(null, la), n: Math.max.apply(null, la), w: Math.min.apply(null, lo), e: Math.max.apply(null, lo) };
  var clat = (box.s + box.n) / 2, clng = (box.w + box.e) / 2, proj = projector(clat, clng), r = ok.map(function (p) { return proj(p[0], p[1]); }), reach = 0;
  r.forEach(function (p) { reach = Math.max(reach, Math.sqrt(p[0] * p[0] + p[1] * p[1])); });
  return { lat: clat, lng: clng, proj: proj, ring: r, pt: proj(lat, lng), reachM: reach, box: box, wgs: ok };
}

/* ── 1. JURISDICTION: the Census geocoder's geographies at the point ───── */
function geoUrl(lat, lng) {
  return CENSUS_GEO + '?x=' + (+lng).toFixed(6) + '&y=' + (+lat).toFixed(6) + '&benchmark=Public_AR_Current&vintage=Current_Current&layers=' +
    encodeURIComponent('States,Counties,Incorporated Places,County Subdivisions') + '&format=json';
}
function kindOf(full, base) { var rest = str(full, 120).slice(str(base, 120).length).trim().toLowerCase(); return /^[a-z ]{3,30}$/.test(rest) ? rest : ''; }
function shape(state, county, place, sub, via) {
  var sf = str(state && (state.STATE || state.GEOID) || county && county.STATE, 2), abbr = str(state && state.STUSAB, 2).toUpperCase() || STATE_FIPS[sf] || '';
  var fips = str(county && county.GEOID, 5);
  if (!county || !/^\d{5}$/.test(fips)) throw new Error('no county in the answer');
  return { status: 'read', state: abbr, stateFips: sf || fips.slice(0, 2),
    county: { name: str(county.BASENAME || county.NAME, 80), full: str(county.NAME, 100), fips: fips },
    incorporated: !!place,
    place: place ? { name: str(place.BASENAME || place.NAME, 80), full: str(place.NAME, 100), kind: kindOf(place.NAME, place.BASENAME) } : null,
    subdivision: sub ? { name: str(sub.BASENAME || sub.NAME, 80), full: str(sub.NAME, 100), kind: kindOf(sub.NAME, sub.BASENAME) } : null,
    via: via, source: SOURCES.jurisdiction };
}
function jurisdictionOf(j) {
  var g = j && j.result && j.result.geographies;
  if (!g || typeof g !== 'object') throw new Error('no geographies in the answer');
  function first(name) { var a = g[name]; return Array.isArray(a) && a.length ? a[0] : null; }
  return shape(first('States'), first('Counties'), first('Incorporated Places'), first('County Subdivisions'), 'geocoder');
}
function tigerUrl(layer, lat, lng) {
  return layer + '/query?f=json&geometry=' + encodeURIComponent((+lng).toFixed(6) + ',' + (+lat).toFixed(6)) + '&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=' +
    encodeURIComponent('NAME,BASENAME,GEOID,STATE') + '&returnGeometry=false';
}
function attrs(j) { if (!j || j.error || !Array.isArray(j.features)) throw new Error('no features in the answer'); return j.features.length ? j.features[0].attributes || {} : null; }
function readJurisdiction(lat, lng, deps, ms) {
  return deps.fetchJson(geoUrl(lat, lng), { timeoutMs: ms }).then(jurisdictionOf).catch(function () {
    /* the geocoder is the slower of the Census's two services and drops requests: the boundary layers answer the same question */
    var t = Math.min(ms, 6000);
    return Promise.all([deps.fetchJson(tigerUrl(TIGER_LAYERS.county, lat, lng), { timeoutMs: t }).then(attrs),
      deps.fetchJson(tigerUrl(TIGER_LAYERS.place, lat, lng), { timeoutMs: t }).then(attrs),
      deps.fetchJson(tigerUrl(TIGER_LAYERS.subdivision, lat, lng), { timeoutMs: t }).then(attrs).catch(function () { return null; })])
      .then(function (r) { return shape(null, r[0], r[1], r[2], 'boundary layers'); });
  });
}

/* ── 2. AROUND THE LOT: OpenStreetMap, one union query ─────────────────── */
var WALK = { footway: 1, path: 1, cycleway: 1, steps: 1, pedestrian: 1, bridleway: 1, corridor: 1, proposed: 1, construction: 1, platform: 1, elevator: 1, bus_guideway: 1, raceway: 1 };
var MINOR = { service: 1, track: 1 };
var ROAD_WORD = { motorway: 'motorway', trunk: 'trunk road', primary: 'primary road', secondary: 'secondary road', tertiary: 'collector road', unclassified: 'local road', residential: 'residential street', service: 'service drive', track: 'track', living_street: 'residential street', motorway_link: 'ramp', trunk_link: 'ramp', primary_link: 'ramp', secondary_link: 'ramp', tertiary_link: 'ramp' };
/* The five buildings Illinois's siting statutes call an "occupied community building" (a school, a place of worship,
   a day care, a public library, a community centre), as OpenStreetMap tags them. The word is what the page prints. */
var COMMUNITY_PLACE = { school: 'school', kindergarten: 'preschool or day care', childcare: 'day care', place_of_worship: 'place of worship', library: 'library', community_centre: 'community centre' };
/* water a fire engine can draw from that is not a hydrant: whether any of it counts is the fire marshal's answer */
var FIRE_WATER = { water_tank: 'fire water tank', suction_point: 'suction point', fire_water_pond: 'fire pond' };
var WATERWAY = { river: 'river', stream: 'stream', canal: 'canal', drain: 'drain', ditch: 'ditch' };
/* what the map is asked for, in the words the credit names it by */
var AROUND_WHAT = ['hydrants and other fire water', 'roads', 'fire stations', 'pipelines and power lines', 'railways', 'waterways', 'community places'];
function aroundRadii(fr) { var r = Math.min(1500, Math.round(fr.reachM)); return { hydrant: r + 200, road: r + 90, utility: r + 90, community: r + 95, station: 8000 }; }
function keys(o) { return '^(' + Object.keys(o).join('|') + ')$'; }
function aroundQuery(fr) {
  var R = aroundRadii(fr), at = function (r) { return '(around:' + r + ',' + fr.lat.toFixed(6) + ',' + fr.lng.toFixed(6) + ');'; };
  return '[out:json][timeout:25];(' +
    'node["emergency"="fire_hydrant"]' + at(R.hydrant) +
    'way["highway"]' + at(R.road) +
    'way["man_made"="pipeline"]' + at(R.utility) +
    'way["power"~"^(line|minor_line|cable)$"]' + at(R.utility) +
    'way["railway"~"^(rail|light_rail)$"]' + at(R.utility) +
    'way["waterway"~"' + keys(WATERWAY) + '"]' + at(R.utility) +
    'nw["amenity"~"' + keys(COMMUNITY_PLACE) + '"]' + at(R.community) +
    'nw["emergency"~"' + keys(FIRE_WATER) + '"]' + at(R.hydrant) +
    ');out geom;nwr["amenity"="fire_station"]' + at(R.station) + 'out tags center;';
}
/* a tagged width: "6.5", "6.5 m", "22 ft", "22'" → feet */
function widthFt(v) {
  var s = str(v, 20).toLowerCase(), m = /^(\d+(?:\.\d+)?)\s*(m|ft|feet|')?$/.exec(s);
  if (!m) return null; var x = Number(m[1]);
  return m[2] && m[2] !== 'm' ? Math.round(x) : Math.round(x * FT);
}
function aroundOf(elements, fr) {
  var hyd = [], roads = [], util = [], water = [], places = [], fireWater = [], station = null, has = !!fr.ring, far = {};
  function gap(line) { return has ? lineLotDist(line, fr.ring) : pointLineDist(fr.pt, line); }
  function fromPoint(p) { return has ? lotDist(p, fr.ring) : Math.sqrt(Math.pow(p[0] - fr.pt[0], 2) + Math.pow(p[1] - fr.pt[1], 2)); }
  /* a mapped THING (a school, a tank) is a node or an outline: how far it is from the lot, and where its middle lies.
     An outline that holds the whole lot (school grounds the lot is part of) is ON the lot, as a wetland is. */
  function thing(el) {
    var line = null, at = null;
    if (el.type === 'node' && isFinite(el.lat) && isFinite(el.lon)) at = fr.proj(el.lat, el.lon);
    else if (el.type === 'way' && Array.isArray(el.geometry)) {
      line = el.geometry.filter(function (g) { return g && isFinite(g.lat) && isFinite(g.lon); }).map(function (g) { return fr.proj(g.lat, g.lon); });
      if (line.length < 2) return null;
      at = [0, 0]; line.forEach(function (q) { at[0] += q[0]; at[1] += q[1]; }); at[0] /= line.length; at[1] /= line.length;
    }
    if (!at) return null;
    var d = line ? gap(line) : fromPoint(at);
    if (line && d > 0 && line.length >= 4 && inRing(has ? fr.ring[0] : fr.pt, line)) d = 0;
    return { m: d, side: compass(at[0], at[1]) };
  }
  (elements || []).forEach(function (el) {
    var t = el && el.tags || {};
    if (el.type === 'node' && t.emergency === 'fire_hydrant' && isFinite(el.lat) && isFinite(el.lon)) {
      var p = fr.proj(el.lat, el.lon); hyd.push({ m: fromPoint(p), kind: str(t['fire_hydrant:type'], 20) });
      return;
    }
    if (FIRE_WATER[t.emergency]) { var fw = thing(el); if (fw) fireWater.push({ m: fw.m, word: FIRE_WATER[t.emergency], side: fw.side }); return; }
    if (COMMUNITY_PLACE[t.amenity]) { var cp = thing(el); if (cp) places.push({ m: cp.m, kind: t.amenity, word: COMMUNITY_PLACE[t.amenity], name: str(t.name, 80), side: cp.side }); return; }
    if (t.amenity === 'fire_station') {
      var c = el.center || el, q; if (!isFinite(c.lat) || !isFinite(c.lon)) return;
      q = fr.proj(c.lat, c.lon); var dm = Math.sqrt(Math.pow(q[0] - fr.pt[0], 2) + Math.pow(q[1] - fr.pt[1], 2));
      if (!station || dm < station.m) station = { m: dm, name: str(t.name || t.operator, 80) };
      return;
    }
    if (el.type !== 'way' || !Array.isArray(el.geometry) || el.geometry.length < 2) return;
    var line = el.geometry.filter(function (g) { return g && isFinite(g.lat) && isFinite(g.lon); }).map(function (g) { return fr.proj(g.lat, g.lon); });
    if (line.length < 2) return;
    if (t.highway) {
      if (WALK[t.highway]) return;
      /* a road is mapped in pieces (a way ends at every junction): how far the lot's corners are from the ROAD is the
         least over its pieces, corner by corner, or a short piece at the frontage would make a shallow lot read deep */
      var d = gap(line), nm = str(t.name || t.ref, 80), minor = !!MINOR[t.highway], key = (nm || t.highway) + '|' + minor;
      if (has) { var fv = far[key] || (far[key] = fr.ring.map(function () { return Infinity; })); fr.ring.forEach(function (v, i) { fv[i] = Math.min(fv[i], pointLineDist(v, line)); }); }
      roads.push({ m: d, name: nm, klass: t.highway, word: ROAD_WORD[t.highway] || 'road', lanes: num(t.lanes), widthFt: widthFt(t.width), surface: str(t.surface, 30),
        closed: /^(private|no)$/.test(str(t.access, 12)), minor: minor, maxWeight: str(t.maxweight, 20), maxHeight: str(t.maxheight, 20), bridge: !!t.bridge && t.bridge !== 'no', key: key });
      return;
    }
    if (WATERWAY[t.waterway]) {
      var wg = gap(line); if (wg * FT > NEAR_FT) return;
      /* a stream is mapped in pieces, like a road: the nearest piece of each name is the one said */
      water.push({ m: wg, kind: t.waterway, word: WATERWAY[t.waterway], name: str(t.name, 80), crosses: wg === 0, piped: !!t.tunnel && t.tunnel !== 'no', seasonal: t.intermittent === 'yes' });
      return;
    }
    var kind = t.man_made === 'pipeline' ? 'pipeline' : t.power === 'cable' ? 'power cable' : t.power ? 'power line' : t.railway ? 'railway' : '';
    if (!kind) return;
    var g = gap(line); if (g * FT > NEAR_FT) return;
    var kv = num(String(t.voltage || '').split(';')[0]);
    util.push({ m: g, kind: kind, crosses: g === 0, underground: t.location === 'underground' || t.power === 'cable' || (t.man_made === 'pipeline' && t.location !== 'overground' && t.location !== 'overhead'),
      what: kind === 'pipeline' ? str(t.substance || t.type, 30) : kind === 'railway' ? str(t.name || t.operator, 60) : kv ? Math.round(kv / 100) / 10 + ' kV' : '', operator: str(t.operator, 60) });
  });
  var near = function (a, b) { return a.m - b.m; };
  hyd.sort(near); roads.sort(near); util.sort(near); water.sort(near); places.sort(near); fireWater.sort(near);
  /* one line a named stream, the nearest piece of it; one line a place (a school mapped as a point AND as its grounds is one school) */
  var wSeen = {}, pSeen = {};
  water = water.filter(function (w) { var k = (w.name || w.word) + '|' + w.piped; if (wSeen[k]) return false; wSeen[k] = 1; return true; });
  places = places.filter(function (x) { var k = x.kind + '|' + (x.name || Math.round(x.m / 30)); if (pSeen[k]) return false; pSeen[k] = 1; return true; });
  /* the roads the lot fronts on: public ones first, the nearest of each name once */
  var seen = {}, front = [];
  roads.forEach(function (r) { if (seen[r.key] || r.m * FT > 150) return; seen[r.key] = 1; front.push(r); });
  var pub = front.filter(function (r) { return !r.minor && !r.closed; }), best = pub[0] || null;
  /* THE LOT'S ROAD is the nearest public one. Where several are as near (a corner lot, a slip ramp beside the street it
     leaves), it is the named street a person would give, never the ramp: found on real map data (Aurora, 2026-12-27),
     where an unnamed ramp at the same distance was being read as the road the lot fronts on. */
  if (best) { var tie = pub.filter(function (r) { return r.m <= best.m + 15; }); best = tie.filter(function (r) { return r.name && !/_link$/.test(r.klass); })[0] || tie.filter(function (r) { return r.name; })[0] || best; }
  var R = aroundRadii(fr);
  return { status: 'read', basis: has ? 'lot' : 'point', source: SOURCES.around,
    hydrants: { mapped: hyd.length, nearestFt: hyd.length ? ft(hyd[0].m) : null, within: hyd.filter(function (h) { return h.m * FT <= HYDRANT_FT; }).length, withinFt: HYDRANT_FT, searchedFt: ft(Math.max(0, R.hydrant - fr.reachM)) },
    roads: { read: roads.length, frontage: front.slice(0, 4).map(function (r) { return { name: r.name, klass: r.klass, word: r.word, lanes: r.lanes, widthFt: r.widthFt, surface: r.surface, closed: r.closed, minor: r.minor, ft: ft(r.m), maxWeight: r.maxWeight, maxHeight: r.maxHeight, bridge: r.bridge }; }),
      publicRoad: best ? { name: best.name, word: best.word, klass: best.klass, lanes: best.lanes, widthFt: best.widthFt, surface: best.surface, ft: ft(best.m) } : null,
      reachFt: best && has && far[best.key] ? ft(Math.max.apply(null, far[best.key])) : null },
    fireStation: station ? { name: station.name, mi: Math.round(station.m / 1609.344 * 10) / 10 } : null,
    utilities: util.slice(0, 8).map(function (u) { return { kind: u.kind, what: u.what, operator: u.operator, ft: ft(u.m), crosses: u.crosses, underground: u.underground }; }),
    /* other fire water within the hydrant search: never a hydrant, and whether it counts is the fire marshal's answer */
    fireWater: fireWater.slice(0, 4).map(function (w) { return { word: w.word, ft: ft(w.m), side: w.side }; }),
    /* streams, rivers, canals, drains and ditches on or within `nearFt` of the lot */
    water: water.slice(0, 6).map(function (w) { return { kind: w.kind, word: w.word, name: w.name, ft: ft(w.m), crosses: w.crosses, piped: w.piped, seasonal: w.seasonal }; }),
    /* the community places a setback is measured from, within `withinFt` of the lot line. A place is mapped as a point
       or as its GROUNDS, so the distance is to the mapped shape, which is never farther than the building itself. */
    community: { count: places.length, withinFt: ft(Math.max(0, R.community - fr.reachM)), within150: places.filter(function (x) { return x.m * FT < 150; }).length,
      list: places.slice(0, 6).map(function (x) { return { kind: x.kind, word: x.word, name: x.name, ft: ft(x.m), side: x.side, on: x.m === 0 }; }) },
    nearFt: NEAR_FT, credit: OSM.credit(AROUND_WHAT) };
}

/* ── 3. THE NEIGHBOURS: FEMA's structures past the lot line ────────────── */
var COMMUNITY = /^(education|assembly|government)$/i;
function neighboursOf(built, fr) {
  if (!built || built.ok !== true) return { status: 'failed', note: str(built && built.reason, 160) || 'The buildings around the lot were not read.' };
  if (!Array.isArray(built.near)) return { status: 'failed', note: 'The buildings around the lot were not read.' };
  if (!fr.ring) return { status: 'failed', note: 'No lot outline to measure from.' };
  var homes = [], comm = [], unk = [], other = 0;
  built.near.forEach(function (b) {
    if (!b || !Array.isArray(b.ring) || b.ring.length < 3) return;
    var line = b.ring.map(function (p) { return fr.proj(p[0], p[1]); }), d = lineLotDist(line, fr.ring), cx = 0, cy = 0;
    line.forEach(function (p) { cx += p[0]; cy += p[1]; }); cx /= line.length; cy /= line.length;
    var rec = { ft: ft(d), side: compass(cx, cy), use: str(b.use, 60), klass: str(b.klass, 30) };
    if (/^residential$/i.test(rec.klass)) homes.push(rec); else if (COMMUNITY.test(rec.klass)) comm.push(rec); else if (!rec.klass) unk.push(rec); else other++;
  });
  homes.sort(function (a, b) { return a.ft - b.ft; }); comm.sort(function (a, b) { return a.ft - b.ft; }); unk.sort(function (a, b) { return a.ft - b.ft; });
  var pad = num(built.padFt) || NEIGHBOUR_FT;
  return { status: 'read', source: str(built.source, 60) || SOURCES.neighbours, withinFt: pad, partial: built.partial === true,
    residences: { count: homes.length, nearest: homes[0] || null, within150: homes.filter(function (h) { return h.ft < 150; }).length },
    community: { count: comm.length, nearest: comm[0] || null, within150: comm.filter(function (h) { return h.ft < 150; }).length },
    /* the record gives no use for these: one of them may be a home, so they are counted and never called clear */
    unrecorded: { count: unk.length, nearestFt: unk.length ? unk[0].ft : null, within150: unk.filter(function (h) { return h.ft < 150; }).length },
    other: other };
}

/* THE NEIGHBOURS A SETBACK IS MEASURED FROM: the residences and the community buildings within `withinFt` of the lot
   line, nearest first, each as assess-space's measure takes a building that is not on the lot. Null when the
   buildings around the lot were not read: a setback is never measured against nothing and called clear. */
function setbackNeighbours(built, lat, lng, ring, withinFt) {
  if (!built || built.ok !== true || !Array.isArray(built.near)) return null;
  var fr = frame(Number(lat), Number(lng), ring), out = [];
  if (!fr.ring) return null;
  built.near.forEach(function (b) {
    if (!b || !Array.isArray(b.ring) || b.ring.length < 3) return;
    var k = str(b.klass, 30); if (!/^residential$/i.test(k) && !COMMUNITY.test(k)) return;
    var d = lineLotDist(b.ring.map(function (p) { return fr.proj(p[0], p[1]); }), fr.ring) * FT;
    if (d < withinFt) out.push({ ring: b.ring, off: true, clearFt: withinFt, ft: Math.round(d) });
  });
  out.sort(function (a, b) { return a.ft - b.ft; });
  return out.slice(0, 60);
}

/* ── 4. WETLANDS: the National Wetlands Inventory on and beside the lot ── */
function wetlandsUrl(fr) {
  var pad = (NEAR_FT / FT) + 5, dLat = pad / M_LAT, dLng = pad / (M_LNG * (Math.cos(fr.lat * Math.PI / 180) || 1));
  var b = fr.box || { s: fr.lat, n: fr.lat, w: fr.lng, e: fr.lng };
  var env = [(b.w - dLng).toFixed(6), (b.s - dLat).toFixed(6), (b.e + dLng).toFixed(6), (b.n + dLat).toFixed(6)].join(',');
  return NWI + '/query?f=json&where=1%3D1&geometry=' + encodeURIComponent(env) + '&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=true&geometryPrecision=6';
}
/* HOW MUCH OF THE LOT IS MAPPED WET (2026-12-30, 1000 E State Pkwy: "0.88 ac; 3.18 ac" on a 3.22-acre lot were the
   whole wetlands; about 0.9 acre of them was on the lot, most of that under the building already standing). Counted on
   a grid over the lot, holes left out, a place two outlines share counted once. `built` is the door's one FEMA read;
   without it nothing is said of buildings. Null with no lot outline. */
var COVER_CELLS = 40000;
function coverOf(shapes, fr, built) {
  if (!fr.ring || !shapes.length) return null;
  var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  fr.ring.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
  var g = Math.max(0.5, Math.sqrt((x1 - x0) * (y1 - y0) / COVER_CELLS)), lot = 0, wet = 0, under = 0, each = shapes.map(function () { return 0; });
  var known = !!(built && built.ok === true && Array.isArray(built.list)), blds = known ? built.list.filter(function (b) { return b && Array.isArray(b.ring) && b.ring.length >= 3; }).map(function (b) { return b.ring.map(function (p) { return fr.proj(p[0], p[1]); }); }) : [];
  function within(p, lines) { var odd = false; lines.forEach(function (l) { if (inRing(p, l)) odd = !odd; }); return odd; }
  for (var x = x0 + g / 2; x < x1; x += g) for (var y = y0 + g / 2; y < y1; y += g) {
    var p = [x, y], hit = false; if (!inRing(p, fr.ring)) continue;
    lot++;
    for (var i = 0; i < shapes.length; i++) if (within(p, shapes[i])) { each[i]++; hit = true; }
    if (!hit) continue;
    wet++; if (blds.some(function (b) { return inRing(p, b); })) under++;
  }
  if (!lot) return null;
  var sq = g * g * FT * FT, sqFt = Math.round(wet * sq), pct = wet / lot * 100, uPct = known && wet ? Math.round(under / wet * 100) : null, n = blds.length;
  var words = !wet ? 'at the lot line only, covering none of it that can be measured' : 'covering about ' + (sqFt >= 4356 ? Math.round(sqFt / 4356) / 10 + ' ac' : Math.max(100, Math.round(sqFt / 100) * 100).toString().replace(/\B(?=(\d{3})+$)/g, ',') + ' sq ft') + ' (' + (pct < 1 ? 'under 1' : Math.round(pct)) + '%) of it' +
    (uPct ? ', about ' + uPct + '% of that under the ' + (n === 1 ? 'building' : 'buildings') + ' on record' : '');
  return { sqFt: sqFt, pct: Math.round(pct * 10) / 10, underBuildingPct: uPct, each: each.map(function (c) { return Math.round(c * sq); }), words: words };
}
function wetlandsOf(j, fr, built) {
  if (!j || j.error || !Array.isArray(j.features)) throw new Error(j && j.error && j.error.message ? str(j.error.message, 80) : 'no features in the answer');
  var on = [], near = [], shapes = [];
  j.features.forEach(function (f) {
    var a = f.attributes || {}, rings = f.geometry && f.geometry.rings || [], d = Infinity, lines = [];
    rings.forEach(function (r) {
      var line = r.filter(function (p) { return p && isFinite(p[0]) && isFinite(p[1]); }).map(function (p) { return fr.proj(p[1], p[0]); });
      if (line.length < 3) return;
      lines.push(line);
      if (fr.ring) { d = Math.min(d, lineLotDist(line, fr.ring)); if (d > 0 && inRing(fr.ring[0], line)) d = 0; }
      else d = Math.min(d, inRing(fr.pt, line) ? 0 : edgeDist(fr.pt, line));
    });
    if (!isFinite(d) || d * FT > NEAR_FT) return;
    var rec = { type: str(pick(a, ['wetland_type']), 60) || 'Wetland', code: str(pick(a, ['attribute']), 30), acres: num(pick(a, ['acres'])) != null ? Math.round(num(pick(a, ['acres'])) * 100) / 100 : null, ft: ft(d) };
    if (d === 0) { on.push(rec); shapes.push(lines); } else near.push(rec);
  });
  near.sort(function (a, b) { return a.ft - b.ft; });
  var basis = fr.ring ? 'lot' : 'point', cover = coverOf(shapes, fr, built);
  if (cover) {
    cover.each.forEach(function (s, i) { on[i].onLotSqFt = s; });
    on.sort(function (a, b) { return b.onLotSqFt - a.onLotSqFt; }); delete cover.each;
  }
  if (!on.length && !near.length) return { status: 'none', basis: basis, source: SOURCES.wetlands, withinFt: NEAR_FT,
    note: 'No wetland is mapped on the ' + basis + ' or within ' + NEAR_FT + ' ft. The inventory is drawn from aerial photographs: it is not a delineation, and small or forested wetlands are missed.' };
  return { status: 'read', basis: basis, source: SOURCES.wetlands, withinFt: NEAR_FT, on: on.slice(0, 6), near: near.slice(0, 6), onCount: on.length, cover: cover,
    note: (cover && cover.underBuildingPct >= 50 ? 'Most of what is mapped on the lot is under a building, so the map may be older than the building. ' : '') + 'Mapped from aerial photographs, not delineated on the ground. A wetland scientist confirms the line; the Army Corps and the state decide what is regulated.' };
}

/* ── 5. SOILS: the soil survey's map unit under the point ──────────────── */
function soilsQuery(lat, lng) {
  return 'SELECT TOP 1 ma.musym, ma.muname, ma.drclassdcd, ma.hydgrpdcd, ma.hydclprs, ma.wtdepannmin, ma.brockdepmin, ma.flodfreqdcd, ma.slopegraddcp ' +
    'FROM SDA_Get_Mukey_from_intersection_with_WktWgs84(\'point(' + (+lng).toFixed(6) + ' ' + (+lat).toFixed(6) + ')\') AS k INNER JOIN muaggatt AS ma ON ma.mukey = k.mukey';
}
function inches(cm) { var x = num(cm); return x == null ? null : Math.round(x / 2.54); }
function soilsOf(j) {
  var t = j && j.Table;
  if (!j || typeof j !== 'object' || (t !== undefined && !Array.isArray(t))) throw new Error('no table in the answer');
  if (!Array.isArray(t) || t.length < 2) return { status: 'none', source: SOURCES.soils, note: 'The soil survey has no map unit at this point (urban land and water are often unsurveyed).' };
  var cols = t[0].map(function (c) { return String(c).toLowerCase(); }), row = t[1], a = {};
  cols.forEach(function (c, i) { a[c] = row[i]; });
  var hyd = num(a.hydclprs);
  return { status: 'read', source: SOURCES.soils, unit: str(a.muname, 120), symbol: str(a.musym, 12), drainage: str(a.drclassdcd, 40), group: str(a.hydgrpdcd, 6),
    hydricPct: hyd, waterTableIn: inches(a.wtdepannmin), bedrockIn: inches(a.brockdepmin), flooding: str(a.flodfreqdcd, 30), slopePct: num(a.slopegraddcp),
    note: 'The soil survey is mapped at a scale of about 1:12,000 to 1:24,000: it says what kind of ground to expect, never what a boring finds.' };
}

/* ── 6. TERRAIN: elevation at the middle and the four extremes of the lot ─ */
function terrainPoints(fr) {
  if (fr.wgs && fr.wgs.length >= 3) {
    var n = fr.wgs[0], s = fr.wgs[0], e = fr.wgs[0], w = fr.wgs[0];
    fr.wgs.forEach(function (p) { if (p[0] > n[0]) n = p; if (p[0] < s[0]) s = p; if (p[1] > e[1]) e = p; if (p[1] < w[1]) w = p; });
    return [[fr.lat, fr.lng], n, e, s, w];
  }
  var d = 45, dLat = d / M_LAT, dLng = d / (M_LNG * (Math.cos(fr.lat * Math.PI / 180) || 1));
  return [[fr.lat, fr.lng], [fr.lat + dLat, fr.lng], [fr.lat, fr.lng + dLng], [fr.lat - dLat, fr.lng], [fr.lat, fr.lng - dLng]];
}
function terrainUrl(p) { return EPQS + '?x=' + (+p[1]).toFixed(6) + '&y=' + (+p[0]).toFixed(6) + '&wkid=4326&units=Feet&includeDate=false'; }
function elevationOf(j) { var v = num(j && j.value); return v != null && v > -1000 && v < 30000 ? v : null; }
function terrainOf(values, pts, fr) {
  var got = [];
  values.forEach(function (v, i) { if (v != null) got.push({ ft: v, at: fr.proj(pts[i][0], pts[i][1]) }); });
  if (got.length < 3) throw new Error(got.length + ' of ' + pts.length + ' points answered');
  var lo = got[0], hi = got[0];
  got.forEach(function (g) { if (g.ft < lo.ft) lo = g; if (g.ft > hi.ft) hi = g; });
  var run = Math.sqrt(Math.pow(hi.at[0] - lo.at[0], 2) + Math.pow(hi.at[1] - lo.at[1], 2)) * FT, relief = Math.round((hi.ft - lo.ft) * 10) / 10;
  return { status: 'read', source: SOURCES.terrain, basis: fr.ring ? 'lot' : 'point', points: got.length, elevationFt: Math.round(got[0].ft), reliefFt: relief, runFt: Math.round(run),
    gradePct: run > 20 ? Math.round(relief / run * 1000) / 10 : null, falls: run > 20 && relief >= 1 ? compass(lo.at[0] - hi.at[0], lo.at[1] - hi.at[1]) : '',
    note: 'Five points of the national elevation model, not a topographic survey: a swale or a berm between them is not seen.' };
}

/* ── 7. RECORDS: EPA's regulated sites within a quarter mile ───────────── */
function recordsUrl(layer, lat, lng) {
  return EPA + '/' + layer.id + '/query?f=json&where=1%3D1&geometry=' + encodeURIComponent((+lng).toFixed(6) + ',' + (+lat).toFixed(6)) + '&geometryType=esriGeometryPoint&inSR=4326&distance=' + RECORDS_M +
    '&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&outFields=*&returnGeometry=true&outSR=4326';
}
function recordsOf(answers, fr) {
  var found = [], read = 0, missed = [];
  answers.forEach(function (x) {
    var L = x.layer, j = x.json;
    if (!j || j.error || !Array.isArray(j.features)) { missed.push(L.label); return; }
    read++;
    j.features.forEach(function (f) {
      var a = f.attributes || {}, g = f.geometry || {}, p = isFinite(g.x) && isFinite(g.y) ? fr.proj(g.y, g.x) : null;
      found.push({ kind: L.key, label: L.label, name: str(pick(a, ['primary_name', 'facility_name', 'site_name', 'name']), 80), ft: p ? ft(fr.ring ? lotDist(p, fr.ring) : Math.sqrt(Math.pow(p[0] - fr.pt[0], 2) + Math.pow(p[1] - fr.pt[1], 2))) : null });
    });
  });
  if (!read) throw new Error('no layer answered');
  found.sort(function (a, b) { return (a.ft == null ? 1e9 : a.ft) - (b.ft == null ? 1e9 : b.ft); });
  var by = {}; found.forEach(function (f) { by[f.kind] = (by[f.kind] || 0) + 1; });
  var base = { source: SOURCES.records, withinFt: ft(RECORDS_M), layersRead: read, notRead: missed };
  if (!found.length) return Object.assign({ status: 'none', note: 'No Superfund site, brownfield, hazardous-waste handler or toxic-release reporter is registered within a quarter mile' + (missed.length ? ' in the layers that answered' : '') + '. A register is not a Phase I: it knows what was reported, not what is in the ground.' }, base);
  return Object.assign({ status: 'read', counts: by, list: found.slice(0, 8), note: 'Registered with EPA, which is not a finding of contamination. A Phase I environmental site assessment reads the records and the ground.' }, base);
}

/* ── the reader ─────────────────────────────────────────────────────────── */
function livePostJson(url, body, opts) {
  var ms = opts && opts.timeoutMs > 0 ? opts.timeoutMs : 9000, ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, ms);
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: ctl.signal, redirect: 'error' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (j) { clearTimeout(timer); return j; }, function (e) { clearTimeout(timer); throw e; });
}
/* opts: { ring: [[lat,lng],…] or null, OR A PROMISE of it (the door's parcel lookup: what needs only the point starts at
           once and the rest when the lot is in hand), built: a promise of the door's one FEMA read (structures.around),
           skip: { part: true } }
   deps: { fetchJson(url, { timeoutMs }), postJson(url, body, { timeoutMs }), overpass(query, ms), now(), deadline (epoch ms) } */
function read(lat, lng, opts, deps) {
  opts = opts || {}; deps = deps || {};
  lat = Number(lat); lng = Number(lng);
  var now = deps.now || Date.now, skip = opts.skip || {};
  var frame0 = Promise.resolve(opts.ring).then(function (ring) { return frame(lat, lng, ring); }, function () { return frame(lat, lng, null); });
  function left(ms) { return deps.deadline ? Math.max(0, Math.min(ms, deps.deadline - now())) : ms; }
  function part(key, what, run, wait) {
    if (skip[key]) return Promise.resolve({ status: 'failed', note: what + ' was not asked.' });
    return Promise.resolve(wait).then(function (fr) {
      var ms = left(WAIT[key] || 9000);
      if (ms < 400) return { status: 'failed', note: what + ' was not asked: the study ran out of time.' };
      return Promise.resolve().then(function () { return run(ms, fr); }).catch(function (e) { return failed(what, e); });
    });
  }
  /* the inventory's server refuses at once when it is busy ("The service is unavailable", in under a second, five runs of
     six on 2026-12-30) and answers a moment later: asked up to twice more, inside the time it was already given */
  function again(ask, ms) {
    var until = now() + ms, tries = 0;
    function go() {
      tries++;
      return Promise.resolve().then(function () { return ask(Math.max(1, until - now())); }).catch(function (e) {
        if (tries > 2 || until - now() < 2500) throw e;
        return new Promise(function (ok) { setTimeout(ok, deps.pauseMs != null ? deps.pauseMs : 900); }).then(go);
      });
    }
    return go();
  }
  function need(name) { if (!deps[name]) throw new Error('no client'); return deps[name]; }
  var aroundP = part('around', 'OpenStreetMap', function (ms, fr) {
    return Promise.resolve(need('overpass')(aroundQuery(fr), ms)).then(function (els) {
      /* roads within reach of the lot and a fire station within five miles: an answer with NOTHING in it is a mirror
         that answered empty, not open country, and is never read as "no hydrant, no road" */
      if (!Array.isArray(els) || !els.length) throw new Error('an empty answer, which is not believed');
      return aroundOf(els, fr);
    });
  }, frame0);
  /* asked only after the map failed; `around` stays failed, so what only the map holds still reads "not read" */
  var backupP = skip.around ? Promise.resolve(null) : Promise.all([aroundP, frame0]).then(function (x) {
    var ms = left(BACKUP_MS); if (x[0].status === 'read' || ms < 400 || !deps.fetchJson) return null;
    return BK.around(x[1], ms, { fetchJson: deps.fetchJson, radii: aroundRadii, aroundOf: aroundOf });
  }).catch(function () { return null; });
  return Promise.all([
    part('jurisdiction', 'The Census boundary service', function (ms) { need('fetchJson'); return readJurisdiction(lat, lng, deps, ms); }),
    aroundP,
    part('neighbours', 'FEMA\'s building footprints', function (ms, fr) { return Promise.resolve(opts.built).then(function (b) { return neighboursOf(b, fr); }); }, frame0),
    part('wetlands', 'The National Wetlands Inventory', function (ms, fr) { return again(function (give) { return need('fetchJson')(wetlandsUrl(fr), { timeoutMs: give }).then(function (j) { if (!j || j.error || !Array.isArray(j.features)) wetlandsOf(j, fr); return j; }); }, ms).then(function (j) { return Promise.resolve(opts.built).then(function (b) { return wetlandsOf(j, fr, b); }, function () { return wetlandsOf(j, fr, null); }); }); }, frame0),
    part('soils', 'The soil survey', function (ms) { return (deps.postJson || livePostJson)(SDA, { query: soilsQuery(lat, lng), format: 'JSON+COLUMNNAME' }, { timeoutMs: ms }).then(soilsOf); }),
    part('terrain', 'The elevation service', function (ms, fr) {
      var pts = terrainPoints(fr), f = need('fetchJson');
      return Promise.all(pts.map(function (p) { return again(function (give) { return f(terrainUrl(p), { timeoutMs: give }).then(elevationOf).then(function (ft) { if (ft == null) throw new Error('no elevation'); return ft; }); }, ms).catch(function () { return null; }); })).then(function (v) { return terrainOf(v, pts, fr); });
    }, frame0),
    part('records', 'EPA\'s facility registry', function (ms) {
      var f = need('fetchJson');
      return Promise.all(EPA_LAYERS.map(function (L) { return f(recordsUrl(L, lat, lng), { timeoutMs: ms }).then(function (j) { return { layer: L, json: j }; }, function () { return { layer: L, json: null }; }); }))
        .then(function (a) { return frame0.then(function (fr) { return recordsOf(a, fr); }); });
    }),
    frame0, backupP
  ]).then(function (r) {
    /* a credit a source's licence asks for rides with the facts it covers, and only with them: a map that did not
       answer left no fact behind and is not credited */
    var credits = [r[1] && r[1].status === 'read' ? r[1].credit : null].filter(Boolean);
    return { v: VERSION, at: new Date(now()).toISOString(), basis: r[7].ring ? 'lot' : 'point', jurisdiction: r[0], around: r[1], aroundBackup: r[8] || null, neighbours: r[2], wetlands: r[3], soils: r[4], terrain: r[5], records: r[6], sources: SOURCES, credits: credits };
  });
}

module.exports = { VERSION: VERSION, SOURCES: SOURCES, WAIT: WAIT, NEAR_FT: NEAR_FT, HYDRANT_FT: HYDRANT_FT, NEIGHBOUR_FT: NEIGHBOUR_FT, EPA_LAYERS: EPA_LAYERS, AROUND_WHAT: AROUND_WHAT, COMMUNITY_PLACE: COMMUNITY_PLACE, read: read, frame: frame,
  jurisdictionOf: jurisdictionOf, aroundQuery: aroundQuery, aroundOf: aroundOf, neighboursOf: neighboursOf, setbackNeighbours: setbackNeighbours, wetlandsOf: wetlandsOf, wetlandsUrl: wetlandsUrl, soilsQuery: soilsQuery, soilsOf: soilsOf,
  terrainPoints: terrainPoints, terrainOf: terrainOf, elevationOf: elevationOf, recordsOf: recordsOf, recordsUrl: recordsUrl, geoUrl: geoUrl, tigerUrl: tigerUrl, TIGER_LAYERS: TIGER_LAYERS,
  _t: { lineLotDist: lineLotDist, lotDist: lotDist, inRing: inRing, widthFt: widthFt, compass: compass, shape: shape } };
