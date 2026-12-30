#!/usr/bin/env node
/* scripts/host-agreement.js — write one site host agreement for one site, on the tenant's paper.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   The rule is scripts/_lib/host-agreement.js. The agreement (a .docx) and
   every party's details are files on the Mac, never the repository's. This
   reads them, fills the blanks a person typed, and writes a NEW .docx: the
   template is never changed, nobody is mailed and nothing is signed. What
   comes out is a draft for Legal to read.

     node scripts/host-agreement.js --fields
     node scripts/host-agreement.js --template <agreement.docx> --values <values.json> --out <dir>

   values.json: { writtenFor{name,short,attn,email,phone,web}, tenant{name,legalName,short,entityState,entityType,
                  attn,email,phone,web,street,cityStateZip}, site{name}, terms{…the form's fields…} } */
'use strict';
var fs = require('fs'), path = require('path');
var HA = require('./_lib/host-agreement');
function arg(argv, k) { var i = argv.indexOf(k); return i >= 0 && argv[i + 1] != null ? argv[i + 1] : ''; }
function slug(s) { return String(s || '').replace(/[\/\\:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90); }

function build(template, v) {
  var JSZip = require('../vendor/screening-jszip.min.js');
  var from = v.writtenFor || {}, tenant = v.tenant || {}, other = !HA.sameParty(from, tenant);
  return JSZip.loadAsync(template).then(function (zip) {
    var parts = Object.keys(zip.files).filter(function (n) { return /^word\/(document|header\d*|footer\d*)\.xml$/.test(n); });
    if (parts.indexOf('word/document.xml') < 0) throw new Error('That file is not a Word document.');
    var report = { filled: [], unfilled: [], derived: [] };
    return Promise.all(parts.map(function (n) { return zip.file(n).async('string').then(function (xml) { return [n, xml]; }); })).then(function (read) {
      read.forEach(function (p) {
        var xml = p[1];
        if (p[0] === 'word/document.xml') { var r = HA.fill(xml, v.terms, tenant); xml = r.xml; report = r; }
        if (other) { xml = HA.rebrand(xml, from, tenant); if (/header/.test(p[0])) xml = HA.dropPictures(xml); }
        else if (p[0] === 'word/document.xml') xml = HA.legalName(xml, from, tenant);
        zip.file(p[0], xml);
      });
      return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    }).then(function (buf) { return { buffer: buf, filled: report.filled, unfilled: report.unfilled, derived: report.derived, rebranded: other }; });
  });
}

function main(argv) {
  if (argv.indexOf('--fields') >= 0) { process.stdout.write(JSON.stringify({ ok: true, fields: HA.FIELDS }) + '\n'); return Promise.resolve(0); }
  var tpl = arg(argv, '--template'), vals = arg(argv, '--values'), out = arg(argv, '--out'), v;
  function no(msg, code) { process.stdout.write(JSON.stringify({ ok: false, error: msg }) + '\n'); return Promise.resolve(code || 2); }
  if (!tpl || !fs.existsSync(tpl)) return no('The agreement is not on file: --template <agreement.docx>.');
  if (!out) return no('--out <dir> is required.');
  try { v = JSON.parse(fs.readFileSync(vals, 'utf8')); } catch (e) { return no('--values <values.json> is not readable JSON.'); }
  if (!v.tenant || !(v.tenant.legalName || v.tenant.name)) return no('The tenant whose paper this is has no name on file.');
  return build(fs.readFileSync(tpl), v).then(function (r) {
    fs.mkdirSync(out, { recursive: true });
    var name = 'DRAFT Site Host Agreement - ' + slug((v.site && v.site.name) || (v.terms && v.terms.propertyAddress) || 'site') + '.docx', file = path.join(out, name);
    fs.writeFileSync(file, r.buffer);
    var label = {}; HA.FIELDS.forEach(function (f) { label[f.key] = f.label; });
    process.stdout.write(JSON.stringify({ ok: true, file: file, name: name, filled: r.filled.length, rebranded: r.rebranded, derived: r.derived,
      unfilled: r.unfilled.map(function (k) { return label[k] || (k === 'entityState' ? 'The developer\u2019s state of organisation' : k === 'entityType' ? 'The developer\u2019s entity type' : k === 'partyStreet' ? 'The developer\u2019s street address' : k === 'partyCityStateZip' ? 'The developer\u2019s city, state, ZIP' : k); }) }) + '\n');
    return 0;
  }, function (e) { return no(String(e && e.message || e).slice(0, 300), 1); });
}
if (require.main === module) main(process.argv.slice(2)).then(function (code) { process.exitCode = code; });
module.exports = { build: build, main: main };
