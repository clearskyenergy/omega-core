/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   tsitehostword.js — a Site Host Agreement drafted from a machine as a Word
   file (scripts/site-host-word.js on api/_lib/sha-docx.js). The file is the
   editor's own form: every clause in it, a blank left blank and listed, a
   changed clause named, nothing invented. Stand-in parties only. */
'use strict';
var fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
var W = require('../site-host-word'), F = require('../../api/_lib/site-host-form'), JSZip = require('../../vendor/screening-jszip.min.js');
var out = fs.mkdtempSync(path.join(os.tmpdir(), 'shaw-')), n = 0;
function ok(v, m) { assert(v, m); n++; }
function text(x) { return x.replace(/<w:tab\/>|<w:br\/>/g, ' ').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' '); }
(async function () {
  var base = { 'dev.name': 'Example Storage LLC', 'dev.short': 'ESL', 'property.address': '1 Sample Road', 'property.cityStateZip': 'Sampletown, IL 60000', 'config.btm': true, 'bess.mw': 0.25, 'bess.mwh': 1, 'bess.count': 4, 'btm.fee': 12345, 'law.state': 'Illinois' };
  var r = await W.write({ fields: base }, out), z = await JSZip.loadAsync(fs.readFileSync(r.file)), raw = await z.file('word/document.xml').async('string'), t = text(raw);
  ok(/\.docx$/.test(r.file) && fs.readFileSync(r.file).slice(0, 2).toString() === 'PK', 'a Word file');
  ok(t.indexOf('Example Storage LLC') > 0 && t.indexOf('1 Sample Road') > 0 && t.indexOf('$12,345') > 0, 'what was given is printed');
  var missing = [];
  F.sections.forEach(function (s) { (s.clauses || []).forEach(function (c) { if (c.head && t.indexOf(c.head.replace(/\s+/g, ' ').trim()) < 0 && !/\{\{/.test(c.head)) missing.push(c.id); }); });
  ok(!missing.length, 'every clause of the form is in the file: ' + missing.join(', '));
  ok(r.changedClauses.length === 0, 'the standard form reads as unchanged');
  var keys = r.blanks.map(function (b) { return b.key; });
  ok(keys.indexOf('host.name') >= 0 && keys.indexOf('legal.cap') >= 0, 'a field nobody gave is listed as a blank');
  ok(/<w:highlight /.test(raw) && t.indexOf('[●]') > 0, 'and prints as the form\'s blank, highlighted');
  ok(keys.indexOf('btm.fee') < 0, 'a field that was given is not');
  var id = null; F.sections.some(function (s) { return (s.clauses || []).some(function (c) { if (c.id && /^5a$/.test(c.id)) { id = c.id; return true; } return false; }); });
  if (id) { var c = {}; c[id] = 'The host keeps clear of the System.'; var r2 = await W.write({ fields: base, clauses: c }, out); ok(r2.changedClauses.length === 1, 'an edited clause is named'); ok(r2.fingerprint !== r.fingerprint, 'and the fingerprint moves'); }
  var bad = null; try { await W.write({ fields: base, price: 1 }, out); } catch (e) { bad = e; } ok(bad && /price/.test(bad.message), 'an input it does not know is refused');
  var src = fs.readFileSync(path.join(__dirname, '../site-host-word.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../../api/_lib/sha-docx.js'), 'utf8');
  ok(!/wolf|voltus/i.test(src), 'no customer or offtaker is named in the source');
  fs.rmSync(out, { recursive: true }); console.log('tsitehostword: ' + n + ' passed');
})().catch(function (e) { console.error(e.message); process.exitCode = 1; });
