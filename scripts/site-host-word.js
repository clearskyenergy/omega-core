#!/usr/bin/env node
/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   site-host-word.js — a Site Host Agreement drafted from this machine as a
   Word file (2027-01-01), on the editor's own form and by its own rule.

   Tommy, of the sales desk: "go into the editor deluxe and put together a SHA
   agreement for the site and give us that draft … input as a word doc". The
   editor's Word button needs a signed-in person; a desk runs this. It reads
   the SAME form (api/_lib/site-host-form.js), the SAME fields and validators
   (site-host-agreement.js) and the SAME writer (sha-docx.js), so the two
   files are one document. It sends nothing and signs nothing.

     node scripts/site-host-word.js --in site.json --out folder

   site.json = { fields, signers, clauses, plan } as the editor posts them;
   plan (optional) is planOf()'s shape, line work in feet. Fields nobody has
   are left out: each prints as the form's blank, highlighted, and is listed
   in <name>.blanks.json beside the file. A commercial figure is never
   supplied here. --schema prints every field. */
'use strict';
var fs = require('fs'), path = require('path');
var S = require('../api/_lib/site-host-agreement'), DOCX = require('../api/_lib/sha-docx');

async function write(input, out) {
  var extra = Object.keys(input).filter(function (k) { return ['fields', 'signers', 'clauses', 'plan'].indexOf(k) < 0; });
  if (extra.length) throw new Error('Unsupported field: ' + extra.join(', '));
  var c = S.compose({ fields: input.fields, signers: input.signers, clauses: input.clauses, includePlan: !!input.plan });
  var v = S.previewView(c, input.plan || null), name = DOCX.nameOf(v), file = path.join(out, name);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(file, await DOCX.build(v));
  var r = { file: file, sha256: require('crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex'), fingerprint: v.fingerprint, form: S.FORM_VERSION, changedClauses: v.changed, blanks: v.blanks };
  fs.writeFileSync(file.replace(/\.docx$/, '.blanks.json'), JSON.stringify(r, null, 1));
  return r;
}
module.exports = { write: write };
if (require.main === module) {
  var a = process.argv, g = function (k) { var i = a.indexOf('--' + k); return i > 0 ? a[i + 1] : ''; };
  if (a.indexOf('--schema') > 0) process.stdout.write(JSON.stringify(S.schema(), null, 1) + '\n');
  else if (!g('in') || !g('out')) { process.stderr.write('usage: node scripts/site-host-word.js --in site.json --out folder   (or --schema)\n'); process.exitCode = 1; }
  else write(JSON.parse(fs.readFileSync(g('in'), 'utf8')), g('out')).then(function (r) { process.stdout.write(JSON.stringify(r, null, 1) + '\n'); }, function (e) { process.stderr.write(e.message + '\n'); process.exitCode = 1; });
}
