/* scripts/_lib/site-package-drawing.js — one site's 10% design set, laid out on the lot and drawn by Omega Maximus's own sheet modules.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Nothing of the design set is written here. The sheets, their title blocks,
   "Not on the project", the ratings and the photos are the editor's own
   modules (omega-editor-v2-tenpct.js, -sheets.js, -electrical.js, -sld.js,
   -aerial.js), run in a headless Chromium because a photo is laid on a canvas.
   This file puts the site on the drawing and hands it over:
     the lot lines and the buildings on them   the county's and FEMA's records,
                                               or the outlines on the site file
     the battery                               cabinets placed by
                                               scripts/_lib/cabinet-fit.js, or
                                               where the site file places them,
                                               measured on those outlines
     a site with no size                       the lot as it stands, tagged
                                               NO BATTERY SIZED: no battery is
                                               ever drawn at a default size
   The set is then read back: every piece of text is measured where it was
   drawn, each photo's credit is read off its own sheet, and two plans are cut
   from their sheets for the owner deck. A unit is pointed at only when it was
   found on the sheet where the drawing's feet put it.

   The only hosts reached are the two photo services the editor asks (PUBLIC).
   Nothing is posted anywhere and no key is read. */
'use strict';
var fs = require('fs'), path = require('path');
var FIT = require('./cabinet-fit');
var ROOT = path.join(__dirname, '..', '..');
var MODULES = ['geom', 'assign', 'doc', 'electrical', 'sld', 'sheets', 'aerial', 'buildings', 'tenpct'];
var PUBLIC = [
  /^https:\/\/basemap\.nationalmap\.gov\/arcgis\/rest\/services\/USGSImageryOnly\//,
  /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/export\?/
];
var PX_PER_IN = 100, SIZE = 'arch-d';

/* where a box of the drawing (feet, north up) lands on a sheet, in the sheet picture's pixels; A is the plan's own rectangle there, v its view */
function onSheet(b, v, A) {
  var fx = A.w / (v.box.maxX - v.box.minX), fy = A.h / (v.box.maxY - v.box.minY);
  return { x0: A.x + (b.minX - v.box.minX) * fx, y0: A.y + (v.box.maxY - b.maxY) * fy, x1: A.x + (b.maxX - v.box.minX) * fx, y1: A.y + (v.box.maxY - b.minY) * fy };
}
function union(list) { return list.reduce(function (u, r) { return u ? { x0: Math.min(u.x0, r.x0), y0: Math.min(u.y0, r.y0), x1: Math.max(u.x1, r.x1), y1: Math.max(u.y1, r.y1) } : { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 }; }, null); }
function within(r, c) { var f = function (v) { return Math.round(Math.max(0, Math.min(1, v)) * 1e5) / 1e5; }; return { x0: f((r.x0 - c.x) / c.width), y0: f((r.y0 - c.y) / c.height), x1: f((r.x1 - c.x) / c.width), y1: f((r.y1 - c.y) / c.height) }; }
/* the equipment and a margin round it, no thinner than a third of its width, kept on the plan */
function tight(e, A) {
  var w = e.x1 - e.x0, h = e.y1 - e.y0, cw = Math.min(A.w, w + 2 * Math.max(60, w * 0.06)), ch = Math.min(A.h, Math.max(h + 2 * Math.max(90, h * 0.5), cw / 3));
  var x = Math.max(A.x, Math.min(A.x + A.w - cw, (e.x0 + e.x1) / 2 - cw / 2)), y = Math.max(A.y, Math.min(A.y + A.h - ch, (e.y0 + e.y1) / 2 - ch / 2));
  return { x: Math.round(x), y: Math.round(y), width: Math.round(cw), height: Math.round(ch) };
}
/* Where the units are on one layout sheet's picture. Pure. info: what the page said of the drawing ({ equip, units, views });
   key: 'site' | 'bess'; A: the plan's rectangle on the sheet picture, in pixels.
   → { want: where each unit that stands square should be found on the sheet,
       place(found): the picture to cut and what may be pointed at on it. Nothing is pointed at unless every one of them was found. } */
function pictureOf(info, key, A) {
  var v = info.views && info.views[key], spots = v ? info.equip.map(function (e) { return onSheet(e, v, A); }) : [], want = spots.filter(function (r, j) { return info.equip[j].square; });
  return { want: want, place: function (found) {
    var clip = { x: Math.round(A.x), y: Math.round(A.y), width: Math.round(A.w), height: Math.round(A.h) };
    if (!want.length || found !== want.length) return { clip: clip, system: null, marks: [] };
    var all = union(spots);
    if (key === 'bess') clip = tight(all, A);
    return { clip: clip, system: within(all, clip), marks: info.units.map(function (u, k) { return within(union(spots.filter(function (r, j) { return info.equip[j].unit === k; })), clip); }) };
  } };
}
/* ── The lettering, measured as drawn ──────────────────────────────────
   A sheet is put on a page as the SVG the editor's own preview shows, and
   every piece of its text is measured where the browser drew it. Three
   things are looked for, on every sheet:
     over    two pieces of text that share paper
     struck  text that a line, a box's edge or a circle runs through. A line
             under a label's white backing is hidden and does not count; one
             drawn after the text always does. This is also what text that
             runs out of its table cell, out of the plan or over the sheet's
             border looks like: it crosses the rule it should have kept to.
     out     text that leaves the sheet. (The set prints one line in the
             margin outside its border on purpose, so the border is not the
             limit; text that runs ACROSS the border is struck by it.)
   A piece of text is taken as its INK: from the top of a capital to the
   baseline (and below it only when a letter hangs below it), the width the
   browser gives it. Two lines set close do not touch by this measure unless
   their letters would. */
function show(easel, svg, pw, ph) {
  return easel.setViewportSize({ width: pw, height: ph }).then(function () {
    return easel.setContent('<!doctype html><body style="margin:0;background:#fff;overflow:hidden">' + String(svg).replace(/ width="[^"]*" height="[^"]*"/, ' width="' + pw + '" height="' + ph + '" style="display:block"') + '</body>');
  }).then(function () {
    return easel.waitForFunction(function () { var im = document.querySelectorAll('image'), i; for (i = 0; i < im.length; i++) { if (im[i].getBBox().width <= 0) return false; } return !!document.querySelector('svg'); }, null, { timeout: 30000 });
  }).then(function () { return easel.waitForTimeout(250); });
}
function lettering(easel) {
  return easel.evaluate(function () {
    var svg = document.querySelector('svg'), k = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width, kids = svg.children, TOL = 0.6;
    var W = svg.getBoundingClientRect().width, H = svg.getBoundingClientRect().height, texts = [], strokes = [], covers = [], out = { n: 0, over: [], struck: [], out: [] }, i, j, el, tag;
    function num(a) { return parseFloat(el.getAttribute(a)) * k; }
    function short(s) { s = s.replace(/\s+/g, ' ').trim(); return s.length > 44 ? s.slice(0, 41) + '...' : s; }
    for (i = 0; i < kids.length; i++) {
      el = kids[i]; tag = el.tagName.toLowerCase();
      if (tag === 'text') {
        var str = el.textContent;
        if (!/\S/.test(str)) continue;
        var r = el.getBoundingClientRect(), em = num('font-size'), rise = 0.74 * em, drop = (/[gjpqy,;()\[\]{}_|$@Q\/]/.test(str) ? 0.22 : 0.02) * em;
        texts.push({ i: i, s: short(str), b: /rotate\(/.test(el.getAttribute('transform') || '') ? { x: num('x') - rise, y: r.top, w: rise + drop, h: r.height } : { x: r.left, y: num('y') - rise, w: r.width, h: rise + drop } });
      } else if (tag === 'line') {
        strokes.push({ i: i, x1: num('x1'), y1: num('y1'), x2: num('x2'), y2: num('y2') });
      } else if (tag === 'rect') {
        var x = el.x.baseVal.value * k, y = el.y.baseVal.value * k, w = el.width.baseVal.value * k, h = el.height.baseVal.value * k, fill = el.getAttribute('fill'), ink = el.getAttribute('stroke');
        if (fill && fill !== 'none') covers.push({ i: i, x: x, y: y, w: w, h: h });
        if (ink && ink !== 'none') strokes.push({ i: i, x1: x, y1: y, x2: x + w, y2: y }, { i: i, x1: x + w, y1: y, x2: x + w, y2: y + h }, { i: i, x1: x + w, y1: y + h, x2: x, y2: y + h }, { i: i, x1: x, y1: y + h, x2: x, y2: y });
      } else if (tag === 'circle') {
        strokes.push({ i: i, round: true, x: el.cx.baseVal.value * k, y: el.cy.baseVal.value * k, r: el.r.baseVal.value * k });
      } else if (tag === 'image') {
        covers.push({ i: i, x: el.x.baseVal.value * k, y: el.y.baseVal.value * k, w: el.width.baseVal.value * k, h: el.height.baseVal.value * k });
      }
    }
    /* how much of a line lies inside a box */
    function inside(s, b) {
      var t0 = 0, t1 = 1, dx = s.x2 - s.x1, dy = s.y2 - s.y1, p = [-dx, dx, -dy, dy], q = [s.x1 - b.x, b.x + b.w - s.x1, s.y1 - b.y, b.y + b.h - s.y1], n, v;
      for (n = 0; n < 4; n++) {
        if (Math.abs(p[n]) < 1e-9) { if (q[n] < 0) return 0; continue; }
        v = q[n] / p[n];
        if (p[n] < 0) { if (v > t1) return 0; if (v > t0) t0 = v; } else { if (v < t0) return 0; if (v < t1) t1 = v; }
      }
      return (t1 - t0) * Math.sqrt(dx * dx + dy * dy);
    }
    function through(s, b) {
      if (!s.round) return inside(s, b) > TOL;
      var nx = Math.max(b.x, Math.min(s.x, b.x + b.w)), ny = Math.max(b.y, Math.min(s.y, b.y + b.h)), near = Math.sqrt((nx - s.x) * (nx - s.x) + (ny - s.y) * (ny - s.y));
      var fx = Math.max(Math.abs(s.x - b.x), Math.abs(s.x - b.x - b.w)), fy = Math.max(Math.abs(s.y - b.y), Math.abs(s.y - b.y - b.h));
      return near < s.r - TOL && Math.sqrt(fx * fx + fy * fy) > s.r + TOL;
    }
    out.n = texts.length;
    for (i = 0; i < texts.length; i++) {
      var t = texts[i], b = { x: t.b.x + TOL, y: t.b.y + TOL, w: t.b.w - 2 * TOL, h: t.b.h - 2 * TOL }, c, hidden;
      if (b.w <= 0 || b.h <= 0) continue;
      if (t.b.x < -TOL || t.b.y < -TOL || t.b.x + t.b.w > W + TOL || t.b.y + t.b.h > H + TOL) out.out.push(t.s);
      for (j = i + 1; j < texts.length; j++) {
        var u = texts[j].b;
        if (Math.min(t.b.x + t.b.w, u.x + u.w) - Math.max(t.b.x, u.x) > TOL && Math.min(t.b.y + t.b.h, u.y + u.h) - Math.max(t.b.y, u.y) > TOL) out.over.push(t.s + ' / ' + texts[j].s);
      }
      for (j = 0; j < strokes.length; j++) {
        if (!through(strokes[j], b)) continue;
        hidden = false;
        for (c = 0; c < covers.length && !hidden && strokes[j].i < t.i; c++) {
          hidden = covers[c].i > strokes[j].i && covers[c].i < t.i && covers[c].x <= b.x && covers[c].y <= b.y && covers[c].x + covers[c].w >= b.x + b.w && covers[c].y + covers[c].h >= b.y + b.h;
        }
        if (!hidden) { out.struck.push(t.s); break; }
      }
    }
    return out;
  });
}

function fail(step, e) { return Object.assign(new Error('The drawing stopped at "' + step + '": ' + String(e && e.message || e).split('\n')[0]), { step: step, refused: !!(e && e.refused) }); }

/* ── the drawing: the editor's own document, from the plan and the ground. Pure. ── */
/* ground: { lots: [{ apn, ring }], buildings: [ring] } in [lon, lat]; plan: site-package.js plan()
   → { entities, origin, layout } ; a battery that does not fit is refused, with what does */
function compose(plan, ground) {
  var B = plan.battery, C = plan.cabinet, lots = ground.lots.map(function (l) { return l.ring; }), blds = ground.buildings || [], F = FIT.frame(lots), list = [], layout = null;
  var pts = function (ring) { var r = ring.map(function (p) { var q = F.ft(p); return { x: q[0], y: q[1] }; }), a = r[0], z = r[r.length - 1]; return Math.abs(a.x - z.x) + Math.abs(a.y - z.y) < 0.1 ? r.slice(0, -1) : r; };
  var site = { lots: lots, buildings: blds, avoid: ground.avoid || [], cabinet: C, at: plan.at };
  ground.lots.forEach(function (l) { list.push({ type: 'polygon', closed: true, layer: 'site', pts: pts(l.ring), parcel: { apn: l.apn } }); });
  blds.forEach(function (r, i) { list.push({ type: 'obstruction', closed: true, layer: 'site', pts: pts(r), label: i < (ground.holesFrom == null ? blds.length : ground.holesFrom) ? 'Building' : 'Not on the lot' }); });
  if (B) {
    if (plan.place && plan.place.length) {
      if (plan.place.length !== B.cabinets) throw Object.assign(new Error('the site file places ' + plan.place.length + ' cabinets and the size needs ' + B.cabinets), { refused: true });
      var m = FIT.measure(site, plan.place);
      if (m.off) throw Object.assign(new Error(m.off + ' of the cabinets on the site file stand off the lot, in a building, or on a road, water or a pipeline on the map'), { refused: true });
      layout = { cabinets: plan.place, pads: [], lotFt: m.lotFt, buildingFt: m.buildingFt, given: true };
    } else {
      /* the government's records leave out ponds and private drives: a layout by rule on them alone once stood in a pond */
      if (!plan.at && !(ground.hazards && ground.hazards.osm)) throw Object.assign(new Error('the map of roads, water and pipelines did not answer, so no spot was chosen by rule. Run it again in a few minutes, or look at the aerial and give the spot (at: [lon, lat]) on the site file'), { refused: true });
      layout = FIT.place(site, B.cabinets);
      if (!layout.cabinets) throw Object.assign(new Error('the ' + B.kw + ' kW on file needs ' + B.cabinets + ' cabinets and they do not fit on the lot: ' + fits(layout.tried) + '. Nothing was drawn. Check the outlines against the aerial before the size is changed'), { refused: true });
    }
    layout.pads.forEach(function (p) { list.push({ type: 'rect', layer: 'equipment', label: 'Concrete pad (proposed)', x: p.x, y: p.y, w: p.w, h: p.h, rot: p.rot }); });
    layout.cabinets.forEach(function (c) { list.push({ type: 'equip', key: 'bess', layer: 'equipment', label: C.label, kw: C.kw, kwh: C.kwh, w: C.w, h: C.h, x: c.x, y: c.y, rot: c.rot || 0 }); });
  }
  list.forEach(function (e, i) { e.id = 'e' + (i + 1); });
  return { entities: list, origin: F.origin, layout: layout };
}
/* the middle of the cabinets as drawn, [lon, lat]: what the study's photograph marks */
function middleOf(made) {
  var cs = made.layout.cabinets, mid = function (k) { return cs.reduce(function (t, c) { return t + c[k]; }, 0) / cs.length; };
  return FIT.frame([[[made.origin.lng, made.origin.lat]]]).ll([mid('x'), mid('y')]).map(function (v) { return Math.round(v * 1e6) / 1e6; });
}
function fits(tried) { return tried.map(function (t) { return t.fit + ' fit at ' + t.clearFt + ' ft from the lot line and the buildings'; }).join(', '); }

/* plan: scripts/_lib/site-package.js plan(); ground: see compose(); o: { date, log, photo(url) → Buffer | null, a stand-in for the two photo services }
   → { pdf, pptx, dxf, record, sheets: [{ number, title, w, h, png, photo, flat, credit, wantsPhoto, text: lettering() }], svgs, summary,
       pictures: { site, bess }, each { data, ext, w, h, sheet, photo, system: { x0, y0, x1, y1 } | null, marks: [one a kind of unit] } } */
async function draw(plan, ground, o) {
  o = o || {};
  var log = o.log || function () {}, errors = [], browser, step = 'the layout';
  try {
    var made = compose(plan, ground), L = made.layout, notes = plan.notes.concat(L ? ['CABINETS STAND AT LEAST ' + L.lotFt + ' FT FROM THE LOT LINE' + (L.buildingFt != null ? ' AND ' + L.buildingFt + ' FT FROM THE BUILDINGS ON RECORD' : '') + '.' +
      (Math.min(L.lotFt, L.buildingFt == null ? 1e9 : L.buildingFt) < FIT.CLEARANCES[0] - 0.05 ? ' THAT IS LESS THAN ' + FIT.CLEARANCES[0] + ' FT, AND THE FIRE MARSHAL MUST ACCEPT IT.' : '')] : []);
    var tenPct = { developer: plan.tenPct.developer, preparedBy: plan.tenPct.preparedBy, parcelOwner: plan.tenPct.parcelOwner, siteNotes: notes, sizeTag: plan.tag };
    if (plan.battery) { tenPct.heldKw = plan.battery.kw; tenPct.heldKwh = plan.battery.kwh; }
    step = 'starting Chromium';
    var chromium;
    try { chromium = require('playwright').chromium; } catch (e) { throw new Error('Playwright is not installed here, and the sheets are drawn in its Chromium.'); }
    browser = await chromium.launch({ headless: true });
    var context = await browser.newContext({ viewport: { width: 1200, height: 800 } }), page = await context.newPage();
    page.on('pageerror', function (e) { errors.push(String(e && e.message || e).slice(0, 200)); });
    await context.route(/^https?:/, function (route) {
      var url = route.request().url();
      if (!PUBLIC.some(function (re) { return re.test(url); })) return route.abort();
      if (!o.photo) return route.continue();
      var b = o.photo(url); return b ? route.fulfill({ body: b, contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' } }) : route.abort();
    });
    await page.goto('data:text/html,<html><body></body></html>');
    for (var k = 0; k < MODULES.length; k++) await page.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'omega-editor-v2-' + MODULES[k] + '.js'), 'utf8') });

    step = 'the sheets';
    log('drawing the set');
    var got = await page.evaluate(async function (a) {
      var D = OmegaEditorV2Doc, T = OmegaEditorV2TenPct, S = OmegaEditorV2Sheets, A = OmegaEditorV2Aerial, doc = D.create({ name: a.name, address: a.address, anchor: a.origin }), images = {}, missed = [];
      doc.entities = a.entities; doc.electrical = { utility: a.utility }; if (a.apn) doc.electrical.apn = a.apn; if (a.customer) doc.assignment = { customerName: a.customer };
      doc.drawing = { jobNo: a.jobNo, rev: '1', tenPct: a.tenPct };
      var views = T.boxes(doc, a.size);
      var ask = function (z) { return new Promise(function (res) { A.fetchBox(doc, views[z].box, function (e, img) { res(e ? null : img); }, views[z].px[0], views[z].px[1], !!views[z].detail); }); };
      var sharp = function (img) { return !!img && img.attribution !== A.ATTRIBUTION; };
      await Promise.all(Object.keys(views).filter(function (z) { return views[z]; }).map(async function (z) {
        /* the sharper photo is asked again before the coarse one is taken */
        var img = await ask(z), i;
        for (i = 0; i < 1 && !sharp(img); i++) { await new Promise(function (ok) { setTimeout(ok, 1200); }); var next = await ask(z); if (sharp(next) || !img) img = next || img; }
        if (img) images[z] = img; else missed.push(z);
      }));
      var built = T.build(doc, { size: a.size, date: a.date, images: images }), b64 = function (u) { var s = '', i; for (i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
      var f = built.facts, units = [], at = {}, equip = [], see = {};
      doc.entities.forEach(function (e) {
        if (e.type !== 'equip') return;
        var name = String(e.label || e.key), q = e.key + '|' + name, b = OmegaEditorV2Geom.boundsOf(e);
        if (at[q] == null) { at[q] = units.length; units.push({ key: e.key, label: name, count: 0, w: +e.w || null, h: +e.h || null, same: true }); }
        units[at[q]].count++;
        equip.push({ unit: at[q], minX: b.minX, minY: b.minY, maxX: b.maxX, maxY: b.maxY, square: Math.abs((+e.rot || 0) % 90) < 0.01 });
      });
      ['site', 'bess'].forEach(function (z) { var v = views[z]; see[z] = v ? { box: v.box, scale: v.scale } : null; });
      return { pdf: btoa(S.toPdf(built)), pptx: b64(S.toPptx(built)), dxf: S.toDxf(built), svgs: built.pages.map(function (p) { return S.toSvg(p); }), record: doc, missed: missed, equip: equip, views: see, units: units, not: T.NOT, lettering: built.lettering || null,
        pages: built.pages.map(function (p) { var img = null; (p.ops || []).forEach(function (op) { if (op.t === 'img' && !img) img = { x: op.x, y: op.y, w: op.w, h: op.h }; }); return { number: p.number, title: p.title, w: p.w, h: p.h, img: img }; }),
        facts: { kw: f.kw, kwh: f.kwh, hours: f.hours, bessCount: f.bessCount, equipCount: f.equipCount, footSqFt: f.footSqFt, lotAcres: f.lotAcres, utility: f.utility, apn: f.apn, customer: f.customer, developer: f.developer, parcelOwner: f.parcelOwner, name: f.name, address: f.address, title: f.title } };
    }, { name: plan.name, address: plan.address, origin: made.origin, entities: made.entities, utility: plan.electrical.utility, apn: plan.electrical.apn, customer: plan.customer, jobNo: plan.jobNo, tenPct: tenPct, size: SIZE, date: o.date || '' });
    var pdf = Buffer.from(got.pdf, 'base64'), pptx = Buffer.from(got.pptx, 'base64');
    if (pdf.subarray(0, 4).toString() !== '%PDF') throw new Error('what the sheets were written to is not a PDF');
    if (pptx.subarray(0, 4).toString('latin1') !== 'PK\u0003\u0004') throw new Error('what the sheets were written to is not a PowerPoint file');

    /* each sheet as a picture; a layout sheet also gives the plan the deck shows */
    step = 'the sheet pictures';
    var sheets = [], pictures = {}, easel = await context.newPage(), n;
    for (n = 0; n < got.pages.length; n++) {
      var pg = got.pages[n], pw = Math.round(pg.w * PX_PER_IN), ph = Math.round(pg.h * PX_PER_IN), svg = got.svgs[n], wants = /COVER|LAYOUT/.test(pg.title);
      await show(easel, svg, pw, ph);
      var sheet = { number: pg.number, title: pg.title, w: pw, h: ph, wantsPhoto: wants && (!/BESS LAYOUT/.test(pg.title) || !!plan.battery), photo: /<image[\s>]/.test(svg), flat: false };
      sheet.text = await lettering(easel);
      if (sheet.photo) sheet.flat = await easel.evaluate(async function () {
        try {
          var im = document.querySelector('svg image'), el = new Image(), c = document.createElement('canvas'), g = c.getContext('2d'), lo = 255, hi = 0, i, v;
          el.src = im.getAttribute('href'); await el.decode();
          c.width = 48; c.height = 48; g.drawImage(el, 0, 0, 48, 48);
          var d = g.getImageData(0, 0, 48, 48).data;
          for (i = 0; i < d.length; i += 4) { v = (d[i] + d[i + 1] + d[i + 2]) / 3; if (v < lo) lo = v; if (v > hi) hi = v; }
          return hi - lo < 10;
        } catch (e) { return false; }
      });
      sheet.credit = sheet.photo ? await easel.evaluate(function () {
        var t = document.querySelectorAll('svg text'), i, m;
        for (i = 0; i < t.length; i++) { m = /imagery:\s*(.+?)\s+(registered to the site point|north is up)/i.exec(t[i].textContent.replace(/\s+/g, ' ')); if (m) return m[1]; }
        return '';
      }) : '';
      sheet.png = await easel.screenshot({ type: 'png', clip: { x: 0, y: 0, width: pw, height: ph } });
      if (pg.img && /SITE LAYOUT|BESS LAYOUT/.test(pg.title)) {
        var key = /SITE LAYOUT/.test(pg.title) ? 'site' : 'bess', lay = pictureOf(got, key, { x: pg.img.x * PX_PER_IN, y: pg.img.y * PX_PER_IN, w: pg.img.w * PX_PER_IN, h: pg.img.h * PX_PER_IN });
        var found = lay.want.length ? await easel.evaluate(function (want) {
          var rects = Array.prototype.map.call(document.querySelectorAll('svg rect'), function (r) { var b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; });
          return want.filter(function (w) { return rects.some(function (r) { return Math.abs(r[0] - w.x0) < 2 && Math.abs(r[1] - w.y0) < 2 && Math.abs(r[2] - w.x1) < 2 && Math.abs(r[3] - w.y1) < 2; }); }).length;
        }, lay.want) : 0;
        var put = lay.place(found);
        pictures[key] = { data: await easel.screenshot({ type: 'jpeg', quality: 88, clip: put.clip }), ext: 'jpg', w: put.clip.width, h: put.clip.height, sheet: pg.number + ' ' + pg.title, photo: sheet.photo && !sheet.flat, credit: sheet.credit, system: put.system, marks: put.marks };
      }
      sheets.push(sheet);
    }
    var f = got.facts;
    var summary = {
      size: 'ARCH D', sheets: sheets.map(function (s) { return { number: s.number, title: s.title, wantsPhoto: s.wantsPhoto, photo: s.photo, flat: s.flat, credit: s.credit, text: s.text }; }),
      facts: f, units: got.units, lettering: got.lettering, lots: ground.lots.map(function (l) { return { apn: l.apn, source: l.source || '' }; }), lot: ground.lot || null, buildings: ground.said || { read: false, count: 0 }, hazards: ground.hazards || null, tag: plan.tag,
      placed: L ? { at: middleOf(made), cabinets: L.cabinets.length, lotFt: L.lotFt, buildingFt: L.buildingFt, given: !!L.given, turned: L.cabinets.some(function (c) { return Math.abs((c.rot || 0) % 90) > 0.01; }), tried: L.tried || [], clearFt: L.clearFt || null } : null,
      typed: { utility: !!plan.electrical.utility, apn: !!f.apn, parcelOwner: !!plan.tenPct.parcelOwner, developer: !!plan.tenPct.developer, address: !!plan.address, customer: !!plan.customer },
      photoOnSite: !!(pictures.site && pictures.site.photo), siteCredit: pictures.site && pictures.site.photo ? pictures.site.credit : '', siteSheet: pictures.site ? pictures.site.sheet : '', bessSheet: pictures.bess ? pictures.bess.sheet : '',
      marked: { site: !!(pictures.site && pictures.site.system), bess: !!(pictures.bess && pictures.bess.marks.length) }, errors: errors.slice()
    };
    return { pdf: pdf, pptx: pptx, dxf: Buffer.from(got.dxf, 'latin1'), record: got.record, sheets: sheets, svgs: got.svgs, pictures: pictures, summary: summary };
  } catch (e) { throw fail(step, e); }
  finally { if (browser) await browser.close().catch(function () {}); }
}

module.exports = { draw: draw, compose: compose, fits: fits, layout: pictureOf, show: show, lettering: lettering, PUBLIC: PUBLIC, PX_PER_IN: PX_PER_IN };
