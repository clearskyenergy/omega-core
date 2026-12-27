/* ═════════════════════════════════════════════════════════════════════════
   /api/site-tracker — a Site Finder site, sent to the workspace's own board
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Tommy, 2026-12-27: "from the site finder we would do the feasibility study
   and then this data would be sent to Monday and we could if we approve a
   site send it to Monday and track it and it would input all this data".

   A workspace connects ONE Monday.com board. A person runs the battery
   Feasibility 0 study on a site, approves it, and the site becomes ONE item
   on that board with the study's answers in the board's own columns
   (api/_lib/bess-qualification.js BOARD is the ONE list of them;
   api/_lib/monday.js matches each to the live board by its title). The site
   keeps where its item is, and the pipeline's log says who sent it.

   GET  ?orgId=                      is a board connected, and may I send
   POST { action: 'connect', token, board }      owner, administrator, staff
   POST { action: 'disconnect' }                 the same
   POST { action: 'board' }          what the connected board has and lacks
                                     (read only; anyone who may send)
   POST { action: 'setup' }          add the groups and columns the board
                                     lacks (the same people; nothing on the
                                     board is renamed, moved or removed)
   POST { action: 'preview', siteId, row }       what a send would write
                                     (a site not starred yet is previewed
                                     too; the send itself asks for the star)
   POST { action: 'send', siteId, row, verdict, host }

   WHOSE TOKEN, AND WHERE IT LIVES. The token is the workspace's own Monday
   API token, pasted once by its owner or administrator. It is kept at
   integrations/site_tracker/orgs/{org}, a path firestore.rules closes to
   every browser (the same line that closes the QuickBooks tokens beside it),
   and it never comes back out: the page is told a board is connected, its
   name and who connected it, never the token. With TRACKER_SEAL_KEY set (16+
   characters, Vercel only) the token is sealed with AES-256-GCM before it is
   written. There is no deployment-wide Monday token: a workspace reaches
   only what its own token reaches, so no workspace can be pointed at
   another's board.

   WHAT A SEND MAY WRITE. The row is the browser's copy of the study's
   answer, so it is NOT trusted: monday.clean() holds it to the board's own
   list (a column on the list that the study writes, a label on that column's
   own label list, a finite number, text inside its cap). A column that would
   carry a contract's price or a rent is a person's and is refused here. The
   group is taken from the row's status, never from the body. The board is
   the workspace's own tracker: this is hygiene for its data, not a security
   boundary between tenants (the token is).

   ONE ITEM A SITE. The site must be starred (it is the record the pipeline
   keeps). Which item is the site's is kept beside the connection
   (…/orgs/{org}/items/{site}), where no browser writes; the site record
   carries a copy for the page to show, and nothing here reads that copy
   back. The first send makes the item, unless the board already has ONE
   item of that name (made by hand, or by a send that did not finish), which
   is then the site's, unless another starred site already holds that item:
   one item is one site's, and the person is asked for another name. A later send writes a column only when it is empty or
   still holds what the last send left, leaves the group a person moved the
   item to, and posts the new reading on the item's thread. A send whose
   answer never came is never repeated blind: the next one looks for the
   item first. The pipeline's stage is a person's and is never moved here.

   Who may send: a person acting in the workspace (the Site Finder's own
   gate), not a viewer, on a verified email, or an owner or administrator of
   an active workspace (admin.clientAdmin), or ClearSky staff.
   ═════════════════════════════════════════════════════════════════════════ */
'use strict';
var crypto = require('crypto');
var A = require('./_lib/admin'), K = require('./_lib/kit'), M = require('./_lib/monday'), Q = require('./_lib/bess-qualification');
var OSM = require('./_lib/osm');                 /* the ONE record of OpenStreetMap's credit: a browser names it, this prints it */
var P = require('../omega-site-pipeline.js');   /* the ONE cap on a site's log */

var PER_MINUTE = 20, PER_SITE_DAY = 12, CLAIM_MS = 90000, SETUP_MS = 40000;
var STATUS_COLUMN = 'Go/No-Go status';
var GROUP_KEYS = Object.keys(Q.BOARD.groups);

function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 300); }
function lower(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
function day(ts) { return new Date(ts).toISOString().slice(0, 10); }
function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
function conRef(db, org) { return db.collection('integrations').doc('site_tracker').collection('orgs').doc(org); }
function itemRef(db, org, siteDocId) { return conRef(db, org).collection('items').doc(siteDocId); }

/* ── the token at rest ────────────────────────────────────────────────────── */
function sealKey() { var s = process.env.TRACKER_SEAL_KEY; return s && s.length >= 16 ? crypto.createHash('sha256').update(s).digest() : null; }
function seal(token) {
  var k = sealKey(); if (!k) return { token: token };
  var iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv), ct = Buffer.concat([c.update(token, 'utf8'), c.final()]);
  return { sealed: [iv, c.getAuthTag(), ct].map(function (x) { return x.toString('base64'); }).join('.') };
}
function unseal(rec) {
  if (rec && typeof rec.sealed === 'string') {
    var k = sealKey(), p = rec.sealed.split('.');
    if (!k || p.length !== 3) throw A.httpError(409, 'The board\'s connection cannot be opened on this deployment. Connect the board again.');
    try {
      var d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(p[0], 'base64')); d.setAuthTag(Buffer.from(p[1], 'base64'));
      return Buffer.concat([d.update(Buffer.from(p[2], 'base64')), d.final()]).toString('utf8');
    } catch (e) { throw A.httpError(409, 'The board\'s connection cannot be opened on this deployment. Connect the board again.'); }
  }
  return rec && typeof rec.token === 'string' ? rec.token : '';
}
async function load(db, org) {
  var s = await conRef(db, org).get(), d = s.exists ? s.data() : null;
  return d && d.kind === 'monday' && d.boardId && (d.token || d.sealed) ? d : null;
}
function clientOf(token, now) { return M.client(token, { version: str(process.env.MONDAY_API_VERSION, 12), now: now }); }
/* what a page may know of a connection: never the token */
function publicOf(conn) {
  return conn ? { kind: 'monday', connected: true, board: { id: conn.boardId, name: conn.boardName || '', url: conn.boardUrl || '' }, account: conn.account || '', by: conn.connectedBy || '', at: conn.connectedAt || null }
    : { kind: 'monday', connected: false };
}
/* an error of Monday's, as this door's: its 401 and 403 are about the workspace's token, never the caller's sign-in */
function upstream(e) {
  if (!e || e.monday === undefined) return e;
  var st = e.status === 401 || e.status === 403 ? 409 : e.status === 429 ? 429 : e.status === 404 ? 404 : e.status === 504 ? 504 : e.status === 409 ? 409 : 502;
  var out = A.httpError(st, e.message); out.unknown = e.unknown === true; return out;
}

/* ── who ──────────────────────────────────────────────────────────────────── */
async function standing(caller, org, db) {
  var manager = !!caller.staff || (caller.orgId === org && await A.clientAdmin(caller, org));
  var why = '';
  if (!caller.staff && !manager) {
    var verified = !!(caller.claims && caller.claims.email_verified === true);
    var m = caller.uid ? await db.collection('omega_orgs').doc(org).collection('members').doc(caller.uid).get() : null, md = m && m.exists ? (m.data() || {}) : {};
    if (md.status === 'disabled') why = 'Your access to this workspace is switched off.';
    else if (md.role === 'viewer') why = 'A viewer cannot send a site to the board. Ask an owner, administrator or member of the workspace.';
    else if (!verified) why = 'Verify your email address before sending a site to the board.';
  }
  return { manager: manager, sender: !why, why: why };
}
function whoOf(caller) { var email = lower(caller.email); return { email: email, name: str(caller.claims && caller.claims.name, 80) || email.split('@')[0] }; }
function audit(c, action, more) { return c.db.collection('omega_audit').doc().create(Object.assign({ orgId: c.org, action: action, provider: 'monday', by: whoOf(c.caller).email, at: new Date(c.now).toISOString() }, more || {})); }

/* ── connect, disconnect, setup ───────────────────────────────────────────── */
function boardReport(ix, cmp) {
  return { name: ix.name, url: ix.url, columns: Object.keys(ix.columns).length, groups: ix.groupOrder.length, missingColumns: cmp.missingColumns.map(function (x) { return x.title; }),
    missingGroups: cmp.missingGroups.map(function (x) { return x.title; }), unwritable: cmp.unwritable.map(function (x) { return x.title + ' (' + x.type + ')'; }), ready: !cmp.missingColumns.length && !cmp.missingGroups.length };
}
async function connect(c, b) {
  if (!c.can.manager) throw A.httpError(403, 'Only a workspace owner or administrator, or ClearSky staff, connects a board.');
  var token = typeof b.token === 'string' ? b.token.trim() : '', at = M.boardRef(b.board);
  if (!M.tokenOk(token)) throw A.httpError(400, 'That does not look like a Monday API token. In Monday: your picture, Developers, My access tokens.');
  if (!at) throw A.httpError(400, 'Paste the board\'s address from Monday (it has /boards/ and a number in it), or the number itself.');
  var cl = clientOf(token, c.now), me = await cl.me(), board = await cl.board(at.id);
  if (!board) throw A.httpError(404, 'That token cannot see board ' + at.id + '. Check the number, and that the token\'s user is on the board.');
  var ix = M.indexBoard(board), who = whoOf(c.caller), account = me.account.slug || at.account || '';
  var rec = Object.assign({ orgId: c.org, kind: 'monday', boardId: ix.id, boardName: ix.name, boardUrl: ix.url || (account ? 'https://' + account + '.monday.com/boards/' + ix.id : ''),
    account: account, accountName: me.account.name || '', tokenUser: { id: me.id, name: me.name, email: me.email }, createLabels: true, connectedBy: who.email, connectedAt: c.now, updatedAt: c.now }, seal(token));
  await conRef(c.db, c.org).set(rec);
  await audit(c, 'site-tracker-connected', { board: ix.id, boardName: ix.name, account: account });
  return { ok: true, tracker: publicOf(rec), board: boardReport(ix, M.compare(ix)) };
}
async function disconnect(c) {
  if (!c.can.manager) throw A.httpError(403, 'Only a workspace owner or administrator, or ClearSky staff, disconnects a board.');
  var conn = await load(c.db, c.org);
  if (!conn) return { ok: true, tracker: publicOf(null) };
  /* the token goes; that a board was connected, and which, stays. The items already made keep their record. */
  await conRef(c.db, c.org).set({ orgId: c.org, kind: 'monday', disconnectedAt: c.now, disconnectedBy: whoOf(c.caller).email, lastBoardId: conn.boardId, lastBoardName: conn.boardName || '' });
  await audit(c, 'site-tracker-disconnected', { board: conn.boardId });
  return { ok: true, tracker: publicOf(null) };
}
async function boardOf(c, conn) {
  var cl = clientOf(unseal(conn), c.now), board = await cl.board(conn.boardId);
  if (!board) throw A.httpError(404, 'The connected board can no longer be read. Ask an owner or administrator to connect it again.');
  return { cl: cl, board: board, ix: M.indexBoard(board) };
}
/* add what the board lacks, in the pipeline's order; nothing on the board is renamed, moved or removed */
/* read only: what the connected board has, and which of the pipeline's groups and columns it lacks */
async function board(c) {
  if (!c.can.manager && !c.can.sender) throw A.httpError(403, c.can.why || 'Not allowed');
  var conn = await load(c.db, c.org); if (!conn) throw A.httpError(409, 'No board is connected.');
  var x = await boardOf(c, conn);
  return { ok: true, tracker: publicOf(conn), board: boardReport(x.ix, M.compare(x.ix)) };
}
async function setup(c) {
  if (!c.can.manager) throw A.httpError(403, 'Only a workspace owner or administrator, or ClearSky staff, sets up the board.');
  var conn = await load(c.db, c.org); if (!conn) throw A.httpError(409, 'No board is connected.');
  var x = await boardOf(c, conn), cl = x.cl, ix = x.ix, cmp = M.compare(ix), added = { groups: [], columns: [] }, start = Date.now(), stopped = '';
  var have = {}; GROUP_KEYS.forEach(function (k) { var g = ix.groups[M.norm(Q.BOARD.groups[k])]; if (g) have[k] = g.id; });
  try {
    /* a missing group goes straight after the pipeline group before it, so the board reads top to bottom */
    for (var i = 0; i < GROUP_KEYS.length; i++) {
      var k = GROUP_KEYS[i]; if (have[k]) continue;
      if (Date.now() - start > SETUP_MS) { stopped = 'time'; break; }
      var prev = ''; for (var j = i - 1; j >= 0 && !prev; j--) prev = have[GROUP_KEYS[j]] || '';
      var g = await cl.createGroup(conn.boardId, Q.BOARD.groups[k], prev ? { after: prev } : ix.groupOrder[0] ? { before: ix.groupOrder[0].id } : null);
      if (g && g.id) have[k] = String(g.id);
      added.groups.push(Q.BOARD.groups[k]);
    }
    for (var n = 0; n < cmp.missingColumns.length && !stopped; n++) {
      if (Date.now() - start > SETUP_MS) { stopped = 'time'; break; }
      await cl.createColumn(conn.boardId, cmp.missingColumns[n].title, cmp.missingColumns[n].type); added.columns.push(cmp.missingColumns[n].title);
    }
  } catch (e) {
    /* what was added stays added: a limit, or one refusal, is said and the rest waits for the next run */
    if (!e || e.monday === undefined || (!added.groups.length && !added.columns.length)) throw e;
    stopped = e.status === 429 ? 'limit' : e.message;
  }
  var after = await cl.board(conn.boardId).catch(function () { return null; }), ix2 = after ? M.indexBoard(after) : null, rep = ix2 ? boardReport(ix2, M.compare(ix2)) : null;
  await audit(c, 'site-tracker-setup', { board: conn.boardId, groups: added.groups.length, columns: added.columns.length });
  var left = rep ? rep.missingColumns.length + rep.missingGroups.length : 0;
  return { ok: true, added: added, left: left, board: rep,
    note: (added.groups.length || added.columns.length ? 'Added ' + plural(added.groups.length, 'group') + ' and ' + plural(added.columns.length, 'column') + '.' : 'The board already has every group and column.')
      + (stopped === 'limit' ? ' Monday is limiting requests: set up again in a minute for the rest.' : stopped === 'time' ? ' There is more to add: set up again.' : stopped ? ' Monday stopped it: ' + stopped : '') };
}

/* ── the row and the site ─────────────────────────────────────────────────── */
function rowOf(b) {
  var row; try { row = M.clean(b.row); } catch (e) { throw A.httpError(400, 'The study\'s row was refused: ' + e.message + '.'); }
  var status = row.columns.filter(function (x) { return x.column === STATUS_COLUMN; })[0];
  if (!status || !Q.VERDICT_GROUP[status.value]) throw A.httpError(400, 'The study\'s row carries no status the study gives.');
  /* where the item goes is the status's, never the body's */
  row.group = Q.VERDICT_GROUP[status.value]; row.status = status.value;
  return row;
}
async function siteOf(db, org, siteId) {
  if (!siteId || siteId.length > 1400) throw A.httpError(400, 'siteId required');
  var found = await db.collection('sites').where('orgId', '==', org).where('siteId', '==', siteId).limit(2).get();
  if (!found.docs.length || (found.docs[0].data() || {}).saved === false) throw A.httpError(404, 'Star the site first: the pipeline tracks a starred site.');
  if (found.docs.length > 1) throw A.httpError(409, 'More than one record matches this site');
  return found.docs[0].ref;
}
/* the site's own page, for the board's link column: the host the person is on (when the request came from it, or the
   workspace's record names it), else the workspace's home */
async function linkOf(c, b, siteId) {
  var host = lower(b.host), origin = lower(c.req && c.req.headers && c.req.headers.origin).replace(/^https:\/\//, '');
  var o = await c.db.collection('omega_orgs').doc(c.org).get(), rec = o.exists ? (o.data() || {}) : {};
  var known = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?\.[a-z]{2,24}$/.test(host) && (origin === host || (Array.isArray(rec.domains) && rec.domains.indexOf(host) >= 0));
  if (!known) host = K.home(rec, { wildcard: process.env.TENANT_WILDCARD_LIVE === 'true' });
  return { url: 'https://' + host + '/clearsky-sitefinder.html#crm=' + encodeURIComponent(siteId), text: 'Open in the Site Finder' };
}
/* the item a site already has on this board: the one on record, else the ONE item of this name (made by hand, or by
   a send that did not finish). → { item, adopted, many, looked } */
async function findItem(cl, conn, rec, names, own) {
  if (rec && rec.itemId && String(rec.boardId) === String(conn.boardId)) { var it = await cl.item(rec.itemId); if (it) return { item: it, adopted: false, many: 0, looked: true }; }
  var found = [], seen = {}, looked = true;
  try {
    for (var i = 0; i < names.length; i++) (await cl.byName(conn.boardId, names[i])).forEach(function (x) { if (!seen[x.id]) { seen[x.id] = 1; found.push(x); } });
  } catch (e) { if (e.status === 401 || e.status === 429) throw e; looked = false; found = []; }
  /* ONE ITEM IS ONE SITE'S: an item found by its name that another starred site already holds is never taken over */
  if (found.length === 1 && own) {
    var held = await conRef(own.db, own.org).collection('items').where('itemId', '==', String(found[0].id)).limit(3).get(), other = null;
    held.docs.forEach(function (d) { var v = d.data() || {}; if (d.id !== own.docId && String(v.boardId) === String(conn.boardId)) other = v; });
    if (other) return { item: null, adopted: false, many: 0, looked: true, taken: { name: str(found[0].name, 250), siteId: str(other.siteId, 200) } };
  }
  return { item: found.length === 1 ? found[0] : null, adopted: found.length === 1, many: found.length > 1 ? found.length : 0, looked: looked };
}
function reportOf(p, ix) {
  return { board: { name: ix.name, url: ix.url }, group: { title: p.groupWanted, onBoard: !!p.group }, write: p.written.map(function (x) { return x.column; }), missing: p.missing, skipped: p.skipped, newLabels: p.newLabels };
}
function titlesOf(p, ids) { var by = {}; p.written.forEach(function (x) { by[x.id] = x.column; }); return (ids || []).map(function (id) { return by[id] || id; }); }

async function preview(c, b) {
  if (!c.can.sender) throw A.httpError(403, c.can.why);
  var row = rowOf(b), conn = await load(c.db, c.org); if (!conn) throw A.httpError(409, 'No board is connected.');
  var siteId = String(b.siteId || ''), sref = null, rec = {};
  /* a site that is not starred yet is previewed all the same: the page stars it when the person approves, and the send asks for it */
  try { sref = await siteOf(c.db, c.org, siteId); } catch (e) { if (!e || e.status !== 404) throw e; }
  if (sref) { var is = await itemRef(c.db, c.org, sref.id).get(); rec = is.exists ? is.data() : {}; }
  var x = await boardOf(c, conn), p = M.plan(x.ix, row, { link: await linkOf(c, b, siteId), createLabels: conn.createLabels !== false });
  var f = await findItem(x.cl, conn, rec, [row.item], { db: c.db, org: c.org, docId: sref ? sref.id : '' }), out = reportOf(p, x.ix);
  out.item = row.item; out.status = row.status; out.duplicates = f.many; out.existing = null; out.starred = !!sref; out.taken = !!f.taken;
  if (f.item) {
    var o = M.ours(p.values, f.item, f.adopted ? null : rec.wrote);
    out.existing = { id: String(f.item.id), name: str(f.item.name, 250), group: f.item.group ? str(f.item.group.title, 200) : '', adopted: f.adopted, fills: o.blank.length, refreshes: o.refresh.length, kept: o.kept.length,
      keptColumns: titlesOf(p, o.kept).slice(0, 60) };
  }
  return Object.assign({ ok: true }, out);
}

async function send(c, b) {
  if (!c.can.sender) throw A.httpError(403, c.can.why);
  var row = rowOf(b), conn = await load(c.db, c.org); if (!conn) throw A.httpError(409, 'No board is connected. An owner or administrator connects one first.');
  var siteId = String(b.siteId || ''), sref = await siteOf(c.db, c.org, siteId), iref = itemRef(c.db, c.org, sref.id), who = whoOf(c.caller), now = c.now;
  var v = b.verdict && typeof b.verdict === 'object' ? b.verdict : {};
  function lines(a) { return (Array.isArray(a) ? a : []).filter(function (x) { return typeof x === 'string'; }).slice(0, 6).map(function (x) { return str(x, 500); }); }
  /* the study's reading goes on the thread with the credit its map facts need: the KEY is the browser's, the words ours */
  var credits = (Array.isArray(b.credits) ? b.credits : []).slice(0, 4).map(function (k) { return OSM.lineFor(typeof k === 'string' ? k : ''); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });

  /* 1. claim the send, so two clicks never make two items. A claim left by a send whose answer never came is kept
        as `pending`: this send then looks for that item before it makes one, and repeats the same request key. */
  var claim = await c.db.runTransaction(async function (tx) {
    var s = await tx.get(iref), t = s.exists ? s.data() : {}, stale = t.sending || null;
    var count = t.day === day(now) ? (t.count || 0) : 0;
    if (!c.caller.staff && count >= PER_SITE_DAY) throw A.httpError(429, 'This site has been sent to the board ' + count + ' times today. Try again tomorrow.');
    if (stale && now - (stale.at || 0) < CLAIM_MS) throw A.httpError(409, 'This site is already being sent. Give it a minute.');
    var key = stale && stale.key ? stale.key : crypto.randomUUID(), pending = stale ? str(stale.pending || stale.name, 250) : '';
    tx.set(iref, Object.assign({}, t, { orgId: c.org, siteId: siteId, kind: 'monday', sending: { at: now, by: who.email, name: row.item, key: key, pending: pending }, day: day(now), count: count + 1 }));
    return { rec: t, key: key, pending: pending, stale: stale };
  });
  /* give the claim back (an earlier unfinished send's claim is put back as it was, so its item is still looked for) */
  async function release() {
    try {
      await c.db.runTransaction(async function (tx) {
        var s = await tx.get(iref), t = Object.assign({}, s.exists ? s.data() : {});
        if (claim.stale) t.sending = claim.stale; else delete t.sending;
        tx.set(iref, t);
      });
    } catch (e) { /* the claim lapses by itself */ }
  }

  var done = null, attempted = false;
  try {
    var x = await boardOf(c, conn), cl = x.cl, link = await linkOf(c, b, siteId), p = M.plan(x.ix, row, { link: link, createLabels: conn.createLabels !== false });
    var names = [row.item]; if (claim.pending && M.norm(claim.pending) !== M.norm(row.item)) names.push(claim.pending);
    var f = await findItem(cl, conn, claim.rec, names, { db: c.db, org: c.org, docId: sref.id });
    if (f.taken) throw A.httpError(409, 'The board\'s item "' + f.taken.name + '" is already the item of another starred site in this workspace. Give this one another name.');
    if (f.many) throw A.httpError(409, 'The board already has ' + f.many + ' items named "' + row.item + '". Give this one another name, or remove the extra items on the board.');
    if (!f.item && !f.looked && claim.pending && b.force !== true) throw A.httpError(409, 'An earlier send of this site did not finish, and the board could not be searched. Look on the board for "' + claim.pending + '" before sending again, so the site does not get two items.');
    var itemId, url, w, o = null, created = false;
    if (f.item) {
      /* a person's entries stand: a column is written only when empty or still ours, and the group is theirs */
      o = M.ours(p.values, f.item, f.adopted ? null : claim.rec.wrote);
      attempted = true;
      w = await cl.write(conn.boardId, f.item.id, o.values, p.labelIds.filter(function (id) { return o.values[id] !== undefined; }));
      itemId = String(f.item.id); url = str(f.item.url, 400) || (!f.adopted && str(claim.rec.url, 400)) || M.itemUrl(conn.account, conn.boardId, itemId);
    } else {
      attempted = true;
      w = await cl.make(conn.boardId, p.group ? p.group.id : null, row.item, p.values, p.labelIds, claim.key);
      if (!w.item || !w.item.id) { var e0 = A.httpError(502, 'Monday did not say the item was made.'); e0.unknown = true; throw e0; }
      created = true; itemId = String(w.item.id); url = str(w.item.url, 400) || M.itemUrl(conn.account, conn.boardId, itemId);
    }
    /* Monday's own text for what was just written: what the next send compares against */
    var after = await cl.item(itemId).catch(function () { return null; });
    var before = f.item ? M.sigs(f.item, o.refresh) : {}, now2 = after ? M.sigs(after, w.wrote) : {};
    var changed = o ? o.refresh.filter(function (id) { return w.wrote.indexOf(id) >= 0 && (!after || before[id] !== now2[id]); }).length : 0;
    done = { itemId: itemId, url: url, created: created, adopted: !!f.adopted, plan: p, ix: x.ix, wrote: w.wrote, failed: w.failed || [], stopped: w.stopped || '',
      filled: o ? o.blank.filter(function (id) { return w.wrote.indexOf(id) >= 0; }).length : w.wrote.length, changed: changed, kept: o ? o.kept.length : 0,
      sigs: Object.assign({}, !created && !f.adopted && claim.rec.wrote || {}, now2), group: created ? (p.group ? p.group.title : '') : (f.item.group ? str(f.item.group.title, 200) : ''), commented: true };
    /* the reading goes on the item's thread; a thread that fails never fails the send */
    try { await cl.update(itemId, M.updateBody({ verdict: row.status, by: who.name, at: new Date(now).toISOString(), reasons: lines(v.reasons), next: lines(v.next), url: link.url, again: !created, credits: credits })); }
    catch (e) { done.commented = false; }
  } catch (e) {
    /* nothing reached Monday, or Monday said no: the claim goes back. An answer that never came keeps it. */
    if (!(attempted && e && e.unknown)) await release();
    throw e;
  }

  /* 2. the record beside the connection says which item is the site's; the site carries a copy to show, and its log
        says who sent it */
  var refused = done.failed.length, approved = row.status === 'Conditional Go';
  var text = (done.created ? (approved ? 'Approved and sent to Monday' : 'Sent to Monday as ' + row.status) + ': "' + row.item + '"' + (done.group ? ' in ' + done.group : '') + '.'
    : done.adopted ? 'Sent to Monday (' + row.status + '): the board already had "' + row.item + '", so ' + (done.filled ? plural(done.filled, 'empty column') + ' on it ' + (done.filled === 1 ? 'was' : 'were') + ' filled.' : 'it was kept as it is.')
    : 'Sent to Monday again (' + row.status + '): ' + (done.filled || done.changed ? [done.filled ? plural(done.filled, 'empty column') + ' filled' : '', done.changed ? plural(done.changed, 'column') + ' updated' : ''].filter(Boolean).join(', ') : 'nothing changed') + '.')
    + (refused ? ' Monday refused ' + plural(refused, 'column') + '.' : '') + (done.stopped ? ' The columns were not all written: ' + done.stopped : '');
  await c.db.runTransaction(async function (tx) {
    var s = await tx.get(iref), t = s.exists ? s.data() : {}, ss = await tx.get(sref), d = ss.exists ? ss.data() : null, same = String(t.itemId || '') === done.itemId;
    var rec = { orgId: c.org, siteId: siteId, kind: 'monday', boardId: conn.boardId, itemId: done.itemId, url: done.url, name: row.item, status: row.status, group: done.group,
      firstAt: same && t.firstAt || now, firstBy: same && t.firstBy || who.email, at: now, by: who.email, sends: (same ? t.sends || 0 : 0) + 1, made: (t.made || 0) + (done.created ? 1 : 0),
      day: t.day || day(now), count: t.count || 1, wrote: done.sigs };
    tx.set(iref, rec);
    if (d && d.orgId === c.org) {
      var log = (Array.isArray(d.activity) ? d.activity : []).concat([{ ts: now, by: who.email, name: who.name, kind: 'tracker', t: str(text, 400) }]);
      tx.update(sref, { tracker: { kind: 'monday', boardId: conn.boardId, boardName: conn.boardName || '', itemId: done.itemId, url: done.url, name: row.item, status: row.status, firstAt: rec.firstAt, at: now, by: who.email },
        activity: log.length > P.LOG_MAX ? log.slice(log.length - P.LOG_MAX) : log, updatedAt: now });
    }
  });
  return Object.assign({ ok: true, item: { id: done.itemId, url: done.url, name: row.item, created: done.created, adopted: done.adopted, group: done.group }, status: row.status,
    wrote: done.wrote.length, filled: done.filled, updated: done.changed, kept: done.kept, failed: done.failed.map(function (x) { return { column: titlesOf(done.plan, [x.id])[0], why: x.why }; }),
    stopped: done.stopped, commented: done.commented, note: text }, reportOf(done.plan, done.ix));
}

module.exports = A.handler(async function (req, res) {
  if (res && res.setHeader) res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET' && req.method !== 'POST') throw A.httpError(405, 'GET or POST');
  var caller = await A.authenticate(req), b = (req.method === 'GET' ? req.query : req.body) || {}, org = A.safeOrg(b.orgId || caller.orgId);
  if (!org) throw A.httpError(400, 'Invalid workspace');
  if (!await A.canActInOrg(caller, org)) throw A.httpError(403, 'Not your workspace');
  await require('./site-score')._helpers.entitle(caller, org);   /* the Site Finder's own plan gate */
  var db = A.db(), can = await standing(caller, org, db), c = { db: db, org: org, caller: caller, can: can, now: Date.now(), req: req };
  var action = req.method === 'GET' ? 'status' : String(b.action || '');
  if (action === 'status') return { ok: true, tracker: publicOf(await load(db, org)), can: { connect: can.manager, send: can.sender, why: can.why } };
  require('./_lib/embed').rateLimit('tracker:' + (caller.uid || caller.email || org), PER_MINUTE);
  var run = action === 'connect' ? connect : action === 'disconnect' ? disconnect : action === 'setup' ? setup : action === 'board' ? board : action === 'preview' ? preview : action === 'send' ? send : null;
  if (!run) throw A.httpError(400, 'Unknown action');
  try { return await run(c, b); } catch (e) { throw upstream(e); }
});
module.exports._helpers = { seal: seal, unseal: unseal, publicOf: publicOf, rowOf: rowOf, upstream: upstream, CLAIM_MS: CLAIM_MS, PER_SITE_DAY: PER_SITE_DAY };
