/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * One solar design: layout, shade, strings, hourly energy, price, and the
 * report. The browser sends geometry.
 *
 * Two roads, one back half (finish):
 *   arrays[]   THE DRAWING. Each array is laid out by the drawing's own
 *              rule (omega-editor-v2-geom.js layoutArray, the function the
 *              editor draws, labels, costs and exports with), so the kW-DC
 *              the year is run on is the kW-DC on the drawing: every array,
 *              a figure typed by hand, a solar block placed as equipment.
 *              Nothing is packed again. (2026-12-29: the year was for a
 *              second, denser layout of the first array's outline, 998 kW-DC
 *              where 603 were drawn, so year-one kWh did not match the cost
 *              or the value stack.)
 *   boundary   AN OUTLINE with nothing drawn in it: the engine's own module
 *              packing (solar-layout.js), for "what could this carry".
 */
'use strict';

var CEC = require('./solar-cec');
var Layout = require('./solar-layout');
var Shade = require('./solar-shade');
var Stringing = require('./solar-string');
var Energy = require('./solar-energy');
var Weather = require('./solar-weather');
var Price = require('./solar-price');
var Report = require('./solar-report');
var G = require('../../omega-editor-v2-geom.js');

var VERSION = 'solar-design/3';

/* The module the drawing draws with (G.MODULE, 640 W), by its key in the
   CEC library. On it a drawn array's kW-DC is the drawing's figure exactly;
   another module is counted onto the same tables by its own size.
   scripts/tests/tsolardrawn.js holds the two records together. */
var DRAWN_MODULE = 'jinko-jkm640';
var MAX_ARRAYS = 40;

function num(v, d) { var n = +v; return isFinite(n) ? n : d; }

function mountKey(m) {
  if (Layout.MOUNTS[m]) return m;
  if (m === 'roof' || m === 'rooftop') return 'rooftop';
  if (m === 'ground') return 'fixed-ground';
  if (m === 'tracker') return 'tracker-1ax';
  return 'fixed-ground';
}

function segmentOf(mount) {
  if (mount === 'rooftop' || mount === 'flush' || mount === 'east-west') return 'roof';
  if (mount === 'carport') return 'carport';
  if (mount === 'tracker-1ax') return 'tracker';
  return 'ground';
}

function lossesFor(wiringLoss, geometricShade) {
  var L = {};
  var k;
  for (k in Energy.LOSS) L[k] = Energy.LOSS[k];
  if (geometricShade) L.shading = 0;
  if (wiringLoss != null) L.wiring = wiringLoss;
  return L;
}

function runEnergy(sys, hours, shadeFrac) {
  return Energy.simulate(sys, hours, function (w, i) {
    if (!shadeFrac) return 0;
    return shadeFrac[i] || 0;
  });
}

/* An outline with nothing drawn in it: the engine packs the modules. */
function outline(input) {
  input = input || {};
  var lat = num(input.lat, null);
  var lon = num(input.lon, null);
  if (lat == null || lon == null) return { ok: false, reason: 'The design needs a latitude and a longitude. Set the site anchor first.' };
  if (Math.abs(lat) > 66) return { ok: false, reason: 'This model stops at 66° latitude. The clear-sky year is not a polar resource.' };
  var mount = mountKey(input.mount);
  var mod = CEC.moduleByKey(input.moduleKey || 'jinko-jkm640');
  var inv = CEC.inverterByKey(input.inverterKey || 'cps-125');
  var boundary = input.boundary;
  if (!boundary || boundary.length < 3) return { ok: false, reason: 'Draw a closed boundary, then run the solar design.' };

  var tilt = input.tilt === '' || input.tilt == null ? null : num(input.tilt, null);
  var azimuth = input.azimuth === '' || input.azimuth == null ? null : num(input.azimuth, null);
  var optimized = null;
  if ((tilt == null || azimuth == null) && (mount === 'fixed-ground')) {
    optimized = Layout.optimize({ lat: lat, lon: lon });
    if (tilt == null) tilt = optimized.tilt;
    if (azimuth == null) azimuth = optimized.azimuth;
  }

  var lay = Layout.layout({
    boundary: boundary,
    exclusions: (input.exclusions || []).map(function (e) { return e.pts || e; }),
    mount: mount,
    module: mod,
    lat: lat,
    lon: lon,
    tilt: tilt,
    azimuth: azimuth,
    setbackFt: input.setbackFt,
    gcr: input.gcr,
    firePaths: input.firePaths !== false,
    firePathFt: input.firePathFt,
    keepoutSetbackFt: input.keepoutSetbackFt,
    orientation: input.orientation,
    heightFt: input.heightFt
  });
  if (!lay.ok) return lay;
  if (!lay.modules) return { ok: false, reason: 'No modules fit. Reduce the setback or enlarge the boundary.', layout: lay };

  var rep = finish(input, { lat: lat, lon: lon, mount: mount, mod: mod, inv: inv, lay: lay, met: weatherOf(input, lat, lon), optimized: optimized });
  if (!rep.ok) return rep;
  rep.text = Report.text(rep);
  return rep;
}

function weatherOf(input, lat, lon) {
  return input.hours && input.hours.length >= 24 ? { hours: input.hours, tz: num(input.tz, Weather.tzOf(lon)), climate: 'caller', kind: 'Caller-supplied hourly weather.' } : Weather.year(lat, lon);
}

/* The back half, from a layout to a report: strings, shade, the hourly
   year, the price. `c.lay` is the layout (the engine's own packing, or the
   drawing's tables). `c.pdcW`, when given, is the DC capacity the year is
   run on: the drawing's. `c.price === false` leaves the price to the
   caller, which prices several arrays once. */
function finish(input, c) {
  var lat = c.lat, lon = c.lon, mount = c.mount, mod = c.mod, inv = c.inv, lay = c.lay, optimized = c.optimized || null;
  var met = c.met;
  var temps = Weather.extremes(met.hours);
  var tCellHot = temps.tMax + (mount === 'rooftop' || mount === 'flush' ? 30 : 25);

  var wires = Stringing.design({
    module: mod,
    inverter: inv,
    layout: lay,
    temps: { tMin: temps.tMin, tCellHot: tCellHot },
    dcAc: input.dcAc,
    homeRunFt: input.homeRunFt,
    combinerPoles: input.combinerPoles
  });
  if (!wires.ok) return wires;
  /* The capacity the year is run on. On the drawing's road it is the
     drawing's kW-DC; else what the strings carry. */
  var pdcW = c.pdcW > 0 ? c.pdcW : wires.watts;
  var kwDc = c.pdcW > 0 ? Math.round(c.pdcW / 100) / 10 : wires.kwDc;
  var dcAc = c.pdcW > 0 && wires.kwAc > 0 ? Math.round(c.pdcW / (wires.kwAc * 1000) * 100) / 100 : wires.dcAc;

  var shade = null;
  var shadeFrac = null;
  if (input.skipShade !== true && !c.noShade) {
    shade = Shade.analyze({
      lat: lat, lon: lon, tz: met.tz,
      rows: lay.rows, hours: met.hours,
      tilt: lay.tilt, azimuth: lay.azimuth, pitchFt: lay.pitchFt, chordFt: lay.chordFt,
      mount: lay.mount, orientation: lay.orientation, heightFt: lay.heightFt,
      obstructions: c.obstructions || (input.exclusions || []).concat(input.obstructions || []),
      horizon: input.horizon || [],
      backtrack: input.backtrack !== false
    });
    shadeFrac = shade.hourBeamLoss;
  }

  var L = lossesFor(wires.wiringLoss, !!shadeFrac);
  var sys = {
    lat: lat, lon: lon, tz: met.tz,
    tilt: lay.tilt, azimuth: lay.azimuth, mount: lay.mount, gcr: lay.gcr,
    pdcW: pdcW,
    pacW: wires.kwAc * 1000,
    inverterCount: wires.inverters,
    gamma: mod.gammaPmp,
    losses: L,
    tempCoeff: Energy.tempCoeff(lay.mount),
    albedo: input.albedo == null ? 0.2 : +input.albedo,
    etaNom: 0.96,
    inverter: input.inverterModel === 'pvwatts' ? null : inv,
    backtrack: input.backtrack !== false,
    temperatureModel: input.temperatureModel || 'sapm'
  };

  var energy;
  if (mount === 'east-west') {
    var east = runEnergy(Object.assign({}, sys, { azimuth: 90, tilt: lay.tilt, pdcW: lay.watts / 2, pacW: sys.pacW / 2 }), met.hours, shadeFrac);
    var west = runEnergy(Object.assign({}, sys, { azimuth: 270, tilt: lay.tilt, pdcW: lay.watts / 2, pacW: sys.pacW / 2 }), met.hours, shadeFrac);
    energy = east;
    energy.acKwh = Math.round((east.acKwh + west.acKwh) * 10) / 10;
    energy.specificYield = lay.watts > 0 ? Math.round(energy.acKwh / (lay.watts / 1000) * 10) / 10 : 0;
    var mi;
    for (mi = 0; mi < energy.monthly.length; mi++) {
      energy.monthly[mi].acKwh = Math.round((east.monthly[mi].acKwh + west.monthly[mi].acKwh) * 10) / 10;
    }
  } else {
    energy = runEnergy(sys, met.hours, shadeFrac);
  }

  var sigma = Energy.sigmaOf(input.variability || {});
  var prob = Energy.exceedance(energy.acKwh, sigma);

  var seg = segmentOf(mount);
  var byMount = {};
  byMount[seg] = kwDc;
  var pricing = c.price === false ? null : pricingOf(input, kwDc, seg, byMount);

  var bom = [
    { item: mod.manufacturer + ' ' + mod.name, qty: wires.strung, unit: 'module', note: mod.watts + ' W, CEC' + (wires.unstrung ? ('; ' + wires.unstrung + ' placed module' + (wires.unstrung === 1 ? '' : 's') + ' left unstrung') : '') },
    { item: inv.name, qty: wires.inverters, unit: 'inverter', note: inv.kwAc + ' kW AC, CEC' },
    { item: 'DC combiner, ' + wires.poles + '-pole', qty: wires.combiners, unit: 'combiner', note: '' },
    { item: 'String conductor ' + wires.string.conductor.awg + ' Cu', qty: wires.strings, unit: 'string', note: wires.string.ft + ' ft each' },
    { item: 'Home-run conductor ' + wires.homeRun.conductor.awg + ' Cu', qty: wires.combiners, unit: 'run', note: wires.homeRun.ft + ' ft' }
  ];

  var assumptions = [
    'Weather: ' + met.kind + (met.climate && met.climate !== 'caller' ? (' (' + met.climate + ')') : '') + '.',
    'Transposition is Perez 1990. Cover IAM is a single glass slab, n = 1.526, normalized at normal incidence.',
    'Cell temperature is the Sandia model (' + sys.tempCoeff.label + '). It is not the Fuentes model PVWatts V5 uses.',
    'Cold design temperature is the coldest hour of this weather year (' + temps.tMin + '°C), not an ASHRAE station.',
    'Hot cell temperature for the power-point check is ' + tCellHot + '°C.',
    'P90 uses a normal distribution. Weather variability 4%, model 3%, soiling 1%, combined sigma ' + (Math.round(sigma * 1000) / 10) + '%. This is not a DNV comparison to PVsyst.',
    'Year-1 energy includes the default light-induced degradation. The long-term degradation rate is 0.4%/year and is not taken out of year 1 again.',
    pricing ? priceNote(pricing) : null
  ];
  if (!pricing) assumptions.pop();
  if (optimized) assumptions.push(optimized.note + ' Chosen tilt ' + optimized.tilt + '°, azimuth ' + optimized.azimuth + '°.');
  if (lay.spacing && lay.spacing.window) assumptions.push('Row pitch is the winter-solstice window ' + lay.spacing.window + ' (GCR ' + lay.gcr + ').');
  if (lay.spacing && lay.spacing.note) assumptions.push(lay.spacing.note);

  var summary = {
    name: input.name || '',
    mount: mount,
    mountLabel: lay.mountLabel,
    kwDc: kwDc,
    kwAc: wires.kwAc,
    dcAc: dcAc,
    modules: wires.strung,
    placed: wires.placed,
    unstrung: wires.unstrung,
    moduleName: mod.manufacturer + ' ' + mod.name,
    moduleKey: mod.key,
    inverters: wires.inverters,
    inverterName: inv.name,
    inverterKey: inv.key,
    tilt: lay.tilt,
    azimuth: lay.azimuth,
    gcr: lay.gcr,
    pitchFt: lay.pitchFt,
    setbackFt: lay.setbackFt,
    firePathFt: lay.firePathFt,
    acKwh: energy.acKwh,
    specificYield: energy.specificYield,
    p50: prob.p50,
    p90: prob.p90,
    p95: prob.p95,
    p99: prob.p99,
    weather: met.kind
  };

  var shadingOut = shade ? {
    annualPct: shade.annualPct,
    rows: shade.rows,
    near: shade.near,
    horizon: shade.horizon
  } : { annualPct: null, rows: [], near: 'Shading was not run.', horizon: '' };

  var report = {
    ok: true,
    version: VERSION,
    summary: summary,
    lossTree: energy.lossTree,
    monthly: energy.monthly,
    shading: shadingOut,
    bom: bom,
    wiring: {
      oneLine: wires.oneLine,
      limits: wires.limits,
      modulesPerString: wires.modulesPerString,
      strings: wires.strings,
      string: wires.string,
      homeRun: wires.homeRun,
      dcAc: dcAc
    },
    pricing: pricing,
    layout: {
      modules: lay.modules,
      rowCount: lay.rowCount,
      gcr: lay.gcr,
      pitchFt: lay.pitchFt,
      tilt: lay.tilt,
      azimuth: lay.azimuth,
      setbackFt: lay.setbackFt,
      firePathFt: lay.firePathFt,
      capped: lay.capped
    },
    assumptions: assumptions,
    optimized: optimized
  };
  /* What a caller that sums several arrays reads, never sent to a browser. */
  if (c.keep) c.keep({ temps: temps, tCellHot: tCellHot, sigma: sigma, sys: sys, wires: wires, energy: energy, shade: shade });
  return report;
}

/* The price of a system of this size and mount mix, in the report's shape. */
function pricingOf(input, kwDc, seg, byMount) {
  var priced = Price.quote({
    kwDc: kwDc,
    mount: seg,
    byMount: byMount,
    state: input.state || null,
    zip: input.zip || null
  });
  var perW = priced.totals && priced.totals.perWdc != null ? priced.totals.perWdc : null;
  var priceSummary = perW != null
    ? ('$' + perW.toFixed(2) + '/Wdc national, ' + (priced.totals.usd != null ? ('$' + Math.round(priced.totals.usd).toLocaleString()) : '—') + '. Labor index is not applied to this all-in price.')
    : 'No published $/Wdc for this segment. The line is left blank.';
  if (priced.region && priced.region.factor) priceSummary += ' Labor factor ' + priced.region.factor + ' (' + (priced.region.name || priced.region.geography) + ') applies to labor lines only.';
  return {
    via: priced.via || 'pricing.quote',
    perWdc: perW,
    usd: priced.totals ? priced.totals.usd : null,
    region: priced.region || null,
    lines: priced.lines || [],
    summary: priceSummary
  };
}
function priceNote(pricing) {
  return pricing.via === 'pricing.quote'
    ? 'Price came from api/_lib/pricing.js quote().'
    : 'Price uses the DOE Q1 2025 Table 2 figures the shared library cites. quote() is used when api/_lib/pricing.js is present.';
}

function design(input) {
  input = input || {};
  if (Object.prototype.toString.call(input.arrays) === '[object Array]' && input.arrays.length) return drawn(input);
  return outline(input);
}

/* ── The drawing's road ───────────────────────────────────────────────── */

function round1(n) { return Math.round(n * 10) / 10; }
function round2(n) { return Math.round(n * 100) / 100; }
function round3(n) { return Math.round(n * 1000) / 1000; }
function nameOf(a, i) {
  var s = String((a && a.name) || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return s || ('Array ' + (i + 1));
}
function sameAll(list, key) {
  var i;
  for (i = 1; i < list.length; i++) if (list[i][key] !== list[0][key]) return false;
  return true;
}

/* The drawing's tables as the rows the stringer and the shade read. A row
   is the tables that share a line east to west; row 0 is the one nearest
   the sun, which no row shades. */
function tablesLay(t, key, tilt, azimuth, modules, mod) {
  var tracker = key === 'tracker-1ax';
  var chord = tracker ? t.tableWft : t.tableHft;
  var per = t.tableCount > 0 ? modules / t.tableCount : 0;
  var groups = {}, order = [], i, tb, k;
  for (i = 0; i < t.tables.length; i++) {
    tb = t.tables[i];
    k = String(Math.round(tb.y * 100));
    if (!groups[k]) { groups[k] = []; order.push(+k); }
    groups[k].push(tb);
  }
  order.sort(function (a, b) { return a - b; });
  if (azimuth === 0) order.reverse();
  var rows = [], longest = 0, longestFt = 0, colGap = Math.max(2, t.tableWft * 0.08);
  for (i = 0; i < order.length; i++) {
    var g = groups[String(order[i])].slice().sort(function (a, b) { return a.x - b.x; });
    var n = g.length, sx = 0, sy = 0, pts = [], j;
    for (j = 0; j < n; j++) {
      pts.push({ x: g[j].x + g[j].w / 2, y: g[j].y + g[j].h / 2 });
      sx += pts[j].x;
      sy += pts[j].y;
    }
    var mid = pts[Math.floor(n / 2)];
    var count = Math.max(1, Math.round(n * per));
    if (count > longest) { longest = count; longestFt = n * t.tableWft + (n - 1) * colGap; }
    rows.push({ index: i, count: count, x: sx / n, y: sy / n, point: mid, samples: [pts[0], mid, pts[n - 1]], shade: null });
  }
  var preset = Layout.MOUNTS[key] || Layout.MOUNTS['fixed-ground'];
  return {
    ok: true,
    mount: key,
    mountLabel: G.preset(key).label,
    modules: modules,
    rows: rows,
    rowCount: rows.length,
    kwDc: round1(modules * mod.watts / 1000),
    watts: modules * mod.watts,
    gcr: round3(t.gcr),
    pitchFt: round1(chord / t.gcr),
    tilt: tilt,
    azimuth: azimuth,
    setbackFt: t.setbackFt,
    chordFt: round2(chord),
    acrossFt: longest > 0 ? round2(longestFt / longest) : round2(mod.widthFt),
    groundDepthFt: round2(chord * Math.cos(tilt * Math.PI / 180)),
    heightFt: preset.heightFt,
    firePathFt: 0,
    spacing: null,
    orientation: key === 'rooftop' ? 'landscape' : 'portrait',
    capped: !!t.capped,
    moduleKey: mod.key
  };
}

/* A solar block placed as equipment: a kW-DC figure and no rows. */
function blockLay(key, tilt, azimuth, modules, mod) {
  var p = G.preset(key);
  var preset = Layout.MOUNTS[key] || Layout.MOUNTS['fixed-ground'];
  return {
    ok: true, mount: key, mountLabel: p.label, modules: modules, rows: [], rowCount: 0,
    kwDc: round1(modules * mod.watts / 1000), watts: modules * mod.watts,
    gcr: p.gcr, pitchFt: round1(p.tableH / p.gcr), tilt: tilt, azimuth: azimuth, setbackFt: 0,
    chordFt: p.tableH, acrossFt: round2(mod.widthFt), groundDepthFt: round2(p.tableH * Math.cos(tilt * Math.PI / 180)),
    heightFt: preset.heightFt, firePathFt: 0, spacing: null, orientation: 'portrait', capped: false, moduleKey: mod.key
  };
}

/* One array of the drawing. Resolves { empty } for an array the drawing
   counts nothing for, { ok: false, name, drawnKw, reason } for one the
   drawing counts and the design could not run, else the part. */
function drawnOne(input, a, i, sh) {
  a = a || {};
  var name = nameOf(a, i);
  var key = G.PRESETS[a.mount] ? a.mount : 'fixed-ground';
  var tilt = G.arrayTilt(key, sh.lat);
  var block = !(a.boundary && a.boundary.length >= 3);
  var t = null, drawnKw, entered, modules, kw;
  if (block) {
    drawnKw = num(a.kwDc, 0);
    if (!(drawnKw > 0)) return { empty: true };
    entered = true;
  } else {
    /* the drawing's own rule, on the fields the drawing holds */
    t = G.layoutArray(a.boundary, sh.rings, {
      mount: key, setbackFt: a.setbackFt, gcr: a.gcr, tableW: a.tableW, tableH: a.tableH,
      maxKwDc: a.maxKwDc, kwOverride: a.kwOverride
    });
    if (!t.ok || !(t.kw > 0)) return { empty: true };
    drawnKw = t.kw;
    entered = t.kwSource === 'entered';
  }
  kw = drawnKw;
  if (entered) modules = Math.round(kw * 1000 / sh.mod.watts);
  else if (sh.asDrawn) modules = t.moduleCount;
  else {
    /* another module on the same tables, by its own size */
    modules = Math.round(t.tableCount * t.tableWft * t.tableHft * G.MODULE_FILL / (sh.mod.areaM2 * 10.7639));
    kw = round1(modules * sh.mod.watts / 1000);
  }
  if (!(modules >= 1) || !(kw > 0)) return { ok: false, name: name, drawnKw: drawnKw, reason: 'It does not hold one whole module.' };
  var kept = null;
  function runWith(count) {
    var lay = block ? blockLay(key, tilt, sh.azimuth, count, sh.mod) : tablesLay(t, key, tilt, sh.azimuth, count, sh.mod);
    return finish(input, {
      lat: sh.lat, lon: sh.lon, mount: key, mod: sh.mod, inv: sh.inv, lay: lay, met: sh.met,
      pdcW: kw * 1000,
      obstructions: sh.obs,
      noShade: block,
      price: false,
      keep: function (k) { kept = k; }
    });
  }
  var rep = runWith(modules);
  /* A kW-DC figure with no modules drawn for it (a block, a figure typed by
     hand) is strung in whole strings: its module count is worked out from
     the kW, so a remainder "left unstrung" would be an artifact of the
     rounding, not something on the drawing. The year stays on the kW. */
  if (rep.ok && entered && rep.summary.unstrung > 0 && rep.wiring && rep.wiring.modulesPerString > 0) {
    var per = rep.wiring.modulesPerString;
    var whole = Math.max(1, Math.round(modules / per)) * per;
    var again = runWith(whole);
    if (again.ok) { rep = again; modules = whole; }
  }
  if (!rep.ok) return { ok: false, name: name, drawnKw: drawnKw, reason: rep.reason || 'The design did not run.' };
  return {
    ok: true, id: a.id == null ? null : String(a.id).slice(0, 80), name: name, key: key, block: block, entered: entered && !block,
    drawnKw: drawnKw, kw: kw, tables: t ? t.tableCount : 0, capped: !!(t && t.capped), rep: rep, kept: kept
  };
}

var TILT_WORDS = {
  'fixed-ground': function (tilt) { return 'A fixed ground array stands at ' + tilt + '° (the latitude × 0.76, held between 10° and 35°), the tilt the 3D view draws.'; },
  rooftop: function (tilt) { return 'A rooftop table stands at ' + tilt + '°. Row-to-row shade is not taken for a roof: the drawing\'s row pitch is set to clear it.'; },
  carport: function (tilt) { return 'A canopy stands at ' + tilt + '°.'; },
  'tracker-1ax': function () { return 'A tracker turns about a level north-south tube.'; }
};

/* The drawing: every array on it, as drawn. */
function drawn(input) {
  var lat = num(input.lat, null);
  var lon = num(input.lon, null);
  if (lat == null || lon == null) return { ok: false, reason: 'The design needs a latitude and a longitude. Set the site anchor first.' };
  if (Math.abs(lat) > 66) return { ok: false, reason: 'This model stops at 66° latitude. The clear-sky year is not a polar resource.' };
  var list = input.arrays;
  if (list.length > MAX_ARRAYS) return { ok: false, reason: 'This drawing has ' + list.length + ' arrays. The solar design runs up to ' + MAX_ARRAYS + ' at a time.' };
  var mod = CEC.moduleByKey(input.moduleKey || DRAWN_MODULE);
  var inv = CEC.inverterByKey(input.inverterKey || 'cps-125');
  var obs = [], oi, o;
  for (oi = 0; oi < (input.exclusions || []).length; oi++) {
    o = input.exclusions[oi];
    if (o && (o.pts || o).length >= 3) obs.push({ pts: o.pts || o, heightFt: num(o.heightFt, 0) });
  }
  var sh = {
    lat: lat, lon: lon, mod: mod, inv: inv, asDrawn: mod.key === DRAWN_MODULE,
    met: weatherOf(input, lat, lon),
    obs: obs.concat(input.obstructions || []),
    rings: obs.map(function (x) { return x.pts; }),
    azimuth: lat >= 0 ? 180 : 0
  };
  var parts = [], left = [], drawnSum = 0, i, one;
  for (i = 0; i < list.length; i++) {
    one = drawnOne(input, list[i], i, sh);
    if (one.empty) continue;
    /* summed in the drawing's own order, the way the drawing sums it */
    drawnSum += one.drawnKw;
    if (!one.ok) { left.push({ name: one.name, kwDc: round1(one.drawnKw), reason: one.reason }); continue; }
    parts.push(one);
  }
  if (!parts.length) {
    if (left.length) return { ok: false, reason: left[0].name + ': ' + left[0].reason, left: left, drawnKwDc: round1(drawnSum) };
    return { ok: false, reason: 'No array on the drawing holds a module. Enlarge the array or reduce its setback.' };
  }
  return combine(input, parts, left, sh, round1(drawnSum));
}

/* Several arrays to one report. A single array keeps its own figures. */
function combine(input, parts, left, sh, drawnKwDc) {
  var many = parts.length > 1;
  var first = parts[0].rep;
  var sums = [], k, p, s, m;
  var kwSum = 0, kwAc = 0, modules = 0, placed = 0, unstrung = 0, inverters = 0, acKwh = 0, tables = 0;
  var byMount = {}, monthly = [], tree = [], bom = [], bomAt = {}, rows = [], shadeSum = 0, shadeW = 0, shaded = false;
  for (m = 0; m < 12; m++) monthly.push({ month: m + 1, acKwh: 0, poaKwhM2: 0 });
  for (k = 0; k < parts.length; k++) {
    p = parts[k];
    s = p.rep.summary;
    sums.push(s);
    kwSum += p.kw;
    kwAc += s.kwAc;
    modules += s.modules;
    placed += s.placed;
    unstrung += s.unstrung;
    inverters += s.inverters;
    acKwh += s.acKwh;
    tables += p.tables;
    var seg = segmentOf(p.key);
    byMount[seg] = (byMount[seg] || 0) + p.kw;
    for (m = 0; m < 12; m++) {
      monthly[m].acKwh += p.rep.monthly[m].acKwh;
      monthly[m].poaKwhM2 += p.rep.monthly[m].poaKwhM2 * p.kw;
    }
    for (m = 0; m < p.rep.lossTree.length; m++) {
      if (!tree[m]) tree[m] = { name: p.rep.lossTree[m].name, kwh: 0, removedKwh: 0 };
      tree[m].kwh += p.rep.lossTree[m].kwh;
      tree[m].removedKwh += p.rep.lossTree[m].removedKwh;
    }
    for (m = 0; m < p.rep.bom.length; m++) {
      var line = p.rep.bom[m], at = line.item + '|' + line.unit;
      if (bomAt[at] == null) { bomAt[at] = bom.length; bom.push({ item: line.item, qty: 0, unit: line.unit, note: many && line.unit !== 'module' && line.unit !== 'inverter' ? '' : line.note }); }
      bom[bomAt[at]].qty += line.qty;
    }
    if (p.rep.shading && p.rep.shading.annualPct != null) {
      shaded = true;
      shadeSum += p.rep.shading.annualPct * s.placed;
      shadeW += s.placed;
      for (m = 0; m < p.rep.shading.rows.length; m++) rows.push({ index: rows.length, shadePct: p.rep.shading.rows[m].shadePct });
    }
  }
  if (many) {
    for (m = 0; m < bom.length; m++) {
      if (bom[m].unit === 'module') bom[m].note = sh.mod.watts + ' W, CEC' + (unstrung ? ('; ' + unstrung + ' placed module' + (unstrung === 1 ? '' : 's') + ' left unstrung') : '');
    }
  }
  var kwDc = round1(kwSum);
  for (m = 0; m < 12; m++) {
    monthly[m].acKwh = round1(monthly[m].acKwh);
    monthly[m].poaKwhM2 = kwSum > 0 ? round1(monthly[m].poaKwhM2 / kwSum) : 0;
  }
  for (m = 0; m < tree.length; m++) { tree[m].kwh = round1(tree[m].kwh); tree[m].removedKwh = round1(tree[m].removedKwh); }
  acKwh = round1(acKwh);
  kwAc = round1(kwAc);
  var sigma = parts[0].kept.sigma;
  var prob = Energy.exceedance(acKwh, sigma);
  var big = parts[0];
  for (k = 1; k < parts.length; k++) if (parts[k].kw > big.kw) big = parts[k];
  for (k in byMount) if (byMount.hasOwnProperty(k)) byMount[k] = round1(byMount[k]);
  var pricing = pricingOf(input, kwDc, segmentOf(big.key), byMount);

  var oneMount = sameAll(sums, 'mount');
  var summary = {
    name: input.name || '',
    mount: oneMount ? sums[0].mount : 'mixed',
    mountLabel: oneMount ? sums[0].mountLabel : (parts.length + ' arrays, mixed mounts'),
    kwDc: kwDc,
    kwAc: kwAc,
    dcAc: kwAc > 0 ? round2(kwDc / kwAc) : 0,
    modules: modules,
    placed: placed,
    unstrung: unstrung,
    moduleName: sums[0].moduleName,
    moduleKey: sums[0].moduleKey,
    inverters: inverters,
    inverterName: sums[0].inverterName,
    inverterKey: sums[0].inverterKey,
    tilt: sameAll(sums, 'tilt') ? sums[0].tilt : null,
    azimuth: sums[0].azimuth,
    gcr: sameAll(sums, 'gcr') ? sums[0].gcr : null,
    pitchFt: sameAll(sums, 'pitchFt') ? sums[0].pitchFt : null,
    setbackFt: sameAll(sums, 'setbackFt') ? sums[0].setbackFt : null,
    firePathFt: 0,
    acKwh: acKwh,
    specificYield: kwSum > 0 ? round1(acKwh / kwSum) : 0,
    p50: prob.p50,
    p90: prob.p90,
    p95: prob.p95,
    p99: prob.p99,
    weather: sh.met.kind,
    /* the drawing's own figure, and how much of it this year covers */
    drawnKwDc: drawnKwDc,
    asDrawn: kwDc === drawnKwDc,
    arrays: parts.length,
    tables: tables
  };

  var temps = parts[0].kept.temps;
  var notes = [
    'Weather: ' + sh.met.kind + (sh.met.climate && sh.met.climate !== 'caller' ? (' (' + sh.met.climate + ')') : '') + '.',
    'The layout is the drawing\'s: its tables, its ground coverage and its setback, ' + drawnKwDc + ' kW-DC. The design did not lay the outline out again.',
    'Rows are drawn east to west, so ' + (many ? 'every array' : 'the array') + ' faces due ' + (sh.azimuth === 180 ? 'south' : 'north') + '.'
  ];
  var seenTilt = {}, seenTemp = {}, hot = {};
  for (k = 0; k < parts.length; k++) {
    p = parts[k];
    if (!seenTilt[p.key]) { seenTilt[p.key] = 1; notes.push(TILT_WORDS[p.key](p.rep.summary.tilt)); }
  }
  notes.push('Transposition is Perez 1990. Cover IAM is a single glass slab, n = 1.526, normalized at normal incidence.');
  for (k = 0; k < parts.length; k++) {
    var lab = parts[k].kept.sys.tempCoeff.label;
    if (!seenTemp[lab]) { seenTemp[lab] = 1; notes.push('Cell temperature is the Sandia model (' + lab + '). It is not the Fuentes model PVWatts V5 uses.'); }
    hot[parts[k].kept.tCellHot] = 1;
  }
  notes.push('Cold design temperature is the coldest hour of this weather year (' + temps.tMin + '°C), not an ASHRAE station.');
  notes.push('Hot cell temperature for the power-point check is ' + Object.keys(hot).join('°C and ') + '°C.');
  notes.push('P90 uses a normal distribution. Weather variability 4%, model 3%, soiling 1%, combined sigma ' + (Math.round(sigma * 1000) / 10) + '%. This is not a DNV comparison to PVsyst.');
  notes.push('Year-1 energy includes the default light-induced degradation. The long-term degradation rate is 0.4%/year and is not taken out of year 1 again.');
  notes.push(priceNote(pricing));
  if (!sh.asDrawn) notes.push('The drawing counts its kW-DC with the ' + G.MODULE.watts + ' W module it draws with. With ' + summary.moduleName + ' the same tables carry ' + kwDc + ' kW-DC, and the year is run on that.');
  for (k = 0; k < parts.length; k++) {
    p = parts[k];
    if (p.entered) notes.push(p.name + ' carries a kW-DC figure typed by hand (' + p.kw + ' kW-DC). The year is run on it and its modules are counted from it, in whole strings.');
    if (p.block) notes.push(p.name + ' is a solar block placed as equipment, with no rows drawn. Its ' + round1(p.kw) + ' kW-DC is run as a fixed ground array. Its modules are counted from the kW, in whole strings. Row and near shade are not read for it; the default shading loss stands in.');
    if (p.capped) notes.push(p.name + ' is larger than the drawing lays out in full. The year covers the tables the drawing counts.');
  }
  if (unstrung > 0) notes.push('The string plan leaves ' + unstrung + ' module' + (unstrung === 1 ? '' : 's') + ' unstrung. The year counts the array as drawn.');
  for (k = 0; k < left.length; k++) notes.push(left[k].name + ' (' + left[k].kwDc + ' kW-DC on the drawing) is not in this year. ' + left[k].reason);

  var report = {
    ok: true,
    version: VERSION,
    basis: 'drawing',
    summary: summary,
    arrays: parts.map(function (q) {
      var qs = q.rep.summary;
      return {
        id: q.id, name: q.name, mount: q.key, mountLabel: qs.mountLabel,
        kwDc: q.kw, drawnKwDc: round1(q.drawnKw), kwSource: q.block ? 'block' : (q.entered ? 'entered' : 'modules'),
        tables: q.tables, modules: qs.modules, kwAc: qs.kwAc, tilt: qs.tilt, azimuth: qs.azimuth, gcr: qs.gcr, pitchFt: qs.pitchFt,
        acKwh: qs.acKwh, specificYield: qs.specificYield,
        shadePct: q.rep.shading ? q.rep.shading.annualPct : null,
        oneLine: q.rep.wiring.oneLine
      };
    }),
    left: left,
    lossTree: many ? tree : first.lossTree,
    monthly: many ? monthly : first.monthly,
    shading: many ? {
      annualPct: shaded && shadeW > 0 ? round1(shadeSum / shadeW) : null,
      rows: rows,
      near: shaded ? first.shading.near : 'Shading was not run.',
      horizon: first.shading.horizon
    } : first.shading,
    bom: many ? bom : first.bom,
    wiring: first.wiring,
    pricing: pricing,
    layout: many ? {
      modules: placed, rowCount: rows.length, gcr: summary.gcr, pitchFt: summary.pitchFt, tilt: summary.tilt,
      azimuth: summary.azimuth, setbackFt: summary.setbackFt, firePathFt: 0, capped: parts.some(function (q) { return q.capped; })
    } : first.layout,
    assumptions: notes,
    optimized: null
  };
  if (many) report.wiring = big.rep.wiring;
  report.text = Report.text(report);
  return report;
}

module.exports = {
  VERSION: VERSION,
  DRAWN_MODULE: DRAWN_MODULE,
  MAX_ARRAYS: MAX_ARRAYS,
  design: design,
  catalog: CEC.publicCatalog,
  VERSION_SUN: null
};
