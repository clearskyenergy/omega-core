/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * omega-sha-doc.js — the ONE renderer of a Site Host Agreement.
 *
 * It draws what the server composed (api/_lib/site-host-agreement.js): the
 * letterhead, the cover table with its tick boxes, the recitals, the numbered
 * sections and lettered clauses, the notices table, the two-column signature
 * block, Exhibits A to D, Schedule B-1 (the site plan, line work in feet,
 * north up, with a scale bar) and, once both parties have signed, the
 * signature certificate. Omega Maximus's agreement dialog and the public
 * signing page (agreement.html) both draw through it.
 *
 * Pure rendering: no fetch, no arithmetic on money, no clause wording of its
 * own. Every string the document carries is escaped; nothing in a view is
 * ever written as markup. Until both parties have signed, every page says
 * DRAFT or FOR SIGNATURE across it.
 *
 *   OmegaShaDoc.body(view, opts)       the document's HTML
 *   OmegaShaDoc.document(view, opts)   a whole US-Letter print document
 *   OmegaShaDoc.print(view, opts)      prints it through a hidden frame
 *   OmegaShaDoc.css()                  its styles (scoped to .sha-doc)
 */
(function (root) {
  'use strict';
  var VERSION = 'omega-sha-doc/1', FRAME_ID = 'omega-sha-print';
  var NAVY = '#1B2430', GOLD = '#9E7B3B', INK = '#222222', GREY = '#5A6470', TINT = '#F4F5F7', CREAM = '#FAF8F4';
  var BLANK = '[\u25cf]', BOX_ON = '\u2612', BOX_OFF = '\u2610';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function two(n) { return n < 10 ? '0' + n : String(n); }
  function ms(v) { var n = typeof v === 'number' ? v : Number(v); return isFinite(n) && n > 0 ? n : null; }
  function date(v) { var t = ms(v); if (t == null) return ''; var d = new Date(t); return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + d.getUTCFullYear(); }
  function stamp(v) { var t = ms(v); if (t == null) return ''; var d = new Date(t); return date(t) + ' at ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()) + ' UTC'; }
  /* escaped text with the form's own marks drawn: a blank, a tick box, a
     line to complete by hand */
  function rich(text) {
    var s = esc(text);
    s = s.split(esc(BLANK)).join('<span class="sha-blank">' + esc(BLANK) + '</span>');
    s = s.split(BOX_ON).join('<span class="sha-box sha-on" aria-label="ticked">\u2715</span>');
    s = s.split(BOX_OFF).join('<span class="sha-box" aria-label="not ticked"></span>');
    s = s.replace(/_{12,}/g, '<span class="sha-line"></span>');
    return s;
  }
  function lines(text) { return rich(text).replace(/\n/g, '<br>'); }
  function initials(name) {
    var w = String(name || '').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/), out = '', i;
    for (i = 0; i < w.length && out.length < 3; i++) if (w[i] && !/^(LLC|INC|LP|LLP|CORP|CO|LTD|THE|OF|AND)$/i.test(w[i])) out += w[i].charAt(0).toUpperCase();
    return out;
  }

  /* Every rule is written for the document alone and then put under .sha-doc
     (scoped): the agreement is drawn inside pages that style p, h2 and header
     for themselves (the editor's dialog does), and it has to read the same
     there as on the signer's page and on paper. */
  function scoped(text) {
    return String(text).replace(/([^{}]+)\{([^{}]*)\}/g, function (m, sel, decl) {
      var parts = sel.split(','), i, one;
      for (i = 0; i < parts.length; i++) { one = parts[i].replace(/^\s+|\s+$/g, ''); parts[i] = one.indexOf('.sha-doc') === 0 ? one : '.sha-doc ' + one; }
      return parts.join(',') + '{' + decl + '}';
    });
  }
  function css() {
    var F = 'Calibri,Carlito,"Segoe UI","Helvetica Neue",Arial,sans-serif';
    var print = '.sha-doc{max-width:none;padding:0;background-image:none!important}.sha-wm{display:block;position:fixed;top:42%;left:0;right:0;text-align:center;font:700 92pt Arial,sans-serif;color:rgba(27,36,48,.07);transform:rotate(-28deg);z-index:0;pointer-events:none}.sha-blank{background:none}.sha-tbl tr,.sha-sig,.sha-plan{break-inside:avoid;page-break-inside:avoid}.sha-doc p{orphans:3;widows:3}';
    var narrow = '.sha-doc{padding:18px 14px;font-size:10pt}.sha-tbl td.sha-l{width:38%}.sha-tbl.sha-sig,.sha-tbl.sha-sig tbody,.sha-tbl.sha-sig tr,.sha-tbl.sha-sig td,.sha-tbl.sha-sig th{display:block;width:100%}.sha-tbl.sha-notices td{font-size:9pt}.sha-head{gap:10pt}.sha-name{font-size:13.5pt}.sha-title{font-size:15pt}.sha-line{min-width:70pt}';
    return scoped([
      '.sha-doc{position:relative;box-sizing:border-box;max-width:8.5in;margin:0 auto;background:#fff;color:' + INK + ';font:10.5pt/1.42 ' + F + ';padding:.7in .85in;overflow-wrap:break-word;word-wrap:break-word}',
      '.sha-doc *{box-sizing:border-box}',
      '.sha-doc p{margin:0 0 7pt;padding:0;color:inherit;font-size:inherit;line-height:inherit;text-indent:0}',
      '.sha-doc h1,.sha-doc h2,.sha-doc h3{margin:0;padding:0;font-size:inherit;line-height:inherit;color:inherit}',
      '.sha-head{display:flex;align-items:center;gap:14pt;border-bottom:2.25pt solid ' + GOLD + ';padding-bottom:9pt;margin-bottom:16pt}',
      '.sha-mark{flex:0 0 auto;width:46pt;height:46pt;background:' + NAVY + ';color:#fff;border-bottom:3pt solid ' + GOLD + ';display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15pt;letter-spacing:.5pt}',
      '.sha-name{font-weight:700;font-size:16pt;line-height:1.15;color:' + NAVY + ';letter-spacing:.4pt}',
      '.sha-tag,.sha-contact{font-size:8.5pt;color:' + GREY + ';line-height:1.35}',
      '.sha-title{margin:0;text-align:center;font-size:18pt;font-weight:700;color:' + NAVY + ';letter-spacing:.6pt}',
      '.sha-subtitle{text-align:center;color:' + GOLD + ';font-size:10.5pt;margin:2pt 0 12pt}',
      '.sha-tbl{width:100%;border-collapse:collapse;margin:0 0 12pt;font-size:9.5pt;table-layout:fixed}',
      '.sha-tbl td,.sha-tbl th{border:.75pt solid #C9CED6;padding:5pt 7pt;vertical-align:top;text-align:left}',
      '.sha-tbl th{background:' + NAVY + ';color:#fff;font-weight:700}',
      '.sha-tbl td.sha-l{background:' + TINT + ';color:' + NAVY + ';font-weight:700;width:34%}',
      '.sha-tbl tr:nth-child(even) td.sha-v{background:' + CREAM + '}',
      '.sha-tbl.sha-two td{width:50%}',
      '.sha-rec{font-size:11pt;font-weight:700;color:' + NAVY + ';margin:10pt 0 5pt}',
      '.sha-recital{margin-left:11pt}',
      '.sha-sec{font-size:11.5pt;font-weight:700;color:' + NAVY + ';border-bottom:.75pt solid #C9CED6;padding-bottom:2pt;margin:13pt 0 6pt;break-after:avoid;page-break-after:avoid}',
      '.sha-sec .sha-n{color:' + GOLD + ';margin-right:6pt}',
      '.sha-clause{padding-left:20pt;text-indent:-20pt}',
      '.sha-clause .sha-subline,.sha-p .sha-subline{display:block;text-indent:0;margin:3pt 0 0 14pt}',
      '.sha-def{margin-left:18pt}',
      '.sha-lead{font-weight:700;color:' + NAVY + '}',
      '.sha-changed{background:linear-gradient(to right,' + GOLD + ' 0,' + GOLD + ' 2pt,transparent 2pt);background-repeat:no-repeat}',
      '.sha-witness{font-weight:700;color:' + NAVY + ';font-size:10pt;margin-top:12pt}',
      '.sha-blank{background:#FFF3BF;border-radius:2pt;padding:0 1pt}',
      '.sha-box{display:inline-block;width:8.5pt;height:8.5pt;border:.9pt solid ' + NAVY + ';vertical-align:-1pt;margin-right:1pt;font-size:7.5pt;line-height:7pt;text-align:center;font-weight:700;color:' + NAVY + '}',
      '.sha-box.sha-on{background:#E8ECF2}',
      '.sha-line{display:inline-block;min-width:130pt;border-bottom:.75pt solid ' + INK + ';height:11pt;vertical-align:baseline}',
      '.sha-sig td{height:auto}',
      '.sha-sig .sha-row{display:flex;align-items:flex-end;gap:6pt;margin:9pt 0 0}',
      '.sha-sig .sha-k{flex:0 0 auto;color:' + GREY + '}',
      '.sha-sig .sha-val{flex:1 1 auto;border-bottom:.75pt solid ' + INK + ';min-height:15pt;padding:0 2pt 1pt}',
      '.sha-sig .sha-script{font-family:"Segoe Script","Brush Script MT","Lucida Handwriting","Apple Chancery","Snell Roundhand",cursive;font-size:17pt;line-height:1.1;color:#10224A}',
      '.sha-sig .sha-pre{color:' + GREY + '}',
      '.sha-sig .sha-esig{font-size:7.5pt;color:' + GREY + ';margin-top:3pt}',
      '.sha-exh{break-before:page;page-break-before:always;margin-top:22pt}',
      '.sha-exh-title{font-size:13pt;font-weight:700;color:' + NAVY + ';border-bottom:.75pt solid #C9CED6;padding-bottom:3pt;margin:0 0 4pt}',
      '.sha-exh-title .sha-n{color:' + GOLD + '}',
      '.sha-note{font-size:9.5pt;color:' + GREY + ';font-style:italic}',
      '.sha-platform{font-size:9pt;color:' + NAVY + ';background:' + CREAM + ';border-left:2.25pt solid ' + GOLD + ';padding:5pt 8pt;margin:0 0 9pt}',
      '.sha-plan{border:.75pt solid #C9CED6;margin:0 0 6pt;background:#fff}',
      '.sha-plan svg{display:block;width:100%;height:auto}',
      '.sha-legend{font-size:8.5pt;color:' + GREY + ';display:flex;flex-wrap:wrap;gap:4pt 14pt;margin:0 0 6pt}',
      '.sha-legend i{display:inline-block;width:14pt;height:8pt;vertical-align:-1pt;margin-right:4pt;border:.75pt solid ' + NAVY + '}',
      '.sha-cert{break-before:page;page-break-before:always;margin-top:22pt}',
      '.sha-cert .sha-fp{font-family:Consolas,"Courier New",monospace;font-size:8.5pt;word-break:break-all}',
      '.sha-foot{margin-top:18pt;padding-top:6pt;border-top:.75pt solid #C9CED6;font-size:8pt;color:' + GREY + ';text-align:center}',
      '.sha-wm{display:none}',
      '.sha-doc.sha-marked{background-repeat:repeat}',
    ].join('\n')) + '\n@media print{' + scoped(print) + '}\n@media screen and (max-width:640px){' + scoped(narrow) + '}';
  }

  /* ── pieces ─────────────────────────────────────────────────────── */
  function clauseHtml(c, cls) {
    var parts = String(c.text == null ? '' : c.text).split('\n'), html = rich(parts[0]), i;
    for (i = 1; i < parts.length; i++) if (parts[i].replace(/\s+/g, '')) html += '<span class="sha-subline">' + rich(parts[i].replace(/^\s+/, '')) + '</span>';
    return '<p class="' + cls + (c.changed ? ' sha-changed' : '') + '" data-clause="' + esc(c.id) + '">' + (c.lead ? '<span class="sha-lead">' + rich(c.lead) + '</span>' : '') + html + '</p>';
  }
  function pairTable(head, rows, cls) {
    var h = '<table class="sha-tbl' + (cls ? ' ' + cls : '') + '">', i;
    if (head) h += '<tr><th>' + rich(head[0]) + '</th><th>' + rich(head[1]) + '</th></tr>';
    for (i = 0; i < rows.length; i++) h += '<tr><td class="sha-l">' + rich(rows[i].label) + '</td><td class="sha-v">' + lines(rows[i].text) + '</td></tr>';
    return h + '</table>';
  }
  function sigCell(sig, printed, labels) {
    function row(k, inner, cls) { return '<div class="sha-row"><span class="sha-k">' + esc(k) + '</span><span class="sha-val' + (cls ? ' ' + cls : '') + '">' + inner + '</span></div>'; }
    var L = labels && labels.length === 4 ? labels : ['By:', 'Printed Name:', 'Title:', 'Date:'];
    if (sig) {
      return row(L[0], esc(sig.signature), 'sha-script') + row(L[1], esc(sig.name)) + row(L[2], esc(sig.title)) + row(L[3], esc(date(sig.at))) +
        '<div class="sha-esig">Signed electronically ' + esc(stamp(sig.at)) + '</div>';
    }
    printed = printed || {};
    return row(L[0], '&nbsp;') + row(L[1], printed.name ? esc(printed.name) : '&nbsp;', 'sha-pre') + row(L[2], printed.title ? esc(printed.title) : '&nbsp;', 'sha-pre') + row(L[3], '&nbsp;');
  }
  function signatureBlock(view) {
    var d = view.document, s = d.signatures || {}, got = view.signatures || {}, heads = s.heads || ['', ''], pr = s.printed || {};
    return '<table class="sha-tbl sha-two sha-sig" data-signatures="1"><tr><th style="background:' + TINT + ';color:' + NAVY + '">' + rich(heads[0]) + '</th><th style="background:' + TINT + ';color:' + NAVY + '">' + rich(heads[1]) + '</th></tr>' +
      '<tr><td data-signer="developer">' + sigCell(got.developer, pr.developer, s.lines) + '</td><td data-signer="host">' + sigCell(got.host, pr.host, s.lines) + '</td></tr></table>';
  }

  /* ── Schedule B-1: the plan ─────────────────────────────────────── */
  function ringPts(flat) {
    var out = [], i;
    if (!flat || !flat.length) return out;
    for (i = 0; i + 1 < flat.length; i += 2) if (isFinite(+flat[i]) && isFinite(+flat[i + 1])) out.push([+flat[i], +flat[i + 1]]);
    return out;
  }
  function boxOf(rings) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, i, k, p;
    for (i = 0; i < rings.length; i++) for (k = 0; k < rings[i].length; k++) {
      p = rings[i][k];
      if (p[0] < b.x0) b.x0 = p[0]; if (p[0] > b.x1) b.x1 = p[0];
      if (p[1] < b.y0) b.y0 = p[1]; if (p[1] > b.y1) b.y1 = p[1];
    }
    return b.x0 === Infinity ? null : b;
  }
  function niceFt(maxFt) {
    var steps = [1, 2, 5], p = 1, best = 1, i, v;
    for (; p <= 100000; p *= 10) for (i = 0; i < 3; i++) { v = steps[i] * p; if (v <= maxFt) best = v; }
    return best;
  }
  function f1(n) { return Math.round(n * 10) / 10; }
  /* one frame of the plan: everything in feet, north up */
  function frame(plan, box, W, H, title, labels) {
    var m = 34, foot = 14, bw = Math.max(box.x1 - box.x0, 1), bh = Math.max(box.y1 - box.y0, 1);
    var s = Math.min((W - 2 * m) / bw, (H - 2 * m - foot) / bh), ox = m + ((W - 2 * m) - bw * s) / 2, top = m + ((H - 2 * m - foot) - bh * s) / 2;
    function X(x) { return f1(ox + (x - box.x0) * s); }
    function Y(y) { return f1(top + (box.y1 - y) * s); }
    function poly(pts, attrs) { var a = [], i; for (i = 0; i < pts.length; i++) a.push(X(pts[i][0]) + ',' + Y(pts[i][1])); return pts.length >= 3 ? '<polygon points="' + a.join(' ') + '" ' + attrs + '/>' : ''; }
    var g = '', i, r, c, lot = ringPts(plan.lot), bar, barPx;
    if (lot.length >= 3) g += poly(lot, 'fill="#FCFBF7" stroke="' + NAVY + '" stroke-width="1.6" stroke-linejoin="round"');
    for (i = 0; i < (plan.buildings || []).length; i++) g += poly(ringPts(plan.buildings[i].r), 'fill="#E3E6EB" stroke="#98A1AD" stroke-width=".8"');
    for (i = 0; i < (plan.fences || []).length; i++) g += poly(ringPts(plan.fences[i].r), 'fill="' + GOLD + '" fill-opacity=".14" stroke="' + GOLD + '" stroke-width="1.4" stroke-dasharray="6 3"');
    for (i = 0; i < (plan.pads || []).length; i++) g += poly(ringPts(plan.pads[i].r), 'fill="#D4D7DC" stroke="#8B929C" stroke-width=".6"');
    /* Units first, then their names on top. A name goes just above its
       unit; where a neighbour's name is already there it goes below, then a
       row further out with a leader, so two names never share space. */
    var names = [], placed = [], LH = 11, FS = 8.5;
    for (i = 0; i < (plan.units || []).length; i++) {
      r = ringPts(plan.units[i].ring);
      g += poly(r, 'fill="' + NAVY + '" fill-opacity=".88" stroke="' + NAVY + '" stroke-width=".6"');
      if (labels && r.length && plan.units[i].label) { c = boxOf([r]); names.push({ t: String(plan.units[i].label), cx: X((c.x0 + c.x1) / 2), top: Y(c.y1), bot: Y(c.y0) }); }
    }
    names.sort(function (p, q) { return p.cx - q.cx; });
    for (i = 0; i < names.length; i++) {
      var nm = names[i], tw = nm.t.length * FS * 0.56 + 6, k, q, hit, lvl, ty = null, lead = false, tries = [];
      for (lvl = 0; lvl < 6; lvl++) { tries.push([nm.top - 3 - lvl * LH, lvl > 0, nm.top]); tries.push([nm.bot + FS + 2 + lvl * LH, lvl > 0, nm.bot]); }
      for (k = 0; k < tries.length && ty == null; k++) {
        if (tries[k][0] - FS < 20 || tries[k][0] > H - 26) continue;
        hit = false;
        for (q = 0; q < placed.length; q++) if (Math.abs(placed[q].x - nm.cx) < (placed[q].w + tw) / 2 && Math.abs(placed[q].y - tries[k][0]) < LH - 1) { hit = true; break; }
        if (!hit) { ty = tries[k][0]; lead = tries[k][1]; if (lead) g += '<line x1="' + nm.cx + '" y1="' + f1(tries[k][2]) + '" x2="' + nm.cx + '" y2="' + f1(ty < tries[k][2] ? ty + 2 : ty - FS) + '" stroke="' + NAVY + '" stroke-width=".6"/>'; }
      }
      if (ty == null) continue;
      placed.push({ x: nm.cx, y: ty, w: tw });
      g += '<text x="' + nm.cx + '" y="' + f1(ty) + '" text-anchor="middle" font-size="' + FS + '" fill="' + NAVY + '" stroke="#fff" stroke-width="2.6" paint-order="stroke" font-family="Arial,sans-serif">' + esc(nm.t) + '</text>';
    }
    bar = niceFt(Math.max(bw, bh) * 0.3); barPx = f1(bar * s);
    /* the lot line never runs through the scale bar, the north arrow or the title */
    g += '<rect x="' + (m - 8) + '" y="' + (H - 32) + '" width="' + f1(barPx + 44) + '" height="26" fill="#fff" fill-opacity=".92"/><rect x="' + (W - 46) + '" y="0" width="34" height="44" fill="#fff" fill-opacity=".92"/>';
    g += '<g font-family="Arial,sans-serif" font-size="9" fill="' + NAVY + '"><rect x="' + m + '" y="' + (H - 15) + '" width="' + barPx + '" height="4" fill="' + NAVY + '"/><text x="' + m + '" y="' + (H - 19) + '">0</text><text x="' + f1(m + barPx) + '" y="' + (H - 19) + '" text-anchor="middle">' + esc(String(bar)) + ' ft</text></g>';
    g += '<g transform="translate(' + (W - 30) + ',30)" fill="' + NAVY + '" font-family="Arial,sans-serif"><polygon points="0,-18 7,6 0,1 -7,6"/><text x="0" y="-22" text-anchor="middle" font-size="11" font-weight="700">N</text></g>';
    if (title) g += '<rect x="' + (m - 6) + '" y="4" width="' + f1(String(title).length * 6.6 + 12) + '" height="17" fill="#fff" fill-opacity=".92"/>';
    if (title) g += '<text x="' + m + '" y="16" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="' + GREY + '">' + esc(title) + '</text>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(title || 'Site plan') + '">' + g + '</svg>';
  }
  function grow(b, by) { return { x0: b.x0 - by, y0: b.y0 - by, x1: b.x1 + by, y1: b.y1 + by }; }
  function plan(p) {
    if (!p || typeof p !== 'object') return '';
    var all = [], near = [], i, lot = ringPts(p.lot), whole, site, small, html = '';
    if (lot.length >= 3) all.push(lot);
    for (i = 0; i < (p.units || []).length; i++) { all.push(ringPts(p.units[i].ring)); near.push(ringPts(p.units[i].ring)); }
    for (i = 0; i < (p.fences || []).length; i++) { all.push(ringPts(p.fences[i].r)); near.push(ringPts(p.fences[i].r)); }
    for (i = 0; i < (p.pads || []).length; i++) { all.push(ringPts(p.pads[i].r)); near.push(ringPts(p.pads[i].r)); }
    whole = boxOf(all); site = boxOf(near);
    if (!whole) return '';
    /* a small yard on a large lot is drawn twice: the lot, then the yard */
    small = site && Math.max(site.x1 - site.x0, site.y1 - site.y0) < 0.4 * Math.max(whole.x1 - whole.x0, whole.y1 - whole.y0);
    html += '<div class="sha-plan" data-plan="property">' + frame(p, whole, 720, small ? 360 : 460, 'PROPERTY', !small) + '</div>';
    if (small) html += '<div class="sha-plan" data-plan="site">' + frame(p, grow(site, Math.max(12, 0.25 * Math.max(site.x1 - site.x0, site.y1 - site.y0))), 720, 380, 'PROJECT SITE (DETAIL)', true) + '</div>';
    html += '<div class="sha-legend"><span><i style="background:#FCFBF7"></i>Lot line</span><span><i style="background:rgba(158,123,59,.2);border:.75pt dashed ' + GOLD + '"></i>Project Site (fenced yard)</span><span><i style="background:' + NAVY + '"></i>Equipment</span><span><i style="background:#D4D7DC;border-color:#8B929C"></i>Concrete pad</span><span><i style="background:#E3E6EB;border-color:#98A1AD"></i>Existing building</span></div>';
    return html;
  }

  /* ── the certificate ────────────────────────────────────────────── */
  var EVENT_WORD = { sent: 'Sent for signature', resent: 'Sent again', signed: 'Signed', executed: 'Signed by both parties' };
  function certificate(c) {
    if (!c) return '';
    var rows = [], i, s, ev = '';
    rows.push({ label: 'Agreement ID:', text: c.id });
    rows.push({ label: 'Completed:', text: stamp(c.executedAt) });
    for (i = 0; i < (c.signers || []).length; i++) {
      s = c.signers[i];
      rows.push({ label: s.roleLabel + ':', text: (s.party ? s.party + '\n' : '') + 'Signed by ' + s.name + (s.title ? ', ' + s.title : '') + '\n' + stamp(s.signedAt) + '\n' + s.via + (s.email ? ': ' + s.email : '') });
    }
    for (i = 0; i < (c.events || []).length; i++) ev += (ev ? '\n' : '') + stamp(c.events[i].at) + '  \u2014  ' + (EVENT_WORD[c.events[i].what] || c.events[i].what) + (c.events[i].role === 'developer' ? ' (Developer)' : c.events[i].role === 'host' ? ' (Site Host)' : '');
    if (ev) rows.push({ label: 'History:', text: ev });
    return '<section class="sha-cert" data-certificate="1"><h2 class="sha-exh-title"><span class="sha-n">SIGNATURE CERTIFICATE</span></h2>' +
      '<p class="sha-note">A record of how this agreement was signed electronically.</p>' +
      pairTable(null, rows) +
      '<table class="sha-tbl"><tr><td class="sha-l">Document fingerprint (' + esc(c.algorithm || 'SHA-256') + '):</td><td class="sha-v sha-fp">' + esc(c.fingerprint) + '</td></tr></table>' +
      '<p class="sha-note">Each signer typed their name, title and signature and agreed to sign electronically. The time, the emailed link or signed-in account used, and the fingerprint of the exact document shown to them were recorded. This certificate is not a notarisation, and no identity document was checked. Exhibit C is completed by hand and Exhibit D, where a utility requires a recordable easement, is signed separately.</p></section>';
  }

  /* ── the document ───────────────────────────────────────────────── */
  /* the word across the page on a screen (a fixed element says it in print) */
  function wmImage(text) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="520" height="420"><text x="260" y="230" text-anchor="middle" transform="rotate(-28 260 210)" font-family="Arial,sans-serif" font-size="60" font-weight="700" fill="#1B2430" fill-opacity="0.055">' + esc(text) + '</text></svg>';
    return 'url(\'data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27') + '\')';
  }
  function markOf(view, opts) {
    if (opts && opts.watermark === false) return '';
    if (opts && typeof opts.watermark === 'string') return opts.watermark;
    if (!view || view.status === 'executed') return '';
    if (view.status === 'out') return 'FOR SIGNATURE';
    if (view.status === 'declined') return 'DECLINED';
    if (view.status === 'voided') return 'VOID';
    return 'DRAFT';
  }
  function body(view, opts) {
    var d = view && view.document, h = '', i, k, sec, x, wm = markOf(view, opts), hd, ini;
    if (!d) return '<div class="sha-doc"><p>This agreement cannot be shown.</p></div>';
    hd = d.header || {}; ini = initials(hd.name);
    h += '<div class="sha-doc' + (wm ? ' sha-marked' : '') + '" data-status="' + esc(view.status || 'draft') + '"' + (wm ? ' style="background-image:' + wmImage(wm) + '"' : '') + '>';
    if (wm) h += '<div class="sha-wm" aria-hidden="true">' + esc(wm) + '</div>';
    h += '<div class="sha-head">' + (ini ? '<div class="sha-mark" aria-hidden="true">' + esc(ini) + '</div>' : '') + '<div><div class="sha-name">' + rich(hd.name) + '</div>' +
      (hd.tagline ? '<div class="sha-tag">' + esc(hd.tagline) + '</div>' : '') +
      (hd.contact && hd.contact.length ? '<div class="sha-contact">' + esc(hd.contact.join('   \u2022   ')) + '</div>' : '') + '</div></div>';
    h += '<h1 class="sha-title">' + esc(d.title) + '</h1><p class="sha-subtitle">' + esc(d.subtitle) + '</p>';
    h += pairTable(null, d.cover || [], 'sha-cover');
    h += clauseHtml(d.opening, 'sha-p');
    h += '<h3 class="sha-rec">' + esc(d.recitals.title) + '</h3>';
    for (i = 0; i < d.recitals.items.length; i++) h += clauseHtml(d.recitals.items[i], 'sha-recital');
    for (i = 0; i < d.sections.length; i++) {
      sec = d.sections[i];
      h += '<h2 class="sha-sec" data-section="' + esc(sec.n) + '"><span class="sha-n">' + esc(sec.n) + '.</span>' + rich(sec.title) + '</h2>';
      for (k = 0; k < sec.clauses.length; k++) {
        x = sec.clauses[k];
        h += clauseHtml(x, /^\d+[a-z]$/.test(x.id) ? 'sha-clause' : /^2d/.test(x.id) ? 'sha-def' : 'sha-p');
      }
      if (sec.notices) h += '<table class="sha-tbl sha-two sha-notices"><tr><th>' + rich(sec.notices.heads[0]) + '</th><th>' + rich(sec.notices.heads[1]) + '</th></tr><tr><td>' + lines(sec.notices.cells[0]) + '</td><td>' + lines(sec.notices.cells[1]) + '</td></tr></table>';
    }
    h += clauseHtml(d.witness, 'sha-witness');
    h += signatureBlock(view);
    for (i = 0; i < d.exhibits.length; i++) {
      x = d.exhibits[i];
      h += '<section class="sha-exh" data-exhibit="' + esc(x.key) + '"><h2 class="sha-exh-title">' + exhibitTitle(x.title) + '</h2>';
      for (k = 0; k < x.paras.length; k++) h += clauseHtml(x.paras[k], x.paras[k].note ? 'sha-note' : 'sha-p');
      if (x.platformNote) h += '<p class="sha-platform" data-bank-note="1">' + esc(x.platformNote) + '</p>';
      h += pairTable(x.head, x.rows) + '</section>';
      if (x.key === 'B' && d.scheduleB1) {
        h += '<section class="sha-exh" data-exhibit="B-1"><h2 class="sha-exh-title">' + exhibitTitle(d.scheduleB1.title) + '</h2><p class="sha-note">' + esc(d.scheduleB1.note) + '</p>' + plan(view.plan) + '</section>';
      }
    }
    h += certificate(view.certificate);
    if (d.footer) h += '<div class="sha-foot">' + esc(d.footer) + '</div>';
    return h + '</div>';
  }
  function exhibitTitle(t) {
    var s = String(t || ''), i = s.indexOf('\u2014');
    return i < 0 ? '<span class="sha-n">' + rich(s) + '</span>' : '<span class="sha-n">' + rich(s.slice(0, i)) + '</span>' + rich(s.slice(i));
  }
  function titleOf(view) {
    var d = (view && view.document) || {}, host = '';
    if (d.cover && d.cover[1] && d.cover[1].text && d.cover[1].text !== BLANK) host = ' \u2014 ' + d.cover[1].text;
    return (d.title ? 'Site Host Agreement' : 'Agreement') + host;
  }
  /* a string inside a CSS "…": no quote, backslash, line break or tag survives */
  function cssStr(s) { return String(s == null ? '' : s).replace(/[\\"<>&\n\r\f]/g, ' ').slice(0, 300); }
  function documentHtml(view, opts) {
    var d = (view && view.document) || {};
    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta name="referrer" content="no-referrer"><title>' + esc(titleOf(view)) + '</title><style>' + css() +
      '@page{size:letter;margin:.85in;@bottom-center{content:"' + cssStr(d.footer) + '   \\2022   Page " counter(page) " of " counter(pages);font:8pt Calibri,Arial,sans-serif;color:' + GREY + '}@top-right{content:"' + cssStr(d.running) + '";font:8pt Calibri,Arial,sans-serif;color:' + GREY + '}}' +
      'html,body{margin:0;padding:0;background:#fff}@media screen{body{background:#E5E7EB;padding:24px 0}}@media print{.sha-foot{display:none}}</style></head><body>' + body(view, opts) + '</body></html>';
  }

  /* ── printing: a hidden frame first, a window if the frame cannot be
     written. It waits for the page and its fonts, never more than a few
     seconds. ── */
  function whenReady(win, go, capMs) {
    var start = new Date().getTime(), fired = false, cap = capMs || 6000;
    function fire() { if (!fired) { fired = true; go(); } }
    function poll() {
      var d = null;
      try { d = win.document; } catch (e) { d = null; }
      if (!d || new Date().getTime() - start > cap) { fire(); return; }
      if (d.readyState !== 'complete') { setTimeout(poll, 80); return; }
      var fonts = d.fonts;
      if (fonts && fonts.ready && typeof fonts.ready.then === 'function') {
        var t = setTimeout(fire, 2500);
        fonts.ready.then(function () { clearTimeout(t); setTimeout(fire, 80); }, function () { clearTimeout(t); fire(); });
      } else setTimeout(fire, 300);
    }
    poll();
  }
  function inWindow(html) {
    var w = null;
    try { w = root.open('', '_blank'); } catch (e) { w = null; }
    if (!w) return false;
    try { w.document.open(); w.document.write(html); w.document.close(); } catch (e) { return false; }
    whenReady(w, function () { try { w.focus(); w.print(); } catch (e) { /* the window is there to print by hand */ } });
    return true;
  }
  function print(view, opts) {
    if (typeof document === 'undefined' || !document.body) return false;
    var html = documentHtml(view, opts), old = document.getElementById(FRAME_ID), fr = document.createElement('iframe'), win;
    function drop() { if (fr.parentNode) fr.parentNode.removeChild(fr); }
    if (old && old.parentNode) old.parentNode.removeChild(old);
    fr.id = FRAME_ID;
    fr.setAttribute('title', 'Site Host Agreement');
    fr.setAttribute('aria-hidden', 'true');
    fr.setAttribute('tabindex', '-1');
    fr.style.cssText = 'position:fixed;left:-12in;top:0;width:8.5in;height:11in;border:0';
    try {
      document.body.appendChild(fr);
      win = fr.contentWindow;
      win.document.open(); win.document.write(html); win.document.close();
    } catch (e) { drop(); return inWindow(html); }
    whenReady(win, function () {
      try { win.onafterprint = function () { setTimeout(drop, 500); }; win.focus(); win.print(); } catch (e) { drop(); inWindow(html); }
    });
    return true;
  }

  var API = { body: body, document: documentHtml, documentHtml: documentHtml, print: print, css: css, plan: plan, certificate: certificate, titleOf: titleOf, esc: esc, date: date, stamp: stamp, VERSION: VERSION };
  if (root) root.OmegaShaDoc = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : null);
