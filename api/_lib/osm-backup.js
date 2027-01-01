/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   osm-backup.js — WHAT IS READ WHEN OPENSTREETMAP DOES NOT ANSWER
   (2026-12-30, Tommy, of a study that kept saying "Not read" for hydrants,
   fire access and natural gas: "Get it done").

   OpenStreetMap stays the first reading: it is the fullest. Its public
   servers refuse a busy caller, though, and then a study read none of three
   things that other public records also hold. Each is asked for here ONLY
   after the map failed, and is said in the name of the record that answered:

     roads         the US Census Bureau's road lines (TIGERweb): the street
                   the lot fronts on and how deep the lot runs from it. The
                   record has no width, lanes or posted limits, so none is said.
     fire station  the US Geological Survey's structures (The National Map),
                   as Esri hosts them under CC BY 4.0. The layer holds fire AND
                   ambulance stations, and is worded so.
     hydrants      no national record exists. A few public works departments
                   publish theirs (HYDRANTS below), each covering its own
                   mains. One of those that finds a hydrant is a reading; one
                   that finds none is NOT: the lot may be on another system.
     gas           the US Energy Information Administration's transmission
                   pipelines, as Esri hosts them. Drawn at national scale with
                   no diameters, and no distribution mains.

   Not backed up, and still "not read" without the map: what crosses the lot,
   streams beside it, community places, other fire water. Nothing here is
   stored. Pure parsers and two readers with an injected client. */
'use strict';

var TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer';
var TIGER_ROADS = [2, 6, 8];       /* primary, secondary (72k), local: the three at street scale */
var ESRI = 'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services';
var STATIONS = ESRI + '/Structures_Medical_Emergency_Response_v1/FeatureServer/2';
var GAS = ESRI + '/Natural_Gas_Interstate_and_Intrastate_Pipelines_1/FeatureServer/0';
/* Published by the department that owns the hydrants, each layer and its terms read on 2026-12-30. Chicago publishes
   none. A layer is added only with its publisher's own terms read, never a contractor's or a shared working file. */
var HYDRANTS = [
  { key: 'lake-il', by: 'Lake County Public Works', state: 'IL', box: [42.13, -88.20, 42.50, -87.79], url: 'https://services3.arcgis.com/HESxeTbDliKKvec2/arcgis/rest/services/Fire_Hydrants/FeatureServer/0', terms: 'Free for personal or business use; general reference, no warranty.' },
  { key: 'ofallon-il', by: 'the City of O\'Fallon', state: 'IL', box: [38.50, -90.02, 38.68, -89.78], url: 'https://services.arcgis.com/K8hCj4l2z1EMabnx/arcgis/rest/services/OFallon_FireHydrants_view/FeatureServer/0', terms: 'No warranty; outside verification recommended.' }
];
/* the Census's feature classes in the words the map reader uses; a class not listed (a walkway, a stair, a trail) is no road */
var MTFCC = { S1100: { highway: 'motorway' }, S1200: { highway: 'secondary' }, S1400: { highway: 'unclassified' }, S1500: { highway: 'track' }, S1630: { highway: 'motorway_link' }, S1640: { highway: 'service' }, S1730: { highway: 'service' }, S1740: { highway: 'service', access: 'private' }, S1780: { highway: 'service' } };
var ROAD_SOURCE = 'US Census Bureau roads', STATION_SOURCE = 'US Geological Survey structures, hosted by Esri (CC BY 4.0)', GAS_SOURCE = 'the US Energy Information Administration\'s transmission pipelines';

function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 120); }
function near(url, lat, lng, meters, fields) {
  return url + '/query?f=json&geometry=' + encodeURIComponent((+lng).toFixed(6) + ',' + (+lat).toFixed(6)) + '&geometryType=esriGeometryPoint&inSR=4326&outSR=4326&distance=' + Math.round(meters) +
    '&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&returnGeometry=true&outFields=' + encodeURIComponent(fields);
}
/* a layer's features, or a throw: a layer cut off at its limit is not a whole answer */
function features(j) { if (!j || j.error || !Array.isArray(j.features)) throw new Error('no features in the answer'); if (j.exceededTransferLimit) throw new Error('an answer cut short'); return j.features; }
/* a layer's lines as the map reader takes them */
function ways(list, tagsOf) {
  var out = [];
  list.forEach(function (f) {
    var t = tagsOf(f.attributes || {}); if (!t) return;
    ((f.geometry && f.geometry.paths) || []).forEach(function (p) { out.push({ type: 'way', tags: t, geometry: p.map(function (q) { return { lat: q[1], lon: q[0] }; }) }); });
  });
  return out;
}
function roadTags(a) {
  var k = MTFCC[str(a.MTFCC, 8)]; if (!k) return null;
  var t = { highway: k.highway, name: str(a.NAME, 80) }; if (k.access) t.access = k.access; return t;
}
function points(list, tagsOf) { return list.filter(function (f) { return f.geometry && isFinite(f.geometry.x) && isFinite(f.geometry.y); }).map(function (f) { return { type: 'node', lat: f.geometry.y, lon: f.geometry.x, tags: tagsOf(f.attributes || {}) }; }); }
function publisherAt(lat, lng) { return HYDRANTS.filter(function (h) { return lat >= h.box[0] && lng >= h.box[1] && lat <= h.box[2] && lng <= h.box[3]; })[0] || null; }

/* THE LOT'S SURROUNDINGS without the map. `aroundOf`, `radii`: site-vicinity.js's own, so a road is measured to the lot
   by the one rule whichever record drew it. Answers null when no part of it was read. */
function around(fr, ms, deps) {
  var R = deps.radii(fr), pub = publisherAt(fr.lat, fr.lng), get = function (url) { return deps.fetchJson(url, { timeoutMs: ms }).then(features); }, none = function () { return null; };
  return Promise.all([
    /* all three or none: a missing layer could be the one the lot fronts on */
    Promise.all(TIGER_ROADS.map(function (id) { return get(near(TIGER + '/' + id, fr.lat, fr.lng, R.road, 'NAME,MTFCC')); })).then(function (a) { return ways([].concat.apply([], a), roadTags); }).catch(none),
    get(near(STATIONS, fr.lat, fr.lng, R.station, 'NAME')).then(function (l) { return points(l, function (a) { return { amenity: 'fire_station', name: str(a.NAME, 80) }; }); }).catch(none),
    pub ? get(near(pub.url, fr.lat, fr.lng, R.hydrant, 'OBJECTID')).then(function (l) { return points(l, function () { return { emergency: 'fire_hydrant' }; }); }).catch(none) : Promise.resolve(null)
  ]).then(function (r) {
    /* an empty road answer is not believed, as an empty map is not */
    var roads = r[0] && r[0].length ? r[0] : null, stations = r[1] && r[1].length ? r[1] : null, hyd = r[2] && r[2].length ? r[2] : null;
    if (!roads && !stations && !hyd) return null;
    var a = deps.aroundOf([].concat(roads || [], stations || [], hyd || []), fr), src = [];
    if (roads) src.push(ROAD_SOURCE); if (stations) src.push(STATION_SOURCE); if (hyd) src.push('hydrants published by ' + pub.by);
    return { status: 'read', basis: a.basis, roads: roads ? a.roads : null, fireStation: stations ? a.fireStation : null, hydrants: hyd ? a.hydrants : null, hydrantsBy: hyd ? pub.by : '',
      hydrantNote: hyd ? '' : pub ? 'The hydrant map ' + pub.by + ' publishes shows none near the lot, and it covers only its own water system.' : '', sources: src };
  });
}

/* ── gas: the nearest operating line of each operator ───────────────────── */
function gasOf(list, lat, lng, radiusKm) {
  var kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.54, by = {};
  list.forEach(function (f) {
    var a = f.attributes || {}, best = Infinity; if (/abandon|retired|inactive|proposed/i.test(str(a.Status, 40))) return;
    ((f.geometry && f.geometry.paths) || []).forEach(function (p) {
      for (var i = 0; i < p.length; i++) {
        var bx = (p[i][0] - lng) * kx, by0 = (p[i][1] - lat) * ky, d = Math.sqrt(bx * bx + by0 * by0);
        if (i) {
          var ax = (p[i - 1][0] - lng) * kx, ay = (p[i - 1][1] - lat) * ky, dx = bx - ax, dy = by0 - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
          d = Math.min(d, Math.sqrt(Math.pow(ax + t * dx, 2) + Math.pow(ay + t * dy, 2)));
        }
        if (d < best) best = d;
      }
    });
    if (!(best <= radiusKm)) return;
    var op = str(a.Operator, 80), k = op || 'unnamed';
    if (!by[k] || best < by[k].distanceKm) by[k] = { gas: true, distanceKm: best, diameterIn: null, operator: op, gathering: /gathering/i.test(str(a.TYPEPIPE, 20)) };
  });
  return Object.keys(by).map(function (k) { return by[k]; }).sort(function (x, y) { return x.distanceKm - y.distanceKm; });
}
function gas(lat, lng, radiusKm, ms, deps) {
  return deps.fetchJson(near(GAS, lat, lng, radiusKm * 1000, 'TYPEPIPE,Operator,Status'), { timeoutMs: ms }).then(features).then(function (l) { return { status: 'read', source: GAS_SOURCE, radiusKm: radiusKm, pipelines: gasOf(l, lat, lng, radiusKm) }; });
}

module.exports = { HYDRANTS: HYDRANTS, ROAD_SOURCE: ROAD_SOURCE, STATION_SOURCE: STATION_SOURCE, GAS_SOURCE: GAS_SOURCE, around: around, gas: gas, gasOf: gasOf, publisherAt: publisherAt, roadTags: roadTags, TIGER: TIGER, TIGER_ROADS: TIGER_ROADS, GAS: GAS, features: features };
