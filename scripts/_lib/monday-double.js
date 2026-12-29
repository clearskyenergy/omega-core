/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   monday-double.js — ONE stand-in Monday.com for the tests and the render checks of the site tracker
   (api/_lib/monday.js, api/site-tracker.js, the Site Finder's "Approve and send to Monday").

   An in-memory account with boards, groups, columns, items and updates, answering the GraphQL operations the tracker
   sends the way Monday's published API answers them: the token and the API-Version header are checked, a write is all
   or nothing (one wrong value refuses the whole call), a label that is not on a status column is refused unless the
   call asks for labels to be made, an Idempotency-Key replays its first answer, and errors come back as HTTP 200 with
   `errors[].extensions.code`. `flags` break one thing at a time (a hung connection, a rate limit, a lost answer).
   Nothing here reaches the network and nothing here is a real board: `templateBoard` builds one from the pipeline's own
   list (bess-qualification.js BOARD), every group, column and label. */
'use strict';
var path = require('path'), ROOT = path.join(__dirname, '..', '..');
var Q = require(path.join(ROOT, 'api/_lib/bess-qualification.js'));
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

module.exports = { Monday: Monday, templateBoard: templateBoard, TOKEN: TOKEN, BOARD_ID: BOARD_ID };
