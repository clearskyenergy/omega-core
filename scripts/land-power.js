#!/usr/bin/env node
/* scripts/land-power.js — is there power by this land? The Land desk's power check.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-22: "find sites that would meet the needs of that voltus
   contract and have power nearby so it needs to also then look at the utility
   and maps or nearby substations". For each parcel on the candidate sheet
   that has not been checked: where it is, the nearest substation on the
   federal record (name, voltage, owner of record, miles), the serving
   utility where the territory maps name one with confidence, and what that
   utility's own hosting-capacity map publishes for a battery at the point.
   The rule is scripts/_lib/land-power.js; every lookup is the platform's own
   engine (scripts/_lib/site-engines.js), so a figure here is the figure Site
   Finder and Grid Atlas show.

   It READS public services over the network and writes two local files: the
   sheet (blanks filled, nothing a person wrote is overwritten; the previous
   sheet is kept as .bak) and power.json (every reading, what was tried, and
   where a reading differs from the sheet). It calls nobody, writes nothing to
   Firestore, and never calls a parcel "qualified": a published figure is a
   screening figure and the utility's study is the answer.

   A utility's map is read for every row only where the platform's own
   allowlist says a batch is allowed (api/_lib/listing-circuit.js BULK, and
   ComEd through its own service). Anywhere else: one parcel, by name.

     node scripts/land-power.js --candidates work/land/candidates.csv [--terms work/land/voltus-terms.json]
          [--limit 25] [--recheck] [--no-hosting] [--dry-run]
     node scripts/land-power.js --candidates work/land/candidates.csv --id IL-WILL-300721400012 --single */
'use strict';
var fs = require('fs'), path = require('path');
var LS = require('./_lib/land-screen'), LP = require('./_lib/land-power');
function arg(k, d) { var i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] && process.argv[i + 1].indexOf('--') !== 0 ? process.argv[i + 1] : d; }
function has(k) { return process.argv.indexOf(k) >= 0; }
function sleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

async function run(opts, eng) {
  var rows = LS.parseCsv(fs.readFileSync(opts.candidates, 'utf8')), terms = LS.cleanTerms(opts.terms || {});
  var siteKw = terms.screen.minSiteKw != null ? terms.screen.minSiteKw : terms.maxIcapKw;
  var todo = rows.filter(function (r) { return opts.id ? String(r.id) === opts.id : (opts.recheck || !String(r.powerAt || '').trim()); });
  if (!opts.id) todo = todo.slice(0, opts.limit);
  var dir = path.dirname(opts.candidates), bookPath = path.join(dir, 'power.json'), book = {};
  try { book = JSON.parse(fs.readFileSync(bookPath, 'utf8')); } catch (e) { book = {}; }
  var done = [], n = 0;
  for (var i = 0; i < todo.length; i++) {
    var row = todo[i];
    var read = await LP.check(row, eng, { bulk: opts.bulk, single: !!opts.single && !!opts.id, hosting: opts.hosting, siteKw: siteKw, radiusKm: opts.radiusKm, now: opts.now });
    var applied = LP.apply(row, read);
    Object.keys(applied.row).forEach(function (k) { row[k] = applied.row[k]; });
    read.differs = applied.differs;
    book[String(row.id)] = read; done.push({ id: row.id, read: read }); n++;
    if (opts.pauseMs && i < todo.length - 1) await sleep(opts.pauseMs);
  }
  if (!opts.dryRun && n) {
    try { fs.copyFileSync(opts.candidates, opts.candidates + '.bak'); } catch (e) { /* first write */ }
    var tmp = opts.candidates + '.tmp'; fs.writeFileSync(tmp, LS.toSheet(rows)); fs.renameSync(tmp, opts.candidates);
    fs.writeFileSync(bookPath, JSON.stringify(book, null, 1));
  }
  return { rows: rows, done: done, left: rows.filter(function (r) { return !String(r.powerAt || '').trim(); }).length, siteKw: siteKw };
}

function report(res) {
  var L = [];
  L.push('Power check: ' + res.done.length + ' parcel' + (res.done.length === 1 ? '' : 's') + ' read' + (res.left ? ', ' + res.left + ' still to check' : '') + '.');
  res.done.forEach(function (d) {
    var r = d.read, s = r.substations && r.substations[0], h = r.hosting, t = r.territory;
    var who = t ? (t.confident && t.candidates.length === 1 ? t.candidates[0].name : t.candidates.map(function (c) { return c.name; }).join(' / ') + ' (not settled)') : 'utility not read';
    var bt = h && LP.batteryOf(h);
    var cap = !h ? 'capacity not read' : h.coverage === 'read' ? 'published ' + [!bt && h.storageKw != null ? 'storage ' + Math.round(h.storageKw) + ' kW' : '', h.genKw != null ? 'generation ' + Math.round(h.genKw) + ' kW' : '', h.loadKw != null ? 'load ' + Math.round(h.loadKw) + ' kW' : ''].filter(Boolean).join(', ') + (bt ? '; ' + LP.batteryWords(bt) : '')
      : h.coverage === 'single-only' ? 'capacity: one parcel at a time (--id … --single)' : 'no published figure';
    L.push('- ' + d.id + ' · ' + (r.located ? (s ? s.name + (s.kv != null ? ' ' + s.kv + ' kV' : '') + ' ' + s.miles + ' mi' : 'no substation on the record nearby') + ' · ' + who + ' · ' + cap : 'not located') +
      (r.differs && r.differs.length ? ' · DIFFERS from the sheet: ' + r.differs.map(function (x) { return x.field; }).join(', ') : '') + (r.notes.length ? ' · ' + r.notes.join('; ') : ''));
  });
  L.push('A published figure is a screening figure, never a will-serve; the substation is the nearest on the federal record, which does not list every distribution substation.');
  return L.join('\n') + '\n';
}

module.exports = { run: run, report: report };

if (require.main === module) {
  var CAND = arg('--candidates'), TERMS = arg('--terms');
  if (!CAND || !fs.existsSync(CAND)) { console.error('--candidates <candidates.csv> is required'); process.exit(2); }
  var terms = {};
  if (TERMS) { try { terms = JSON.parse(fs.readFileSync(TERMS, 'utf8')); } catch (e) { console.error('terms file is not readable JSON: ' + e.message); process.exit(2); } }
  var eng = require('./_lib/site-engines').make({});
  var BULK = require(path.join(__dirname, '..', 'api', '_lib', 'listing-circuit')).BULK;
  run({ candidates: CAND, terms: terms, limit: Math.max(1, Math.min(60, parseInt(arg('--limit', '25'), 10) || 25)), id: arg('--id', ''), single: has('--single'),
    recheck: has('--recheck'), hosting: has('--no-hosting') ? false : undefined, dryRun: has('--dry-run'), bulk: BULK, pauseMs: 400 }, eng)
    .then(function (res) { process.stdout.write(report(res)); eng.close(); process.exit(0); },
      function (e) { console.error('power check failed: ' + (e && e.message || e)); eng.close(); process.exit(1); });
}
