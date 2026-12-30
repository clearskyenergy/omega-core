#!/usr/bin/env node
/* scripts/land-screen.js — which parcels are worth a landman's call, by one rule.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   Thomas, 2026-12-22: "a landman department ... identify all large parcels
   of land in the pjm territory that i can put bess on for this voltus
   contract and to find the owners and secure a lease agreement with them
   it needs to ahve land in areas by substations". The Land desk (jarvis
   agents/office/land.md) runs this every run; a person can run it by hand.
   It reads the desk's candidate sheet (one row per parcel, every fact with
   its source) and the contract's terms, and writes a ranked table.

   The terms are a FILE (work/land/voltus-terms.json, never committed): the
   zones the contract buys in, the largest battery per site, how long site
   control must run per zone, the caps when they are filled in. A
   counterparty's agreement is confidential, so none of it is in this
   repository; the rule and the words are (scripts/_lib/land-screen.js).

   The desk's own screening assumptions ride in the same file under `screen`,
   and every output says they are assumptions. One is asked only when it is
   there: `screen.minUsableAcres` (Thomas, 2026-12-29: "... finds parcles that
   has at least .25 acre of usable land ..."), read against the sheet's
   usableAcres, which the power check measures with --space. The lot-size
   screen (`screen.minAcres`) is another rule and is still applied beside it.

   What it does NOT do, on purpose: it calls nobody and reads nothing off
   the network, never writes to Firestore, never judges interconnection
   capacity, and never calls a parcel "qualified".

     node scripts/land-screen.js --candidates work/land/candidates.csv --terms work/land/voltus-terms.json [--out work/land]
     node scripts/land-screen.js --template      # print the candidate sheet's header row

   Output: <out>/screen.csv, screen.json, summary.md. Offline. */
'use strict';
var fs = require('fs'), path = require('path');
var LS = require('./_lib/land-screen');
function arg(k, d) { var i = process.argv.indexOf(k); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; }
if (process.argv.indexOf('--template') >= 0) { process.stdout.write(LS.IN_COLUMNS.join(',') + '\n'); process.exit(0); }
var CAND = arg('--candidates'), TERMS = arg('--terms'), OUT = arg('--out', 'work/land');
if (!CAND || !fs.existsSync(CAND)) { console.error('--candidates <candidates.csv> is required (see --template)'); process.exit(2); }
if (!TERMS || !fs.existsSync(TERMS)) { console.error('--terms <terms.json> is required: the contract\'s zones, per-site maximum and lease dates are never in the repository'); process.exit(2); }
var terms; try { terms = JSON.parse(fs.readFileSync(TERMS, 'utf8')); } catch (e) { console.error('terms file is not JSON: ' + e.message); process.exit(2); }
var res = LS.screen(LS.parseCsv(fs.readFileSync(CAND, 'utf8')), terms);
res.at = new Date().toISOString();   /* when this screen ran: the land book says it beside the count */
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'screen.csv'), LS.toCsv(res.rows));
fs.writeFileSync(path.join(OUT, 'screen.json'), JSON.stringify(res, null, 2));
var md = LS.summary(res);
fs.writeFileSync(path.join(OUT, 'summary.md'), md);
process.stdout.write(md);
