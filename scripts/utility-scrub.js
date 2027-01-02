#!/usr/bin/env node
/* scripts/utility-scrub.js — the Utilities desk's daily read: every intake site outside ComEd that has no battery size.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

     node scripts/utility-scrub.js --sheet intake.csv [--sheet another.csv] --previous utility-data.csv --out <folder>
          [--only SITE-1,SITE-2]  just those rows
          [--all]                 the rows that already carry a size too
          [--json]                print the whole answer

   --sheet is an intake sheet exported as CSV (any company's: the headings are found by their words).
   --previous is last run's utility-data.csv, or the same tab exported from the desk's own Google Sheet: the run then
   says what changed, and keeps yesterday's figure, marked, where today's map did not answer.

   It writes utility-data.csv (one row a site, the desk's sheet), writes.json (the fewest ranges that bring that sheet
   up to date from --previous), utility-scrub.md (the report), utility-scrub.json and fills.json (the BLANK cells of the intake sheet a settled reading can go in). It writes no sheet, sends nothing, and
   states a size only as PROPOSED (scripts/_lib/utility-scrub.js is the rule).

   Every lookup is the platform's own, through scripts/_lib/site-engines.js. No utility is named here. */
'use strict';
var fs = require('fs'), path = require('path');
var U = require('./_lib/utility-scrub'), S = require('./_lib/land-screen');
function args(argv, k) { var out = []; argv.forEach(function (a, i) { if (a === '--' + k && argv[i + 1] != null && argv[i + 1].slice(0, 2) !== '--') out.push(argv[i + 1]); }); return out; }
function quiet(p, ms) { var t; return Promise.race([Promise.resolve().then(p), new Promise(function (ok) { t = setTimeout(function () { ok(null); }, ms); })]).then(function (v) { clearTimeout(t); return v; }, function () { clearTimeout(t); return null; }); }
var LOT_FT = [500, 1500];

async function readSite(site, eng, opts) {
  var reg = opts.registry || require('../api/_lib/hosting-sources'), LT = require('../api/_lib/lot-capacity'), out = { at: opts.now };
  /* "1807–1821 Main" and "Ste 200" are how a person writes it, not how a geocoder reads it */
  var plain = site.address.replace(/,?\s*(ste|suite|unit|bldg)\.?\s*[\w-]+/i, '').replace(/^(\d+)\s*[–-]\s*\d+/, '$1');
  out.geo = site.geo || U.placeOf(site, opts.previous, true) || await quiet(function () { return eng.geocode(plain); }, 20000);
  if (!out.geo || out.geo.precision !== 'exact') { var again = plain === site.address ? null : await quiet(function () { return eng.geocode(site.address); }, 20000); if (again && again.precision === 'exact') out.geo = again; }
  if (!out.geo || out.geo.precision !== 'exact') out.geo = U.placeOf(site, opts.previous) || out.geo;
  if (!out.geo || out.geo.precision !== 'exact') return out;
  var lat = out.geo.lat, lng = out.geo.lng;
  var first = await Promise.all([
    quiet(function () { return eng.parcel({ lat: lat, lng: lng, near: true }); }, 30000),
    quiet(function () { return eng.hosting({ lat: lat, lng: lng, mode: 'storage', unit: { kw: 500, kwh: 2000, name: 'Battery' } }); }, 40000),
    quiet(function () { return eng.substations(lat, lng, 8); }, 20000)]);
  var at = first[0] && first[0].status === 200 && first[0].body && first[0].body.ok ? first[0].body : null, sub = first[2] && first[2].list && first[2].list[0];
  out.host = first[1] && first[1].status === 200 ? first[1].body : null;
  if (sub) out.substation = { name: sub.name, kv: sub.voltageKv, miles: Math.round(sub.distanceKm * 0.621371 * 100) / 100 };
  var named = U.lotNames(site.lot).length, i, near = null;
  out.lot = named ? null : U.lotOf(site.lot, null, out.geo, at);
  for (i = 0; named && i < LOT_FT.length; i++) {
    near = await quiet(function () { return eng.lotsAround(lat, lng, LOT_FT[i]); }, 40000);
    out.lot = U.lotOf(site.lot, near, out.geo, at);
    if (out.lot.ok && !out.lot.missing.length) break;
  }
  if (out.lot.ok) {
    var rings = out.lot.rings.map(function (r) { return r.map(function (p) { return [p[1], p[0]]; }); }), view = LT.viewOf([].concat.apply([], rings));
    var maps = await Promise.all(['load', 'gen'].map(function (s) { return quiet(function () { return eng.lotMap(view, 20000, s); }, 25000); }));
    out.map = maps[0] ? U.atLot(maps[0], out.lot.rings) : null; out.mapOut = maps[1] ? U.atLot(maps[1], out.lot.rings, 'gen') : null;
    var m = await Promise.all(rings.slice(0, 8).map(function (r) { return quiet(function () { return eng.clearOn(r); }, 20000); }));
    /* part of a property measured is not its clear ground */
    if (rings.length <= 8 && m.every(function (x) { return x && x.ok && x.clear && x.buildings && x.buildings.read; })) out.clear = { sqFt: m.reduce(function (s, x) { return s + x.clear.sqFt; }, 0) };
  }
  var e = out.host && out.host.utility && reg.byKey(out.host.utility.key);
  if (e && e.access) out.access = e.access.words;
  if (e && e.publishes && e.publishes.load) out.loadMap = true;
  return out;
}
async function run(sites, opts) {
  opts = opts || {}; opts.now = opts.now || new Date().toISOString();
  var make = opts.make || function () { return require('./_lib/site-engines').make(); }, rows = new Array(sites.length), next = 0;
  async function worker() {
    while (next < sites.length) {
      var i = next++, eng = make(), read;
      try { read = await readSite(sites[i], eng, opts); } catch (e) { read = { at: opts.now }; }
      rows[i] = U.judge(sites[i], read);
      if (opts.say) opts.say(rows[i]);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  U.shared(rows);
  var typed = sites.map(function (s, i) { return U.fills(s, rows[i]); }).filter(Boolean);
  var sheet = U.sheetOf(U.merge(rows, opts.previous || null), opts.previous || null, opts.left, opts.only);
  return { at: opts.now, sites: rows, table: sheet.table, writes: sheet.writes, fills: typed };
}
function csv(table) { return table.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n') + '\n'; }
module.exports = { readSite: readSite, run: run, csv: csv };
if (require.main === module) (async function () {
  var argv = process.argv.slice(2), sheets = args(argv, 'sheet').concat(args(argv, 'tracker')), only = (args(argv, 'only')[0] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean), out = args(argv, 'out')[0], prev = args(argv, 'previous')[0];
  if (!sheets.length) throw new Error('Give an intake sheet: --sheet <file.csv>');
  var all = [].concat.apply([], sheets.map(function (f) { return U.fromSheet(S.csvRows(fs.readFileSync(f, 'utf8'), true), path.basename(f).replace(/\.csv$/i, '')); })), got = U.pick(all, { all: argv.indexOf('--all') >= 0 });
  /* two companies may both have a SITE-001 */
  var seen = {}; got.sites.concat(got.left).forEach(function (s) { if (seen[s.id] && s.sheet) s.id = s.sheet + ': ' + s.id; seen[s.id] = true; });
  if (only.length) got.sites = got.sites.filter(function (s) { return only.indexOf(s.id) >= 0; });
  var log = console.log; console.log = function () {};   /* the engines' own lines; the answer is this script's */
  var res = await run(got.sites, { left: got.left, only: only.length > 0, previous: prev && fs.existsSync(prev) ? S.csvRows(fs.readFileSync(prev, 'utf8')) : null, say: function (o) { process.stderr.write(o.id + ' · ' + U.STATUS[o.status] + '\n'); } });
  console.log = log; res.left = got.left;
  var md = U.markdown(res.sites, res.left, res.at, res.fills);
  if (out) {
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'utility-data.csv'), csv(res.table)); fs.writeFileSync(path.join(out, 'utility-scrub.md'), md);
    fs.writeFileSync(path.join(out, 'utility-scrub.json'), JSON.stringify(res, null, 1)); fs.writeFileSync(path.join(out, 'writes.json'), JSON.stringify(res.writes, null, 1)); fs.writeFileSync(path.join(out, 'fills.json'), JSON.stringify(res.fills, null, 1));
  }
  process.stdout.write(argv.indexOf('--json') >= 0 ? JSON.stringify(res, null, 1) + '\n' : md);
})().catch(function (e) { process.stderr.write(e.message + '\n'); process.exitCode = 1; });
