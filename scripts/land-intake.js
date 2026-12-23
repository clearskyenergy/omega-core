#!/usr/bin/env node
/* scripts/land-intake.js — a parcel list from somewhere else, onto the Land desk's candidate sheet.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   A county assessor's or GIS office's CSV download today; a licensed
   property-data export tomorrow (Reonomy, once Thomas subscribes: its terms
   bar a robot in the web app, so the road in is the export a PERSON makes
   there, or its API under its own keys, never a desk signing in). The mapper
   is scripts/_lib/land-screen.js fromExport/merge: it understands the usual
   headings, says which ones it did not, converts lot square feet to acres,
   takes coordinates only when they are latitude and longitude, and carries
   the owner of record with a mailing address but never a phone or an email.
   A parcel already on the sheet has only its BLANKS filled; where the list
   disagrees with what a person wrote, that is reported and the sheet stands.

   Offline: it reads two files and writes one (the previous sheet is kept as
   .bak). CSV only: an Excel export is saved as CSV first.

     node scripts/land-intake.js --file <list.csv> --candidates work/land/candidates.csv --source "Will County assessor"
          [--state IL] [--county Will] [--lot-area-unit acres|sf] [--dry-run] */
'use strict';
var fs = require('fs');
var LS = require('./_lib/land-screen');
function arg(k, d) { var i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] && process.argv[i + 1].indexOf('--') !== 0 ? process.argv[i + 1] : d; }

function run(opts) {
  var incoming = LS.fromExport(LS.parseCsv(fs.readFileSync(opts.file, 'utf8')), { source: opts.source, date: opts.date, state: opts.state, county: opts.county, lotAreaUnit: opts.lotAreaUnit });
  var existing = fs.existsSync(opts.candidates) ? LS.parseCsv(fs.readFileSync(opts.candidates, 'utf8')) : [];
  var merged = LS.merge(existing, incoming.rows);
  if (!opts.dryRun && (merged.added || merged.filled)) {
    if (fs.existsSync(opts.candidates)) fs.copyFileSync(opts.candidates, opts.candidates + '.bak');
    var tmp = opts.candidates + '.tmp'; fs.writeFileSync(tmp, LS.toSheet(merged.rows)); fs.renameSync(tmp, opts.candidates);
  }
  return { incoming: incoming, merged: merged, before: existing.length };
}
function report(res, opts) {
  var i = res.incoming, m = res.merged, L = [];
  L.push('Intake' + (opts.dryRun ? ' (dry run, nothing written)' : '') + ': ' + i.rows.length + ' parcels read from the list; ' + m.added + ' new on the sheet, ' + m.filled + ' already there had blanks filled; the sheet now has ' + m.rows.length + '.');
  L.push('Understood: ' + (i.mapped.join('; ') || 'no column'));
  if (i.unmapped.length) L.push('NOT understood, left out: ' + i.unmapped.join(', '));
  if (i.withheld.length) L.push('Never carried (a person\'s contact details): ' + i.withheld.join(', '));
  i.notes.forEach(function (n) { L.push('Note: ' + n); });
  if (m.conflicts.length) {
    L.push('The list disagrees with the sheet on ' + m.conflicts.length + ' fact' + (m.conflicts.length === 1 ? '' : 's') + ' (the sheet stands):');
    m.conflicts.slice(0, 30).forEach(function (c) { L.push('- ' + c.id + ' · ' + c.field + ': sheet "' + c.onSheet + '", list "' + c.inList + '"'); });
  }
  L.push('Next: node scripts/land-power.js for power, then node scripts/land-screen.js for the verdicts.');
  return L.join('\n') + '\n';
}
module.exports = { run: run, report: report };

if (require.main === module) {
  var FILE = arg('--file'), CAND = arg('--candidates');
  if (!FILE || !fs.existsSync(FILE)) { console.error('--file <list.csv> is required'); process.exit(2); }
  if (/\.xlsx?$/i.test(FILE)) { console.error('Save the Excel export as CSV first: this reads CSV only.'); process.exit(2); }
  if (!CAND) { console.error('--candidates <candidates.csv> is required'); process.exit(2); }
  var unit = arg('--lot-area-unit', '');
  if (unit && unit !== 'acres' && unit !== 'sf') { console.error('--lot-area-unit is acres or sf'); process.exit(2); }
  var o = { file: FILE, candidates: CAND, source: arg('--source', 'an imported list'), date: new Date().toISOString(), state: arg('--state', ''), county: arg('--county', ''), lotAreaUnit: unit, dryRun: process.argv.indexOf('--dry-run') >= 0 };
  process.stdout.write(report(run(o), o));
}
