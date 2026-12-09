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
  assert.deepEqual(P.parse('1234-1240 W. Madison Street, Ste 200'),{num:'1234',dir:'W',name:'MADISON',type:'ST',sdir:'',key:'MADISON'});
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
  assert.deepEqual(P.sourcesAt(DUPAGE[0],DUPAGE[1]),['dupage','cook']);
  assert.deepEqual(P.sourcesAt(41.93,-88.75),['dekalb','dekalb-points']);
  assert.deepEqual(P.sourcesAt(41.52,-88.08),['will','cook']);
  assert.deepEqual(P.sourcesAt(36.0,-80.0),[]);
  /* Every county in ADDRESS is one the ONE list of parcel services carries with a lookup layer. */
  Object.keys(P.ADDRESS).forEach(function(id){var s=PS.byId(id);assert.ok(s&&s.lookup&&s.bbox,id+' is on omega-parcel-sources.js with a lookup layer');});
  var ids={};P.REGISTERS.forEach(function(r){assert.ok(!ids[r.id]&&!P.ADDRESS[r.id],r.id+' is listed once');ids[r.id]=1;assert.match(r.url,/^https:\/\/.+\/(MapServer|FeatureServer)\/\d+$/);assert.equal(r.bbox.length,4);assert.ok(r.full||r.parts);});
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
  assert.equal(cu.length,3);assert.match(cu[2],/pin in \('P13','P17'\)/);assert.equal(c.geocode.precision,'between');assert.equal(c.geocode.source,'Cook County Assessor parcel records');assert.equal(c.lon,-87.6717);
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
  assert.equal(b.attempted,2,'two rows of four requests fit; the third is cut short');assert.equal(b.remaining,4,'and waits for the next pass');assert.equal(b.errors,0,'running out of time is not the county failing');
  assert.equal(many[2].geocode.parcelTried,undefined);assert.equal(many[2].geocode.parcelErrors,undefined);
  assert.ok(limits.every(function(ms){return ms>0&&ms<=6000;})&&limits[limits.length-1]<=1200,'no request is given longer than the pass has left: '+limits.join());
  /* DuPage is down; Cook, whose box holds all of DuPage, says it has no such address. That is not a miss. */
  var dp=[listing('1000 N Main St','Lombard','60148',DUPAGE[0],DUPAGE[1])];
  var half=await P.locateRows(dp,async function(u){if(/datacatalog/.test(u))return [];throw Error('HTTP 502 from gis.dupageco.org');},{budgetMs:5000});
  assert.equal(half.errors,1);assert.equal(half.none,0);assert.equal(half.remaining,1);assert.equal(dp[0].geocode.parcelTried,undefined);
});
