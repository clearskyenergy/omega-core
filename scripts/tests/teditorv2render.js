/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 *
 * Omega Maximus: the presentation image (omega-editor-v2-render.js;
 * 2026-12-29, Tommy: "make sure the 3d imaging works perfectly when we
 * render it … update both environments").
 *
 * The picture is an image EDIT of the 3D view, so the words that go with it
 * must describe what is drawn and nothing else: a battery with no pad is not
 * put on one, a fence is asked for only where one is drawn, and what the
 * service refuses is said in words a person can act on. The words are read
 * off the real 3D scene of a real document here.
 */
'use strict';
var assert = require('assert');
var fs = require('fs');
var path = require('path');
global.window = global;
require('../../omega-editor-v2-geom.js');
var D = require('../../omega-editor-v2-doc.js');
var V3 = require('../../omega-editor-v2-3d.js');
var R = require('../../omega-editor-v2-render.js');
var ROOT = path.join(__dirname, '..', '..');

var n = 0;
function check(cond, msg) { assert.ok(cond, msg); n++; }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); n++; }

var st = D.createState();
st.doc.name = 'Mesa Yard';
var b = D.add(st, { type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS', x: 100, y: 100, w: 20, h: 8, kw: 500, kwh: 1000 });
D.add(st, { type: 'equip', layer: 'equipment', key: 'xfmr', label: 'Transformer', x: 130, y: 100, w: 6, h: 6 });

/* ── what is in the view ── */
var f = R.facts(V3.sceneOf(st.doc), { imagery: false, when: new Date(2026, 5, 21, 13, 0) });
eq([f.name, f.batteries, f.batteryLenFt, f.padded, f.bare, f.fenced, f.bollards, f.transformers, f.hour], ['Mesa Yard', 1, 20, 0, 1, false, 0, 1, 13], 'a bare 20 ft battery and a transformer, read off the scene');
var p = R.prompt(f, 'day');
check(/20 ft ISO-format battery containers/.test(p), 'a 20 ft unit is asked for as a 20 ft unit');
check(/with no concrete pad under them/.test(p) && !/low concrete pad exactly/.test(p), 'a battery with no pad is not put on one');
check(/There is no fence in the view: do not add one\./.test(p), 'no fence drawn, none asked for');
check(!/bollard/i.test(p), 'nor bollards');
check(!/transformers[^.]*concrete pad/i.test(p), 'the transformer is not given a pad the drawing does not have');
check(/The ground in the view is plain/.test(p), 'with no photo under the model the ground is said to be plain');
check(/high midday sun/.test(p), 'the light follows the hour the view is set to');

/* ── the pad, the fence and the bollards follow the drawing ── */
D.patch(st, b, { pad: { on: true, marginFt: 2 } });
var g = D.guard(st, [b], { bollards: true });
f = R.facts(V3.sceneOf(st.doc), { imagery: true, when: new Date(2026, 5, 21, 7, 0) });
eq([f.padded, f.bare, f.fenced, f.securityFence, f.bollards > 20, f.imagery], [1, 0, true, true, true, true], 'pad, security fence and bollards are read off the scene');
p = R.prompt(f, 'day');
check(/each on a low concrete pad exactly the size the view shows/.test(p), 'the pad is asked for at the size drawn');
check(/Security fencing: galvanised chain-link[^.]*exactly on the line the view shows and no larger/.test(p), 'the fence is held to the line drawn');
check(/Yellow steel safety bollards stand exactly where the view shows/.test(p), 'the bollards are held to where they are drawn');
check(/real aerial photograph of the place: keep every road/.test(p), 'with the photo under the model the place is not to be redrawn');
check(/early morning light/.test(p), '7 am is morning light');
check(/low warm evening light/.test(R.prompt(f, 'dusk')), 'Dusk is a look, whatever the hour');
check(/spare and technical/.test(R.prompt(f, 'clean')), 'Clean is a look');
eq(R.prompt(f, 'nonsense'), R.prompt(f, 'day'), 'an unknown look is Daylight');
check(R.prompt(f, 'day').length <= 3000, 'the words fit what the service reads');
/* a second battery with no pad beside the first */
D.add(st, { type: 'equip', layer: 'equipment', key: 'bess', label: 'BESS 2', x: 100, y: 160, w: 40, h: 8 });
f = R.facts(V3.sceneOf(st.doc), {});
eq([f.batteries, f.padded, f.bare, f.batteryLenFt], [2, 1, 1, 40], 'one padded, one not');
check(/on a low concrete pad only where the view shows a slab/.test(R.prompt(f, 'day')) && /40 ft ISO/.test(R.prompt(f, 'day')), 'and the words say so');
/* a cabinet is not a container */
check(/outdoor battery cabinets/.test(R.prompt({ batteries: 1, batteryLenFt: 6, bare: 1, mounts: [] }, 'day')), 'a 6 ft unit is a cabinet');
/* arrays */
var pa = R.prompt({ arrays: 2, kwdc: 300, mounts: ['rooftop', 'canopy'], batteries: 0 }, 'day');
check(/Rooftop arrays lie flat on the roof surface/.test(pa) && /Canopy arrays are raised on steel columns/.test(pa), 'each mount is told what it stands on');
check(!/Battery storage/.test(pa), 'no battery, no battery sentence');

/* ── what comes back ── */
check(R.safeImage('data:image/png;base64,AAAA') && R.safeImage('https://cdn.example.com/a.png'), 'an image is a data URL of an image or an https URL');
check(!R.safeImage('javascript:alert(1)') && !R.safeImage('data:text/html;base64,AAAA') && !R.safeImage('http://example.com/a.png') && !R.safeImage(''), 'anything else is never put in the page');
eq(R.fileName('Mesa Yard / Phase 1', 'day', 'render'), 'mesa-yard-phase-1-render.png', 'the file is named for the site');
eq(R.fileName('Mesa Yard', 'dusk', 'render'), 'mesa-yard-render-dusk.png', 'and the look');
eq(R.fileName('', 'graded', 'graded'), 'site-graded.png', 'a graded view says so');
check(/Sign in/.test(R.refusal(401, { error: 'Sign in to render.' })), '401: sign in');
check(/Omega Maximus or Omega Plans/.test(R.refusal(403, { error: 'This module is not in your package' })) && /Modules page/.test(R.refusal(403, null)), '403 from the package names the modules and where to opt in');
eq(R.refusal(403, { error: 'tenant is not active' }), 'tenant is not active', 'another 403 is said as the server said it');
check(/too large/.test(R.refusal(413, null)) && /busy/.test(R.refusal(429, null)), '413 and 429 are named');
eq(R.refusal(502, { error: 'Render failed: Google AI returned no image.' }), 'Render failed: Google AI returned no image.', 'a failed render carries the service\'s own words');
check(/ARTIST\u2019S IMPRESSION/.test(R.STAMP) && /not a construction document/.test(R.STAMP), 'every result is marked an artist\'s impression');

/* ── the page and the server ── */
var page = fs.readFileSync(path.join(ROOT, 'editor-v2.html'), 'utf8');
check(page.indexOf('omega-editor-v2-render.js') > 0 && page.indexOf('omega-editor-v2-render.js') < page.indexOf('omega-editor-v2-3d.js'), 'the page loads it before the 3D view that offers it');
var src = fs.readFileSync(path.join(ROOT, 'omega-editor-v2-render.js'), 'utf8');
check(!/AIza|sk-[A-Za-z0-9]{8}|api[_-]?key\s*[:=]/i.test(src), 'no key is in the browser: the service holds it');
check(/var SERVICE = '\/api\/render'/.test(src), 'it asks the one render service, on this host');
var api = fs.readFileSync(path.join(ROOT, 'api', 'render.js'), 'utf8');
check(/withCaller\(caller, 'plansets'\)/.test(api) && /withCaller\(caller, 'maximus'\)/.test(api), 'the server opens it to a package with Omega Plans or Omega Maximus (scripts/test-package-admin-producers.js runs the gate)');

console.log('teditorv2render: ' + n + ' checks passed');
