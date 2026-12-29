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
      run:async function(input){asked.push([input.lat,input.lng,input.mode]);var a=door(input.lat,input.lng);if(a instanceof Error)throw a;return a;}}};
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
