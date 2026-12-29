/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * A LISTING'S PIN, ON ITS OWN PARCEL.
 *
 * The Census geocoder (geocode-listings.js) answers with a point measured
 * along the street centreline between two address ranges. For a storefront
 * on a city block that is a few metres out; for land it is routinely the
 * wrong lot, and "62 Rich Road" sat on the road 45 m from its parcel. A pin
 * that is a block out reads the wrong circuit, and the rating on the card is
 * then a rating of somebody else's site.
 *
 * The county already knows where the address is: the assessor's parcel
 * record carries the SITE ADDRESS of every lot. So this pass asks the county
 * for the parcel whose site address is the listing's address, checks the
 * answer (house number, street, direction, type, town or ZIP, and that it is
 * where the street match said the street is), and moves the pin INSIDE that
 * parcel. The row then says so: which county record, which parcel number.
 *
 * What it does NOT do: guess. No parcel with that address, two towns with
 * the same address and nothing to tell them apart, a listing with no house
 * number ("Lot 3 Main St") — the row keeps its street position and its card
 * keeps saying "street position, not the parcel". A county that publishes no
 * site address is not in ADDRESS below and its listings stay street-matched.
 *
 * The layers are omega-parcel-sources.js's (the ONE list of county parcel
 * services); this file adds only which FIELDS carry the site address. Cook
 * County is read from the Assessor's open data (address → PIN → the parcel's
 * own coordinates), because its map service carries no address at all.
 *
 * REGISTERS below are the counties and cities whose site addresses are on a
 * layer that list does not draw: a parcel layer nobody has put on the map
 * yet, or the county's ADDRESS POINTS (the 9-1-1 register: one point on each
 * addressed building). A parcel answer says "on the parcel"; an address
 * point says "at the county's address point", which is the building, never
 * the road, but is not a lot line and is not called one.
 *
 * A UNIT IS ITS OWN POINT where the register keeps one ("1125 S Main Street
 * H": DuPage's register has a point for each of units C to K, and one for
 * the building). The listing's unit is read off its address and the point
 * with that unit is the pin; no such unit, the building's own point.
 *
 * PASS is the pass number. A row is stamped with the pass that tried it, and
 * a row a later pass can do better for (a register added since, `since`; a
 * between-lots guess where a register may hold the exact address) is asked
 * again by itself, once. Raise PASS when a source is added or an address is
 * read a new way.
 *
 * THE STREET AS THE CENSUS READS IT. A listing writes "1808 W Armitage
 * Street" for Armitage Avenue, or "4636 S Martin Luther King Dr" for the
 * street every record calls Dr Martin Luther King Jr Dr. The Census match
 * that placed the row already resolved the street, so when the listing's own
 * wording finds no record the county is asked again in the Census wording:
 * the same house number, held to the same town, ZIP and distance, and the
 * row says the address was matched that way.
 *
 * Pure apart from `fetchJson`, which the tests replace.
 */
'use strict';
var PS = require('../../omega-parcel-sources.js');

/* ── the address, as a county writes it ─────────────────────────────── */
var DIRS = { N: 'N', S: 'S', E: 'E', W: 'W', NE: 'NE', NW: 'NW', SE: 'SE', SW: 'SW',
  NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W', NORTHEAST: 'NE', NORTHWEST: 'NW', SOUTHEAST: 'SE', SOUTHWEST: 'SW',
  /* A county column that cuts the word short ("2900 FRANK SCOTT PKWY WES"): still a direction, never a unit. */
  WES: 'W', EAS: 'E', NOR: 'N', SOU: 'S' };
var TYPES = { ST: 'ST', STREET: 'ST', STR: 'ST', AVE: 'AVE', AVENUE: 'AVE', AV: 'AVE', RD: 'RD', ROAD: 'RD', DR: 'DR', DRIVE: 'DR',
  BLVD: 'BLVD', BOULEVARD: 'BLVD', BL: 'BLVD', LN: 'LN', LANE: 'LN', CT: 'CT', COURT: 'CT', PL: 'PL', PLACE: 'PL',
  HWY: 'HWY', HIGHWAY: 'HWY', HY: 'HWY', PKWY: 'PKWY', PARKWAY: 'PKWY', PKY: 'PKWY', PW: 'PKWY', CIR: 'CIR', CIRCLE: 'CIR',
  TER: 'TER', TERRACE: 'TER', TERR: 'TER', TRL: 'TRL', TRAIL: 'TRL', TR: 'TRL', WAY: 'WAY', SQ: 'SQ', SQUARE: 'SQ',
  PLZ: 'PLZ', PLAZA: 'PLZ', PIKE: 'PIKE', EXPY: 'EXPY', EXPRESSWAY: 'EXPY', ROW: 'ROW', RUN: 'RUN', PATH: 'PATH', XING: 'XING', CROSSING: 'XING' };
/* A NUMBERED HIGHWAY is written a dozen ways: "Us-20", "US Highway 20", "US HWY 20",
   "Illinois Route 157", "IL-157", "State Rte 15", "Route 34", "Us Highway 30 Highway".
   All of them are read as the one name "HWY <number>", and the county is asked by
   the number. The number is the street's name, never a unit. */
var HIGHWAY = /^(?:(?:US|IL|ILL|ILLINOIS|STATE|ST|INTERSTATE|I|SR)\s+)*(?:(?:HWY|HIGHWAY|HY|ROUTE|RTE|RT)\s+)?(\d{1,3}[A-Z]?)(?:\s+(?:HWY|HIGHWAY|ROUTE|RTE))?$/;
var COUNTY_ROAD = /^(?:COUNTY|CO)\s+(?:ROAD|RD|HWY|HIGHWAY|HY)\s+(\d{1,4}[A-Z]?)$/;
var ORDINALS = { FIRST: '1ST', SECOND: '2ND', THIRD: '3RD', FOURTH: '4TH', FIFTH: '5TH', SIXTH: '6TH', SEVENTH: '7TH', EIGHTH: '8TH', NINTH: '9TH', TENTH: '10TH' };
/* A unit word is a whole word: "2617 Stevenson Drive" is not suite "VENSON", "101 United Dr" not a unit. */
/* 2 (2026-12-09): DuPage County's address register; a between-lots answer no longer ends the search. */
var PASS = 2;
var UNIT = /[,\s]+(?:(?:SUITE|STE|UNIT|UNITS|APT|FL|FLOOR|BLDG|BUILDING|LOT|SPACE|RM|ROOM)\b|#).*$/;

function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

/* "1234-1240 W. Madison Street, Ste 200" → { num:'1234', dir:'W', name:'MADISON', type:'ST' }.
   A house number is digits (with one trailing letter), or a DuPage/Kane grid number
   ("6S435", "25W451"). Anything else has no number a parcel record can be held to. */
function parse(addr) {
  var s = clean(addr).toUpperCase().replace(/[.']/g, '').replace(/\s*&.*$/, '');
  var um = UNIT.exec(s), unit = um ? um[0].replace(/^[,\s]+/, '').replace(/^#\s*/, '').replace(/^(?:SUITE|STE|UNITS?|APT|FL|FLOOR|BLDG|BUILDING|LOT|SPACE|RM|ROOM)\b\s*/, '').replace(/[^A-Z0-9]/g, '').slice(0, 10) : '';
  s = s.replace(/^(\d+)\s*[-–]\s*\d+\b/, '$1').replace(UNIT, '');
  /* "7550 S Phillips Avenue, Chicago, IL": what follows the comma is the town, not the street. */
  s = s.replace(/[,;].*$/, '');
  var t = clean(s).split(' ');
  if (t.length < 2) return null;
  var num = t.shift();
  if (!/^(\d+[A-Z]?|\d{1,2}[NSEW]\d{2,4})$/.test(num) || /^0+$/.test(num)) return null;
  /* "123 1/2 Main St" */
  if (/^\d\/\d$/.test(t[0] || '')) t.shift();
  var dir = '', sdir = '', type = '';
  if (t.length > 1 && DIRS[t[0]]) dir = DIRS[t.shift()];
  /* "US-20", "IL-157", "I-55": the class and the number are two words. */
  t = t.join(' ').replace(/\b(US|IL|I|SR|CR|RT|RTE|HWY)-(\d{1,3}[A-Z]?)\b/g, '$1 $2').split(' ');
  var road = t.slice(), rdir = '';
  if (road.length > 1 && DIRS[road[road.length - 1]]) rdir = DIRS[road.pop()];
  var hw = road.length > 1 && (HIGHWAY.exec(road.join(' ')) || COUNTY_ROAD.exec(road.join(' ')));
  if (hw) {
    var hname = (COUNTY_ROAD.test(road.join(' ')) ? 'COUNTY RD ' : 'HWY ') + hw[1];
    return { num: num.replace(/^0+(?=\d)/, ''), dir: dir, name: hname, type: '', sdir: rdir, key: hname.replace(/[^A-Z0-9]/g, ''), unit: unit, word: hw[1] };
  }
  /* A bare unit after the street type: "414 Plaza Drive 106", "210 Penny Avenue I",
     "4856 N Damen Avenue Gu-1", "401 N Wabash Avenue p512", "9714 Franklin Avenue Abc":
     a number, anything with a digit in it, or up to three letters that are not a
     direction or a street type. */
  var last = t[t.length - 1] || '';
  if (t.length > 2 && TYPES[t[t.length - 2]] && !DIRS[last] && !TYPES[last] && !ORDINALS[last] && (/\d/.test(last) ? !/^\d{6,}$/.test(last) : /^[A-Z]{1,3}$/.test(last))) {
    var bare = t.pop().replace(/[^A-Z0-9]/g, ''); if (!unit) unit = bare.slice(0, 10);
  }
  if (t.length > 1 && DIRS[t[t.length - 1]]) sdir = DIRS[t.pop()];
  if (t.length > 1 && TYPES[t[t.length - 1]]) type = TYPES[t.pop()];
  if (!t.length) return null;
  /* "St. Thomas Road" is SAINT THOMAS RD in a county's column; "Mt Prospect" is MOUNT. */
  if (t.length > 1 && t[0] === 'ST') t[0] = 'SAINT';
  if (t.length > 1 && t[0] === 'MT') t[0] = 'MOUNT';
  var name = t.map(function (w) { return ORDINALS[w] || w; }).join(' ');
  return { num: num.replace(/^0+(?=\d)/, ''), dir: dir, name: name, type: type, sdir: sdir, key: name.replace(/[^A-Z0-9]/g, ''), unit: unit };
}

/* Is the county's site address the listing's address? Number and street name must
   be the same; a direction or a street type is compared only where both state one
   (a county that writes "100 MAIN" has not said it is not "100 N MAIN ST"). */
function sameAddress(want, got) {
  if (!want || !got) return false;
  if (want.num !== got.num || want.key !== got.key) return false;
  if (want.dir && got.dir && want.dir !== got.dir) return false;
  if (want.type && got.type && want.type !== got.type) return false;
  if (want.sdir && got.sdir && want.sdir !== got.sdir) return false;
  return true;
}
function town(s) { return clean(s).toUpperCase().replace(/[^A-Z]/g, '').replace(/^(SAINT)/, 'ST').replace(/^MT/, 'MOUNT'); }
function zip5(s) { var m = /\d{5}/.exec(String(s == null ? '' : s)); return m ? m[0] : ''; }
function lit(s) { return String(s).replace(/'/g, "''"); }
/* The word the query is narrowed by: the longest word of the street name. */
function word(p) { return p.word || p.name.split(' ').sort(function (a, b) { return b.length - a.length; })[0]; }

/* ── geometry ───────────────────────────────────────────────────────── */
function metres(aLat, aLon, bLat, bLon) {
  var k = Math.cos((aLat + bLat) / 2 * Math.PI / 180), dy = (aLat - bLat) * 111320, dx = (aLon - bLon) * 111320 * k;
  return Math.sqrt(dx * dx + dy * dy);
}
/* Signed area and centroid of a ring of [lon, lat]. Worked from the ring's first
   corner, not from 0,0: a lot is a ten-thousandth of a degree across at longitude
   -88, and the shoelace sum of the raw coordinates loses a metre to rounding. */
function ringStats(ring) {
  var a = 0, cx = 0, cy = 0, ox = ring[0][0], oy = ring[0][1];
  for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    var xi = ring[i][0] - ox, yi = ring[i][1] - oy, xj = ring[j][0] - ox, yj = ring[j][1] - oy, f = xj * yi - xi * yj;
    a += f; cx += (xj + xi) * f; cy += (yj + yi) * f;
  }
  a = a / 2;
  if (!a) return null;
  return { area: Math.abs(a), lon: ox + cx / (6 * a), lat: oy + cy / (6 * a) };
}
function inside(ring, lat, lon) {
  var hit = false;
  for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    var yi = ring[i][1], xi = ring[i][0], yj = ring[j][1], xj = ring[j][0];
    if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
/* A point INSIDE the lot: its centroid, or for a lot that bends round its own
   centroid (an L, a flag lot) the middle of the widest stretch of the lot on the
   centroid's latitude. Also the lot's area in acres. */
function pointIn(rings) {
  var best = null;
  (rings || []).forEach(function (r) { var s = r && r.length > 3 ? ringStats(r) : null; if (s && (!best || s.area > best.s.area)) best = { r: r, s: s }; });
  if (!best) return null;
  var r = best.r, s = best.s, lat = s.lat, lon = s.lon;
  if (!inside(r, lat, lon)) {
    var xs = [];
    for (var i = 0, j = r.length - 1; i < r.length; j = i++) {
      var yi = r[i][1], yj = r[j][1];
      if ((yi > lat) !== (yj > lat)) xs.push(r[i][0] + (lat - yi) * (r[j][0] - r[i][0]) / (yj - yi));
    }
    xs.sort(function (p, q) { return p - q; });
    var wide = 0;
    for (var k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > wide) { wide = xs[k + 1] - xs[k]; lon = (xs[k] + xs[k + 1]) / 2; }
    if (!wide) return null;
  }
  var k2 = Math.cos(lat * Math.PI / 180);
  return { lat: lat, lon: lon, acres: s.area * 111320 * 111320 * k2 / 4046.8564 };
}

/* ── the counties that publish a site address ───────────────────────────
   `full` is the field holding the whole street address; `parts` the fields a
   county splits it into. `city` / `zip` are compared with the listing's when the
   county fills them. Verified against a real listing each, 2026-12-08. */
var ADDRESS = {
  dupage:    { full: 'PROPADDRL1', city: 'PROPCITY', zip: 'PROPZIP', pin: 'PIN' },
  lake:      { full: 'situs_addr_line_1', city: 'situs_addr_city', zip: 'situs_addr_zip_legdat', pin: 'pin' },
  kane:      { full: 'SiteAddress', city: 'SiteCity', zip: 'SiteZip', pin: 'PIN' },
  peoria:    { full: 'prop_street', city: 'CITY', zip: 'PZIP', pin: 'PIN' },
  stclair:   { full: 'siteadr1', city: 'sitecity', zip: 'sitezip', pin: 'parcel_number' },
  /* Macon writes "1044 W ELDORADO ST~DECATUR, IL 62522". */
  macon:     { full: 'DBO.Tax_Parcels.SITEADDRESS', pin: 'DBO.Tax_Parcels.PARCELNUMBER', sep: '~' },
  grundy:    { full: 'GrundyParcels.dbo.GISParcelsLegalDescriptionIncluded.SitusAddr1', city: 'GrundyParcels.dbo.GISParcelsLegalDescriptionIncluded.SitusCity',
               zip: 'GrundyParcels.dbo.GISParcelsLegalDescriptionIncluded.SitusZip', pin: 'Grundy_Master.SDEDATA.Parcel_Poly.PIN' },
  /* LaSalle writes the town, state and ZIP into the same field: "314 DELEON ST OTTAWA IL 61350". */
  lasalle:   { full: 'SiteAddress', pin: 'PIN', tail: true },
  adams:     { full: 'SiteAddress', pin: 'PIN' },
  boone:     { full: 'site_add', city: 'site_city', zip: 'site_zip', pin: 'pin' },
  winnebago: { parts: { num: 'LOPHouseNumber', name: 'LOPStreetName', type: 'LOPStreetSuffix' }, pin: 'PIN' }
};
/* Site-address registers outside omega-parcel-sources.js. `kind: 'point'` is an
   address-point layer; the rest are parcel polygons. `csz` is a field that holds
   "TOWN IL 60560" together; `int` a house number the layer stores as a number;
   `upper` a layer that writes mixed case. Asked in this order, after the list
   above. Each returned a real address with no token, 2026-12-08. */
var REGISTERS = [
  /* Cook County's address points (1,376,187; Cook County GIS, public domain), read from the county's open-data copy
     because its map service does not reliably answer. Asked AFTER the Assessor (`last`): the Assessor's record is the
     parcel and names its PIN; this is the building's point for an address the Assessor files under another number
     (a corner building, a strip of storefronts on one PIN). The copy was last edited 2024-03: a building put up since
     is not in it, and the row then stays where it was. 2026-12-09. */
  { id: 'cook-points', label: 'Cook County', kind: 'point', since: 2, soda: true, last: true, bbox: [41.46, -88.27, 42.16, -87.52],
    full: 'cmpaddabrv', city: 'post_comm', zip: 'post_code', pin: 'pin', unit: 'unit', num: 'add_number', street: 'st_name', lat: 'lat', lon: 'long',
    url: 'https://datacatalog.cookcountyil.gov/resource/78yw-iddh.json' },
  /* DuPage's own address register (392,226 points, one a unit where a building has units), asked after its parcel layer:
     a shopping centre is one lot under one site address, and its other house numbers are only here. The county titles the
     layer "under development"; every answer is still held to the town or ZIP and to the street match. 2026-12-09. */
  { id: 'dupage-points', label: 'DuPage County', kind: 'point', since: 2, bbox: [41.63, -88.27, 42.02, -87.90], full: 'PROPADDRL1', city: 'MUNICIPALITY', zip: 'ZIPCODE', unit: 'APARTMENT_NUM',
    url: 'https://gis.dupageco.org/arcgis/rest/services/DuPage_County_IL/AddressPointsUnderDevelopment/MapServer/0' },
  { id: 'dekalb', label: 'DeKalb County', bbox: [41.62, -88.95, 42.16, -88.58], tail: true, full: 'SiteAddress', pin: 'Parcel_Number',
    url: 'https://services7.arcgis.com/hEXJrPwm89CLXBYe/arcgis/rest/services/DeKalbIL_Parcels_View/FeatureServer/0' },
  { id: 'dekalb-points', label: 'DeKalb County', kind: 'point', bbox: [41.62, -88.96, 42.16, -88.58], full: 'ADDRESS', city: 'CITYDescription', zip: 'ZIP',
    url: 'https://services7.arcgis.com/hEXJrPwm89CLXBYe/arcgis/rest/services/AddrPoints/FeatureServer/1' },
  { id: 'kendall', label: 'Kendall County', bbox: [41.45, -88.61, 41.73, -88.24], full: 'site_address', csz: 'site_csz', pin: 'pin',
    url: 'https://maps.co.kendall.il.us/server/rest/services/Hosted/Current_Cadastral_Features/FeatureServer/1' },
  { id: 'will', label: 'Will County', kind: 'point', bbox: [41.19, -88.28, 41.74, -87.51], city: 'CITY', zip: 'ZIP_CODE', pin: 'PIN_RECORDER',
    parts: { num: 'HOUSENUMBE', dir: 'PREFIXDIRE', name: 'STREETNAME', type: 'SUFFIXTYPE', sdir: 'SUFFIXDIRE' },
    url: 'https://gis.willcountyillinois.com/hosting/rest/services/Basemap/Address_Points_EagleView/MapServer/0' },
  { id: 'mchenry', label: 'McHenry County', kind: 'point', bbox: [42.14, -88.72, 42.51, -88.19], full: 'gcLgFlAdr', city: 'Inc_Muni', zip: 'Post_Code',
    url: 'https://services1.arcgis.com/6iYC5AXXYapRVNzl/arcgis/rest/services/Address_Points/FeatureServer/0' },
  { id: 'kankakee', label: 'Kankakee County', kind: 'point', bbox: [40.84, -88.26, 41.31, -87.51], city: 'post_comm', zip: 'post_code',
    parts: { num: 'add_number', int: true, dir: 'lst_predir', name: 'lst_name', type: 'lst_type' },
    url: 'https://k3gis.net/arcgis/rest/services/BASE/Address_Points/MapServer/0' },
  { id: 'madison', label: 'Madison County', bbox: [38.64, -90.28, 39.01, -89.58], city: 'CITY', zip: 'ZIP', pin: 'PIN',
    parts: { num: 'NUM', dir: 'ST_PRE', name: 'ST_NAME', type: 'ST_TYPE', sdir: 'ST_POST' },
    url: 'https://services.arcgis.com/Z0kKj2K728ngqqrp/arcgis/rest/services/County_Parcels/FeatureServer/12' },
  { id: 'sangamon', label: 'Sangamon County', kind: 'point', bbox: [39.51, -90.01, 39.99, -89.21], city: 'PO_CITY', zip: 'ZIP',
    parts: { num: 'HN', dir: 'PREDIR', name: 'STNAME', type: 'STTYPE', sdir: 'SUFDIR' },
    url: 'https://sangis.co.sangamon.il.us/server/rest/services/SangamonCountyEPL/MapServer/0' },
  { id: 'rockisland', label: 'Rock Island County', kind: 'point', bbox: [41.31, -91.07, 41.78, -90.11], full: 'address', csz: 'prp_ctyst', zip: 'prp_zip', pin: 'rico_parce',
    url: 'https://gis.rockislandcountyil.gov/arcgis/rest/services/Hosted/AddressPoints/FeatureServer/0' },
  { id: 'tazewell', label: 'Tazewell County', kind: 'point', bbox: [40.27, -89.91, 40.78, -89.25], full: 'FULLADDR', city: 'Community',
    url: 'https://gis.tazewell-il.gov/arcgis/rest/services/WAB/TazCo_AddressPts/MapServer/0' },
  { id: 'mclean', label: 'McLean County', kind: 'point', bbox: [40.27, -89.28, 40.77, -88.45], full: 'ADDRESS', city: 'Post_Comm', zip: 'Post_Code',
    url: 'https://gis.mcleancountyil.gov/arcgis/rest/services/Locators/AddressesCity/MapServer/0' },
  { id: 'champaign-city', label: 'City of Champaign', kind: 'point', upper: true, bbox: [40.04, -88.37, 40.20, -88.20], full: 'StreetAddress', city: 'City', zip: 'ZipCode', pin: 'ParcelNumber',
    url: 'https://gisportal.champaignil.gov/ms/rest/services/Open_Data/Open_Data/MapServer/7' },
  { id: 'jackson', label: 'Jackson County', bbox: [37.55, -89.69, 37.97, -89.14], full: 'site_addre', csz: 'site_csz', pin: 'PIN',
    url: 'https://services2.arcgis.com/lNrzIHYICuzkgTNM/arcgis/rest/services/Parcels/FeatureServer/0' },
  { id: 'danville', label: 'Danville area (Vermilion County)', bbox: [40.06, -87.73, 40.26, -87.52], full: 'site_address', city: 'site_city', zip: 'site_zip', pin: 'parcel_id',
    url: 'https://gis.cityofdanville.org/arcgis/rest/services/Hosted/Tax_Parcels_Public/FeatureServer/0' },
  { id: 'danville-points', label: 'City of Danville', kind: 'point', bbox: [40.09, -87.67, 40.21, -87.52], full: 'property_address', city: 'city', zip: 'zip_code', pin: 'parcel_id',
    url: 'https://gis.cityofdanville.org/arcgis/rest/services/Hosted/Master_Address_File/FeatureServer/1' },
  { id: 'whiteside', label: 'Whiteside County', kind: 'point', bbox: [41.57, -90.25, 41.94, -89.62], full: 'FULLADDR', city: 'MUNICIPALITY', zip: 'ZIP',
    url: 'https://services.arcgis.com/l0M0OC6J9QAHCiGx/arcgis/rest/services/Addresses_Only/FeatureServer/0' },
  { id: 'rochelle', label: 'City of Rochelle', kind: 'point', upper: true, bbox: [41.88, -89.22, 42.02, -88.93], full: 'FULLADDR', city: 'MUNICIPALITY',
    url: 'https://services1.arcgis.com/tay44YrGmsTQKyNI/arcgis/rest/services/addresspoints2/FeatureServer/23' },
  /* Henry writes the street line alone: the street match is what says which town. */
  { id: 'henry', label: 'Henry County', bbox: [41.14, -90.45, 41.59, -89.85], full: 'location_addr', pin: 'ParcelNumber_Formatted',
    url: 'https://services.arcgis.com/4YineAQdtmx0tv46/arcgis/rest/services/Parcel_Henry/FeatureServer/0' },
  { id: 'macoupin', label: 'Macoupin County', bbox: [38.99, -90.16, 39.53, -89.69], full: 'site_address', csz: 'site_csz', pin: 'PIN',
    url: 'https://services.arcgis.com/LYDdxoqTV7fw9teL/arcgis/rest/services/County_Parcels_Selectable_InHouse_Test/FeatureServer/1' },
  { id: 'effingham', label: 'Effingham County', upper: true, tail: true, bbox: [38.90, -88.82, 39.23, -88.35], full: 'SiteAddress', pin: 'PinFormatted',
    url: 'https://services.arcgis.com/4YineAQdtmx0tv46/arcgis/rest/services/Tax_Parcel_EffinghamIL/FeatureServer/0' }
];
var REGISTER = {}; REGISTERS.forEach(function (r) { REGISTER[r.id] = r; });
var COOK = {
  label: 'Cook County', bbox: [41.46, -88.27, 42.16, -87.52],
  addresses: 'https://datacatalog.cookcountyil.gov/resource/3723-97qp.json',
  parcels: 'https://datacatalog.cookcountyil.gov/resource/pabr-t5kh.json'
};
/* One source, whichever list it is on: { cfg, url, bbox, label, point }. */
function source(id) {
  if (REGISTER[id]) { var r = REGISTER[id]; return { cfg: r, url: r.url, bbox: r.bbox, label: r.label, point: r.kind === 'point' }; }
  var s = PS.byId(id);
  if (!s || !ADDRESS[id] || !s.lookup) return null;
  return { cfg: ADDRESS[id], url: s.service + '/' + s.lookup.layer, bbox: s.bbox, label: String(s.label).replace(/,\s*IL$/, ''), point: false };
}
function label(id) { var s = source(id); return s ? s.label : id; }
function contains(b, lat, lon) { return lat >= b[0] && lat <= b[2] && lon >= b[1] && lon <= b[3]; }
/* The county sources whose box holds the point, tightest box first (the boxes
   overlap: Cook's holds all of DuPage's), Cook last. */
function sourcesAt(lat, lon) {
  var out = [];
  PS.LOOKUP_ORDER.forEach(function (id) {
    var s = PS.byId(id);
    if (id !== 'cook' && ADDRESS[id] && s && s.lookup && contains(s.bbox, lat, lon)) out.push(id);
  });
  REGISTERS.forEach(function (r) { if (!r.last && contains(r.bbox, lat, lon)) out.push(r.id); });
  if (contains(COOK.bbox, lat, lon)) out.push('cook');
  REGISTERS.forEach(function (r) { if (r.last && contains(r.bbox, lat, lon)) out.push(r.id); });
  return out;
}

function arcUrl(id, p) {
  var src = source(id), c = src.cfg, where, pt = c.parts;
  function col(k) { return c.upper ? 'UPPER(' + k + ')' : k; }
  if (pt) where = pt.num + (pt.int ? ' = ' + Number(p.num) : " = '" + lit(p.num) + "'") + ' AND ' + col(pt.name) + " LIKE '%" + lit(word(p)) + "%'";
  else where = col(c.full) + " LIKE '" + lit(p.num) + " %" + lit(word(p)) + "%'";
  var fields = [c.full, c.city, c.zip, c.csz, c.pin, c.unit].concat(pt ? [pt.num, pt.dir, pt.name, pt.type, pt.sdir] : []).filter(Boolean);
  return src.url + '/query?' + [
    'f=json', 'where=' + encodeURIComponent(where), 'outFields=' + encodeURIComponent(fields.join(',')),
    'returnGeometry=true', 'outSR=4326'
  ].join('&');
}
/* The house numbers either side of the listing's on its street: every number in
   the three decades about it ("180_", "181_", "182_" for 1815). */
var REACH = 12;
function decades(p) {
  var n = Number(p.num), out = [];
  if (!/^\d{2,}$/.test(p.num)) return out;
  for (var d = Math.floor(Math.max(10, n - REACH) / 10); d <= Math.floor((n + REACH) / 10); d++) out.push(d + '_');
  return out;
}
function arcNearUrl(id, p) {
  var src = source(id), c = src.cfg, pt = c.parts, n = Number(p.num), where;
  function col(k) { return c.upper ? 'UPPER(' + k + ')' : k; }
  if (pt) where = (pt.int ? pt.num + ' BETWEEN ' + Math.max(1, n - REACH) + ' AND ' + (n + REACH)
      : '(' + decades(p).map(function (d) { return pt.num + " LIKE '" + d + "'"; }).join(' OR ') + ')') + ' AND ' + col(pt.name) + " LIKE '%" + lit(word(p)) + "%'";
  else where = '(' + decades(p).map(function (d) { return col(c.full) + " LIKE '" + d + ' %' + lit(word(p)) + "%'"; }).join(' OR ') + ')';
  var fields = [c.full, c.city, c.zip, c.csz, c.pin, c.unit].concat(pt ? [pt.num, pt.dir, pt.name, pt.type, pt.sdir] : []).filter(Boolean);
  return src.url + '/query?' + ['f=json', 'where=' + encodeURIComponent(where), 'outFields=' + encodeURIComponent(fields.join(',')), 'returnGeometry=true', 'outSR=4326'].join('&');
}
function cookNearUrl(p, year) {
  var from = String((year || new Date().getUTCFullYear()) - 1);
  return COOK.addresses + '?$select=' + encodeURIComponent('pin,year,prop_address_full,prop_address_city_name,prop_address_zipcode_1') +
    '&$where=' + encodeURIComponent('(' + decades(p).map(function (d) { return "prop_address_full like '" + d + ' %' + lit(word(p)) + "%'"; }).join(' OR ') + ") AND year >= '" + from + "'") + '&$limit=400';
}
/* A layer that stores the house number as a number cannot hold "6S435" or "12A". */
function askable(id, p) { var c = source(id).cfg; return !(c.parts && c.parts.int && !/^\d+$/.test(p.num)); }
/* One county record → { addr, city, zip, pin, point } or null. */
function arcCandidate(id, f) {
  var src = source(id), c = src.cfg, a = (f && f.attributes) || {};
  function v(k) { return k ? clean(a[k] != null ? a[k] : a[String(k).split('.').pop()]) : ''; }
  var pt0 = c.parts, line = pt0 ? [v(pt0.num), v(pt0.dir), v(pt0.name), v(pt0.type), v(pt0.sdir)].join(' ') : v(c.full), city = v(c.city), zip = zip5(v(c.zip));
  line = clean(line).toUpperCase();
  if (c.csz) { var csz = v(c.csz).toUpperCase(); if (!zip) zip = zip5(csz); city = clean(csz.replace(/,?\s+IL\b.*$/, '').replace(/\d{5}.*$/, '')); }
  if (c.sep && line.indexOf(c.sep) >= 0) {
    var rest = line.slice(line.indexOf(c.sep) + 1); line = clean(line.slice(0, line.indexOf(c.sep)));
    city = clean(rest.split(',')[0]); zip = zip5(rest);
  }
  if (c.tail) {
    /* "314 DELEON ST OTTAWA IL 61350", "110 E SYCAMORE ST SYCAMORE, IL 60178": the ZIP is read off the end; the town stays on the line for accept(). */
    var m = /^(.*?),?\s+IL\s+(\d{5})\b/.exec(line);
    if (m) { line = m[1]; zip = m[2]; }
  }
  var g = f && f.geometry, pt = null;
  if (src.point) { if (g && isFinite(g.x) && isFinite(g.y) && g.x && g.y) pt = { lat: Number(g.y), lon: Number(g.x), acres: null }; }
  else pt = g && pointIn(g.rings);
  if (!pt) return null;
  return { addr: line, city: city, zip: zip, pin: v(c.pin), point: pt, tail: !!c.tail, unit: v(c.unit).toUpperCase().replace(/[^A-Z0-9]/g, '') };
}
/* A register published as open data (Socrata) rather than a map service: the same question, the same candidate. */
function sodaUrl(id, p) {
  var c = source(id).cfg;
  return c.url + '?$select=' + encodeURIComponent([c.full, c.city, c.zip, c.pin, c.unit, c.lat, c.lon].filter(Boolean).join(',')) +
    '&$where=' + encodeURIComponent(c.num + ' = ' + Number(p.num) + ' AND upper(' + c.street + ") like '%" + lit(word(p)) + "%'") + '&$limit=80';
}
function sodaCandidates(id, rows) {
  var src = source(id), c = src.cfg;
  if (!Array.isArray(rows)) throw new Error(src.label + ' open data answered without rows');
  return rows.map(function (r) {
    var lat = Number(r[c.lat]), lon = Number(r[c.lon]);
    if (!isFinite(lat) || !isFinite(lon) || !lat || !lon) return null;
    return { addr: clean(r[c.full]).toUpperCase(), city: clean(r[c.city]), zip: zip5(r[c.zip]), pin: clean(r[c.pin]), point: { lat: lat, lon: lon, acres: null }, tail: false,
      unit: clean(r[c.unit]).toUpperCase().replace(/[^A-Z0-9]/g, '') };
  }).filter(Boolean);
}
function cookAddressUrl(p, year) {
  var from = String((year || new Date().getUTCFullYear()) - 1);
  return COOK.addresses + '?$select=' + encodeURIComponent('pin,year,prop_address_full,prop_address_city_name,prop_address_zipcode_1') +
    '&$where=' + encodeURIComponent("prop_address_full like '" + lit(p.num) + " %" + lit(word(p)) + "%' AND year >= '" + from + "'") + '&$limit=200';
}
function cookParcelUrl(pins) {
  return COOK.parcels + '?$select=pin,lat,lon&$where=' + encodeURIComponent('pin in (' + pins.map(function (x) { return "'" + lit(x) + "'"; }).join(',') + ')') + '&$limit=60';
}

/* Is this county record in the listing's place? `near` is the street match's
   point when there is one: the same address in another town of the county is a
   different property. The county's town or ZIP agreeing with the listing's says
   so; where the county fills in neither, the street match does (within NEAR_M).
   A county that names ANOTHER town is believed over the listing, except where
   the record is within CLOSE_M of the street match and the address leaves
   nothing open (`strict`: the same direction on both): Cook's assessor writes
   the taxing town ("STICKNEY") for a property whose mail says Cicero, and one
   house number on one street does not occur twice in 600 m. */
var NEAR_M = 2500, CLOSE_M = 600;
function evidence(row, cand, near, strict) {
  var zipOk = !!(cand.zip && zip5(row.zip) && cand.zip === zip5(row.zip)), cityOk = !!(cand.city && town(row.city) && town(cand.city) === town(row.city));
  var d = near ? metres(near.lat, near.lon, cand.point.lat, cand.point.lon) : null;
  if (d != null && d > NEAR_M) return null;
  if (zipOk || cityOk) return { by: zipOk && cityOk ? 'town and ZIP' : zipOk ? 'ZIP' : 'town', metres: d, weight: (zipOk ? 1 : 0) + (cityOk ? 1 : 0) };
  if (d == null) return null;
  if (!(cand.zip || cand.city) || (strict && d <= CLOSE_M)) return { by: 'street match', metres: d, weight: 0 };
  return null;
}
/* The street line of a county record, without the town a county writes after it. */
function streetLine(row, cand) {
  var line = cand.addr.toUpperCase(), rowTown = clean(row.city).toUpperCase();
  if (cand.tail && rowTown && line.slice(-rowTown.length - 1) === ' ' + rowTown) line = line.slice(0, -rowTown.length - 1);
  return line;
}
function strictly(want, got) { return want.dir === got.dir && want.sdir === got.sdir; }
/* Does this county record stand for the listing? null, or how the place was confirmed. */
function accept(row, want, cand, near) {
  var got = parse(streetLine(row, cand));
  if (!sameAddress(want, got)) return null;
  return evidence(row, cand, near, strictly(want, got));
}

/* Cook County: address records → { pin: candidate } of the newest tax year. */
function cookRecords(rows) {
  if (!Array.isArray(rows)) throw new Error('Cook County Assessor answered without rows');
  var year = rows.reduce(function (y, r) { return Math.max(y, Number(r.year) || 0); }, 0), byPin = {};
  rows.forEach(function (r) { if (Number(r.year) === year && r.pin) byPin[r.pin] = { addr: clean(r.prop_address_full), city: clean(r.prop_address_city_name), zip: zip5(r.prop_address_zipcode_1), pin: r.pin }; });
  return byPin;
}
async function cookPlaces(byPin, pins, fetchJson) {
  var out = [], places = await fetchJson(cookParcelUrl(pins));
  if (!Array.isArray(places)) throw new Error('Cook County Assessor answered without parcels');
  places.forEach(function (p) {
    var lat = Number(p.lat), lon = Number(p.lon), c = byPin[p.pin];
    if (c && isFinite(lat) && isFinite(lon) && lat && lon) { c.point = { lat: lat, lon: lon, acres: null }; out.push(c); }
  });
  return out;
}
function arcFeatures(id, j) {
  if (!j || j.error || !Array.isArray(j.features)) throw new Error(label(id) + ' address service ' + (j && j.error ? 'error ' + (j.error.code || '') + ' ' + (j.error.message || '') : 'answered without features'));
  var out = []; j.features.forEach(function (f) { var c = arcCandidate(id, f); if (c) out.push(c); });
  return out;
}
function countyOf(id) { return id === 'cook' ? COOK.label : label(id); }

/* Ask one county for the listing's parcel. Throws on a transport failure (the
   caller counts it and tries again another pass); null when the county has no
   such address or cannot tell which. */
async function ask(id, row, want, near, fetchJson, exactOnly) {
  var cands = [];
  if (id === 'cook') {
    var byPin = cookRecords(await fetchJson(cookAddressUrl(want)));
    /* The address check first: only the records that ARE the address are worth a second request. */
    var pins = Object.keys(byPin).filter(function (p) { return sameAddress(want, parse(byPin[p].addr)); }).slice(0, 40);
    if (pins.length) cands = await cookPlaces(byPin, pins, fetchJson);
  } else if (source(id).cfg.soda) {
    if (!/^\d+$/.test(want.num)) return null;
    cands = sodaCandidates(id, await fetchJson(sodaUrl(id, want)));
  } else {
    if (!askable(id, want)) return null;
    cands = arcFeatures(id, await fetchJson(arcUrl(id, want)));
  }
  var ok = [];
  cands.forEach(function (c) { var how = accept(row, want, c, near); if (how) ok.push({ c: c, how: how }); });
  /* An open-data register is asked for the address itself; its neighbours are the Assessor's to find. */
  if (!ok.length) return exactOnly || (id !== 'cook' && source(id).cfg.soda) ? null : between(id, row, want, near, fetchJson);
  /* "157 N Main St" is in Edwardsville and in St Jacob, one ZIP: the record whose town AND ZIP are the listing's is the one. */
  var top = ok.reduce(function (w, o) { return Math.max(w, o.how.weight); }, 0);
  ok = ok.filter(function (o) { return o.how.weight === top; });
  /* A register that keeps a point a unit: the listing's own unit, else the building's own point. */
  var unitHit = '';
  if (id !== 'cook' && source(id).cfg.unit) {
    if (want.unit && ok.some(function (o) { return o.c.unit === want.unit; })) { ok = ok.filter(function (o) { return o.c.unit === want.unit; }); unitHit = want.unit; }
    else if (ok.some(function (o) { return !o.c.unit; })) ok = ok.filter(function (o) { return !o.c.unit; });
  }
  /* Several records at one address are one building's units, or a site assembled
     from several lots: they must be together, or the address is two places. */
  ok.sort(function (a, b) { return (a.how.metres == null ? 0 : a.how.metres) - (b.how.metres == null ? 0 : b.how.metres); });
  var first = ok[0].c;
  for (var i = 1; i < ok.length; i++) if (metres(first.point.lat, first.point.lon, ok[i].c.point.lat, ok[i].c.point.lon) > 400) {
    if (!near) return null;
    ok = ok.slice(0, i); break;
  }
  /* A site of several lots is pinned on the one in the middle of them. */
  var pick = ok[0];
  if (ok.length > 2 && !near) {
    var cLat = 0, cLon = 0; ok.forEach(function (o) { cLat += o.c.point.lat; cLon += o.c.point.lon; }); cLat /= ok.length; cLon /= ok.length;
    ok.forEach(function (o) { if (metres(cLat, cLon, o.c.point.lat, o.c.point.lon) < metres(cLat, cLon, pick.c.point.lat, pick.c.point.lon)) pick = o; });
  }
  var county = countyOf(id), c = pick.c, point = id !== 'cook' && source(id).point;
  return {
    lat: Math.round(c.point.lat * 1e7) / 1e7, lon: Math.round(c.point.lon * 1e7) / 1e7,
    geocode: {
      status: 'matched', precision: point ? 'address' : 'parcel', source: county + (id === 'cook' ? ' Assessor parcel record' : point ? ' address point' : ' parcel record'),
      accuracy: (point ? 'at the address point of the ' + county + ' address register' + (c.pin ? ', parcel ' + c.pin : '') + ': ' + c.addr
        : 'on the parcel: ' + county + ' record' + (c.pin ? ' ' + c.pin : '') + ', site address ' + c.addr) + (unitHit ? ', unit ' + unitHit : '') + (ok.length > 1 ? ' (' + ok.length + ' records at this address)' : ''),
      matchedAddress: clean(c.addr + (c.city ? ', ' + c.city : '') + (c.zip ? ' ' + c.zip : '')).slice(0, 160),
      county: county, pin: String(c.pin || '').slice(0, 40), records: ok.length, confirmedBy: pick.how.by,
      acres: c.point.acres == null ? null : Math.round(c.point.acres * 100) / 100
    }
  };
}

/* NO RECORD CARRIES THE NUMBER. A building that spans 1813 to 1817 is on the
   county's books as one of them, and a listing gives another: "1815 W 19th St"
   has no record, and 1813 and 1817 do. The listing's place is then BETWEEN its
   two neighbours' lots: the nearest recorded number below it and the nearest
   above it, on the same street, the same side (odd or even), each confirmed as
   the exact record would be, no more than GAP numbers and SPAN_M apart. The pin
   goes between their lots by house number. That is off the road and on the
   right frontage, within a lot or two; it is said as that, never as "on the
   parcel". One neighbour alone (the end of a block) places nothing. */
var GAP = 24, SPAN_M = 300;
async function between(id, row, want, near, fetchJson) {
  var n = Number(want.num), cands, cook = id === 'cook', byPin;
  if (!decades(want).length) return null;
  if (cook) {
    byPin = cookRecords(await fetchJson(cookNearUrl(want)));
    cands = Object.keys(byPin).map(function (p) { return byPin[p]; });
  } else cands = arcFeatures(id, await fetchJson(arcNearUrl(id, want)));
  /* One entry a house number: the records of the listing's street, on its side. */
  var byNum = {};
  cands.forEach(function (c) {
    var got = parse(streetLine(row, c)), m;
    if (!got || !/^\d+$/.test(got.num) || got.key !== want.key || !strictly(want, got)) return;
    if (want.type && got.type && want.type !== got.type) return;
    m = Number(got.num);
    if (m === n || (m - n) % 2 !== 0 || Math.abs(m - n) > GAP) return;
    if (!byNum[m]) byNum[m] = { n: m, c: c };
  });
  var nums = Object.keys(byNum).map(Number).sort(function (a, b) { return a - b; });
  var lo = null, hi = null;
  nums.forEach(function (m) { if (m < n) lo = byNum[m]; else if (m > n && !hi) hi = byNum[m]; });
  if (!lo || !hi || hi.n - lo.n > GAP) return null;
  if (cook) {
    var got2 = await cookPlaces(byPin, [lo.c.pin, hi.c.pin], fetchJson);
    if (got2.length < 2) return null;
  }
  var a = lo.c.point, b = hi.c.point;
  if (!a || !b || metres(a.lat, a.lon, b.lat, b.lon) > SPAN_M) return null;
  var howLo = evidence(row, lo.c, near, true), howHi = evidence(row, hi.c, near, true);
  if (!howLo || !howHi) return null;
  var t = (n - lo.n) / (hi.n - lo.n), county = countyOf(id);
  var street = clean([want.dir, want.name, want.type, want.sdir].join(' '));
  return {
    lat: Math.round((a.lat + (b.lat - a.lat) * t) * 1e7) / 1e7, lon: Math.round((a.lon + (b.lon - a.lon) * t) * 1e7) / 1e7,
    geocode: {
      status: 'matched', precision: 'between', source: county + (cook ? ' Assessor parcel records' : source(id).point ? ' address points' : ' parcel records'),
      accuracy: 'between the lots the ' + county + ' record holds at ' + lo.n + ' and ' + hi.n + ' ' + street + '; no record carries ' + want.num,
      matchedAddress: clean(lo.n + ' and ' + hi.n + ' ' + street + (lo.c.city ? ', ' + lo.c.city : '')).slice(0, 160),
      county: county, pin: clean([lo.c.pin, hi.c.pin].filter(Boolean).join(' / ')).slice(0, 80), records: 2,
      confirmedBy: howLo.by, acres: null
    }
  };
}

/* Rows this pass has not tried: placed (a street match, or an area centre that
   says which county to ask), with a house number, in a county that publishes a
   site address. */
function tried(r) { return !!(r && r.geocode && r.geocode.parcelTried); }
/* Placed by a county's own record: on the parcel, at its address point, or between its two neighbours' lots. */
function placed(r) { var p = r && r.geocode && r.geocode.precision; return p === 'parcel' || p === 'address' || p === 'between'; }
/* The pass that last asked about a row: 0 never, 1 before passes were numbered. */
function passOf(r) { var g = r.geocode || {}; return g.parcelTried || placed(r) ? (g.parcelPass || 1) : 0; }
/* A row an earlier pass finished with that this one can do better for: left on
   the street or an area centre (this pass reads more addresses and has more
   registers), or placed between its neighbours' lots where an address register
   may hold the address itself. Asked once more, by itself. A row on its parcel
   or its address point is never asked again. */
function stale(r) {
  var p = r.geocode.precision, was = passOf(r);
  if (!was || was >= PASS || p === 'parcel' || p === 'address') return false;
  var ids = sourcesAt(r.lat, r.lon);
  if (p !== 'between') return ids.length > 0;
  return ids.some(function (id) { var s = REGISTER[id]; return !!s && s.kind === 'point'; });
}
function candidates(rows) {
  return rows.filter(function (r) {
    return r && r.lat != null && r.lon != null && r.geocode && ((!tried(r) && !placed(r)) || stale(r));
  });
}
function near(r) { return r.geocode && r.geocode.status === 'matched' ? { lat: r.lat, lon: r.lon } : null; }

/* One listing. Returns 'parcel' (moved onto its lot), 'none' (asked, no record
   stands for it), 'skip' (nothing to ask), or throws on a transport failure. */
/* The street line the US Census matched the listing to, when it is worded
   differently (another street name or type) for the same house number. */
function censusForm(row, want) {
  var g = row.geocode || {};
  if (g.status !== 'matched' || !/census/i.test(String(g.source || '')) || !g.matchedAddress) return null;
  var alt = parse(g.matchedAddress);
  if (!alt || alt.num !== want.num || (alt.key === want.key && (alt.type === want.type || !alt.type || !want.type))) return null;
  if (want.dir && alt.dir && want.dir !== alt.dir) return null;
  /* Another wording of the SAME street, never another street: the two names share a
     word, and a number in one ("Illinois Route 157") is in the other (the Census
     matched that listing to "Illinois Ave", which is somewhere else). */
  function words(p) { return p.name.split(' ').filter(function (w) { return /\d/.test(w) || w.length >= 3; }); }
  function nums(p) { return p.name.split(' ').filter(function (w) { return /\d/.test(w); }).sort().join(' '); }
  var mine = words(want), theirs = words(alt);
  if (nums(want) !== nums(alt) || !mine.some(function (w) { return theirs.indexOf(w) >= 0; })) return null;
  alt.unit = want.unit; alt.census = true;
  return alt;
}
async function locate(row, fetchJson) {
  var want = parse(row.addr), ids = sourcesAt(row.lat, row.lon);
  if (!want || !ids.length) return 'skip';
  /* A row already between its neighbours' lots is asked only for the address itself. */
  var from = near(row), err = null, held = null, exactOnly = row.geocode.precision === 'between', hit = null;
  var forms = [want], alt = censusForm(row, want);
  if (alt) forms.push(alt);
  for (var f = 0; f < forms.length && !hit; f++) {
    for (var i = 0; i < ids.length && !hit; i++) {
      var got;
      try { got = await ask(ids[i], row, forms[f], from, fetchJson, exactOnly || !!held); }
      catch (e) { if (!err) err = e; continue; }
      if (!got) continue;
      if (forms[f].census) {
        got.geocode.askedAs = clean([forms[f].num, forms[f].dir, forms[f].name, forms[f].type, forms[f].sdir].join(' '));
        got.geocode.accuracy += '; the listing words the street differently, matched as the US Census reads it (' + got.geocode.askedAs + ')';
      }
      /* Between two neighbours' lots is the best ONE source could do. A later
         register may hold the address itself, so the guess is kept in hand and
         the rest are asked for the exact record only. */
      if (got.geocode.precision === 'between') { held = got; continue; }
      hit = got;
    }
  }
  if (!hit) hit = held;
  if (hit) {
    var was = row.geocode.streetMatch || { lat: row.lat, lon: row.lon, source: row.geocode.source || '', status: row.geocode.status || '' };
    var status = row.geocode.status || '';
    hit.geocode.movedMetres = Math.round(metres(row.lat, row.lon, hit.lat, hit.lon));
    hit.geocode.streetMatch = was; hit.geocode.parcelTried = true; hit.geocode.attempted = true; hit.geocode.parcelPass = PASS;
    row.lat = hit.lat; row.lon = hit.lon; row.geocode = hit.geocode;
    /* The circuit was read at the old point. */
    if (hit.geocode.movedMetres > 10 || status !== 'matched') { delete row.circuit; delete row.utility; row.feederId = ''; row.sub = ''; row.nameplate = null; row.queue = 0; }
    return 'parcel';
  }
  /* A county that did not answer has not said no: DuPage down and Cook (whose box
     holds all of DuPage) answering "no such address" is not a miss. */
  if (err) throw err;
  return 'none';
}

/* One bounded pass. A county server that does not answer leaves its rows
   untried (counted on the row; after three passes the row is let go), so a
   service that is down for an hour does not stamp a county "no parcel". */
async function locateRows(rows, fetchJson, opts) {
  opts = opts || {};
  var budget = opts.budgetMs || 25000, conc = Math.max(1, opts.concurrency || 6), now = opts.now || Date.now, start = now();
  var todo = candidates(rows), i = 0, attempted = 0, parcel = 0, none = 0, skipped = 0, errors = 0, lastError = null;
  /* No request outlives the pass: a county that takes twenty seconds to answer,
     asked in the last second, would carry the function past its ceiling and lose
     everything this pass placed. A row cut short is simply asked next pass. */
  function bounded(url) {
    var left = budget - (now() - start);
    if (left < 400) { var e = new Error('out of time'); e.outOfTime = true; return Promise.reject(e); }
    return fetchJson(url, Math.min(20000, left));
  }
  async function worker() {
    while (i < todo.length && now() - start < budget) {
      var r = todo[i++], out;
      try { out = await locate(r, bounded); }
      catch (e) {
        if (e && e.outOfTime) break;
        errors++; lastError = String(e && e.message || e);
        /* Failures are counted a pass: a row let go by an earlier pass starts again at none. */
        if (r.geocode.parcelErrPass !== PASS) { r.geocode.parcelErrors = 0; r.geocode.parcelErrPass = PASS; }
        r.geocode.parcelErrors = (r.geocode.parcelErrors || 0) + 1;
        if (r.geocode.parcelErrors >= 3) { r.geocode.parcelTried = true; r.geocode.parcelPass = PASS; none++; }
        continue;
      }
      attempted++;
      if (out === 'parcel') parcel++;
      else { r.geocode.parcelTried = true; r.geocode.parcelPass = PASS; if (!r.geocode.precision) r.geocode.precision = r.geocode.status === 'matched' ? 'street' : 'area'; if (out === 'skip') skipped++; else none++; }
    }
  }
  var ws = []; for (var k = 0; k < conc; k++) ws.push(worker());
  await Promise.all(ws);
  return { attempted: attempted, parcel: parcel, none: none, skipped: skipped, errors: errors, lastError: lastError, remaining: candidates(rows).length };
}

async function fetchJson(url, ms) {
  var res = await fetch(url, { signal: AbortSignal.timeout(ms > 0 ? ms : 20000), headers: { Accept: 'application/json', 'User-Agent': 'ClearSky-OMEGA/1.0 (+https://clearskyomega.com)' } });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' from ' + url.split('/')[2]);
  return res.json();
}

module.exports = { parse: parse, sameAddress: sameAddress, pointIn: pointIn, sourcesAt: sourcesAt, accept: accept, ask: ask, locate: locate,
  locateRows: locateRows, candidates: candidates, fetchJson: fetchJson, arcUrl: arcUrl, cookAddressUrl: cookAddressUrl, cookParcelUrl: cookParcelUrl,
  ADDRESS: ADDRESS, REGISTERS: REGISTERS, COOK: COOK, placed: placed, source: source, between: between, arcNearUrl: arcNearUrl, cookNearUrl: cookNearUrl, sodaUrl: sodaUrl, CLOSE_M: CLOSE_M, NEAR_M: NEAR_M, metres: metres, PASS: PASS, stale: stale, censusForm: censusForm };
