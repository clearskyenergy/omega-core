#!/usr/bin/env node
/* scripts/feasibility-run.js — an address in, a go / no-go and the feasibility deck out. The Dev Co desk's run.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-22: "a dev co desk that can take an address and run it in
   site finder and do a feasibility study report so we can have that ppt on
   the site and what we can do on the site basically go no go".

   This is Site Finder's own Feasibility study, run from this machine: the
   SAME function the property card's button calls (api/site-catalog.js
   readFeasibility), the same judge (api/_lib/feasibility.js: the battery
   first, compute, the two together, ONE recommendation, never a plain Go)
   and the same deck writer (feasibility-deck.js through pptx.js). Nothing is
   re-derived here: this file finds the point, hands the engines over
   (scripts/_lib/site-engines.js) and writes what came back.

   --scope bess (with --level 0) is the battery's own study: the three gates a
   battery site is taken through (api/_lib/bess-qualification.js), each check
   with what was read for it, and the row the tracking board takes
   (board-row.csv). The gates ride every study; the memo prints them.

   An address must resolve to the property itself. A match that is only the
   middle of a town or a ZIP is refused, because a study there would be of
   another property; give --lat and --lng from the county's viewer instead.

   THE SIZE IS CHECKED FIRST (2026-12-30, Thomas: "make sure these mistakes
   never happen again"). In Illinois the lot is read against ComEd's own map
   (scripts/site-size-check.js) before anything is built. With --kw given, a
   size that does not stand is refused and nothing is written; a size chosen
   off another line is given with who decided it (--line, --by, --date,
   --note). A battery that sells to the grid is checked with --meter FTM: it
   has to go in AND out, and --basis net-load (with --line) records that a
   person sized it on power in alone, pending ComEd's export approval.
   With no --kw the memo carries every line on and near the lot.

   OUTSIDE ILLINOIS THE SAME QUESTION IS ASKED (2027-01-02, Thomas: "take an
   address from Jersey and do the entire report run like we do for" an Illinois
   one). The Utilities desk's own reader (scripts/utility-scrub.js) reads the
   lot on the serving utility's map: a --kw over what is published AT THE LOT
   is refused in the same way, a size a person decided is given with --by and
   --note, and what could not be read is said at the top of the memo and stops
   nothing. --pins takes the lot as the county writes it ("Block 12, Lot 3").
   The study is then judged on the line, or the point, that size stands on.

   It reads public services over the network, stores nothing in Firestore and
   writes three files in a folder of its own:
     study.json      every reading, as the page would hold it
     go-no-go.md     the decision, its conditions, the gates and what was NOT read
     board-row.csv   the tracking board's columns and this site's row
     Feasibility 1 - <address>.pptx   (level 1; editable slides)

     node scripts/feasibility-run.js --address "1000 Channahon Rd, Joliet, IL 60436" --brand "<whose study it is>"
          [--lat 41.48 --lng -88.14] [--level 0|1] [--scope bess] [--kw 2000 --kwh 8000] [--pins 11-11-111-001-0000,...] [--meter FTM|BTM] [--host-peak 850] [--drawing <the site package's folder>] [--line <feeder> --by "<who>" --date 2026-12-30 --note "<why>" --basis net-load] [--prepared-for "<who>"] [--acres 4.2] [--out work/devco] [--licensed] */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..');
function arg(argv, k, d) { var i = argv.indexOf(k); return i >= 0 && argv[i + 1] != null && String(argv[i + 1]).indexOf('--') !== 0 ? argv[i + 1] : d; }
function str(v) { return v == null ? '' : String(v).trim(); }
/* THE STUDY IS JUDGED ON THE LINE THE SIZE STANDS ON (2026-12-30). The hosting
   door ranks the lines at ONE point; the size check reads the whole lot, so a
   study could size a battery on one line and tell its reader to ask the utility
   about another. The door is asked for the check's line by name, and where that
   line is published on another part of the lot (or off it, by a person's
   decision) it is asked again where the line is. Nothing is re-derived: the
   figures are the door's own for that line. */
function onLine(hosting, line) {
  return async function (body) {
    var first = await hosting(body), b = first && first.body, sized = { onLot: line.onLot === true, ft: line.ft, atPoint: true };
    if (!b || b.coverage !== 'read') return first;
    if (b.asked && b.asked.used) { b.asked.sized = sized; return first; }
    var there = line.at ? await hosting(Object.assign({}, body, { lat: line.at.lat, lng: line.at.lng })) : null, t = there && there.body;
    if (!t || t.coverage !== 'read' || !t.asked || !t.asked.used) throw new Error('the map answered here, but not for ' + line.line + ', the line this size stands on');
    sized.atPoint = false;
    var here = (b.circuits || []).slice();
    return { status: there.status, body: Object.assign({}, t, { circuits: here.concat([t.circuits[t.best]]), best: here.length, asked: Object.assign({}, t.asked, { sized: sized }) }) };
  };
}
/* the same, for a utility that publishes points and names none: the door is asked where the point is */
function atThePoint(hosting, line, what) {
  return async function (body) {
    var r = await hosting(Object.assign({}, body, { lat: line.at.lat, lng: line.at.lng, circuit: '' })), b = r && r.body;
    if (b && b.coverage === 'read') b.asked = { circuit: what, used: true, sized: { onLot: line.onLot === true, ft: line.ft, atPoint: false, point: true } };
    return r;
  };
}
function slug(s) { return str(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'site'; }

/* Where the site is: the coordinates given, or an address that resolves to the property itself. The ONE rule;
   the Land desk's site package (scripts/site-package.js) locates by it too, and words its own refusal from `found`.
   opts: { address, lat, lng } ; eng: { geocode } */
async function locate(opts, eng) {
  var address = str(opts.address), lat = opts.lat === '' || opts.lat == null ? NaN : Number(opts.lat), lng = opts.lng === '' || opts.lng == null ? NaN : Number(opts.lng);
  if (isFinite(lat) && isFinite(lng)) return { lat: lat, lng: lng, basis: 'coordinates given' };
  if (!address) throw Object.assign(new Error('Give an address, or --lat and --lng.'), { usage: true });
  var g = await eng.geocode(address);
  if (!g || g.precision !== 'exact')
    throw Object.assign(new Error('That address resolved only to ' + (g && g.precision ? 'its ' + g.precision : 'no match') + (g && g.resolved ? ' (' + g.resolved + ')' : '') +
      ', not to the property itself. A study there would be of another property. Give --lat and --lng from the county\'s parcel viewer.'), { notLocated: true, found: { precision: str(g && g.precision), resolved: str(g && g.resolved) } });
  return { lat: g.lat, lng: g.lng, basis: 'address match (' + str(g.provider) + ')', resolved: str(g.resolved) };
}

/* Where the drawing in a site package's folder stands the battery. A folder with none, or one of another site, is refused: a mark on the wrong lot is worse than no mark. */
function standing(dir, located) {
  var man = null, p, ft;
  try { man = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch (e) { throw Object.assign(new Error('--drawing is the folder scripts/site-package.js made: no package.json could be read there.'), { usage: true }); }
  p = man && man.placed;
  if (!p || !Array.isArray(p.at) || !isFinite(p.at[0]) || !isFinite(p.at[1])) throw Object.assign(new Error('That drawing stands no battery on the lot, or was made before the folder said where. Run scripts/site-package.js again.'), { usage: true });
  ft = Math.sqrt(Math.pow((p.at[0] - located.lng) * Math.cos(located.lat * Math.PI / 180), 2) + Math.pow(p.at[1] - located.lat, 2)) * 364567;
  if (ft > 5280) throw Object.assign(new Error('The battery on that drawing stands ' + Math.round(ft / 528) / 10 + ' miles from this site. It is another site\'s drawing.'), { usage: true });
  return { lat: Number(p.at[1]), lon: Number(p.at[0]), cabinets: p.cabinets, sheet: p.sheet || '' };
}

/* opts: { address, lat, lng, level, scope, kw, kwh, brand, preparedFor, acres, out, now } ; eng: site-engines.make() or a stand-in */
async function run(opts, eng) {
  var address = str(opts.address), located = await locate(opts, eng);
  /* the state and the ZIP are read off the address by the platform's own readers, never a second pattern here */
  var A = require(path.join(ROOT, 'api', '_lib', 'agent-sites')), BR = require(path.join(ROOT, 'api', '_lib', 'portfolio', 'site-bridge'));
  var card = { address: address || located.resolved || '', state: str(A.stateFromAddress(address)), zip: str(BR.zipFromAddress(address)) };
  if (opts.acres != null && opts.acres !== '' && isFinite(Number(opts.acres))) card.lotAcres = Number(opts.acres);
  /* the battery a person planned for the site, as the page's sizer would hand it over */
  var kw = Number(opts.kw), kwh = Number(opts.kwh);
  if (opts.kw != null && opts.kw !== '' && kw > 0) card.size = { kw: kw, kwh: opts.kwh != null && opts.kwh !== '' && kwh > 0 ? kwh : null };
  /* what a person knows of the hookup, as Site Finder's card hands it over: a state's storage payment turns on both, and neither is in any public record */
  var side = str(opts.meter).toUpperCase(), peak = Number(opts.hostPeak);
  if (side === 'BTM' || side === 'FTM') card.meter = side;
  if (opts.hostPeak != null && opts.hostPeak !== '') {
    if (!(peak > 0) || !isFinite(peak)) throw Object.assign(new Error('The host\'s peak load is a number of kW: --host-peak 850.'), { usage: true });
    card.hostPeakKw = peak;
  }
  /* the folder scripts/site-package.js made for this site: its drawing says where the battery stands, and the deck's photograph marks that spot */
  if (str(opts.drawing)) card.drawn = standing(str(opts.drawing), located);
  var H = require(path.join(ROOT, 'api', 'site-catalog'))._helpers, scope = str(opts.scope) === 'bess' ? 'bess' : '', level = Number(opts.level) === 0 || (scope && (opts.level == null || opts.level === '')) ? 0 : 1;
  if (scope && level !== 0) throw Object.assign(new Error('The battery\'s own study is a Feasibility 0: use --scope bess with --level 0.'), { usage: true });
  /* the size against the utility's map, before a file is written: opts.checkSize is scripts/site-size-check.js's own reader */
  var check = null;
  if (opts.checkSize && (!card.state || card.state === 'IL')) {
    check = await opts.checkSize({ address: address, lat: located.lat, lon: located.lng, pins: opts.pins || [], meter: opts.meter || '', kw: card.size ? card.size.kw : '', kwh: card.size && card.size.kwh || '', decision: opts.decision || null,
      notSized: card.size ? '' : 'the study sizes it' });
    /* no ComEd line anywhere near is another utility's ground, not a size that failed */
    if (check && check.stops.length && check.stops.every(function (s) { return s.code === 'no-line'; }) && !check.lines.length) check = null;
    if (check && check.status === 'stop' && card.size)
      throw Object.assign(new Error('The size was not cleared, so no study was made. ' + check.stops.map(function (s) { return s.words; }).join(' ')), { sizeStopped: true });
  }
  /* everybody else's utility, by the Utilities desk's reader: opts.checkLot answers as asCheck does (scripts/_lib/utility-scrub.js) */
  if (opts.checkLot && card.state && card.state !== 'IL') {
    check = await opts.checkLot({ address: address, geo: { lat: located.lat, lng: located.lng, precision: 'exact', provider: located.basis }, lot: (opts.pins || []).join(', '), meter: opts.meter || '', kw: card.size ? card.size.kw : null, decision: opts.decision || null });
    if (check && check.status === 'stop' && card.size)
      throw Object.assign(new Error('The size was not cleared, so no study was made. ' + check.stops.map(function (s) { return s.words; }).concat(check.notes.filter(function (s) { return /^BIGGER OPTION/.test(s); })).join(' ')), { sizeStopped: true });
  }
  var line = check && check.sizedOn || null;
  if (line && line.line) card.circuit = { id: line.line };
  var deps = { atlas: eng.atlas, hosting: line && line.point ? atThePoint(eng.hosting, line, 'the published point with the most load capacity ' + (line.onLot ? 'on the lot' : 'at the lot')) : line ? onLine(eng.hosting, line) : eng.hosting, parcel: eng.parcel, network: eng.network, water: eng.water };
  if (eng.vicinity) deps.vicinity = eng.vicinity;
  if (eng.lotMap) deps.lotMap = eng.lotMap;
  if (opts.image) deps.image = opts.image; if (opts.structures) deps.structures = opts.structures;
  var res = await H.readFeasibility(null, eng.caller.orgId, 0, { lat: located.lat, lng: located.lng, level: level, scope: scope, brand: str(opts.brand), preparedFor: str(opts.preparedFor), card: card }, eng.caller, { headers: {} }, deps);
  var study = res.study, day = str(opts.now || study.at).slice(0, 10);
  var dir = path.join(opts.out || path.join('work', 'devco'), day + '-' + slug(address || (located.lat.toFixed(5) + '-' + located.lng.toFixed(5))));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'study.json'), JSON.stringify(study, null, 1));
  var deckPath = '';
  if (res.deck && res.deck.base64) { deckPath = path.join(dir, res.deck.name); fs.writeFileSync(deckPath, Buffer.from(res.deck.base64, 'base64')); }
  if (check) fs.writeFileSync(path.join(dir, 'size-check.json'), JSON.stringify(check, null, 1));
  var md = (check ? sizeWords(check) : '') + memo(study, { located: located, brand: str(opts.brand), deck: deckPath ? path.basename(deckPath) : '', slides: res.deck ? res.deck.slides : 0 });
  fs.writeFileSync(path.join(dir, 'go-no-go.md'), md);
  var q = study.qualification, rowPath = '';
  if (q && q.crm && Array.isArray(q.crm.header)) { rowPath = path.join(dir, 'board-row.csv'); fs.writeFileSync(rowPath, csv([q.crm.header, q.crm.row])); }
  var rec = study.recommendation || {};
  return { dir: dir, memo: md, deck: deckPath, slides: res.deck ? res.deck.slides : 0, level: level, located: located,
    decision: rec.decision || '', words: rec.words || '', text: rec.text || '',
    cases: (study.decisions || []).map(function (d) { return { key: d.key, title: d.title, decision: d.decision, words: d.words, primary: !!d.primary }; }),
    sizeCheck: check ? { status: check.status, stops: check.stops.map(function (s) { return s.words; }), options: require('./_lib/size-check').optionWords(check) } : null,
    notRead: (study.notRead || []).length, gaps: (study.gaps || []).length, scope: study.scope || '', row: rowPath,
    gate: q && q.verdict ? { key: q.verdict.key, label: q.verdict.label, group: q.verdict.groupTitle } : null };
}
function csv(rows) { return rows.map(function (r) { return r.map(function (v) { var s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\r\n') + '\r\n'; }

function sizeWords(c) {
  return '# ' + (c.title || 'ComEd lines at this lot: ' + (c.status === 'clear' ? 'clear' : 'STOP, a person decides before a size is used')) + '\n\n' +
    c.stops.map(function (s) { return '- **' + s.words + '**'; }).concat(require('./_lib/size-check').optionWords(c).map(function (s) { return '- **' + s + '**'; }),c.notes.map(function (s) { return '- ' + s; })).join('\n') + '\n\n';
}

/* the memo is the study's own words, in order; nothing is judged here */
function memo(st, x) {
  var L = [], rec = st.recommendation || {}, site = st.site || {};
  L.push('# ' + str(st.title) + (str(site.address) ? ': ' + str(site.address) : ''));
  L.push('');
  L.push((x.brand ? x.brand + ' · ' : '') + str(st.at).slice(0, 10) + ' · located by ' + x.located.basis + ' at ' + Number(x.located.lat).toFixed(5) + ', ' + Number(x.located.lng).toFixed(5));
  L.push('');
  L.push('## Recommendation: ' + (str(rec.words) || 'not reached'));
  if (str(rec.text)) L.push(''), L.push(str(rec.text));
  (st.decisions || []).forEach(function (d) {
    L.push(''); L.push('### ' + str(d.title) + (d.primary ? ' (the primary case)' : '') + ': ' + str(d.words));
    (d.reasons || []).forEach(function (r) { L.push('- ' + str(r)); });
    if ((d.conditions || []).length) { L.push(''); L.push('Conditions:'); d.conditions.forEach(function (c) { L.push('- ' + str(c)); }); }
  });
  var sm = st.summary || {};
  if ((sm.strengths || []).length) { L.push(''); L.push('## For the site'); sm.strengths.forEach(function (s) { L.push('- ' + str(s)); }); }
  if ((sm.challenges || []).length) { L.push(''); L.push('## Against it'); sm.challenges.forEach(function (s) { L.push('- ' + str(s)); }); }
  /* the three gates, each check in the study's own words */
  var q = st.qualification;
  if (q && q.verdict && Array.isArray(q.gates)) {
    L.push(''); L.push('## The gates: ' + str(q.verdict.label) + ' (' + str(q.verdict.groupTitle) + ')');
    (q.verdict.reasons || []).forEach(function (r) { L.push('- ' + str(r)); });
    q.gates.forEach(function (g) {
      var t = g.tally || {};
      L.push(''); L.push('### ' + str(g.title) + ': ' + (t.pass || 0) + ' pass, ' + (t.conditional || 0) + ' conditional, ' + (t.risk || 0) + ' fail, ' + ((t.open || 0) + (t.unknown || 0)) + ' open or not read');
      (g.checks || []).forEach(function (k) { L.push('- ' + k.n + '. ' + str(k.label) + ' [' + str(k.status) + ']' + (str(k.value) ? ': ' + str(k.value) : '') + (str(k.note) ? '. ' + str(k.note) : '')); });
    });
    if ((q.verdict.next || []).length) { L.push(''); L.push('Next:'); q.verdict.next.forEach(function (x) { L.push('- ' + str(x)); }); }
  }
  if ((st.gaps || []).length) { L.push(''); L.push('## Data gaps'); st.gaps.forEach(function (g) { L.push('- ' + str(g.item) + (str(g.why) ? ': ' + str(g.why) : '') + (str(g.who) ? ' (' + str(g.who) + ')' : '')); }); }
  if ((st.notRead || []).length) { L.push(''); L.push('## Not read in this study'); st.notRead.forEach(function (n) { L.push('- ' + (typeof n === 'string' ? n : str(n.label || n.item || n.source) + (str(n.why || n.message) ? ': ' + str(n.why || n.message) : ''))); }); }
  L.push('');
  if (x.deck) L.push('Deck: ' + x.deck + ' (' + x.slides + ' slides, editable).');
  L.push('This is a screening study from public records read on the day above. Capacity is the utility\'s to confirm; nothing here is an offer or a commitment.');
  return L.join('\n') + '\n';
}

module.exports = { run: run, memo: memo, locate: locate };

if (require.main === module) {
  var argv = process.argv.slice(2);
  if (!arg(argv, '--address') && !arg(argv, '--lat')) { console.error('--address "<street, city, state zip>" (or --lat and --lng) is required'); process.exit(2); }
  var eng = require('./_lib/site-engines').make({ licensed: argv.indexOf('--licensed') >= 0 });
  run({ address: arg(argv, '--address', ''), lat: arg(argv, '--lat', ''), lng: arg(argv, '--lng', ''), level: arg(argv, '--level', arg(argv, '--scope', '') === 'bess' ? '0' : '1'), scope: arg(argv, '--scope', ''),
    kw: arg(argv, '--kw', ''), kwh: arg(argv, '--kwh', ''), brand: arg(argv, '--brand', ''),
    checkSize: function (site) { var Z = require('./site-size-check'); return Z.run([site], {}).then(function (r) { return r.sites[0]; }); },
    checkLot: function (site) { var U = require('./_lib/utility-scrub'); return require('./utility-scrub').readSite(site, eng, { now: new Date().toISOString() }).then(function (read) { return U.asCheck(U.judge(Object.assign({ id: 'this site', utility: '', notes: '' }, site), read), site); }); },
    meter: arg(argv, '--meter', ''), hostPeak: arg(argv, '--host-peak', argv.indexOf('--host-peak') >= 0 ? 'missing' : ''), pins: arg(argv, '--pins', '').split(',').map(str).filter(Boolean), decision: arg(argv, '--line', '') || arg(argv, '--by', '') ? { line: arg(argv, '--line', ''), by: arg(argv, '--by', ''), date: arg(argv, '--date', ''), note: arg(argv, '--note', ''), basis: arg(argv, '--basis', '') } : null,
    drawing: arg(argv, '--drawing', ''), preparedFor: arg(argv, '--prepared-for', ''), acres: arg(argv, '--acres', ''), out: arg(argv, '--out', '') }, eng)
    .then(function (r) {
      eng.close(); process.stdout.write(r.memo + '\n');
      console.log(JSON.stringify({ ok: true, dir: r.dir, deck: r.deck, slides: r.slides, decision: r.decision, words: r.words, cases: r.cases, scope: r.scope, gate: r.gate, row: r.row, sizeCheck: r.sizeCheck })); process.exit(0);
    }, function (e) {
      eng.close(); console.error((e && (e.notLocated || e.usage || e.sizeStopped) ? '' : 'The study did not run: ') + (e && e.message || e));
      console.log(JSON.stringify({ ok: false, error: String(e && e.message || e).slice(0, 300), notLocated: !!(e && e.notLocated), sizeStopped: !!(e && e.sizeStopped) })); process.exit(e && e.usage ? 2 : 1);
    });
}
