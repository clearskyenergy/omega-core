/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var test=require('node:test'),assert=require('node:assert/strict'),vm=require('vm'),fs=require('fs');
var C=require('../api/_lib/site-catalog');
/* The parcel pass, with the counties' services replaced: no county holds these test addresses. */
var PARCELS=Object.assign({},require('../api/_lib/parcel-locate'),{fetchJson:async function(u){return /datacatalog/.test(u)?[]:{features:[]};}});
function sample(){return {manifest:{orgId:'example.com'},rows:[{id:'crexi:123',addr:'1 Test St',city:'Chicago',fullAddress:'1 Test St, Chicago, IL 60601',lat:null,lon:null,listed:{url:'https://www.crexi.com/properties/123/test',askPrice:100},feederId:'forged',owner:{name:'forged'},photos:['javascript:bad']}]};}
test('catalog validation pins destination and identity; never imports holds, owners, scores or guessed capacity',function(){var v=C.validate(sample(),'example.com');assert.equal(v.rows[0].feederId,'');assert.deepEqual(v.rows[0].owner,{name:''});assert.deepEqual(v.rows[0].photos,[]);assert.equal(v.manifest.located,0);assert.throws(()=>C.validate(sample(),'other.com'));var d=sample();d.rows.push(d.rows[0]);assert.throws(()=>C.validate(d,'example.com'));d=sample();d.rows[0].listed.url='https://www.crexi.com/properties/456/test';assert.throws(()=>C.validate(d,'example.com'));});
test('invalid or unproven coordinates are rejected',function(){var d=sample();d.rows[0].lat=41;d.rows[0].lon=-87;assert.throws(()=>C.validate(d,'example.com'));d.rows[0].geocode={status:'matched'};assert.equal(C.validate(d,'example.com').manifest.located,1);d.rows[0].lat=Infinity;assert.throws(()=>C.validate(d,'example.com'));});
function fakeDB(){var docs=new Map(),writes=[];function ref(p){return {path:p,id:p.split('/').pop(),collection:k=>ref(p+'/'+k),doc:k=>ref(p+'/'+k),get:async()=>({exists:docs.has(p),data:()=>docs.get(p),updateTime:{toMillis:()=>1}}),set:async(d,o)=>{docs.set(p,o&&o.merge?Object.assign({},docs.get(p)||{},d):d);writes.push(p);}};}return {docs,writes,collection:ref,batch:()=>{var ops=[];return {create:(r,d)=>ops.push([r.path,d]),commit:async()=>ops.forEach(([p,d])=>{assert(!docs.has(p));docs.set(p,d);writes.push(p);})};},runTransaction:async f=>f({get:r=>r.get(),set:(r,d)=>{docs.set(r.path,d);writes.push(r.path);}})};}
test('publish is retryable, read-back verified and writes only existing tenant toolData; stars untouched',async function(){var db=fakeDB();db.docs.set('sites/star',{saved:true,notes:'preserve'});var a=await C.publish(db,'example.com',sample());assert.equal(a.imported,1);await C.publish(db,'example.com',sample());assert.deepEqual(db.docs.get('sites/star'),{saved:true,notes:'preserve'});assert(db.writes.every(p=>p.startsWith('toolData/example.com/tools/sitefinderCatalog')));});
function endpoint(){
  var caller={orgId:'example.com',staff:false},allowed=true,reads=0,admin=false;
  var A={httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f,safeOrg:s=>/^[a-z.]+$/.test(s)?s:'',clientAdmin:async()=>admin,
    authenticate:async req=>{if(!req.token)throw Object.assign(Error('auth'),{status:401});return caller;},
    canActInOrg:async(c,o)=>c.orgId===o,db:()=>{reads++;return fakeDB();}};
  var box={module:{exports:{}},require:function(n){if(n==='./_lib/listing-circuit')return require('../api/_lib/listing-circuit');if(n==='../omega-iso-market.js')return require('../omega-iso-market.js');
    if(n==='./_lib/parcel-locate')return PARCELS;
    if(n==='./_lib/admin')return A;
    if(n==='./site-score')return {_helpers:{entitle:async()=>{if(!allowed)throw Object.assign(Error('denied'),{status:403});}}};
    if(n==='./_lib/circuit-attribution')return require('../api/_lib/circuit-attribution');if(n==='./_lib/utility-attribution')return require('../api/_lib/utility-attribution');if(n==='./_lib/comed-service')return require('../api/_lib/comed-service');
    return C;
  },Date,Number,Object,Array};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);
  return {api:box.module.exports,setAllowed:v=>allowed=v,setAdmin:v=>admin=v,caller:caller,reads:()=>reads};
}
test('API denies signed-out, foreign tenant, disabled entitlement and nonstaff imports before data reads',async function(){var h=endpoint(),res={setHeader:()=>{}};await assert.rejects(h.api({method:'POST',body:{}},res),{status:401});await assert.rejects(h.api({method:'POST',token:true,body:{orgId:'other.com'}},res),{status:403});await assert.rejects(h.api({method:'POST',token:true,body:{action:'import',catalog:sample()}},res),{status:403});h.setAllowed(false);await assert.rejects(h.api({method:'POST',token:true,body:{}},res),{status:403});assert.equal(h.reads(),0);});
test('search and bounds retain unlocated records only in text search, with explicit pagination',function(){var h=endpoint(),rows=[];for(var i=0;i<101;i++)rows.push({fullAddress:'Chicago '+i,lat:i?41:null,lon:i?-87:null});var a=h.api._helpers.select({manifest:null,rows},{q:'Chicago'});assert.equal(a.total,101);assert.equal(a.rows.length,100);assert.equal(a.hasMore,true);assert.equal(h.api._helpers.select({rows},{bbox:{n:42,s:40,e:-86,w:-88}}).total,100);});
test('an approximate area location is accepted only with its accuracy note, and is counted apart from matches',function(){var d=sample();d.rows[0].lat=41.9;d.rows[0].lon=-87.6;d.rows[0].geocode={status:'approximate'};assert.throws(()=>C.validate(d,'example.com'));d.rows[0].geocode={status:'approximate',source:'derived',accuracy:'area centre of 3 matched listings in ZIP 60601; not the parcel',area:'ZIP 60601'};var v=C.validate(d,'example.com');assert.equal(v.manifest.located,1);assert.equal(v.manifest.approximate,1);assert.equal(v.manifest.unmatched,0);assert.equal(v.rows[0].geocode.area,'ZIP 60601');});
test('finish matching: geocodes untried rows within the budget, then derives area centres, publishes and reports progress',async function(){
  var G=require('../api/_lib/geocode-listings'),db=fakeDB();
  function row(n,addr,city,zip,lat,lon){return {id:'crexi:'+n,addr:addr,city:city,state:'IL',zip:zip,fullAddress:addr+', '+city+', IL '+zip,lat:lat,lon:lon,listed:{url:'https://www.crexi.com/properties/'+n+'/x',askPrice:null},geocode:lat==null?{status:'unmatched',source:'US Census',accuracy:'unknown'}:{status:'matched',source:'US Census',accuracy:'street-interpolated, not rooftop'}};}
  var rows=[row(1,'1 A St','Chicago','60601',41.88,-87.63),row(2,'2 A St','Chicago','60601',41.89,-87.64),row(3,'100-120 B St, Ste 4','Chicago','60601',null,null),row(4,'Lot 9 Nowhere','Chicago','60601',null,null),row(5,'Lot 9 Elsewhere','Nocity','',null,null)];
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'test'},rows:rows});
  var urls=[];
  async function fetchJson(u){u=decodeURIComponent(u);urls.push(u);if(/100 B St/.test(u))return {result:{addressMatches:[{coordinates:{x:-87.62,y:41.87},matchedAddress:'100 B ST'}]}};if(/999 Far/.test(u))return {result:{addressMatches:[{coordinates:{x:-118,y:34},matchedAddress:'LA'}]}};return {result:{addressMatches:[]}};}
  var box={module:{exports:{}},require:function(n){if(n==='./_lib/listing-circuit')return require('../api/_lib/listing-circuit');if(n==='../omega-iso-market.js')return require('../omega-iso-market.js');if(n==='./_lib/parcel-locate')return PARCELS;if(n==='./_lib/admin')return {httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f};if(n==='./site-score')return {_helpers:{entitle:async()=>{}}};if(n==='./_lib/geocode-listings')return G;if(n==='./_lib/circuit-attribution')return require('../api/_lib/circuit-attribution');if(n==='./_lib/utility-attribution')return require('../api/_lib/utility-attribution');if(n==='./_lib/comed-service')return require('../api/_lib/comed-service');return C;},Date,Number,Object,Array,JSON,Math,Promise,console,setTimeout};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);
  var r=await box.module.exports._helpers.finishMatching(db,'example.com',{_fetchJson:fetchJson});
  assert.equal(r.attempted,3);assert.equal(r.matched,1);assert.equal(r.approximate,1);assert.equal(r.done,true);assert.equal(r.located,4);assert.equal(r.unmatched,1);
  assert(urls.some(u=>/^100 B St, Ste 4, Chicago, IL 60601/.test(u.split('address=')[1])),'the range variant was tried');
  var m=db.docs.get('toolData/example.com/tools/sitefinderCatalog');assert.equal(m.located,4);assert.equal(m.approximate,1);
  var page=db.docs.get('toolData/example.com/tools/sitefinderCatalog_'+m.version+'_0').rows;
  assert.equal(page[2].geocode.status,'matched');assert.equal(page[3].geocode.status,'approximate');assert.equal(page[3].lat,41.88,'the area centre includes the row matched in this pass');assert.equal(page[4].lat,null);assert.equal(page[4].geocode.attempted,true);
  var again=await box.module.exports._helpers.finishMatching(db,'example.com',{_fetchJson:fetchJson});assert.equal(again.attempted,0);assert.equal(again.done,true);
});
test('finish matching then moves each street match onto its own lot by the county record; the catalogue, the pins and the export say which are on the lot',async function(){
  var G=require('../api/_lib/geocode-listings'),CA=require('../api/_lib/circuit-attribution'),db=fakeDB();
  function row(n,addr,lat,lon,extra){return Object.assign({id:'crexi:'+n,addr:addr,city:'Lombard',state:'IL',zip:'60148',fullAddress:addr+', Lombard, IL 60148',lat:lat,lon:lon,listed:{url:'https://www.crexi.com/properties/'+n+'/x',askPrice:null},geocode:{status:'matched',source:'US Census',accuracy:'street-interpolated, not rooftop',attempted:true}},extra||{});}
  var rows=[row(1,'1000 N Main St',41.80,-88.10,{feederId:'OLD',nameplate:500,queue:0,sub:'S1',circuit:{attempted:true,status:'attributed',at:'T',source:'x',service:'y',ladder:CA.VERSION,layer:75,addressResolved:true,grain:'g'}}),
    row(2,'5 Elm St',41.80,-88.10),row(3,'Lot 3 Main St',41.80,-88.10)];
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'test'},rows:rows},{keepCircuits:true});
  db.collection=(function(orig){return function(k){var r=orig(k);if(k==='toolData')r.listDocuments=async()=>[orig('toolData/example.com')];return r;};})(db.collection);
  var asked=[];
  async function fetchParcel(u){u=decodeURIComponent(u);asked.push(u);if(/datacatalog/.test(u))return [];
    if(/MAIN/.test(u))return {features:[{attributes:{PROPADDRL1:'1000 N MAIN ST',PROPCITY:'LOMBARD',PROPZIP:'60148',PIN:'0606100001'},geometry:{rings:[[[-88.0998,41.8007],[-88.0990,41.8007],[-88.0990,41.8015],[-88.0998,41.8015],[-88.0998,41.8007]]]}}]};
    return {features:[]};}
  var box={module:{exports:{}},require:function(n){if(n==='./_lib/listing-circuit')return require('../api/_lib/listing-circuit');if(n==='../omega-iso-market.js')return require('../omega-iso-market.js');if(n==='./_lib/parcel-locate')return require('../api/_lib/parcel-locate');if(n==='./_lib/admin')return {httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f,db:()=>db};if(n==='./site-score')return {_helpers:{entitle:async()=>{}}};if(n==='./_lib/geocode-listings')return G;if(n==='./_lib/circuit-attribution')return CA;if(n==='./_lib/utility-attribution')return require('../api/_lib/utility-attribution');if(n==='./_lib/comed-service')return require('../api/_lib/comed-service');return C;},Date,Number,Object,Array,JSON,Math,Promise,console,setTimeout};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);var H=box.module.exports._helpers;
  assert.equal(await H.nextCatalogueToMatch(db),'example.com','a catalogue whose pins are all street matches still has the counties to ask');
  var r=await H.finishMatching(db,'example.com',{_fetchJson:async()=>({result:{addressMatches:[]}}),_fetchParcel:fetchParcel});
  assert.equal(r.attempted,0,'nothing was left for the Census');assert.equal(r.done,true);
  assert.equal(r.parcels.attempted,3);assert.equal(r.parcels.placed,1);assert.equal(r.parcels.none,1);assert.equal(r.parcels.skipped,1,'no house number: nothing to ask');assert.equal(r.parcels.remaining,0);assert.equal(r.parcels.onParcel,1);
  var m=db.docs.get('toolData/example.com/tools/sitefinderCatalog');
  assert.equal(m.parcel,1);assert.equal(m.addressPoint,0);assert.equal(m.parcelTried,3);assert.equal(m.matchingDone,true);assert.equal(m.parcelsDone,true);assert.ok(m.parcelsAt);
  var page=db.docs.get('toolData/example.com/tools/sitefinderCatalog_'+m.version+'_0').rows;
  assert.ok(Math.abs(page[0].lat-41.8011)<1e-6&&Math.abs(page[0].lon+88.0994)<1e-6,'the pin is inside the lot');
  assert.equal(page[0].geocode.precision,'parcel');assert.equal(page[0].geocode.pin,'0606100001');assert.equal(page[0].geocode.county,'DuPage County');
  assert.equal(page[0].circuit,undefined,'the circuit read at the street point is not carried to the lot');assert.equal(page[0].feederId,'');
  assert.equal(CA.candidates(page).map(x=>x.id).join(),'crexi:1,crexi:2,crexi:3','so the moved pin is read again, where it now is');
  assert.equal(page[1].lat,41.80);assert.equal(page[1].geocode.precision,'street');assert.equal(page[1].geocode.parcelTried,true);
  assert.equal(await H.nextCatalogueToMatch(db),null,'finished: the worker leaves it alone');
  assert.equal(m.parcelsPass,PARCELS.PASS,'and says which pass finished it');
  /* A catalogue finished by an earlier pass is opened again, and the page is told a pass is owed. */
  var doc=db.docs.get('toolData/example.com/tools/sitefinderCatalog'),pass=doc.parcelsPass;
  doc.parcelsPass=pass-1;assert.equal(await H.nextCatalogueToMatch(db),'example.com','an earlier pass finished it: the newer one has rows to ask again');
  assert.equal(H.select({manifest:doc,rows:[]},{}).locationsOwed,true);
  delete doc.parcelsPass;assert.equal(await H.nextCatalogueToMatch(db),'example.com','finished before passes were numbered');
  doc.parcelsPass=pass;assert.equal(await H.nextCatalogueToMatch(db),null);assert.equal(H.select({manifest:doc,rows:[]},{}).locationsOwed,false);
  var before=asked.length,again=await H.finishMatching(db,'example.com',{_fetchJson:async()=>({result:{addressMatches:[]}}),_fetchParcel:fetchParcel});
  assert.equal(again.parcels.attempted,0);assert.equal(asked.length,before,'no county is asked twice about the same row');assert.equal(again.done,true);
  var pins=H.pinsOf(await H.catalog(db,'example.com'));
  assert.equal(pins.onParcel,1);assert.equal(pins.atAddressPoint,0);
  assert.equal(JSON.stringify(pins.pins[0]),JSON.stringify(['crexi:1',41.8011,-88.0994,0,null,0,0,1,1,0,0,0,null]),'[7] says the pin is on its lot; the circuit is not read yet');
  assert.equal(pins.pins[1][7],0);
  var out=H.exportRows(await H.catalog(db,'example.com'),{});
  var loc=out.columns?out.columns.indexOf('Location'):-1;
  if(loc>=0){assert.equal(out.rows[0][loc],'on the parcel (DuPage County record 0606100001)');assert.equal(out.rows[1][loc],'street match, not the parcel');}
  /* Staff ask the counties again (a county published a layer since). */
  var redo=await H.finishMatching(db,'example.com',{reset:'parcels',_fetchJson:async()=>({result:{addressMatches:[]}}),_fetchParcel:fetchParcel});
  assert.equal(redo.parcels.attempted,2,'the rows not on a lot are asked again; the one on its lot is not');
});
test('captured listing pages land on their rows as typed fields plus trimmed text; strays are reported, not added',async function(){
  var db=fakeDB(),rows=[];
  for(var i=1;i<=3;i++)rows.push({id:'crexi:'+i,addr:i+' A St',city:'Chicago',state:'IL',zip:'60601',fullAddress:i+' A St, Chicago, IL 60601',lat:41.8,lon:-87.6,geocode:{status:'matched',accuracy:'street-interpolated'},listed:{url:'https://www.crexi.com/properties/'+i+'/x',askPrice:null}});
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'test'},rows:rows});
  var box={module:{exports:{}},require:function(n){if(n==='./_lib/listing-circuit')return require('../api/_lib/listing-circuit');if(n==='../omega-iso-market.js')return require('../omega-iso-market.js');if(n==='./_lib/parcel-locate')return PARCELS;if(n==='./_lib/admin')return {httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f};if(n==='./site-score')return {_helpers:{entitle:async()=>{}}};if(n==='./_lib/geocode-listings')return require('../api/_lib/geocode-listings');if(n==='./_lib/circuit-attribution')return require('../api/_lib/circuit-attribution');if(n==='./_lib/utility-attribution')return require('../api/_lib/utility-attribution');if(n==='./_lib/comed-service')return require('../api/_lib/comed-service');return C;},Date,Number,Object,Array,JSON,Math,Promise,console,setTimeout,String};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);
  var page='1 A St, Chicago, IL 60601 For Sale\n$2,450,000 | 12 days on market\nWarehouse\nDetails\nSquare Footage\t52,000\tYear Built\t1978\nNOI\t$100,000\nJane Broker PRO\nIL IL: #475.1\nView phone number\nAcme Realty\nListed by Acme Realty - Chicago.';
  var captures=[{listingId:'1',url:'https://www.crexi.com/properties/1/x',text:page,capturedAt:'2026-09-22T10:00:00Z'},{listingId:'999',text:'Unpriced | 1 day on market'}];
  /* the endpoint refuses before touching the catalogue */
  var A2=box.require('./_lib/admin');
  assert.throws(()=>C.applyCaptures(rows,[{listingId:'1',url:'https://www.crexi.com/properties/2/x',text:'x'}]),/identity/);
  assert.throws(()=>C.applyCaptures(rows,[{listingId:'1',url:'https://evil.example/properties/1/x',text:'x'}]),/not a Crexi/);
  assert.throws(()=>C.applyCaptures(rows,[]),/Between/);
  var t=C.applyCaptures(rows.map(r=>JSON.parse(JSON.stringify(r))),captures);
  assert.equal(t.applied,1);assert.deepEqual(t.unknown,['999']);assert.equal(t.fields.noi,1);
  var r1=t.rows[0];assert.equal(r1.detail.askPrice,2450000);assert.equal(r1.listed.askPrice,2450000,'a price read off the page updates the listing');assert.equal(r1.sqft,52000);
  assert.equal(r1.detail.brokers[0].name,'Jane Broker');assert.equal(r1.detail.brokers[0].firm,'Acme Realty');assert.equal(r1.detail.daysOnMarket,12);
  assert.ok(r1.detailText.length<=3000);
  var v=C.validate({manifest:{orgId:'example.com'},rows:t.rows},'example.com');
  assert.equal(v.rows[0].detail.noi,100000);assert.equal(v.rows[0].detail.bogus,undefined);assert.equal(v.rows[1].detail,undefined);
  var pub=await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'test'},rows:t.rows});
  assert.equal(pub.manifest.detailed,1);
  assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalog_'+pub.manifest.version+'_0').rows.length,3);
});
test('the scheduled worker finishes the map on its own: one pass per tick, marks the manifest done, then leaves it alone',async function(){
  var db=fakeDB(),G=require('../api/_lib/geocode-listings');
  db.collection=(function(orig){return function(k){var r=orig(k);if(k==='toolData')r.listDocuments=async()=>[orig('toolData/other.com'),orig('toolData/example.com')];return r;};})(db.collection);
  function row(n,addr,lat,lon){return {id:'crexi:'+n,addr:addr,city:'Chicago',state:'IL',zip:'60601',fullAddress:addr+', Chicago, IL 60601',lat:lat,lon:lon,listed:{url:'https://www.crexi.com/properties/'+n+'/x',askPrice:null},geocode:lat==null?{status:'unmatched',source:'US Census',accuracy:'unknown'}:{status:'matched',source:'US Census',accuracy:'street-interpolated, not rooftop'}};}
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'t'},rows:[row(1,'1 A St',41.88,-87.63),row(2,'2 A St',41.89,-87.64),row(3,'Lot 9 Nowhere',null,null)]});
  var ticks=0,box={module:{exports:{}},require:function(n){if(n==='./_lib/listing-circuit')return require('../api/_lib/listing-circuit');if(n==='../omega-iso-market.js')return require('../omega-iso-market.js');if(n==='./_lib/parcel-locate')return PARCELS;if(n==='./_lib/admin')return {httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f};if(n==='./site-score')return {_helpers:{entitle:async()=>{}}};if(n==='./_lib/geocode-listings')return Object.assign({},G,{fetchJson:async()=>{ticks++;return {result:{addressMatches:[]}};}});return C;},Date,Number,Object,Array,JSON,Math,Promise,console,setTimeout,String};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);
  var H=box.module.exports._helpers;
  assert.equal(await H.nextCatalogueToMatch(db),'example.com');
  var r=await H.matchNextCatalogue(db,5000);
  assert.equal(r.orgId,'example.com');assert.equal(r.done,true);assert.equal(r.approximate,1,'the leftover row took the area centre');assert.ok(ticks>0,'the geocoder was tried first');
  var m=db.docs.get('toolData/example.com/tools/sitefinderCatalog');assert.equal(m.matchingDone,true);assert.equal(m.located,3);
  assert.equal(await H.nextCatalogueToMatch(db),null,'a finished catalogue is left alone');
  assert.equal(await H.matchNextCatalogue(db),null);
});
test('a circuit survives a server re-publish and never a staff import; the list sorts and filters by what is left on it',function(){
  var d=sample();d.rows[0].lat=41.9;d.rows[0].lon=-87.6;d.rows[0].geocode={status:'matched'};
  d.rows[0].feederId='C785';d.rows[0].sub='S0741';d.rows[0].nameplate=1500;d.rows[0].queue=100;d.rows[0].circuit={attempted:true,status:'attributed',at:'2026-09-22T00:00:00Z',source:'ComEd',service:'ComEd_BESS_Hosting_Capacity_SEP2026'};
  var imported=C.validate(d,'example.com');assert.equal(imported.rows[0].feederId,'');assert.equal(imported.rows[0].nameplate,undefined);assert.equal(imported.rows[0].circuit,undefined);assert.equal(imported.manifest.circuits,0);
  var kept=C.validate(d,'example.com',{keepCircuits:true});assert.equal(kept.rows[0].feederId,'C785');assert.equal(kept.rows[0].nameplate,1500);assert.equal(kept.rows[0].queue,100);assert.equal(kept.rows[0].sub,'S0741');assert.equal(kept.rows[0].circuit.status,'attributed');
  assert.equal(kept.manifest.circuits,1);assert.equal(kept.manifest.circuitsTried,1);
  d.rows[0].nameplate='1500';assert.throws(()=>C.validate(d,'example.com',{keepCircuits:true}),/circuit/);
  d.rows[0].circuit={attempted:true,status:'none'};d.rows[0].nameplate=1500;var none=C.validate(d,'example.com',{keepCircuits:true});assert.equal(none.rows[0].feederId,'','a miss carries no circuit whatever the row says');assert.equal(none.manifest.circuits,0);assert.equal(none.manifest.circuitsTried,1);
  var h=endpoint(),rows=[{id:'a',fullAddress:'x',lat:41,lon:-87,nameplate:1500,queue:100},{id:'b',fullAddress:'x',lat:41,lon:-87},{id:'c',fullAddress:'x',lat:41,lon:-87,nameplate:2000,queue:0},{id:'d',fullAddress:'x',lat:41,lon:-87,nameplate:0,queue:0}];
  assert.deepEqual(h.api._helpers.select({rows},{sort:'capacity'}).rows.map(r=>r.id),['c','a','d','b'],'most available first, unknown last');
  assert.deepEqual(h.api._helpers.select({rows},{sort:'capacity',minKw:1000}).rows.map(r=>r.id),['c','a']);
  assert.deepEqual(h.api._helpers.select({rows},{minKw:0}).rows.map(r=>r.id),['a','b','c','d'],'no minimum keeps the catalogue order');
  assert.throws(()=>h.api._helpers.select({rows},{sort:'price'}),{status:400});assert.throws(()=>h.api._helpers.select({rows},{minKw:-1}),{status:400});
});
test('circuit attribution: reads matched rows once, publishes with the circuits kept, marks the manifest, and the worker picks the next catalogue',async function(){
  var db=fakeDB();
  function row(n,lat,lon,status){return {id:'crexi:'+n,addr:n+' A St',city:'Chicago',state:'IL',zip:'60601',fullAddress:n+' A St, Chicago, IL 60601',lat:lat,lon:lon,listed:{url:'https://www.crexi.com/properties/'+n+'/x',askPrice:null},geocode:lat==null?{status:'unmatched',attempted:true}:{status:status||'matched',source:'US Census',accuracy:'street-interpolated'}};}
  var rows=[row(1,42.04,-87.78),row(2,42.05,-87.79),row(3,42.06,-87.80,'approximate'),row(4,null,null)];rows[2].geocode.accuracy='area centre';
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'test'},rows:rows});
  await db.collection('toolData').doc('example.com').collection('tools').doc('sitefinderCatalog').set({matchingDone:true,matchedAt:'M'},{merge:true});
  db.collection=(function(orig){return function(k){var r=orig(k);if(k==='toolData')r.listDocuments=async()=>[orig('toolData/example.com')];return r;};})(db.collection);
  /* the worker path reads through comed-service.fetchJson; here that is a service that refuses, never the network */
  var box={module:{exports:{}},require:function(n){if(n==='./_lib/listing-circuit')return require('../api/_lib/listing-circuit');if(n==='../omega-iso-market.js')return require('../omega-iso-market.js');if(n==='./_lib/parcel-locate')return PARCELS;if(n==='./_lib/admin')return {httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f};if(n==='./site-score')return {_helpers:{entitle:async()=>{}}};if(n==='./_lib/geocode-listings')return require('../api/_lib/geocode-listings');if(n==='./_lib/circuit-attribution')return require('../api/_lib/circuit-attribution');if(n==='./_lib/utility-attribution')return require('../api/_lib/utility-attribution');if(n==='./_lib/comed-service')return Object.assign({},require('../api/_lib/comed-service'),{fetchJson:async()=>({error:{code:403,message:'Access denied'}})});return C;},Date,Number,Object,Array,JSON,Math,Promise,console,setTimeout,String};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);
  var H=box.module.exports._helpers,asked=[];
  async function fetchJson(u){asked.push(u);if(/42\.04/.test(u))return {features:[{attributes:{Feeder:'C785',Feeder_N:'F4661',SS_N:'S0741',BESS_HC:1500,Feeder_Q:100}}]};return {features:[]};}
  assert.equal(await H.nextCatalogueToAttribute(db),'example.com');
  var r=await H.attributeCircuits(db,'example.com',{_fetchJson:fetchJson});
  assert.equal(r.attempted,2);assert.equal(r.attributed,1);assert.equal(r.none,1);assert.equal(r.done,true);assert.equal(r.circuits,1);assert.equal(r.circuitsTried,2);
  var m=db.docs.get('toolData/example.com/tools/sitefinderCatalog');assert.equal(m.circuits,1);assert.equal(m.circuitsDone,true);assert.equal(m.matchingDone,true,'the geocoding mark survives the re-publish');assert.equal(m.matchedAt,'M');
  var page=db.docs.get('toolData/example.com/tools/sitefinderCatalog_'+m.version+'_0').rows;
  assert.equal(page[0].feederId,'C785');assert.equal(page[0].nameplate,1500);assert.equal(page[0].queue,100);assert.equal(page[1].circuit.status,'none');assert.equal(page[2].circuit,undefined,'an area pin is not attributed');
  assert.equal(await H.nextCatalogueToAttribute(db),null,'a finished catalogue is not re-read');
  var again=await H.attributeCircuits(db,'example.com',{_fetchJson:fetchJson});assert.equal(again.attempted,0);assert.equal(asked.length,4,'the hit in one request; the miss at the address, in the finest block and in the township');
  var listed=H.select(await H.catalog(db,'example.com'),{sort:'capacity'});assert.equal(listed.rows[0].id,'crexi:1');assert.equal(listed.manifest.circuits,1);
  /* a rotated service: nothing is marked, and the worker will try again next tick */
  var db2=fakeDB();await C.publish(db2,'example.com',{manifest:{orgId:'example.com',source:'test'},rows:rows});
  var err=await H.attributeCircuits(db2,'example.com',{_fetchJson:async()=>({error:{code:403,message:'Access denied'}})});
  assert.equal(err.attempted,0);assert.equal(err.done,false);assert.match(err.transportError,/403/);assert.equal(db2.docs.get('toolData/example.com/tools/sitefinderCatalog').circuitsDone,undefined);
  db2.collection=(function(orig){return function(k){var r=orig(k);if(k==='toolData')r.listDocuments=async()=>[orig('toolData/example.com')];return r;};})(db2.collection);
  var tick=await H.attributeNextCatalogue(db2,5000);assert.equal(tick.orgId,'example.com','the worker keeps trying a catalogue the service refused');assert.equal(tick.attempted,0);assert.match(tick.transportError,/403/);
});

/* BOTH SIDES OF A COMED CIRCUIT RIDE ON THE ROW (2026-12-23, Tommy, of H321 in Albany: "we need to properly reflect the net
   load capcity for bess"). The pass kept ComEd's battery figure alone, so a listing on a circuit with no generation capacity
   and 2,810 kW of load capacity read "No capacity" and could not say which side was zero. */
test('circuit attribution keeps what ComEd publishes for the circuit; an upload cannot name it; a catalogue read before that is read again, over as many calls as it takes',async function(){
  function row(n,lat,extra){return Object.assign({id:'crexi:'+n,addr:n+' B St',city:'Albany',state:'IL',zip:'61230',fullAddress:n+' B St, Albany, IL 61230',lat:lat,lon:-90.2,listed:{url:'https://www.crexi.com/properties/'+n+'/x',askPrice:null},geocode:{status:'matched',source:'US Census',accuracy:'street-interpolated'}},extra||{});}
  var was={attempted:true,status:'attributed',at:'T0',source:'s',service:'v',ladder:3,layer:75,addressResolved:true,grain:'g'};
  /* what a publish keeps: figures only, the names from the row itself, and only on a row a server pass attributed */
  var kept=C.validate({manifest:{orgId:'example.com'},rows:[
    row(1,41.78,{circuit:was,feederId:'H321',sub:'S0662',nameplate:0,queue:34.18,published:{FEEDER:'forged',SS_N:'forged',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18,Queue_RD:'x',note:'<b>'}}),
    row(2,41.79,{circuit:was,feederId:'X2',nameplate:10,published:{PV_HC_kW:'10',EV_HC_kW:-5,BESS_HC:NaN}}),
    row(3,41.80,{circuit:{attempted:true,status:'none',ladder:3},published:{PV_HC_kW:1,EV_HC_kW:2,BESS_HC:1}})]},'example.com',{keepCircuits:true});
  assert.deepEqual(kept.rows[0].published,{PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18,FEEDER:'H321',SS_N:'S0662'});
  assert.equal(kept.rows[1].published,undefined,'nothing that is not a figure');assert.equal(kept.rows[2].published,undefined,'a row with no circuit carries none');
  assert.equal(kept.manifest.circuits,2);assert.equal(kept.manifest.circuitsDue,3,'every row an earlier ladder read is still to ask: H321 (its sides are kept, its figure is still the both-ways one), X2 and the miss');
  /* which published figure the nameplate is: the pass's own word, kept only as one of its two values and only on an attributed row */
  assert.equal(kept.rows[0].circuit.sized,undefined,'a row read before the rule says nothing');
  var word=C.validate({manifest:{orgId:'example.com'},rows:[
    row(1,41.78,{circuit:Object.assign({},was,{ladder:4,sized:'load'}),feederId:'H321',sub:'S0662',nameplate:2810,queue:0}),
    row(2,41.79,{circuit:Object.assign({},was,{ladder:4,sized:'storage'}),feederId:'X2',nameplate:10}),
    row(3,41.80,{circuit:Object.assign({},was,{ladder:4,sized:'<b>forged'}),feederId:'X3',nameplate:10}),
    row(4,41.81,{circuit:{attempted:true,status:'none',ladder:4,sized:'load'}})]},'example.com',{keepCircuits:true});
  assert.deepEqual(word.rows.map(function(r){return r.circuit.sized;}),['load','storage',undefined,undefined]);
  assert.equal(word.manifest.circuitsDue,0,'and rows this ladder read are not owed again');
  var upload=C.validate({manifest:{orgId:'example.com'},rows:[row(1,41.78,{circuit:was,feederId:'H321',nameplate:0,published:{PV_HC_kW:0,EV_HC_kW:9999,BESS_HC:0}})]},'example.com');
  assert.equal(upload.rows[0].published,undefined,'a staff import never names a circuit or its capacity');assert.equal(upload.rows[0].feederId,'');
  /* a catalogue ComEd's pass finished under the earlier ladder: three listings on circuits, none with its sides */
  var db=fakeDB(),rows=[row(1,41.78,{circuit:was,feederId:'H321',sub:'S0662',nameplate:0,queue:34.18}),row(2,41.79,{circuit:was,feederId:'C1',sub:'S1',nameplate:400,queue:0}),row(3,41.80,{circuit:was,feederId:'C2',sub:'S1',nameplate:900,queue:100})];
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'test'},rows:rows},{keepCircuits:true});
  var mref=db.collection('toolData').doc('example.com').collection('tools').doc('sitefinderCatalog');
  await mref.set({matchingDone:true,circuitsDone:true,circuitsLadder:3,utilitiesDone:true},{merge:true});
  db.collection=(function(orig){return function(k){var r=orig(k);if(k==='toolData')r.listDocuments=async()=>[orig('toolData/example.com')];return r;};})(db.collection);
  var box={module:{exports:{}},require:function(n){if(n==='./_lib/listing-circuit')return require('../api/_lib/listing-circuit');if(n==='../omega-iso-market.js')return require('../omega-iso-market.js');if(n==='./_lib/parcel-locate')return PARCELS;if(n==='./_lib/admin')return {httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f};if(n==='./site-score')return {_helpers:{entitle:async()=>{}}};if(n==='./_lib/geocode-listings')return require('../api/_lib/geocode-listings');if(n==='./_lib/circuit-attribution')return require('../api/_lib/circuit-attribution');if(n==='./_lib/utility-attribution')return require('../api/_lib/utility-attribution');if(n==='./_lib/comed-service')return Object.assign({},require('../api/_lib/comed-service'),{fetchJson:async()=>({error:{code:403,message:'Access denied'}})});return C;},Date,Number,Object,Array,JSON,Math,Promise,console,setTimeout,String};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);
  var H=box.module.exports._helpers,CA=require('../api/_lib/circuit-attribution'),n=0;
  assert.equal(await H.nextCatalogueToAttribute(db),'example.com','a catalogue finished under the earlier ladder is read again');
  var feats={'41.78':{FDR:'H321',FDR_N:'F3863',FDR_Q:34.18,SS:'TSS132',FDR_BP:'No',SS_N:'S0662',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0},'41.79':{FDR:'C1',SS_N:'S1',PV_HC_kW:400,EV_HC_kW:1200,BESS_HC:400,FDR_Q:0},'41.8':{FDR:'C2',SS_N:'S1',PV_HC_kW:2000,EV_HC_kW:900,BESS_HC:900,FDR_Q:100}};
  function answer(u){var k=Object.keys(feats).filter(function(x){return u.indexOf('%2C'+x+'&')>=0||u.indexOf(','+x+'&')>=0;})[0];return {features:k?[{attributes:JSON.parse(JSON.stringify(feats[k]))}]:[]};}
  /* the first call is cut short (ComEd stops answering after one listing): what it read is published, the rest is still owed */
  var first=await H.attributeCircuits(db,'example.com',{_fetchJson:async function(u){if(n++)throw Error('socket hang up');return answer(u);}});
  assert.equal(first.attempted,1);assert.equal(first.done,false);assert.equal(first.remainingToTry,2);
  var m1=db.docs.get('toolData/example.com/tools/sitefinderCatalog');
  assert.equal(m1.circuitsDone,undefined,'the fresh manifest is not marked done');assert.equal(m1.circuitsTried,3,'and every row still counts as tried');assert.equal(m1.circuitsDue,2);
  assert.equal(await H.nextCatalogueToAttribute(db),'example.com','so the rows still owed bring the worker back (it stopped here, and the utility pass waited on a mark that never came)');
  var second=await H.attributeCircuits(db,'example.com',{_fetchJson:async function(u){return answer(u);}});
  assert.equal(second.attempted,2);assert.equal(second.done,true);
  var m2=db.docs.get('toolData/example.com/tools/sitefinderCatalog'),page=db.docs.get('toolData/example.com/tools/sitefinderCatalog_'+m2.version+'_0').rows;
  assert.equal(m2.circuitsDone,true);assert.equal(m2.circuitsLadder,CA.VERSION);assert.equal(m2.circuitsDue,0);assert.equal(m2.matchingDone,true);
  /* ... with ComEd's second names for the circuit and its substation, and its battery profile (2026-12-29): the row's
     `sub` is ComEd's Substation ALIAS, and the card names the substation as ComEd's map does */
  assert.deepEqual(page[0].published,{PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18,FEEDER:'H321',SS_N:'S0662',Feeder_N:'F3863',SS:'TSS132',FDR_BP:'No'},'H321: no generation capacity, 2,810 kW of load capacity');
  assert.equal(page[0].sub,'S0662','the key a circuit is filed under is unchanged');
  assert.deepEqual(page[1].published,{PV_HC_kW:400,EV_HC_kW:1200,BESS_HC:400,Feeder_Q:0,FEEDER:'C1',SS_N:'S1'},'a name ComEd did not send is not written');
  /* THE BATTERY IS SIZED ON THE LOAD SIDE (2026-12-29, "Use net load"): H321 was a 0 kW circuit and is 2,810 kW, the
     figure ComEd's own map prints; its queue (generation) comes off nothing. The word survives the worker's publish. */
  assert.equal(page[0].nameplate,2810,'H321: its net load capacity');assert.equal(page[0].queue,0);assert.equal(page[0].circuit.sized,'load');assert.equal(page[0].circuit.ladder,CA.VERSION);
  assert.equal(page[1].published.EV_HC_kW,1200);assert.equal(page[1].nameplate,1200,'C1: 1,200 kW of load beside 400 kW of generation; it was 400');
  assert.equal(page[2].published.PV_HC_kW,2000);assert.equal(page[2].nameplate,900);assert.equal(page[2].queue,0,'C2: the queue is no longer taken off the load side; it was 900 less 100');assert.equal(page[2].published.Feeder_Q,100,'and is still on the record');
  assert.equal(await H.nextCatalogueToAttribute(db),null,'and a finished catalogue is not read a third time');
  /* the list the page asks for carries it, so the card can say which side a zero is without opening it */
  var listed=H.select(await H.catalog(db,'example.com'),{});assert.equal(listed.rows[0].published.EV_HC_kW,2810);
  /* the search sorts and filters on it, the pins show it, and the export says what the figure is */
  var byCap=H.select(await H.catalog(db,'example.com'),{sort:'capacity'});assert.equal(byCap.rows.map(function(r){return r.feederId;}).join(),'H321,C1,C2');
  assert.equal(H.select(await H.catalog(db,'example.com'),{minKw:1000}).rows.map(function(r){return r.feederId;}).sort().join(),'C1,H321','a 1,000 kW search finds H321 now');
  var ex=H.exportRows(await H.catalog(db,'example.com'),{}),head=ex.columns,h321=ex.rows.filter(function(x){return x.indexOf('H321')>=0;})[0];
  function col(name){var i=head.indexOf(name);assert.ok(i>=0,'the export has a "'+name+'" column: '+head.join(' | '));return h321[i];}
  assert.match(ex.note,/Estimated Net Load Capacity/);assert.match(ex.note,/not taken off/);
  assert.equal(col('Published hosting capacity kW'),2810);assert.equal(col('Queued kW'),34.18,'the queue ComEd publishes, shown and not subtracted');assert.equal(col('Available kW'),2810);
  assert.match(String(col('Capacity read')),/net load capacity, net generation capacity 0 kW/);
  /* the circuit as ComEd names it, both published sides and which one the capacity is: the last eight columns, so
     nothing a sheet already reads has moved */
  assert.deepEqual(Array.from(head.slice(-8)),['Feeder alias','Substation name','Substation alias','Battery profile exists?','Load capacity kW','Generation capacity kW','Both ways kW','Capacity basis']);
  assert.equal(col('Circuit'),'H321');assert.equal(col('Substation'),'S0662','the key column is as it was');
  assert.deepEqual(Array.from(h321.slice(-8)),['F3863','TSS132','S0662','No',2810,0,0,'load']);
  var c1=ex.rows.filter(function(x){return x.indexOf('C1')>=0;})[0];
  assert.deepEqual(Array.from(c1.slice(-8)),['','','S1','',1200,400,400,'load'],'a row with only the alias has no substation name: a blank, never the alias under the wrong heading');
  assert.match(ex.note,/verified with the utility before a site on it is ruled out/);
  ex.rows.forEach(function(x){assert.equal(x.length,head.length,'a cell for every column');});
});

/* ── statewide catalogue: lease listings, a second file, the utility and the list ── */
function leaseRow(n,extra){return Object.assign({id:'crexi:lease-'+n,addr:n+' Lease Ave',city:'Peoria',state:'IL',zip:'61602',fullAddress:n+' Lease Ave, Peoria, IL 61602',lat:null,lon:null,listed:{url:'https://www.crexi.com/lease/properties/'+n+'/x',askRate:'$14/SF/YR',forSale:true}},extra||{});}
test('a lease listing is read off its own address: id, sale/lease and rate; a forged flag or a mismatched id is refused',function(){
  var d={manifest:{orgId:'example.com'},rows:[leaseRow(7)]},v=C.validate(d,'example.com');
  assert.equal(v.rows[0].listed.forLease,true);assert.equal(v.rows[0].listed.forSale,false,'the file cannot call a lease listing a sale');
  assert.equal(v.rows[0].listed.askRate,'$14/SF/YR');assert.equal(v.rows[0].listed.askPrice,null);
  var s=sample();assert.equal(C.validate(s,'example.com').rows[0].listed.forSale,true);assert.equal(C.validate(s,'example.com').rows[0].listed.forLease,undefined);
  var bad=leaseRow(7);bad.id='crexi:7';assert.throws(()=>C.validate({manifest:{orgId:'example.com'},rows:[bad]},'example.com'),/identity/);
  var sale=sample();sale.rows[0].id='crexi:lease-123';assert.throws(()=>C.validate(sale,'example.com'),/identity/);
  var other=leaseRow(8);other.listed.url='https://www.crexi.com.evil.example/lease/properties/8/x';assert.throws(()=>C.validate({manifest:{orgId:'example.com'},rows:[other]},'example.com'));
  /* a sale and a lease listing may share a number: they are two listings */
  var both={manifest:{orgId:'example.com'},rows:[sample().rows[0],leaseRow(123)]};assert.equal(C.validate(both,'example.com').rows.length,2);
});
test('the catalogue holds a state: more than 10,000 rows, never more than MAX_ROWS',function(){
  var rows=[];for(var i=1;i<=10001;i++)rows.push({id:'crexi:'+i,addr:i+' A St',lat:null,lon:null,listed:{url:'https://www.crexi.com/properties/'+i+'/x'}});
  assert.equal(C.validate({manifest:{orgId:'example.com'},rows:rows},'example.com').rows.length,10001);
  assert.equal(C.MAX_ROWS,20000);var big=[];for(var j=1;j<=C.MAX_ROWS+1;j++)big.push(rows[0]);
  assert.throws(()=>C.validate({manifest:{orgId:'example.com'},rows:big},'example.com'),/Invalid catalog/);
});
test('merge adds only listings not held and keeps a held row as it stands',function(){
  var held=[{id:'crexi:1',addr:'old',lat:41.8,lon:-87.6,feederId:'W1'}],m=C.merge(held,[{id:'crexi:1',addr:'new'},{id:'crexi:lease-2',addr:'lease'}]);
  assert.equal(m.added,1);assert.equal(m.kept,1);assert.equal(m.rows[0].addr,'old');assert.equal(m.rows[0].feederId,'W1');assert.equal(m.rows[1].id,'crexi:lease-2');
});
test('utility attribution: only rows ComEd had nothing for; names the first strong utility; a layer that did not answer marks nothing',async function(){
  var U=require('../api/_lib/utility-attribution');
  function r(n,st,extra){return Object.assign({id:'crexi:'+n,lat:39.8,lon:-89.6,geocode:{status:'matched'},circuit:{attempted:true,status:st}},extra||{});}
  var rows=[r(1,'attributed'),r(2,'none'),r(3,'none',{geocode:{status:'approximate'}}),{id:'crexi:4',lat:39.8,lon:-89.6,geocode:{status:'matched'}},r(5,'none',{utility:{attempted:true,name:'X'}})];
  assert.deepEqual(U.candidates(rows).map(x=>x.id),['crexi:2']);
  assert.equal(U.nameOf(rows[0]),'ComEd');assert.equal(U.nameOf(rows[1]),'');assert.equal(U.nameOf(rows[4]),'X');
  assert.deepEqual(U.pick({confident:true,candidates:[{name:'Weak Co',weak:true},{name:'AMEREN ILLINOIS CO',display:'Ameren Illinois',eiaId:56697}]}),{name:'Ameren Illinois',eiaId:'56697',confident:true,others:0});
  assert.equal(U.pick({candidates:[{name:'Unassigned',unassigned:true}]}),null);
  /* every territory layer fails: the pass stops, the row stays untried */
  var down=await U.attributeRows(rows,async function(){throw Error('down');},{budgetMs:2000,concurrency:1});
  assert.equal(down.attempted,0);assert.match(down.transportError,/did not answer/);assert.equal(rows[1].utility,undefined);assert.equal(down.remaining,1);
});
test('the list export: every row with utility, circuit and what is left; no circuit says nothing, never 0; paged; members may read it',async function(){
  var h=endpoint(),H=h.api._helpers;
  var rows=[{id:'crexi:1',addr:'1 A St',city:'Chicago',state:'IL',zip:'60601',type:'Industrial',sqft:50000,lat:41.8,lon:-87.6,geocode:{status:'matched'},circuit:{attempted:true,status:'attributed'},feederId:'W3112',sub:'S0661',nameplate:1000,queue:380,listed:{forSale:true,url:'https://www.crexi.com/properties/1/x',askPrice:2000000},observedAt:'2026-12-08'},
    {id:'crexi:lease-2',addr:'2 B St',city:'Peoria',state:'IL',zip:'61602',type:'Office',lat:40.7,lon:-89.6,geocode:{status:'matched'},circuit:{attempted:true,status:'none'},feederId:'',nameplate:null,queue:0,utility:{attempted:true,name:'Ameren Illinois'},listed:{forSale:false,forLease:true,url:'https://www.crexi.com/lease/properties/2/x',askRate:'$14/SF/YR'}},
    {id:'crexi:3',addr:'3 C St',city:'Cairo',state:'IL',zip:'62914',type:'Vacant Land',lat:null,lon:null,listed:{forSale:true,url:'https://www.crexi.com/properties/3/x'}}];
  var out=H.exportRows({manifest:{version:'v',source:'s'},rows:rows},{});
  var col=function(n){return out.columns.indexOf(n);};
  assert.equal(out.total,3);assert.equal(out.parts,1);
  assert.equal(out.rows[0][col('Utility')],'ComEd');assert.equal(out.rows[0][col('Available kW')],620);assert.equal(out.rows[0][col('Circuit')],'W3112');assert.equal(out.rows[0][col('Listing')],'for sale');
  assert.equal(out.rows[1][col('Utility')],'Ameren Illinois');assert.equal(out.rows[1][col('Available kW')],'','a row with no circuit says nothing, never 0');assert.equal(out.rows[1][col('Listing')],'for lease');assert.equal(out.rows[1][col('Lease rate')],'$14/SF/YR');
  assert.equal(out.rows[2][col('Location')],'not placed');assert.equal(out.rows[2][col('Utility')],'');
  assert.equal(out.rows[1][col('Crexi link')],'https://www.crexi.com/lease/properties/2/x');
  /* How to reach the listing and its people: the address in one cell, its number on Crexi, a map link, and the brokers a captured page names. */
  assert.equal(out.rows[0][col('Full address')],'1 A St, Chicago, IL 60601');assert.equal(out.rows[0][col('Crexi listing ID')],'1');assert.equal(out.rows[1][col('Crexi listing ID')],'2');
  assert.equal(out.rows[0][col('Google Maps link')],'https://www.google.com/maps/search/?api=1&query=1%20A%20St%2C%20Chicago%2C%20IL%2060601');
  assert.equal(out.rows[0][col('Broker 1')],'','a listing whose page was never captured names nobody');assert.equal(out.rows[0][col('Listing details captured')],'');
  var withPeople=H.exportRows({manifest:{version:'v',source:'s'},rows:[Object.assign({},rows[0],{fullAddress:'1 A Street, Chicago, IL 60601',subtype:'Warehouse',
    detail:{headline:'Dock-high warehouse',listedBy:'JLL',brokers:[{name:'Alex Geanakos',firm:'JLL'},{name:'Mohsin Mirza',firm:'JLL',phone:'(312) 555-0142',email:'mm@example.com'}],phone:'(312) 555-0100',capturedAt:'2026-09-22T12:00:00Z'}})]},{});
  var w=withPeople.rows[0],c2=function(n){return withPeople.columns.indexOf(n);};
  assert.equal(w[c2('Full address')],'1 A Street, Chicago, IL 60601','the address as the listing wrote it');assert.equal(w[c2('Property subtype')],'Warehouse');assert.equal(w[c2('Listed by')],'JLL');
  assert.equal(w[c2('Broker 1')],'Alex Geanakos');assert.equal(w[c2('Broker 1 phone')],'');assert.equal(w[c2('Broker 2')],'Mohsin Mirza');assert.equal(w[c2('Broker 2 phone')],'(312) 555-0142');assert.equal(w[c2('Broker 2 email')],'mm@example.com');
  assert.equal(w[c2('Broker 3')],'');assert.equal(w[c2('Other phone on listing')],'(312) 555-0100');assert.equal(w[c2('Listing details captured')],'2026-09-22');
  assert.equal(withPeople.columns.length,w.length,'a cell for every column');assert.equal(out.columns.indexOf('Crexi link'),20,'the columns a sheet already reads have not moved');
  /* Territory tags: ComEd where ComEd's map answered, the market only where the serving utility decides it; nothing named, nothing tagged. */
  assert.equal(out.rows[0][col('Tags')],'ComEd; PJM');assert.equal(out.rows[1][col('Tags')],'MISO','Ameren Illinois is MISO');assert.equal(out.rows[2][col('Tags')],'','Illinois alone is not a market: no utility named, no tag');
  assert.equal(H.tagsOf({state:'IL',utility:{attempted:true,name:'City of Naperville'}}).length,0,'a utility the market table does not know is not guessed at');
  var data={manifest:{version:'v'},rows:rows};
  assert.equal(H.select(data,{tag:'comed'}).rows.map(function(r){return r.id;}).join(),'crexi:1');assert.equal(H.select(data,{tag:'PJM'}).rows.map(function(r){return r.id;}).join(),'crexi:1');
  assert.equal(H.select(data,{tag:'miso'}).rows.map(function(r){return r.id;}).join(),'crexi:lease-2');assert.equal(H.select(data,{}).rows[0].tags.join(),'ComEd,PJM','every row a list hands back says its tags');
  assert.throws(()=>H.select(data,{tag:'anything'}),/Invalid tag/);assert.equal(rows[0].tags,undefined,'the stored row is not written to');
  assert.throws(()=>H.exportRows({manifest:{version:'v'},rows:rows},{part:1}),/Invalid part/);
  assert.throws(()=>H.exportRows({manifest:null,rows:[]},{}),/No listing snapshot/);
});

test('a workspace owner or administrator loads its own snapshot; a member does not, and nobody loads into another workspace',async function(){
  var h=endpoint(),res={setHeader:()=>{}};
  await assert.rejects(h.api({method:'POST',token:true,body:{action:'import',catalog:sample()}},res),{status:403},'a plain member is refused');
  await assert.rejects(h.api({method:'POST',token:true,body:{action:'geocode'}},res),{status:403});
  h.setAdmin(true);
  var out=await h.api({method:'POST',token:true,body:{action:'import',catalog:sample()}},res);assert.equal(out.imported,1);
  await assert.rejects(h.api({method:'POST',token:true,body:{action:'import',orgId:'other.com',catalog:sample()}},res),{status:403},'never another workspace');
  await assert.rejects(h.api({method:'POST',token:true,body:{action:'circuits'}},res),{status:403},'the circuit pass stays with staff and the worker');
});

test('a catalogue of hundreds of pages publishes and reads back whole, in order, a group of pages at a time',async function(){
  var db=fakeDB(),rows=[];for(var i=1;i<=C.PAGE_ROWS*C.GROUP*2+7;i++)rows.push({id:'crexi:'+i,addr:i+' A St',lat:null,lon:null,listed:{url:'https://www.crexi.com/properties/'+i+'/x'}});
  var out=await C.publish(db,'example.com',{manifest:{orgId:'example.com'},rows:rows});
  assert.equal(out.imported,rows.length);assert.equal(out.manifest.pages,C.GROUP*2+1);
  var h=endpoint(),data=await h.api._helpers.catalog(db,'example.com');
  assert.equal(data.rows.length,rows.length);assert.equal(data.rows[0].id,'crexi:1');assert.equal(data.rows[rows.length-1].id,'crexi:'+rows.length);
  var again=await C.publish(db,'example.com',{manifest:{orgId:'example.com'},rows:rows});assert.equal(again.imported,rows.length,'a retry of the same version reads back the same rows');
});

test('pins: every placed listing as a bare dot with what is left on its circuit; an unplaced one is counted, never drawn; a pin opens by id',function(){
  var h=endpoint(),H=h.api._helpers;
  var rows=[{id:'crexi:1',fullAddress:'1 A St',lat:41.800004,lon:-87.600004,geocode:{status:'matched'},circuit:{attempted:true,status:'attributed'},feederId:'W1',nameplate:1000,queue:380,listed:{forSale:true,url:'u'}},
    {id:'crexi:lease-2',fullAddress:'2 B St',lat:40.7,lon:-89.6,geocode:{status:'approximate'},listed:{forSale:false,forLease:true,url:'u'}},
    {id:'crexi:3',fullAddress:'3 C St',lat:41.9,lon:-87.7,geocode:{status:'matched'},circuit:{attempted:true,status:'none'},nameplate:null,listed:{forSale:true,url:'u'}},
    {id:'crexi:4',fullAddress:'4 D St',lat:null,lon:null,listed:{forSale:true,url:'u'}}];
  var out=H.pinsOf({manifest:{version:'v'},rows:rows});
  assert.equal(out.total,4);assert.equal(out.placed,3);assert.equal(out.unplaced,1);
  assert.equal(JSON.stringify(out.pins[0]),JSON.stringify(['crexi:1',41.8,-87.6,0,620,0,2,0,1,0,3,0,null]));
  assert.equal(JSON.stringify(out.pins[1]),JSON.stringify(['crexi:lease-2',40.7,-89.6,1,null,1,0,0,1,0,0,0,null]));
  assert.equal(JSON.stringify(out.pins[2]),JSON.stringify(['crexi:3',41.9,-87.7,0,null,0,1,0,1,0,0,0,null]),'asked, none published: no figure, never 0');
  /* on its parcel, and a circuit read at a block grain rather than at the address */
  var lot=H.pinsOf({manifest:{version:'v'},rows:[{id:'crexi:9',lat:41.97,lon:-88.74,geocode:{status:'matched',precision:'parcel'},circuit:{attempted:true,status:'attributed',layer:73,addressResolved:false},feederId:'B7570',nameplate:302.11,queue:0,listed:{forSale:true,url:'u'}}]});
  assert.equal(JSON.stringify(lot.pins[0]),JSON.stringify(['crexi:9',41.97,-88.74,0,302,0,2,1,0,0,3,1,null]),'[11]: a ComEd circuit read from the block, not at the address, is to verify');assert.equal(lot.onParcel,1);
  /* [11] and [12] for another utility's reading (2026-12-10): to verify by the server's own rule, and a transmission station's MW where no circuit figure exists, never as kW */
  var nat=H.pinsOf({manifest:{version:'v'},rows:[
    {id:'crexi:20',lat:37.54,lon:-77.43,state:'VA',geocode:{status:'matched'},circuit:{attempted:true,national:true,status:'attributed',addressResolved:true,verify:['feeder','range']},feederId:'dominion:@37.54,-77.43',nameplate:4000,queue:0,listed:{forSale:true,url:'u'}},
    {id:'crexi:21',lat:39.08,lon:-77.15,state:'MD',geocode:{status:'matched'},circuit:{attempted:true,national:true,status:'attributed',addressResolved:true,verify:[]},feederId:'pepco:14859',nameplate:3130,queue:0,listed:{forSale:true,url:'u'}},
    {id:'crexi:22',lat:38.35,lon:-81.63,state:'WV',geocode:{status:'matched'},circuit:{attempted:true,national:true,status:'none',verify:['station'],station:{name:'EXAMPLE STREET',loadMw:81.4}},nameplate:null,listed:{forSale:true,url:'u'}}]});
  assert.equal(JSON.stringify(nat.pins.map(function(p){return [p[6],p[4],p[11],p[12]];})),JSON.stringify([[2,4000,1,null],[2,3130,0,null],[1,null,1,81.4]]));
  /* [13],[14] one side at zero (2026-12-23, H321: ComEd publishes 0 kW of net generation capacity and 2,810 kW of net
     load capacity). The pin says which side still has capacity and its kW, only where nothing is left for a battery
     and the other side has some; every other pin is the thirteen elements it was. */
  function sidedPins(list){return H.pinsOf({manifest:{version:'v'},rows:list.map(function(x,i){return Object.assign({id:'s:'+i,lat:41.7+i/100,lon:-90.2,geocode:{status:'matched'},listed:{forSale:true,url:'u'},
    circuit:{attempted:true,status:'attributed',ladder:4,addressResolved:true}},x);})}).pins.map(function(p){return p.slice(4,5).concat(p.slice(13));});}
  assert.equal(JSON.stringify(sidedPins([
    {feederId:'H321',nameplate:0,queue:34.18,published:{FEEDER:'H321',SS_N:'S0662',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18}},          /* no generation, load 2,810 */
    {feederId:'DE0143',nameplate:0,queue:0,circuit:{attempted:true,national:true,status:'attributed',basis:'storage',verify:[]},published:{FEEDER:'DE0143',PV_HC_kW:3893.4,EV_HC_kW:0,BESS_HC:0}}, /* no load */
    {feederId:'C1713',nameplate:260,queue:400,published:{FEEDER:'C1713',PV_HC_kW:591.83,EV_HC_kW:260,BESS_HC:260,Feeder_Q:400}},                /* the queue left generation room: an empty circuit by today's rule */
    {feederId:'Q1',nameplate:300,queue:500,published:{FEEDER:'Q1',PV_HC_kW:450,EV_HC_kW:300,BESS_HC:300,Feeder_Q:500}},                        /* the queue is the whole generation side */
    {feederId:'D1',nameplate:0,queue:0,published:{FEEDER:'D1',PV_HC_kW:0,EV_HC_kW:0,BESS_HC:0}},                                               /* nothing either way */
    {feederId:'R1',nameplate:420,queue:0,published:{FEEDER:'R1',PV_HC_kW:420,EV_HC_kW:4910,BESS_HC:420}},                                      /* a battery fits */
    {feederId:'O1',nameplate:0,queue:0},                                                                                                        /* read before the sides were kept */
    {feederId:'W109',nameplate:232.2,queue:300,published:{FEEDER:'W109',PV_HC_kW:232.2,EV_HC_kW:0,BESS_HC:232.2,Feeder_Q:300}},                /* a battery figure that is not the smaller side */
    {feederId:'G1',nameplate:0,queue:0,circuit:{attempted:true,national:true,status:'attributed',basis:'gen',verify:[]},published:{FEEDER:'G1',PV_HC_kW:0,EV_HC_kW:900,BESS_HC:0}}, /* a generation-only map */
    {feederId:'B1',nameplate:0,queue:0,published:{FEEDER:'B1',PV_HC_kW:900,BESS_HC:0}}                                                         /* a blank side is not a zero: no load figure, so no "no load capacity" */
  ])),JSON.stringify([[0,1,2810],[0,2,3893],[0],[0,1,300],[0],[420],[0],[0],[0],[0]]));
  /* [15],[16] the figure is the LOAD SIDE (2026-12-29, "Use net load": a ComEd battery is sized on its net load
     capacity). A pin whose row the server sized that way says so and carries what the generation side publishes, so
     the map can say "2,810 kW of net load capacity · no net generation capacity". [13],[14] are then fillers (0,
     null) unless a side stands at zero; a row not sized on the load side is the length it was. */
  var loadSizedPins=sidedPins([
    {feederId:'H321',nameplate:2810,queue:0,circuit:{attempted:true,status:'attributed',ladder:4,addressResolved:true,sized:'load'},published:{FEEDER:'H321',SS_N:'S0662',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18}},   /* ComEd's own pass */
    {feederId:'H321',nameplate:2810,queue:0,circuit:{attempted:true,national:true,status:'attributed',basis:'storage',sized:'load',verify:[]},published:{FEEDER:'H321',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18}},      /* ComEd through the utility lookup */
    {feederId:'R1',nameplate:4910,queue:0,circuit:{attempted:true,status:'attributed',ladder:4,addressResolved:true,sized:'load'},published:{FEEDER:'R1',PV_HC_kW:420.4,EV_HC_kW:4910,BESS_HC:420.4}},                          /* generation has some */
    {feederId:'N1',nameplate:1500,queue:0,circuit:{attempted:true,status:'attributed',ladder:4,addressResolved:true,sized:'load'},published:{FEEDER:'N1',EV_HC_kW:1500,BESS_HC:1500}},                                          /* no generation figure published: null, never 0 */
    {feederId:'W109',nameplate:0,queue:0,circuit:{attempted:true,status:'attributed',ladder:4,addressResolved:true,sized:'load'},published:{FEEDER:'W109',PV_HC_kW:232.2,EV_HC_kW:0,BESS_HC:232.2}},                             /* no load capacity: the standing side is generation */
    {feederId:'B2',nameplate:160,queue:0,circuit:{attempted:true,status:'attributed',ladder:4,addressResolved:true,sized:'storage'},published:{FEEDER:'B2',PV_HC_kW:900,BESS_HC:160}},                                           /* no load side published: sized on the battery figure, as before */
    {feederId:'P1',nameplate:0,queue:0,circuit:{attempted:true,national:true,status:'attributed',basis:'storage',sized:'',verify:[]},published:{FEEDER:'P1',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0}}                                /* another utility: the smaller side, as before */
  ]);
  assert.equal(JSON.stringify(loadSizedPins),JSON.stringify([[2810,0,null,1,0],[2810,0,null,1,0],[4910,0,null,1,420],[1500,0,null,1,null],[0,2,232,1,232],[160],[0,1,2810]]));
  var CA=require('../api/_lib/circuit-attribution');
  assert.deepEqual(CA.standing({circuit:{status:'attributed'},published:{PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0}},0),{side:'load',kw:2810});
  assert.equal(CA.standing({circuit:{status:'attributed'},published:{PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0}},1),null,'a circuit with something left for a battery has no standing side to speak of');
  assert.equal(CA.standing({circuit:{status:'none'},published:{PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0}},0),null);
  assert.equal(CA.standing({circuit:{status:'attributed'}},0),null);assert.equal(CA.standing(null,0),null);
  assert.equal(JSON.stringify(out).indexOf('A St'),-1,'a pin carries no address');
  var one=H.select({manifest:null,rows:rows},{id:'crexi:lease-2'});assert.equal(one.total,1);assert.equal(one.rows[0].id,'crexi:lease-2');
  assert.throws(()=>H.pinsOf({manifest:null,rows:[]}),/No listing snapshot/);
});
test('a listing set is its own snapshot beside the first: named by the file, read by its key, listed for the picker, found by the worker',async function(){
  var db=fakeDB();
  db.collection=(function(orig){return function(k){var r=orig(k);if(k==='toolData')r.listDocuments=async()=>[orig('toolData/example.com')];return r;};})(db.collection);
  function row(n,st,lat,lon,pin){return {id:'crexi:'+n,addr:n+' A St',city:'Columbus',state:st,zip:'43004',fullAddress:n+' A St, Columbus, '+st+' 43004',lat:lat,lon:lon,listed:{url:'https://www.crexi.com/properties/'+n+'/x',askPrice:null},geocode:lat==null?undefined:{status:'matched',source:pin?C.LISTING_PIN:'US Census',accuracy:pin?'listing position':'street'}};}
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'first'},rows:[row(1,'IL',41.88,-87.63)]});
  assert.throws(()=>C.validate({manifest:{orgId:'example.com',set:'Bad Set'},rows:[row(2,'OH',null,null)]},'example.com'),/Invalid listing set/);
  var pub=await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'oh',set:'voltus-oh',label:'Ohio',network:'Voltus <b>Battery</b> Network'},rows:[row(2,'OH',39.96,-82.99,true),row(3,'OH',null,null)]});
  assert.equal(pub.manifest.set,'voltus-oh');assert.equal(pub.manifest.label,'Ohio');assert.equal(pub.manifest.network,'Voltus b Battery /b Network');assert.equal(pub.manifest.listingPins,1);
  assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalog').count,1,'the first catalogue is untouched');assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalog').set,undefined);
  assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-oh_'+pub.manifest.version+'_0').rows.length,2);
  assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalogSets').sets['voltus-oh'].count,2);
  var asked=0,box={module:{exports:{}},require:function(n){if(n==='./_lib/listing-circuit')return require('../api/_lib/listing-circuit');if(n==='./_lib/admin')return {httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f};if(n==='./site-score')return {_helpers:{entitle:async()=>{}}};if(n==='./_lib/circuit-attribution')return require('../api/_lib/circuit-attribution');if(n==='./_lib/comed-service')return {fetchJson:async()=>{asked++;return {features:[]};}};if(n==='./_lib/utility-attribution')return require('../api/_lib/utility-attribution');return C;},Date,Number,Object,Array,JSON,Math,Promise,console,setTimeout,String};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);
  var H=box.module.exports._helpers;
  assert.equal(JSON.stringify(await H.setsOf(db,'example.com')),JSON.stringify([{key:'voltus-oh',label:'Ohio',network:'Voltus b Battery /b Network',count:2}]));
  var first=await H.catalog(db,'example.com'),oh=await H.catalog(db,'example.com','voltus-oh');
  assert.equal(first.rows.length,1);assert.equal(first.rows[0].id,'crexi:1');assert.equal(oh.rows.length,2);assert.equal(oh.rows[0].id,'crexi:2');
  await assert.rejects(()=>H.catalog(db,'example.com','voltus-pa').then(function(c){if(!c.manifest)throw Error('none');}),/none/);
  assert.equal(H.exportRows(oh,{}).rows[0][17],'listing position','the Location column (after main added Capacity read)');
  /* The worker reaches the set; a listing outside Illinois is never put to ComEd's map, and is left unmarked. */
  db.docs.get('toolData/example.com/tools/sitefinderCatalog').circuitsDone=true;db.docs.get('toolData/example.com/tools/sitefinderCatalog').utilitiesDone=true;db.docs.get('toolData/example.com/tools/sitefinderCatalog').circuitsLadder=require('../api/_lib/circuit-attribution').VERSION;
  assert.equal(JSON.stringify(await H.eachCatalogue(db,function(d){return !d.circuitsDone;})),JSON.stringify({org:'example.com',set:'voltus-oh'}));
  var tick=await H.attributeNextCatalogue(db,5000);
  assert.equal(tick.set,'voltus-oh');assert.equal(tick.attempted,0);assert.equal(tick.done,true);assert.equal(asked,0);
  assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-oh').circuitsDone,true);
  assert.equal((await H.catalog(db,'example.com','voltus-oh')).rows[0].circuit,undefined);
  /* The map draws every set, so each pins answer names the workspace's sets (Tommy, 2026-12-09: "i want the map to show everything"). */
  var firstPins=await H.pinsAnswer(db,'example.com',''),ohPins=await H.pinsAnswer(db,'example.com','voltus-oh');
  assert.equal(firstPins.set,'');assert.equal(firstPins.placed,1);assert.equal(JSON.stringify(firstPins.sets.map(function(x){return x.key;})),'["voltus-oh"]');
  assert.equal(ohPins.set,'voltus-oh');assert.equal(ohPins.total,2);assert.equal(ohPins.placed,1);assert.equal(ohPins.pins[0][7],4,'the listing\'s own position');assert.equal(ohPins.sets.length,1);
  /* A workspace whose listings are all in sets has no first catalogue: an empty answer that still names the sets, never a 404. */
  await C.publish(db,'sets-only.com',{manifest:{orgId:'sets-only.com',source:'oh',set:'voltus-oh',label:'Ohio',network:'Voltus Battery Network'},rows:[Object.assign(row(2,'OH',39.96,-82.99,true),{})]});
  var bare=await H.pinsAnswer(db,'sets-only.com','');
  assert.equal(bare.total,0);assert.equal(bare.pins.length,0);assert.equal(bare.sets[0].key,'voltus-oh');
  await assert.rejects(()=>H.pinsAnswer(db,'nobody.com',''),/No listing snapshot/,'no catalogue and no sets is still nothing to show');
  await assert.rejects(()=>H.pinsAnswer(db,'example.com','voltus-pa'),/No listing snapshot/,'a set that was never imported is not an empty map');
});
