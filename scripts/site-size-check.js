#!/usr/bin/env node
/* scripts/site-size-check.js — run this BEFORE any study, drawing, underwriting or deck is built or sent.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   It reads ComEd's own map, live, at the county's lot lines for each site and
   compares it with the size the site states (scripts/_lib/size-check.js is the
   rule and says why it exists). It writes size-check.json and size-check.md,
   and ends with code 2 when any site is stopped, so whatever runs next can
   refuse. It changes no size, no sheet and no document.

   One site:
     node scripts/site-size-check.js --address "123 Example St, Chicago, IL" --pins 11-11-111-001-0000,11-11-111-002-0000 --kw 1000 --kwh 4000
          [--id SITE-1] [--line <feeder> --by "<who>" --date 2026-12-30 --note "bring the line down to the site"] [--cabinets 16 --fit-note "how it was measured"]
   Many:  --sites sites.json   (an array, or { "sites": [...] }: { id, address, pins[] | lat, lon, kw, kwh, notSized, decision, files[] })
   The whole intake tracker, exported as CSV: --tracker tracker.csv [--decisions decisions.json]
     (decisions: { "SITE-1": { line, by, date, note } }, each one a person's; and how many cabinets fit,
     "fit": { cabinets, note }, and "pins": [] for a row that names none.) No-Go rows and other
     utilities' sites are named and left out. --only SITE-1,SITE-2 checks just those rows.
   The documents built from it: --files "a.docx,b.pptx,c.xlsx" (or files[] on a site): each must state the checked size.
   Front of the meter: --meter FTM (or "meter" on a site; the tracker's Meter Configuration says it by itself).
   Site Finder's own figures beside ComEd's: --sitefinder clearsky-sites.csv (its Export); every difference is said first.
   --out <folder> writes the two files there; without it only the summary prints.

   The lot: a Cook County PIN is read off the county's parcel layer; anywhere
   else, --lat/--lon (or an address that resolves to the property) finds the lot
   through the platform's parcel engine. A site whose lot cannot be found is
   stopped, never judged at a pin.

   Any other utility: --readings readings.json, { "SITE-1": { utility, line, load,
   generation, queue, ft, source, date } } in kW, off the Utilities desk's sheet or
   the utility's own public page (keep the screenshot with the site). One site:
   --reading '<the same object>'. The same rule sizes it, PROPOSED. A site with
   no reading or no load figure goes in utility-requests.md and .json, the
   urgent request to the Utilities desk, and the run ends with code 2. */
'use strict';
var fs = require('fs'), path = require('path');
var C = require('./_lib/size-check'), S = require('../api/_lib/comed-service');
function str(v) { return v == null ? '' : String(v).trim(); }
function arg(argv, k) { var i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] != null && String(argv[i + 1]).slice(0, 2) !== '--' ? argv[i + 1] : ''; }

async function post(url, form, headers) {
  var err, i;
  for (i = 0; i < 3; i++) {
    try {
      var r = await fetch(url, { method: 'POST', body: new URLSearchParams(form), headers: headers || {}, signal: AbortSignal.timeout(20000) });
      var j = await r.json(); if (j.error) throw new Error((j.error.message || 'error') + ' (' + (j.error.code || r.status) + ')');
      return j;
    } catch (e) { err = e; }
  }
  throw err;
}
var live = {
  /* → { rings, found: [pins] } off Cook County's own layer, the one the platform's parcel list names */
  pins: async function (pins) {
    var src = require('../omega-parcel-sources.js'), list = src.SOURCES || src.sources || [], c = list.filter(function (s) { return s.id === 'cook'; })[0];
    if (!c) throw new Error('the parcel list has no Cook County layer');
    var j = await post(c.service + '/' + c.lookup.layer + '/query', { f: 'json', where: c.lookup.idField + ' IN (' + pins.map(function (p) { return "'" + p + "'"; }).join(',') + ')', outFields: c.lookup.idField, returnGeometry: true, outSR: 4326 });
    var fs_ = j.features || [];
    return { rings: [].concat.apply([], fs_.map(function (f) { return f.geometry.rings; })), found: fs_.map(function (f) { return f.attributes[c.lookup.idField]; }) };
  },
  point: async function (site) {
    var eng = live.eng = live.eng || require('./_lib/site-engines').make(), lat = C.num(site.lat), lon = C.num(site.lon != null ? site.lon : site.lng);
    if (lat == null || lon == null) {
      var g = await eng.geocode(str(site.address));
      if (!g || g.precision !== 'exact') throw new Error('the address did not resolve to the property itself; give its parcel numbers or its coordinates');
      lat = g.lat; lon = g.lng;
    }
    var p = await eng.parcel({ lat: lat, lng: lon, near: true }), b = p && p.status === 200 && p.body, ring = b && b.ring;
    if (!ring || ring.length < 3) throw new Error('the county publishes no lot outline at that point; give its parcel numbers');
    /* an address lands on the street: the nearest lot may be the neighbour's (one came back as a lot ten times its size, next door) */
    if (b.nearest) throw new Error('the address lands in the street, and the nearest lot (' + str(b.apn) + ', ' + (C.num(b.acres) || '?') + ' acres) may be a neighbour\'s; give the property\'s own parcel numbers');
    /* the parcel engine answers [lat, lng] */
    return { rings: [ring.map(function (q) { return [q[1], q[0]]; })], found: [str(b.apn)] };
  },
  comed: async function (rings) {
    return S.legacy(await post(S.url(S.ATTRIB_LAYER + '/query', {}).split('?')[0], { f: 'json', where: '1=1', geometry: JSON.stringify({ rings: rings, spatialReference: { wkid: 4326 } }), geometryType: 'esriGeometryPolygon', inSR: 4326, outSR: 4326, spatialRel: 'esriSpatialRelIntersects', distance: C.NEAR_M, units: 'esriSRUnit_Meter', outFields: '*', returnGeometry: true }, S.headers()));
  }
};
async function readSite(site, eng) {
  var u = str(site.utility);
  /* the serving utility as written on the reading, else on the site */
  if (site.reading || (u && !/com\s*ed|commonwealth edison/i.test(u))) { var rd = C.fromReading(site.reading ? Object.assign({ utility: u }, site.reading) : null); rd.utility = rd.utility || u; return rd; }
  var pins = [].concat(site.pins || []).map(str).filter(Boolean), lot;
  if (pins.some(function (p) { return !/^[0-9-]{10,20}$/.test(p); })) return { ok: false, error: 'A parcel number is not in the county\'s form (11-11-111-001-0000).' };
  try { lot = await (pins.length ? eng.pins(pins) : eng.point(site)); } catch (e) { return { ok: false, error: 'The lot was not found: ' + e.message + '.' }; }
  if (!lot.rings.length) return { ok: false, error: 'The county returned no outline for ' + pins.join(', ') + '.' };
  var missing = pins.filter(function (p) { return lot.found.indexOf(p) < 0; });
  if (missing.length) return { ok: false, error: 'The county returned no outline for ' + missing.join(', ') + ', so part of the lot is missing.' };
  try { var j = await eng.comed(lot.rings); return { ok: true, lot: lot.rings, features: j.features || [], truncated: !!j.exceededTransferLimit }; }
  catch (e) { return { ok: false, error: 'ComEd did not answer: ' + e.message + '. Run it again; an unread line is never a pass.' }; }
}
async function textOf(file) {
  var zip = await require('../vendor/screening-jszip.min.js').loadAsync(fs.readFileSync(file)), names = Object.keys(zip.files).filter(function (n) { return /^(word\/document|ppt\/slides\/slide\d+|xl\/worksheets\/sheet\d+|xl\/sharedStrings)\.xml$/.test(n); });
  var parts = await Promise.all(names.map(function (n) { return zip.file(n).async('string'); }));
  /* runs inside one paragraph or cell join; paragraphs and cells do not */
  return parts.join('\n').replace(/<\/(a:p|w:p|c|si|row)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
}
async function run(sites, opts, eng) {
  eng = eng || live; opts = opts || {};
  var reads = await Promise.all(sites.map(function (s) { return readSite(s, eng); }));
  var rows = C.shared(sites.map(function (s, i) { return C.judge(s, reads[i]); })), i, k, f, why;
  for (i = 0; i < rows.length; i++) {
    rows[i].files = [];
    if ((sites[i].files || []).length && rows[i].fitOpen) { rows[i].stops.push({ code: 'fit-open', words: 'Nobody has measured whether ' + rows[i].fitOpen + ' cabinets fit on the lot.' }); rows[i].status = 'stop'; }
    for (k = 0; k < (sites[i].files || []).length; k++) {
      f = sites[i].files[k];
      try { why = C.judgeText(rows[i], f, await (opts.textOf || textOf)(f)); } catch (e) { why = 'could not be read'; }
      rows[i].files.push({ file: path.basename(f), ok: !why });
      if (why) { rows[i].stops.push({ code: 'document', words: path.basename(f) + ' ' + why + '.' }); rows[i].status = 'stop'; }
    }
  }
  var other = opts.siteFinder ? C.siteFinder(rows, sites, opts.siteFinder) : [];
  var at = opts.now || new Date().toISOString(), res = { at: at, service: S.SERVICE.split('/services/')[1].split('/')[0], clear: rows.filter(function (r) { return r.status === 'clear'; }).length, stopped: rows.filter(function (r) { return r.status === 'stop'; }).length, sites: rows, gaps: C.gaps(rows, sites.skipped), notTracked: other };
  if (opts.out) { fs.mkdirSync(opts.out, { recursive: true }); fs.writeFileSync(path.join(opts.out, 'size-check.json'), JSON.stringify(res, null, 1)); fs.writeFileSync(path.join(opts.out, 'size-check.md'), C.markdown(rows, at)); fs.writeFileSync(path.join(opts.out, 'utility-requests.json'), JSON.stringify(res.gaps, null, 1)); fs.writeFileSync(path.join(opts.out, 'utility-requests.md'), C.gapsMarkdown(res.gaps, at)); }
  return res;
}
function sitesFrom(argv) {
  var file = arg(argv, 'sites'), split = function (v) { return str(v).split(',').map(str).filter(Boolean); };
  var t = arg(argv, 'tracker'), only = split(arg(argv, 'only'));
  if (t) {
    var d = arg(argv, 'decisions') ? JSON.parse(fs.readFileSync(arg(argv, 'decisions'), 'utf8')) : {}, got = C.fromTracker(require('./_lib/land-screen').csvRows(fs.readFileSync(t, 'utf8')), d, arg(argv, 'readings') ? JSON.parse(fs.readFileSync(arg(argv, 'readings'), 'utf8')) : null);
    if (only.length) { got.sites = got.sites.filter(function (s) { return only.indexOf(s.id) >= 0; }); var gone = only.filter(function (o) { return !got.sites.some(function (s) { return s.id === o; }); }); if (gone.length) throw new Error('not in the tracker as a site to check (No-Go, or no reading on file): ' + gone.join(', ')); got.skipped = []; }
    if (!got.sites.length && !got.skipped.some(function (k) { return k.gap; })) throw new Error('no site to check in ' + t);
    if (arg(argv, 'files')) { if (got.sites.length !== 1) throw new Error('--files are one site\'s documents: name it with --only'); got.sites[0].files = split(arg(argv, 'files')); }
    got.sites.skipped = got.skipped; return got.sites;
  }
  if (file) { var j = JSON.parse(fs.readFileSync(file, 'utf8')); j = Array.isArray(j) ? j : j.sites; if (!Array.isArray(j) || !j.length) throw new Error('no sites in ' + file); return j; }
  if (!arg(argv, 'address') && !arg(argv, 'pins') && !arg(argv, 'lat')) throw new Error('Give --sites <file>, or one site: --pins or --address or --lat and --lon, with --kw and --kwh.');
  return [{ fit: arg(argv, 'cabinets') ? { cabinets: arg(argv, 'cabinets'), note: arg(argv, 'fit-note') } : null, id: arg(argv, 'id'), address: arg(argv, 'address'), meter: arg(argv, 'meter'), pins: split(arg(argv, 'pins')), lat: arg(argv, 'lat'), lon: arg(argv, 'lon'), utility: arg(argv, 'utility'), reading: arg(argv, 'reading') ? JSON.parse(arg(argv, 'reading')) : null, kw: arg(argv, 'kw'), kwh: arg(argv, 'kwh'), hours: arg(argv, 'hours'), files: split(arg(argv, 'files')),
    decision: arg(argv, 'line') ? { line: arg(argv, 'line'), by: arg(argv, 'by'), date: arg(argv, 'date'), note: arg(argv, 'note') } : null }];
}
module.exports = { live: live, run: run, readSite: readSite, sitesFrom: sitesFrom, textOf: textOf };
if (require.main === module) (async function () {
  var argv = process.argv.slice(2), sites = sitesFrom(argv), sf = arg(argv, 'sitefinder'), res = await run(sites, { out: arg(argv, 'out'), siteFinder: sf ? require('./_lib/land-screen').csvRows(fs.readFileSync(sf, 'utf8')) : null });
  if (argv.indexOf('--json') >= 0) process.stdout.write(JSON.stringify(res, null, 1) + '\n'); else process.stdout.write(C.markdown(res.sites, res.at) + '\n' + (sites.skipped && sites.skipped.length ? '\nNot checked here: ' + sites.skipped.map(function (s) { return s.id + ' (' + s.why + ')'; }).join('; ') + '\n' : ''));
  if (res.gaps.length && argv.indexOf('--json') < 0) process.stdout.write('\n' + C.gapsMarkdown(res.gaps, res.at));
  if (res.notTracked.length && argv.indexOf('--json') < 0) process.stdout.write('\nIn Site Finder and not in this list: ' + res.notTracked.join('; ') + '\n');
  process.exitCode = res.stopped || res.gaps.length ? 2 : 0;
})().catch(function (e) { process.stderr.write(e.message + '\n'); process.exitCode = 1; });
