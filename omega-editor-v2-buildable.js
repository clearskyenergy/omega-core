/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * Omega Maximus: the buildable area of the lot (2026-12-29).
 *
 * "The parcel mapping and buildable area needs to work perfectly" (Tommy).
 * What is left of the lot once the setback, the buildings and obstructions
 * and the ground steeper than the limit are taken off, each with its own
 * figure, so a person sees WHY the number is what it is:
 *
 *   lot                 the lot line (the largest closed shape on the Site
 *                       layer: the rule the builds and Find buildings use)
 *   − setback           the band between the lot line and the Setback drawn
 *                       from it (exact: two ring areas)
 *   − excluded          obstructions and found buildings inside that line,
 *                       counted once where they overlap
 *   − steep ground      only when the ground has been read (USGS 3DEP,
 *                       about 10 m posts): never assumed flat, never guessed
 *   = buildable
 *     of which placed   units (their pads and fenced yards) and array tables
 *
 * measure() is pure and runs in Node (scripts/tests/teditorv2buildable.js).
 * The ring areas are exact; what overlaps (exclusions, steep cells, placed
 * gear) is counted on a grid of points and scaled to the exact area inside
 * the setback, so the parts always sum to the whole. A screening figure:
 * it reads no easement, wetland, floodplain or zoning rule, and says so.
 */
(function (root) {
  'use strict';
  var G = root.OmegaEditorV2Geom || (typeof require === 'function' ? require('./omega-editor-v2-geom.js') : null);
  var D = root.OmegaEditorV2Doc || (typeof require === 'function' ? require('./omega-editor-v2-doc.js') : null);

  var MAX_POINTS = 60000, SQFT_PER_ACRE = 43560;
  var SLOPE_DEFAULT_PCT = 5, SLOPE_N = 21, FT_PER_M = 3.28084;
  var ELEV_URL = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples';
  var NOTE = 'Screening from the drawing. Easements, wetlands, floodplain and zoning are not read here.';

  function finite(n) { return typeof n === 'number' && isFinite(n); }
  function visible(doc, e) {
    var l = D.layerById(doc, e.layer);
    return !l || l.visible !== false;
  }
  function boxOf(ring) {
    var i, b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (i = 0; i < ring.length; i++) {
      if (ring[i].x < b.minX) b.minX = ring[i].x; if (ring[i].x > b.maxX) b.maxX = ring[i].x;
      if (ring[i].y < b.minY) b.minY = ring[i].y; if (ring[i].y > b.maxY) b.maxY = ring[i].y;
    }
    return b;
  }
  function inBox(b, x, y) { return x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY; }

  /* the lot line: the largest closed shape on the Site layer */
  function lotOf(doc) {
    var list = (doc && doc.entities) || [], best = null, bestA = -1, i, e, b, a;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if ((e.type !== 'polygon' && e.type !== 'rect') || e.layer !== 'site') continue;
      b = G.boundsOf(e); a = (b.maxX - b.minX) * (b.maxY - b.minY);
      if (a > bestA) { bestA = a; best = e; }
    }
    return best;
  }
  /* the Setback drawn from the lot line (the deepest, if there are two) */
  function setbackOf(doc, lot) {
    var list = (doc && doc.entities) || [], best = null, i, e;
    if (!lot) return null;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.type !== 'setback' || e.sourceId !== lot.id || !e.pts || e.pts.length < 3) continue;
      if (!best || (+e.distance || 0) > (+best.distance || 0)) best = e;
    }
    return best;
  }

  /* Slope of the ground at a point, in percent, from a grid of elevations
     in feet (the 3D view's grid shape). null where the ground was not read. */
  function slopeAt(grid, x, y) {
    if (!grid || !grid.z || !(grid.n > 1)) return null;
    var n = grid.n, w = (grid.maxX - grid.minX), h = (grid.maxY - grid.minY);
    if (!(w > 0) || !(h > 0)) return null;
    var tx = (x - grid.minX) / w * (n - 1), ty = (y - grid.minY) / h * (n - 1);
    if (tx < 0 || ty < 0 || tx > n - 1 || ty > n - 1) return null;
    var i = Math.min(n - 2, Math.floor(tx)), j = Math.min(n - 2, Math.floor(ty));
    var z00 = grid.z[j][i], z10 = grid.z[j][i + 1], z01 = grid.z[j + 1][i], z11 = grid.z[j + 1][i + 1];
    if (!finite(z00) || !finite(z10) || !finite(z01) || !finite(z11)) return null;
    var cw = w / (n - 1), ch = h / (n - 1);
    var gx = ((z10 - z00) + (z11 - z01)) / 2 / cw, gy = ((z01 - z00) + (z11 - z10)) / 2 / ch;
    return Math.sqrt(gx * gx + gy * gy) * 100;
  }

  function nameOf(e, k) {
    if (e.building) return 'Building' + (e.building.use ? ' \u00b7 ' + e.building.use : '');
    return e.label || ('Obstruction ' + (k + 1));
  }

  function measure(doc, opts) {
    opts = opts || {};
    var lot = lotOf(doc);
    if (!lot) return { ok: false, reason: 'Set the lot line first: draw the boundary on the Site layer, or pick the parcel and Use as site boundary.' };
    var lotRing = G.ringOf(lot);
    if (!lotRing || lotRing.length < 3) return { ok: false, reason: 'The lot line is not a closed shape.' };
    var lotSqFt = Math.abs(G.area(lotRing));
    if (!(lotSqFt > 0)) return { ok: false, reason: 'The lot line encloses no area.' };

    var sb = setbackOf(doc, lot), inner = sb ? sb.pts : lotRing, setbackFt = sb ? (+sb.distance || 0) : 0;
    var insideSqFt = Math.min(lotSqFt, Math.abs(G.area(inner)));
    var list = doc.entities || [], excl = [], i, k, e, ring;
    var tablesSqFt = 0, placedSqFt = 0, lay, t;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.type === 'obstruction') {
        if (!visible(doc, e)) continue;
        ring = G.ringOf(e);
        if (ring && ring.length >= 3) excl.push({ id: e.id, label: nameOf(e, excl.length), ring: ring, box: boxOf(ring), n: 0, building: !!e.building });
      } else if (e.type === 'equip') {
        /* a unit inside a fenced yard is counted as its yard, once */
        if (!D.guardOf(doc, e.id)) placedSqFt += Math.abs(G.area(D.footprint(e)));
      } else if (e.type === 'fence' && e.guard && e.pts && e.pts.length >= 3) {
        placedSqFt += Math.abs(G.area(e.pts));
      } else if (e.type === 'array') {
        lay = D.arrayLayout(doc, e);
        if (lay && lay.ok && lay.tables) for (t = 0; t < lay.tables.length; t++) tablesSqFt += lay.tables[t].w * lay.tables[t].h;
      }
    }

    var grid = opts.slope && opts.slope.grid && opts.slope.grid.z ? opts.slope.grid : null;
    var limit = opts.slope && opts.slope.limitPct > 0 ? +opts.slope.limitPct : SLOPE_DEFAULT_PCT;
    var b = boxOf(inner), bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    var cell = Math.max(1, Math.sqrt(bw * bh / MAX_POINTS));
    var nIn = 0, nEx = 0, nSteep = 0, nRead = 0, maxSlope = 0, x, y, hit, s, m;
    var steep = [];
    /* an exclusion wholly inside the setback line that touches no other is
       its own exact area; only what is cut by the line or overlaps another
       is counted on the grid */
    for (k = 0; k < excl.length; k++) {
      excl[k].exact = true;
      for (i = 0; i < excl[k].ring.length && excl[k].exact; i++) if (!G.pointInPoly(excl[k].ring[i].x, excl[k].ring[i].y, inner)) excl[k].exact = false;
      for (m = 0; m < excl.length && excl[k].exact; m++) {
        if (m !== k && !(excl[m].box.maxX < excl[k].box.minX || excl[m].box.minX > excl[k].box.maxX || excl[m].box.maxY < excl[k].box.minY || excl[m].box.minY > excl[k].box.maxY)) excl[k].exact = false;
      }
    }
    for (y = b.minY + cell / 2; y < b.maxY; y += cell) {
      for (x = b.minX + cell / 2; x < b.maxX; x += cell) {
        if (!G.pointInPoly(x, y, inner)) continue;
        nIn++;
        hit = false;
        for (k = 0; k < excl.length; k++) {
          if (inBox(excl[k].box, x, y) && G.pointInPoly(x, y, excl[k].ring)) { excl[k].n++; hit = true; break; }
        }
        if (hit) { nEx++; continue; }
        if (grid) {
          s = slopeAt(grid, x, y);
          if (s != null) {
            nRead++;
            if (s > maxSlope) maxSlope = s;
            if (s > limit) nSteep++;
          }
        }
      }
    }
    var scale = nIn ? insideSqFt / nIn : 0;
    var excluded = [], excludedSqFt = 0, one;
    for (k = 0; k < excl.length; k++) {
      one = excl[k].exact ? Math.round(Math.abs(G.area(excl[k].ring))) : Math.round(excl[k].n * scale);
      if (!one) continue;
      excludedSqFt += one;
      excluded.push({ id: excl[k].id, label: excl[k].label, building: excl[k].building, sqFt: one });
    }
    excludedSqFt = Math.min(excludedSqFt, Math.round(insideSqFt));
    var steepSqFt = Math.min(Math.round(nSteep * scale), Math.max(0, Math.round(insideSqFt) - excludedSqFt));
    var net = Math.max(0, Math.round(insideSqFt) - excludedSqFt - steepSqFt);
    var placed = Math.min(net, Math.round(placedSqFt + tablesSqFt));
    if (grid) {
      /* the steep cells, for the plan: each grid cell whose middle is over the limit */
      var n = grid.n, cw = (grid.maxX - grid.minX) / (n - 1), ch = (grid.maxY - grid.minY) / (n - 1), ci, cj, cx, cy;
      for (cj = 0; cj < n - 1; cj++) for (ci = 0; ci < n - 1; ci++) {
        cx = grid.minX + (ci + 0.5) * cw; cy = grid.minY + (cj + 0.5) * ch;
        s = slopeAt(grid, cx, cy);
        if (s != null && s > limit && G.pointInPoly(cx, cy, inner)) steep.push({ x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch, pct: Math.round(s * 10) / 10 });
      }
    }
    return {
      ok: true,
      lotId: lot.id,
      lotSqFt: Math.round(lotSqFt),
      setbackFt: setbackFt,
      setbackSqFt: Math.max(0, Math.round(lotSqFt - insideSqFt)),
      excluded: excluded,
      excludedSqFt: excludedSqFt,
      slope: grid ? {
        read: true, source: grid.source || 'usgs-3dep', limitPct: limit, steepSqFt: steepSqFt,
        maxPct: Math.round(maxSlope * 10) / 10, covered: nIn - nEx > 0 ? Math.round(nRead / (nIn - nEx) * 100) : 0
      } : { read: false, limitPct: limit, steepSqFt: 0 },
      buildableSqFt: net,
      buildableAcres: Math.round(net / SQFT_PER_ACRE * 100) / 100,
      lotAcres: Math.round(lotSqFt / SQFT_PER_ACRE * 100) / 100,
      pctOfLot: Math.round(net / lotSqFt * 1000) / 10,
      placedSqFt: placed,
      openSqFt: Math.max(0, net - placed),
      ring: inner,
      holes: excl.map(function (o) { return o.ring; }),
      steep: steep,
      note: NOTE
    };
  }

  /* Type a setback on the Site tab: the SAME Setback the Setback tool draws
     from the lot line (one model). Zero takes it off. Resolves a result the
     page can say. */
  function setSetback(state, ft) {
    var lot = lotOf(state.doc);
    if (!lot) return { ok: false, reason: 'Set the lot line first.' };
    var d = parseFloat(ft);
    if (!isFinite(d) || d < 0 || d > 2000) return { ok: false, reason: 'Setback needs a distance from 0 to 2,000 ft.' };
    var cur = setbackOf(state.doc, lot), res;
    if (d === 0) {
      if (cur) D.remove(state, [cur.id]);
      return { ok: true, setbackFt: 0, removed: !!cur };
    }
    res = G.offsetPolygon(G.ringOf(lot), d);
    if (!res.ok || !res.pts || res.pts.length < 3 || !(Math.abs(G.area(res.pts)) > 1)) {
      return { ok: false, reason: res.ok ? 'A setback of ' + d + ' ft leaves nothing of this lot.' : res.reason };
    }
    if (Math.abs(G.area(res.pts)) >= Math.abs(G.area(G.ringOf(lot)))) return { ok: false, reason: 'That setback does not fit inside the lot line.' };
    if (cur) D.patch(state, cur.id, { pts: res.pts, distance: d });
    else {
      var sel = state.selection.slice();
      D.add(state, { type: 'setback', layer: 'setback', closed: true, pts: res.pts, distance: d, sourceId: lot.id });
      state.selection = sel;
    }
    return { ok: true, setbackFt: d };
  }

  /* Read the ground under the lot from USGS 3DEP (one request, SLOPE_N ×
     SLOPE_N posts over the lot's box). Resolves a grid in the drawing's
     feet, or rejects: the page then says the slope was not read. */
  function loadSlope(doc, fetchFn) {
    var lot = lotOf(doc), a = doc && doc.anchor;
    fetchFn = fetchFn || (typeof fetch === 'function' ? fetch : null);
    if (!lot) return Promise.reject(new Error('Set the lot line first.'));
    if (!a || !isFinite(+a.lat) || !isFinite(+a.lng) || (Math.abs(+a.lat) < 1e-9 && Math.abs(+a.lng) < 1e-9)) return Promise.reject(new Error('Find the site address first: the ground is read at the site.'));
    if (!fetchFn) return Promise.reject(new Error('No network here.'));
    var b = G.boundsOf(lot), n = SLOPE_N, pts = [], j, i, ll;
    for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      ll = G.ftToLatLng(b.minX + (b.maxX - b.minX) * i / (n - 1), b.minY + (b.maxY - b.minY) * j / (n - 1), a);
      pts.push([ll.lng, ll.lat]);
    }
    var body = 'geometry=' + encodeURIComponent(JSON.stringify({ points: pts, spatialReference: { wkid: 4326 } }))
      + '&geometryType=esriGeometryMultipoint&returnFirstValueOnly=true&f=json';
    return fetchFn(ELEV_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body })
      .then(function (r) { if (!r.ok) throw new Error('The elevation service answered ' + r.status + '.'); return r.json(); })
      .then(function (data) { return gridFromSamples(data && data.samples, pts, b, n); });
  }
  /* getSamples does not keep the order of the points sent: each sample is
     put back by its own location. A post that did not answer stays unread. */
  function gridFromSamples(samples, pts, b, n) {
    samples = samples || [];
    if (samples.length < n * n * 0.8) throw new Error('The elevation service answered for too few points.');
    var z = [], j, i, k, s, lng, lat, v, row;
    for (j = 0; j < n; j++) { row = []; for (i = 0; i < n; i++) row.push(NaN); z.push(row); }
    var west = pts[0][0], south = pts[0][1], east = pts[n * n - 1][0], north = pts[n * n - 1][1];
    var sx = (east - west) || 1e-12, sy = (north - south) || 1e-12, got = 0;
    for (k = 0; k < samples.length; k++) {
      s = samples[k] || {};
      lng = s.location ? +s.location.x : NaN; lat = s.location ? +s.location.y : NaN; v = +s.value;
      if (!isFinite(lng) || !isFinite(lat) || !isFinite(v) || s.value === 'NoData') continue;
      i = Math.round((lng - west) / sx * (n - 1)); j = Math.round((lat - south) / sy * (n - 1));
      if (i < 0 || j < 0 || i >= n || j >= n) continue;
      if (!isFinite(z[j][i])) got++;
      z[j][i] = v * FT_PER_M;
    }
    if (got < n * n * 0.8) throw new Error('The elevation service answered for too few points.');
    return { n: n, minX: b.minX, minY: b.minY, maxX: b.maxX, maxY: b.maxY, z: z, source: 'usgs-3dep', lotId: null };
  }

  function acres(sqFt) { return (Math.round(sqFt / SQFT_PER_ACRE * 100) / 100).toFixed(2); }

  var api = {
    VERSION: 'editor-v2-buildable/1',
    SLOPE_DEFAULT_PCT: SLOPE_DEFAULT_PCT,
    lotOf: lotOf,
    setbackOf: setbackOf,
    slopeAt: slopeAt,
    measure: measure,
    setSetback: setSetback,
    loadSlope: loadSlope,
    gridFromSamples: gridFromSamples,
    acres: acres,
    NOTE: NOTE
  };
  root.OmegaEditorV2Buildable = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : global);
