#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════════
   scripts/render-mission-sales.js — JARVIS's Sales view, rendered and checked
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Boots the REAL mission.html in Chromium, signed in as a ClearSky staff
   address, with the modular Firebase SDK stubbed, the twin's endpoints
   answered with an empty status, and /api/sales served by the REAL
   api/sales.js on the in-memory Firestore double (scripts/_lib/firestore-
   double.js) seeded with a small book: a signup waiting two days, a trial
   ending, an unanswered demo request that came from a LinkedIn post, a
   draft, a post with its numbers, prospects at several stages and a
   harvested name to research. On a desktop and a 390px phone. Nothing
   leaves the machine.

     node scripts/render-mission-sales.js              # a JSON line per viewport
     node scripts/render-mission-sales.js --shots DIR  # plus screenshots
     npm run check:sales

   It fails on an uncaught page error, sideways scroll on the phone, and on
   each product assertion: the eight tiles, Today leading with the signup to
   approve and linking to its console page, the demo request waiting with its
   source, the cold-email line in What to change, the funnel, the LinkedIn
   post with its numbers, the Command Center's Sales panel and its door, the
   signup and the request in Needs you, logging a reply (the double holds
   it), and the settings refusing a gmail.com sender and saving a
   clearsky-usa.com one. Then the OFFICE view on the same book: the floor's
   fourteen pods on ONE grid, a row a lane of the board, Sales lit off a run
   minutes old, Billing amber off one three days old, the rest dark, and
   every name tag MEASURED clear of every other tag, pod and colleague
   (Thomas, 2026-12-22: "very organized and not overlaping"); the board's
   four seats read from the Mac's runner (stood in here) and a person named
   to one; the overview's runs and needs
   (the plan waiting, the cold-email block, the overdue desk); clicking the
   Sales room opens Nora's drawer with the week's proposed plan, Approve
   writes the PLAN line to the double, a note to the desk writes the NOTE
   line, the numbers read 1 of 5 runs, and ◀ Office returns the overview.
   Then the LANDMAN tab on the REAL land-book rule (scripts/land-book.js on
   a temp folder, stand-in terms): the ladder, the pipeline, a letter
   approved, a contact the book refuses, the lease's gaps, and a Dev Co
   study started and filed.
   Last, the COMMAND CENTER at the size of the installed app's window on a
   laptop (1440 x 830, and a shorter one), in the gold, default and silver
   modes, with the Mac's board off and its trading bot answering (both stood
   in): the page no taller than its window, every column ending above the
   Ask bar and scrolling inside itself when it holds more than it shows, no
   panel drawn under the bar, the timeline with room for its rows, every
   Connections name with the room its text needs, one dollar sign on the
   Trading City line, no text on text anywhere down the left column, the
   core's name wholly inside the hole the centre column leaves open (and,
   in a figure mode, its credit line readable under it), and a panel
   expanded out of a scrolling column still filling the window
   (Thomas, 2026-12-23, of that screen: the timeline, Connections and
   Messages ran on under the Ask bar and their words through each other).
   And HOME, the front screen: the greeting and what the desks logged, the
   cards only Thomas can act on (one button each, each landing where it says),
   an operations card per screen, the desks' map, a new log entry said once,
   and with the Mac off a reason on each card and no zero.
   Not on the npm test chain: needs Chromium.
   ═══════════════════════════════════════════════════════════════════════════ */
'use strict';
var fs = require('fs'), path = require('path'), http = require('http'), os = require('os');
var ROOT = path.join(__dirname, '..');
var PW = process.env.PLAYWRIGHT || (function () { try { return require.resolve('playwright'); } catch (e) { return '/opt/node22/lib/node_modules/playwright'; } })();
var chromium; try { chromium = require(PW).chromium; } catch (e) { console.log('render-mission-sales: Playwright not found (' + PW + '); skipped'); process.exit(0); }
var shotsAt = (function () { var i = process.argv.indexOf('--shots'); return i >= 0 ? (process.argv[i + 1] || os.tmpdir()) : null; })();
/* --only screens|road|older|command|home runs ONE pass while a screen is being worked on. The last line then says so:
   a partial run is never the check. */
var ONLY = (function () { var i = process.argv.indexOf('--only'); return i >= 0 ? String(process.argv[i + 1] || '') : ''; })();
if (ONLY && ['screens', 'road', 'older', 'command', 'home'].indexOf(ONLY) < 0) { console.error('--only takes screens, road, older, command or home'); process.exit(2); }
function runs(k) { return !ONLY || ONLY === k; }
/* To a screen from the rail, as a person goes: open its group if it is folded, then click it. The rail folds a
   group by itself when its open groups would run past its foot, so a screen's row is not always drawn. */
async function railGo(pg, v) {
  await pg.evaluate(function (x) { var b = document.querySelector('#nav .navItem[data-view="' + x + '"]'), g = b && b.closest('.navGroup'); if (g && g.classList.contains('shut')) g.querySelector('.navHead').click(); }, v);
  await pg.click('#nav .navItem[data-view="' + v + '"]');
}
/* --mode <display mode> narrows the Command Center pass to one mode (with --only command) */
var ONE_MODE = (function () { var i = process.argv.indexOf('--mode'); return i >= 0 ? String(process.argv[i + 1] || '') : ''; })();
if (ONE_MODE && ONLY !== 'command') { console.error('--mode goes with --only command'); process.exit(2); }
if (shotsAt && !fs.existsSync(shotsAt)) fs.mkdirSync(shotsAt, { recursive: true });

/* ── the Mac's brain, stood in ──
   The land book is the REAL rule: scripts/land-book.js on a temp folder whose
   screen the real scripts/_lib/land-screen.js made, mapped from the request
   as jarvis_sites.land_update maps it. Stand-in terms only: a counterparty's
   clauses, dates and prices are never in the repository. */
var LSCREEN = require('./_lib/land-screen'), LANDCLI = require('./land-book');
var ROAD = require('./_lib/mission-road-double');   /* the road map, the companies, the money book and a site's package: invented, every one */
var LAND_TERMS = { contract: 'Stand-in capacity contract', zones: ['COMED'], maxIcapKw: 1000, leaseThrough: { COMED: '2099-05-31' }, caps: { COMED: 3000 },
  siteControl: [{ key: 'access', label: 'Stand-in right of access' }, { key: 'assign', label: 'Stand-in survives a sale' }] };
var LAND_BASE = { id: 'P1', address: '1 Test Rd', county: 'Will', state: 'IL', apn: '1', lat: 41.5, lng: -88.1, acres: 6, zoning: 'I-2', floodZone: 'X', utility: 'ComEd', substation: 'S', subLat: 41.505, subLng: -88.1, subKv: 34.5, owner: 'O LLC', ownerMailing: 'PO Box 1' };
var LAND = null;
function landRun(args, who) { return LANDCLI.main(['--dir', LAND.dir, '--terms', LAND.terms, '--approvals', LAND.approvals].concat(args), who === 'thomas' ? { LAND_BOOK_BY: 'thomas' } : {}); }
function landReset() {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-land-')), appr = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-land-appr-'));
  LAND = { dir: dir, terms: path.join(appr, 'terms.json'), approvals: path.join(appr, 'approvals.jsonl') };
  function row(o) { return Object.assign({}, LAND_BASE, o); }
  fs.writeFileSync(LAND.terms, JSON.stringify(LAND_TERMS));
  fs.writeFileSync(path.join(dir, 'candidates.csv'), LSCREEN.toSheet([row({}), row({ id: 'P2', address: '22 Sample Ave', apn: '2', owner: 'Second Owner Trust' }),
    row({ id: 'LONG', address: '123456 Extraordinarily Long Industrial Parkway Boulevard North, Building 12B', apn: '3', owner: 'A Very Long Owner Name Holdings Limited Liability Company of Illinois' }),
    row({ id: 'GAP', address: '4 Missing Owner Ln', apn: '4', owner: '' }), row({ id: 'OUT', address: '5 Too Small Ct', apn: '5', acres: 0.2 })]));
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'land-screen.js'), '--candidates', path.join(dir, 'candidates.csv'), '--terms', LAND.terms, '--out', dir], { stdio: 'pipe' });
  /* P2 has been worked up to an LOI: the approvals are Thomas's, the rest is the desk's log */
  [[['--id', 'P2', '--stage', 'letter-approved', '--note', 'Letter approved'], 'thomas'], [['--id', 'P2', '--stage', 'contacted', '--note', 'Letter mailed'], 'desk'],
   [['--id', 'P2', '--contact', 'call', '--note', 'Owner called back, open to a lease'], 'desk'], [['--id', 'P2', '--stage', 'talking', '--note', 'Owner is open to it'], 'desk'],
   [['--id', 'P2', '--stage', 'loi', '--note', 'LOI approved'], 'thomas'], [['--id', 'P2', '--lease-kind', 'option', '--lease-doc', 'Drive: Sample Ave option v1'], 'desk'],
   [['--id', 'P2', '--next', 'Send the LOI countersigned', '--due', '2020-01-02'], 'desk']
  ].forEach(function (x) { var r = landRun(x[0], x[1]); if (r.code !== 0) throw new Error('land fixture: ' + r.out); });
}
function landBook() { var v = JSON.parse(landRun(['--json']).out); return Object.assign(v, { ok: true, ready: true, home: LAND.dir, termsOnFile: true, sheet: true, screened: true, book: '' }); }
/* THE SECOND BOOK, the ComEd site-sales desk's own: the same real script on its own folder, its own stand-in terms
   (which ask for usable ground) and its own approvals, as jarvis_sites serves it under ?book=comed. */
var COMED = null;
var COMED_TERMS = { contract: 'Stand-in ComEd site hosts', zones: ['COMED'], maxIcapKw: 500, leaseThrough: { COMED: '2099-05-31' }, siteControl: [{ key: 'access', label: 'Stand-in right of access' }], screen: { minAcres: 0.25, minUsableAcres: 0.25 } };
function comedRun(args, who) { return LANDCLI.main(['--dir', COMED.dir, '--terms', COMED.terms, '--approvals', COMED.approvals].concat(args), who === 'thomas' ? { LAND_BOOK_BY: 'thomas' } : {}); }
function comedReset() {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-comed-')), appr = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-comed-appr-'));
  COMED = { dir: dir, terms: path.join(appr, 'comed-fom.json'), approvals: path.join(appr, 'comed-approvals.jsonl') };
  var base = { county: 'Cook', state: 'IL', lat: 41.9, lng: -87.9, zoning: 'I-1', floodZone: 'X', utility: 'ComEd', substation: 'T', subLat: 41.905, subLng: -87.9, subKv: 34.5, ownerMailing: 'PO Box 9' };
  function row(o) { return Object.assign({}, base, o); }
  fs.writeFileSync(COMED.terms, JSON.stringify(COMED_TERMS));
  fs.writeFileSync(path.join(dir, 'candidates.csv'), LSCREEN.toSheet([
    row({ id: 'C1', address: '10 Stand-In Way', apn: '11', acres: 0.9, usableAcres: 0.41, usableNote: '0.41 ac clear of the lot line and the building', owner: 'Yard Owner LLC' }),
    row({ id: 'C2', address: '20 Stand-In Way', apn: '12', acres: 0.6, owner: 'Second Yard Trust' }),
    row({ id: 'C3', address: '30 Stand-In Way', apn: '13', acres: 0.5, usableAcres: 0.1, owner: 'Tight Lot Inc' })]));
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'land-screen.js'), '--candidates', path.join(dir, 'candidates.csv'), '--terms', COMED.terms, '--out', dir], { stdio: 'pipe' });
}
function comedBook() { var v = JSON.parse(comedRun(['--json']).out); return Object.assign(v, { ok: true, ready: true, home: COMED.dir, termsOnFile: true, sheet: true, screened: true, book: 'comed' }); }
/* The first run on the Mac: the terms are on file and nothing else is. The REAL book on an empty folder, wrapped
   the way the brain wraps it (jarvis_sites.land_book: no sheet, no screen). */
function landBookEmpty() {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-land-empty-')), appr = fs.mkdtempSync(path.join(os.tmpdir(), 'mission-land-empty-appr-'));
  var r = LANDCLI.main(['--dir', dir, '--terms', LAND.terms, '--approvals', path.join(appr, 'approvals.jsonl'), '--json'], {});
  if (r.code !== 0) throw new Error('land fixture (empty): ' + r.out);
  return Object.assign(JSON.parse(r.out), { ok: true, ready: true, home: dir, termsOnFile: true, sheet: false, screened: false });
}
function landUpdate(b) {
  var FIELDS = { stage: '--stage', next: '--next', due: '--due', contact: '--contact', leaseKind: '--lease-kind', leaseThrough: '--lease-through', leaseDoc: '--lease-doc', check: '--check' }, args = ['--id', String(b.id || '')];
  Object.keys(FIELDS).forEach(function (k) { if (b[k] == null) return; var v = String(b[k]).trim(); if (k === 'next') args = args.concat(v ? [FIELDS[k], v] : [FIELDS[k]]); else if (v) args = args.concat([FIELDS[k], v]); });
  if (b.undo === true && b.check != null) args.push('--undo');
  if (b.note) args = args.concat(['--note', String(b.note)]);
  var r = (b.book === 'comed' ? comedRun : landRun)(args, 'thomas');
  return { ok: r.code === 0, refused: r.code === 3, message: String(r.out || '').trim(), book: b.book === 'comed' ? comedBook() : landBook() };
}
/* ONE general rule for "nothing overlaps": inside `sel`, no two pieces of drawn text share space. A piece is an
   element with text and no element children; what is measured is its TEXT, a line at a time, cut down to what is
   really drawn (a scroller, an ellipsis or a closed fold-out hides the rest). SVG has its own measured check.
   Returns what collides, in words. Runs in the page. */
var LAYOUT = require('./_lib/layout-checks'), TEXT_COLLISIONS = LAYOUT.TEXT_COLLISIONS, SPILLS = LAYOUT.SPILLS;
/* The Command Center, measured. Facts only; the pass below judges them. A panel is taken as DRAWN: its box
   cut to what the scrolling boxes above it let through, so a panel scrolled out of its column is not "under
   the bar", and one that is position:fixed (expanded) is taken whole. */
function COMMAND_FIT() {
  var view = document.querySelector('.view[data-view="command"]'), bar = document.querySelector('.talkBar').getBoundingClientRect();
  function shown(e) { var s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden'; }
  function drawn(p) {
    var q = p.getBoundingClientRect(), o = { left: q.left, right: q.right, top: q.top, bottom: q.bottom }, c, k;
    if (getComputedStyle(p).position === 'fixed') return o;
    for (c = p.parentElement; c && c !== document.documentElement; c = c.parentElement) if (getComputedStyle(c).overflowY !== 'visible') { k = c.getBoundingClientRect(); o.top = Math.max(o.top, k.top); o.bottom = Math.min(o.bottom, k.bottom); }
    return o;
  }
  function textBox(e) { var g = document.createRange(), o = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity, lines: 0 }; g.selectNodeContents(e);
    [].forEach.call(g.getClientRects(), function (q) { if (q.width < 1 || q.height < 1) return; o.lines++; o.left = Math.min(o.left, q.left); o.top = Math.min(o.top, q.top); o.right = Math.max(o.right, q.right); o.bottom = Math.max(o.bottom, q.bottom); });
    return o; }
  var panels = [].filter.call(view.querySelectorAll('.cmdGrid .panel'), shown), sched = view.querySelector('[data-widget="schedule"]');
  var layer = document.getElementById('coreLayer'), label = layer.querySelector('.coreLabel'), hole = view.querySelector('.coreHole').getBoundingClientRect(),
    /* when the name is not drawn, the reading says which of the three hid it */
    core = { shown: false, layer: { visibility: getComputedStyle(layer).visibility, opacity: getComputedStyle(layer).opacity, cls: layer.className }, label: getComputedStyle(label).visibility, hole: [hole.left, hole.top, hole.right, hole.bottom].map(Math.round) };
  if (getComputedStyle(layer).visibility !== 'hidden' && +getComputedStyle(layer).opacity > 0 && getComputedStyle(label).visibility !== 'hidden') {
    var n = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    [].forEach.call(label.children, function (c) { var q = textBox(c); if (!q.lines) return; n.left = Math.min(n.left, q.left); n.top = Math.min(n.top, q.top); n.right = Math.max(n.right, q.right); n.bottom = Math.max(n.bottom, q.bottom); });
    core = { shown: true, text: label.textContent.replace(/\s+/g, ' ').trim(), box: [n.left, n.top, n.right, n.bottom].map(Math.round), hole: [hole.left, hole.top, hole.right, hole.bottom].map(Math.round),
      inHole: n.left >= hole.left - 1 && n.right <= hole.right + 1 && n.top >= hole.top - 1 && n.bottom <= hole.bottom + 1,
      behind: panels.concat([document.querySelector('.talkBar')]).filter(function (p) { var q = p.classList.contains('talkBar') ? p.getBoundingClientRect() : drawn(p); return Math.min(n.right, q.right) - Math.max(n.left, q.left) > 1 && Math.min(n.bottom, q.bottom) - Math.max(n.top, q.top) > 1; }).map(function (p) { return p.dataset.widget || 'the Ask bar'; }) };
  }
  var cr = document.getElementById('missionDoomCredit'), credit = { shown: false };
  if (core.shown && cr && getComputedStyle(cr).display !== 'none') {
    var g2 = document.createRange(); g2.selectNodeContents(cr); var c2 = g2.getBoundingClientRect();
    credit = { shown: true, box: [c2.left, c2.top, c2.right, c2.bottom].map(Math.round),
      inHole: c2.left >= hole.left - 1 && c2.right <= hole.right + 1 && c2.top >= hole.top - 1 && c2.bottom <= hole.bottom + 1,
      onName: Math.min(c2.right, core.box[2]) - Math.max(c2.left, core.box[0]) > 1 && Math.min(c2.bottom, core.box[3]) - Math.max(c2.top, core.box[1]) > 1,
      behind: panels.concat([document.querySelector('.talkBar')]).filter(function (p) { var q = p.classList.contains('talkBar') ? p.getBoundingClientRect() : drawn(p); return Math.min(c2.right, q.right) - Math.max(c2.left, q.left) > 1 && Math.min(c2.bottom, q.bottom) - Math.max(c2.top, q.top) > 1; }).map(function (p) { return p.dataset.widget || 'the Ask bar'; }) };
  }
  return {
    pageTaller: document.documentElement.scrollHeight - window.innerHeight, pageWider: document.documentElement.scrollWidth - window.innerWidth, barTop: Math.round(bar.top),
    cols: [].map.call(view.querySelectorAll('.cmdGrid > .col'), function (c) { var s = getComputedStyle(c); return { bottom: Math.round(c.getBoundingClientRect().bottom), scrolls: s.overflowY === 'auto' || s.overflowY === 'scroll', holds: c.scrollHeight, shows: c.clientHeight }; }),
    under: panels.filter(function (p) { var q = drawn(p); return q.bottom - q.top > 1 && q.bottom > bar.top + 1; }).map(function (p) { return p.dataset.widget; }),
    timeline: sched && shown(sched) ? Math.round(sched.getBoundingClientRect().height) : null,
    names: [].map.call(document.querySelectorAll('#conns .conn'), function (d) { var w = d.querySelector('.who'), q = textBox(w); return { who: w.textContent, lines: q.lines, room: Math.round(w.getBoundingClientRect().width), needs: Math.round(q.right - q.left) }; }),
    city: ([].map.call(document.querySelectorAll('#conns .conn'), function (d) { return d.textContent; }).filter(function (t) { return /^Trading City/.test(t); })[0] || ''),
    core: core, credit: credit
  };
}
var SEAT_LANE = { coo: 'Delivery: the software, the customers we already have, the paper and the projects in build.', cfo: 'Money: what is owed and paid, the rate book the models stand on, and what each deal costs and returns.',
  cso: 'Sites: where we build. Land under control and every address judged go or no-go.', cgo: 'Revenue: new accounts, the market\u2019s attention and who buys the compute.' };
function execFresh() {
  function seat(key, short, title, agent, desks, time, on, last) { return { key: key, short: short, title: title, lane: SEAT_LANE[key], desks: desks, holder: { kind: 'agent', name: agent }, enabled: on, times: [time], days: [0, 3], lastRun: last }; }
  return { ok: true, officeEnabled: true, ceoOffice: ['admin', 'plan', 'chief'],
    jobsOn: ['admin', 'billing', 'chief', 'coo', 'incentive', 'land', 'legal', 'plan', 'projectdev', 'sales', 'software', 'support'],   /* Dev Co, Site Sales, Marketing, Offtake and Underwriting are off */
    health: { lastAnswered: new Date(Date.now() - 3600000).toISOString(), stoppedSince: 0, lastStop: null },                        /* the office is producing */
    seats: [
    seat('coo', 'COO', 'Chief Operating Officer', 'Victor Lang', ['software', 'support', 'legal', 'projectdev'], '16:40', true, { finishedAt: new Date(Date.now() - 36e5).toISOString(), status: 'completed', summary: 'Brief sent' }),
    seat('cfo', 'CFO', 'Chief Financial Officer', 'Priya Raman', ['billing', 'incentive', 'underwriting'], '16:45', false, null),
    seat('cso', 'CSO', 'Chief Strategy Officer', 'Iris Calloway', ['land', 'hostsales', 'devco', 'utilities'], '16:50', false, null),
    seat('cgo', 'CGO', 'Chief Growth Officer', 'Marcus Bell', ['sales', 'marketing', 'linkedin', 'offtake'], '16:55', false, null)] };
}
var STUDY_ON_FILE = { id: '2026-12-22-9-filed-st', at: new Date(Date.now() - 864e5).toISOString(), address: '9 Filed St, Joliet, IL', title: 'Feasibility 1', decision: 'go-conditional', words: 'Go to Feasibility 2, with conditions',
  text: 'Stand-in recommendation: the battery case carries the site.', cases: [{ key: 'bess', title: 'Battery', decision: 'go', words: 'Go, with conditions', primary: true }, { key: 'compute', title: 'Compute', decision: 'no-go', words: 'No-go: under the floor', primary: false }],
  gaps: 3, deck: 'Feasibility-1-9-Filed-St.pptx', memo: '# Go / no-go\nStand-in memo.' };
/* one answer from the stood-in brain. B is the page's own state: { exec, studies, running, asked } */
function brainStub(route, u, B) {
  var req = route.request(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  var body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { /* a GET */ }
  var p = u.replace(/^.*:8795/, '').replace(/\?.*$/, '');
  function send(code, obj) { return route.fulfill({ status: code, contentType: 'application/json', headers: cors, body: JSON.stringify(obj) }); }
  if (req.method() === 'POST') B.asked.push({ path: p, body: body });
  if (p === '/office/exec') return send(200, B.exec);
  if (p === '/office/exec/assign') {
    var seat = B.exec.seats.filter(function (s) { return s.key === body.seat; })[0];
    if (!seat) return send(400, { ok: false, error: 'That is not a seat on the board.' });
    if (body.kind === 'person' && (!String(body.name || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email || '')))) return send(400, { ok: false, error: 'A person needs a name and the address their mail comes from.' });
    seat.holder = body.kind === 'person' ? { kind: 'person', name: body.name, email: String(body.email).toLowerCase() } : { kind: 'agent', name: { coo: 'Victor Lang', cfo: 'Priya Raman', cso: 'Iris Calloway', cgo: 'Marcus Bell' }[seat.key] };
    return send(200, Object.assign({}, B.exec, { ok: true, holder: seat.holder }));
  }
  /* ?book=comed is the ComEd desk's own book. A brain from before it knows one book and answers every question
     with that one (B.comed === 'old'): its answer never says it is the ComEd book. */
  if (p === '/land/book' && /[?&]book=comed\b/.test(u) && B.land !== 'old') { B.comedAsked = (B.comedAsked || 0) + 1; return send(200, B.comed === 'old' ? Object.assign(landBook(), { book: undefined }) : comedBook()); }
  if (p === '/land/book') return B.land === 'old' ? send(404, { ok: false, error: 'not found' }) : send(200, B.land === 'empty' ? landBookEmpty() : landBook());
  if (p === '/land/update') return send(200, landUpdate(body));
  if (p === '/land/screen') return send(200, body.book === 'comed' ? { ok: true, message: 'Screened 3 parcels.', book: comedBook() } : { ok: true, message: 'Screened 5 parcels.', book: landBook() });
  if (p === '/land/tenants') return B.tenants === 'old' ? send(404, { ok: false, error: 'not found' }) : send(200, { ok: true, ready: true, why: '', template: true, writtenFor: 'Stand-In Developer Co', home: '/stand-in/inputs/land',
    fields: require('./_lib/host-agreement').FIELDS, sites: B.tenSites,
    tenants: [{ key: 'one', org: 'ten.example', name: 'Ten Co', legalName: 'Ten Co LLC', short: 'Ten', attn: 'Pat Standin', email: 'pat@ten.example', phone: '(555) 010-0000', missing: ['state of organisation', 'entity type'] },
      { key: 'two', org: 'nobody.example', name: 'Second Tenant With A Long Name', legalName: 'Second Tenant LLC', short: 'Second', missing: [] }] });
  /* a company's intake form, as the Mac's reader hands it over: none on file unless a pass says so (B.intake[key]) */
  if (p === '/land/intake') {
    if (B.intake === 'old') return send(404, { ok: false, error: 'no such path' });
    var ik = (/[?&]tenant=([^&]+)/.exec(u) || [])[1] || ''; B.intakeAsked = (B.intakeAsked || []).concat([u]);
    return send(200, Object.assign({ ok: true, tenant: ik, on: false, rows: [] }, (B.intake || {})[ik]));
  }
  if (p === '/land/site') {
    /* the terms and the signed mark are two facts: a body that carries one leaves the other as it was */
    B.tenSites[body.tenant] = B.tenSites[body.tenant] || {};
    var row = Object.assign({}, B.tenSites[body.tenant][body.siteId], { name: body.name, at: new Date().toISOString() });
    if ('terms' in body) row.terms = body.terms;
    if ('signed' in body) row.signed = body.signed ? { on: body.signed.on, at: new Date().toISOString() } : null;
    B.tenSites[body.tenant][body.siteId] = row; B.tenAsked.push(body); return send(200, { ok: true, site: row });
  }
  if (p === '/land/agreement') { var site = B.tenSites[body.tenant] && B.tenSites[body.tenant][body.siteId]; if (!site) return send(400, { ok: false, error: 'Save the site\u2019s terms first.' });
    site.exports = (site.exports || []).concat([{ at: new Date().toISOString(), file: 'DRAFT Site Host Agreement - stand-in.docx', folder: 'x' }]); B.tenAsked.push({ agreement: body });
    return send(200, { ok: true, shown: 'DRAFT Site Host Agreement - stand-in.docx', unfilled: ['Effective date', 'Site host email'], derived: [], rebranded: true, missing: [], site: site }); }
  if (p === '/devco/studies') {
    /* a study is seen running once, and is on file the next time the page asks */
    var out = { ok: true, ready: true, running: B.running.filter(function (j) { return !j.filed; }).map(function (j) { return { id: j.id, address: j.address, status: 'running', startedAt: j.startedAt, error: '' }; }), studies: B.studies.slice(), home: '/stand-in/devco', why: '' };
    B.running.forEach(function (j) { if (!j.filed && j.seen) { j.filed = true; B.studies.unshift(Object.assign({}, STUDY_ON_FILE, { id: '2026-12-23-' + j.id, at: new Date().toISOString(), address: j.address, desk: j.desk })); } j.seen = true; });
    return send(200, out);
  }
  if (p === '/devco/study') {
    if (!/\d/.test(String(body.address || ''))) return send(400, { ok: false, error: 'Give the street address with its city and state, or the parcel\u2019s latitude and longitude.' });
    var job = { id: 'study-' + (B.running.length + 1), address: body.address, desk: body.desk || 'devco', startedAt: new Date().toISOString() }; B.running.push(job);
    return send(200, { ok: true, id: job.id, address: job.address });
  }
  if (p === '/devco/reveal') return send(200, { ok: true, shown: STUDY_ON_FILE.deck });
  return send(404, { ok: false, error: 'no such route' });
}

/* ── the server side: the real endpoint on the double ── */
var FD = require('./_lib/firestore-double');
var db = new FD.DB();
var STAFF = { uid: 'tom', email: 'tom@clearsky-usa.com', staff: true };
FD.mock('../api/_lib/admin', {
  db: function () { return db; },
  handler: function (fn) {
    return function (req, res) {
      Promise.resolve().then(function () { return fn(req, res); })
        .then(function (out) { res.status(200).json(out); })
        .catch(function (e) { res.status(e.status || 500).json({ error: e.message }); });
    };
  },
  authenticate: async function (req) {
    if (req.headers.authorization !== 'Bearer staff-token') { var e = new Error('invalid token'); e.status = 401; throw e; }
    return STAFF;
  },
  httpError: function (s, m) { var e = new Error(m); e.status = s; return e; },
  safeOrg: function (v) { v = String(v || '').toLowerCase(); return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v) ? v : ''; },
  FieldValue: function () { return {}; }
});
var sales = require('../api/sales');
var landSites = require('../api/land-sites');
/* the client portal's door asks for the mail package, which a plain checkout does not have; nothing here sends */
const ModuleLoad = require('module'), realLoad = ModuleLoad._load; ModuleLoad._load = function (name) { return name === 'nodemailer' ? { createTransport: () => ({}) } : realLoad.apply(this, arguments); };
var clientPortal = require('../api/client-portal');

var DAY = 86400000, NOW = Date.now();
/* the ISO week the plans are keyed by, computed as the page computes it */
function isoWeek(d) { var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); var day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); var y = t.getUTCFullYear(); var w = Math.ceil((((t - Date.UTC(y, 0, 1)) / 864e5) + 1) / 7); return y + '-W' + String(w).padStart(2, '0'); }
var WEEK = isoWeek(new Date());
function ago(d) { return new Date(NOW - d * DAY).toISOString(); }
function ahead(d) { return new Date(NOW + d * DAY).toISOString(); }
var SEED = {
  'omega_orgs/pendingco.example': { name: 'Pendingco Solar', status: 'pending', createdAt: ago(2.3), signup: { email: 'sam@pendingco.example' } },
  'omega_orgs/pendingco.example/billing/current': { tier: 'trial', trialEndsAt: ahead(14) },
  'omega_orgs/trialco.example': { name: 'Trialco EPC', status: 'active', createdAt: ago(13), approvedAt: new Date(NOW - 13 * DAY + 5 * 3600000).toISOString(), signup: { email: 'tia@trialco.example' } },
  'omega_orgs/trialco.example/billing/current': { tier: 'trial', trialEndsAt: ahead(1.5) },
  'omega_orgs/trialco.example/members/u1': { email: 'tia@trialco.example', role: 'owner', status: 'active' },
  'team_members/trialco.example__tia@trialco.example': { orgId: 'trialco.example', email: 'tia@trialco.example', lastSeen: ago(0.3) },
  'projects/p1': { orgId: 'trialco.example', createdAt: ago(3) },
  'sales_config/current': { enabled: true, linkedinChannel: 'gmail-drafts', dailyDraftCap: 20 },
  'sales_activity/d1': { kind: 'demo-request', at: ago(4), by: 'website', prospectId: 'acme.example', name: 'Jane Doe', email: 'jane@acme.example', company: 'Acme Solar',
    interest: 'OMEGA Platform', message: 'Two sites in Joliet', source: { utm_source: 'linkedin', utm_campaign: '2026-w39-grid' }, summary: 'Jane Doe (Acme Solar) asked for a demo' },
  'sales_activity/x1': { kind: 'email-drafted', at: ago(0.2), by: 'agent:sales agent', prospectId: 'trialco.example', orgId: 'trialco.example', to: 'tia@trialco.example', ref: 'g-1', summary: 'Trial ends Tuesday: what you built' },
  'sales_activity/l1': { kind: 'linkedin-drafted', at: ago(6), by: 'agent:sales agent', ref: '2026-w39-grid', campaign: '2026-w39-grid', summary: 'Grid headroom, parcel by parcel' },
  'sales_activity/l2': { kind: 'linkedin-published', at: ago(5), by: 'tom@clearsky-usa.com', ref: '2026-w39-grid', url: 'https://www.linkedin.com/feed/update/1' },
  'sales_activity/l3': { kind: 'linkedin-stats', at: ago(1), by: 'tom@clearsky-usa.com', ref: '2026-w39-grid', stats: { impressions: 912, reactions: 14, comments: 3, clicks: 22 } },
  'sales_prospects/acme.example': { id: 'acme.example', company: 'Acme Solar', stage: 'contacted', inbound: true, score: 65, contacts: [{ name: 'Jane Doe', email: 'jane@acme.example' }], updatedAt: ago(4), createdAt: ago(4) },
  'sales_prospects/bright.example': { id: 'bright.example', company: 'Bright Installers', stage: 'target', score: 35, state: 'IL', next: { action: 'Intro email about plan sets', due: ago(1).slice(0, 10) }, updatedAt: ago(3), createdAt: ago(3) },
  'sales_prospects/volt.example': { id: 'volt.example', company: 'Volt EPC', stage: 'demo', score: 55, updatedAt: ago(4), createdAt: ago(9) },
  /* the office: two desks have logged a run, the rest never have */
  'sales_activity/r1': { kind: 'agent-run', at: ago(0.002), by: 'agent:sales', summary: 'SALES: answered 1 demo request with three slots; 0 signups waiting; 4 names researched' },
  'sales_activity/pl1': { kind: 'note', at: ago(1), by: 'agent:ada', summary: 'PLAN ' + WEEK + ' SALES: proposed — 3 demos booked; 10 prospects researched; every request answered the same day' },
  'sales_activity/r2': { kind: 'agent-run', at: ago(3), by: 'agent:billing', summary: 'BILLING: 2 invoices past due, 1 reminder drafted' },
  /* the protocol: one approval waiting on Thomas (a second was answered), one handoff between desks */
  'sales_activity/ap1': { kind: 'note', at: ago(0.5), by: 'agent:billing', summary: 'BILLING: APPROVAL #BILLING-20261006-1 requested — credit of one month for Acme Solar, invoice 1042' },
  'sales_activity/ap2': { kind: 'note', at: ago(2), by: 'agent:sales', summary: 'SALES: APPROVAL #SALES-20261004-1 requested — cold email to a public mailbox' },
  'sales_activity/ap3': { kind: 'note', at: ago(1.5), by: 'agent:sales', summary: 'SALES: APPROVAL #SALES-20261004-1 declined' },
  'sales_activity/h1': { kind: 'note', at: ago(0.3), by: 'agent:support', summary: 'SUPPORT: HANDOFF #SUPPORT-20261006-1 → Theo: Grid Atlas map blank on Safari' },
  'sales_candidates/nine-dot-energy': { key: 'nine-dot-energy', company: 'Nine Dot Energy LLC', status: 'new', projects: 77, states: ['NY'] }
};
function reset() { db.data.clear(); Object.keys(SEED).forEach(function (k) { db.seed(k, SEED[k]); });
  /* one tenant's Site Finder CRM, for the Landman tab's tenant view (read by the REAL /api/land-sites) */
  db.seed('omega_orgs/ten.example', { name: 'Ten Co', status: 'active' });
  db.seed('sites/ten.example__a', { orgId: 'ten.example', siteId: 'a', saved: true, address: '1 Tracker St, Elgin, IL 60120', lat: 42, lon: -88, pin: '06-30', ownerName: 'Acme LLC', utility: 'ComEd', feeder: 'W109',
    size: { kw: 5000, kwh: 20000 }, crm: { stage: 'dev' }, assignedTo: { email: 'ana@ten.example', name: 'Ana' }, updatedAt: 10 });
  db.seed('sites/ten.example__b', { orgId: 'ten.example', siteId: 'b', saved: true, address: '2 Tracker Ave', updatedAt: 20 });
  db.seed('sites/ten.example__gone', { orgId: 'ten.example', siteId: 'gone', saved: false, address: 'Unstarred', updatedAt: 30 });
  /* a client the road map names and the tenants file does not: its workspace is found by its domain */
  db.seed('omega_orgs/cedar.example', { name: 'Cedar Compute', status: 'active' });
  db.seed('sites/cedar.example__c', { orgId: 'cedar.example', siteId: 'c', saved: true, address: '9 Cedar Way, Elgin, IL 60120', lat: 42, lon: -88, utility: 'ComEd', size: { kw: 1000, kwh: 4000 }, crm: { stage: 'predev' }, updatedAt: 5 });
  db.seed('sites/other.example__z', { orgId: 'other.example', siteId: 'z', saved: true, address: 'Not theirs', updatedAt: 40 });
}
reset();
var TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
var server = http.createServer(function (req, res) {
  var u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/land-sites') {
    var lq = {}; u.searchParams.forEach(function (v, k) { lq[k] = v; });
    return landSites({ method: req.method, query: lq, headers: req.headers, body: {} }, { statusCode: 200, status: function (st) { this.statusCode = st; return this; }, json: function (j) { res.writeHead(this.statusCode, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); }, setHeader: function () {} });
  }
  if (u.pathname === '/api/client-portal' && req.method === 'GET') {
    var cq = {}; u.searchParams.forEach(function (v, k) { cq[k] = v; });
    return clientPortal({ method: 'GET', query: cq, headers: req.headers, body: {} }, { statusCode: 200, status: function (st) { this.statusCode = st; return this; }, json: function (j) { res.writeHead(this.statusCode, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); }, setHeader: function () {} });
  }
  if (u.pathname === '/api/sales') {
    var body = '';
    req.on('data', function (c) { body += c; });
    req.on('end', function () {
      var q = {}; u.searchParams.forEach(function (v, k) { q[k] = v; });
      var r = { method: req.method, query: q, headers: req.headers, body: body ? JSON.parse(body) : {} };
      var out = { statusCode: 200, status: function (s) { this.statusCode = s; return this; }, json: function (j) { res.writeHead(this.statusCode, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); }, setHeader: function () {} };
      sales(r, out);
    });
    return;
  }
  var file = path.join(ROOT, decodeURIComponent(u.pathname));
  if (file.indexOf(ROOT) !== 0 || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

/* ── the browser side: Firebase and the twin, stubbed ── */
var STUB_APP = 'export function initializeApp(c){return {name:"[DEFAULT]",options:c};} export function getApps(){return [];} export function getApp(){return {name:"[DEFAULT]"};}';
var STUB_AUTH = 'const user={uid:"tom",email:"tom@clearsky-usa.com",emailVerified:true,displayName:"Tom",getIdToken:async()=>"staff-token"};'
  + 'const auth={currentUser:user}; export function getAuth(){return auth;} export function onAuthStateChanged(a,cb){setTimeout(()=>cb(user),0);return ()=>{};}'
  + 'export function signInWithPopup(){return Promise.resolve({user});} export function signOut(){return Promise.resolve();} export class GoogleAuthProvider{}';
var STUB_FS = 'export function getFirestore(){return {};} export function doc(){return {};} export async function getDoc(){return {exists:()=>false,data:()=>({})};} export async function setDoc(){}';

/* an idle twin: nothing on the plate, nothing waiting */
var TWIN = JSON.stringify({ counts: { backlog: 0, drafts: 0, meetings: 0, queued: 0, people: 0 }, spend: { perDay: 0, perMonth: 0, measuredToDate: 0 }, schedule: [], todos: [], draftList: [], people: [], routines: [], features: [], runs: [], feed: [] });
function fail(msg, detail) { console.error('FAIL ' + msg + (detail ? ' — ' + JSON.stringify(detail).slice(0, 600) : '')); process.exitCode = 1; }
function ok(cond, msg, detail) { if (cond) console.log('  ok  ' + msg); else fail(msg, detail); }

(async function () {
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  var port = server.address().port, base = 'http://127.0.0.1:' + port;
  var browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {});
  for (var vp of runs('screens') ? [{ name: 'desktop', width: 1440, height: 1000 }, { name: 'phone', width: 390, height: 844 }] : []) {
    reset();   /* each viewport starts from the same book */
    landReset();
    var B = { exec: execFresh(), studies: [STUDY_ON_FILE], running: [], asked: [], tenSites: {}, tenAsked: [] };
    var page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    /* these passes walk every screen from the rail, so every group is open; the folds are judged in the Command Center pass */
    await page.addInitScript(function () { try { localStorage.setItem('jarvisNavShut', '[]'); } catch (e) { /* no storage */ } });
    var errors = [], restoredTask = false;
    var brainTasks = [];
    var twinState = JSON.parse(TWIN);
    twinState.draftList=[{id:'draft-test',subject:'Buyer proposal',to:'buyer@buyerco.example',emailContext:{state:'linked',threadId:'abc123',latestAt:new Date().toISOString(),direction:'in',changedSinceDraft:true}}];

    twinState.draftList.push({id:'related-test',subject:'Meeting action title',to:'partner@example.com',emailContext:{state:'related',conversations:[{threadId:'def456',subject:'Actual ongoing conversation',latestAt:new Date().toISOString(),direction:'out',changedSinceDraft:true}]}});
    twinState.draftList.push({id:'invalid-recipient',subject:'Needs an address',to:'Grant Scheffer',emailContext:{state:'missing_recipient'}});
    page.on('pageerror', function (e) { errors.push(e.message); });
    await page.route('**/*', function (route) {
      var u = route.request().url();
      if (u.indexOf(base) === 0) return route.continue();
      if (/127\.0\.0\.1:8795\/office\/queue/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, waiting: brainTasks, recent: [{ job: 'sales', task: 'Call back the Joliet buyer', status: 'completed', finishedAt: new Date().toISOString(), summary: 'Booked Thursday 10:00' }, { job: 'billing', task: 'not this desk', status: 'completed' }] }) });
      if (/127\.0\.0\.1:8795\/office\/assign/.test(u)) {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST' } });
        var asked = JSON.parse(route.request().postData() || '{}');
        if (/refuse me/.test(asked.task)) return route.fulfill({ status: 400, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: false, error: asked.job + ' is not switched on in the office config; nothing was queued.' }) });
        brainTasks.push({ job: asked.job, task: asked.task, at: new Date().toISOString(), id: 'task-1' });
        return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, job: asked.job, task: asked.task }) });
      }
      if (/127\.0\.0\.1:8795\/(office\/exec|land\/|devco\/)/.test(u)) return brainStub(route, u, B);
      if (/127\.0\.0\.1:8795\/health/.test(u)) return route.fulfill({status:200,contentType:'application/json',body:'{\"ok\":true}'});
      if (/gstatic\.com\/firebasejs\/.*firebase-app\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_APP });
      if (/gstatic\.com\/firebasejs\/.*firebase-auth\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_AUTH });
      if (/gstatic\.com\/firebasejs\/.*firebase-firestore\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_FS });
      if (/cloudfunctions\.net\/twinChat/.test(u)) {
        var response=twinState;
        if(u.indexOf('/tasks/archive')>=0) response={items:restoredTask?[]:[{id:'archived-test',title:'Archived project follow-up'}]};
        if(u.indexOf('/tasks/restore')>=0){restoredTask=true;twinState.todos=[{id:'archived-test',title:'Archived project follow-up',triage:{score:10,why:['restored'],days:null}}];response={ok:true};}
        return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(response)});
      }
      return route.abort();
    });
    console.log('\n' + vp.name);
    await page.goto(base + '/mission.html?view=sales', { waitUntil: 'load' });
    await page.waitForSelector('#salesTiles .lTile', { timeout: 15000 }).catch(function () {});
    await page.waitForTimeout(400);
    var reading = await page.evaluate(function(){ return {mode:document.documentElement.dataset.reading,overlay:getComputedStyle(document.body,'::before').display,font:getComputedStyle(document.querySelector('.navItem')).fontSize}; });
    ok(reading.mode==='calm'&&reading.overlay==='none'&&parseFloat(reading.font)>=15,'Comfort defaults to readable text with no scanlines',reading);
    await page.click('#readingToggle');
    await page.reload({waitUntil:'load'});
    await page.waitForSelector('#salesTiles .lTile');
    ok(await page.evaluate(function(){return document.documentElement.dataset.reading==='cinematic';}),'reading choice survives reload');
    await page.click('#readingToggle');
    var v = await page.evaluate(function () {
      function t(sel) { var e = document.querySelector(sel); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }
      var first = document.querySelector('#salesToday .sItem');
      return {
        tiles: [].map.call(document.querySelectorAll('#salesTiles .lTile .t'), function (e) { return e.textContent; }),
        alarm: [].map.call(document.querySelectorAll('#salesTiles .lTile.alarm .t'), function (e) { return e.textContent; }),
        today: t('#salesToday'), firstToday: first ? first.textContent : '', firstLink: first && first.querySelector('a') ? first.querySelector('a').getAttribute('href') : null,
        sug: t('#salesSug'), funnel: t('#salesFunnel'), sources: t('#salesSources'), linkedin: t('#salesLinkedin'), activity: t('#salesActivity'), top: t('#salesTop'),
        note: t('#salesNote'), pill: t('#nSales'), cfgOn: (document.getElementById('scOn') || {}).value,
        sw: document.documentElement.scrollWidth, vw: window.innerWidth
      };
    });
    ok(v.tiles.length === 8, 'eight tiles', v.tiles);
    ok(v.alarm.indexOf('Signups waiting') >= 0 && v.alarm.indexOf('Demo requests') >= 0, 'a signup two days old and a request a business day old are alarms', v.alarm);
    ok(/Approve Pendingco Solar/.test(v.firstToday) && v.firstLink === '/admin/tenant?org=pendingco.example', 'Today leads with the signup to approve, linked to its console page', [v.firstToday, v.firstLink]);
    ok(/Answer Jane Doe \(Acme Solar\)/.test(v.today) && /from linkedin/.test(v.today), 'the demo request waits, with where it came from', v.today.slice(0, 400));
    ok(/Send Trialco EPC the proposal/.test(v.today) && /Intro email about plan sets/.test(v.today), 'the trial ending and the prospect due are on Today', v.today.slice(0, 600));
    ok(/Cold email is blocked/.test(v.sug) && /1 signup waiting for approval/.test(v.sug), 'What to change names the approval wait and the cold-email block', v.sug);
    ok(/Waiting\s*1/.test(v.funnel) && /Contacted\s*1/.test(v.funnel) && /Demo\s*1/.test(v.funnel), 'the funnel counts both halves', v.funnel);
    ok(/linkedin/.test(v.sources) && /2026-w39-grid/.test(v.sources) && /waiting: Jane Doe/.test(v.sources), 'sources: LinkedIn and the campaign, and who waits', v.sources);
    ok(/912 views/.test(v.linkedin) && /22 clicks/.test(v.linkedin), 'the LinkedIn post carries its numbers', v.linkedin);
    ok(/demo request/.test(v.activity) && /draft/.test(v.activity), 'the activity log', v.activity.slice(0, 300));
    ok(/Acme Solar/.test(v.top), 'top prospects', v.top);
    ok(/Sender: not set/.test(v.note) && /Postal address: not set/.test(v.note), 'the note says what cold email waits on', v.note);
    ok(v.pill === '2', 'the rail pill counts what waits on him', v.pill);
    ok(v.cfgOn === 'on', 'the settings show the switch on record', v.cfgOn);
    if (vp.name === 'phone') ok(v.sw <= v.vw + 1, 'no sideways scroll on a phone', [v.sw, v.vw]);
    await page.locator('#salesOwners button').first().click();
    await page.locator('#salesOwnerForm [name=ownerName]').fill('Andrew Dunn');
    await page.locator('#salesOwnerForm [name=dealValue]').fill('25000');
    await page.locator('#salesOwnerForm [name=referral]').fill('Mike Lopez');
    await page.locator('#salesOwnerForm [name=nextAction]').fill('Review proposal with buyer');
    await page.locator('#salesOwnerForm [name=nextDue]').fill('2026-10-20');
    await page.locator('#salesOwnerForm button').click();
    await page.waitForFunction(function(){return document.getElementById('salesOwners').textContent.indexOf('Andrew Dunn')>=0;});
    var owned=Array.from(db.data.values()).find(function(p){return p.owner&&p.owner.name==='Andrew Dunn';});
    ok(owned && owned.referral==='Mike Lopez' && owned.dealValue===25000 && owned.next.due==='2026-10-20','owner, referral, value and follow-up persist from the form');
    await page.locator('#salesOwners select').selectOption({label:'Andrew Dunn'});
    ok((await page.locator('#salesOwners .row').count())===1,'filter shows the selected owner’s sales');
    await page.locator('#salesOwners button').first().click();
    await page.locator('#salesOwnerForm [name=ownerName]').fill('Nora');
    await page.locator('#salesOwnerForm [name=ownerKind]').selectOption('ai');
    await page.locator('#salesOwnerForm button').click();
    await page.waitForFunction(function(){return document.getElementById('salesOwners').textContent.indexOf('Nora (ai)')>=0;});
    ok(Array.from(db.data.values()).some(function(p){return p.owner&&p.owner.name==='Nora'&&p.owner.kind==='ai';}),'an AI agent can own a real sales record');
    await page.locator('#salesOwnerForm').evaluate(function(f){f.closest('details').open=false;});
    if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-sales-' + vp.name + '.png'), fullPage: vp.name === 'phone' });

    /* The Office opens on people at desks; Team remains available. */
    if (vp.name === 'phone') { await page.click('#moreTab'); await page.click('#moreList .navItem[data-view="office"]'); }
    else await railGo(page, 'office');
    await page.waitForSelector('#officeFloor .seatedColleague', { timeout: 15000 }).catch(function () {});
    await page.waitForTimeout(400);
    var o = await page.evaluate(function () {
      function t(sel) { var e = document.querySelector(sel); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }
      return {
        view: (document.querySelector('.view.on') || {}).dataset.view,
        rooms: [].map.call(document.querySelectorAll('#officeFloor g.room'), function (g) { return g.dataset.desk + ':' + g.getAttribute('class').replace('room ', ''); }),
        papers: document.querySelectorAll('#officeFloor g.room[data-desk="sales"] .paper').length,
        side: t('#officeSide'), note: t('#officeNote'), pill: t('#nOffice'),
        sw: document.documentElement.scrollWidth, vw: window.innerWidth
      };
    });
    ok(await page.isVisible('#officeFloor') && await page.getByRole('button',{name:'Office map',exact:true}).getAttribute('aria-pressed')==='true', 'the Office floor opens by default');
    ok(await page.locator('#officeFloor .seatedColleague').count()===14, 'every department has a seated colleague regardless of run history');
    ok(o.view === 'office', 'the Office view opens' + (vp.name === 'phone' ? ' from More' : ''), o.view);
    ok(o.rooms.join(',') === 'software:never,sales:ran,support:never,land:never,marketing:never,legal:never,billing:late,hostsales:never,offtake:never,projectdev:never,underwriting:never,devco:never,admin:never,utilities:never', 'fourteen pods back to front: Sales lit, Billing amber, the rest dark', o.rooms);
    ok(await page.locator('#officeFloor g.room[data-desk="hostsales"]').getAttribute('aria-label').then(function (t) { return /Dana Whitlock · Site Sales · never ran/.test(t); }), 'Site Sales has its pod, in the CSO\'s lane beside Land');
    ok(await page.locator('#officeFloor g.room[data-desk="underwriting"]').getAttribute('aria-label').then(function (t) { return /Naomi Brandt · Underwriting · never ran/.test(t); }), 'Underwriting has its pod, in the CFO\'s lane beside Billing');
    ok(await page.locator('#officeFloor g.room[data-desk="land"]').getAttribute('aria-label').then(function (t) { return /Cole Hartley · Land · never ran/.test(t); }) && await page.locator('#officeDepartmentDock button[aria-label="Open Land · Cole Hartley"]').count() === 1, 'the Land desk has its room and its place in the dock');
    ok(await page.locator('#officeFloor g.room[data-desk="utilities"]').getAttribute('aria-label').then(function (t) { return /Reese Calder · Utilities · never ran/.test(t); }), 'Utilities has its pod, the last in the CSO\'s lane');
    ok(await page.locator('#officeFloor g.room[data-desk="devco"]').getAttribute('aria-label').then(function (t) { return /Rhea Donovan · Dev Co · never ran/.test(t); }), 'Dev Co has its pod');
    /* ONE grid, nothing on top of anything (Thomas, over a floor whose name tags ran across each other:
       "make sure as well this is very organized and not overlaping"). Measured on the drawn boxes, in floor
       units, so the same rule holds on a desktop and on a phone. */
    await page.waitForFunction(function () { return document.querySelectorAll('#officeBoard .seat .when').length > 0; }, null, { timeout: 8000 }).catch(function () {});
    if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-office-first-' + vp.name + '.png') });   /* the first glance, before anything scrolls */
    var oc = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="office"]');
    ok(!oc.length, 'no two pieces of text overlap anywhere in the Office view', oc);
    /* the rule is only worth having if it sees a collision: two words pulled over each other are caught, by name */
    await page.evaluate(function () { var h = document.querySelector('.floorHeader'), w = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'); w.className = 'overlapProbe'; w.style.position = 'relative'; a.textContent = 'probe one'; b.textContent = 'probe two'; b.style.cssText = 'position:absolute;left:8px;top:0'; w.appendChild(a); w.appendChild(b); h.parentElement.insertBefore(w, h.nextSibling); });
    var probe = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="office"]');
    await page.evaluate(function () { [].forEach.call(document.querySelectorAll('.overlapProbe'), function (e) { e.remove(); }); });
    ok(probe.some(function (x) { return /probe one/.test(x) && /probe two/.test(x); }), 'and the rule does catch two words drawn over each other', probe);
    await page.locator('#officeFloor').scrollIntoViewIfNeeded();
    var fl = await page.evaluate(function () {
      var svg = document.getElementById('officeFloor'), sr = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = sr.width / vb.width;
      function box(e) { var r = e.getBoundingClientRect(); return { l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k }; }
      function gap(a, b) { return Math.max(Math.max(a.l - b.r, b.l - a.r), Math.max(a.t - b.b, b.t - a.b)); }   /* under 0: the boxes overlap */
      var signs = [].map.call(svg.querySelectorAll('.deskSign'), function (g) { return { desk: g.dataset.desk || 'lobby', plate: box(g.querySelector('.plate')), texts: [].map.call(g.querySelectorAll('text'), function (t) { return { s: t.textContent, b: box(t) }; }) }; });
      var pods = [].map.call(svg.querySelectorAll('g.room, g.lobby'), function (g) { return { desk: g.dataset.desk || 'lobby', parts: [].map.call(g.querySelectorAll('polygon, polyline, rect, circle, ellipse, path, line, text'), function (e) { return { c: e.getAttribute('class') || e.tagName, b: box(e) }; }) }; });
      var worst = { tagTag: 1e9, tagPod: 1e9, tagOwn: 1e9, text: 1e9, textY: 1e9, edge: 1e9, laneTag: 1e9 }, bad = [];
      signs.forEach(function (a, i) {
        signs.forEach(function (b, j) { if (j <= i) return; var g = gap(a.plate, b.plate); worst.tagTag = Math.min(worst.tagTag, g); if (g < 1.5) bad.push(a.desk + ' tag meets ' + b.desk + ' tag (' + g.toFixed(1) + ')'); });
        pods.forEach(function (p) { p.parts.forEach(function (q) { var g = gap(a.plate, q.b), key = p.desk === a.desk ? 'tagOwn' : 'tagPod'; worst[key] = Math.min(worst[key], g); if (g < 1.5) bad.push(a.desk + ' tag meets ' + p.desk + ' ' + q.c + ' (' + g.toFixed(1) + ')'); }); });
        a.texts.forEach(function (t) { var mx = Math.min(t.b.l - a.plate.l, a.plate.r - t.b.r), my = Math.min(t.b.t - a.plate.t, a.plate.b - t.b.b); worst.text = Math.min(worst.text, mx); worst.textY = Math.min(worst.textY, my);
          if (mx < 4 || my < 0) bad.push('"' + t.s + '" runs out of its tag (' + mx.toFixed(1) + ' sideways, ' + my.toFixed(1) + ' up and down)'); });
        var e = Math.min(a.plate.l, a.plate.t, vb.width - a.plate.r, vb.height - a.plate.b); worst.edge = Math.min(worst.edge, e); if (e < 0) bad.push(a.desk + ' tag is cut by the edge of the floor');
      });
      /* a lane's letters stand in its own aisle: clear of every tag, and nothing drawn on top of them */
      var lanes = [].map.call(svg.querySelectorAll('.laneTag'), function (t) {
        t.scrollIntoView({ block: 'center', inline: 'center' }); sr = svg.getBoundingClientRect();
        var b = box(t), r = t.getBoundingClientRect(), hit = [];
        signs.forEach(function (a) { var g = gap(a.plate, b); worst.laneTag = Math.min(worst.laneTag, g); if (g < 1.5) bad.push('the ' + t.textContent + ' lane letters meet the ' + a.desk + ' tag (' + g.toFixed(1) + ')'); });
        [[.5, .5], [.2, .3], [.8, .7], [.3, .5], [.7, .5]].forEach(function (f) { var e = document.elementFromPoint(r.left + r.width * f[0], r.top + r.height * f[1]); if (e && e.closest && e.closest('g.room, g.lobby, .deskSign')) hit.push((e.closest('g.room, g.lobby, .deskSign').dataset.desk || 'lobby')); });
        if (hit.length) bad.push('the ' + t.textContent + ' lane letters are covered by ' + hit.join(','));
        return t.textContent;
      });
      /* one size of pod, and every desk in the lane of the seat it reports to */
      var sizes = {}; [].forEach.call(svg.querySelectorAll('g.room .rf, g.lobby .rf'), function (p) { var b = box(p); sizes[Math.round(b.r - b.l) + 'x' + Math.round(b.b - b.t)] = 1; });
      function inLane(desk, lane) {
        var band = svg.querySelector('.laneBand[data-lane="' + lane + '"]'), rf = svg.querySelector(desk === 'lobby' ? 'g.lobby .rf' : 'g.room[data-desk="' + desk + '"] .rf'); if (!band || !rf) return false;
        var b = box(rf), pt = svg.createSVGPoint(); pt.x = (b.l + b.r) / 2 + vb.x; pt.y = (b.t + b.b) / 2 + vb.y; return band.isPointInFill(pt);
      }
      var seats = {}, seen = {}, twice = [], astray = [];
      [].forEach.call(document.querySelectorAll('#officeDepartmentDock button[data-desk]'), function (b) { var s = b.dataset.seat; if (s === 'ceo') return; (seats[s] = seats[s] || []).push(b.dataset.desk); });
      Object.keys(seats).forEach(function (s) { seats[s].forEach(function (d) { if (seen[d]) twice.push(d); seen[d] = s; if (!inLane(d, s)) astray.push(d + ' is not in the ' + s + ' lane'); }); });
      /* a seat's card counts the desks the dock lists under it */
      [].forEach.call(document.querySelectorAll('#officeBoard .seat'), function (c) { var n = +(/(\d+) desks?/.exec(c.querySelector('.when').textContent) || [])[1]; if (n !== (seats[c.dataset.seat] || []).length) astray.push('the ' + c.dataset.seat + ' card counts ' + n + ' desks, the dock lists ' + (seats[c.dataset.seat] || []).length); });
      if (document.querySelectorAll('#officeBoard .seat').length !== Object.keys(seats).length) astray.push('a seat has no desk in the dock');
      if (!inLane('admin', 'ceo')) astray.push('admin is not in the ceo lane'); if (!inLane('lobby', 'ceo')) astray.push('the lobby is not in the ceo lane');
      var floorDesks = [].map.call(svg.querySelectorAll('g.room'), function (g) { return g.dataset.desk; });
      return { signs: signs.length, names: signs.map(function (s) { return s.texts.map(function (t) { return t.s; }).join(' / '); }), worst: worst, bad: bad, lanes: lanes, bands: svg.querySelectorAll('.laneBand').length, sizes: Object.keys(sizes),
        twice: twice, astray: astray, unseated: floorDesks.filter(function (d) { return d !== 'admin' && !seen[d]; }),
        dock: [].map.call(document.querySelectorAll('#officeDepartmentDock button'), function (b) { return b.getAttribute('aria-label').replace(/^Open | · .*$/g, ''); }) };
    });
    ok(fl.signs === 15 && fl.names.indexOf('Reese Calder / \u25cf Utilities') >= 0 && fl.names.indexOf('Nora Hale / \u25cf Sales') >= 0 && fl.names.indexOf('Owen Takahashi / \u25cf Compute Project Dev') >= 0 && fl.names.indexOf('Dana Whitlock / \u25cf Site Sales · ComEd') >= 0 && fl.names.indexOf('Thomas Gilmer / CEO · your office') >= 0, 'a name tag a desk, and one for Thomas', fl.names);
    ok(!fl.bad.length, 'no name tag touches another tag, a pod, a colleague or the lane letters, and every name fits its tag', fl.bad.slice(0, 8));
    await page.waitForFunction(function () { var b = document.querySelector('#officeDepartmentDock button[data-desk="devco"] small'); return b && /Off$/.test(b.textContent); }, null, { timeout: 8000 }).catch(function () {});
    var dockSays = await page.evaluate(function () { var o = { lines: [] }; [].forEach.call(document.querySelectorAll('#officeDepartmentDock button[data-desk]'), function (b) { var s = b.querySelector('small'); o[b.dataset.desk] = s.textContent; o[b.dataset.desk + 'Title'] = b.title;
      var r = document.createRange(); r.selectNodeContents(s); var tops = {}; [].forEach.call(r.getClientRects(), function (q) { tops[Math.round(q.top)] = 1; }); if (Object.keys(tops).length !== 1) o.lines.push(b.dataset.desk + ' (' + Object.keys(tops).length + ' lines)'); }); return o; });
    ok(dockSays.sales === 'CGO · On time' && dockSays.billing === 'CFO · Overdue' && dockSays.land === 'CSO · No run yet' && dockSays.software === 'COO · No run yet' && dockSays.admin === 'CEO · No run yet'
      && dockSays.underwriting === 'CFO · Off' && dockSays.devco === 'CSO · Off' && dockSays.marketing === 'CGO · Off' && dockSays.offtake === 'CGO · Off' && /not switched on in the office’s config on the Mac/.test(dockSays.devcoTitle) && /no run recorded yet/.test(dockSays.landTitle),
      'the dock says which desks are off, as the runner says it; a desk that is on and has not run yet is not called off', dockSays);
    ok(!dockSays.lines.length, 'each desk\'s status in the dock is one line', dockSays.lines);
    /* Is the office producing? The runner's ledger says, and the board repeats it: a dead sign-in must not read as desks that are merely late. */
    var reread = function () { return page.evaluate(function () { document.querySelector('.navItem[data-view="office"]').click(); }); };
    ok(!(await page.$('#officeHealth')), 'an office that is producing says nothing about it');
    var healthWas = B.exec.health;
    B.exec.health = { lastAnswered: '2026-10-26T18:40:20+00:00', stoppedSince: 452, lastStop: { job: 'chief', at: '2026-12-22T23:45:18+00:00',
      error: 'claude: authentication_failed: Not logged in · Please run /login; chatgpt: Error running remote compact task: unexpected status 402 Payment Required: Payment Required, url: https://chatgpt.com/backend-api/codex/responses, cf-ray: a6e191f88cd990c6-ORD' } };
    await reread(); await page.waitForSelector('#officeHealth', { timeout: 8000 }).catch(function () {});
    var hs = await page.evaluate(function () { var n = document.getElementById('officeHealth'); return n ? n.textContent : ''; });
    ok(/^No run has had an answer from an AI provider since Oct 26 [\d: APM]+: 452 have stopped on an error since\. The last, the Chief of Staff’s end-of-day run on Dec 22 [\d: APM]+, stopped on: claude: authentication_failed: Not logged in · Please run \/login; chatgpt: /.test(hs),
      'an office that has stopped says since when, how many runs, and the words the last one stopped on', hs);
    var hov = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="office"]'); ok(!hov.length, 'nothing overlaps with that line showing', hov);
    ok(await page.evaluate(function () { return document.documentElement.scrollWidth <= window.innerWidth + 1; }), 'and the line never pushes the page sideways (the error carries a long address)');
    if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-office-stopped-' + vp.name + '.png'), fullPage: vp.name === 'phone' });
    B.exec.health = { lastAnswered: null, stoppedSince: 2, lastStop: { job: 'land', at: '2026-12-22T23:45:18+00:00', error: 'one bad morning' } };
    await reread(); await page.waitForFunction(function () { return !document.getElementById('officeHealth'); }, null, { timeout: 8000 }).catch(function () {});
    ok(!(await page.$('#officeHealth')), 'two stops are not yet a stopped office: the line waits for three in a row');
    B.exec.health = healthWas; await reread(); await page.waitForTimeout(300);
    ok(fl.worst.tagTag >= 1.5 && fl.worst.tagPod >= 1.5 && fl.worst.tagOwn >= 1.5 && fl.worst.laneTag >= 1.5 && fl.worst.text >= 4 && fl.worst.textY >= 0 && fl.worst.edge >= 0, 'the clearances, in floor units', fl.worst);
    ok(fl.sizes.length === 1, 'every pod is one size: one grid', fl.sizes);
    ok(fl.bands === 5 && fl.lanes.slice().sort().join(',') === 'CEO,CFO,CGO,COO,CSO', 'five lanes on the floor, each lettered', fl.lanes);
    ok(!fl.twice.length && !fl.unseated.length && !fl.astray.length, 'one seat a desk, and every desk sits in its own seat\'s lane', [fl.twice, fl.unseated, fl.astray]);
    ok(fl.dock.join(',') === 'Software,Support,Legal,Compute Project Dev,Sales,Marketing,Compute Offtake,Land,Site Sales,Dev Co,Utilities,Billing,Underwriting,Chief of Staff', 'the dock is in the floor\'s own order, a lane together', fl.dock);
    /* every panel carries two small controls in its top right corner (expand, minimise): the floor's counter keeps clear of them */
    var corner = await page.evaluate(function () {
      var p = document.querySelector('.floorPanel'), c = document.getElementById('floorRunCount').getBoundingClientRect(), sc = document.getElementById('officeFloor').parentElement;
      var hit = [].filter.call(p.querySelectorAll(':scope > .zoomBtn, :scope > .minBtn'), function (b) { var r = b.getBoundingClientRect(); return !(r.right <= c.left || c.right <= r.left || r.bottom <= c.top || c.bottom <= r.top); }).length;
      return { controls: p.querySelectorAll(':scope > .zoomBtn, :scope > .minBtn').length, hit: hit, pans: sc.scrollWidth > sc.clientWidth + 1, left: sc.scrollLeft, swipe: getComputedStyle(document.querySelector('.floorSwipe')).display };
    });
    ok(corner.controls === 2 && corner.hit === 0, 'the floor\'s counter is clear of the panel\'s two corner controls', corner);
    var sideLane = await page.evaluate(function () {
      var p = document.querySelector('.officeSidePanel'), s = document.getElementById('officeSide').getBoundingClientRect();
      return { head: document.getElementById('officeSideHead').textContent, under: [].filter.call(p.querySelectorAll(':scope > .zoomBtn, :scope > .minBtn'), function (b) { var r = b.getBoundingClientRect(); return r.bottom > s.top + .5; }).length };
    });
    ok(sideLane.head === 'Overview' && sideLane.under === 0, 'the side panel has a title row of its own: nothing it scrolls passes under the corner controls', sideLane);
    if (vp.name === 'phone') ok(corner.pans && corner.left > 20 && corner.swipe !== 'none', 'on a phone the floor keeps its size and pans inside its panel, opening on the middle, and says so', corner);
    else ok(!corner.pans && corner.swipe === 'none', 'on a desktop the whole floor is in view', corner);
    if (shotsAt) await page.locator('.floorPanel').screenshot({ path: path.join(shotsAt, 'mission-office-floor-' + vp.name + '.png') });
    /* the board: four seats, read from the runner */
    var bd = await page.evaluate(function () { return [].map.call(document.querySelectorAll('#officeBoard .seat'), function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); }); });
    ok(bd.length === 4 && /^COO\s*Manage ›\s*Victor Lang\s*Delivery · AI officer\s*4 desks · last brief /.test(bd[0]) && /^CFO\s*Manage ›\s*Priya Raman\s*Money · AI officer\s*2 desks \+ Incentive scout · not switched on yet$/.test(bd[1])
      && /^CSO\s*Manage ›\s*Iris Calloway\s*Sites · AI officer\s*4 desks · not switched on yet$/.test(bd[2]) && /^CGO\s*Manage ›\s*Marcus Bell\s*Revenue · AI officer\s*3 desks \+ LinkedIn post · not switched on yet$/.test(bd[3]),
      'the board is one slim strip: COO, CFO, CSO, CGO, each with its lane, who holds it, how many desks and where it stands', bd);
    ok(await page.locator('#officeBoard .seat[data-seat="cso"]').getAttribute('aria-label') === 'Manage the CSO seat · Chief Strategy Officer · Iris Calloway' && await page.locator('#officeBoard button').count() === 0, 'a seat\'s card is the one control for the seat, and names its title; no desk is listed twice');
    ok(await page.evaluate(function () { var b = document.getElementById('officeBoard'), kids = [].slice.call(b.children), r = kids.map(function (c) { return c.getBoundingClientRect(); });
      for (var i = 0; i < r.length; i++) for (var j = i + 1; j < r.length; j++) if (!(r[i].right <= r[j].left + .5 || r[j].right <= r[i].left + .5 || r[i].bottom <= r[j].top + .5 || r[j].bottom <= r[i].top + .5)) return false;
      return kids.every(function (c) { return c.scrollWidth <= c.clientWidth + 1; }); }), 'the board\'s cards never overlap and nothing runs out of one');
    ok(o.papers === 1, 'one paper on the Sales desk for today\'s entry', o.papers);
    ok(/Sales: answered 1 demo request/.test(o.side) && /2 LATEST/.test(o.side) && /Cold email is blocked/.test(o.side) && /1 desk is overdue/.test(o.side) && !/No desk has logged/.test(o.side) && /1 desk has a plan for/.test(o.side), 'the overview: the runs, the needs, the plan waiting', o.side.slice(0, 700));
    ok(new RegExp('1 of 14 desks have a recent recorded run; 1 plan for ' + WEEK + ' waiting').test(o.note), 'the note counts the desks and the plan', o.note);
    ok(/1 approval is waiting on you: #BILLING-20261006-1 \(billing: credit of one month/.test(o.side) && !/SALES-20261004-1/.test(o.side) && /1 handoff between desks this week: support → theo #SUPPORT-20261006-1/.test(o.side), 'the protocol: the open approval named (the declined one not), the handoff counted', o.side.slice(0, 1200));
    ok(o.pill === '2', 'the pill counts the two actions: the plan to approve and the approval waiting', o.pill);
    if (vp.name === 'phone') ok(o.sw <= o.vw + 1, 'no sideways scroll on a phone (office)', [o.sw, o.vw]);
    if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-office-' + vp.name + '.png'), fullPage: vp.name === 'phone' });
    /* click the Sales room: Nora's drawer */
    await page.getByRole('button', {name:'Office map',exact:true}).click();
    if(shotsAt) await page.screenshot({path:path.join(shotsAt,'mission-office-map-'+vp.name+'.png'),fullPage:vp.name==='phone'});
    await page.getByRole('button',{name:'Open Sales · Nora Hale',exact:true}).press('Enter');
    await page.waitForSelector('#officeBack', { timeout: 8000 }).catch(function () {});
    var dr = await page.evaluate(function () { var e = document.getElementById('officeSide'); return { text: e ? e.textContent.replace(/\s+/g, ' ').trim() : '', sel: !!document.querySelector('#officeFloor g.room.sel[data-desk="sales"]') }; });
    ok(dr.sel && /Nora Hale · Sales/.test(dr.text) && /sales@clearsky-usa.com/.test(dr.text), 'the Sales room opens Nora Hale\'s drawer and stays lit as selected', dr.text.slice(0, 200));
    var oc2 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="office"]');
    ok(!oc2.length, 'nor with a desk\'s drawer open', oc2);
    ok(/Reports to the CGO · Marcus Bell \(AI officer\)/.test(dr.text) && await page.locator('#officeFloor .deskSign.sel[data-desk="sales"]').count() === 1, 'the drawer says which seat the desk reports to, and its name tag is lit too', dr.text.slice(0, 260));
    ok(/proposed/.test(dr.text) && /3 demos booked/.test(dr.text), 'the week\'s proposed plan is shown', dr.text.slice(0, 600));
    ok(/Runs · 7d1 of 5/.test(dr.text) && /Runs · 30d1 of 2[0-3]/.test(dr.text), 'the numbers: one run of the five a week expected', dr.text.slice(0, 900));
    ok(/Switch the agent off/.test(dr.text) && /Mailbox/.test(dr.text) && /Job note/.test(dr.text), 'the decisions: the switch and the doors', dr.text.slice(-500));
    var noraRequest;
    await page.route('**/office/sales/ask',function(route){noraRequest=route.request().postDataJSON();return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,text:'I have your sales assignment. No email has been sent.',provider:'chatgpt'})});});
    var beforeChat=db.data.size;
    await page.getByRole('button',{name:'What needs my decision?',exact:true}).click();
    ok(await page.inputValue('#colleagueMessage')==='What needs my decision?','quick prompts prepare a message without executing work');
    await page.fill('#colleagueMessage','Review my target accounts');
    await page.getByRole('button',{name:'Send to Nora',exact:true}).click();
    await page.waitForFunction(function(){return /sales assignment/.test(document.getElementById('colleagueConversation').textContent);});
    ok(noraRequest.text==='Review my target accounts'&&!noraRequest.context&&db.data.size===beforeChat,'desk chat does not leak personal dashboard context or write a shared routine note');
    await page.click('#officeFloor g.room[data-desk="marketing"]');
    ok(!/sales assignment/.test(await page.textContent('#colleagueConversation')),'Mila does not inherit Nora conversation');
    await page.click('#officeFloor g.room[data-desk="sales"]');
    ok(/sales assignment/.test(await page.textContent('#colleagueConversation')),'Nora conversation survives changing desks');
    if(vp.name==='phone'){
      var phoneRequest;
      await page.route('**/127.0.0.1:8795/health',route=>route.abort());
      await page.route('**/twinChat/office-chat**',route=>{
        var request=route.request(),data=request.method()==='POST'?request.postDataJSON():{};
        if(data.action==='send')phoneRequest=data;
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(request.method()==='GET'?{status:'answered',answer:'Phone relay reply from Nora',provider:'chatgpt'}:{status:'queued',request:null})});
      });
      await page.fill('#colleagueMessage','Phone-only message');
      await page.getByRole('button',{name:'Send to Nora',exact:true}).click();
      await page.waitForFunction(()=>/Phone relay reply/.test(document.getElementById('colleagueConversation').textContent));
      ok(phoneRequest&&phoneRequest.desk==='sales'&&phoneRequest.text==='Phone-only message'&&!phoneRequest.context,'phone sends through authenticated relay to the correct desk');
      await page.unroute('**/127.0.0.1:8795/health');
    }
    if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-office-drawer-' + vp.name + '.png'), fullPage: vp.name === 'phone' });
    if (vp.name === 'desktop') {
      await page.click('#planApprove');
      await page.waitForFunction(function () { return /Approved\. The desk follows it|Not recorded/.test((document.getElementById('officeSide') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
      var planRow = Array.from(db.data.entries()).filter(function (e) { return /^sales_activity\//.test(e[0]) && e[1].kind === 'note' && e[1].summary === 'PLAN ' + WEEK + ' SALES: approved'; });
      ok(planRow.length === 1 && planRow[0][1].by === 'tom@clearsky-usa.com', 'Approve writes the PLAN line the desk reads, by the person', planRow.map(function (e) { return e[1]; }));
      ok(/Approved\. The desk follows it/.test(await page.textContent('#officeSide')), 'the drawer re-reads: approved');
      await page.fill('#deskNote', 'Focus on Joliet this week');
      await page.click('#deskNoteGo');
      await page.waitForFunction(function () { return /Recorded\.|Not recorded/.test((document.getElementById('officeSide') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
      var noteRow = Array.from(db.data.entries()).filter(function (e) { return /^sales_activity\//.test(e[0]) && e[1].kind === 'note' && e[1].summary === 'NOTE SALES: Focus on Joliet this week'; });
      ok(noteRow.length === 1, 'a note to the desk writes the NOTE line', noteRow.map(function (e) { return e[1]; }));
      ok(/Focus on Joliet this week/.test(await page.textContent('#deskNotes')), 'the note is listed under Tell Nora');
      /* a task, now: handed to the runner on the Mac, read back from its queue */
      await page.waitForFunction(function () { return /Call back the Joliet buyer/.test((document.getElementById('deskTaskList') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
      var tl = await page.textContent('#deskTaskList');
      ok(/Call back the Joliet buyer/.test(tl) && /Booked Thursday 10:00/.test(tl) && /done/.test(tl) && !/not this desk/.test(tl), 'the desk lists its own assigned tasks with how they ended', tl);
      await page.fill('#deskTask', 'refuse me please');
      await page.click('#deskTaskGo');
      await page.waitForFunction(function () { return /Not queued/.test(document.getElementById('deskTaskMsg').textContent); }, null, { timeout: 8000 }).catch(function () {});
      ok(/Not queued: sales is not switched on/.test(await page.textContent('#deskTaskMsg')) && brainTasks.length === 0, 'a refused task says why and queues nothing');
      await page.fill('#deskTask', 'Draft replies to every demo request from this week');
      await page.click('#deskTaskGo');
      await page.waitForFunction(function () { return /Queued\./.test(document.getElementById('deskTaskMsg').textContent); }, null, { timeout: 8000 }).catch(function () {});
      /* the page says Queued, then reads the queue back: wait for the list it draws, not only for the word */
      await page.waitForFunction(function () { return /Draft replies to every demo request/.test((document.getElementById('deskTaskList') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
      ok(brainTasks.length === 1 && brainTasks[0].job === 'sales' && /Draft replies to every demo request/.test(await page.textContent('#deskTaskList')) && /waiting/.test(await page.textContent('#deskTaskList')), 'a task is handed to the desk by its key and shows as waiting', brainTasks);
      /* the floor redraws itself once a minute (and whenever the tab is opened again): that never takes away words still being typed */
      await page.fill('#deskTask', 'Half a task I am still typing');
      await page.evaluate(function () { document.getElementById('deskTask').blur(); document.getElementById('deskTaskSec').dataset.probe = 'kept'; });
      await railGo(page, 'office'); await page.waitForTimeout(300);
      ok(await page.inputValue('#deskTask') === 'Half a task I am still typing' && await page.getAttribute('#deskTaskSec', 'data-probe') === 'kept', 'a redraw nobody asked for leaves a half-typed task where it is');
      await page.fill('#deskTask', ''); await page.evaluate(function () { document.getElementById('deskTask').blur(); });
      await railGo(page, 'office'); await page.waitForTimeout(300);
      ok(await page.getAttribute('#deskTaskSec', 'data-probe') === null && await page.locator('#deskTask').count() === 1, 'and with nothing typed the drawer is redrawn as before');
      await page.click('#officeBack');
      await page.waitForTimeout(200);
      ok(/2 LATEST/.test(await page.textContent('#officeSide')) && !(await page.$('#officeBack')), '◀ Office returns the overview');
    }

    await page.click('#officeFloor g.room[data-desk="legal"]');
    var legalText=await page.textContent('#officeSide');
    ok(/Scott Henry · General Counsel/.test(legalText) && /Only after your approval/.test(legalText), 'Legal identifies human counsel separately from the AI assistant');
    ok(!/to:legal@/.test(await page.innerHTML('#officeSide')), 'Legal never links an invented mailbox');
    await page.click('#officeFloor g.room[data-desk="admin"]');
    ok(/Chief of Staff/.test(await page.textContent('#officeSide')) && await page.isVisible('#chiefCapture'), 'Ada opens a private Chief of Staff brief');
    var adaRequest;
    await page.route('**/ada/ask',function(route){adaRequest=route.request().postDataJSON();return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,text:'I can help you reconcile verified bills.',provider:'chatgpt',fallback:true})});});
    var beforeAda=db.data.size;
    await page.fill('#adaMessage','Help me plan my week');
    await page.getByRole('button',{name:'Send to Ada',exact:true}).click();
    await page.waitForFunction(function(){return /reconcile verified bills/.test(document.getElementById('adaConversation').textContent);});
    ok(adaRequest.text==='Help me plan my week'&&db.data.size===beforeAda,'Ada chat uses its private endpoint and does not log personal content to CRM');
    ok(await page.getAttribute('#adaTerminal','href')==='http://127.0.0.1:7682','Ada has her authenticated terminal entry point');
    var captureRequest;
    await page.route('**/twinChat/task',function(route){captureRequest=route.request().postDataJSON();return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true})});});
    var sharedCount=db.data.size;
    await page.fill('#chiefCapture','Review household bill dates tomorrow');
    await page.getByRole('button',{name:'Add to my private tasks',exact:true}).click();
    await page.waitForFunction(function(){return /Added to your private task queue/.test(document.getElementById('chiefOfStaff').textContent);});
    ok(captureRequest.title==='Ada: Review household bill dates tomorrow' && db.data.size===sharedCount, 'Personal capture uses the private twin and never the shared CRM');
    if(shotsAt) await page.screenshot({path:path.join(shotsAt,'chief-of-staff-'+vp.name+'.png'),fullPage:vp.name==='phone'});
    await page.click('#officeBack');

    /* The new BDM workflow writes to the real API on the Firestore double. */
    await page.getByRole('button',{name:'Team',exact:true}).click();
    await page.getByRole('button',{name:'+ Add agent',exact:true}).click();
    await page.getByLabel('Agent name',{exact:true}).fill('Alex · Business development');
    await page.getByLabel('Responsibilities and working instructions').fill('Research target accounts, prepare introductions and keep the next step current.');
    await page.getByRole('button',{name:'Save agent',exact:true}).click();
    await page.waitForSelector('.officeCard.custom');
    var profile=Array.from(db.data.values()).find(function(x){return x.officeType==='agent';});
    ok(profile && profile.cc.join(',')==='mike@clearsky-usa.com,tom@clearsky-usa.com','new agent saves default CCs in the existing database');
    await page.getByRole('button',{name:'+ Assign activity',exact:true}).click();
    await page.locator('dialog select').nth(1).selectOption('acme.example');
    await page.locator('dialog select').nth(2).selectOption('call');
    await page.getByLabel('Objective',{exact:true}).fill('Call Acme about Joliet');
    await page.getByRole('button',{name:'Assign activity',exact:true}).click();
    await page.waitForSelector('.officeWorkRow');
    ok(/Calling service is not connected/.test(await page.textContent('#officeWorkspace')),'call is blocked honestly instead of pretending to dial');
    await page.getByRole('button',{name:'Record outcome',exact:true}).click();
    await page.getByLabel('What happened? Include the result and next step.').fill('Thomas called Jane; send a proposal Monday.');
    await page.getByRole('button',{name:'Record completed activity',exact:true}).click();
    await page.waitForSelector('dialog',{state:'detached'});
    ok(Array.from(db.data.values()).some(function(x){return x.officeType==='task'&&x.status==='completed';}),'manual call outcome persists');
    ok(Array.from(db.data.values()).some(function(x){return x.kind==='call'&&x.prospectId==='acme.example'&&/Thomas called Jane/.test(x.summary);}), 'outcome appears on the CRM account');
    await page.getByRole('button',{name:'Team',exact:true}).click();
    if(shotsAt) await page.screenshot({path:path.join(shotsAt,'office-team-'+vp.name+'.png'),fullPage:vp.name==='phone'});

    if (vp.name === 'desktop') {
      await page.getByRole('button', { name: 'Office map', exact: true }).click();
      /* a person named to a seat: ONE record on the Mac, and the page says what an address is and is not */
      await page.click('#officeBoard .seat[data-seat="cfo"] .manage');
      await page.waitForSelector('.officeDialog #seatKind');
      var seatDlg = (await page.textContent('.officeDialog')).replace(/\s+/g, ' ');
      ok(/CFO · Chief Financial Officer/.test(seatDlg) && /Money: what is owed and paid/.test(seatDlg) && /Reports to this seat: Billing \(June\), Incentive scout, Underwriting \(Naomi\)\./.test(seatDlg) && /Briefs you Mon & Thu 4:45 PM · not switched on yet\./.test(seatDlg), 'the seat\'s dialog says its lane, who reports to it and when it briefs', seatDlg.slice(0, 400));
      await page.selectOption('#seatKind', 'person');
      var dc = await page.evaluate(TEXT_COLLISIONS, '.officeDialog');
      ok(!dc.length, 'nothing overlaps in the seat\'s dialog', dc);
      var seatWords = await page.textContent('#seatExplain');
      ok(/It is an address, not a sign-in/.test(seatWords) && /They approve nothing/.test(seatWords) && /with you in copy/.test(seatWords), 'naming a person says what the address does and does not do', seatWords);
      await page.click('#seatSave');
      ok(/Give their name and the address/.test(await page.textContent('.officeDialog')) && !B.asked.some(function (a) { return a.path === '/office/exec/assign'; }), 'a person with no name or address is never sent');
      await page.fill('#seatName', 'Dana Reyes'); await page.fill('#seatMail', 'dana.reyes@example.com');
      await page.click('#seatSave');
      await page.waitForFunction(function () { return /Dana Reyes/.test(document.querySelector('#officeBoard .seat[data-seat="cfo"]').textContent); }, null, { timeout: 8000 }).catch(function () {});
      var cfoCard = (await page.textContent('#officeBoard .seat[data-seat="cfo"]')).replace(/\s+/g, ' ');
      var sent = B.asked.filter(function (a) { return a.path === '/office/exec/assign'; });
      ok(sent.length === 1 && sent[0].body.seat === 'cfo' && sent[0].body.kind === 'person' && sent[0].body.email === 'dana.reyes@example.com' && /Dana Reyes/.test(cfoCard) && /dana\.reyes@example\.com, staffed by Priya Raman/.test(cfoCard) && !(await page.$('.officeDialog')),
        'a person is named to the CFO seat: one record on the Mac, and the card says who staffs it', [sent, cfoCard]);
      await page.click('#officeFloor g.room[data-desk="billing"]');
      ok(/Reports to the CFO · Dana Reyes$/.test((await page.textContent('#deskSeatLine')).trim()), 'the Billing desk reports to the person who holds the seat', await page.textContent('#deskSeatLine'));
      await page.click('#officeBack');
      /* a task for a seat that is not switched on is refused out loud */
      await page.click('#officeBoard .seat[data-seat="cfo"] .manage');
      await page.waitForSelector('.officeDialog #seatTask');
      await page.fill('#seatTask', 'refuse me: this seat is off');
      await page.click('#seatTaskGo');
      await page.waitForFunction(function () { return /Not queued/.test(document.querySelector('.officeDialog').textContent); }, null, { timeout: 8000 }).catch(function () {});
      ok(/Not queued: cfo is not switched on/.test(await page.textContent('.officeDialog')) && brainTasks.length === 1, 'a task for a seat that is not switched on says so and queues nothing', brainTasks.length);
      await page.click('.officeDialog .officeClose');
      /* the dock opens a desk: Dev Co, whose own work is one panel */
      await page.click('#officeDepartmentDock button[data-desk="devco"]');
      await page.waitForSelector('#deskStudies [data-f="address"]', { timeout: 8000 }).catch(function () {});
      await page.waitForFunction(function () { return /9 Filed St/.test((document.getElementById('deskStudies') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
      var dv = (await page.textContent('#officeSide')).replace(/\s+/g, ' ');
      ok(await page.textContent('#officeSideHead') === 'Dev Co · Rhea Donovan', 'the side panel\'s title follows the open desk');
      ok(/Rhea Donovan · Dev Co/.test(dv) && /Site feasibility · no mailbox/.test(dv) && /Reports to the CSO · Iris Calloway \(AI officer\)/.test(dv) && !/Mailbox ↗/.test(dv), 'Dev Co opens from the dock: Rhea, no mailbox, reports to the CSO', dv.slice(0, 260));
      ok(/9 Filed St, Joliet, IL Go to Feasibility 2, with conditions/.test(dv) && /Battery \(primary\): Go, with conditions/.test(dv) && /Compute: No-go: under the floor/.test(dv) && /3 things not read or still to close/.test(dv), 'the study on file reads its go / no-go, case by case', dv.slice(260, 900));
      ok(/Rhea’s desk is not switched on in the office’s config on the Mac, so the runner will refuse a task until it is\./.test(await page.textContent('#deskTaskMsg')) && !(await page.isDisabled('#deskTask')),
        'a desk that is not switched on says so before a task is typed, and is never locked (the runner is what refuses)', await page.textContent('#deskTaskMsg'));
      await page.fill('#deskStudies [data-f="address"]', 'Somewhere near Joliet');
      await page.click('#deskStudies [data-f="go"]');
      ok(/Give the street address with its number/.test(await page.textContent('#deskStudies [data-f="say"]')) && !B.running.length, 'an address with no street number is not sent');
      await page.fill('#deskStudies [data-f="address"]', '77 Stand-in Rd, Joliet, IL 60436');
      await page.fill('#deskStudies [data-f="brand"]', 'Stand-in Dev Co');
      await page.click('#deskStudies [data-f="go"]');
      await page.waitForFunction(function () { return /Running/.test(document.getElementById('deskStudies').textContent); }, null, { timeout: 8000 }).catch(function () {});
      var started = B.asked.filter(function (a) { return a.path === '/devco/study'; });
      ok(started.length === 1 && started[0].body.address === '77 Stand-in Rd, Joliet, IL 60436' && started[0].body.brand === 'Stand-in Dev Co' && started[0].body.level === 1 && /Started for 77 Stand-in Rd/.test(await page.textContent('#deskStudies [data-f="say"]')) && /Running/.test(await page.textContent('#deskStudies')),
        'a study is started on the Mac and shown running', started);
      await page.waitForFunction(function () { return document.querySelectorAll('#deskStudies .landStudy[data-study]').length === 2; }, null, { timeout: 12000 }).catch(function () {});
      ok(await page.locator('#deskStudies .landStudy[data-study]').count() === 2 && !/Running/.test(await page.textContent('#deskStudies')) && /77 Stand-in Rd, Joliet, IL 60436 Go to Feasibility 2/.test((await page.textContent('#deskStudies')).replace(/\s+/g, ' ')), 'when it finishes it is on file, without a reload');
      await page.locator('#deskStudies .landStudy[data-study] .landBtn').first().click();
      await page.waitForFunction(function () { return /Shown in Finder/.test(document.getElementById('deskStudies').textContent); }, null, { timeout: 8000 }).catch(function () {});
      ok(/Shown in Finder: Feasibility-1-9-Filed-St\.pptx/.test(await page.textContent('#deskStudies')), 'the deck is shown in Finder on the Mac');
      var oc3 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="office"]');
      ok(!oc3.length, 'nothing overlaps with the Dev Co panel open and a study on file', oc3);
      if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-office-devco-desktop.png') });
      /* the Land desk's own work is the land book: its drawer is the door */
      await page.click('#officeBack');
      await page.click('#officeFloor .deskSign[data-desk="land"]');
      await page.waitForSelector('#deskLandGo', { timeout: 8000 }).catch(function () {});
      ok(/Cole Hartley · Land/.test(await page.textContent('#officeSide')), 'a name tag opens its desk, as the pod does');
      await page.click('#deskLandGo');
      ok(await page.evaluate(function () { return document.querySelector('.view.on').dataset.view === 'land'; }), 'the Land desk\'s drawer opens the Landman tab');
    }

    /* ── LANDMAN: site host leases, on the real land-book rule ── */
    if (vp.name === 'phone') { await page.click('#moreTab'); await page.click('#moreList .navItem[data-view="land"]'); }
    else await railGo(page, 'land');
    if (vp.name === 'phone') {
      /* a browser that has chosen nothing opens on the clients (the desktop came through Cole's drawer, whose door is the book) */
      await page.waitForSelector('#landMain tr[data-site]', { timeout: 15000 }).catch(function () {});
      ok(await page.getAttribute('#landWho button[data-who="every"]', 'aria-pressed') === 'true' && await page.locator('#landMain tr[data-site]').count() === 2, 'Landman opens on every client and their sites');
    } else ok(await page.getAttribute('#landWho button[data-who="book"]', 'aria-pressed') === 'true', 'the Land desk\u2019s door opens the battery programme\u2019s book');
    await page.click('#landWho button[data-who="book"]');
    await page.waitForSelector('#landMain tr[data-id]', { timeout: 15000 }).catch(function () {});
    await page.waitForSelector('#landLadder .landStage', { timeout: 15000 }).catch(function () {});
    await page.waitForTimeout(300);
    function landRead() {
      return page.evaluate(function () {
        function t(sel) { var e = document.querySelector(sel); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }
        return { view: (document.querySelector('.view.on') || {}).dataset.view, note: t('#landNote'), pill: t('#nLand'), side: t('#landSide'), zones: t('#landZones'), tabs: t('#landTabs'),
          ladder: [].map.call(document.querySelectorAll('#landLadder .landStage'), function (b) { return b.querySelector('.l').textContent + ':' + b.querySelector('.n').textContent + (b.classList.contains('thomas') ? ':yours' : ''); }),
          rows: [].map.call(document.querySelectorAll('#landMain tr[data-id]'), function (r) { return r.dataset.id + '=' + (r.querySelector('.landChip') || {}).textContent; }),
          main: t('#landMain'), sw: document.documentElement.scrollWidth, vw: window.innerWidth };
      });
    }
    var ld = await landRead();
    ok(ld.view === 'land' && /Stand-in capacity contract/.test(ld.note) && /5 parcels in the book · screened [A-Z][a-z]{2} \d/.test(ld.note) && !/not screened yet/.test(ld.note), 'the Landman tab opens on the land book, and says when the sheet was last screened' + (vp.name === 'phone' ? ' from More' : ''), ld.note);
    ok(ld.ladder.join(',') === 'Identified:1,Screened:2,Letter approved:0:yours,Contacted:0,Talking:0,LOI out:1:yours,Diligence:0,Lease drafted:0,Signed:0:yours', 'ONE ladder, nine stages, three of them Thomas\'s', ld.ladder);
    ok(ld.rows.slice().sort().join(',') === 'GAP=Identified,LONG=Screened,P1=Screened,P2=LOI out' && /Out at the screen · 1/.test(ld.tabs), 'the pipeline lists every live parcel at its one stage; what the screen put out is a count', [ld.rows, ld.tabs]);
    ok(/Pipeline · 4/.test(ld.tabs) && /Leases & contracts · 1/.test(ld.tabs) && /Site studies · /.test(ld.tabs), 'three tabs: the pipeline, the leases, the site studies', ld.tabs);
    ok(/COMED\s*3 MW\s*May 31, 2099/.test(ld.zones) && /nothing here assumes one/i.test(ld.zones), 'by zone: the cap on file and the lease-through date, from the terms', ld.zones);
    ok(/2 parcels pass the screen/.test(ld.side) && /1 next step is past its date/.test(ld.side) && ld.pill === '1', 'what needs Thomas, and the pill counts the late next step', [ld.side.slice(0, 300), ld.pill]);
    var lo = await page.evaluate(function () {
      var bad = [];
      function clear(list, what) { var r = list.map(function (e) { return e.getBoundingClientRect(); }); for (var i = 0; i < r.length; i++) for (var j = i + 1; j < r.length; j++) if (!(r[i].right <= r[j].left + .5 || r[j].right <= r[i].left + .5 || r[i].bottom <= r[j].top + .5 || r[j].bottom <= r[i].top + .5)) bad.push(what + ' overlap: "' + list[i].textContent.slice(0, 24) + '" and "' + list[j].textContent.slice(0, 24) + '"'); }
      function whole(list, what) { list.forEach(function (w) { if (w.scrollWidth > w.clientWidth + 1) bad.push(what + ' cut short: "' + w.textContent.slice(0, 40) + '" (' + w.scrollWidth + ' in ' + w.clientWidth + ')'); }); }
      function all(sel) { return [].slice.call(document.querySelectorAll(sel)); }
      var view = '.view[data-view="land"] ';
      clear(all('#landLadder .landStage'), 'ladder tiles');
      whole(all('#landLadder .landStage, #landLadder .landStage .l, #landLadder .landStage .g'), 'a stage');
      whole(all(view + '.landTable th'), 'a heading'); whole(all(view + '.landTable td'), 'a cell'); whole(all(view + '.landChip'), 'a chip'); whole(all('#landTabs button'), 'a tab');
      all(view + '.landTable').forEach(function (t) { if (t.getBoundingClientRect().right > t.parentElement.getBoundingClientRect().right + 1) bad.push('a table runs out of its panel'); [].forEach.call(t.rows, function (r) { clear([].slice.call(r.cells), 'cells'); }); });
      clear(all(view + '.landPanel'), 'panels'); clear(all('#landTabs button'), 'tabs'); clear(all(view + '.landHead .acts button'), 'buttons');
      return bad;
    });
    ok(!lo.length, 'nothing overlaps or is cut short in the Landman tab: the ladder\'s tiles, the tables\' cells and headings, a long address', lo.slice(0, 8));
    var lt = await page.evaluate(function () {
      /* a table is a table: every cell lays out as a cell (a class borrowed from elsewhere on the page once boxed the numbers and stacked a row) */
      var cells = [].slice.call(document.querySelectorAll('.view[data-view="land"] .landTable th, .view[data-view="land"] .landTable td'));
      var notCells = cells.filter(function (c) { var s = getComputedStyle(c); return s.display !== 'table-cell' || parseFloat(s.borderLeftWidth) > 0 || parseFloat(s.borderRightWidth) > 0; }).map(function (c) { return c.textContent.slice(0, 20); });
      var tables = [].map.call(document.querySelectorAll('.view[data-view="land"] .landTable'), function (t) {
        var heads = [].slice.call(t.tHead.rows[0].cells), tops = heads.map(function (h) { return Math.round(h.getBoundingClientRect().top); });
        return { cols: heads.length, oneRow: tops.every(function (y) { return y === tops[0]; }), rows: [].every.call(t.tBodies[0].rows, function (r) { var y = [].map.call(r.cells, function (c) { return Math.round(c.getBoundingClientRect().top); }); return r.cells.length === heads.length && y.every(function (v) { return v === y[0]; }); }) };
      });
      var zones = [].map.call(document.querySelectorAll('#landMain td.landZone'), function (td) { var r = document.createRange(); r.selectNodeContents(td); return r.getClientRects().length; });
      /* a narrow panel: one card a row, the parcel across the top and every other value under its own column's name */
      var cards = [].map.call(document.querySelectorAll('.view[data-view="land"] .landTable tbody tr'), function (r) {
        var first = r.cells[0].getBoundingClientRect(), box = r.getBoundingClientRect();
        return { wide: first.width >= box.width - 20, labels: [].every.call(r.cells, function (c, i) { return !!c.dataset.label && (i === 0 || getComputedStyle(c, '::before').content.replace(/"/g, '') === c.dataset.label); }) };
      });
      return { notCells: notCells, tables: tables, zones: zones, cards: cards, headShown: getComputedStyle(document.querySelector('#landMain .landTable thead')).display !== 'none' };
    });
    if (vp.name === 'desktop') {
      ok(!lt.notCells.length && lt.headShown && lt.tables.length === 2 && lt.tables[0].cols === 7 && lt.tables[1].cols === 7 && lt.tables.every(function (t) { return t.oneRow && t.rows; }), 'both tables are tables: seven columns on one line each, every cell a cell', lt);
      ok(lt.zones.length === 4 && lt.zones.every(function (n) { return n === 1; }), 'a zone is read on one line', lt.zones);
    } else ok(!lt.headShown && lt.cards.length === 5 && lt.cards.every(function (c) { return c.wide && c.labels; }), 'on a phone a row is a card: the parcel across the top, each value under its column\'s name', lt.cards);
    var lc = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]');
    ok(!lc.length, 'no two pieces of text overlap anywhere in the Landman tab', lc);
    await page.click('#landMain tr[data-id="P2"]');
    await page.waitForSelector('#landLease', { timeout: 8000 }).catch(function () {});
    var lc2 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]');
    ok(!lc2.length && await page.locator('#landSide #landMoveTo').count() === 1, 'nor with a parcel open beside the table', lc2);
    await page.click('#landClose');
    if (vp.name === 'phone') ok(ld.sw <= ld.vw + 1, 'no sideways scroll on a phone (landman)', [ld.sw, ld.vw]);
    if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-land-' + vp.name + '.png'), fullPage: vp.name === 'phone' });
    if (vp.name === 'desktop') {
      function said(re) { return page.waitForFunction(function (src) { return new RegExp(src).test((document.getElementById('landSay') || {}).textContent || ''); }, re.source, { timeout: 8000 }).catch(function () {}); }
      await page.click('#landMain tr[data-id="P1"]');
      await page.waitForSelector('#landMine', { timeout: 8000 }).catch(function () {});
      var p1 = (await page.textContent('#landSide')).replace(/\s+/g, ' ');
      ok(/The book refuses a contact before you have approved the first letter/.test(p1) && await page.inputValue('#landMoveTo') === 'letter-approved', 'before the letter: the contact rule is said, and Move it opens on the next stage');
      ok(/1 Test Rd/.test(p1) && /Owner of record\s*O LLC/.test(p1) && /Lease must run through\s*May 31, 2099/.test(p1) && /Opens when an LOI is out/.test(p1), 'a parcel opens beside the table: its facts, its owner, what its lease must run through', p1.slice(0, 500));
      /* the book refuses, in its own words: no contact before the letter is approved */
      await page.selectOption('#landChannel', 'call'); await page.fill('#landContactNote', 'Spoke with the owner');
      await page.click('#landContactGo'); await said(/Not recorded/);
      ok(/Not recorded: no contact is recorded before Thomas has approved the first letter\./.test(await page.textContent('#landSay')), 'a contact before the letter is approved is refused in the book\'s own words', await page.textContent('#landSay'));
      /* Thomas's own stage, kept outside the desk's folder */
      await page.click('#landMine'); await said(/Recorded/);
      var appr = fs.readFileSync(LAND.approvals, 'utf8').trim().split('\n').map(function (l) { return JSON.parse(l); }).filter(function (e) { return e.id === 'P1'; });
      var deskLog = fs.readFileSync(path.join(LAND.dir, 'book.jsonl'), 'utf8');
      ok(appr.length === 1 && appr[0].stage === 'letter-approved' && appr[0].by === 'thomas' && !/"id":"P1"/.test(deskLog) && (await landRead()).rows.indexOf('P1=Letter approved') >= 0, 'Approve the first letter writes Thomas\'s stage to his approvals file, never the desk\'s log, and the row moves', appr);
      await page.fill('#landNext', 'Mail the letter'); await page.fill('#landNextDue', '2099-02-01');
      await page.click('#landNextGo'); await said(/Next step saved/);
      ok(/Mail the letter/.test((await page.textContent('#landMain tr[data-id="P1"]'))) && /due Feb 1, 2099/.test(await page.textContent('#landMain tr[data-id="P1"]')), 'the next step and its date are on the row');
      /* leases & contracts: what a lease still needs before it can be signed */
      await page.click('#landTabs button[data-tab="leases"]');
      var ls = (await page.textContent('#landMain')).replace(/\s+/g, ' ');
      ok(/22 Sample Ave/.test(ls) && /Second Owner Trust/.test(ls) && /option/.test(ls) && /0 of 2/.test(ls) && /the lease term is not recorded/.test(ls) && /needs May 31, 2099/.test(ls), 'Leases & contracts: the agreement, its documents, the site-control count and what is still needed', ls.slice(0, 600));
      await page.click('#landMain tr[data-id="P2"]');
      await page.waitForSelector('#landLease .landCheck', { timeout: 8000 }).catch(function () {});
      ok(!/The book refuses a contact before/.test(await page.textContent('#landSide')) && await page.inputValue('#landMoveTo') === 'diligence', 'after the letter the contact rule is not repeated, and an LOI\'s next stage is Diligence');
      await page.fill('#landCheckNote', 'Section 4.2');
      await page.locator('#landLease .landCheck[data-check="access"] button').click(); await said(/Ticked/);
      var lease = (await page.textContent('#landLease')).replace(/\s+/g, ' ');
      ok(/Stand-in right of access/.test(lease) && /Section 4\.2/.test(lease) && await page.locator('#landLease .landCheck.done').count() === 1 && /not confirmed in the lease: Stand-in survives a sale/.test(lease), 'a site-control right is ticked against the section that grants it; the other is still needed', lease.slice(0, 500));
      await page.selectOption('#landMoveTo', 'signed'); await page.click('#landMoveGo'); await said(/Not recorded/);
      ok(/Not recorded: not signed yet: the lease term is not recorded; not confirmed in the lease: Stand-in survives a sale\./.test(await page.textContent('#landSay')), 'a lease with gaps cannot be marked signed, and the book says which gaps', await page.textContent('#landSay'));
      var lc3 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]');
      ok(!lc3.length, 'nothing overlaps on Leases & contracts with a lease open', lc3);
      if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-land-lease-desktop.png') });
      await page.click('#landScreen');
      await page.waitForFunction(function () { return !document.getElementById('landScreen').disabled; }, null, { timeout: 8000 }).catch(function () {});
      ok(B.asked.filter(function (a) { return a.path === '/land/screen'; }).length === 1, 'Run the screen again asks the Mac once');
      await page.click('#landTask'); await page.waitForSelector('.officeDialog #landTaskText');
      await page.fill('#landTaskText', 'Work Will County this week, substation by substation'); await page.click('#landTaskGo');
      await page.waitForFunction(function () { return /Queued/.test(document.querySelector('.officeDialog').textContent); }, null, { timeout: 8000 }).catch(function () {});
      ok(brainTasks.some(function (t) { return t.job === 'land' && /Will County/.test(t.task); }), 'Hand Cole a task goes to the Land desk\'s own queue');
      await page.click('.officeDialog .officeClose');
      await page.click('#landTabs button[data-tab="studies"]');
      ok(await page.locator('#landMain .landStudy[data-study]').count() === 2 && await page.locator('#landMain [data-f="address"]').count() === 1 && /Site studies · 2/.test(await page.textContent('#landTabs')), 'Site studies is the same Dev Co panel, with the studies on file');
      var lc4 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]');
      ok(!lc4.length, 'nothing overlaps on Site studies', lc4);
      /* the Mac not answering, and a brain older than the route, are said, never drawn as an empty pipeline */
      B.land = 'old'; await page.click('#landRefresh');
      await page.waitForFunction(function () { return /Restart JARVIS/.test(document.getElementById('landNote').textContent); }, null, { timeout: 8000 }).catch(function () {});
      ok(/does not know the land book yet\. Restart JARVIS/.test(await page.textContent('#landNote')) && !(await page.$('#landLadder .landStage')) && (await page.textContent('#nLand')) === '', 'a brain older than the land book is said, and no empty pipeline is drawn', await page.textContent('#landNote'));
      B.land = ''; await page.click('#landRefresh');
      await page.waitForSelector('#landLadder .landStage', { timeout: 8000 }).catch(function () {});
      ok(await page.locator('#landLadder .landStage').count() === 9, 'and it reads again when the Mac answers');
    }

    /* the first run on the Mac: the terms are on file and no parcel is. That is said, with what starts it, and nothing is drawn broken */
    B.land = 'empty'; await page.click('#landTabs button[data-tab="pipeline"]'); await page.click('#landRefresh');
    await page.waitForFunction(function () { return /0 parcels in the book/.test(document.getElementById('landNote').textContent); }, null, { timeout: 8000 }).catch(function () {});
    var le = await landRead();
    ok(/0 parcels in the book · not screened yet/.test(le.note) && /There is no candidate sheet yet/.test(le.note) && /^No parcels yet\./.test(le.main) && le.pill === '' && !le.rows.length
      && le.ladder.length === 9 && le.ladder.every(function (x) { return /:0(:yours)?$/.test(x); }), 'a book with no parcel yet says so, and what starts it', [le.note, le.main, le.ladder]);
    ok(await page.isDisabled('#landScreen') && !(await page.isDisabled('#landTask')), 'with no sheet there is nothing to screen, and Cole can still be handed a county');
    ok(/No parcel has a zone on the record yet\./.test(le.zones) && !/undefined|NaN|null|\[object/.test([le.note, le.main, le.side, le.zones, le.tabs].join(' ')), 'no stray word on an empty book', [le.zones, le.side, le.tabs]);
    var lce = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]');
    ok(!lce.length && le.sw <= le.vw + 1, 'nothing overlaps on an empty book, and nothing scrolls sideways', [lce, le.sw, le.vw]);
    if (shotsAt) { await page.evaluate(function () { window.scrollTo(0, 0); }); await page.screenshot({ path: path.join(shotsAt, 'mission-land-empty-' + vp.name + '.png'), fullPage: true }); }
    ok(/Cole starts one on his first run/.test(le.note) && /wait for his first run/.test(le.main), 'with Cole\'s desk on, his first run is what starts the sheet');
    await page.click('#landTabs button[data-tab="leases"]');
    ok(/Nothing is at LOI yet\./.test(await page.textContent('#landMain')), 'and Leases & contracts says what brings a parcel there');
    /* the same book with Cole's desk NOT switched on (how it stands on the Mac until Thomas switches it on): no run is promised */
    var jobsWere = B.exec.jobsOn; B.exec.jobsOn = jobsWere.filter(function (j) { return j !== 'land'; });
    await page.click('#landTabs button[data-tab="pipeline"]'); await page.click('#landRefresh');
    await page.waitForFunction(function () { return /not switched on/.test(document.getElementById('landNote').textContent); }, null, { timeout: 8000 }).catch(function () {});
    var lo2 = await landRead();
    ok(/There is no candidate sheet yet, and Cole’s desk is not switched on in the office’s config, so no run is coming until it is\./.test(lo2.note) && /one county at a time, once his desk is switched on\./.test(lo2.main) && !/first run/.test(lo2.note + lo2.main),
      'with Cole\'s desk off, the empty book promises no run', [lo2.note, lo2.main]);
    await page.click('#landTask'); await page.waitForSelector('.officeDialog #landTaskText');
    ok(/Cole’s desk is not switched on in the office’s config on the Mac, so the runner will refuse a task until it is\./.test(await page.textContent('.officeDialog')) && !(await page.isDisabled('#landTaskGo')), 'and the task dialog says so before anything is typed');
    var lcd = await page.evaluate(TEXT_COLLISIONS, '.officeDialog'); ok(!lcd.length, 'nothing overlaps in that dialog', lcd);
    await page.click('.officeDialog .officeClose');
    B.land = ''; await page.click('#landRefresh');
    await page.waitForSelector('#landMain tr[data-id]', { timeout: 8000 }).catch(function () {});
    ok(await page.locator('#landMain tr[data-id]').count() >= 4 && /Cole’s desk is not switched on in the office’s config, so nobody is working this book/.test(await page.textContent('#landNote')), 'a book with parcels and the desk off says nobody is working it');
    var lcf = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]'); ok(!lcf.length, 'and nothing overlaps with that line showing', lcf);
    B.exec.jobsOn = jobsWere; await page.click('#landRefresh');
    await page.waitForFunction(function () { return !/not switched on/.test(document.getElementById('landNote').textContent); }, null, { timeout: 8000 }).catch(function () {});
    ok(!/not switched on/.test(await page.textContent('#landNote')) && await page.locator('#landMain tr[data-id]').count() >= 4, 'switched on again, the line goes and the book reads as before');

    /* a tenant's own sites: the picker, its Site Finder CRM through the REAL door, the BTM / FOM mark, the terms and the export */
    ok(await page.locator('#landWho button').count() === 5 && await page.getAttribute('#landWho button[data-who="book"]', 'aria-pressed') === 'true'
      && (await page.evaluate(function () { return [].map.call(document.querySelectorAll('#landWho button'), function (x) { return x.dataset.who; }).join(); })) === 'every,one,two,book,comed',
      'the picker offers all the clients, then each one, then the two land books');
    await page.click('#landWho button[data-who="one"]');
    await page.waitForSelector('#landMain tr[data-site]', { timeout: 8000 }).catch(function () {});
    var tn = await page.evaluate(function () { var t = function (q) { var n = document.querySelector(q); return n ? n.textContent : ''; };
      return { note: t('#landNote'), tabs: t('#landTabs'), rows: [].map.call(document.querySelectorAll('#landMain tr[data-site]'), function (r) { return r.textContent; }), ladder: document.querySelectorAll('#landLadder .landStage').length,
        hidden: [document.getElementById('landScreen').hidden, document.getElementById('landTask').hidden, document.getElementById('landZonesPanel').hidden], side: t('#landSide') }; });
    ok(/Ten Co · 2 sites in its Site Finder CRM/.test(tn.note) && /goes out on Ten Co LLC’s paper/.test(tn.note) && /Not on file for Ten Co LLC’s paper: state of organisation, entity type/.test(tn.note), 'the tenant’s sites are read, and what its paper still lacks is said', tn.note);
    ok(tn.rows.length === 2 && /2 Tracker Ave/.test(tn.rows[0]) && /1 Tracker St, Elgin, IL 60120/.test(tn.rows[1]) && /Development/.test(tn.rows[1]) && /5 MW \/ 20 MWh/.test(tn.rows[1]) && !/Unstarred|Not theirs/.test(tn.rows.join(' ')), 'its starred sites only, each where the one pipeline says it stands', tn.rows);
    ok(tn.ladder === 6 && /Sites · 2/.test(tn.tabs) && /All · 2/.test(tn.tabs) && /Not marked · 2/.test(tn.tabs) && tn.hidden.every(Boolean), 'the ladder is the tracker’s six stages, with the BTM / FOM filter; the programme’s own controls stand down', [tn.ladder, tn.tabs, tn.hidden]);
    var tc0 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]'); ok(!tc0.length, 'nothing overlaps on a tenant’s sites', tc0);
    await page.click('#landMain tr[data-site="ten.example__a"]'); await page.waitForSelector('#tenForm');
    var tf = await page.evaluate(function () { var v = function (k) { var n = document.querySelector('#tenForm [data-term="' + k + '"]'); return n ? (n.type === 'checkbox' ? n.checked : n.value) : null; };
      return { addr: v('propertyAddress'), csz: v('propertyCityStateZip'), apn: v('apn'), host: v('hostLegalName'), util: v('utility'), mw: v('mw'), mwh: v('mwh'), btm: v('btm'), rate: v('ratePerSqFt'), bank: !!document.querySelector('#tenForm [data-term*="ank"]'), side: document.getElementById('landSide').textContent }; });
    ok(tf.addr === '1 Tracker St' && tf.csz === 'Elgin, IL 60120' && tf.apn === '06-30' && tf.host === 'Acme LLC' && tf.util === 'ComEd' && tf.mw === '5' && tf.mwh === '20' && tf.btm === false && tf.rate === '', 'the form starts from what the tracker says and leaves the rest blank', tf);
    ok(/Developer \/ operator: Ten Co LLC · Attn Pat Standin · pat@ten\.example/.test(tf.side) && !tf.bank && /bank details are never typed here/.test(tf.side), 'the developer is the tenant you are in, and no bank field is offered');
    await page.click('#tenExport');
    ok(/Tick FOM, BTM or compute first/.test(await page.textContent('#tenSay')) && !B.tenAsked.length, 'an agreement with no deployment ticked is not written');
    await page.check('#tenForm [data-term="btm"]'); await page.fill('#tenForm [data-term="btmFixedFee"]', '12000'); await page.click('#tenSave');
    await page.waitForFunction(function () { return /Saved\./.test((document.getElementById('tenSay') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
    ok(B.tenAsked.length === 1 && B.tenAsked[0].tenant === 'one' && B.tenAsked[0].siteId === 'ten.example__a' && B.tenAsked[0].terms.btm === true && B.tenAsked[0].terms.btmFixedFee === '12000' && B.tenAsked[0].terms.propertyAddress === '1 Tracker St', 'Save keeps the mark and the terms for that site, on the Mac');
    ok(/BTM · 1/.test(await page.textContent('#landTabs')) && /Not marked · 1/.test(await page.textContent('#landTabs')) && await page.inputValue('#tenForm [data-term="btmFixedFee"]') === '12000', 'the site is now BTM in the filter, and the form shows what was saved');
    await page.click('#landTabs button[data-cfg="btm"]');
    ok(await page.locator('#landMain tr[data-site]').count() === 1 && /BTM/.test(await page.textContent('#landMain tr[data-site] .landChip.good')), 'the BTM filter shows the BTM site alone');
    await page.click('#landTabs button[data-cfg="fom"]');
    ok(/No site matches that filter\./.test(await page.textContent('#landMain')), 'and FOM shows none');
    await page.click('#landTabs button[data-cfg="all"]');
    await page.click('#tenExport');
    await page.waitForFunction(function () { return /Shown in Finder/.test((document.getElementById('tenSay') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
    var te = await page.textContent('#tenSay');
    ok(/Shown in Finder: DRAFT Site Host Agreement - stand-in\.docx\. A draft for Legal to read; nothing was sent\./.test(te) && /Still blank on it: Effective date; Site host email\./.test(te) && B.tenAsked.some(function (x) { return x.agreement && x.agreement.tenant === 'one' && x.agreement.siteId === 'ten.example__a'; }), 'Export writes the draft on the Mac and says what is still blank', te);
    ok(/agreement written/.test(await page.textContent('#landMain tr[data-site="ten.example__a"]')) && /Written before:/.test(await page.textContent('#landSide')), 'and the site shows an agreement was written');
    var tc1 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]'); ok(!tc1.length, 'nothing overlaps with a site and its agreement form open', tc1);
    var tw = await page.evaluate(function () { return [document.documentElement.scrollWidth, window.innerWidth]; }); ok(tw[0] <= tw[1] + 1, 'and nothing scrolls sideways', tw);
    if (shotsAt) { await page.evaluate(function () { window.scrollTo(0, 0); }); await page.screenshot({ path: path.join(shotsAt, 'mission-land-tenant-' + vp.name + '.png'), fullPage: true }); }
    await page.click('#landSide .landRow .landBtn:not(.go)');
    await page.click('#landTabs button[data-tab="studies"]');
    ok(await page.inputValue('#landMain [data-f="brand"]') === 'Ten Co', 'a study run for a tenant carries the tenant’s name on its cover');
    await page.click('#landTabs button[data-tab="sites"]');
    await page.click('#landWho button[data-who="two"]');
    await page.waitForFunction(function () { return /could not be read/.test(document.getElementById('landNote').textContent); }, null, { timeout: 8000 }).catch(function () {});
    ok(/sites could not be read: the workspace nobody\.example does not exist\./.test(await page.textContent('#landNote')) && !(await page.$('#landMain tr[data-site]')), 'a tenant whose sites cannot be read says why, and no empty list is drawn', await page.textContent('#landNote'));
    var tc2 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]'); ok(!tc2.length, 'nothing overlaps there either', tc2);
    await page.click('#landWho button[data-who="book"]');
    await page.waitForSelector('#landMain tr[data-id]', { timeout: 8000 }).catch(function () {});
    ok(await page.locator('#landLadder .landStage').count() === 9 && !(await page.evaluate(function () { return document.getElementById('landTask').hidden; })), 'back on the battery programme, the land book is as it was');
    B.tenSites = {}; B.tenAsked = [];

    /* the company's intake form beside its tracker: one list, a filter for where a site came from, the sheet's own words */
    var LONG = 'Ask the owner for the last twelve bills and the deed, then size the battery on the meter it is behind, then write to the utility about the service. '.repeat(3).trim();
    function formRow(n, street, zip, more) { return Object.assign({ id: 'intake-ONE-00' + n, siteId: 'ONE-00' + n, name: 'Form Site ' + n, street: street, cityStateZip: 'Elgin, IL ' + zip, address: street + ', Elgin, IL ' + zip, zip: zip, status: 'Under Review', meter: '' }, more); }
    B.intake = { one: { on: true, title: 'Stand-in intake', url: 'https://docs.google.com/spreadsheets/d/stand-in/edit', stale: false, trouble: '', notes: [], readAt: new Date().toISOString(), rows: [
      formRow(1, '1 Tracker Street', '60120', { name: 'The tracked one', meter: 'fom', meterWords: 'Front-of-the-Meter (FTM)', contact: 'Robin Standin', ownerPhone: '(555) 010-0001', substation: 'Stand-in Sub', kw: 940, mw: '0.94', kwh: 3750, mwh: '3.75' }),
      formRow(2, '30 Form Rd', '60121', { meter: 'btm', meterWords: 'Behind-the-Meter (BTM)', owner: 'Form Owner LLC', utility: 'Stand-In Electric', kw: 940, mw: '0.94', kwh: 3750, mwh: '3.75', next: LONG, assignee: 'Sam', notes: 'Kept as typed. ' + LONG, mapLink: 'https://maps.example.com/x' }),
      formRow(3, '31 Form Rd', '60121', { status: 'On hold', mwWords: 'TBD', capacityMw: '16-20 (published range)' })] } };
    async function formView() { return page.evaluate(function () { var t = function (q) { var n = document.querySelector(q); return n ? n.textContent : ''; };
      return { note: t('#landNote'), src: [].map.call(document.querySelectorAll('#landSrc button'), function (x) { return x.textContent; }).join(' | '), hidden: document.getElementById('landSrc').hidden, ladder: [].map.call(document.querySelectorAll('#landLadder .landStage'), function (x) { return x.dataset.stage + '=' + x.querySelector('.n').textContent; }).join(' '),
        cfg: [].map.call(document.querySelectorAll('#landTabs button[data-cfg]'), function (x) { return x.textContent; }).join(' | '), rows: [].map.call(document.querySelectorAll('#landMain tr[data-site]'), function (r) { return r.dataset.of + ':' + r.dataset.site; }), text: t('#landMain'), side: t('#landSide') }; }); }
    await page.click('#landWho button[data-who="one"]'); await page.click('#landRefresh');
    await page.waitForFunction(function () { return document.querySelectorAll('#landMain tr[data-site]').length === 4; }, null, { timeout: 9000 }).catch(function () {});
    var fv = await formView();
    ok(/Ten Co · 2 sites in its Site Finder CRM, read [^;]+; 3 on its intake form, read /.test(fv.note) && !fv.hidden && fv.src === 'All sources · 4 | Intake form · 3 | Site Finder · 2', 'the note counts both lists, and the filter says where each site came from; a site on both is one row', [fv.note, fv.src]);
    ok(B.intakeAsked.some(function (x) { return /tenant=one&fresh=1/.test(x); }), 'Refresh reads the sheet again');
    ok(/form:Under Review=2/.test(fv.ladder) && /form:On hold=1/.test(fv.ladder) && /dev=1/.test(fv.ladder) && fv.cfg === 'All · 4 | FOM · 1 | BTM · 1 | Compute · 0 | Not marked · 2', 'the form\u2019s own status words join the ladder, and its meter column is the mark until one is saved', [fv.ladder, fv.cfg]);
    ok(await page.getAttribute('#landNote a', 'href') === 'https://docs.google.com/spreadsheets/d/stand-in/edit', 'the sheet itself is one click away');
    var tc3 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]'); ok(!tc3.length, 'nothing overlaps with the form\u2019s sites listed', tc3);
    await page.click('#landSrc button[data-src="form"]'); fv = await formView();
    ok(fv.rows.join() === 'one:ten.example__a,one:intake-ONE-002,one:intake-ONE-003' && !/dev=/.test(fv.ladder) && /also on the intake form · ONE-001/.test(fv.text) && /as the form says/.test(fv.text) && /TBD/.test(fv.text) && fv.text.indexOf(LONG) < 0, 'Intake form alone: its three sites, a size typed as words left as words, a long next step cut in the table', [fv.rows, fv.ladder]);
    await page.click('#landLadder button[data-stage="form:On hold"]'); fv = await formView();
    ok(fv.rows.join() === 'one:intake-ONE-003', 'a status on the ladder narrows it to those sites', fv.rows);
    await page.click('#landSrc button[data-src="crm"]'); fv = await formView();
    ok(fv.rows.sort().join() === 'one:ten.example__a,one:ten.example__b' && !/form:/.test(fv.ladder), 'Site Finder alone: the tracker as it was', fv.rows);
    await page.click('#landSrc button[data-src="all"]');
    await page.click('#landMain tr[data-site="intake-ONE-002"]'); await page.waitForSelector('#tenForm');
    var fs2 = await page.evaluate(function () { var v = function (k) { var n = document.querySelector('#tenForm [data-term="' + k + '"]'); return n ? (n.type === 'checkbox' ? n.checked : n.value) : null; };
      return { addr: v('propertyAddress'), csz: v('propertyCityStateZip'), host: v('hostLegalName'), util: v('utility'), mw: v('mw'), mwh: v('mwh'), btm: v('btm'), fom: v('fom'), kind: document.getElementById('coleKind').value, form: document.getElementById('tenIntake').textContent, side: document.getElementById('landSide').textContent }; });
    ok(fs2.addr === '30 Form Rd' && fs2.csz === 'Elgin, IL 60121' && fs2.host === 'Form Owner LLC' && fs2.util === 'Stand-In Electric' && fs2.mw === '0.94' && fs2.mwh === '3.75' && fs2.btm === true && fs2.fom === false && fs2.kind === 'BTM', 'the agreement starts from what the form says, the mark ticked', fs2);
    ok(/On the intake form · ONE-002/.test(fs2.form) && fs2.form.indexOf('Kept as typed.') > 0 && /To change it, change the sheet\./.test(fs2.form) && /read off Ten Co’s intake form as a start/.test(fs2.side) && fs2.side.indexOf(LONG) > 0, 'the side shows the form\u2019s own words in full and says where to change them');
    var tc4 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]'); ok(!tc4.length, 'nothing overlaps with a form site open', tc4);
    await page.uncheck('#tenForm [data-term="btm"]'); await page.check('#tenForm [data-term="fom"]'); await page.click('#tenSave');
    await page.waitForFunction(function () { return /Saved\./.test((document.getElementById('tenSay') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
    fv = await formView();
    ok(B.tenAsked.length === 1 && B.tenAsked[0].siteId === 'intake-ONE-002' && B.tenAsked[0].terms.fom === true && /FOM · 2 \| BTM · 0/.test(fv.cfg), 'a mark saved here wins over the form\u2019s, and is kept for that site on the Mac', [B.tenAsked[0] && B.tenAsked[0].siteId, fv.cfg]);
    if (shotsAt) { await page.evaluate(function () { window.scrollTo(0, 0); }); await page.screenshot({ path: path.join(shotsAt, 'mission-land-intake-' + vp.name + '.png'), fullPage: true }); }

    /* every company at once, the second one with a form and no readable tracker */
    B.intake.two = { on: true, title: 'Second intake', url: 'javascript:alert(1)', stale: true, trouble: 'Google did not answer', notes: ['1 row has no site ID.'], readAt: '2026-12-01T12:00:00Z', rows: [formRow(1, '1 Tracker Street', '60120', { name: 'Not the same company' })] };
    await page.click('#landWho button[data-who="every"]'); await page.click('#landRefresh');
    await page.waitForFunction(function () { return document.querySelectorAll('#landMain tr[data-of="two"]').length === 1 && document.querySelectorAll('#landMain tr[data-of="one"]').length === 4; }, null, { timeout: 9000 }).catch(function () {});
    fv = await formView();
    ok(fv.rows.length === 5 && /All sources · 5 \| Intake form · 4 \| Site Finder · 2/.test(fv.src) && await page.locator('#landMain tr[data-of="two"] td[data-label="Company"]').textContent() === 'Second', 'every company in one list, each row naming its own; two companies\u2019 rows are never joined', [fv.rows, fv.src]);
    ok(/Second Tenant With A Long Name’s sites could not be read: .+? They are the starred sites of its own Site Finder, so only its intake form is shown\./.test(fv.note) && /intake form could not be read just now: Google did not answer\. What is shown is the read of /.test(fv.note) && /1 row has no site ID\./.test(fv.note), 'a tracker or a sheet that did not answer is said, with what is shown in its place', fv.note);
    ok(await page.locator('#landNote a').count() === 1, 'only a Google Sheets address is made a link');
    await page.click('#landMain tr[data-of="two"]'); await page.waitForSelector('#tenIntake');
    fv = await formView();
    ok(/CompanySecond Tenant With A Long Name/.test(fv.side) && /Developer \/ operator: Second Tenant LLC/.test(fv.side), 'a site opened from the joint list is worked on its own company\u2019s paper');
    var tc5 = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]'); ok(!tc5.length, 'nothing overlaps with every company listed', tc5);
    var tw2 = await page.evaluate(function () { return [document.documentElement.scrollWidth, window.innerWidth]; }); ok(tw2[0] <= tw2[1] + 1, 'and nothing scrolls sideways', tw2);
    if (shotsAt) { await page.evaluate(function () { window.scrollTo(0, 0); }); await page.screenshot({ path: path.join(shotsAt, 'mission-land-every-' + vp.name + '.png'), fullPage: true }); }
    /* a Mac whose brain is older than the reader: the tracker stands, and the gap is said */
    B.intake = 'old'; await page.click('#landWho button[data-who="one"]'); await page.click('#landRefresh');
    await page.waitForFunction(function () { return /does not read an intake form yet/.test(document.getElementById('landNote').textContent); }, null, { timeout: 9000 }).catch(function () {});
    fv = await formView();
    ok(/does not read an intake form yet/.test(fv.note) && fv.hidden && fv.rows.length === 2, 'an older brain: the tracker as it was, and what is missing said', [fv.note, fv.hidden]);
    B.intake = {}; B.tenSites = {}; B.tenAsked = [];
    await page.click('#landWho button[data-who="book"]'); await page.click('#landRefresh');
    await page.waitForSelector('#landMain tr[data-id]', { timeout: 8000 }).catch(function () {});
    ok(await page.evaluate(function () { return document.getElementById('landSrc').hidden; }), 'the source filter stands down on a land book');

    /* THE COMED SITE-SALES DESK'S OWN BOOK: the same screen, its own rows, its own files, its own desk */
    comedReset(); B.comed = ''; B.comedAsked = 0;
    var p1Rows = await page.locator('#landMain tr[data-id]').count();
    await page.click('#landWho button[data-who="comed"]');
    await page.waitForSelector('#landMain tr[data-id="C1"]', { timeout: 8000 }).catch(function () {});
    var cNote = (await page.textContent('#landNote')).replace(/\s+/g, ' '), cIds = await page.evaluate(function () { return [].map.call(document.querySelectorAll('#landMain tr[data-id]'), function (r) { return r.dataset.id; }).join(); });
    ok(B.comedAsked >= 1 && cIds === 'C1,C2' && /Stand-in ComEd site hosts\. 3 parcels in the book/.test(cNote) && !/P1|P2|Sample Ave/.test(await page.textContent('#landMain')),
      'ComEd site sales shows that desk\u2019s own book and none of the battery programme\u2019s parcels', [cIds, cNote.slice(0, 200)]);
    await page.click('#landMain tr[data-id="C1"]'); await page.waitForSelector('#landSide #landMine', { timeout: 8000 }).catch(function () {});
    ok(/Usable ground\s*0\.41 ac clear · 0\.41 ac clear of the lot line and the building/.test((await page.textContent('#landSide')).replace(/\s+/g, ' ')), 'a lot\u2019s usable ground is on its panel as measured, with its sentence', (await page.textContent('#landSide')).replace(/\s+/g, ' ').slice(0, 400));
    await page.click('#landMine');
    await page.waitForFunction(function () { return /Recorded|Not recorded/.test((document.getElementById('landSay') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
    var cPost = B.asked.filter(function (a) { return a.path === '/land/update'; }).slice(-1)[0], cAppr = fs.existsSync(COMED.approvals) ? fs.readFileSync(COMED.approvals, 'utf8').trim().split('\n').map(function (l) { return JSON.parse(l); }) : [];
    var bAppr = fs.existsSync(LAND.approvals) ? fs.readFileSync(LAND.approvals, 'utf8') : '';
    ok(cPost && cPost.body.book === 'comed' && cPost.body.id === 'C1' && cAppr.length === 1 && cAppr[0].id === 'C1' && cAppr[0].stage === 'letter-approved' && !/"id":"C1"/.test(bAppr)
      && /Letter approved/.test(await page.textContent('#landMain tr[data-id="C1"]')),
      'approving a first letter there writes to the ComEd book\u2019s own approvals, never the battery programme\u2019s, and the row moves', [cPost && cPost.body, cAppr]);
    await page.click('#landTask'); await page.waitForSelector('.officeDialog #landTaskText');
    var cDlg = (await page.textContent('.officeDialog')).replace(/\s+/g, ' ');
    await page.fill('#landTaskText', 'Work Cook County this week, one substation at a time'); await page.click('#landTaskGo');
    await page.waitForFunction(function () { return /Queued/.test(document.querySelector('.officeDialog').textContent); }, null, { timeout: 8000 }).catch(function () {});
    ok(/Hand Dana a task/.test(cDlg) && /it drafts and sends nothing/.test(cDlg) && brainTasks.some(function (t) { return t.job === 'hostsales' && /Cook County/.test(t.task); }) && /Queued\. Dana picks it up/.test(await page.textContent('.officeDialog')),
      'a task handed over from that book goes to the Site Sales desk\u2019s queue, under its own rules', cDlg.slice(0, 260));
    await page.click('.officeDialog .officeClose');
    var cClash = await page.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]'), cSpill = await page.evaluate(SPILLS, '.view[data-view="land"]');
    ok(!cClash.length && !cSpill.length, 'nothing overlaps or leaves its box on the ComEd book', [cClash, cSpill]);
    if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-land-comed-' + vp.name + '.png') });
    /* a Mac whose brain is from before the second book answers the question with the first: never shown as ComEd's */
    B.comed = 'old'; await page.click('#landRefresh');
    await page.waitForFunction(function () { return /older than this screen/.test(document.getElementById('landNote').textContent); }, null, { timeout: 8000 }).catch(function () {});
    ok(/does not keep the ComEd site-sales book yet: it is older than this screen/.test(await page.textContent('#landNote')) && !(await page.$('#landMain tr[data-id]')), 'an older brain\u2019s answer is never drawn as the ComEd book: the screen says the Mac is older, and shows no parcel', await page.textContent('#landNote'));
    B.comed = ''; await page.click('#landWho button[data-who="book"]');
    await page.waitForSelector('#landMain tr[data-id="P1"]', { timeout: 8000 }).catch(function () {});
    ok(await page.locator('#landMain tr[data-id]').count() === p1Rows && !(await page.$('#landMain tr[data-id="C1"]')), 'and the battery programme\u2019s book comes back whole, with none of the other book\u2019s rows');

    if (vp.name === 'desktop') {
      /* the Command Center: the Sales panel and its door, and Needs you */
      await page.click('.navItem[data-view="command"]');
      await page.waitForTimeout(300);
      var cc = await page.evaluate(function () { return { panel: document.getElementById('ccSales').textContent.replace(/\s+/g, ' '), needs: document.getElementById('needs').textContent.replace(/\s+/g, ' ') }; });
      ok(/SIGNUPS WAITING\s*1 · oldest 2d/.test(cc.panel) && /PROSPECTS OPEN/.test(cc.panel), 'the Command Center carries the Sales panel', cc.panel);
      ok(/Approve Pendingco Solar/.test(cc.needs) && /Answer Jane Doe/.test(cc.needs), 'Needs you carries the signup and the request', cc.needs);
      await page.click('#ccSales .row');
      ok(await page.evaluate(function () { return document.querySelector('.view.on').dataset.view; }) === 'sales', 'a Sales row opens the Sales view');
      /* log a reply; the double has it; the board re-reads, and the request is answered */
      await page.selectOption('#slKind', 'reply');
      await page.fill('#slWho', 'jane@acme.example');
      await page.fill('#slSum', 'Jane replied: Tuesday works');
      await page.click('#slGo');
      await page.waitForFunction(function () { return /Logged|Not logged/.test((document.getElementById('slNote') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
      var logged = await page.textContent('#slNote');
      var stored = Array.from(db.data.entries()).filter(function (e) { return /^sales_activity\//.test(e[0]) && e[1].kind === 'reply'; });
      ok(/Logged/.test(logged) && stored.length === 1 && stored[0][1].by === 'tom@clearsky-usa.com' && stored[0][1].prospectId === 'acme.example', 'a reply is logged by the person, on the prospect', [logged, stored.map(function (e) { return e[1]; })]);
      await page.waitForTimeout(300);
      ok(!/Answer Jane Doe/.test(await page.textContent('#salesToday')), 'a reply answers the request: it leaves Today');
      /* LinkedIn fields follow the kind */
      await page.selectOption('#slKind', 'linkedin-stats');
      var shown = await page.evaluate(function () { return ['slWhoL', 'slRefL', 'slImpL'].map(function (id) { return !document.getElementById(id).hidden; }); });
      ok(shown[0] === false && shown[1] && shown[2], 'the numbers fields show for a post and the who field hides', shown);
      /* settings: a gmail sender is refused by the server; a clearsky-usa.com one saves */
      await page.click('#salesSet summary');
      await page.fill('#scSender', 'tommy@gmail.com');
      await page.click('#scGo');
      await page.waitForFunction(function () { return /Saved|Not saved/.test((document.getElementById('scNote') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
      ok(/Not saved: the sender must be a clearsky-usa.com mailbox/.test(await page.textContent('#scNote')), 'a gmail.com sender is refused');
      await page.fill('#scSender', 'dev@clearsky-usa.com');
      await page.fill('#scAddr', '1 Example St, Clinton, IA 52732');
      await page.click('#scGo');
      await page.waitForFunction(function () { return /^Saved/.test((document.getElementById('scNote') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
      var cfg = db.data.get('sales_config/current') || {};
      ok(cfg.sender === 'dev@clearsky-usa.com' && cfg.postalAddress === '1 Example St, Clinton, IA 52732', 'the settings are saved to sales_config', cfg);
      await page.waitForTimeout(300);
      ok(/Sender: dev@clearsky-usa.com/.test(await page.textContent('#salesNote')), 'the board re-reads after saving');
      if (shotsAt) await page.screenshot({ path: path.join(shotsAt, 'mission-sales-desktop-after.png') });
    }
    await page.locator('.navItem[data-view=tasks]').first().evaluate(function(b){b.click();});
    await page.locator('#taskArchiveGo').click();
    await page.waitForSelector('#todos button:text-is("RESTORE")');
    ok((await page.locator('#todos').textContent()).indexOf('Archived project follow-up')>=0,'archive is accessible');
    await page.locator('#todos button:text-is("RESTORE")').click();
    await page.waitForFunction(function(){return document.getElementById('todos').textContent.indexOf('restored')>=0;});
    ok(restoredTask,'restore returns the task to the active list');
    await page.locator('.navItem[data-view=outbox]').first().evaluate(function(b){b.click();});
    ok((await page.locator('#drafts').textContent()).indexOf('review draft')>=0,'Outbox warns about email received after the draft');
    ok((await page.locator('#drafts a').first().getAttribute('href')).indexOf('#all/abc123')>=0,'Outbox links to the matching Gmail thread');
    await page.locator('#drafts summary').click();
    ok((await page.locator('#drafts').textContent()).indexOf('Recipient correspondence')>=0,'Outbox distinguishes recipient correspondence from exact matches');
    ok(await page.locator('#drafts a[href$="def456"]').isVisible(),'Actual recipient conversation is accessible');
    ok((await page.locator('#drafts a[href$="def456"]').textContent()).indexOf('Actual ongoing conversation')>=0,'Conversation has its actual Gmail subject');
    ok(await page.evaluate(function(){return document.documentElement.scrollWidth<=window.innerWidth;}),'Outbox fits viewport');
    if(shotsAt) await page.screenshot({path:path.join(shotsAt,'mission-outbox-'+vp.name+'.png')});
    ok((await page.locator('#drafts .triBar').textContent()).indexOf('READY 2')>=0,'A name without an email address is not ready to send');
    await page.locator('#drafts .ixChip').filter({hasText:/^NO RECIPIENT/}).click();
    ok((await page.locator('#drafts').textContent()).indexOf('Needs an address')>=0,'Name-only recipient appears under no recipient');
    ok(!errors.length, 'no uncaught page error', errors);
    console.log(JSON.stringify({ viewport: vp.name, tiles: v.tiles.length, today: (v.today.match(/TODAY|SOON/gi) || []).length, errors: errors.length }));
    await page.close();
  }

  /* ── THE ROAD MAP: the screens that follow it ────────────────────────────────────────────────────────────
     Thomas, 2026-12-29: one place to bring up a company's own workspace and links without a browser tab each;
     open work, tasks, the outbox and sales narrowed to the partners the business is working with now, with
     everything else kept; the book counting those partners' income lines and nothing from platform clients; a
     money book Ada keeps; the one goal counted from sites marked signed; and Cole handed a site's feasibility
     report, 10% drawing and owner deck from the Landman tab. The Mac's files are stood in
     (scripts/_lib/mission-road-double.js: every name and figure invented). At the installed app's window on a
     laptop and on a phone, and every screen measured twice over: no text on text, and none out of its box. */
  var DAYMS = 86400000;
  function roadTwin() {
    function t(id, title, days, asked) { return { id: id, title: title, size: 'S', type: 'do', urgency: 'med', proposedAt: Date.now() - days * DAYMS, askedBy: asked || null, rank: +id.slice(1) }; }
    return { counts: { backlog: 9, drafts: 7, meetings: 4, queued: 2, people: 12 }, spend: { perDay: 0, perMonth: 0, measuredToDate: 0 }, schedule: [], people: [], routines: [], features: [], runs: [], feed: [],
      todos: [t('t1', 'Send Ten Co the site list for the next four host agreements', 2), t('t2', 'Birch Industrial Partners: confirm the portal address and who signs in', 3), t('t3', 'Cedar Compute: ask whether the funding has closed', 4),
        t('t4', 'Elm Charging: resend the charger portfolio spreadsheet', 20), t('t5', 'Follow up with Elm Charging about the pilot invoice', 70), t('t6', 'Book the accountant for the year-end close', 5, 'tom@clearsky-usa.com'),
        t('t7', 'Renew the conference badge', 6), t('t8', 'Old idea: a newsletter for installers', 120, 'tom@clearsky-usa.com'), t('t9', 'Dogwood Partners: first call with Robin Standin', 1)],
      draftList: [{ id: 'd1', subject: 'The next four sites', to: 'pat@ten.example', emailContext: null }, { id: 'd2', subject: 'Birch Industrial Partners: portal access', to: 'ops@somewhere.example', emailContext: null },
        { id: 'd3', subject: 'Charger portfolio follow-up', to: 'grant@elmcharging.example', emailContext: null }, { id: 'd4', subject: 'Elm Charging: pilot invoice', to: 'grant@elmcharging.example', emailContext: null },
        { id: 'd5', subject: 'Re: Elm Charging site list', to: 'grant@elmcharging.example', emailContext: null }, { id: 'd6', subject: 'Quarterly newsletter', to: null, emailContext: null }, { id: 'd7', subject: 'Cedar Compute funding', to: null, emailContext: null }] };
  }
  var CLIENT_BOOK = { at: new Date().toISOString(), totals: { orgs: 3, due: 5000, paid: 1200, outstanding: 3800, overdue: 1, overdueAmount: 1299, notBilled: 1 },
    clients: [{ orgId: 'ten.example', name: 'Ten Co', tier: 'pro', outstanding: 0, lastPaidAt: new Date(Date.now() - 20 * DAYMS).toISOString() }, { orgId: 'elmcharging.example', name: 'Elm Charging', tier: 'standard', outstanding: 1299, overdue: true, daysOverdue: 40 },
      { orgId: 'other.example', name: 'Other Co', tier: '', outstanding: 0 }], finance: [] };
  for (var rv of runs('road') ? [{ name: 'laptop', width: 1440, height: 830 }, { name: 'phone', width: 390, height: 844 }] : []) {
    reset(); landReset();
    var rB = { exec: execFresh(), studies: [STUDY_ON_FILE], running: [], asked: [], tenSites: {}, tenAsked: [] };
    var R = ROAD.state({ tenant: { key: 'one', name: 'Ten Co', short: 'Ten', domain: 'ten.example' } });
    R.signed = (function (b) { return function () { var s = b.tenSites.one || {}; return Object.keys(s).filter(function (k) { return s[k].signed; }).length; }; })(rB);
    var rTwin = roadTwin(), rActed = [], rErrors = [], rTag = 'road map, ' + rv.name;
    var rPage = await browser.newPage({ viewport: { width: rv.width, height: rv.height } });
    await rPage.addInitScript(function () { try { localStorage.setItem('jarvisNavShut', '[]'); } catch (e) { /* no storage */ } });
    rPage.on('pageerror', function (e) { rErrors.push(String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); });
    await rPage.route('**/*', (function (R, rB, rTwin, rActed) { return function (route) {
      var u = route.request().url(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
      function json(code, obj) { return route.fulfill({ status: code, contentType: 'application/json', headers: cors, body: typeof obj === 'string' ? obj : JSON.stringify(obj) }); }
      /* a platform tool opened in a tab is stood in: what is judged here is the tab and its frame. The tool's own
         page has its own render check, and with no network here its map library never loads. */
      if (u.indexOf(base) === 0 && route.request().isNavigationRequest() && route.request().frame().parentFrame()) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>Stand-in tool</title><p>A platform tool, stood in.</p>' });
      if (u.indexOf(base) === 0) return route.continue();
      if (/127\.0\.0\.1:8795\/health/.test(u)) return json(200, '{"ok":true}');
      if (/127\.0\.0\.1:8795\/office\/queue/.test(u)) return json(200, '{"ok":true,"waiting":[],"recent":[]}');
      if (/127\.0\.0\.1:8795\//.test(u)) {
        var hit = ROAD.stub(route, u, R); if (hit) return hit;
        if (/127\.0\.0\.1:8795\/(office\/exec|land\/|devco\/)/.test(u)) return brainStub(route, u, rB);
        return route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors }) : json(404, '{"ok":false,"error":"not found"}');
      }
      if (/gstatic\.com\/firebasejs\/.*firebase-app\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_APP });
      if (/gstatic\.com\/firebasejs\/.*firebase-auth\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_AUTH });
      if (/gstatic\.com\/firebasejs\/.*firebase-firestore\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_FS });
      if (/cloudfunctions\.net\/twinChat/.test(u)) {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
        if (/\/business/.test(u)) return json(200, CLIENT_BOOK);
        if (/\/act(\?|$)/.test(u)) {
          var a = JSON.parse(route.request().postData() || '{}'); rActed.push(a);
          if (a.kind === 'backlog') rTwin.todos = rTwin.todos.filter(function (x) { return (a.ids || []).indexOf(x.id) < 0; }); else rTwin.draftList = rTwin.draftList.filter(function (x) { return (a.ids || []).indexOf(x.id) < 0; });
          return json(200, { ok: true, did: (a.ids || []).length });
        }
        return json(200, rTwin);
      }
      return route.abort();
    }; })(R, rB, rTwin, rActed));
    console.log('\n' + rTag);
    async function rView(v, ms) { await rPage.evaluate(function (x) { document.querySelector('#nav .navItem[data-view="' + x + '"]').click(); }, v); await rPage.waitForTimeout(ms || 700); }
    async function rClean(what) {
      var sp = await rPage.evaluate(SPILLS, '.view.on'), co = await rPage.evaluate(TEXT_COLLISIONS, '.view.on'), wide = await rPage.evaluate(function () { return document.documentElement.scrollWidth - window.innerWidth; });
      ok(!sp.length && !co.length && wide <= 1, rTag + ': ' + what + ': no text out of its box, none on other text, nothing sideways', { spills: sp, collisions: co, wide: wide });
    }
    function rText(sel) { return rPage.evaluate(function (q) { var n = document.querySelector(q); return n ? n.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel); }
    function rPosted(pathRe) { return R.asked.concat(rB.asked).filter(function (x) { return pathRe.test(x.path); }); }

    /* the Command Center: the goal is the first thing on the overview, counted by the Mac */
    await rPage.goto(base + '/mission.html?view=command', { waitUntil: 'load' });
    await rPage.waitForFunction(function () { return /SITE HOST AGREEMENTS SIGNED/i.test(document.getElementById('overview').innerText); }, null, { timeout: 15000 }).catch(function () {});
    var ov = await rText('#overview');
    ok(/^TEN · SITE HOST AGREEMENTS SIGNED 0 of 6 · 62 days left · 3 leads/i.test(ov), rTag + ': the overview opens on the goal: who, how many of how many, the days left and the leads as stated', ov.slice(0, 200));
    ok(/5 on the road map · 9 in all/.test(ov) && /3 on the road map · 7 in all/.test(ov), rTag + ': what is on his plate and waiting to go out is counted on the road map, with the whole beside it', ov.slice(0, 400));

    /* the detector is only worth having if it sees a spill: a line too long for a bordered box is caught, by name */
    await rPage.evaluate(function () { var h = document.querySelector('.view.on'), b = document.createElement('div'); b.className = 'spillProbe'; b.style.cssText = 'width:60px;height:14px;border:1px solid #fff;white-space:nowrap;font:14px system-ui'; b.textContent = 'a line far too long for its box'; h.appendChild(b); });
    var spProbe = await rPage.evaluate(SPILLS, '.view.on');
    await rPage.evaluate(function () { [].forEach.call(document.querySelectorAll('.spillProbe'), function (e) { e.remove(); }); });
    ok(spProbe.some(function (x) { return /a line far too long/.test(x) && /spillProbe/.test(x); }), rTag + ': the spill rule does catch text that runs out of its box', spProbe);

    /* the Index: a card is a link with room for its words (Comfort mode once squeezed a card to a button's 36 px) */
    await rView('index', 900);
    var ix = await rPage.evaluate(function () { var c = [].slice.call(document.querySelectorAll('.view.on .ixCard')); return { n: c.length, links: c.filter(function (x) { return x.tagName === 'A' && x.getAttribute('href'); }).length, minH: Math.round(Math.min.apply(null, c.map(function (x) { return x.getBoundingClientRect().height; }))),
      views: c.filter(function (x) { return /[?&]view=(workspace|money)$/.test(x.getAttribute('href') || ''); }).length }; });
    ok(ix.n >= 60 && ix.links === ix.n && ix.minH >= 44 && ix.views === 2, rTag + ': every Index card is a link tall enough for its words, the Workspace and Money among them', ix);
    await rClean('the Index');

    /* the Workspace: the companies on the road map and on Landman, each company's own links, and a tool as a tab inside the app */
    await rView('workspace', 1200);
    var ws = await rPage.evaluate(function () { return { cos: [].map.call(document.querySelectorAll('#wsCos button'), function (b) { return b.textContent.replace(/\s+/g, ' ').trim(); }), on: (document.querySelector('#wsCos button[aria-pressed="true"]') || {}).dataset.co,
      goal: document.getElementById('wsGoal').textContent, groups: [].map.call(document.querySelectorAll('#wsHome .wsGroup h4'), function (h) { return h.textContent; }), rows: document.querySelectorAll('#wsHome .wsPlace').length,
      modes: [].map.call(document.querySelectorAll('#wsHome .wsGroup[data-group] .wsPlace'), function (a) { return a.querySelector('.n').textContent + ' = ' + (a.querySelector('.w') || {}).textContent; }) }; });
    ok(ws.cos.join(' | ') === 'Ten Co | Birch Industrial Partners | Cedar Computeprojected | Dogwood Partnersprospect | Second Tenant With A Long Name' && ws.on === 'one', rTag + ': the switcher lists the road map\u2019s partners with their standing, then a Landman tenant that is not on it', ws.cos);
    ok(/^Ten: 0 of 6 site host agreements signed · 62 days to /.test(ws.goal), rTag + ': the goal is said on the company it belongs to', ws.goal);
    ok(ws.groups.indexOf('Ten · Its own workspace') >= 0 && ws.groups.indexOf('Ten · Google Drive') >= 0 && ws.groups.indexOf('Ten · Sheets and documents') >= 0 && ws.groups.indexOf('Google Drive accounts') >= 0 && ws.rows >= 12, rTag + ': its own links by kind, the Drive accounts, and the platform\u2019s tools', ws.groups);
    ok(ws.modes.some(function (m) { return /^Ten portal = own window$/.test(m); }) && ws.modes.some(function (m) { return /^Site intake master = /.test(m); }), rTag + ': each link says how it opens: a site that refuses a frame gets its own window', ws.modes);
    await rClean('the Workspace');
    var wsTool = await rPage.evaluate(function () { var a = [].filter.call(document.querySelectorAll('#wsHome .wsGroup:not([data-group]) .wsPlace'), function (x) { var w = x.querySelector('.w'); return w && w.textContent === 'opens here'; })[0]; if (!a) return null; var n = a.querySelector('.n').textContent; a.click(); return n; });
    await rPage.waitForTimeout(900);
    var wsTab = await rPage.evaluate(function () { var f = document.querySelector('#wsStage iframe'), q = f && f.getBoundingClientRect(), s = document.getElementById('wsStage').getBoundingClientRect();
      return { tabs: [].map.call(document.querySelectorAll('#wsTabs .wsTab'), function (t) { return t.textContent.replace(/\s+/g, ' ').trim(); }), src: f && f.getAttribute('src'), w: q ? Math.round(q.width) : 0, h: q ? Math.round(q.height) : 0, inside: !!q && q.left >= s.left - 1 && q.right <= s.right + 1 && q.bottom <= window.innerHeight + 1 }; });
    ok(wsTool && wsTab.tabs.length === 2 && wsTab.src && (wsTab.src.indexOf(base + '/') === 0 || !/^https?:/.test(wsTab.src)) && wsTab.w >= 300 && wsTab.h >= 200 && wsTab.inside, rTag + ': a platform tool opens as a tab inside the app, from this same site, in a frame that fits', [wsTool, wsTab]);
    await rPage.evaluate(function () { document.querySelector('#wsTabs .wsTab .x').click(); }); await rPage.waitForTimeout(300);
    ok(await rPage.locator('#wsTabs .wsTab').count() === 1 && await rPage.locator('#wsStage iframe').count() === 0, rTag + ': closing the tab takes its frame away');
    /* A link for a company the links file has not heard of (it is on the road map alone). The brain refuses a link
       for a company it does not hold, so the page adds the company under its own name first, then the link, and
       an address copied out of Drive loses the account number Drive puts on it. */
    await rPage.click('#wsCos button[data-co="cedar"]'); await rPage.waitForTimeout(400);
    await rPage.fill('#wsHome .wsAdd input[type="text"]', 'Cedar data room');
    await rPage.fill('#wsHome .wsAdd input[type="url"]', 'https://drive.google.com/drive/folders/1StandInFolderIdStandInFolderId02?usp=drivesdk&ouid=123456789012345678901');
    await rPage.click('#wsHome .wsAdd .landBtn.go');
    await rPage.waitForFunction(function () { return [].some.call(document.querySelectorAll('#wsHome .wsPlace .n'), function (n) { return n.textContent === 'Cedar data room'; }); }, null, { timeout: 8000 }).catch(function () {});
    var wsPosts = rPosted(/^\/workspaces$/);
    ok(wsPosts.length === 2 && wsPosts[0].body.op === 'company.set' && wsPosts[0].body.company.key === 'cedar' && wsPosts[0].body.company.name === 'Cedar Compute' && wsPosts[0].body.company.status === 'projected'
      && wsPosts[1].body.op === 'link.set' && wsPosts[1].body.company === 'cedar' && wsPosts[1].body.link.label === 'Cedar data room' && wsPosts[1].body.link.group === 'drive'
      && wsPosts[1].body.link.url === 'https://drive.google.com/drive/folders/1StandInFolderIdStandInFolderId02',
      rTag + ': a link for a company the links file does not hold yet: the company is added first under its own name, then the link, with no account number in the address', wsPosts.map(function (x) { return x.body; }));
    var wsNew = await rPage.evaluate(function () { return { said: (document.querySelector('#wsHome .wsAdd .landMsg') || {}).textContent || '', rows: [].map.call(document.querySelectorAll('#wsHome .wsGroup[data-group] .wsPlace'), function (a) { return a.querySelector('.n').textContent + ' = ' + (a.querySelector('.w') || {}).textContent; }) }; });
    ok(wsNew.rows.indexOf('Cedar data room = opens here') >= 0 && !/Not kept/.test(wsNew.said), rTag + ': and the link shows under that company, as a folder that opens inside the app', wsNew);
    await rClean('the Workspace, a link added');
    await rPage.click('#wsCos button[data-co="one"]'); await rPage.waitForTimeout(400);

    /* the money book */
    await rView('money', 1200);
    var mTabs = ['overview', 'pnl', 'budget', 'bills', 'savings', 'report'];
    for (var mi = 0; mi < mTabs.length; mi++) { await rPage.click('#moneyWrap .landTabs button[data-tab="' + mTabs[mi] + '"]'); await rPage.waitForTimeout(250); await rClean('Money \u203a ' + mTabs[mi]); }
    await rPage.click('#moneyWrap .landTabs button[data-tab="overview"]'); await rPage.waitForTimeout(250);
    var mo = await rPage.evaluate(function () { return { head: document.getElementById('moneyN').textContent, tiles: [].map.call(document.querySelectorAll('.moneyTile'), function (t) { return t.innerText.replace(/\s+/g, ' ').trim(); }),
      lines: [].map.call(document.querySelectorAll('tr[data-line]'), function (t) { return t.innerText.replace(/\s+/g, ' ').trim(); }), watch: [].map.call(document.querySelectorAll('.moneyWatch'), function (t) { return t.innerText.replace(/\s+/g, ' ').trim(); }), pill: document.getElementById('nMoney').textContent }; });
    ok(/^2027 · AS OF DEC 29, 2026$/.test(mo.head) && /\$84,000/.test(mo.tiles[0]) && /\$30,000/.test(mo.tiles[1]), rTag + ': the book opens on the first year with income, dated the day the Mac read it: what is committed, and what is only projected, apart', [mo.head, mo.tiles]);
    ok(mo.lines.length === 4 && /Cedar Compute.*projected/i.test(mo.lines[2]) && /Dogwood Partners.*prospect/i.test(mo.lines[3]) && mo.watch.length === 3 && mo.pill === '2', rTag + ': each income line with its standing, what Ada is watching, and the rail counting what needs him', [mo.lines, mo.watch, mo.pill]);
    await rPage.click('tr[data-line="i3"] button');
    ok(/^Yes: count it/.test(await rPage.textContent('tr[data-line="i3"] button')) && !rPosted(/^\/money\/update$/).length, rTag + ': tagging a projected line as funded asks once more before anything is written');
    await rPage.click('tr[data-line="i3"] button');
    await rPage.waitForFunction(function () { return /is now actual/.test((document.getElementById('moneySay') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
    var tagged = rPosted(/^\/money\/update$/);
    ok(tagged.length === 1 && tagged[0].body.op === 'income.tag' && tagged[0].body.id === 'i3' && tagged[0].body.status === 'actual' && /\$114,000/.test(await rText('.moneyTile')), rTag + ': the second press tags it, and the year counts it from then', [tagged, await rText('.moneyTile')]);
    /* EDIT, on every line he entered (Thomas, 2026-12-31: "i need to be able to edit the numbers on here"): the form
       opens under the line filled with what is on file, a refusal stays beside what was typed, a raise from a later
       month keeps the months before, and the figures put in are put back */
    var said = function (re) { return rPage.waitForFunction(function (q) { return new RegExp(q).test((document.getElementById('moneySay') || {}).textContent || ''); }, re, { timeout: 8000 }).catch(function () {}); };
    var last = function () { var a = rPosted(/^\/money\/update$/); return a.length ? a[a.length - 1].body : {}; };
    var mTab = async function (t) { await rPage.click('#moneyWrap .landTabs button[data-tab="' + t + '"]'); await rPage.waitForTimeout(250); };
    var opened = async function (row) { await rPage.click(row + ' button[data-act="edit"]'); await rPage.waitForSelector('tr.moneyEdit'); };
    await opened('tr[data-line="i2"]');
    ok(await rPage.inputValue('.moneyEdit [data-m="monthly"]') === '3000' && await rPage.inputValue('.moneyEdit [data-m="start"]') === '2027-01', rTag + ': Edit opens the income line filled with what is on file');
    await rClean('Money \u203a an income line being edited');
    if (shotsAt) await rPage.screenshot({ path: path.join(shotsAt, 'mission-money-edit-' + rv.name + '.png') });
    await rPage.fill('.moneyEdit [data-m="monthly"]', '4,500'); await rPage.fill('.moneyEdit [data-m="end"]', '2026-11'); await rPage.click('.moneyEdit .landBtn.go'); await rPage.waitForTimeout(400);
    ok(/Not saved: The end month comes before/.test(await rText('.moneyEdit .landMsg')) && await rPage.inputValue('.moneyEdit [data-m="monthly"]') === '4,500', rTag + ': an edit the book refuses says why beside it and keeps what was typed');
    await rPage.fill('.moneyEdit [data-m="end"]', ''); await rPage.click('.moneyEdit .landBtn.go'); await said('^Updated Birch');
    ok(last().op === 'income.set' && last().line.id === 'i2' && last().line.monthly === 4500 && !('status' in last().line) && /\$132,000/.test(await rText('.moneyTile')) && /\$4,500/.test(await rText('tr[data-line="i2"]')), rTag + ': a higher amount saves on the same line, its standing untouched, and the year counts it', [last(), await rText('.moneyTile')]);
    await opened('tr[data-line="i2"]'); await rPage.click('.moneyEdit .moneyAdd:nth-of-type(2) summary');
    await rPage.fill('.moneyEdit .moneyAdd:nth-of-type(2) [data-m="monthly"]', '6000'); await rPage.fill('.moneyEdit [data-m="from"]', '2027-07'); await rPage.click('.moneyEdit .moneyAdd:nth-of-type(2) .landBtn.go'); await said('changes from 2027-07');
    ok(last().op === 'income.change' && last().from === '2027-07' && /\$141,000/.test(await rText('.moneyTile')) && /to Jun 2027/.test(await rText('tr[data-line="i2"]')) && /\$6,000/.test(await rText('tr[data-line="i2-2"]')), rTag + ': a raise from July leaves January to June as they were', [last(), await rText('.moneyTile')]);
    var birch = await rPage.evaluate(function () { return document.getElementById('bookTotals').textContent.replace(/\s+/g, ' '); });
    ok(/\$11,000/.test(birch) && !/\$17,000|\$6,000/.test(birch), rTag + ': a raise still to come is not added on top of today\u2019s amount in the monthly sum', birch);
    await opened('tr[data-line="i2-2"]'); await rPage.click('.moneyEdit .landRow .landBtn'); await rPage.click('.moneyEdit .landRow .landBtn'); await said('^Removed');
    await opened('tr[data-line="i2"]'); await rPage.fill('.moneyEdit [data-m="monthly"]', '3000'); await rPage.fill('.moneyEdit [data-m="end"]', ''); await rPage.click('.moneyEdit .landBtn.go'); await said('^Updated Birch');
    ok(/\$114,000/.test(await rText('.moneyTile')), rTag + ': and it is put back', await rText('.moneyTile'));
    /* INCOME RECEIVED (Thomas, 2026-12-31: "add a place to record income received") */
    ok(/No funded line runs in Dec 2026\. The next starts in Jan 2027\./.test(await rText('#moneyGot')) && !(await rPage.$('#moneyGot tr[data-got]')), rTag + ': before any line has begun, Income received says when the first one does', await rText('#moneyGot'));
    await opened('tr[data-line="i2"]'); await rPage.fill('.moneyEdit [data-m="start"]', '2026-12'); await rPage.click('.moneyEdit .landBtn.go'); await rPage.waitForSelector('#moneyGot tr[data-got="i2"]', { timeout: 8000 }).catch(function () {});
    ok(await rPage.locator('#moneyGot tr[data-got]').count() === 1 && await rPage.getAttribute('#moneyGot input[type="month"]', 'max') === '2026-12', rTag + ': only a funded line running that month takes a receipt, and no month still to come');
    await rClean('Money \u203a income received');
    if (shotsAt) { await rPage.evaluate(function () { document.getElementById('moneyGot').scrollIntoView({ block: 'center' }); }); await rPage.screenshot({ path: path.join(shotsAt, 'mission-money-received-' + rv.name + '.png') }); }
    var sent = rPosted(/^\/money\/update$/).length;
    await rPage.click('#moneyGot .landBtn.go'); ok(/Nothing here has changed/.test(await rText('#moneyGot .landMsg')) && rPosted(/^\/money\/update$/).length === sent, rTag + ': with nothing typed, nothing is recorded');
    await rPage.fill('tr[data-got="i2"] input', '$2,750'); await rPage.click('#moneyGot .landBtn.go'); await said('^Recorded for 2026-12');
    ok(last().op === 'actual.set' && last().month === '2026-12' && JSON.stringify(last().income) === '{"i2":2750}' && !last().expenses && await rPage.inputValue('tr[data-got="i2"] input') === '2750', rTag + ': what came in is recorded for its month, on its own line', last());
    await rPage.fill('tr[data-got="i2"] input', ''); await rPage.click('#moneyGot .landBtn.go'); await rPage.waitForTimeout(400);
    ok(last().income.i2 === null && await rPage.inputValue('tr[data-got="i2"] input') === '', rTag + ': clearing it puts it back to not recorded', last());
    await opened('tr[data-line="i2"]'); await rPage.fill('.moneyEdit [data-m="start"]', '2027-01'); await rPage.click('.moneyEdit .landBtn.go'); await rPage.waitForSelector('#moneyGot tr[data-got="i2"]', { state: 'detached', timeout: 8000 }).catch(function () {});
    await mTab('budget'); await rPage.fill('tr[data-expense="e1"] input', '77'); await opened('tr[data-expense="e3"]'); await rClean('Money \u203a a spending line being edited');
    ok(await rPage.inputValue('tr[data-expense="e1"] input') === '77', rTag + ': opening an edit leaves a figure half typed on another line');
    await rPage.fill('.moneyEdit [data-m="monthly"]', '650'); await rPage.click('.moneyEdit .landBtn.go'); await said('^Updated Groceries');
    ok(last().op === 'expense.set' && last().expense.id === 'e3' && last().expense.monthly === 650 && /\$650/.test(await rText('tr[data-expense="e3"]')), rTag + ': a budget is changed on its own line', last());
    await mTab('bills'); await opened('tr[data-bill="b2"]'); await rClean('Money \u203a a bill being edited');
    ok(await rPage.isChecked('.moneyEdit input[type="checkbox"]') && await rPage.inputValue('.moneyEdit [data-m="dueDay"]') === '12', rTag + ': a bill opens with its day and its autopay as they are');
    await rPage.fill('.moneyEdit [data-m="amount"]', '475'); await rPage.click('.moneyEdit .landBtn.go'); await said('^Updated Card');
    ok(last().bill.id === 'b2' && last().bill.amount === 475 && last().bill.autopay === true && /\$475/.test(await rText('tr[data-bill="b2"]')), rTag + ': a bill\u2019s amount is changed and nothing else about it', last());
    await mTab('savings'); await opened('tr[data-account="a2"]'); await rClean('Money \u203a an account being edited');
    await rPage.fill('.moneyEdit [data-m="balance"]', '5250'); await rPage.click('.moneyEdit .landBtn.go'); await said('^Recorded');
    ok(last().op === 'account.point' && last().at === '2026-12-20' && /\$5,250/.test(await rText('tr[data-account="a2"]')), rTag + ': a balance is corrected on the day it was entered for', last());
    await opened('tr[data-account="a2"]'); await rPage.fill('.moneyEdit [data-m="balance"]', '5200'); await rPage.click('.moneyEdit .landBtn.go'); await said('^Recorded'); await rPage.waitForTimeout(300);
    await rPage.click('#moneyWrap .landTabs button[data-tab="bills"]'); await rPage.waitForTimeout(250);
    ok(/Nothing here pays a bill or moves money/.test(await rText('#moneyWrap')), rTag + ': the bills screen says it records a payment he made and makes none');
    /* Savings and credit, read from the book's own trends: the total of the balances entered, the book's sentence
       where there is nothing to compare yet, a change once a second month is entered, and an account kind the book takes */
    await rPage.click('#moneyWrap .landTabs button[data-tab="savings"]'); await rPage.waitForTimeout(250);
    var sv1 = await rPage.evaluate(function () { return [].map.call(document.querySelectorAll('.moneyTile'), function (t) { return t.innerText.replace(/\s+/g, ' ').trim(); }); });
    ok(/^SAVINGS \$5,200 Only one month of balances is entered/i.test(sv1[0]) && /^CREDIT SCORE 701 /i.test(sv1[2]) && /^CREDIT TARGET 740 39 to go$/i.test(sv1[3]), rTag + ': savings and credit read the book’s own trends: the total entered, its sentence where there is no change yet, the points to the target', sv1);
    var svForm = await rPage.evaluate(function () { var f = [].filter.call(document.querySelectorAll('#moneyWrap details, #moneyWrap .mForm'), function (d) { return /Record a balance/.test(d.textContent); })[0]; if (!f) return false; if (f.tagName === 'DETAILS') f.open = true; else { var b = f.querySelector('summary, button'); if (b) b.click(); } return true; });
    await rPage.waitForTimeout(200);
    var svKinds = await rPage.evaluate(function () { var s = [].filter.call(document.querySelectorAll('#moneyWrap select'), function (x) { return [].some.call(x.options, function (o) { return o.value === 'checking'; }); })[0]; return s ? [].map.call(s.options, function (o) { return o.value; }) : []; });
    ok(svForm && svKinds.join(',') === 'checking,savings,investment,credit,loan', rTag + ': an account is added as one of the kinds the book takes', svKinds);
    await rPage.click('#moneyWrap .landTabs button[data-tab="report"]'); await rPage.waitForTimeout(250);
    await rPage.click('#moneyRepGo');
    await rPage.waitForSelector('.moneyFrame', { timeout: 8000 }).catch(function () {});
    var rep = await rPage.evaluate(function () { var f = document.querySelector('.moneyFrame'); return f ? { sandbox: f.getAttribute('sandbox'), text: (f.contentDocument && f.contentDocument.getElementById('rep') || {}).textContent, h: Math.round(f.getBoundingClientRect().height) } : null; });
    ok(rep && rep.sandbox === 'allow-same-origin allow-modals' && /^(business|personal|combined) · /.test(rep.text || '') && rep.h >= 200, rTag + ': the P&L report is the Mac\u2019s own page, shown in a frame that can run no script', rep);

    /* Clients: the book counts the road map's income lines and nothing from platform clients */
    await rView('clients', 1200);
    var cb = await rPage.evaluate(function () { return { totals: document.getElementById('bookTotals').innerText.replace(/\s+/g, ' '), note: document.getElementById('bookNote').innerText.replace(/\s+/g, ' '), clients: document.getElementById('clients').innerText.replace(/\s+/g, ' ') }; });
    ok(/COUNTED FROM PLATFORM CLIENTS \$0/i.test(cb.totals) && /Ten Co/i.test(cb.totals) && /COMMITTED A MONTH/i.test(cb.totals) && !/\$1,299|\$3,800|\$5,000/.test(cb.totals + cb.clients), rTag + ': the book counts the income lines and no sum owed by a platform client', cb.totals);
    ok(/counts the road map\u2019s income lines and nothing from platform clients/.test(cb.note) && /billing record on the platform is as it was/.test(cb.note) && /not counted/.test(cb.clients) && !/overdue|late/i.test(cb.clients), rTag + ': and says each organisation\u2019s own record is untouched and not chased here', [cb.note, cb.clients]);
    await rClean('Clients');

    /* Tasks and the Outbox: the road map first, the rest folded behind one line, nothing deleted */
    await rView('tasks', 900);
    var tk = await rPage.evaluate(function () { var v = document.querySelector('.view.on'), f = v.querySelector('.rmFold'); return { fold: f ? f.innerText.replace(/\s+/g, ' ').trim() : '', rows: v.querySelectorAll('#todos .item, #todos .row, #todos li').length, text: document.getElementById('todos').innerText.replace(/\s+/g, ' '), pill: document.getElementById('nTasks').textContent }; });
    ok(/^4 tasks are off the road map and not shown\. Nothing is deleted\./.test(tk.fold) && /Show everything/.test(tk.fold) && /Dismiss them \(4\)/.test(tk.fold) && tk.pill === '5', rTag + ': Tasks shows the road map\u2019s five and says four are folded away', tk);
    ok(/Ten Co/.test(tk.text) && /Cedar Compute/.test(tk.text) && /Book the accountant/.test(tk.text) && !/Elm Charging|conference badge|newsletter for installers/.test(tk.text), rTag + ': a task that names a partner or that he asked for lately is on it; the off list and old ideas are not', tk.text.slice(0, 600));
    await rClean('Tasks');
    await rPage.click('.view.on .rmFold [data-act="focus"]'); await rPage.waitForTimeout(400);
    ok(/Elm Charging/.test(await rText('#todos')) && /Road map only/.test(await rText('.view.on .rmFold')) && await rPage.textContent('#nTasks') === '9', rTag + ': Show everything brings back all nine, and the count follows');
    await rClean('Tasks, everything shown');
    await rPage.click('.view.on .rmFold [data-act="focus"]'); await rPage.waitForTimeout(400);
    await rPage.click('.view.on .rmFold [data-act="sweep"]');
    ok(/^Yes, dismiss them 4$/.test(await rPage.textContent('.view.on .rmFold [data-act="sweep"]')) && !rActed.length && /no button that brings a dismissed task back/.test(await rText('.view.on .rmFold')), rTag + ': dismissing the folded tasks asks once more and says there is no way back from this screen');
    await rPage.click('.view.on .rmFold [data-act="sweep"]');
    await rPage.waitForFunction(function () { return !document.querySelector('.view.on .rmFold [data-act="sweep"]'); }, null, { timeout: 8000 }).catch(function () {});
    ok(rActed.length === 1 && rActed[0].kind === 'backlog' && rActed[0].verb === 'drop' && rActed[0].ids.slice().sort().join() === 't4,t5,t7,t8', rTag + ': the second press dismisses exactly the four that were folded, in one call', rActed);

    await rView('outbox', 900);
    var ob = await rPage.evaluate(function () { var v = document.querySelector('.view.on'), f = v.querySelector('.rmFold'); return { fold: f ? f.innerText.replace(/\s+/g, ' ').trim() : '', text: document.getElementById('drafts').innerText.replace(/\s+/g, ' '), pill: document.getElementById('nOut').textContent }; });
    ok(/^4 drafts are off the road map and not shown\. Nothing is deleted\./.test(ob.fold) && /Park them \(4\)/.test(ob.fold) && ob.pill === '3' && /READY 2 NO RECIPIENT 1 ALL 3/.test(ob.text) && /The next four sites/.test(ob.text) && /Birch Industrial Partners: portal access/.test(ob.text) && !/Elm Charging|Charger portfolio|newsletter/i.test(ob.text), rTag + ': the Outbox counts the three drafts to, or about, a partner (two ready, one with no recipient) and folds the other four', ob);
    await rPage.locator('#drafts .ixChip').filter({ hasText: /^ALL/ }).click(); await rPage.waitForTimeout(300);
    var obAll = await rText('#drafts');
    ok(/The next four sites/.test(obAll) && /Birch Industrial Partners: portal access/.test(obAll) && /Cedar Compute funding/.test(obAll) && !/Elm Charging|Charger portfolio|newsletter/i.test(obAll), rTag + ': under All, the three are listed and none of the folded four', obAll.slice(0, 300));
    await rPage.locator('#drafts .ixChip').filter({ hasText: /^READY/ }).click(); await rPage.waitForTimeout(300);
    await rClean('the Outbox');
    await rPage.click('.view.on .rmFold [data-act="sweep"]'); await rPage.click('.view.on .rmFold [data-act="sweep"]');
    await rPage.waitForFunction(function () { return !document.querySelector('.view.on .rmFold [data-act="sweep"]'); }, null, { timeout: 8000 }).catch(function () {});
    ok(rActed.length === 2 && rActed[1].kind === 'draft' && rActed[1].verb === 'park' && rActed[1].ids.slice().sort().join() === 'd3,d4,d5,d6', rTag + ': Park them parks exactly the four, and sends none', rActed.slice(1));

    /* Sales: the partners first; the platform's own board one button away */
    await rView('sales', 1500);
    await rPage.waitForSelector('#salesRoad tr[data-partner]', { timeout: 8000 }).catch(function () {});
    var sr = await rPage.evaluate(function () { function shown(q) { var n = document.querySelector(q); return !!n && n.getClientRects().length > 0; }
      return { rows: [].map.call(document.querySelectorAll('#salesRoad tr[data-partner]'), function (r) { return r.innerText.replace(/\s+/g, ' ').trim(); }), fold: (document.querySelector('#salesRoad .rmFold') || {}).innerText, tiles: shown('#salesTiles'), funnel: shown('#salesFunnel'), today: shown('#salesToday'), goal: (document.querySelector('#salesRoad [data-goal]') || {}).textContent }; });
    ok(sr.rows.length === 4 && /^Ten Co.*Active \$4,000 counted 1 1/.test(sr.rows[0]) && /^Cedar Compute.*Projected \$2,500 counted/.test(sr.rows[2]) && /^Dogwood Partners.*Prospect no amount yet/.test(sr.rows[3]), rTag + ': Sales opens on the partners: standing, the money book\u2019s figure, and the tasks and drafts that name each', sr.rows);
    ok(/off the road map and not shown/.test(sr.fold || '') && !sr.tiles && !sr.funnel && sr.today && /0 of 6/.test(sr.goal || ''), rTag + ': the platform\u2019s own board is folded away, Today stays, and the goal is said', sr);
    await rClean('Sales on the road map');
    await rPage.click('#salesRoad .rmFold [data-act="focus"]'); await rPage.waitForTimeout(500);
    ok(await rPage.evaluate(function () { return document.querySelector('#salesTiles').getClientRects().length > 0 && document.querySelectorAll('#salesTiles .lTile').length === 8; }), rTag + ': Show everything puts the eight tiles and the rest of the board back');
    await rClean('Sales, everything shown');
    await rPage.click('#salesRoad .rmFold [data-act="focus"]'); await rPage.waitForTimeout(400);
    await rPage.click('#salesRoad tr[data-partner="birch"] button'); await rPage.waitForTimeout(600);
    ok(await rPage.evaluate(function () { return document.querySelector('.view.on').dataset.view === 'workspace' && document.querySelector('#wsCos button[aria-pressed="true"]').dataset.co === 'birch'; }), rTag + ': a partner\u2019s row opens its workspace');

    /* Landman: Cole is handed a site's feasibility report, 10% drawing and owner deck from the parcel */
    /* every client on the road map is in Landman, whether or not the Mac holds its paper */
    await rView('land', 1200);
    await rPage.waitForSelector('#landMain tr[data-site="cedar.example__c"]', { timeout: 8000 }).catch(function () {});
    var lw = await rPage.evaluate(function () { return { row: [].map.call(document.querySelectorAll('#landWho button'), function (b) { return b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : ''); }), of: [].map.call(document.querySelectorAll('#landMain tr[data-site]'), function (r) { return r.dataset.of; }).sort().join(),
      note: document.getElementById('landNote').innerText.replace(/\s+/g, ' '), side: document.getElementById('landSide').innerText.replace(/\s+/g, ' ') }; });
    ok(lw.row.join(' | ') === 'All clients* | Ten Co | Birch Industrial Partners | Cedar Computeprojected | Dogwood Partnersprospect | Second Tenant With A Long Name | Battery programme | ComEd site sales', rTag + ': Landman opens on all clients: the road map\u2019s four in its order with their standing, a tenant not on it after them, then the land books', lw.row);
    ok(lw.of === 'cedar,one,one' && /Birch Industrial Partners has no workspace on the platform yet \(looked for birch\.example\)/.test(lw.note) && /Dogwood Partners has no email domain on the road map/.test(lw.note), rTag + ': a client the Mac has no paper for still lists its own workspace\u2019s sites, and one with nothing to read says why', lw);
    ok(/Cedar 1 \u00b7 projected/.test(lw.side) && /Dogwood no domain on file \u00b7 prospect/.test(lw.side) && /Paper not on file Birch, Cedar, Dogwood/i.test(lw.side), rTag + ': the side panel counts each client\u2019s sites and names whose paper is not on file', lw.side);
    await rClean('Landman on all clients');
    if (shotsAt) await rPage.screenshot({ path: path.join(shotsAt, 'mission-land-clients-' + rTag.replace(/\W+/g, '-') + '.png') });
    await rPage.click('#landWho button[data-who="cedar"]');
    await rPage.click('#landMain tr[data-site="cedar.example__c"]'); await rPage.waitForSelector('#coleWork');
    var lc1 = await rPage.evaluate(function () { return { note: document.getElementById('landNote').innerText.replace(/\s+/g, ' '), side: document.getElementById('landSide').innerText.replace(/\s+/g, ' '), deck: document.querySelector('#coleWork input[data-cole="deck"]').disabled, study: document.querySelector('#coleWork input[data-cole="study"]').disabled, writes: !!document.querySelector('#tenSave, #tenExport, #tenSignedGo, #colePaper') }; });
    ok(/Cedar Compute is not in agreement\.json on the Mac/.test(lc1.note) && /Cedar Compute is not in agreement\.json/.test(lc1.side) && lc1.deck && !lc1.study && !lc1.writes, rTag + ': its site opens, its study can be run, and nothing the Mac would refuse is offered', lc1);
    await rClean('Landman on a client with no paper on file');
    await rPage.click('#landWho button[data-who="book"]');
    await rPage.waitForSelector('#landMain tr[data-id="P1"]', { timeout: 8000 }).catch(function () {});
    await rPage.click('#landMain tr[data-id="P1"]');
    await rPage.waitForSelector('#coleWork', { timeout: 8000 }).catch(function () {});
    var cw = await rPage.evaluate(function () { var s = document.getElementById('coleWork'); return { ticks: [].map.call(s.querySelectorAll('input[data-cole]'), function (n) { return n.dataset.cole + ':' + n.checked; }), papers: [].map.call(document.querySelectorAll('#colePaper option'), function (o) { return o.value; }), kinds: [].map.call(document.querySelectorAll('#coleKind option'), function (o) { return o.textContent; }),
      text: s.innerText.replace(/\s+/g, ' '), old: !!document.querySelector('#landSide #landStudyGo') }; });
    ok(cw.ticks.join() === 'study:true,drawing:true,deck:true' && cw.papers.join() === ',one,two' && cw.kinds.join() === 'Not decided yet,Front of the meter,Behind the meter' && /Nothing is sent to the owner from here/.test(cw.text) && !cw.old, rTag + ': a parcel offers Cole\u2019s three pieces of work, whose paper the deck is on, and the program', cw);
    await rPage.click('#coleGo');
    ok(/Say whose paper the owner deck is written on/.test(await rPage.textContent('#coleSay')) && !rPosted(/^\/(devco\/study|land\/package)$/).length, rTag + ': an owner deck with no company named is not started, and neither is the rest');
    await rPage.selectOption('#colePaper', 'one'); await rPage.selectOption('#coleKind', 'FOM');
    await rPage.click('#coleGo');
    await rPage.waitForFunction(function () { return /Drawing and owner deck: started/.test(document.getElementById('coleSay').textContent); }, null, { timeout: 8000 }).catch(function () {});
    var st = rPosted(/^\/devco\/study$/), pk = rPosted(/^\/land\/package$/);
    ok(st.length === 1 && st[0].body.desk === 'land' && st[0].body.level === 1 && st[0].body.address === '1 Test Rd, IL' && st[0].body.lat === 41.5 && st[0].body.lng === -88.1 && st[0].body.brand === 'Ten Co', rTag + ': the feasibility report is asked for from Land, at the parcel\u2019s address and point, under the company\u2019s name', st);
    ok(pk.length === 1 && pk[0].body.tenant === 'one' && !pk[0].body.only && pk[0].body.site.id === 'P1' && pk[0].body.site.address === '1 Test Rd, IL' && pk[0].body.site.kind === 'FOM' && pk[0].body.site.acres === 6 && pk[0].body.site.owner === 'O LLC', rTag + ': the drawing and the deck are asked for in one package, with what the book knows of the site', pk);
    ok(/Feasibility report: started for 1 Test Rd/.test(await rPage.textContent('#coleSay')), rTag + ': and the panel says what was started');
    await rPage.waitForSelector('#coleWork [data-cole="package"]', { timeout: 20000 }).catch(function () {});
    /* the study is seen running twice before it is on file, and the page asks every four seconds while one runs */
    await rPage.waitForFunction(function () { var b = document.querySelector('#coleWork .coleFiles'); return !!b && /Feasibility report\s+Go to/.test(b.innerText.replace(/\s+/g, ' ')); }, null, { timeout: 30000 }).catch(function () {});
    var cf = await rText('#coleWork .coleFiles');
    ok(/Feasibility report Go to Feasibility 2, with conditions/.test(cf) && /asked for from Land/.test(cf) && /Drawing and owner deck Draft/.test(cf) && /on Ten Co\u2019s paper/.test(cf) && /10% drawing \(PDF\) · 10% drawing \(PowerPoint\) · 10% drawing \(DXF\) · Owner deck \(PowerPoint, draft\)/.test(cf) && /1 thing left blank or to confirm/.test(cf), rTag + ': once made, the report\u2019s verdict and the package\u2019s files are listed on the parcel, as drafts', cf);
    await rPage.click('#coleWork [data-cole="package"] .landBtn');
    await rPage.waitForFunction(function () { return /Shown in Finder/.test(document.querySelector('#coleWork [data-cole="package"] .landMsg').textContent); }, null, { timeout: 8000 }).catch(function () {});
    ok(rPosted(/^\/land\/reveal$/).length === 1 && /^2026-12-29-pkg-/.test(rPosted(/^\/land\/reveal$/)[0].body.id), rTag + ': Show the folder asks the Mac to show that package, by its id');
    await rClean('Landman with Cole\u2019s work open on a parcel');
    await rPage.click('#landClose');

    /* a tenant's own site: the deck on that tenant's paper with no question asked, and the mark the goal counts */
    await rPage.click('#landWho button[data-who="one"]');
    await rPage.waitForSelector('#landMain tr[data-site]', { timeout: 8000 }).catch(function () {});
    ok(/^Ten: 0 of 6 site host agreements signed/.test(await rText('#landNote [data-goal]')), rTag + ': the goal is said on the tracker of the partner it belongs to');
    await rPage.click('#landMain tr[data-site="ten.example__a"]'); await rPage.waitForSelector('#tenSigned');
    ok(await rPage.locator('#colePaper').count() === 0 && await rPage.isChecked('#coleWork input[data-cole="deck"]'), rTag + ': on a tenant\u2019s site the paper is that tenant\u2019s: no company is asked for');
    await rPage.uncheck('#coleWork input[data-cole="study"]'); await rPage.uncheck('#coleWork input[data-cole="drawing"]');
    /* the brain lists a job under the site's NAME when it was given no address to list it by: the panel finds its own by the site's id */
    R.pkgRowByName = true;
    await rPage.click('#coleGo');
    await rPage.waitForFunction(function () { return /Owner deck: started/.test(document.getElementById('coleSay').textContent); }, null, { timeout: 8000 }).catch(function () {});
    var beingMade = await rPage.waitForFunction(function () { var b = document.querySelector('#coleWork .coleFiles'); return !!b && /Drawing and deck: being made/.test(b.textContent); }, null, { timeout: 8000 }).then(function () { return true; }, function () { return false; });
    ok(beingMade, rTag + ': while the Mac makes it the panel says so, found by the site\u2019s id when the Mac\u2019s row carries no address');
    await rPage.waitForSelector('#coleWork [data-cole="package"]', { timeout: 20000 }).catch(function () {});
    R.pkgRowByName = false;
    pk = rPosted(/^\/land\/package$/);
    ok(pk.length === 2 && pk[1].body.only === 'deck' && pk[1].body.tenant === 'one' && pk[1].body.site.id === 'ten.example__a' && pk[1].body.site.batteryKw === 5000 && rPosted(/^\/devco\/study$/).length === 1, rTag + ': the deck alone is asked for, on that tenant\u2019s paper, with the site\u2019s battery; no second study', pk.slice(1));
    await rPage.click('#tenSignedGo');
    ok(/^Yes: the host has signed$/.test(await rPage.textContent('#tenSignedGo')) && !rB.tenAsked.length, rTag + ': marking a site signed asks once more before anything is written');
    await rPage.click('#tenSignedGo');
    await rPage.waitForSelector('#tenSignedUndo', { timeout: 8000 }).catch(function () {});
    var sg = rB.tenAsked[0] || {};
    ok(rB.tenAsked.length === 1 && sg.tenant === 'one' && sg.siteId === 'ten.example__a' && /^\d{4}-\d\d-\d\d$/.test((sg.signed || {}).on || '') && !('terms' in sg), rTag + ': the mark is one fact sent alone: the site, the day, and no terms with it', sg);
    await rPage.waitForFunction(function () { var g = document.querySelector('#landNote [data-goal]'); return g && /1 of 6/.test(g.textContent); }, null, { timeout: 8000 }).catch(function () {});
    ok(/^Ten: 1 of 6 site host agreements signed/.test(await rText('#landNote [data-goal]')) && /Signed ·/.test(await rText('#tenSigned')) && /signed /.test(await rText('#landMain tr[data-site="ten.example__a"]')), rTag + ': the Mac counts it: the goal reads 1 of 6, and the site says the day');
    await rClean('Landman with a tenant\u2019s site and Cole\u2019s work open');
    await rPage.click('#tenSignedUndo'); await rPage.click('#tenSignedUndo');
    await rPage.waitForSelector('#tenSignedGo', { timeout: 8000 }).catch(function () {});
    await rPage.waitForFunction(function () { var g = document.querySelector('#landNote [data-goal]'); return g && /0 of 6/.test(g.textContent); }, null, { timeout: 8000 }).catch(function () {});
    ok(rB.tenAsked.length === 2 && rB.tenAsked[1].signed === null && /^Ten: 0 of 6/.test(await rText('#landNote [data-goal]')), rTag + ': taking the mark off is the same two presses, and the count goes back');
    /* a Mac that cannot make the drawing yet: neither it nor the deck is offered, and its own words say why */
    R.pkgWhy = 'This Mac\u2019s checkout does not have the site package yet';
    await rPage.click('#landRefresh'); await rPage.waitForTimeout(400); await rPage.click('#landMain tr[data-site="ten.example__b"]');
    await rPage.waitForFunction(function () { var n = document.querySelector('#coleWork input[data-cole="deck"]'); return n && n.disabled; }, null, { timeout: 8000 }).catch(function () {});
    var gated = await rPage.evaluate(function () { var q = function (k) { var n = document.querySelector('#coleWork input[data-cole="' + k + '"]'); return [n.checked, n.disabled]; }; return { study: q('study'), drawing: q('drawing'), deck: q('deck'), said: document.getElementById('coleWork').textContent }; });
    ok(gated.study.join() === 'true,false' && gated.drawing.join() === 'false,true' && gated.deck.join() === 'false,true' && /cannot be made here yet: This Mac\u2019s checkout does not have the site package yet\./.test(gated.said), rTag + ': a Mac without the drawing offers the feasibility report alone and says why', gated);
    R.pkgWhy = '';
    await rPage.click('#landWho button[data-who="book"]');

    /* every screen on the rail, with the road map's data in it */
    var rViews = await rPage.evaluate(function () { return [].map.call(document.querySelectorAll('#nav .navItem[data-view]'), function (b) { return b.dataset.view; }); }), rBad = {};
    for (var ri = 0; ri < rViews.length; ri++) {
      await rView(rViews[ri], rViews[ri] === 'office' || rViews[ri] === 'trading' ? 1500 : 600);
      var rs = await rPage.evaluate(SPILLS, '.view.on'), rc2 = await rPage.evaluate(TEXT_COLLISIONS, '.view.on'), rw = await rPage.evaluate(function () { return document.documentElement.scrollWidth - window.innerWidth; });
      if (rs.length || rc2.length || rw > 1) rBad[rViews[ri]] = { spills: rs, collisions: rc2, wide: rw };
    }
    ok(rViews.length === 25 && !Object.keys(rBad).length, rTag + ': all 25 screens: no text out of its box, none on other text, nothing sideways', rBad);
    if (shotsAt) { await rView('workspace', 900); await rPage.screenshot({ path: path.join(shotsAt, 'mission-workspace-' + rv.name + '.png') }); await rView('money', 900); await rPage.screenshot({ path: path.join(shotsAt, 'mission-money-' + rv.name + '.png') }); }
    /* The road map is changed from the Workspace, one change a call, and the Mac's own sentence comes back (a
       refusal too). Last in the pass, because every screen above was measured on the road map as it stood. */
    await rView('workspace', 1200);
    await rPage.click('#wsCos button[data-co="cedar"]'); await rPage.waitForTimeout(400);
    async function roadSaid() { await rPage.waitForTimeout(900); return rText('#wsRoad > .landMsg'); }
    async function roadForm(key, fill) {
      await rPage.evaluate(function (k) { document.querySelector('#wsRoad details[data-road="' + k + '"]').open = true; }, key);
      for (var fk in fill) { var fs1 = '#wsRoad details[data-road="' + key + '"] [data-m="' + fk + '"]'; if (await rPage.evaluate(function (q) { return document.querySelector(q).tagName; }, fs1) === 'SELECT') await rPage.selectOption(fs1, fill[fk]); else await rPage.fill(fs1, fill[fk]); }
      await rPage.click('#wsRoad details[data-road="' + key + '"] .landBtn.go');
      return roadSaid();
    }
    var rd0 = rPosted(/^\/roadmap$/).length;
    ok(/Cedar Compute is on the road map as/.test(await rText('#wsRoad [data-road="standing"]')) && await rPage.inputValue('#wsRoad [data-road="standing"] select') === 'projected' && /not counted as income until you tag its line funded on the Money screen/.test(await rText('#wsRoad')),
      rTag + ': the road map section says the company’s standing, and that a projected one’s money is counted only by the tag in the money book');
    await rPage.selectOption('#wsRoad [data-road="standing"] select', 'active'); await rPage.click('#wsRoad [data-road="standing"] .landBtn');
    ok(/^Yes: change the road map$/.test(await rPage.textContent('#wsRoad [data-road="standing"] .landBtn')) && rPosted(/^\/roadmap$/).length === rd0, rTag + ': changing a standing asks once more before anything is written');
    await rPage.click('#wsRoad [data-road="standing"] .landBtn');
    var rdSay = await roadSaid(), rdPost = rPosted(/^\/roadmap$/).slice(rd0);
    ok(rdPost.length === 1 && rdPost[0].body.op === 'partner.set' && rdPost[0].body.partner.key === 'cedar' && rdPost[0].body.partner.status === 'active' && Object.keys(rdPost[0].body.partner).length === 2 && /Cedar Compute is on the road map as active/.test(rdSay)
      && (await rPage.evaluate(function () { return document.querySelector('#wsCos button[data-co="cedar"]').textContent.replace(/\s+/g, ' ').trim(); })) === 'Cedar Compute',
      rTag + ': the second press sends that one change, the Mac’s sentence is shown, and the switcher follows the road map', [rdPost.map(function (x) { return x.body; }), rdSay]);
    var rdWho = await roadForm('who', { people: 'Casey Standin, Drew Standin', domains: '@Cedar.Example' }), rdWhoPost = rPosted(/^\/roadmap$/).slice(-1)[0].body;
    ok(/Cedar Compute is on the road map as active/.test(rdWho) && rdWhoPost.op === 'partner.set' && rdWhoPost.partner.key === 'cedar' && rdWhoPost.partner.people.join('|') === 'Casey Standin|Drew Standin' && rdWhoPost.partner.domains.join() === 'cedar.example' && !('status' in rdWhoPost.partner) && !('name' in rdWhoPost.partner)
      && (await rPage.inputValue('#wsRoad details[data-road="who"] [data-m="people"]')) === 'Casey Standin, Drew Standin' && (await rPage.inputValue('#wsRoad details[data-road="who"] [data-m="domains"]')) === 'cedar.example',
      rTag + ': a company\u2019s people and its email domain are edited on their own, its standing and name left as they are, and read back from the Mac', [rdWho, rdWhoPost]);
    var rdBad = await roadForm('add', { name: 'Fir Capital', short: 'Fir', status: 'prospect', people: 'Robin Standin, Ryan Standin', domains: 'not a domain' });
    ok(/^Not changed: "not a domain" is not a domain/.test(rdBad) && !(await rPage.locator('#wsCos button[data-co="fir-capital"]').count()), rTag + ': a company the Mac refuses is not added, and its own words say why', rdBad);
    var rdAdd = await roadForm('add', { name: 'Fir Capital', short: 'Fir', status: 'prospect', people: 'Robin Standin, Ryan Standin', domains: 'fir.example' });
    var rdAddPost = rPosted(/^\/roadmap$/).slice(-1)[0].body;
    ok(/Fir Capital is on the road map as a prospect/.test(rdAdd) && rdAddPost.partner.people.join('|') === 'Robin Standin|Ryan Standin' && rdAddPost.partner.domains.join() === 'fir.example' && !('key' in rdAddPost.partner)
      && /Fir Capital\s*prospect/.test(await rText('#wsCos')), rTag + ': a new company goes on as a prospect with its people and its domain, the key left to the Mac, and is in the switcher at once', [rdAdd, rdAddPost]);
    var rdGoal = await roadForm('goal', { target: '8' });
    ok(/^The goal is /.test(rdGoal) && /^Ten: 0 of 8 site host agreements signed/.test(await rText('#wsGoal')) && rPosted(/^\/roadmap$/).slice(-1)[0].body.goal.target === 8, rTag + ': the goal’s target is changed here and every place that says the goal follows', [rdGoal, await rText('#wsGoal')]);
    var rdOff = await roadForm('offAdd', { name: 'Gum Charging', aliases: 'GUMC, Gum', why: 'set aside' });
    var rdOffPost = rPosted(/^\/roadmap$/).slice(-1)[0].body;
    ok(/Off the road map: Elm Charging, Gum Charging\./.test(rdOff) && rdOffPost.op === 'off.set' && rdOffPost.off.length === 2 && rdOffPost.off[0].name === 'Elm Charging' && rdOffPost.off[0].aliases.join() === 'ELMC' && rdOffPost.off[1].aliases.join('|') === 'GUMC|Gum',
      rTag + ': a name is taken off the road map with the whole list sent, nothing already on it lost', rdOffPost);
    await rClean('the Workspace, the road map changed');
    ok(!rErrors.length, rTag + ': no uncaught page error', rErrors);
    await rPage.close();
  }

  /* a Mac whose brain is older than the page: every new screen says so in words and guesses nothing */
  if (runs('older')) {
    reset(); landReset();
    var oB = { exec: execFresh(), studies: [STUDY_ON_FILE], running: [], asked: [], tenSites: {}, tenAsked: [] }, oR = ROAD.state(), oErrors = [], oTwin = roadTwin();
    oR.old = true;
    var oPage = await browser.newPage({ viewport: { width: 1440, height: 830 } });
    oPage.on('pageerror', function (e) { oErrors.push(e.message); });
    await oPage.route('**/*', function (route) {
      var u = route.request().url(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
      if (u.indexOf(base) === 0) return route.continue();
      if (/127\.0\.0\.1:8795\/health/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true}' });
      if (/127\.0\.0\.1:8795\/office\/queue/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true,"waiting":[],"recent":[]}' });
      if (/127\.0\.0\.1:8795\//.test(u)) { var hit = ROAD.stub(route, u, oR); if (hit) return hit; if (/127\.0\.0\.1:8795\/(office\/exec|land\/|devco\/)/.test(u)) return brainStub(route, u, oB); return route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: '{"ok":false,"error":"not found"}' }); }
      if (/gstatic\.com\/firebasejs\/.*firebase-app\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_APP });
      if (/gstatic\.com\/firebasejs\/.*firebase-auth\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_AUTH });
      if (/gstatic\.com\/firebasejs\/.*firebase-firestore\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_FS });
      if (/cloudfunctions\.net\/twinChat/.test(u)) return route.fulfill({ status: route.request().method() === 'OPTIONS' ? 204 : 200, contentType: 'application/json', headers: cors, body: JSON.stringify(/\/business/.test(u) ? CLIENT_BOOK : oTwin) });
      return route.abort();
    });
    console.log('\nan older brain');
    await oPage.addInitScript(function () { try { localStorage.setItem('jarvisNavShut', '[]'); } catch (e) { /* no storage */ } });
    await oPage.goto(base + '/mission.html?view=money', { waitUntil: 'load' });
    await oPage.waitForFunction(function () { return /older than this screen/.test(document.getElementById('moneyWrap').textContent); }, null, { timeout: 15000 }).catch(function () {});
    ok(/does not keep the money book yet: it is older than this screen/.test(await oPage.textContent('#moneyWrap')) && !(await oPage.$('.moneyTile')), 'an older brain: Money says so and shows no figure');
    await oPage.evaluate(function () { document.querySelector('#nav .navItem[data-view="tasks"]').click(); }); await oPage.waitForTimeout(700);
    ok(!(await oPage.$('.view.on .rmFold')) && await oPage.textContent('#nTasks') === '9' && /Elm Charging/.test(await oPage.textContent('#todos')), 'an older brain: with no road map, Tasks lists everything as it always did');
    await oPage.evaluate(function () { document.querySelector('#nav .navItem[data-view="clients"]').click(); }); await oPage.waitForTimeout(900);
    ok(!/COUNTED FROM PLATFORM CLIENTS/i.test(await oPage.evaluate(function () { return document.getElementById('bookTotals').innerText; })), 'an older brain: the Clients book is as it was');
    await oPage.evaluate(function () { document.querySelector('#nav .navItem[data-view="workspace"]').click(); }); await oPage.waitForTimeout(1000);
    var ow = await oPage.evaluate(function () { return { cos: [].map.call(document.querySelectorAll('#wsCos button'), function (b) { return b.textContent.trim(); }), tools: document.querySelectorAll('#wsHome .wsPlace').length, goal: document.getElementById('wsGoal').hidden, text: document.getElementById('wsHome').innerText }; });
    ok(ow.cos.join(' | ') === 'Ten Co | Second Tenant With A Long Name' && ow.tools >= 8 && ow.goal && /kept in this browser only/.test(ow.text), 'an older brain: the Workspace offers the Landman tenants and the platform\u2019s tools, no goal, and keeps a new link in this browser', ow);
    await oPage.evaluate(function () { document.querySelector('#nav .navItem[data-view="land"]').click(); }); await oPage.waitForSelector('#landMain tr[data-site]', { timeout: 8000 }).catch(function () {});
    ok((await oPage.evaluate(function () { return [].map.call(document.querySelectorAll('#landWho button'), function (b) { return b.dataset.who; }).join(); })) === 'every,one,two,book,comed', 'an older brain: with no road map, Landman\u2019s clients are the tenants on file');
    await oPage.click('#landWho button[data-who="book"]'); await oPage.waitForSelector('#landMain tr[data-id="P1"]', { timeout: 8000 }).catch(function () {});
    await oPage.click('#landMain tr[data-id="P1"]'); await oPage.waitForSelector('#coleWork', { timeout: 8000 }).catch(function () {});
    ok(/does not make the drawing and the deck yet: it is older than this screen/.test(await oPage.textContent('#coleWork')), 'an older brain: Cole\u2019s control says the drawing and the deck are not made yet');
    ok(!oErrors.length, 'an older brain: no uncaught page error', oErrors);
    await oPage.close();
  }

  /* ── the Command Center at the installed app's window on a laptop ──────────────────────────────────────
     The passes above run at 1440 x 1000, where less runs over. The left column is five panels, about 1,300 px
     of them; at 830 px of window it has 620. The Mac's board is off here and its trading bot answers, which are
     the two longest readings Connections draws. */
  var CITY = JSON.stringify({ bots: [], account: { equity: 317.82, dayRealized: 0, dayUnrealized: 0, start: 350, allTime: -32.18 }, risk: { openPositions: 0 }, source: 'alpaca-paper' });
  var busyTwin = JSON.parse(TWIN);
  busyTwin.counts = { backlog: 3, drafts: 56, meetings: 91, queued: 25, people: 239 };
  busyTwin.features = [{ id: 'chat', label: 'Chat', enabled: true }, { id: 'voice', label: 'Voice', enabled: false }, { id: 'sms', label: 'Text', enabled: true, blocked: 'A2P in review' }, { id: 'build', label: 'Build', enabled: true }, { id: 'routines', label: 'Routines', enabled: true }];
  busyTwin.twilio = { from: '+13125550100' };
  for (var cc of runs('command') ? [{ w: 1440, h: 830, mode: 'quantum' }, { w: 1440, h: 830, mode: 'ironman' }, { w: 1440, h: 830, mode: 'silver' }, { w: 1366, h: 700, mode: 'quantum' }, { w: 1220, h: 735, mode: 'quantum' }, { w: 1101, h: 735, mode: 'silver' }, { w: 1440, h: 830, mode: 'doom' }].filter(function (c) { return !ONE_MODE || c.mode === ONE_MODE; }) : []) {
    var tag = cc.w + ' x ' + cc.h + ' ' + cc.mode;
    reset(); landReset();
    var cPage = await browser.newPage({ viewport: { width: cc.w, height: cc.h } }), cErrors = [], cB = { exec: execFresh(), studies: [STUDY_ON_FILE], running: [], asked: [], tenSites: {}, tenAsked: [] };
    cPage.on('pageerror', function (e) { cErrors.push(e.message); });
    await cPage.addInitScript(function (m) { try { localStorage.setItem('jarvisMode', m); } catch (e) { /* no storage: the default mode */ } }, cc.mode);
    await cPage.route('**/*', function (route) {
      var u = route.request().url(), cors = { 'Access-Control-Allow-Origin': '*' };
      if (u.indexOf(base) === 0) return route.continue();
      if (/127\.0\.0\.1:8765\/api\/state/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: CITY });
      if (/127\.0\.0\.1:8795\/office\/queue/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true,"waiting":[],"recent":[]}' });
      if (/127\.0\.0\.1:8795\/(office\/exec|land\/|devco\/)/.test(u)) return brainStub(route, u, cB);
      if (/127\.0\.0\.1:8795\/health/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true}' });
      if (/gstatic\.com\/firebasejs\/.*firebase-app\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_APP });
      if (/gstatic\.com\/firebasejs\/.*firebase-auth\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_AUTH });
      if (/gstatic\.com\/firebasejs\/.*firebase-firestore\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_FS });
      if (/cloudfunctions\.net\/twinChat/.test(u)) return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(busyTwin) });
      return route.abort();   /* the board (8794) with the rest: it is off */
    });
    console.log('\ncommand center, ' + tag);
    await cPage.goto(base + '/mission.html?view=command', { waitUntil: 'load' });
    await cPage.waitForFunction(function () { var c = document.getElementById('conns'); return c && c.querySelectorAll('.conn').length >= 8 && /Alpaca paper/.test(c.textContent) && /PROSPECTS OPEN/.test(document.getElementById('ccSales').textContent); }, null, { timeout: 15000 }).catch(function () {});
    /* a figure mode loads its model; without a GPU it may not, and then there is no credit line to judge */
    if (cc.mode === 'doom') await cPage.waitForFunction(function () { return document.getElementById('coreLayer').classList.contains('characterReady'); }, null, { timeout: 12000 }).catch(function () {});
    await cPage.waitForTimeout(500);   /* the name is seated on the next frame; the layer fades in */
    var f = await cPage.evaluate(COMMAND_FIT);
    ok((cc.mode === 'ironman' ? '' : cc.mode) === await cPage.evaluate(function () { return document.documentElement.dataset.mode || ''; }), tag + ': the page is in the mode asked for');
    ok(f.pageTaller <= 0 && f.pageWider <= 0, tag + ': the page is no taller and no wider than its window', [f.pageTaller, f.pageWider]);
    ok(f.cols.length === 3 && f.cols.every(function (c) { return c.bottom <= f.barTop && (c.holds <= c.shows + 1 || c.scrolls); }), tag + ': every column ends above the Ask bar, and one that holds more than it shows scrolls inside itself', { bar: f.barTop, cols: f.cols });
    ok(!f.under.length, tag + ': no panel is drawn under or below the Ask bar', f.under);
    /* the rail stands BESIDE the screen at every width down to 1101: between there and 1280 its buttons once stood one
       to a line across the whole window and everything else began under them (Thomas, 2027-01-01) */
    var side = await cPage.evaluate(function () { var r = document.querySelector('.rail').getBoundingClientRect(), m = document.querySelector('.main').getBoundingClientRect(), c = document.createElement('canvas').getContext('2d');
      return { rail: Math.round(r.width), beside: r.right <= m.left + 1 && Math.abs(r.top - m.top) <= 1, tall: Math.round(r.bottom - innerHeight),
        broken: [].filter.call(document.querySelectorAll('#overview .row .k'), function (k) { var st = getComputedStyle(k); c.font = st.fontWeight + ' ' + st.fontSize + ' ' + st.fontFamily; return k.textContent.split(/\s+/).some(function (w) { return c.measureText(w).width > k.clientWidth + 1; }); }).map(function (k) { return k.textContent; }) }; });
    ok(side.beside && side.rail === 196 && side.tall <= 0, tag + ': the rail stands beside the screen and inside the window', side);
    ok(!side.broken.length, tag + ': no Overview name is broken inside a word', side.broken);
    /* THE DECK (Thomas, 2026-12-29: "nicer cleaner format easier to read ... doesnt overlap"): Overview stays, and
       Sales, Today, Status and Messages take turns under it. Each tab in turn: it alone is drawn, it ends above the
       bar, what it holds past its room scrolls inside it, and no text is on text. */
    var deckIds = await cPage.evaluate(function () { return [].map.call(document.querySelectorAll('.deckTabs[data-deck="left"] button[data-tab]'), function (b) { return b.dataset.tab; }); });
    ok(deckIds.join() === 'sales,schedule,conns,messages', tag + ': the left column\u2019s strip offers Sales, Today, Status and Messages', deckIds);
    for (var tab of deckIds) {
      await cPage.click('.deckTabs[data-deck="left"] button[data-tab="' + tab + '"]');
      await cPage.waitForTimeout(150);
      var dk = await cPage.evaluate(function (id) {
        var col = document.querySelector('.view[data-view="command"] .cmdGrid > .col'), bar = document.querySelector('.talkBar').getBoundingClientRect();
        var drawn = [].filter.call(col.querySelectorAll(':scope > .panel[data-deck]'), function (p) { return getComputedStyle(p).display !== 'none'; }), p = drawn[0], q = p && p.getBoundingClientRect();
        var body = p && [].filter.call(p.children, function (c) { return c.tagName === 'DIV' && !c.classList.contains('ptitle'); })[0], strip = col.querySelector('.deckTabs').getBoundingClientRect(), ov = col.querySelector('[data-widget="overview"]').getBoundingClientRect();
        return { drawn: drawn.map(function (x) { return x.dataset.widget; }), selected: [].filter.call(col.querySelectorAll('.deckTabs button'), function (b) { return b.getAttribute('aria-selected') === 'true'; }).map(function (b) { return b.dataset.tab; }),
          h: q ? Math.round(q.height) : 0, bottom: q ? Math.round(q.bottom) : 0, bar: Math.round(bar.top), colHolds: col.scrollHeight, colShows: col.clientHeight,
          order: ov.bottom <= strip.top + 1 && q && strip.bottom <= q.top + 1, tabsFit: [].every.call(col.querySelectorAll('.deckTabs button'), function (b) { return b.scrollWidth <= b.clientWidth + 1; }) && strip.right <= col.getBoundingClientRect().right + 1,
          bodyScrolls: body ? /auto|scroll/.test(getComputedStyle(body).overflowY) : false, bodyHolds: body ? body.scrollHeight : 0, bodyShows: body ? body.clientHeight : 0 }; }, tab);
      ok(dk.drawn.join() === tab && dk.selected.join() === tab, tag + ', ' + tab + ': that panel alone is drawn under the strip, and its tab is the one marked', dk);
      ok(dk.order && dk.tabsFit, tag + ', ' + tab + ': Overview, then the strip, then the panel, and every tab\u2019s word fits its tab', dk);
      ok(dk.h >= 150 && dk.bottom <= dk.bar && dk.bodyScrolls, tag + ', ' + tab + ': it keeps room for its rows, ends above the Ask bar and scrolls inside itself', dk);
      var over = await cPage.evaluate(TEXT_COLLISIONS, '.view[data-view="command"]');
      ok(!over.length, tag + ', ' + tab + ': no text on text', over);
      if (tab === 'conns') {
        f = await cPage.evaluate(COMMAND_FIT);
        ok(f.names.length >= 8 && f.names.every(function (n) { return n.lines === 1 && n.room >= n.needs - 1; }), tag + ': every Connections name has the room its text needs, on one line', f.names.filter(function (n) { return n.lines !== 1 || n.room < n.needs - 1; }));
        ok(/^Glass boardoff/.test((await cPage.textContent('#conns')).replace(/^.*?(Glass board)/, '$1')) && /^Trading City\$317\.82 · today \$0\.00 · Alpaca paper/.test(f.city), tag + ': the board reads off, and the Trading City line writes one dollar sign', f.city);
      }
      if (shotsAt && cc.h === 830) await cPage.screenshot({ path: path.join(shotsAt, 'mission-command-' + cc.mode + '-' + tab + '.png') });
    }
    await cPage.click('.deckTabs[data-deck="left"] button[data-tab="sales"]');
    /* THE RAIL: five groups; a folded one shows its heading with the sum of its screens' counts, the screen you are on
       shows even in a folded group, and with the default folds every heading and screen drawn is inside the rail. */
    var rail = await cPage.evaluate(function () {
      var nav = document.getElementById('nav'), nb = nav.getBoundingClientRect();
      function shown(e) { return getComputedStyle(e).display !== 'none'; }
      return { groups: [].map.call(nav.querySelectorAll('.navGroup'), function (g) { return { key: g.dataset.group, shut: g.classList.contains('shut'), items: [].filter.call(g.querySelectorAll('.navItem'), shown).length, all: g.querySelectorAll('.navItem').length, sum: g.querySelector('.navHead .pill').textContent,
          want: String([].reduce.call(g.querySelectorAll('.navItem .pill'), function (n, p) { return n + (/^\d+$/.test(p.textContent.trim()) ? +p.textContent : 0); }, 0) || '') }; }),
        screens: nav.querySelectorAll('.navItem').length, holds: nav.scrollHeight, shows: nav.clientHeight,
        outside: [].filter.call(nav.querySelectorAll('.navItem, .navHead'), function (e) { if (!shown(e)) return false; var q = e.getBoundingClientRect(); return q.bottom > nb.bottom + 1 || q.right > nb.right + 1; }).length };
    });
    ok(rail.screens === 25 && rail.groups.map(function (g) { return g.key; }).join() === 'today,business,agents,products,system', tag + ': the rail holds its 25 screens in five groups', rail.groups);
    ok(rail.groups.every(function (g) { return g.sum === g.want && (g.shut ? g.items === 0 : g.items === g.all); }), tag + ': an open group shows its screens, a folded one none, and each heading counts what its screens count', rail.groups);
    if (cc.h >= 830) ok(rail.outside === 0 && rail.holds <= rail.shows + 1 && rail.groups.filter(function (g) { return !g.shut; }).map(function (g) { return g.key; }).join() === 'today,business', tag + ': with the day and the business open, as a first visit has them, the whole rail is on screen with nothing cut off', rail);
    /* a window too short for the day and the business together: a group folds when the page opens, by the rule a
       click follows, so every heading is on screen and nothing has to be scrolled to be found. Only a choice the
       person makes is written down, so the stored arrangement is as it was. */
    else ok(rail.outside === 0 && rail.holds <= rail.shows + 1 && rail.groups.filter(function (g) { return !g.shut; }).length >= 1 && rail.groups.some(function (g) { return g.shut && (g.key === 'today' || g.key === 'business'); })
      && await cPage.evaluate(function () { return localStorage.getItem('jarvisNavShut') === null; }), tag + ': on a shorter window a group folds when the page opens, so nothing is cut off the rail, and nothing is written down', rail);
    var rc = await cPage.evaluate(TEXT_COLLISIONS, '.rail'); ok(!rc.length, tag + ': no text on text in the rail', rc);
    await cPage.click('#nav .navGroup[data-group="products"] .navHead');
    var fit = await cPage.evaluate(function () { var nav = document.getElementById('nav'), nb = nav.getBoundingClientRect(); return { holds: nav.scrollHeight, shows: nav.clientHeight, top: nav.scrollTop, open: [].filter.call(nav.querySelectorAll('.navGroup'), function (g) { return !g.classList.contains('shut'); }).map(function (g) { return g.dataset.group; }),
      cut: [].filter.call(nav.querySelectorAll('.navItem, .navHead'), function (e) { if (getComputedStyle(e).display === 'none') return false; var q = e.getBoundingClientRect(); return q.top < nb.top - 1 || q.bottom > nb.bottom + 1; }).length }; });
    ok(fit.open.indexOf('products') >= 0 && fit.cut === 0 && fit.holds <= fit.shows + 1 && fit.top === 0, tag + ': opening a third group folds another instead of cutting a screen off the rail', fit);
    await cPage.click('#nav .navItem[data-view="trading"]');
    await cPage.waitForFunction(function () { return /Scorecard|Equity/.test((document.querySelector('.view.on[data-view="trading"]') || {}).textContent || ''); }, null, { timeout: 8000 }).catch(function () {});
    await cPage.waitForTimeout(300);
    var city = await cPage.evaluate(function () { var f = document.getElementById('tcFrame'), p = f.parentElement.getBoundingClientRect(), q = f.getBoundingClientRect(); return { shown: getComputedStyle(f).display !== 'none', gap: Math.round(p.bottom - q.bottom), over: Math.round(q.bottom - p.bottom) }; });
    var fill = await cPage.evaluate(function () { var f = document.getElementById('foot').getBoundingClientRect(), b = document.querySelector('.talkBar').getBoundingClientRect(); return { win: innerHeight, footBottom: Math.round(f.bottom), footH: Math.round(f.height), gap: Math.round(f.top - b.bottom) }; });
    ok(fill.footH <= 44 && fill.gap <= 20 && fill.win - fill.footBottom <= 20, tag + ': Trading City: the screen runs to the foot of the window (the foot line takes only its own height)', fill);
    ok(city.shown && Math.abs(city.gap) <= 2, tag + ': Trading City: the city fills its panel to the foot, neither cut off nor over a blank strip', city);
    var tc = await cPage.evaluate(TEXT_COLLISIONS, '.view[data-view="trading"]'); ok(!tc.length, tag + ': Trading City: no text on text', tc);
    if (shotsAt && cc.h === 830) await cPage.screenshot({ path: path.join(shotsAt, 'mission-trading-' + cc.mode + '.png') });
    await cPage.click('#nav .navGroup[data-group="products"] .navHead');
    var kept = await cPage.evaluate(function () { var g = document.querySelector('#nav .navGroup[data-group="products"]'); return [].filter.call(g.querySelectorAll('.navItem'), function (e) { return getComputedStyle(e).display !== 'none'; }).map(function (e) { return e.dataset.view; }); });
    ok(kept.join() === 'trading', tag + ': folding the group you are in keeps the screen you are on', kept);
    await cPage.click('#nav .navGroup[data-group="products"] .navHead');
    await cPage.click('#nav .navItem[data-view="platform"]');
    await cPage.waitForFunction(function () { return /Omega Maximus/.test(document.getElementById('platform').textContent); }, null, { timeout: 8000 }).catch(function () {});
    var plat = await cPage.evaluate(function () { return document.getElementById('platform').textContent; });
    ok(/Omega Maximus/.test(plat) && /Site Map Designer Pro/.test(plat) && /Omega Prime/.test(plat), tag + ': the Platform list carries both site map editors (Site Map and Omega Maximus) and Omega Prime', plat.slice(0, 200));
    var pc = await cPage.evaluate(TEXT_COLLISIONS, '.view[data-view="platform"]'); ok(!pc.length, tag + ': Platform: no text on text', pc);
    if (shotsAt && cc.h === 830) await cPage.screenshot({ path: path.join(shotsAt, 'mission-platform-' + cc.mode + '.png') });
    await cPage.click('#nav .navGroup[data-group="products"] .navHead');
    await cPage.click('#nav .navItem[data-view="command"]');
    /* the core layer fades back in, and a figure stands up again: in a figure mode that holds the page for seconds
       where there is no GPU, so the settled layer is waited for, never a guessed delay (a reading taken mid-fade
       said the name was not drawn) */
    await cPage.waitForTimeout(600);
    if (cc.mode !== 'silver') await cPage.waitForFunction(function () { return +getComputedStyle(document.getElementById('coreLayer')).opacity >= 0.99; }, null, { timeout: 40000 }).catch(function () {});
    await cPage.waitForTimeout(300);   /* the name is seated on the next frame */
    if (shotsAt && cc.h === 830) await cPage.screenshot({ path: path.join(shotsAt, 'mission-command-' + cc.mode + '-back.png') });
    f = await cPage.evaluate(COMMAND_FIT);
    if (cc.mode === 'silver') ok(!f.core.shown, tag + ': Silver Orbit draws its own identity in the hole; the layer\u2019s name is not shown', f.core);
    else ok(f.core.shown && f.core.inHole && !f.core.behind.length, tag + ': the core\u2019s name is wholly inside the hole, behind no panel and clear of the Ask bar', f.core);
    if (f.credit.shown) ok(f.credit.inHole && !f.credit.behind.length && !f.credit.onName, tag + ': the figure\u2019s credit line is readable: inside the hole, behind nothing, under the name', f.credit);
    else if (cc.mode === 'doom') console.log('  --  ' + tag + ': the figure did not load here, so there is no credit line to judge');
    /* a panel expanded out of a scrolling column is not held by it */
    await cPage.evaluate(function () { document.querySelector('.panel[data-widget="sales"] > .zoomBtn').click(); });
    /* it grows into place: measured once it has stopped, not a quarter of a second in */
    await cPage.waitForFunction(function () { var p = document.querySelector('.panel[data-widget="sales"]'), t = getComputedStyle(p).transform; return p.classList.contains('zoom') && (t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'); }, null, { timeout: 40000 }).catch(function () {});
    await cPage.waitForTimeout(120);
    var big = await cPage.evaluate(function () { var p = document.querySelector('.panel[data-widget="sales"]'), q = p.getBoundingClientRect(); return { zoom: p.classList.contains('zoom'), w: Math.round(q.width), h: Math.round(q.height), top: Math.round(q.top), left: Math.round(q.left) }; });
    ok(big.zoom && big.w >= cc.w - 40 && big.h >= cc.h - 40 && big.top <= 20 && big.left <= 20, tag + ': a panel expanded out of a scrolling column fills the window', big);
    await cPage.keyboard.press('Escape');
    await cPage.waitForTimeout(200);
    ok(!(await cPage.evaluate(function () { return document.querySelector('.panel[data-widget="sales"]').classList.contains('zoom'); })), tag + ': Escape puts it back');
    ok(!cErrors.length, tag + ': no uncaught page error', cErrors);
    await cPage.close();
  }
  /* ── HOME: the front screen ───────────────────────────────────────────────────────────────────────────────
     Thomas, 2026-12-31, of a consulting firm's own system on video: "can you make Jarvis functions like this?".
     What the desks did, what only he can do with one button each, a card for each part of the business, and the
     desks as a map. Judged: every figure is the one its own screen's source holds, a click lands where the button
     says, a new entry in the log is said once, and with the Mac off each card says so and draws no zero. */
  for (var hv of runs('home') ? [{ name: 'laptop', w: 1440, h: 830 }, { name: 'phone', w: 390, h: 844 }, { name: 'laptop, silver', w: 1366, h: 700, mode: 'silver' }, { name: 'laptop window', w: 1220, h: 735 }, { name: 'laptop, Mac off', w: 1440, h: 830, off: true }] : []) {
    reset(); landReset();
    var hB = { exec: execFresh(), studies: [], running: [], asked: [], tenSites: {}, tenAsked: [] }, hTag = 'home, ' + hv.name, hErrors = [];
    var hR = ROAD.state({ tenant: { key: 'one', name: 'Ten Co', short: 'Ten', domain: 'ten.example' } }); hR.signed = function () { return 2; };
    var hTwin = roadTwin(); hTwin.ingest = { at: new Date().toISOString(), fetched: 14, written: 3, meetings: 1 }; hTwin.todos[1].status = 'blocked';
    hTwin.schedule = [{ when: '11:00 PM', title: 'Stand-in review call', startsAt: new Date(Date.now() + 3600000).toISOString(), others: 2 }];
    var hPage = await browser.newPage({ viewport: { width: hv.w, height: hv.h }, deviceScaleFactor: shotsAt ? 2 : 1 });
    await hPage.clock.install();
    await hPage.addInitScript(function (m) { try { localStorage.setItem('jarvisNavShut', '[]'); if (m) localStorage.setItem('jarvisMode', m); window.__opened = []; window.open = function (u) { window.__opened.push(u); return null; }; } catch (e) { /* no storage */ } }, hv.mode || '');
    hPage.on('pageerror', function (e) { hErrors.push(String(e.stack || e.message).split('\n').slice(0, 4).join(' | ')); });
    hPage.on('console', function (m) { if (m.type() === 'error' && /^home/.test(m.text())) hErrors.push(m.text()); });
    await hPage.route('**/*', (function (hv, hB, hR, hTwin) { return function (route) {
      var u = route.request().url(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
      function json(code, obj) { return route.fulfill({ status: code, contentType: 'application/json', headers: cors, body: JSON.stringify(obj) }); }
      if (u.indexOf(base) === 0) return route.continue();
      if (/127\.0\.0\.1:8795\//.test(u)) {
        if (hv.off) return route.abort();
        if (/\/health/.test(u)) return json(200, { ok: true });
        if (/\/office\/queue/.test(u)) return json(200, { ok: true, waiting: [{ job: 'land', task: 'Work one more county', at: new Date().toISOString() }], recent: [{ job: 'devco', task: 'Study 9 Filed St', status: 'running', startedAt: new Date().toISOString() }] });
        if (/\/messages(\?|$)/.test(u)) return json(200, { ok: true, threads: [{ handle: '+15555550100', title: 'Pat Standin', last: 'Can we move the review to Thursday afternoon?', at: Math.floor(Date.now() / 1000) - 600, unread: 1 }, { handle: 'me', title: 'Jarvis', jarvis: true, last: 'hello', at: Math.floor(Date.now() / 1000), unread: 0 }] });
        return ROAD.stub(route, u, hR) || (/\/(office\/exec|land\/|devco\/)/.test(u) ? brainStub(route, u, hB) : json(404, { ok: false, error: 'not found' }));
      }
      if (/gstatic\.com\/firebasejs\/.*firebase-app\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_APP });
      if (/gstatic\.com\/firebasejs\/.*firebase-auth\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_AUTH });
      if (/gstatic\.com\/firebasejs\/.*firebase-firestore\.js/.test(u)) return route.fulfill({ status: 200, contentType: 'text/javascript', body: STUB_FS });
      if (/cloudfunctions\.net\/twinChat/.test(u)) return route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: cors }) : json(200, /\/business/.test(u) ? CLIENT_BOOK : hTwin);
      return route.abort();
    }; })(hv, hB, hR, hTwin));
    console.log('\n' + hTag);
    var hText = function (sel) { return hPage.evaluate(function (q) { var n = document.querySelector(q); return n ? n.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel); };
    var hBack = async function () { await hPage.evaluate(function () { document.querySelector('#nav .navItem[data-view="home"]').click(); }); await hPage.waitForTimeout(250); };
    var hOn = function () { return hPage.evaluate(function () { return document.querySelector('.view.on').dataset.view; }); };
    /* no ?view= and nothing remembered: the page opens here */
    await hPage.goto(base + '/mission.html', { waitUntil: 'load' });
    await hPage.waitForFunction(function (off) { var h = document.getElementById('home'); return h && h.classList.contains('on') && /need/.test(document.getElementById('hmSum').textContent) && document.querySelector('#hmOps .hmCard[data-card="sales"] .hmBars') && (off || (/4,000|7,000/.test(document.getElementById('hmKpis').textContent) && /Ten/.test(document.getElementById('hmKpis').textContent) && /parcels in the book/.test(document.getElementById('hmOps').textContent))); }, !!hv.off, { timeout: 20000 }).catch(function () {});
    await hPage.waitForTimeout(400);
    ok(await hOn() === 'home', hTag + ': the page opens on Home');
    var hi = await hText('#hmHi'), sum = await hText('#hmSum'), kp = await hText('#hmKpis'), nd = await hText('#hmNeeds'), op = await hText('#hmOps'), chip = await hText('#hmChip');
    ok(/^Good (morning|afternoon|evening), Tom\.$/.test(hi), hTag + ': it greets by the time of day and the signed-in name', hi);
    ok(/reported 1 run/.test(sum) && / need(s)? you/.test(sum), hTag + ': the sentence counts what the desks logged today and what needs him', sum);
    if (shotsAt) {
      await hPage.screenshot({ path: path.join(shotsAt, 'mission-home-' + hv.name.replace(/[^a-z]+/gi, '-') + '.png') });
      if (hv.w > 1100) for (var yy of [640, 1400, 2100]) { await hPage.evaluate(function (y) { document.getElementById('hmBody').scrollTop = y; }, yy); await hPage.waitForTimeout(150); await hPage.screenshot({ path: path.join(shotsAt, 'mission-home-' + hv.name.replace(/[^a-z]+/gi, '-') + '-' + yy + '.png') }); }
      else await hPage.screenshot({ path: path.join(shotsAt, 'mission-home-phone-full.png'), fullPage: true });
      await hPage.evaluate(function () { document.getElementById('hmBody').scrollTop = 0; });
    }
    if (hv.off) {
      ok(/Mac that runs the desks is not answering/.test(chip) && /JARVIS on the Mac is offline/.test(await hText('#hmOrbName')), hTag + ': the chip and the orb say the Mac is not answering', chip);
      ok(/Committed income — The Mac is not answering/.test(kp) && !/\$0/.test(kp), hTag + ': money is a dash with the reason, never a zero', kp);
      ok(/Not read just now: .*the money book.*the runner on the Mac/.test(nd) && /in what could be read/.test(sum), hTag + ': what was not read is named under the list', nd.slice(-240));
      ok((await hText('.hmCard[data-card="land"]')).indexOf('The Mac is not answering') >= 0 && (await hText('.hmCard[data-card="messages"]')).indexOf('Texts are read on the Mac') >= 0 && /— unread texts/.test(op), hTag + ': the Landman and Messages cards say so too', op.slice(0, 300));
    } else {
      ok(/8 of 14 desks on autopilot · Dev Co working now/.test(chip), hTag + ': the chip is the runner\u2019s own word: what is switched on and who is working', chip);
      ok(/\$7,000/.test(kp) && /\$2,500 more projected, not counted/.test(kp) && /2 of 6/.test(kp) && /62 days left/.test(kp), hTag + ': committed income leaves out what is only projected; the goal is the Mac\u2019s count', kp);
      ok(await hPage.locator('#hmKpis .hmKpi').count() === 4 && /Agent work/.test(kp) && /Time to answer a demo/.test(kp), hTag + ': four figures, each with what it is', kp);
      ok(/things only you can do/.test(nd) && await hPage.locator('#hmNeeds .hmAsk').count() === 3, hTag + ': three cards, the rest one press away', nd.slice(0, 300));
      await hPage.click('#hmNeeds .hmLink'); nd = await hText('#hmNeeds'); var asks = await hPage.locator('#hmNeeds .hmAsk').count();
      ok(/Approve Pendingco Solar/.test(nd) && /Answer Jane Doe/.test(nd) && /credit of one month for Acme Solar/.test(nd) && /Cedar Compute funding/.test(nd) && /Card was due 12 Dec/.test(nd) && /Birch Industrial Partners: confirm the portal/.test(nd) && /Sales has a plan for this week/.test(nd), hTag + ': the signup, the request, the approval, the draft with no address, the bill, the blocked task and the plan are all there', nd);
      ok(!/Quarterly newsletter/.test(nd) && !/waiting to be analysed/.test(nd), hTag + ': what is off the road map, and what is not his to do, is not', nd);
      ok(new RegExp('Review ' + asks + ' items').test(await hText('#hmReview')), hTag + ': the button counts the same cards', { asks: asks });
      ok(await hPage.evaluate(function () { return [].every.call(document.querySelectorAll('#hmNeeds .hmAsk'), function (c) { return c.querySelectorAll('button').length === 1; }); }), hTag + ': one button a card');
      await hPage.locator('#hmNeeds .hmAsk', { hasText: 'credit of one month' }).locator('button').click();
      await hPage.locator('#hmNeeds .hmAsk', { hasText: 'Approve Pendingco' }).locator('button').click();
      var op2 = await hPage.evaluate(function () { return window.__opened; });
      ok(op2.length === 2 && /mail\.google\.com.*BILLING-20261006-1/.test(op2[0]) && /pendingco\.example/.test(op2[1]), hTag + ': an approval opens the desk\u2019s own email, a signup its own page', op2);
      await hPage.locator('#hmNeeds .hmAsk', { hasText: 'Card was due' }).locator('button').click(); ok(await hOn() === 'money', hTag + ': the bill opens Money'); await hBack();
      ok(/Next bill|Not recorded as paid: Card, \$450/.test(op) && /5 parcels in the book|parcels in the book/.test(op) && /Stand-in review call/.test(op) && /Can we move the review to Thursday/.test(op) && !/hello/.test(op), hTag + ': the cards carry the bill, the land book, the next meeting and the latest text (not his own thread)', op.slice(0, 900));
      ok(await hPage.locator('#hmOps .hmTeam button').count() === 14, hTag + ': every desk is on the agents card');
      for (var dv of ['sales', 'money', 'tasks', 'clients', 'messages', 'office', 'land']) { await hPage.click('#hmOps .hmCard[data-card="' + dv + '"] .op'); var at = await hOn(); if (at !== dv) fail(hTag + ': the ' + dv + ' card opens its screen', at); await hBack(); }
      console.log('  ok  ' + hTag + ': each card opens its own screen');
      if (hv.w > 900) { ok(await hPage.locator('#hmFlow .desk').count() === 14 && /\d+ of 14/.test(await hText('#hmFlow')), hTag + ': the map draws every desk and how many ran on time'); await hPage.locator('#hmFlow .desk[data-desk="billing"]').focus(); await hPage.keyboard.press('Enter'); await hPage.waitForTimeout(200); ok(await hOn() === 'office', hTag + ': a desk on the map opens from the keyboard'); await hBack(); }
      else ok(/Coming in/.test(await hText('#hmFlow')) && !(await hPage.locator('#hmFlow svg.net').isVisible()), hTag + ': on a phone the map is two plain lists');
      if (hv.name === 'laptop') {
        /* news, once: an entry logged after the first read */
        db.seed('sales_activity/new1', { kind: 'note', at: new Date(Date.now() + 1000).toISOString(), by: 'agent:legal', summary: 'LEGAL: APPROVAL #LEGAL-20261231-1 requested — send the stand-in agreement to outside counsel' });
        await hPage.clock.fastForward(6 * 60000); await hPage.waitForTimeout(900);
        ok(/Legal needs your approval/.test(await hText('#hmToasts')) && await hPage.locator('.hmToast').count() === 1, hTag + ': a new approval is said once, in the corner', await hText('#hmToasts'));
        ok(/send the stand-in agreement to outside counsel/.test(await hText('#hmNeeds')), hTag + ': and is on the list');
        await hPage.clock.fastForward(20000); await hPage.waitForTimeout(200); ok(await hPage.locator('.hmToast').count() === 0, hTag + ': the notice goes by itself');
      }
    }
    var hc = await hPage.evaluate(TEXT_COLLISIONS, '#home'), hs = await hPage.evaluate(SPILLS, '#home'), hw = await hPage.evaluate(function () { var b = document.getElementById('hmBody'); return Math.max(document.documentElement.scrollWidth - innerWidth, b.scrollWidth - b.clientWidth); });
    ok(!hc.length && !hs.length && hw <= 1, hTag + ': no text on text, none out of its box, nothing sideways', { on: hc, out: hs, wide: hw });
    var small = await hPage.evaluate(function () { return [].filter.call(document.querySelectorAll('#home *'), function (e) { return !e.children.length && e.textContent.trim() && !e.closest('svg') && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12; }).map(function (e) { return e.textContent.slice(0, 30); }); });
    ok(!small.length, hTag + ': nothing is set smaller than 12 px', small);
    if (hv.off) {
      /* Landman needs the Mac for the paper, not for the clients: the road map as last read here, and each one's own workspace */
      await hPage.evaluate(function () { localStorage.setItem('mc.roadmap', JSON.stringify({ ok: true, ready: true, off: [], partners: [{ key: 'cedar', name: 'Cedar Compute', short: 'Cedar', status: 'projected', domains: ['alias.example', 'cedar.example'] }, { key: 'one', name: 'Ten Co', short: 'Ten', status: 'active', domains: ['ten.example'] }] })); });
      await hPage.evaluate(function () { document.querySelector('#nav .navItem[data-view="land"]').click(); });
      await hPage.waitForSelector('#landMain tr[data-site="cedar.example__c"]', { timeout: 8000 }).catch(function () {});
      var lo = await hPage.evaluate(function () { return { n: document.querySelectorAll('#landMain tr[data-site]').length, note: document.getElementById('landNote').innerText.replace(/\s+/g, ' ') }; });
      ok(lo.n === 3 && (lo.note.match(/The Mac is not answering/g) || []).length === 1 && !/could not be read/.test(lo.note), hTag + ': Landman still lists each client\u2019s own sites (by the domain that is its workspace), and says once what the Mac holds', lo);
      await hPage.click('#landMain tr[data-site="cedar.example__c"]'); await hPage.waitForSelector('#coleWork', { timeout: 8000 }).catch(function () {});
      ok(!(await hPage.$('#tenSave, #tenExport, #tenSignedGo')) && !(await hPage.evaluate(TEXT_COLLISIONS, '.view[data-view="land"]')).length, hTag + ': and offers nothing there that only the Mac can keep');
    }
    ok(!hErrors.length, hTag + ': no uncaught page error', hErrors);
    await hPage.close();
  }
  await browser.close();
  server.close();
  if (process.exitCode) console.error('\nrender-mission-sales: FAILED');
  else if (ONLY) console.log('\nrender-mission-sales: the ' + ONLY + ' pass passed. The other passes were not run: this is not the check.');
  else console.log('\nrender-mission-sales: all checks passed');
})().catch(function (e) { console.error(e); process.exit(1); });
