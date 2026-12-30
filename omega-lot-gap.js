/* omega-lot-gap.js — does this circuit reach this lot, and if not, how far is it?
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-30, of one site: Site Finder read a line's figure on a
   lot that line does not reach. The line was real and close, and nothing on
   the card said it stops short of the lot. ComEd draws
   a circuit as the ground 150 ft either side of its wire; the page asks for
   every circuit within about 200 ft of the pin and headlines the biggest.

   The ONE measure, for the page (window.OmegaLotGap) and for
   scripts/site-size-check.js (require). Straight lines in feet, from the lot to
   the wire: never a construction route. ES5, pure, no DOM. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(); else root.OmegaLotGap = make();
}(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var BAND_FT = 150;
  function toFeet(lat0, lon0) {
    var kx = 111320 * Math.cos(lat0 * Math.PI / 180) * 3.28084, ky = 111132 * 3.28084;
    return function (list) {
      return list.map(function (r) { return r.map(function (p) { return [(p[0] - lon0) * kx, (p[1] - lat0) * ky]; }); });
    };
  }
  /* even-odd over every ring, so a hole in the area is a hole */
  function inside(p, rings) {
    var c = false, i, j, k, r;
    for (k = 0; k < rings.length; k++) {
      r = rings[k];
      for (i = 0, j = r.length - 1; i < r.length; j = i++)
        if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    }
    return c;
  }
  function toSeg(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0;
    t = Math.max(0, Math.min(1, t));
    var ex = p[0] - a[0] - t * dx, ey = p[1] - a[1] - t * dy;
    return Math.sqrt(ex * ex + ey * ey);
  }
  function side(p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); }
  function cross(a, b, c, d) { return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0; }

  /* [[ [lon, lat], ... ], ...] both: 0 when they share any ground, else the feet between their edges */
  function gapFt(lot, area) {
    var f = toFeet(lot[0][0][1], lot[0][0][0]), A = f(lot), B = f(area), best = Infinity, i, j, k, m, a, b;
    for (i = 0; i < A.length; i++) for (j = 0; j < A[i].length; j++) if (inside(A[i][j], B)) return 0;
    for (i = 0; i < B.length; i++) for (j = 0; j < B[i].length; j++) if (inside(B[i][j], A)) return 0;
    for (i = 0; i < A.length; i++) for (j = 1; j < A[i].length; j++) for (k = 0; k < B.length; k++) for (m = 1; m < B[k].length; m++) {
      a = A[i]; b = B[k];
      if (cross(a[j - 1], a[j], b[m - 1], b[m])) return 0;
      best = Math.min(best, toSeg(a[j], b[m - 1], b[m]), toSeg(b[m], a[j - 1], a[j]));
    }
    return best;
  }
  /* 0 where the circuit's published ground covers the lot, else about how far the wire is, to the nearest 10 ft */
  function wireFt(lot, area) { var g = gapFt(lot, area); return g === 0 ? 0 : Math.round((g + BAND_FT) / 10) * 10; }

  function kwOf(row) {
    var a = row && row.a || {}, k, v = null;
    for (k in a) if (a.hasOwnProperty(k) && k.toUpperCase() === 'EV_HC_KW' && a[k] != null && a[k] !== '') v = Number(a[k]);
    return v == null || isNaN(v) ? null : v;
  }
  /* rows: the page's circuits, the headlined one first, each with `rings`. lot: the parcel's rings where the
     county published them, else the pin stands in for it and the words say so. null where nothing can be said. */
  function reach(rows, lot, lat, lon) {
    var basis = lot && lot.length && lot[0].length > 2 ? 'lot' : 'pin', at = null, i, ft, first;
    if (!rows || !rows.length || !rows[0].rings || !rows[0].rings.length || (basis === 'pin' && (lat == null || lon == null))) return null;
    var shape = basis === 'lot' ? lot : [[[lon, lat], [lon, lat]]];
    first = wireFt(shape, rows[0].rings);
    for (i = 1; first > 0 && i < rows.length; i++) {
      if (!rows[i].rings || !rows[i].rings.length || wireFt(shape, rows[i].rings) !== 0) continue;
      ft = kwOf(rows[i]);
      if (!at || (ft || 0) > (at.kw || 0)) at = { line: rows[i].feeder || '', kw: ft };
    }
    return { line: rows[0].feeder || '', kw: kwOf(rows[0]), ft: first, basis: basis, at: at };
  }
  function n(v) { return Math.round(v).toLocaleString('en-US'); }
  /* { line: short, why: the sentence } or null where the circuit reaches */
  function words(r) {
    if (!r || !(r.ft > 0)) return null;
    var spot = r.basis === 'lot' ? 'lot' : 'pin', name = r.line || 'This circuit';
    return {
      line: name + ' is about ' + n(r.ft) + ' ft from the ' + spot,
      why: name + ' does not reach this ' + spot + '. It runs about ' + n(r.ft) + ' ft away in a straight line. ' +
        (r.at ? 'The largest circuit at the ' + spot + ' is ' + r.at.line + (r.at.kw == null ? ', with no load figure published. ' : ', which takes ' + n(r.at.kw) + ' kW. ') : 'No circuit is mapped at the ' + spot + ' itself. ') +
        'Using ' + name + ' needs ComEd to approve it and extend the line.'
    };
  }
  return { BAND_FT: BAND_FT, gapFt: gapFt, wireFt: wireFt, reach: reach, words: words };
}));
