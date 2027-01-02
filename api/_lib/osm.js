/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.

   osm.js — THE ONE RECORD OF OPENSTREETMAP'S CREDIT AND LICENCE
   (2026-12-27, Tommy, of https://www.openstreetmap.org/copyright: "Add this
   data into the system").

   OpenStreetMap's data is open data, licensed under the Open Data Commons
   Open Database License (ODbL) by the OpenStreetMap Foundation. The page
   above, and the Foundation's Attribution Guidelines, were read on
   2026-12-27. What they ask of anyone who uses the data, and what this file
   exists to hold in one place:

     1. CREDIT. "You are free to copy, distribute, transmit and adapt our
        data, as long as you credit OpenStreetMap and its contributors." The
        credit names OpenStreetMap ("© OpenStreetMap contributors" is
        accepted) and makes clear the data is available under the Open
        Database License, by linking to the copyright page. On paper, or in
        a PDF or a deck that is printed, a link cannot be followed, so the
        address is WRITTEN OUT: https://www.openstreetmap.org/copyright.
     2. WHERE. Beside the data, or where the document's other credits are.
        Only where OpenStreetMap's data is actually used: a study in which
        the map did not answer carries no OpenStreetMap fact and no credit.
     3. SHARE ALIKE. "If you alter or build upon our data, you may
        distribute the result only under the same licence." The platform
        reads OpenStreetMap at the moment a study runs and prints what it
        read; it keeps no copy and builds no database from it. A feature
        that STORED OpenStreetMap's data and handed it on would be a
        derivative database and is a legal question first.
     4. NO WARRANTY, NO ENDORSEMENT. OpenStreetMap and its contributors
        neither endorse a use of the data nor warrant it. It is mapped by
        volunteers: what is not on the map may still be on the ground.
     5. THE SERVERS ARE NOT OURS. The Foundation offers no free API or tiles
        for other people's products. The platform reads through the public
        Overpass servers (SERVERS below, the ONE list for every server-side
        reader), with the identifying header their policy asks for and one
        query a study, asked once more only where the server refused it
        (api/grid-atlas.js `overpass`, the ONE client), never through
        OpenStreetMap's own editing API.

   Every page, deck and thread that prints an OpenStreetMap fact takes its
   words from here. A second copy of this line is how one of them goes stale.
   Legal sign-off on the licence is the company's before the data is relied
   on commercially; this file records what was read, not advice.

   Pure, ES5, no dependencies: server libraries require it, and the browser
   gets the words in the study's answer. */
'use strict';

var URL = 'https://www.openstreetmap.org/copyright';
/* THE SERVERS ASKED, IN ORDER (2027-01-02, a New Jersey sweep: seven studies in a row said "no gas pipeline is mapped
   within 15.5 mi", one of them with Transco 4.4 mi off). Each is asked only for the country's data, so a server
   belongs here only if it holds the whole planet AND its operator's terms, read on the day given, allow this use.

     overpass.private.coffee   the whole planet. Terms read 2027-01-02: free, no rate limit, "including commercial use",
                               a meaningful User-Agent, and a donation asked of commercial users. Its operator ran
                               overpass.kumi.systems, which now answers every request 429 and is off this list.
     overpass-api.de           the whole planet, run for the OpenStreetMap community. Its policy, read 2027-01-02, says
                               use in commercial apps "is against the usage policy in pretty much all cases". It was the
                               first asked until this date. It is second now, asked only when the first did not answer,
                               and taking it off altogether is the company's decision.

   Off the list: overpass.osm.ch holds SWITZERLAND. It answered every American address with a well-formed nothing, and
   that nothing was read as "none mapped". overpass.openstreetmap.fr is reserved for people editing the map. */
var SERVERS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass-api.de/api/interpreter'];
/* Overpass says a query it gave up on with a 200, whatever it had found by then (often nothing) and a remark. That is a
   failure, never an answer. */
function gaveUp(answer) { return /error|timed out|out of memory/i.test(String(answer && answer.remark || '')); }
var CREDIT = {
  key: 'osm',
  name: 'OpenStreetMap',
  holder: '\u00a9 OpenStreetMap contributors',
  licence: 'Open Database License (ODbL) 1.0',
  licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  url: URL,
  read: '2026-12-27',
  /* the whole credit in one sentence, the address written out so it survives a printed page */
  line: 'Map data \u00a9 OpenStreetMap contributors, available under the Open Database License: ' + URL,
  caveat: 'OpenStreetMap is mapped by volunteers: what is not on the map may still be on the ground. Neither OpenStreetMap nor its contributors endorse or warrant this use of the data.'
};

/* The credit as a study's answer carries it. `what` names the facts that came from the map, so the reader knows
   which lines of the page the credit belongs to: ['hydrants', 'roads']. No facts, no credit. */
function credit(what) {
  var list = (what || []).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  if (!list.length) return null;
  return { key: CREDIT.key, name: CREDIT.name, holder: CREDIT.holder, licence: CREDIT.licence, url: CREDIT.url, line: CREDIT.line, caveat: CREDIT.caveat,
    what: list, words: sentence(list) + ': ' + CREDIT.line.charAt(0).toLowerCase() + CREDIT.line.slice(1) + '.' };
}
/* "Hydrants, roads and corridors" */
function sentence(list) {
  var s = list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/* the line for a key a caller names ('osm'), or '' for anything else: a browser names a credit, it never writes one */
function lineFor(key) { return key === CREDIT.key ? CREDIT.line : ''; }

module.exports = { CREDIT: CREDIT, URL: URL, SERVERS: SERVERS, gaveUp: gaveUp, credit: credit, lineFor: lineFor };
