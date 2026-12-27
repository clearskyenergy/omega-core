/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   tsitetracker.js — a Site Finder site sent to the workspace's own Monday.com board
   (api/_lib/monday.js, the client and the mapping; api/site-tracker.js, the door).

   Monday here is a STAND-IN: an in-memory board that answers the same GraphQL operations the client sends, refuses
   what Monday refuses (a token, a missing API version, a label that is not on a column, a column id that is not on
   the board) and reads a cell back as Monday does. No network, no account.

   What is held: the token never comes back out and lives where no browser reads; a row is held to the board's own
   list before anything leaves; one site is ONE item (two clicks, a retry, an item made by hand, an answer that never
   came); a later send never overwrites what a person entered; one column Monday refuses never loses the row; and who
   may connect and who may send. */
'use strict';
var path = require('path'), ROOT = path.join(__dirname, '..', '..');
var FD = require(path.join(ROOT, 'scripts/_lib/firestore-double.js')), BF = require(path.join(ROOT, 'scripts/_lib/bess-fixtures.js'));
var Q = require(path.join(ROOT, 'api/_lib/bess-qualification.js')), M = require(path.join(ROOT, 'api/_lib/monday.js'));
var pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' ' + JSON.stringify(extra).slice(0, 900) : '')); } }
function plain(x) { return JSON.parse(JSON.stringify(x)); }

/* ── the stand-in Monday ──────────────────────────────────────────────────── */
var TOKEN = 'tk.' + new Array(61).join('a');
function Monday() {
  var S = { token: TOKEN, boards: {}, items: {}, updates: [], calls: [], seq: 5000, keys: {}, flags: {}, creates: 0, mutations: 0 };
  function res(status, body) { return { status: status, ok: status >= 200 && status < 300, text: function () { return Promise.resolve(JSON.stringify(body)); } }; }
  function err(code, message, status) { return res(status || 200, { errors: [{ message: message, extensions: { code: code, status_code: status || 200 } }] }); }
  function names(col) { return ((col.settings || {}).labels || []).map(function (l) { return l.label; }); }
  function textOf(col, v) {
    if (v == null) return '';
    if (col.type === 'status') return v.label; if (col.type === 'dropdown') return v.labels.join(', '); if (col.type === 'long_text') return v.text;
    if (col.type === 'location') return v.address || ''; if (col.type === 'link') return (v.text ? v.text + ' - ' : '') + v.url; if (col.type === 'date') return v.date;
    return String(v);
  }
  /* all or nothing, as Monday: one wrong value refuses the whole write */
  function validate(board, vals, labels) {
    var adds = [], bad = null;
    if (labels && S.flags.noLabelRight) return { code: 'UserUnauthorizedException', message: 'User unauthorized to perform action', status: 403 };
    Object.keys(vals).forEach(function (id) {
      if (bad) return;
      var col = board.columns.filter(function (c) { return c.id === id; })[0], v = vals[id], wrong = { code: 'ColumnValueException', message: 'invalid value for column ' + id };
      if (!col) { bad = { code: 'InvalidColumnIdException', message: 'This column ID doesn\'t exist for the board: ' + id }; return; }
      if (S.flags.rejectColumn === id) { bad = wrong; return; }
      if (col.type === 'status') {
        if (!v || typeof v.label !== 'string') { bad = wrong; return; }
        if (names(col).indexOf(v.label) < 0) { if (!labels || v.label.length > 30) { bad = { code: 'ColumnValueException', message: 'invalid value - label does not exist in column.' }; return; } adds.push([col, v.label]); }
      } else if (col.type === 'dropdown') {
        if (!v || !Array.isArray(v.labels)) { bad = wrong; return; }
        v.labels.forEach(function (l) { if (names(col).indexOf(l) < 0) { if (!labels) bad = { code: 'ColumnValueException', message: 'invalid value - label does not exist in column.' }; else adds.push([col, l]); } });
      } else if (col.type === 'numbers') { if (typeof v !== 'string' || !isFinite(Number(v))) bad = wrong; }
      else if (col.type === 'text') { if (typeof v !== 'string') bad = wrong; }
      else if (col.type === 'long_text') { if (!v || typeof v.text !== 'string' || v.text.length > 2000) bad = wrong; }
      else if (col.type === 'location') { if (!v || typeof v.lat !== 'string' || typeof v.lng !== 'string') bad = wrong; }
      else if (col.type === 'link') { if (!v || !/^https?:\/\//.test(v.url)) bad = wrong; }
      else if (col.type === 'date') { if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) bad = wrong; }
    });
    if (bad) return bad;
    adds.forEach(function (a) { a[0].settings = a[0].settings || { labels: [] }; a[0].settings.labels.push({ id: a[0].settings.labels.length + 1, label: a[1] }); });
    return null;
  }
  function put(board, item, vals) { Object.keys(vals).forEach(function (id) { var col = board.columns.filter(function (c) { return c.id === id; })[0]; item.cells[id] = { raw: vals[id], text: textOf(col, vals[id]) }; }); }
  function view(item) {
    var board = S.boards[item.board];
    return { id: item.id, name: item.name, state: item.state, url: 'https://acme.monday.com/boards/' + item.board + '/pulses/' + item.id, group: plain(board.groups.filter(function (g) { return g.id === item.group; })[0] || null),
      column_values: board.columns.map(function (c) { var cell = item.cells[c.id]; return { id: c.id, type: c.type, text: cell ? cell.text : (c.defaultText || ''), value: cell ? JSON.stringify(cell.raw) : null }; }) };
  }
  S.board = function (id, name, groups, columns) { S.boards[id] = { id: id, name: name, state: 'active', url: 'https://acme.monday.com/boards/' + id, groups: groups, columns: columns }; return S.boards[id]; };
  S.item = function (board, group, name, cells) { var id = String(++S.seq); S.items[id] = { id: id, name: name, state: 'active', board: board, group: group, cells: {} }; put(S.boards[board], S.items[id], cells || {}); return S.items[id]; };
  S.live = function (board) { return Object.keys(S.items).map(function (k) { return S.items[k]; }).filter(function (i) { return i.board === board && i.state === 'active'; }); };
  S.cell = function (item, title) { var b = S.boards[item.board], c = b.columns.filter(function (x) { return x.title === title; })[0], v = c && item.cells[c.id]; return v ? v.raw : undefined; };
  S.col = function (board, title) { return S.boards[board].columns.filter(function (x) { return x.title === title; })[0]; };
  S.fetch = function (url, init) {
    var body = JSON.parse(init.body), q = body.query, v = body.variables || {}, h = init.headers || {};
    S.calls.push({ q: q, v: v, h: h, url: url });
    if (S.flags.hang) return new Promise(function (_, reject) { init.signal.addEventListener('abort', function () { var e = new Error('aborted'); e.name = 'AbortError'; reject(e); }); });
    if (url !== 'https://api.monday.com/v2' || init.method !== 'POST') return Promise.resolve(res(404, {}));
    if (h.Authorization !== S.token) return Promise.resolve(res(401, { errors: [{ message: 'Not Authenticated', extensions: { code: 'UNAUTHENTICATED' } }] }));
    if (!h['API-Version'] || (S.flags.versions && S.flags.versions.indexOf(h['API-Version']) < 0)) return Promise.resolve(err('API_VERSION_REQUIRED', 'A valid API-Version header is required', 400));
    if (S.flags.limit) return Promise.resolve(err('COMPLEXITY_BUDGET_EXHAUSTED', 'Complexity budget exhausted', 429));
    if (S.flags.noSettings && /\bsettings\b/.test(q)) return Promise.resolve(err('GRAPHQL_VALIDATION_FAILED', 'Cannot query field "settings" on type "Column".', 400));
    var out;
    if (/\bme\s*\{/.test(q)) out = res(200, { data: { me: { id: '7', name: 'Board Owner', email: 'owner@acme.test', account: { id: '1', name: 'Acme Co', slug: 'acme' } } } });
    else if (/items_page_by_column_values/.test(q)) {
      if (S.flags.noSearch) return Promise.resolve(res(500, {}));
      var want = String(v.cols[0].column_values[0]).toLowerCase();
      out = res(200, { data: { items_page_by_column_values: { items: S.live(String(v.board)).filter(function (i) { return i.name.toLowerCase() === want; }).map(view) } } });
    }
    else if (/create_item/.test(q)) {
      S.mutations++;
      var key = h['Idempotency-Key'] || '';
      if (key && S.flags.noKeys) return Promise.resolve(err('InvalidIdempotencyKey', 'The idempotency key header is not supported here', 400));
      if (typeof v.values !== 'string') return Promise.resolve(err('JsonParseException', 'column_values must be a JSON string', 400));
      var b1 = S.boards[String(v.board)]; if (!b1) return Promise.resolve(err('InvalidBoardIdException', 'Invalid board id'));
      if (key && S.keys[key]) out = res(200, { data: { create_item: S.keys[key] } });
      else {
        var vals = JSON.parse(v.values), no = validate(b1, vals, v.labels === true);
        if (no) return Promise.resolve(err(no.code, no.message, no.status));
        if (v.group && !b1.groups.filter(function (g) { return g.id === v.group; }).length) return Promise.resolve(err('InvalidArgumentException', 'Group not found'));
        var it = S.item(b1.id, v.group || b1.groups[0].id, v.name, vals); S.creates++;
        var made = { id: it.id, name: it.name, url: 'https://acme.monday.com/boards/' + b1.id + '/pulses/' + it.id };
        if (key) S.keys[key] = made;
        if (S.flags.loseCreate) { S.flags.loseCreate = false; return Promise.reject(new TypeError('fetch failed')); }
        out = res(200, { data: { create_item: made } });
      }
    }
    else if (/change_multiple_column_values/.test(q)) {
      S.mutations++;
      if (S.flags.limitAfter != null && S.flags.limitAfter-- <= 0) return Promise.resolve(err('COMPLEXITY_BUDGET_EXHAUSTED', 'Complexity budget exhausted', 429));
      var item = S.items[String(v.item)], b2 = S.boards[String(v.board)];
      if (!item || !b2) return Promise.resolve(err('ResourceNotFoundException', 'Item not found'));
      if (typeof v.values !== 'string') return Promise.resolve(err('JsonParseException', 'column_values must be a JSON string', 400));
      var vals2 = JSON.parse(v.values), no2 = validate(b2, vals2, v.labels === true);
      if (no2) return Promise.resolve(err(no2.code, no2.message, no2.status));
      put(b2, item, vals2); out = res(200, { data: { change_multiple_column_values: { id: item.id } } });
    }
    else if (/create_update/.test(q)) { S.mutations++; if (S.flags.noUpdates) return Promise.resolve(res(500, {})); S.updates.push({ item: String(v.item), body: v.body }); out = res(200, { data: { create_update: { id: String(++S.seq) } } }); }
    else if (/create_group/.test(q)) {
      S.mutations++;
      var b3 = S.boards[String(v.board)], g = { id: 'grp' + (++S.seq), title: v.name }, at = v.rel ? b3.groups.map(function (x) { return x.id; }).indexOf(v.rel) : -1;
      if (at < 0) b3.groups.unshift(g); else b3.groups.splice(v.how === 'after_at' ? at + 1 : at, 0, g);
      out = res(200, { data: { create_group: g } });
    }
    else if (/create_column/.test(q)) {
      S.mutations++;
      if (S.flags.limitColumnsAfter != null && S.flags.limitColumnsAfter-- <= 0) return Promise.resolve(err('COMPLEXITY_BUDGET_EXHAUSTED', 'Complexity budget exhausted', 429));
      var b4 = S.boards[String(v.board)], col = { id: v.type + '_' + (++S.seq), title: v.title, type: v.type };
      if (v.type === 'status') col.settings = { labels: [{ id: 0, label: 'Working on it' }, { id: 1, label: 'Done' }, { id: 2, label: 'Stuck' }] };
      if (v.type === 'dropdown') col.settings = { labels: [] };
      b4.columns.push(col); out = res(200, { data: { create_column: { id: col.id, title: col.title } } });
    }
    else if (/boards\s*\(ids/.test(q)) { var bb = S.boards[String(v.ids[0])]; out = res(200, { data: { boards: bb ? [plain(bb)] : [] } }); }
    else if (/items\s*\(ids/.test(q)) { var ii = S.items[String(v.ids[0])]; out = res(200, { data: { items: ii ? [view(ii)] : [] } }); }
    else out = err('GRAPHQL_PARSE_FAILED', 'unknown operation', 400);
    return Promise.resolve(out);
  };
  return S;
}
/* a board built from the pipeline's own list: every group, every column, every label */
var BOARD_ID = '9100200300';
function templateBoard(S, over) {
  over = over || {};
  var groups = Object.keys(Q.BOARD.groups).map(function (k) { return { id: 'g_' + k, title: Q.BOARD.groups[k] }; }), n = 0;
  var columns = Q.BOARD.columns.filter(function (c) { return c.type !== 'name' && (over.omit || []).indexOf(c.title) < 0; }).map(function (c) {
    var type = (over.retype || {})[c.title] || c.type, col = { id: type + '_' + (++n), title: (over.retitle || {})[c.title] || c.title, type: type };
    if (type === 'status' || type === 'dropdown') col.settings = { labels: ((over.relabel || {})[c.title] || c.labels || []).map(function (l, i) { return { id: i + 1, label: l }; }) };
    return col;
  });
  return S.board(BOARD_ID, 'Site Pipeline', groups, columns);
}
function studyRow(over) { var q = Q.judge(BF.judgeInput(over)); return { q: q, row: { item: q.crm.item, group: q.crm.group, columns: plain(q.crm.columns) } }; }
function refusedBy(fn) { try { fn(); return ''; } catch (e) { return e.message || 'refused'; } }

/* ── A. the mapping, pure ─────────────────────────────────────────────────── */
var ST = studyRow(), ROW = ST.row;
ok('a title is matched without case, spacing or punctuation', M.norm('G1: Fire hydrant (<=400 ft)') === 'g1 fire hydrant 400 ft' && M.norm('  g1 - FIRE hydrant <= 400 FT ') === 'g1 fire hydrant 400 ft');
ok('a board is named by its address or its number', plain(M.boardRef('https://acme.monday.com/boards/9100200300/views/7')).id === '9100200300' && M.boardRef('9100200300').id === '9100200300' && M.boardRef('https://acme.monday.com/boards/9100200300').account === 'acme');
ok('and by nothing else', M.boardRef('http://acme.monday.com/boards/9100200300') === null && M.boardRef('https://evil.example/boards/9100200300') === null && M.boardRef('my board') === null);
ok('a token is held to its shape', M.tokenOk(TOKEN) && !M.tokenOk('short') && !M.tokenOk('a token with spaces in it that is long enough to pass on length alone') && !M.tokenOk(null));
ok('the API version follows the date', M.versionAt(Date.UTC(2026, 11, 27)) === '2026-10' && M.versionAt(Date.UTC(2027, 0, 10)) === '2026-10' && M.versionAt(Date.UTC(2027, 1, 1)) === '2027-01' && M.versionAt(Date.UTC(2027, 3, 5)) === '2027-01' && M.versionBefore('2027-01') === '2026-10');
var cleaned = M.clean(ROW);
ok('the study\'s own row is clean', cleaned.columns.length === ROW.columns.length && cleaned.item === ROW.item && cleaned.columns.length >= 35);
function tampered(fn) { var r = plain(ROW); fn(r); return refusedBy(function () { M.clean(r); }); }
ok('a title that is not on the list is refused', /not a column the study writes/.test(tampered(function (r) { r.columns.push({ column: 'Wire instructions', value: 'x' }); })));
ok('a person\'s column is refused: a rent, a fee, an analyst', ['G1: Annual rent ($/sq ft)', 'FG: Utility first fee ($)', 'G2: Analyst', 'Owner (person)', 'G1: Lease term option'].every(function (t) { return /not a column the study writes/.test(tampered(function (r) { r.columns.push({ column: t, value: 12 }); })); }));
ok('the link column is the door\'s to write', /not a column the study writes/.test(tampered(function (r) { r.columns.push({ column: M.LINK_COLUMN, value: 'https://evil.example' }); })));
ok('a label that is not on the column\'s list is refused', /is not a label/.test(tampered(function (r) { r.columns.filter(function (x) { return x.column === 'Go/No-Go status'; })[0].value = 'Approved by the utility'; })));
ok('a number is a finite number', /is not a number/.test(tampered(function (r) { r.columns.filter(function (x) { return x.column === 'MWh'; })[0].value = '8'; })) && /is not a number/.test(tampered(function (r) { r.columns.filter(function (x) { return x.column === 'MWh'; })[0].value = Infinity; })));
ok('a column is given once', /given twice/.test(tampered(function (r) { r.columns.push(plain(r.columns[1])); })));
ok('a position off the map is refused', /valid position/.test(tampered(function (r) { r.columns.filter(function (x) { return x.column === 'Address'; })[0].value.lat = 200; })));
ok('an item needs a name, and a group the pipeline has', /needs a name/.test(tampered(function (r) { r.item = ' '; })) && /Unknown group/.test(tampered(function (r) { r.group = 'paid'; })));
var STATUS_LONG = []; Q.BOARD.columns.forEach(function (c) { if (c.type === 'status') (c.labels || []).forEach(function (l) { if (l.length > M.CAP.statusLabel) STATUS_LONG.push(c.title + ': ' + l); }); });
ok('every status label fits Monday\'s 30 characters', STATUS_LONG.length === 0, STATUS_LONG);
var AMBIG = []; Q.BOARD.columns.forEach(function (c) { (c.labels || []).forEach(function (l) { var others = c.labels.filter(function (o) { return o !== l; }); if (M.matchLabel(others, l)) AMBIG.push(c.title + ': ' + l); }); });
ok('no label of the pipeline can be taken for another on the same column', AMBIG.length === 0, AMBIG);
ok('labels are read from the typed settings, and from the older forms', M.labelsOf({ settings: { labels: [{ id: 1, label: 'Pass' }, { id: 2, label: 'Fail', is_deactivated: true }, { id: 3, label: ' N/A ' }] } }).join('|') === 'Pass|N/A'
  && M.labelsOf({ settings_str: '{"labels":{"0":"Working on it","1":"Done"}}' }).join('|') === 'Working on it|Done' && M.labelsOf({ settings_str: '{"labels":[{"id":1,"name":"IL"}]}' }).join('|') === 'IL' && M.labelsOf({ settings_str: 'not json' }).length === 0);

var S0 = Monday(), IX = M.indexBoard(templateBoard(S0)), P0 = M.plan(IX, cleaned, { link: { url: 'https://portal.acme.test/clearsky-sitefinder.html#crm=x', text: 'Open' } });
function valOf(ix, p, title) { var c = ix.columns[M.norm(title)]; return c ? p.values[c.id] : undefined; }
ok('on a board built from the template every column lands', P0.missing.length === 0 && P0.skipped.length === 0 && P0.newLabels.length === 0 && P0.written.length === cleaned.columns.length + 1, { missing: P0.missing, skipped: P0.skipped, labels: P0.newLabels });
ok('each value takes the shape of its column', plain(valOf(IX, P0, 'Go/No-Go status')).label === 'Conditional Go' && plain(valOf(IX, P0, 'State')).labels.join() === 'IL' && valOf(IX, P0, 'MWh') === '8'
  && typeof valOf(IX, P0, 'Next step').text === 'string' && valOf(IX, P0, 'Address').lat === '41.9' && valOf(IX, P0, 'Address').lng === '-88.4' && /Elburn/.test(valOf(IX, P0, 'Address').address)
  && valOf(IX, P0, M.LINK_COLUMN).url === 'https://portal.acme.test/clearsky-sitefinder.html#crm=x' && valOf(IX, P0, 'Substation') === 'Stand-in TSS');
ok('the item goes to the group its status names', P0.group && P0.group.title === Q.BOARD.groups.g1 && P0.groupWanted === Q.BOARD.groups.g1);
var S1 = Monday(), IX1 = M.indexBoard(templateBoard(S1, { omit: ['PJM zone', 'G1: Fire truck access'], retype: { Substation: 'status', State: 'status', 'Available hosting capacity (MW)': 'text', MWh: 'date', 'G1: Jurisdiction type': 'status' },
  retitle: { 'G1: Fire hydrant (<=400 ft)': 'g1 - fire hydrant <= 400 FT' }, relabel: { 'Go/No-Go status': ['Active / Screening', 'GO', 'CONDITIONAL GO', 'No-Go', 'On Hold'], 'G1: Jurisdiction type': ['Unincorporated County', 'Chicago'], 'G1: Zoning status': ['Not started', 'By-Right'], State: ['IL'] } }));
var P1 = M.plan(IX1, cleaned, {}), skip1 = {}; P1.skipped.forEach(function (x) { skip1[x.column] = x.why; });
ok('a column the board lacks is reported, never forced', P1.missing.indexOf('PJM zone') >= 0 && P1.missing.indexOf('G1: Fire truck access') >= 0 && P1.missing.length === 2, P1.missing);
ok('the board\'s own spelling of a label wins', valOf(IX1, P1, 'Go/No-Go status').label === 'CONDITIONAL GO' && !P1.newLabels.some(function (x) { return x.column === 'Go/No-Go status'; }));
ok('a shorter form of a label on the board is the same label', valOf(IX1, P1, 'G1: Jurisdiction type').label === 'Unincorporated County');
ok('a title is found whatever its punctuation', !!valOf(IX1, P1, 'G1: Fire hydrant (<=400 ft)') && P1.missing.indexOf('G1: Fire hydrant (<=400 ft)') < 0);
ok('a label the board lacks is named, and asked for on that column alone', P1.newLabels.length === 1 && P1.newLabels[0].column === 'G1: Zoning status' && P1.newLabels[0].label === 'Special Use' && P1.labelIds.length === 1);
ok('free text never becomes a status label', /free text/.test(skip1.Substation || '') && valOf(IX1, P1, 'Substation') === undefined);
ok('a listed value goes into whatever the board made the column', valOf(IX1, P1, 'State').label === 'IL' && valOf(IX1, P1, 'Available hosting capacity (MW)') === '3.5' && /date/.test(skip1.MWh || ''));
var P1n = M.plan(IX1, cleaned, { createLabels: false });
ok('with label making off, a missing label skips its column', P1n.newLabels.length === 0 && P1n.skipped.some(function (x) { return x.column === 'G1: Zoning status' && /no label/.test(x.why); }));
var plainBoard = plain(S0.boards[BOARD_ID]); plainBoard.columns.forEach(function (c) { delete c.settings; });
var P2 = M.plan(M.indexBoard(plainBoard), cleaned, {});
ok('a board read without its labels sends each label as given', P2.newLabels.length === 0 && P2.labelIds.length > 10 && P2.skipped.length === 0);
var CMP = M.compare(M.indexBoard({ id: '1', name: 'Bare', groups: [{ id: 'topics', title: 'Group Title' }], columns: [{ id: 'name', title: 'Name', type: 'name' }] }));
ok('a bare board lacks every group and every column', CMP.missingGroups.length === 8 && CMP.missingColumns.length === Q.BOARD.columns.length - 1);
var cellsNow = { column_values: [{ id: 'a', type: 'text', text: '', value: null }, { id: 'b', type: 'text', text: 'typed by a person', value: '"typed by a person"' }, { id: 'c', type: 'numbers', text: '3.5', value: '"3.5"' },
  { id: 'd', type: 'status', text: 'Not started', value: null }, { id: 'e', type: 'long_text', text: '', value: '{"text":""}' }] };
var O = M.ours({ a: 'x', b: 'y', c: '4.2', d: { label: 'Pass' }, e: { text: 'z' }, f: 'new column' }, cellsNow, { c: M.sig('3.5'), b: M.sig('what the last send wrote') });
ok('a later send writes what is empty, and what is still its own', O.blank.sort().join() === 'a,d,e,f' && O.refresh.join() === 'c' && O.kept.join() === 'b' && O.values.b === undefined && O.values.c === '4.2');
ok('with nothing on record, only empty cells are written', M.ours({ b: 'y', c: '4.2' }, cellsNow, null).kept.sort().join() === 'b,c');
ok('what was written is remembered as Monday reads it back', plain(M.sigs(cellsNow, ['a', 'b', 'c'])).b === M.sig('Typed  by a PERSON') && M.sigs(cellsNow, ['a']).a === undefined);
var UB = M.updateBody({ verdict: 'Conditional Go', by: 'Max <script>', at: '2026-12-27T10:00:00Z', reasons: ['a <b> & c'], next: ['Ask the utility'], url: 'javascript:alert(1)' });
ok('the update is escaped, and links only to https', UB.indexOf('<script>') < 0 && UB.indexOf('&lt;b&gt; &amp; c') > 0 && UB.indexOf('javascript:') < 0 && /Conditional Go/.test(UB) && /Nothing here is confirmed/.test(UB));

/* ── B. the client, on the stand-in ───────────────────────────────────────── */
function httpError(st, m) { var e = new Error(m); e.status = st; return e; }
async function refused(p) { try { await p; return null; } catch (e) { return e; } }

async function clientTests() {
  var S = Monday(), b = templateBoard(S), cl = M.client(TOKEN, { fetch: S.fetch, now: Date.UTC(2026, 11, 27) });
  var me = await cl.me();
  var h = S.calls[0].h;
  ok('the token goes bare in Authorization, with the API version', h.Authorization === TOKEN && h['API-Version'] === '2026-10' && h['Content-Type'] === 'application/json' && S.calls[0].url === M.ENDPOINT && me.account.slug === 'acme');
  var seen = await cl.board(BOARD_ID), unseen = await cl.board('1234567');
  ok('a board the token cannot see is null, never an error', seen && seen.id === BOARD_ID && unseen === null);
  var pinned = M.client(TOKEN, { fetch: S.fetch, version: '2026-07' }); await pinned.me();
  ok('a pinned version is the one sent', S.calls[S.calls.length - 1].h['API-Version'] === '2026-07');
  S.flags.versions = ['2026-07'];
  var stepping = M.client(TOKEN, { fetch: S.fetch, now: Date.UTC(2026, 11, 27) }); await stepping.me();
  ok('a version Monday no longer takes is stepped back once', stepping.version() === '2026-07');
  var e1 = await refused(M.client(TOKEN, { fetch: S.fetch, version: '2026-10' }).me());
  ok('a pinned version that is refused is said, not swapped', e1 && e1.status === 502 && /API version 2026-10/.test(e1.message));
  S.flags.versions = null;
  var e2 = await refused(M.client('tk.' + new Array(61).join('b'), { fetch: S.fetch }).me());
  ok('a refused token is said in plain words, without the token', e2 && e2.status === 401 && /did not accept the token/.test(e2.message) && e2.message.indexOf('bbbb') < 0);
  S.flags.limit = true; var e3 = await refused(cl.me()); S.flags.limit = false;
  ok('a limit is a limit', e3 && e3.status === 429 && /limiting/.test(e3.message));
  S.flags.hang = true; var e4 = await refused(M.client(TOKEN, { fetch: S.fetch, timeoutMs: 30 }).me()); S.flags.hang = false;
  ok('no answer in time is said, and marked unknown', e4 && e4.status === 504 && e4.unknown === true);
  S.flags.noSettings = true; var plainB = await cl.board(BOARD_ID); S.flags.noSettings = false;
  ok('a version without typed settings still reads the board', plainB && plainB.columns.length === b.columns.length && plainB.columns[0].settings === undefined);

  var ix = M.indexBoard(b), p = M.plan(ix, cleaned, {});
  var made = await cl.make(BOARD_ID, p.group.id, cleaned.item, p.values, p.labelIds, M.uuidOf('k1'));
  var create = S.calls.filter(function (c) { return /create_item/.test(c.q); })[0];
  ok('an item is made with its values as one JSON string, in its group', made.item && made.failed.length === 0 && made.wrote.length === p.written.length && typeof create.v.values === 'string' && create.v.labels === false && S.items[made.item.id].group === 'g_g1');
  ok('the request carries a key in the shape of a UUID', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(create.h['Idempotency-Key']));
  var again = await cl.make(BOARD_ID, p.group.id, cleaned.item, p.values, p.labelIds, M.uuidOf('k1'));
  ok('the same key is the same item, never a second', again.item.id === made.item.id && S.creates === 1);
  S.flags.noKeys = true; var nokey = await cl.make(BOARD_ID, p.group.id, 'Another site', p.values, p.labelIds, M.uuidOf('k2')); S.flags.noKeys = false;
  ok('a key Monday will not take is dropped and the item still made', nokey.item && S.creates === 2);

  /* one column Monday refuses never loses the row */
  var mwh = ix.columns[M.norm('MWh')].id;
  S.flags.rejectColumn = mwh;
  var partial = await cl.make(BOARD_ID, p.group.id, 'Third site', p.values, p.labelIds, '');
  ok('a refused value: the item is made and the other columns written', partial.item && partial.failed.length === 1 && partial.failed[0].id === mwh && partial.wrote.length === p.written.length - 1 && /invalid value/.test(partial.failed[0].why), partial.failed);
  var it3 = S.items[partial.item.id];
  var w2 = await cl.write(BOARD_ID, it3.id, { [mwh]: '9', [ix.columns[M.norm('City')].id]: 'Geneva' }, []);
  ok('the same on a write to an item that exists', w2.wrote.length === 1 && w2.failed.length === 1 && S.cell(it3, 'City') === 'Geneva');
  S.flags.rejectColumn = null;
  /* the right to make a label is asked only where a label is missing */
  var S2 = Monday(), b2 = templateBoard(S2, { relabel: { 'G1: Zoning status': ['Not started'] } }), ix2 = M.indexBoard(b2), p2 = M.plan(ix2, cleaned, {}), cl2 = M.client(TOKEN, { fetch: S2.fetch });
  S2.flags.noLabelRight = true;
  var held = await cl2.make(BOARD_ID, p2.group.id, cleaned.item, p2.values, p2.labelIds, '');
  ok('without the right to add a label, that column alone is refused', held.item && held.failed.length === 1 && held.failed[0].id === ix2.columns[M.norm('G1: Zoning status')].id && /not allowed/.test(held.failed[0].why) && held.wrote.length === p2.written.length - 1);
  S2.flags.noLabelRight = false;
  var S3 = Monday(), b3 = templateBoard(S3, { relabel: { 'G1: Zoning status': ['Not started'] } }), p3 = M.plan(M.indexBoard(b3), cleaned, {}), cl3 = M.client(TOKEN, { fetch: S3.fetch });
  var withLabel = await cl3.make(BOARD_ID, p3.group.id, cleaned.item, p3.values, p3.labelIds, '');
  ok('with it, the label is made on first use', withLabel.failed.length === 0 && S3.col(BOARD_ID, 'G1: Zoning status').settings.labels.some(function (l) { return l.label === 'Special Use'; }));
  S3.flags.rejectColumn = M.indexBoard(b3).columns[M.norm('City')].id; S3.flags.limitAfter = 4;
  var stopped = await cl3.make(BOARD_ID, p3.group.id, 'Stopped site', p3.values, p3.labelIds, '');
  ok('once the item exists nothing throws: a stop is said', stopped.item && /limiting/.test(stopped.stopped) && S3.live(BOARD_ID).length === 2);
  var found = await cl3.byName(BOARD_ID, cleaned.item.toUpperCase());
  ok('an item is found by its name', found.length === 1 && found[0].id === withLabel.item.id);
}

/* ── C. the door ──────────────────────────────────────────────────────────── */
var DB, AUTH, ADMINS, ENTITLED, MON;
var OWNER = { uid: 'u1', email: 'Olive@acme.test', orgId: 'acme.test', staff: false, claims: { name: 'Olive Owner', email_verified: true } };
var MEMBER = { uid: 'u2', email: 'max@acme.test', orgId: 'acme.test', staff: false, claims: { name: 'Max Member', email_verified: true } };
var UNVERIFIED = { uid: 'u3', email: 'una@acme.test', orgId: 'acme.test', staff: false, claims: {} };
var VIEWER = { uid: 'u4', email: 'vic@acme.test', orgId: 'acme.test', staff: false, claims: { email_verified: true } };
var OUTSIDER = { uid: 'u9', email: 'eve@other.test', orgId: 'other.test', staff: false, claims: { email_verified: true } };
var STAFF = { uid: 's1', email: 'sam@clearsky-usa.com', orgId: 'clearsky-usa.com', staff: true, claims: { email_verified: true } };
var SITE_ID = 'site:41.9,-88.4', SITE_DOC = 'sites/acme.test__s1', CONN = 'integrations/site_tracker/orgs/acme.test', ITEM_DOC = CONN + '/items/acme.test__s1';
FD.mock('../api/_lib/admin.js', { handler: function (fn) { return fn; }, httpError: httpError, authenticate: function () { return Promise.resolve(plain(AUTH)); }, db: function () { return DB; },
  safeOrg: function (s) { return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(String(s || '')) ? String(s) : ''; }, canActInOrg: function (c, org) { return Promise.resolve(!!c.staff || c.orgId === org); },
  clientAdmin: function (c) { return Promise.resolve(ADMINS.indexOf(c.uid) >= 0); } });
FD.mock('../api/site-score.js', { _helpers: { entitle: function () { if (!ENTITLED) throw httpError(403, 'The Site Finder is not on your plan'); return Promise.resolve(true); } } });
FD.mock('../api/_lib/embed.js', { rateLimit: function () {} });
var api = require(path.join(ROOT, 'api/site-tracker.js'));
function reset(board) {
  DB = new FD.DB(); AUTH = OWNER; ADMINS = ['u1']; ENTITLED = true; MON = Monday(); global.fetch = MON.fetch; delete process.env.TRACKER_SEAL_KEY; delete process.env.MONDAY_API_VERSION;
  if (board !== false) templateBoard(MON, board || {});
  DB.seed('omega_orgs/acme.test', { status: 'active', domains: ['acme.clearskyomega.com'] });
  DB.seed('omega_orgs/acme.test/members/u4', { role: 'viewer', status: 'active' });
  DB.seed(SITE_DOC, { orgId: 'acme.test', siteId: SITE_ID, saved: true, status: 'target', address: '1 Main St', city: 'Elburn', crm: { stage: 'predev' }, repEmail: 'max@acme.test', activity: [{ ts: 5, by: 'max@acme.test', name: 'Max', kind: 'note', t: 'Called the owner' }] });
}
function call(body, as, opts) { if (as) AUTH = as; opts = opts || {}; return api({ method: opts.method || 'POST', headers: opts.headers || { origin: 'https://portal.acme.test' }, body: body, query: body }, {}); }
function connectNow(as) { return call({ action: 'connect', token: TOKEN, board: 'https://acme.monday.com/boards/' + BOARD_ID }, as || OWNER); }
function sendNow(as, row, more) { return call(Object.assign({ action: 'send', siteId: SITE_ID, row: row || ROW, verdict: { reasons: ST.q.verdict.reasons, next: ST.q.verdict.next }, host: 'portal.acme.test' }, more || {}), as || MEMBER); }
function site() { return DB.data.get(SITE_DOC); }
function trackerLog() { return (site().activity || []).filter(function (a) { return a.kind === 'tracker'; }); }

async function doorTests() {
  /* C1. nothing connected */
  reset();
  var st = await call({}, MEMBER, { method: 'GET' });
  ok('with no board connected the page is told so', st.tracker.connected === false && st.can.send === true && st.can.connect === false);
  ok('an owner may connect', (await call({}, OWNER, { method: 'GET' })).can.connect === true);
  var e = await refused(sendNow(MEMBER));
  ok('a send with no board is refused in plain words', e && e.status === 409 && /No board is connected/.test(e.message));

  /* C2. connect */
  e = await refused(connectNow(MEMBER));
  ok('a member does not connect a board', e && e.status === 403);
  e = await refused(call({ action: 'connect', token: 'hello', board: BOARD_ID }, OWNER));
  ok('a token is held to its shape before it is tried', e && e.status === 400 && MON.calls.length === 0);
  e = await refused(call({ action: 'connect', token: TOKEN, board: 'the pipeline board' }, OWNER));
  ok('a board is an address or a number', e && e.status === 400 && MON.calls.length === 0);
  e = await refused(call({ action: 'connect', token: 'tk.' + new Array(61).join('z'), board: BOARD_ID }, OWNER));
  ok('a token Monday refuses is the board\'s problem, not the person\'s sign-in', e && e.status === 409 && /did not accept the token/.test(e.message) && !DB.data.has(CONN));
  e = await refused(call({ action: 'connect', token: TOKEN, board: '777777777' }, OWNER));
  ok('a board the token cannot see is said', e && e.status === 404 && /cannot see board 777777777/.test(e.message));
  var con = await connectNow(OWNER), stored = DB.data.get(CONN);
  ok('the connection is kept where no browser reads', stored && stored.token === TOKEN && stored.boardId === BOARD_ID && stored.connectedBy === 'olive@acme.test' && stored.account === 'acme');
  ok('the token never comes back out', JSON.stringify(con).indexOf(TOKEN) < 0 && con.tracker.connected === true && con.tracker.board.name === 'Site Pipeline' && con.board.ready === true);
  st = await call({}, MEMBER, { method: 'GET' });
  ok('status names the board and who connected it, never the token', st.tracker.connected && st.tracker.by === 'olive@acme.test' && JSON.stringify(st).indexOf(TOKEN) < 0);
  var audits = []; DB.data.forEach(function (v, k) { if (k.indexOf('omega_audit/') === 0) audits.push(v); });
  ok('connecting is audited', audits.length === 1 && audits[0].action === 'site-tracker-connected' && audits[0].by === 'olive@acme.test' && JSON.stringify(audits).indexOf(TOKEN) < 0);

  /* C3. preview, then the first send */
  var before = MON.mutations, pv = await call({ action: 'preview', siteId: SITE_ID, row: ROW, host: 'portal.acme.test' }, MEMBER);
  ok('a preview says what would be written and writes nothing', pv.item === ROW.item && pv.status === 'Conditional Go' && pv.write.length === ROW.columns.length + 1 && pv.missing.length === 0 && pv.existing === null && pv.group.onBoard && MON.mutations === before);
  var sent = await sendNow(MEMBER), items = MON.live(BOARD_ID), it = items[0];
  ok('an approved site becomes ONE item, in the group its status names', items.length === 1 && it.name === ROW.item && it.group === 'g_g1' && sent.item.created === true && sent.item.id === it.id && /pulses/.test(sent.item.url));
  ok('with the study\'s answers in the board\'s columns', MON.cell(it, 'Go/No-Go status').label === 'Conditional Go' && MON.cell(it, 'Available hosting capacity (MW)') === '3.5' && MON.cell(it, 'G1: Utility capacity map').label === 'Pass'
    && MON.cell(it, 'G1: Jurisdiction type').labels[0] === 'Unincorporated County (5-12024)' && MON.cell(it, 'Address').lat === '41.9' && /JULIE|pre-application/.test(MON.cell(it, 'Next step').text));
  ok('and a link back to the site, on the host the person is on', MON.cell(it, M.LINK_COLUMN).url === 'https://portal.acme.test/clearsky-sitefinder.html#crm=' + encodeURIComponent(SITE_ID));
  ok('the reading goes on the item\'s thread', MON.updates.length === 1 && MON.updates[0].item === it.id && /Conditional Go/.test(MON.updates[0].body) && /Sent by Max Member/.test(MON.updates[0].body) && sent.commented === true);
  var rec = DB.data.get(ITEM_DOC), s1 = site();
  ok('which item is the site\'s is kept beside the connection', rec && rec.itemId === it.id && rec.boardId === BOARD_ID && rec.sending === undefined && rec.sends === 1 && rec.made === 1 && Object.keys(rec.wrote).length >= 30);
  ok('the site carries a copy to show, and its log says who sent it', s1.tracker.itemId === it.id && /monday\.com/.test(s1.tracker.url) && s1.tracker.status === 'Conditional Go' && trackerLog().length === 1 && trackerLog()[0].by === 'max@acme.test' && /Approved and sent to Monday/.test(trackerLog()[0].t) && s1.activity.length === 2);
  ok('the pipeline\'s stage is a person\'s and was not moved', s1.crm.stage === 'predev' && s1.repEmail === 'max@acme.test' && s1.status === 'target');
  ok('the answer says what happened', sent.ok && sent.filled === ROW.columns.length + 1 && sent.failed.length === 0 && /Approved and sent to Monday/.test(sent.note));

  /* C4. sent again: one item, a person's entries stand, what is still ours follows the new reading */
  var zoning = MON.col(BOARD_ID, 'G1: Zoning status'), contact = MON.col(BOARD_ID, 'Contact');
  it.cells[zoning.id] = { raw: { label: 'By-Right' }, text: 'By-Right' }; it.cells[contact.id] = { raw: 'Pat, 555-0100', text: 'Pat, 555-0100' }; it.group = 'g_lease';
  var ST2 = studyRow({ power: Object.assign({}, BF.POWER, { storageKw: 4200 }) });
  var re = await sendNow(OWNER, ST2.row);
  ok('a second send never makes a second item', MON.live(BOARD_ID).length === 1 && MON.creates === 1 && re.item.created === false && re.item.id === it.id);
  ok('what a person picked or typed stands', MON.cell(it, 'G1: Zoning status').label === 'By-Right' && MON.cell(it, 'Contact') === 'Pat, 555-0100' && re.kept >= 1);
  ok('what the last send left follows the new reading', MON.cell(it, 'Available hosting capacity (MW)') === '4.2' && re.updated >= 1);
  ok('the group a person moved it to is theirs', it.group === 'g_lease');
  ok('the thread and the log say it was sent again', MON.updates.length === 2 && /Sent again/.test(MON.updates[1].body) && trackerLog().length === 2 && /Sent to Monday again/.test(trackerLog()[1].t) && trackerLog()[1].by === 'olive@acme.test' && DB.data.get(ITEM_DOC).sends === 2);
  var pv2 = await call({ action: 'preview', siteId: SITE_ID, row: ROW }, MEMBER);
  ok('a preview of a site already on the board says what it would touch', pv2.existing && pv2.existing.id === it.id && pv2.existing.adopted === false && pv2.existing.kept >= 1 && pv2.existing.keptColumns.indexOf('G1: Zoning status') >= 0);

  /* C5. who may send */
  e = await refused(sendNow(VIEWER)); ok('a viewer does not send', e && e.status === 403 && /viewer/.test(e.message));
  e = await refused(sendNow(UNVERIFIED)); ok('an unverified address does not send', e && e.status === 403 && /Verify your email/.test(e.message));
  e = await refused(call({ action: 'send', siteId: SITE_ID, row: ROW, orgId: 'acme.test' }, OUTSIDER)); ok('nobody outside the workspace sends', e && e.status === 403);
  ENTITLED = false; e = await refused(sendNow(MEMBER)); ENTITLED = true; ok('the Site Finder\'s own plan gate is asked first', e && e.status === 403 && /plan/.test(e.message));
  e = await refused(call({ action: 'send', siteId: 'site:nowhere', row: ROW }, MEMBER)); ok('a site that is not starred is not sent', e && e.status === 404 && /Star the site/.test(e.message));
  var unstarred = await call({ action: 'preview', siteId: 'site:nowhere', row: ROW }, MEMBER);
  ok('but it can be previewed before it is starred', unstarred.starred === false && unstarred.write.length === ROW.columns.length + 1 && pv2.starred === true);
  /* one item is one site's: a second starred site of the same name never takes the first one's item */
  ok('and the preview says the item of that name is another site\'s', unstarred.taken === true && unstarred.existing === null && pv2.taken === false);
  DB.seed('sites/acme.test__s2', { orgId: 'acme.test', siteId: 'site:nowhere', saved: true, address: '1 Main St', activity: [] });
  e = await refused(call({ action: 'send', siteId: 'site:nowhere', row: ROW }, MEMBER));
  ok('a second site never takes over the first one\'s item', e && e.status === 409 && /already the item of another starred site/.test(e.message) && DB.data.get(CONN + '/items/acme.test__s2').sending === undefined && !DB.data.get('sites/acme.test__s2').tracker);
  var other = plain(ROW); other.item = '1 Main St, Elburn (east pad)';
  var second = await call({ action: 'send', siteId: 'site:nowhere', row: other }, MEMBER);
  ok('under another name it gets its own item', second.item.created === true && MON.live(BOARD_ID).length === 2 && DB.data.get('sites/acme.test__s2').tracker.itemId === second.item.id);
  e = await refused(call({ action: 'launch' }, MEMBER)); ok('an unknown action is refused', e && e.status === 400);
  ok('none of the refusals touched the board', MON.live(BOARD_ID).length === 2 && MON.updates.length === 3 && MON.live(BOARD_ID)[0].id === it.id);

  /* C6. a row that is not the study's */
  function bad(fn) { var r = plain(ROW); fn(r); return refused(sendNow(MEMBER, r)); }
  e = await bad(function (r) { r.columns.push({ column: 'G1: Annual rent ($/sq ft)', value: 4 }); }); ok('a rent is never written from a page', e && e.status === 400 && /not a column the study writes/.test(e.message));
  e = await bad(function (r) { r.columns.filter(function (x) { return x.column === 'Go/No-Go status'; })[0].value = 'Go'; }); ok('a plain Go is a person\'s to set on the board', e && e.status === 400 && /no status the study gives/.test(e.message));
  e = await bad(function (r) { r.columns = r.columns.filter(function (x) { return x.column !== 'Go/No-Go status'; }); }); ok('a row with no status is refused', e && e.status === 400);

  /* C7. the group is the status's, never the body's */
  reset(); await connectNow(OWNER);
  var hold = studyRow({ power: Object.assign({}, BF.POWER, { storageKw: 40, loadKw: 40 }) }), lied = plain(hold.row); lied.group = 'g1';
  var nogo = await sendNow(MEMBER, lied);
  ok('a No-Go goes to the hold group whatever the page says', hold.q.verdict.label === 'No-Go' && MON.live(BOARD_ID)[0].group === 'g_hold' && nogo.status === 'No-Go' && /Sent to Monday as No-Go/.test(nogo.note));

  /* C8. the board already has the site, made by hand */
  reset(); await connectNow(OWNER);
  var hand = MON.item(BOARD_ID, 'g_intake', ROW.item.toUpperCase(), {}), city = MON.col(BOARD_ID, 'City'); hand.cells[city.id] = { raw: 'Elburn (per broker)', text: 'Elburn (per broker)' };
  var pv3 = await call({ action: 'preview', siteId: SITE_ID, row: ROW }, MEMBER);
  ok('a preview says the board already has the item', pv3.existing && pv3.existing.adopted === true && pv3.existing.id === hand.id);
  var ad = await sendNow(MEMBER);
  ok('an item made by hand becomes the site\'s, never a second', MON.live(BOARD_ID).length === 1 && MON.creates === 0 && ad.item.adopted === true && ad.item.id === hand.id && DB.data.get(ITEM_DOC).itemId === hand.id);
  ok('its empty columns are filled and its own entries kept', MON.cell(hand, 'City') === 'Elburn (per broker)' && MON.cell(hand, 'Go/No-Go status').label === 'Conditional Go' && hand.group === 'g_intake' && /already had/.test(ad.note));
  reset(); await connectNow(OWNER); MON.item(BOARD_ID, 'g_intake', ROW.item, {}); MON.item(BOARD_ID, 'g_g1', ROW.item, {});
  e = await refused(sendNow(MEMBER));
  ok('two items of that name: nothing is guessed, nothing written', e && e.status === 409 && /already has 2 items/.test(e.message) && MON.creates === 0 && MON.updates.length === 0 && DB.data.get(ITEM_DOC).sending === undefined);

  /* C9. the answer that never came */
  reset(); await connectNow(OWNER); MON.flags.loseCreate = true;
  e = await refused(sendNow(MEMBER));
  ok('an answer that never came is said', e && e.status === 504 && MON.creates === 1 && !site().tracker);
  var claim = DB.data.get(ITEM_DOC);
  ok('and the claim is kept, with the name it was sent under', claim.sending && claim.sending.name === ROW.item && !claim.itemId);
  e = await refused(sendNow(MEMBER)); ok('a second click is told to wait', e && e.status === 409 && /already being sent/.test(e.message) && MON.creates === 1);
  claim.sending.at -= api._helpers.CLAIM_MS + 1000; DB.seed(ITEM_DOC, claim);
  var rec2 = await sendNow(MEMBER);
  ok('the next send finds the item instead of making a second', MON.creates === 1 && MON.live(BOARD_ID).length === 1 && rec2.item.id === MON.live(BOARD_ID)[0].id && DB.data.get(ITEM_DOC).sending === undefined && site().tracker.itemId === rec2.item.id);
  /* …and when the board cannot be searched, nothing is made blind */
  reset(); await connectNow(OWNER); MON.flags.loseCreate = true; await refused(sendNow(MEMBER));
  claim = DB.data.get(ITEM_DOC); claim.sending.at -= api._helpers.CLAIM_MS + 1000; DB.seed(ITEM_DOC, claim); MON.flags.noSearch = true;
  e = await refused(sendNow(MEMBER));
  ok('with the board unsearchable the person is asked to look first', e && e.status === 409 && /did not finish/.test(e.message) && MON.creates === 1 && DB.data.get(ITEM_DOC).sending.name === ROW.item);

  /* C10. Monday says no */
  reset(); await connectNow(OWNER); MON.token = 'tk.' + new Array(61).join('r');
  e = await refused(sendNow(MEMBER));
  ok('a token revoked since is the board\'s to reconnect, and the claim goes back', e && e.status === 409 && /connect the board again/.test(e.message) && DB.data.get(ITEM_DOC).sending === undefined);
  MON.token = TOKEN; delete MON.boards[BOARD_ID];
  e = await refused(sendNow(MEMBER));
  ok('a board that is gone is said', e && e.status === 404 && /can no longer be read/.test(e.message) && DB.data.get(ITEM_DOC).sending === undefined);
  reset(); await connectNow(OWNER); MON.flags.rejectColumn = MON.col(BOARD_ID, 'MWh').id;
  var part = await sendNow(MEMBER);
  ok('one column Monday refuses never loses the row', MON.live(BOARD_ID).length === 1 && part.failed.length === 1 && part.failed[0].column === 'MWh' && /refused 1 column/.test(part.note) && MON.cell(MON.live(BOARD_ID)[0], 'City') === 'Elburn' && site().tracker.itemId === part.item.id);
  reset(); await connectNow(OWNER); MON.flags.noUpdates = true;
  var quiet = await sendNow(MEMBER);
  ok('a thread that fails never fails the send', quiet.ok && quiet.commented === false && MON.live(BOARD_ID).length === 1);

  /* C11. a board that is not the template's */
  reset({ omit: ['PJM zone', 'VPP'], retype: { Substation: 'status' } }); var c2 = await connectNow(OWNER);
  ok('connecting says what the board lacks', c2.board.ready === false && c2.board.missingColumns.join() === 'PJM zone,VPP');
  var rd = await call({ action: 'board' }, MEMBER), muts = MON.mutations;
  ok('anyone who may send can read what the board lacks, and reading writes nothing', rd.board.ready === false && rd.board.missingColumns.join() === 'PJM zone,VPP' && rd.tracker.connected && JSON.stringify(rd).indexOf(TOKEN) < 0 && MON.mutations === muts);
  e = await refused(call({ action: 'board' }, VIEWER)); ok('a viewer does not', e && e.status === 403);
  var odd = await sendNow(MEMBER);
  ok('a send says which columns the board lacks and which it could not hold', odd.missing.sort().join() === 'PJM zone,VPP' && odd.skipped.length === 1 && odd.skipped[0].column === 'Substation' && odd.item.created === true);

  /* C12. the daily cap, and the link's host */
  reset(); await connectNow(OWNER);
  DB.seed(ITEM_DOC, { orgId: 'acme.test', siteId: SITE_ID, kind: 'monday', day: new Date().toISOString().slice(0, 10), count: api._helpers.PER_SITE_DAY });
  e = await refused(sendNow(MEMBER)); ok('a site is sent a dozen times a day at most', e && e.status === 429 && MON.creates === 0);
  ok('staff are not held by it', (await sendNow(STAFF, ROW, { orgId: 'acme.test' })).ok === true);
  reset(); await connectNow(OWNER);
  await call({ action: 'send', siteId: SITE_ID, row: ROW, host: 'evil.example' }, MEMBER, { headers: { origin: 'https://portal.acme.test' } });
  ok('a host the request did not come from is not put on the board', MON.cell(MON.live(BOARD_ID)[0], M.LINK_COLUMN).url.indexOf('https://silmarillion.clearskyomega.com/clearsky-sitefinder.html#crm=') === 0);

  /* C13. setup on a bare board */
  reset(false); MON.board(BOARD_ID, 'New board', [{ id: 'topics', title: 'Group Title' }], [{ id: 'name', title: 'Name', type: 'name' }]);
  var c3 = await connectNow(OWNER);
  ok('a bare board connects and says it is not ready', c3.board.ready === false && c3.board.missingGroups.length === 8);
  e = await refused(call({ action: 'setup' }, MEMBER)); ok('a member does not set the board up', e && e.status === 403);
  var up = await call({ action: 'setup' }, OWNER), bd = MON.boards[BOARD_ID];
  ok('setup adds every group and column the board lacks', up.added.groups.length === 8 && up.added.columns.length === Q.BOARD.columns.length - 1 && up.left === 0 && up.board.ready === true);
  ok('in the pipeline\'s order, with what was there left alone', bd.groups.map(function (g) { return g.title; }).join('|') === Object.keys(Q.BOARD.groups).map(function (k) { return Q.BOARD.groups[k]; }).concat(['Group Title']).join('|')
    && bd.columns.slice(1).map(function (x) { return x.title; }).join('|') === Q.BOARD.columns.filter(function (x) { return x.type !== 'name'; }).map(function (x) { return x.title; }).join('|'));
  var up2 = await call({ action: 'setup' }, OWNER);
  ok('a second setup adds nothing', up2.added.groups.length === 0 && up2.added.columns.length === 0 && /already has every/.test(up2.note));
  var fresh = await sendNow(MEMBER), it4 = MON.live(BOARD_ID)[0];
  ok('a site sent to a board setup made lands whole, its labels made on first use', fresh.item.created && fresh.failed.length === 0 && fresh.missing.length === 0 && MON.cell(it4, 'Go/No-Go status').label === 'Conditional Go' && fresh.newLabels.length > 5
    && MON.col(BOARD_ID, 'Go/No-Go status').settings.labels.some(function (l) { return l.label === 'Conditional Go'; }));
  reset(false); MON.board(BOARD_ID, 'New board', [{ id: 'topics', title: 'Group Title' }], [{ id: 'name', title: 'Name', type: 'name' }]); await connectNow(OWNER); MON.flags.limitColumnsAfter = 5;
  var lim = await call({ action: 'setup' }, OWNER);
  ok('a limit part way keeps what was added and says so', lim.added.columns.length === 5 && lim.left > 0 && /limiting requests/.test(lim.note));

  /* C14. sealed at rest, staff, disconnect */
  reset(); process.env.TRACKER_SEAL_KEY = 'a-seal-key-of-16+chars';
  await connectNow(STAFF.staff ? Object.assign({}, STAFF) : OWNER).catch(function () {});
  var viaStaff = await call({ action: 'connect', token: TOKEN, board: BOARD_ID, orgId: 'acme.test' }, STAFF), sealed = DB.data.get(CONN);
  ok('ClearSky staff may connect a workspace\'s board', viaStaff.tracker.connected && sealed.orgId === 'acme.test' && sealed.connectedBy === 'sam@clearsky-usa.com');
  ok('with a seal key the token is not kept in the clear', sealed.token === undefined && typeof sealed.sealed === 'string' && JSON.stringify(sealed).indexOf(TOKEN) < 0);
  ok('and a send still opens it', (await sendNow(MEMBER)).item.created === true);
  delete process.env.TRACKER_SEAL_KEY;
  e = await refused(sendNow(MEMBER)); ok('without the key the connection is said to need reconnecting', e && e.status === 409 && /Connect the board again/.test(e.message));
  e = await refused(call({ action: 'disconnect' }, MEMBER)); ok('a member does not disconnect', e && e.status === 403);
  var off = await call({ action: 'disconnect' }, OWNER), gone = DB.data.get(CONN);
  ok('disconnecting removes the token and keeps what was tracked', off.tracker.connected === false && gone.token === undefined && gone.sealed === undefined && gone.lastBoardId === BOARD_ID && !!DB.data.get(ITEM_DOC) && !!site().tracker);
  e = await refused(sendNow(MEMBER)); ok('after which nothing is sent', e && e.status === 409 && /No board is connected/.test(e.message));
}

clientTests().then(doorTests).then(function () {
  console.log('tsitetracker: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}, function (e) { console.log('tsitetracker: threw', e && e.stack || e); process.exit(1); });
