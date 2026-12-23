/* scripts/tests/tfeasibilityrun.js — the Dev Co desk's run: an address in, a go / no-go and the deck out.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   Offline: the engines are stand-ins with the real engines' shapes. The study, the judge and
   the deck writer are the real ones; their own rules are held by tfeasibility.js. */
'use strict';
var assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
var n = 0; function ok(c, m) { assert.ok(c, m); n++; }
/* the door loads the shared auth module, which loads the Firebase SDK: this test reads no database */
var Module = require('module'), load = Module._load;
Module._load = function (name) { if (name === 'firebase-admin') { try { return load.apply(this, arguments); } catch (e) { return {}; } } return load.apply(this, arguments); };
var FR = require('../feasibility-run');

function engines(over) {
  var calls = { geocode: 0, atlas: 0, hosting: 0, parcel: 0, network: 0, water: 0 };
  var e = {
    calls: calls, caller: { uid: 'local-script', orgId: 'clearsky-usa.com', staff: true },
    geocode: function (a) { calls.geocode++; return Promise.resolve(/Somewhere/.test(a) ? { lat: 40, lng: -83, precision: 'area', resolved: 'Columbus, OH', provider: 'census' } : { lat: 40, lng: -83, precision: 'exact', resolved: a, provider: 'census' }); },
    atlas: function () { calls.atlas++; return Promise.resolve({ status: 200, body: { lat: 40, lng: -83, substations: [{ name: 'Hilltop', voltageKv: 138, distanceKm: 2 }] } }); },
    hosting: function () { calls.hosting++; return Promise.resolve({ status: 200, body: { coverage: 'read', utility: { display: 'AEP Ohio', key: 'aep' }, best: { loadKw: 900, storageKw: 1200, id: 'F12' } } }); },
    parcel: function () { calls.parcel++; return Promise.reject(new Error('county layer down')); },
    network: function () { calls.network++; return Promise.resolve({ status: 200, body: { fcc: { status: 'ok', providers: [{ name: 'Carrier A', down: 1000, up: 1000 }] }, fiber: { verdict: 'likely' } } }); },
    water: function () { calls.water++; return Promise.resolve({ whole: true, system: null, flood: { zone: 'X', sfha: false }, surface: null, sources: {} }); }
  };
  Object.keys(over || {}).forEach(function (k) { e[k] = over[k]; });
  return e;
}
var out = fs.mkdtempSync(path.join(os.tmpdir(), 'tfeasrun-'));
var noImage = function () { return Promise.reject(new Error('offline')); };

(async function () {
  /* 1 an address that is the property: the study, the memo and the deck, in a folder of its own */
  var e = engines(), r = await FR.run({ address: '1 Main St, Columbus, OH 43215', brand: 'Stand-in Dev Co', out: out, image: noImage, now: '2026-01-05T00:00:00Z' }, e);
  ok(e.calls.geocode === 1 && e.calls.atlas === 1 && e.calls.hosting === 1 && e.calls.parcel === 1 && e.calls.network === 1 && e.calls.water === 1, 'every engine is asked once, through the hands it was given');
  ok(r.level === 1 && /2026-01-05-1-main-st-columbus-oh-43215$/.test(r.dir) && fs.existsSync(path.join(r.dir, 'study.json')) && fs.existsSync(path.join(r.dir, 'go-no-go.md')), 'the folder, the study and the memo');
  ok(r.deck && /Feasibility 1 - 1 Main St, Columbus, OH 43215\.pptx$/.test(r.deck) && fs.readFileSync(r.deck).slice(0, 2).toString() === 'PK' && r.slides > 20, 'the deck is a PowerPoint file: ' + r.slides + ' slides');
  var st = JSON.parse(fs.readFileSync(path.join(r.dir, 'study.json'), 'utf8'));
  ok(st.site && st.decisions.length === 3 && r.cases.length === 3 && r.cases[0].key === 'bess' && r.cases[0].primary === true, 'three cases, the battery first');
  ok(r.words === st.recommendation.words && r.decision === st.recommendation.decision && r.text === st.recommendation.text, 'the answer is the study\'s own recommendation, word for word');
  ok(r.decision && !/^go$/i.test(r.decision) && !/^go$/i.test(r.words.trim()), 'never a plain Go: ' + r.words);
  var md = r.memo;
  ok(md.indexOf('## Recommendation: ' + st.recommendation.words) > 0 && /Stand-in Dev Co/.test(md) && /located by address match \(census\) at 40\.00000, -83\.00000/.test(md), 'the memo leads with the recommendation, the brand given and how the site was located');
  ok(/Battery storage \(the primary case\)/.test(md) && /### Compute/.test(md) && /## Data gaps/.test(md) && /## Not read in this study/.test(md) && /nothing here is an offer or a commitment/.test(md), 'each case, the gaps and what was not read');
  ok(st.decisions.every(function (d) { return md.indexOf(d.words) > 0 && (d.reasons || []).every(function (x) { return md.indexOf(x) > 0; }); }), 'every reason in the memo is the study\'s');
  ok(JSON.stringify(st).indexOf('OH') > 0 && st.site.address === '1 Main St, Columbus, OH 43215', 'the state is read off the address');

  /* 2 an address that is only the middle of its area is refused, and nothing is read or written */
  var e2 = engines(), bad = null, before = fs.readdirSync(out).length;
  try { await FR.run({ address: 'Somewhere Rd, Columbus, OH', out: out }, e2); } catch (err) { bad = err; }
  ok(bad && bad.notLocated && /not to the property itself/.test(bad.message) && /--lat and --lng/.test(bad.message), 'refused, with what to do: ' + (bad && bad.message.slice(0, 90)));
  ok(e2.calls.atlas === 0 && e2.calls.hosting === 0 && fs.readdirSync(out).length === before, 'no engine is asked and no folder is made');
  var none = null; try { await FR.run({ out: out }, engines()); } catch (err) { none = err; }
  ok(none && none.usage, 'no address and no point is a usage error');

  /* 3 coordinates given: no geocoder, level 0 has no deck */
  var e3 = engines(), r3 = await FR.run({ lat: '40.1', lng: '-83.1', level: '0', out: out, now: '2026-01-05T00:00:00Z' }, e3);
  ok(e3.calls.geocode === 0 && r3.level === 0 && !r3.deck && /located by coordinates given/.test(r3.memo) && /Feasibility 0 study/.test(r3.memo), 'a point from the county viewer; Feasibility 0 is the go / no-go alone');
  ok(/40-10000--83-10000$/.test(r3.dir) || /40-10000-83-10000$/.test(r3.dir), 'the folder is named for the point: ' + path.basename(r3.dir));

  /* 4 an engine that fails is said in the study, and the study still stands */
  var e4 = engines({ hosting: function () { return Promise.reject(new Error('timed out')); } }), r4 = await FR.run({ lat: 40, lng: -83, level: 0, out: out, now: '2026-01-06T00:00:00Z' }, e4);
  ok(r4.cases.length === 3 && /timed out|did not answer|not read/i.test(r4.memo), 'the capacity that was not read is said, never a figure');

  /* 5 this file judges nothing and names nobody */
  var src = fs.readFileSync(path.join(__dirname, '..', 'feasibility-run.js'), 'utf8');
  ok(!/https?:\/\//.test(src) && !/FLOOR|freeKw\s*[<>]|no-go'/.test(src), 'no service address and no threshold of its own');
  ok(!/Wolf|WIP|Solela/.test(src) && /--brand/.test(src), 'whose study it is comes from the argument, never the code');
  console.log('tfeasibilityrun: ' + n + ' checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
