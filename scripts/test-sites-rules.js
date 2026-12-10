/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * The Site Finder pipeline's log under firestore.rules: append-only, one row
 * a write, under the writer's own address; stage, steps and assignee never
 * change without their row. The writes are omega-site-pipeline.js apply()'s
 * own, so the rule and the client are held together.
 * NOT RUN YET, and firestore.rules does not carry the rule: apply
 * firestore.rules.sites-pipeline.addendum first (its header says how).
 * Requires the local Firestore emulator (Java) and @firebase/rules-unit-testing:
 *   firebase emulators:exec --only firestore --project demo-omega-sites "node scripts/test-sites-rules.js"
 * Explicit demo project and localhost endpoint: never contacts a live tenant.
 */
'use strict';
var fs = require('fs'), path = require('path');
var T = require(process.env.RULES_TESTING || '@firebase/rules-unit-testing');
var F = require(process.env.FIREBASE_FIRESTORE || 'firebase/firestore');
var P = require('../omega-site-pipeline.js');
var env, count = 0, org = 'rules.example', id = 'sites/' + org + '__site:1,2';
async function yes(p, m) { try { await T.assertSucceeds(p); } catch (e) { throw new Error('should be allowed: ' + m + ' (' + e.message + ')'); } count++; }
async function no(p, m) { try { await T.assertFails(p); } catch (e) { throw new Error('should be refused: ' + m); } count++; }
function person(uid, domain) { return env.authenticatedContext(uid, { email: uid + '@' + (domain || org), email_verified: true }).firestore(); }
async function seed(data) { await env.withSecurityRulesDisabled(function (ctx) { return F.setDoc(F.doc(ctx.firestore(), id), data); }); }
async function now() { var out; await env.withSecurityRulesDisabled(async function (ctx) { out = (await F.getDoc(F.doc(ctx.firestore(), id))).data(); }); return out; }
var BASE = { orgId: org, siteId: 'site:1,2', saved: true, status: 'target', repEmail: 'tommy@' + org, address: '1 Main St' };
/* What track() sends: the base fields and the pipeline's own patch. */
function patch(rec, change, email) {
  var r = P.apply(rec, change, { email: email, name: email.split('@')[0] });
  return Object.assign({ orgId: org, siteId: rec.siteId, updatedAt: Date.now(), status: rec.status }, r.fields);
}
async function run() {
  var host = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
  env = await T.initializeTestEnvironment({ projectId: 'demo-omega-sites',
    firestore: { host: host[0], port: +host[1], rules: fs.readFileSync(path.join(__dirname, '../firestore.rules'), 'utf8') } });
  await env.clearFirestore();
  var tommy = person('tommy'), ana = person('ana'), eve = person('eve', 'other.example');
  var T_ = 'tommy@' + org, A_ = 'ana@' + org, ref = function (db) { return F.doc(db, id); };

  await seed(BASE);
  /* writes that are not the pipeline's keep working */
  await yes(F.updateDoc(ref(tommy), { status: 'target', ownerPhone: '(312) 555-0100', updatedAt: 1 }), 'a plain edit of a site with no log');
  await yes(F.updateDoc(ref(ana), { status: 'target', saved: false }), 'unstarring');
  await yes(F.updateDoc(ref(ana), { status: 'target', saved: true, notes: [{ ts: 1, rep: 'ana', t: 'Call' }] }), 'a call note');

  /* the pipeline's own writes, every kind, by the assignee and by a helper */
  await yes(F.updateDoc(ref(tommy), patch(await now(), { assign: { email: T_, name: 'Tommy' } }, T_)), 'take a site');
  await yes(F.updateDoc(ref(ana), patch(await now(), { step: 'ownerContacted' }, A_)), 'a helper ticks a step on Tommy\'s site');
  await yes(F.updateDoc(ref(ana), patch(await now(), { size: { kw: 250, kwh: 1000 } }, A_)), 'set the size');
  await yes(F.updateDoc(ref(tommy), patch(await now(), { stage: 'dev' }, T_)), 'move the stage');
  await yes(F.updateDoc(ref(tommy), patch(await now(), { note: 'LOA goes out Monday' }, T_)), 'a note');
  await yes(F.updateDoc(ref(tommy), patch(await now(), { step: 'ownerContacted', done: false }, T_)), 'untick a step');
  await yes(F.updateDoc(ref(ana), patch(await now(), { assign: null }, A_)), 'unassign');
  var rec = await now();
  if (rec.activity.length !== 7) throw new Error('expected 7 log rows, got ' + rec.activity.length);
  await yes(F.updateDoc(ref(ana), { status: 'target', ownerPhone: 'x' }), 'a plain edit once there is a log');

  /* what the rule is for */
  var forged = patch(rec, { step: 'loaSent' }, T_);
  await no(F.updateDoc(ref(ana), forged), 'a row written under a colleague\'s name');
  await no(F.updateDoc(ref(ana), { status: 'target', activity: rec.activity.slice(1) }), 'dropping a row');
  await no(F.updateDoc(ref(ana), { status: 'target', activity: [] }), 'wiping the log');
  await no(F.updateDoc(ref(ana), { status: 'target', activity: F.deleteField() }), 'deleting the log');
  var edited = JSON.parse(JSON.stringify(rec.activity)); edited[0].t = 'Something else';
  await no(F.updateDoc(ref(ana), { status: 'target', activity: edited.concat([{ ts: 9, by: A_, name: 'ana', kind: 'note', t: 'x' }]) }), 'rewriting an earlier row while adding one');
  await no(F.updateDoc(ref(ana), { status: 'target', activity: rec.activity.concat([{ ts: 9, by: A_, kind: 'note', t: 'a' }, { ts: 9, by: A_, kind: 'note', t: 'b' }]) }), 'two rows in one write');
  await no(F.updateDoc(ref(ana), { status: 'target', assignedTo: { email: A_, name: 'Ana', at: 1, by: A_ } }), 'an assignment with no log row');
  await no(F.updateDoc(ref(ana), { status: 'target', crm: { stage: 'energized', steps: {} } }), 'a stage with no log row');
  await no(F.updateDoc(ref(ana), { status: 'target', 'crm.steps.energized': { at: 1, by: T_ } }), 'a step with no log row');
  await no(F.updateDoc(ref(eve), patch(rec, { note: 'hello' }, 'eve@other.example')), 'another workspace');
  await no(F.getDoc(ref(eve)), 'another workspace reading');

  /* at the cap the oldest row drops and the rest shift */
  var full = []; for (var i = 0; i < 500; i++) full.push({ ts: i, by: T_, name: 'tommy', kind: 'note', t: 'n' + i });
  await seed(Object.assign({}, BASE, { activity: full }));
  var capped = patch(await now(), { note: 'row 501' }, A_);
  if (capped.activity.length !== 500) throw new Error('the client caps the log at 500');
  await yes(F.updateDoc(ref(ana), capped), 'a row at the cap');
  await no(F.updateDoc(ref(ana), { status: 'target', activity: full.slice(2).concat([{ ts: 1, by: A_, kind: 'note', t: 'a' }, { ts: 2, by: A_, kind: 'note', t: 'b' }]) }), 'dropping two at the cap');

  await env.cleanup();
  console.log('test-sites-rules: ' + count + ' assertions passed');
}
run().catch(function (e) { console.error(e.message || e); process.exit(1); });
