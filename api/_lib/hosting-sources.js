/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   THE ONE LIST OF PUBLISHED HOSTING CAPACITY, SERVER-SIDE (DESIGN C6,
   2026-10-17, Tommy: "the circuit step must work across IL, FL, GA, NJ, AZ,
   CA, CT, MA, RI: identify the serving utility at the point, read its
   PUBLISHED hosting capacity where one exists, say plainly where none is
   published, and give the person the utility's own map to verify").

   One entry per investor-owned utility and large public power system in the
   nine states, each with its EIA ids, what it publishes, where, in which
   units, which layers must be read together, and how a raw row becomes a
   circuit. Every figure here was checked live on 2026-10-17 (the research
   and its adversarial verification are the source; where they disagreed the
   verification won); Arizona was checked again, utility by utility, on
   2026-10-20 (docs/HOSTING-ARIZONA.md: the list, the links, the terms);
   Texas was added, utility by utility, on 2026-10-28 (docs/HOSTING-TEXAS.md:
   no Texas utility publishes distribution hosting capacity, and the PUCT's
   own service-area layers are licensed to Platts MSA holders, so they are
   never queried). Pure
   CommonJS, ES5, no I/O: the door (api/hosting-capacity.js) does the asking.

   WHY IT IS SERVER-ONLY. ComEd answers only with its own viewer's Referer,
   which a browser cannot set; Eversource's navigator and National Grid's
   portal do not all send CORS headers; and the field maps and unit rules are
   the curated research (CLAUDE.md, IP protection). The browser gets the
   answer and, from GET /api/hosting-capacity?coverage=1, a projection that
   names utilities and statuses — never a URL and never a field.

   ComEd is named through api/_lib/comed-service.js (SERVICE, headers()),
   never a pasted URL: that file stays the one server-side ComEd constant.

   WHAT A STATUS MEANS
     verified   a point query returned features on 2026-10-17; read it.
     metadata   the service answers but no point query was proven.
     candidate  a layer exists whose units or provenance are unproven.
     account    published only to registered users; OMEGA never reads it.
     none       no hosting capacity is published; say so and link the
                utility's own process.

   WHAT A PERSON IS HANDED (publication(): the list the circuit step draws
   of every utility that may serve the point) is the status in words, the
   `route` the utility offers instead of a map (an Arizona Pre-Application
   Report, a co-op's engineering review), its own page (`viewerUrl`) and,
   where the utility publishes one for people, its own address lookup
   (`check`: SRP's, APS's Service Areas Viewer, Mesa's service-area map).
   Pages a person opens, never a service URL or a field.

   NORMALISATION (pinned by scripts/tests/thostingsources.js)
     units     everything leaves here in kW. MW × 1000; a kVA figure (LADWP)
               is carried as kW at unity and the note says kVA.
     strings   '0.38', '.2663', '5526.2 kW', 'Redacted' (= not published).
     lists     Ameren's comma lists line up by position, one circuit each.
     bands     'Less than 100 kW AC' -> {minKw:0,maxKw:100}; the low end is
               judged, never the high one.
     basis     storage = the published two-way figure, or min(gen, load);
               a generation-only figure is basis 'gen' and the verdict says
               the charging side is not published.
     queue     per source (`queue`): 'subtract' where the figure and the
               queue are published at the same grain and the figure is not
               proven net (ComEd, proven gross; ACE); 'netted' where it is
               proven net (PSE&G); 'context' where a SECTION figure sits
               beside a FEEDER queue (PG&E, National Grid, Eversource, RI,
               UI, Rockland — its QUEUED_DER is "Feeder DG In Queue (MW)"
               beside PV_SECTION, "Section Hosting Capacity"): no utility
               publishes that subtraction, so the queue is shown beside the
               figure, never taken from it, and queuedKw is null ("no queue
               is published with this figure"). Where none is published at
               all it is null too.
     restriction  a cap on the size of new DER (ACE's PHI_Restrictions_
               Public, 0/50/150/250/500 kW) is applied AFTER the queue is
               taken from the hosting figure: min(max(0, figure − queue),
               restriction). It is a per-project ceiling, not room the queue
               is counted against. */
'use strict';
var CS = require('./comed-service');

/* Cached rows carry this: a new release's rules never serve an old row.
   .2 (2026-10-17, review): Rockland's feeder queue is context, a JCP&L band
   survives storage mode, ACE's restriction caps after the queue, a group
   answers only for a utility of its own state, and no partial reading or
   one cut short by the time budget is ever kept.
   2026-10-20: Arizona utility by utility, and the City of Mesa's own
   service-area map in the territory (a cached territory answer for a Mesa
   point predates it).
   2026-10-28: Texas utility by utility (docs/HOSTING-TEXAS.md): every entry
   is `none`, each with the route its utility offers instead and the PUCT's
   own public boundary viewer as the person's check.
   2026-12-08: PJM expansion — BGE, Pepco, Delmarva, PECO, FirstEnergy OH, AEP Ohio, AES Ohio added as verified. */
var VERSION = 'hosting-sources-2026-12-08.1';   /* PJM utilities added */
var VERIFIED_AT = '2026-10-17';
var AZ_VERIFIED_AT = '2026-10-20';
var TX_VERIFIED_AT = '2026-10-28';
var STATES = ['IL', 'FL', 'GA', 'NJ', 'AZ', 'CA', 'CT', 'MA', 'RI', 'TX', 'MD', 'PA', 'OH', 'VA', 'DE', 'DC', 'WV'];
var MODES = ['storage', 'export', 'load'];
var DOE_ATLAS = 'https://www.energy.gov/eere/us-atlas-electric-distribution-system-hosting-capacity-maps';
