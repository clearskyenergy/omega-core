/* ═══════════════════════════════════════════════════════════════════════════
   scripts/_lib/mission-road-double.js — the Mac's road map, companies, money
   book and site packages, stood in for Mission Control's render check
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Mission Control reads four things from the brain on the Mac that the land
   book stand-in does not answer: the road map (who the business is working
   with, what is off it, the one goal), each company's links, the money book
   and a site's package. The real ones are FILES on the Mac and the brain's
   own code (the jarvis repository); this is their shape and nothing more,
   for scripts/render-mission-sales.js.

   EVERY NAME AND FIGURE HERE IS INVENTED. A partner's name, what it pays, a
   person, a folder or a sheet never belongs in this repository: it is public.

     var ROAD = require('./_lib/mission-road-double');
     var R = ROAD.state({ tenant: { key: 'one', name: 'Ten Co', short: 'Ten', domain: 'ten.example' } });
     R.signed = function () { return 2; };            // how many of the goal's sites are marked signed
     ... in the page's route: var hit = ROAD.stub(route, url, R); if (hit) return hit;

   stub() answers /roadmap, /workspaces, /money/*, /land/package(s) and
   /land/reveal, and returns null for any other path so the caller's own
   stand-in goes on. R.old = true answers every one of them 404, which is a
   brain older than the page. Not deployed (scripts/ never is).
   ═══════════════════════════════════════════════════════════════════════════ */
'use strict';

var DAY = 86400000;
function localDay(d) { function two(n) { return (n < 10 ? '0' : '') + n; } return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
function daysTo(day) { var p = String(day).split('-'); return Math.round((new Date(+p[0], +p[1] - 1, +p[2], 12).getTime() - new Date().setHours(12, 0, 0, 0)) / DAY); }
function state(opts) {
  opts = opts || {};
  var t = opts.tenant || { key: 'alder', name: 'Alder Capital', short: 'Alder', domain: 'alder.example' };
  /* always ahead of the day the check runs, and a LOCAL date: the brain counts whole days between two dates on
     the Mac's own clock, so an evening run must not read a day more than a morning one */
  var by = localDay(new Date(new Date().setHours(12, 0, 0, 0) + 62 * DAY));
  return {
    asked: [], old: false, noBook: false, signed: null, pkgRunning: [], packages: [], pkgRowByName: false,
    roadmap: { ok: true, ready: true, why: '', since: '2026-11-01', setAt: '2026-12-29T19:00:00Z',
      goal: { key: 'host-agreements', title: 'Signed site host agreements', partner: t.key, target: 6, by: by, counted: 'site host agreements signed', stated: { leads: 3, at: '2026-12-29' }, signed: 0, daysLeft: null },
      partners: [
        { key: t.key, name: t.name, short: t.short, status: 'active', aliases: [], people: ['Pat Standin'], domains: [t.domain], note: '' },
        { key: 'birch', name: 'Birch Industrial Partners', short: 'Birch', status: 'active', aliases: ['BIP'], people: [], domains: ['birch.example'], note: '' },
        { key: 'cedar', name: 'Cedar Compute', short: 'Cedar', status: 'projected', aliases: [], people: [], domains: ['cedar.example'], note: 'not funded yet' },
        { key: 'dogwood', name: 'Dogwood Partners', short: 'Dogwood', status: 'prospect', aliases: [], people: ['Robin Standin'], domains: [], note: '' }],
      off: [{ name: 'Elm Charging', aliases: ['ELMC'], why: 'set aside' }] },
    workspaces: { ok: true, ready: true, companies: [
      { key: t.key, name: t.name, short: t.short, status: 'active', links: [
        { id: 'l1', group: 'site', label: t.short + ' portal', url: 'https://portal.' + t.domain + '/workspace', open: 'window' },
        { id: 'l2', group: 'drive', label: t.short + ' shared folder', url: 'https://drive.google.com/drive/folders/1StandInFolderIdStandInFolderId01', open: '' },
        { id: 'l3', group: 'docs', label: 'Site intake master', url: 'https://docs.google.com/spreadsheets/d/1StandInSheetIdStandInSheetIdStandIn0001/edit', open: '' }] },
      { key: 'birch', name: 'Birch Industrial Partners', short: 'Birch', status: 'active', links: [] }] },
    money: { income: [
        { id: 'i1', name: t.name, payer: t.name, book: 'business', monthly: 4000, start: '2027-01', end: '', status: 'actual', note: '' },
        { id: 'i2', name: 'Birch Industrial Partners', payer: 'Birch Industrial Partners', book: 'business', monthly: 3000, start: '2027-01', end: '', status: 'actual', note: '' },
        { id: 'i3', name: 'Cedar Compute', payer: 'Cedar Compute', book: 'business', monthly: 2500, start: '2027-01', end: '', status: 'projected', note: 'not funded yet' },
        { id: 'i4', name: 'Dogwood Partners', payer: 'Dogwood Partners', book: 'business', monthly: null, start: '', end: '', status: 'prospect', note: '' }],
      expenses: [
        { id: 'e1', name: 'Software and tools', book: 'business', category: 'Tools', monthly: 900, kind: 'fixed' },
        { id: 'e2', name: 'Rent', book: 'personal', category: 'Housing', monthly: 2100, kind: 'fixed' },
        { id: 'e3', name: 'Groceries', book: 'personal', category: 'Living', monthly: 800, kind: 'variable' }],
      bills: [
        { id: 'b1', name: 'Rent', book: 'personal', amount: 2100, every: 'month', dueDay: 1, dueDate: '', autopay: false, payFrom: 'Checking', expenseId: 'e2', next: { due: '2027-01-01', state: 'soon', days: 3 } },
        { id: 'b2', name: 'Card', book: 'personal', amount: 450, every: 'month', dueDay: 12, dueDate: '', autopay: true, payFrom: 'Checking', expenseId: '', next: { due: '2026-12-12', state: 'overdue', days: -17 } }],
      actuals: {}, accounts: [{ id: 'a1', name: 'Checking', kind: 'checking', points: [] }, { id: 'a2', name: 'Savings', kind: 'savings', points: [{ at: '2026-12-20', balance: 5200 }] }],
      credit: [{ at: '2026-12-01', score: 701, bureau: 'Stand-in bureau' }], goals: { savingsMonthly: 500, creditTarget: 740 }, ownerPay: { mode: 'all' }, log: [] }
  };
}

/* the book as the brain answers it: twelve months a book, null where nothing is recorded (never a zero) */
function moneyBook(M, q) {
  var year = Number(q.year) || 2026, i, months = [];
  for (i = 1; i <= 12; i++) months.push(year + '-' + (i < 10 ? '0' : '') + i);
  var month = q.month || months[0];
  function on(l, m) { return (!l.start || l.start <= m) && (!l.end || l.end >= m); }
  function sum(a) { return a.reduce(function (n, v) { return n + (Number(v) || 0); }, 0); }
  function rec(m, kind, ids) { var a = (M.actuals[m] || {})[kind] || {}, vals = ids.filter(function (id) { return a[id] != null; }).map(function (id) { return a[id]; }); return vals.length ? sum(vals) : null; }
  function bookMonths(which) {
    return months.map(function (m) {
      var inc = M.income.filter(function (l) { return (which === 'combined' || l.book === which) && on(l, m); });
      var exp = M.expenses.filter(function (e) { return which === 'combined' || e.book === which; });
      var committed = sum(inc.filter(function (l) { return l.status === 'actual'; }).map(function (l) { return l.monthly; }));
      var projected = sum(inc.filter(function (l) { return l.status === 'projected'; }).map(function (l) { return l.monthly; }));
      if (which === 'personal') { var bz = bookMonths('business').filter(function (x) { return x.month === m; })[0]; committed += M.ownerPay.mode === 'fixed' ? M.ownerPay.monthly : bz.net.committed; projected += M.ownerPay.mode === 'fixed' ? 0 : bz.income.projected; }
      var budget = sum(exp.map(function (e) { return e.monthly; })), received = rec(m, 'income', inc.map(function (l) { return l.id; })), spent = rec(m, 'expenses', exp.map(function (e) { return e.id; }));
      return { month: m, income: { committed: committed, projected: projected, received: received }, expenses: { budget: budget, spent: spent },
        net: { committed: committed - budget, withProjected: committed + projected - budget, actual: received == null || spent == null ? null : received - spent } };
    });
  }
  function total(ms) {
    function add(a, b) { var vals = ms.map(function (m) { return m[a][b]; }).filter(function (v) { return v != null; }); return vals.length ? sum(vals) : null; }
    return { month: 'total', income: { committed: add('income', 'committed'), projected: add('income', 'projected'), received: add('income', 'received') }, expenses: { budget: add('expenses', 'budget'), spent: add('expenses', 'spent') },
      net: { committed: add('net', 'committed'), withProjected: add('net', 'withProjected'), actual: add('net', 'actual') } };
  }
  var pnl = {}; ['business', 'personal', 'combined'].forEach(function (w) { var ms = bookMonths(w); pnl[w] = { months: ms, total: total(ms) }; });
  var act = (M.actuals[month] || {}).expenses || {};
  return { ok: true, ready: true, why: '', asOf: '2026-12-29', home: '/stand-in/inputs/money', year: year, month: month,
    income: M.income, expenses: M.expenses, bills: M.bills, actuals: M.actuals, accounts: M.accounts, credit: M.credit, goals: M.goals, ownerPay: M.ownerPay, pnl: pnl,
    budget: { month: month, rows: M.expenses.map(function (e) { var s = act[e.id] == null ? null : act[e.id]; return { expenseId: e.id, name: e.name, book: e.book, category: e.category, budget: e.monthly, spent: s, left: s == null ? null : e.monthly - s }; }) },
    trend: trendOf(M),
    watch: [{ level: 'red', what: 'Card was due 12 Dec and is not recorded as paid.' }, { level: 'amber', what: 'Rent is due in 3 days.' }, { level: 'ok', what: 'Savings: one balance on file.' }], log: M.log.slice(-20) };
}

/* The two trends in the brain's own shape (jarvis_money savings_trend and credit_trend): the total of the savings
   and investment balances entered, its change since the month entered before it, and the last score against the
   target. Where there is nothing to compare, `why` says so and the change is null, never a zero. */
function trendOf(M) {
  var goal = M.goals.savingsMonthly == null ? null : M.goals.savingsMonthly, target = M.goals.creditTarget == null ? null : M.goals.creditTarget;
  var sav = { entered: false, month: null, total: null, previous: null, change: null, perMonth: null, monthsApart: null, goal: goal, underGoal: false, 'new': [], staleSince: null, why: '' };
  var accts = M.accounts.filter(function (a) { return a.kind === 'savings' || a.kind === 'investment'; }), months = [];
  accts.forEach(function (a) { (a.points || []).forEach(function (p) { var m = String(p.at).slice(0, 7); if (months.indexOf(m) < 0) months.push(m); }); });
  months.sort();
  function held(m) { var n = 0; accts.forEach(function (a) { var last = null; (a.points || []).forEach(function (p) { if (String(p.at).slice(0, 7) <= m) last = p; }); if (last) n += last.balance; }); return n; }
  if (!accts.length) sav.why = 'No savings or investment account has been entered.';
  else if (!months.length) sav.why = 'No savings or investment balance has been entered.';
  else {
    sav.entered = true; sav.month = months[months.length - 1]; sav.total = held(sav.month);
    if (months.length < 2) sav.why = 'Only one month of balances is entered, so there is no change to show yet.';
    else { var before = months[months.length - 2], apart = (Number(sav.month.slice(0, 4)) - Number(before.slice(0, 4))) * 12 + Number(sav.month.slice(5, 7)) - Number(before.slice(5, 7));
      sav.previous = { month: before, total: held(before) }; sav.change = sav.total - sav.previous.total; sav.monthsApart = apart; sav.perMonth = Math.round(sav.change / apart); sav.underGoal = goal != null && sav.perMonth < goal; }
  }
  var pts = M.credit, latest = pts.length ? pts[pts.length - 1] : null, prev = pts.length > 1 ? pts[pts.length - 2] : null;
  var cr = !latest ? { entered: false, latest: null, previous: null, change: null, target: target, toTarget: null, sameBureau: null, why: 'No credit score has been entered.' }
    : { entered: true, latest: latest, previous: prev, change: prev ? latest.score - prev.score : null, target: target, toTarget: target == null ? null : target - latest.score,
        sameBureau: prev ? String(latest.bureau).toLowerCase() === String(prev.bureau).toLowerCase() : null, why: prev ? '' : 'Only one score is entered, so there is no change to show yet.' };
  return { savings: sav, credit: cr };
}

function moneyUpdate(M, b) {
  var n = 0; function id(p) { n += 1; return p + (Date.now() % 100000) + n; }
  function find(a, i) { return a.filter(function (x) { return x.id === i; })[0]; }
  var said = 'Saved.', l, x, a;
  /* an entry sent with the id of one on file is an edit of it, as the book takes it */
  var kind = { 'income.set': ['income', 'line'], 'expense.set': ['expenses', 'expense'], 'bill.set': ['bills', 'bill'], 'account.set': ['accounts', 'account'] }[b.op];
  var old = kind && b[kind[1]] && b[kind[1]].id ? find(M[kind[0]], b[kind[1]].id) : null;
  if (old) {
    if (b.op === 'income.set' && b.line.end && b.line.start && b.line.end < b.line.start) return { ok: false, refused: 'The end month comes before the start month.' };
    Object.assign(old, b[kind[1]]); M.log.push({ at: new Date().toISOString(), op: b.op }); return { ok: true, said: 'Updated ' + old.name + '.' };
  }
  if (b.op === 'income.tag') { l = find(M.income, b.id); if (!l) return { ok: false, refused: 'No such income line.' }; if (b.status === 'actual' && l.monthly == null) return { ok: false, refused: 'Give the line an amount before it is counted.' }; l.status = b.status; said = l.name + ' is now ' + b.status + '.'; }
  else if (b.op === 'income.set') { M.income.push(Object.assign({ id: id('i'), end: '', note: '' }, b.line)); said = 'Added ' + b.line.name + '.'; }
  else if (b.op === 'income.change') {
    l = find(M.income, b.id); if (!l) return { ok: false, refused: 'No such income line.' };
    if (b.from <= l.start) return { ok: false, refused: l.name + ' starts in ' + l.start + ', so a change from ' + b.from + ' is the whole line. Edit its amount instead.' };
    var y = Number(b.from.slice(0, 4)), mo = Number(b.from.slice(5, 7)) - 1; if (!mo) { y -= 1; mo = 12; }
    M.income.splice(M.income.indexOf(l) + 1, 0, Object.assign({}, l, { id: l.id + '-2', monthly: b.monthly, start: b.from })); l.end = y + '-' + (mo < 10 ? '0' : '') + mo; said = l.name + ' changes from ' + b.from + '.'; }
  else if (b.op === 'income.remove') { M.income = M.income.filter(function (e) { return e.id !== b.id; }); said = 'Removed.'; }
  else if (b.op === 'expense.set') { M.expenses.push(Object.assign({ id: id('e') }, b.expense)); said = 'Added ' + b.expense.name + '.'; }
  else if (b.op === 'expense.remove') { M.expenses = M.expenses.filter(function (e) { return e.id !== b.id; }); said = 'Removed.'; }
  else if (b.op === 'bill.set') { M.bills.push(Object.assign({ id: id('b'), next: { due: '2027-01-15', state: 'ok', days: 17 } }, b.bill)); said = 'Added ' + b.bill.name + '.'; }
  else if (b.op === 'bill.paid') { x = find(M.bills, b.id); if (!x) return { ok: false, refused: 'No such bill.' }; x.lastPaid = b.on; (x.paid = x.paid || []).push({ on: b.on, amount: b.amount, due: x.next.due }); x.next = { due: '2027-01-12', state: 'paid', days: 14 };   /* the day he paid it, as the book keeps it */ said = 'Recorded: you paid ' + x.name + ' on ' + b.on + '.'; }
  else if (b.op === 'actual.set' && b.month > '2026-12') return { ok: false, refused: b.month + ' has not started yet. Record what came in and went out once it has.' };
  else if (b.op === 'actual.set') { M.actuals[b.month] = M.actuals[b.month] || {}; ['income', 'expenses'].forEach(function (k) { if (!b[k]) return; M.actuals[b.month][k] = M.actuals[b.month][k] || {}; Object.keys(b[k]).forEach(function (i) { if (b[k][i] == null) delete M.actuals[b.month][k][i]; else M.actuals[b.month][k][i] = b[k][i]; }); }); said = 'Recorded for ' + b.month + '.'; }
  else if (b.op === 'account.set') {
    if (['checking', 'savings', 'investment', 'credit', 'loan'].indexOf(b.account.kind) < 0) return { ok: false, refused: 'An account is checking, savings, investment, credit or loan.' };   /* the book's own kinds */
    M.accounts.push(Object.assign({ id: id('a'), points: [] }, b.account)); said = 'Added ' + b.account.name + '.'; }
  else if (b.op === 'account.point') { a = find(M.accounts, b.id); if (!a) return { ok: false, refused: 'No such account.' }; a.points = a.points.filter(function (z) { return z.at !== b.at; }); a.points.push({ at: b.at, balance: b.balance }); a.points.sort(function (x, y) { return x.at < y.at ? -1 : 1; }); said = 'Recorded.'; }
  else if (b.op === 'credit.point') { M.credit.push({ at: b.at, score: b.score, bureau: b.bureau }); said = 'Recorded.'; }
  else if (b.op === 'goal.set') { M.goals = b.goals; said = 'Goals saved.'; }
  else if (b.op === 'ownerPay.set') { M.ownerPay = b.ownerPay; said = 'Saved how the business pays you.'; }
  else if (b.op === 'start') said = 'The book is started.';
  else return { ok: false, refused: 'Not an operation the book knows.' };
  M.log.push({ at: new Date().toISOString(), op: b.op });
  return { ok: true, said: said };
}

/* a package as the brain lists it once the scripts have written it */
function packageOf(job, n) {
  var files = [];
  if (job.only !== 'deck') files.push({ kind: 'drawing-pdf', name: '10 percent drawing.pdf', bytes: 182340 }, { kind: 'drawing-pptx', name: '10 percent drawing.pptx', bytes: 96412 }, { kind: 'drawing-dxf', name: '10 percent drawing.dxf', bytes: 40118 });
  if (job.only !== 'drawing') files.push({ kind: 'deck-pptx', name: 'Owner deck.pptx', bytes: 412280 });
  files.push({ kind: 'manifest', name: 'package.json', bytes: 1820 });
  return { id: '2026-12-29-pkg-' + n, dir: '/stand-in/data/land/packages/2026-12-29-pkg-' + n, day: '2026-12-29', at: new Date().toISOString(), site: job.site, tenant: job.tenant || '',
    files: files, gaps: ['Battery size is not on file: the drawing shows the pad only.'], read: ['parcel outline', 'nearest substation'], earlier: 0 };
}

/* one answer from the stood-in Mac; null when the path is another stand-in's */
function stub(route, u, R) {
  var req = route.request(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
  var url = new URL(u), p = url.pathname, q = {}; url.searchParams.forEach(function (v, k) { q[k] = v; });
  if (!/^\/(roadmap|workspaces|money\/|land\/package|land\/packages|land\/reveal)/.test(p)) return null;
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  var body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) { /* a GET */ }
  function send(code, obj) { return route.fulfill({ status: code, contentType: 'application/json', headers: cors, body: JSON.stringify(obj) }); }
  if (R.old) return send(404, { ok: false, error: 'not found' });
  if (req.method() === 'POST') R.asked.push({ path: p, body: body });
  if (p === '/roadmap') {
    var said = '';
    if (req.method() === 'POST') {
      /* one change a call, as the brain takes them (jarvis_roadmap.update): a refusal is an answer, in words */
      var map = R.roadmap, slug = function (v) { return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); };
      if (body.op === 'partner.set') {
        var raw = body.partner || {}, key = raw.key || slug(raw.name), old = map.partners.filter(function (x) { return x.key === key; })[0];
        if (!old && !String(raw.name || '').trim()) return send(200, { ok: false, refused: 'Give the partner a name.' });
        var status = raw.status || (old && old.status) || 'prospect';
        if (['active', 'projected', 'prospect'].indexOf(status) < 0) return send(200, { ok: false, refused: 'A partner is active, projected or a prospect.' });
        if ((raw.domains || []).some(function (d) { return !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d); })) return send(200, { ok: false, refused: '"' + raw.domains[0] + '" is not a domain. Write it like example.com.' });
        var next = Object.assign({ key: key, name: '', short: '', status: 'prospect', aliases: [], people: [], domains: [], note: '' }, old || {}, raw, { key: key, status: status });
        if (old) map.partners[map.partners.indexOf(old)] = next; else map.partners.push(next);
        said = next.name + ' is on the road map as ' + (status === 'prospect' ? 'a prospect' : status) + '.';
      } else if (body.op === 'goal.set') {
        var g = Object.assign({}, map.goal || {}, body.goal || {});
        if (!map.partners.some(function (x) { return x.key === g.partner; })) return send(200, { ok: false, refused: 'The goal names a partner that is not on the road map ("' + g.partner + '"). Add the partner first.' });
        if (!(Number(g.target) >= 1)) return send(200, { ok: false, refused: 'The goal\u2019s target is a whole number.' });
        map.goal = g; said = 'The goal is "' + g.title + '"' + (g.by ? ', by ' + g.by : '') + '.';
      } else if (body.op === 'off.set') {
        if (!Array.isArray(body.off)) return send(200, { ok: false, refused: 'Send what is off the road map as a list.' });
        map.off = body.off; said = 'Off the road map: ' + (map.off.map(function (o) { return o.name; }).join(', ') || 'nothing') + '.';
      } else return send(200, { ok: false, refused: 'The road map does not know "' + body.op + '".' });
    }
    /* the count and the days are worked out when asked, as the brain does: never typed */
    if (R.roadmap.goal) { if (typeof R.signed === 'function') R.roadmap.goal.signed = R.signed(); R.roadmap.goal.daysLeft = daysTo(R.roadmap.goal.by); }
    return send(200, said ? Object.assign({}, R.roadmap, { said: said }) : R.roadmap);
  }
  if (p === '/workspaces') {
    if (req.method() === 'GET') return send(200, R.workspaces);
    /* as the brain does: a company is added by its own op, and a link for one not on file is refused */
    if (body.op === 'company.set') {
      var named = body.company || {}, had = R.workspaces.companies.filter(function (c) { return c.key === named.key; })[0];
      if (!named.key || !named.name) return send(200, { ok: false, refused: 'Give the company a name.' });
      if (had) { had.name = named.name; had.short = named.short || ''; had.status = named.status || ''; }
      else R.workspaces.companies.push({ key: named.key, name: named.name, short: named.short || '', status: named.status || '', links: [] });
      return send(200, { ok: true, companies: R.workspaces.companies });
    }
    var co = R.workspaces.companies.filter(function (c) { return c.key === body.company; })[0];
    if (!co) return send(200, { ok: false, refused: 'There is no company with the key "' + String(body.company || '') + '". Add the company first.' });
    if (body.op === 'link.set' && co) { co.links.push(Object.assign({ id: 'l' + (co.links.length + 10) }, body.link)); return send(200, { ok: true, companies: R.workspaces.companies }); }
    if (body.op === 'link.remove' && co) { co.links = co.links.filter(function (l) { return l.id !== body.id; }); return send(200, { ok: true, companies: R.workspaces.companies }); }
    return send(200, { ok: false, refused: 'That company is not on file.' });
  }
  if (p === '/money/book') return send(200, R.noBook ? { ok: true, ready: false, why: 'No money book is on file on the Mac yet.' } : moneyBook(R.money, q));
  if (p === '/money/update') { var r = moneyUpdate(R.money, body); if (r.ok) R.noBook = false; return send(200, r.ok ? Object.assign(r, { book: moneyBook(R.money, {}) }) : r); }
  if (p === '/money/report') return send(200, { ok: true, file: '/stand-in/data/money/reports/pnl-' + body.book + '-' + body.period + '.html',
    html: '<!doctype html><title>P&amp;L</title><body style="font:14px system-ui;padding:24px"><h1>Profit and loss</h1><p id="rep">' + body.book + ' · ' + body.period + '</p></body>' });
  if (p === '/land/packages') {
    /* a package is seen running once, and is on file the next time the page asks */
    R.pkgRunning.forEach(function (j, n) { if (!j.filed && j.seen) { j.filed = true; R.packages.unshift(packageOf(j, n + 1)); } j.seen = true; });
    if (R.pkgWhy) return send(200, { ok: true, ready: false, why: R.pkgWhy, running: [], packages: [] });
    return send(200, { ok: true, running: R.pkgRunning.filter(function (j) { return !j.filed; }).map(function (j) {
        /* as the brain lists a running job: the site's id beside it, and its NAME where an address would be when the
           brain was given none (R.pkgRowByName stands in for that case) */
        return { id: j.id, address: R.pkgRowByName ? j.site.name : j.address, site: j.site.id, name: j.site.name, tenant: j.tenant, only: j.only, status: 'running', startedAt: j.startedAt, error: '' };
      }),
      packages: R.packages.filter(function (k) { return !q.site || (k.site && k.site.id === q.site); }) });
  }
  if (p === '/land/package') {
    if (!body.site || !String(body.site.address || '').trim()) return send(400, { ok: false, error: 'A package needs the site\u2019s address.' });
    var job = { id: 'pkg-' + (R.pkgRunning.length + 1), address: body.site.address, site: { id: body.site.id, name: body.site.name, address: body.site.address }, tenant: body.tenant || '', only: body.only || '', startedAt: new Date().toISOString() };
    R.pkgRunning.push(job); return send(200, { ok: true, started: true, id: job.id, address: job.address });
  }
  if (p === '/land/reveal') return send(200, { ok: true, shown: '/stand-in/data/land/packages/' + body.id });
  return send(404, { ok: false, error: 'no such route' });
}

module.exports = { state: state, stub: stub, moneyBook: moneyBook, moneyUpdate: moneyUpdate };
