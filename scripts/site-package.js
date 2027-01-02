#!/usr/bin/env node
/* scripts/site-package.js — one site's package for the Land desk: its 10% drawing and the pitch deck for its owner, both as drafts.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-29: "cole should be able to develop for the site a 10%
   drawing like we put into the system already for these projects as well as a
   sales ppt pitch deck to the site owner".

   For ONE site this writes a folder:
     10 Percent Design.pdf    the 10% design set, made by Omega Maximus's own
     10 Percent Design.pptx   sheet modules (scripts/_lib/site-package-drawing.js
     10 Percent Design.dxf    runs them; no sheet is laid out by a second
                              hand). In the PowerPoint a sheet is a slide, its
                              lines, boxes, text and photos editable
     Sheet N - <sheet>.png    every sheet as a picture
     Owner pitch - DRAFT.pptx the deck for the owner: its words are built by
                              scripts/_lib/site-package.js from the site, the
                              tenant's file and the drawing's own figures
     package.json             what is in the folder, what was read and from
                              where, what is missing, status "draft" and the
                              approvals that stand

   The lot is the county's own outline: found by the parcel numbers on file
   (every one, when a property stands on several), else the lot under the
   point, never the nearest one unless --near says so. The battery is the size
   on file in whole cabinets, laid out and measured by cabinet-fit.js. A site
   with no size on file is drawn as it stands and tagged NO BATTERY SIZED.

   Nothing is sent, mailed or posted. First contact with an owner and any
   number are Thomas's approvals, so every file is a draft. A blank is never
   filled with a default: a figure is the record's, or the manifest's gaps say
   it is missing. An address that resolves only to a town or a ZIP is refused
   by the Dev Co run's own rule (feasibility-run.js locate). The deck's brand
   is the tenant's name and nothing else; with no tenant the deck is refused
   in words and the drawing is still made.

   The tenant's details are a file on the Mac, <home>/inputs/land/agreement.json;
   a land-book parcel is read from <home>/data/land/screen.json. The records
   are read by the platform's own engines (scripts/_lib/site-engines.js).

     node scripts/site-package.js --site <file.json> [--tenant <key>] [--only drawing|deck|fit] [--home <dir>] [--out <dir>] [--answer <file>]
     node scripts/site-package.js --parcel <id>      [same flags]
          [--kw <n> --kwh <n>] [--kind FOM|BTM]   a battery size or a mark a person gives for this run, said as such
          [--confirmed]   a person has confirmed the size: the sheets lose the PROPOSED tag
          [--near]        take the nearest lot within 100 ft when the point is on none (said in the gaps)
          [--licensed]    also ask the licensed parcel source, with the key in the person's own environment
     --only fit  draws nothing and writes nothing: how many cabinets fit on the
                 lot at 10, 5 and 3 ft clear, for the size check's --cabinets

     --site   { id, name, address, lat, lon, acres?, owner?, utility?, substation?, apn?, batteryKw?, batteryKwh?, kind?, confirmed?, terms?,
                lots?, buildings?, avoid?, at?, place?, cabinet? }   the last six: site-package.js site() says what each takes
     --home   the office home; default ~/jarvis/.jarvis/office
     --out    default <home>/data/land/packages/<YYYY-MM-DD>-<slug of the site>

   One JSON object on stdout:
     { ok: true, dir, site: { id, name, address }, tenant, files: [{ kind, name, bytes }], read: [...], gaps: [...] }
     { ok: true, site, whole, fit: { cabinets: [{ clearFt, fit }], need, note, ... }, read, gaps }   (--only fit)
     { ok: false, refused: "<plain words>" }   exit code 1
     { ok: false, error: "<plain words>" }     exit code 2 */
'use strict';
var fs = require('fs'), os = require('os'), path = require('path');
var ROOT = path.join(__dirname, '..');
var SP = require('./_lib/site-package'), U = require('./_lib/utility-scrub'), FIT = require('./_lib/cabinet-fit'), HZ = require('./_lib/lot-hazards'), DK = require('./_lib/site-package-deck');
var PPTX = require(path.join(ROOT, 'api', '_lib', 'pptx.js'));

function arg(argv, k, d) { var i = argv.indexOf(k); return i >= 0 && argv[i + 1] != null && String(argv[i + 1]).indexOf('--') !== 0 ? argv[i + 1] : d; }
function usage(words) { return Object.assign(new Error(words), { usage: true }); }
function readJson(file, what) {
  var text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { throw new Error(what + ' could not be read: ' + file); }
  try { return JSON.parse(text); } catch (e) { throw new Error(what + ' is not JSON: ' + file); }
}
function engines(o) { return require('./_lib/site-engines').make({ licensed: o.licensed === true }); }
/* THE GROUND: the lot's outlines and the buildings on them. An outline on the site file stands over the records.
   → { lots: [{ apn, ring, source }], buildings: [ring], holesFrom, avoid: [ring], hazards: { source, osm, read, on: [{ kind, word, halfFt, names }] }, lot: { acres, nearest, nearestFt, byNumber, missing, left }, said: { read, count, given } } */
var LOT_FT = [600, 1500, 3000];
function holds(outer, r) { return r.every(function (p) { var k = false, i, j; for (i = 0, j = outer.length - 1; i < outer.length; j = i++) if ((outer[i][1] > p[1]) !== (outer[j][1] > p[1]) && p[0] < (outer[j][0] - outer[i][0]) * (p[1] - outer[i][1]) / (outer[j][1] - outer[i][1]) + outer[i][0]) k = !k; return k; }); }
/* each outline its own number: the sheets add up a property's lots by their numbers, so two outlines never share one.
   at: the lot each outline belongs to, where the finder said (a lot drawn in two pieces is that number, part 1 and part 2) */
function numbered(rings, ids, source, at) {
  if (at && at.length === rings.length) return rings.map(function (r, k) { var same = at.filter(function (x) { return x === at[k]; }).length, part = at.slice(0, k + 1).filter(function (x) { return x === at[k]; }).length; return { apn: at[k] + (same > 1 ? ', part ' + part : ''), ring: r, source: source }; });
  return rings.map(function (r, k) { return { apn: rings.length === ids.length ? ids[k] : rings.length === 1 ? ids.join(', ') : (ids.length === 1 ? ids[0] + ', part ' : 'Lot ') + (k + 1), ring: r, source: source }; });
}
async function ground(s, eng, o) {
  var lots = [], lot = { byNumber: false, missing: [], left: [] }, named = U.lotNames(s.apn), at = null, got = null, i;
  if (s.lots.length) lots = numbered(s.lots, s.apn.split(/\s*[,;]\s*/).filter(Boolean), 'the outlines on the site file');
  else {
    var e = eng(), pr = await e.parcel({ lat: s.lat, lng: s.lon, near: true });
    at = pr && pr.status === 200 && pr.body && pr.body.ok && Array.isArray(pr.body.ring) && pr.body.ring.length >= 3 ? pr.body : null;
    for (i = 0; named.length && i < LOT_FT.length; i++) { got = U.lotOf(s.apn, await e.lotsAround(s.lat, s.lon, LOT_FT[i]), { lat: s.lat, lng: s.lon }, at); if (got.ok && !got.missing.length) break; }
    if (got && got.ok) {
      lot = { byNumber: true, missing: got.missing, left: got.left };
      lots = numbered(got.rings, got.ids, 'the county\'s parcel map, by number', got.ringIds);
    } else if (at && (!at.nearest || o.near === true)) {
      lot = { byNumber: false, missing: named.length ? [s.apn] : [], left: [], acres: Number(at.acres) > 0 ? Number(at.acres) : null, nearest: !!at.nearest, nearestFt: Number(at.nearestFt) > 0 ? Math.round(Number(at.nearestFt)) : null };
      lots = [{ apn: SP.str(at.apn), ring: at.ring.map(function (p) { return [p[1], p[0]]; }), source: 'the parcel record at the point' + (SP.str(at.county) ? ' (' + SP.str(at.county) + ')' : '') }];
    } else throw SP.refuse('The lot was not found, so nothing was drawn: ' + (got ? got.why : at ? 'the point is on no lot, and the nearest one (' + SP.str(at.apn) + ', ' + Math.round(Number(at.nearestFt) || 0) + ' ft away) may be a neighbour\'s' : 'no public parcel map answered at the point') +
      '. Give the property\'s own parcel numbers (apn)' + (at && at.nearest ? ', say --near to take the nearest lot,' : '') + ' or its outline (lots) on the site file.');
  }
  /* a ring inside another is a hole in the lot, not a second lot */
  var holes = lots.filter(function (l) { return lots.some(function (x) { return x !== l && holds(x.ring, l.ring); }); });
  lots = lots.filter(function (l) { return holes.indexOf(l) < 0; });
  /* a lot with a hole in it is one piece, not "part 1" */
  lots.forEach(function (l) { var m = /^(.*), part \d+$/.exec(l.apn); if (m && lots.filter(function (x) { return x.apn.indexOf(m[1] + ', part ') === 0; }).length === 1) l.apn = m[1]; });
  var blds = [], said = { read: true, count: 0, given: false };
  if (s.buildings) { blds = s.buildings.slice(); said = { read: true, count: blds.length, given: true }; }
  else {
    var seen = {}, all = await Promise.all(lots.map(function (l) { return eng().footprints(l.ring.map(function (p) { return [p[1], p[0]]; }), 40); }));
    all.forEach(function (b) { if (!b || b.ok !== true) { said.read = false; return; } if (b.partial) said.read = false; (b.list || []).concat(b.near || []).forEach(function (x) { var k = JSON.stringify(x.ring[0]); if (seen[k]) return; seen[k] = 1; blds.push(x.ring.map(function (p) { return [p[1], p[0]]; })); }); });
    said.count = blds.length;
  }
  /* the roads, the water and the pipes on it */
  var rings = lots.map(function (l) { return l.ring; }), hz = null;
  try { hz = await eng().hazards(rings); } catch (e) { hz = null; }
  hz = hz || { source: '', osm: false, read: {}, list: [] };
  return { lots: lots, buildings: blds.concat(holes.map(function (h) { return h.ring; })), holesFrom: blds.length, avoid: HZ.avoid(hz.list).concat(s.avoid), lot: lot, said: said,
    hazards: { source: hz.source, osm: hz.osm === true, read: hz.read || {}, on: HZ.words(hz.list, rings), given: s.avoid.length } };
}
function sheetFile(sh, i) { return ('Sheet ' + (i + 1) + ' - ' + sh.number + ' ' + sh.title).replace(/[^A-Za-z0-9 .\-]/g, '').replace(/\s+/g, ' ').trim() + '.png'; }

/* o: { site, parcel, tenant, only, home, out, near, licensed, kw, kwh, kind, now }
   deps: { engines(): the site engines or a stand-in, draw(plan, ground): the drawing or a stand-in } */
async function run(o, deps) {
  deps = deps || {};
  var home = path.resolve(o.home || path.join(os.homedir(), 'jarvis', '.jarvis', 'office')), only = SP.str(o.only), read = [], gaps = [], raw, from;
  if (only && ['drawing', 'deck', 'fit'].indexOf(only) < 0) throw usage('--only takes drawing, deck or fit.');
  if (!SP.str(o.site) && !SP.str(o.parcel)) throw usage('Name the site: --site <file.json>, or --parcel <id> of the land book.');
  if (SP.str(o.site) && SP.str(o.parcel)) throw usage('Give --site or --parcel, not both.');
  if (SP.str(o.site)) { raw = readJson(o.site, 'The site file'); from = path.basename(o.site); }
  else {
    var screenFile = path.join(home, 'data', 'land', 'screen.json');
    if (!fs.existsSync(screenFile)) throw SP.refuse('The land book has no screen at ' + screenFile + '. Run the land screen first.');
    var got = SP.fromParcel(readJson(screenFile, 'The land book\'s screen'), o.parcel);
    raw = got.raw; read = read.concat(got.read); gaps = gaps.concat(got.gaps); from = 'the land book';
  }
  /* what a person gives for this run stands over the file, and is said */
  var given = [];
  if (SP.str(o.kw)) { raw = Object.assign({}, raw, { batteryKw: o.kw }); given.push('battery kW'); }
  if (SP.str(o.kwh)) { raw = Object.assign({}, raw, { batteryKwh: o.kwh }); given.push('battery kWh'); }
  if (SP.str(o.kind)) { raw = Object.assign({}, raw, { kind: o.kind }); given.push('FOM or BTM'); }
  if (o.confirmed === true) { raw = Object.assign({}, raw, { confirmed: true }); given.push('the size is confirmed'); }
  var s = SP.site(raw);
  read.push('site ' + s.id + ', from ' + from + ': ' + (SP.onFile(s).join(', ') || 'nothing but its name'));
  if (given.length) read.push('given on the command line for this run, not read from the record: ' + given.join(', '));

  var t = null, tenantFile = path.join(home, 'inputs', 'land', 'agreement.json');
  if (only !== 'fit' && SP.str(o.tenant)) {
    if (!fs.existsSync(tenantFile)) throw SP.refuse('The tenants are not on file: there is no ' + tenantFile + '.');
    t = SP.tenant(readJson(tenantFile, 'The tenants file'), o.tenant);
    read.push('tenant ' + t.key + ', from ' + path.basename(tenantFile) + ': ' + ['name'].concat(['attn', 'email', 'phone', 'web'].filter(function (k) { return t[k]; })).join(', '));
  } else if (only === 'deck') throw SP.refuse(SP.NO_TENANT);

  var eng = null, at = new Date(o.now || Date.now()).toISOString(), day = at.slice(0, 10);
  try {
    var theEng = function () { return eng = eng || (deps.engines ? deps.engines() : engines(o)); };
    if (s.lat == null && s.lots.length) { s.lon = s.lots[0][0][0]; s.lat = s.lots[0][0][1]; read.push('located by the outlines on the site file'); }
    else if (s.lat == null) {
      theEng();
      var where;
      try { where = await require('./feasibility-run').locate({ address: s.address }, eng); }
      catch (e) {
        if (!e || !e.notLocated) throw e;
        throw SP.refuse('The address resolved only to ' + (e.found && e.found.precision ? 'its ' + e.found.precision : 'no match') + (e.found && e.found.resolved ? ' (' + e.found.resolved + ')' : '') +
          ', not to the property itself. A drawing there would be of another property. Put lat and lon on the site, from the county\'s parcel viewer.');
      }
      s.lat = where.lat; s.lon = where.lng;
      read.push('located by ' + where.basis + (where.resolved ? ': ' + where.resolved : ''));
    } else read.push('located by the coordinates on file');

    var p = SP.plan(s, t);
    read = read.concat(p.read); gaps = gaps.concat(p.gaps);
    var land = await ground(s, theEng, o);
    if (only === 'fit') {
      var cab = p.cabinet, need = p.battery ? p.battery.cabinets : 0, fit = FIT.place({ lots: land.lots.map(function (l) { return l.ring; }), buildings: land.buildings, avoid: land.avoid, cabinet: cab }, 0), hz = SP.hazardsOf(land.hazards);
      return { ok: true, site: { id: s.id, name: s.name, address: s.address }, tenant: '', read: read.concat(hz.read), gaps: gaps.concat(hz.gaps, land.said.read ? [] : ['the building record did not answer in full: the count is against the lot line alone and is not a measurement yet.']), whole: land.said.read && hz.whole,
        fit: { cabinets: fit.tried, need: need, cabinet: cab, parcels: land.lots.map(function (l) { return l.apn; }).filter(Boolean), missing: land.lot.missing, buildings: land.said, acres: Math.round(fit.sqFt / 435.6) / 100,
          note: 'Counted on the county lot lines and the buildings on record (' + land.said.count + '), double rows with ' + FIT.AISLE + ' ft aisles, ' + cab.w + ' x ' + cab.h + ' ft cabinets: ' + fit.tried.map(function (x) { return x.fit + ' at ' + x.clearFt + ' ft clear'; }).join(', ') + '. ' + (hz.whole ? 'Kept off the roads, water and pipelines on the map. ' : 'The roads, water and pipelines were not all read. ') + 'Parking, doors and easements are not read.' } };
    }
    var dr;
    try { dr = await (deps.draw ? deps.draw(p, land) : require('./_lib/site-package-drawing').draw(p, land, { date: day })); }
    catch (e) { if (e && e.refused) throw SP.refuse(String(e.message)); throw e; }
    var said = SP.drawn(s, p, dr.summary);
    read = read.concat(said.read); gaps = gaps.concat(said.gaps);

    var dir = path.resolve(o.out || path.join(home, 'data', 'land', 'packages', SP.folder(s, day))), files = [];
    fs.mkdirSync(dir, { recursive: true });
    var put = function (kind, name, data) { fs.writeFileSync(path.join(dir, name), data); files.push({ kind: kind, name: name, bytes: data.length }); };
    if (only !== 'deck') {
      put('drawing-pdf', SP.NAMES.pdf, dr.pdf);
      if (dr.dxf && dr.dxf.length) put('drawing-dxf', SP.NAMES.dxf, dr.dxf);
      dr.sheets.forEach(function (sh, i) { put('sheet-png', sheetFile(sh, i), sh.png); });
        /* the set as PowerPoint is the sheet module's own file, written as it came: nothing is laid out here */
      if (dr.pptx && dr.pptx.length) put('drawing-pptx', SP.NAMES.sheets, dr.pptx);
      else gaps.push('the sheets handed down no PowerPoint of the set, so ' + SP.NAMES.sheets + ' is not in the folder.');
    }
    if (only !== 'drawing') {
      if (!t) gaps.push('no owner pitch deck: ' + SP.NO_TENANT);
      else {
        var model = SP.deck(s, t, dr.summary, { at: day, siteFrom: from, tenantFrom: 'the tenant\'s file (' + path.basename(tenantFile) + ', ' + t.key + ')', pictures: { site: dr.pictures.site ? { system: dr.pictures.site.system || null } : null, bess: dr.pictures.bess ? { marks: dr.pictures.bess.marks || [] } : null } });
        var deck = DK.owner(model, dr.pictures); deck.at = at;
        put('deck-pptx', SP.NAMES.deck, await PPTX.build(deck));
        gaps = gaps.concat(model.gaps);
      }
    }
    /* what an earlier run left in the folder and this one did not rewrite is still listed, and said to be earlier */
    var mine = {}, before = null, manifestFile = path.join(dir, SP.NAMES.manifest);
    files.forEach(function (f) { mine[f.name] = 1; });
    try { before = JSON.parse(fs.readFileSync(manifestFile, 'utf8')); } catch (e) { before = null; }
    if (before && before.status === 'draft' && Array.isArray(before.files)) before.files.forEach(function (f) {
      if (!f || !f.name || mine[f.name] || f.kind === 'manifest' || f.name !== path.basename(f.name) || !fs.existsSync(path.join(dir, f.name))) return;
      files.push({ kind: f.kind, name: f.name, bytes: fs.statSync(path.join(dir, f.name)).size });
      gaps.push(f.name + ' is from an earlier run' + (before.at ? ' (' + String(before.at).slice(0, 10) + ')' : '') + ': this run did not rewrite it.');
    });
    var man = SP.manifest({ at: at, dir: dir, site: s, tenant: t ? t.key : '', files: files, read: read, gaps: gaps, placed: dr && dr.summary && dr.summary.placed && dr.summary.placed.at ? { at: dr.summary.placed.at, cabinets: dr.summary.placed.cabinets, sheet: dr.summary.siteSheet || '' } : null });
    /* the manifest lists itself, at its own size */
    var self = { kind: 'manifest', name: SP.NAMES.manifest, bytes: 0 }, text = '', pass;
    man.files = files.concat([self]);
    for (pass = 0; pass < 5; pass++) { text = JSON.stringify(man, null, 1) + '\n'; if (self.bytes === Buffer.byteLength(text)) break; self.bytes = Buffer.byteLength(text); }
    fs.writeFileSync(manifestFile, text);
    return { ok: true, dir: dir, site: man.site, tenant: man.tenant, files: man.files, read: read, gaps: gaps };
  } finally { if (eng && eng.close) eng.close(); }
}

async function main(argv, deps) {
  var o = { site: arg(argv, '--site', ''), parcel: arg(argv, '--parcel', ''), tenant: arg(argv, '--tenant', ''), only: arg(argv, '--only', ''), home: arg(argv, '--home', ''), out: arg(argv, '--out', ''),
    kw: arg(argv, '--kw', ''), kwh: arg(argv, '--kwh', ''), kind: arg(argv, '--kind', ''), near: argv.indexOf('--near') >= 0, licensed: argv.indexOf('--licensed') >= 0, confirmed: argv.indexOf('--confirmed') >= 0 };
  var ans, code = 0, file = arg(argv, '--answer', '');
  /* the engines say each lookup as they make it (the parcel reader's own line). That is progress, not the answer:
     it goes to stderr, and stdout is the one JSON object alone */
  var say = console.log, info = console.info;
  console.log = console.info = function () { console.error.apply(console, arguments); };
  try { ans = await run(o, deps); }
  catch (e) {
    if (e && e.refused) { ans = { ok: false, refused: String(e.message) }; code = 1; }
    else { ans = { ok: false, error: String(e && e.message || e).split('\n')[0].slice(0, 500) }; code = 2; }
  } finally { console.log = say; console.info = info; }
  var text = JSON.stringify(ans);
  if (file) { try { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, text + '\n'); } catch (e) { process.stderr.write('The answer could not be written to ' + file + '\n'); } }
  process.stdout.write(text + '\n');
  return code;
}

module.exports = { run: run, main: main, sheetFile: sheetFile };

if (require.main === module) main(process.argv.slice(2)).then(function (code) { process.exitCode = code; });
