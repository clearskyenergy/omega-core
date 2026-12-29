#!/usr/bin/env node
/* scripts/land-book.js — read and write the land book (the pipeline behind Mission Control's Landman tab).
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   The rule is scripts/_lib/land-book.js. This reads <dir>/screen.json (the
   screen's output) and <dir>/book.jsonl (the log), and appends ONE line per
   change. It never rewrites the log, calls nobody and is offline. What the
   rule refuses is refused here with the reason, exit 3.

   Who is writing is the environment's to say, never an argument: the Land
   desk writes as the desk; `LAND_BOOK_BY=thomas` (Mission Control's brain,
   or Thomas at his own terminal) may set the three stages that are his.
   And those three are not kept in the desk's log at all: they live in the
   APPROVALS file (--approvals), which sits outside the desk's folder. A line
   in book.jsonl that claims one of Thomas's stages is ignored and counted,
   whoever it says wrote it, so an approval is never a line a desk can write.

     node scripts/land-book.js --dir work/land [--terms work/inputs/voltus-terms.json] [--approvals work/inputs/approvals.jsonl] --json | --summary
     node scripts/land-book.js --dir work/land --id <parcel> --stage contacted --note "Letter mailed 5 Jan"
     node scripts/land-book.js --dir work/land --id <parcel> --next "Call back" --due 2027-01-12
     node scripts/land-book.js --dir work/land --id <parcel> --contact call --note "Spoke with the owner's son"
     node scripts/land-book.js --dir work/land --id <parcel> --lease-kind option --lease-through 2099-05-31 --lease-doc "Drive: Mill Rd option v2"
     node scripts/land-book.js --dir work/land --id <parcel> --check <item> [--undo] --note "section 4.2" */
'use strict';
var fs = require('fs'), path = require('path');
var LB = require('./_lib/land-book');
function arg(argv, k, d) { var i = argv.indexOf(k); return i >= 0 && argv[i + 1] != null && String(argv[i + 1]).indexOf('--') !== 0 ? argv[i + 1] : d; }
function has(argv, k) { return argv.indexOf(k) >= 0; }
function readJson(p, d) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } }
function readLog(p) {
  var out = [], bad = 0, raw = ''; try { raw = fs.readFileSync(p, 'utf8'); } catch (e) { return { events: out, bad: 0 }; }
  raw.split('\n').forEach(function (l) { if (!l.trim()) return; try { out.push(JSON.parse(l)); } catch (e) { bad++; } });
  return { events: out, bad: bad };
}

/* → { code, out } ; code 0 ok, 2 usage, 3 refused */
function main(argv, env, now) {
  var dir = arg(argv, '--dir'), termsPath = arg(argv, '--terms');
  if (!dir) return { code: 2, out: '--dir <the land folder> is required\n' };
  var by = String(env && env.LAND_BOOK_BY || '').toLowerCase() === 'thomas' ? 'thomas' : 'desk';
  var screen = readJson(path.join(dir, 'screen.json'), { rows: [], zones: [] }), terms = termsPath ? readJson(termsPath, {}) : {};
  var logPath = path.join(dir, 'book.jsonl'), raw = readLog(logPath), at = now || new Date().toISOString();
  var apprPath = arg(argv, '--approvals', ''), appr = apprPath ? readLog(apprPath) : { events: [], bad: 0 };
  var HIS = {}; LB.STAGES.forEach(function (x) { if (x.who === 'thomas') HIS[x.key] = true; });
  function his(e) { return e && e.type === 'stage' && HIS[e.stage]; }
  var claimed = raw.events.filter(his).length;
  var log = { bad: raw.bad + appr.bad, events: raw.events.filter(function (e) { return !his(e); }).concat(appr.events.filter(his).map(function (e) { return Object.assign({}, e, { by: 'thomas' }); })) };
  log.events = log.events.map(function (e, i) { return { e: e, i: i }; }).sort(function (a, b) { return String(a.e.at || '').localeCompare(String(b.e.at || '')) || a.i - b.i; }).map(function (x) { return x.e; });
  var id = arg(argv, '--id', ''), note = arg(argv, '--note', '');
  var events = [];
  if (has(argv, '--stage')) events.push({ type: 'stage', stage: arg(argv, '--stage', ''), note: note });
  if (has(argv, '--next')) events.push({ type: 'next', text: arg(argv, '--next', ''), due: arg(argv, '--due', '') });
  if (has(argv, '--contact')) events.push({ type: 'contact', channel: arg(argv, '--contact', ''), text: note });
  var lease = {}, anyLease = false;
  if (has(argv, '--lease-kind')) { lease.kind = arg(argv, '--lease-kind', ''); anyLease = true; }
  if (has(argv, '--lease-through')) { lease.termThrough = arg(argv, '--lease-through', ''); anyLease = true; }
  if (has(argv, '--lease-doc')) { lease.doc = arg(argv, '--lease-doc', ''); anyLease = true; }
  if (has(argv, '--check')) { lease.check = { key: arg(argv, '--check', ''), done: !has(argv, '--undo'), note: note }; anyLease = true; }
  if (anyLease) { lease.type = 'lease'; events.push(lease); }
  if (!events.length && note && id) events.push({ type: 'note', text: note });

  if (events.length) {
    if (!id) return { code: 2, out: '--id <parcel> is required to change the book\n' };
    var row = (screen.rows || []).filter(function (r) { return String(r.id) === id; })[0] || null, written = [];
    for (var i = 0; i < events.length; i++) {
      var e = events[i]; e.id = id; e.at = at; e.by = by;
      if (e.type === 'stage' && row) e.snap = LB.snapOf(row);
      var state = LB.reduce(log.events).parcels[id] || null, verdict = LB.judge(e, { state: state, row: row, terms: terms, by: by });
      if (!verdict.ok) return { code: 3, out: 'REFUSED: ' + verdict.why + '\n' + (written.length ? 'Written before that: ' + written.join('; ') + '\n' : '') };
      if (his(e)) {
        if (!apprPath) return { code: 3, out: 'REFUSED: Thomas\'s stages are kept in the approvals file: pass --approvals <file>\n' };
        fs.mkdirSync(path.dirname(apprPath), { recursive: true }); fs.appendFileSync(apprPath, JSON.stringify(e) + '\n');
      } else { fs.mkdirSync(dir, { recursive: true }); fs.appendFileSync(logPath, JSON.stringify(e) + '\n'); }
      log.events.push(e);
      written.push(e.type + (e.stage ? ' ' + e.stage : ''));
    }
    if (!has(argv, '--json')) return { code: 0, out: 'Recorded for ' + id + ': ' + written.join('; ') + '\n' };
  }
  var v = LB.view(screen, log.events, terms, at); v.by = by; v.badLines = log.bad; v.dir = dir; v.screenAt = screen.at || '';
  v.claimed = claimed;   /* lines in the desk's log that claimed one of Thomas's stages: ignored */
  try { v.screenFileAt = fs.statSync(path.join(dir, 'screen.json')).mtime.toISOString(); } catch (e) { v.screenFileAt = ''; }
  if (!v.screenAt) v.screenAt = v.screenFileAt;   /* a screen written before it stamped itself: its file's own time */
  if (has(argv, '--summary')) { var md = LB.summary(v); try { fs.writeFileSync(path.join(dir, 'pipeline.md'), md); } catch (e) { /* read-only folder: still print */ } return { code: 0, out: md }; }
  return { code: 0, out: JSON.stringify(v) + '\n' };
}
module.exports = { main: main };
if (require.main === module) { var r = main(process.argv.slice(2), process.env); process.exitCode = r.code; process.stdout.write(r.out); } /* never process.exit(): it cuts a piped answer off at the pipe buffer (131,072 bytes), and a book of 100 parcels is past it */
