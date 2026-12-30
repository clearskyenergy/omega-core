/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   api/_lib/figure-files.js — the ONE list of character models a signed-in
   ClearSky person may load. The files sit in api/_lib/figures/, which Vercel
   does not serve: they are third-party likenesses for internal use, so the
   only way out is api/figure.js. A key is looked up here and never joined
   into a path, so a request cannot name a file. */
'use strict';
var FILES = {
  'rigged': 'victor-von-doom.glb',
  'v2': 'dr-doom-v2.glb',
  'v2-animated': 'dr-doom-v2-animated.glb',
  'mask': 'doctor-dooms-mask.glb',
  'ironman': 'iron-man.glb',
  'witchking': 'witch-king.glb',
  'onering': 'the-one-ring.glb'
};
/* A function answer is capped at 4.5 MB, so a model leaves in parts. */
var PART = 4 * 1000 * 1000;
module.exports = {
  FILES: FILES,
  PART: PART,
  fileOf: function (key) {
    return Object.prototype.hasOwnProperty.call(FILES, String(key)) ? FILES[key] : null;
  }
};
