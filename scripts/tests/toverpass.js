/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   toverpass.js — the ONE OpenStreetMap client (api/grid-atlas.js overpass) asks the mirror with the data a second
   time when it refused, inside the caller's own budget, and never when it answered. 2026-12-30: 6100 S King Dr's
   study read no hydrant, road or pipeline because overpass-api.de had refused once. */
'use strict';
var path = require('path'), Module = require('module'), load = Module._load;
Module._load = function (n) { return n === 'firebase-admin' ? {} : load.apply(this, arguments); };
var L = require(path.join(__dirname, '..', '..', 'api', 'grid-atlas.js'))._lookups(), pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL ' + name + ' ' + JSON.stringify(extra)); } }
function answer(els) { return { ok: true, status: 200, headers: { get: function () { return 'application/json'; } }, json: function () { return Promise.resolve({ elements: els }); }, text: function () { return Promise.resolve(JSON.stringify({ elements: els })); } }; }
/* script: per host, what each ask gets: an array of elements, or an HTTP status that refuses */
async function run(script, ms) {
  var asked = [], real = global.fetch, t0 = Date.now(), out = {};
  global.fetch = function (url) {
    var host = new URL(String(url)).hostname, left = script[host] || [], next = left.length > 1 ? left.shift() : left[0]; asked.push(host);
    return Array.isArray(next) ? Promise.resolve(answer(next)) : Promise.resolve({ ok: false, status: next || 503, headers: { get: function () { return ''; } }, json: function () { return Promise.resolve({}); }, text: function () { return Promise.resolve(''); } });
  };
  try { out.els = await L.overpass('[out:json];', ms); } catch (e) { out.err = String(e && e.message || e); }
  global.fetch = real; out.asked = asked; out.ms = Date.now() - t0; return out;
}
var DE = 'overpass-api.de', KU = 'overpass.kumi.systems', CH = 'overpass.osm.ch', hit = [{ type: 'node', id: 1 }];
(async function () {
  var r = await Promise.all([0]).then(function () { return run({ [DE]: [429, hit], [KU]: [429], [CH]: [[]] }, 20000); });
  ok('refused once, then answered: the second ask is what is read, not the empty mirror', r.els && r.els.length === 1 && r.asked.join() === [DE, KU, CH, DE].join(), r);
  r = await run({ [DE]: [429], [KU]: [429], [CH]: [429] }, 20000);
  ok('refused twice is a failure, asked twice and no more', !!r.err && r.asked.filter(function (h) { return h === DE; }).length === 2, r);
  r = await run({ [DE]: [[]], [KU]: [429], [CH]: [[]] }, 20000);
  ok('an answer with nothing in it is an answer: not asked again', r.els && r.els.length === 0 && r.asked.join() === [DE, KU, CH].join(), r);
  r = await run({ [DE]: [hit] }, 20000);
  ok('answered the first time: one ask', r.asked.join() === DE && r.ms < 1000, r);
  r = await run({ [DE]: [429], [KU]: [hit] }, 20000);
  ok('a fallback that has the data ends it', r.els && r.els.length === 1 && r.asked.join() === [DE, KU].join(), r);
  r = await run({ [DE]: [429], [KU]: [429], [CH]: [429] }, 5000);
  ok('no budget left for a real second ask: none is made', !!r.err && r.asked.length === 3 && r.ms < 1500, r);
  console.log('toverpass: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
