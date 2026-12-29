/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   monday.js — a site's row, written to a workspace's own Monday.com board (2026-12-27).

   Tommy: "from the site finder we would do the feasibility study and then this data would be sent to Monday and we
   could if we approve a site send it to Monday and track it and it would input all this data".

   This file is the client and the mapping, nothing else: api/site-tracker.js is the door (who may connect a board,
   who may send, what is kept on the site).

   THE BOARD IS MATCHED BY TITLE, NEVER BY ID. bess-qualification.js BOARD is the ONE list of the pipeline's columns,
   groups and labels. A workspace builds its board in Monday (or lets `setup` add what is missing), and each column is
   found on the live board by its title, read without case, spacing or punctuation ("G1: Fire hydrant (<=400 ft)" is
   "g1 fire hydrant 400 ft"). The value is then written in the shape of the column's ACTUAL type on that board, so a
   board that made "Substation" a long text, or "State" a status, still takes the row. A column the board does not
   have is REPORTED and skipped; a value the column's type cannot hold is reported and skipped; nothing is forced.

   WHAT MAY BE WRITTEN is decided before anything leaves: `clean()` holds a row to the board's own list (a title on
   the list, not a person's column, a label on the column's own label list, a finite number, text inside its cap). The
   row is the browser's copy of the study's answer, so this allowlist is what keeps a page from writing anything else
   to a customer's board, and it is why no column here can carry a price: the columns that would are a person's.

   A LATER SEND NEVER OVERWRITES A PERSON. An item is made once. Sent again, a column is written only when it is
   still EMPTY, or when it still holds exactly what the last send left there (`ours`, by a short hash of Monday's own
   text for the cell, read back after each send). Anything a person typed, picked or changed stands, the group a
   person moved the item to is left alone, and the new reading goes on the item's thread as an update.

   ONE COLUMN MONDAY REFUSES NEVER LOSES THE ROW. Monday fails a whole write when one value in it is wrong for its
   column. When that happens the item is made (or kept) and the columns are written one at a time, so every column
   the board takes is written and each one it refuses is reported with Monday's own words.

   The token is the workspace's own (a Monday API token), handed in by the door and never logged, echoed or stored
   here. Every call is one POST to Monday's GraphQL endpoint through an injected `fetch`, so the tests run on a
   double (scripts/tests/tsitetracker.js) and nothing here reaches a network on its own.

   THE API AS READ ON 2026-12-27 (Monday's own published client and schema, and its documentation; NOT yet run
   against a live account from here): an `API-Version` header is REQUIRED, versions are quarterly, a column's labels
   are in its typed `settings` (`settings_str` is deprecated), an error is HTTP 200 with `errors[].extensions.code`,
   a refused token is HTTP 401 and a limit HTTP 429. `versionAt()` names the version by the date, so the client does
   not stop working when a pinned version is retired; MONDAY_API_VERSION (Vercel) pins one when that is wanted. */
'use strict';

var crypto = require('crypto');
var Q = require('./bess-qualification.js');

var ENDPOINT = 'https://api.monday.com/v2';
var TIMEOUT_MS = 15000;
var CAP = { text: 1900, long_text: 1900, name: 250, update: 9000, url: 1900, statusLabel: 30 };   /* under Monday's own limits, so a cut is ours and said */

function str(v, n) { return v == null ? '' : String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, n || 300); }
function num(v) { var x = Number(v); return v == null || v === '' || typeof v === 'boolean' || !isFinite(x) ? null : x; }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
/* a title as a key: case, spacing and punctuation do not tell two columns apart */
function norm(t) { return String(t == null ? '' : t).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }

/* Monday's versions are quarterly (01, 04, 07, 10) and each becomes the CURRENT one a few weeks into its quarter.
   The one sent is the quarter's own once it is 30 days old, else the quarter before: always current or newly in
   maintenance, never a release candidate and never a retired one. */
var QUARTERS = ['01', '04', '07', '10'];
function versionAt(now) {
  var d = new Date(now || Date.now()), y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3);
  if (d.getTime() - Date.UTC(y, q * 3, 1) < 30 * 86400000) { q -= 1; if (q < 0) { q = 3; y -= 1; } }
  return y + '-' + QUARTERS[q];
}
function versionBefore(v) { var m = /^(\d{4})-(\d{2})$/.exec(v || ''); if (!m) return ''; var y = +m[1], q = QUARTERS.indexOf(m[2]) - 1; if (q < 0) { q = 3; y -= 1; } return y + '-' + QUARTERS[q]; }

/* Monday's column types under the names its API has used for them */
var TYPE = { color: 'status', status: 'status', 'long-text': 'long_text', long_text: 'long_text', numeric: 'numbers', numbers: 'numbers', text: 'text', dropdown: 'dropdown', date: 'date', link: 'link',
  location: 'location', email: 'email', phone: 'phone', name: 'name', 'multiple-person': 'people', people: 'people', person: 'people', boolean: 'checkbox', checkbox: 'checkbox' };
function typeOf(t) { return TYPE[String(t || '').toLowerCase()] || String(t || '').toLowerCase(); }

/* "https://acme.monday.com/boards/1234567890/views/1" or "1234567890" → { id, account } */
function boardRef(v) {
  var s = str(v, 400), m = /^https:\/\/([a-z0-9-]{1,60})\.monday\.com\/boards\/(\d{5,20})(?:[/?#]|$)/i.exec(s);
  if (m) return { id: m[2], account: m[1].toLowerCase() };
  if (/^\d{5,20}$/.test(s)) return { id: s, account: '' };
  return null;
}
/* a Monday API token is a long opaque string: held to its shape so a pasted sentence or a URL is refused before it is tried */
function tokenOk(t) { return typeof t === 'string' && /^[A-Za-z0-9._~+/=-]{40,1200}$/.test(t.trim()); }
/* a key in the shape of a UUID, from any text (Monday's Idempotency-Key header) */
function uuidOf(s) { var h = crypto.createHash('sha256').update(String(s)).digest('hex'); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-' + '89ab'[parseInt(h[16], 16) % 4] + h.slice(17, 20) + '-' + h.slice(20, 32); }

/* ── the allowlist ────────────────────────────────────────────────────────── */
var BY_TITLE = {}; Q.BOARD.columns.forEach(function (c) { BY_TITLE[c.title] = c; });
var GROUP_KEYS = Object.keys(Q.BOARD.groups);
var LINK_COLUMN = 'Site Folder / ClearSky Link';

/* row: { item, group, columns: [{ column, value }] } → the same, held to the board's own list. Throws on what is not
   on it: a browser sends this, and a customer's board takes only what the study could have written. */
function clean(row) {
  if (!row || typeof row !== 'object') throw new Error('No row to send');
  var item = str(row.item, CAP.name), group = String(row.group || '');
  if (item.length < 2) throw new Error('The item needs a name');
  if (GROUP_KEYS.indexOf(group) < 0) throw new Error('Unknown group');
  if (!Array.isArray(row.columns) || row.columns.length > Q.BOARD.columns.length) throw new Error('Unknown columns');
  var seen = {}, out = [];
  row.columns.forEach(function (x) {
    var title = x && typeof x.column === 'string' ? x.column : '', def = BY_TITLE[title], v = x ? x.value : null;
    if (!def || def.skip || def.type === 'name' || def.type === 'people' || title === LINK_COLUMN) throw new Error('"' + str(title, 60) + '" is not a column the study writes');
    if (seen[title]) throw new Error('"' + title + '" is given twice'); seen[title] = 1;
    if (def.type === 'status' || def.type === 'dropdown') {
      if (typeof v !== 'string' || (def.labels || []).indexOf(v) < 0) throw new Error('"' + str(v, 40) + '" is not a label of ' + title);
    } else if (def.type === 'numbers') {
      if (typeof v !== 'number' || !isFinite(v) || Math.abs(v) > 1e9) throw new Error(title + ' is not a number');
    } else if (def.type === 'location') {
      if (v && typeof v === 'object') {
        var lat = num(v.lat), lng = num(v.lng);
        if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error('The address has no valid position');
        v = { lat: lat, lng: lng, address: str(v.address, 300) };
      } else if (typeof v === 'string' && str(v, 300)) v = str(v, 300);
      else throw new Error('The address is empty');
    } else if (def.type === 'date') {
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(title + ' is not a date');
    } else {
      if (typeof v !== 'string' || !str(v, 10)) throw new Error(title + ' is empty');
      v = String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').slice(0, def.type === 'long_text' ? CAP.long_text : 300);
    }
    out.push({ column: title, value: v });
  });
  return { item: item, group: group, columns: out };
}

/* ── the live board ───────────────────────────────────────────────────────── */
/* the labels a status or dropdown column holds: the typed settings (an array of { id, label }); the older string
   form (an object by index, or [{ id, name }]) is read too */
function labelsOf(col) {
  var s = col.settings != null ? col.settings : col.settings_str;
  if (typeof s === 'string') { try { s = JSON.parse(s || '{}'); } catch (e) { s = null; } }
  var L = s && s.labels, out = [];
  if (Array.isArray(L)) L.forEach(function (x) { if (x && typeof x === 'object' && x.is_deactivated) return; var n = x && typeof x === 'object' ? (x.label != null ? x.label : x.name) : x; if (typeof n === 'string' && n.trim()) out.push(n.trim()); });
  else if (L && typeof L === 'object') Object.keys(L).forEach(function (k) { if (typeof L[k] === 'string' && L[k].trim()) out.push(L[k].trim()); });
  return out;
}
/* the board as the door needs it: its groups (in the board's order) and columns by normalised title.
   `labelsRead` is false when the board was read without its settings: a label is then sent as given and Monday decides. */
function indexBoard(board) {
  var cols = {}, groups = {}, order = [];
  (board.columns || []).forEach(function (c) { if (!c || c.archived) return; var k = norm(c.title); if (k && !cols[k]) cols[k] = { id: String(c.id), title: String(c.title), type: typeOf(c.type), labels: labelsOf(c), labelsRead: c.settings != null || c.settings_str != null }; });
  (board.groups || []).forEach(function (g) { if (!g || g.archived || g.deleted) return; var k = norm(g.title); if (k && !groups[k]) { groups[k] = { id: String(g.id), title: String(g.title) }; order.push(groups[k]); } });
  return { id: String(board.id), name: str(board.name, 200), url: str(board.url, 400), columns: cols, groups: groups, groupOrder: order };
}
function writable(type) { return /^(text|long_text|numbers|status|dropdown|date|link|location|email|phone)$/.test(type); }
/* what the pipeline's own list asks of a board, against what it has */
function compare(ix) {
  var missingColumns = [], missingGroups = [], odd = [];
  Q.BOARD.columns.forEach(function (c) {
    if (c.type === 'name') return;
    var have = ix.columns[norm(c.title)];
    if (!have) missingColumns.push({ title: c.title, type: c.type });
    else if (!c.skip && c.type !== 'people' && !writable(have.type)) odd.push({ title: c.title, type: have.type });
  });
  GROUP_KEYS.forEach(function (k) { if (!ix.groups[norm(Q.BOARD.groups[k])]) missingGroups.push({ key: k, title: Q.BOARD.groups[k] }); });
  return { missingColumns: missingColumns, missingGroups: missingGroups, unwritable: odd };
}
/* the board's own label for the one wanted: the same words, or the ONE label that is its longer or shorter form
   ("Unincorporated County" for "Unincorporated County (5-12024)"); a short word is never matched by its start */
function matchLabel(labels, want) {
  var w = norm(want), same = labels.filter(function (l) { return norm(l) === w; });
  if (same.length) return same[0];
  var near = labels.filter(function (l) { var n = norm(l), a = n.length < w.length ? n : w, b = n.length < w.length ? w : n; return a.length >= 10 && b.indexOf(a + ' ') === 0; });
  return near.length === 1 ? near[0] : null;
}

/* one value, in the shape the column's ACTUAL type takes; { skip: why } when it cannot hold it.
   `def` is the pipeline's own definition of the column (its type decides whether the value is one of a fixed list). */
function shape(have, v, def) {
  var t = have.type, listed = !!def && (def.type === 'status' || def.type === 'dropdown');
  var text = v && typeof v === 'object' ? str(v.address || v.url || v.text, CAP.text) : typeof v === 'number' ? String(v) : str(v, CAP.long_text);
  if (t === 'text') return { value: text.slice(0, CAP.text) };
  if (t === 'long_text') return { value: { text: text } };
  if (t === 'numbers') { var n = num(v); return n == null ? { skip: 'the board\'s column is a number and this is not' } : { value: String(n) }; }
  if (t === 'status' || t === 'dropdown') {
    if (!text) return { skip: 'nothing to set' };
    /* free text never becomes a label: every site would add one */
    if (!listed) return { skip: 'the board\'s column is a ' + t + ' and the study\'s value is free text' };
    if (t === 'status' && text.length > CAP.statusLabel && !matchLabel(have.labels, text)) return { skip: 'a status label holds ' + CAP.statusLabel + ' characters and "' + text + '" is longer: shorten the label on the board, or make the column a dropdown' };
    return { value: t === 'status' ? { label: text } : { labels: [text] }, label: text };
  }
  if (t === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(text) ? { value: { date: text } } : { skip: 'the board\'s column is a date and this is not' };
  if (t === 'link') { var u = v && typeof v === 'object' ? str(v.url, CAP.url) : text; return /^https:\/\/[^\s]+$/.test(u) ? { value: { url: u, text: v && typeof v === 'object' && str(v.text, 120) || u } } : { skip: 'the board\'s column is a link and this is not' }; }
  if (t === 'location') {
    if (v && typeof v === 'object' && num(v.lat) != null && num(v.lng) != null) return { value: { lat: String(num(v.lat)), lng: String(num(v.lng)), address: str(v.address, 300) || (num(v.lat).toFixed(5) + ', ' + num(v.lng).toFixed(5)) } };
    return { skip: 'the board\'s column is a map location and the site has no position on file' };
  }
  if (t === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? { value: { email: text, text: text } } : { skip: 'not an email address' };
  if (t === 'phone') { var d = (/^\s*\+/.test(text) ? '+' : '') + text.replace(/\D/g, ''); return d.replace(/\D/g, '').length >= 7 ? { value: { phone: d, countryShortName: 'US' } } : { skip: 'not a phone number' }; }
  return { skip: 'the board\'s column is a ' + (t || 'type') + ' the study does not write' };
}

/* PURE: a cleaned row against a live board → what to send and what could not be.
   opts: { link: { url, text } for the site's link column, createLabels } */
function plan(ix, row, opts) {
  opts = opts || {};
  var values = {}, written = [], missing = [], skipped = [], newLabels = [], labelIds = [];
  var cols = row.columns.slice();
  if (opts.link && opts.link.url) cols.push({ column: LINK_COLUMN, value: opts.link });
  cols.forEach(function (x) {
    var have = ix.columns[norm(x.column)];
    if (!have) { missing.push(x.column); return; }
    var s = shape(have, x.value, BY_TITLE[x.column]);
    if (s.skip) { skipped.push({ column: x.column, why: s.skip }); return; }
    if (s.label != null) {
      /* the board's own spelling of the label wins, so "Conditional GO" on the board is not a second label */
      var own = matchLabel(have.labels, s.label);
      if (own) s.value = have.type === 'status' ? { label: own } : { labels: [own] };
      else if (!have.labelsRead) labelIds.push(have.id);   /* the labels were not read: sent as given, made if missing */
      else if (opts.createLabels === false) { skipped.push({ column: x.column, why: 'the board\'s column has no label "' + s.label + '"' }); return; }
      else { newLabels.push({ column: x.column, label: s.label }); labelIds.push(have.id); }
    }
    values[have.id] = s.value; written.push({ column: x.column, id: have.id, type: have.type });
  });
  var want = Q.BOARD.groups[row.group], g = ix.groups[norm(want)] || null;
  return { values: values, written: written, missing: missing, skipped: skipped, newLabels: newLabels, labelIds: labelIds, group: g, groupWanted: want };
}

/* ── what is still ours on an item ────────────────────────────────────────── */
function valueEmpty(v) { return v == null || v === '' || v === 'null' || v === '{}' || v === '""'; }
/* a cell nobody has filled: no value, or (for the plain types) a value whose text is empty */
function isBlank(c) { return !c || valueEmpty(c.value) || (!str(c.text, 5) && /^(text|long_text|numbers|status|dropdown|date|email|phone)$/.test(typeOf(c.type))); }
function sig(text) { return crypto.createHash('sha256').update(String(text == null ? '' : text).replace(/\s+/g, ' ').trim().toLowerCase()).digest('hex').slice(0, 16); }
function cells(item) { var by = {}; (item && item.column_values || []).forEach(function (c) { if (c && c.id != null) by[String(c.id)] = c; }); return by; }
/* PURE: of a plan's values, the ones this send may write: the cell is empty (`blank`), or it still holds what the
   last send left (`refresh`). Everything else is a person's and is kept. `wrote` is { columnId: sig } from that send. */
function ours(values, item, wrote) {
  var by = cells(item), out = { values: {}, blank: [], refresh: [], kept: [] };
  Object.keys(values).forEach(function (id) {
    var c = by[id];
    if (isBlank(c)) { out.values[id] = values[id]; out.blank.push(id); }
    else if (wrote && wrote[id] && wrote[id] === sig(c.text)) { out.values[id] = values[id]; out.refresh.push(id); }
    else out.kept.push(id);
  });
  return out;
}
/* PURE: Monday's own text for the cells just written, hashed: what `ours` compares the next send against */
function sigs(item, ids) { var by = cells(item), out = {}; (ids || []).forEach(function (id) { var c = by[id]; if (c && !valueEmpty(c.value) && str(c.text, 5)) out[id] = sig(c.text); }); return out; }

/* PURE: the update (the item's thread) a send leaves. Monday renders a small set of HTML. */
function updateBody(o) {
  var L = ['<p><strong>' + esc(o.title || 'Battery Feasibility 0 study') + '</strong>: ' + esc(o.verdict || '') + '</p>'];
  if (o.by) L.push('<p>Sent by ' + esc(o.by) + (o.at ? ' on ' + esc(String(o.at).slice(0, 10)) : '') + (o.again ? '. Sent again: only columns that were empty, or still held what the last send left, were written. Nothing a person entered was changed.' : '.') + '</p>');
  if ((o.reasons || []).length) L.push('<ul>' + o.reasons.slice(0, 6).map(function (r) { return '<li>' + esc(str(r, 500)) + '</li>'; }).join('') + '</ul>');
  if ((o.next || []).length) L.push('<p><strong>Next</strong></p><ul>' + o.next.slice(0, 6).map(function (r) { return '<li>' + esc(str(r, 400)) + '</li>'; }).join('') + '</ul>');
  if (o.url && /^https:\/\//.test(o.url)) L.push('<p><a href="' + esc(o.url) + '">Open the site</a></p>');
  L.push('<p>A screen from public data and the utility\'s published map. Nothing here is confirmed by the utility or the authority.</p>');
  /* what a source's licence asks to be said with its facts (api/_lib/osm.js): the caller's own record's words, the
     address written out. Kept whole: a credit cut short by the cap is no credit, so it is placed before the cut. */
  var tail = (o.credits || []).slice(0, 3).map(function (c) { return '<p>' + esc(str(c, 300)) + '</p>'; }).join('');
  return L.join('').slice(0, Math.max(0, CAP.update - tail.length)) + tail;
}

/* ── the wire ─────────────────────────────────────────────────────────────── */
var ITEM_FIELDS = 'id name state url group { id title } column_values { id type text value }';
var GQL = {
  me: 'query { me { id name email account { id name slug } } }',
  board: 'query ($ids: [ID!]) { boards (ids: $ids) { id name state url groups { id title archived deleted } columns { id title type settings } } }',
  /* the same board with nothing a version might not carry: asked only when the first is refused as a query */
  boardPlain: 'query ($ids: [ID!]) { boards (ids: $ids) { id name groups { id title } columns { id title type } } }',
  item: 'query ($ids: [ID!]) { items (ids: $ids) { ' + ITEM_FIELDS + ' } }',
  byName: 'query ($board: ID!, $cols: [ItemsPageByColumnValuesQuery!]) { items_page_by_column_values (limit: 5, board_id: $board, columns: $cols) { items { ' + ITEM_FIELDS + ' } } }',
  create: 'mutation ($board: ID!, $group: String, $name: String!, $values: JSON, $labels: Boolean) { create_item (board_id: $board, group_id: $group, item_name: $name, column_values: $values, create_labels_if_missing: $labels) { id name url } }',
  change: 'mutation ($board: ID!, $item: ID!, $values: JSON!, $labels: Boolean) { change_multiple_column_values (board_id: $board, item_id: $item, column_values: $values, create_labels_if_missing: $labels) { id } }',
  update: 'mutation ($item: ID!, $body: String!) { create_update (item_id: $item, body: $body) { id } }',
  group: 'mutation ($board: ID!, $name: String!, $rel: String, $how: PositionRelative) { create_group (board_id: $board, group_name: $name, relative_to: $rel, position_relative_method: $how) { id title } }',
  groupPlain: 'mutation ($board: ID!, $name: String!) { create_group (board_id: $board, group_name: $name) { id title } }',
  column: 'mutation ($board: ID!, $title: String!, $type: ColumnType!) { create_column (board_id: $board, title: $title, column_type: $type) { id title } }'
};
/* an error of this client: `answered` = Monday read the request and said no (nothing was made);
   `unknown` = no answer came, so whether Monday acted is not known */
function fail(status, message, code, more) { var e = new Error(message); e.status = status; e.monday = code || ''; Object.keys(more || {}).forEach(function (k) { e[k] = more[k]; }); return e; }
/* Monday refused a VALUE (a label, a number, a column id), not the request */
function isValueError(e) { return !!e && /^(ColumnValueException|InvalidColumnIdException|InvalidArgumentException|CorrectedValueException)$/.test(e.monday || ''); }
function isQueryError(e) { return !!e && (/GRAPHQL_VALIDATION_FAILED|GRAPHQL_PARSE_FAILED|undefinedField|argumentNotAccepted/i.test(e.monday || '') || /cannot query field|doesn't exist on type|unknown argument|field .* doesn.t exist|isn't a defined input type|unknown type/i.test(e.message || '')); }
/* said no to what was sent, so the rest of a row can still be tried column by column */
function isRefusal(e) { return !!e && e.answered === true; }

/* deps: { fetch, version (an API-Version to pin; else the date decides), now, timeoutMs } */
function client(token, deps) {
  deps = deps || {};
  var f = deps.fetch || (typeof fetch === 'function' ? fetch : null), ms = deps.timeoutMs || TIMEOUT_MS;
  var pinned = /^\d{4}-\d{2}$/.test(deps.version || ''), version = pinned ? deps.version : versionAt(deps.now), stepped = false;
  if (!f) throw fail(500, 'No HTTP client');
  function once(query, variables, extra) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, ms) : null;
    var headers = { 'Content-Type': 'application/json', Authorization: token, 'API-Version': version };
    Object.keys(extra || {}).forEach(function (k) { headers[k] = extra[k]; });
    return Promise.resolve().then(function () { return f(ENDPOINT, { method: 'POST', headers: headers, body: JSON.stringify({ query: query, variables: variables || {} }), signal: ctl ? ctl.signal : undefined, redirect: 'error' }); })
      .then(function (r) {
        return Promise.resolve(r.text()).then(function (t) {
          var j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
          var first = j && Array.isArray(j.errors) && j.errors.length ? j.errors[0] : null, http = r.status;
          var code = str(first && first.extensions && first.extensions.code || j && j.error_code || '', 80);
          var msg = str(first && first.message || j && (j.error_message || (typeof j.errors === 'string' ? j.errors : '')) || '', 300);
          if (http === 401 || /^(UNAUTHENTICATED|Unauthorized|NotAuthenticated)$/i.test(code) || /not authenticated|unauthenticated|invalid (api )?token/i.test(msg)) throw fail(401, 'Monday did not accept the token. It may have been revoked or regenerated: connect the board again.', code || 'unauthorized');
          if (/API_VERSION/i.test(code)) throw fail(502, 'Monday does not accept API version ' + version + '. ClearSky sets another (MONDAY_API_VERSION).', code, { versionRefused: true });
          if (http === 429 || /COMPLEXITY|RATE.?LIMIT|maxConcurrencyExceeded|Rate Limit Exceeded/i.test(code)) throw fail(429, 'Monday is limiting requests for this account. Wait a minute and try again.', code || 'rate');
          if (http === 409 || code === 'IDEMPOTENCY_CONFLICT') throw fail(409, 'Monday is still working on the same request. Give it a minute.', code || 'conflict', { unknown: true });
          if (/idempotency/i.test(code + ' ' + msg)) throw fail(400, 'Monday answered: ' + (msg || code), code, { idempotency: true });
          if (http === 403 || /UserUnauthorizedException/i.test(code)) throw fail(403, 'The token\'s user is not allowed to do that on this board' + (msg ? ' (Monday: ' + msg + ')' : '') + '.', code || 'forbidden', { answered: true });
          if (first || (j && (j.error_code || j.error_message))) throw fail(http >= 400 && http < 500 ? http : 502, 'Monday answered: ' + (msg || code || 'an error'), code, { answered: true });
          if (!r.ok || !j || !j.data) throw fail(502, 'Monday did not answer (HTTP ' + http + ').', '', { unknown: true });
          return j.data;
        });
      })
      .then(function (d) { if (timer) clearTimeout(timer); return d; }, function (e) {
        if (timer) clearTimeout(timer);
        if (e && e.status) throw e;
        throw fail(504, e && e.name === 'AbortError' ? 'Monday did not answer in time.' : 'Monday could not be reached.', '', { unknown: true });
      });
  }
  /* a version Monday no longer takes is stepped back once (the quarter before), unless one was pinned */
  function gql(query, variables, extra) {
    return once(query, variables, extra).catch(function (e) {
      if (!e.versionRefused || pinned || stepped) throw e;
      stepped = true; version = versionBefore(version);
      return once(query, variables, extra);
    });
  }
  function boardOf(d, id) { var b = (d.boards || [])[0]; return b && String(b.id) === String(id) && b.state !== 'deleted' ? b : null; }
  function live(it) { return !!it && it.state !== 'deleted' && it.state !== 'archived'; }
  var api = {
    version: function () { return version; },
    me: function () { return gql(GQL.me).then(function (d) { var m = d.me || {}, a = m.account || {}; return { id: str(m.id, 40), name: str(m.name, 120), email: str(m.email, 200), account: { id: str(a.id, 40), name: str(a.name, 160), slug: str(a.slug, 80).toLowerCase() } }; }); },
    /* → the board, or null when this token cannot see it */
    board: function (id) {
      return gql(GQL.board, { ids: [String(id)] }).then(function (d) { return boardOf(d, id); }, function (e) {
        if (/InvalidBoardIdException|ResourceNotFoundException/.test(e.monday || '')) return null;
        if (!isQueryError(e)) throw e;
        return gql(GQL.boardPlain, { ids: [String(id)] }).then(function (d) { return boardOf(d, id); });
      });
    },
    item: function (id) { return gql(GQL.item, { ids: [String(id)] }).then(function (d) { var it = (d.items || [])[0]; return live(it) ? it : null; }, function (e) { if (/ResourceNotFoundException|InvalidItemIdException/.test(e.monday || '')) return null; throw e; }); },
    /* the live items on the board with exactly this name (Monday matches the whole value, without case) */
    byName: function (board, name) {
      return gql(GQL.byName, { board: String(board), cols: [{ column_id: 'name', column_values: [name] }] })
        .then(function (d) { var p = d.items_page_by_column_values || {}; return (p.items || []).filter(function (it) { return live(it) && norm(it.name) === norm(name); }); });
    },
    /* `key` makes a repeat of the SAME request answer with the first one's item instead of a second item;
       a key Monday will not take is dropped and the item made without it */
    createItem: function (board, group, name, values, labels, key) {
      var vars = { board: String(board), group: group || null, name: name, values: JSON.stringify(values || {}), labels: labels === true };
      function go(k) { return gql(GQL.create, vars, k ? { 'Idempotency-Key': k } : null).then(function (d) { return d.create_item; }); }
      return go(key).catch(function (e) { if (key && e.idempotency) return go(''); throw e; });
    },
    change: function (board, item, values, labels) { return gql(GQL.change, { board: String(board), item: String(item), values: JSON.stringify(values), labels: labels === true }).then(function (d) { return d.change_multiple_column_values; }); },
    update: function (item, body) { return gql(GQL.update, { item: String(item), body: body }).then(function (d) { return d.create_update; }); },
    /* `after` / `before`: the id of the group this one goes next to, so the pipeline reads top to bottom */
    createGroup: function (board, name, where) {
      where = where || {};
      var rel = where.after || where.before || null;
      if (!rel) return gql(GQL.groupPlain, { board: String(board), name: name }).then(function (d) { return d.create_group; });
      return gql(GQL.group, { board: String(board), name: name, rel: String(rel), how: where.after ? 'after_at' : 'before_at' }).then(function (d) { return d.create_group; }, function (e) {
        if (!isQueryError(e)) throw e;
        return gql(GQL.groupPlain, { board: String(board), name: name }).then(function (d) { return d.create_group; });
      });
    },
    createColumn: function (board, title, type) { return gql(GQL.column, { board: String(board), title: title, type: type }).then(function (d) { return d.create_column; }); }
  };
  /* values onto an item: all at once, and when Monday says no, one column at a time so the rest still land.
     `labelIds`: the columns whose label may have to be made (asked for only there: it needs the right to change the
     board). → { wrote: [ids], failed: [{ id, why }] } */
  api.write = function (board, item, values, labelIds, oneByOne) {
    var ids = Object.keys(values), need = {}; (labelIds || []).forEach(function (id) { need[id] = 1; });
    if (!ids.length) return Promise.resolve({ wrote: [], failed: [] });
    function each() {
      var out = { wrote: [], failed: [] }, same = 0, last = '';
      return ids.reduce(function (p, id) {
        return p.then(function () {
          var one = {}; one[id] = values[id];
          return api.change(board, item, one, !!need[id]).then(function () { out.wrote.push(id); }, function (e) {
            if (!isRefusal(e)) throw e;
            out.failed.push({ id: id, why: e.message });
            /* the same refusal three times running with nothing written is the board's answer, not a value's */
            if (!isValueError(e)) { same = last === e.message ? same + 1 : 1; last = e.message; if (same >= 3 && !out.wrote.length) throw e; }
          });
        });
      }, Promise.resolve()).then(function () { return out; });
    }
    if (oneByOne || ids.length === 1) return each();
    return api.change(board, item, values, ids.some(function (id) { return need[id]; })).then(function () { return { wrote: ids, failed: [] }; }, function (e) { if (!isRefusal(e)) throw e; return each(); });
  };
  /* a new item with its values. A refused value makes the item bare and writes the columns one at a time; once the
     item exists nothing here throws, so the caller always learns of it. → { item, wrote, failed, stopped } */
  api.make = function (board, group, name, values, labelIds, key) {
    var ids = Object.keys(values);
    return api.createItem(board, group, name, values, (labelIds || []).length > 0, key).then(function (it) { return { item: it, wrote: ids, failed: [], stopped: '' }; }, function (e) {
      if (!isRefusal(e) || !ids.length) throw e;
      return api.createItem(board, group, name, {}, false, key ? uuidOf(key + ':bare') : '').then(function (it) {
        if (!it || !it.id) return { item: it, wrote: [], failed: [], stopped: '' };
        return api.write(board, it.id, values, labelIds, true).then(function (w) { return { item: it, wrote: w.wrote, failed: w.failed, stopped: '' }; }, function (e2) { return { item: it, wrote: [], failed: [], stopped: e2.message || 'the columns could not be written' }; });
      });
    });
  };
  return api;
}
/* where an item is, when Monday's own answer carries no address */
function itemUrl(account, board, item) { return account && board && item ? 'https://' + account + '.monday.com/boards/' + board + '/pulses/' + item : ''; }

module.exports = { ENDPOINT: ENDPOINT, CAP: CAP, GQL: GQL, LINK_COLUMN: LINK_COLUMN, versionAt: versionAt, versionBefore: versionBefore, norm: norm, typeOf: typeOf, boardRef: boardRef, tokenOk: tokenOk, uuidOf: uuidOf,
  clean: clean, labelsOf: labelsOf, indexBoard: indexBoard, compare: compare, writable: writable, matchLabel: matchLabel, shape: shape, plan: plan, isBlank: isBlank, sig: sig, ours: ours, sigs: sigs,
  updateBody: updateBody, client: client, itemUrl: itemUrl, isValueError: isValueError, isQueryError: isQueryError, isRefusal: isRefusal };
