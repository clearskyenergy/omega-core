/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   The phone app, end to end on fixtures: sign-in gate, listings near me with
   circuits and scores, the site screen (facts, fit, lease offer, call sheet,
   save), the saved list, the account page. Same Playwright arrangement as
   test-sitefinder-ui.js; no production calls. */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || './site-agent/node_modules/playwright');
const launchOpts = { headless: true }; if (process.env.SITEFINDER_BROWSER !== 'bundled') launchOpts.channel = 'chrome';
const root = path.resolve(__dirname, '..');
const L = require('../api/_lib/site-lease');
const ROWS = [
  { id: 'crexi:126', addr: '5730 W Dempster St', city: 'Morton Grove', state: 'IL', zip: '60053', type: 'Industrial', subtype: 'Retail | Pharmacy/Drug', sqft: 44000, lat: 42.04, lon: -87.78, src: 'crexi-import', listed: { forSale: true, url: 'https://www.crexi.com/properties/126/test', askPrice: null }, geocode: { status: 'matched', accuracy: 'street-interpolated' }, photos: [],
    detail: { unpriced: true, daysOnMarket: 1, headline: 'Walgreens - Morton Grove, IL', noi: 375435, occupancy: 100, leaseType: 'NN', leaseExpiration: '07/31/2028', yearBuilt: 2001, listedBy: 'JLL', brokers: [{ name: 'Alex Geanakos', firm: 'JLL' }, { name: 'Mohsin Mirza', firm: 'JLL', phone: '(312) 555-0142' }], capturedAt: '2026-09-22T12:00:00Z', src: 'crexi-page' } },
  /* attributed on the server by the scheduled worker: arrives with its circuit, is never asked of the map layer */
  { id: 'crexi:123', addr: '1 Listed Warehouse', city: 'Chicago', state: 'IL', zip: '60601', type: 'Industrial', sqft: 50000, lat: 42.03, lon: -87.79, src: 'crexi-import', listed: { forSale: true, url: 'https://www.crexi.com/properties/123/test', askPrice: 100000 }, geocode: { status: 'matched', accuracy: 'street-interpolated' }, photos: [],
    feederId: 'C785', sub: 'S0741', nameplate: 1200, queue: 0, circuit: { attempted: true, status: 'attributed', at: '2026-09-22T12:00:00Z', source: 'ComEd BESS hosting capacity, layer 75 within 46 m', service: 'ComEd_BESS_Hosting_Capacity_SEP2026' } },
  { id: 'crexi:125', addr: 'Lot 3 Area Centre Listing', city: 'Chicago', state: 'IL', zip: '60601', type: 'Vacant Land', lotAcres: 2, lat: 42.02, lon: -87.77, src: 'crexi-import', listed: { forSale: true, url: 'https://www.crexi.com/properties/125/test', askPrice: 250000 }, geocode: { status: 'approximate', source: 'derived', accuracy: 'area centre of 12 matched listings in ZIP 60601; not the parcel', area: 'ZIP 60601' }, photos: [] }
];
/* A second listing set, in another state: the app reads every set the workspace holds, not only its first. */
const IN_ROWS = [
  { id: 'crexi:900', addr: '100 Mishawaka Ave', city: 'South Bend', state: 'IN', zip: '46615', type: 'Industrial', sqft: 30000, lat: 41.68, lon: -86.25, src: 'crexi-import', listed: { forSale: true, url: 'https://www.crexi.com/properties/900/test', askPrice: 900000 }, geocode: { status: 'matched', accuracy: 'parcel' }, photos: [] }
];
const POINTS = [];   /* the points asked of a utility: address lookups outside ComEd */
const SETS = [{ key: 'in', label: 'Indiana', network: 'PJM', count: 1 }];
/* A listing on ComEd's H321 as the scheduled worker lays it (circuit-attribution.js, ladder 4): what ComEd publishes
   on each side (2026-12-23) and, since 2026-12-29 ("Use net load"), the battery sized on the load side: its 2,810 kW
   of net load capacity, no queue taken off it, and the server's word for which figure that is. Found by a text
   search only, so the counts above are as they were. */
const SIDED = { id: 'crexi:939', addr: '939 Bunker Hill Rd', city: 'Albany', state: 'IL', zip: '61230', type: 'Industrial', sqft: 30000, lat: 41.77198, lon: -90.22748, src: 'crexi-import',
  listed: { forSale: true, url: 'https://www.crexi.com/properties/939/test', askPrice: 500000 }, geocode: { status: 'matched', accuracy: 'street-interpolated' },
  feederId: 'H321', sub: 'S0662', nameplate: 2810, queue: 0, published: { FEEDER: 'H321', SS_N: 'S0662', PV_HC_kW: 0, EV_HC_kW: 2810, BESS_HC: 0, Feeder_Q: 34.18 },
  circuit: { attempted: true, status: 'attributed', ladder: 4, layer: 75, addressResolved: true, sized: 'load', at: '2026-12-29T12:00:00Z', source: 'ComEd BESS hosting capacity, layer 75 within 46 m', service: 'ComEd_BESS_Hosting_Capacity_DEC2026' } };
/* The same kind of listing on another circuit, as a row stood BEFORE the rule: the both-ways figure (0 kW) and its
   queue, with ComEd's sides beside it. The phone sizes it again from its own record; no card waits for a re-read. */
const STALE = { id: 'crexi:941', addr: '941 Quarry Ridge Rd', city: 'Albany', state: 'IL', zip: '61230', type: 'Industrial', sqft: 30000, lat: 41.77298, lon: -90.22848, src: 'crexi-import',
  listed: { forSale: true, url: 'https://www.crexi.com/properties/941/test', askPrice: 400000 }, geocode: { status: 'matched', accuracy: 'street-interpolated' },
  feederId: 'K555', sub: 'S5', nameplate: 0, queue: 12, published: { FEEDER: 'K555', SS_N: 'S5', PV_HC_kW: 0, EV_HC_kW: 1900, BESS_HC: 0, Feeder_Q: 12 },
  circuit: { attempted: true, status: 'attributed', ladder: 3, layer: 75, addressResolved: true, at: '2026-12-01T12:00:00Z', source: 'ComEd BESS hosting capacity, layer 75 within 46 m', service: 'ComEd_BESS_Hosting_Capacity_DEC2026' } };
/* And one with generation capacity and no load capacity (ComEd's W109): a battery has nothing to charge from. */
const NOLOAD = { id: 'crexi:940', addr: '940 Miller Farm Rd', city: 'Albany', state: 'IL', zip: '61230', type: 'Industrial', sqft: 30000, lat: 41.77098, lon: -90.22648, src: 'crexi-import',
  listed: { forSale: true, url: 'https://www.crexi.com/properties/940/test', askPrice: 300000 }, geocode: { status: 'matched', accuracy: 'street-interpolated' },
  feederId: 'W777', sub: 'S7', nameplate: 0, queue: 0, published: { FEEDER: 'W777', SS_N: 'S7', PV_HC_kW: 232.2, EV_HC_kW: 0, BESS_HC: 232.2, Feeder_Q: 0 },
  circuit: { attempted: true, status: 'attributed', ladder: 4, layer: 75, addressResolved: true, sized: 'load', at: '2026-12-29T12:00:00Z', source: 'ComEd BESS hosting capacity, layer 75 within 46 m', service: 'ComEd_BESS_Hosting_Capacity_DEC2026' } };
/* 480-484 W 16th St, Chicago Heights (2026-12-29, the regression fixture): ComEd's F575 as the scheduled worker lays
   it now, with ComEd's second names beside the figures (Feeder Alias, Substation next to its alias, Battery Profile).
   0 kW of net generation capacity, 790 kW of net load capacity, nothing in queue. */
const HEIGHTS = { id: 'crexi:575', addr: '484 W 16th St', city: 'Chicago Heights', state: 'IL', zip: '60411', type: 'Industrial', sqft: 30000, lat: 41.5024, lon: -87.647, src: 'crexi-import',
  listed: { forSale: true, url: 'https://www.crexi.com/properties/575/test', askPrice: 450000 }, geocode: { status: 'matched', accuracy: 'street-interpolated' },
  feederId: 'F575', sub: 'S0589', nameplate: 790, queue: 0, published: { FEEDER: 'F575', Feeder_N: 'F3563', SS: 'TDC457', SS_N: 'S0589', FDR_BP: 'Yes', PV_HC_kW: 0, EV_HC_kW: 790, BESS_HC: 0, Feeder_Q: 0 },
  circuit: { attempted: true, status: 'attributed', ladder: 4, layer: 75, addressResolved: true, sized: 'load', at: '2026-12-29T12:00:00Z', source: 'ComEd BESS hosting capacity, layer 75 within 46 m', service: 'ComEd_BESS_Hosting_Capacity_DEC2026' } };
/* And a circuit ComEd publishes at 0 kW on BOTH sides: under review, to verify with ComEd, never "No capacity". */
const DEAD = { id: 'crexi:942', addr: '942 Verify First Rd', city: 'Albany', state: 'IL', zip: '61230', type: 'Industrial', sqft: 30000, lat: 41.76998, lon: -90.22548, src: 'crexi-import',
  listed: { forSale: true, url: 'https://www.crexi.com/properties/942/test', askPrice: 200000 }, geocode: { status: 'matched', accuracy: 'street-interpolated' },
  feederId: 'X900', sub: 'S9', nameplate: 0, queue: 0, published: { FEEDER: 'X900', SS: 'TSS900', SS_N: 'S9', PV_HC_kW: 0, EV_HC_kW: 0, BESS_HC: 0, Feeder_Q: 0 },
  circuit: { attempted: true, status: 'attributed', ladder: 4, layer: 75, addressResolved: true, sized: 'load', at: '2026-12-29T12:00:00Z', source: 'ComEd BESS hosting capacity, layer 75 within 46 m', service: 'ComEd_BESS_Hosting_Capacity_DEC2026' } };
/* page.waitForFunction stalls in a mobile-emulated context here; a plain poll does not. */
/* After a long page has been scrolled and typed on, the emulated visual viewport sits
   offset from the layout viewport and a tap on the fixed tab bar lands off it; a real
   phone re-anchors on scroll, so the test scrolls to the top before tapping a tab. */
async function tab(page, name) { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(100); await page.locator('.tabs a[data-tab=' + name + ']').click(); }
async function until(page, fn, label) { const t = Date.now(); while (Date.now() - t < 30000) { if (await page.evaluate(fn)) return; await page.waitForTimeout(150); } throw new Error('Timed out waiting for ' + label); }
(async function () {
  const browser = await chromium.launch(launchOpts);
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, geolocation: { latitude: 42.03, longitude: -87.78 }, permissions: ['geolocation'] });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => { errors.push(e.message); console.error('Browser error:', e.stack || e.message); });
    let signedIn = null, authCb = null; const layerAsks = [], batAsks = [];
    await page.addInitScript(() => {
      window.CLEARSKY_CONFIG = { firebase: { apiKey: 'x', projectId: 'test' } };
      const user = { uid: 'test-only', email: 'rep@chileasing.com', displayName: 'Test Rep', getIdToken: () => Promise.resolve('fixture-token') };
      let cb = null, current = null;
      window.__auth = { signIn: () => { current = user; if (cb) cb(current); }, signOut: () => { current = null; if (cb) cb(null); } };
      window.firebase = { apps: [{}], initializeApp: () => {}, firestore: () => null,
        auth: () => ({ get currentUser() { return current; }, onAuthStateChanged: f => { cb = f; setTimeout(() => f(current), 0); }, signOut: () => { window.__auth.signOut(); return Promise.resolve(); },
          signInWithEmailAndPassword: (e, p) => { window.__auth.signIn(); return Promise.resolve(); } }) };
      window.firebase.auth.GoogleAuthProvider = function () {};
      Object.defineProperty(window, '_currentUser', { get: () => current });
      /* http://app.test is not a secure context, so Chromium refuses real geolocation there. */
      navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 42.03, longitude: -87.78 } }), 0);
    });
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'cdnjs.cloudflare.com' && url.pathname.includes('/leaflet/')) {
        const local = process.env.LEAFLET_DIR && path.join(process.env.LEAFLET_DIR, path.basename(url.pathname));
        if (local && fs.existsSync(local)) { await route.fulfill({ body: fs.readFileSync(local), contentType: local.endsWith('.css') ? 'text/css' : 'application/javascript' }); return; }
        await route.continue(); return;
      }
      if (url.hostname === 'geocoding.geo.census.gov') { const typed = url.searchParams.get('address') || '';
        if (/Wilmington/.test(typed)) { assert.doesNotMatch(typed, /, IL$/, 'Illinois is never added to an address that names its state'); await route.fulfill({ json: { result: { addressMatches: [{ coordinates: { x: -75.5466, y: 39.7459 }, matchedAddress: '800 N FRENCH ST, WILMINGTON, DE, 19801' }] } } }); return; }
        if (/Pittsburgh/.test(typed)) { await route.fulfill({ json: { result: { addressMatches: [{ coordinates: { x: -79.99, y: 40.44 }, matchedAddress: '414 GRANT ST, PITTSBURGH, PA, 15219' }] } } }); return; }
        await route.fulfill({ json: { result: { addressMatches: [{ coordinates: { x: -87.62, y: 41.81 }, matchedAddress: '4643 S MICHIGAN AVE, CHICAGO, IL, 60653' }] } } }); return; }
      if (url.hostname !== 'app.test') { await route.fulfill({ status: 200, body: '', contentType: url.pathname.endsWith('.css') ? 'text/css' : 'application/javascript' }); return; }
      if (url.pathname === '/api/site-catalog') {
        const b = route.request().postDataJSON(); assert.equal(b.orgId, 'chileasing.com', 'the workspace is the email domain');
        if (!b.action && !b.id && (!b.bbox || b.sort)) assert.equal(b.sort, 'capacity', 'the list asks for the county sorted by available capacity');
        assert.ok(b.set === undefined || b.set === 'in', 'a set is named by its key, the first catalogue by none');
        const held = b.set === 'in' ? IN_ROWS : ROWS;
        if (b.action === 'pins') { await route.fulfill({ json: { version: 'v', total: held.length, set: b.set || '', sets: SETS, pins: held.map(r => [r.id, r.lat, r.lon, 0, r.nameplate != null ? r.nameplate - (r.queue || 0) : null, 0, 0, 0, 1, 0]) } }); return; }
        /* a looked-up address outside ComEd: asked by its point, never as a listing */
        if (b.action === 'circuit' && b.id === undefined) {
          POINTS.push([b.lat, b.lng]); assert.equal(b.set, undefined);
          if (b.lat === 39.7459) { await route.fulfill({ json: { stored: false, answer: { coverage: 'read', note: '' }, fields: { feederId: 'delmarva:DE0722', sub: 'Christiana', nameplate: 5205, queue: 0,
            published: { FEEDER: 'DE0722', SS_N: 'Christiana', PV_HC_kW: 6355, EV_HC_kW: 5205 }, utility: { attempted: true, name: 'Delmarva Power' },
            circuit: { attempted: true, national: true, coverage: 'read', utility: 'Delmarva Power', utilityKey: 'delmarva', sized: 'load', status: 'attributed', id: 'DE0722', addressResolved: true, verify: [], gen: { kw: 6355, leftKw: 6355, queuedKw: 0, queue: 'subtract' } } } } }); return; }
          await route.fulfill({ json: { stored: false, answer: { coverage: 'no-public-map', note: 'Duquesne Light publishes no hosting capacity map.' }, fields: null } }); return;
        }
        if (b.action === 'circuit') {
          assert.equal(b.set, 'in'); assert.equal(b.id, 'crexi:900', 'the listing outside ComEd is asked of its own utility by its id, in its set');
          /* the fields as the server lays them for Indiana Michigan Power (listing-circuit.js applyTo, on a reading of 900 kW
             of load capacity beside 400 kW of generation capacity): since 2026-12-29 the battery's figure is the load side
             (circuit.sized), with what the utility publishes on each side beside it */
          await route.fulfill({ json: { stored: true, fields: { feederId: 'im:SB-12', sub: 'South Bend', nameplate: 900, queue: 0,
            utility: { attempted: true, name: 'Indiana Michigan Power', eiaId: '9324', confident: true, others: 0, at: '2026-12-29T12:00:00Z' },
            published: { FEEDER: 'SB-12', SS_N: 'South Bend', BESS_HC: 400, PV_HC_kW: 400, EV_HC_kW: 900, BUFF_DIST: 33 },
            circuit: { attempted: true, national: true, at: '2026-12-29T12:00:00Z', coverage: 'read', utility: 'Indiana Michigan Power', utilityKey: 'im', verifyUrl: 'https://www.indianamichiganpower.com/company/about/hosting-capacity', verifyLabel: 'Indiana Michigan Power\'s hosting capacity map',
              sized: 'load', status: 'attributed', id: 'SB-12', addressResolved: true, grain: 'grid-cell', source: 'Indiana Michigan Power\'s published hosting capacity', basis: 'storage', queuedKw: null, queueNetted: false, distanceM: 10, refreshed: '2026-11', name: '', band: null,
              loadQueuedKw: null, loadQueue: '', gen: { kw: 400, leftKw: 400, queuedKw: null, queue: '' }, both: null, verify: [] } } } }); return;
        }
        assert.ok(!b.action, 'only the search, the pins and the circuit are asked');
        /* the listings on ComEd's sided circuits are in the first catalogue and are found by a text search only, so the counts above are as they were */
        let rows = b.q ? (b.set === 'in' ? held : held.concat(SIDED, STALE, NOLOAD, HEIGHTS, DEAD)).filter(r => r.addr.indexOf(b.q) >= 0) : held;
        if (b.id) rows = held.filter(r => r.id === b.id);
        if (b.bbox && (b.set === 'in' || b.sort)) rows = rows.filter(r => r.lat >= b.bbox.s && r.lat <= b.bbox.n && r.lon >= b.bbox.w && r.lon <= b.bbox.e);
        if (b.minKw) rows = rows.filter(r => r.nameplate != null && r.nameplate - (r.queue || 0) >= b.minKw);
        await route.fulfill({ json: { total: rows.length, hasMore: false, manifest: b.set === 'in' ? { count: 1, located: 1, circuits: 0 } : { count: 3, located: 3, circuits: 1, circuitsTried: 2 }, sets: SETS, rows } }); return;
      }
      if (url.pathname === '/api/site-score') {
        const body = route.request().postDataJSON();
        const scored = (body.rows || []).map(r => { const c = body.circuits[r.id]; const kw = c && c.known ? Math.min(c.sellable, 750) : null; return { id: r.id, score: c && c.known ? 82 : 40, loadScore: 50, kw, kwh: kw == null ? null : kw * 4, hours: 4, peakKw: 2000, loadCeiling: 750, circuitCeiling: c && c.known ? c.sellable : null, circuitLimited: false, binds: 'load', basis: { loadFactor: 0.5 } }; });
        await route.fulfill({ json: { scored, weightsSource: 'fixture', asOf: '2026-09-22' } }); return;
      }
      if (url.pathname === '/api/site-lease') {
        const b = route.request().postDataJSON(); const offer = L.offer(b); delete offer.components;
        await route.fulfill({ json: { build: 'site-lease/1', offer, site: b.site, brand: { name: 'Chileasing' }, disclaimer: 'Indicative, not a binding offer.' } }); return;
      }
      if (url.pathname === '/api/project-cost') {
        const b = route.request().postDataJSON(); assert.equal(b.orgId, 'chileasing.com'); assert.equal(b.askPrice, 2450000); assert.equal(b.termYears, 20);
        const PC = require('../api/_lib/project-cost'); const kw = Number(b.kw), kwh = kw * Number(b.hours || 4), base = kwh * 250;
        const est = { total: { base, lo: base * 0.9, hi: base * 1.2 }, kw, kwh, hours: Number(b.hours || 4), estimateClass: 'Class 5', estimateClassPlain: 'Screening estimate', accuracy: { rangeLowUsd: base * 0.7, rangeHighUsd: base * 1.5 }, financial: { incentives: { total: base * 0.3 }, netCostUsd: base * 0.7 } };
        const offer = L.offer({ kw, kwh, acres: b.acres, termYears: b.termYears }); const result = PC.compose({ capex: est, lease: offer, askPrice: b.askPrice, sqft: b.sqft }); delete offer.components;
        await route.fulfill({ json: { build: 'project-cost/1', result, estimate: { total: est.total }, offer, disclaimer: 'An internal deployment cost, not a bid.' } }); return;
      }
      /* ComEd's battery map: a township over the whole view and, near its middle, two feeders that overlap */
      if (url.pathname.startsWith('/comed-proxy/')) {
        const layer = url.pathname.split('/')[2], where = url.searchParams.get('where'); batAsks.push(layer + ' ' + where);
        const box = (x, y, d) => ({ rings: [[[x - d, y - d], [x + d, y - d], [x + d, y + d], [x - d, y + d], [x - d, y - d]]] });
        const features = layer === '71' ? [{ attributes: { ASSET_NAME: '41N13E', FDR: 'T1', BESS_HC: 2500 }, geometry: box(-87.78, 42.03, 0.2) }]
          : layer === '75' && where === 'BESS_HC>1000' ? [{ attributes: { FDR: 'C785', FDR_N: 'F1', SS: 'TSS1', SS_N: 'S0741', BESS_HC: 1200, PV_HC_kW: 1200, EV_HC_kW: 3400 }, geometry: box(-87.80, 42.05, 0.004) },
            { attributes: { FDR: 'C786', BESS_HC: 1900 }, geometry: box(-87.80, 42.05, 0.004) }] : [];
        await route.fulfill({ json: { features } }); return;
      }
      if (url.pathname === '/api/hosting-layer') {
        layerAsks.push(url.search); assert.equal(route.request().headers().authorization, 'Bearer fixture-token', 'the layer is asked as the signed-in person');
        const la = Number(url.searchParams.get('s')), lo = Number(url.searchParams.get('w'));
        await route.fulfill({ json: { version: 'hosting-layer-1', zoom: false, sources: [
          { key: 'aep-ohio', utility: 'AEP Ohio', outcome: 'ok', count: 2, truncated: false },
          { key: 'test-edison', utility: 'Test Edison', outcome: 'timeout', count: 0, truncated: false }],
          rows: [{ t: 'g', u: 0, kw: 1800, c: [[la, lo], [la, lo + 0.01], [la + 0.01, lo + 0.01], [la + 0.01, lo]] }, { t: 'p', u: 0, kw: 300, c: [la + 0.005, lo + 0.005] }] } }); return;
      }
      if (url.pathname.startsWith('/api/')) { await route.fulfill({ status: 503, json: { error: 'off' } }); return; }
      if (url.pathname === '/config.js') { await route.fulfill({ body: '', contentType: 'application/javascript' }); return; }
      if (url.pathname === '/sitefinder-app/sw.js') { await route.fulfill({ status: 404, body: '' }); return; }
      let file = path.join(root, decodeURIComponent(url.pathname).replace(/^\/sitefinder-app/, '/portals/sitefinder-app'));
      if (url.pathname === '/sitefinder-app') file = path.join(root, 'portals/sitefinder-app/index.html');
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { await route.fulfill({ status: 404, body: '' }); return; }
      await route.fulfill({ body: fs.readFileSync(file), contentType: file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'application/javascript' : file.endsWith('.png') ? 'image/png' : file.endsWith('.webmanifest') ? 'application/manifest+json' : 'application/octet-stream' });
    });
    await page.goto('http://app.test/sitefinder-app', { waitUntil: 'domcontentloaded' });
    await until(page, () => !!window.__siteApp, 'the app');
    /* signed out: the gate */
    await page.locator('#viewSignin').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.tabs').isVisible(), false, 'no tabs before sign-in');
    await page.locator('#signinEmail').fill('rep@chileasing.com'); await page.locator('#signinPass').fill('x'); await page.locator('#signinForm button[type=submit]').click();
    await page.locator('#viewFind').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#topOrg').innerText(), 'chileasing.com');
    /* circuits: stub the ComEd layer the way the desktop test does */
    await page.evaluate(() => {
      window.__attribCalls = [];
      window.OmegaComEdLayers.attribIn = (b, cb) => { window.__attribCalls.push(b); cb(null, []); };
      window.OmegaComEdLayers.feederNear = (lat, lon) => lat > 42.035 ? { row: { feeder: 'Z1234', sub: 'Skokie', bess: 1500, queue: 100 }, contains: true, beyond: false, distance: 0 } : null;
      window.OmegaComEdLayers.capacityOf = row => ({ nameplate: row.bess, queue: row.queue, feederId: row.feeder, sub: row.sub });
    });
    await page.locator('#nearMe').click();
    await until(page, () => /Sorted by available capacity/.test(document.getElementById('findStatus').textContent), 'listings near me');
    await page.screenshot({ path: '/tmp/sitefinder-app-find.png', fullPage: true });
    const cards = page.locator('#findList .site');
    assert.equal(await cards.count(), 3);
    assert.match(await cards.first().innerText(), /5730 W Dempster St[\s\S]*1,400 kW free[\s\S]*Energy score\s+82[\s\S]*Battery\s+750 kW[\s\S]*Asking\s+Unpriced/, 'the site with capacity leads, scored and sized');
    assert.match(await page.locator('#findList .site[href="#/site/crexi%3A125"]').innerText(), /Area pin/, 'an area-centre listing gets no circuit');
    assert.match(await page.locator('#findList .site[href="#/site/crexi%3A123"]').innerText(), /1,200 kW free/, 'a server-attributed circuit shows without the map layer');
    assert.match(await page.locator('#findList .site[href="#/site/crexi%3A125"]').innerText(), /Area pin/, 'an area-centre listing gets no circuit');
    assert.match(await page.locator('#findStatus').innerText(), /1 of 4 carry a published circuit/, 'both listing sets were read');
    assert.ok((await page.evaluate(() => window.__attribCalls)).every(b => b.s > 42.035), 'only the row without a server answer was asked of the map layer');
    /* outside ComEd: the other utilities' published maps draw from the same Capacity switch */
    await page.evaluate(() => { window.OmegaHostingLayers.map().setView([39.96, -83.0], 14); });
    await until(page, () => /AEP Ohio: generation hosting capacity/.test(document.getElementById('legendNote').textContent), 'the other utilities\' layer');
    assert.ok(layerAsks.length >= 1 && /z=14/.test(layerAsks[layerAsks.length - 1]), 'the layer door was asked for the view');
    const noteNat = await page.locator('#legendNote').innerText();
    assert.match(noteNat, /^2 in view, coloured by available hosting capacity\./, 'the note counts what was drawn');
    assert.match(noteNat, /Test Edison: the utility\u2019s map did not answer just now\.|Test Edison: the utility's map did not answer just now\./, 'a map that did not answer is named');
    assert.doesNotMatch(noteNat, /ComEd capacity could not be read|No published circuits/, 'ComEd\'s empty answer is not reported over a drawn map');
    assert.equal(await page.evaluate(() => window.OmegaHostingLayers.state().n), 2);
    assert.ok(await page.evaluate(() => document.querySelectorAll('.leaflet-cap-pane path').length >= 2), 'the shapes are on the map');
    await page.locator('#capToggle').click();
    assert.equal(await page.evaluate(() => window.OmegaHostingLayers.state().n), 0, 'Capacity off clears it');
    assert.equal(await page.locator('#legendNote').innerText(), 'Capacity layer off.');
    await page.locator('#capToggle').click();
    await until(page, () => window.OmegaHostingLayers.state().n === 2, 'the layer again');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'the longer note does not widen a phone');
    await page.evaluate(() => { window.OmegaHostingLayers.map().setView([42.03, -87.78], 13); });
    /* ComEd's battery map: the desktop's four views on the phone, off until asked for */
    const legendOff = () => page.locator('#legend').isVisible().then(v => !v);
    const tapMap = async (lat, lon) => { const p = await page.evaluate(([a, b]) => { const m = window.OmegaHostingLayers.map(), r = document.getElementById('map').getBoundingClientRect(), q = m.latLngToContainerPoint([a, b]); return [r.left + q.x, r.top + q.y]; }, [lat, lon]); await page.touchscreen.tap(p[0], p[1]); };
    assert.deepEqual(batAsks.filter(a => /^(71|72) /.test(a) || /BESS_HC>1000$/.test(a)), [], 'nothing is asked of ComEd for views nobody turned on');
    assert.equal(await page.locator('#batKey').isVisible(), false);
    await page.locator('[data-bat=twp]').click(); await page.locator('[data-bat=big]').click();
    await until(page, () => /Townships: 1\.[\s\S]*Feeders over 1,000 kW: 2\./.test(document.getElementById('batNote').textContent), 'the battery map');
    assert.match(await page.locator('#batKey').innerText(), /2,000 kW or more[\s\S]*under 500 kW[\s\S]*cards size on net load capacity/);
    assert.equal(await legendOff(), true, 'the capacity colours step aside, their key with them');
    assert.equal(await page.locator('#capToggle').getAttribute('class'), '');
    assert.equal(await page.evaluate(() => localStorage.getItem('sfapp.cap')), 'on', 'the person\'s own Capacity choice is not rewritten');
    await page.evaluate(() => { window.scrollTo(0, 0); window.OmegaHostingLayers.map().setView([42.05, -87.80], 14, { animate: false }); });
    await page.waitForTimeout(300);
    await tapMap(42.05, -87.80);
    const sheet = page.locator('#batSheet'); await sheet.waitFor({ state: 'visible' });
    assert.match(await sheet.innerText(), /^C786 \| 1,900 kW[\s\S]*Not reported[\s\S]*Check this spot[\s\S]*2 feeders overlap here:[\s\S]*C785 \| 1,200 kW/, 'the largest feeder first, the finer view over the township, a blank said as one');
    if (process.env.SITEFINDER_SHOTS) await page.screenshot({ path: path.join(process.env.SITEFINDER_SHOTS, 'phone-battery.png') });
    assert.ok(await sheet.evaluate(el => [...el.querySelectorAll('.kv span')].every(s => s.getBoundingClientRect().width > 120)), 'the values have room to be read');
    assert.ok(await sheet.evaluate(el => { const r = el.getBoundingClientRect(); for (let y = r.top + 4; y < r.bottom; y += 12) for (const x of [30, 195, 360]) if (!el.contains(document.elementFromPoint(x, y))) return false; return true; }), 'nothing of the map draws over the sheet');
    await sheet.locator('[data-hit]').click();
    assert.match(await sheet.innerText(), /^C785 \| 1,200 kW[\s\S]*TSS1[\s\S]*S0741[\s\S]*3,400 kW/, 'the feeder beneath opens its own record');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'the switches and the sheet do not widen a phone');
    await sheet.locator('[data-x]').click(); assert.equal(await sheet.isVisible(), false);
    /* a tap on a listing's dot is the listing's, never the shape's underneath */
    await page.evaluate(() => { window.OmegaHostingLayers.map().setView([42.02, -87.77], 15, { animate: false }); }); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.OmegaComEdLayers.batteryHit(42.02, -87.77).length), 1, 'the dot stands on a township');
    await page.evaluate(() => { let c = null; window.__siteApp.dots().layer.eachLayer(l => { const p = l.getLatLng(); if (Math.abs(p.lat - 42.02) < 1e-6) c = l; }); window.__dotOpened = 0; c.on('click', () => { window.__dotOpened++; }); window.__sheetOpens = 0; new MutationObserver(() => { if (!document.getElementById('batSheet').classList.contains('hide')) window.__sheetOpens++; }).observe(document.getElementById('batSheet'), { attributes: true });
      Object.keys(window.__siteApp.ST.byId).length; document.querySelectorAll('.csPin').forEach(e => { e.style.display = 'none'; }); });
    await tapMap(42.02, -87.77);
    await until(page, () => window.__dotOpened === 1 && /#\/site\//.test(location.hash), 'the listing behind the dot');
    assert.equal(await page.evaluate(() => window.__sheetOpens), 0, 'the shape under a dot stays shut');
    await page.evaluate(() => { document.querySelectorAll('.csPin').forEach(e => { e.style.display = ''; }); location.hash = '#/find'; });
    await page.locator('#viewFind').waitFor({ state: 'visible' });
    await page.locator('[data-bat=twp]').click(); await page.locator('[data-bat=big]').click();
    assert.equal(await legendOff(), false, 'and Capacity comes back with the last view');
    assert.equal(await page.locator('#capToggle').getAttribute('class'), 'on');
    assert.equal(await page.evaluate(() => localStorage.getItem('sfapp.battery')), '');
    await page.evaluate(() => { window.OmegaHostingLayers.map().setView([42.03, -87.78], 13, { animate: false }); });
    /* every listing set: the dots on the map, the list in another state, the listing read from its own utility */
    if (await page.evaluate(() => !!window.L)) {
      const dots = await page.evaluate(() => { let n = 0; window.__siteApp.dots().layer.eachLayer(() => n++); return n; });
      assert.equal(dots, 4, 'every listing of both sets is a dot on the map');
    }
    await page.evaluate(() => window.__siteApp.loadListings({ bbox: { n: 41.9, s: 41.4, e: -85.9, w: -86.6 }, page: 0 }, 'on this map'));
    await until(page, () => /^1 listings on this map/.test(document.getElementById('findStatus').textContent) && /Sorted/.test(document.getElementById('findStatus').textContent), 'the Indiana listing');
    assert.match(await cards.first().innerText(), /100 Mishawaka Ave[\s\S]*South Bend[\s\S]*Circuit unknown/, 'a listing held in another set is listed');
    assert.ok((await page.evaluate(() => window.__attribCalls)).every(b => b.s > 42.035), 'ComEd\'s layer is never asked about a listing outside its territory');
    await cards.first().click();
    await until(page, () => /900 kW of load capacity on im:SB-12/.test(document.getElementById('viewSite').innerText), 'the listing read from its own utility on open, its figure named as the load side');
    /* ... and both sides are said, with which battery they describe: "net" is ComEd's word and is not used here */
    const inSite = (await page.locator('#viewSite').innerText()).replace(/\s+/g, ' ');
    assert.match(inSite, /Circuit SB-12 · Substation South Bend Sized on load capacity\. Generation capacity 400 kW\./, inSite.slice(0, 500));
    assert.equal(await page.locator('#viewSite #storageVerdict').getAttribute('data-fit'), 'export', 'capacity on both sides: an export-capable battery, up to the smaller');
    assert.equal((await page.locator('#viewSite #storageVerdict').innerText()).replace(/\s+/g, ' '), 'Storage verdict: Export-capable battery: up to 400 kW. The smaller of 900 kW of load capacity and 400 kW of generation capacity on SB-12. A battery that does not export, or limits its export, can be sized up to the 900 kW.');
    assert.match(inSite, /Verify on Indiana Michigan Power map/, 'the utility\'s own map is linked');
    assert.ok(!/net load|net generation|No capacity/i.test(inSite.slice(0, 700)), 'no ComEd word and no stop on another utility\'s card');
    await page.evaluate(() => { location.hash = '#/find'; });
    await page.locator('#viewFind').waitFor({ state: 'visible' });
    await page.locator('#nearMe').click();
    await until(page, () => /^3 listings near you/.test(document.getElementById('findStatus').textContent) && /Sorted/.test(document.getElementById('findStatus').textContent), 'listings near me again');
    await page.locator('#minKw').fill('1000'); await page.locator('#minKw').dispatchEvent('change');
    await until(page, () => /over 1,000 kW\. Sorted/.test(document.getElementById('findStatus').textContent), 'the minimum applied on the server');
    assert.equal(await cards.count(), 1, 'the minimum kW filter holds county-wide');
    assert.match(await cards.first().innerText(), /1 Listed Warehouse[\s\S]*1,200 kW free/, 'the server answered the minimum from the attributed circuits');
    await page.locator('#minKw').fill('0'); await page.locator('#minKw').dispatchEvent('change');
    await until(page, () => document.querySelectorAll('#findList .site').length === 3, 'the full list again');
    /* the site screen */
    await cards.first().click();
    await page.locator('#viewSite').waitFor({ state: 'visible' });
    const site = await page.locator('#viewSite').innerText();
    assert.match(site, /1,400 kW available on Z1234/); assert.match(site, /NOI\s+\$375,435\/yr/); assert.match(site, /Walgreens - Morton Grove, IL · 100% occupied · NN lease · expires 07\/31\/2028/);
    assert.match(site, /Alex Geanakos, JLL\nMohsin Mirza, JLL · \(312\) 555-0142/); assert.equal((site.match(/pending API integration/g) || []).length, 4, 'value, last sale, owner (facts and call) say why they are missing');
    assert.match(site, /1 × ESD1267-05P3421 — recommended[\s\S]*3,421 kWh at 750 kW/, 'one product, the closest fit');
    assert.match(site, /Listing broker\s+Alex Geanakos, JLL number masked/);
    assert.match(await page.locator('#script').inputValue(), /Hi Alex, this is Test Rep with chileasing\.com[\s\S]*I know the property is listed/);
    await page.screenshot({ path: '/tmp/sitefinder-app-site.png', fullPage: true });
    await page.locator('#leaseTerm').fill('20'); await page.locator('#leaseQuote').click();
    await page.locator('#leaseOpen').waitFor();
    assert.match(await page.locator('#viewSite').innerText(), /per month[\s\S]*over 20 years/);
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator('#leaseOpen').click()]);
    await popup.waitForLoadState(); assert.match(await popup.content(), /Your land\.<br>Our battery\./); await popup.close();
    /* cost to us: the build plus buy or lease, for the company's own decision */
    assert.equal(await page.locator('#projectAsk').inputValue(), '', 'an unpriced listing leaves the purchase route pending');
    await page.locator('#projectAsk').fill('2450000'); await page.locator('#projectQuote').click();
    await page.locator('#viewSite .pcVerdict').waitFor();
    const proj = await page.locator('#viewSite').innerText();
    assert.match(proj, /Cost to deploy[\s\S]*to build [\d,]+ kW[\s\S]*buy the building · \$2,450,000 asking \+ build[\s\S]*lease the pad · \$[\d,]+ rent over 20 yrs \+ build/);
    assert.match(proj, /(Leasing|Buying) costs \$[\d,]+ less than (buying|leasing) over 20 years/);
    await page.locator('#szHrs').selectOption('2');
    assert.match(await page.locator('#viewSite').innerText(), /1,500 kWh · circuit allows 1,400 kW[\s\S]*inputs changed/, 'a resize re-fits and marks the offer stale');
    /* call the owner: saves the site, logs on its notes */
    await page.locator('#ownerPhone').fill('(312) 555-0199'); await page.locator('#ownerSave').click();
    await page.locator('#viewSite a[href="tel:3125550199"]').waitFor();
    await page.locator('#callOutcome').selectOption('Spoke — interested'); await page.locator('#callWho').fill('Alex Geanakos'); await page.locator('#callNote').fill('Walk Tuesday'); await page.locator('#callLog').click();
    await page.locator('.log li').waitFor();
    assert.match(await page.locator('.log li').first().innerText(), /Call · Spoke — interested · Alex Geanakos · Walk Tuesday/);
    assert.equal(await page.locator('#starBtn').innerText(), '★', 'logging a call saved the site');
    /* the star says what happened: this fixture has no Firestore, so the save is phone-only and the site says so rather than claiming the office has it */
    assert.match(await page.locator('#saveNote').innerText(), /Saved on this phone only — not shared with chileasing\.com/);
    await page.locator('#starBtn').click();
    await until(page, () => document.getElementById('starBtn').textContent === '☆' && /^Removed/.test((document.getElementById('saveNote') || {}).textContent || ''), 'unstar');
    await page.locator('#starBtn').click();
    await until(page, () => document.getElementById('starBtn').textContent === '★' && /^Saved on this phone only/.test((document.getElementById('saveNote') || {}).textContent || ''), 'star again');
    assert.match(await page.locator('#savedList, #viewSite').first().innerText(), /5730 W Dempster St/);
    /* an address is looked up as a site: geocoded, circuit read, opened, listings around it */
    await tab(page, 'find');
    await page.evaluate(() => { window.OmegaComEdLayers.feederNear = () => ({ row: { feeder: 'Z9', sub: 'Bridgeport', bess: 900, queue: 0 }, contains: true, beyond: false, distance: 0 }); });
    await page.locator('#q').fill('4643 s Michigan Ave Chicago il'); await page.locator('#go').click();
    await until(page, () => /^#\/site\/site%3A41\.81000%2C-87\.62000$/.test(location.hash) && /Z9/.test(document.getElementById('viewSite').innerText), 'the address lookup');
    const looked = await page.locator('#viewSite').innerText();
    assert.match(looked, /4643 s Michigan Ave Chicago il[\s\S]*900 kW available on Z9[\s\S]*Address lookup: 4643 S MICHIGAN AVE/);
    assert.match(looked, /Not a listing; owner and property facts are pending API integration/);
    await page.locator('#viewSite .back').click();
    assert.match(await page.locator('#findList .site').first().innerText(), /4643 s Michigan Ave Chicago il[\s\S]*Looking at now/, 'the looked-up site leads the list');
    assert.equal(await page.locator('#findList .site').count(), 4, 'the listings around it follow');
    assert.equal(POINTS.length, 0, 'a circuit ComEd\'s layer gave is not asked for twice');
    /* THE REST OF PJM (2026-12-31): the same box, an address in another utility's territory */
    await page.evaluate(() => { window.OmegaComEdLayers.feederNear = () => null; });
    await page.locator('#q').fill('800 N French St, Wilmington, DE'); await page.locator('#go').click();
    await until(page, () => /^#\/site\/site%3A39\./.test(location.hash) && /5,205/.test(document.getElementById('viewSite').innerText), 'the Delaware lookup');
    assert.match(await page.locator('#viewSite').innerText(), /DE[\s\S]*5,205 kW of load capacity on delmarva:DE0722/);
    assert.deepEqual(POINTS, [[39.7459, -75.5466]], 'its own utility was asked once, by the point');
    await page.locator('#viewSite .back').click();
    /* and one whose utility publishes no map says whose wire it is, never just "nothing" */
    await page.locator('#q').fill('414 Grant St, Pittsburgh, PA'); await page.locator('#go').click();
    await until(page, () => /^#\/site\/site%3A40\./.test(location.hash) && !!document.getElementById('utilitySays'), 'the Pittsburgh lookup');
    assert.match(await page.locator('#utilitySays').innerText(), /Duquesne Light publishes no hosting capacity map/);
    assert.equal(POINTS.length, 2);
    await page.locator('#viewSite .back').click();
    /* COMED'S BATTERY IS SIZED ON ITS NET LOAD CAPACITY (2026-12-29, "Use net load"; of ComEd's H321, no net generation
       capacity beside 2,810 kW of net load capacity). The pill read "No capacity" in red, then (2026-12-23)
       "No generation · 2,810 kW load" in amber with no battery sized. It is the battery's figure now, and the site
       screen says what the generation side has. */
    await page.locator('#q').fill('Bunker Hill'); await page.locator('#go').click();
    await until(page, () => document.querySelectorAll('#findList .site').length === 1 && /Bunker Hill/.test(document.getElementById('findList').innerText), 'the Albany listing');
    const sided = page.locator('#findList .site').first();
    assert.match(await sided.innerText(), /939 Bunker Hill Rd[\s\S]*2,810 kW free/);
    assert.doesNotMatch(await sided.locator('.pill').getAttribute('class'), /\bpartial\b|\bblocked\b/, 'not amber, not red: a site to work');
    assert.doesNotMatch(await sided.innerText(), /No capacity|No generation/);
    /* its pin on the map is the plain figure */
    assert.equal(await page.locator('.csPin span.side').count(), 0, 'no amber pin: the load side has capacity');
    assert.deepEqual(await page.locator('.csPin span').evaluateAll(els => els.map(e => e.textContent.trim()).filter(t => /2,810/.test(t))), ['2,810 kW'], 'the Albany pin reads the battery\'s figure');
    await sided.click();
    await until(page, () => /H321/.test(document.getElementById('viewSite').innerText), 'the Albany site view');
    const sidedPill = page.locator('#viewSite .pill').first();
    assert.equal(await sidedPill.innerText(), '2,810 kW of net load capacity on H321');
    assert.doesNotMatch(await sidedPill.getAttribute('class'), /\bpartial\b|\bblocked\b/);
    const sidedBox = await sidedPill.boundingBox();
    assert.ok(sidedBox.x >= 0 && sidedBox.x + sidedBox.width <= 390, 'the pill stays inside a 390 px phone: ' + JSON.stringify(sidedBox));
    /* the generation side: one line, in amber, with whom to ask */
    const genLine = page.locator('#viewSite #genSide');
    assert.equal(await genLine.innerText(), 'Sized on net load capacity. Net generation capacity 0 kW, 34 kW in queue: ask the utility what discharging to the grid on H321 would take.');
    assert.equal(await genLine.evaluate(e => getComputedStyle(e).color), 'rgb(163, 101, 20)', 'in amber');
    const genBox = await genLine.boundingBox();
    assert.ok(genBox.x >= 0 && genBox.x + genBox.width <= 390, 'and wraps inside the phone: ' + JSON.stringify(genBox));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no horizontal scroll');
    assert.doesNotMatch(await page.locator('#viewSite').innerText(), /No capacity left|No generation capacity on H321/);
    /* a row read before the readers kept ComEd's substation has only its alias, and says it is the alias */
    assert.equal(await page.locator('#viewSite #wireNames').innerText(), 'Circuit H321 \u00b7 Substation alias S0662');
    if (process.env.SITEFINDER_SHOTS) await page.screenshot({ path: path.join(process.env.SITEFINDER_SHOTS, 'phone-h321.png') });
    await page.locator('#viewSite .back').click();
    /* 480-484 W 16TH ST, CHICAGO HEIGHTS (2026-12-29, Tommy: "we need to make sure the details of net load capacity is
       correct and we show the subtation and the feeder etc"). F575: 790 kW of net load capacity, the feeder with its
       alias, the substation as ComEd names it (TDC457) with its alias (S0589), and ComEd's own map to verify it on. */
    await page.locator('#q').fill('W 16th St'); await page.locator('#go').click();
    await until(page, () => document.querySelectorAll('#findList .site').length === 1 && /16th St/.test(document.getElementById('findList').innerText), 'the Chicago Heights listing');
    const hts = page.locator('#findList .site').first();
    assert.match(await hts.innerText(), /484 W 16th St[\s\S]*790 kW free/);
    assert.match(await hts.locator('.pill').getAttribute('class'), /\bopen\b/, 'green: a site to work');
    assert.doesNotMatch(await hts.innerText(), /No capacity|verify/i);
    await hts.click();
    await until(page, () => /F575/.test(document.getElementById('viewSite').innerText), 'the Chicago Heights site view');
    assert.equal(await page.locator('#viewSite .pill').first().innerText(), '790 kW of net load capacity on F575');
    assert.equal(await page.locator('#viewSite #wireNames').innerText(), 'Circuit F575 (alias F3563) \u00b7 Substation TDC457 (alias S0589) \u00b7 Battery profile exists? Yes');
    assert.equal(await page.locator('#viewSite #genSide').innerText(), 'Sized on net load capacity. Net generation capacity 0 kW: ask the utility what discharging to the grid on F575 would take.');
    /* the storage verdict, the task's second case (load above zero, generation zero): a non-export battery behind the meter
       up to the load side, export needing a ComEd study; amber, never a no-go */
    const fitP = page.locator('#viewSite #storageVerdict');
    assert.equal(await fitP.count(), 1); assert.equal(await fitP.getAttribute('data-fit'), 'nonexport');
    assert.equal((await fitP.innerText()).replace(/\s+/g, ' ').trim(), 'Storage verdict: Non-export or limited-export battery behind the meter: up to 790 kW. 790 kW of net load capacity and 0 kW of net generation capacity on F575. Export needs a ComEd study.');
    assert.equal(await fitP.evaluate(e => getComputedStyle(e).color), 'rgb(163, 101, 20)', 'in amber');
    const fitBox = await fitP.boundingBox();
    assert.ok(fitBox.x >= 0 && fitBox.x + fitBox.width <= 390, 'and wraps inside the phone: ' + JSON.stringify(fitBox));
    const vmap = page.locator('#viewSite #verifyMap a');
    assert.equal((await vmap.innerText()).trim(), 'Verify on ComEd map \u2197'); assert.equal(await vmap.getAttribute('href'), 'https://experience.arcgis.com/experience/00681790435241dea4bc44922e57151c');
    assert.doesNotMatch(await page.locator('#viewSite').innerText(), /Substation S0589|No capacity|Not this one/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no horizontal scroll with the names line');
    if (process.env.SITEFINDER_SHOTS) await page.screenshot({ path: path.join(process.env.SITEFINDER_SHOTS, 'phone-f575.png') });
    await page.locator('#viewSite .back').click();
    /* a listing as it stood before the rule is sized again from the sides it carries */
    await page.locator('#q').fill('Quarry Ridge'); await page.locator('#go').click();
    await until(page, () => document.querySelectorAll('#findList .site').length === 1 && /Quarry Ridge/.test(document.getElementById('findList').innerText), 'the listing not read again yet');
    assert.match(await page.locator('#findList .site').first().innerText(), /941 Quarry Ridge Rd[\s\S]*1,900 kW free/, 'sized from its own record: it carried 0 kW');
    /* no load capacity: the amber stop, with what generation still has, on the list, the pin and the site screen */
    await page.locator('#q').fill('Miller Farm'); await page.locator('#go').click();
    await until(page, () => document.querySelectorAll('#findList .site').length === 1 && /Miller Farm/.test(document.getElementById('findList').innerText), 'the listing with no load capacity');
    const noLoad = page.locator('#findList .site').first();
    assert.match(await noLoad.innerText(), /940 Miller Farm Rd[\s\S]*No load · 232 kW generation/);
    assert.match(await noLoad.locator('.pill').getAttribute('class'), /\bpartial\b/, 'amber on the list');
    const sidedPin = page.locator('.csPin span.side');
    assert.equal(await sidedPin.count(), 1, 'its pin');
    assert.equal(await sidedPin.innerText(), 'Gen 232 kW');
    assert.equal(await sidedPin.evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(163, 101, 20)');
    await noLoad.click();
    await until(page, () => /W777/.test(document.getElementById('viewSite').innerText), 'its site view');
    assert.equal(await page.locator('#viewSite .pill').first().innerText(), 'No load capacity on W777 · 232 kW net generation capacity');
    assert.equal(await page.locator('#viewSite #genSide').count(), 0, 'a circuit with no load capacity has no figure to qualify');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no horizontal scroll with the long pill');
    await page.locator('#viewSite .back').click();
    /* NEVER A NO-GO FROM HOSTING CAPACITY ALONE (2026-12-29): a circuit published at 0 kW on both sides is amber and
       to verify with the utility, on the list, the pin and the site screen. It read "No capacity" in red. */
    await page.locator('#q').fill('Verify First'); await page.locator('#go').click();
    await until(page, () => document.querySelectorAll('#findList .site').length === 1 && /Verify First/.test(document.getElementById('findList').innerText), 'the listing with nothing published');
    const dead = page.locator('#findList .site').first();
    assert.match(await dead.innerText(), /942 Verify First Rd[\s\S]*0 kW published \u00b7 verify/);
    assert.match(await dead.locator('.pill').getAttribute('class'), /\bpartial\b/, 'amber'); assert.doesNotMatch(await dead.locator('.pill').getAttribute('class'), /\bblocked\b/);
    assert.deepEqual(await page.locator('.csPin span.side').evaluateAll(els => els.map(e => e.textContent.trim())), ['Verify'], 'its pin says Verify, in amber');
    await dead.click();
    await until(page, () => /X900/.test(document.getElementById('viewSite').innerText), 'its site view');
    assert.equal(await page.locator('#viewSite .pill').first().innerText(), '0 kW published on X900 \u00b7 verify with the utility');
    assert.match(await page.locator('#viewSite .pill').first().getAttribute('class'), /\bpartial\b/);
    assert.equal((await page.locator('#viewSite #verifyMap a').innerText()).trim(), 'Verify on ComEd map \u2197');
    assert.match(await page.locator('#viewSite').innerText(), /A published map is an estimate: verify with the utility before ruling this site out\./);
    /* the task's third case: nothing published on either side needs the utility's pre-application report and manual verification */
    assert.equal(await page.locator('#viewSite #storageVerdict').getAttribute('data-fit'), 'verify');
    assert.match(await page.locator('#viewSite #storageVerdict').innerText(), /^Storage verdict: Needs ComEd pre-application and manual verification\./);
    assert.doesNotMatch(await page.locator('#viewSite').innerText(), /No capacity|Not this one|circuit is full/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.locator('#viewSite .back').click();
    /* saved list, account */
    await tab(page, 'saved');
    await page.locator('#savedList .site').waitFor();
    assert.match(await page.locator('#savedList').innerText(), /5730 W Dempster St[\s\S]*Call · Spoke — interested/);
    await tab(page, 'account');
    await until(page, () => /Sign out/.test(document.getElementById('viewAccount').innerText), 'the account page');
    assert.match(await page.locator('#viewAccount').innerText(), /Test Rep[\s\S]*chileasing\.com[\s\S]*Install on your phone[\s\S]*Sign out/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no horizontal scroll on a phone');
    await page.screenshot({ path: '/tmp/sitefinder-app-account.png', fullPage: true });
    await page.locator('#signOut').click();
    await page.locator('#viewSignin').waitFor({ state: 'visible' });
    assert.deepEqual(errors, []);
    console.log('Site Finder app passed: sign-in gate, the ComEd battery map with its record sheet, near-me listings with circuits and scores, site screen with facts, fit, lease offer, proposal, call sheet and save, saved list, account, sign-out.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
