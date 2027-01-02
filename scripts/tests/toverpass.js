/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   toverpass.js — the ONE OpenStreetMap client (api/grid-atlas.js overpass) asks the mirror with the data a second
   time when it refused, inside the caller's own budget, and never when it answered. 2026-12-30: 6100 S King Dr's
   study read no hydrant, road or pipeline because overpass-api.de had refused once. */
'use strict';
var path = require('path'), Module = require('module'), load = Module._load;
Module._load = function (n) { return n === 'firebase-admin' ? {} : load.apply(this, arguments); };
var L = require(path.join(__dirname, '..', '..', 'api', 'grid-atlas.js'))._lookups(), pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL ' + name + ' ' + JSON.stringify(extra)); } }
function answer(x) { var body = Array.isArray(x) ? { elements: x } : x; return { ok: true, status: 200, headers: { get: function () { return 'application/json'; } }, json: function () { return Promise.resolve(body); }, text: function () { return Promise.resolve(JSON.stringify(body)); } }; }
/* script: per host, what each ask gets: an array of elements, or an HTTP status that refuses */
async function run(script, ms) {
  var asked = [], real = global.fetch, t0 = Date.now(), out = {};
  global.fetch = function (url) {
    var host = new URL(String(url)).hostname, left = script[host] || [], next = left.length > 1 ? left.shift() : left[0]; asked.push(host);
    return Array.isArray(next) || next && next.elements ? Promise.resolve(answer(next)) : Promise.resolve({ ok: false, status: next || 503, headers: { get: function () { return ''; } }, json: function () { return Promise.resolve({}); }, text: function () { return Promise.resolve(''); } });
  };
  try { out.els = await L.overpass('[out:json];', ms); } catch (e) { out.err = String(e && e.message || e); }
  global.fetch = real; out.asked = asked; out.ms = Date.now() - t0; return out;
}
var PC = 'overpass.private.coffee', DE = 'overpass-api.de', hit = [{ type: 'node', id: 1 }], OSM = require(path.join(__dirname, '..', '..', 'api', '_lib', 'osm.js'));
(async function () {
  /* 2027-01-02: a server that holds Switzerland answered every American address with nothing, and studies printed it as
     "no gas pipeline is mapped". Only servers of the whole planet are asked, and one list is read by every server-side reader. */
  ok('no server of one country, and none whose operator keeps it for map editors', OSM.SERVERS.length === 2 && OSM.SERVERS[0].indexOf(PC) > 0 && OSM.SERVERS[1].indexOf(DE) > 0 && !/osm\.ch|openstreetmap\.fr|kumi/.test(OSM.SERVERS.join()), OSM.SERVERS);
  ok('no second list in the server code', ['grid-atlas.js', 'network-proximity.js'].every(function (f) { return !/https:\/\/[a-z.]*overpass[a-z.-]*\//.test(require('fs').readFileSync(path.join(__dirname, '..', '..', 'api', f), 'utf8')); }));
  /* the editor is a page and cannot read the list: its copies are held to it */
  var ed = require('fs').readFileSync(path.join(__dirname, '..', '..', 'editor.html'), 'utf8'), lists = (ed.match(/var OVERPASS = \[[^\]]+\]/g) || []).map(function (x) { return (x.match(/https:[^']+/g) || []).join(); });
  ok('the editor\'s lists are the same servers', lists.length === 3 && lists.every(function (x) { return x === OSM.SERVERS.join(); }), lists);
  var r = await run({ [PC]: [504, hit], [DE]: [503] }, 20000);
  ok('refused once, then answered: the second ask is what is read', r.els && r.els.length === 1 && r.asked.join() === [PC, DE, PC].join(), r);
  r = await run({ [PC]: [429], [DE]: [429] }, 20000);
  ok('refused twice is a failure, asked twice and no more', !!r.err && r.asked.filter(function (h) { return h === PC; }).length === 2, r);
  r = await run({ [PC]: [[]], [DE]: [429] }, 20000);
  ok('an answer with nothing in it is an answer: not asked again', r.els && r.els.length === 0 && r.asked.join() === [PC, DE].join(), r);
  r = await run({ [PC]: [hit] }, 20000);
  ok('answered the first time: one ask', r.asked.join() === PC && r.ms < 1000, r);
  r = await run({ [PC]: [429], [DE]: [hit] }, 20000);
  ok('a fallback that has the data ends it', r.els && r.els.length === 1 && r.asked.join() === [PC, DE].join(), r);
  r = await run({ [PC]: [429], [DE]: [429] }, 5000);
  ok('no budget left for a real second ask: none is made', !!r.err && r.asked.length === 2 && r.ms < 1500, r);
  /* the server's own word that it gave up, sent as a 200 with nothing in it */
  r = await run({ [PC]: [{ elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 25 seconds.' }], [DE]: [429] }, 5000);
  ok('a 200 that says it timed out is a refusal, never "nothing there"', !!r.err && !r.els, r);
  console.log('toverpass: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
