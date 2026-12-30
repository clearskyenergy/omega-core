/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   GET /api/figure?key=<figure>&part=<n> — one part of a character model, for
   verified ClearSky staff only (verify-token.js decides who that is).
   X-Figure-Parts says how many parts there are. The browser keeps a part but
   asks again each time (no-cache + ETag), so a sign-out closes it. */
'use strict';
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var V = require('./_lib/verify-token.js');
var F = require('./_lib/figure-files.js');

module.exports = function (req, res) {
  res.setHeader('Cache-Control', 'private, no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'GET only' }); }
  var m = /^Bearer\s+(.+)$/i.exec(String((req.headers && req.headers.authorization) || ''));
  if (!m) return res.status(401).json({ error: 'sign in first' });
  return V.verifyIdToken(m[1]).then(function (caller) {
    if (!caller.staff) return res.status(403).json({ error: 'ClearSky staff only' });
    var q = req.query || {}, name = F.fileOf(q.key);
    if (!name) return res.status(404).json({ error: 'no such figure' });
    var file = path.join(__dirname, '_lib', 'figures', name);
    var size = fs.statSync(file).size, parts = Math.ceil(size / F.PART);
    var raw = q.part === undefined ? '0' : String(q.part), part = /^\d{1,3}$/.test(raw) ? Number(raw) : -1;
    if (part < 0 || part >= parts) return res.status(416).json({ error: 'no such part' });
    var start = part * F.PART, buf = Buffer.alloc(Math.min(F.PART, size - start)), fd = fs.openSync(file, 'r');
    try { fs.readSync(fd, buf, 0, buf.length, start); } finally { fs.closeSync(fd); }
    var tag = '"' + crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32) + '"';
    res.setHeader('ETag', tag);
    res.setHeader('X-Figure-Parts', String(parts));
    res.setHeader('Content-Type', 'model/gltf-binary');
    if (String(req.headers['if-none-match'] || '').replace(/^W\//, '') === tag) return res.status(304).end();
    return res.status(200).send(buf);
  }).catch(function (e) {
    var s = e.status || 500;
    if (s >= 500) console.error('[figure]', e);
    return res.status(s).json({ error: s >= 500 ? 'the figure could not be read' : e.message });
  });
};
