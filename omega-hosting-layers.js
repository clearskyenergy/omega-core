/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
/* ==========================================================================
   omega-hosting-layers.js  ·  ClearSky-OMEGA shared platform file
   --------------------------------------------------------------------------
   The published hosting capacity map OUTSIDE ComEd, drawn under the Site
   Finder's pins the way omega-comed-layers.js draws ComEd's (2026-12-10).
   It asks GET /api/hosting-layer for the map view and draws what comes back:
   line sections, grid cells and service points, coloured by the kW each
   utility publishes, on the same three bands as ComEd's layer.

   It knows no utility, no service and no field: the server's registry does.
   It computes nothing: a row arrives with its kW. What is drawn is the
   load side for a battery and the generation side for solar, as published, so it is context for the pins; a listing's
   own card carries the reading the national door judged.

   ES5 only. Depends on Leaflet and nothing else.
   ========================================================================== */
(function (root) {
  "use strict";
  var M = {}, map = null, opts = {}, group = null, on = false, busy = false, again = false;
  var state = { n: 0, zoom: false, sources: [], error: "", key: "" };

  M.init = function (leafletMap, o) {
    map = leafletMap; opts = o || {};
    if (map && !map.getPane("capPane")) { map.createPane("capPane"); map.getPane("capPane").style.zIndex = 380; }
    return M;
  };
  M.state = function () { return state; };
  M.map = function () { return map; };

  function color(kw) {
    if (opts.color) return opts.color(kw);
    return kw >= 1001 ? "#E8590C" : kw >= 501 ? "#F2B705" : "#C9CDD2";
  }
  /* which side is drawn: the page's use (a battery or chargers on the load side, solar on the generation side), as
     ComEd's own layer is coloured by LAY.useField */
  function side() { return opts.side && opts.side() === "load" ? "load" : "gen"; }
  function clear() { if (group && map) { map.removeLayer(group); } group = null; }
  /* the view, widened to a hundredth of a degree, so a small pan asks nothing new */
  function viewNow() {
    var b = map.getBounds(), f = 100;
    return { s: Math.floor(b.getSouth() * f) / f, w: Math.floor(b.getWest() * f) / f,
             n: Math.ceil(b.getNorth() * f) / f, e: Math.ceil(b.getEast() * f) / f, z: map.getZoom() };
  }
  function label(r, src) {
    var who = src && src.utility ? src.utility : "The utility";
    var fig = r.hi ? num(r.kw) + " to " + num(r.hi) + " kW" : num(r.kw) + " kW" + (r.more ? " or more" : "");
    return who + (r.id ? " · " + r.id : "") + (r.sub ? " · " + r.sub : "") + " · " + fig + (src && src.side === "load" ? " load capacity as published" : " generation hosting capacity as published") +
      (r.q != null ? " · " + num(r.q) + " kW in queue" + (src && src.queueNetted ? " (taken off)" : "") : "");
  }
  function num(n) { return Number(n).toLocaleString("en-US"); }

  function draw(d) {
    clear();
    var g = L.layerGroup(), rows = d.rows || [], i, r, c, lyr, n = 0;
    for (i = 0; i < rows.length; i++) {
      r = rows[i]; c = color(r.kw); lyr = null;
      if (r.t === "g") lyr = L.polygon(r.c, { pane: "capPane", color: c, weight: 1, opacity: 0.55, fillColor: c, fillOpacity: 0.16, interactive: false });
      else if (r.t === "l") lyr = L.polyline(r.c, { pane: "capPane", color: c, weight: 3, opacity: 0.8, interactive: false });
      else if (r.t === "p") lyr = L.circleMarker(r.c, { pane: "capPane", radius: 4, color: c, weight: 1, opacity: 0.8, fillColor: c, fillOpacity: 0.55, interactive: false });
      if (!lyr) continue;
      lyr._row = r; lyr._label = label(r, (d.sources || [])[r.u]);
      g.addLayer(lyr); n++;
    }
    group = g; if (on && map) g.addTo(map);
    return n;
  }

  function ask(v, cb) {
    var p = opts.token ? opts.token() : Promise.reject(new Error("signed out"));
    p.then(function (token) {
      return fetch("/api/hosting-layer?s=" + v.s + "&w=" + v.w + "&n=" + v.n + "&e=" + v.e + "&z=" + v.z + "&side=" + v.side, { headers: { Authorization: "Bearer " + token } });
    }).then(function (res) {
      return res.json()["catch"](function () { return {}; }).then(function (d) {
        if (!res.ok) throw new Error(d.error || ("The hosting capacity layer returned " + res.status));
        return d;
      });
    }).then(function (d) { cb(null, d); }, function (e) { cb(e); });
  }

  function refresh(done) {
    if (!map || !on) { if (done) done(state); return; }
    if (busy) { again = true; if (done) done(state); return; }
    var v = viewNow(), key; v.side = side(); key = [v.s, v.w, v.n, v.e, v.side].join(",");
    if (v.z < 12) { clear(); state = { n: 0, zoom: true, sources: [], error: "", key: "" }; if (done) done(state); return; }
    if (key === state.key && group && !state.error) { if (done) done(state); return; }
    busy = true;
    ask(v, function (err, d) {
      busy = false;
      if (!on) { clear(); if (done) done(state); return; }
      if (err) { state = { n: state.n, zoom: false, sources: state.sources, error: err.message || "The hosting capacity layer did not answer", key: "" }; }
      else if (d.zoom) { clear(); state = { n: 0, zoom: true, sources: [], error: "", key: "" }; }
      else { state = { n: draw(d), zoom: false, sources: d.sources || [], error: "", key: key }; }
      if (done) done(state);
      if (again) { again = false; refresh(opts.onChange || null); }
    });
  }
  M.refresh = refresh;
  /* the person signed in, or something else changed: ask again and tell the page */
  M.poke = function () { state.key = ""; refresh(opts.onChange || null); };
  M.show = function (flag, done) {
    on = !!flag;
    if (!on) { clear(); state = { n: 0, zoom: false, sources: [], error: "", key: "" }; if (done) done(state); return; }
    refresh(done);
  };

  /* What the legend says: who is drawn, whose map did not answer, and what
     the colours are. One line per fact, the utility named by the server. */
  M.note = function () {
    var s = state, drawn = {}, order = [], loads = [], only = [], undrawn = [], failed = [], cut = false, i, x;
    if (s.error) return s.error;
    for (i = 0; i < (s.sources || []).length; i++) {
      x = s.sources[i];
      if (x.outcome === "not drawn") { if (undrawn.indexOf(x.utility) < 0) undrawn.push(x.utility); continue; }
      if (x.outcome !== "ok") { if (failed.indexOf(x.utility) < 0) failed.push(x.utility); continue; }
      if (!x.count) continue;
      if (!drawn[x.utility]) { drawn[x.utility] = 0; (x.side !== "load" ? order : x.loadOnly === false ? loads : only).push(x.utility); }
      drawn[x.utility] += x.count; if (x.truncated) cut = true;
    }
    var out = [];
    if (order.length) out.push(order.join(", ") + ": generation hosting capacity as the utility publishes it. A site's own card carries its reading.");
    if (loads.length) out.push(loads.join(", ") + ": load capacity as the utility publishes it, the side a battery is sized on. A site's own card carries its reading and the generation side.");
    if (only.length) out.push(only.join(", ") + ": load capacity as the utility publishes it (it publishes no generation figure). A site's own card carries its reading.");
    if (undrawn.length) out.push(undrawn.join(", ") + ": its lines cannot be asked for by map view, so none are drawn here. A site's own card carries its range.");
    if (cut) out.push("More is published in this view than was drawn. Zoom in.");
    if (failed.length) out.push(failed.join(", ") + ": the utility's map did not answer just now.");
    return out.join(" ");
  };

  root.OmegaHostingLayers = M;
})(window);
