/* scripts/_lib/site-engines.js — the platform's own site engines, asked from a script on this machine.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   ONE place where a local script reaches Grid Atlas (the address, the
   substations), the national hosting-capacity door (whose wire it is and what
   the utility publishes), the parcel lookup, the fiber check, the water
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
    network: function (body) { return G.invoke(api('network-proximity'), req(body), G.TIMEOUT.network); },
    water: function (lat, lng) { return api('_lib/site-water').read(lat, lng, { fetchJson: H.liveFetchJson }); },
    /* what stands on and around the lot: the study door's own reader (public services, no key) */
    vicinity: function (lat, lng, o, deadline) { return api('site-catalog')._helpers.liveVicinity(lat, lng, o, deadline); },
    fromHosting: G.fromHosting,
    close: function () { restore(); }
  };
}

module.exports = { make: make };
