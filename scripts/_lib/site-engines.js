/* scripts/_lib/site-engines.js — the platform's own site engines, asked from a script on this machine.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   ONE place where a local script reaches Grid Atlas (the address, the
   substations), the national hosting-capacity door (whose wire it is and what
   the utility publishes), the parcel lookup (and, on the lot it finds, the
   platform's measure of the clear ground), the fiber check, the water
   record and what stands on and around the lot (the jurisdiction, hydrants
   and roads, wetlands, soils, terrain, EPA's register). Every one is the platform's own code, called in this process: never
   a second copy of a lookup, a registry or a rule. The Land desk's power
   check (scripts/land-power.js) and the Dev Co desk's feasibility run
   (scripts/feasibility-run.js) both read through here, so a figure a desk
   reports is the figure Site Finder would show.

   What is different from the hosted doors, said plainly:
     * no Firestore: nothing is cached and nothing is kept;
     * no server keys: the address is found by the Census geocoder and
       OpenStreetMap (no Google), the lot by the public county and state parcel
       layers (the licensed source only with `licensed: true` AND the key in
       the person's own environment: it is metered), fiber by the keyless road
       when no FCC key is set. A part that does not answer says so. */
'use strict';
var HAZARD_PAUSE_MS = 11000;
var path = require('path');
var LOCAL = require('./local-caller');
var api = function (p) { return require(path.join(LOCAL.ROOT, 'api', p)); };

function make(opts) {
  opts = opts || {};
  var restore = LOCAL.install();
  var G = api('_lib/portfolio/grid-screen'), H = api('hosting-capacity')._helpers, atlas = api('grid-atlas');
  var req = function (body) { return { method: 'POST', headers: { authorization: 'Bearer local-script' }, body: body, query: {} }; };
  /* within one site the territory layers are asked once, not once per engine */
  function memo() {
    var seen = {};
    return function (url, o) {
      var k = url + '|' + JSON.stringify(o && o.headers || null);
      if (!seen[k]) seen[k] = H.liveFetchJson(url, o);
      return seen[k];
    };
  }
  var fetchJson = opts.fetchJson || memo();
  return {
    caller: LOCAL.CALLER,
    /* → { lat, lng, resolved, provider, precision ('exact' is the property; anything else is not), note } */
    geocode: function (address) { return atlas._lookups().geocode(address); },
    /* → { list: [{ name, lat, lng, distanceKm, voltageKv, owner }] nearest first, source } */
    substations: function (lat, lng, radiusKm) {
      var L = atlas._lookups();
      return L.findSubstations(lat, lng, radiusKm || 8).then(function (list) { return { list: list || null, source: L.sources().substations || '' }; });
    },
    /* the whole grid screen, as the door answers it: { status, body } */
    atlas: function (body) { return G.invoke(atlas, req(body), G.TIMEOUT.grid); },
    /* who serves the point: the territory layers only, no utility's capacity map is asked */
    territory: function (lat, lng) { return H.territory(lat, lng, { fetchJson: fetchJson, now: Date.now }, Date.now()); },
    /* the national door, in-process, nothing cached: { status, body } */
    hosting: function (body) {
      return H.run(body, { fetchJson: fetchJson, now: Date.now }).then(function (ans) { return { status: 200, body: ans }; },
        function (e) { return { status: e && e.status || 502, body: { error: String(e && e.message || e).slice(0, 200) } }; });
    },
    parcel: function (body) {
      var P = api('parcel')._helpers, licensed = opts.licensed === true && !!process.env.REGRID_TOKEN;
      return P.lookup(LOCAL.CALLER, { regrid: licensed }, Number(body.lat), Number(body.lng), { near: body.near === true })
        .then(function (out) { return { status: 200, body: out }; }, function (e) { return { status: e && e.status || 502, body: { error: String(e && e.message || e).slice(0, 200) } }; });
    },
    /* THE LOT UNDER A POINT AND WHAT IS CLEAR ON IT (2026-12-29, the Land desk's usable-ground screen). The lot
       through `parcel` above (the public layers, the licensed source only as said there, and the nearest lot
       within 100 ft when the point is on none, which the answer says), the buildings on it from FEMA's record
       (structures.js), then the platform's own measure (assess-space.js), as the study door and the portfolio's
       space step do it: nothing is measured in this file. The answer is the parcel as the assessment keeps it
       (assess-door.js parcelOf) with the measure's summary on `space`; the outline is used here and never
       returned. `footprints` says how many buildings the record found on the lot and whether the service cut
       its answer short, so a caller can tell a whole reading from part of one. Called on the engines themselves
       (`eng.space(lat, lng)`): the lot is asked through their own `parcel`. */
    space: function (lat, lng) {
      var D = api('_lib/portfolio/assess-door'), SP = api('_lib/portfolio/assess-space'), now = new Date().toISOString();
      /* 1 ft past the lot's own box: no neighbour is wanted, only the lot's buildings and whether the answer was
         whole. `opts.fetch` is structures.js's own seam (a test hands its fetch; unset, it is this runtime's). */
      var built = function (ring) { return api('_lib/portfolio/structures').around(ring, 1, opts.fetch); };
      return this.parcel({ lat: lat, lng: lng, near: true }).then(function (pr) {
        var b = pr && pr.status === 200 && pr.body && pr.body.ok === true ? pr.body : null, ring = b && Array.isArray(b.ring) && b.ring.length >= 3 ? b.ring : null;
        if (!ring) return D.parcelOf(pr, now, b ? SP.measure(null, null, {}) : null);
        return Promise.resolve(ring).then(built).then(null, function (e) { return { ok: false, reason: String(e && e.message || e).slice(0, 120) }; }).then(function (bl) {
          var out = D.parcelOf(pr, now, SP.measure(ring, bl, {}));
          out.footprints = bl && bl.ok === true && Array.isArray(bl.list) ? { found: bl.list.length, partial: bl.partial === true } : null;
          return out;
        });
      });
    },
    /* THE LOTS NAMED ON AN INTAKE SHEET (2027-01-01, the Utilities desk). An address lands in the street and the
       nearest lot can be the neighbour's, so a lot is found by its own number. This returns every lot the same
       public layers draw within `ft` of the point, as { id, source, rings [[ [lon, lat] ]] }; the caller matches the
       numbers. `cut` says a layer sent only part of its answer, so a number that is not here is not proof of anything. */
    lotsAround: function (lat, lng, ft) {
      var P = api('parcel')._helpers, dLat = ft / 364000, dLng = dLat / Math.max(0.2, Math.cos(lat * Math.PI / 180)), ask = opts.lotJson || H.liveFetchJson;
      return Promise.all(P.countiesAt(lat, lng).map(function (key) {
        var src = P.PARCELS[key], url = src.url + '/query?' + ['where=1%3D1', 'geometry=' + [lng - dLng, lat - dLat, lng + dLng, lat + dLat].join(','), 'geometryType=esriGeometryEnvelope', 'inSR=4326',
          'spatialRel=esriSpatialRelIntersects', 'outFields=' + encodeURIComponent(src.idField), 'returnGeometry=true', 'outSR=4326', 'f=json'].join('&');
        return Promise.resolve(ask(url, { timeoutMs: 15000 })).then(function (j) {
          if (!j || j.error || !Array.isArray(j.features)) return { source: key, failed: true, lots: [] };
          return { source: key, cut: j.exceededTransferLimit === true, lots: j.features.map(function (f) { return { id: String((f.attributes || {})[src.idField] || ''), source: key, rings: f.geometry && f.geometry.rings || [] }; }).filter(function (l) { return l.id && l.rings.length; }) };
        }, function () { return { source: key, failed: true, lots: [] }; });
      })).then(function (all) {
        return { lots: [].concat.apply([], all.map(function (a) { return a.lots; })), cut: all.some(function (a) { return a.cut; }), failed: all.filter(function (a) { return a.failed; }).map(function (a) { return a.source; }) };
      });
    },
    /* the building outlines on a lot ([lat, lng]) and within `ft` of it: what the site package draws and keeps clear of */
    footprints: function (ring, ft) { return api('_lib/portfolio/structures').around(ring, ft || 40, opts.fetch); },
    /* the roads, water, pipelines and overhead lines round the lot: OpenStreetMap, else the government's own records.
       → { source, osm, read: { roads, water, pipelines }, list: lot-hazards.js features } */
    hazards: function (lots) {
      var Z = require('./lot-hazards'), BK = api('_lib/osm-backup'), box = Z.boxOf(lots);
      var records = function () {
        var env = '/query?f=json&geometry=' + [box.w, box.s, box.e, box.n].map(function (v) { return v.toFixed(6); }).join('%2C') + '&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&returnGeometry=true&outFields=*';
        var get = function (u) { return Promise.resolve().then(function () { return fetchJson(u + env, { timeoutMs: 15000 }); }).then(BK.features).catch(function () { return null; }); };
        var NHD = 'https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer';
        return Promise.all([Promise.all(BK.TIGER_ROADS.map(function (i) { return get(BK.TIGER + '/' + i); })).then(function (a) { return a.every(Boolean) ? [].concat.apply([], a) : null; }), get(NHD + '/12'), get(NHD + '/6'), get(BK.GAS)]).then(function (r) {
          return { source: 'the Census Bureau\'s roads, the USGS water map and the EIA\'s gas transmission lines', osm: false, read: { roads: !!r[0], water: !!(r[1] && r[2]), pipelines: !!r[3] }, list: Z.backup({ roads: r[0], water: r[1], streams: r[2], gas: r[3] }, BK.roadTags) };
        });
      };
      /* an empty map is not believed, as everywhere the platform asks it: a lot with nothing round it is not in a city */
      /* THE DRAWING STOPS WITHOUT THIS MAP, AND NOBODY IS WAITING AT A SCREEN FOR IT (2027-01-02: two New Jersey drawings in
         three stopped on a server that answered the same question ten seconds later). Refused, it is asked twice more, with
         the pause the server itself asks for. */
      var patient = function (left) { return atlas._lookups().overpass(Z.query(box), 25000).catch(function (e) { if (!left) throw e; return new Promise(function (ok) { setTimeout(ok, HAZARD_PAUSE_MS); }).then(function () { return patient(left - 1); }); }); };
      return patient(2).then(function (els) { return els && els.length ? { source: 'OpenStreetMap', osm: true, read: { roads: true, water: true, pipelines: true }, list: Z.features(els) } : records(); }, records);
    },
    /* the clear ground inside one outline ([lat, lng]), by the same measure as `space` */
    clearOn: function (ring) {
      var SP = api('_lib/portfolio/assess-space');
      return api('_lib/portfolio/structures').around(ring, 1, opts.fetch).then(null, function (e) { return { ok: false, reason: String(e && e.message || e).slice(0, 120) }; }).then(function (b) { return SP.measure(ring, b, {}); });
    },
    /* the utilities' maps for a view: what the study reads across the whole lot. The side a battery is sized on, or `side` 'gen' for power sent back */
    lotMap: function (view, ms, side) {
      var L = api('hosting-layer')._helpers;
      return L.run(Object.assign({ side: side === 'gen' ? 'gen' : 'load' }, view), { fetchJson: function (u) { return L.liveFetchJson(u, Math.min(ms || 9000, 8000)); }, now: Date.now, db: function () { return null; } });
    },
    network: function (body) { return G.invoke(api('network-proximity'), req(body), G.TIMEOUT.network); },
    water: function (lat, lng) { return api('_lib/site-water').read(lat, lng, { fetchJson: H.liveFetchJson }); },
    /* what stands on and around the lot: the study door's own reader (public services, no key) */
    vicinity: function (lat, lng, o, deadline) { return api('site-catalog')._helpers.liveVicinity(lat, lng, o, deadline); },
    fromHosting: G.fromHosting,
    close: function () { restore(); }
  };
}

module.exports = { make: make };
