/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   THE ONE PLACE THE COMED HOSTING-CAPACITY SERVICE IS NAMED, SERVER-SIDE.

   ComEd publishes its BESS hosting-capacity map as an ArcGIS feature service
   behind a "usrsvcs" gateway that answers only when the request carries the
   Referer of ComEd's own web app. A browser cannot set Referer, so every
   browser read goes through a proxy that sets it; this module is what the
   Vercel proxy (api/comed-proxy.js) and the catalogue's circuit attribution
   (api/_lib/circuit-attribution.js) share. The Cloudflare worker in
   workers/ does the same job on its own host and is deployed separately.

   THE SERVICE NAME ROTATES (JUN2026 -> SEP2026 -> DEC2026 ...). When every
   circuit reads "unknown" at once, this constant is the first thing to
   check: search exelonutilities.maps.arcgis.com for "ComEd BESS Hosting
   Capacity" and take the current FeatureServer URL. Layers 71-75 have kept
   their meaning across rotations: 75 is the address-resolved buffered
   circuit, 71-74 are township-block grains. */
'use strict';

var SERVICE = 'https://utility.arcgis.com/usrsvcs/servers/a4c420d9dff7498daedc34934944860d/rest/services/ComEd_BESS_Hosting_Capacity_DEC2026/FeatureServer';
/* CONFIRMED LIVE. ComEd does not publish a new name every month (JUN2026 was
   followed by SEP2026, then DEC2026), so a name behind the calendar is not
   by itself stale. This is the day the service was last ASKED and answered
   under this name. The data check (analysis-checks.js
   freshness.comed-service) accepts a name behind the calendar only while
   this reading is recent, so it still fails when nobody has looked. Move the
   date only after asking the service again.

   2026-12-22: THE DECEMBER PUBLICATION MOVED THREE THINGS AT ONCE, and the
   September service stopped answering (403 GWM_0003 on every request, where
   a retired name used to say "Invalid URL"), so every circuit read "not read
   yet" and the map drew nothing:
     the gateway item  2ee23dc4... -> a4c420d9... ("ComEd HC BESS DEC2026
                       2ndService", owner e087224_ComEd on ArcGIS Online)
     the app           the Web AppBuilder viewer -> an Experience Builder
                       app; the gateway answers only with ITS address as the
                       Referer (the service root answers nobody; layers do)
     the fields        Feeder -> FDR, Feeder_N -> FDR_N, Feeder_Q -> FDR_Q
                       (SS_N, BESS_HC, PV_HC_kW, EV_HC_kW, Queue_RD kept;
                       layers 71-75 kept their meaning)
   To find the next one: search www.arcgis.com/sharing/rest/search for
   "ComEd Hosting Capacity", newest first; the Feature Service item's url is
   the service and the "Web Experience" item beside it is the Referer. */
var SERVICE_CONFIRMED = '2026-12-22';
var REFERER = 'https://experience.arcgis.com/experience/00681790435241dea4bc44922e57151c';
var ORIGIN = 'https://experience.arcgis.com';
/* THE NAMES EVERY READER KNOWS -> THE NAMES COMED PUBLISHES NOW. Translated
   here and nowhere else: url() rewrites a query on its way out, legacy()
   gives a reply the old names back beside the new, so the pages, the stored
   readings and the tests keep one vocabulary across a rename. */
var RENAMED = { Feeder: 'FDR', Feeder_N: 'FDR_N', Feeder_Q: 'FDR_Q' };
var FIELD_PARAMS = { outFields: 1, where: 1, orderByFields: 1, groupByFieldsForStatistics: 1, outStatistics: 1 };
function outbound(v) {
  return String(v).replace(/\b(Feeder_N|Feeder_Q|Feeder)\b/g, function (m) { return RENAMED[m]; });
}
function legacy(j) {
  if (!j || typeof j !== 'object') return j;
  (j.features || []).forEach(function (f) {
    var a = f && (f.attributes || f.properties); if (!a) return;
    Object.keys(RENAMED).forEach(function (old) {
      if (a[old] === undefined && a[RENAMED[old]] !== undefined) a[old] = a[RENAMED[old]];
    });
  });
  return j;
}
var UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
var ATTRIB_LAYER = 75;
var NEAREST_M = 46;   /* the desktop tool's attribution radius: ComEd's own viewer resolves an address with a 150 ft buffer */

/* Only the service root and a layer's metadata or query are reachable through
   the proxy: "75/query", "75", "". Anything else is refused before a request
   is made. */
function safePath(p) {
  p = String(p || '').replace(/^\/+|\/+$/g, '');
  if (p === '') return '';
  if (/^\d{1,3}$/.test(p) || /^\d{1,3}\/query$/.test(p)) return p;
  return null;
}
function url(path, params) {
  var p = safePath(path);
  if (p === null) throw new Error('path not allowed');
  var qs = Object.keys(params || {}).filter(function (k) { return k !== 'path'; }).map(function (k) {
    return encodeURIComponent(k) + '=' + encodeURIComponent(FIELD_PARAMS[k] ? outbound(params[k]) : String(params[k]));
  }).join('&');
  if (!/(^|&)f=/.test(qs)) qs = (qs ? qs + '&' : '') + 'f=json';
  return SERVICE + (p ? '/' + p : '') + '?' + qs;
}
function headers() { return { Accept: 'application/json,text/plain,*/*', Referer: REFERER, Origin: ORIGIN, 'User-Agent': UA }; }

async function fetchJson(target, ms) {
  var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, ms || 20000);
  try {
    var r = await fetch(target, { headers: headers(), signal: ctl.signal, redirect: 'error' });
    var text = await r.text(), j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('ComEd answered with something other than JSON (HTTP ' + r.status + ')'); }
    return legacy(j);
  } finally { clearTimeout(t); }
}

/* The circuits within NEAREST_M of a point on the attribution layer, as
   ArcGIS returns them. `distance: 0` asks for the feature the point is IN,
   which is how the block layers (71-74) are read: they tile the territory, so
   a buffer would only pull in the neighbouring block. */
function pointQueryUrl(lat, lon, layer, distance) {
  var q = {
    f: 'json', geometry: lon + ',' + lat, geometryType: 'esriGeometryPoint', inSR: 4326,
    spatialRel: 'esriSpatialRelIntersects', distance: NEAREST_M, units: 'esriSRUnit_Meter',
    /* SS, FDR_BP and Queue_RD since 2026-12-29: ComEd's map prints the substation (SS: TDC457) beside its alias
       (SS_N: S0589) and whether a battery profile exists; a card that kept only the alias called it "Substation".
       Layers 71 to 75 all carry the three (their field lists, read that day). */
    outFields: 'Feeder,Feeder_N,SS,SS_N,BESS_HC,PV_HC_kW,EV_HC_kW,Feeder_Q,FDR_BP,Queue_RD', returnGeometry: false
  };
  if (distance === 0) { delete q.distance; delete q.units; }
  else if (distance > 0) q.distance = distance;
  return url((layer || ATTRIB_LAYER) + '/query', q);
}
module.exports = { SERVICE: SERVICE, SERVICE_CONFIRMED: SERVICE_CONFIRMED, REFERER: REFERER, ORIGIN: ORIGIN, ATTRIB_LAYER: ATTRIB_LAYER, NEAREST_M: NEAREST_M,
  RENAMED: RENAMED, legacy: legacy, safePath: safePath, url: url, headers: headers, fetchJson: fetchJson, pointQueryUrl: pointQueryUrl };
