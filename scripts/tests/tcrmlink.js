/* crm-link.js — a portfolio site, sent to the CRM.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Holds: one CRM record a portfolio site, in the shape the Site Finder's
   saves module reads, at Pre-development with a first log row; a second
   send makes no second record and moves no stage; an approval after a send
   adds a row; a site un-starred in the CRM is starred again; an archived or
   missing site is not sent; the page and the door are wired. */
'use strict';
var assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
var ROOT = path.join(__dirname, '..', '..');
var FD = require(path.join(ROOT, 'scripts', '_lib', 'firestore-double.js'));
var CL = require(path.join(ROOT, 'api', '_lib', 'portfolio', 'crm-link.js'));
var P = require(path.join(ROOT, 'omega-site-pipeline.js'));
var checks = 0;
function ok(c, m) { assert.ok(c, m); checks++; }
function eq(a, b, m) { assert.deepEqual(a, b, m); checks++; }

(async function () {
  var DB = new FD.DB(), T = 1000;
  var door = CL.make({ A: { httpError: function (s, m) { var e = new Error(m); e.status = s; return e; } }, now: function () { return T; } });
  DB.seed('omega_orgs/solela.com/sites/s1', { name: 'Aurora Depot', address: { line1: '3203 Ogden Ave', city: 'Aurora', state: 'IL', zip: '60504' }, lat: 41.75, lng: -88.25, portfolioPartner: 'EVCS' });
  DB.seed('omega_orgs/solela.com/sites/s2', { name: 'No point', address: '1 Main St, Tulsa, OK', assessment: { screen: { located: { lat: 36.1, lng: -95.9 } } } });
  DB.seed('omega_orgs/solela.com/sites/s3', { name: 'Gone', archived: true, lifecycleStatus: 'archived' });
  function c(by) { return { db: DB, org: 'solela.com', root: DB.collection('omega_orgs').doc('solela.com'), by: by || 'Tom@solela.com', caller: { name: 'Tom G' }, b: {} }; }
  function crm(id) { return DB.data.get('sites/solela.com__pf-' + id); }
  function pf(id) { return DB.data.get('omega_orgs/solela.com/sites/' + id); }

  /* 1. the first send */
  var ctx = c(); ctx.b = { ids: ['s1', 's2', 's3', 'nope'] };
  var r = await door.post(ctx);
  eq(r.sent, ['s1', 's2'], 'two sites sent'); eq(r.archived, ['s3'], 'an archived site is not sent'); eq(r.missing, ['nope'], 'a missing site is named');
  var a = crm('s1');
  eq([a.orgId, a.siteId, a.saved, a.status, a.savedVia, a.portfolioSiteId], ['solela.com', 'pf-s1', true, 'target', 'portfolio', 's1'], 'the record is the saves module\'s shape');
  eq([a.address, a.siteName, a.city, a.state, a.zip, a.lat, a.lon], ['3203 Ogden Ave, Aurora, IL 60504', 'Aurora Depot', 'Aurora', 'IL', '60504', 41.75, -88.25], 'where it is');
  eq(a.crm, { stage: 'predev', stageAt: 1000, stageBy: 'tom@solela.com' }, 'it starts at Pre-development');
  eq(a.activity, [{ ts: 1000, by: 'tom@solela.com', name: 'Tom G', kind: 'portfolio', t: 'Sent from the portfolio' }], 'the first log row says where it came from');
  eq([a.repEmail, a.portfolioPartner], ['tom@solela.com', 'EVCS'], 'who sent it, and who it comes from');
  eq([crm('s2').lat, crm('s2').lon], [36.1, -95.9], 'a site with no coordinates of its own uses the screen\'s');
  eq(pf('s1').crmLink, { siteId: 'pf-s1', at: 1000, by: 'tom@solela.com' }, 'the portfolio site points at its CRM record');
  ok(!crm('s3') && !crm('nope'), 'nothing made for the archived or the missing');
  var v = P.view(a);
  eq([v.stage, v.done, v.total], ['predev', 0, 13], 'the pipeline reads it');
  ok(/sent to the CRM at Pre-development/.test(r.note) && /archived/.test(r.note), 'the note says what happened: ' + r.note);

  /* 2. a person works it in the CRM; a second send changes nothing */
  var rec = crm('s1'); rec.crm.stage = 'dev'; rec.crm.steps = { ownerContacted: { at: 5, by: 'ana@solela.com', name: 'Ana' } };
  T = 2000; ctx = c(); ctx.b = { ids: ['s1'] };
  r = await door.post(ctx);
  eq([r.sent, r.already], [[], ['s1']], 'already there');
  eq([crm('s1').crm.stage, crm('s1').activity.length, crm('s1').crm.steps.ownerContacted.by], ['dev', 1, 'ana@solela.com'], 'no second record, no row, the stage and steps untouched');

  /* 3. an approval after a send adds a row */
  T = 3000; r = await door.send(c('ana@solela.com'), ['s1'], 'Approved for pre-development in the portfolio: Compute');
  eq(r.already, ['s1'], 'still one record');
  eq([crm('s1').activity.length, crm('s1').activity[1].t, crm('s1').activity[1].by, crm('s1').crm.stage], [2, 'Approved for pre-development in the portfolio: Compute', 'ana@solela.com', 'dev'], 'the approval is logged under who made it');

  /* 4. un-starred in the CRM, sent again: starred again */
  crm('s2').saved = false; T = 4000; ctx = c(); ctx.b = { site: 's2' }; ctx.site = 's2';
  r = await door.post(ctx);
  eq([r.sent, crm('s2').saved, crm('s2').activity.length], [['s2'], true, 2], 'starred again, logged');

  /* 5. a withdrawal's row lands only where a record exists */
  eq(await door.note(c(), ['s1', 's3'], 'Pre-development approval withdrawn in the portfolio'), 1, 'one row, no record made');
  ok(!crm('s3'), 'never makes a record');

  /* 6. the log is capped like the pipeline's */
  crm('s1').activity = Array.from({ length: P.LOG_MAX }, function (_, i) { return { ts: i, by: 'x', name: 'x', kind: 'note', t: 'n' + i }; });
  await door.note(c(), ['s1'], 'last');
  eq([crm('s1').activity.length, crm('s1').activity[P.LOG_MAX - 1].t, crm('s1').activity[0].t], [P.LOG_MAX, 'last', 'n1'], 'capped, oldest dropped');

  /* 7. refusals */
  try { ctx = c(); ctx.b = { ids: [] }; await door.post(ctx); assert.fail('no ids'); } catch (e) { eq(e.status, 400, 'no sites chosen'); }

  /* 8. wiring */
  var door2 = fs.readFileSync(path.join(ROOT, 'api', 'site-crm.js'), 'utf8'), asd = fs.readFileSync(path.join(ROOT, 'api', '_lib', 'portfolio', 'assess-door.js'), 'utf8');
  var page = fs.readFileSync(path.join(ROOT, 'portfolio.html'), 'utf8'), sf = fs.readFileSync(path.join(ROOT, 'clearsky-sitefinder.html'), 'utf8');
  ok(/CRML\.owns\(action\)/.test(door2) && /who\.edit/.test(door2.slice(door2.indexOf('CRML.owns(action)'), door2.indexOf('CRML.owns(action)') + 300)), 'the door is mounted for editors');
  ok(/crmSiteId:/.test(door2), 'the register row carries the pointer');
  ok(/CL\.send\(c, done, 'Approved for pre-development in the portfolio: '/.test(asd) && /CL\.note\(c, done,/.test(asd), 'an approval sends, a withdrawal notes');
  ok(/id="ba-crm"/.test(page) && /act\('send-to-crm'\)/.test(page) && /function crmHref/.test(page), 'the portfolio page sends and links');
  ok(/\^#crm\(\?:=\(\.\+\)\)\?\$/.test(sf) && /ST\.crmOpen/.test(sf), 'the Site Finder opens the CRM, and a site, from the link');

  console.log('tcrmlink: ' + checks + ' assertions passed');
})().catch(function (e) { console.error(e); process.exit(1); });
