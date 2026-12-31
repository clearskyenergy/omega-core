#!/usr/bin/env node
/* ============================================================================
   build-platform-manifest.js — what OMEGA is actually made of.

   Walks the repo root, reads each tool's own <title>, and writes
   assets/platform.json. The dashboard draws its platform map from this, so
   the map is generated from the codebase rather than typed out beside it —
   a hand-kept list of your own product is a list that is wrong within a
   fortnight.

   Areas are assigned from a small prefix table. A file that matches nothing
   lands in "other" and SHOWS there, rather than being dropped: a tool missing
   from the map is worse than one filed under the wrong heading.

       node scripts/build-platform-manifest.js
   © 2025-2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var execSync = require('child_process').execSync;

var ROOT = path.join(__dirname, '..');
var OUT = path.join(ROOT, 'assets', 'platform.json');

/* Not tools: the shell, the gate, and the twin's own two surfaces.

   cameras.html is in the repo but is not part of the product either — it is
   one person's Ring wall, not something a tenant is ever gated into. Listing
   it on the OMEGA map would put it in front of every reader of that map and
   imply it ships with the platform. */
var SKIP = ['mission.html', 'jarvis.html', 'login.html', 'index.html',
            'start.html', '404.html', 'cameras.html',
            /* pages a customer or the public lands on, not tools anybody opens from a map */
            'terms.html', 'quickbooks-disconnected.html', 'quote.html', 'proposal.html',
            'doom-hologram.html'];

/* ONLY WHAT IS ACTUALLY IN THE REPO.

   Reading the directory picks up anything sitting in the working tree — a
   scratch copy, a download, a file from another project — and puts it on the
   map of OMEGA as though it were part of the product. Ask git instead: the
   manifest then lists what omega-core CONTAINS, not what happens to be on
   this laptop. */
function trackedHtml() {
  var out = execSync('git ls-files -- "*.html"', { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n')
    .map(function (f) { return f.trim(); })
    .filter(Boolean)
    /* Root only. /tenants, /admin, /console and /shells are extensions and
       shells, not tools on the marketplace. */
    .filter(function (f) { return f.indexOf('/') === -1; });
}

var AREAS = [
  ['Design',    ['editor', 'omega-prime', 'ClearSky_Enlarged', 'permit', 'stencil']],
  ['Siting',    ['sitefinder', 'grid-atlas', 'comed', 'site-discovery', 'site-optimizer', 'greenfield', 'screening', 'fiber']],
  ['Sizing',    ['battery-sizer', 'compute-power', 'edge-fund', 'conductor', 'power-flow', 'interconnection', 'bess-iso', 'bess-grid-sizing', 'datacenter-compute']],
  ['Economics', ['cost-estimator', 'proforma', 'valuestack', 'ev-cost', 'apartment-bess', 'degradation', 'vpp-', 'investment', 'financing', 'branded-report']],
  /* agreement.html: the signing page of a site host agreement sent out from a drawing, a document that goes to a counterparty */
  /* client.html: a ClearSky client's own onboarding page (made on Mission Control's Clients screen) */
  ['Sell',      ['sales-proposal', 'proposal', 'marketplace', 'quote', 'rfq', 'offerings', 'spatco', 'orders', 'agreement', 'client']],
  ['Operate',   ['om-console', 'field-service', 'fleet', 'sla-', 'owner-reporting', 'site-lifecycle', 'ev-closeout']],
  /* before Admin: logic-admin.html is Omega Logic's, and "admin" would take it */
  ['Omega Logic', ['omega-logic', 'logic-', 'po-inbox', 'customer-po', 'customer-start']],
  ['Workspace', ['workspace', 'portfolio', 'site-crm', 'jda', 'jd-workspace']],
  ['Admin',     ['intake', 'projects', 'account', 'admin', 'tenant', 'user-', 'whitelabel']]
];

function areaOf(file) {
  var f = file.toLowerCase();
  for (var i = 0; i < AREAS.length; i++) {
    var hits = AREAS[i][1];
    for (var j = 0; j < hits.length; j++) {
      if (f.indexOf(hits[j].toLowerCase()) !== -1) return AREAS[i][0];
    }
  }
  return 'Other';
}

/* WHAT A TOOL IS CALLED ON THE MAP, WHERE ITS <title> DOES NOT SAY.

   A title is written for a browser tab. Some carry a sample address, some the
   name of the page they sit inside, and two say the same words as their
   neighbour, so on a list they read as mistakes (Thomas, 2026-12-29, of the
   Index: "this is a little sloppy still"). Keep this short: a tool whose
   title is right needs no line here. */
var NAMES = {
  'account-settings.html': 'Account settings (OMEGA Signal)',
  'branded-report.html': 'Branded report',
  'edge-fund-power-calculator.html': 'Edge Fund Power Calculator',
  'fiber-data-review.html': 'U.S. Fiber Evidence',
  'portfolio.html': 'Portfolio & Assets',
  'screening.html': 'Screening',
  'site-crm.html': 'Site record',
  'usa-fiber-map.html': 'USA Fiber Map',
  'workspace-v2.html': 'Omega Workspace (v2)'
};

function titleOf(src, file) {
  if (NAMES[file]) return NAMES[file];
  var m = src.slice(0, 8000).match(/<title>([\s\S]*?)<\/title>/i);
  if (!m) return file.replace(/\.html$/, '');
  return m[1]
    .replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/&mdash;/g, '—')
    /* the brand at either end, whatever mark the page put between: a middle dot, a dash, a bar or a full stop */
    .replace(/\s*[·—|.-]+\s*ClearSky(?:[- ]?OMEGA)?\s*$/i, '')
    .replace(/^ClearSky[- ]?(?:OMEGA|CAD)\s*[·—|.-]+\s*/i, '')
    /* Stripping the brand off "ClearSky OMEGA -- Site Map Designer Pro" leaves
       the dash behind, and a tool called "- Site Map Designer Pro" looks like
       a bug because it is one. */
    .replace(/^[\s·—|-]+/, '').replace(/[\s·—|-]+$/, '')
    .replace(/\s+/g, ' ').trim();
}

/* WHEN WAS THIS LAST TOUCHED, AND HOW OFTEN.

   A tool's size tells you how much is in it; its history tells you whether
   anyone still looks after it. A file last pushed in March with two commits
   behind it is a different proposition from one that moved yesterday, and
   that is exactly what you want to know before asking for a change to it. */
function history(file) {
  try {
    var out = execSync(
      'git log -1 --format=%cI%x09%an%x09%s -- ' + JSON.stringify(file),
      { cwd: ROOT, encoding: 'utf8' }).trim();
    if (!out) return {};
    var bits = out.split('\t');
    var n = execSync('git rev-list --count HEAD -- ' + JSON.stringify(file),
      { cwd: ROOT, encoding: 'utf8' }).trim();
    return {
      lastPush: bits[0] || null,
      lastBy: bits[1] || null,
      lastMsg: (bits[2] || '').slice(0, 120),
      commits: Number(n) || 0
    };
  } catch (e) { return {}; }
}

var rows = trackedHtml()
  .filter(function (f) { return SKIP.indexOf(f) === -1; })
  .map(function (f) {
    var p = path.join(ROOT, f);
    var src = fs.readFileSync(p, 'utf8');
    var st = fs.statSync(p);
    return Object.assign(history(f), {
      file: f,
      title: titleOf(src, f),
      area: areaOf(f),
      kb: Math.round(st.size / 1024),
      /* A rough measure of how much is going on in there, which is the thing
         you actually want to know before asking for a change. */
      scripts: (src.match(/<script\b/gi) || []).length,
      lines: src.split('\n').length
    });
  })
  .sort(function (a, b) { return b.kb - a.kb; });

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({
  generatedAt: new Date().toISOString(),
  repo: 'omega-core',
  tools: rows
}, null, 2));

console.log('wrote ' + OUT + '  (' + rows.length + ' tools, all tracked in omega-core)');
var byArea = {};
rows.forEach(function (r) { byArea[r.area] = (byArea[r.area] || 0) + 1; });
Object.keys(byArea).forEach(function (a) { console.log('  ' + a.padEnd(11) + byArea[a]); });
