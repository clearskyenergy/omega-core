/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   tsitevicinity.js — what stands on and around a site (api/_lib/site-vicinity.js), read off what the public services
   REALLY answer (scripts/_lib/vicinity-samples.js: the Census, the wetlands inventory, the soil survey, EPA's
   register, USGS's elevation service, FEMA's building record and OpenStreetMap, each read on 2026-12-27 and trimmed).

   What is held: every parser reads the real answer's own field names; a distance the parser gives is the distance an
   independent great-circle sum gives; a service that did not answer is "not read" and never "none"; an empty map is
   never believed; and OpenStreetMap's credit (api/_lib/osm.js, the ONE record) rides with its facts and only with
   them, with the address written out. No network: the samples are a file. */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..', '..');
var V = require(path.join(ROOT, 'api/_lib/site-vicinity.js')), OSM = require(path.join(ROOT, 'api/_lib/osm.js'));
var Q = require(path.join(ROOT, 'api/_lib/bess-qualification.js')), F = require(path.join(ROOT, 'api/_lib/feasibility.js')), M = require(path.join(ROOT, 'api/_lib/monday.js'));
var S = require(path.join(ROOT, 'scripts/_lib/vicinity-samples.js')), BF = require(path.join(ROOT, 'scripts/_lib/bess-fixtures.js'));
var pass = 0, fail = 0, waits = [];
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? ' ' + JSON.stringify(extra).slice(0, 900) : '')); } }
function plain(x) { return JSON.parse(JSON.stringify(x)); }
function near(a, b, tol) { return a != null && Math.abs(a - b) <= tol; }
/* an independent measure: great-circle metres between two points, and from a point to a rectangle's edge */
function hav(a, b) { var R = 6371008.8, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r, s = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin(dLng / 2), 2); return 2 * R * Math.asin(Math.sqrt(s)); }
function toBox(p, ring) {
  var lats = ring.map(function (x) { return x[0]; }), lngs = ring.map(function (x) { return x[1]; });
  var c = [Math.max(Math.min.apply(null, lats), Math.min(Math.max.apply(null, lats), p[0])), Math.max(Math.min.apply(null, lngs), Math.min(Math.max.apply(null, lngs), p[1]))];
  return hav(p, c);
}
var FT = 3.28084;

/* 1. the ONE record of OpenStreetMap's credit and licence */
var C = OSM.CREDIT;
ok('the credit names OpenStreetMap and its contributors', /OpenStreetMap/.test(C.line) && /contributors/.test(C.line) && C.holder === '\u00a9 OpenStreetMap contributors');
ok('it says the data is under the Open Database License', /Open Database License/.test(C.line) && /ODbL/.test(C.licence));
ok('the address is written out, so a printed page carries it', C.line.indexOf('https://www.openstreetmap.org/copyright') >= 0 && C.url === 'https://www.openstreetmap.org/copyright');
ok('it says when the licence page was read', /^\d{4}-\d{2}-\d{2}$/.test(C.read));
ok('no facts, no credit', OSM.credit([]) === null && OSM.credit(null) === null);
var one = OSM.credit(['roads', 'hydrants', 'roads']);
ok('a credit names the facts it covers, each once', one && one.what.join() === 'roads,hydrants' && /^Roads and hydrants: map data \u00a9 OpenStreetMap contributors/.test(one.words) && /openstreetmap\.org\/copyright\.$/.test(one.words));
ok('it carries the no-warranty caveat', /volunteers/.test(one.caveat) && /endorse or warrant/.test(one.caveat));
ok('a browser names a credit, it never writes one', OSM.lineFor('osm') === C.line && OSM.lineFor('anything else') === '' && OSM.lineFor() === '');
var osmUsers = ['api/_lib/site-vicinity.js', 'api/_lib/bess-qualification.js', 'api/_lib/feasibility.js', 'api/_lib/feasibility-deck.js', 'api/_lib/monday.js', 'api/site-tracker.js', 'clearsky-sitefinder.html'];
ok('nobody else writes the copyright address: the record is the one copy', osmUsers.every(function (f) { return fs.readFileSync(path.join(ROOT, f), 'utf8').indexOf('openstreetmap.org/copyright') < 0 || f === 'clearsky-sitefinder.html'; }),
  osmUsers.filter(function (f) { return fs.readFileSync(path.join(ROOT, f), 'utf8').indexOf('openstreetmap.org/copyright') >= 0; }));

/* 2. the query: one union, the tags the gates need, the radii from the lot */
var H = S.osm.home, frH = V.frame(H.lat, H.lng, H.ring), ql = V.aroundQuery(frH);
ok('one Overpass query, JSON, with a timeout', /^\[out:json\]\[timeout:25\];\(/.test(ql) && (ql.match(/out /g) || []).length === 2);
['node["emergency"="fire_hydrant"]', 'way["highway"]', 'way["man_made"="pipeline"]', 'way["power"~"^(line|minor_line|cable)$"]', 'way["railway"~"^(rail|light_rail)$"]',
  'way["waterway"~"^(river|stream|canal|drain|ditch)$"]', 'nw["amenity"~"^(school|kindergarten|childcare|place_of_worship|library|community_centre)$"]',
  'nw["emergency"~"^(water_tank|suction_point|fire_water_pond)$"]', 'nwr["amenity"="fire_station"]'].forEach(function (part) { ok('the query asks for ' + part, ql.indexOf(part) >= 0); });
ok('the radii are the sample\'s: the lot\'s reach plus a margin, five miles for a fire station', ql.indexOf('(around:' + H.radii.hydrant + ',') >= 0 && ql.indexOf('(around:' + H.radii.road + ',') >= 0 && ql.indexOf('(around:' + H.radii.community + ',') >= 0 && ql.indexOf('(around:8000,') >= 0, ql);
ok('the lot\'s geometry is drawn (out geom), a fire station only as a point', /\);out geom;nwr\["amenity"="fire_station"\]\(around:8000,[-\d.,]+\);out tags center;$/.test(ql));

/* 3. OpenStreetMap, three real lots */
var aH = V.aroundOf(H.elements, frH);
ok('a subdivision: the map answered, no hydrant is mapped, and that is said as a count of zero (never "none nearby")', aH.status === 'read' && aH.basis === 'lot' && aH.hydrants.mapped === 0 && aH.hydrants.nearestFt === null && aH.hydrants.searchedFt > 600);
ok('footways are not roads', H.elements.filter(function (e) { return e.tags.highway === 'footway'; }).length === 3 && aH.roads.read === H.elements.filter(function (e) { return e.tags.highway && e.tags.highway !== 'footway'; }).length);
ok('the lot\'s road is a named public street, not a service drive', aH.roads.publicRoad && aH.roads.publicRoad.name === 'Saratoga Drive' && aH.roads.publicRoad.klass === 'residential' && aH.roads.frontage.some(function (r) { return r.minor; }));
var station = H.elements.filter(function (e) { return e.tags.amenity === 'fire_station'; })[0];
ok('the nearest fire station by name, its distance the great-circle one', aH.fireStation && aH.fireStation.name === 'Aurora Fire Station 9' && near(aH.fireStation.mi, hav([H.lat, H.lng], [station.lat, station.lon]) / 1609.344, 0.06), aH.fireStation);
ok('nothing that is not there: no corridor, no stream, no community place, no fire water', aH.utilities.length === 0 && aH.water.length === 0 && aH.community.count === 0 && aH.fireWater.length === 0);

var K = S.osm.church, frK = V.frame(K.lat, K.lng, K.ring), aK = V.aroundOf(K.elements, frK);
var church = K.elements.filter(function (e) { return e.tags.amenity === 'place_of_worship'; })[0], line = K.elements.filter(function (e) { return e.tags.power; })[0];
ok('a place of worship beside the lot is read by name', aK.community.count === 1 && aK.community.list[0].name === 'Faith Lutheran Church' && aK.community.list[0].word === 'place of worship' && aK.community.list[0].kind === 'place_of_worship' && !aK.community.list[0].on);
var edge = Math.min.apply(null, church.geometry.map(function (g) { return toBox([g.lat, g.lon], K.ring); })) * FT;
ok('its distance is to the mapped outline, within a few feet of an independent measure', near(aK.community.list[0].ft, edge, 6) && aK.community.list[0].ft < 150 && aK.community.within150 === 1 && aK.community.list[0].side === 'north', { got: aK.community.list[0], independent: Math.round(edge) });
ok('how far the map was searched for community places is said', aK.community.withinFt > 250 && aK.community.withinFt < 400);
ok('a 34.5 kV line across the lot: its voltage from the tag, overhead, crossing', aK.utilities.length === 1 && aK.utilities[0].kind === 'power line' && aK.utilities[0].what === '34.5 kV' && aK.utilities[0].crosses === true && aK.utilities[0].ft === 0 && aK.utilities[0].underground === false && line.tags.voltage === '34500');
ok('the lot\'s public road is the named collector, not the service drive at its edge', aK.roads.frontage[0].minor === true && aK.roads.publicRoad.name === 'Liberty Street' && aK.roads.publicRoad.word === 'collector road');

var Y = S.osm.hydrant, frY = V.frame(Y.lat, Y.lng, Y.ring), aY = V.aroundOf(Y.elements, frY), hyd = Y.elements.filter(function (e) { return e.tags.emergency === 'fire_hydrant'; })[0];
ok('a mapped hydrant: its distance to the lot line, within a few feet of an independent measure', aY.hydrants.mapped === 1 && near(aY.hydrants.nearestFt, toBox([hyd.lat, hyd.lon], Y.ring) * FT, 5) && aY.hydrants.within === 1 && aY.hydrants.withinFt === 400, { got: aY.hydrants, independent: Math.round(toBox([hyd.lat, hyd.lon], Y.ring) * FT) });
ok('the named street, never the unnamed ramp beside it at the same distance', aY.roads.publicRoad && /^(East New York Street|Eola Road)$/.test(aY.roads.publicRoad.name) && !/_link$/.test(aY.roads.publicRoad.klass) && aY.roads.frontage.some(function (r) { return r.klass === 'primary_link'; }), aY.roads.publicRoad);
ok('a road\'s lanes and surface come from its tags', aY.roads.publicRoad.lanes >= 2 && /^(concrete|asphalt)$/.test(aY.roads.publicRoad.surface));
ok('how deep the lot runs from its road is measured', aY.roads.reachFt > 0 && aY.roads.reachFt < 700);
[aH, aK, aY].forEach(function (a, i) {
  ok('lot ' + (i + 1) + ': the answer carries OpenStreetMap\'s credit over what the map was asked for', a.credit && a.credit.key === 'osm' && a.credit.line === C.line && a.credit.what.join() === V.AROUND_WHAT.join() && a.source === 'OpenStreetMap contributors');
});

/* 4. what the map does not carry is made up for neither way: tags the parser reads, on stand-in elements beside the real lot */
function at(dNorthFt, dEastFt) { return { lat: K.lat + dNorthFt / 364000, lon: K.lng + dEastFt / (364000 * Math.cos(K.lat * Math.PI / 180)) }; }
function way(tags, pts) { return { type: 'way', id: 1, geometry: pts.map(function (p) { return at(p[0], p[1]); }), tags: tags }; }
function node(tags, n, e) { var p = at(n, e); return { type: 'node', id: 2, lat: p.lat, lon: p.lon, tags: tags }; }
var extra = K.elements.concat([
  way({ waterway: 'stream', name: 'Stand-in Creek', intermittent: 'yes' }, [[-400, -400], [0, 0], [400, 400]]),
  way({ waterway: 'ditch' }, [[220, -400], [220, 400]]),
  way({ waterway: 'drain', tunnel: 'culvert' }, [[-400, 190], [400, 190]]),
  way({ waterway: 'river', name: 'Far River' }, [[2000, -400], [2000, 400]]),
  node({ emergency: 'suction_point' }, -400, 0), node({ emergency: 'water_tank' }, 600, 0),
  node({ amenity: 'school', name: 'Stand-in School' }, 0, 260), way({ amenity: 'school', name: 'Stand-in School' }, [[-40, 240], [40, 240], [40, 400], [-40, 400], [-40, 240]]),
  node({ amenity: 'library' }, -500, 0), node({ amenity: 'restaurant', name: 'Not a community place' }, 0, 200),
  way({ highway: 'tertiary', name: 'Low Bridge Road', maxheight: '12\'6"', maxweight: '15 st', bridge: 'yes', width: '22 ft' }, [[-152, -400], [-152, 400]])]);
var aX = V.aroundOf(extra, frK), wx = aX.water;
ok('a stream across the lot is read by name, crossing, seasonal', wx[0] && wx[0].name === 'Stand-in Creek' && wx[0].kind === 'stream' && wx[0].crosses === true && wx[0].ft === 0 && wx[0].seasonal === true && wx[0].piped === false);
ok('a ditch and a culverted drain beside it are read as what they are', wx.some(function (w) { return w.kind === 'ditch' && near(w.ft, 70, 4) && !w.crosses; }) && wx.some(function (w) { return w.kind === 'drain' && w.piped === true && near(w.ft, 40, 4); }), wx);
ok('a river well away from the lot is not "beside" it', !wx.some(function (w) { return w.name === 'Far River'; }) && wx.every(function (w) { return w.ft <= V.NEAR_FT; }));
ok('other fire water is listed, nearest first, and is never counted as a hydrant', aX.fireWater.length === 2 && aX.fireWater[0].word === 'suction point' && near(aX.fireWater[0].ft, 250, 5) && aX.fireWater[1].word === 'fire water tank' && aX.hydrants.mapped === 0, aX.fireWater);
ok('a school mapped as a point AND as its grounds is one school, at the nearer of the two', aX.community.list.filter(function (x) { return x.name === 'Stand-in School'; }).length === 1 && near(aX.community.list.filter(function (x) { return x.name === 'Stand-in School'; })[0].ft, 90, 4), aX.community.list);
ok('the five kinds a setback is measured from, and no other amenity', aX.community.count === 3 && !aX.community.list.some(function (x) { return /Not a community/.test(x.name); }) && Object.keys(V.COMMUNITY_PLACE).join() === 'school,kindergarten,childcare,place_of_worship,library,community_centre');
ok('within 150 ft is counted off the lot line', aX.community.within150 === 2);
var shut = V.aroundOf([way({ highway: 'residential', name: 'Gated Lane', access: 'private' }, [[-152, -400], [-152, 400]]), way({ highway: 'residential', name: 'Open Street' }, [[-190, -400], [-190, 400]])].concat(station ? [station] : []), frK);
ok('a private road is never the lot\'s public road, however near', shut.roads.frontage[0].name === 'Gated Lane' && shut.roads.frontage[0].closed === true && shut.roads.publicRoad.name === 'Open Street');
var low = aX.roads.frontage.filter(function (r) { return r.name === 'Low Bridge Road'; })[0];
ok('a road\'s mapped limits ride with it: height, weight, a bridge, a width in feet', low && low.maxHeight === '12\'6"' && low.maxWeight === '15 st' && low.bridge === true && low.widthFt === 22);
var inside = V.aroundOf([way({ amenity: 'school', name: 'Campus' }, [[-900, -900], [-900, 900], [900, 900], [900, -900], [-900, -900]])].concat(H.elements), V.frame(K.lat, K.lng, K.ring));
ok('grounds that hold the whole lot are ON the lot, not a ring 750 ft away', inside.community.list[0].on === true && inside.community.list[0].ft === 0);

/* 5. the judge reads the new facts, and only changes a verdict it must */
function judged(around, over) { var v = BF.vicinity(); v.around = Object.assign({}, v.around, around); return Q.judge(BF.judgeInput(Object.assign({ vicinity: v }, over || {}))); }
function by(q) { var o = {}; q.gates[0].checks.forEach(function (k) { o[k.key] = k; }); return o; }
var base = by(Q.judge(BF.judgeInput()));
var cp = { count: 1, withinFt: 312, within150: 1, list: [{ kind: 'school', word: 'school', name: 'Stand-in School', ft: 90, side: 'east', on: false }] };
var g5 = by(judged({ community: cp }));
ok('a school the map shows inside the setback is named in the space check', /OpenStreetMap maps a school within 312 ft: Stand-in School, 90 ft from the lot line to the east\./.test(g5.space.note), g5.space.note);
ok('and where the building record counted nothing within the distance, a fit is no longer called a pass', base.space.status === 'pass' && g5.space.status === 'conditional' && /measured without it/.test(g5.space.note));
var vHome = BF.vicinity(); vHome.around = Object.assign({}, vHome.around, { community: cp }); vHome.neighbours.residences.within150 = 1;
ok('where the record did count a building there, the school is said and the measured fit stands', by(Q.judge(BF.judgeInput({ vicinity: vHome }))).space.status === base.space.status);
ok('a community place on the lot itself is the host\'s own: said, never a setback', by(judged({ community: { count: 1, withinFt: 312, within150: 1, list: [{ kind: 'place_of_worship', word: 'place of worship', name: '', ft: 0, side: 'north', on: true }] } })).space.status === 'pass');
var gW = by(judged({ water: [{ kind: 'stream', word: 'stream', name: 'Stand-in Creek', ft: 0, crosses: true, piped: false, seasonal: false }] }));
ok('a mapped stream across the lot indicates an environmental study', gW.environmental.status === 'conditional' && /Stand-in Creek, a mapped stream, crossing the lot/.test(gW.environmental.note) && /Study indicated/.test(gW.environmental.value), gW.environmental);
var gD = by(judged({ water: [{ kind: 'ditch', word: 'ditch', name: '', ft: 40, crosses: false, piped: false, seasonal: false }] }));
ok('a ditch is said and is never a trigger on its own', gD.environmental.status === base.environmental.status && /OpenStreetMap also maps a ditch 40 ft from the lot/.test(gD.environmental.note));
var noHyd = { hydrants: { mapped: 0, nearestFt: null, within: 0, withinFt: 400, searchedFt: 650 }, fireWater: [{ word: 'fire pond', ft: 180, side: 'west' }] };
var gF = by(judged(noHyd));
ok('other fire water never passes the hydrant check: it is said, and the fire marshal decides', gF.hydrant.status === 'open' && /Also mapped: a fire pond 180 ft from the lot line/.test(gF.hydrant.note) && /fire marshal/.test(gF.hydrant.note));
ok('with a hydrant inside the distance it is not mentioned', !/Also mapped/.test(by(judged({ fireWater: [{ word: 'fire pond', ft: 180, side: 'west' }] })).hydrant.note));
var lim = BF.vicinity().around.roads; lim.frontage[0].maxHeight = '12\'6"';
ok('a mapped height limit on the lot\'s road is said against the fire engine and the delivery', /Main St is mapped with a height limit of 12'6": check it against the fire engine and the delivery\./.test(by(judged({ roads: lim })).access.note));
ok('an answer from before these readings (no lists at all) is judged as it was', (function () { var v = BF.vicinity(); delete v.around.community; delete v.around.water; delete v.around.fireWater; delete v.around.credit; delete v.credits; var q = Q.judge(BF.judgeInput({ vicinity: v })); return q.verdict.label === 'Conditional Go' && q.credits.length === 0; })());

/* 6. the credit rides with the facts, to the study, the page's words, the deck and the board's thread */
var q = Q.judge(BF.judgeInput());
ok('the judge\'s answer carries the credit when the map was read', q.credits.length === 1 && q.credits[0].line === C.line);
var vFail = BF.vicinity(); vFail.around = { status: 'failed', note: 'OpenStreetMap did not answer.' }; vFail.credits = [];
ok('and none when it was not: no fact, no credit', Q.judge(BF.judgeInput({ vicinity: vFail })).credits.length === 0);
var SP = require(path.join(ROOT, 'api/_lib/portfolio/assess-space.js')), sp = plain(SP.measure(BF.ring(), { ok: true, list: [], source: 'test' }, {}));
function study(over) { return F.compose(Object.assign({ level: 0, scope: 'bess', now: '2026-12-27T12:00:00Z', card: BF.card(), screen: BF.screen(), water: BF.water(), parcel: BF.parcel(), zoningData: require(path.join(ROOT, 'data/zoning/measures.json')), ring: BF.ring(), space: sp, spaceStatute: sp, vicinity: BF.vicinity(), atlas: null }, over || {})); }
var st = study();
ok('the study\'s answer carries it, with the facts it covers', st.credits.length === 1 && st.credits[0].key === 'osm' && st.credits[0].what.indexOf('roads') >= 0 && /https:\/\/www\.openstreetmap\.org\/copyright\.$/.test(st.credits[0].words));
var stGas = study({ vicinity: vFail, atlas: { pipelines: [{ gas: true, distanceKm: 2, operator: 'Stand-in Gas' }], lines: [], radiusKm: 25 } });
ok('the Grid Atlas\'s pipelines are OpenStreetMap\'s too: credited even when the lot\'s surroundings were not read', stGas.credits.length === 1 && stGas.credits[0].what.join() === 'gas pipelines');
ok('nothing from the map in the study, no credit on it', study({ vicinity: vFail }).credits.length === 0 && study({ vicinity: null }).credits.length === 0);
var body = M.updateBody({ verdict: 'Conditional Go', by: 'Olive Owner', at: '2026-12-27T12:00:00Z', reasons: ['a'], next: ['b'], credits: [OSM.lineFor('osm')] });
ok('the board\'s thread carries the credit, the address written out', body.indexOf('Map data \u00a9 OpenStreetMap contributors, available under the Open Database License: https://www.openstreetmap.org/copyright') >= 0);
var long = []; for (var i = 0; i < 6; i++) long.push(new Array(120).join('reason '));
ok('a long reading is cut before the credit, never through it', /openstreetmap\.org\/copyright<\/p>$/.test(M.updateBody({ verdict: 'x', reasons: long, next: long, credits: [C.line] })));
ok('no credit asked, none written', M.updateBody({ verdict: 'x' }).indexOf('OpenStreetMap') < 0);
var DK = require(path.join(ROOT, 'api/_lib/feasibility-deck.js'));
var deck = JSON.stringify(DK.slides(F.compose({ level: 1, now: '2026-12-27T12:00:00Z', card: BF.card(), screen: BF.screen(), water: BF.water(), parcel: BF.parcel(), zoningData: require(path.join(ROOT, 'data/zoning/measures.json')), ring: BF.ring(), space: sp, vicinity: BF.vicinity(), atlas: null }), { brand: 'Stand-in Capital', preparedFor: 'Stand-in' }));
ok('the Feasibility 1 deck prints the credit on its closing slide', deck.indexOf('Data credit.') >= 0 && deck.indexOf('https://www.openstreetmap.org/copyright') >= 0);
var page = fs.readFileSync(path.join(ROOT, 'clearsky-sitefinder.html'), 'utf8');
ok('the page prints the study\'s credits and writes none of its own', /st\.credits/.test(page) && /Data credits\./.test(page) && !/Map data \u00a9 OpenStreetMap/.test(page) && !/Open Database License/.test(page));

/* 7. the other six sources, off their real answers */
var fr = V.frame(S.site.lat, S.site.lng, S.site.ring);
var j = V.jurisdictionOf(S.census);
ok('Census: the state, the county and its FIPS, the incorporated place, the township', j.status === 'read' && j.state === 'IL' && j.county.fips === '17043' && j.county.name === 'DuPage' && j.incorporated === true && j.place.name === 'Aurora' && j.place.kind === 'city' && j.subdivision.name === 'Naperville' && j.subdivision.kind === 'township', j);
var w = V.wetlandsOf(S.wetlands, fr);
ok('wetlands: the inventory\'s own type, code and acres, nearest first, each within 100 ft of the lot', w.status === 'read' && w.on.length === 0 && w.near.length === 2 && w.near[0].type === 'Freshwater Emergent Wetland' && w.near[0].code === 'PEM1C' && w.near[0].acres === 13.7 && w.near[0].ft <= w.near[1].ft && w.near[1].ft <= 100, w);
ok('wetlands: an answer with no features is "none", said with what that does not mean', (function () { var n = V.wetlandsOf({ features: [] }, fr); return n.status === 'none' && /not a delineation/.test(n.note); })());
/* how much of the lot: a lot 100 m square about (40, -88), outlines given in metres from its middle */
var cLat = 1 / 111132, cLng = 1 / (111320 * Math.cos(40 * Math.PI / 180));
function sqr(a, b, c, d) { return [[a, b], [c, b], [c, d], [a, d], [a, b]].map(function (p) { return [-88 + p[0] * cLng, 40 + p[1] * cLat]; }); }
function flip(r) { return r.map(function (p) { return [p[1], p[0]]; }); }
function wet(rings, acres) { return { attributes: { WETLAND_TYPE: 'Stand-in Wetland', ACRES: acres }, geometry: { rings: rings } }; }
var fc = V.frame(40, -88, flip(sqr(-50, -50, 50, 50))), bld = { ok: true, list: [{ ring: flip(sqr(-50, -50, -10, 50)) }] };
var wa = V.wetlandsOf({ features: [wet([sqr(40, -50, 400, 50)], 9), wet([sqr(-50, -50, 0, 50)], 1.2)] }, fc, bld);
ok('wetlands: the share of the LOT is measured, never the whole wetland\'s acres', near(wa.cover.pct, 60, 1.5) && near(wa.cover.sqFt, 64584, 1700) && wa.on[0].acres === 1.2 && near(wa.on[1].onLotSqFt, 10764, 900), wa);
ok('and what is under the buildings on record, with what that suggests', near(wa.cover.underBuildingPct, 67, 3) && /covering about 1\.5 ac \(\d+%\) of it, about 6\d% of that under the building on record/.test(wa.cover.words) && /may be older than the building/.test(wa.note), wa.cover);
var wb = V.wetlandsOf({ features: [wet([sqr(-50, -50, 50, 50), sqr(-40, -40, 40, 40)], 1), wet([sqr(-50, -50, 50, 50), sqr(-40, -40, 40, 40)], 1)] }, fc, { ok: false });
ok('a hole is left out, a shared place is counted once, and unread buildings are not mentioned', near(wb.cover.pct, 36, 1.5) && wb.cover.underBuildingPct === null && !/building/.test(wb.cover.words + wb.note), wb);
ok('no lot outline: no share is stated', V.wetlandsOf({ features: [wet([sqr(-50, -50, 50, 50)], 1)] }, V.frame(40, -88, null), bld).cover === null);
(function () {
  var v = BF.vicinity(); v.wetlands = wa; var e = by(Q.judge(BF.judgeInput({ vicinity: v }))).environmental, s = JSON.stringify(F.compose(Object.assign({ level: 0, now: '2026-12-27T12:00:00Z', card: BF.card(), screen: BF.screen(), water: BF.water(), parcel: BF.parcel(), ring: BF.ring(), vicinity: v })));
  ok('the gate and the study both say it, and call the acres the whole wetland\'s', /on the lot, covering about 1\.5 ac/.test(e.note) && /1\.2 ac in all/.test(e.note) && /mapped on the lot, covering about 1\.5 ac/.test(s) && /1\.2 ac in all/.test(s), e.note);
})();
ok('wetlands: an error from the service is thrown, so the reader says "not read"', (function () { try { V.wetlandsOf({ error: { message: 'boom' } }, fr); return false; } catch (e) { return /boom/.test(e.message); } })());
var so = V.soilsOf(S.soils);
ok('soils: the map unit, its drainage and group, the water table in inches', so.status === 'read' && so.unit === 'Ozaukee silt loam, 2 to 4 percent slopes' && so.symbol === '530B' && so.drainage === 'Moderately well drained' && so.group === 'C' && so.hydricPct === 4 && so.waterTableIn === 27 && so.bedrockIn === null && so.flooding === 'None' && so.slopePct === 3, so);
ok('soils: no row is "none" (urban land), never a failure', V.soilsOf({}).status === 'none' && V.soilsOf({ Table: [['musym']] }).status === 'none');
ok('elevation: the service\'s value in feet, and nonsense refused', near(V.elevationOf(S.elevation), 718.2, 0.1) && V.elevationOf({ value: -1000000 }) === null && V.elevationOf({}) === null && V.elevationOf(null) === null);
var pts = V.terrainPoints(fr), tv = V.terrainOf([718.2, 716.0, 719.5, null, null], pts, fr);
ok('terrain: three of five points are enough, and how many answered is said', tv.status === 'read' && tv.points === 3 && tv.reliefFt === 3.5 && tv.elevationFt === 718 && /not a topographic survey/.test(tv.note));
ok('terrain: two points are not', (function () { try { V.terrainOf([718, null, 719, null, null], pts, fr); return false; } catch (e) { return /2 of 5/.test(e.message); } })());
ok('terrain: the elevation service has as long as the map has (it answered in 13 to 29 s on the day it was checked)', V.WAIT.terrain >= V.WAIT.around && V.WAIT.terrain <= 22000);
var answers = V.EPA_LAYERS.map(function (L) { return { layer: L, json: S.epa[String(L.id)] }; }), rc = V.recordsOf(answers, fr);
ok('EPA: the register\'s own name field, by layer, nearest first', rc.status === 'read' && rc.layersRead === 4 && rc.counts.hazwaste === 3 && rc.counts.toxics === 3 && rc.list[0].name === 'WALGREENS 4151' && rc.list[0].label === 'hazardous-waste handler' && rc.list[0].ft <= rc.list[1].ft, rc.list);
ok('EPA: its distance is the great-circle one', near(rc.list[0].ft, toBox([S.epa['4'].features[0].geometry.y, S.epa['4'].features[0].geometry.x], S.site.ring) * FT, 12));
ok('EPA: the layers are the service\'s own (read from it on 2026-12-27): 0 Superfund, 1 toxic releases, 4 hazardous waste, 5 brownfields', V.EPA_LAYERS.map(function (L) { return L.id + ':' + L.key; }).join() === '0:superfund,5:brownfield,4:hazwaste,1:toxics');
ok('EPA: a layer that did not answer is named, and the rest still read', (function () { var a = plain(answers); a[0].json = null; var r = V.recordsOf(a, fr); return r.layersRead === 3 && r.notRead.join() === 'Superfund site'; })());
ok('EPA: no layer at all is thrown, never "none"', (function () { try { V.recordsOf(V.EPA_LAYERS.map(function (L) { return { layer: L, json: null }; }), fr); return false; } catch (e) { return /no layer answered/.test(e.message); } })());
var nb = V.neighboursOf(S.fema, fr);
ok('FEMA: residences by the record\'s own class, the nearest with its use and side', nb.status === 'read' && nb.residences.count === 8 && nb.residences.nearest.klass === 'Residential' && nb.residences.nearest.use === 'Single Family Dwelling' && nb.community.count === 0 && nb.withinFt === 300, nb);
ok('FEMA: not read is "not read"', V.neighboursOf({ ok: false, reason: 'The building record did not answer.' }, fr).status === 'failed' && V.neighboursOf(null, fr).status === 'failed');

/* 8. the reader: every part from its own service, a failure kept apart from an empty answer */
var slowAsked = [];
function client(o) {
  o = o || {};
  return {
    fetchJson: function (url, opt) {
      if (/geocoding\.geo\.census\.gov/.test(url)) return o.census === false ? Promise.reject(new Error('down')) : Promise.resolve(S.census);
      if (/wetlandsmapservice/.test(url)) return Promise.resolve(S.wetlands);
      /* a service that never answers: the client gives up at the time it was given, as the live one does */
      if (/epqs\.nationalmap\.gov/.test(url)) return o.slowTerrain ? new Promise(function (res, rej) { slowAsked.push(opt && opt.timeoutMs); setTimeout(function () { rej(new Error('timed out')); }, opt && opt.timeoutMs); }) : Promise.resolve(S.elevation);
      var m = /efpoints\/MapServer\/(\d)\/query/.exec(url); if (m) return Promise.resolve(S.epa[m[1]]);
      if (/tigerweb/.test(url)) return Promise.reject(new Error('down'));
      return Promise.reject(new Error('unexpected ' + url));
    },
    postJson: function () { return Promise.resolve(S.soils); },
    overpass: function (query) { client.asked = query; return o.osm === 'down' ? Promise.reject(new Error('every mirror failed')) : Promise.resolve(o.osm === 'empty' ? [] : K.elements); }
  };
}
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, client()).then(function (v) {
  ok('read: seven parts, each read from its own source', ['jurisdiction', 'around', 'neighbours', 'wetlands', 'soils', 'terrain', 'records'].every(function (k) { return v[k] && (v[k].status === 'read' || v[k].status === 'none'); }) && v.basis === 'lot' && v.v === V.VERSION, Object.keys(v).map(function (k) { return k + ':' + (v[k] && v[k].status); }));
  ok('read: it asked Overpass the one query', client.asked === V.aroundQuery(V.frame(K.lat, K.lng, K.ring)));
  ok('read: the credit rides on the answer', v.credits.length === 1 && v.credits[0].line === C.line && v.around.community.list[0].name === 'Faith Lutheran Church');
}));
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, client({ osm: 'down' })).then(function (v) {
  ok('read: a map that did not answer is "not read", and the rest still stand', v.around.status === 'failed' && /OpenStreetMap did not answer/.test(v.around.note) && /^(read|none)$/.test(v.wetlands.status) && v.soils.status === 'read' && v.records.status === 'read', [v.around, v.wetlands.status, v.soils.status, v.records.status]);
  ok('read: and no credit is carried for a map that left no fact', v.credits.length === 0);
}));
function busy(times) { var c = client(), f = c.fetchJson, n = 0; c.pauseMs = 0; c.asked = function () { return n; }; c.fetchJson = function (u, o) { if (/wetlandsmapservice/.test(u) && ++n <= times) return n === 1 ? Promise.reject(new Error('not JSON')) : Promise.resolve({ error: { message: 'unavailable' } }); return f(u, o); }; return c; }
/* the elevation service answers some points and drops others from one minute to the next: a dropped point is asked again */
function drops(times) { var c = client(), f = c.fetchJson, seen = {}; c.pauseMs = 0; c.fetchJson = function (u, o) { if (/epqs/.test(u)) { seen[u] = (seen[u] || 0) + 1; if (seen[u] <= times) return Promise.reject(new Error('HTTP 504')); } return f(u, o); }; return c; }
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, drops(1)).then(function (v) { ok('read: an elevation point that is dropped once is asked again', v.terrain.status === 'read' && v.terrain.points === 5, v.terrain); }));
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, drops(9)).then(function (v) { ok('read: and one that never answers is "not read"', v.terrain.status === 'failed' && /0 of 5/.test(v.terrain.note), v.terrain); }));
var busy2 = busy(2), busy9 = busy(9), busyLate = busy(9);
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, busy2).then(function (v) { ok('read: a wetlands service that refused twice is asked a third time', busy2.asked() === 3 && /^(read|none)$/.test(v.wetlands.status), v.wetlands); }));
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, busy9).then(function (v) { ok('read: and one that keeps refusing is "not read" after three, never "none"', busy9.asked() === 3 && v.wetlands.status === 'failed' && /did not answer/.test(v.wetlands.note), v.wetlands); }));
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, Object.assign(busyLate, { deadline: Date.now() + 1500 })).then(function (v) { ok('read: with no time left it is asked once', busyLate.asked() === 1 && v.wetlands.status === 'failed'); }));
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, client({ osm: 'empty' })).then(function (v) {
  ok('read: an EMPTY map answer is not believed (no road within reach and no fire station in five miles is a mirror answering nothing)', v.around.status === 'failed' && /not believed/.test(v.around.note));
}));
waits.push(V.read(K.lat, K.lng, { ring: K.ring, built: Promise.resolve(S.fema) }, Object.assign(client({ slowTerrain: true }), { deadline: Date.now() + 700 })).then(function (v) {
  ok('read: a service that never answers costs the study its deadline and no more, and is "not read"', v.terrain.status === 'failed' && /did not answer/.test(v.terrain.note) && v.jurisdiction.status === 'read');
  ok('read: each call is given the time that is left, never more than the deadline', slowAsked.length === 5 && slowAsked.every(function (ms) { return ms > 0 && ms <= 700; }), slowAsked);
}));

/* a test that ends before its checks have run has not passed: a promise nobody settles lets Node exit quietly with 0 */
var finished = false;
process.on('exit', function () { if (!finished) { console.log('tsitevicinity: ended before its checks finished'); process.exitCode = 1; } });
Promise.all(waits).then(function () {
  finished = true;
  console.log('tsitevicinity: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}, function (e) { finished = true; console.log('tsitevicinity threw', e && e.stack || e); process.exit(1); });
