/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   bess-fixtures.js — ONE stand-in battery site for the tests and the render checks of the battery Feasibility 0 study
   (api/_lib/bess-qualification.js, api/_lib/site-vicinity.js, api/_lib/feasibility.js, api/site-tracker.js).

   Nothing here is a real site, a real owner or a real reading: a 400 × 300 ft lot in unincorporated Kane County,
   Illinois, with what site-vicinity.js would answer for it, written by hand in the reader's own shapes. No price, no
   rent and no programme term is here either: a workspace's commercial terms never enter the repository. */
'use strict';

var LAT = 41.9, LNG = -88.4;
function ring(wFt, dFt) {
  var dLat = (dFt || 300) / 364000, dLng = (wFt || 400) / (364000 * Math.cos(LAT * Math.PI / 180));
  return [[LAT - dLat / 2, LNG - dLng / 2], [LAT - dLat / 2, LNG + dLng / 2], [LAT + dLat / 2, LNG + dLng / 2], [LAT + dLat / 2, LNG - dLng / 2]];
}
function clone(x) { return JSON.parse(JSON.stringify(x)); }

var SOURCES = { jurisdiction: 'US Census Bureau', around: 'OpenStreetMap contributors', neighbours: 'FEMA USA Structures', wetlands: 'USFWS National Wetlands Inventory', soils: 'USDA NRCS Soil Survey', terrain: 'USGS 3D Elevation Program', records: 'EPA Facility Registry Service' };

/* OpenStreetMap's credit is the ONE record's (api/_lib/osm.js), over what the reader asks the map for */
var OSM_CREDIT = require('../../api/_lib/osm.js').credit(require('../../api/_lib/site-vicinity.js').AROUND_WHAT);

/* what site-vicinity.read answers, every part read */
var VICINITY = { v: 2, at: '2026-12-27T00:00:00.000Z', basis: 'lot',
  jurisdiction: { status: 'read', state: 'IL', stateFips: '17', county: { name: 'Kane', full: 'Kane County', fips: '17089' }, incorporated: false, place: null,
    subdivision: { name: 'Blackberry', full: 'Blackberry township', kind: 'township' }, via: 'geocoder', source: 'US Census Bureau boundaries' },
  around: { status: 'read', basis: 'lot', source: 'OpenStreetMap contributors', hydrants: { mapped: 2, nearestFt: 120, within: 2, withinFt: 400, searchedFt: 650 },
    roads: { read: 5, frontage: [{ name: 'Main St', klass: 'tertiary', word: 'collector road', lanes: 2, widthFt: null, surface: 'asphalt', closed: false, minor: false, ft: 28, maxWeight: '', maxHeight: '', bridge: false }],
      publicRoad: { name: 'Main St', word: 'collector road', klass: 'tertiary', lanes: 2, widthFt: null, surface: 'asphalt', ft: 28 }, reachFt: 428 },
    fireStation: { name: 'Stand-in Fire Station', mi: 1.4 }, utilities: [{ kind: 'pipeline', what: 'gas', operator: 'Stand-in Gas', ft: 0, crosses: true, underground: true }],
    fireWater: [], water: [], community: { count: 0, withinFt: 312, within150: 0, list: [] }, nearFt: 100, credit: OSM_CREDIT },
  neighbours: { status: 'read', source: 'FEMA USA Structures', withinFt: 300, partial: false, residences: { count: 1, nearest: { ft: 210, side: 'west', use: 'Single family', klass: 'Residential' }, within150: 0 },
    community: { count: 0, nearest: null, within150: 0 }, unrecorded: { count: 0, nearestFt: null, within150: 0 }, other: 2 },
  wetlands: { status: 'none', basis: 'lot', source: 'USFWS National Wetlands Inventory', withinFt: 100, on: [], near: [],
    note: 'No wetland is mapped on the lot or within 100 ft. The inventory is drawn from aerial photographs: it is not a delineation, and small or forested wetlands are missed.' },
  soils: { status: 'read', source: 'USDA NRCS Soil Survey', unit: 'Drummer silty clay loam, 0 to 2 percent slopes', symbol: '152A', drainage: 'Poorly drained', group: 'B/D', hydricPct: 95, waterTableIn: 6, bedrockIn: null, flooding: 'None', slopePct: 1,
    note: 'The soil survey is mapped at a scale of about 1:12,000 to 1:24,000: it says what kind of ground to expect, never what a boring finds.' },
  terrain: { status: 'read', source: 'USGS 3D Elevation Program', basis: 'lot', points: 5, elevationFt: 842, reliefFt: 3.1, runFt: 380, gradePct: 0.8, falls: 'south',
    note: 'Five points of the national elevation model, not a topographic survey: a swale or a berm between them is not seen.' },
  records: { status: 'none', source: 'EPA Facility Registry Service', withinFt: 1319, layersRead: 4, notRead: [], counts: {}, list: [],
    note: 'No Superfund site, brownfield, hazardous-waste handler or toxic-release reporter is registered within a quarter mile. A register is not a Phase I: it knows what was reported, not what is in the ground.' },
  sources: SOURCES, credits: [OSM_CREDIT] };

var SCREEN = { power: { substation: 'Stand-in', kv: 138, distanceMi: 1.2, owner: 'ComEd' }, utility: { name: 'ComEd', basis: 'utility' }, market: { iso: 'pjm', label: 'PJM', basis: 'utility', words: 'capacity market' },
  hosting: { coverage: 'read', loadKw: 2800, storageKw: 3500, circuit: 'W4512', substation: 'Stand-in TSS', queuedKw: 400 }, errors: [] };
var WATER = { system: { status: 'read', name: 'Village Water', pwsid: 'IL0000001' }, flood: { status: 'read', zone: 'X', sfha: false, words: 'outside the mapped floodplain' }, surface: { status: 'read', name: 'Creek', distanceM: 900 } };
var PARCEL = { ok: true, apn: '11-05-100-001', acres: 2.75, zoning: 'F', county: 'Kane', owner: 'Stand-in Farms LLC', source: 'county' };
var CARD = { address: '1 Main St, Elburn, IL 60119', state: 'IL', city: 'Elburn', zip: '60119', lat: LAT, lon: LNG, size: { kw: 2000, kwh: 8000 }, owner: 'Stand-in Farms LLC', costs: [] };

/* a part that did not answer, as the reader says it */
function failed(what) { return { status: 'failed', note: what + ' did not answer (stand-in).' }; }

module.exports = {
  LAT: LAT, LNG: LNG, ring: ring, clone: clone, failed: failed,
  vicinity: function (over) { var v = clone(VICINITY); Object.keys(over || {}).forEach(function (k) { v[k] = over[k]; }); return v; },
  screen: function () { return clone(SCREEN); }, water: function () { return clone(WATER); }, parcel: function () { return clone(PARCEL); }, card: function (over) { return Object.assign(clone(CARD), over || {}); }
};

/* The input the gates are judged on, everything read: the lot measured at the fire code's clearances and at the state
   statute's setbacks, capacity over the floor, the public record around it. One copy, for every test that needs a
   whole study's answer (the gates, the board row, the Monday send). */
var POWER = { read: true, loadKw: 2800, storageKw: 3500, circuit: 'W4512', substation: 'Stand-in TSS', from: 'the utility\'s published map, read for this study', note: '' };
var FLOOD = { read: true, zone: 'X', hazard: false, note: 'outside' };
module.exports.POWER = POWER; module.exports.FLOOD = FLOOD;
module.exports.judgeInput = function (over) {
  var X = module.exports, path = require('path'), ROOT = path.join(__dirname, '..', '..');
  var SP = require(path.join(ROOT, 'api/_lib/portfolio/assess-space.js')), ZD = require(path.join(ROOT, 'data/zoning/measures.json')), R = ring();
  var base = { now: '2026-12-27T00:00:00Z', card: X.card({ county: 'Kane', countyFips: '17089' }), floorKw: 100, power: clone(POWER), screen: X.screen(), flood: clone(FLOOD), parcel: X.parcel(),
    space: clone(SP.measure(R, { ok: true, list: [], source: 'test' }, {})), spaceStatute: clone(SP.measure(R, { ok: true, list: [], source: 'test' }, { setbackFt: 50 })), vicinity: X.vicinity(), zoningData: ZD, gas: null };
  Object.keys(over || {}).forEach(function (k) { base[k] = over[k]; });
  return base;
};
