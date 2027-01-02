/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   feasibility-deck.js — the Feasibility 1 study of one Site Finder site, as
   a PowerPoint deck (2026-12-14).

   Tommy: "a second button to be the feasibility 1 study and I want it to be
   very specific to this scope of work and to pull this data and produce a
   ppt file". The scope of work is a go / no-go presentation: the site
   evaluation (opportunities and constraints, test fits, the use case, the
   risks and the data gaps), the development and energy strategy (what is
   possible, who buys it, how it is monetised, the off-ramps), the power
   story (what the grid shows, natural gas, the load ramp), the preliminary
   schedule (permitting, the path to power) and, behind it, the business
   case, the tranches and the data room.

   PURE. slides(study, opts) takes the level-1 study feasibility.js composed
   (the SAME readings as the Feasibility 0, nothing read here) and answers
   the deck pptx.js writes. THE HONESTY RULE holds on every slide:
     · a figure is the study's, read at the site's point, or it is said to
       be not read;
     · what the scope asks for that only people can produce (a buyer's
       name, the utility's dates, a budget) is marked "To develop in
       Feasibility 1" and left for the team to fill in: the deck is the
       working draft the study iterates on, and every box is editable;
     · a duration is a PLANNING ASSUMPTION, printed as one, in one table
       below (PLAN); a typology threshold is this study's screening rule,
       printed with its figure (TYPOLOGY).
   Nothing names the platform, and the brand on every slide is the
   workspace's own, handed in by the door. */
'use strict';

var P = require('./pptx');
var PIPE = require('../../omega-site-pipeline.js');     /* the thirteen steps from first call to energised, the ONE list */

var C = { dark: '1B1B1B', ink: '1B1B1B', mute: '5F6670', faint: '9AA0A8', bg: 'FAFAFA', white: 'FFFFFF', rule: 'D9DCE1', strip: 'ECECEC',
  blue: '3D4EFF', tint: 'D9DBFF', purple: 'A259E6', ptint: 'EBDDF7', green: '2E8B5C', gtint: 'E0F0E7', red: 'C2513C', rtint: 'F7E1DC', amber: 'B07A00', atint: 'F6ECD2', pink: 'FAD4DE', pinkInk: 'C2255C', grey: 'EDF0F3' };
var TODO = 'To develop in Feasibility 1', TODO_LC = 'to develop in Feasibility 1';

/* Planning assumptions, in weeks from a go decision. They are a starting sequence for the team to edit;
   the utility's and the authority's own dates replace them. */
var PLAN = [
  { key: 'control', label: 'Site control: owner contacted, LOA to the utility, draft host agreement', from: 0, to: 6, track: 'site' },
  { key: 'preapp', label: 'Utility pre-application and capacity confirmation', from: 2, to: 10, track: 'power' },
  { key: 'diligence', label: 'Feasibility 2 diligence: survey, Phase I ESA, zoning verification, carrier quote', from: 4, to: 14, track: 'site' },
  { key: 'design', label: '10% drawing and EPC pricing', from: 10, to: 16, track: 'site' },
  { key: 'ix', label: 'Interconnection application and the utility\'s study', from: 12, to: 36, track: 'power' },
  { key: 'permits', label: 'Permits: zoning or use approval, building, electrical, fire', from: 14, to: 34, track: 'permit' },
  { key: 'ntp', label: 'Notice to proceed and procurement', from: 36, to: 52, track: 'site' },
  { key: 'build', label: 'Construction and commissioning', from: 48, to: 62, track: 'site' },
  { key: 'rfsBess', label: 'Battery energized and enrolled in the program: first kW ready for service', from: 60, to: 64, track: 'power' },
  { key: 'rfsCompute', label: 'Compute unit delivered and energized: last kW ready for service', from: 62, to: 76, track: 'power', compute: true }];
/* This study's screening thresholds for a data-centre typology: the load at the meter a site must carry. */
var TYPOLOGY = [
  { key: 'hyperscale', label: 'Hyperscale campus', needKw: 50000, who: 'Hyperscalers building their own campuses' },
  { key: 'colo', label: 'Cloud and colocation', needKw: 5000, who: 'Colocation operators and their cloud tenants' },
  { key: 'hd', label: 'High-density AI (1 MW pods and up)', needKw: 1300, who: 'GPU-cloud operators and AI companies leasing whole pods' },
  { key: 'edge', label: 'Edge AI inference (75 to 750 kW units)', needKw: 98, who: 'Inference and GPU-cloud operators that want capacity close to users on power that is already built' }];
/* A natural-gas genset's fuel, as a planning figure: heat rate × hours. */
var GAS = { heatRateBtuPerKwh: 9000 };

function kw(n) { return Math.round(n).toLocaleString('en-US') + ' kW'; }
function n0(v) { return Math.round(v).toLocaleString('en-US'); }
function on(d) { return d && (d.decision === 'go' || d.decision === 'conditions' || d.noFit === true); }   /* a lot that holds no enclosure as read: carried forward, on hold, and said on every slide that rests on it */
function dec(st, k) { return st.decisions.filter(function (d) { return d.key === k; })[0] || { decision: 'unread', reasons: [], conditions: [], words: '' }; }
function sec(st, k) { return st.sections.filter(function (s) { return s.key === k; })[0] || { rows: [] }; }
function val(st, k, label) { var r = sec(st, k).rows.filter(function (x) { return x.label === label; })[0]; return r ? r.value : 'Not read'; }
function day(iso) { var d = new Date(iso); return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); }
/* `verify` (2026-12-29): a published capacity figure read under its floor is under review with the utility, amber, never the red of a no-go */
function tone(d) { return d === 'go' || d === 'conditions' ? { ink: C.green, tint: C.gtint } : d === 'no-go' ? { ink: C.red, tint: C.rtint } : d === 'verify' || d === 'hold' ? { ink: C.amber, tint: C.atint } : { ink: C.mute, tint: C.grey }; }

/* ── slide furniture ─────────────────────────────────────────────────── */
function footer(els, ctx, darkBg) {
  var col = darkBg ? '8A8F97' : C.faint;
  if (!darkBg) els.push({ t: 'line', x1: 0, y1: 7.08, x2: P.W, y2: 7.08, color: C.rule, w: 0.75 });
  els.push({ t: 'text', x: 0.55, y: 7.14, w: 3.5, h: 0.26, paras: [{ text: 'Private and Confidential', size: 8, color: col }] });
  els.push({ t: 'text', x: 4.4, y: 7.14, w: 4.53, h: 0.26, paras: [{ text: ctx.brand, size: 8.5, b: true, color: darkBg ? C.white : C.ink, align: 'center' }] });
  els.push({ t: 'text', x: 9.2, y: 7.14, w: 3.6, h: 0.26, paras: [{ text: ctx.day + (ctx.n ? '     ' + ctx.n : ''), size: 8, color: col, align: 'right' }] });
}
function light(ctx, title, sub, accent) {
  ctx.n++;
  var els = [{ t: 'rect', x: 0, y: 0.35, w: 0.08, h: 0.68, fill: accent || C.blue }, { t: 'text', x: 0.36, y: 0.36, w: 12.4, h: 0.5, inset: 0.06, paras: [{ text: title, size: 21, b: true, color: C.ink }] }];
  if (sub) { els.push({ t: 'rect', x: 0.36, y: 0.84, w: 12.61, h: 0.22, fill: C.strip }); els.push({ t: 'text', x: 0.4, y: 0.83, w: 12.5, h: 0.24, inset: 0.05, paras: [{ text: sub, size: 8.5, color: C.mute }] }); }
  footer(els, ctx, false);
  var s = { bg: C.bg, els: els }; ctx.slides.push(s); return s;
}
function dark(ctx, lines) {
  ctx.n++;
  var els = [{ t: 'rect', x: 0, y: 3.4, w: 0.14, h: 1.9, fill: C.blue }];
  var y = 3.3;
  lines.forEach(function (l) { var h = Math.max(0.3, P.textHeight(l.text, 11.5, l.size) + 0.12); els.push({ t: 'text', x: 0.46, y: y, w: 11.8, h: h, inset: 0, paras: [{ text: l.text, size: l.size, b: l.b !== false, color: l.color || C.white }] }); y += h + (l.gap || 0.06); });
  footer(els, ctx, true);
  var s = { bg: C.dark, els: els }; ctx.slides.push(s); return s;
}
/* a label column beside its words, the deck's standing table; shrinks its type until it stands in `maxH` */
function paraList(v, size) {
  var a = Array.isArray(v) ? v : [v];
  return a.map(function (p) { return typeof p === 'string' ? { text: p, size: size } : Object.assign({ size: size }, p, p.runs ? { runs: p.runs.map(function (r) { return Object.assign({}, r); }) } : {}); });
}
function parasHeight(paras, w, size) { var h = 0; paras.forEach(function (p) { var t = p.runs ? p.runs.map(function (r) { return r.text; }).join('') : p.text; h += P.textHeight(t, w - (p.bullet ? 0.22 : 0) - (p.level || 0) * 0.25, size) + 0.035; }); return h; }
function labelTable(slide, x, y, w, labelW, rows, opt) {
  opt = opt || {};
  var sizes = [opt.size || 10.5, 10, 9.5, 9, 8.5, 8, 7.5], maxH = opt.maxH || (6.95 - y), built = null, i;
  for (i = 0; i < sizes.length; i++) {
    var size = sizes[i], total = 0;
    built = rows.map(function (r) {
      var paras = paraList(r.paras || r.text || '', size), h = Math.max(opt.minRow || 0.3, parasHeight(paras, w - labelW - 0.2, size) + 0.14, P.textHeight(r.label, labelW - 0.2, size) + 0.14);
      total += h;
      var row = [{ text: r.label, b: true, size: size, fill: r.tint || opt.tint || C.tint, color: C.ink, valign: 'middle' }, { paras: paras, fill: opt.fill || C.white, color: C.ink, valign: opt.valign || 'middle' }];
      row.h = h; return row;
    });
    if (total <= maxH) break;
  }
  var height = built.reduce(function (a, r) { return a + r.h; }, 0);
  /* a little over at the smallest type: the rows give up some of their air (textHeight reads generously) before the
     table is let stand on the footer */
  if (height > maxH) { var k = Math.max(0.88, maxH / height - 0.001); built.forEach(function (r) { r.h *= k; }); height *= k; }
  slide.els.push({ t: 'table', x: x, y: y, colW: [labelW, w - labelW], rows: built, border: C.bg });
  return y + height;
}
function bullets(list, size, color) { return list.map(function (t) { var p = { text: t, bullet: true, color: color || C.ink }; if (size) p.size = size; return p; }); }   /* no size given: the table's own, never the writer's 12 pt */
function note(slide, x, y, w, text, pink) {
  var h = P.textHeight(text, w - 0.2, 8.5) + 0.16;
  slide.els.push({ t: 'text', x: x, y: y, w: w, h: h, fill: pink ? C.pink : C.strip, inset: 0.09, valign: 'middle', paras: [{ text: text, size: 8.5, i: true, color: pink ? C.pinkInk : C.mute }] });
  return y + h;
}
function heading(slide, x, y, w, text, fill) { slide.els.push({ t: 'text', x: x, y: y, w: w, h: 0.3, fill: fill || C.blue, inset: 0.1, valign: 'middle', paras: [{ text: text, size: 11, b: true, color: C.white }] }); return y + 0.34; }
function block(slide, x, y, w, list, size) {
  var paras = bullets(list, size || 9.5), h = parasHeight(paras, w - 0.1, size || 9.5) + 0.1;
  slide.els.push({ t: 'text', x: x, y: y, w: w, h: h, inset: 0.05, paras: paras }); return y + h + 0.06;
}
/* an aerial with what is drawn on it; without the picture, the outline still stands on a plain panel */
function mapPanel(slide, x, y, w, map, img, opt) {
  opt = opt || {};
  if (!map) { slide.els.push({ t: 'text', x: x, y: y, w: w, h: w * 0.75, fill: C.grey, valign: 'middle', paras: [{ text: 'No map: the site has no point on file.', size: 10, color: C.mute, align: 'center' }] }); return y + w * 0.75; }
  var h = w * map.h / map.w;
  /* the photograph is the map's tiles, each cut to the frame; a tile that did not load leaves the grey panel showing */
  var got = img && Array.isArray(img.tiles) ? img.tiles.filter(function (t) { return t && t.data && t.w > 0 && t.h > 0; }) : [];
  if (got.length) {
    slide.els.push({ t: 'rect', x: x, y: y, w: w, h: h, fill: C.grey, name: 'Aerial panel' });
    got.forEach(function (t) {
      var l = Math.max(0, -t.x) / t.w, tp = Math.max(0, -t.y) / t.h, r = Math.max(0, t.x + t.w - 1) / t.w, b = Math.max(0, t.y + t.h - 1) / t.h;
      if (l + r >= 1 || tp + b >= 1) return;
      slide.els.push({ t: 'image', x: x + Math.max(0, t.x) * w, y: y + Math.max(0, t.y) * h, w: t.w * (1 - l - r) * w, h: t.h * (1 - tp - b) * h, data: t.data, ext: 'jpg', crop: { l: l, t: tp, r: r, b: b }, name: 'Aerial' });
    });
  }
  else if (img && (Buffer.isBuffer(img) || img.data)) slide.els.push({ t: 'image', x: x, y: y, w: w, h: h, data: Buffer.isBuffer(img) ? img : img.data, ext: 'jpg', name: 'Aerial' });
  else slide.els.push({ t: 'text', x: x, y: y, w: w, h: h, fill: C.grey, valign: 'bottom', paras: [{ text: 'The aerial photograph did not load when this deck was made. The outline and the marks are in their true places; paste a photograph behind them.', size: 8.5, i: true, color: C.mute }] });
  if (map.lot) slide.els.push({ t: 'poly', x: x, y: y, w: w, h: h, pts: map.lot, line: C.purple, lineW: 2.25, fill: C.purple, alpha: 0.12, name: 'Lot line (parcel record)' });
  (map.marks || []).forEach(function (m) {
    var mx = x + m.at[0] * w, my = y + m.at[1] * h, lw = Math.min(2.6, 0.5 + m.label.length * 0.075), lx = Math.min(x + w - lw - 0.05, Math.max(x + 0.05, mx + 0.12));
    slide.els.push({ t: 'rect', x: mx - 0.06, y: my - 0.06, w: 0.12, h: 0.12, fill: C.blue, line: C.white, lineW: 1, round: true, name: 'Mark' });
    slide.els.push({ t: 'text', x: lx, y: my - 0.13, w: lw, h: 0.26, fill: C.blue, inset: 0.05, valign: 'middle', paras: [{ text: m.label, size: 8.5, b: true, color: C.white }], name: 'Label' });
  });
  var px = x + map.pin[0] * w, py = y + map.pin[1] * h;
  if (opt.pin !== false) {
    slide.els.push({ t: 'rect', x: px - 0.07, y: py - 0.07, w: 0.14, h: 0.14, fill: 'F03A6B', line: C.white, lineW: 1.25, round: true, name: 'Site point' });
    var hit = (map.marks || []).some(function (m) { var my = y + m.at[1] * h; return my + 0.13 > py + 0.06 && my - 0.13 < py + 0.32; });
    if (opt.pinLabel) slide.els.push({ t: 'text', x: Math.min(x + w - 1.2, px + 0.12), y: hit ? py - 0.36 : py + 0.06, w: 1.1, h: 0.26, fill: 'F03A6B', inset: 0.05, valign: 'middle', paras: [{ text: opt.pinLabel, size: 8.5, b: true, color: C.white }] });
  }
  slide.els.push({ t: 'text', x: x, y: y + h, w: w, h: 0.22, inset: 0.02, paras: [{ text: (opt.caption ? opt.caption + ' · ' : '') + map.credit, size: 7.5, color: C.faint }] });
  return y + h + 0.22;
}

/* ── the design the deck carries forward: the recommendation's own ── */
function designOf(st) {
  var b = dec(st, 'bess'), c = dec(st, 'compute'), t = dec(st, 'together'), key = st.recommendation.key, d = { key: key, batteryKw: null, batteryKwh: null, computeItKw: null, computeMeterKw: null };
  if (key === 'together') { d.batteryKw = t.batteryKw; d.batterySized = !!t.batterySized; d.batteryKwh = t.batterySized && b.size ? b.size.kwh : null; d.computeItKw = t.unitItKw; d.computeMeterKw = t.meterKw; }
  else if (key === 'bess') { d.batteryKw = b.size && b.size.kw != null ? b.size.kw : b.freeKw; d.batteryKwh = b.size ? b.size.kwh : null; d.batterySized = !!(b.size && b.size.kw != null); }
  else if (key === 'compute') { d.computeItKw = c.unitItKw; d.computeMeterKw = c.meterKw; }
  return d;
}
function batteryWords(d) { return d.batteryKw == null ? null : (d.batterySized ? kw(d.batteryKw) + (d.batteryKwh != null ? ' / ' + n0(d.batteryKwh) + ' kWh, as sized' : ', as sized') : 'up to ' + kw(d.batteryKw) + ' (not sized yet: the circuit\'s room)'); }
/* what the map shows for sending power back, beside the battery's own kW: never that it exports what the circuit has no room for */
function backWords(F, batt) {
  var g = F.genKw;
  if (F.sizedOn !== 'load') return 'What it can send back is the utility\'s answer';
  if (F.lotOut && !(g >= batt)) return 'No room to send power back where it is judged; ' + kw(F.lotOut.kw) + (F.lotOut.kv ? ' at ' + F.lotOut.kv + ' kV' : ' at another service point') + ' on the lot, if the site is served there';
  return g == null ? 'The room to send power back was not read' : g <= 0 ? 'The map shows no room to send power back, so it serves the building' : g >= batt ? 'The map shows room to send the same kW back' : 'The map shows room to send back ' + kw(g) + ' of it';
}
/* the load ramp a utility application would carry, on the design above */
function rampOf(st, d) {
  var free = st.facts.loadKw, steps = [], cum = 0;
  if (d.batteryKw != null) { cum += d.batteryKw; steps.push({ phase: 'Phase 1', what: 'Battery energized and enrolled in the ' + st.program.name + ' program', addKw: d.batteryKw, cumKw: cum, rfs: 'rfsBess', note: 'Charging load. ' + backWords(st.facts, d.batteryKw) }); }
  if (d.computeMeterKw != null) { cum += d.computeMeterKw; steps.push({ phase: 'Phase ' + (steps.length + 1), what: 'Compute unit energized: ' + n0(d.computeItKw) + ' kW of IT', addKw: d.computeMeterKw, cumKw: cum, rfs: 'rfsCompute', note: 'At the meter, PUE ' + st.floors.pue }); }
  steps.forEach(function (s) { s.share = free ? Math.round(s.cumKw / free * 100) : null; var p = PLAN.filter(function (x) { return x.key === s.rfs; })[0]; s.weeks = p ? 'Weeks ' + p.from + ' to ' + p.to : ''; });
  return { freeKw: free, steps: steps, totalKw: cum };
}

function slides(st, opts) {
  opts = opts || {};
  var imgs = opts.images || {}, brand = String(opts.brand || '').slice(0, 80) || 'Feasibility study', forWho = String(opts.preparedFor || '').slice(0, 80) || brand;
  var ctx = { slides: [], n: 0, brand: brand, day: day(st.at) };
  var b = dec(st, 'bess'), c = dec(st, 'compute'), t = dec(st, 'together'), F = st.facts, D = designOf(st), ramp = rampOf(st, D), maps = st.maps || {};
  var place = [st.site.city, st.site.county ? String(st.site.county).replace(/\s+County$/i, '') + ' County' : '', st.site.state].filter(Boolean).join(', '), addr = st.site.address || 'The site';
  var s, y, noFit = st.recommendation.noFit === true, held = noFit ? 'Only if the lot is settled: no enclosure fits it as read.' : '';

  /* 1. cover */
  dark(ctx, [{ text: addr, size: 30, gap: 0.12 }, { text: 'Feasibility 1: go / no-go presentation', size: 16, gap: 0.04 }, { text: st.subtitle, size: 12, b: false, color: 'C9CCD1', gap: 0.3 },
    { text: place, size: 14 }, { text: 'Prepared for: ' + forWho, size: 13, gap: 0.42 }, { text: 'Rev 1, working draft', size: 12, b: false }, { text: ctx.day, size: 12, b: false }]);
  ctx.slides[0].els.unshift({ t: 'text', x: 0.46, y: 0.7, w: 9, h: 0.6, inset: 0, paras: [{ text: brand, size: 24, b: true, color: C.white }] });

  /* 2. notice */
  s = dark(ctx, [{ text: 'IMPORTANT NOTICE', size: 26 }, { text: 'full text at the end of the document', size: 9, b: false, color: 'C9CCD1' }]);
  s.els[0] = { t: 'rect', x: 0, y: 5.55, w: 0.14, h: 1.0, fill: C.blue };
  s.els[1].y = 5.6; s.els[2].y = 6.25;
  s.els.push({ t: 'text', x: 0.46, y: 1.5, w: 7.4, h: 3.6, inset: 0, paras: [
    { text: 'This document is confidential and meant for internal use by its recipient: ' + forWho + '.', size: 13, color: C.white, after: 10 },
    { text: 'It is a working draft, filled from public data and the serving utility\'s published maps as they read on ' + ctx.day + '. It is written to show how the site reads as a battery and compute development: the battery first, for the ' + st.program.name + ' program.', size: 13, color: C.white, after: 10 },
    { text: 'Every box marked "' + TODO + '" is completed during the study, and every figure marked a planning assumption is replaced by the utility\'s, the authority\'s or a counterparty\'s own. It is not intended, in this format, for sales, marketing or investor communications.', size: 13, color: C.white }] });

  /* 3. executive summary */
  s = light(ctx, 'Executive Summary', place, C.purple);
  var sm = st.summary;
  labelTable(s, 0.36, 1.16, 12.61, 1.65, [
    { label: 'Objective & Background', paras: sm.objective },
    { label: 'Analysis', paras: [{ text: 'This preliminary evaluation assesses the site by the following:' }].concat(sm.analysis.map(function (a) { return { bullet: true, runs: [{ text: a.label + ': ', b: true }, { text: a.text }] }; })) },
    { label: 'Conclusion', paras: [{ text: 'Strengths:', b: true }].concat(sm.strengths.length ? bullets(sm.strengths) : [{ text: 'None read.', bullet: true }]).concat([{ text: 'Challenges:', b: true }]).concat(bullets(sm.challenges)) },
    { label: 'Recommendation', paras: [{ runs: [{ text: sm.decision + '. ', b: true }, { text: sm.recommendation, b: true }] }] }], { tint: C.ptint, size: 10, minRow: 0.5, maxH: 5.8 });

  /* 4. go / no-go */
  s = light(ctx, 'Go / No-go', 'One circuit, three cases: the battery is the primary case');
  [b, c, t].forEach(function (d, i) {
    var x = 0.36 + i * 4.24, w = 4.13, tn = tone(d.decision);
    s.els.push({ t: 'rect', x: x, y: 1.2, w: w, h: 0.1, fill: tn.ink });
    var paras = [{ text: (d.title + (d.primary ? ' · primary, ' + st.program.name + ' program' : '')).toUpperCase(), size: 8.5, b: true, color: C.mute, after: 2 }, { text: d.words, size: 15, b: true, color: tn.ink, after: 8 }]
      .concat(bullets(d.reasons, 9.5)).concat(d.conditions.length ? [{ text: 'CONDITIONS TO CLEAR', size: 8, b: true, color: C.mute, after: 2 }].concat(bullets(d.conditions, 8.5)) : []);
    s.els.push({ t: 'text', x: x, y: 1.3, w: w, h: 4.85, fill: C.white, line: C.rule, inset: 0.14, paras: paras });
  });
  s.els.push({ t: 'text', x: 0.36, y: 6.28, w: 12.61, h: 0.66, fill: tone(st.recommendation.decision).tint, inset: 0.14, valign: 'middle', paras: [{ runs: [{ text: 'Recommendation: ', b: true }, { text: st.recommendation.text }], size: 11, color: C.ink }] });

  /* ── SITE EVALUATION ── */
  dark(ctx, [{ text: 'Site Evaluation', size: 30 }, { text: 'Opportunities and constraints, the test fit, the use case, the risks and the data gaps', size: 13, b: false, color: 'C9CCD1' }]);

  /* 6. opportunities and constraints */
  s = light(ctx, 'Opportunities and Constraints', addr);
  y = heading(s, 0.36, 1.2, 6.2, 'Opportunities', C.green); block(s, 0.36, y, 6.2, sm.strengths.length ? sm.strengths : ['None read in this study.'], 10.5);
  y = heading(s, 6.77, 1.2, 6.2, 'Constraints', C.red); y = block(s, 6.77, y, 6.2, sm.challenges, 10.5);
  note(s, 0.36, 6.2, 12.61, 'Opportunities and constraints are read from public data and the utility\'s published maps. Each is confirmed, or struck, by the diligence listed under Risks and Data Gaps.');

  /* 7. site review */
  s = light(ctx, 'Site Review', place);
  labelTable(s, 0.36, 1.16, 12.61, 2.1, st.review.map(function (r) { return { label: r.label, paras: [{ text: r.value, b: r.value !== 'Not read', color: r.value === 'Not read' ? C.faint : C.ink }].concat(r.note ? [{ text: r.note, color: C.mute }] : []) }; }), { size: 9.5, maxH: 5.8, minRow: 0.26 });

  /* 8. utilities and routing */
  s = light(ctx, 'Site Review: Utilities and Routing');
  labelTable(s, 0.36, 1.16, 6.45, 1.35, st.infra.map(function (g) { return { label: g.title, paras: bullets(g.points) }; }), { size: 9.5, maxH: 5.8, minRow: 0.5 });
  mapPanel(s, 6.95, 1.16, 6.02, maps.region, imgs.region, { pinLabel: 'The site', caption: maps.region ? 'About ' + maps.region.widthMi + ' mi across. Substations from federal data' : '' });

  /* 9. concept master plan and test fit */
  s = light(ctx, 'Concept Master Plan: Indicative Test Fit');
  var tf = st.testfit;
  labelTable(s, 0.36, 1.16, 6.45, 1.35, [{ label: 'Constraints', paras: bullets(tf.constraints) }, { label: 'Battery basis of design', paras: bullets(tf.bess) }, { label: 'Compute basis of design', paras: bullets(tf.compute) }, { label: 'Totals', paras: bullets(tf.totals) }], { size: 9.5, maxH: 4.85, minRow: 0.4 });
  note(s, 0.36, 6.12, 6.45, tf.disclaimer + (maps.site && maps.site.battery ? ' The battery is marked where the 10% drawing stands it.' + (D.computeItKw != null ? ' The compute pad is drawn to scale and is not placed.' : '') : ' The blocks on the photograph are drawn to scale and are not placed: move them to where the pads go.'), true);
  var mw = 6.02, mb = mapPanel(s, 6.95, 1.16, mw, maps.site, imgs.site, { caption: maps.site ? 'About ' + n0(maps.site.widthFt) + ' ft across. Lot line from the parcel record' : '' });
  if (maps.site) {
    var ftIn = mw / maps.site.widthFt, bx = 6.95 + 0.2, by = 1.16 + 0.2;   /* inches of slide per foot of ground */
    if (D.computeItKw != null) { s.els.push({ t: 'rect', x: bx, y: by, w: Math.max(0.12, 60 * ftIn), h: Math.max(0.1, 50 * ftIn), fill: C.blue, alpha: 0.55, line: C.white, lineW: 1, name: 'Compute pad 60 x 50 ft (to scale, move me)' }); s.els.push({ t: 'text', x: bx + Math.max(0.12, 60 * ftIn) + 0.05, y: by - 0.02, w: 2.5, h: 0.24, fill: C.blue, inset: 0.05, valign: 'middle', paras: [{ text: 'Compute pad, 60 × 50 ft upper bound', size: 8, b: true, color: C.white }] }); by += Math.max(0.1, 50 * ftIn) + 0.16; }
    if (D.batteryKw != null && maps.site.battery) {
      /* where the drawing stands it: a mark the eye can find, and what stands there */
      var at = maps.site.battery, mh = mw * maps.site.h / maps.site.w, qx = 6.95 + at.at[0] * mw, qy = 1.16 + at.at[1] * mh, said = 'Battery: ' + (at.cabinets ? at.cabinets + ' cabinet' + (at.cabinets === 1 ? '' : 's') + ', ' : '') + 'as on the 10% drawing', qw = 0.35 + said.length * 0.066, lx = qx + 0.14 + qw > 6.95 + mw ? qx - 0.14 - qw : qx + 0.14;
      s.els.push({ t: 'rect', x: qx - 0.07, y: qy - 0.07, w: 0.14, h: 0.14, fill: C.amber, line: C.white, lineW: 1.25, name: 'Battery, where the drawing stands it' });
      s.els.push({ t: 'text', x: lx, y: qy - 0.12, w: qw, h: 0.24, fill: C.amber, inset: 0.05, valign: 'middle', paras: [{ text: said, size: 8, b: true, color: C.white }], name: 'Battery label' });
    }
    else if (D.batteryKw != null) { s.els.push({ t: 'rect', x: bx, y: by, w: Math.max(0.1, 20 * ftIn), h: Math.max(0.06, 8 * ftIn), fill: C.amber, alpha: 0.75, line: C.white, lineW: 1, name: 'Battery container 20 x 8 ft reference (to scale, move me)' }); s.els.push({ t: 'text', x: bx + Math.max(0.1, 20 * ftIn) + 0.05, y: by - 0.07, w: 3.75, h: 0.24, fill: C.amber, inset: 0.05, valign: 'middle', paras: [{ text: 'Battery, 20 × 8 ft reference container; confirm on the submittal', size: 8, b: true, color: C.white }] }); }
  }

  /* 10. use case evaluation */
  s = light(ctx, 'Use Case Evaluation: Typology and Market Interest');
  var freeLoad = F.loadKw, best = null;
  var rows = [[{ text: 'Typology', b: true, fill: C.blue, color: C.white }, { text: 'Load it needs at the meter', b: true, fill: C.blue, color: C.white }, { text: 'This site', b: true, fill: C.blue, color: C.white }, { text: 'Who it serves', b: true, fill: C.blue, color: C.white }]];
  TYPOLOGY.forEach(function (ty) {
    var fits = freeLoad == null ? null : freeLoad >= ty.needKw; if (fits && !best) best = ty;
    var r = [{ text: ty.label, b: true, fill: C.tint }, { text: kw(ty.needKw) + ' and up', fill: C.white }, { text: fits == null ? 'Not read' : fits ? 'Fits: ' + kw(freeLoad) + ' of load free' : 'Does not fit: ' + kw(freeLoad) + ' of load free', b: true, color: fits ? C.green : fits === false ? C.red : C.mute, fill: C.white }, { text: ty.who, fill: C.white }];
    r.h = 0.42; rows.push(r);
  });
  s.els.push({ t: 'table', x: 0.36, y: 1.16, colW: [2.9, 2.2, 3.3, 4.21], rows: rows, size: 9.5, border: C.bg, rowH: 0.32 });
  y = 1.16 + 0.32 + 4 * 0.42 + 0.14;
  y = heading(s, 0.36, y, 6.2, 'Typology strategy and recommendation');
  block(s, 0.36, y, 6.2, [
    best ? 'The largest typology the published capacity carries: ' + best.label + '.' : freeLoad == null ? 'The load side of the circuit was not read, so no typology can be recommended yet.' : 'The published capacity carries no data-centre typology: this is a battery site.',
    c.unitItKw ? 'Recommended: one unit of ' + n0(c.unitItKw) + ' kW of IT on the existing circuit' + (D.key === 'together' && D.computeItKw !== c.unitItKw ? ' alone, or ' + n0(D.computeItKw) + ' kW of IT beside the battery, which comes first' : '') + '.' + (c.noFit ? ' On the circuit only: no unit fits the lot as read.' : '') + ' A distributed, edge-of-grid unit on power that is already built, not a campus.' : 'Compute: ' + c.words + '.',
    'The thresholds are this study\'s screening rule, on the utility\'s published figure. A service upgrade moves a site up the table; the utility\'s study says what one costs and when.'], 9.5);
  y = 1.16 + 0.32 + 4 * 0.42 + 0.14; y = heading(s, 6.77, y, 6.2, 'Market interest');
  block(s, 6.77, y, 6.2, st.regional.market.concat([F.fiber ? 'Fiber outlook: ' + F.fiber.verdict + (F.fiber.carriers.length ? ' (' + F.fiber.carriers.slice(0, 4).join(', ') + ')' : '') + '. Reported, not confirmed.' : 'Fiber was not read.',
    TODO + ': conversations with prospective offtakers, their latency and density needs, and a letter of interest.']), 9.5);

  /* 11. regional perspective */
  s = light(ctx, 'Regional Perspective');
  mapPanel(s, 0.36, 1.16, 6.3, maps.region, imgs.region, { pinLabel: 'The site', caption: maps.region ? 'About ' + maps.region.widthMi + ' mi across' : '' });
  y = heading(s, 6.86, 1.16, 6.11, 'Market'); y = block(s, 6.86, y, 6.11, st.regional.market, 9.5);
  y = heading(s, 6.86, y + 0.04, 6.11, 'Advantages'); y = block(s, 6.86, y, 6.11, st.regional.advantages.length ? st.regional.advantages : ['None read in this study.'], 9.5);
  y = heading(s, 6.86, y + 0.04, 6.11, 'Challenges and considerations'); block(s, 6.86, y, 6.11, st.regional.challenges, 9);

  /* 12. risks and data gaps */
  s = light(ctx, 'Risks and Data Gaps', 'The documentation and diligence a Feasibility 2 is likely to require');
  rows = [[{ text: 'Item', b: true, fill: C.blue, color: C.white }, { text: 'Why it is open', b: true, fill: C.blue, color: C.white }, { text: 'Who produces it', b: true, fill: C.blue, color: C.white }]];
  st.gaps.slice(0, 13).forEach(function (g) { var r = [{ text: g.item, b: true, fill: C.tint }, { text: g.why, fill: C.white }, { text: g.who, fill: C.white }]; r.h = Math.max(0.3, P.textHeight(g.why, 6.9, 8.5) + 0.12); rows.push(r); });
  s.els.push({ t: 'table', x: 0.36, y: 1.16, colW: [2.9, 7.11, 2.6], rows: rows, size: 8.5, border: C.bg, rowH: 0.28 });

  /* ── STRATEGY ── */
  dark(ctx, [{ text: 'Development and Energy Strategy', size: 30 }, { text: 'What is possible, who buys it, how it is monetized, and the off-ramps', size: 13, b: false, color: 'C9CCD1' }]);

  /* 14. what is possible */
  s = light(ctx, 'What Is Possible: Basis of Design');
  labelTable(s, 0.36, 1.16, 12.61, 2.3, [
    { label: 'Battery storage (primary)', paras: bullets([b.words + '. ' + b.reasons.join(' ')].concat(on(b) ? ['Carried forward: ' + (D.key === 'compute' ? 'none; the battery is a no-go on this lot' : batteryWords(D) || 'not sized') + '.' + (held ? ' ' + held : ''), 'Chemistry, enclosure, inverter and the fire-code separation are the maker\'s submittal: ' + TODO_LC + ' with the EPC.'] : [])) },
    { label: 'Compute', paras: bullets([c.words + '. ' + c.reasons.join(' ')].concat(c.unitItKw ? ['Units considered: ' + st.floors.podsItKw.map(n0).join(', ') + ' kW of IT, air-cooled, PUE ' + st.floors.pue + ' as a conservative figure.', 'Chip, density and cooling are the unit maker\'s sheet: ' + TODO_LC + '.'] : [])) },
    { label: 'Battery and compute together', paras: bullets([t.words + '. ' + t.reasons.join(' ')]) },
    { label: 'On-site generation', paras: bullets([F.gasRead ? (F.gas && F.gas.length ? 'Natural gas: the nearest mapped pipeline is ' + F.gas[0].mi + ' mi away; see the Power Story.' : 'Natural gas: no pipeline is mapped near the site; see the Power Story.') : 'Natural gas was not read.', 'Solar on the roof or the lot is not sized in this study: ' + TODO_LC + ' if the host wants it.']) },
    { label: 'What moves the answer', paras: bullets(['The utility\'s confirmed capacity (up or down), a service upgrade, and a carrier\'s fiber quote.']) }], { size: 9.5, maxH: 5.8, minRow: 0.5 });

  /* 15. buyers */
  s = light(ctx, 'Buyers, End Users and Customers', 'Who they would be, and why');
  rows = [[{ text: 'Asset', b: true, fill: C.blue, color: C.white }, { text: 'Buyer or customer', b: true, fill: C.blue, color: C.white }, { text: 'Why this site', b: true, fill: C.blue, color: C.white }, { text: 'Status', b: true, fill: C.blue, color: C.white }]];
  /* the battery's own figure: the side it is judged on (feasibility.js powerOf); a study written before that word carries the storage figure */
  var battKw = F.batteryKw != null ? F.batteryKw : F.storageKw;
  var why = (F.utility ? 'On ' + F.utility + '\'s system' : 'On the serving utility\'s system') + (F.market ? ' in ' + F.market : '') + (battKw != null ? ', with ' + kw(battKw) + (F.sizedOn === 'load' ? ' of published load capacity' : ' of published room') : '') + '.';
  [['Battery', 'The ' + st.program.name + ' program', 'The battery is enrolled as the program\'s asset. ' + why, 'The contract is the program\'s own; its terms are not restated here'],
    ['Battery', 'The site host', 'A battery behind the host\'s meter under the site host agreement: ' + (st.incentives && st.incentives.ownBill ? 'savings on the host\'s own peak charges, ' : '') + 'rent for the pad, and resilience where the design allows.', TODO + ': the host\'s answer to the draft agreement'],
    ['Compute', best ? best.who : 'No typology fits the published capacity', c.unitItKw ? 'Power that is already built: ' + n0(c.unitItKw) + ' kW of IT without a new substation' + (F.fiber && F.fiber.verdict === 'likely' ? ', with fiber likely.' : ', subject to fiber.') : c.words + '.', TODO + ': named offtakers and a letter of interest'],
    ['The developed site', 'An owner-operator or infrastructure investor', 'A site that is controlled, permitted and has the utility\'s approval can be sold at notice to proceed instead of built.', TODO + ': the exit case']].forEach(function (r0) {
    var r = [{ text: r0[0], b: true, fill: C.tint }, { text: r0[1], b: true, fill: C.white }, { text: r0[2], fill: C.white }, { text: r0[3], fill: C.white, color: C.mute }]; r.h = Math.max(0.5, P.textHeight(r0[2], 4.9, 9.5) + 0.16); rows.push(r);
  });
  s.els.push({ t: 'table', x: 0.36, y: 1.16, colW: [1.7, 3.0, 5.1, 2.81], rows: rows, size: 9.5, border: C.bg, rowH: 0.32 });

  /* 16. monetisation and off-ramps */
  s = light(ctx, 'Monetization Model and Off-ramps');
  y = heading(s, 0.36, 1.2, 6.2, 'The model this study recommends');
  block(s, 0.36, y, 6.2, [
    (held ? held + ' Then: ' : '') + (D.key === 'compute' ? 'A compute-only site: the battery, the primary case, is a no-go on this lot.' : D.key === 'none' ? 'No model is recommended: ' + st.recommendation.text : 'Own and operate the battery on the host\'s pad under the site host agreement, enrolled in the ' + st.program.name + ' program. Its revenue is the program\'s; its tax benefits are the tax model\'s (a step on the site\'s pipeline).'),
    D.computeItKw != null ? 'Lease the compute capacity (' + n0(D.computeItKw) + ' kW of IT) to an offtaker under contract. Contracted capacity, not spot, is what a lender reads.' : 'Compute is not in the recommended case.',
    'The battery and the compute unit are separate assets with separate customers on the one site: either can proceed, be financed or be sold without the other.',
    TODO + ': the revenue per kW, the pro forma and the capital stack. No revenue figure is stated in this deck because none has been read.'], 10);
  y = heading(s, 6.77, 1.2, 6.2, 'Off-ramps', C.red);
  block(s, 6.77, y, 6.2, (noFit ? ['The lot is confirmed and no enclosure fits it: stop before anything else is spent.'] : []).concat([
    'The utility confirms less than the floor (' + kw(st.floors.bessKw) + ' for the battery): stop before any interconnection fee is paid.',
    'No carrier quotes fiber: drop compute and carry the battery alone.',
    'The planning department answers that the use is not permitted and no variance is practical: stop.',
    'The host does not sign the site host agreement: stop; the diligence stays in the data room.',
    'At notice to proceed: build, or sell the permitted, approved site.',
    'Each off-ramp sits at the end of a tranche (see Next Steps), so no tranche is spent before the answer that justifies it.']), 10);

  /* 16b. what the state pays a battery (state-storage.js's own words; New Jersey, 2027-01-01). Only where the state has a record. The published
     rate and what decides it, never a figure for the site: this deck states no revenue. */
  if (st.incentives) {
    s = light(ctx, st.incentives.title, 'Read ' + st.incentives.readWords + '. Programs change: confirm each before it is relied on');
    labelTable(s, 0.36, 1.16, 12.61, 3.1, [{ label: 'This battery', tint: C.gtint, paras: [{ text: st.incentives.brief, b: true }] }].concat(st.incentives.programs.map(function (x) {
      return { label: x.name, paras: [{ text: x.status + '. ' + x.pays + '.', b: true }].concat(x.id === st.incentives.programs[0].id ? st.incentives.conditions.slice(0, 2).map(function (c) { return { text: c }; }) : [{ text: x.words }]).concat([{ text: 'Source: ' + x.ref, color: C.mute }]) };
    })).concat(st.incentives.next.length ? [{ label: 'What to do next', paras: bullets(st.incentives.next) }] : []), { size: 9.5, maxH: 5.8, minRow: 0.4 });
  }

  /* ── POWER STORY ── */
  dark(ctx, [{ text: 'Power Story', size: 30 }, { text: 'What the grid shows, what is possible, and the load ramp for the utility', size: 13, b: false, color: 'C9CCD1' }]);

  /* 18. the grid */
  s = light(ctx, 'Power Story: What the Grid Shows', F.utility || '');
  var kpBatt = F.batteryKw != null ? F.batteryKw : F.storageKw;
  /* a battery judged on the load side shares that side with new load, so the two tiles are the load side and the generation side */
  var kp = [F.sizedOn === 'load' ? ['Load side: battery and new load', kpBatt != null ? kw(kpBatt) : 'Not read'] : ['Free for storage', kpBatt != null ? kw(kpBatt) : 'Not read'],
    F.sizedOn === 'load' ? ['Generation side', F.genKw != null ? kw(F.genKw) : 'Not read'] : ['Free for new load', F.loadKw != null ? kw(F.loadKw) : 'Not read'], ['Nearest substation', F.substation ? (F.substation.kv != null ? F.substation.kv + ' kV · ' : '') + (F.substation.distanceMi != null ? F.substation.distanceMi + ' mi' : '') : 'Not read'], ['Wholesale market', F.market || 'Not read']];
  kp.forEach(function (k, i) { s.els.push({ t: 'text', x: 0.36 + i * 3.18, y: 1.2, w: 3.07, h: 0.95, fill: C.white, line: C.rule, inset: 0.14, valign: 'middle', paras: [{ text: k[0].toUpperCase(), size: 8, b: true, color: C.mute, after: 3 }, { text: k[1], size: 18, b: true, color: k[1] === 'Not read' ? C.faint : C.ink }] }); });
  var pw = st.infra[0];
  y = heading(s, 0.36, 2.32, 6.2, 'The reading'); block(s, 0.36, y, 6.2, pw.points, 9.5);
  y = heading(s, 6.77, 2.32, 6.2, brand + ' recommendations');
  block(s, 6.77, y, 6.2, (noFit ? [st.recommendation.ask] : []).concat([
    'File the owner\'s letter of authorization and ask ' + (F.utility || 'the utility') + ' for a pre-application report on this circuit: it turns a published figure into the utility\'s own.',
    D.batteryKw != null ? 'Apply for the battery first (' + batteryWords(D) + '): it is the primary case and the smaller ask.' : 'Do not apply until the circuit\'s free capacity is read.',
    D.computeMeterKw != null ? 'Name the compute load (' + kw(D.computeMeterKw) + ' at the meter) in the same conversation, so the utility studies the site once.' : 'Leave compute out of the application.',
    'Ask what the next service size up would cost and how long it takes: it is the difference between this site\'s typology and the next.',
    'Collect the meter photo, the one-line and twelve months of bills from the host before the application.']), 9.5);
  note(s, 0.36, 6.3, 12.61, 'Capacity is ' + (F.capacityFrom || 'not read') + '. Published and screened, never confirmed: the utility confirms how much power, and by when. Its study is unlikely to be in hand inside a Feasibility 1.');

  /* 19. natural gas */
  s = light(ctx, 'Power Story: Natural Gas Feasibility', 'What is possible');
  var needKw = D.computeMeterKw != null ? D.computeMeterKw : (c.meterKw || null), mmbtu = needKw != null ? Math.round(needKw * 24 * GAS.heatRateBtuPerKwh / 1e6 * 10) / 10 : null;
  labelTable(s, 0.36, 1.16, 12.61, 2.3, [
    { label: 'Pipelines mapped', paras: bullets(st.infra[2].points) },
    { label: 'What it would take', paras: bullets(needKw != null ? ['To carry the compute unit (' + kw(needKw) + ' at the meter) on gas generation around the clock: about ' + mmbtu + ' MMBtu a day, at a planning heat rate of ' + n0(GAS.heatRateBtuPerKwh) + ' Btu per kWh.', 'That is a distribution-pressure service, the local gas utility\'s to quote, not a transmission tap.'] : ['No compute unit is sized on this site, so no gas demand is quantified.']) },
    { label: 'What is possible', paras: bullets(['At this size the grid is the power source: the published capacity carries the recommended case without generation.', 'Gas generation is an option only if the utility\'s study returns less than the case needs, or a larger typology is pursued; air permitting and noise then join the permitting plan.']) },
    { label: 'Open', paras: bullets([TODO + ': the gas utility\'s main, pressure and capacity at the lot line, and an air-permit screen, only if generation is pursued.']) }], { size: 10, maxH: 5.8, minRow: 0.6 });

  /* 20. load ramp */
  s = light(ctx, 'Power Story: Preliminary Load Ramp', 'For the utility application; planning dates');
  rows = [['Phase', 'What is energized', 'Load added', 'Cumulative', 'Of the published free load', 'Ready for service (planning)'].map(function (h) { return { text: h, b: true, fill: C.blue, color: C.white }; })];
  ramp.steps.forEach(function (r0) { var r = [{ text: r0.phase, b: true, fill: C.tint }, { paras: [{ text: r0.what, b: true }, { text: r0.note, color: C.mute }], fill: C.white }, { text: kw(r0.addKw), fill: C.white }, { text: kw(r0.cumKw), b: true, fill: C.white }, { text: r0.share != null ? r0.share + '%' : 'Not read', fill: C.white, color: r0.share != null && r0.share > 100 ? C.red : C.ink }, { text: r0.weeks + ' from a go decision', fill: C.white }]; r.h = 0.52; rows.push(r); });
  if (!ramp.steps.length) { var r1 = [{ text: 'No load ramp', b: true, fill: C.tint }, { text: 'No case is carried forward: ' + st.recommendation.text, fill: C.white }, '', '', '', '']; r1.h = 0.52; rows.push(r1); }
  var last = [{ text: 'Later', b: true, fill: C.tint }, { paras: [{ text: 'Expansion on a larger service', b: true }, { text: 'Only after the utility\'s study; not quantified here', color: C.mute }], fill: C.white }, { text: TODO, fill: C.white, color: C.mute }, '', '', { text: 'The utility\'s date', fill: C.white, color: C.mute }]; last.h = 0.52; rows.push(last);
  s.els.push({ t: 'table', x: 0.36, y: 1.16, colW: [1.0, 4.4, 1.3, 1.3, 2.01, 2.6], rows: rows, size: 9.5, border: C.bg, rowH: 0.32 });
  /* the ramp, drawn: cumulative load by phase against the published free load */
  var cy = 1.16 + 0.32 + (rows.length - 1) * 0.52 + 0.3, ch = 6.2 - cy - 0.35, cx = 1.4, cw = 8.2, top = Math.max(ramp.freeKw || 0, ramp.totalKw || 0) * 1.15 || 1;
  if (ramp.steps.length && ch > 1) {
    s.els.push({ t: 'line', x1: cx, y1: cy + ch, x2: cx + cw, y2: cy + ch, color: C.mute, w: 1 });
    ramp.steps.forEach(function (r0, i) {
      var bw = 1.6, bx2 = cx + 0.6 + i * 2.6, bh = Math.max(0.04, r0.cumKw / top * ch), prev = (r0.cumKw - r0.addKw) / top * ch;
      if (prev > 0.01) s.els.push({ t: 'rect', x: bx2, y: cy + ch - prev, w: bw, h: prev, fill: C.tint });
      s.els.push({ t: 'rect', x: bx2, y: cy + ch - bh, w: bw, h: bh - prev, fill: i === 0 ? C.amber : C.blue });
      s.els.push({ t: 'text', x: bx2 - 0.4, y: cy + ch - bh - 0.27, w: bw + 0.8, h: 0.25, inset: 0, paras: [{ text: kw(r0.cumKw), size: 9.5, b: true, align: 'center' }] });
      s.els.push({ t: 'text', x: bx2 - 0.4, y: cy + ch + 0.04, w: bw + 0.8, h: 0.25, inset: 0, paras: [{ text: r0.phase + ' · ' + r0.weeks.toLowerCase(), size: 8.5, color: C.mute, align: 'center' }] });
    });
    if (ramp.freeKw) { var fy = cy + ch - ramp.freeKw / top * ch; s.els.push({ t: 'line', x1: cx, y1: fy, x2: cx + cw, y2: fy, color: C.red, w: 1.25, dash: true }); s.els.push({ t: 'text', x: cx + cw + 0.08, y: fy - 0.13, w: 3.0, h: 0.26, inset: 0, paras: [{ text: 'Published free load: ' + kw(ramp.freeKw), size: 9, b: true, color: C.red }] }); }
  }
  note(s, 0.36, 6.3, 12.61, (held ? held + ' ' : '') + 'The ramp matches the capacity identified on the test fit. Weeks are planning assumptions from a go decision, for the application\'s requested in-service dates; the utility\'s study sets the real ones.');

  /* ── SCHEDULE ── */
  dark(ctx, [{ text: 'Preliminary Development Schedule', size: 30 }, { text: 'The permitting plan and sequence, and the path to power', size: 13, b: false, color: 'C9CCD1' }]);

  /* 22. permitting */
  s = light(ctx, 'Permitting Plan and Sequence', place);
  /* who the authority is, and how sure that is, in the review's own words: one answer, never a second one here */
  var ahjRow = st.review.filter(function (r) { return r.label === 'AHJ(s)'; })[0], ahj = sec(st, 'ahj'), prm = (F.permits || []).slice(0, 5).map(function (o) { return o.label + ': ' + o.need; });
  labelTable(s, 0.36, 1.16, 12.61, 2.3, [
    { label: 'Authorities', paras: [{ text: ahjRow.value }, { text: ahjRow.note, color: C.mute }] },
    { label: 'Zoning today', paras: [{ text: (F.zoning || 'Not read') + '. Whether a battery or a compute unit is a permitted use there is the planning department\'s written answer.' + (F.stateUse ? ' ' + F.stateUse + '.' : '') }] },
    { label: 'Reported measures', paras: bullets(ahj.rows.filter(function (r) { return /^Reported/.test(r.label) && r.value !== 'Not read'; }).map(function (r) { var nt = r.note && r.note.length > 170 ? r.note.slice(0, 168).replace(/\s+\S*$/, '') + '…' : r.note; return r.label.replace('Reported l', 'L').replace('Reported s', 'S') + ': ' + r.value + (nt ? '. ' + nt : ''); }).slice(0, 4).concat(ahj.rows.some(function (r) { return /^Reported/.test(r.label) && r.value !== 'Not read'; }) ? [] : ['The zoning and legislation tracker holds nothing read for this place.'])) },
    { label: 'Sequence', paras: ['1. Zoning verification letter from the planning department (use, setbacks, screening).', '2. If the use is not by right: a special or conditional use, or a variance, with its hearing.', '3. Fire: the battery\'s code review with the fire marshal, on the maker\'s test data.', '4. Building and electrical permits on the stamped drawings.', '5. The utility\'s interconnection approval, in parallel from step 1.', '6. Inspections, the utility\'s witness test and permission to operate.'] },
    { label: 'Still to produce', paras: prm.length ? bullets(prm) : bullets(['The checklists in the appendix list every open item.']) }], { size: 9, maxH: 5.8, minRow: 0.4 });

  /* 23. path to power */
  s = light(ctx, 'Path to Power: First and Last kW Ready for Service', 'Weeks from a go decision · planning assumptions');
  var plan = PLAN.filter(function (p) { return !p.compute || D.computeItKw != null; }), maxW = 80, gx = 5.6, gw = 7.2, gy = 1.45, rh = 0.355, tc = { site: C.mute, power: C.blue, permit: C.purple };
  for (var wk = 0; wk <= maxW; wk += 10) { var lx = gx + wk / maxW * gw; s.els.push({ t: 'line', x1: lx, y1: gy - 0.05, x2: lx, y2: gy + plan.length * rh, color: C.rule, w: 0.5 }); s.els.push({ t: 'text', x: lx - 0.3, y: gy - 0.3, w: 0.6, h: 0.22, inset: 0, paras: [{ text: String(wk), size: 8, color: C.mute, align: 'center' }] }); }
  plan.forEach(function (p, i) {
    var ry = gy + i * rh;
    s.els.push({ t: 'text', x: 0.36, y: ry, w: 5.15, h: rh, inset: 0.04, valign: 'middle', paras: [{ text: p.label, size: 9, b: /^rfs/.test(p.key) }] });
    s.els.push({ t: 'rect', x: gx + p.from / maxW * gw, y: ry + 0.09, w: Math.max(0.08, (p.to - p.from) / maxW * gw), h: rh - 0.18, fill: /^rfs/.test(p.key) ? C.green : tc[p.track], name: p.label });
  });
  var rb = PLAN.filter(function (p) { return p.key === 'rfsBess'; })[0], rc = PLAN.filter(function (p) { return p.key === 'rfsCompute'; })[0];
  y = gy + plan.length * rh + 0.2;
  block(s, 0.36, y, 12.61, [
    D.batteryKw != null ? 'First kW ready for service: the battery, weeks ' + rb.from + ' to ' + rb.to + ' from a go decision.' : 'No battery is carried forward, so the first kW is the compute unit\'s.',
    D.computeItKw != null ? 'Last kW ready for service: the compute unit, weeks ' + rc.from + ' to ' + rc.to + '.' : 'Last kW ready for service: the battery\'s own date; no compute unit is carried forward.',
    'The path to power runs through the utility: its pre-application report, then its interconnection study and approval. Those two bars set every date after them.',
    'The site\'s pipeline tracks the same path in ' + PIPE.STEPS.length + ' steps, from "' + PIPE.STEPS[0].label + '" to "' + PIPE.STEPS[PIPE.STEPS.length - 1].label + '".'], 9.5);
  note(s, 0.36, 6.3, 12.61, (held ? held + ' ' : '') + 'Every bar is a planning assumption for the team to edit. The utility\'s and the authority\'s own dates replace them as they arrive; none is a commitment.');

  /* ── GO / NO-GO ── */
  dark(ctx, [{ text: 'Go / No-go', size: 30 }, { text: 'The business case, the next steps and the data room', size: 13, b: false, color: 'C9CCD1' }]);

  /* 25. business case and tranches */
  s = light(ctx, 'Business Case, Next Steps and Investment Tranches');
  var tn2 = tone(st.recommendation.decision);
  s.els.push({ t: 'text', x: 0.36, y: 1.2, w: 12.61, h: 0.8, fill: tn2.tint, inset: 0.16, valign: 'middle', paras: [{ text: st.recommendation.words, size: 15, b: true, color: tn2.ink, after: 2 }, { text: st.recommendation.text, size: 10.5 }] });
  var costs = sec(st, 'costs').rows.filter(function (r) { return r.value !== 'Not read'; }), costLine = costs.length ? costs.map(function (r) { return r.label + ': ' + r.value; }).join(' · ') : '';
  rows = [['Tranche', 'What it buys', 'The answer it returns', 'Off-ramp', 'Budget'].map(function (h) { return { text: h, b: true, fill: C.blue, color: C.white }; })];
  [['0 · Feasibility 1', 'This study: the readings, the test fit, the power story', st.recommendation.words, 'No-go here costs nothing further', 'Spent'],
    ['1 · Feasibility 2', 'Pre-application report, survey and title, Phase I ESA, zoning verification, the carrier\'s quote, the host agreement', 'Confirmed capacity, a buildable pad, a permitted use, fiber or not', 'Capacity under the floor, use not permitted, no host: stop', TODO],
    ['2 · Development', 'Interconnection application and study deposit, design to permit drawings, permits', 'The utility\'s approval and cost, permits in hand', 'The study\'s upgrade cost breaks the case: stop or sell', TODO],
    ['3 · Notice to proceed', 'Procurement, construction, commissioning, program enrollment', 'First and last kW ready for service', 'Build, or sell the approved site', costLine || TODO]].forEach(function (r0) {
    var r = [{ text: r0[0], b: true, fill: C.tint }, { text: r0[1], fill: C.white }, { text: r0[2], fill: C.white }, { text: r0[3], fill: C.white }, { text: r0[4], fill: C.white, color: r0[4] === TODO ? C.mute : C.ink }]; r.h = Math.max(0.55, P.textHeight(r0[1], 3.5, 9) + 0.14); rows.push(r);
  });
  s.els.push({ t: 'table', x: 0.36, y: 2.15, colW: [1.9, 3.7, 2.8, 2.5, 1.71], rows: rows, size: 9, border: C.bg, rowH: 0.32 });
  note(s, 0.36, 6.3, 12.61, 'Budgets are the team\'s to set. A cost shown on tranche 3 is the figure on the site\'s card (the listing\'s price, or a screening estimate), never a quote. This deck is not marketing material; it is the basis for any that follows a go.');

  /* 26. data room */
  s = light(ctx, 'Data Room Index', 'The living library handed over at the end of the study');
  rows = [['Folder', 'In hand from this study', 'To collect'].map(function (h) { return { text: h, b: true, fill: C.blue, color: C.white }; })];
  function have(k, labels) { return labels.filter(function (l) { return val(st, k, l) !== 'Not read'; }).map(function (l) { return l + ': ' + val(st, k, l); }).join(' · ') || 'Nothing read'; }
  [['01 Site and parcel', have('parcel', ['Parcel number', 'Lot', 'Zoning on the parcel record', 'Owner of record']), 'ALTA survey, title commitment, the deed, site photographs'],
    ['02 Power and utility', have('power', ['Serving utility', 'Circuit', 'Free for a battery', 'Free for new load', 'Generation side']), 'LOA, pre-application report, meter photo, one-line, twelve months of bills, the interconnection application'],
    ['03 Fiber and telecom', have('fiber', ['Outlook', 'Carriers reporting fiber here', 'Nearest mapped route']), 'Carrier requests for information and written quotes'],
    ['04 Water and environmental', have('water', ['Water supplier', 'FEMA flood zone', 'Nearest waterway']), 'Phase I ESA, wetlands review, the FEMA map panel'],
    ['05 Zoning and permitting', have('ahj', ['Municipality', 'County', 'Zoning on the parcel record']), 'Zoning verification letter, the code sections, permit applications'],
    ['06 Commercial', 'The program named: ' + st.program.name, 'Draft and signed site host agreement, the program\'s contract, offtaker letters of interest'],
    ['07 Design and test fit', 'The indicative test fit in this deck', 'The 10% drawing, the makers\' submittals, the EPC\'s price'],
    ['08 Financial', costLine || 'Nothing priced', 'The tax benefits model, the pro forma, the budget by tranche']].forEach(function (r0) {
    var r = [{ text: r0[0], b: true, fill: C.tint }, { text: r0[1], fill: C.white }, { text: r0[2], fill: C.white }]; r.h = Math.max(0.42, P.textHeight(r0[1], 5.3, 9) + 0.14, P.textHeight(r0[2], 4.5, 9) + 0.14); rows.push(r);
  });
  s.els.push({ t: 'table', x: 0.36, y: 1.16, colW: [2.4, 5.5, 4.71], rows: rows, size: 9, border: C.bg, rowH: 0.32 });

  /* appendix: the two checklists, a slide per run of rows */
  var PILL = { pass: ['Pass', C.green, C.gtint], conditional: ['Conditional', C.amber, C.atint], risk: ['Risk', C.red, C.rtint], open: ['Evidence needed', '345B85', 'E7EEF6'], unknown: ['Not read', C.mute, C.grey] };
  [b, c].forEach(function (d) {
    var ck = d.checklist; if (!ck) return;
    var all = [];
    ck.sections.forEach(function (sc) { all.push({ head: sc.name }); sc.items.forEach(function (it) { all.push(it); }); });
    var page = 0, i = 0;
    while (i < all.length) {
      page++;
      var sl = light(ctx, 'Appendix: ' + d.title + ' Checklist' + (page > 1 ? ' (continued)' : ''), page === 1 ? ck.verdict : ''), yy = 1.16, trs = [];
      while (i < all.length) {
        var it = all[i], h, tr;
        if (it.head) { h = 0.27; tr = [{ text: it.head, b: true, fill: C.blue, color: C.white }, { text: '', fill: C.blue }, { text: '', fill: C.blue }]; }
        else { var pl = PILL[it.status] || PILL.unknown, txt = (it.value && it.status !== 'open' && it.status !== 'unknown' ? it.value + '. ' : '') + String(it.note || '').replace(/^Evidence needed:\s*/, ''); h = Math.max(0.27, P.textHeight(txt, 6.9, 8) + 0.13, P.textHeight(it.label, 3.9, 8) + 0.13); tr = [{ text: it.label, fill: C.white }, { text: pl[0], b: true, color: pl[1], fill: pl[2] }, { text: txt, fill: C.white }]; }
        if (yy + h > 6.8 && trs.length) break;
        tr.h = h; trs.push(tr); yy += h; i++;
      }
      sl.els.push({ t: 'table', x: 0.36, y: 1.16, colW: [4.1, 1.4, 7.11], rows: trs, size: 8, border: C.bg, rowH: 0.27 });
    }
  });

  /* the notice in full */
  s = light(ctx, 'Feasibility Disclaimer');
  s.els.push({ t: 'text', x: 0.36, y: 1.3, w: 12.3, h: 4.6, inset: 0.05, paras: [
    { text: st.notice, size: 12, after: 10 }, { text: st.disclaimer, size: 12, after: 10 },
    { text: 'Figures marked planning assumptions are this study\'s own starting points, and boxes marked "' + TODO + '" were not completed when the deck was made. Test fitting at this level is indicative and conservative: directional, not investment grade.', size: 12, after: 10 }]
    .concat(st.notRead.length ? [{ text: 'Not read when this deck was made:', size: 12, b: true, after: 4 }].concat(bullets(st.notRead, 11)) : [])
    /* the credits a source's licence asks for, in the study's own words (api/_lib/osm.js), the address written out:
       a printed slide cannot be clicked */
    .concat((st.credits || []).filter(function (c) { return c && c.words; }).map(function (c) { return { text: 'Data credit. ' + c.words + (c.caveat ? ' ' + c.caveat : ''), size: 10, color: C.faint, after: 4 }; })) });

  return { title: 'Feasibility 1: ' + addr, author: brand, at: st.at, slides: ctx.slides };
}

module.exports = { slides: slides, designOf: designOf, rampOf: rampOf, PLAN: PLAN, TYPOLOGY: TYPOLOGY, GAS: GAS, TODO: TODO };
