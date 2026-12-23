/* scripts/_lib/local-caller.js — ONE local caller for a script that runs the platform's real endpoint code.
   © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   The hosted doors verify a Firebase token and the caller's plan before they
   do any work, and that does not change. A script on ClearSky's OWN machine
   (the Office's Land and Dev Co desks, a person at a terminal) has no tenant
   and no token; it runs the SAME engine code as ClearSky itself, never a copy
   of it, the way scripts/intake-sites.js and scripts/intake-order.js run the
   real endpoints. This answers the sign-in for that one caller, in this
   process only.

   What it is not: a key, a bypass a browser can reach, or anything deployed.
   scripts/ never ships; a serverless runtime is refused below; no hosted gate
   reads this file. A metered source (the licensed parcel data) is NOT opened
   by it: site-engines.js asks the public layers unless a person passes
   --licensed with the key already in their own environment. */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..', '..');
var CALLER = { uid: 'local-script', email: '', orgId: 'clearsky-usa.com', staff: true, local: true, claims: { email_verified: true } };

function install() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.FUNCTION_TARGET)
    throw new Error('local-caller is for a script on ClearSky\'s own machine; it is refused on a server');
  var V = require(path.join(ROOT, 'api', '_lib', 'verify-token'));
  if (V.__localCaller) return V.__localCaller;
  var real = V.authenticateWithTier;
  V.authenticateWithTier = function () { return Promise.resolve({ caller: CALLER, billing: {}, tier: 'enterprise' }); };
  V.__localCaller = function restore() { V.authenticateWithTier = real; delete V.__localCaller; };
  return V.__localCaller;
}

module.exports = { install: install, CALLER: CALLER, ROOT: ROOT };
