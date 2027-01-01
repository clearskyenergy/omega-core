/* scripts/_lib/cabinet-fit.js — how many battery cabinets fit on a lot, and where a concept layout stands. Pure.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   "No room" and "it fits" are measurements, never a look at the photo. The
   lot is the county's outline (one or several that adjoin), the buildings are
   the outlines on record, and a cabinet keeps the stated clearance from both.
   Cabinets stand in double rows, back to back, with an aisle between rows.

     count(site, clearFt)   the most cabinets that stand at that clearance
     place(site, need)      a concept layout of `need` cabinets at the widest
                            clearance tried that holds them all, or null and
                            what did fit at each clearance
     measure(site, list)    the clearance a layout really has, corner by corner

   site: { lots: [ring], buildings: [ring], avoid: [ring]?, cabinet: { w, h }, at: [lon, lat]? }, a ring is [[lon, lat], ...].
   An avoid ring (a road, water, a pipeline: scripts/_lib/lot-hazards.js) carries its own margin already:
   nothing stands in one, and no clearance is measured from it.
   Everything answered is in feet east and north of the first corner of the
   first lot. What it cannot know is said by its caller: parking, drives,
   doors, easements, setbacks and anything built since the record was made. */
'use strict';
var FT = 364567, AISLE = 10, CLEARANCES = [10, 5, 3], ROOMY = [25, 20, 15, 10], MAX_COLS = 24, TOL = 0.05, FAR = 30;

function frame(lots) {
  var o = lots[0][0], k = Math.cos(o[1] * Math.PI / 180) * FT;
  return { origin: { lat: o[1], lng: o[0] }, ft: function (p) { return [(p[0] - o[0]) * k, (p[1] - o[1]) * FT]; }, ll: function (q) { return [o[0] + q[0] / k, o[1] + q[1] / FT]; } };
}
function open(r) { var a = r[0], b = r[r.length - 1]; return r.length > 1 && Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9 ? r.slice(0, -1) : r.slice(); }
function within(p, r) { var k = false, i, j; for (i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) k = !k; return k; }
function toSeg(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.sqrt(Math.pow(p[0] - a[0] - t * dx, 2) + Math.pow(p[1] - a[1] - t * dy, 2)); }
function edges(r) { return r.map(function (p, i) { return [p, r[(i + 1) % r.length]]; }); }
function nearest(p, list) { var m = Infinity, i, d; for (i = 0; i < list.length; i++) { d = toSeg(p, list[i][0], list[i][1]); if (d < m) m = d; } return m; }
function areaOf(r) { return Math.abs(r.reduce(function (s, p, i) { var q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2; }
function turn(p, deg) { var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }

/* the site in feet: adjoining lots are one property, so a line two of them share is no lot line */
function shape(site) {
  if (!site || !Array.isArray(site.lots) || !site.lots.length || site.lots.some(function (r) { return !Array.isArray(r) || r.length < 3; })) throw new Error('A fit needs the lot\'s outline.');
  var F = frame(site.lots), lots = site.lots.map(function (r) { return open(r).map(F.ft); }), all = lots.map(edges), outer = [];
  all.forEach(function (es, i) { es.forEach(function (e) {
    var m = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2];
    if (!all.some(function (o, j) { return j !== i && nearest(m, o) < 1.5; })) outer.push(e);
  }); });
  var blds = (site.buildings || []).map(function (r) { return open(r).map(F.ft); }), cab = site.cabinet || {};
  if (!(cab.w > 0) || !(cab.h > 0)) throw new Error('A fit needs the cabinet\'s width and depth.');
  /* the battery stands by the buildings on the property; a neighbour's is only kept clear of */
  var own = blds.filter(function (r) { var m = [0, 0]; r.forEach(function (p) { m[0] += p[0] / r.length; m[1] += p[1] / r.length; }); return lots.some(function (l) { return within(m, l); }); });
  return { F: F, lots: lots, outer: outer, blds: blds, avoid: (site.avoid || []).map(function (r) { return open(r).map(F.ft); }), serve: [].concat.apply([], (own.length ? own : blds).map(edges)), walls: [].concat.apply([], blds.map(edges)), w: +cab.w, h: +cab.h, at: site.at ? F.ft(site.at) : null, area: lots.reduce(function (s, r) { return s + areaOf(r); }, 0) };
}
/* square to north first, then along the longest lot line and the longest wall */
function angles(S) {
  var out = [0], add = function (list) {
    var best = null, L = 0; list.forEach(function (e) { var d = Math.sqrt(Math.pow(e[1][0] - e[0][0], 2) + Math.pow(e[1][1] - e[0][1], 2)); if (d > L) { L = d; best = e; } });
    if (!best) return;
    var a = Math.atan2(best[1][1] - best[0][1], best[1][0] - best[0][0]) * 180 / Math.PI; a = ((a % 90) + 90) % 90; if (a > 45) a -= 90;
    a = Math.round(a * 10) / 10;
    if (out.every(function (x) { return Math.abs(x - a) > 1.5; })) out.push(a);
  };
  add(S.outer); add(S.walls);
  return out.concat(out.map(function (a) { return a + 90; }));
}
/* the ground turned so the rows run east-west, with each cell's distance to the nearest lot line or wall (0 off the lot or in a building) */
function grid(S, deg) {
  var lots = S.lots.map(function (r) { return r.map(function (p) { return turn(p, -deg); }); }), blds = S.blds.map(function (r) { return r.map(function (p) { return turn(p, -deg); }); });
  var tr = function (e) { return [turn(e[0], -deg), turn(e[1], -deg)]; }, lines = S.outer.map(tr).concat(S.walls.map(tr)), walls = S.serve.map(tr);
  var b = [Infinity, Infinity, -Infinity, -Infinity]; lots.forEach(function (r) { r.forEach(function (p) { b = [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])]; }); });
  var step = Math.max(0.5, Math.min(4, Math.sqrt((b[2] - b[0]) * (b[3] - b[1])) / 420)), nx = Math.ceil((b[2] - b[0]) / step), ny = Math.ceil((b[3] - b[1]) / step), d = new Float32Array(nx * ny).fill(FAR);
  /* only the cells a line or an outline can touch are asked about it */
  var cells = function (pts, pad, fn) {
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; }), i, j;
    var i0 = Math.max(0, Math.floor((Math.min.apply(null, xs) - pad - b[0]) / step)), i1 = Math.min(nx - 1, Math.ceil((Math.max.apply(null, xs) + pad - b[0]) / step)), j0 = Math.max(0, Math.floor((Math.min.apply(null, ys) - pad - b[1]) / step)), j1 = Math.min(ny - 1, Math.ceil((Math.max.apply(null, ys) + pad - b[1]) / step));
    for (j = j0; j <= j1; j++) for (i = i0; i <= i1; i++) fn(j * nx + i, [b[0] + (i + 0.5) * step, b[1] + (j + 0.5) * step]);
  };
  lines.forEach(function (e) { cells(e, FAR, function (k, p) { var v = toSeg(p, e[0], e[1]); if (v < d[k]) d[k] = v; }); });
  var inside = new Uint8Array(nx * ny);
  lots.forEach(function (r) { cells(r, 0, function (k, p) { if (!inside[k] && within(p, r)) inside[k] = 1; }); });
  blds.concat(S.avoid.map(function (r) { return r.map(function (p) { return turn(p, -deg); }); })).forEach(function (r) { cells(r, 0, function (k, p) { if (inside[k] && within(p, r)) inside[k] = 0; }); });
  for (var z = 0; z < d.length; z++) if (!inside[z]) d[z] = 0;
  return { x: b[0], y: b[1], step: step, nx: nx, ny: ny, d: d, walls: walls, deg: deg };
}
/* a summed table of the cells under a clearance, so a rectangle is asked in one look */
function mask(g, clearFt) {
  var W = g.nx + 1, s = new Int32Array(W * (g.ny + 1)), i, j, row, least = Math.max(0.01, clearFt);
  for (j = 0; j < g.ny; j++) for (row = 0, i = 0; i < g.nx; i++) { row += g.d[j * g.nx + i] < least ? 1 : 0; s[(j + 1) * W + i + 1] = s[j * W + i + 1] + row; }
  return function (x, y, w, h) {
    var a = Math.floor((x - g.x) / g.step + 1e-6), b = Math.floor((y - g.y) / g.step + 1e-6), c = Math.ceil((x + w - g.x) / g.step - 1e-6), e = Math.ceil((y + h - g.y) / g.step - 1e-6);
    if (a < 0 || b < 0 || c > g.nx || e > g.ny) return false;
    return s[e * W + c] - s[b * W + c] - s[e * W + a] + s[b * W + a] === 0;
  };
}
/* every cabinet that stands, row by row, at the row offset that holds the most */
function pack(S, g, free) {
  var best = [], D = 2 * S.h, pitch = D + AISLE, o, y, x, list, half;
  for (o = 0; o < pitch; o += Math.max(1, g.step)) {
    for (list = [], y = g.y + o; y + S.h <= g.y + g.ny * g.step; y += pitch) for (x = g.x; x + S.w <= g.x + g.nx * g.step;) {
      if (free(x, y, S.w, D)) { list.push([x + S.w / 2, y + S.h / 2], [x + S.w / 2, y + 1.5 * S.h]); x += S.w; continue; }
      half = free(x, y, S.w, S.h) ? 0.5 : free(x, y + S.h, S.w, S.h) ? 1.5 : 0;
      if (half) { list.push([x + S.w / 2, y + half * S.h]); x += S.w; } else x += g.step;
    }
    if (list.length > best.length) best = list;
  }
  return best;
}
function grids(S) { if (!S.g) S.g = angles(S).map(function (a) { return grid(S, a); }); return S.g; }
function most(S, clearFt) { return grids(S).reduce(function (b, g) { var l = pack(S, g, mask(g, clearFt)); return l.length > b.list.length ? { list: l, g: g } : b; }, { list: [], g: null }); }
function count(site, clearFt) { return most(shape(site), clearFt).list.length; }

/* one block of double rows for n cabinets: [{ cols, pairs, single, w, d }], the most compact first */
function blocks(S, n) {
  var out = [], k, cols;
  for (k = 1; k <= 12; k++) { cols = Math.ceil(n / (2 * k)); if (cols > MAX_COLS) continue; out.push({ cols: cols, rows: 2 * k, w: cols * S.w, d: k * 2 * S.h + (k - 1) * AISLE }); if (cols === 1) break; }
  out.sort(function (a, b) { return (a.w + a.d) - (b.w + b.d); });
  if (n <= 2 * MAX_COLS) out.push({ cols: n, rows: 1, w: n * S.w, d: S.h });
  return out;
}
function inBlock(S, b, x, y, n) {
  var out = [], r, c, top;
  for (r = 0; r < b.rows && out.length < n; r++) { top = Math.floor(r / 2) * (2 * S.h + AISLE) + (r % 2) * S.h; for (c = 0; c < b.cols && out.length < n; c++) out.push([x + (c + 0.5) * S.w, y + top + S.h / 2]); }
  return out;
}
function oneBlock(S, n, clearFt) {
  var found = null;
  grids(S).some(function (g) {
    var free = mask(g, clearFt), jump = Math.max(2, g.step), want = S.at ? turn(S.at, -g.deg) : null;
    return blocks(S, n).some(function (b) {
      var x, y, best = null, mid, score;
      for (y = g.y; y + b.d <= g.y + g.ny * g.step; y += jump) for (x = g.x; x + b.w <= g.x + g.nx * g.step; x += jump) {
        if (!free(x, y, b.w, b.d)) continue;
        mid = [x + b.w / 2, y + b.d / 2];
        /* where a person pointed; else beside the building the battery serves; else the middle of the ground */
        score = want ? Math.sqrt(Math.pow(mid[0] - want[0], 2) + Math.pow(mid[1] - want[1], 2)) : g.walls.length ? nearest(mid, g.walls) : Math.abs(mid[0] - g.x - g.nx * g.step / 2) + Math.abs(mid[1] - g.y - g.ny * g.step / 2);
        if (!best || score < best.score) best = { x: x, y: y, score: score };
      }
      if (best) found = { list: inBlock(S, b, best.x, best.y, n), deg: g.deg };
      return !!best;
    });
  });
  return found;
}
/* the n cabinets of a full packing that stand closest together */
function cluster(S, got, n) {
  var every = Math.max(1, Math.floor(got.list.length / 60)), best = null, want = S.at ? turn(S.at, -got.g.deg) : null;
  got.list.forEach(function (seed, i) {
    if (!want && i % every) return;
    var s = want || seed, near = got.list.map(function (p) { return { p: p, d: Math.pow(p[0] - s[0], 2) + Math.pow(p[1] - s[1], 2) }; }).sort(function (a, b) { return a.d - b.d; }).slice(0, n);
    if (!best || near[n - 1].d < best.d) best = { d: near[n - 1].d, list: near.map(function (q) { return q.p; }) };
  });
  return { list: best.list.sort(function (a, b) { return Math.abs(a[1] - b[1]) > 0.1 ? a[1] - b[1] : a[0] - b[0]; }), deg: got.g.deg };
}
function corners(c, w, h) { return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s) { var q = turn([s[0] * w / 2, s[1] * h / 2], c.rot || 0); return [c.x + q[0], c.y + q[1]]; }); }
/* what a layout really clears, judged on the outlines themselves, every foot round each cabinet */
function check(S, list) {
  var lot = Infinity, wall = Infinity, off = 0;
  list.forEach(function (c) {
    var bad = false;
    edges(corners(c, S.w, S.h)).forEach(function (e) {
      var n = Math.ceil(Math.max(S.w, S.h)), i, p;
      for (i = 0; i < n; i++) {
        p = [e[0][0] + (e[1][0] - e[0][0]) * i / n, e[0][1] + (e[1][1] - e[0][1]) * i / n];
        if (!S.lots.some(function (r) { return within(p, r); }) || S.blds.concat(S.avoid).some(function (r) { return within(p, r); })) bad = true;
        lot = Math.min(lot, nearest(p, S.outer)); wall = Math.min(wall, nearest(p, S.walls));
      }
    });
    if (bad) off++;
  });
  var down = function (v) { return isFinite(v) ? Math.floor(v * 10 + TOL) / 10 : null; };
  return { off: off, lotFt: down(lot), buildingFt: down(wall) };
}
function measure(site, list) { return check(shape(site), list); }
/* the concrete under each run of cabinets that touch, 1 ft past them */
function pads(S, list, deg) {
  var groups = [], t = list.map(function (c) { return turn([c.x, c.y], -deg); });
  t.forEach(function (p) {
    var touch = groups.filter(function (g) { return g.some(function (q) { return Math.abs(p[0] - q[0]) <= S.w + 0.1 && Math.abs(p[1] - q[1]) <= S.h + 0.1; }); });
    groups = groups.filter(function (g) { return touch.indexOf(g) < 0; }); groups.push([].concat.apply([p], touch));
  });
  return groups.map(function (g) {
    var xs = g.map(function (p) { return p[0]; }), ys = g.map(function (p) { return p[1]; }), x0 = Math.min.apply(null, xs) - S.w / 2 - 1, x1 = Math.max.apply(null, xs) + S.w / 2 + 1, y0 = Math.min.apply(null, ys) - S.h / 2 - 1, y1 = Math.max.apply(null, ys) + S.h / 2 + 1, m = turn([(x0 + x1) / 2, (y0 + y1) / 2], deg);
    return { x: m[0], y: m[1], w: x1 - x0, h: y1 - y0, rot: deg };
  });
}
/* → { origin, tried: [{ clearFt, fit }], clearFt, rot, cabinets: [{ x, y, rot }], pads, lotFt, buildingFt }; cabinets is null when they do not fit */
function place(site, need, opts) {
  var S = shape(site), list = (opts && opts.clearances) || CLEARANCES, tried = [], got = null, clearFt = null, i;
  need = Math.ceil(need || 0);
  for (i = 0; i < list.length; i++) {
    var m = most(S, list[i]); tried.push({ clearFt: list[i], fit: m.list.length });
    if (!need || m.list.length < need) continue;
    /* at the first clearance that holds them, a single block with more room round it is the better drawing */
    (i === 0 ? ROOMY.filter(function (r) { return r >= list[0]; }) : [list[i]]).some(function (r) { got = oneBlock(S, need, r); return !!got; });
    if (!got) got = cluster(S, m, need);
    clearFt = list[i]; break;
  }
  var out = { origin: S.F.origin, tried: tried, need: need, clearFt: clearFt, rot: null, cabinets: null, pads: [], lotFt: null, buildingFt: null, sqFt: Math.round(S.area) };
  if (!got) return out;
  var rot = ((got.deg % 180) + 180) % 180;
  out.rot = got.deg; out.cabinets = got.list.map(function (p) { var q = turn(p, got.deg); return { x: Math.round(q[0] * 100) / 100, y: Math.round(q[1] * 100) / 100, rot: rot }; });
  out.pads = pads(S, out.cabinets, got.deg).map(function (p) { p.rot = rot; return p; });
  var c = check(S, out.cabinets); out.lotFt = c.lotFt; out.buildingFt = c.buildingFt; out.off = c.off;
  return out;
}
module.exports = { AISLE: AISLE, CLEARANCES: CLEARANCES, count: count, place: place, measure: measure, frame: frame };
