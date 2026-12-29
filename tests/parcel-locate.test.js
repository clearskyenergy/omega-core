/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var test=require('node:test'),assert=require('node:assert/strict');
var P=require('../api/_lib/parcel-locate'),PS=require('../omega-parcel-sources.js');
/* A square lot of `half` degrees about a point, as an ArcGIS polygon feature. */
function lot(lat,lon,attrs,half){var h=half||0.0004;return {attributes:attrs,geometry:{rings:[[[lon-h,lat-h],[lon+h,lat-h],[lon+h,lat+h],[lon-h,lat+h],[lon-h,lat-h]]]}};}
function listing(addr,city,zip,lat,lon,status){return {id:'crexi:'+addr,addr:addr,city:city,state:'IL',zip:zip,lat:lat,lon:lon,feederId:'OLD',nameplate:500,queue:0,sub:'S1',
  circuit:{attempted:true,status:'attributed'},utility:{attempted:true,name:'ComEd'},
  geocode:status==='approximate'?{status:'approximate',source:'derived',accuracy:'area centre of 3 matched listings in ZIP '+zip+'; not the parcel',area:'ZIP '+zip}:{status:'matched',source:'US Census',accuracy:'street-interpolated, not rooftop'}};}
var DUPAGE=[41.80,-88.10];   /* Lombard: inside DuPage's box and Cook's */

test('an address is read the way a county writes it',function(){
  assert.deepEqual(P.parse('1234-1240 W. Madison Street, Ste 200'),{num:'1234',dir:'W',name:'MADISON',type:'ST',sdir:'',key:'MADISON',unit:'200'});
  assert.equal(P.parse('1125 S Main Street H').unit,'H','a bare unit letter is the unit');assert.equal(P.parse('90 E Locust Street #Suite B').unit,'B');assert.equal(P.parse('62 Rich Road').unit,'');
  /* Units as listings write them (Cook County, 2026-12-09), and a town written after the street. */
  [['4856 N Damen Avenue Gu-1','DAMEN','GU1'],['401 N Wabash Avenue p512','WABASH','P512'],['9714 Franklin Avenue Abc','FRANKLIN','ABC'],['400 E Randolph Street 2ndfloor6b','RANDOLPH','2NDFLOOR6B'],['340 E Randolph Street p5-21','RANDOLPH','P521']]
    .forEach(function(c){var p=P.parse(c[0]);assert.equal(p.name,c[1],c[0]);assert.equal(p.unit,c[2],c[0]);});
  assert.equal(P.parse('7550 S Phillips Avenue, Chicago, IL').name,'PHILLIPS');assert.equal(P.parse('1808 W ARMITAGE AVE, CHICAGO, IL, 60622').type,'AVE');
  assert.equal(P.parse('123 Park Ave Ct').name,'PARK AVE','a street type is not a unit');assert.equal(P.parse('500 Lake Shore Dr E').sdir,'E');
  /* A numbered highway is one name however it is written, and its number is never a unit. */
  ['43w407 Us-20','43W407 US HIGHWAY 20','43W407 US HWY 20'].forEach(function(a){var p=P.parse(a);assert.equal(p.name,'HWY 20',a);assert.equal(p.word,'20',a);assert.equal(p.unit,'',a);});
  assert.equal(P.sameAddress(P.parse('1720 E State Route 15'),P.parse('1720 STATE RTE 15')),true);assert.equal(P.sameAddress(P.parse('12727 Us Highway 30 Highway'),P.parse('12727 US HWY 30')),true);
  assert.equal(P.parse('1500 W Route 34').name,'HWY 34');assert.equal(P.parse('705 Illinois Route 157').name,'HWY 157');assert.equal(P.parse('100 County Road 12').name,'COUNTY RD 12');
  assert.equal(P.sameAddress(P.parse('90 Us-12'),P.parse('90 US HIGHWAY 45')),false,'another highway');assert.equal(P.parse('100 State St').name,'STATE','a street called State is not a highway');
  /* Saint, and a direction a county column cut short. */
  assert.equal(P.sameAddress(P.parse('900 St. Thomas Road'),P.parse('900 SAINT THOMAS RD')),true);assert.equal(P.parse('207 St Louis St').name,'SAINT LOUIS');
  assert.equal(P.parse('2900 FRANK SCOTT PKWY WES').sdir,'W');assert.equal(P.sameAddress(P.parse('2900 Frank Scott Pkwy E'),P.parse('2900 FRANK SCOTT PKWY WES')),false,'the other end of the parkway');
  assert.equal(P.parse('62 Rich Road').type,'RD');
  assert.equal(P.parse('414 Plaza Drive 106').name,'PLAZA','a bare unit after the street type is not part of the street');
  assert.equal(P.parse('6S435 Naper Blvd').num,'6S435','a DuPage grid number is a house number');
  assert.equal(P.parse('100 First Ave').name,'1ST');
  assert.equal(P.parse('111 Fox Chase Dr S').sdir,'S');
  assert.equal(P.parse('Lot 3 Main St'),null,'no house number: nothing a parcel record can be held to');
  assert.equal(P.parse('Main St'),null);
  var want=P.parse('1444 N State St');
  assert.equal(P.sameAddress(want,P.parse('1444 N STATE ST')),true);
  assert.equal(P.sameAddress(want,P.parse('1444 STATE')),true,'a county that leaves the direction and type out has not contradicted them');
  assert.equal(P.sameAddress(want,P.parse('1444 S STATE ST')),false,'the other side of town is another property');
  assert.equal(P.sameAddress(want,P.parse('1444 N STATE AVE')),false);
  assert.equal(P.sameAddress(want,P.parse('1446 N STATE ST')),false);
});

test('the pin goes inside the lot, even a lot that bends round its own centroid',function(){
  var sq=P.pointIn([[[-88,41],[-87.999,41],[-87.999,41.001],[-88,41.001],[-88,41]]]);
  assert.ok(Math.abs(sq.lat-41.0005)<1e-9&&Math.abs(sq.lon+87.9995)<1e-9);assert.ok(sq.acres>2&&sq.acres<3,'about 2.3 acres');
  /* An L: the centroid of the outline falls in the notch. */
  var L=[[0,0],[10,0],[10,2],[2,2],[2,10],[0,10],[0,0]].map(function(p){return [-88+p[0]*1e-4,41+p[1]*1e-4];});
  var pt=P.pointIn([L]);
  var x=(pt.lon+88)/1e-4,y=(pt.lat-41)/1e-4;
  assert.ok((x>0&&x<10&&y>0&&y<2)||(x>0&&x<2&&y>0&&y<10),'the point is in the L, not in its notch: '+x+','+y);
  assert.equal(P.pointIn([]),null);assert.equal(P.pointIn([[[0,0],[1,1]]]),null);
});

test('the counties asked are the ones whose box holds the point: the list of parcel layers first, then the address registers, Cook last',function(){
  assert.deepEqual(P.sourcesAt(DUPAGE[0],DUPAGE[1]),['dupage','dupage-points','cook','cook-points'],'DuPage: its parcel layer, then its own address register');
  assert.deepEqual(P.sourcesAt(41.93,-88.75),['dekalb','dekalb-points']);
  assert.deepEqual(P.sourcesAt(41.52,-88.08),['will','cook','cook-points']);
  assert.deepEqual(P.sourcesAt(41.88,-87.63),['cook','cook-points'],'Chicago: the Assessor first, then the county\'s address points');
  assert.deepEqual(P.sourcesAt(36.0,-80.0),[]);
  /* Every county in ADDRESS is one the ONE list of parcel services carries with a lookup layer. */
  Object.keys(P.ADDRESS).forEach(function(id){var s=PS.byId(id);assert.ok(s&&s.lookup&&s.bbox,id+' is on omega-parcel-sources.js with a lookup layer');});
  var ids={};P.REGISTERS.forEach(function(r){assert.ok(!ids[r.id]&&!P.ADDRESS[r.id],r.id+' is listed once');ids[r.id]=1;assert.match(r.url,r.soda?/^https:\/\/datacatalog\.cookcountyil\.gov\/resource\/[a-z0-9-]+\.json$/:/^https:\/\/.+\/(MapServer|FeatureServer)\/\d+$/);assert.equal(r.bbox.length,4);assert.ok(r.full||r.parts);});
});

test('a street match is moved onto the lot the county records at that address, and says which record',async function(){
  var asked=[],row=listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1]);
  async function fetchJson(u){asked.push(decodeURIComponent(u));return {features:[
    lot(41.8011,-88.0994,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'0606100001'}),
    lot(41.7800,-88.1200,{PROPADDRL1:'1000 S MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'0606100002'}),
    lot(41.8011,-88.0900,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'WHEATON',PROPZIP:'60187',PIN:'0606100003'})]};}
  assert.equal(await P.locate(row,fetchJson),'parcel');
  assert.equal(asked.length,1);assert.match(asked[0],/where=PROPADDRL1 LIKE '1000 %MAIN%'/);assert.doesNotMatch(asked[0],/resultRecordCount/,'two county servers refuse paging');
  assert.equal(row.lat,41.8011);assert.equal(row.lon,-88.0994);
  assert.equal(row.geocode.precision,'parcel');assert.equal(row.geocode.status,'matched');assert.equal(row.geocode.county,'DuPage County');assert.equal(row.geocode.pin,'0606100001');
  assert.equal(row.geocode.source,'DuPage County parcel record');assert.equal(row.geocode.confirmedBy,'town and ZIP');
  assert.equal(row.geocode.accuracy,'on the parcel: DuPage County record 0606100001, site address 1000 N MAIN ST');
  assert.deepEqual(row.geocode.streetMatch,{lat:DUPAGE[0],lon:DUPAGE[1],source:'US Census',status:'matched'},'where the street match had it is kept');
  assert.ok(row.geocode.movedMetres>100&&row.geocode.movedMetres<160);
  assert.equal(row.circuit,undefined,'the circuit was read at the old point');assert.equal(row.utility,undefined);assert.equal(row.feederId,'');assert.equal(row.nameplate,null);
  assert.equal(P.placed(row),true);assert.deepEqual(P.candidates([row]),[],'a row on its parcel is not asked again');
});

test('no guess: another street, another town, a lot across the county, or two places with one address leave the pin where it was',async function(){
  async function run(row,features){var r=await P.locate(row,async function(u){return /datacatalog/.test(u)?[]:{features:features};});return r;}
  var a=listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1]);
  assert.equal(await run(a,[lot(41.8011,-88.0994,{PROPADDRL1:'1000 N MAINE ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'1'})]),'none');
  assert.equal(await run(a,[lot(41.8011+0.012,-88.0994,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'WHEATON',PROPZIP:'60187',PIN:'1'})]),'none','the county says another town and another ZIP, 1.3 km from the street match');
  assert.equal(await run(a,[lot(41.8011,-88.0994,{PROPADDRL1:'1000 MAIN ST',PROPCITY:'WHEATON',PROPZIP:'60187',PIN:'1'})]),'none','another town, and the record does not say which Main St: the street match alone is not enough');
  assert.equal(await run(a,[lot(41.8011+0.05,-88.0994,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'1'})]),'none','5 km from where the street match put the street');
  assert.equal(a.lat,DUPAGE[0]);assert.equal(a.geocode.precision,undefined);assert.equal(a.feederId,'OLD','nothing was touched');
  /* An area-centre pin has no street match to tell two same-address lots apart. */
  var b=listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1],'approximate');
  assert.equal(await run(b,[lot(41.8011,-88.0994,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'1'}),lot(41.83,-88.05,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'2'})]),'none');
  /* One of the two is the listing's town AND ZIP: that one. */
  assert.equal(await run(b,[lot(41.8011,-88.0994,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'1'}),lot(41.83,-88.05,{PROPADDRL1:'1000 N MAIN',PROPCITY:'VILLA PARK',PROPZIP:'60148',PIN:'2'})]),'parcel');
  assert.equal(b.geocode.pin,'1');assert.equal(b.geocode.status,'matched','an area-centre row placed by the county is a matched row');assert.equal(b.approx,undefined);
  /* Units of one building, or a site of several lots, are together: one pin, the count said. */
  var c=listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1]);
  assert.equal(await run(c,[lot(41.8011,-88.0994,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'1'}),lot(41.8012,-88.0995,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'2'})]),'parcel');
  assert.equal(c.geocode.records,2);assert.match(c.geocode.accuracy,/\(2 records at this address\)$/);
  assert.equal(await P.locate(listing('Lot 3 Main St','Lombard','60148',DUPAGE[0],DUPAGE[1]),async function(){throw Error('not asked');}),'skip');
  /* The assessor writes the taxing town, the listing the mailing town: the same number on the same street 130 m from the street match is the same property. */
  var t=listing('3501 S Laramie Ave','Cicero','60804',DUPAGE[0],DUPAGE[1]);
  assert.equal(await run(t,[lot(41.8011,-88.0994,{PROPADDRL1:'3501 S LARAMIE AVE',PROPCITY:'STICKNEY',PROPZIP:'',PIN:'9'})]),'parcel');
  assert.equal(t.geocode.confirmedBy,'street match');
  /* A unit word is a whole word. */
  assert.equal(P.parse('2617 Stevenson Drive').name,'STEVENSON');assert.equal(P.parse('101 United Dr').name,'UNITED');assert.equal(P.parse('500 Lotus Ln').name,'LOTUS');
  assert.equal(P.parse('12 Main St Unit 4').name,'MAIN');assert.equal(P.parse('12 Main St, Ste 200').type,'ST');assert.equal(P.parse('12 Main St #4').name,'MAIN');
});

test('no record carries the number: the pin goes between its two neighbours\' lots on the same side of the street, and says that is what it is',async function(){
  function rec(num,lat,lon,pin){return lot(lat,lon,{PROPADDRL1:num+' W 19TH ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:pin},0.00003);}
  var asked=[],row=listing('1815 W 19th Street','Lombard','60148',41.8000,-88.1000);
  async function fetchJson(u){u=decodeURIComponent(u);asked.push(u);if(/datacatalog/.test(u))return [];
    if(/LIKE '1815 %19TH%'/.test(u))return {features:[]};
    return {features:[rec(1811,41.8004,-88.0996,'A'),rec(1813,41.8004,-88.0998,'B'),rec(1814,41.7999,-88.0999,'X'),rec(1816,41.7999,-88.1001,'Y'),rec(1817,41.8004,-88.1002,'C'),rec(1819,41.8004,-88.1004,'D')]};}
  assert.equal(await P.locate(row,fetchJson),'parcel');
  assert.match(asked[1],/\(PROPADDRL1 LIKE '180_ %19TH%' OR PROPADDRL1 LIKE '181_ %19TH%' OR PROPADDRL1 LIKE '182_ %19TH%'\)/,'the numbers either side, on the listing\'s street');
  assert.equal(row.geocode.precision,'between');assert.equal(row.geocode.status,'matched');
  assert.ok(Math.abs(row.lat-41.8004)<1e-6&&Math.abs(row.lon+88.1000)<1e-6,'half way between 1813 and 1817, on the odd side, not on the even side or the road');
  assert.equal(row.geocode.accuracy,'between the lots the DuPage County record holds at 1813 and 1817 W 19TH ST; no record carries 1815');
  assert.equal(row.geocode.pin,'B / C');assert.equal(row.geocode.source,'DuPage County parcel records');assert.equal(P.placed(row),true);
  assert.equal(row.circuit,undefined,'the circuit is read again where the pin now is');
  async function only(features){var r=listing('1815 W 19th Street','Lombard','60148',41.8000,-88.1000);return [await P.locate(r,async function(u){u=decodeURIComponent(u);if(/datacatalog/.test(u))return [];return /LIKE '1815 %/.test(u)?{features:[]}:{features:features};}),r];}
  assert.equal((await only([rec(1813,41.8004,-88.0998,'B')]))[0],'none','one neighbour is the end of a block, not a place');
  assert.equal((await only([rec(1814,41.7999,-88.0999,'X'),rec(1816,41.7999,-88.1001,'Y')]))[0],'none','the other side of the street is not a neighbour');
  assert.equal((await only([rec(1801,41.8004,-88.0998,'B'),rec(1827,41.8004,-88.1002,'C')]))[0],'none','26 numbers apart is not next door');
  assert.equal((await only([rec(1813,41.8004,-88.0998,'B'),rec(1817,41.8040,-88.1002,'C')]))[0],'none','two lots 400 m apart are not one frontage');
  assert.equal((await only([lot(41.8004,-88.0998,{PROPADDRL1:'1813 E 19TH ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'B'}),lot(41.8004,-88.1002,{PROPADDRL1:'1817 E 19TH ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'C'})]))[0],'none','East 19th is another street');
  /* Cook: the neighbours' PINs are looked up, two of them. */
  var c=listing('1815 W 19th Street','Chicago','60608',41.8557,-87.6722),cu=[];
  assert.equal(await P.locate(c,async function(u){u=decodeURIComponent(u);cu.push(u);
    if(/3723-97qp/.test(u))return /like '1815 /.test(u)?[]:[{pin:'P13',year:'2026',prop_address_full:'1813 W 19TH ST',prop_address_city_name:'CHICAGO',prop_address_zipcode_1:'60608'},{pin:'P17',year:'2026',prop_address_full:'1817 W 19TH ST',prop_address_city_name:'CHICAGO',prop_address_zipcode_1:'60608'},{pin:'P16',year:'2026',prop_address_full:'1816 W 19TH ST',prop_address_city_name:'CHICAGO',prop_address_zipcode_1:'60608'}];
    return [{pin:'P13',lat:'41.8556',lon:'-87.6716'},{pin:'P17',lat:'41.8556',lon:'-87.6718'}];}),'parcel');
  assert.equal(cu.length,4,'the address, its neighbours, their two PINs, then the county\'s address points for the address itself');assert.match(cu[2],/pin in \('P13','P17'\)/);assert.match(cu[3],/78yw-iddh.*add_number = 1815 AND upper\(st_name\) like '%19TH%'/);assert.equal(c.geocode.precision,'between');assert.equal(c.geocode.source,'Cook County Assessor parcel records');assert.equal(c.lon,-87.6717);
});

test('counties that write the address their own way: a town on the line, parts in columns, a number stored as a number, an address point',async function(){
  /* DeKalb parcels: "62 RICH RD DEKALB, IL 60115". */
  var d=listing('62 Rich Road','DeKalb','60115',41.9713,-88.7216),urls=[];
  assert.equal(await P.locate(d,async function(u){urls.push(decodeURIComponent(u));return {features:[lot(41.9711,-88.7222,{SiteAddress:'62 RICH RD DEKALB, IL 60115',Parcel_Number:'0826100004'})]};}),'parcel');
  assert.equal(d.geocode.precision,'parcel');assert.equal(d.geocode.pin,'0826100004');assert.equal(d.geocode.confirmedBy,'ZIP');assert.match(urls[0],/DeKalbIL_Parcels_View\/FeatureServer\/0\/query/);
  /* The parcel layer has no such address; the county's address points do. */
  var e=listing('62 Rich Road','DeKalb','60115',41.9713,-88.7216),n=0;
  assert.equal(await P.locate(e,async function(u){n++;return /AddrPoints/.test(u)?{features:[{attributes:{ADDRESS:'62 RICH RD',CITYDescription:'DEKALB',ZIP:'60115'},geometry:{x:-88.7221,y:41.9711}}]}:{features:[]};}),'parcel');
  assert.equal(n,3,'the parcel layer for the address, then for its neighbours, then the address points');assert.equal(e.geocode.precision,'address');assert.equal(e.geocode.source,'DeKalb County address point');
  assert.equal(e.geocode.accuracy,'at the address point of the DeKalb County address register: 62 RICH RD');assert.equal(e.lat,41.9711);assert.equal(P.placed(e),true);
  /* Will County splits the address into columns. */
  var w=listing('302 N Chicago St','Joliet','60432',41.5285,-88.0817),wu='';
  assert.equal(await P.locate(w,async function(u){wu=decodeURIComponent(u);return {features:[{attributes:{HOUSENUMBE:'302',PREFIXDIRE:'N',STREETNAME:'CHICAGO',SUFFIXTYPE:'ST',SUFFIXDIRE:null,CITY:'JOLIET',ZIP_CODE:'60432',PIN_RECORDER:'30-07-10-302-006-0000'},geometry:{x:-88.0810,y:41.5300}}]};}),'parcel');
  assert.match(wu,/where=HOUSENUMBE = '302' AND STREETNAME LIKE '%CHICAGO%'/);assert.equal(w.geocode.pin,'30-07-10-302-006-0000');assert.match(w.geocode.accuracy,/Will County address register, parcel 30-07-10-302-006-0000: 302 N CHICAGO ST$/);
  /* Kankakee stores the house number as a number: a grid number cannot be asked there. */
  assert.match(decodeURIComponent(P.arcUrl('kankakee',P.parse('189 E Court St'))),/where=add_number = 189 AND lst_name LIKE '%COURT%'/);
  var k=listing('6S435 Court St','Kankakee','60901',41.12,-87.86),asked=0;
  assert.equal(await P.locate(k,async function(){asked++;return {features:[]};}),'none');assert.equal(asked,0);
  /* Mixed-case layers are compared in upper case, on the server and here. */
  assert.match(decodeURIComponent(P.arcUrl('effingham',P.parse('509 W Jefferson Ave'))),/where=UPPER\(SiteAddress\) LIKE '509 %JEFFERSON%'/);
  var f=listing('509 W Jefferson Ave','Effingham','62401',39.1205,-88.5490);
  assert.equal(await P.locate(f,async function(){return {features:[lot(39.1217,-88.5486,{SiteAddress:'509  W Jefferson Av Effingham IL 62401',PinFormatted:'06-20-459-002'})]};}),'parcel');
  assert.equal(f.geocode.pin,'06-20-459-002');
  /* Kendall: town, state and ZIP in one column. */
  var y=listing('112 E Fox St','Yorkville','60560',41.6400,-88.4450);
  assert.equal(await P.locate(y,async function(){return {features:[lot(41.6387,-88.4459,{site_address:'112 E FOX ST',site_csz:'YORKVILLE IL 60560',pin:'02-33-302-014'})]};}),'parcel');
  assert.equal(y.geocode.confirmedBy,'town and ZIP');assert.equal(y.geocode.matchedAddress,'112 E FOX ST, YORKVILLE 60560');
});

test('Cook County: the Assessor\'s address record names the PIN, the PIN names the place; the newest tax year is the one read',async function(){
  var row=listing('2653 N Clark St','Chicago','60614',41.9300,-87.6430),asked=[];
  async function fetchJson(u){u=decodeURIComponent(u);asked.push(u);
    if(/3723-97qp/.test(u))return [
      {pin:'14283100010000',year:'2025',prop_address_full:'2653 N CLARK ST',prop_address_city_name:'CHICAGO',prop_address_zipcode_1:'60614'},
      {pin:'14283100010000',year:'2026',prop_address_full:'2653 N CLARK ST',prop_address_city_name:'CHICAGO',prop_address_zipcode_1:'60614'},
      {pin:'14283100990000',year:'2025',prop_address_full:'2653 N CLARK ST',prop_address_city_name:'CHICAGO',prop_address_zipcode_1:'60614'},
      {pin:'20000000000000',year:'2026',prop_address_full:'2653 S CLARK ST',prop_address_city_name:'CHICAGO',prop_address_zipcode_1:'60616'}];
    if(/pabr-t5kh/.test(u))return [{pin:'14283100010000',lat:'41.9304',lon:'-87.6436'}];
    throw Error('unexpected '+u);}
  assert.equal(await P.locate(row,fetchJson),'parcel');
  assert.equal(asked.length,2);assert.match(asked[0],/prop_address_full like '2653 %CLARK%' AND year >= '\d{4}'/);assert.doesNotMatch(asked[0],/\$order/,'sorting every tax year is what timed out');
  assert.match(asked[1],/pin in \('14283100010000'\)/,'only the record that is the address, in the newest year, is looked up');
  assert.equal(row.lat,41.9304);assert.equal(row.geocode.source,'Cook County Assessor parcel record');assert.equal(row.geocode.pin,'14283100010000');assert.equal(row.geocode.acres,null);
  await assert.rejects(P.locate(listing('2653 N Clark St','Chicago','60614',41.93,-87.643),async function(){return {error:'down'};}),/Cook County Assessor answered without rows/);
});

test('one bounded pass: rows are marked tried, a county that is down is not stamped "no parcel", and a row is let go after three failures',async function(){
  var rows=[listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1]),listing('Lot 3 Main St','Lombard','60148',DUPAGE[0],DUPAGE[1]),
    listing('5 Elm St','Lombard','60148',DUPAGE[0],DUPAGE[1]),listing('9 Far St','Nowhere','',36,-80),{id:'x',addr:'1 A St',lat:null,lon:null,geocode:{status:'unmatched'}}];
  async function fetchJson(u){if(/datacatalog/.test(u))return [];if(/MAIN/.test(decodeURIComponent(u)))return {features:[lot(41.8011,-88.0994,{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'1'})]};return {features:[]};}
  assert.equal(P.candidates(rows).length,4,'an unplaced row has no county to ask');
  var r=await P.locateRows(rows,fetchJson,{budgetMs:5000,concurrency:2});
  assert.deepEqual(r,{attempted:4,parcel:1,none:1,skipped:2,errors:0,lastError:null,remaining:0});
  assert.equal(rows[1].geocode.parcelTried,true);assert.equal(rows[1].geocode.precision,'street');assert.equal(rows[2].geocode.precision,'street');assert.equal(rows[2].lat,DUPAGE[0]);
  /* Every county server down. */
  var down=[listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1])];
  async function dead(){throw Error('HTTP 503 from gis.example');}
  var d1=await P.locateRows(down,dead,{budgetMs:5000});
  assert.equal(d1.errors,1);assert.equal(d1.remaining,1,'still to be asked');assert.equal(down[0].geocode.parcelTried,undefined);assert.match(d1.lastError,/503/);
  await P.locateRows(down,dead,{budgetMs:5000});var d3=await P.locateRows(down,dead,{budgetMs:5000});
  assert.equal(d3.remaining,0);assert.equal(down[0].geocode.parcelTried,true);assert.equal(down[0].geocode.parcelErrors,3);
  /* One county down, the next one answers: the row is placed, not failed. */
  var mixed=[listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1])];
  var m=await P.locateRows(mixed,async function(u){if(!/datacatalog/.test(u))throw Error('HTTP 500');if(/3723-97qp/.test(u))return [{pin:'P1',year:'2026',prop_address_full:'1000 N MAIN ST',prop_address_city_name:'LOMBARD',prop_address_zipcode_1:'60148'}];return [{pin:'P1',lat:'41.8011',lon:'-88.0994'}];},{budgetMs:5000});
  assert.equal(m.parcel,1);assert.equal(mixed[0].geocode.county,'Cook County');
  /* The clock is the budget. */
  var t=0,many=[1,2,3,4,5,6].map(function(n){return listing(n+'00 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1]);});
  var limits=[],b=await P.locateRows(many,async function(u,ms){limits.push(ms);t+=600;return /datacatalog/.test(u)?[]:{features:[]};},{budgetMs:6000,concurrency:1,now:function(){return t;}});
  assert.equal(b.attempted,1,'one row of six requests fits; the second is cut short');assert.equal(b.remaining,5,'and waits for the next pass');assert.equal(b.errors,0,'running out of time is not the county failing');
  assert.equal(many[2].geocode.parcelTried,undefined);assert.equal(many[2].geocode.parcelErrors,undefined);
  assert.ok(limits.every(function(ms){return ms>0&&ms<=6000;})&&limits[limits.length-1]<=1200,'no request is given longer than the pass has left: '+limits.join());
  /* DuPage is down; Cook, whose box holds all of DuPage, says it has no such address. That is not a miss. */
  var dp=[listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1])];
  var half=await P.locateRows(dp,async function(u){if(/datacatalog/.test(u))return [];throw Error('HTTP 502 from gis.dupageco.org');},{budgetMs:5000});
  assert.equal(half.errors,1);assert.equal(half.none,0);assert.equal(half.remaining,1);assert.equal(dp[0].geocode.parcelTried,undefined);
});

/* A DuPage address point: { attributes, geometry:{x,y} }. */
function dpPoint(lat,lon,unit,line){return {attributes:{PROPADDRL1:line||'1125 S MAIN ST ',MUNICIPALITY:'LOMBARD',ZIPCODE:'60148',APARTMENT_NUM:unit},geometry:{x:lon,y:lat}};}
test('a unit in a shopping centre: no lot carries the number, the county address register does, and the unit has its own point',async function(){
  /* 1125 S Main Street H, Lombard (2026-12-09): the Census point was on the road; DuPage's register holds units C to K and the building. */
  var points=[dpPoint(41.86328,-88.01528,'C'),dpPoint(41.86303,-88.01516,'H'),dpPoint(41.86299,-88.01527,'J'),dpPoint(41.86314,-88.01523,null),dpPoint(41.78892,-88.14875,'','1125 N MAIN ST ')];
  var asked=[];
  async function fetchJson(u){asked.push(u);var q=decodeURIComponent(u);if(/datacatalog/.test(u))return [];
    if(/AddressPointsUnderDevelopment/.test(u))return {features:/LIKE '1125 %MAIN%'/.test(q)?points:[]};
    return {features:[]};}
  var row=listing('1125 S Main Street H','Lombard','60148',41.863098,-88.017454);
  assert.equal(await P.locate(row,fetchJson),'parcel');
  assert.equal(row.lat,41.86303);assert.equal(row.lon,-88.01516,'unit H, not the first point or the building');
  assert.equal(row.geocode.precision,'address');assert.equal(row.geocode.county,'DuPage County');assert.match(row.geocode.accuracy,/at the address point of the DuPage County address register: 1125 S MAIN ST, unit H$/);
  assert.equal(row.geocode.parcelPass,P.PASS);assert.ok(row.geocode.movedMetres>150,'off the road, onto the building: '+row.geocode.movedMetres+' m');
  assert.equal(row.circuit,undefined,'the circuit read on the road is not this site\'s');
  assert.ok(/ParcelsWithRealEstateCC/.test(asked[0])&&asked.some(function(u){return /APARTMENT_NUM/.test(decodeURIComponent(u));}),'the parcel layer first, then the register with its unit column');
  /* No unit on the listing, or a unit the register does not have: the building's own point. */
  var whole=listing('1125 S Main St','Lombard','60148',41.863098,-88.017454);await P.locate(whole,fetchJson);
  assert.equal(whole.lat,41.86314);assert.doesNotMatch(whole.geocode.accuracy,/unit/);
  var other=listing('1125 S Main Street Z','Lombard','60148',41.863098,-88.017454);await P.locate(other,fetchJson);
  assert.equal(other.lat,41.86314,'a unit the county does not record is not guessed at');
});
test('between two lots is kept in hand while a later register is asked for the address itself',async function(){
  var near=[lot(41.8630,-88.0150,{PROPADDRL1:'1123 S MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'A'}),lot(41.8634,-88.0150,{PROPADDRL1:'1127 S MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'B'})];
  function county(exact){return async function(u){var q=decodeURIComponent(u);if(/datacatalog/.test(u))return [];
    if(/AddressPointsUnderDevelopment/.test(u))return {features:exact&&/LIKE '1125 %MAIN%'/.test(q)?[dpPoint(41.86314,-88.01523,null)]:[]};
    return {features:/112_/.test(q)?near:[]};};}
  var a=listing('1125 S Main St','Lombard','60148',41.8631,-88.0174);await P.locate(a,county(true));
  assert.equal(a.geocode.precision,'address','the register holds the address: that is the pin, not the guess between 1123 and 1127');assert.equal(a.lat,41.86314);
  var b=listing('1125 S Main St','Lombard','60148',41.8631,-88.0174);await P.locate(b,county(false));
  assert.equal(b.geocode.precision,'between','no register has it: between its neighbours\' lots, said as that');assert.match(b.geocode.accuracy,/between the lots the DuPage County record holds at 1123 and 1127 S MAIN ST/);
});
test('a later pass asks again only the rows it can do better for, once',async function(){
  function was(row,precision,pass){row.geocode.parcelTried=true;row.geocode.precision=precision;if(pass)row.geocode.parcelPass=pass;return row;}
  var street=was(listing('1125 S Main Street H','Lombard','60148',41.863098,-88.017454),'street');          /* DuPage: a register added since */
  var cook=was(listing('10 W Lake St','Chicago','60601',41.8857,-87.6280),'street');                          /* left on the street by pass 1: asked once more */
  var nowhere=was(listing('9 Far St','Nowhere','',36,-80),'street');                                           /* no county publishes its address: nothing to ask */
  var onLot=was(listing('7 Oak St','Lombard','60148',DUPAGE[0],DUPAGE[1]),'parcel');                           /* on its lot: never asked again */
  var guess=was(listing('505 Elm St','Sycamore','60178',41.93,-88.75),'between');                              /* DeKalb has an address register */
  var done=was(listing('9 Elm St','Lombard','60148',DUPAGE[0],DUPAGE[1]),'street',P.PASS);                     /* already asked by this pass */
  assert.deepEqual(P.candidates([street,cook,onLot,guess,done,nowhere]).map(function(r){return r.addr;}),['1125 S Main Street H','10 W Lake St','505 Elm St']);
  var urls=[];
  var r=await P.locateRows([street,cook,onLot,guess,done],async function(u){urls.push(decodeURIComponent(u));if(/datacatalog/.test(u))return [];
    if(/AddressPointsUnderDevelopment/.test(u)&&/1125 %MAIN%/.test(decodeURIComponent(u)))return {features:[dpPoint(41.86303,-88.01516,'H')]};return {features:[]};},{budgetMs:5000,concurrency:1});
  assert.equal(r.parcel,1);assert.equal(r.none,2);assert.equal(r.remaining,0,'asked once: nothing is left for this pass');
  assert.equal(cook.geocode.parcelPass,P.PASS);assert.equal(cook.geocode.precision,'street');
  assert.equal(street.geocode.precision,'address');
  assert.equal(guess.geocode.precision,'between','a guess nothing improves on stays as it was');assert.equal(guess.geocode.parcelPass,P.PASS);assert.equal(guess.lat,41.93);
  assert.ok(!urls.some(function(u){return /Sycamore|DeKalb/i.test(u)&&/50_/.test(u);}),'a row already between its neighbours is asked for the address itself, never for the neighbours again');
});
test('the street as the Census reads it: asked again in that wording when the listing\'s own finds no record, and said so',async function(){
  function census(row,matched){row.geocode.matchedAddress=matched;return row;}
  var a=census(listing('1808 W Armitage Street','Chicago','60647',41.9177,-87.6727),'1808 W ARMITAGE AVE, CHICAGO, IL, 60622');
  assert.equal(P.censusForm(a,P.parse(a.addr)).type,'AVE');
  assert.equal(P.censusForm(census(listing('9753 W Irving Park Rd','Schiller Park','60176',41.95,-87.86),'9753 IRVING PARK RD, SCHILLER PARK, IL, 60176'),P.parse('9753 W Irving Park Rd')),null,'the same street: nothing new to ask');
  assert.equal(P.censusForm(census(listing('10 W Lake St','Chicago','60601',41.88,-87.62),'12 W LAKE ST, CHICAGO, IL, 60601'),P.parse('10 W Lake St')),null,'another house number is another address');
  /* Another wording of the same street, never another street (the Census put Illinois Route 157 on Illinois Ave). */
  assert.equal(P.censusForm(census(listing('705 Illinois Route 157','Collinsville','62234',38.67,-89.98),'705 ILLINOIS AVE, COLLINSVILLE, IL, 62234'),P.parse('705 Illinois Route 157')),null);
  assert.equal(P.censusForm(census(listing('10 Oak St','Lombard','60148',41.8,-88.1),'10 ELM AVE, LOMBARD, IL, 60148'),P.parse('10 Oak St')),null,'no word in common');
  assert.ok(P.censusForm(census(listing('4636 S Martin Luther King Dr','Chicago','60653',41.81,-87.61),'4636 S DR MARTIN LUTHER KING JR DR, CHICAGO, IL, 60653'),P.parse('4636 S Martin Luther King Dr')));
  var asked=[];
  async function cook(u){var q=decodeURIComponent(u);asked.push(q);
    if(/3723-97qp/.test(u))return /ARMITAGE/.test(q)?[{pin:'P9',year:'2026',prop_address_full:'1808 W ARMITAGE AVE',prop_address_city_name:'CHICAGO',prop_address_zipcode_1:'60622'}]:[];
    return [{pin:'P9',lat:'41.91775',lon:'-87.67305'}];}
  assert.equal(await P.locate(a,cook),'parcel');
  assert.equal(a.geocode.precision,'parcel');assert.equal(a.geocode.askedAs,'1808 W ARMITAGE AVE');
  assert.match(a.geocode.accuracy,/site address 1808 W ARMITAGE AVE; the listing words the street differently, matched as the US Census reads it \(1808 W ARMITAGE AVE\)$/);
  /* The listing's own wording is asked first, and a record under it is the answer. */
  var b=census(listing('1808 W Armitage Avenue','Chicago','60622',41.9177,-87.6727),'1808 W ARMITAGE AVE, CHICAGO, IL, 60622');
  await P.locate(b,cook);assert.equal(b.geocode.askedAs,undefined);assert.equal(b.geocode.precision,'parcel');
});
test('Cook County: an address the Assessor files under another number is at the county\'s address point, asked after the Assessor',async function(){
  var asked=[];
  function county(points){return async function(u){var q=decodeURIComponent(u);asked.push(q);
    if(/3723-97qp/.test(u))return [];                                   /* the Assessor has no such site address, and no neighbours */
    if(/78yw-iddh/.test(u))return points;
    return [];};}
  var a=listing('2989 North Milwaukee Avenue','Chicago','60618',41.9356,-87.7186);
  assert.equal(await P.locate(a,county([{cmpaddabrv:'2989 N MILWAUKEE AVE',post_comm:'CHICAGO',post_code:'60618',pin:'13261120580000',lat:'41.93577686',long:'-87.71803778'},
    {cmpaddabrv:'2989 S MILWAUKEE AVE',post_comm:'CHICAGO',post_code:'60618',pin:'X',lat:'41.9',long:'-87.7'}])),'parcel');
  assert.equal(a.geocode.precision,'address');assert.equal(a.geocode.source,'Cook County address point');assert.equal(a.lat,41.9357769);assert.equal(a.lon,-87.7180378);
  assert.match(a.geocode.accuracy,/^at the address point of the Cook County address register, parcel 13261120580000: 2989 N MILWAUKEE AVE$/);
  assert.ok(/3723-97qp/.test(asked[0])&&/78yw-iddh/.test(asked[asked.length-1]),'the Assessor first');
  /* Not in the register either: the row stays where it was, and nothing is asked about its neighbours there. */
  asked=[];var b=listing('525 S Wells St','Chicago','60607',41.8752,-87.6338);
  assert.equal(await P.locate(b,county([])),'none');assert.equal(b.lat,41.8752);assert.equal(asked.filter(function(u){return /78yw-iddh/.test(u);}).length,1);
  /* A DuPage grid number is not a Cook number: the register is not asked. */
  assert.equal(P.sodaUrl('cook-points',P.parse('100 W Lake St')).indexOf('https://datacatalog.cookcountyil.gov/resource/78yw-iddh.json?$select='),0);
});
