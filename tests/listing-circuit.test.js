/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   A listing outside ComEd carries its own utility's answer: read when a person
   opens it (api/site-catalog.js `circuit`), read in the background where the
   utility's terms allow (readListings), kept beside the catalogue
   (api/_lib/listing-circuit.js) and laid over the rows for the pins, the
   search and the export. */
'use strict';
var test=require('node:test'),assert=require('node:assert/strict'),vm=require('vm'),fs=require('fs');
var C=require('../api/_lib/site-catalog'),LC=require('../api/_lib/listing-circuit'),LX=require('../api/_lib/listing-context'),W=require('../api/_lib/site-water'),G=require('../api/_lib/portfolio/grid-screen'),U=require('../api/_lib/utility-attribution'),HS=require('../api/_lib/hosting-sources');

/* Firestore's merge is deep: a second set's entry joins the sets map, it does not replace it. */
function deep(a,b){var o=Object.assign({},a);Object.keys(b).forEach(function(k){var x=o[k],y=b[k];o[k]=x&&y&&typeof x==='object'&&typeof y==='object'&&!Array.isArray(x)&&!Array.isArray(y)?deep(x,y):y;});return o;}
function fakeDB(){var docs=new Map(),writes=[];function ref(p){return {path:p,id:p.split('/').pop(),collection:k=>ref(p+'/'+k),doc:k=>ref(p+'/'+k),get:async()=>({exists:docs.has(p),data:()=>docs.get(p),updateTime:{toMillis:()=>1}}),set:async(d,o)=>{docs.set(p,o&&o.merge?deep(docs.get(p)||{},d):d);writes.push(p);}};}
  var db={docs,writes,collection:ref,batch:()=>{var ops=[];return {create:(r,d)=>ops.push([r.path,d]),commit:async()=>ops.forEach(([p,d])=>{assert(!docs.has(p));docs.set(p,d);writes.push(p);})};},runTransaction:async f=>f({get:r=>r.get(),set:(r,d)=>{docs.set(r.path,d);writes.push(r.path);}})};
  var orig=db.collection;db.collection=function(k){var r=orig(k);if(k==='toolData')r.listDocuments=async()=>[orig('toolData/example.com')];return r;};
  return db;}

/* The door's answer, as api/hosting-capacity.js run() gives it. */
function read(lat,lng,o){o=o||{};return {version:'t',point:{lat:lat,lng:lng},territory:{candidates:[{display:'Pepco',name:'POTOMAC ELECTRIC POWER CO',eiaId:15270,registryKey:'pepco'}],confident:true},
  utility:{key:o.key||'pepco',display:o.display||'Pepco',eiaId:15270},coverage:'read',mode:'storage',
  source:{key:o.key||'pepco',label:'Pepco\'s published hosting capacity',grain:'line-section',addressResolved:true,distanceM:8,refreshed:'2026-09-29',layer:'L'},
  circuits:[{id:'14859',ledgerId:'pepco:14859',substation:'Rockville',publishedKw:o.kw==null?3130:o.kw,queuedKw:o.queued===undefined?0:o.queued,queueNetted:false,basis:'storage',distanceM:8}],best:0,
  body:{grain:'the nearest line section'},verdict:{verdict:{key:'unsized'},circuit:{netKw:o.net==null?(o.kw==null?3130:o.kw):o.net}},
  note:'Pepco publishes hosting capacity; this is its figure for the nearest line section.',verify:{viewerUrl:'https://www.pepco.com/map',label:'Pepco\'s hosting capacity map'}};}
function none(lat,lng){return {version:'t',point:{lat:lat,lng:lng},territory:{candidates:[{display:'Town of Smyrna',eiaId:1},{display:'Delmarva Power',eiaId:2}],confident:false},
  utility:{key:'de-munis',display:'Town of Smyrna',eiaId:1},coverage:'no-public-map',source:null,circuits:[],best:null,body:null,verdict:{verdict:{key:'study'},circuit:{}},note:'No Delaware municipal utility publishes hosting capacity.',verify:{viewerUrl:'https://www.demecinc.net/contact/',label:'x'}};}
function down(lat,lng){return {version:'t',point:{lat:lat,lng:lng},territory:{candidates:[{display:'Pepco',eiaId:15270}],confident:true},utility:{key:'pepco',display:'Pepco'},coverage:'unreachable',source:null,circuits:[],best:null,body:null,verdict:{verdict:{},circuit:{}},note:'Pepco\'s map did not answer.'};}

/* CONFIRMED, OR TO VERIFY, and a transmission station beside an answer with no circuit (2026-12-10, Tommy: "i dont see the wv
   data yet, also if the sites are not confirmd it should say verify for instance if its not a direct feed from the utility
   it needs to let us know"). */
test('verify: a figure is a direct feed only when a named feeder is resolved at the address; a station is never a circuit',function(){
  var at='2026-12-10T10:00:00.000Z',row={id:'crexi:1',lat:39.084,lon:-77.153,state:'MD'};
  function laid(o,edit){var a=read(39.084,-77.153,o||{});if(edit)edit(a);return LC.applyTo(row,LC.reading(a,at)).circuit;}
  assert.deepEqual(laid().verify,[],'Pepco names the feeder and resolves it at the address');
  assert.deepEqual(laid({},function(a){a.source.addressResolved=false;}).verify,['address'],'the nearest circuit, not one resolved at the address');
  assert.deepEqual(laid({},function(a){a.circuits[0].id='';a.circuits[0].name='BGE grid block T1';a.circuits[0].ledgerId='bge:T1';a.source.addressResolved=false;a.source.grain='grid-cell';}).verify,['feeder'],'a grid block is an area\'s figure');
  assert.deepEqual(laid({},function(a){a.source.addressResolved=false;a.source.grain='grid-cell';a.body.grain='';}).verify,['feeder'],'and stays one when the cell names a circuit (Ohio)');
  assert.deepEqual(laid({},function(a){a.circuits[0].id='';a.circuits[0].ledgerId='pseg:@1,2';a.source.grain='service-point';}).verify,[],'a point the utility resolves at the address is direct, feeder name or not (PSE&G)');
  assert.deepEqual(laid({},function(a){a.circuits[0].band={minKw:1000,maxKw:4000,text:'Up to 4 MW'};}).verify,['range']);
  assert.deepEqual(laid({},function(a){a.territory.confident=false;}).verify,['utility'],'more than one utility may serve the point');
  assert.deepEqual(laid({},function(a){a.source.refreshed='2024-10-01';}).verify,['old'],'a map over a year old');
  assert.deepEqual(laid({},function(a){a.circuits[0].id='';a.circuits[0].ledgerId='dominion:@1,2';a.source.addressResolved=false;a.circuits[0].band={minKw:0,maxKw:1000,text:'Up to 1 MW'};a.territory.confident=false;}).verify,['feeder','range','utility'],'every reason is said');
  /* West Virginia: no circuit, AEP's station beside the answer. Made-up station. */
  var a=none(38.35,-81.63);a.utility={key:'appalachian',display:'Appalachian Power',eiaId:733};a.territory={candidates:[{display:'Appalachian Power',eiaId:733,registryKey:'appalachian'}],confident:true};
  a.station={key:'aep-tx',name:'EXAMPLE STREET',state:'WV',kv:[138,345],loadMw:81.44,limitType:'Thermal',km:2.44,count:12,withinKm:40,published:'2026-10-13',utility:'AEP',note:'x',viewerUrl:'https://example.com'};
  var rd=LC.reading(a,at);
  assert.deepEqual(rd.station,{k:'aep-tx',n:'EXAMPLE STREET',st:'WV',kv:[138,345],mw:81.4,km:2.4,on:'2026-10-13'});assert.equal(rd.circuit,null);assert.ok(LC.valid(rd));
  assert.ok(JSON.stringify(rd).length<420,'a station costs a reading under a hundred bytes');
  var w=LC.applyTo({id:'crexi:w',lat:38.35,lon:-81.63,state:'WV'},rd);
  assert.equal(w.nameplate,null,'never a listing\'s kW');assert.equal(w.feederId,'');assert.equal(w.circuit.status,'none');assert.deepEqual(w.circuit.verify,['station']);
  assert.equal(w.circuit.station.name,'EXAMPLE STREET');assert.equal(w.circuit.station.loadMw,81.4);assert.equal(w.circuit.station.miles,1.5);assert.equal(w.circuit.station.utility,'AEP');
  assert.match(w.circuit.station.note,/^No circuit figure is published here\. The nearest AEP transmission station is EXAMPLE STREET \(138\/345 kV\), about 1\.5 miles away: AEP publishes a load hosting limit of 81\.4 MW there \(2026-10-13\)\..*Verify with Appalachian Power\.$/);
  assert.match(w.circuit.station.viewerUrl,/^https:\/\/www\.arcgis\.com\//,'the link is the registry\'s, never one a stored reading carries');
  /* a station on an answer that HAS a circuit is not kept; a station from a source the registry does not hold is not laid */
  var both=read(39.084,-77.153);both.station=a.station;assert.equal(LC.reading(both,at).station,undefined);
  var forged=Object.assign({},rd,{station:Object.assign({},rd.station,{k:'someone-else'})});assert.equal(LC.applyTo({id:'crexi:w',lat:38.35,lon:-81.63},forged).circuit.station,undefined);
  assert.deepEqual(LC.applyTo({id:'crexi:w',lat:38.35,lon:-81.63},Object.assign({},rd,{station:undefined})).circuit.verify,[],'no figure and no station: nothing to verify, the card says nothing is published');
});
test('a reading: what is kept, what it lays on a row, and what is never kept or applied',function(){
  var rd=LC.reading(read(39.084,-77.153,{kw:3130,net:2900,queued:230}),'2026-12-09T10:00:00.000Z');
  assert.equal(LC.valid(rd),true);assert.equal(rd.utility,'Pepco');assert.equal(rd.circuit.publishedKw,3130);assert.equal(rd.circuit.netKw,2900);assert.equal(rd.circuit.queuedKw,230);
  assert.ok(JSON.stringify(rd).length<520,'small enough that a shard of '+LC.MAX_PER_SHARD+' stays under a Firestore document');
  assert.equal(rd.verifyUrl,undefined,'the utility\'s page is the registry\'s, never stored');
  var row={id:'crexi:1',lat:39.08401,lon:-77.15299,state:'MD',addr:'1 A St'},laid=LC.applyTo(row,rd);
  assert.notEqual(laid,row,'a copy');assert.equal(row.feederId,undefined,'the catalogue row is left');
  assert.equal(laid.feederId,'pepco:14859');assert.equal(laid.sub,'Rockville');assert.equal(laid.nameplate,3130);assert.equal(laid.queue,230,'nameplate less queue is the door\'s own net figure');
  assert.equal(laid.circuit.status,'attributed');assert.equal(laid.circuit.national,true);assert.equal(laid.circuit.utility,'Pepco');assert.equal(laid.circuit.queuedKw,230);
  assert.equal(laid.circuit.verifyUrl,HS.byKey('pepco').viewerUrl);assert.match(laid.circuit.service,/Pepco's published hosting capacity · refreshed 2026-09-29/);
  assert.equal(laid.utility.name,'Pepco');assert.equal(U.nameOf(laid),'Pepco','a list names the utility whose map answered, not ComEd');
  /* ONE FORM: the utility's figures under the field names ComEd publishes, a side it does not publish left out */
  assert.deepEqual(laid.published,{FEEDER:'14859',SS_N:'Rockville',BESS_HC:3130,Feeder_Q:230,BUFF_DIST:26});assert.equal(laid.circuit.refreshed,'2026-09-29');
  assert.deepEqual(LC.comedShape({id:'A1',sub:'',publishedKw:900,basis:'gen',genKw:900,loadKw:4000,storageKw:null,queuedKw:null,distanceM:null}),{FEEDER:'A1',SS_N:'',PV_HC_kW:900,EV_HC_kW:4000});
  assert.deepEqual(LC.comedShape({id:'B2',sub:'S',publishedKw:8000,basis:'load',queuedKw:0,distanceM:23}),{FEEDER:'B2',SS_N:'S',EV_HC_kW:8000,Feeder_Q:0,BUFF_DIST:75});
  assert.equal(U.nameOf({circuit:{status:'attributed'}}),'ComEd');
  /* 2026-12-10 (BGE, PECO, Dominion): a reading with no feeder keeps what it was drawn from, and a published range rides with the figure */
  var blockAns=read(39.2904,-76.6122,{key:'bge',display:'BGE',kw:1500});
  blockAns.circuits=[{id:'',cell:'T1',ledgerId:'bge:T1',name:'BGE grid block T1',substation:'',publishedKw:1500,queuedKw:null,queueNetted:false,basis:'storage',genKw:4000,loadKw:1500,storageKw:1500,distanceM:0,band:{minKw:1500,maxKw:6000,text:'1,500 kW to 6,000 kW across this grid cell'}}];
  var blockRd=LC.reading(blockAns,'2026-12-10T12:00:00.000Z');assert.equal(LC.valid(blockRd),true);
  assert.equal(blockRd.circuit.name,'BGE grid block T1');assert.deepEqual(blockRd.circuit.band,{lo:1500,hi:6000,t:'1,500 kW to 6,000 kW across this grid cell'});
  assert.ok(JSON.stringify(blockRd).length<700,'still small');
  var blockRow=LC.applyTo({id:'crexi:9',lat:39.2904,lon:-76.6122,state:'MD'},blockRd);
  assert.equal(blockRow.feederId,'bge:T1','its own key, so a hold on one block is not a hold on all of BGE');assert.equal(blockRow.circuit.name,'BGE grid block T1');assert.deepEqual(blockRow.circuit.band,{lo:1500,hi:6000,t:'1,500 kW to 6,000 kW across this grid cell'});
  assert.equal(blockRow.nameplate,1500);assert.equal(blockRow.circuit.utility,'BGE');assert.equal(blockRow.circuit.verifyUrl,HS.byKey('bge').viewerUrl);
  assert.equal(rd.circuit.name,undefined,'a feeder with an id carries no stand-in name');assert.equal(rd.circuit.band,undefined,'and one figure carries no range');assert.equal(laid.circuit.band,null);assert.equal(laid.circuit.name,'');
  /* no figure: the utility is named, the circuit says none, never 0 kW */
  var n=LC.applyTo({id:'crexi:2',lat:39.3,lon:-75.6,state:'DE'},LC.reading(none(39.3,-75.6),'T'));
  assert.equal(n.circuit.status,'none');assert.equal(n.circuit.coverage,'no-public-map');assert.equal(n.nameplate,null);assert.equal(n.feederId,'');assert.equal(n.utility.name,'Town of Smyrna');assert.equal(n.utility.confident,false);assert.equal(n.utility.others,1);
  /* ComEd's own answer stands; a reading taken where the pin no longer is does not apply */
  var comed={id:'crexi:3',lat:39.084,lon:-77.153,feederId:'W1',nameplate:500,circuit:{attempted:true,status:'attributed'}};
  assert.equal(LC.applyTo(comed,rd),comed);
  var moved={id:'crexi:1',lat:39.09,lon:-77.153};assert.equal(LC.applyTo(moved,rd),moved);
  /* a map that did not answer is never an answer */
  assert.equal(LC.storable(down(1,2)),false);assert.equal(LC.storable(read(1,2)),true);
  var rough=read(1,2);rough.territory.approximate=true;assert.equal(LC.storable(rough),false,'a guessed utility is not kept');
  var side=read(1,2);side.body.sideUnanswered=true;assert.equal(LC.storable(side),false);
  assert.equal(LC.storable(read(32.7,-117.1,{key:'sdge'})),false,'SDG&E forbids storing its figures');
  var m=LC.missed(39.084,-77.153,'T');assert.equal(LC.valid(m),true);assert.equal(LC.applyTo(row,m),row,'asked-and-unanswered is never laid over a row');
  [null,{},{v:1,at:'T',coverage:'read',lat:'x',lon:1},{v:1,at:'T',coverage:'read',lat:1,lon:1,circuit:{publishedKw:100,netKw:900,id:'a'}},{v:2,at:'T',coverage:'read',lat:1,lon:1}].forEach(function(x){assert.equal(LC.valid(x),false);});
  var rows=[row];assert.equal(LC.overlay(rows,{}),rows,'no readings: the same rows');assert.equal(LC.overlay(rows,{'crexi:1':rd})[0].nameplate,3130);
});

/* "Use net load" (2026-12-29, Tommy, of 939 Bunker Hill Rd on ComEd's H321: 0 kW of net generation capacity beside
   2,810 kW of net load capacity read as a 0 kW circuit). The door answers a battery with the smaller side less the
   queue; a ComEd listing's figure is the load side as published, and its queue is not taken off it. */
test('a ComEd reading sizes the battery on the load side; a utility that publishes no load side keeps the door\'s own net figure',function(){
  function h321(o){o=o||{};var a=read(41.771977,-90.227478,{key:o.key||'comed',display:o.display||'ComEd',kw:0,queued:34.18,net:0});
    a.circuits=[Object.assign({id:'H321',ledgerId:o.ledgerId||'H321',substation:'S0662',publishedKw:0,queuedKw:34.18,queueNetted:false,basis:'storage',genKw:0,loadKw:2810,storageKw:0,distanceM:12},o.circuit||{})];return a;}
  var site={id:'crexi:h',lat:41.77198,lon:-90.22748,state:'IL',addr:'939 Bunker Hill Rd'};
  var rd=LC.reading(h321(),'2026-12-29T10:00:00.000Z');assert.equal(LC.valid(rd),true);assert.equal(rd.utilityKey,'comed');assert.equal(rd.circuit.loadKw,2810);assert.equal(rd.circuit.publishedKw,0);
  var laid=LC.applyTo(site,rd);
  assert.equal(laid.feederId,'H321','ComEd\'s ledger key is the bare feeder');assert.equal(laid.sub,'S0662');
  assert.equal(laid.nameplate,2810,'the net load capacity, as ComEd\'s map prints it: it was 0');assert.equal(laid.queue,0,'the queue is generation waiting to connect: not taken off the load side');
  assert.equal(laid.circuit.sized,'load','the row says which published figure its nameplate is');assert.equal(laid.circuit.status,'attributed');assert.equal(laid.circuit.utilityKey,'comed');
  assert.equal(laid.circuit.queuedKw,rd.circuit.queuedKw,'the queue as published still rides on the row');assert.ok(laid.circuit.queuedKw>=34&&laid.circuit.queuedKw<=34.18);
  assert.equal(laid.published.EV_HC_kW,2810);assert.equal(laid.published.PV_HC_kW,0);assert.equal(laid.published.BESS_HC,0,'both sides and the both-ways figure stay on the record');assert.equal(laid.published.Feeder_Q,rd.circuit.queuedKw);
  /* a stored reading needs no second read: the rule is applied where the reading is laid over the row */
  assert.equal(LC.overlay([site],{'crexi:h':rd})[0].nameplate,2810);
  /* the same figures from a utility that is not on the list (it publishes generation only): the door's own answer, as before */
  var other=LC.applyTo(site,LC.reading(h321({key:'dominion',display:'Dominion Energy',ledgerId:'dominion:H321'}),'T'));
  assert.equal(other.nameplate,0);assert.equal(other.queue,0);assert.equal(other.circuit.sized,'');assert.equal(other.circuit.gen,undefined);assert.equal(other.circuit.loadPending,undefined);
  var netted=LC.applyTo(site,LC.reading(read(41.771977,-90.227478,{kw:3130,net:2900,queued:230}),'T'));
  assert.equal(netted.nameplate,3130);assert.equal(netted.queue,230,'published less the door\'s net figure');assert.equal(netted.circuit.sized,'');
  /* ComEd with no load side published: the figure before the rule, and the row does not claim the load side */
  var blank=LC.applyTo(site,LC.reading(h321({circuit:{loadKw:null,publishedKw:600,storageKw:600,genKw:600,queuedKw:100}}),'T'));
  assert.equal(blank.circuit.sized,'');assert.equal(blank.nameplate,600);
  /* a load side of zero is a figure: nothing to charge from, whatever generation has */
  var w109=LC.applyTo(site,LC.reading(h321({circuit:{id:'W109',ledgerId:'W109',loadKw:0,genKw:232,storageKw:232,publishedKw:232,queuedKw:0}}),'T'));
  assert.equal(w109.nameplate,0);assert.equal(w109.circuit.sized,'load');assert.equal(w109.published.PV_HC_kW,232);
  /* ComEd's both-ways figure and what its queue leaves on the generation side ride beside the load figure */
  assert.deepEqual(laid.circuit.gen,{kw:0,leftKw:0,queuedKw:rd.circuit.queuedKw,queue:'subtract'},'read off a reading kept before the sides were');
  assert.equal(LC.loadSized('comed'),true);assert.equal(LC.loadSized('dominion'),false);assert.equal(LC.loadSized(''),false);assert.equal(LC.loadSized(null),false);
});

/* "Extend to others first" (2026-12-29, Tommy, asked whether to put the other utilities that publish a load side on
   ComEd's rule before anything shipped). */
test('the list of utilities sized on the load side is the registry\'s: every wired utility that publishes one, and no other',function(){
  var reg=HS.ENTRIES.filter(function(e){return e.status==='verified'&&e.publishes&&e.publishes.load;}).map(function(e){return e.key;});
  assert.deepEqual(LC.LOAD_SIZED.slice().sort(),reg.slice().sort(),'a utility wired with a load side is read for what that side is, then added here on purpose');
  assert.equal(LC.LOAD_SIZED.length,25);
  ['potomac-edison','smeco','dominion','consumers','duke-carolinas','duke-progress','ngrid-ma','ri-energy'].forEach(function(k){
    var e=HS.byKey(k);assert.ok(e&&e.status==='verified'&&!e.publishes.load,k+' publishes generation only');assert.equal(LC.loadSized(k),false);});
  LC.LOAD_WHOLE.forEach(function(k){assert.ok(LC.loadSized(k),k);});LC.LOAD_APART.forEach(function(k){assert.ok(LC.LOAD_WHOLE.indexOf(k)>=0,k);});
  /* which of them answer a battery question with no load side on it: exactly those the door is asked a second time for */
  var apart=reg.filter(function(k){var e=HS.byKey(k),specs=[e].concat(e.fallback?[e.fallback]:[]);
    return specs.every(function(sp){var st=HS.layersFor(sp,'storage'),ld=HS.layersFor(sp,'load');
      if((sp.kind||e.kind)==='envelio')return false;
      /* a storage question that reads charge and discharge reads the charging side (Rockland, United Illuminating) */
      var charges=st.some(function(l){return /charge/i.test(String(l.read&&l.read.name||''));});
      return ld.length>0&&!charges&&!ld.some(function(l){return st.indexOf(l)>=0;});});});
  assert.deepEqual(apart.sort(),LC.LOAD_APART.slice().sort(),'FirstEnergy Ohio\'s three: a battery map, a generation map and a load map, each with its own feeder for a cell');
  /* which have a load side that is a range or has a queue of its own: read off the registry's own readers */
  assert.ok(LC.signature().indexOf(LC.REG)>=0&&/:load1$/.test(LC.signature()),'a finished set is walked once more for the rule');
});

/* The door's answer with each side whole beside it (hosting-sources.js sidesOf), as run() gives it. */
function sided(key,display,c,o){o=o||{};var lat=o.lat==null?39.7029:o.lat,lng=o.lng==null?-75.1118:o.lng,a=read(lat,lng,{key:key,display:display});
  a.territory={candidates:[{display:display,name:display,eiaId:1,registryKey:key}],confident:true};a.utility={key:key,display:display,eiaId:1};a.mode=o.mode||'storage';
  a.source=Object.assign({key:key,label:display+'\'s published hosting capacity',grain:'line-section',addressResolved:true,distanceM:23,refreshed:'2026-12-18',layer:'L'},o.source||{});
  if(c===null){a.coverage='none-here';a.circuits=[];a.best=null;a.body=null;a.source=null;a.verdict={verdict:{key:'study'},circuit:{}};return a;}
  a.circuits=[Object.assign({substation:'',queueNetted:false,genKw:null,loadKw:null,storageKw:null,distanceM:23},c)];a.best=0;
  a.verdict={verdict:{key:'unsized'},circuit:{netKw:o.net==null?c.publishedKw:o.net}};a.body=Object.assign({grain:''},o.body||{});return a;}
function side(kw,o){return Object.assign({kw:kw,band:null,queuedKw:null,queue:null},o||{});}
function gside(kw,o){return Object.assign({kw:kw,band:null,queuedKw:null,queue:null,capKw:null,capNote:null},o||{});}
var AT='2026-12-29T10:00:00.000Z';
function lay(a,la,row){var rd=LC.reading(a,AT,la);return {rd:rd,row:LC.applyTo(row||{id:'crexi:x',lat:a.point.lat,lon:a.point.lng},rd)};}

test('a battery is sized on the load side its utility publishes: the queue, a restriction and a range each stay on the side they belong to',function(){
  /* Atlantic City Electric, Glassboro: 3,363 kW of generation with 2,438 kW queued and a 50 kW restriction on new DER;
     5,860 kW of load. The door's battery answer is 50 kW. */
  var ace=lay(sided('ace','Atlantic City Electric',{id:'NJ0748',ledgerId:'ace:NJ0748',substation:'Glassboro',publishedKw:50,queuedKw:2438,queueNetted:true,basis:'storage',genKw:50,loadKw:5860,storageKw:50,
    sides:{load:side(5860),gen:gside(3363,{queuedKw:2438,queue:'subtract',capKw:50,capNote:'restricted to 50 kW of new DER (category C)'}),own:false}}));
  assert.equal(LC.valid(ace.rd),true);assert.deepEqual(ace.rd.circuit.ls,{kw:5860});assert.deepEqual(ace.rd.circuit.gs,{kw:3363,q:2438,qm:'subtract',cap:50,note:'restricted to 50 kW of new DER (category C)'});assert.equal(ace.rd.circuit.own,undefined);
  assert.equal(ace.row.feederId,'ace:NJ0748');assert.equal(ace.row.nameplate,5860,'the load side as published: it was 50');assert.equal(ace.row.queue,0,'the queue is generation waiting to connect');
  assert.equal(ace.row.circuit.sized,'load');assert.equal(ace.row.circuit.basis,'storage');assert.equal(ace.row.circuit.loadQueuedKw,null,'no queue of load is published: null, never 0');assert.equal(ace.row.circuit.loadQueue,'');
  assert.deepEqual(ace.row.circuit.gen,{kw:3363,leftKw:50,queuedKw:2438,queue:'subtract',capKw:50,note:'restricted to 50 kW of new DER (category C)',capBinds:true},'the generation side: as published, its queue, what the restriction leaves');
  assert.equal(ace.row.circuit.both,null,'the smaller of the two sides is not a figure of the utility\'s own');
  assert.deepEqual(ace.row.published,{FEEDER:'NJ0748',SS_N:'Glassboro',BESS_HC:50,PV_HC_kW:3363,EV_HC_kW:5860,Feeder_Q:2438,BUFF_DIST:75},'the record carries generation as PUBLISHED, before the restriction');
  assert.deepEqual(ace.row.circuit.verify,[]);
  /* a restriction that does not bind is still said, and what the queue leaves stands */
  var loose=lay(sided('delmarva','Delmarva Power',{id:'DE0722',ledgerId:'delmarva:DE0722',publishedKw:925,queuedKw:2438,basis:'storage',genKw:3363,loadKw:5030,storageKw:3363,
    sides:{load:side(5030),gen:gside(3363,{queuedKw:2438,queue:'subtract',capKw:4000,capNote:'restricted to 4000 kW of new DER (category A)'}),own:false}},{net:925}));
  assert.equal(loose.row.nameplate,5030);assert.equal(loose.row.circuit.gen.leftKw,925);assert.equal(loose.row.circuit.gen.capKw,4000);assert.equal(loose.row.circuit.gen.capBinds,undefined);
  /* generation all taken by its queue (the H321 of any utility that subtracts one): the door says 0, the load side is whole */
  var taken=lay(sided('pepco','Pepco',{id:'14859',ledgerId:'pepco:14859',publishedKw:500,queuedKw:800,basis:'storage',genKw:500,loadKw:3130,storageKw:500,sides:{load:side(3130),gen:gside(500,{queuedKw:800,queue:'subtract'}),own:false}},{net:0}));
  assert.equal(taken.row.nameplate,3130);assert.equal(taken.row.queue,0);assert.equal(taken.row.circuit.gen.leftKw,0);assert.equal(taken.row.circuit.gen.queuedKw,800);
  /* a queue the utility already took off its figure (PSE&G) and a feeder's queue shown beside a section's figure (PG&E) leave the figure as published */
  var netted=lay(sided('pseg','PSE&G',{id:'',ledgerId:'pseg:@40.486,-74.452',publishedKw:1270,queuedKw:54,queueNetted:true,basis:'storage',genKw:4573,loadKw:1270,storageKw:1270,sides:{load:side(1270),gen:gside(4573,{queuedKw:54,queue:'netted'}),own:false}}));
  assert.equal(netted.row.nameplate,1270);assert.deepEqual(netted.row.circuit.gen,{kw:4573,leftKw:4573,queuedKw:54,queue:'netted'});
  var ctx=lay(sided('pge','PG&E',{id:'F1',ledgerId:'pge:F1',publishedKw:125,queuedKw:null,basis:'storage',genKw:125,loadKw:409,storageKw:125,sides:{load:side(409),gen:gside(125,{queuedKw:4022,queue:'context'}),own:false}}));
  assert.equal(ctx.row.nameplate,409);assert.deepEqual(ctx.row.circuit.gen,{kw:125,leftKw:125,queuedKw:4022,queue:'context'});assert.equal(ctx.row.published.Feeder_Q,4022,'said beside, whatever its rule');
  /* A RANGE on the load side: its low end, and the range rides on the row. BGE, where load is the smaller side and where it is not. */
  var lb={minKw:1909,maxKw:6746,text:'1,909 kW to 6,746 kW across this grid cell'},gb={minKw:4251,maxKw:8956,text:'4,251 kW to 8,956 kW across this grid cell'};
  var bge=lay(sided('bge','BGE',{id:'',name:'BGE grid block T1',ledgerId:'bge:16RT756',publishedKw:1909,queuedKw:null,basis:'storage',genKw:4251,loadKw:1909,storageKw:1909,band:lb,sides:{load:side(1909,{band:lb}),gen:gside(4251,{band:gb}),own:false}},{source:{addressResolved:false,grain:'grid-cell'}}));
  assert.equal(bge.row.nameplate,1909);assert.deepEqual(bge.row.circuit.band,{lo:1909,hi:6746,t:lb.text});assert.deepEqual(bge.row.circuit.verify,['feeder','range']);assert.deepEqual(bge.row.circuit.gen.band,{lo:4251,hi:8956,t:gb.text});
  var gsm={minKw:300,maxKw:900,text:'300 kW to 900 kW across this grid cell'};
  var bge2=lay(sided('bge','BGE',{id:'',name:'BGE grid block T2',ledgerId:'bge:16RT757',publishedKw:300,queuedKw:null,basis:'storage',genKw:300,loadKw:1909,storageKw:300,band:gsm,sides:{load:side(1909,{band:lb}),gen:gside(300,{band:gsm}),own:false}},{source:{addressResolved:false,grain:'grid-cell'}}));
  assert.equal(bge2.row.nameplate,1909,'generation is the smaller side: the row still stands on load');assert.deepEqual(bge2.row.circuit.band,{lo:1909,hi:6746,t:lb.text},'and carries the LOAD side\'s range, which the door\'s one figure did not');
  /* a range on the generation side only (DTE: "1,000 kW or more") is not the row's range */
  var dte=lay(sided('dte','DTE Electric',{id:'1739836',ledgerId:'dte:1739836',publishedKw:1000,queuedKw:null,basis:'storage',genKw:1000,loadKw:2400,storageKw:1000,band:{minKw:1000,maxKw:null,text:'1,000 kW or more'},
    sides:{load:side(2400),gen:gside(1000,{band:{minKw:1000,maxKw:null,text:'1,000 kW or more'},queuedKw:0,queue:'context'}),own:false}}));
  assert.equal(dte.row.nameplate,2400);assert.equal(dte.row.circuit.band,null);assert.deepEqual(dte.row.circuit.verify,[],'a figure, not the low end of a range');assert.deepEqual(dte.row.circuit.gen.band,{lo:1000,hi:null,t:'1,000 kW or more'});
  /* A QUEUE OF LOAD. Duke Energy Ohio shows its queue beside the figure; nothing comes off. */
  var db2={minKw:900,maxKw:2700,text:'900 kW to 2,700 kW across this grid cell'};
  var duke=lay(sided('duke-ohio','Duke Energy Ohio',{id:'',ledgerId:'duke-ohio:@39.228,-84.388',substation:'DEER PARK',publishedKw:900,queuedKw:null,basis:'storage',genKw:5400,loadKw:900,storageKw:900,band:db2,
    sides:{load:side(900,{band:db2,queuedKw:300,queue:'context'}),gen:gside(5400,{queuedKw:40,queue:'context'}),own:false}},{source:{addressResolved:false,grain:'grid-cell'}}));
  assert.equal(duke.row.nameplate,900);assert.equal(duke.row.queue,0,'shown beside, not taken off');assert.equal(duke.row.circuit.loadQueuedKw,300);assert.equal(duke.row.circuit.loadQueue,'context');
  assert.equal(duke.row.published.Load_Q,300,'a queue of load has its own name on the record');assert.equal(duke.row.published.Feeder_Q,40,'Feeder_Q is generation, as every reader takes it');
  assert.ok(JSON.stringify(duke.rd.circuit).length<700,'the fullest reading is still small: '+JSON.stringify(duke.rd.circuit).length+' bytes');
  /* charge and discharge (Rockland, United Illuminating): charging is the load side, with its own queue */
  var ui=lay(sided('ui','United Illuminating',{id:'3625',ledgerId:'ui:3625',publishedKw:0,queuedKw:null,basis:'storage',genKw:6297,loadKw:0,storageKw:0,sides:{load:side(0,{queuedKw:150,queue:'context'}),gen:gside(6297,{queuedKw:0,queue:'context'}),own:false}}));
  assert.equal(ui.row.nameplate,0,'no charging capacity is a figure');assert.equal(ui.row.circuit.sized,'load');assert.equal(ui.row.circuit.loadQueuedKw,150);assert.equal(ui.row.circuit.gen.leftKw,6297);assert.equal(ui.row.circuit.both,null);
  /* load only (PECO, LADWP): the figure already was the load side, and says so now */
  var peco=lay(sided('peco','PECO',{id:'',name:'152E6H7',ledgerId:'peco:152E6H7',publishedKw:3900,queuedKw:null,basis:'load',loadKw:3900,sides:{load:side(3900),gen:null,own:false}}));
  assert.equal(peco.row.nameplate,3900);assert.equal(peco.row.circuit.sized,'load');assert.equal(peco.row.circuit.gen,null,'no generation side is published');assert.deepEqual(peco.row.published,{FEEDER:'',SS_N:'',EV_HC_kW:3900,BUFF_DIST:75});
  /* a circuit with no load figure, from a utility that publishes one: the door's own figure, and the row does not claim the load side */
  var genOnly=lay(sided('pepco','Pepco',{id:'9',ledgerId:'pepco:9',publishedKw:700,queuedKw:100,basis:'gen',genKw:700,sides:{load:null,gen:gside(700,{queuedKw:100,queue:'subtract'}),own:false}},{net:600}));
  assert.equal(genOnly.rd.circuit.ls,null,'asked, and no load side on this circuit');assert.equal(genOnly.row.nameplate,700);assert.equal(genOnly.row.queue,100);assert.equal(genOnly.row.circuit.sized,'');assert.equal(genOnly.row.circuit.loadPending,undefined);assert.equal(LC.unsized(genOnly.rd),false);
});

test('a side whose map did not answer is never "none published", and a stand-in map without the load side is asked again',function(){
  var gen=sided('pepco','Pepco',{id:'14859',ledgerId:'pepco:14859',publishedKw:3130,queuedKw:null,basis:'load',loadKw:3130,sides:{load:side(3130),gen:null,own:false}},{body:{sideUnanswered:true}});
  assert.equal(LC.storable(gen),false,'never kept');var g=lay(gen);
  assert.equal(g.rd.circuit.un,'gen');assert.equal('gs' in g.rd.circuit,false);assert.equal(g.row.nameplate,3130);assert.equal(g.row.circuit.sized,'load');assert.equal(g.row.circuit.gen,null);assert.equal(g.row.circuit.genUnanswered,true,'the card says its generation side did not answer');
  var load=sided('pepco','Pepco',{id:'14859',ledgerId:'pepco:14859',publishedKw:900,queuedKw:100,basis:'gen',genKw:900,sides:{load:null,gen:gside(900,{queuedKw:100,queue:'subtract'}),own:false}},{body:{sideUnanswered:true},net:800});
  assert.equal(LC.storable(load),false);var l=lay(load);
  assert.equal(l.rd.circuit.un,'load');assert.equal('ls' in l.rd.circuit,false);assert.equal(l.row.nameplate,900,'the door\'s own figure, for now');assert.equal(l.row.circuit.sized,'');assert.equal(l.row.circuit.loadPending,true);
  /* Eversource's legacy map carries no load side. Read because the navigator FAILED: pending, kept, and asked again. Read because the navigator has no parcel here: generation only, here. */
  function legacy(after){return sided('eversource-ma','Eversource (Massachusetts)',{id:'12-34',ledgerId:'eversource-ma:12-34',publishedKw:5000,queuedKw:null,basis:'gen',genKw:5000,sides:{load:null,gen:gside(5000),own:false}},
    {lat:42.4501,lng:-73.2454,source:{afterFailure:after,label:'Eversource (Massachusetts)\'s published hosting capacity, from the legacy circuit map'}});}
  var failed=lay(legacy(true));assert.equal(LC.storable(legacy(true)),true);assert.equal(failed.rd.circuit.un,'load');assert.equal(failed.row.circuit.loadPending,true);assert.equal(failed.row.circuit.sized,'');assert.equal(LC.unsized(failed.rd),true);
  var empty=lay(legacy(false));assert.equal(empty.rd.circuit.un,undefined);assert.equal(empty.rd.circuit.ls,null);assert.equal(empty.row.circuit.loadPending,undefined);assert.equal(LC.unsized(empty.rd),false);
});

test('a generation point alone is never a battery\'s size: the load question is asked beside it, and its distance is kept (JCP&L, 2027-01-02)',function(){
  function gen(c){return sided('jcpl','JCP&L',Object.assign({id:'',name:'nearest transformer point',ledgerId:'jcpl:@40.000,-74.000',publishedKw:5827,queuedKw:null,basis:'gen',genKw:5827,distanceM:45,sides:{load:null,gen:gside(5827),own:false}},c||{}),{source:{addressResolved:false,grain:'transformer-point',distanceM:45}});}
  function load(c){return sided('jcpl','JCP&L',Object.assign({id:'',name:'nearest transformer point',ledgerId:'jcpl:@40.000,-74.000',publishedKw:0,queuedKw:null,basis:'load',loadKw:0,distanceM:290,sides:{load:side(0),gen:null,own:false}},c||{}),{mode:'load',source:{addressResolved:false,grain:'transformer-point',distanceM:(c&&c.distanceM)||290}});}
  assert.equal(LC.asksLoad(gen()),true);assert.equal(LC.asksLoad(gen({id:'F1'})),false,'a named circuit with a blank load was read on both layers');
  assert.equal(LC.asksLoad(gen({basis:'storage',loadKw:1,sides:{load:side(1),gen:gside(5827),own:false}})),false,'both sides read: nothing to ask');
  var x=lay(gen(),load());
  assert.equal(x.row.nameplate,0,'it was 5,827');assert.equal(x.row.circuit.sized,'load');assert.equal(x.row.circuit.loadAtM,290);assert.equal(x.row.circuit.gen.kw,5827,'the generation side is kept beside it');assert.equal(LC.unsized(x.rd),false);assert.equal(LC.valid(x.rd),true);
  var near=lay(gen(),load({distanceM:47,publishedKw:900,loadKw:900,sides:{load:side(900),gen:null,own:false}}));assert.equal(near.row.nameplate,900);assert.equal(near.row.circuit.loadAtM,undefined,'the same place');
  var never=lay(gen());assert.equal(LC.unsized(never.rd),true,'not asked, or its map did not answer: asked again');assert.equal(never.row.circuit.loadPending,true,'and the card says so');
  var none=lay(gen(),load({publishedKw:null,loadKw:null,basis:null,sides:{load:null,gen:null,own:false}}));assert.equal(LC.unsized(none.rd),false,'asked, and there is none');assert.equal(none.row.circuit.sized,'');
  assert.equal(lay(gen(),load({ledgerId:'jcpl:other'})).row.circuit.sized,'','another place\'s load is never this one\'s');
});

test('FirstEnergy Ohio publishes the load side on a map of its own: the door is asked its load question beside, and the row stands on the load map\'s circuit',function(){
  var P={lat:41.0814,lng:-81.519};
  function batt(c){return sided('ohio-edison','Ohio Edison',c===null?null:Object.assign({id:'AETNA # COLLEGE',ledgerId:'ohio-edison:AETNA # COLLEGE',substation:'AETNA',publishedKw:160,queuedKw:610,basis:'storage',storageKw:160,distanceM:0,refreshed:'2026-12-18',
    sides:{load:null,gen:null,own:true}},c||{}),Object.assign({net:0,source:{addressResolved:false,grain:'grid-cell',distanceM:0}},P));}
  function loadMap(c,o){return sided('ohio-edison','Ohio Edison',c===null?null:Object.assign({id:'CARROLL # BEACON JOURNAL',ledgerId:'ohio-edison:CARROLL # BEACON JOURNAL',substation:'CARROLL',publishedKw:2780,queuedKw:0,basis:'load',loadKw:2780,distanceM:0,refreshed:'2026-12-18',
    sides:{load:side(2780,{queuedKw:0,queue:'subtract'}),gen:null,own:false}},c||{}),Object.assign({mode:'load',source:{addressResolved:false,grain:'grid-cell',distanceM:0}},P,o||{}));}
  assert.equal(LC.asksLoad(batt()),true);assert.equal(LC.asksLoad(batt(null)),true,'a battery map with nothing here: the load map may still have a figure');
  assert.equal(LC.asksLoad(sided('pepco','Pepco',{id:'1',ledgerId:'pepco:1',publishedKw:1,basis:'storage'})),false,'every other utility answers with its load side on the same reading');
  assert.equal(LC.asksLoad(Object.assign(batt(),{coverage:'unreachable'})),false,'an answer that is not kept is not worth a second lookup');
  /* 1. the two maps name different feeders (Akron): the row is the load map's circuit, the battery map's rides beside */
  var x=lay(batt(),loadMap());
  assert.deepEqual(x.rd.circuit.ls,{kw:2780,q:0,qm:'subtract',id:'CARROLL # BEACON JOURNAL',lid:'ohio-edison:CARROLL # BEACON JOURNAL',sub:'CARROLL',d:0,on:'2026-12-18',ar:0});assert.equal(x.rd.circuit.own,1);
  assert.equal(x.row.feederId,'ohio-edison:CARROLL # BEACON JOURNAL','the ledger is the wire the figure belongs to');assert.equal(x.row.sub,'CARROLL');assert.equal(x.row.nameplate,2780,'it was 160, less 610 queued: 0');assert.equal(x.row.queue,0);
  assert.equal(x.row.circuit.sized,'load');assert.equal(x.row.circuit.basis,'load');assert.equal(x.row.circuit.id,'CARROLL # BEACON JOURNAL');assert.equal(x.row.circuit.gen,null);
  assert.deepEqual(x.row.circuit.both,{kw:160,leftKw:0,queuedKw:610,queueNetted:false,other:true,id:'AETNA # COLLEGE',sub:'AETNA',name:''},'FirstEnergy\'s own battery figure, on the feeder its battery map names');
  assert.deepEqual(x.row.published,{FEEDER:'CARROLL # BEACON JOURNAL',SS_N:'CARROLL',BUFF_DIST:0,EV_HC_kW:2780,Load_Q:0},'nothing of the other feeder is on this circuit\'s record');
  assert.deepEqual(x.row.circuit.verify,['feeder'],'a grid cell\'s figure');assert.equal(LC.unsized(x.rd),false);
  /* 2. both maps name one feeder (Toledo), and load is waiting in the queue: FirstEnergy's rule takes a queue off, so it comes off the load side */
  var same={id:'DETROIT AVENUE # 1257DT',ledgerId:'ohio-edison:DETROIT AVENUE # 1257DT',substation:'DETROIT AVENUE'};
  var t=lay(sided('ohio-edison','Ohio Edison',Object.assign({publishedKw:1660,queuedKw:10,basis:'storage',storageKw:1660,sides:{load:null,gen:null,own:true}},same),Object.assign({net:1650,source:{addressResolved:false,grain:'grid-cell'}},P)),
    loadMap(Object.assign({publishedKw:5000,queuedKw:200,loadKw:5000,sides:{load:side(5000,{queuedKw:200,queue:'subtract'}),gen:null,own:false}},same),{net:4800}));
  assert.equal(t.row.feederId,'ohio-edison:DETROIT AVENUE # 1257DT');assert.equal(t.row.nameplate,5000);assert.equal(t.row.queue,200,'load in queue comes off the load side');assert.equal(t.row.circuit.basis,'storage');
  assert.equal(t.row.circuit.loadQueuedKw,200);assert.equal(t.row.circuit.loadQueue,'subtract');assert.deepEqual(t.row.circuit.both,{kw:1660,leftKw:1650,queuedKw:10,queueNetted:false});
  assert.deepEqual(t.row.published,{FEEDER:'DETROIT AVENUE # 1257DT',SS_N:'DETROIT AVENUE',BESS_HC:1660,Feeder_Q:10,BUFF_DIST:75,EV_HC_kW:5000,Load_Q:200});
  /* 3. only the load map has a figure here: the circuit is the load map's */
  var only=lay(batt(null),loadMap());
  assert.equal(only.rd.coverage,'read');assert.equal(only.rd.circuit.basis,'load');assert.equal(only.row.feederId,'ohio-edison:CARROLL # BEACON JOURNAL');assert.equal(only.row.nameplate,2780);assert.equal(only.row.circuit.sized,'load');assert.equal(only.row.circuit.both,null);assert.equal(LC.valid(only.rd),true);
  /* 4. only the battery map has one: the door's own figure, and the load map was asked (no figure there) */
  var none2=lay(batt(),loadMap(null));
  assert.equal(none2.rd.circuit.ls,null);assert.equal(none2.row.feederId,'ohio-edison:AETNA # COLLEGE');assert.equal(none2.row.nameplate,160);assert.equal(none2.row.queue,160);assert.equal(none2.row.circuit.sized,'');assert.equal(none2.row.circuit.loadPending,undefined);assert.equal(LC.unsized(none2.rd),false);
  /* 5. the load map did not answer: the battery map's figure for now, said to be waiting, and asked again */
  [null,Object.assign(loadMap(),{coverage:'unreachable',circuits:[],best:null}),undefined].forEach(function(la){var w=lay(batt(),la);
    assert.equal('ls' in w.rd.circuit,false);assert.equal(w.row.nameplate,160);assert.equal(w.row.circuit.sized,'');assert.equal(w.row.circuit.loadPending,true);assert.equal(LC.unsized(w.rd),true);});
  /* 6. neither map has a figure: asked once; a load map that did not answer leaves the listing to be asked again */
  var neither=LC.reading(batt(null),AT,loadMap(null));assert.equal(neither.circuit,null);assert.equal(neither.lm,1);assert.equal(LC.unsized(neither),false);assert.equal(LC.valid(neither),true);
  var half=LC.reading(batt(null),AT,null);assert.equal(half.circuit,null);assert.equal(half.lm,undefined);assert.equal(LC.unsized(half),true);
  /* 7. a load answer that is not this utility's, or not this point's, is no answer */
  var foreign=loadMap();foreign.utility={key:'cei',display:'The Illuminating Company'};assert.equal('ls' in LC.reading(batt(),AT,foreign).circuit,false);
  assert.equal('ls' in LC.reading(batt(),AT,loadMap(undefined,{lat:41.2})).circuit,false);
  /* 8. a load answer handed to a utility that is not asked one changes nothing */
  var pp=sided('pepco','Pepco',{id:'1',ledgerId:'pepco:1',publishedKw:500,basis:'storage',genKw:500,loadKw:900,storageKw:500,sides:{load:side(900),gen:gside(500),own:false}},P);
  assert.deepEqual(LC.reading(pp,AT,loadMap()).circuit,LC.reading(pp,AT).circuit);
});

test('a reading kept before the sides were: sized on the load side at once where that side is one figure, and read again where it is not',function(){
  function old(key,display,c,net){var a=sided(key,display,c,{net:net});delete a.circuits[0].sides;return lay(a);}
  /* Ameren Illinois: 500 kW of generation, 3,660 kW of load */
  var am=old('ameren-il','Ameren Illinois',{id:'K94601',ledgerId:'ameren-il:K94601',publishedKw:500,queuedKw:null,basis:'storage',genKw:500,loadKw:3660,storageKw:500});
  assert.equal('ls' in am.rd.circuit,false);assert.equal(am.row.nameplate,3660);assert.equal(am.row.queue,0);assert.equal(am.row.circuit.sized,'load');assert.deepEqual(am.row.circuit.gen,{kw:500,leftKw:500,queuedKw:null,queue:''});assert.equal(LC.unsized(am.rd),false,'nothing more to read');
  /* a utility that subtracts its queue: generation the smaller side (the door's net IS what is left on it) ... */
  var a=old('pepco','Pepco',{id:'1',ledgerId:'pepco:1',publishedKw:1000,queuedKw:400,basis:'storage',genKw:1000,loadKw:3000,storageKw:1000},600);
  assert.equal(a.row.nameplate,3000);assert.deepEqual(a.row.circuit.gen,{kw:1000,leftKw:600,queuedKw:400,queue:'subtract'});
  /* ... load the smaller side, the queue leaving more than it (the door subtracted nothing) ... */
  var c=old('pepco','Pepco',{id:'1',ledgerId:'pepco:1',publishedKw:3000,queuedKw:4000,queueNetted:true,basis:'storage',genKw:10000,loadKw:3000,storageKw:3000},3000);
  assert.equal(c.row.nameplate,3000);assert.equal(c.row.queue,0);assert.deepEqual(c.row.circuit.gen,{kw:10000,leftKw:6000,queuedKw:4000,queue:'subtract'});
  /* ... and a restriction that bound: the reading holds only the restricted figure, and the door's net is what is left */
  var r=old('ace','Atlantic City Electric',{id:'NJ0748',ledgerId:'ace:NJ0748',publishedKw:50,queuedKw:2438,queueNetted:true,basis:'storage',genKw:50,loadKw:5860,storageKw:50},50);
  assert.equal(r.row.nameplate,5860);assert.deepEqual(r.row.circuit.gen,{kw:50,leftKw:50,queuedKw:2438,queue:'subtract'},'never 50 less 2,438');
  var n=old('pseg','PSE&G',{id:'',ledgerId:'pseg:@1,2',publishedKw:1270,queuedKw:54,queueNetted:true,basis:'storage',genKw:4573,loadKw:1270,storageKw:1270},1270);
  assert.deepEqual(n.row.circuit.gen,{kw:4573,leftKw:4573,queuedKw:54,queue:'netted'});
  /* a figure that already was the load side: itself, with its own range (LADWP) */
  var la=old('ladwp','LADWP',{id:'',name:'DS-1',ledgerId:'ladwp:DS-1',publishedKw:7500,queuedKw:null,basis:'load',loadKw:7500,band:{minKw:7500,maxKw:null,text:'>7500'}});
  assert.equal(la.row.nameplate,7500);assert.equal(la.row.circuit.sized,'load');assert.deepEqual(la.row.circuit.band,{lo:7500,hi:null,t:'>7500'});assert.equal(la.row.circuit.gen,null);
  /* BGE's load side may be a range this reading does not hold (generation was the smaller side): the door's figure, said to be waiting, read again */
  var b=old('bge','BGE',{id:'',name:'T1',ledgerId:'bge:T1',publishedKw:1000,queuedKw:null,basis:'storage',genKw:1000,loadKw:1909,storageKw:1000});
  assert.equal(b.row.nameplate,1000);assert.equal(b.row.circuit.sized,'');assert.equal(b.row.circuit.loadPending,true);assert.equal(LC.unsized(b.rd),true);
  /* ... but where its figure already was the load side, there is nothing more to learn */
  var b2=old('jcpl','JCP&L',{id:'',ledgerId:'jcpl:@1,2',publishedKw:0,queuedKw:null,basis:'load',loadKw:0,band:{minKw:0,maxKw:100,text:'Less than 100 kW AC'}});
  assert.equal(b2.row.circuit.sized,'load');assert.deepEqual(b2.row.circuit.band,{lo:0,hi:100,t:'Less than 100 kW AC'});assert.equal(LC.unsized(b2.rd),false);
  /* the background pass comes back for exactly those, a day after they were taken */
  var now=Date.parse('2026-12-31T12:00:00Z');
  function row2(id,st){return {id:id,lat:39.7029,lon:-75.1118,state:st,geocode:{status:'matched'}};}
  function at(rd,when){return Object.assign({},rd,{at:when});}
  var due=LC.due([row2('bge-old','MD'),row2('bge-today','MD'),row2('pepco-old','MD'),row2('bge-whole','MD')],
    {'bge-old':at(b.rd,'2026-12-29T10:00:00.000Z'),'bge-today':at(b.rd,'2026-12-31T08:00:00.000Z'),'pepco-old':at(a.rd,'2026-12-29T10:00:00.000Z'),
     'bge-whole':at(lay(sided('bge','BGE',{id:'',name:'T1',ledgerId:'bge:T1',publishedKw:1000,queuedKw:null,basis:'storage',genKw:1000,loadKw:1909,storageKw:1000,sides:{load:side(1909),gen:gside(1000),own:false}})).rd,'2026-12-29T10:00:00.000Z')},now);
  assert.deepEqual(due.map(function(x){return x.id;}),['bge-old'],'a reading that cannot be sized on the load side yet is read again; one that can, and one read today, wait');
});

test('the background pass reads only states whose wired utilities are all on the allowlist, and comes back to what is stale or unanswered',function(){
  var states=LC.bulkStates();['DC','DE','IN','MD','MI','NC','NJ','OH','PA','VA'].forEach(function(st){assert.ok(states.indexOf(st)>=0,st+': every wired map there is on the allowlist');});
  /* 2026-12-10: BGE, PECO and Dominion are read, on the owner's decision */
  ['bge','peco','dominion'].forEach(function(k){assert.ok(LC.BULK.indexOf(k)>=0,k);});
  ['WV','KY','TN'].forEach(function(st){assert.ok(states.indexOf(st)>=0,st+': no map is wired there, so the door only names the utility and says it publishes none');});
  ['IL','CA','CT','MA'].forEach(function(st){assert.equal(states.indexOf(st),-1,st+' has a wired utility that is not read in bulk');});
  assert.equal(states.indexOf('NY'),-1,'a state the registry does not know is not read');
  ['ameren-il','comed','sce','sdge','pge'].forEach(function(k){assert.equal(LC.BULK.indexOf(k),-1,k+' is never read in bulk');});
  LC.BULK.forEach(function(k){var e=HS.byKey(k);assert.ok(e&&e.status==='verified'&&e.cache!==false,k+' is a wired utility whose figures may be kept');});
  var now=Date.parse('2026-12-09T12:00:00Z');
  function r(id,st,extra){return Object.assign({id:id,lat:39.084,lon:-77.153,state:st,geocode:{status:'matched'}},extra||{});}
  var rows=[r('a','MD'),r('b','CA'),r('c','IL'),r('d','MD',{geocode:{status:'approximate'}}),r('e','MD',{lat:null}),r('f','NJ',{circuit:{attempted:true,status:'attributed'}}),r('g','DE'),r('h','MD'),r('i','MD'),r('j','MD')];
  var fresh=LC.reading(read(39.084,-77.153),'2026-12-01T00:00:00.000Z'),old=LC.reading(read(39.084,-77.153),'2026-10-01T00:00:00.000Z');
  var reads={g:fresh,h:old,i:LC.missed(39.084,-77.153,'2026-12-09T06:00:00.000Z'),j:LC.missed(39.084,-77.153,'2026-12-07T06:00:00.000Z')};
  assert.deepEqual(LC.due(rows,reads,now).map(function(x){return x.id;}),['a','h','j'],'California and Illinois are not its states; an area centre is not an address; a fresh reading and this morning\'s miss wait');
  /* `cache: false` bars keeping what a utility's map said, not an answer that only names a utility whose map is not wired */
  assert.equal(LC.storable({coverage:'not-wired',utility:{key:'choptank'},territory:{}}),true,'a utility named, nothing taken from its map: kept, so the dot can say so');
  assert.equal(LC.storable({coverage:'read',utility:{key:'sdge'},circuits:[{}],territory:{}}),false,'a figure from a map that may not be kept is never kept');
  assert.equal(LC.storable({coverage:'read',utility:{key:'bge'},source:{key:'bge'},circuits:[{}],territory:{}}),true,'BGE\'s reading is kept, as every utility on the list is');
  assert.equal(LC.storable({coverage:'none-here',utility:{key:'sdge'},source:{key:'sdge'},territory:{}}),false,'nor anything a wired map that may not be kept answered');
  /* an answer with no figure is only as good as the registry that gave it: where maps are wired it is asked again when the registry changes */
  var blank=LC.reading(none(39.084,-77.153),'2026-12-09T08:00:00.000Z'),stale=Object.assign({},blank,{hs:'2026-12-09.2'}),untagged=Object.assign({},blank);delete untagged.hs;
  assert.equal(blank.hs,LC.REG);assert.ok(LC.REG&&HS.VERSION.indexOf(LC.REG)>=0,'a reading carries the registry it was taken under');
  var rows2=[r('k','MD'),r('l','MD'),r('m','MD'),r('n','GA'),r('o','MD'),r('p','MD'),r('q','MD'),r('w','WV')];
  /* 2026-12-10: a figure worked out by a rule the registry has since corrected (HS.REREAD: Pepco, Delmarva and ACE, whose queue came off the wrong side) is asked again; any other figure is kept its thirty days */
  var figure=Object.assign({},fresh),old=function(key,hs){return Object.assign({},figure,{utilityKey:key,hs:hs});};
  assert.ok(HS.REREAD.pepco&&HS.REREAD.delmarva&&HS.REREAD.ace&&!HS.REREAD.comed&&!HS.REREAD['potomac-edison']);
  assert.deepEqual(LC.due(rows2,{k:blank,l:stale,m:untagged,n:stale,o:old('potomac-edison','2026-12-09.2'),p:old('pepco','2026-12-09.4'),q:old('pepco',HS.REREAD.pepco),w:stale},now).map(function(x){return x.id;}),['l','m','p','w'],
    'this registry\'s answer waits; an older registry\'s is asked again in Maryland, where maps are wired, and in West Virginia, where a transmission station is read beside the answer (2026-12-10); not in Georgia, where nothing is; a figure is kept its thirty days, unless its rule was corrected since');
  assert.ok(LC.signature().indexOf(LC.REG)>=0,'and a finished set is walked again when the registry changes');
});

test('readings are kept in their own small documents, per set, and a foreign or forged document is ignored',async function(){
  var db=fakeDB(),a=LC.reading(read(39.084,-77.153),'2026-12-09T10:00:00.000Z'),b=LC.reading(none(39.3,-75.6),'2026-12-09T10:01:00.000Z');
  assert.equal(await LC.save(db,'example.com','voltus-md','crexi:1',a),true);
  assert.equal(await LC.saveMany(db,'example.com','voltus-md',{'crexi:2':b,'crexi:bad':{v:1}}),1,'only a valid reading is kept');
  var got=await LC.load(db,'example.com','voltus-md');assert.deepEqual(Object.keys(got).sort(),['crexi:1','crexi:2']);
  assert.deepEqual(Object.keys(await LC.load(db,'example.com','')),[],'another set holds none of them');
  assert.ok(db.writes.every(function(p){return /^toolData\/example\.com\/tools\/sitefinderReads__voltus-md_\d$/.test(p);}),'only the readings documents are written');
  db.docs.set('toolData/example.com/tools/'+LC.docId('',0),{kind:LC.KIND,orgId:'other.com',set:'',reads:{'crexi:9':a}});
  db.docs.set('toolData/example.com/tools/'+LC.docId('',1),{kind:'something-else',orgId:'example.com',set:'',reads:{'crexi:9':a}});
  assert.deepEqual(Object.keys(await LC.load(db,'example.com','')),[]);
  /* the store has more documents than it had: a reading kept under the old count is still read, and the newer copy wins */
  assert.equal(LC.SHARDS,16);assert.ok(LC.SHARDS*LC.MAX_PER_SHARD>15160,'Ohio\'s 15,160 listings fit a set');
  var mover=null;for(var q=0;q<400&&!mover;q++){if(LC.shard('m'+q)>=8)mover='m'+q;}
  var oldDoc='toolData/example.com/tools/'+LC.docId('grown',LC.shard(mover)-8),was=LC.reading(read(39.084,-77.153),'2026-12-01T00:00:00.000Z'),o1={};o1[mover]=was;
  db.docs.set(oldDoc,{kind:LC.KIND,orgId:'example.com',set:'grown',reads:o1});
  assert.equal((await LC.load(db,'example.com','grown'))[mover].at,'2026-12-01T00:00:00.000Z','kept where the old count put it, and still read');
  await LC.save(db,'example.com','grown',mover,LC.reading(read(39.084,-77.153),'2026-12-09T00:00:00.000Z'));
  assert.equal((await LC.load(db,'example.com','grown'))[mover].at,'2026-12-09T00:00:00.000Z','the newer copy wins');
  /* a reading is kept as one packed value (two indexed leaves, not twenty-six: Firestore allows a document 40,000 index entries) */
  var packed=db.docs.get('toolData/example.com/tools/'+LC.docId('grown',LC.shard(mover))).reads[mover];
  assert.deepEqual(Object.keys(packed).sort(),['at','j']);assert.equal(packed.at,'2026-12-09T00:00:00.000Z');assert.equal(JSON.parse(packed.j).circuit.publishedKw,(await LC.load(db,'example.com','grown'))[mover].circuit.publishedKw);
  /* past the cap the oldest go */
  var many={},n=LC.MAX_PER_SHARD+5,first=null;
  for(var i=0,k=0;k<n;i++){var id='x'+i;if(LC.shard(id)!==0)continue;if(!first)first=id;many[id]=LC.reading(read(39.084,-77.153),new Date(Date.UTC(2026,0,1)+k*60000).toISOString());k++;}
  await LC.saveMany(db,'example.com','big',many);
  var held=db.docs.get('toolData/example.com/tools/'+LC.docId('big',0)).reads;
  assert.equal(Object.keys(held).length,LC.MAX_PER_SHARD);assert.equal(held[first],undefined,'the oldest reading went');
  /* THE HASH IS EVEN (2026-12-10). It lost its low bits in a floating-point product: a third of every set went to document 0
     and a third to document 8, Ohio's 15,161 listings put 3,414 in a document of 1,800, the set never finished and the sets
     behind it (Pennsylvania, Tennessee, Virginia, West Virginia) were never read. */
  var spread=[],big=0,small=1e9;for(var s0=0;s0<LC.SHARDS;s0++)spread.push(0);
  for(var c0=0;c0<15161;c0++)spread[LC.shard((c0%3?'crexi:':'crexi:lease-')+(1200000+c0*53))]++;
  spread.forEach(function(x){if(x>big)big=x;if(x<small)small=x;});
  assert.ok(big<1150&&small>750,'15,161 listings are about 950 a document, every document: '+spread.join(','));
  assert.ok(big<LC.MAX_PER_SHARD,'so Ohio fits, and its pass finishes');
  /* and a document is kept under what Firestore holds, whatever the count: a refused write would stop the set for good */
  var fat={},pad=new Array(2400).join('x');
  for(var f0=0,g0=0;g0<600;f0++){var fid='f'+f0;if(LC.shard(fid)!==1)continue;var fr=LC.reading(read(39.084,-77.153),new Date(Date.UTC(2026,1,1)+g0*60000).toISOString());fr.circuit.sub=pad;fat[fid]=fr;g0++;}
  await LC.saveMany(db,'example.com','fat',fat);
  var fheld=db.docs.get('toolData/example.com/tools/'+LC.docId('fat',1)).reads,fbytes=0;
  Object.keys(fheld).forEach(function(k){fbytes+=k.length+fheld[k].at.length+fheld[k].j.length+8;});
  assert.ok(fbytes<1000000&&Object.keys(fheld).length<600&&Object.keys(fheld).length>300,'the oldest went until the document fits: '+Object.keys(fheld).length+' readings, '+fbytes+' bytes');
});

/* api/site-catalog.js with the door replaced. */
function endpoint(db,door,ctx){
  var caller={orgId:'example.com',uid:'u1',staff:false},admin=false,gate={ok:true,limited:[]},asked=[];
  var A={httpError:(s,m)=>Object.assign(Error(m),{status:s}),handler:f=>f,safeOrg:s=>/^[a-z.]+$/.test(s)?s:'',clientAdmin:async()=>admin,authenticate:async()=>caller,canActInOrg:async(c,o)=>c.orgId===o,db:()=>db};
  var box={module:{exports:{}},require:function(n){
    if(n==='./_lib/admin')return A;
    if(n==='./site-score')return {_helpers:{entitle:async()=>{}}};
    if(n==='./_lib/listing-circuit')return LC;
    if(n==='../omega-iso-market.js')return require('../omega-iso-market.js');
    if(n==='./_lib/listing-context')return LX;
    if(n==='./_lib/portfolio/grid-screen')return G;
    if(n==='./_lib/site-water'||n==='./network-proximity')throw Error('the live '+n+' is never used here');
    if(n==='./_lib/utility-attribution')return U;
    if(n==='./_lib/circuit-attribution')return require('../api/_lib/circuit-attribution');
    if(n==='./_lib/comed-service')return require('../api/_lib/comed-service');
    if(n==='./_lib/parcel-locate')return require('../api/_lib/parcel-locate');
    if(n==='./_lib/geocode-listings')return require('../api/_lib/geocode-listings');
    if(n==='./hosting-capacity')return {_helpers:{MODULES:['sitefinder'],PER_MINUTE:30,liveFetchJson:function(){throw Error('the live transport is never used here');},
      run:async function(input){asked.push([input.lat,input.lng,input.mode]);var a=door(input.lat,input.lng,input.mode);if(a instanceof Error)throw a;return a;}}};
    if(n==='./_lib/package-access')return {withCaller:async function(c,mods){assert.deepEqual(Array.from(mods),['sitefinder']);if(!gate.ok)throw Object.assign(Error('Not on your plan'),{status:403});}};
    if(n==='./_lib/embed')return {rateLimit:function(key,per){gate.limited.push([key,per]);}};
    return C;
  },Date,Number,Object,Array,console};
  vm.runInNewContext(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),box);
  var api=box.module.exports,res={setHeader:function(){}};
  return {H:api._helpers,asked:asked,gate:gate,caller:caller,setAdmin:function(v){admin=v;},post:function(body){return api({method:'POST',token:'t',body:Object.assign({orgId:'example.com'},body)},res);}};
}
function row(n,st,lat,lon,extra){return Object.assign({id:'crexi:'+n,addr:n+' Main St',city:'Town',state:st,zip:'20850',fullAddress:n+' Main St, Town, '+st+' 20850',lat:lat,lon:lon,
  listed:{url:'https://www.crexi.com/properties/'+n+'/x',askPrice:null},geocode:{status:'matched',source:'Crexi listing'}},extra||{});}
async function seed(db){
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'md',set:'voltus-md',label:'Maryland',network:'Voltus Battery Network'},
    rows:[row(1,'MD',39.084,-77.153),row(2,'MD',39.2,-77.2),row(3,'MD',39.3,-77.3,{geocode:{status:'approximate',area:'20850',accuracy:'ZIP centre'}}),row(4,'MD',null,null,{geocode:{status:'unmatched'}})]});
}

test('opening a listing asks its own utility once, under the door\'s gate, and the listing keeps the answer for the pins, the search and the export',async function(){
  var db=fakeDB();await seed(db);
  var h=endpoint(db,function(lat,lng){return lat===39.2?none(lat,lng):read(lat,lng,{kw:3130,net:2900,queued:230});});
  /* before: a dot with no circuit, a row with none */
  var before=await h.post({action:'pins',set:'voltus-md'});assert.equal(JSON.stringify(before.pins[0]),JSON.stringify(['crexi:1',39.084,-77.153,0,null,0,0,4,1,0,0,0,null]));
  var d=await h.post({action:'circuit',set:'voltus-md',id:'crexi:1'});
  assert.deepEqual(h.asked,[[39.084,-77.153,'storage']],'one lookup, at the listing\'s own point');
  assert.deepEqual(h.gate.limited,[['hosting:u1',30]],'the person\'s own thirty a minute at the door');
  assert.equal(d.stored,true);assert.equal(d.answer.coverage,'read');assert.equal(d.fields.feederId,'pepco:14859');assert.equal(d.fields.nameplate,3130);assert.equal(d.fields.queue,230);assert.equal(d.fields.circuit.utility,'Pepco');assert.equal(d.fields.published.FEEDER,'14859');assert.equal(d.fields.published.BESS_HC,3130);
  var pins=await h.post({action:'pins',set:'voltus-md'});
  assert.equal(JSON.stringify(pins.pins[0]),JSON.stringify(['crexi:1',39.084,-77.153,0,2900,0,2,4,1,1,2,0,null]),'the dot carries what is left, that its own utility said so, and the market that utility is in (Pepco: PJM)');
  var one=(await h.post({set:'voltus-md',id:'crexi:1'})).rows[0];assert.equal(one.feederId,'pepco:14859');assert.equal(one.published.FEEDER,'14859');assert.equal(one.circuit.national,true);assert.equal(one.utility.name,'Pepco');
  assert.equal((await h.post({set:'voltus-md',minKw:2000})).total,1,'the minimum-kW filter finds it');
  var sheet=await h.post({action:'export',set:'voltus-md'}),x=sheet.rows[0],col=function(n){return x[sheet.columns.indexOf(n)];};
  assert.equal(col('Utility'),'Pepco');assert.equal(col('Circuit'),'pepco:14859');assert.equal(col('Published hosting capacity kW'),3130);assert.equal(col('Available kW'),2900);
  assert.equal(col('Capacity read'),'at the address, direct from the utility','the export says a confirmed figure is one (2026-12-10)');
  assert.equal(LC.verifyText(['feeder','range']),'a grid cell or line section, not a feeder confirmed at the address; the low end of a published range');assert.equal(LC.verifyText([]),'');
  /* the catalogue itself was never rewritten */
  assert.equal((await h.H.catalog(db,'example.com','voltus-md')).rows[0].feederId,'','a reading is laid over the rows, never published into them');
  /* a utility that publishes nothing: named, kept, no figure */
  var n=await h.post({action:'circuit',set:'voltus-md',id:'crexi:2'});assert.equal(n.stored,true);assert.equal(n.fields.circuit.status,'none');assert.equal(n.fields.utility.name,'Town of Smyrna');
  assert.equal(JSON.stringify((await h.post({action:'pins',set:'voltus-md'})).pins[1]),JSON.stringify(['crexi:2',39.2,-77.2,0,null,0,1,4,1,1,0,0,null]),'asked, none published: no figure, never 0');
  /* refusals */
  await assert.rejects(h.post({action:'circuit',set:'voltus-md',id:'crexi:3'}),{status:409},'an area-centre pin is somebody else\'s circuit');
  await assert.rejects(h.post({action:'circuit',set:'voltus-md',id:'crexi:4'}),{status:409},'no location, no point to ask about');
  await assert.rejects(h.post({action:'circuit',set:'voltus-md',id:'crexi:nope'}),{status:404});
  await assert.rejects(h.post({action:'circuit'}),{status:400},'an id or a point');
  await assert.rejects(h.post({action:'circuit',lat:95,lng:0}),{status:400});
  var asks=h.asked.length;h.gate.ok=false;
  await assert.rejects(h.post({action:'circuit',set:'voltus-md',id:'crexi:1'}),{status:403},'the door\'s plan gate is this action\'s gate');
  assert.equal(h.asked.length,asks,'refused before the utility is asked');h.gate.ok=true;
  /* a bare point (a searched address) is answered and nothing is kept */
  var writes=db.writes.length,pt=await h.post({action:'circuit',lat:38.9,lng:-77.03});
  assert.equal(pt.stored,false);assert.equal(pt.fields.feederId,'pepco:14859');assert.equal(db.writes.length,writes);
});

test('a map that did not answer is never kept: the listing still reads "not read yet"',async function(){
  var db=fakeDB();await seed(db);
  var h=endpoint(db,function(lat,lng){return down(lat,lng);});
  var d=await h.post({action:'circuit',set:'voltus-md',id:'crexi:1'});
  assert.equal(d.stored,false);assert.equal(d.fields,null);assert.equal(d.answer.coverage,'unreachable');
  assert.equal((await h.post({action:'pins',set:'voltus-md'})).pins[0][6],0);
});

test('FirstEnergy Ohio through the catalogue: the card and the background pass ask the door twice for its listings and once for any other, and come back when the load map did not answer',async function(){
  var db=fakeDB();
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'oh',set:'voltus-oh',label:'Ohio',network:'Voltus Battery Network'},
    rows:[row(1,'OH',41.0814,-81.519),row(2,'OH',41.4048,-81.7229),row(3,'OH',39.228,-84.388),row(4,'OH',41.6639,-83.5552)]});
  var loadDown=false;
  function fe(lat,lng,mode){
    var src={addressResolved:false,grain:'grid-cell',distanceM:0};
    if(mode==='load'){
      if(loadDown&&lat===41.4048)return Error('the load map timed out');
      if(lat===41.6639)return sided('ohio-edison','Ohio Edison',null,{lat:lat,lng:lng,mode:'load'});
      return sided('ohio-edison','Ohio Edison',{id:'CARROLL # BEACON JOURNAL',ledgerId:'ohio-edison:CARROLL # BEACON JOURNAL',substation:'CARROLL',publishedKw:2780,queuedKw:80,basis:'load',loadKw:2780,distanceM:0,refreshed:'2026-12-18',
        sides:{load:side(2780,{queuedKw:80,queue:'subtract'}),gen:null,own:false}},{lat:lat,lng:lng,mode:'load',net:2700,source:src});}
    if(lat===41.6639)return sided('ohio-edison','Ohio Edison',null,{lat:lat,lng:lng});
    return sided('ohio-edison','Ohio Edison',{id:'AETNA # COLLEGE',ledgerId:'ohio-edison:AETNA # COLLEGE',substation:'AETNA',publishedKw:160,queuedKw:610,basis:'storage',storageKw:160,distanceM:0,refreshed:'2026-12-18',sides:{load:null,gen:null,own:true}},{lat:lat,lng:lng,net:0,source:src});}
  var h=endpoint(db,function(lat,lng,mode){
    if(lat===39.228){assert.equal(mode,'storage','Duke Energy Ohio answers a battery question with its load side on it');
      return sided('duke-ohio','Duke Energy Ohio',{id:'',ledgerId:'duke-ohio:@39.228,-84.388',substation:'DEER PARK',publishedKw:900,queuedKw:null,basis:'storage',genKw:5400,loadKw:900,storageKw:900,sides:{load:side(900,{queuedKw:300,queue:'context'}),gen:gside(5400),own:false}},{lat:lat,lng:lng});}
    return fe(lat,lng,mode);});
  /* the card */
  var d=await h.post({action:'circuit',set:'voltus-oh',id:'crexi:1'});
  assert.deepEqual(h.asked,[[41.0814,-81.519,'storage'],[41.0814,-81.519,'load']],'the battery map, then the load map, at the listing\'s own point');
  assert.deepEqual(h.gate.limited,[['hosting:u1',30]],'one gate, one count against the person\'s thirty a minute');
  assert.equal(d.stored,true);assert.equal(d.fields.feederId,'ohio-edison:CARROLL # BEACON JOURNAL');assert.equal(d.fields.nameplate,2780);assert.equal(d.fields.queue,80,'load in queue, off the load side');
  assert.equal(d.fields.circuit.sized,'load');assert.equal(d.fields.circuit.both.other,true);assert.equal(d.fields.circuit.both.id,'AETNA # COLLEGE');assert.equal(d.answer.mode,'storage','the answer handed to the page is still the battery answer');
  var pin=(await h.post({action:'pins',set:'voltus-oh'})).pins[0];
  assert.equal(pin[4],2700,'what is left of the load side: it was 0');assert.equal(pin[6],2);assert.equal(pin[9],1);assert.equal(pin[13],0);assert.equal(pin[14],null);assert.equal(pin[15],1,'the pin says its figure is the load side');assert.equal(pin[16],null,'no generation figure on this circuit');
  var sheet=await h.post({action:'export',set:'voltus-oh'}),x=sheet.rows[0],col=function(n){return x[sheet.columns.indexOf(n)];};
  assert.equal(col('Circuit'),'ohio-edison:CARROLL # BEACON JOURNAL');assert.equal(col('Published hosting capacity kW'),2780);assert.equal(col('Available kW'),2700);assert.equal(col('Queued kW'),'','Queued kW is generation; none is published on this circuit');
  assert.match(col('Capacity read'),/load capacity, generation side not published; 80 kW of load in queue, taken off the capacity; the utility's own battery figure, both ways, 160 kW on AETNA # COLLEGE$/);
  assert.doesNotMatch(col('Capacity read'),/net load|net generation/,'"net" is ComEd\'s word');
  /* the background pass: the two listings not read yet, FirstEnergy's twice and Duke's once */
  loadDown=true;h.asked.length=0;
  var pass=await h.H.readListings(db,'example.com',{set:'voltus-oh',budgetMs:5000,concurrency:1});
  assert.deepEqual(h.asked,[[41.4048,-81.7229,'storage'],[41.4048,-81.7229,'load'],[39.228,-84.388,'storage'],[41.6639,-83.5552,'storage'],[41.6639,-83.5552,'load']]);
  assert.equal(pass.asked,3);assert.equal(pass.read,2);assert.equal(pass.none,1);assert.equal(pass.failed,0,'a load map that did not answer does not lose the battery map\'s figure');assert.equal(pass.done,true);
  var rows=(await h.post({set:'voltus-oh'})).rows,by={};rows.forEach(function(r){by[r.id]=r;});
  assert.equal(by['crexi:2'].nameplate,160);assert.equal(by['crexi:2'].circuit.sized,'');assert.equal(by['crexi:2'].circuit.loadPending,true,'the battery map\'s figure, said to be waiting for the load map');
  assert.equal(by['crexi:3'].nameplate,900);assert.equal(by['crexi:3'].circuit.sized,'load');assert.equal(by['crexi:3'].circuit.loadQueuedKw,300);assert.equal(by['crexi:3'].queue,0);
  assert.equal(by['crexi:4'].circuit.status,'none','neither map has a figure here');
  var m=db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-oh');assert.equal(m.readsDone,true);assert.equal(m.readsWaiting,1,'one listing\'s load map has still to answer');assert.equal(m.readsFor,LC.signature());
  /* not again today; tomorrow, when the load map answers, the listing moves onto the load map's circuit */
  h.asked.length=0;assert.equal((await h.H.readListings(db,'example.com',{set:'voltus-oh',budgetMs:5000})).asked,0);
  var held=await LC.load(db,'example.com','voltus-oh');held['crexi:2'].at=new Date(Date.now()-2*86400000).toISOString();await LC.saveMany(db,'example.com','voltus-oh',{'crexi:2':held['crexi:2']});
  loadDown=false;var again=await h.H.readListings(db,'example.com',{set:'voltus-oh',budgetMs:5000});
  assert.deepEqual(h.asked,[[41.4048,-81.7229,'storage'],[41.4048,-81.7229,'load']]);assert.equal(again.read,1);
  var moved=(await h.post({set:'voltus-oh',id:'crexi:2'})).rows[0];assert.equal(moved.feederId,'ohio-edison:CARROLL # BEACON JOURNAL');assert.equal(moved.nameplate,2780);assert.equal(moved.circuit.sized,'load');
  assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-oh').readsWaiting,0);
});

test('the background pass reads every due listing the same way, moves past a map that did not answer, and marks nothing when nothing answers',async function(){
  var db=fakeDB();
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'md',set:'voltus-md',label:'Maryland',network:'Voltus Battery Network'},
    rows:[row(1,'MD',39.084,-77.153),row(2,'MD',39.2,-77.2),row(5,'MD',39.5,-77.5),row(3,'MD',39.3,-77.3,{geocode:{status:'approximate',area:'20850',accuracy:'ZIP centre'}})]});
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'ca',set:'voltus-ca',label:'California',network:'Voltus Battery Network'},rows:[row(7,'CA',34.05,-118.24)]});
  var mode='mixed',h=endpoint(db,function(lat,lng){return mode==='down'||lat===39.5?down(lat,lng):lat===39.2?none(lat,lng):read(lat,lng);});
  /* nothing answers: stopped, nothing written */
  mode='down';var w=db.writes.length,dead=await h.H.readListings(db,'example.com',{set:'voltus-md',budgetMs:5000,concurrency:1});
  assert.equal(dead.kept,0);assert.equal(dead.done,false);assert.equal(dead.failed,3);assert.equal(db.writes.length,w,'a dead afternoon at the map server writes nothing');
  mode='mixed';var pass=await h.H.readListings(db,'example.com',{set:'voltus-md',budgetMs:5000,concurrency:2});
  assert.equal(pass.asked,3,'the area-centre listing is never asked');assert.equal(pass.read,1);assert.equal(pass.none,1);assert.equal(pass.failed,1);assert.equal(pass.done,true);
  var m=db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-md');assert.equal(m.readsDone,true);assert.equal(m.readsWaiting,1,'one listing\'s map has still to answer');
  var pins=(await h.H.pinsAnswer(db,'example.com','voltus-md')).pins;
  assert.equal(pins[0][4],3130);assert.equal(pins[0][6],2);assert.equal(pins[1][6],1);assert.equal(pins[2][6],0,'the unanswered listing still reads not read yet');
  var again=await h.H.readListings(db,'example.com',{set:'voltus-md',budgetMs:5000});assert.equal(again.asked,0,'nothing is asked twice inside its window');
  /* California is not a state this pass reads: walked once, nothing asked */
  var asks=h.asked.length,oh=await h.H.readListings(db,'example.com',{set:'voltus-ca',budgetMs:5000});
  assert.equal(oh.asked,0);assert.equal(oh.done,true);assert.equal(h.asked.length,asks);
  /* the worker does not wait for ComEd's pass (circuitsDone was never set here), and returns to a set whose map has still to answer after a day */
  m=db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-md');assert.equal(m.circuitsDone,undefined);assert.equal(await h.H.nextCatalogueToRead(db),null,'read today');
  m.readsAt=new Date(Date.now()-2*86400000).toISOString();assert.equal(await h.H.nextCatalogueToRead(db),'example.com','a listing is waiting on its map: back in a day');
  m.readsWaiting=0;assert.equal(await h.H.nextCatalogueToRead(db),null,'nothing waiting: back in '+LC.REFRESH_DAYS+' days');
});

test('every listing outside Illinois is named by the utility pass, and a set finished under the earlier version is walked again',async function(){
  function r(id,st,extra){return Object.assign({id:id,lat:39.9,lon:-82.9,state:st,geocode:{status:'matched'}},extra||{});}
  var rows=[r('oh','OH'),r('il','IL'),r('il2','IL',{circuit:{attempted:true,status:'none'}}),r('blank',''),r('pa','PA',{utility:{attempted:true,name:'PPL'}}),r('zip','OH',{geocode:{status:'approximate'}})];
  assert.deepEqual(U.candidates(rows).map(function(x){return x.id;}),['oh','il2'],'another state needs no ComEd attempt first; Illinois still waits for ComEd\'s pass; a row with no state is not guessed');
  var db=fakeDB();await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'oh',set:'voltus-oh',label:'Ohio',network:'Voltus Battery Network'},rows:[row(7,'OH',39.96,-82.99)]});
  var h=endpoint(db,function(){return null;}),m=db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-oh');
  m.circuitsDone=true;m.utilitiesDone=true;
  assert.equal(await h.H.nextCatalogueToName(db),'example.com','finished when only Illinois rows were named');
  m.utilitiesLadder=U.VERSION;assert.equal(await h.H.nextCatalogueToName(db),null);
});

test('a workspace names its listings on the legend: an owner or administrator sets it, the pins and the search carry it',async function(){
  var db=fakeDB();await seed(db);var h=endpoint(db,function(){return null;});
  assert.equal((await h.post({action:'pins',set:'voltus-md'})).listingsLabel,'');
  await assert.rejects(h.post({action:'label',label:'PJM Listings'}),{status:403},'a member may not');
  h.setAdmin(true);
  await assert.rejects(h.post({action:'label',label:'<b>x</b>'}),{status:400});await assert.rejects(h.post({action:'label'}),{status:400});
  assert.equal((await h.post({action:'label',label:' PJM Listings '})).listingsLabel,'PJM Listings');
  assert.equal((await h.post({action:'pins',set:'voltus-md'})).listingsLabel,'PJM Listings');assert.equal((await h.post({set:'voltus-md'})).listingsLabel,'PJM Listings');
  assert.equal((await h.post({action:'pins',set:'voltus-md'})).sets.length,1,'the sets are still there');
  /* a forged word on the document is not echoed */
  db.docs.get('toolData/example.com/tools/sitefinderCatalogSets').listingsLabel='<script>';assert.equal((await h.post({action:'pins',set:'voltus-md'})).listingsLabel,'');
});

/* ── fiber and water on the card ─────────────────────────────────────── */
function feat(a,g){return {attributes:a,geometry:g};}
test('water at a point: the supplier, the flood zone and the nearest open water, and a service that did not answer is never "none"',async function(){
  var sys=W.systemOf({features:[feat({PWSID:'MD1',PWS_Name:'MONTGOMERY COUNTY WSSC',Population_Served_Count:1800000,Area_SqKM:2500}),
    feat({PWSID:'MD0150003',PWS_Name:'CITY OF ROCKVILLE',Population_Served_Count:52000,Service_Connections_Count:17500,Area_SqKM:27.9,Feature_Type:'GIS Shapefile',Detailed_Facility_Report:'https://echo.epa.gov/detailed-facility-report?fid=MD0150003&sys=SDWIS'})]});
  assert.equal(sys.status,'read');assert.equal(sys.name,'City of Rockville','the smallest mapped area is the supplier; EPA\'s capitals are set down');assert.equal(sys.pwsid,'MD0150003');assert.equal(sys.population,52000);
  assert.deepEqual(sys.others,['Montgomery County Wssc']);assert.match(sys.reportUrl,/^https:\/\/echo\.epa\.gov\//);
  assert.equal(W.systemOf({features:[feat({PWS_Name:'X',Detailed_Facility_Report:'javascript:alert(1)'})]}).reportUrl,'','only EPA\'s own address is a link');
  var none=W.systemOf({features:[]});assert.equal(none.status,'none');assert.match(none.note,/incomplete/,'no mapped system is not "no water"');
  assert.throws(function(){W.systemOf({error:{message:'Token Required'}});},/Token Required/);
  var x=W.floodOf({features:[feat({FLD_ZONE:'X',ZONE_SUBTY:'AREA OF MINIMAL FLOOD HAZARD',SFHA_TF:'F'}),feat({FLD_ZONE:'AE',ZONE_SUBTY:'',SFHA_TF:'T',DFIRM_ID:'24031C'})]});
  assert.equal(x.zone,'AE');assert.equal(x.sfha,true);assert.match(x.words,/1%-a-year floodplain/,'at an edge the floodplain wins');
  assert.match(W.floodOf({features:[feat({FLD_ZONE:'X',ZONE_SUBTY:'0.2 PCT ANNUAL CHANCE FLOOD HAZARD',SFHA_TF:'F'})]}).words,/500-year/);
  assert.match(W.floodOf({features:[feat({FLD_ZONE:'X',ZONE_SUBTY:'AREA OF MINIMAL FLOOD HAZARD',SFHA_TF:'F'})]}).words,/outside the mapped floodplain/);
  var un=W.floodOf({features:[]});assert.equal(un.status,'unmapped');assert.match(un.note,/not a finding of low risk/);
  /* a creek 0.001° of latitude north (111 m), an unnamed ditch nearer, a pipeline nearest of all (not surface water) */
  var su=W.surfaceOf({features:[feat({GNIS_NAME:'Mill Creek',FTYPE:460},{paths:[[[-77.01,39.001],[-76.99,39.001]]]}),feat({GNIS_NAME:null,FTYPE:336},{paths:[[[-77.01,39.0004],[-76.99,39.0004]]]}),
    feat({GNIS_NAME:'Aqueduct',FTYPE:428},{paths:[[[-77.01,39.0001],[-76.99,39.0001]]]})]},39,-77);
  assert.equal(su.status,'read');assert.equal(su.name,'');assert.equal(su.kind,'canal or ditch');assert.ok(Math.abs(su.distanceM-45)<3,String(su.distanceM));
  assert.equal(su.named.name,'Mill Creek');assert.ok(Math.abs(su.named.distanceM-111)<3);
  assert.equal(W.surfaceOf({features:[]},39,-77).status,'none');
  /* the reader: each service on its own; one that fails is "not read" and the answer is not whole */
  var asked=[],w=await W.read(39,-77,{fetchJson:async function(u){asked.push(u);if(/Water_System/.test(u))return {features:[feat({PWS_Name:'TOWN WATER',PWSID:'MD2'})]};if(/NFHL/.test(u))throw Error('timeout');return {features:[]};}});
  assert.equal(asked.length,5,'FEMA is asked three times before it is "not read"');assert.ok(asked.every(function(u){return /geometry=-77%2C39&/.test(u);}),'one point, three services');
  assert.equal(w.system.name,'Town Water');assert.equal(w.flood.status,'failed');assert.match(w.flood.note,/not read/);assert.equal(w.surface.status,'none');assert.equal(w.whole,false);
  /* a service that is slow once, or answers with an error body once, is asked again and read: short waits first */
  var tries={},waits=[],slow=await W.read(39,-77,{fetchJson:async function(u,o){var k=/Water_System/.test(u)?'epa':/NFHL/.test(u)?'fema':'usgs';tries[k]=(tries[k]||0)+1;if(k==='usgs')waits.push(o.timeoutMs);
    if(k==='usgs'&&tries[k]<3)throw Error('This operation was aborted');if(k==='fema'&&tries[k]===1)return {error:{message:'Service busy'}};
    return k==='epa'?{features:[feat({PWS_Name:'TOWN WATER',PWSID:'MD2'})]}:k==='fema'?{features:[feat({FLD_ZONE:'X',ZONE_SUBTY:'AREA OF MINIMAL FLOOD HAZARD',SFHA_TF:'F'})]}:{features:[feat({GNIS_NAME:'Mill Creek',FTYPE:460},{paths:[[[-77.01,39.001],[-76.99,39.001]]]})]};}});
  assert.deepEqual(tries,{epa:1,fema:2,usgs:3});assert.deepEqual(waits,[5000,6000,8000]);assert.equal(slow.whole,true);assert.equal(slow.flood.zone,'X');assert.equal(slow.surface.name,'Mill Creek');
  /* a crowded two kilometres: asked again nearer */
  var rings=[],crowded=await W.read(39,-77,{fetchJson:async function(u){if(!/nhd/.test(u))return {features:[]};rings.push(/distance=(\d+)/.exec(u)[1]);
    return rings.length===1?{exceededTransferLimit:true,features:[]}:{features:[feat({GNIS_NAME:'Near Run',FTYPE:460},{paths:[[[-77.01,39.001],[-76.99,39.001]]]})]};}});
  assert.deepEqual(rings,['2000','600']);assert.equal(crowded.surface.name,'Near Run');
});

function netAnswer(){return {status:200,body:{fcc:{status:'ok',providers:[{name:'Verizon',down:1000,up:1000},{name:'Comcast',down:1200,up:35},{name:'Verizon',down:940,up:880}]},
  fiber:{verdict:'likely',lateral:{mi:0.42,to:'published fiber layer (Example Fiber)'}},facilities:{status:'ok',nearestMajor:{name:'Equinix DC2',mi:11.84}},
  publicFiber:{routes:[{operator:'Example Fiber',mapped_distance_m:676,operational_status:'existing'}],counts_in_radius:{routes:14}}}};}
test('fiber and water for a listing: read once by the card, a part at a time, kept beside the listing, and never kept when it did not answer',async function(){
  var db=fakeDB();await seed(db);var h=endpoint(db,function(){return null;});
  var calls={net:0,water:0},netDown=false,waterWhole=true;
  var deps={network:async function(b){calls.net++;assert.equal(JSON.stringify(b),'{"lat":39.084,"lng":-77.153}');return netDown?{status:403,body:{error:'Grid Atlas access required.'}}:netAnswer();},
    water:async function(lat,lng){calls.water++;return {v:1,system:{status:'read',name:'City of Rockville',pwsid:'MD0150003',population:52000,connections:17500,others:[]},flood:waterWhole?{status:'read',zone:'X',words:'outside the mapped floodplain (minimal hazard)',sfha:false}:{status:'failed',note:'not read: timeout'},
      surface:{status:'read',name:'Cabin John Creek',kind:'stream or river',distanceM:773,withinM:2000},sources:W.SOURCES,whole:waterWhole};}};
  function ask(b){return h.H.readContext(db,'example.com','voltus-md',Object.assign({action:'context'},b),h.caller,null,deps);}
  await assert.rejects(ask({id:'crexi:1'}),{status:400},'fiber or water');await assert.rejects(ask({id:'crexi:1',part:'gas'}),{status:400});
  await assert.rejects(ask({id:'crexi:3',part:'water'}),{status:409},'an area-centre pin would read another property');
  await assert.rejects(ask({id:'crexi:4',part:'water'}),{status:409});await assert.rejects(ask({id:'crexi:nope',part:'water'}),{status:404});
  /* a fiber check the plan refuses is said, and nothing is kept */
  netDown=true;var no=await ask({id:'crexi:1',part:'fiber'});assert.equal(no.value,null);assert.equal(no.stored,false);assert.match(no.error,/Grid Atlas access required/);netDown=false;
  var f=await ask({id:'crexi:1',part:'fiber'});
  assert.equal(f.stored,true);assert.equal(f.cached,false);assert.deepEqual(f.value.carriers,['Verizon','Comcast']);assert.equal(f.value.symmetric1g,true);assert.equal(f.value.symmetricCount,1);
  assert.deepEqual(f.value.route,{operator:'Example Fiber',mi:0.42,status:'existing'});assert.equal(f.value.lateralMi,0.42);assert.equal(f.value.carrierHotel,'Equinix DC2');assert.equal(f.value.carrierHotelMi,11.8);assert.equal(f.value.verdict,'likely');
  /* water that is not whole is shown and not kept; whole, it is kept beside the fiber */
  waterWhole=false;var half=await ask({id:'crexi:1',part:'water'});assert.equal(half.stored,false);assert.equal(half.value.flood.status,'failed');assert.equal(half.value.system.name,'City of Rockville');
  waterWhole=true;var w=await ask({id:'crexi:1',part:'water'});assert.equal(w.stored,true);assert.equal(w.value.flood.zone,'X');
  var kept=(await LX.load(db,'example.com','voltus-md'))['crexi:1'];assert.ok(kept.fiber&&kept.water,'two parts of one listing, written apart, both stand');
  /* the next open costs nothing */
  var n=calls.net,m=calls.water,again=await ask({id:'crexi:1',part:'fiber'}),again2=await ask({id:'crexi:1',part:'water'});
  assert.equal(again.cached,true);assert.equal(again2.cached,true);assert.equal(calls.net,n);assert.equal(calls.water,m);assert.deepEqual(again.value.carriers,['Verizon','Comcast']);
  await ask({id:'crexi:1',part:'water',refresh:true});assert.equal(calls.water,m+1,'Read again reads again');
  /* a bare point is answered and nothing is kept */
  var writes=db.writes.length,pt=await ask({lat:39.084,lng:-77.153,part:'water'});assert.equal(pt.stored,false);assert.equal(pt.value.system.name,'City of Rockville');assert.equal(db.writes.length,writes);
  assert.ok(db.writes.filter(function(p){return /sitefinderContext/.test(p);}).every(function(p){return /^toolData\/example\.com\/tools\/sitefinderContext__voltus-md_\d$/.test(p);}));
  /* the store: stale, moved or forged is nothing */
  var row={lat:39.084,lon:-77.153},rec=LX.record(39.084,-77.153,'water',{at:'2026-12-09T10:00:00.000Z',system:{}});
  assert.ok(LX.partFor(row,rec,'water',Date.parse('2026-12-20T00:00:00Z')));assert.equal(LX.partFor(row,rec,'fiber',Date.parse('2026-12-20T00:00:00Z')),null);
  assert.equal(LX.partFor(row,rec,'water',Date.parse('2027-02-01T00:00:00Z')),null,'thirty days');assert.equal(LX.partFor({lat:39.09,lon:-77.153},rec,'water',Date.parse('2026-12-20T00:00:00Z')),null,'the pin moved');
  assert.equal(LX.valid({v:1,at:'T',lat:1,lon:2}),false);assert.equal(LX.valid({v:9,at:'T',lat:1,lon:2,water:{at:'T'}}),false);
  var moved=LX.merge(rec,LX.record(39.5,-77.5,'fiber',{at:'2026-12-10T00:00:00.000Z'}));assert.equal(moved.water,undefined,'a record taken where the pin no longer is gives way whole');
  /* the deploy carries the fiber service's data files with this endpoint, and names the service in a literal require.
     Every file the fiber service ships with is among this endpoint's: the endpoint also ships files of its own (the
     feasibility deck's, since 2026-12-14), so the two lists are no longer the same list. */
  var v=JSON.parse(fs.readFileSync(require.resolve('../vercel.json'),'utf8')).functions;
  var globs=function(s){var m=/^(.*?)\{([^{}]*)\}(.*)$/.exec(s);return m?[].concat.apply([],m[2].split(',').map(function(x){return globs(m[1]+x+m[3]);})):[s];};
  var mine=globs(v['api/site-catalog.js'].includeFiles),theirs=globs(v['api/network-proximity.js'].includeFiles);
  assert.ok(theirs.length>=2&&theirs.every(function(g){return mine.indexOf(g)>=0;}),'every file the fiber service ships with ships with this endpoint: '+theirs.join(', '));
  assert.match(fs.readFileSync(require.resolve('../api/site-catalog'),'utf8'),/require\('\.\/network-proximity'\)/);
});

/* ── what the worker does next ───────────────────────────────────────── */
test('the worker reads capacity first: a rotation with a first choice a tick, a pass with nothing to do gives up its turn, and two passes never run at once',async function(){
  var db=fakeDB(),h=endpoint(db,function(){return null;}),H=h.H;
  /* the rotation: ComEd first on three ticks in six; every pass is reachable from every turn; the read is not in it */
  var firsts=[0,1,2,3,4,5].map(function(i){return H.passOrder(i)[0];});assert.deepEqual(firsts,['comed','match','comed','name','comed','match']);
  assert.equal(H.passOrder(6).join(),H.passOrder(0).join());assert.equal(H.passOrder(-1).join(),H.passOrder(5).join());
  [0,1,2,3,4,5].forEach(function(i){assert.equal(H.passOrder(i).slice().sort().join(),'comed,match,name');});
  /* the first pass with work does it; the rest are not called */
  var called=[],work={read:{asked:7},comed:null,name:{attempted:1},match:{attempted:9}};
  function passes(){var o={};['read','comed','name','match'].forEach(function(k){o[k]=async function(){called.push(k);return work[k];};});return o;}
  var r=await H.runNextPass(db,0,passes());assert.deepEqual(called,['comed','name']);assert.equal(r.pass,'name');assert.equal(r.attempted,1);
  called=[];r=await H.runNextPass(db,5,passes());assert.deepEqual(called,['match']);assert.equal(r.pass,'match');
  /* the read has a lane of its own: it runs alone, every minute, whatever the tick */
  called=[];r=await H.runNextPass(db,5,passes(),'read');assert.deepEqual(called,['read']);assert.equal(r.pass,'read');assert.equal(r.asked,7);
  called=[];work={read:null,comed:null,name:null,match:null};assert.equal(await H.runNextPass(db,2,passes()),null);assert.deepEqual(called,['comed','name','match']);
  called=[];assert.equal(await H.runNextPass(db,2,passes(),'read'),null);assert.deepEqual(called,['read']);
  /* sets with nothing due are marked and passed in ONE call, so the pass reaches the set with work */
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'il',set:'voltus-il',label:'Illinois',network:'N'},rows:[row(11,'IL',41.88,-87.63)]});
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'md',set:'voltus-md',label:'Maryland',network:'N'},rows:[row(12,'MD',39.084,-77.153)]});
  var h2=endpoint(db,function(lat,lng){return read(lat,lng);}),got=await h2.H.readNextCatalogue(db,20000);
  assert.equal(got.set,'voltus-md','Illinois (nothing this pass reads) did not cost the tick');assert.equal(got.asked,1);assert.equal(got.read,1);
  assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-il').readsDone,true);
  assert.equal(await h2.H.readNextCatalogue(db,20000),null,'everything read: the turn passes on');
  /* a set marked before its state joined the list is walked again; ComEd's rewrite of the rows keeps the read's marks; a dead map does not hold the other sets up */
  var mdDoc='toolData/example.com/tools/sitefinderCatalog__voltus-md',mk=db.docs.get(mdDoc);
  assert.equal(mk.readsFor,LC.signature(),'the mark says which states it was read for');
  db.docs.set(mdDoc,Object.assign({},mk,{readsFor:'v1:DC,DE'}));assert.equal(await h2.H.nextCatalogueToRead(db),'example.com','marked for fewer states than the pass reads now');
  db.docs.set(mdDoc,mk);assert.equal(await h2.H.nextCatalogueToRead(db),null);
  await C.publish(db,'example.com',{manifest:C.carry(mk),rows:[row(12,'MD',39.084,-77.153,{sqft:41000})]},{keepCircuits:true});
  var after=db.docs.get(mdDoc);assert.equal(after.readsDone,true,'a server pass that rewrites the rows keeps the read\'s marks');assert.equal(after.readsFor,LC.signature());
  assert.equal(await h2.H.nextCatalogueToRead(db),null,'so the read is not sent back over a set ComEd\'s pass has just written');
  await C.publish(db,'example.com',{manifest:C.carry(after),rows:[row(12,'MD',39.084,-77.153,{sqft:42000})]},{});
  assert.equal(db.docs.get(mdDoc).readsDone,undefined,'a staff import carries nothing');
  await h2.H.readNextCatalogue(db,20000);
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'de',set:'voltus-aa',label:'Delaware',network:'N'},rows:[1,2,3,4,5,6,7].map(function(i){return row(20+i,'DE',39.5+i/100,-75.5);})});
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'nj',set:'voltus-nj',label:'New Jersey',network:'N'},rows:[row(40,'NJ',40.2,-74.7)]});
  var h3=endpoint(db,function(lat,lng){return lng===-75.5?down(lat,lng):read(lat,lng);}),past=await h3.H.readNextCatalogue(db,20000);
  assert.equal(past.set,'voltus-nj','Delaware\'s map is down: New Jersey is read in the same call');assert.equal(past.read,1);
  assert.equal(db.docs.get('toolData/example.com/tools/sitefinderCatalog__voltus-aa').readsDone,undefined,'and Delaware is still to do');
  assert.ok(past.walked.some(function(w){return /^voltus-aa \d+\/0$/.test(w);}),'the pass says which sets it walked, asked and kept: '+past.walked);
  /* a pass that keeps nothing says why; a set whose read throws is named and does not hold the others */
  var again=await h3.H.readNextCatalogue(db,20000);
  assert.equal(again.set,'voltus-aa');assert.equal(again.kept,0);assert.equal(again.stopped,true);assert.ok(again.why.unreachable>=6,'why it kept nothing: '+JSON.stringify(again.why));
  var regDoc='toolData/example.com/tools/sitefinderCatalogSets',reg=db.docs.get(regDoc);
  db.docs.set(regDoc,Object.assign({},reg,{sets:Object.assign({'voltus-0bad':{label:'Aaa broken',network:'N',count:1}},reg.sets)}));
  db.docs.set('toolData/example.com/tools/sitefinderCatalog__voltus-0bad',{kind:'sitefinder-catalog',orgId:'example.com',set:'voltus-0bad',version:'not-a-version',pages:1,count:1});
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'oh',set:'voltus-oh',label:'Ohio',network:'N'},rows:[row(50,'OH',40.0,-83.0)]});
  var around=await h3.H.readNextCatalogue(db,20000);
  assert.ok(around.broke&&/^voltus-0bad: .*Invalid listing catalog/.test(around.broke[0]),'the broken set is named: '+JSON.stringify(around.broke));
  assert.equal(around.set,'voltus-oh','and Ohio behind it is read in the same call');assert.equal(around.read,1);
  var odd=endpoint(db,function(lat,lng){var a=read(lat,lng);if(lat===41.1)Object.defineProperty(a,'territory',{get:function(){throw Error('odd answer');}});return a;});
  await C.publish(db,'example.com',{manifest:{orgId:'example.com',source:'mi',set:'voltus-mi',label:'Michigan',network:'N'},rows:[row(60,'MI',41.1,-84.0),row(61,'MI',41.2,-84.0)]});
  var one=await odd.H.readListings(db,'example.com',{set:'voltus-mi',budgetMs:8000});
  assert.equal(one.read,1,'an answer the reading cannot be made of fails alone; the listing beside it is read');assert.equal(one.failed,1);assert.ok(Object.keys(one.why).some(function(k){return /^reading threw: odd answer/.test(k);}),JSON.stringify(one.why));
  /* the lease: a second pass stands down while one is working, and works again once it is given back or has lapsed */
  var Module=require('module'),path=require.resolve('../api/logic-worker');delete require.cache[path];
  var oldLoad=Module._load;Module._load=function(n){if(n==='./_lib/admin')return {handler:function(f){return f;},httpError:function(s,m){return Object.assign(Error(m),{status:s});},db:function(){return db;}};
    if(n==='./site-catalog')return {_helpers:{}};if(n==='./_lib/logic-workflow')return {};return oldLoad.apply(this,arguments);};
  var WK;try{WK=require('../api/logic-worker')._helpers;}finally{Module._load=oldLoad;delete require.cache[path];}
  var now=1e12,ran=0,inner=null;
  var a=await WK.cataloguePass(7,{db:db,now:function(){return now;},run:async function(d,minute){ran++;assert.equal(minute,7);inner=await WK.cataloguePass(8,{db:db,now:function(){return now+1000;},run:async function(){ran++;return {pass:'x'};}});return {pass:'read',asked:3};}});
  assert.deepEqual(inner,{busy:true},'a pass that starts while one is working does nothing');assert.equal(ran,1);assert.equal(a.pass,'read');
  assert.equal((await WK.cataloguePass(9,{db:db,now:function(){return now+2000;},run:async function(){return {pass:'comed'};}})).pass,'comed','the lease is given back when the pass ends');
  db.docs.set('worker_leases/catalogue',{until:now+WK.LEASE_MS});assert.deepEqual(await WK.cataloguePass(1,{db:db,now:function(){return now+30000;},run:async function(){return {};}}),{busy:true});
  assert.deepEqual(await WK.cataloguePass(1,{db:db,now:function(){return now+WK.LEASE_MS+1;},run:async function(){return {pass:'name'};}}),{pass:'name'},'a pass that was stopped mid-way does not hold the lease for ever');
  var boom=await WK.cataloguePass(1,{db:db,now:function(){return now+2*WK.LEASE_MS+2;},run:async function(){throw Error('ComEd is down');}});assert.match(boom.error,/ComEd is down/);
  assert.equal(db.docs.get('worker_leases/catalogue').until,0,'an error gives the lease back too');
  /* the read lane has its own lease: it works while the rotation is working, and is told which lane it is */
  db.docs.set('worker_leases/catalogue',{until:now+10*WK.LEASE_MS});var laneSeen=null;
  var rl=await WK.cataloguePass(3,{db:db,now:function(){return now+3*WK.LEASE_MS;},run:async function(d,minute,passes,lane){laneSeen=lane;return {pass:'read',asked:5};}},'read');
  assert.equal(rl.pass,'read');assert.equal(laneSeen,'read');assert.equal(db.docs.get('worker_leases/catalogue-read').until,0);
  db.docs.set('worker_leases/catalogue-read',{until:now+10*WK.LEASE_MS});
  assert.deepEqual(await WK.cataloguePass(3,{db:db,now:function(){return now+3*WK.LEASE_MS;},run:async function(){return {};}},'read'),{busy:true},'two reads never run at once');
  /* the schedule: every minute for the catalogue alone, beside the five-minute tick */
  var crons=JSON.parse(fs.readFileSync(require.resolve('../vercel.json'),'utf8')).crons.filter(function(c){return /^\/api\/logic-worker/.test(c.path);});
  assert.deepEqual(crons,[{path:'/api/logic-worker',schedule:'*/5 * * * *'},{path:'/api/logic-worker?catalogue=1',schedule:'* * * * *'},{path:'/api/logic-worker?catalogue=read',schedule:'* * * * *'}]);
  var src=fs.readFileSync(require.resolve('../api/logic-worker'),'utf8');assert.match(src,/minute % 5 === 0\) return \{ ok: true, catalogue: null, standDown: true \}/,'the minute tick stands down when the five-minute tick runs');
  assert.match(src,/if \(which === 'read'\) return \{ ok: true, catalogue: said\('read', await cataloguePass\(minute, null, 'read'\)\) \};/,'the read lane never stands down');
  assert.match(src,/console\.log\('\[catalogue ' \+ lane \+ '\]', JSON\.stringify\(r\)\.slice\(0, 900\)\)/,'and each tick says in the log what it did');
});

/* ── A LOAD QUESTION AND THE BATTERY BESIDE IT (2027-01-01, New Jersey) ─────
   One question carries both sides at ComEd; in New Jersey the generation side, and Rockland's charging side, are on
   layers a load question does not read. */
test('the battery is asked about beside a load only where the load question does not read its sides',function(){
  var at=function(key,battery){return{coverage:'read',utility:{key:key},best:0,circuits:[{id:'F1',ledgerId:key+':1',loadKw:600}],battery:battery};};
  ['pseg','jcpl','ace','reco'].forEach(function(k){assert.equal(LC.asksBattery(at(k,{genNotAsked:true})),true,k);});
  assert.equal(LC.asksBattery(at('reco',null)),true,'Rockland: an EV headroom is not what a battery charges at');
  ['comed','peco'].forEach(function(k){assert.equal(LC.asksBattery(at(k,null)),false,k+' read both at once');});
  assert.equal(LC.asksBattery(at('ohio-edison',null)),false,'its battery map is not a load side');
  assert.equal(LC.asksBattery({coverage:'none-here',utility:{key:'pseg'}}),false);assert.equal(LC.asksBattery(null),false);
});
test('the second answer is laid on the first only for the same utility and the same circuit',function(){
  var b={sizedOn:'load',kw:600,publishedKw:600,genKw:0,genQueuedKw:2734,genQueue:'netted'},cc=function(id,led){return[{id:id,ledgerId:led,loadKw:600}];};
  var first={coverage:'read',utility:{key:'pseg'},best:0,circuits:cc('','pseg:40.5,-74.3'),battery:{sizedOn:'load',kw:600,publishedKw:600,genNotAsked:true}};
  var second={coverage:'read',utility:{key:'pseg'},best:0,circuits:cc('','pseg:40.5,-74.3'),battery:b};
  assert.deepEqual(LC.withBattery(first,second).battery,b);assert.equal(first.battery.genNotAsked,true,'the first answer is not changed in place');
  assert.equal(LC.withBattery(first,Object.assign({},second,{circuits:cc('','pseg:40.6,-74.3')})),first,'another point');
  assert.equal(LC.withBattery(first,Object.assign({},second,{utility:{key:'jcpl'}})),first,'another utility');
  assert.equal(LC.withBattery(first,Object.assign({},second,{battery:Object.assign({},b,{publishedKw:700})})),first,'figures that differ are never merged');
  assert.equal(LC.withBattery(first,null),first);assert.equal(LC.withBattery(first,{battery:null}),first);
});
test('a second answer with a generation side alone rides beside, with where it stands, and never as the load',function(){
  var g={kw:2849,leftKw:418,queuedKw:2431,queue:'subtract',circuit:'NJ0001',distanceM:7},one=function(id){return[{id:id,ledgerId:'ace:'+id}];};
  var first={coverage:'read',utility:{key:'ace'},best:0,circuits:one('NJ0001'),battery:null,source:{key:'ace'}},second={coverage:'read',utility:{key:'ace'},best:0,circuits:one('NJ0001'),battery:null,generation:g,source:{key:'ace',stale:true}};
  var out=LC.withBattery(first,second);
  assert.deepEqual(out.generation,Object.assign({same:true},g));assert.equal(out.battery,null);assert.equal(out.source.stale,true,'an older copy is marked on the answer it joins');assert.equal(first.generation,undefined);
  assert.equal(LC.withBattery(first,Object.assign({},second,{circuits:one('NJ0002')})).generation.same,false);
  assert.equal(LC.withBattery(first,Object.assign({},second,{utility:{key:'pseg'}})),first,'another utility');
  assert.equal(LC.withBattery(first,Object.assign({},second,{coverage:'unreachable'})).generation,undefined);
});
