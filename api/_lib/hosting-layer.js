/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   THE PUBLISHED HOSTING CAPACITY MAP, DRAWN, OUTSIDE COMED (2026-12-10,
   Tommy: "The hosting capacity maps for the other states and utilities that
   are not ComEd are not showing up ... copy the same strategy we did with
   ComEd to get the hosting capacity maps from them and map them into our
   system").

   ComEd's map is drawn by omega-comed-layers.js through /comed-proxy. Every
   other utility's listing already carries its own reading (listing-circuit.js),
   but nothing was DRAWN under the pins: the map was dots on a blank street
   map. This is the same picture for the rest: for a map view, the shapes each
   wired utility publishes (line sections, grid cells, service points), each
   with the kW the registry's own reader takes from it.

   ONE REGISTRY. The services, fields, units and row readers are
   hosting-sources.js's; nothing is named here. A utility is drawn only when
   it is `verified`, an ArcGIS source, cacheable, and on listing-circuit's
   BULK allowlist (the list the owner already approved for reads nobody
   opened). ComEd is not drawn here: it keeps its own layer. BGE and PECO
   joined that list on the owner's decision of 2026-12-10 (hosting-sources.js,
   each entry's termsNote) and are drawn on the grid that suits the view;
   Dominion's lines cannot be asked for by view, so they are named and not
   drawn (undrawn()).

   WHAT IS DRAWN is the GENERATION side (what every one of these utilities
   calls hosting capacity), as published: the figure, or the low end of a
   band or of a cell's range; less the queue only where the registry says the
   queue is subtracted. Joins (a PHI restriction, a storage or load layer)
   are NOT applied to the picture, so the picture is context and the card is
   the answer: a listing's own reading goes through the national door, which
   applies them. The page says so.

   THE SIDE THE PAGE IS LOOKING FOR (2027-01-01, New Jersey: the cards sized a
   battery on the load side while the map under them was shaded by the
   generation side, so one site read 0 kW in colour and 600 kW in words).
   `side: 'load'` draws the load side wherever a battery is sized on it
   (listing-circuit.js LOAD_SIZED, the card's own list), by the layer a battery
   question reads; every other utility is drawn as it was, and each source says
   which side it is. Without it nothing changes: the generation side.

   Pure: plan() and shape() do no I/O. The door (api/hosting-layer.js) asks. */
'use strict';
var HS = require('./hosting-sources');
var LC = require('./listing-circuit');

var VERSION = 'hosting-layer-3';
var MIN_ZOOM = 12;            /* ComEd's own floor: wider than this is a block of colour */
var MAX_SPAN_DEG = 0.6;       /* a view wider than this is refused, whatever zoom it claims */
var MAX_ROWS = 1500;          /* per layer; more than this is said (truncated), never hidden */
var MAX_SOURCES = 10;

function num(v) { var n = Number(v); return v === null || v === undefined || v === '' || !isFinite(n) ? null : n; }

/* [south, west, north, east] or null */
function viewOf(q) {
  var s = num(q && q.s), w = num(q && q.w), n = num(q && q.n), e = num(q && q.e);
  if (s == null || w == null || n == null || e == null) return null;
  if (s < -90 || n > 90 || w < -180 || e > 180 || !(n > s) || !(e > w)) return null;
  return [s, w, n, e];
}
function tooWide(view, zoom) {
  var z = num(zoom);
  return (z != null && z < MIN_ZOOM) || (view[2] - view[0]) > MAX_SPAN_DEG || (view[3] - view[1]) > MAX_SPAN_DEG;
}
function overlaps(view, box) {   /* box: the registry's [south, west, north, east] */
  return !!box && view[0] <= box[2] && view[2] >= box[0] && view[1] <= box[3] && view[3] >= box[1];
}
function drawable(e) {
  return !!e && e.status === 'verified' && e.kind === 'arcgis' && e.cache !== false && e.key !== 'comed' && LC.BULK.indexOf(e.key) >= 0;
}
function areaKm2(view) {
  return (view[2] - view[0]) * 111.32 * (view[3] - view[1]) * 111.32 * Math.cos((view[0] + view[2]) / 2 * Math.PI / 180);
}
/* The layers to draw for a view. A utility that publishes one figure on
   several grids names the grid for the view's size (the registry's `draw`:
   BGE, PECO). A layer read without its shape (Dominion's lines, which its
   service returns only state-wide: about 3 MB for any view, measured
   2026-12-10) has nothing to draw, and is said (undrawn). */
function genLayers(e, view) {
  var ls = typeof e.draw === 'function' && view ? e.draw(areaKm2(view)) : (e.layers || []);
  return ls.filter(function (l) { return !l.join && !l.comed && !l.attrsOnly && (l.for || HS.MODES).indexOf('export') >= 0; });
}
/* The layers whose figure a battery is sized on, for a utility on LOAD_SIZED; [] where it is not, or publishes no load
   map that can be drawn. Rockland's charging side is a join on the card and a map of its own here (`charge`); the
   Ohio companies' load map is asked on a load question only (LOAD_APART). */
function loadLayers(e) {
  if (!LC.loadSized(e.key)) return [];
  var can = (e.layers || []).filter(function (l) { return !l.comed && !l.attrsOnly && Array.isArray(l.for); });
  var own = can.filter(function (l) { return l.charge === true; });
  if (own.length) return own;
  var apart = LC.LOAD_APART.indexOf(e.key) >= 0;
  return can.filter(function (l) { return !l.join && l.for.indexOf('load') >= 0 && l.for.indexOf('export') < 0 && (apart || l.for.indexOf('storage') >= 0); });
}
function loadOnly(e) { return !!(e.publishes && !e.publishes.gen && e.publishes.load); }
/* Wired utilities whose map cannot be drawn by view. Each carries one COUNT
   request (no rows, no shapes): whether anything of theirs crosses the view,
   so the legend names Dominion in Richmond and not in Baltimore, which its
   bounding box also covers. `url` is the door's to ask and is never sent on. */
function undrawn(view) {
  var out = [];
  HS.ENTRIES.forEach(function (e) {
    if (!drawable(e) || !overlaps(view, e.bbox) || genLayers(e, view).length) return;
    var l = (e.layers || []).filter(function (x) { return x.attrsOnly && !x.join; })[0];
    if (!l) return;
    out.push({ url: l.url + '/' + l.ids[0] + '/query?f=json&where=' + encodeURIComponent(l.where || '1=1') +
        '&geometry=' + encodeURIComponent([view[1], view[0], view[3], view[2]].join(',')) + '&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&returnCountOnly=true',
      source: { key: e.key, utility: e.display, outcome: 'not drawn', count: 0, truncated: false, grain: e.grain || '', queueNetted: false, side: loadOnly(e) ? 'load' : 'gen',
        viewerUrl: /^https:\/\//.test(e.viewerUrl || '') ? e.viewerUrl : '' } });
  });
  return out;
}
function tolerance(view) { return Math.max(0.00003, Math.min(0.0008, (view[3] - view[1]) / 700)); }

function queryUrl(base, id, layer, view) {
  var qs = ['f=geojson', 'where=' + encodeURIComponent(layer.where || '1=1'),
    'geometry=' + encodeURIComponent([view[1], view[0], view[3], view[2]].join(',')), 'geometryType=esriGeometryEnvelope', 'inSR=4326',
    'spatialRel=esriSpatialRelIntersects', 'outFields=' + encodeURIComponent(layer.outFields.join(',')),
    'returnGeometry=true', 'outSR=4326', 'geometryPrecision=5', 'maxAllowableOffset=' + tolerance(view), 'resultRecordCount=' + MAX_ROWS];
  return base + '/' + id + '/query?' + qs.join('&');
}

/* What to ask for a view: one request per published layer. Companies that
   share one service (FirstEnergy's three in Ohio, Duke's two in the
   Carolinas) are asked once and named together. `resolved` is the door's
   map of registry key -> a renamed service's current address. */
function plan(view, resolved, side) {
  var seen = {}, out = [];
  HS.ENTRIES.forEach(function (e) {
    if (!drawable(e) || !overlaps(view, e.bbox)) return;
    var loads = side === 'load' ? loadLayers(e) : [];
    (loads.length ? loads : genLayers(e, view)).forEach(function (l) {
      var base = (resolved && resolved[e.key]) || l.url;
      (l.ids || []).forEach(function (id) {
        var sig = base + '#' + id + '#' + (l.where || '');
        if (seen[sig]) { if (seen[sig].names.indexOf(e.display) < 0) seen[sig].names.push(e.display); seen[sig].keys.push(e.key); return; }
        seen[sig] = { key: e.key, keys: [e.key], names: [e.display], holding: e.holding || '', entry: e, layer: l, id: id, url: queryUrl(base, id, l, view),
          viewer: e.viewerUrl || '', grain: e.grain || '', queue: e.queue || '', side: loads.length || loadOnly(e) ? 'load' : 'gen', only: loadOnly(e) };
        out.push(seen[sig]);
      });
    });
  });
  return out.slice(0, MAX_SOURCES);
}

function r5(n) { return Math.round(n * 1e5) / 1e5; }
function pts(a) { return a.map(function (p) { return [r5(p[1]), r5(p[0])]; }); }   /* GeoJSON lng,lat -> lat,lng */
/* t: 'p' point [lat,lng] · 'l' lines [[lat,lng]…]… · 'g' polygons, outer rings only */
function geom(g) {
  if (!g || !g.coordinates) return null;
  var c = g.coordinates;
  switch (g.type) {
    case 'Point': return { t: 'p', c: [r5(c[1]), r5(c[0])] };
    case 'MultiPoint': return c.length ? { t: 'p', c: [r5(c[0][1]), r5(c[0][0])] } : null;
    case 'LineString': return { t: 'l', c: [pts(c)] };
    case 'MultiLineString': return { t: 'l', c: c.map(pts) };
    case 'Polygon': return c.length ? { t: 'g', c: [pts(c[0])] } : null;
    case 'MultiPolygon': return { t: 'g', c: c.filter(function (p) { return p.length; }).map(function (p) { return pts(p[0]); }) };
    default: return null;
  }
}

/* One published feature -> one drawn row, by the registry's own reader. */
/* A feeder is published whole: keep only the parts of it that touch the view. */
function touches(part, view) {
  var i, p, s = 90, n = -90, w = 180, e = -180;
  for (i = 0; i < part.length; i++) { p = part[i]; if (p[0] < s) s = p[0]; if (p[0] > n) n = p[0]; if (p[1] < w) w = p[1]; if (p[1] > e) e = p[1]; }
  return s <= view[2] && n >= view[0] && w <= view[3] && e >= view[1];
}
function row(src, feature, view) {
  var parts = src.layer.read(feature.properties || feature.attributes || {});
  if (!parts) return null;
  var p = Array.isArray(parts) ? parts[0] : parts;
  if (!p) return null;
  var g = geom(feature.geometry);
  if (!g) return null;
  if (view && g.t !== 'p') { g.c = g.c.filter(function (part) { return touches(part, view); }); if (!g.c.length) return null; }
  /* a utility that publishes load only (PECO) is drawn by its load figure, and the source says so */
  var load = src.side === 'load';
  var band = (load ? p.loadBand : p.genBand) || null;
  var one = load ? (p.load != null ? p.load : p.charge) : p.gen;
  var fig = one != null ? one : band ? band.minKw : null;
  if (fig == null) return null;
  var lq = load && src.only !== true ? p.loadQueue : load ? null : p.genQueue, q = lq != null ? Math.max(0, lq) : null;
  var kw = src.queue === 'subtract' && q != null ? Math.max(0, fig - q) : fig;
  var o = { t: g.t, c: g.c, kw: Math.round(kw) };
  if (band && band.maxKw != null && band.maxKw > band.minKw) o.hi = Math.round(band.maxKw);
  if (band && band.maxKw == null) o.more = true;            /* "7,500 kW or more": the top of the utility's analysis */
  if (p.id || p.cell) o.id = String(p.id || p.cell).slice(0, 60);
  if (p.sub) o.sub = String(p.sub).slice(0, 60);
  if (g.t === 'p' && !o.id && p.kv != null) o.kv = p.kv;    /* a point with no name: its voltage is what tells two on one lot apart */
  if (q != null) o.q = Math.round(q);
  return o;
}
function shape(src, body, view) {
  var feats = body && Array.isArray(body.features) ? body.features : [];
  var rows = [], i, r;
  for (i = 0; i < feats.length && rows.length < MAX_ROWS; i++) { r = row(src, feats[i], view); if (r) rows.push(r); }
  var cut = !!(body && (body.exceededTransferLimit || (body.properties && body.properties.exceededTransferLimit))) || feats.length >= MAX_ROWS;
  return { rows: rows, truncated: cut };
}
/* What the page is told about a source: a name, its own page, words. Never a
   service address or a field. */
function describe(src, outcome, n, truncated) {
  var name = src.names.length > 1 && src.holding ? src.holding + ' (' + src.names.join(', ') + ')' : src.names.join(', ');
  return { key: src.key, utility: name, outcome: outcome, count: n || 0, truncated: !!truncated,
    grain: src.grain || '', queueNetted: src.queue === 'subtract', side: src.side === 'load' ? 'load' : 'gen', loadOnly: src.only === true,
    viewerUrl: /^https:\/\//.test(src.viewer) ? src.viewer : '' };
}

module.exports = { VERSION: VERSION, MIN_ZOOM: MIN_ZOOM, MAX_SPAN_DEG: MAX_SPAN_DEG, MAX_ROWS: MAX_ROWS,
  viewOf: viewOf, tooWide: tooWide, drawable: drawable, plan: plan, undrawn: undrawn, shape: shape, describe: describe };
