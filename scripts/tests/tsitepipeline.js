/* Site Finder pipeline — the CRM on a starred site.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Holds: the order of the stages and steps, that one change writes its own
   log row, that the assignee is never the rep who found the site, that a
   helper's change is logged under the helper's name, and that the page
   writes only through OmegaSiteSaves.track(). */
'use strict';
var fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
var root = path.join(__dirname, '..', '..');
var P = require(path.join(root, 'omega-site-pipeline.js'));
var html = fs.readFileSync(path.join(root, 'clearsky-sitefinder.html'), 'utf8');
var fails = 0;
function ok(name, fn) {
  try { fn(); console.log('  ✓ ' + name); }
  catch (e) { fails++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
var TOMMY = { email: 'tommy@test.com', name: 'Tommy' }, ANA = { email: 'ana@test.com', name: 'Ana' };
function put(rec, change, me, at) {
  var r = P.apply(rec, change, me, at); if (!r) return rec;
  var out = JSON.parse(JSON.stringify(rec));
  Object.keys(r.fields).forEach(function (k) { out[k] = r.fields[k]; });
  return out;
}

console.log('site pipeline');

ok('stages run pre-dev, dev, interconnection, NTP, construction, energized', function () {
  assert.deepStrictEqual(P.STAGES.map(function (s) { return s.key; }),
    ['predev', 'dev', 'interconnection', 'ntp', 'construction', 'energized']);
});
ok('steps are in the order a site is developed, each in a real stage', function () {
  assert.deepStrictEqual(P.STEPS.map(function (s) { return s.key; }),
    ['ownerContacted', 'loaSent', 'powerConfirmed', 'esaReceived', 'hostDraftSent', 'batterySized',
     'taxModel', 'drawing10', 'sentToEpc', 'ixApproved', 'ntpIssued', 'voltusEnrolled', 'energized']);
  var at = 0;
  P.STEPS.forEach(function (s) {
    var i = P.stageIndex(s.stage); assert(i >= at, s.key + ' is out of stage order'); at = i;
  });
});
ok('a new starred site is in pre-development, nothing done, owner outreach next, unassigned', function () {
  var v = P.view({ siteId: 's1', repEmail: 'tommy@test.com' });
  assert.strictEqual(v.stage, 'predev'); assert.strictEqual(v.done, 0);
  assert.strictEqual(v.next.key, 'ownerContacted'); assert.strictEqual(v.assignee, null);
});
ok('a step records who and when, and writes exactly one log row', function () {
  var r = put({ siteId: 's1' }, { step: 'ownerContacted' }, ANA, 1000);
  assert.deepStrictEqual(r.crm.steps.ownerContacted, { at: 1000, by: 'ana@test.com', name: 'Ana' });
  assert.strictEqual(r.activity.length, 1);
  assert.strictEqual(r.activity[0].by, 'ana@test.com');
  assert.strictEqual(r.activity[0].t, 'Marked done: Owner contacted');
  assert.strictEqual(P.view(r).next.key, 'loaSent');
});
ok('marking what is already so writes nothing and logs nothing', function () {
  var r = put({ siteId: 's1' }, { step: 'loaSent' }, ANA, 1);
  assert.strictEqual(P.apply(r, { step: 'loaSent' }, TOMMY, 2), null);
  assert.strictEqual(P.apply(r, { assign: null }, TOMMY, 2), null);
});
ok('unticking a step is logged too', function () {
  var r = put(put({}, { step: 'loaSent' }, ANA, 1), { step: 'loaSent', done: false }, TOMMY, 2);
  assert.strictEqual(P.done(r, 'loaSent'), false);
  assert.strictEqual(r.activity[1].t, 'Marked not done: LOA sent to the utility');
});
ok('assigning never touches the rep who found the site', function () {
  var r = put({ siteId: 's1', repEmail: 'tommy@test.com', repName: 'Tommy' }, { assign: ANA }, TOMMY, 5);
  assert.strictEqual(r.repEmail, 'tommy@test.com');
  assert.strictEqual(r.assignedTo.email, 'ana@test.com');
  assert.strictEqual(r.assignedTo.by, 'tommy@test.com');
  assert(P.mine(r, 'ANA@test.com')); assert(!P.mine(r, 'tommy@test.com'));
  var f = P.apply({ repEmail: 'tommy@test.com' }, { assign: ANA }, TOMMY, 5).fields;
  assert(!('repEmail' in f) && !('repName' in f) && !('uid' in f));
});
ok('a helper on somebody else\'s site is logged under the helper, and the site stays assigned', function () {
  var r = put({}, { assign: TOMMY }, TOMMY, 1);
  assert.strictEqual(r.activity[0].t, 'Took this site');
  r = put(r, { step: 'esaReceived' }, ANA, 2);
  assert.strictEqual(r.assignedTo.email, 'tommy@test.com');
  assert.strictEqual(r.activity[1].by, 'ana@test.com');
  assert.strictEqual(r.crm.steps.esaReceived.name, 'Ana');
});
ok('reassigning names who had it', function () {
  var r = put(put({}, { assign: TOMMY }, TOMMY, 1), { assign: ANA }, TOMMY, 2);
  assert.strictEqual(r.activity[1].t, 'Assigned to Ana (was Tommy)');
  r = put(r, { assign: null }, ANA, 3);
  assert.strictEqual(r.assignedTo, null);
  assert.strictEqual(r.activity[2].t, 'Unassigned (was Ana)');
});
ok('the stage is a person\'s move, logged from and to; ticking steps only suggests', function () {
  var r = {};
  ['ownerContacted', 'loaSent', 'powerConfirmed', 'esaReceived', 'hostDraftSent', 'taxModel']
    .forEach(function (k, i) { r = put(r, { step: k }, TOMMY, i + 1); });
  assert.strictEqual(P.stageOf(r), 'predev');
  assert.strictEqual(P.stageFor(r), 'predev', 'battery not sized yet');
  r = put(r, { size: { kw: 500, kwh: 2000 } }, TOMMY, 10);
  assert.strictEqual(P.stageFor(r), 'dev');
  assert.strictEqual(P.stageOf(r), 'predev', 'nothing moved it');
  r = put(r, { stage: 'dev' }, ANA, 11);
  assert.strictEqual(r.crm.stage, 'dev'); assert.strictEqual(r.crm.stageBy, 'ana@test.com');
  assert.strictEqual(r.activity[r.activity.length - 1].t, 'Moved from Pre-development to Development');
});
ok('battery size is the record\'s own size, and marks its step', function () {
  var r = put({ estimate: { total: 1 } }, { size: { kw: 250, kwh: 1000 } }, TOMMY, 7);
  assert.strictEqual(r.size.kw, 250); assert.strictEqual(r.size.kwh, 1000); assert.strictEqual(r.size.hours, 4);
  assert.strictEqual(r.estimate, null, 'an estimate priced on the old size goes');
  assert(P.done(r, 'batterySized'));
  assert.strictEqual(r.activity[0].t, 'Battery size set to 250 kW / 1,000 kWh');
  assert(P.done({ sizePick: { kw: 300, hours: 2 } }, 'batterySized'), 'the sizer\'s pick counts');
  assert.throws(function () { P.apply({}, { step: 'batterySized' }, TOMMY); }, /battery size/);
  var cleared = put(r, { size: null }, ANA, 8);
  assert.strictEqual(cleared.size, null); assert(!P.done(cleared, 'batterySized'));
  assert.strictEqual(cleared.activity[1].t, 'Battery size cleared');
  assert.strictEqual(P.apply({}, { size: null }, ANA, 8), null, 'nothing to clear logs nothing');
  assert.throws(function () { P.apply({}, { size: { kw: 0, kwh: 10 } }, TOMMY); }, /kW and kWh/);
});
ok('refuses an unknown step, stage, assignee and an empty note', function () {
  assert.throws(function () { P.apply({}, { step: 'nope' }, TOMMY); });
  assert.throws(function () { P.apply({}, { stage: 'nope' }, TOMMY); });
  assert.throws(function () { P.apply({}, { assign: { email: 'not an address' } }, TOMMY); });
  assert.throws(function () { P.apply({}, { note: '   ' }, TOMMY); });
  assert.throws(function () { P.apply({}, { step: 'loaSent' }, { email: '' }); });
});
ok('the timeline is the activity and the call log together, newest first', function () {
  var r = put({ notes: [{ ts: 50, rep: 'Tommy', t: 'Call · Left a message' }] }, { note: 'Sent the LOA by email' }, ANA, 100);
  var tl = P.timeline(r);
  assert.deepStrictEqual(tl.map(function (x) { return x.t; }), ['Sent the LOA by email', 'Call · Left a message']);
  assert.strictEqual(tl[0].who, 'Ana');
});
ok('Mine, Unassigned and stage filters, and their counts', function () {
  var rows = [put({ id: 'a' }, { assign: TOMMY }, TOMMY, 1), put({ id: 'b' }, { assign: ANA }, TOMMY, 1),
    { id: 'c' }, put({ id: 'd' }, { stage: 'ntp' }, TOMMY, 1)];
  var t = P.tally(rows, 'tommy@test.com');
  assert.deepStrictEqual([t.all, t.mine, t.unassigned, t.stages.predev, t.stages.ntp], [4, 1, 2, 3, 1]);
  assert.deepStrictEqual(P.filter(rows, 'mine', '', 'tommy@test.com').map(function (r) { return r.id; }), ['a']);
  assert.deepStrictEqual(P.filter(rows, 'unassigned', 'ntp', 'x').map(function (r) { return r.id; }), ['d']);
});

/* Through the real saves module, in its scoped local mode. */
function saves(email) {
  var storage = saves.storage, ctx = { window: { localStorage: {
    getItem: function (k) { return storage[k] || null; }, setItem: function (k, v) { storage[k] = v; } } } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'omega-site-pipeline.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'omega-site-saves.js'), 'utf8'), ctx);
  var S = ctx.window.OmegaSiteSaves;
  S.init('test.com', { uid: 'u1', email: email, displayName: email.split('@')[0] }, function () {});
  return S;
}
saves.storage = {};
ok('track() writes the change and its row on the saved site; an unstarred site is refused', function () {
  var S = saves('tommy@test.com'), err1, row;
  S.track('site:1.00000,2.00000', { step: 'ownerContacted' }, function (e) { err1 = e; });
  assert.strictEqual(err1.code, 'NO_SUCH_SITE');
  S.save({ id: 'site:1.00000,2.00000', addr: '1 Main St', lat: 1, lon: 2 }, function () {});
  S.track('site:1.00000,2.00000', { step: 'ownerContacted' }, function (e, r) { row = r; });
  S.track('site:1.00000,2.00000', { assign: { email: 'tommy@test.com', name: 'Tommy' } }, function (e, r) { row = r; });
  assert(row.crm.steps.ownerContacted.at > 0);
  assert.strictEqual(row.assignedTo.email, 'tommy@test.com');
  assert.strictEqual(row.repEmail, 'tommy@test.com');
  assert.strictEqual(row.activity.length, 2);
  assert.strictEqual(S.get('site:1.00000,2.00000').activity[1].t, 'Took this site');
  S.track('site:1.00000,2.00000', { step: 'ownerContacted' }, function (e, r) { row = r; });
  assert.strictEqual(row.activity.length, 2, 'a no-op logs nothing');
});
ok('a plain patch cannot write the pipeline fields', function () {
  var S = saves('tommy@test.com'), err;
  ['crm', 'assignedTo', 'activity'].forEach(function (k) {
    var f = {}; f[k] = k === 'activity' ? [] : {}; err = null;
    S.patch('site:1.00000,2.00000', f, function (e) { err = e; });
    assert.strictEqual(err && err.code, 'BAD_FIELD', k);
  });
});

ok('the page loads the pipeline before the saves module and writes only through track()', function () {
  assert(html.indexOf('omega-site-pipeline.js') > 0 &&
    html.indexOf('omega-site-pipeline.js') < html.indexOf('omega-site-saves.js"'));
  assert(/OmegaSiteSaves\.track\(r\.id, change/.test(html));
  assert(!/patch\([^)]*(crm|assignedTo|activity)\s*:/.test(html), 'no patch of pipeline fields');
  assert(!/STAGES\s*=\s*\[/.test(html) && !/Owner contacted/.test(html), 'the page carries no second list of stages or steps');
  assert(/OmegaSiteSaves\.track\(id, \{ size:/.test(html) && /track\(rr\.id, \{ size: null \}/.test(html), 'the sizer logs its changes too');
  assert(/\.concat\(exportReach\(r\), pipeCsv\(r\)\)/.test(html) && /"stage", "assigned_to"/.test(html), 'the export carries the pipeline');
  assert(/fetch\('\/api\/site-assign'/.test(html), 'an assignment asks the server to mail the person');
  ['id="pipeBar"', 'id="sitePipeline"', 'pipeLineHtml(r)', 'data-pipe-who', 'id="pipeTake"'].forEach(function (k) {
    assert(html.indexOf(k) > 0, 'missing ' + k);
  });
});

if (fails) { console.log('\n' + fails + ' failed'); process.exit(1); }
console.log('\nall passed');
