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

   --space also reads THE LOT (Thomas, 2026-12-29: "... looks for FOM projects
   and finds parcles that has at least .25 acre of usable land ..."): the
   parcel under the point, the buildings on it, and what is clear of the lot
   line and of them, by the platform's own measure (assess-space.js through
   the engines; the outline is never kept). It writes usableAcres, one
   sentence (usableNote) and the time (usableAt), blanks only: a figure
   already on the sheet stands and a different reading is named; clear the
   three cells to have a lot measured afresh. Only a whole reading of the
   row's own lot is written. Anything less leaves the cells blank and
   power.json says why: never a zero for a lot that was not read. With
   --space a parcel whose power was read on an earlier run and whose lot has
   no figure has its lot read alone (its power cells are left as they are):
   those not tried yet first, then those that could not be read, on a later
   day than they were last tried, oldest first, all within --limit. The lot
   comes from the public parcel layers, which do not cover every county;
   --licensed also asks the licensed parcel source, which is metered (a
   lookup a row, and it needs the key in your own environment).

     node scripts/land-power.js --candidates work/land/candidates.csv [--terms work/land/voltus-terms.json]
          [--limit 25] [--recheck] [--no-hosting] [--space] [--licensed] [--dry-run]
     node scripts/land-power.js --candidates work/land/candidates.csv --id IL-WILL-300721400012 --single [--space] */
'use strict';
var fs = require('fs'), path = require('path');
var LS = require('./_lib/land-screen'), LP = require('./_lib/land-power');
function arg(k, d) { var i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] && process.argv[i + 1].indexOf('--') !== 0 ? process.argv[i + 1] : d; }
function has(k) { return process.argv.indexOf(k) >= 0; }
function sleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

async function run(opts, eng) {
  var rows = LS.parseCsv(fs.readFileSync(opts.candidates, 'utf8')), terms = LS.cleanTerms(opts.terms || {});
  var siteKw = terms.screen.minSiteKw != null ? terms.screen.minSiteKw : terms.maxIcapKw;
  var dir = path.dirname(opts.candidates), bookPath = path.join(dir, 'power.json'), book = {};
  try { book = JSON.parse(fs.readFileSync(bookPath, 'utf8')); } catch (e) { book = {}; }
  function blank(v) { return !String(v == null ? '' : v).trim(); }
  var todo = rows.filter(function (r) { return opts.id ? String(r.id) === opts.id : (opts.recheck || blank(r.powerAt)); }).map(function (r) { return { row: r }; });
  /* --space: a parcel whose power was read on an earlier run and whose lot has no figure is due too, for its lot
     alone. One never tried goes first, so a lot that cannot be read never holds up the rest. One that COULD NOT
     BE READ is tried again after them, oldest first, and only on a LATER DAY: a county's layer that was down
     yesterday may answer today, and a second run the same day does not ask again for what just failed. A lot
     that was measured and whose cell is blank again was cleared by a person: it is measured afresh, first. */
  if (opts.space && !opts.id && !opts.recheck) {
    var today = String(opts.now || new Date().toISOString()).slice(0, 10);
    var triedAt = function (r) { var b = book[String(r.id)]; return b && b.usable && b.usable.measured === false && b.usable.at ? String(b.usable.at) : ''; };
    var lots = rows.filter(function (r) { return !blank(r.powerAt) && blank(r.usableAcres); });
    var again = lots.filter(function (r) { var t = triedAt(r); return t && t.slice(0, 10) < today; }).sort(function (a, b) { return triedAt(a) < triedAt(b) ? -1 : triedAt(a) > triedAt(b) ? 1 : 0; });
    todo = todo.concat(lots.filter(function (r) { return !triedAt(r); }).concat(again).map(function (r) { return { row: r, lotOnly: true }; }));
  }
  if (!opts.id) todo = todo.slice(0, opts.limit);
  var done = [], n = 0;
  for (var i = 0; i < todo.length; i++) {
    var row = todo[i].row, lotOnly = todo[i].lotOnly === true;
    var read = await LP.check(row, eng, { bulk: opts.bulk, single: !!opts.single && !!opts.id, hosting: opts.hosting, siteKw: siteKw, radiusKm: opts.radiusKm, now: opts.now,
      space: !!opts.space, power: lotOnly ? false : undefined });
    var applied = LP.apply(row, read);
    Object.keys(applied.row).forEach(function (k) { row[k] = applied.row[k]; });
    read.differs = applied.differs;
    var key = String(row.id), prev = book[key] && typeof book[key] === 'object' ? book[key] : null;
    /* a lot read alone joins the power reading already kept for the parcel (with what it found different on the
       sheet); a power reading taken without the lot keeps the lot reading an earlier run made. Neither run
       erases what the other read. */
    if (lotOnly && prev) { prev.usable = read.usable; if (read.differs.length) prev.usable.differs = read.differs; }
    else if (!read.usable && prev && prev.usable) { book[key] = {}; Object.keys(read).forEach(function (k) { book[key][k] = read[k]; }); book[key].usable = prev.usable; }
    else book[key] = read;
    done.push({ id: row.id, read: read }); n++;
    if (opts.pauseMs && i < todo.length - 1) await sleep(opts.pauseMs);
  }
  if (!opts.dryRun && n) {
    try { fs.copyFileSync(opts.candidates, opts.candidates + '.bak'); } catch (e) { /* first write */ }
    var tmp = opts.candidates + '.tmp'; fs.writeFileSync(tmp, LS.toSheet(rows)); fs.renameSync(tmp, opts.candidates);
    fs.writeFileSync(bookPath, JSON.stringify(book, null, 1));
  }
  var out = { rows: rows, done: done, left: rows.filter(function (r) { return blank(r.powerAt); }).length, siteKw: siteKw };
  /* the lots, said three ways: measured on this run; tried and not read (power.json keeps why); not reached yet */
  if (opts.space) {
    var noFigure = rows.filter(function (r) { return blank(r.usableAcres); });
    var unread = noFigure.filter(function (r) { var b = book[String(r.id)]; return !!(b && b.usable && b.usable.measured === false); }).length;
    out.lots = { measured: done.filter(function (d) { return d.read.usable && d.read.usable.measured; }).length, unread: unread, waiting: noFigure.length - unread };
  }
  return out;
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
    /* the lot, where it was asked for: the figure, or why there is none */
    var u = r.usable, lot = !u || !r.located ? '' : u.measured ? 'lot ' + u.acres + ' ac clear' : 'lot not measured: ' + u.reason;
    var power = r.power === false ? 'lot only (the power on the sheet stands)' : (s ? s.name + (s.kv != null ? ' ' + s.kv + ' kV' : '') + ' ' + s.miles + ' mi' : 'no substation on the record nearby') + ' · ' + who + ' · ' + cap;
    L.push('- ' + d.id + ' · ' + (r.located ? power + (lot ? ' · ' + lot : '') : 'not located') +
      (r.differs && r.differs.length ? ' · DIFFERS from the sheet: ' + r.differs.map(function (x) { return x.field; }).join(', ') : '') + (r.notes.length ? ' · ' + r.notes.join('; ') : ''));
  });
  L.push('A published figure is a screening figure, never a will-serve; the substation is the nearest on the federal record, which does not list every distribution substation.');
  if (res.lots) L.push('Lots: ' + res.lots.measured + ' measured on this run' +
    (res.lots.unread ? '; ' + res.lots.unread + ' on the sheet could not be read (power.json says why for each; a --space run on a later day tries again)' : '') +
    (res.lots.waiting ? '; ' + res.lots.waiting + ' not reached yet (run --space again)' : '') +
    '. Clear ground is the public record’s: clear of the lot line and of the buildings on the lot, by the measure’s stated distances. Parking, paving, easements and the zoning setback are not read. A screening figure, never a site plan.');
  return L.join('\n') + '\n';
}

module.exports = { run: run, report: report };

/* The command. Every way out sets the exit code and lets the process end by itself: an exit() after a write can
   cut a piped answer short. */
function main() {
  var CAND = arg('--candidates'), TERMS = arg('--terms');
  if (!CAND || !fs.existsSync(CAND)) { console.error('--candidates <candidates.csv> is required'); process.exitCode = 2; return; }
  var terms = {};
  if (TERMS) { try { terms = JSON.parse(fs.readFileSync(TERMS, 'utf8')); } catch (e) { console.error('terms file is not readable JSON: ' + e.message); process.exitCode = 2; return; } }
  /* the engines say each lookup as they make it (the parcel reader's own line). That is progress, not the answer:
     it goes to stderr, and stdout is the report alone, as it was before a lot was ever read */
  console.log = function () { console.error.apply(console, arguments); };
  /* the licensed parcel source stays shut unless a person passes --licensed AND holds the key (site-engines.js: the one rule) */
  var eng = require('./_lib/site-engines').make({ licensed: has('--licensed') });
  var BULK = require(path.join(__dirname, '..', 'api', '_lib', 'listing-circuit')).BULK;
  run({ candidates: CAND, terms: terms, limit: Math.max(1, Math.min(60, parseInt(arg('--limit', '25'), 10) || 25)), id: arg('--id', ''), single: has('--single'),
    recheck: has('--recheck'), hosting: has('--no-hosting') ? false : undefined, space: has('--space'), dryRun: has('--dry-run'), bulk: BULK, pauseMs: 400 }, eng)
    .then(function (res) { process.stdout.write(report(res)); eng.close(); process.exitCode = 0; },
      function (e) { console.error('power check failed: ' + (e && e.message || e)); eng.close(); process.exitCode = 1; });
}
if (require.main === module) main();
