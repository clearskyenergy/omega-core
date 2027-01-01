/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * omega-editor-v2-tenpct.js — the 10% design set.
 *
 * Tommy, 2026-12-29: "when i do the output and permit plot plan, there is
 * an option in the editor deluxe to do a 10% and it needs to generate
 * exactly what you just made for that specific location … it needs to be
 * 100% accurate."
 *
 * Seven sheets in the order an engineering firm issues a 10% package:
 * CO 0.0 cover, GN 0.1 general notes, EE 1.0 site layout, EE 1.1 BESS
 * layout, EE 1.2 single-line, EE 1.3 three-line, DS 1.0 specifications.
 *
 * The rule of this file: a value is READ from the drawing or the project
 * record, or it is printed as not on the project. Nothing is defaulted in
 * silence, nothing is looked up, and no utility, code edition, make, model
 * or weather figure is ever supplied by this file. The ratings are the
 * permit set's own model (OmegaEditorV2Electrical.analyze) and the
 * single-line is the permit set's own diagram, so the two sets cannot
 * disagree. Each photo is drawn on exactly the box it was fetched for;
 * a photo for any other box is left off and the sheet says so.
 *
 * Pages are the sheet engine's Paper, so its toSvg, toPdf and toDxf
 * print them unchanged.
 */
(function (root) {
  'use strict';

  var G = root.OmegaEditorV2Geom || require('./omega-editor-v2-geom.js');
  var D = root.OmegaEditorV2Doc || require('./omega-editor-v2-doc.js');
  var E = root.OmegaEditorV2Electrical || require('./omega-editor-v2-electrical.js');
  var SLD = root.OmegaEditorV2Sld || require('./omega-editor-v2-sld.js');
  var Sheets = root.OmegaEditorV2Sheets || require('./omega-editor-v2-sheets.js');
  var K = Sheets.kit;

  var NOT = 'Not on the project';
  var RED = [0.75, 0.05, 0.08], WHITE = [1, 1, 1], PURPLE = [0.35, 0.2, 0.55];
  var SITE_SCALES = [10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 800, 1000, 2000];
  /* never closer than 4 ft to the inch: past that the photo has nothing to show */
  var BESS_SCALES = [4, 5, 6, 8, 10, 15, 20, 30, 40, 50, 60, 80, 100, 200];
  /* the drawing areas, in ARCH D inches; other sizes scale from these */
  var PLAN = { x: 0.61, y: 0.505, w: 27.59, h: 23.02 };
  var VICINITY = { x: 2.66, y: 5.62, w: 16.0, h: 12.75 };
  var VICINITY_HALF_FT = 1500;

  /* What a person types for this set, kept on doc.drawing.tenPct. */
  var FIELDS = [
    ['developer', 'Developer'], ['preparedBy', 'Prepared by'], ['epc', 'EPC contractor'],
    ['approvedBy', 'Approved by'], ['parcelOwner', 'Parcel owner or host'],
    ['meterNos', 'Utility meter number(s), comma separated'],
    ['unitsPerMeter', 'Battery units on each meter, in the same order (e.g. 8, 7)'],
    ['ibcEdition', 'Adopted IBC edition'], ['ifcEdition', 'Adopted IFC edition'], ['nfpa855Edition', 'Adopted NFPA 855 edition'],
    ['ashraeStation', 'ASHRAE station'], ['ashraeMaxC', 'Extreme mean of max temp (deg C)', 'number'], ['ashraeMinC', 'Extreme mean of min temp (deg C)', 'number'],
    ['riskCategory', 'Risk category'], ['windMph', 'Wind speed, ASCE 7 (mph)', 'number'], ['snowPsf', 'Snow load, ASCE 7 (lb/sq ft)', 'number'],
    ['tripSource', 'Protection settings: where they come from'],
    ['tripSettings', 'Protection settings, a line each: function, pickup, clearing time', 'lines']
  ];
  var MAX_SYSTEMS = 4, MAX_TRIP = 14;

  function txt(v) { return v == null ? '' : String(v).replace(/^\s+|\s+$/g, ''); }
  function has(v) { return txt(v) !== ''; }
  function trim(n, d) { return String(Number(Number(n).toFixed(d))); }
  function upper(s) { return txt(s).toUpperCase(); }
  function uniq(list) {
    var out = [], seen = {}, i, v;
    for (i = 0; i < list.length; i++) { v = txt(list[i]); if (v && !seen[v]) { seen[v] = 1; out.push(v); } }
    return out;
  }
  function tp(doc) { return (doc && doc.drawing && doc.drawing.tenPct) || {}; }
  function sizeOf(id) { return Sheets.SIZES[id] || Sheets.SIZES['arch-d']; }

  /* ── What the set says about the project, each value with its source ── */

  function lotOf(doc) {
    var B = root.OmegaEditorV2Buildable;
    if (B && B.lotOf) return B.lotOf(doc);
    /* the same rule, for a caller that has not loaded the Site tab's module */
    var list = (doc && doc.entities) || [], best = null, bestA = -1, i, e, b, a;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if ((e.type !== 'polygon' && e.type !== 'rect') || e.layer !== 'site') continue;
      b = G.boundsOf(e); a = (b.maxX - b.minX) * (b.maxY - b.minY);
      if (a > bestA) { bestA = a; best = e; }
    }
    return best;
  }

  /* a list of notes, as typed: an array, or a note a line */
  function lines(v) {
    var list = Array.isArray(v) ? v : txt(v).split(/\n+/), out = [], i;
    for (i = 0; i < list.length; i++) if (txt(list[i])) out.push(upper(list[i]));
    return out;
  }
  /* The point of interconnection is where one is PLACED. The drawing's own
     anchor (the site point, or a lot corner) is not it and was once printed
     as if it were. */
  function poiAt(doc, anchor) {
    var list = (doc && doc.entities) || [], i, ll;
    if (!anchor) return null;
    for (i = 0; i < list.length; i++) if (list[i] && list[i].type === 'equip' && list[i].key === 'poi') {
      ll = G.ftToLatLng(+list[i].x || 0, +list[i].y || 0, anchor);
      return { lat: Number(ll.lat.toFixed(6)), lng: Number(ll.lng.toFixed(6)) };
    }
    return null;
  }

  function facts(doc, model) {
    var a = model.assumptions, t = tp(doc), el = (doc && doc.electrical) || {};
    var bess = [], pcs = [], i, e, kwh = 0, kw = 0, foot = 0, n = 0;
    for (i = 0; i < model.equipment.length; i++) {
      e = model.equipment[i];
      if (e.key === 'bess') { bess.push(e); kwh += e.kwh || 0; }
      if (e.key === 'pcs') pcs.push(e);
    }
    for (i = 0; i < model.sources.length; i++) if (model.sources[i].role === 'ess') kw += model.sources[i].kw || 0;
    var list = (doc && doc.entities) || [];
    for (i = 0; i < list.length; i++) if (list[i] && list[i].type === 'equip') { foot += Math.abs((+list[i].w || 0) * (+list[i].h || 0)); n++; }
    /* cabinets come whole, so a set of them can be able to do more than the size
       on file: their controls hold them to it. Typed by the caller, only ever
       lower than what is placed, and said in the site notes. */
    if (+t.heldKw > 0 && +t.heldKw <= kw && +t.heldKwh > 0 && +t.heldKwh <= kwh) { kw = +t.heldKw; kwh = +t.heldKwh; }
    var sameKwh = bess.length > 0, sameKw = bess.length > 0, samePcs = pcs.length > 0;
    for (i = 1; i < bess.length; i++) { if (bess[i].kwh !== bess[0].kwh) sameKwh = false; if (bess[i].kw !== bess[0].kw) sameKw = false; }
    for (i = 1; i < pcs.length; i++) if (pcs[i].kw !== pcs[0].kw) samePcs = false;
    var lot = lotOf(doc), ring = lot ? G.ringOf(lot) : null;
    var lotSqFt = ring && ring.length >= 3 ? Math.abs(G.area(ring)) : 0;
    /* a site on several county parcels is the sum of them, each once, and its
       parcel number is every one of theirs when none was typed */
    var parcels = {}, apns = [], total = 0;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (!e || !e.parcel || !txt(e.parcel.apn) || e.layer !== 'site' || parcels[txt(e.parcel.apn)]) continue;
      parcels[txt(e.parcel.apn)] = true; apns.push(txt(e.parcel.apn));
      total += Math.abs(G.area(G.ringOf(e) || []) || 0);
    }
    if (apns.length > 1) lotSqFt = Math.max(lotSqFt, total);
    var anchor = doc && doc.anchor && isFinite(+doc.anchor.lat) && isFinite(+doc.anchor.lng) ? { lat: +doc.anchor.lat, lng: +doc.anchor.lng } : null;
    var f = {
      bessCount: bess.length, pcsCount: pcs.length, equipCount: n,
      kw: kw, kwh: kwh,
      mw: kw > 0 ? trim(kw / 1000, 4) : '', mwh: kwh > 0 ? trim(kwh / 1000, 4) : '',
      hours: kw > 0 && kwh > 0 ? trim(kwh / kw, 2) : '',
      makes: uniq(bess.map(function (b) { return b.mfr; })),
      models: uniq(bess.map(function (b) { return b.model; })),
      unitKwh: sameKwh && bess[0].kwh > 0 ? bess[0].kwh : null,
      unitKw: sameKw && bess[0].kw > 0 ? bess[0].kw : null,
      pcsKw: samePcs && pcs[0].kw > 0 ? pcs[0].kw : null,
      utility: txt(a.utility), voltage: a.voltage, voltageAssumed: !!a.voltageAssumed,
      phases: a.phases, phasesAssumed: !!a.phasesAssumed,
      anchor: anchor, poiAt: poiAt(doc, anchor),
      siteNotes: lines(t.siteNotes), sizeTag: upper(t.sizeTag),
      lotAcres: lotSqFt > 0 ? trim(lotSqFt / 43560, 2) : '',
      footSqFt: foot > 0 ? trim(foot, 0) : '',
      nec: txt(el.necEdition || el.adoptedNec), ibc: txt(t.ibcEdition), ifc: txt(t.ifcEdition || el.ifcEdition), nfpa855: txt(t.nfpa855Edition),
      ahj: txt(a.ahj), apn: txt(a.apn) || apns.join(', '), jobNo: txt(a.jobNo), rev: txt(a.revNote) || '0',
      designedBy: txt(a.designedBy), checkedBy: txt(a.checkedBy), approvedBy: txt(t.approvedBy),
      developer: txt(t.developer), preparedBy: txt(t.preparedBy), epc: txt(t.epc),
      parcelOwner: txt(t.parcelOwner), meterNos: txt(t.meterNos),
      customer: K.customerName(doc),
      name: txt(doc && doc.name) || 'Untitled site', address: txt(doc && doc.address)
    };
    f.title = f.mw && f.mwh ? (f.mw + ' MW / ' + f.mwh + ' MWh BESS' + (f.sizeTag ? ' - ' + f.sizeTag : '')) : (f.sizeTag || upper(f.name));
    f.poi = 'POI AT ' + f.voltage + ' V' + (f.voltageAssumed ? ' (ASSUMED)' : '');
    return f;
  }

  function parseList(v) {
    var out = [], parts = txt(v).split(/[,;\n]+/), i;
    for (i = 0; i < parts.length; i++) if (txt(parts[i])) out.push(txt(parts[i]));
    return out;
  }
  function isBess(e) { return !!e && e.type === 'equip' && e.key === 'bess'; }

  /* One system a meter. A person types how many battery units are on each
     meter; the units are taken in the order they are tagged, and each
     system is rated by the permit set's own analysis of those units alone.
     Returns null when nothing is typed, { error } when what is typed does
     not match the drawing (one system is then drawn, and the sheet says so). */
  function systems(doc, f, catalog) {
    var t = tp(doc), counts = parseList(t.unitsPerMeter), meters = parseList(f.meterNos);
    if (!counts.length) return null;
    var nums = [], sum = 0, i, n;
    for (i = 0; i < counts.length; i++) {
      n = Number(counts[i]);
      if (!(n > 0) || n % 1) return { error: 'THE BATTERY UNITS ON EACH METER MUST BE WHOLE NUMBERS. ONE SYSTEM IS SHOWN.' };
      nums.push(n); sum += n;
    }
    if (sum !== f.bessCount) return { error: 'THE UNITS ENTERED FOR EACH METER ADD UP TO ' + sum + '. THE DRAWING HAS ' + f.bessCount + ' BATTERY UNITS. ONE SYSTEM IS SHOWN.' };
    if (nums.length > MAX_SYSTEMS) return { error: 'MORE THAN ' + MAX_SYSTEMS + ' METERS ARE ENTERED. ONE SYSTEM IS SHOWN.' };
    if (nums.length < 2) return null;
    var list = (doc && doc.entities) || [], out = [], from = 0, k, e, seen, sub, m, kw, kwh, j;
    for (i = 0; i < nums.length; i++) {
      sub = {}; seen = 0;
      for (k in doc) if (Object.prototype.hasOwnProperty.call(doc, k)) sub[k] = doc[k];
      sub.entities = [];
      for (j = 0; j < list.length; j++) {
        e = list[j];
        if (!isBess(e)) { sub.entities.push(e); continue; }
        if (seen >= from && seen < from + nums[i]) sub.entities.push(e);
        seen++;
      }
      m = E.analyze(sub, catalog || {});
      kw = 0; kwh = 0;
      for (j = 0; j < m.sources.length; j++) if (m.sources[j].role === 'ess') kw += m.sources[j].kw || 0;
      for (j = 0; j < m.equipment.length; j++) if (m.equipment[j].key === 'bess') kwh += m.equipment[j].kwh || 0;
      /* the analysis numbers a system's units from 1; the sheet keeps the
         tags the units carry on the plan */
      if (from) m.sld = JSON.parse(JSON.stringify(m.sld).replace(/\bBESS-(\d+)\b/g, (function (off) { return function (all, d) { return 'BESS-' + (Number(d) + off); }; })(from)));
      out.push({ letter: String.fromCharCode(65 + i), meter: meters[i] || '', count: nums[i], first: from + 1, last: from + nums[i], kw: kw, kwh: kwh, model: m });
      from += nums[i];
    }
    return { list: out };
  }

  /* Protection settings are typed, never supplied: a line each, as
     "function, pickup, clearing time". */
  function tripRows(doc) {
    var lines = txt(tp(doc).tripSettings).split(/\n+/), rows = [], i, parts;
    for (i = 0; i < lines.length; i++) {
      if (!txt(lines[i])) continue;
      parts = lines[i].split(/[,;\t]/);
      rows.push([txt(parts[0]), txt(parts[1]), txt(parts.slice(2).join(', '))]);
    }
    return rows;
  }
  function tripTable(doc) {
    var src = tripRows(doc), source = txt(tp(doc).tripSource), i;
    if (!src.length) return null;
    var rows = [headRow('PROTECTION SETTINGS, AS ENTERED', 3), ['FUNCTION', 'PICKUP', 'CLEARING TIME'].map(function (h) { return { t: h, head: true, align: 'center' }; })];
    for (i = 0; i < src.length && i < MAX_TRIP; i++) rows.push([upper(src[i][0]), { t: upper(src[i][1]) || NOT, align: 'center' }, { t: upper(src[i][2]) || NOT, align: 'center' }]);
    if (src.length > MAX_TRIP) rows.push([{ t: (src.length - MAX_TRIP) + ' MORE SETTINGS ARE ENTERED AND ARE NOT SHOWN.', span: 3 }]);
    rows.push([{ t: 'SOURCE: ' + (upper(source) || 'NOT ON THE PROJECT'), span: 3 }]);
    return rows;
  }

  function systemRows(f, model, full) {
    var x = model.transformer;
    var rows = [
      ['POI POWER REQUIREMENT', f.mw || 'No battery kW on the drawing', 'MW'],
      ['POI ENERGY REQUIREMENT', f.mwh || 'No battery kWh on the drawing', 'MWh'],
      ['DISCHARGING DURATION', f.hours || 'Not calculated', 'Hr'],
      ['UTILITY', upper(f.utility) || NOT],
      ['POI VOLTAGE', trim(f.voltage / 1000, 3) + (f.voltageAssumed ? ' (ASSUMED)' : ''), 'kV'],
      ['POI CO-ORDINATE', f.poiAt ? ('LAT: ' + f.poiAt.lat + ' / LONG: ' + f.poiAt.lng) : NOT],
      ['BESS MAKE', f.makes.length ? upper(f.makes.join(', ')) : 'Not on the drawing'],
      ['BESS MODEL', f.models.length ? upper(f.models.join(', ')) : 'Not on the drawing'],
      ['BESS UNIT QTY (BOL)', String(f.bessCount), '#'],
      ['BATTERY RATING', f.unitKwh != null ? (f.unitKwh + ' kWh PER UNIT') : (f.bessCount ? 'Varies. See DS 1.0' : 'No battery on the drawing')],
      ['PCS RATING', f.pcsCount
        ? (f.pcsKw != null ? (f.pcsKw + ' kW PER PCS, ' + f.pcsCount + ' PLACED') : 'Varies. See DS 1.0')
        : (f.unitKw != null ? (f.unitKw + ' kW PER UNIT, ON THE BATTERY') : (f.bessCount ? 'Varies. See DS 1.0' : 'Not on the drawing'))],
      ['TRANSFORMER', x ? (x.count + ' PLACED. DUTY ' + x.requiredKva + ' kVA' + (x.nameplateKva ? ', STANDARD SIZE ' + x.nameplateKva + ' kVA' : '')) : 'None placed'],
      ['UTILITY METER NO.', f.meterNos || NOT]
    ];
    if (full) {
      rows.push(['PROPERTY AREA', f.lotAcres || 'No lot line on the drawing', 'ACRES']);
      rows.push(['EQUIPMENT FOOTPRINT', f.footSqFt || 'No equipment placed', 'SQ FT']);
    }
    return rows;
  }

  /* ── Views: the box of ground each plan shows, and its scale ───────── */

  function scales(size) { return { sx: size.w / 36, sy: size.h / 24, k: Math.min(size.w / 36, size.h / 24) }; }

  function equipBounds(doc) {
    var list = (doc && doc.entities) || [], i, e, b, pad, c;
    var out = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    function grow(bb) {
      if (!bb || !isFinite(bb.minX)) return;
      if (bb.minX < out.minX) out.minX = bb.minX;
      if (bb.minY < out.minY) out.minY = bb.minY;
      if (bb.maxX > out.maxX) out.maxX = bb.maxX;
      if (bb.maxY > out.maxY) out.maxY = bb.maxY;
    }
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (!e) continue;
      if (e.type === 'equip') {
        grow(G.boundsOf(e));
        pad = D.padRect ? D.padRect(e) : null;
        if (pad) { c = G.bbox(G.rectCorners(pad)); grow(c); }
      } else if (e.type === 'fence' && e.guard) grow(G.boundsOf(e));
    }
    return out;
  }

  function viewOf(bounds, area, list, margin) {
    if (!bounds || !isFinite(bounds.minX)) return null;
    var spanX = Math.max(1, bounds.maxX - bounds.minX + margin * 2), spanY = Math.max(1, bounds.maxY - bounds.minY + margin * 2);
    var need = Math.max(spanX / area.w, spanY / area.h), i, scale = list[list.length - 1];
    for (i = 0; i < list.length; i++) if (list[i] >= need - 1e-9) { scale = list[i]; break; }
    var cx = (bounds.minX + bounds.maxX) / 2, cy = (bounds.minY + bounds.maxY) / 2;
    var hw = area.w * scale / 2, hh = area.h * scale / 2;
    return { scale: scale, box: { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh } };
  }

  /* The equipment in groups: units with less than GAP_FT between them are one
     group. A site with a battery at each of two to four buildings is drawn as
     one enlarged plan a group, not one plan too small to read. */
  var GAP_FT = 40;
  function groupsOf(doc, gap, only) {
    var list = ((doc && doc.entities) || []).filter(function (e) { return e && e.type === 'equip' && (!only || e.key === only); });
    var bb = list.map(function (e) { return G.bbox(G.rectCorners((D.padRect && D.padRect(e)) || e)); }), mark = [], out = [], i, j, k, stack, g;
    function near(a, b) { return a.minX - gap <= b.maxX && b.minX - gap <= a.maxX && a.minY - gap <= b.maxY && b.minY - gap <= a.maxY; }
    for (i = 0; i < list.length; i++) {
      if (mark[i]) continue;
      stack = [i]; mark[i] = true; g = { ids: {}, units: [], box: { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity } };
      while (stack.length) {
        k = stack.pop(); g.ids[list[k].id] = true; g.units.push(list[k]);
        g.box.minX = Math.min(g.box.minX, bb[k].minX); g.box.minY = Math.min(g.box.minY, bb[k].minY);
        g.box.maxX = Math.max(g.box.maxX, bb[k].maxX); g.box.maxY = Math.max(g.box.maxY, bb[k].maxY);
        for (j = 0; j < list.length; j++) if (!mark[j] && near(bb[k], bb[j])) { mark[j] = true; stack.push(j); }
      }
      out.push(g);
    }
    return out;
  }
  function detailViews(doc, s) {
    var groups = groupsOf(doc, GAP_FT), n = groups.length, i;
    if (n < 2 || n > 4) return null;
    for (i = 0; i < n; i++) if (!groups[i].units.some(function (e) { return e.key === 'bess'; })) return null;
    var rows = n > 2 ? 2 : 1, w = PLAN.w / 2, h = PLAN.h / rows, scale = 0, out;
    out = groups.map(function (g, k) {
      var a = { x: PLAN.x + (k % 2) * w, y: PLAN.y + Math.floor(k / 2) * h, w: w, h: h };
      var v = viewOf(g.box, { w: a.w * s.sx, h: a.h * s.sy }, BESS_SCALES, 8);
      scale = Math.max(scale, v.scale);
      return { area: a, group: g };
    });
    return out.map(function (d) {
      var hw = d.area.w * s.sx * scale / 2, hh = d.area.h * s.sy * scale / 2, b = d.group.box, cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
      return { area: d.area, scale: scale, detail: true, px: [1600, Math.round(1600 * hh / hw)], box: { minX: cx - hw, minY: cy - hh, maxX: cx + hw, maxY: cy + hh } };
    });
  }

  function boxes(doc, sizeId) {
    var size = sizeOf(sizeId), s = scales(size);
    var plan = { x: PLAN.x * s.sx, y: PLAN.y * s.sy, w: PLAN.w * s.sx, h: PLAN.h * s.sy };
    var all = K.boundsOfDoc(doc), eq = equipBounds(doc);
    var site = viewOf(all, plan, SITE_SCALES, 20);
    var bess = viewOf(eq, plan, BESS_SCALES, 8);
    var vw = VICINITY.w * s.sx, vh = VICINITY.h * s.sy;
    var cx = isFinite(all.minX) ? (all.minX + all.maxX) / 2 : 0, cy = isFinite(all.minX) ? (all.minY + all.maxY) / 2 : 0;
    var half = VICINITY_HALF_FT;
    if (isFinite(all.minX)) half = Math.max(half, (all.maxX - all.minX) * 1.5, (all.maxY - all.minY) * 1.5 * vw / vh);
    var vicinity = { scale: half * 2 / vw, box: { minX: cx - half, minY: cy - half * vh / vw, maxX: cx + half, maxY: cy + half * vh / vw } };
    var details = detailViews(doc, s), out = {
      vicinity: { box: vicinity.box, scale: vicinity.scale, px: [1600, Math.round(1600 * vh / vw)], detail: true },
      site: site ? { box: site.box, scale: site.scale, px: [2400, Math.round(2400 * plan.h / plan.w)], detail: true } : null,
      bess: bess && !details ? { box: bess.box, scale: bess.scale, px: [2400, Math.round(2400 * plan.h / plan.w)], detail: true } : null
    };
    if (details) details.forEach(function (d, i) { out['bess' + (i + 1)] = d; });
    return out;
  }

  function sameBox(a, b) {
    return !!(a && b && Math.abs(a.minX - b.minX) < 0.01 && Math.abs(a.minY - b.minY) < 0.01 && Math.abs(a.maxX - b.maxX) < 0.01 && Math.abs(a.maxY - b.maxY) < 0.01);
  }
  /* A photo is used only on the box it was fetched for. */
  function photoFor(images, key, view) {
    var img = images && images[key];
    return img && img.jpeg && view && sameBox(img.feet, view.box) ? img : null;
  }

  /* ── A pen that draws in ARCH D inches on any sheet size ────────────── */

  function Pen(paper, s) { this.p = paper; this.s = s; }
  Pen.prototype.line = function (x1, y1, x2, y2, sw, rgb, dash) { var s = this.s; this.p.line(x1 * s.sx, y1 * s.sy, x2 * s.sx, y2 * s.sy, sw, rgb, dash); };
  Pen.prototype.rect = function (x, y, w, h, sw, rgb, fill) { var s = this.s; this.p.rect(x * s.sx, y * s.sy, w * s.sx, h * s.sy, sw, rgb, fill); };
  Pen.prototype.fill = function (x, y, w, h, fill) { var s = this.s; this.p.ops.push({ t: 'r', x: x * s.sx, y: y * s.sy, w: w * s.sx, h: h * s.sy, sw: 0, rgb: null, fill: fill }); };
  Pen.prototype.circle = function (x, y, r, sw, rgb) { var s = this.s; this.p.circle(x * s.sx, y * s.sy, r * s.k, sw, rgb); };
  Pen.prototype.text = function (x, y, pt, str, anchor, rgb, rot) { var s = this.s; this.p.text(x * s.sx, y * s.sy, pt * s.k, str, anchor, rgb, rot); };
  Pen.prototype.real = function (a) { var s = this.s; return { x: a.x * s.sx, y: a.y * s.sy, w: a.w * s.sx, h: a.h * s.sy }; };

  /* The sheet engine measures text at 0.52 em a character. This set letters
     in capitals, which run wider, so it measures at 0.62 em and wraps to a
     narrower column by the same ratio. */
  var WIDE = 0.62, NARROW = 0.52 / 0.62;
  function widthOf(str, pt) { return String(str).length * pt * WIDE / 72; }
  function wrapWide(str, widthIn, pt) { return K.wrap(str, widthIn * NARROW, pt); }
  function fitPt(str, widthIn, pt, minPt) {
    while (pt > minPt && widthOf(str, pt) > widthIn) pt -= 0.25;
    return pt;
  }

  /* One table cell: fitted on one line, else wrapped inside the cell. */
  function cell(pen, x, y, w, h, c, pt) {
    c = typeof c === 'string' ? { t: c } : (c || { t: '' });
    var s = pen.s, str = txt(c.t), rgb = c.rgb || (c.head ? K.NAVY : K.INK);
    if (c.fill) pen.fill(x, y, w, h, c.fill);
    pen.rect(x, y, w, h, 0.5, K.INK);
    if (!str) return;
    var size = c.pt || pt, inner = (w - 0.1) * s.sx / s.k;
    var one = fitPt(str, inner, size, Math.max(5, size * 0.7));
    var lines = widthOf(str, one) <= inner ? [str] : wrapWide(str, inner, one);
    var lh = one / 72 * 1.18, maxLines = Math.max(1, Math.floor((h * s.sy / s.k) / lh));
    if (lines.length > maxLines) {
      one = fitPt(str, inner * maxLines * 0.92, one, 4);
      lines = wrapWide(str, inner, one).slice(0, maxLines);
      lh = one / 72 * 1.18;
    }
    var total = lines.length * lh, i;
    var y0 = y + (h - total * s.k / s.sy) / 2 + one / 72 * 0.86 * s.k / s.sy;
    var ax = c.align === 'center' ? x + w / 2 : x + 0.05;
    for (i = 0; i < lines.length; i++) pen.text(ax, y0 + i * lh * s.k / s.sy, one, lines[i], c.align === 'center' ? 'middle' : 'start', rgb);
  }

  function table(pen, x, y, colW, rows, rowH, pt) {
    var r, ci, xx, k, w, c, span;
    for (r = 0; r < rows.length; r++) {
      xx = x; ci = 0;
      for (k = 0; k < rows[r].length; k++) {
        c = rows[r][k]; span = (c && c.span) || 1; w = 0;
        while (span-- > 0 && ci < colW.length) w += colW[ci++];
        cell(pen, xx, y + r * rowH, w, rowH, c, pt);
        xx += w;
      }
    }
    return y + rows.length * rowH;
  }
  function headRow(t, span) { return [{ t: t, span: span, head: true, align: 'center', pt: 11, fill: [0.90, 0.93, 0.96] }]; }

  function sysTable(pen, x, y, w, f, model, full) {
    var rows = [headRow('BESS SYSTEM DESCRIPTION', 3)], src = systemRows(f, model, full), i;
    for (i = 0; i < src.length; i++) {
      if (src[i].length === 3) rows.push([src[i][0], src[i][1], { t: src[i][2], align: 'center' }]);
      else rows.push([src[i][0], { t: src[i][1], span: 2 }]);
    }
    return table(pen, x, y, [w * 0.43, w * 0.43, w * 0.14], rows, 0.34, 7.5);
  }

  function para(pen, x, y, w, str, pt, rgb, maxH) {
    var s = pen.s;
    var out = K.drawParagraph(pen.p, x * s.sx, y * s.sy, w * s.sx * NARROW, str, pt * s.k, rgb || K.INK, maxH == null ? null : maxH * s.sy);
    return out.y / s.sy;
  }

  function north(pen, cx, cy, r) {
    pen.circle(cx, cy, r, 1.6, K.INK);
    pen.line(cx, cy + r * 0.7, cx, cy - r * 1.7, 1.4, K.INK);
    pen.line(cx, cy - r * 1.7, cx - r * 0.3, cy - r * 0.9, 1.2, K.INK);
    pen.line(cx, cy - r * 1.7, cx + r * 0.3, cy - r * 0.9, 1.2, K.INK);
    pen.text(cx + r * 0.42, cy + r * 0.3, r * 44, 'N', 'start', K.INK);
  }

  function notice(f, model) {
    var open = (model.blocks || []).length;
    return 'PRELIMINARY 10% DESIGN FOR PLANNING AND BUDGETING. NOT REVIEWED OR SEALED BY A LICENSED PROFESSIONAL ENGINEER. NOT FOR PERMIT, INTERCONNECTION APPLICATION OR CONSTRUCTION. EVERY VALUE IS READ FROM THE DRAWING OR THE PROJECT RECORD. A VALUE THAT IS NOT THERE IS PRINTED AS NOT ON THE PROJECT.' +
      (open ? ' ' + open + ' DESIGN CHECK' + (open === 1 ? ' IS' : 'S ARE') + ' NOT MET. SEE THE CHECKS IN OUTPUTS.' : '');
  }

  /* ── Border and title block ─────────────────────────────────────────── */

  function frame(pen, f, sheet, date) {
    var X = 33.34, W = 2.05, B = 23.525, T = 0.505;
    pen.rect(0.61, T, 34.78, 23.02, 1.3, K.INK);
    pen.line(X, T, X, B, 1, K.INK);
    function hl(y) { pen.line(X, y, X + W, y, 0.6, K.INK); }
    function lab(t, y) { pen.text(X + 0.07, y + 0.17, 6.5, t, 'start', K.NAVY); }
    function mid(t, y, pt, rgb) {
      var size = fitPt(t, (W - 0.14) * pen.s.sx / pen.s.k, pt, 5);
      pen.text(X + W / 2, y, size, t, 'middle', rgb || K.INK);
    }
    function block(label, value, y0, y1) {
      lab(label, y0);
      var lines = value ? wrapWide(upper(value), (W - 0.2) * pen.s.sx / pen.s.k, 9).slice(0, 4) : [NOT], i;
      for (i = 0; i < lines.length; i++) mid(lines[i], (y0 + y1) / 2 + 0.1 + (i - (lines.length - 1) / 2) * 0.19, 9, value ? K.INK : K.MUTED);
    }
    block('DEVELOPER', f.developer, T, 2.30); hl(2.30);
    block('PREPARED BY', f.preparedBy, 2.30, 4.09); hl(4.09);
    block('EPC CONTRACTOR', f.epc, 4.09, 5.28); hl(5.28);
    lab('SEAL', 5.28); mid('NOT SEALED', 6.35, 8, K.MUTED); mid('PRELIMINARY', 6.55, 8, K.MUTED); hl(7.58);
    /* project information, lettered up the sheet */
    pen.text(X + 0.22, 10.7, 6.5, 'PROJECT INFORMATION', 'start', K.NAVY, true);
    var info = [f.title,
      'BESS MAKE: ' + (f.makes.length ? upper(f.makes.join(', ')) : 'NOT ON THE DRAWING'),
      'BESS MODEL: ' + (f.models.length ? upper(f.models.join(', ')) : 'NOT ON THE DRAWING') + ' (#' + f.bessCount + ')',
      f.unitKwh != null ? ((f.unitKw != null ? f.unitKw + ' kW / ' : '') + f.unitKwh + ' kWh PER UNIT') : ''], i;
    for (i = 0; i < info.length; i++) if (info[i]) pen.text(X + 0.62 + i * 0.2, 10.7, fitPt(info[i], 3.05 * pen.s.sy / pen.s.k, 7, 4.5), info[i], 'start', K.INK, true);
    hl(10.79);
    var ry = [10.79, 11.56, 12.55, 13.47, 14.16, 16.15, 16.53];
    var rl = ['DATE', 'APPROVED BY', 'REVIEW BY', 'DRAWN BY', 'DESCRIPTION', 'REV'];
    var rv = [date, upper(f.approvedBy) || '-', upper(f.checkedBy) || '-', upper(f.designedBy) || '-', '10% DESIGN', upper(f.rev)];
    pen.line(X + 0.4, 10.79, X + 0.4, 16.53, 0.6, K.INK);
    for (i = 0; i < 6; i++) {
      if (i) hl(ry[i]);
      var cy = (ry[i] + ry[i + 1]) / 2, room = (ry[i + 1] - ry[i] - 0.06) * pen.s.sy / pen.s.k;
      pen.text(X + 0.25, cy, fitPt(rl[i], room, 6, 3.5), rl[i], 'middle', K.NAVY, true);
      pen.text(X + 0.58, cy, fitPt(rv[i], room, 6, 3.5), rv[i], 'middle', K.INK, true);
    }
    for (i = 1; i < 6; i++) pen.line(X + 0.4 + 0.275 * i, 10.79, X + 0.4 + 0.275 * i, 16.53, 0.4, K.HAIR);
    hl(16.53);
    pen.text(X + 0.22, 19.62, 6.5, 'PROJECT TITLE', 'start', K.NAVY, true);
    var title = [f.title, upper(f.address) || 'ADDRESS NOT ON THE PROJECT', '10% DESIGN', f.poi];
    for (i = 0; i < title.length; i++) pen.text(X + 0.7 + i * 0.24, 19.62, fitPt(title[i], 3.0 * pen.s.sy / pen.s.k, 7.5, 4), title[i], 'start', K.INK, true);
    hl(19.70); lab('SCALE', 19.70); mid(sheet.scale || 'NTS', 20.25, 8.5); hl(20.59);
    lab('PROJECT NO', 20.59); mid(upper(f.jobNo) || NOT, 21.2, 8.5, f.jobNo ? K.INK : K.MUTED); hl(21.58);
    lab('DRAWING TITLE', 21.58);
    var dt = sheet.title.split('\n');
    for (i = 0; i < dt.length; i++) mid(dt[i], 22.12 + (i - (dt.length - 1) / 2) * 0.2 + 0.05, 9.5);
    hl(22.53); pen.line(X + 1.29, 22.53, X + 1.29, B, 0.6, K.INK);
    pen.text(X + 0.07, 22.69, 6.5, 'DRAWING NO', 'start', K.NAVY); pen.text(X + 1.35, 22.69, 6.5, 'REV. NO', 'start', K.NAVY);
    pen.text(X + 0.645, 23.25, 13, sheet.number, 'middle', K.INK); pen.text(X + 1.67, 23.25, 13, upper(f.rev), 'middle', K.INK);
    pen.fill(29.62, 23.265, 3.72, 0.26, WHITE); pen.rect(29.62, 23.265, 3.72, 0.26, 0.8, K.INK);
    pen.text(31.48, 23.445, 8, 'PRELIMINARY - NOT FOR CONSTRUCTION', 'middle', K.INK);
    pen.text(0.47, 23.4, 4.5, 'GENERATED FROM THE DRAWING AND THE PROJECT RECORD. NOT A SEALED DRAWING. NOT FOR PERMIT OR CONSTRUCTION.', 'start', K.MUTED, true);
  }

  function sheetOf(size, s, f, date, number, title, scale, draw) {
    var paper = new K.Paper(size), pen = new Pen(paper, s);
    paper.number = number;
    paper.title = title.replace(/\n/g, ' ');
    draw(pen, paper);
    frame(pen, f, { number: number, title: title, scale: scale }, date);
    return paper;
  }

  /* ── A plan: the photo on its own box, the linework clipped to it ──── */

  function clipLine(x1, y1, x2, y2, a) {
    var t0 = 0, t1 = 1, dx = x2 - x1, dy = y2 - y1, p = [-dx, dx, -dy, dy], q = [x1 - a.x, a.x + a.w - x1, y1 - a.y, a.y + a.h - y1], i, r;
    for (i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-12) { if (q[i] < 0) return null; continue; }
      r = q[i] / p[i];
      if (p[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
      else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
  }

  /* square to the sheet: its box is its outline, so it can be filled, lettered inside and dimensioned */
  function squareOn(e) { var r = Math.abs((+(e && e.rot) || 0) % 90); return r < 0.01 || r > 89.99; }

  function creditOf(img) { return img.credit || ((img.attribution || 'U.S. Geological Survey, The National Map') + '. Public domain.'); }
  function label(paper, s, x, y, pt, str, anchor, rgb) {
    var size = pt * s.k, w = widthOf(str, size) + 0.08, h = size / 72 * 1.35;
    var x0 = anchor === 'middle' ? x - w / 2 : (anchor === 'end' ? x - w + 0.04 : x - 0.04);
    paper.ops.push({ t: 'r', x: x0, y: y - h * 0.78, w: w, h: h, sw: 0, rgb: null, fill: WHITE });
    paper.text(x, y, size, str, anchor || 'start', rgb || K.INK);
  }

  function plan(pen, paper, doc, model, view, img, opts) {
    var s = pen.s, area = view.area || PLAN, A = pen.real(area), box = view.box, scale = view.scale, i, e, c, b;
    function X(px) { return A.x + (px - box.minX) / scale; }
    function Y(py) { return A.y + (box.maxY - py) / scale; }
    function inside(x, y) { return x >= A.x && x <= A.x + A.w && y >= A.y && y <= A.y + A.h; }
    if (img) paper.image(A.x, A.y, A.w, A.h, img);
    var clip = {
      line: function (x1, y1, x2, y2, sw, rgb, dash) {
        var seg = clipLine(x1, y1, x2, y2, A);
        if (!seg) return;
        /* on a photo a line is drawn heavier, over a white edge, so it reads on any ground */
        if (img && !dash) paper.line(seg[0], seg[1], seg[2], seg[3], Math.max((sw || 0.6) * 2, 1.6) + 1.8, WHITE);
        paper.line(seg[0], seg[1], seg[2], seg[3], img ? Math.max((sw || 0.6) * 2, 1.6) : Math.max(sw || 0.6, 0.9), rgb, dash);
      },
      rect: function (x, y, w, h, sw, rgb, fill) { if (inside(x, y) && inside(x + w, y + h)) paper.rect(x, y, w, h, sw, rgb, fill); },
      circle: function (x, y, r, sw, rgb) { if (inside(x - r, y - r) && inside(x + r, y + r)) paper.circle(x, y, r, sw, rgb); },
      text: function (x, y, size, str, anchor, rgb) { if (inside(x, y)) paper.text(x, y, size, str, anchor, rgb); }
    };
    var list = doc.entities || [], seen = {}, tags = {}, inGroup = {}, groups = groupsOf(doc, 6, 'bess');
    /* a unit standing square to the sheet is filled white, so it reads on a photo */
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (!e || e.type !== 'equip') continue;
      b = G.bbox(G.rectCorners(e));
      if (squareOn(e) && inside(X(b.minX), Y(b.maxY)) && inside(X(b.maxX), Y(b.minY))) {
        paper.ops.push({ t: 'r', x: X(b.minX), y: Y(b.maxY), w: (b.maxX - b.minX) / scale, h: (b.maxY - b.minY) / scale, sw: 0, rgb: null, fill: WHITE });
      }
    }
    K.strokeDoc(clip, doc, X, Y, true);
    /* the lot line last and in red, so the parcel is the first thing read */
    lotsOf(doc).forEach(function (ring) {
      for (var k = 0; k < ring.length; k++) { var p = ring[k], q = ring[(k + 1) % ring.length]; clip.line(X(p.x), Y(p.y), X(q.x), Y(q.y), 1.1, RED); }
    });
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (!e || e.type !== 'equip') continue;
      if (!seen[e.key]) seen[e.key] = 0;
      tags[e.id] = K.tagFor(model, e, seen[e.key]);
      seen[e.key]++;
    }
    /* A group of battery units is lettered once when its units are too small
       on the sheet to letter one by one. */
    groups.forEach(function (g) {
      var fits = !!opts.dims || g.units.length === 1;
      g.units.sort(function (p, q) { return list.indexOf(p) - list.indexOf(q); });
      if (opts.dims && g.units.length > 1) fits = g.units.every(function (u) { return (G.bbox(G.rectCorners(u)).maxX - G.bbox(G.rectCorners(u)).minX) / scale > 0.5 * s.k; });
      if (!fits) g.units.forEach(function (u) { inGroup[u.id] = true; });
      g.one = !fits;
    });
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (!e || e.type !== 'equip' || e.key === 'bollard' || inGroup[e.id]) continue;
      var tag = tags[e.id];
      c = G.bbox(G.rectCorners(e));
      var lx = X(c.cx), ly = Y(c.maxY) - 0.05 * s.k;
      if (!inside(lx, ly)) continue;
      if (!opts.dims) { label(paper, s, lx, ly, 7.5, tag, 'middle', K.NAVY); continue; }
      /* a unit turned to follow its lot is lettered on its middle, on white, by tag alone */
      if (!squareOn(e)) { label(paper, s, lx, Y((c.minY + c.maxY) / 2) + 0.03 * s.k, fitPt(tag, 0.8 * (+e.w || 4) / scale / s.k, 7.5, 3), tag, 'middle', K.NAVY); continue; }
      /* the enlarged plan letters each unit inside its own outline when it fits */
      var bw = (c.maxX - c.minX) / scale - 0.06, bh = (c.maxY - c.minY) / scale, dimsText = trim(e.w || 0, 2) + ' x ' + trim(e.h || 0, 2) + ' ft';
      var tagPt = fitPt(tag, bw / s.k, 11, 3.5), dimPt = fitPt(dimsText, bw / s.k, 8.5, 3.5);
      if (widthOf(tag, tagPt) * s.k <= bw && widthOf(dimsText, dimPt) * s.k <= bw && bh > (tagPt + dimPt) / 72 * 1.5 * s.k) {
        var midY = Y((c.minY + c.maxY) / 2);
        paper.text(lx, midY - 0.02 * s.k, tagPt * s.k, tag, 'middle', K.NAVY);
        paper.text(lx, midY + dimPt / 72 * 1.25 * s.k, dimPt * s.k, dimsText, 'middle', K.INK);
      } else label(paper, s, lx, ly, 7.5, tag + '  ' + dimsText, 'middle', K.NAVY);
    }
    groups.forEach(function (g) {
      var g1 = g.box, first = tags[g.units[0].id], last = tags[g.units[g.units.length - 1].id], gx = X((g1.minX + g1.maxX) / 2), gy = Y(g1.maxY) - 0.06 * s.k;
      if (g.one && inside(gx, gy)) label(paper, s, gx, gy, 7.5, first + ' TO ' + String(last).replace(/^BESS-/, ''), 'middle', K.NAVY);
      /* the enlarged plan dimensions each group of battery units, as drawn */
      if (!opts.dims || g.units.length < 2) return;
      /* turned units have no overall width and depth square to the sheet: none is stated */
      if (!g.units.every(squareOn)) return;
      var ub = g.units.map(function (u) { return G.bbox(G.rectCorners(u)); });
      var minX = Math.min.apply(null, ub.map(function (u) { return u.minX; })), maxX = Math.max.apply(null, ub.map(function (u) { return u.maxX; }));
      var minY = Math.min.apply(null, ub.map(function (u) { return u.minY; })), maxY = Math.max.apply(null, ub.map(function (u) { return u.maxY; }));
      var dx1 = X(minX), dx2 = X(maxX), dy1 = Y(maxY), dy2 = Y(minY), off = 0.62 * s.k, tk = 0.08 * s.k;
      if (inside(dx1, dy1 - off - tk) && inside(dx2, dy1 - off - tk)) {
        clip.line(dx1, dy1 - off, dx2, dy1 - off, 0.6, RED); clip.line(dx1, dy1 - off - tk, dx1, dy1 - 0.05 * s.k, 0.6, RED); clip.line(dx2, dy1 - off - tk, dx2, dy1 - 0.05 * s.k, 0.6, RED);
        label(paper, s, (dx1 + dx2) / 2, dy1 - off - 0.07 * s.k, 8, 'BATTERY UNITS OVERALL ' + trim(maxX - minX, 2) + ' ft', 'middle', RED);
      }
      if (inside(dx2 + off + tk, dy1) && inside(dx2 + off + tk, dy2)) {
        clip.line(dx2 + off, dy1, dx2 + off, dy2, 0.6, RED); clip.line(dx2 + 0.05 * s.k, dy1, dx2 + off + tk, dy1, 0.6, RED); clip.line(dx2 + 0.05 * s.k, dy2, dx2 + off + tk, dy2, 0.6, RED);
        label(paper, s, dx2 + off + 0.1 * s.k, (dy1 + dy2) / 2 + 0.04 * s.k, 8, trim(maxY - minY, 2) + ' ft', 'start', RED);
      }
    });
    for (i = 0; i < model.conduits.length; i++) {
      var run = model.conduits[i];
      if (!run.pts || run.pts.length < 2) continue;
      var m = run.pts[Math.floor(run.pts.length / 2)];
      if (inside(X(m.x), Y(m.y))) label(paper, s, X(m.x) + 0.06, Y(m.y) - 0.08 * s.k, 7.5, run.tag + '  ' + run.lengthFt + ' ft', 'start', PURPLE);
    }
    paper.rect(A.x, A.y, A.w, A.h, 0.6, K.INK);
    pen.fill(area.x, area.y, 2.2, 1.95, WHITE); pen.rect(area.x, area.y, 2.2, 1.95, 0.8, K.INK);
    north(pen, area.x + 1.0, area.y + 1.25, 0.42);
    var cap = img
      ? ('Imagery: ' + creditOf(img) + ' Registered to the site point. Not a survey.')
      : (opts.aerialOff ? 'Aerial photo is turned off.' : 'No aerial photo is attached to this sheet. The plan is the linework on the drawing.');
    label(paper, s, A.x + 0.12, A.y + A.h - 0.12, 6.5, cap + ' North is up. Dimensions are feet.', 'start', K.INK);
  }

  function scaleBar(pen, x, y, scale) {
    pen.line(x, y, x + 2, y, 1.6, K.INK);
    var i;
    for (i = 0; i <= 2; i++) { pen.line(x + i, y - 0.07, x + i, y + 0.05, 0.9, K.INK); pen.text(x + i, y - 0.13, 8, trim(scale * i * pen.s.sx, 1) + "'", 'middle', K.INK); }
  }
  function scaleWord(scale) { return '1" = ' + scale + "'"; }

  function lotsOf(doc) {
    return ((doc && doc.entities) || []).filter(function (e) { return e && e.layer === 'site' && (e.type === 'polygon' || e.type === 'rect'); }).map(function (e) { return G.ringOf(e); }).filter(function (r) { return r && r.length > 2; });
  }

  function legend(pen, x, y, w, items) {
    var rows = [headRow('LEGEND', 2), [{ t: 'EQUIPMENT', align: 'center', head: true }, { t: 'DESCRIPTION', align: 'center', head: true }]], i;
    for (i = 0; i < items.length; i++) rows.push(['', { t: items[i][0], align: 'center' }]);
    var end = table(pen, x, y, [w * 0.42, w * 0.58], rows, 0.32, 7.5);
    for (i = 0; i < items.length; i++) items[i][1](x + w * 0.21, y + 0.64 + i * 0.32 + 0.16);
    return end;
  }
  function legendItems(pen, doc, model, withPhoto) {
    var items = [], list = doc.entities || [], lot = lotOf(doc), any = function (fn) { var i; for (i = 0; i < list.length; i++) if (list[i] && fn(list[i])) return true; return false; };
    if (any(function (e) { return e.type === 'equip'; })) items.push(['EQUIPMENT, TO ITS PLAN SIZE', function (cx, cy) { if (withPhoto) pen.fill(cx - 0.3, cy - 0.09, 0.6, 0.18, WHITE); pen.rect(cx - 0.3, cy - 0.09, 0.6, 0.18, 0.9, K.INK); }]);
    if (model.conduits.length) items.push(['CONDUIT RUN, TAG AND LENGTH', function (cx, cy) { pen.line(cx - 0.6, cy, cx + 0.6, cy, 1.1, PURPLE); }]);
    if (lot) items.push(['LOT LINE ON THE DRAWING', function (cx, cy) { pen.line(cx - 0.6, cy, cx + 0.6, cy, 1.8, RED); }]);
    /* a shape the drafter named (a concrete pad, a wall) is named here too */
    var named = {};
    list.forEach(function (e) {
      var t = e && e.type === 'rect' && e.layer !== 'site' && has(e.label) ? upper(e.label) : '';
      if (!t || named[t] || items.length > 7) return;
      named[t] = true;
      items.push([t, function (cx, cy) { pen.rect(cx - 0.3, cy - 0.09, 0.6, 0.18, 0.9, K.INK); }]);
    });
    if (model.setbacks.length) items.push(['SETBACK', function (cx, cy) { pen.line(cx - 0.6, cy, cx + 0.6, cy, 0.9, K.INK, true); }]);
    if (model.fences) items.push(['FENCE', function (cx, cy) { pen.line(cx - 0.6, cy, cx + 0.6, cy, 0.9, K.INK); pen.circle(cx, cy, 0.04, 0.8, K.INK); }]);
    if (any(function (e) { return e.type === 'obstruction'; })) items.push(['BUILDING OR OBSTRUCTION', function (cx, cy) { pen.rect(cx - 0.3, cy - 0.09, 0.6, 0.18, 0.9, K.INK); pen.line(cx - 0.3, cy + 0.09, cx + 0.3, cy - 0.09, 0.5, K.INK); }]);
    if (model.arrays.length) items.push(['PHOTOVOLTAIC ARRAY', function (cx, cy) { pen.rect(cx - 0.3, cy - 0.09, 0.6, 0.18, 0.9, [0.11, 0.31, 0.6]); }]);
    if (!items.length) items.push(['NOTHING IS DRAWN', function () {}]);
    return items;
  }

  function notes(pen, x, y, w, list, maxY) {
    pen.text(x + 0.05, y + 0.2, 8.5, 'GENERAL NOTES:', 'start', K.NAVY);
    y += 0.3;
    var i;
    for (i = 0; i < list.length && y < maxY - 0.2; i++) y = para(pen, x + 0.08, y, w - 0.16, (i + 1) + '.  ' + list[i], 7, K.INK, maxY - y) + 0.04;
    return y;
  }

  function planNotes(f) {
    return f.siteNotes.concat([
      'EQUIPMENT IS SHOWN WHERE IT IS PLACED ON THE DRAWING AND TO ITS PLAN SIZE. LOCATIONS ARE PRELIMINARY AND ARE CONFIRMED WITH THE HOST AND THE AUTHORITY HAVING JURISDICTION.',
      'INSTALL EQUIPMENT TO THE ADOPTED ELECTRICAL CODE, THE REQUIREMENTS OF ' + (upper(f.utility) || 'THE SERVING UTILITY') + ' AND THE MANUFACTURER\'S INSTRUCTIONS.',
      'UTILITY EQUIPMENT IS SHOWN FOR INFORMATION ONLY AND MAY BE CHANGED BY THE UTILITY.',
      'THE POINT OF INTERCONNECTION AND OWNERSHIP LIMITS ARE SUBJECT TO UTILITY REVIEW AND APPROVAL.',
      'PROPERTY LINES, SETBACKS AND EASEMENTS ARE SHOWN ONLY WHERE THEY ARE ON THE DRAWING. THE AERIAL PHOTO IS NOT A SURVEY. FIELD VERIFY BEFORE DESIGN PROCEEDS.'
    ]);
  }

  function sideColumn(pen, doc, model, f, opts) {
    var x = 28.2, w = 5.14, y;
    pen.fill(x, 0.505, w, 23.02, WHITE);
    pen.line(x, 0.505, x, 23.525, 0.8, K.INK);
    y = sysTable(pen, x, 0.505, w, f, model, false);
    if (opts.parcel) {
      y = table(pen, x, y, [w * 0.43, w * 0.43, w * 0.14], [
        headRow('PARCEL DETAILS', 3),
        ['PARCEL OWNER OR HOST', { t: upper(f.parcelOwner) || NOT, span: 2 }],
        ['PARCEL NUMBER', { t: upper(f.apn) || NOT, span: 2 }],
        ['TOTAL PARCEL AREA', f.lotAcres || 'No lot line on the drawing', { t: 'ACRES', align: 'center' }],
        ['EQUIPMENT FOOTPRINT', f.footSqFt || 'No equipment placed', { t: 'SQ FT', align: 'center' }],
        ['MIN. BATTERY SEPARATION', model.spacing && model.spacing.minUnitFt != null ? String(model.spacing.minUnitFt) : 'Not measured', { t: 'FT', align: 'center' }]
      ], 0.34, 7.5);
    }
    if (opts.legend) y = legend(pen, x, y, w, opts.legend);
    if (opts.rows) y = opts.rows(x, y, w);
    y = notes(pen, x, y + 0.1, w, opts.notes || [], 21.4);
    para(pen, x + 0.08, 21.5, w - 0.16, notice(f, model), 6, RED, 1.0);
    if (opts.scale) scaleBar(pen, x + 1.5, 23.0, opts.scale);
  }

  /* ── The sheets ─────────────────────────────────────────────────────── */

  function cover(pen, paper, doc, model, f, view, img, date, opts) {
    var s = pen.s, lines = [f.title, upper(f.address) || 'ADDRESS NOT ON THE PROJECT', '10% DESIGN', f.poi], i;
    if (f.title !== upper(f.name) && has(doc && doc.name) && upper(f.name) !== 'UNTITLED SITE') lines.splice(1, 0, upper(f.name));
    for (i = 0; i < lines.length; i++) pen.text(17.1, 1.25 + i * 0.82, fitPt(lines[i], 30 * s.sx / s.k, 44, 14), lines[i], 'middle', K.INK);
    pen.text(VICINITY.x, VICINITY.y - 0.2, 14, 'VICINITY MAP', 'start', K.INK);
    var A = pen.real(VICINITY);
    if (img) paper.image(A.x, A.y, A.w, A.h, img);
    pen.rect(VICINITY.x, VICINITY.y, VICINITY.w, VICINITY.h, 0.7, K.INK);
    var all = K.boundsOfDoc(doc);
    if (isFinite(all.minX)) {
      var mx = A.x + (all.minX - view.box.minX) / view.scale, my = A.y + (view.box.maxY - all.maxY) / view.scale;
      var mw = Math.max(0.12, (all.maxX - all.minX) / view.scale), mh = Math.max(0.12, (all.maxY - all.minY) / view.scale);
      paper.rect(mx, my, mw, mh, 1.6, [1, 0, 0]);
      label(paper, s, mx + mw + 0.12, my + 0.12, 8, 'PROJECT SITE', 'start', K.INK);
    }
    if (!img) pen.text(VICINITY.x + 0.2, VICINITY.y + 0.4, 9, opts.aerialOff ? 'Aerial photo is turned off.' : (f.anchor ? 'No aerial photo is attached to this sheet.' : 'No site point is on the project, so no vicinity photo is drawn.'), 'start', K.MUTED);
    pen.text(VICINITY.x, VICINITY.y + VICINITY.h + 0.18, 6.5, (img ? 'IMAGERY: ' + upper(creditOf(img)) + ' ' : '') + 'NORTH IS UP. THE RED BOX IS THE EXTENT OF THE DRAWING.', 'start', K.MUTED);
    pen.text(VICINITY.x, 19.05, 12, 'SITE ADDRESS', 'start', K.NAVY);
    para(pen, VICINITY.x, 19.2, 5.4, (upper(f.address) || 'ADDRESS ' + upper(NOT)) + (f.apn ? '. PARCEL NUMBER ' + upper(f.apn) : ''), 9, K.INK, 1.2);
    pen.text(8.57, 19.05, 12, 'PROJECT LOCATION', 'start', K.NAVY);
    pen.text(8.57, 19.4, 9, f.anchor ? ('LAT   : ' + f.anchor.lat) : ('LAT / LONG ' + upper(NOT)), 'start', K.INK);
    if (f.anchor) pen.text(8.57, 19.62, 9, 'LONG : ' + f.anchor.lng, 'start', K.INK);
    var x = 19.24, w = 6.0, y = sysTable(pen, x, VICINITY.y, w, f, model, true);
    function val(v) { return { t: has(v) ? upper(v) : NOT, align: 'center', rgb: has(v) ? K.INK : K.MUTED }; }
    y = table(pen, x, y, [w * 0.62, w * 0.38], [headRow('CODES', 2),
      ['INTERNATIONAL BUILDING CODE', val(f.ibc)], ['INTERNATIONAL FIRE CODE', val(f.ifc)],
      ['NATIONAL ELECTRICAL CODE', val(f.nec)], ['NFPA 855', val(f.nfpa855)],
      ['AUTHORITY HAVING JURISDICTION', val(f.ahj)]], 0.34, 7.5);
    var t = tp(doc);
    y = table(pen, x, y, [w * 0.55, w * 0.3, w * 0.15], [headRow('ASHRAE TEMPERATURE DATA', 3),
      ['LOCATION', { t: has(t.ashraeStation) ? upper(t.ashraeStation) : NOT, span: 2, align: 'center', rgb: has(t.ashraeStation) ? K.INK : K.MUTED }],
      ['EXTREME MEAN OF MAX TEMP', val(t.ashraeMaxC), { t: 'deg C', align: 'center' }],
      ['EXTREME MEAN OF MIN TEMP', val(t.ashraeMinC), { t: 'deg C', align: 'center' }]], 0.34, 7.5);
    table(pen, x, y, [w * 0.55, w * 0.3, w * 0.15], [headRow('SITE SPECIFICATION', 3),
      ['RISK CATEGORY', val(t.riskCategory), ''],
      ['WIND SPEED (ASCE 7)', val(t.windMph), { t: 'MPH', align: 'center' }],
      ['SNOW LOAD (ASCE 7)', val(t.snowPsf), { t: 'LB/SQFT', align: 'center' }]], 0.34, 7.5);
    var idx = [['CO 0.0', 'COVER SHEET'], ['GN 0.1', 'GENERAL NOTES'], ['EE 1.0', 'SITE LAYOUT'], ['EE 1.1', 'BESS LAYOUT'], ['EE 1.2', 'AC SINGLE LINE DIAGRAM'], ['EE 1.3', 'AC THREE LINE DIAGRAM'], ['DS 1.0', 'TECHNICAL SPECIFICATION SHEET']];
    var rows = [headRow('INDEX', 4), ['DOC', 'TITLE', 'REV', 'DATE'].map(function (h) { return { t: h, align: 'center', head: true }; })];
    for (i = 0; i < idx.length; i++) rows.push([{ t: idx[i][0], align: 'center' }, { t: idx[i][1], align: 'center' }, { t: upper(f.rev), align: 'center' }, { t: date, align: 'center' }]);
    var iy = table(pen, 25.8, VICINITY.y, [0.86, 3.3, 0.7, 1.14], rows, 0.34, 7.5);
    para(pen, 25.8, iy + 0.25, 6.0, notice(f, model), 7, RED, 2.2);
    para(pen, 25.8, iy + 2.0, 6.0, 'CUSTOMER: ' + (upper(f.customer) || 'NOT NAMED') + '.', 7.5, K.INK, 0.5);
    north(pen, 31.9, 22.6, 0.4);
  }

  function generalNotes(pen, doc, model, f) {
    var nec = f.nec ? ('THE ' + upper(f.nec) + ' EDITION OF THE NATIONAL ELECTRICAL CODE') : 'THE EDITION OF THE NATIONAL ELECTRICAL CODE ADOPTED BY THE AUTHORITY HAVING JURISDICTION';
    var util = upper(f.utility) || 'THE SERVING UTILITY';
    var basis = [
      'THIS SET IS GENERATED FROM THE DRAWING AND THE PROJECT RECORD. NOTHING ON IT IS LOOKED UP OR ESTIMATED BY THE SHEET.',
      f.bessCount ? (f.bessCount + ' BATTERY UNIT' + (f.bessCount === 1 ? ' IS' : 'S ARE') + ' PLACED ON THE DRAWING' + (f.mw ? ', TOTALLING ' + f.mw + ' MW' : '') + (f.mwh ? ' AND ' + f.mwh + ' MWh' : '') + '.' + (f.kw < f.bessCount * (f.unitKw || 0) ? ' THEIR CONTROLS HOLD THEM TO THAT SIZE.' : '')) : 'NO BATTERY IS PLACED ON THE DRAWING.',
      'SERVICE VOLTAGE IS ' + f.voltage + ' V' + (f.voltageAssumed ? ', ASSUMED BECAUSE NONE IS ENTERED. FIELD VERIFY.' : ', AS ENTERED ON THE PROJECT.') + ' THE SERVICE IS ' + (f.phases === 1 ? 'SINGLE-PHASE' : 'THREE-PHASE') + (f.phasesAssumed ? ', ASSUMED.' : ', AS ENTERED.'),
      model.assumptions.pfAssumed ? 'POWER FACTOR ' + model.assumptions.pf + ' IS ASSUMED BECAUSE NONE IS ENTERED.' : 'POWER FACTOR ' + model.assumptions.pf + ' IS AS ENTERED.',
      'RATINGS, OVERCURRENT DEVICES AND CONDUCTORS ON EE 1.2 ARE THE SAME CALCULATION AS THE PERMIT SET. THEY ARE THE DESIGN BASIS, NOT A SEALED DESIGN.',
      'EXISTING SERVICE EQUIPMENT, METER LOCATIONS AND AVAILABLE FAULT CURRENT ARE NOT SURVEYED AND SHALL BE FIELD VERIFIED BEFORE 30% DESIGN.',
      'A VALUE PRINTED AS NOT ON THE PROJECT WAS NOT ENTERED. ENTER IT IN OUTPUTS AND ISSUE THE SET AGAIN.'
    ].concat(f.siteNotes);
    var cols = [
      [['GENERAL NOTES:', [
        'THE CONTRACTOR SHALL FURNISH, INSTALL, CONSTRUCT AND TEST ALL MATERIALS, TOOLS, EQUIPMENT, LABOR AND SUPERVISION NECESSARY TO PERFORM THE WORK INDICATED ON THE CONTRACT DRAWINGS.',
        'THE CONTRACTOR IS RESPONSIBLE FOR RECEIVING, UNLOADING, STORAGE AND SECURITY OF ALL MATERIALS AND EQUIPMENT.',
        'MATERIAL STORED AT THE SITE SHALL BE STACKED SAFELY TO PREVENT DAMAGE AND DETERIORATION UNTIL USE.',
        'CONTRACTOR SHALL CONFINE OPERATIONS TO THE AREAS WITHIN THE CONTRACT LIMITS. PORTIONS OF THE SITE OUTSIDE THE LIMITS SHALL NOT BE DISTURBED.',
        'THE CONTRACTOR SHALL COORDINATE WITH THE OWNER AND THE SITE HOST TO AVOID INTERFERENCE WITH OPERATIONS.',
        'ALL EQUIPMENT AND MATERIALS SHALL BE INSTALLED IN ACCORDANCE WITH THE MANUFACTURER\'S RECOMMENDATION, UNLESS STATED OTHERWISE.',
        'THE CONTRACTOR SHALL MAINTAIN AND SUBMIT AS-BUILT DRAWINGS, TEST REPORTS AND COMMISSIONING RECORDS.',
        'PROPOSED UTILITY FACILITIES, OWNERSHIP LIMITS AND THE POINT OF INTERCONNECTION ARE SUBJECT TO REVIEW AND APPROVAL BY ' + util + '.',
        'METERING, TELEMETRY AND PROTECTION REQUIREMENTS ARE PENDING DIRECTION FROM ' + util + '.'
      ]], ['ELECTRICAL NOTES:', [
        'ALL WORK SHALL BE PERFORMED IN ACCORDANCE WITH ' + nec + ', ALL STATE AND LOCAL CODES AND ORDINANCES, AND THE REQUIREMENTS OF ' + util + '.',
        'THE CONTRACTOR SHALL CONFIRM WITH THE UTILITY ALL REQUIREMENTS SUCH AS LUG SIZES, CONDUIT ENTRY AND SCHEDULED OUTAGES BEFORE WORK BEGINS.',
        'THE ELECTRICAL DRAWINGS SHALL BE USED WITH THE SPECIFICATIONS AND THE CIVIL AND STRUCTURAL DRAWINGS.',
        'MATERIALS, PRODUCTS AND EQUIPMENT SHALL BE NEW AND LISTED.',
        'THE CONTRACTOR SHALL SUBMIT SHOP DRAWINGS OR CATALOG INFORMATION FOR APPROVAL BEFORE INSTALLATION.',
        'ALL EQUIPMENT SHALL BE LABELLED AND TAGGED.',
        'THE DRAWINGS INDICATE THE GENERAL ARRANGEMENT OF CIRCUITS AND EQUIPMENT. FIELD VERIFY ALL DIMENSIONS BEFORE INSTALLATION.'
      ]]],
      [['UNDERGROUND AND CONDUIT NOTES:', [
        'ALL TRENCHES AND EXCAVATIONS SHALL COMPLY WITH OSHA REQUIREMENTS AND OTHER APPLICABLE SAFETY ORDINANCES.',
        'CONTRACTOR SHALL PROVIDE EXCAVATION, BACKFILL, COMPACTION AND SURFACE REPAIR FOR ALL INSTALLED CONDUIT AND CABLE.',
        'DETECTABLE WARNING TAPE SHALL BE PLACED ABOVE BURIED ELECTRIC LINES.',
        'CALL 811 BEFORE ANY EXCAVATION. EXISTING AND NEW UTILITY LINES SHALL NOT BE DAMAGED BY TRENCHING OR EXCAVATION.',
        'CROSSINGS OF EXISTING UTILITIES SHALL FOLLOW THE AGREEMENTS OF THE OWNER AND THE UTILITY OR EASEMENT HOLDERS.'
      ]], ['GROUNDING AND BONDING NOTES:', [
        'GROUNDING SHALL COMPLY WITH NEC ARTICLES 250 AND 706.',
        'ALL ELECTRICAL EQUIPMENT, AND FENCES WITHIN 10 FEET OF ELECTRICAL EQUIPMENT, SHALL BE GROUNDED TO THE GROUNDING SYSTEM.',
        'ALL BRANCH AND FEEDER CIRCUITS SHALL CONTAIN A GROUNDING CONDUCTOR SIZED AND BONDED IN ACCORDANCE WITH NEC ARTICLE 250.',
        'METALLIC CONDUIT CONTAINING A GROUNDING ELECTRODE CONDUCTOR SHALL BE BONDED AT BOTH ENDS.'
      ]], ['SAFETY AND EQUIPMENT NOTES:', [
        'DO NOT TOUCH TERMINALS. TERMINALS ON BOTH LINE AND LOAD SIDES MAY BE ENERGIZED IN THE OPEN POSITION.',
        'PROVIDE SAFETY BARRIERS TO PREVENT UNAUTHORIZED ENTRY INTO CONSTRUCTION AREAS.',
        'ELECTRICAL COMPONENTS INSTALLED OUTDOORS SHALL BE RATED NEMA 3R OR GREATER.',
        'CONTRACTOR SHALL ENSURE CODE AND MAINTENANCE CLEARANCES ARE MET FOR NEW EQUIPMENT AND KEPT FOR EXISTING EQUIPMENT.'
      ]]],
      [['WIRE AND CABLE NOTES:', [
        'LISTED LUGS SHALL BE USED FOR ALL TERMINATIONS, AND AL/CU LISTED LUGS FOR ALUMINUM CABLE.',
        'CONDUCTOR LENGTHS ARE ESTIMATES FROM THE DRAWING. THEY ARE NOT FOR PURCHASING. THE CONTRACTOR PERFORMS ITS OWN TAKEOFF.',
        'CONDUCTOR AND CONDUIT SIZES ARE THE DESIGN BASIS AND ARE CONFIRMED BY THE ENGINEER OF RECORD.'
      ]], ['BASIS OF THIS 10% DESIGN:', basis]]
    ];
    var x = [0.95, 9.6, 17.3], w = [8.1, 7.2, 7.4], c, b, i, y;
    for (c = 0; c < cols.length; c++) {
      y = 0.75;
      for (b = 0; b < cols[c].length; b++) {
        pen.text(x[c], y + 0.14, 8.5, cols[c][b][0], 'start', K.NAVY);
        y += 0.32;
        for (i = 0; i < cols[c][b][1].length && y < 22.6; i++) y = para(pen, x[c], y, w[c], (i + 1) + '.   ' + cols[c][b][1][i], 7.5, K.INK, 22.9 - y) + 0.07;
        y += 0.22;
      }
    }
    var ab = ['A - AMPS', 'AC - ALTERNATING CURRENT', 'AHJ - AUTHORITY HAVING JURISDICTION', 'AWG - AMERICAN WIRE GAUGE', 'BESS - BATTERY ENERGY STORAGE SYSTEM', 'BOL - BEGINNING OF LIFE', 'CT - CURRENT TRANSFORMER', 'EGC - EQUIPMENT GROUNDING CONDUCTOR', 'EMS - ENERGY MANAGEMENT SYSTEM', 'EV - ELECTRIC VEHICLE CHARGER', 'FT - FEET', 'GEC - GROUNDING ELECTRODE CONDUCTOR', 'KCMIL - THOUSAND CIRCULAR MILS', 'KV - KILOVOLT', 'KVA - KILOVOLT-AMPERE', 'KW - KILOWATT', 'KWH - KILOWATT HOUR', 'M - METER', 'MW - MEGAWATT', 'MWH - MEGAWATT HOUR', 'N - NEUTRAL / NORTH', 'NEC - NATIONAL ELECTRICAL CODE (NFPA 70)', 'NEMA - NATIONAL ELECTRICAL MANUFACTURERS ASSOCIATION', 'NFPA - NATIONAL FIRE PROTECTION ASSOCIATION', 'NTS - NOT TO SCALE', 'OCPD - OVERCURRENT PROTECTIVE DEVICE', 'PCS - POWER CONVERSION SYSTEM', 'POI - POINT OF INTERCONNECTION', 'PV - PHOTOVOLTAIC', 'TYP - TYPICAL', 'V - VOLT', 'XFMR - TRANSFORMER'];
    pen.text(25.3, 0.89, 8.5, 'GENERAL ABBREVIATIONS', 'start', K.NAVY);
    for (i = 0; i < ab.length; i++) pen.text(25.3, 1.2 + i * 0.2, 7.5, ab[i], 'start', K.INK);
    para(pen, 25.3, 1.5 + ab.length * 0.2, 7.2, notice(f, model), 7, RED, 2.2);
  }

  function circuitRows(model) {
    var rows = [headRow('CIRCUITS', 4), ['CIRCUIT', 'A', 'OCPD', 'CONDUCTOR'].map(function (h) { return { t: h, head: true, align: 'center' }; })], i, c;
    for (i = 0; i < model.circuits.length && i < 22; i++) {
      c = model.circuits[i];
      rows.push([c.label, { t: c.currentA == null ? '' : String(c.currentA), align: 'center' }, { t: c.ocpdA == null ? '' : String(c.ocpdA), align: 'center' }, c.spec || c.error || c.note || '']);
    }
    if (!model.circuits.length) rows.push([{ t: 'No sized circuit. Place equipment with a kW rating.', span: 4 }]);
    if (model.circuits.length > 22) rows.push([{ t: (model.circuits.length - 22) + ' more circuits are on the permit set schedule.', span: 4 }]);
    return rows;
  }
  function elecNotes(f, model, doc, sys) {
    var ic = model.interconnect, typed = doc && tripRows(doc).length > 0, list = [
      'THE DIAGRAM IS GENERATED FROM THE EQUIPMENT PLACED ON THE DRAWING. A BLANK RATING WAS NOT ON THE DRAWING.',
      'CONTINUOUS CIRCUITS ARE SIZED AT 125% OF NAMEPLATE CURRENT, AS ON THE PERMIT SET SCHEDULE.',
      'SERVICE VOLTAGE ' + f.voltage + ' V' + (f.voltageAssumed ? ' IS ASSUMED. FIELD VERIFY.' : ' IS AS ENTERED.'),
      typed
        ? 'THE PROTECTION SETTINGS ARE AS ENTERED FOR THIS PROJECT. THEY ARE CONFIRMED WITH ' + (upper(f.utility) || 'THE SERVING UTILITY') + ' AND THE LISTED INVERTER BEFORE THEY ARE APPLIED.'
        : 'TRIP AND RIDE-THROUGH SETTINGS ARE SET BY ' + (upper(f.utility) || 'THE SERVING UTILITY') + ' AND THE LISTED INVERTER. NONE IS ENTERED ON THE PROJECT.',
      'THE POINT OF INTERCONNECTION AND OWNERSHIP LIMITS ARE SUBJECT TO UTILITY REVIEW AND APPROVAL.'
    ];
    if (sys && sys.list) list.unshift('ONE SYSTEM IS SHOWN FOR EACH UTILITY METER. THE BATTERY UNITS ARE ASSIGNED TO THE METERS IN TAG ORDER, AS ENTERED IN THE 10% DESIGN DETAILS. EACH SYSTEM IS RATED ON ITS OWN UNITS. FIELD VERIFY WHICH UNIT IS ON WHICH SERVICE.');
    if (sys && sys.error) list.unshift(sys.error);
    if (ic && ic.cite) list.splice(2, 0, 'INTERCONNECTION: ' + upper(ic.cite) + (ic.ok === false ? '. NOT MET. SEE THE CHECKS IN OUTPUTS.' : (ic.ok ? '. MEETS.' : '.')));
    return list;
  }

  function specs(pen, doc, model, f) {
    pen.rect(1.9, 2.34, 14.0, 18.1, 0.8, K.HAIR);
    pen.fill(1.9, 2.34, 14.0, 1.2, [0.95, 0.95, 0.95]);
    pen.text(2.6, 3.08, 16, 'EQUIPMENT  BASIS-OF-DESIGN DATA', 'start', K.INK);
    pen.text(15.3, 3.08, 9, f.makes.length ? upper(f.makes.join(', ')) : 'MAKE NOT ON THE DRAWING', 'end', K.MUTED);
    var rows = [headRow('PLACED EQUIPMENT', 6), ['TAG', 'NAME', 'kW', 'kWh', 'PLAN FT', 'MAKE / MODEL'].map(function (h) { return { t: h, head: true, align: 'center' }; })], i, e, max = 24;
    for (i = 0; i < model.equipment.length && i < max; i++) {
      e = model.equipment[i];
      rows.push([e.tag, e.label, { t: e.kw ? String(e.kw) : '', align: 'center' }, { t: e.kwh ? String(e.kwh) : '', align: 'center' }, { t: trim(e.w || 0, 2) + ' x ' + trim(e.h || 0, 2), align: 'center' }, [e.mfr, e.model].filter(Boolean).join(' ') || 'Not on the drawing']);
    }
    if (!model.equipment.length) rows.push([{ t: 'No equipment is placed on the drawing.', span: 6 }]);
    if (model.equipment.length > max) rows.push([{ t: (model.equipment.length - max) + ' more units are on the permit set equipment schedule.', span: 6 }]);
    var y = table(pen, 2.6, 3.9, [1.3, 3.2, 1.2, 1.2, 1.9, 3.8], rows, 0.3, 7.5);
    rows = [headRow('ON FILE', 4), ['ITEM', 'SKU', 'FACTS ON FILE', 'DATASHEET'].map(function (h) { return { t: h, head: true, align: 'center' }; })];
    for (i = 0; i < model.specs.length && y + 0.9 + (rows.length + 1) * 0.3 < 20.2; i++) rows.push([model.specs[i].item, model.specs[i].sku, model.specs[i].fact, model.specs[i].sheet]);
    if (!model.specs.length) rows.push([{ t: 'No specification is on file for the placed equipment.', span: 4 }]);
    table(pen, 2.6, y + 0.3, [3.2, 2.2, 4.6, 2.6], rows, 0.3, 7.5);
    var w = 6.0, x = 17.6;
    y = sysTable(pen, x, 2.34, w, f, model, true);
    para(pen, x, y + 0.3, w, 'A MANUFACTURER DATASHEET IS LISTED ONLY WHEN THE EQUIPMENT OR THE CATALOG CARRIES ONE. A MISSING DATASHEET IS NOT REPLACED WITH ANOTHER PRODUCT\'S. ATTACH THE DATASHEET OF THE SELECTED HARDWARE TO THIS SHEET BEFORE THE SET IS ISSUED.', 7.5, K.INK, 2);
    para(pen, x, y + 1.6, w, notice(f, model), 7, RED, 2.2);
  }

  function build(doc, opts) {
    opts = opts || {};
    doc = doc || { entities: [] };
    var size = sizeOf(opts.size), s = scales(size);
    var model = E.analyze(doc, opts.catalog || {});
    var date = opts.date || '';
    var f = facts(doc, model);
    var views = boxes(doc, size.id);
    var aerialOff = !!(doc.drawing && doc.drawing.aerial === false);
    var imgs = aerialOff ? {} : (opts.images || {});
    var pages = [];
    var o = { aerialOff: aerialOff };
    var sys = systems(doc, f, opts.catalog || {});

    pages.push(sheetOf(size, s, f, date, 'CO 0.0', 'COVER SHEET', 'NTS', function (pen, paper) {
      cover(pen, paper, doc, model, f, views.vicinity, photoFor(imgs, 'vicinity', views.vicinity), date, o);
    }));
    pages.push(sheetOf(size, s, f, date, 'GN 0.1', 'GENERAL NOTES', 'NTS', function (pen) { generalNotes(pen, doc, model, f); }));
    pages.push(sheetOf(size, s, f, date, 'EE 1.0', 'SITE LAYOUT', views.site ? scaleWord(views.site.scale) : 'NTS', function (pen, paper) {
      var img = photoFor(imgs, 'site', views.site);
      if (views.site) plan(pen, paper, doc, model, views.site, img, o);
      else pen.text(1.2, 1.4, 12, 'No site geometry is on the drawing.', 'start', K.INK);
      sideColumn(pen, doc, model, f, { parcel: true, legend: legendItems(pen, doc, model, !!img), notes: planNotes(f), scale: views.site ? views.site.scale : 0 });
    }));
    pages.push(sheetOf(size, s, f, date, 'EE 1.1', 'BESS LAYOUT', views.bess ? scaleWord(views.bess.scale) : (views.bess1 ? scaleWord(views.bess1.scale) : 'NTS'), function (pen, paper) {
      var img = photoFor(imgs, views.bess1 ? 'bess1' : 'bess', views.bess1 || views.bess), d;
      if (views.bess1) for (d = 1; views['bess' + d]; d++) plan(pen, paper, doc, model, views['bess' + d], photoFor(imgs, 'bess' + d, views['bess' + d]), { aerialOff: aerialOff, dims: true });
      else if (views.bess) plan(pen, paper, doc, model, views.bess, img, { aerialOff: aerialOff, dims: true });
      else pen.text(1.2, 1.4, 12, 'No equipment is placed on the drawing.', 'start', K.INK);
      sideColumn(pen, doc, model, f, { legend: legendItems(pen, doc, model, !!img), notes: planNotes(f).concat(['EACH UNIT IS LABELLED WITH ITS TAG AND ITS PLAN SIZE AS DRAWN. A MANUFACTURER FOOTPRINT, DOOR SWING AND SERVICE CLEARANCE ARE CONFIRMED FROM THE SUBMITTAL.']), scale: (views.bess1 || views.bess || { scale: 0 }).scale });
    }));
    pages.push(sheetOf(size, s, f, date, 'EE 1.2', 'AC SINGLE\nLINE DIAGRAM', 'NTS', function (pen, paper) {
      var A = pen.real({ x: 0.85, y: 0.75, w: 27.1, h: 22.5 }), lay, i, q, colW, x0;
      pen.text(0.85, 0.72, 7.5, 'Generated from the equipment on the drawing, by the permit set\'s own rules. A blank rating was not on the drawing.', 'start', K.MUTED);
      if (sys && sys.list) {
        colW = 27.1 / sys.list.length;
        for (i = 0; i < sys.list.length; i++) {
          q = sys.list[i]; x0 = 0.85 + i * colW;
          if (i) pen.line(x0 - 0.1, 1.0, x0 - 0.1, 23.1, 0.5, K.HAIR, true);
          pen.text(x0, 1.25, 12, 'SYSTEM ' + q.letter + (q.meter ? '  |  METER NO. ' + upper(q.meter) : '  |  METER NO. NOT ON THE PROJECT'), 'start', K.NAVY);
          pen.text(x0, 1.55, 8.5, q.count + ' BATTERY UNITS (BESS-' + q.first + ' TO BESS-' + q.last + ')  |  ' + trim(q.kw, 2) + ' kW  /  ' + trim(q.kwh, 2) + ' kWh', 'start', K.INK);
          lay = SLD.layout(q.model.sld, (colW - 0.4) * s.sx, A.h - 1.3 * s.sy);
          SLD.draw(lay, x0 * s.sx, A.y + 1.1 * s.sy, paper.ops);
          if (!i) paper._sld = lay;
        }
        paper._systems = sys.list.length;
      } else {
        lay = SLD.layout(model.sld, A.w, A.h - 0.2);
        SLD.draw(lay, A.x, A.y + 0.2, paper.ops);
        paper._sld = lay;
      }
      sideColumn(pen, doc, model, f, { notes: elecNotes(f, model, doc, sys), rows: function (x, y, w) {
        var trip = tripTable(doc), rows, k;
        if (sys && sys.list) {
          rows = [headRow('SYSTEMS BY METER', 5), ['SYSTEM', 'METER NO.', 'UNITS', 'kW', 'kWh'].map(function (h) { return { t: h, head: true, align: 'center' }; })];
          for (k = 0; k < sys.list.length; k++) rows.push([{ t: sys.list[k].letter, align: 'center' }, { t: upper(sys.list[k].meter) || NOT, align: 'center' }, { t: String(sys.list[k].count), align: 'center' }, { t: trim(sys.list[k].kw, 2), align: 'center' }, { t: trim(sys.list[k].kwh, 2), align: 'center' }]);
          rows.push([{ t: 'CIRCUIT RATINGS ARE ON EACH DIAGRAM AND ON THE PERMIT SET SCHEDULE.', span: 5 }]);
          y = table(pen, x, y, [w * 0.14, w * 0.32, w * 0.14, w * 0.2, w * 0.2], rows, 0.3, 7);
        } else y = table(pen, x, y, [w * 0.3, w * 0.12, w * 0.14, w * 0.44], circuitRows(model), 0.3, 7);
        if (trip) y = table(pen, x, y, [w * 0.44, w * 0.26, w * 0.3], trip, 0.3, 7);
        return y;
      } });
    }));
    pages.push(sheetOf(size, s, f, date, 'EE 1.3', 'AC THREE\nLINE DIAGRAM', 'NTS', function (pen, paper) {
      K.drawThree(paper, pen.real({ x: 0.85, y: 0.75, w: 27.1, h: 22.5 }), model, { sld: 'EE 1.2', sched: 'EE 1.2 and the permit set schedule' });
      sideColumn(pen, doc, model, f, { notes: elecNotes(f, model, doc, null) });
    }));
    pages.push(sheetOf(size, s, f, date, 'DS 1.0', 'TECHNICAL\nSPECIFICATION\nSHEET', 'NTS', function (pen) { specs(pen, doc, model, f); }));

    return { pages: pages, model: model, size: size, date: date, facts: f, views: views, systems: sys };
  }

  /* ready when something is drawn that the set can describe */
  function ready(doc, catalog) {
    var model = E.analyze(doc || { entities: [] }, catalog || {});
    return model.hasContent
      ? { ready: true, summary: 'Ready to issue as a preliminary 10% design.' }
      : { ready: false, summary: 'Place equipment first. A 10% design describes what is on the drawing.' };
  }

  var api = { build: build, boxes: boxes, facts: facts, systemRows: systemRows, ready: ready, systems: systems, tripRows: tripRows, FIELDS: FIELDS, NOT: NOT, VERSION: 'editor-v2-tenpct/3' };
  root.OmegaEditorV2TenPct = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : global);
