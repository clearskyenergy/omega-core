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

   An address must resolve to the property itself. A match that is only the
   middle of a town or a ZIP is refused, because a study there would be of
   another property; give --lat and --lng from the county's viewer instead.

   It reads public services over the network, stores nothing in Firestore and
   writes three files in a folder of its own:
     study.json      every reading, as the page would hold it
     go-no-go.md     the decision, its conditions and what was NOT read
     Feasibility 1 - <address>.pptx   (level 1; editable slides)

     node scripts/feasibility-run.js --address "1000 Channahon Rd, Joliet, IL 60436" --brand "<whose study it is>"
          [--lat 41.48 --lng -88.14] [--level 0|1] [--prepared-for "<who>"] [--acres 4.2] [--out work/devco] [--licensed] */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..');
function arg(argv, k, d) { var i = argv.indexOf(k); return i >= 0 && argv[i + 1] != null && String(argv[i + 1]).indexOf('--') !== 0 ? argv[i + 1] : d; }
function str(v) { return v == null ? '' : String(v).trim(); }
function slug(s) { return str(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'site'; }

/* opts: { address, lat, lng, level, brand, preparedFor, acres, out, now } ; eng: site-engines.make() or a stand-in */
async function run(opts, eng) {
  var address = str(opts.address), lat = opts.lat === '' || opts.lat == null ? NaN : Number(opts.lat), lng = opts.lng === '' || opts.lng == null ? NaN : Number(opts.lng);
  var located = null;
  if (isFinite(lat) && isFinite(lng)) located = { lat: lat, lng: lng, basis: 'coordinates given' };
  else {
    if (!address) throw Object.assign(new Error('Give an address, or --lat and --lng.'), { usage: true });
    var g = await eng.geocode(address);
    if (!g || g.precision !== 'exact')
      throw Object.assign(new Error('That address resolved only to ' + (g && g.precision ? 'its ' + g.precision : 'no match') + (g && g.resolved ? ' (' + g.resolved + ')' : '') +
        ', not to the property itself. A study there would be of another property. Give --lat and --lng from the county\'s parcel viewer.'), { notLocated: true });
    located = { lat: g.lat, lng: g.lng, basis: 'address match (' + str(g.provider) + ')', resolved: str(g.resolved) };
  }
  /* the state and the ZIP are read off the address by the platform's own readers, never a second pattern here */
  var A = require(path.join(ROOT, 'api', '_lib', 'agent-sites')), BR = require(path.join(ROOT, 'api', '_lib', 'portfolio', 'site-bridge'));
  var card = { address: address || located.resolved || '', state: str(A.stateFromAddress(address)), zip: str(BR.zipFromAddress(address)) };
  if (opts.acres != null && opts.acres !== '' && isFinite(Number(opts.acres))) card.lotAcres = Number(opts.acres);
  var H = require(path.join(ROOT, 'api', 'site-catalog'))._helpers, level = Number(opts.level) === 0 ? 0 : 1;
  var deps = { atlas: eng.atlas, hosting: eng.hosting, parcel: eng.parcel, network: eng.network, water: eng.water };
  if (opts.image) deps.image = opts.image; if (opts.structures) deps.structures = opts.structures;
  var res = await H.readFeasibility(null, eng.caller.orgId, 0, { lat: located.lat, lng: located.lng, level: level, brand: str(opts.brand), preparedFor: str(opts.preparedFor), card: card }, eng.caller, { headers: {} }, deps);
  var study = res.study, day = str(opts.now || study.at).slice(0, 10);
  var dir = path.join(opts.out || path.join('work', 'devco'), day + '-' + slug(address || (located.lat.toFixed(5) + '-' + located.lng.toFixed(5))));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'study.json'), JSON.stringify(study, null, 1));
  var deckPath = '';
  if (res.deck && res.deck.base64) { deckPath = path.join(dir, res.deck.name); fs.writeFileSync(deckPath, Buffer.from(res.deck.base64, 'base64')); }
  var md = memo(study, { located: located, brand: str(opts.brand), deck: deckPath ? path.basename(deckPath) : '', slides: res.deck ? res.deck.slides : 0 });
  fs.writeFileSync(path.join(dir, 'go-no-go.md'), md);
  var rec = study.recommendation || {};
  return { dir: dir, memo: md, deck: deckPath, slides: res.deck ? res.deck.slides : 0, level: level, located: located,
    decision: rec.decision || '', words: rec.words || '', text: rec.text || '',
    cases: (study.decisions || []).map(function (d) { return { key: d.key, title: d.title, decision: d.decision, words: d.words, primary: !!d.primary }; }),
    notRead: (study.notRead || []).length, gaps: (study.gaps || []).length };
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
  if ((st.gaps || []).length) { L.push(''); L.push('## Data gaps'); st.gaps.forEach(function (g) { L.push('- ' + str(g.item) + (str(g.why) ? ': ' + str(g.why) : '') + (str(g.who) ? ' (' + str(g.who) + ')' : '')); }); }
  if ((st.notRead || []).length) { L.push(''); L.push('## Not read in this study'); st.notRead.forEach(function (n) { L.push('- ' + (typeof n === 'string' ? n : str(n.label || n.item || n.source) + (str(n.why || n.message) ? ': ' + str(n.why || n.message) : ''))); }); }
  L.push('');
  if (x.deck) L.push('Deck: ' + x.deck + ' (' + x.slides + ' slides, editable).');
  L.push('This is a screening study from public records read on the day above. Capacity is the utility\'s to confirm; nothing here is an offer or a commitment.');
  return L.join('\n') + '\n';
}

module.exports = { run: run, memo: memo };

if (require.main === module) {
  var argv = process.argv.slice(2);
  if (!arg(argv, '--address') && !arg(argv, '--lat')) { console.error('--address "<street, city, state zip>" (or --lat and --lng) is required'); process.exit(2); }
  var eng = require('./_lib/site-engines').make({ licensed: argv.indexOf('--licensed') >= 0 });
  run({ address: arg(argv, '--address', ''), lat: arg(argv, '--lat', ''), lng: arg(argv, '--lng', ''), level: arg(argv, '--level', '1'), brand: arg(argv, '--brand', ''),
    preparedFor: arg(argv, '--prepared-for', ''), acres: arg(argv, '--acres', ''), out: arg(argv, '--out', '') }, eng)
    .then(function (r) {
      eng.close(); process.stdout.write(r.memo + '\n');
      console.log(JSON.stringify({ ok: true, dir: r.dir, deck: r.deck, slides: r.slides, decision: r.decision, words: r.words, cases: r.cases })); process.exit(0);
    }, function (e) {
      eng.close(); console.error((e && (e.notLocated || e.usage) ? '' : 'The study did not run: ') + (e && e.message || e));
      console.log(JSON.stringify({ ok: false, error: String(e && e.message || e).slice(0, 300), notLocated: !!(e && e.notLocated) })); process.exit(e && e.usage ? 2 : 1);
    });
}
