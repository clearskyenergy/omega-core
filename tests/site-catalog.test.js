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
