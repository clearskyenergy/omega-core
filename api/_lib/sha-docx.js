/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   sha-docx.js — a Site Host Agreement as a WORD file (2027-01-01).

   Tommy: "the sha needs to be input as a word doc when it comes out of the
   editor so that we can edit if we need to but it legal needs to review it".
   omega-sha-doc.js prints the same view on paper; this writes it as a .docx
   whose every word, blank and table stays editable.

   PURE apart from the zip (the JSZip already vendored): build(view) →
   Promise<Buffer>, on the view site-host-agreement.js composes (previewView,
   senderView). It words nothing of its own but the draft line: a blank stays
   the form's [●], highlighted, and a clause changed from the form carries a
   bar in the margin, so a reviewer finds both. An agreement that is not
   executed says DRAFT on every page. Signatures are never written here: the
   signature lines are blank, and a signed copy is the signing page's. */
'use strict';
var NAVY = '1B2A44', GOLD = '9E7B3B', GREY = '5B6472', TINT = 'EEF1F5', RULE = 'C9CED6';
var PAGE_W = 10080; /* text width in twentieths of a point: 8.5 in less 0.75 in a side */

function esc(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function run(text, o) {
  o = o || {};
  var p = (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') + (o.size ? '<w:sz w:val="' + Math.round(o.size * 2) + '"/><w:szCs w:val="' + Math.round(o.size * 2) + '"/>' : '') + (o.mark ? '<w:highlight w:val="yellow"/>' : '');
  return '<w:r>' + (p ? '<w:rPr>' + p + '</w:rPr>' : '') + String(text == null ? '' : text).split('\n').map(function (t) { return '<w:t xml:space="preserve">' + esc(t) + '</w:t>'; }).join('<w:br/>') + '</w:r>';
}
/* every blank, [●] or a bracketed prompt, is highlighted: it is what is left to fill */
function rich(text, o) {
  return String(text == null ? '' : text).split(/(\[[^\[\]\n]{1,120}\])/).filter(Boolean).map(function (t) { return run(t, /^\[[^\[\]\n]{1,120}\]$/.test(t) ? Object.assign({}, o, { mark: true }) : o); }).join('');
}
function para(inner, o) {
  o = o || {};
  var p = (o.style ? '<w:pStyle w:val="' + o.style + '"/>' : '') + (o.keep ? '<w:keepNext/>' : '') + (o.page ? '<w:pageBreakBefore/>' : '') +
    (o.changed || o.rule ? '<w:pBdr>' + (o.changed ? '<w:left w:val="single" w:sz="18" w:space="6" w:color="' + GOLD + '"/>' : '') + (o.rule ? '<w:bottom w:val="single" w:sz="' + (o.rule === true ? 4 : o.rule) + '" w:space="2" w:color="' + (o.ruleColor || RULE) + '"/>' : '') + '</w:pBdr>' : '') +
    (o.tab ? '<w:tabs><w:tab w:val="right" w:leader="underscore" w:pos="' + o.tab + '"/></w:tabs>' : '') +
    '<w:spacing w:before="' + Math.round((o.before || 0) * 20) + '" w:after="' + Math.round((o.after == null ? 6 : o.after) * 20) + '"/>' +
    (o.left || o.hang ? '<w:ind w:left="' + Math.round((o.left || 0) * 20) + '"' + (o.hang ? ' w:hanging="' + Math.round(o.hang * 20) + '"' : '') + '/>' : '') + (o.align ? '<w:jc w:val="' + o.align + '"/>' : '');
  return '<w:p><w:pPr>' + p + '</w:pPr>' + inner + '</w:p>';
}
function cell(inner, w, fill) { return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + fill + '"/>' : '') + '<w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr>' + inner + '</w:tc>'; }
function table(rows, widths, head) {
  var b = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (k) { return '<w:' + k + ' w:val="single" w:sz="4" w:space="0" w:color="' + RULE + '"/>'; }).join('');
  return '<w:tbl><w:tblPr><w:tblW w:w="' + PAGE_W + '" w:type="dxa"/><w:tblBorders>' + b + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' +
    rows.map(function (r, i) { return '<w:tr><w:trPr><w:cantSplit/>' + (head && !i ? '<w:tblHeader/>' : '') + '</w:trPr>' + r.join('') + '</w:tr>'; }).join('') + '</w:tbl>' + para('', { after: 4 });
}
function pairs(rows, head) {
  var w = [3400, PAGE_W - 3400];
  return table((head ? [head.map(function (h, i) { return cell(para(run(h, { b: true, color: 'FFFFFF', size: 9.5 }), { after: 0 }), w[i], NAVY); })] : []).concat(rows.map(function (r) {
    return [cell(para(rich(r.label, { b: true, color: NAVY, size: 9.5 }), { after: 0 }), w[0], TINT), cell(para(rich(r.text, { size: 9.5 }), { after: 0 }), w[1])];
  })), w, !!head);
}
function halves(a, b, heads) {
  var w = [PAGE_W / 2, PAGE_W / 2];
  return table([heads.map(function (h, i) { return cell(para(rich(h, { b: true, color: NAVY, size: 9.5 }), { after: 0 }), w[i], TINT); }), [cell(a, w[0]), cell(b, w[1])]], w, true);
}
function clause(c, o) { return para((c.lead ? rich(c.lead, { b: true, color: NAVY }) : '') + rich(c.text), Object.assign({ changed: c.changed }, o)); }

/* ── the site plan: shapes, in feet, north up; a shape is a shape in Word too ── */
function ring(flat) { var o = [], i; for (i = 0; flat && i + 1 < flat.length; i += 2) if (isFinite(+flat[i]) && isFinite(+flat[i + 1])) o.push([+flat[i], +flat[i + 1]]); return o.length >= 3 ? o : null; }
function planXml(p, W, H, id) {
  var all = [], put = function (r, fill, line, w, dash, alpha, name) { r = ring(r); if (r) all.push({ r: r, fill: fill, line: line, w: w, dash: dash, alpha: alpha, name: name }); };
  put(p.lot, 'FCFBF7', NAVY, 1.5, false, 1, 'Lot line');
  (p.buildings || []).forEach(function (b) { put(b.r, 'E3E6EB', '98A1AD', 0.75, false, 1, 'Building'); });
  (p.fences || []).forEach(function (b) { put(b.r, GOLD, GOLD, 1.25, true, 0.15, 'Project Site'); });
  (p.pads || []).forEach(function (b) { put(b.r, 'D4D7DC', '8B929C', 0.5, false, 1, 'Pad'); });
  (p.units || []).forEach(function (u) { put(u.ring, NAVY, NAVY, 0.5, false, 0.9, u.label || 'Unit'); });
  if (!all.length) return '';
  var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  all.forEach(function (s) { s.r.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); });
  var k = Math.min(W / Math.max(1, x1 - x0), H / Math.max(1, y1 - y0)), w = Math.max(1, Math.round((x1 - x0) * k)), h = Math.max(1, Math.round((y1 - y0) * k));
  var body = all.map(function (s, i) {
    var a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    var pts = s.r.map(function (q) { var X = Math.round((q[0] - x0) * k), Y = Math.round((y1 - q[1]) * k); a = Math.min(a, X); c = Math.max(c, X); b = Math.min(b, Y); d = Math.max(d, Y); return [X, Y]; });
    var sw = Math.max(1, c - a), sh = Math.max(1, d - b);
    return '<wps:wsp><wps:cNvPr id="' + (id + 1 + i) + '" name="' + esc(s.name) + '"/><wps:cNvSpPr/><wps:spPr><a:xfrm><a:off x="' + a + '" y="' + b + '"/><a:ext cx="' + sw + '" cy="' + sh + '"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="' + sw + '" h="' + sh + '">' +
      pts.map(function (q, j) { return '<a:' + (j ? 'lnTo' : 'moveTo') + '><a:pt x="' + (q[0] - a) + '" y="' + (q[1] - b) + '"/></a:' + (j ? 'lnTo' : 'moveTo') + '>'; }).join('') + '<a:close/></a:path></a:pathLst></a:custGeom><a:solidFill><a:srgbClr val="' + s.fill + '"><a:alpha val="' + Math.round(s.alpha * 100000) + '"/></a:srgbClr></a:solidFill><a:ln w="' + Math.round(s.w * 12700) + '"><a:solidFill><a:srgbClr val="' + s.line + '"/></a:solidFill>' + (s.dash ? '<a:prstDash val="dash"/>' : '') + '</a:ln></wps:spPr><wps:bodyPr/></wps:wsp>';
  }).join('');
  return para('<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + w + '" cy="' + h + '"/><wp:docPr id="' + id + '" name="Site plan" descr="Site plan, line work in feet"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"><wpg:wgp><wpg:cNvGrpSpPr/><wpg:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + w + '" cy="' + h + '"/><a:chOff x="0" y="0"/><a:chExt cx="' + w + '" cy="' + h + '"/></a:xfrm></wpg:grpSpPr>' + body + '</wpg:wgp></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>', { align: 'center', after: 4 });
}

function bodyOf(view) {
  var d = view.document, x = '', s = d.signatures, draft = view.status !== 'executed';
  x += para(run(d.header.name, { b: true, color: NAVY, size: 16 }), { after: 0 });
  if (d.header.tagline) x += para(run(d.header.tagline, { color: GREY, size: 8.5 }), { after: 0 });
  x += para(run(d.header.contact.join('  \u2022  '), { color: GREY, size: 8.5 }), { after: 12, rule: 18, ruleColor: GOLD });
  x += para(run(d.title, { b: true, color: NAVY, size: 18 }), { align: 'center', after: 2, style: 'Title' });
  x += para(run(d.subtitle, { color: GOLD, size: 10.5 }), { align: 'center', after: 8 });
  if (draft) x += para(run('DRAFT for review. Not an offer and not binding on either party until both have signed. Highlighted items are not filled in.', { i: true, color: GREY, size: 9 }), { align: 'center', after: 8 });
  x += pairs(d.cover) + clause(d.opening, {});
  x += para(run(d.recitals.title, { b: true, color: NAVY, size: 11 }), { before: 8, keep: true, style: 'Heading1' }) + d.recitals.items.map(function (c) { return clause(c, { left: 11 }); }).join('');
  d.sections.forEach(function (sec) {
    x += para(run(sec.n + '.  ', { b: true, color: GOLD, size: 11.5 }) + run(sec.title, { b: true, color: NAVY, size: 11.5 }), { before: 11, rule: true, keep: true, style: 'Heading1' });
    sec.clauses.forEach(function (c) { x += clause(c, { left: /^\d+d\d/.test(c.id) ? 18 : 0 }); });
    if (sec.notices) x += halves(para(rich(sec.notices.cells[0], { size: 9.5 }), { after: 0 }), para(rich(sec.notices.cells[1], { size: 9.5 }), { after: 0 }), sec.notices.heads);
  });
  x += para((d.witness.lead ? run(d.witness.lead, { b: true }) : '') + rich(d.witness.text, { b: true, color: NAVY, size: 10 }), { before: 10, keep: true });
  var sig = function (p) { var v = ['', p.name, p.title, '']; return s.lines.map(function (l, i) { return para(run(l + ' ', { size: 9.5, color: GREY }) + (v[i] ? run(v[i], { size: 9.5 }) : '<w:r><w:tab/></w:r>'), { before: 8, after: 0, tab: 4700 }); }).join(''); };
  x += halves(sig(s.printed.developer), sig(s.printed.host), s.heads);
  d.exhibits.forEach(function (e) {
    x += para(run(e.title, { b: true, color: NAVY, size: 13 }), { page: true, rule: true, keep: true, style: 'Heading1' }) + e.paras.map(function (c) { return clause(c, {}); }).join('');
    if (e.platformNote) x += para(rich(e.platformNote, { i: true, color: GREY, size: 9 }));
    if (e.rows.length) x += pairs(e.rows, e.head);
  });
  x += para(run(d.scheduleB1.title, { b: true, color: NAVY, size: 13 }), { page: true, rule: true, keep: true, style: 'Heading1' }) + para(run(d.scheduleB1.note, { i: true, color: GREY, size: 9.5 }));
  if (view.plan) {
    x += planXml(view.plan, 6.6 * 914400, 6.2 * 914400, 100);
    x += para(run('North is up. Lot line: navy outline. Buildings: grey. Project Site: dashed gold, where one is drawn. Equipment: solid navy (' + (view.plan.units || []).length + ').', { color: GREY, size: 8.5 }), { align: 'center' });
  }
  return x;
}

var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"';
var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
function nameOf(view) {
  var f = view.fields || {}, p = (f.property && f.property.address) || f['property.address'] || view.projectName || 'site';
  return ('Site Host Agreement - ' + p + (view.status === 'executed' ? '' : ' - DRAFT')).replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) + '.docx';
}
function build(view) {
  if (!view || !view.document) return Promise.reject(new Error('Nothing to write: the agreement was not composed.'));
  var JSZip = require('../../vendor/screening-jszip.min.js'), zip = new JSZip(), d = view.document, draft = view.status !== 'executed';
  var R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  zip.file('[Content_Types].xml', XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="' + CT + 'document.main+xml"/><Override PartName="/word/styles.xml" ContentType="' + CT + 'styles+xml"/><Override PartName="/word/header1.xml" ContentType="' + CT + 'header+xml"/><Override PartName="/word/footer1.xml" ContentType="' + CT + 'footer+xml"/></Types>');
  zip.file('_rels/.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + 'officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + 'styles" Target="styles.xml"/><Relationship Id="rId2" Type="' + R + 'header" Target="header1.xml"/><Relationship Id="rId3" Type="' + R + 'footer" Target="footer1.xml"/></Relationships>');
  zip.file('word/styles.xml', XML + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>');
  zip.file('word/header1.xml', XML + '<w:hdr ' + NS + '>' + para(run((draft ? 'DRAFT  |  ' : '') + d.running, { color: GREY, size: 8 }), { align: 'right', after: 0 }) + '</w:hdr>');
  var fld = function (k) { return '<w:r><w:rPr><w:color w:val="' + GREY + '"/><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="' + GREY + '"/><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> ' + k + ' </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="' + GREY + '"/><w:sz w:val="16"/></w:rPr><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>'; };
  zip.file('word/footer1.xml', XML + '<w:ftr ' + NS + '>' + para(run(d.footer + '  |  Page ', { color: GREY, size: 8 }) + fld('PAGE') + run(' of ', { color: GREY, size: 8 }) + fld('NUMPAGES'), { align: 'center', after: 0 }) + '</w:ftr>');
  zip.file('word/document.xml', XML + '<w:document ' + NS + '><w:body>' + bodyOf(view) + '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="560" w:footer="560" w:gutter="0"/></w:sectPr></w:body></w:document>');
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
module.exports = { build: build, nameOf: nameOf };
