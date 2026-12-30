/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   api/figure.js: the character models are for verified ClearSky staff only.
   Tokens here are really signed, against a stand-in for Google's certificate. */
'use strict';
var assert = require('assert'), crypto = require('crypto'), fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..', '..'), DIR = path.join(ROOT, 'api', '_lib', 'figures');
var pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
var pem = pair.publicKey.export({ type: 'spki', format: 'pem' });
global.fetch = function () { return Promise.resolve({ ok: true, status: 200, headers: { get: function () { return 'max-age=3600'; } }, json: function () { return Promise.resolve({ k1: pem }); } }); };
var figure = require('../../api/figure.js'), F = require('../../api/_lib/figure-files.js');
function b64(o) { return Buffer.from(JSON.stringify(o)).toString('base64url'); }
function token(over) {
  var now = Math.floor(Date.now() / 1000), c = { aud: 'clearsky-portal', iss: 'https://securetoken.google.com/clearsky-portal', sub: 'u', iat: now - 5, exp: now + 600, email: 'a@clearsky-usa.com', email_verified: true };
  Object.keys(over || {}).forEach(function (k) { c[k] = over[k]; });
  var s = b64({ alg: 'RS256', kid: 'k1' }) + '.' + b64(c);
  return s + '.' + crypto.createSign('RSA-SHA256').update(s).sign(pair.privateKey).toString('base64url');
}
function ask(q, tok, more) {
  var headers = more || {}; if (tok) headers.authorization = 'Bearer ' + tok;
  var out = { headers: {} }, res = { setHeader: function (k, v) { out.headers[k] = v; }, status: function (s) { out.status = s; return res; }, json: function (b) { out.body = b; }, send: function (b) { out.body = b; }, end: function () { out.body = null; } };
  return Promise.resolve(figure({ method: 'GET', headers: headers, query: q }, res)).then(function () { return out; });
}
(async function () {
  assert.strictEqual((await ask({ key: 'rigged' })).status, 401, 'no sign-in');
  assert.strictEqual((await ask({ key: 'rigged' }, 'a.b.c')).status, 401, 'not a token');
  assert.strictEqual((await ask({ key: 'rigged' }, token({ email: 'a@example.com' }))).status, 403, 'another company');
  assert.strictEqual((await ask({ key: 'rigged' }, token({ email_verified: false }))).status, 403, 'an unverified address');
  assert.strictEqual((await ask({ key: 'rigged' }, token({ exp: 1000 }))).status, 401, 'an expired token');
  var good = token();
  for (var bad of ['../figure-files.js', 'constructor', '__proto__', '', undefined]) assert.strictEqual((await ask({ key: bad }, good)).status, 404, 'key ' + bad);
  for (var p of ['-1', '99', 'x', '1.5']) assert.strictEqual((await ask({ key: 'rigged', part: p }, good)).status, 416, 'part ' + p);
  for (var key of Object.keys(F.FILES)) {
    var first = await ask({ key: key, part: '0' }, good), parts = Number(first.headers['X-Figure-Parts']), all = [first.body];
    assert.strictEqual(first.status, 200, key); assert(/private/.test(first.headers['Cache-Control']));
    for (var i = 1; i < parts; i++) all.push((await ask({ key: key, part: String(i) }, good)).body);
    all.forEach(function (b) { assert(b.length <= 4.5 * 1000 * 1000, key + ': a part fits a function answer'); });
    assert(Buffer.concat(all).equals(fs.readFileSync(path.join(DIR, F.FILES[key]))), key + ': the parts make the file');
    assert.strictEqual((await ask({ key: key, part: '0' }, good, { 'if-none-match': first.headers.ETag })).status, 304);
    assert.strictEqual((await ask({ key: key, part: '0' }, null, { 'if-none-match': first.headers.ETag })).status, 401, 'a kept copy still asks for the sign-in');
  }
  var root = {}; new Function('window', fs.readFileSync(path.join(ROOT, 'omega-doom.js'), 'utf8'))(root);
  Object.keys(root.OmegaDoom.figures).forEach(function (k) { assert(F.fileOf(k), 'the page can pick ' + k + ', so the server has it'); });
  assert(!fs.existsSync(path.join(ROOT, 'assets', 'doom')), 'no model is left in the public folder');
  ['mission.html', 'jarvis.html', 'doom-hologram.html', 'omega-doom.js'].forEach(function (f) { assert(!/assets\/doom\//.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), f + ' names no public model'); });
  console.log('PASS: the figures need a verified ClearSky sign-in, and arrive whole');
})().catch(function (e) { console.error(e); process.exit(1); });
