/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   pptx.js — a small PowerPoint writer (2026-12-14).

   Tommy, of the Feasibility 1 study: "pull this data and produce a ppt file".
   There is no build step and no package for this, so the file is written
   here: a 16:9 deck of text boxes, rectangles, tables, pictures, outlines
   and lines, zipped with the JSZip already vendored for the screening
   export. Everything a slide carries stays editable in PowerPoint: a
   table is a table, a shape is a shape.

   PURE apart from the zip: build(deck) → Promise<Buffer>.
     deck  = { title, author, slides: [slide] }
     slide = { bg: 'RRGGBB', els: [el], notes }      notes: the slide's speaker notes, a string or a list
                                                      of lines (2026-12-29). A deck with none carries no notes part.
     el    = { t: 'text',  x, y, w, h, paras: [para], fill, line, valign, inset, name }
             { t: 'rect',  x, y, w, h, fill, line, lineW, alpha }
             { t: 'table', x, y, w, colW: [in], rows: [[cell]], rowH }
             { t: 'image', x, y, w, h, data: Buffer, ext: 'jpg' | 'png', crop?: {l,t,r,b} (shares of the picture cut off) }
             { t: 'poly',  x, y, w, h, pts: [[0..1, 0..1]], fill, line, lineW, alpha, name }
             { t: 'line',  x1, y1, x2, y2, color, w, dash }
     para  = { runs: [{ text, b, i, size, color }] | text, bullet, level, align, size, color, b, after }
     cell  = { text | paras, fill, color, b, size, valign }
   Inches throughout; colours are six hex digits without the hash. */
'use strict';

var EMU = 914400, W_IN = 13.333, H_IN = 7.5;
var FONT = 'Arial';

function emu(v) { return Math.round(Number(v || 0) * EMU); }
function esc(s) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function hex(c, d) { c = String(c || '').replace(/^#/, '').toUpperCase(); return /^[0-9A-F]{6}$/.test(c) ? c : (d || '000000'); }
function fillXml(c, alpha) { return c ? '<a:solidFill><a:srgbClr val="' + hex(c) + '">' + (alpha != null && alpha < 1 ? '<a:alpha val="' + Math.round(alpha * 100000) + '"/>' : '') + '</a:srgbClr></a:solidFill>' : '<a:noFill/>'; }
function lineXml(c, w, dash) { return c ? '<a:ln w="' + Math.round((w || 0.75) * 12700) + '"><a:solidFill><a:srgbClr val="' + hex(c) + '"/></a:solidFill>' + (dash ? '<a:prstDash val="dash"/>' : '') + '</a:ln>' : '<a:ln><a:noFill/></a:ln>'; }

function runXml(r, p) {
  var size = r.size || p.size || 12, color = r.color || p.color || '1B1B1B', b = r.b != null ? r.b : p.b, i = r.i != null ? r.i : p.i;
  return '<a:r><a:rPr lang="en-US" sz="' + Math.round(size * 100) + '"' + (b ? ' b="1"' : ' b="0"') + (i ? ' i="1"' : '') + ' dirty="0"><a:solidFill><a:srgbClr val="' + hex(color) + '"/></a:solidFill><a:latin typeface="' + FONT + '"/><a:cs typeface="' + FONT + '"/></a:rPr><a:t>' + esc(r.text) + '</a:t></a:r>';
}
function paraXml(p) {
  if (typeof p === 'string') p = { text: p };
  var runs = p.runs || [{ text: p.text == null ? '' : p.text }], size = p.size || 12, lvl = p.level || 0;
  var ind = p.bullet ? Math.round(size * 12700 * 1.1) : 0, mar = ind + lvl * 228600;
  var pPr = '<a:pPr' + (p.align ? ' algn="' + ({ center: 'ctr', right: 'r', left: 'l' }[p.align] || 'l') + '"' : '') + (p.bullet ? ' marL="' + mar + '" indent="-' + ind + '"' : lvl ? ' marL="' + mar + '"' : '') + '>' +
    '<a:lnSpc><a:spcPct val="' + Math.round((p.leading || 1) * 100000) + '"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="' + Math.round((p.after != null ? p.after : 4) * 100) + '"/></a:spcAft>' +
    (p.bullet ? '<a:buClr><a:srgbClr val="' + hex(p.color || (runs[0] && runs[0].color) || '1B1B1B') + '"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="&#8226;"/>' : '<a:buNone/>') + '</a:pPr>';
  return '<a:p>' + pPr + runs.filter(function (r) { return r === undefined || (typeof r === 'string' ? r : r && r.text) !== ''; }).map(function (r) { return runXml(typeof r === 'string' ? { text: r } : r, p); }).join('') + '<a:endParaRPr lang="en-US" sz="' + Math.round(size * 100) + '" dirty="0"/></a:p>';
}
function bodyXml(el, tag) {
  var ins = el.inset != null ? el.inset : 0.08, paras = el.paras && el.paras.length ? el.paras : [{ text: el.text == null ? '' : el.text, size: el.size, color: el.color, b: el.b }];
  return '<' + tag + '><a:bodyPr wrap="square" lIns="' + emu(ins) + '" tIns="' + emu(ins * 0.6) + '" rIns="' + emu(ins) + '" bIns="' + emu(ins * 0.6) + '" anchor="' + ({ middle: 'ctr', bottom: 'b' }[el.valign] || 't') + '" rtlCol="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>' + paras.map(paraXml).join('') + '</' + tag + '>';
}
function xfrm(x, y, w, h, flip) { return '<a:xfrm' + (flip || '') + '><a:off x="' + emu(x) + '" y="' + emu(y) + '"/><a:ext cx="' + Math.max(0, emu(w)) + '" cy="' + Math.max(0, emu(h)) + '"/></a:xfrm>'; }
function nv(id, name, txBox) { return '<p:nvSpPr><p:cNvPr id="' + id + '" name="' + esc(name) + '"/><p:cNvSpPr' + (txBox ? ' txBox="1"' : '') + '/><p:nvPr/></p:nvSpPr>'; }

function elXml(el, id, rels) {
  if (el.t === 'text') return '<p:sp>' + nv(id, el.name || 'Text ' + id, !el.fill && !el.line) + '<p:spPr>' + xfrm(el.x, el.y, el.w, el.h) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' + fillXml(el.fill) + lineXml(el.line, el.lineW) + '</p:spPr>' + bodyXml(el, 'p:txBody') + '</p:sp>';
  if (el.t === 'rect') return '<p:sp>' + nv(id, el.name || 'Shape ' + id) + '<p:spPr>' + xfrm(el.x, el.y, el.w, el.h) + '<a:prstGeom prst="' + (el.round ? 'roundRect' : 'rect') + '"><a:avLst/></a:prstGeom>' + fillXml(el.fill, el.alpha) + lineXml(el.line, el.lineW, el.dash) + '</p:spPr>' + bodyXml(el.paras || el.text != null ? el : { paras: [{ text: '' }] }, 'p:txBody') + '</p:sp>';
  if (el.t === 'line') {
    var x = Math.min(el.x1, el.x2), y = Math.min(el.y1, el.y2), fl = ((el.x2 < el.x1) !== (el.y2 < el.y1)) ? ' flipV="1"' : '';
    return '<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="' + id + '" name="Line ' + id + '"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>' + xfrm(x, y, Math.abs(el.x2 - el.x1), Math.abs(el.y2 - el.y1), fl) + '<a:prstGeom prst="line"><a:avLst/></a:prstGeom>' + lineXml(el.color || '1B1B1B', el.w || 1, el.dash) + '</p:spPr></p:cxnSp>';
  }
  if (el.t === 'poly') {
    var K = 100000, pts = (el.pts || []).map(function (p) { return '<a:pt x="' + Math.round(Math.max(0, Math.min(1, p[0])) * K) + '" y="' + Math.round(Math.max(0, Math.min(1, p[1])) * K) + '"/>'; });
    if (pts.length < 3) return '';
    var path = '<a:moveTo>' + pts[0] + '</a:moveTo>' + pts.slice(1).map(function (p) { return '<a:lnTo>' + p + '</a:lnTo>'; }).join('') + '<a:close/>';
    return '<p:sp>' + nv(id, el.name || 'Outline ' + id) + '<p:spPr>' + xfrm(el.x, el.y, el.w, el.h) + '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="' + K + '" h="' + K + '">' + path + '</a:path></a:pathLst></a:custGeom>' + fillXml(el.fill, el.alpha) + lineXml(el.line, el.lineW || 1.5, el.dash) + '</p:spPr></p:sp>';
  }
  if (el.t === 'image') {
    var rid = rels.image(el);
    return '<p:pic><p:nvPicPr><p:cNvPr id="' + id + '" name="' + esc(el.name || 'Picture ' + id) + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="' + rid + '"/>' + (el.crop ? '<a:srcRect' + ['l', 't', 'r', 'b'].map(function (k) { var v = Math.round(Math.max(0, Math.min(0.99, Number(el.crop[k]) || 0)) * 100000); return v ? ' ' + k + '="' + v + '"' : ''; }).join('') + '/>' : '') + '<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + xfrm(el.x, el.y, el.w, el.h) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
  }
  if (el.t === 'table') {
    var cols = el.colW || [], rowH = el.rowH || 0.3, n = cols.length;
    var grid = '<a:tblGrid>' + cols.map(function (c) { return '<a:gridCol w="' + emu(c) + '"/>'; }).join('') + '</a:tblGrid>';
    var rows = (el.rows || []).map(function (r) {
      var cells = []; for (var i = 0; i < n; i++) cells.push(r[i] == null ? { text: '' } : typeof r[i] === 'string' ? { text: r[i] } : r[i]);
      return '<a:tr h="' + emu(r.h || rowH) + '">' + cells.map(function (c) {
        var paras = c.paras || [{ text: c.text, size: c.size || el.size || 10, color: c.color, b: c.b }];
        paras = paras.map(function (p) { p = typeof p === 'string' ? { text: p } : p; return Object.assign({ size: c.size || el.size || 10, color: c.color, b: c.b, after: 2 }, p); });
        var bd = function (side) { return '<a:' + side + ' w="12700"><a:solidFill><a:srgbClr val="' + hex(el.border || 'FFFFFF') + '"/></a:solidFill></a:' + side + '>'; };
        return '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>' + paras.map(paraXml).join('') + '</a:txBody><a:tcPr marL="' + emu(0.09) + '" marR="' + emu(0.09) + '" marT="' + emu(0.05) + '" marB="' + emu(0.05) + '" anchor="' + ({ middle: 'ctr', bottom: 'b' }[c.valign] || 't') + '">' + bd('lnL') + bd('lnR') + bd('lnT') + bd('lnB') + fillXml(c.fill) + '</a:tcPr></a:tc>';
      }).join('') + '</a:tr>';
    }).join('');
    var total = cols.reduce(function (a, b) { return a + b; }, 0), th = (el.rows || []).reduce(function (a, r) { return a + (r.h || rowH); }, 0);
    return '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="' + esc(el.name || 'Table ' + id) + '"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="' + emu(el.x) + '" y="' + emu(el.y) + '"/><a:ext cx="' + emu(total) + '" cy="' + emu(th) + '"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="0" bandRow="0"/>' + grid + rows + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  }
  return '';
}

var NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
var HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
var REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
var TREE0 = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
var CLRMAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';

function themeXml() {
  var f = function (v) { return '<a:solidFill><a:schemeClr val="phClr">' + (v || '') + '</a:schemeClr></a:solidFill>'; };
  var ln = function (w) { return '<a:ln w="' + w + '" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>'; };
  var c = function (n, v) { return '<a:' + n + '><a:srgbClr val="' + v + '"/></a:' + n + '>'; };
  return HEAD + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Study"><a:themeElements><a:clrScheme name="Study">' +
    '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' + c('dk2', '1B1B1B') + c('lt2', 'FAFAFA') + c('accent1', '3D4EFF') + c('accent2', 'A259E6') + c('accent3', '2E8B5C') + c('accent4', 'C2513C') + c('accent5', 'E0A100') + c('accent6', '5A6978') + c('hlink', '3D4EFF') + c('folHlink', 'A259E6') +
    '</a:clrScheme><a:fontScheme name="Study"><a:majorFont><a:latin typeface="' + FONT + '"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="' + FONT + '"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
    '<a:fmtScheme name="Study"><a:fillStyleLst>' + f() + f() + f() + '</a:fillStyleLst><a:lnStyleLst>' + ln(6350) + ln(12700) + ln(19050) + '</a:lnStyleLst>' +
    '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
    '<a:bgFillStyleLst>' + f() + f() + f() + '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
}
function relsXml(list) { return HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(function (r, i) { return '<Relationship Id="' + (r.id || 'rId' + (i + 1)) + '" Type="' + (r.full || REL + '/' + r.type) + '" Target="' + r.target + '"/>'; }).join('') + '</Relationships>'; }

/* speaker notes: a notes page per slide that has any, on one plain notes master (its own theme part, as PowerPoint writes it) */
function notesLines(n) { return (Array.isArray(n) ? n : n == null || n === '' ? [] : String(n).split('\n')).map(function (x) { return String(x == null ? '' : x); }); }
function notesPh(id, name, type, idx, xf, body) {
  return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + name + '"/><p:cNvSpPr><a:spLocks noGrp="1"' + (type === 'sldImg' ? ' noRot="1" noChangeAspect="1"' : '') + '/></p:cNvSpPr><p:nvPr><p:ph type="' + type + '"' + (idx ? ' idx="' + idx + '"' : '') + '/></p:nvPr></p:nvSpPr>' +
    '<p:spPr>' + (xf ? '<a:xfrm><a:off x="' + xf[0] + '" y="' + xf[1] + '"/><a:ext cx="' + xf[2] + '" cy="' + xf[3] + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' : '') + '</p:spPr>' + (body || '') + '</p:sp>';
}
function notesXml(lines) {
  var paras = lines.map(function (l) { return '<a:p><a:r><a:rPr lang="en-US" dirty="0"/><a:t>' + esc(l) + '</a:t></a:r></a:p>'; }).join('');
  return HEAD + '<p:notes ' + NS + '><p:cSld><p:spTree>' + TREE0 + notesPh(2, 'Slide Image Placeholder 1', 'sldImg') + notesPh(3, 'Notes Placeholder 2', 'body', 1, null, '<p:txBody><a:bodyPr/><a:lstStyle/>' + paras + '</p:txBody>') + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';
}
function notesMasterXml() {
  return HEAD + '<p:notesMaster ' + NS + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + TREE0 +
    notesPh(2, 'Slide Image Placeholder 1', 'sldImg', 2, [685800, 1143000, 5486400, 3086100]) +
    notesPh(3, 'Notes Placeholder 2', 'body', 3, [685800, 4400550, 5486400, 3600450], '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody>') +
    '</p:spTree></p:cSld>' + CLRMAP + '<p:notesStyle><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1200" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="' + FONT + '"/><a:cs typeface="' + FONT + '"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>';
}

function build(deck) {
  var JSZip = require('../../vendor/screening-jszip.min.js');
  var zip = new JSZip(), slides = (deck && deck.slides) || [], media = [], exts = {};
  if (!slides.length) return Promise.reject(new Error('A deck needs at least one slide'));
  var noted = slides.map(function (s) { return notesLines(s && s.notes); }), anyNotes = noted.some(function (n) { return n.length > 0; });
  slides.forEach(function (s, i) {
    var n = i + 1, id = 1, rels = [{ type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }];
    var R = { image: function (el) {
      var ext = el.ext === 'png' ? 'png' : 'jpg', k = media.indexOf(el.data);
      if (k < 0) { media.push(el.data); k = media.length - 1; zip.file('ppt/media/image' + (k + 1) + '.' + ext, el.data); exts[ext] = 1; }
      rels.push({ type: 'image', target: '../media/image' + (k + 1) + '.' + ext }); return 'rId' + rels.length;
    } };
    var body = (s.els || []).map(function (el) { id++; return elXml(el, id, R); }).join('');
    if (noted[i].length) {      /* after the pictures, so their relationship ids stand as they were */
      rels.push({ type: 'notesSlide', target: '../notesSlides/notesSlide' + n + '.xml' });
      zip.file('ppt/notesSlides/notesSlide' + n + '.xml', notesXml(noted[i]));
      zip.file('ppt/notesSlides/_rels/notesSlide' + n + '.xml.rels', relsXml([{ type: 'notesMaster', target: '../notesMasters/notesMaster1.xml' }, { type: 'slide', target: '../slides/slide' + n + '.xml' }]));
    }
    zip.file('ppt/slides/slide' + n + '.xml', HEAD + '<p:sld ' + NS + '><p:cSld><p:bg><p:bgPr>' + fillXml(s.bg || 'FAFAFA') + '<a:effectLst/></p:bgPr></p:bg><p:spTree>' + TREE0 + body + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>');
    zip.file('ppt/slides/_rels/slide' + n + '.xml.rels', relsXml(rels));
  });
  var ct = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    (exts.jpg ? '<Default Extension="jpg" ContentType="image/jpeg"/>' : '') + (exts.png ? '<Default Extension="png" ContentType="image/png"/>' : '') +
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>' +
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>' +
    '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
    slides.map(function (s, i) { return '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'; }).join('') +
    (anyNotes ? '<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      noted.map(function (l, i) { return l.length ? '<Override PartName="/ppt/notesSlides/notesSlide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>' : ''; }).join('') : '') +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';
  zip.file('[Content_Types].xml', ct);
  zip.file('_rels/.rels', relsXml([{ type: 'officeDocument', target: 'ppt/presentation.xml' }, { full: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' }, { type: 'extended-properties', target: 'docProps/app.xml' }]));
  var when = new Date(deck.at || Date.now()).toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file('docProps/core.xml', HEAD + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + esc(deck.title) + '</dc:title><dc:creator>' + esc(deck.author) + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + when + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + when + '</dcterms:modified></cp:coreProperties>');
  zip.file('docProps/app.xml', HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office PowerPoint</Application><Slides>' + slides.length + '</Slides></Properties>');
  /* the notes master's relationship is the last one, so every id a deck without notes carries is unchanged */
  zip.file('ppt/presentation.xml', HEAD + '<p:presentation ' + NS + ' saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
    (anyNotes ? '<p:notesMasterIdLst><p:notesMasterId r:id="rId' + (slides.length + 3) + '"/></p:notesMasterIdLst>' : '') + '<p:sldIdLst>' +
    slides.map(function (s, i) { return '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 3) + '"/>'; }).join('') + '</p:sldIdLst><p:sldSz cx="' + emu(W_IN) + '" cy="' + emu(H_IN) + '"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels', relsXml([{ type: 'slideMaster', target: 'slideMasters/slideMaster1.xml' }, { type: 'theme', target: 'theme/theme1.xml' }].concat(slides.map(function (s, i) { return { type: 'slide', target: 'slides/slide' + (i + 1) + '.xml' }; }), anyNotes ? [{ type: 'notesMaster', target: 'notesMasters/notesMaster1.xml' }] : [])));
  if (anyNotes) {
    zip.file('ppt/notesMasters/notesMaster1.xml', notesMasterXml());
    zip.file('ppt/notesMasters/_rels/notesMaster1.xml.rels', relsXml([{ type: 'theme', target: '../theme/theme2.xml' }]));
    zip.file('ppt/theme/theme2.xml', themeXml());
  }
  zip.file('ppt/theme/theme1.xml', themeXml());
  zip.file('ppt/slideMasters/slideMaster1.xml', HEAD + '<p:sldMaster ' + NS + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + TREE0 + '</p:spTree></p:cSld>' + CLRMAP + '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>');
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', relsXml([{ type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }, { type: 'theme', target: '../theme/theme1.xml' }]));
  zip.file('ppt/slideLayouts/slideLayout1.xml', HEAD + '<p:sldLayout ' + NS + ' type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>' + TREE0 + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>');
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', relsXml([{ type: 'slideMaster', target: '../slideMasters/slideMaster1.xml' }]));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/* how tall a block of text stands, roughly, for laying a slide out: Arial averages a little over half its size a character, and a short estimate lets a table run off its slide */
function textHeight(text, widthIn, size, leading) {
  var per = Math.max(8, Math.floor(widthIn * 72 / (size * 0.56))), lines = 0;
  String(text == null ? '' : text).split('\n').forEach(function (l) { lines += Math.max(1, Math.ceil(l.length / per)); });
  return lines * size * (leading || 1.22) / 72;
}

module.exports = { build: build, textHeight: textHeight, W: W_IN, H: H_IN, FONT: FONT };
