/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
 * Read-only, authenticated listing snapshots in existing tenant toolData.
 */
'use strict';
var A=require('./_lib/admin'),access=require('./site-score')._helpers.entitle,importer=require('./_lib/site-catalog'),geo=require('./_lib/geocode-listings'),parcels=require('./_lib/parcel-locate'),circ=require('./_lib/circuit-attribution'),comed=require('./_lib/comed-service'),util=require('./_lib/utility-attribution'),LC=require('./_lib/listing-circuit'),ISO=require('../omega-iso-market.js');
/* One staff call finishes as much of the unplaced remainder as fits in the function's
   60 s ceiling (vercel.json) and publishes; the page calls again until `done`. */
var GEOCODE_BUDGET_MS=38000;
var CACHE=Object.create(null);
/* What each set's listings were read as by their own utility (api/_lib/listing-circuit.js), held half a minute. */
var READS=Object.create(null),READS_MS=30000;
var LX=require('./_lib/listing-context'),CONTEXT_PER_MINUTE=20;
/* `set` names one of the workspace's listing sets (api/_lib/site-catalog.js); none is its first catalogue. */
function keyOf(org,set){return org+'|'+(set||'');}
function drop(org,set){delete CACHE[keyOf(org,set)];}
function manifestRef(db,org,set){return db.collection('toolData').doc(org).collection('tools').doc(importer.docId(set||''));}
/* The workspace's listing sets, for the picker: [{key,label,network,count}], by network then label. */
/* What the workspace calls its listings on the map's legend ("PJM Listings"): its own word,
   kept on the sets document, set by an owner or administrator (`label`). None is the page's own. */
var LABEL=/^[A-Za-z0-9 &.,'()\/\-]{0,40}$/;
function labelOf(d){var v=d&&d.kind==='sitefinder-catalog-sets'&&typeof d.listingsLabel==='string'?d.listingsLabel.trim():'';return LABEL.test(v)?v:'';}
async function setsOf(db,org,into){
  var s=await db.collection('toolData').doc(org).collection('tools').doc('sitefinderCatalogSets').get();
  var d=s.exists?s.data():null,m=d&&d.kind==='sitefinder-catalog-sets'&&d.sets&&typeof d.sets==='object'?d.sets:{};
  if(into)into.listingsLabel=labelOf(d);
  return Object.keys(m).filter(function(k){try{return importer.setOf(k)===k;}catch(e){return false;}}).map(function(k){var v=m[k]||{};return {key:k,label:String(v.label||k).slice(0,60),network:String(v.network||'').slice(0,60),count:Number(v.count)||0};})
    .sort(function(a,b){return a.network<b.network?-1:a.network>b.network?1:a.label<b.label?-1:a.label>b.label?1:0;});
}
async function catalog(db,org,set){
  set=set||'';
  var base=importer.docId(set),root=db.collection('toolData').doc(org).collection('tools'),snap=await root.doc(base).get();
  if(!snap.exists)return {manifest:null,rows:[]};var m=snap.data();
  if(m.kind!=='sitefinder-catalog'||m.orgId!==org||(m.set||'')!==set||! /^[a-f0-9]{20}$/.test(m.version)||!Number.isInteger(m.pages)||m.pages<1||m.pages>Math.ceil(importer.MAX_ROWS/importer.PAGE_ROWS))throw A.httpError(503,'Invalid listing catalog');
  var c=CACHE[keyOf(org,set)];if(c&&c.manifest.version===m.version&&Date.now()-c.at<60000)return c;
  /* A group of pages at a time, in order: 200+ documents read one by one is most of a minute. */
  var rows=[];
  for(var g=0;g<m.pages;g+=importer.GROUP){
    var refs=[];for(var i=g;i<Math.min(m.pages,g+importer.GROUP);i++)refs.push(root.doc(base+'_'+m.version+'_'+i));
    var docs=await Promise.all(refs.map(function(r){return r.get();}));
    docs.forEach(function(d){if(!d.exists||!Array.isArray(d.data().rows))throw A.httpError(503,'Listing catalog incomplete');rows=rows.concat(d.data().rows);});
  }
  if(rows.length!==m.count)throw A.httpError(503,'Listing catalog count mismatch');
  if(Object.keys(CACHE).length>20)CACHE=Object.create(null);
  return CACHE[keyOf(org,set)]={manifest:m,rows:rows,at:Date.now()};
}
/* The catalogue as a person reads it: its rows with each listing's own utility reading laid
   over it (a listing outside ComEd is read when it is opened; listing-circuit.js). The
   passes that write the catalogue (import, matching, the ComEd circuits, the utility
   names) read catalog() itself, so a reading is never published into a page. */
async function readsOf(db,org,set){
  var k=keyOf(org,set),c=READS[k];if(c&&Date.now()-c.at<READS_MS)return c.reads;
  var reads;try{reads=await LC.load(db,org,set);}catch(e){return {};}
  if(Object.keys(READS).length>40)READS=Object.create(null);
  READS[k]={reads:reads,at:Date.now()};return reads;
}
async function shown(db,org,set){
  var data=await catalog(db,org,set);if(!data.manifest)return data;
  var rows=LC.overlay(data.rows,await readsOf(db,org,set));
  return rows===data.rows?data:{manifest:data.manifest,rows:rows,at:data.at};
}
/* ONE LISTING, OR ONE POINT, ASKED OF ITS OWN UTILITY (2026-12-09, Tommy: "the listings are
   great but not without the energy data to create value on that property"). The national
   hosting-capacity door answers (api/hosting-capacity.js run(), in-process: whose wire, what
   that utility publishes there, what is left), under the door's own gate and the person's
   own thirty a minute, so this is never a way round either. It is one lookup for the one
   listing a person opened; the background pass below asks the same one-point question only
   of the utilities on listing-circuit.js BULK. A listing keeps the answer
   (listing-circuit.js) so its pin, card and export carry it afterwards; a bare point (an
   address somebody searched) is answered and nothing is kept. A listing pinned to the
   centre of its ZIP is refused: the circuit there is somebody else's. */
/* THE LOAD QUESTION, BESIDE THE BATTERY QUESTION (2026-12-29, Tommy: "Extend to others first"). A battery here is
   sized on the load side its utility publishes (listing-circuit.js LOAD_SIZED). The door's battery answer carries
   that side for every utility but the three that publish it on a map of its own (FirstEnergy Ohio: LOAD_APART),
   so for those the door is asked its own LOAD question at the same point, in-process and under the same gate, and
   the reading keeps both. One more lookup of that utility's public map per listing, only where its battery map was
   read. A load map that does not answer is null: the reading keeps the battery map's figure and is asked again. */
async function loadBeside(H,answer,lat,lng,deps){
  if(!LC.asksLoad(answer))return null;
  try{return await H.run({lat:lat,lng:lng,mode:'load'},deps);}catch(e){return null;}
}
async function readCircuit(db,org,set,b,caller,deps){
  var H=require('./hosting-capacity')._helpers;
  await require('./_lib/package-access').withCaller(caller,H.MODULES,{produce:false});
  require('./_lib/embed').rateLimit('hosting:'+(caller.uid||caller.email||caller.orgId),H.PER_MINUTE);
  var id=b.id!=null?String(b.id).slice(0,40):'',row=null,lat,lng;
  if(id){
    var data=await catalog(db,org,set);if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
    row=data.rows.filter(function(r){return r.id===id;})[0];if(!row)throw A.httpError(404,'No such listing');
    if(row.lat==null||row.lon==null)throw A.httpError(409,'This listing has no location yet, so there is no point to ask its utility about');
    if(!(row.geocode&&row.geocode.status==='matched'))throw A.httpError(409,'This listing is pinned to the centre of its area, not to its address; a circuit read there would be another property\'s');
    lat=row.lat;lng=row.lon;
  }else{
    lat=b.lat===null||b.lat===undefined||b.lat===''?NaN:Number(b.lat);lng=b.lng===null||b.lng===undefined||b.lng===''?NaN:Number(b.lng);
    if(!isFinite(lat)||!isFinite(lng)||lat<-90||lat>90||lng<-180||lng>180)throw A.httpError(400,'A listing id, or lat and lng, is required');
  }
  var doorDeps=deps||{fetchJson:H.liveFetchJson,now:Date.now,log:function(m){console.log('[hosting]',org,m);},db:function(){return A.isDegraded&&A.isDegraded()?null:db;}};
  var answer=await H.run({lat:lat,lng:lng,mode:'storage'},doorDeps);
  var rd=LC.reading(answer,new Date().toISOString(),await loadBeside(H,answer,lat,lng,doorDeps)),stored=false;
  if(row&&LC.storable(answer)&&LC.fits(row,rd)){stored=await LC.save(db,org,set,id,rd);delete READS[keyOf(org,set)];}
  /* what the page lays onto its card: the same fields the overlay gives a stored reading */
  var laid=LC.applyTo(row||{id:'',lat:lat,lon:lng},rd),f=laid.circuit&&laid.circuit.national?{feederId:laid.feederId,sub:laid.sub,nameplate:laid.nameplate,queue:laid.queue,circuit:laid.circuit,utility:laid.utility,published:laid.published||null}:null;
  return {answer:answer,reading:rd,stored:stored,fields:f};
}
/* FIBER AND WATER FOR ONE LISTING, OR ONE POINT (2026-12-09, Tommy: "build an API
   integration from the system that pulls fiber details from grid atlas, and water details,
   so we can see that detail in the property card"). `part` is 'fiber' or 'water'; the card
   asks for each on its own, because water answers in a second and fiber in up to forty.
   Fiber is Grid Atlas's own service (api/network-proximity.js) run in-process with the
   caller's own token, so ITS plan gate decides and a workspace without Grid Atlas is told
   so; the answer is reduced by the portfolio screen's one reader (grid-screen fromNetwork).
   Water is api/_lib/site-water.js (EPA, FEMA, USGS: public, one point). A listing keeps each
   part thirty days (listing-context.js), so the next person sees it at once and the metered
   FCC lookup is not spent twice; `refresh` reads again. A part that did not answer is said
   and never kept; a bare point keeps nothing; an area-centre pin is refused. */
function liveNetwork(req){
  var G=require('./_lib/portfolio/grid-screen'),headers=(req&&req.headers)||{};
  /* a LITERAL require: the deploy bundles a function from the requires it can read (scripts/tests/tscreenbundle.js) */
  return function(body){return G.invoke(require('./network-proximity'),{method:'POST',headers:headers,body:body,query:{}},G.TIMEOUT.network);};
}
function liveWater(lat,lng){return require('./_lib/site-water').read(lat,lng,{fetchJson:require('./hosting-capacity')._helpers.liveFetchJson});}
async function readContext(db,org,set,b,caller,req,deps){
  deps=deps||{};
  var part=String(b.part||'');if(LX.PARTS.indexOf(part)<0)throw A.httpError(400,'part must be fiber or water');
  require('./_lib/embed').rateLimit('context:'+(caller.uid||caller.email||caller.orgId),CONTEXT_PER_MINUTE);
  var id=b.id!=null?String(b.id).slice(0,40):'',row=null,lat,lng;
  if(id){
    var data=await catalog(db,org,set);if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
    row=data.rows.filter(function(r){return r.id===id;})[0];if(!row)throw A.httpError(404,'No such listing');
    if(row.lat==null||row.lon==null)throw A.httpError(409,'This listing has no location yet, so there is no point to read');
    if(!(row.geocode&&row.geocode.status==='matched'))throw A.httpError(409,'This listing is pinned to the centre of its area, not to its address; what is read there would be another property\'s');
    lat=row.lat;lng=row.lon;
    if(!b.refresh){var held;try{held=await LX.load(db,org,set);}catch(e){held={};}var kept=LX.partFor(row,held[id],part);if(kept)return {part:part,cached:true,stored:true,value:kept};}
  }else{
    lat=b.lat===null||b.lat===undefined||b.lat===''?NaN:Number(b.lat);lng=b.lng===null||b.lng===undefined||b.lng===''?NaN:Number(b.lng);
    if(!isFinite(lat)||!isFinite(lng)||lat<-90||lat>90||lng<-180||lng>180)throw A.httpError(400,'A listing id, or lat and lng, is required');
  }
  var at=new Date().toISOString(),value=null,keep=null,error='';
  if(part==='water'){
    var w=await (deps.water||liveWater)(lat,lng);
    keep=LX.waterPart(w,at);value=keep||LX.waterPart(Object.assign({},w,{whole:true}),at);
  }else{
    var net=require('./_lib/portfolio/grid-screen').fromNetwork(await (deps.network||liveNetwork(req))({lat:lat,lng:lng}));
    keep=value=LX.fiberPart(net,at);if(!value)error=String(net&&net.error||'the fiber check did not answer').slice(0,200);
  }
  var stored=false;
  if(row&&keep)stored=await LX.save(db,org,set,id,LX.record(lat,lng,part,keep));
  return {part:part,cached:false,stored:stored,value:value,error:error||undefined};
}
/* THE FEASIBILITY STUDY OF ONE SITE: level 0, the go / no-go; level 1, the same readings as a PowerPoint deck
   (the split 2026-12-14). (2026-12-10, Tommy: "a button i press on the property
   card that then prints out a pdf … connect to the grid atlas api's and the other engines
   needed to make a go no go decison"). Everything is read at the site's own point, at once
   and in-process, each engine under its own plan gate with the caller's own token: Grid
   Atlas (the substation), the national hosting-capacity door (whose wire, what is free),
   fiber and water (readContext above, so a listing's kept parts are not read twice), and
   the parcel. A part that does not answer is said in the study and never fails it.
   api/_lib/feasibility.js judges; nothing is stored.

   WHAT STANDS ON AND AROUND THE LOT (2026-12-27, Tommy, of a battery site's qualification gates: "it needs to use all
   the APIs and data we have from grid atlas and from site finder and the parcel information … if there is missing
   data go find it"): api/_lib/site-vicinity.js reads the jurisdiction, hydrants and roads, corridors, the neighbours,
   wetlands, soils, terrain and EPA's register beside the engines above, on the same clock. What needs only the point
   starts at once; what needs the lot waits for the parcel. The buildings are ONE read of FEMA's record, on the lot
   and for 300 ft past its line: the space analysis takes the first, the neighbours the second. Where a statute sets
   the setbacks for the lot's own jurisdiction the lot is measured a second time at them. `scope: 'bess'` asks the
   judge for the battery's own study; every study carries the gates (bess-qualification.js). */
var VICINITY_MS=42000;   /* the function has 60 s; the deck's pictures and the file come after */
/* the utilities' maps for a view, as the map layer draws them (api/hosting-layer.js), on the side a battery is sized on */
function liveLotMap(view,ms,side){
  var H=require('./hosting-layer')._helpers;
  return H.run(Object.assign({side:side==='gen'?'gen':'load'},view),{fetchJson:function(u){return H.liveFetchJson(u,Math.min(ms,8000));},now:Date.now,db:function(){return null;}});
}
function liveVicinity(lat,lng,opts,deadline){
  /* the hosting door's GET and the Grid Atlas's ONE Overpass client. Each server after the first takes up to 6 s, so the first is given what the part's budget leaves */
  var fetchJson=require('./hosting-capacity')._helpers.liveFetchJson,L=require('./grid-atlas')._lookups(),later=(require('./_lib/osm').SERVERS.length-1)*6000;
  return require('./_lib/site-vicinity').read(lat,lng,opts,{fetchJson:fetchJson,overpass:function(q,ms){return L.overpass(q,Math.max(3000,ms-later));},deadline:deadline});
}
/* the gas pipelines when the Grid Atlas's map of them did not answer, or shows none (2027-01-02: OpenStreetMap's "none" stood over
   Transco 4.4 mi away): the federal record, named as itself (osm-backup.js) */
function liveGas(lat,lng,ms){return require('./_lib/osm-backup').gas(lat,lng,25,ms,{fetchJson:require('./hosting-capacity')._helpers.liveFetchJson});}
async function readFeasibility(db,org,set,b,caller,req,deps){
  deps=deps||{};
  var F=require('./_lib/feasibility'),G=require('./_lib/portfolio/grid-screen'),headers=(req&&req.headers)||{},card=b.card&&typeof b.card==='object'?b.card:{};
  var id=b.id!=null?String(b.id).slice(0,40):'',row=null,lat,lng;
  if(id){
    var data=await catalog(db,org,set);row=data.manifest?data.rows.filter(function(r){return r.id===id;})[0]:null;
    if(row&&!(row.lat!=null&&row.lon!=null&&row.geocode&&row.geocode.status==='matched'))throw A.httpError(409,'This listing is pinned to the centre of its area, not to its address; a study there would be of another property');
    if(row){lat=row.lat;lng=row.lon;}
  }
  if(!row){
    id='';lat=b.lat===null||b.lat===undefined||b.lat===''?NaN:Number(b.lat);lng=b.lng===null||b.lng===undefined||b.lng===''?NaN:Number(b.lng);
    if(!isFinite(lat)||!isFinite(lng)||lat<-90||lat>90||lng<-180||lng>180)throw A.httpError(400,'A listing id, or lat and lng, is required');
  }
  require('./_lib/embed').rateLimit('feasibility:'+(caller.uid||caller.email||caller.orgId),6);
  function call(load,body,timeout){return G.invoke(load(),{method:'POST',headers:headers,body:body,query:{}},timeout);}
  function quiet(p){return Promise.resolve().then(p).then(function(v){return {v:v};},function(e){return {err:String(e&&e.message||e).slice(0,200)};});}
  var pt={lat:lat,lng:lng},ctx=id?{part:'',id:id,set:set}:{part:'',lat:lat,lng:lng},started=Date.now(),V=require('./_lib/site-vicinity');
  var state=String(row&&row.state||card.state||'').slice(0,2).toUpperCase(),zip=String(row&&row.zip||card.zip||'').slice(0,10);
  function ringOf(x){var pb=x&&!x.err&&x.v&&x.v.status===200&&x.v.body&&x.v.body.ok===true?x.v.body:null;return pb&&Array.isArray(pb.ring)&&pb.ring.length>=3?pb.ring:null;}
  /* each handler in a LITERAL require: the deploy bundles a function from the requires it can read (scripts/tests/tscreenbundle.js) */
  var parcelP=quiet(function(){return (deps.parcel||function(x){return call(function(){return require('./parcel');},x,25000);})({lat:lat,lng:lng,near:true});}),ringP=parcelP.then(ringOf);
  /* while the lot's outline is in hand: the buildings on it and around it, ONE read (the outline is drawn on the study's aerial and never stored) */
  var builtP=ringP.then(function(ring){
    if(!ring)return null;
    return quiet(function(){return Promise.race([(deps.structures||function(x){return require('./_lib/portfolio/structures').around(x,V.NEIGHBOUR_FT);})(ring),new Promise(function(ok){setTimeout(function(){ok({ok:false,reason:'the building footprints did not answer in time'});},10000);})]);})
      .then(function(x){return x.err?{ok:false,reason:x.err}:x.v;});
  });
  var atlasP=quiet(function(){return (deps.atlas||function(x){return call(function(){return require('./grid-atlas');},x,G.TIMEOUT.grid);})({lat:lat,lng:lng,radiusKm:25});});
  var gasP=atlasP.then(function(x){
    var body=!x.err&&x.v&&x.v.body,ms=Math.min(8000,started+VICINITY_MS-Date.now());
    if((body&&Array.isArray(body.pipelines)&&body.pipelines.some(function(p){return p&&p.gas===true;}))||ms<400)return null;
    return quiet(function(){return (deps.gas||liveGas)(lat,lng,ms);}).then(function(g){return g.err?null:g.v||null;});
  });
  /* THE CIRCUIT, AND THE BATTERY'S TWO SIDES OF IT (2027-01-01: "make sure that the sitefinder tool works as good in the
     state of new jersey as it does for ComEd"). The load question reads both sides at ComEd. Where the utility keeps
     the battery's figures on maps a load question does not read (listing-circuit.js asksBattery: PSE&G, JCP&L, Atlantic
     City Electric, Rockland and others), the same door is asked the battery question at the same circuit, and its word
     is laid on the first answer. A second question that fails leaves the study as the first one answered it. */
  async function hostingFor(named){
    var ask=deps.hosting||function(x,ms){return call(function(){return require('./hosting-capacity');},x,ms);};
    var base={lat:lat,lng:lng,unit:{kw:75,kwh:0,name:'Compute load'},circuit:named};
    var first=await ask(Object.assign({mode:'load'},base),G.TIMEOUT.hosting),b=first&&first.status===200&&first.body,LQ=require('./_lib/listing-circuit');
    var ms=Math.min(15000,started+VICINITY_MS-Date.now());
    if(!LQ.asksBattery(b)||ms<2000)return first;
    var on=Array.isArray(b.circuits)&&b.circuits[b.best]||{};
    var second=await quiet(function(){return ask(Object.assign({mode:'storage'},base,{unit:{kw:500,kwh:2000,name:'Battery'},circuit:String(on.id||named||'').slice(0,80)}),ms);});
    return second.err||!second.v||second.v.status!==200?first:{status:200,body:LQ.withBattery(b,second.v.body)};
  }
  var hostP=quiet(function(){return hostingFor(card.circuit&&card.circuit.id!=null?String(card.circuit.id).slice(0,80):'');});
  /* WHAT THE SAME MAP SHOWS ACROSS THE WHOLE LOT (lot-capacity.js), for a utility whose battery is sized on a load map that
     can be read by view. ComEd's lot is read by its own size check. Read only after the door answered, so its gate stands. */
  var lotCapP=Promise.all([hostP,ringP]).then(function(x){
    var b=!x[0].err&&x[0].v&&x[0].v.status===200&&x[0].v.body,key=b&&b.coverage==='read'&&b.utility&&b.utility.key,ms=Math.min(9000,started+VICINITY_MS-Date.now());
    var LQ=require('./_lib/listing-circuit'),LT=require('./_lib/lot-capacity'),ask=deps.lotMap||(deps.hosting?null:liveLotMap);
    if(!key||!x[1]||!ask||ms<1500||!LQ.loadSized(key))return null;
    var side=function(s){return quiet(function(){return Promise.race([ask(LT.viewOf(x[1]),ms,s),new Promise(function(ok){setTimeout(function(){ok(null);},ms);})]);});};
    /* the generation side of the same view as well: a service at another voltage may carry no load figure (lot-capacity.js outOf) */
    return Promise.all([side('load'),side('gen')]).then(function(both){
      var r=both[0],g=both[1].err?null:both[1].v,d=r.err?null:r.v,mine=[],cut=false,out=null;
      if(g&&Array.isArray(g.sources))out=(g.rows||[]).filter(function(w){var s=g.sources[w.u];return s&&s.key===key&&s.side==='gen'&&s.outcome==='ok';});
      if(!d||!Array.isArray(d.sources))return null;
      d.sources.forEach(function(s,i){if(s.key===key&&s.side==='load'&&s.outcome==='ok'){mine.push(i);cut=cut||s.truncated===true;}});
      return mine.length?LT.read((d.rows||[]).filter(function(w){return mine.indexOf(w.u)>=0;}),x[1],{utility:b.utility.display,truncated:cut,out:out}):null;
    });
  }).catch(function(){return null;});
  var rr=await Promise.all([
    atlasP,
    hostP,
    parcelP,
    quiet(function(){return readContext(db,org,set,Object.assign({},ctx,{part:'fiber'}),caller,req,deps);}),
    quiet(function(){return readContext(db,org,set,Object.assign({},ctx,{part:'water'}),caller,req,deps);}),
    quiet(function(){return (deps.vicinity||liveVicinity)(lat,lng,{ring:ringP,built:builtP},started+VICINITY_MS);}),
    builtP,gasP,lotCapP]);
  var ring=ringOf(rr[2]),built=rr[6],vicinity=rr[5].err?null:rr[5].v||null,space=null,spaceStatute=null;
  if(ring){
    var SP=require('./_lib/portfolio/assess-space');
    try{
      /* what is clear of the lot line and the buildings on it (assess-space.js) */
      space=JSON.parse(JSON.stringify(SP.measure(ring,built,{})));
      var fp=require('./_lib/compute-contract').PARTNER.brief.site.footprintFt;   /* a container and its coolers: the upper bound for any smaller unit */
      if(space.ok){space.padFt={w:Math.max(fp.w,fp.d),d:Math.min(fp.w,fp.d)};space.fits=SP.fitsIn(space,fp.w,fp.d);}
    }catch(e){space=null;}
    try{
      /* where a statute sets a battery's setbacks for the lot's own jurisdiction, the same lot again at them: the statute's distance from the lot
         line, and its distance from every neighbouring residence and community building on FEMA's record. Not measured when those were not read. */
      var QL=require('./_lib/bess-qualification'),law=QL.statuteSetbacks(QL.jurisdictionOf(vicinity&&vicinity.jurisdiction,{state:state}));
      var nb=law&&space&&space.ok?V.setbackNeighbours(built,lat,lng,ring,law.homeFt):null;
      if(nb)spaceStatute=JSON.parse(JSON.stringify(SP.measure(ring,{ok:true,list:(built.list||[]).concat(nb),source:built.source},{setbackFt:law.lineFt})));
    }catch(e){spaceStatute=null;}
  }
  var level=Number(b.level)===1?1:0;
  var now=new Date().toISOString(),s={v:G.VERSION,phase:'done',at:now,startedAt:now,notes:[],errors:[],sources:{}};
  var a=rr[0].err?{ok:false,error:rr[0].err}:G.fromAtlas(rr[0].v);
  if(a.ok){s.located=a.located;s.power=a.power;s.sources.substations=a.source;}else s.errors.push({source:'grid-atlas',message:a.error});
  var h=rr[1].err?{ok:false,error:rr[1].err}:G.fromHosting(rr[1].v);
  if(h.ok){s.hosting=h.hosting;if(h.utility)s.utility=h.utility;}else s.errors.push({source:'hosting-capacity',message:h.error});
  var fv=rr[3].v&&rr[3].v.value||null;
  if(fv)s.fiber=fv;else s.errors.push({source:'fiber',message:rr[3].err||(rr[3].v&&rr[3].v.error)||'the fiber check did not answer'});
  var wv=rr[4].v&&rr[4].v.value||null;
  if(!wv)s.errors.push({source:'water',message:rr[4].err||'the water record did not answer'});
  if(!vicinity)s.errors.push({source:'around the lot',message:rr[5].err||'the public record around the lot was not read'});
  var parcel=rr[2].err?{ok:false,reason:rr[2].err,at:now}:require('./_lib/portfolio/assess-door').parcelOf(rr[2].v,now,null);
  var zoningData=null;try{zoningData=require('../data/zoning/measures.json');}catch(e){zoningData=null;}
  var study=F.compose({level:level,scope:b.scope==='bess'?'bess':'',now:now,screen:G.finish(s,{state:state,zip:zip}),water:wv,parcel:parcel,zoningData:zoningData,ring:ring,space:space,spaceStatute:spaceStatute,vicinity:vicinity,circuits:h.ok?F.circuitsOf(rr[1].v&&rr[1].v.body):null,lotCapacity:h.ok?rr[8]:null,
    atlas:rr[0].err&&!rr[7]?null:Object.assign({radiusKm:25},rr[0].v&&rr[0].v.body||{},rr[7]?{gasBackup:rr[7]}:{}),
    card:Object.assign({},card,{lat:lat,lon:lng,state:state,zip:zip},row?{address:[row.addr,row.city,row.state,row.zip].filter(Boolean).join(', '),city:row.city}:{})});
  if(level!==1)return {study:study};
  /* THE FEASIBILITY 1 DECK (2026-12-14, Tommy: "pull this data and produce a ppt file"): the same readings under the
     scope of work's slides (feasibility-deck.js), written as a PowerPoint file (pptx.js). The two aerials are fetched
     here so they sit inside the file; one that does not load is said on its slide and never fails the deck. The
     brand is the workspace's own name as its page shows it: words on the caller's own document, never a lookup. */
  function text(v,n){return String(v==null?'':v).replace(/[\u0000-\u001f\u007f<>]/g,' ').trim().slice(0,n);}
  /* the photograph is the map's own tiles (feasibility.js mapFrame), fetched here so they sit inside the file */
  var getImage=deps.image||tileImage;
  var maps=study.maps||{},im=await Promise.all(['site','region'].map(function(k){
    var tl=maps[k]&&Array.isArray(maps[k].tiles)?maps[k].tiles:[];
    return Promise.all(tl.map(function(t){return quiet(function(){return getImage(t.url);}).then(function(x){return x.err||!x.v?null:{data:x.v,x:t.x,y:t.y,w:t.w,h:t.h};});})).then(function(a){a=a.filter(Boolean);return {v:a.length?{tiles:a}:null};});
  }));
  var deck=require('./_lib/feasibility-deck').slides(study,{brand:text(b.brand,80),preparedFor:text(b.preparedFor,80),images:{site:im[0].v||null,region:im[1].v||null}});
  var file=await require('./_lib/pptx').build(deck);
  var name='Feasibility 1 - '+(text(study.site.address,80).replace(/[^A-Za-z0-9 ,.-]/g,'').replace(/\s+/g,' ').trim()||'site')+'.pptx';
  return {study:study,deck:{name:name,slides:deck.slides.length,type:'application/vnd.openxmlformats-officedocument.presentationml.presentation',base64:file.toString('base64')}};
}
/* ONE TILE OF THE AERIAL, read here: a JPEG from the satellite map's own tile service and nothing else. */
var TILE_URL=/^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/\d{1,2}\/\d{1,7}\/\d{1,7}$/;
function tileImage(url){return fetch(url,{signal:AbortSignal.timeout(9000)}).then(function(r){if(!r.ok||!/image\/jpe?g/i.test(r.headers.get('content-type')||''))throw new Error('no image');return r.arrayBuffer();}).then(function(a){var buf=Buffer.from(a);if(buf.length<300||buf.length>3000000||buf[0]!==0xFF||buf[1]!==0xD8)throw new Error('no image');return buf;});}
/* THE STUDY'S AERIAL, CARRIED IN THE PAGE (2026-12-29, Tommy, after the tiles were laid and the photograph still did
   not show: "the aerial photo still isn't showing get it done"): the study's window is a document of its own, and a
   photograph it has to fetch for itself is one more thing that can fail there. The page reads each tile where the
   satellite map already loads them and writes it into the study; a tile the browser could not read is asked for
   here. Only the study's own tile addresses are fetched (TILE_URL), sixty a call, and a tile that does not answer
   is left out, never an error. */
async function readAerial(b,deps){
  var list=Array.isArray(b.tiles)?b.tiles:[],seen={},urls=[],i;
  for(i=0;i<list.length&&urls.length<60;i++){var u=String(list[i]||'');if(TILE_URL.test(u)&&!seen[u]){seen[u]=1;urls.push(u);}}
  var get=(deps&&deps.image)||tileImage,out={};
  await Promise.all(urls.map(function(u){return get(u).then(function(buf){out[u]=buf.toString('base64');},function(){});}));
  return {tiles:out};
}
/* Available kW on a row's attributed circuit: the published hosting capacity
   less the queue ahead of it. Holds are the browser's ledger, not the server's.
   A row sized on its load side (2026-12-29, Tommy: "Use net load", then "Extend
   to others first"; ComEd: circuit-attribution.js sizeOf; every utility that
   publishes a load side: listing-circuit.js LOAD_SIZED) carries that side as its
   figure, and as its queue only a queue of LOAD its utility takes off (FirstEnergy
   Ohio), so this is the load capacity as published, less nothing else. */
function avail(r){return r.nameplate==null?null:Math.max(0,r.nameplate-(r.queue||0));}
/* Is the row's figure its utility's load side? The pass's own word on the row. */
function onLoad(r){return !!(r&&r.circuit&&r.circuit.sized==='load');}
/* One published figure off the row's record, or null: a blank is never a zero. */
function pub(r,k){var p=r&&r.published,v=p&&typeof p==='object'?p[k]:null;return typeof v==='number'&&isFinite(v)&&v>=0?v:null;}
/* TERRITORY TAGS, for prioritising a list (Tommy, 2026-12-08: "marks or tags anything in PJM
   territory or ComEd territory … a tag column so we can prioritize sites"). ONE rule, read
   by the listings table's filter, the export's Tags column, the map pins and the cards:
   `ComEd` where ComEd's own hosting map answered for the row or the utility pass named it;
   the wholesale market (`PJM`, `MISO`…) only where the SERVING UTILITY decides it
   (omega-iso-market.js, basis 'utility'). A state's default is never a tag: Illinois is
   split between PJM and MISO, and a row whose utility nobody has named says nothing. */
var MARKET_TAG={pjm:'PJM',miso:'MISO',spp:'SPP',ercot:'ERCOT',caiso:'CAISO',nyiso:'NYISO',isone:'ISO-NE'};
function tagsOf(r){
  var name=util.nameOf(r),out=[];if(!name)return out;
  if(/comed|commonwealth edison/i.test(name))out.push('ComEd');
  var m=ISO.resolve({state:r.state,utility:name});
  if(m&&m.basis==='utility'&&MARKET_TAG[m.iso])out.push(MARKET_TAG[m.iso]);
  return out;
}
function hasTag(r,tag){return tagsOf(r).some(function(t){return t.toLowerCase()===tag;});}
function select(data,b){
  var q=String(b.q||'').trim().toLowerCase().slice(0,200),page=Number(b.page||0),limit=100,minKw=Number(b.minKw||0);
  if(!Number.isInteger(page)||page<0||page>1000)throw A.httpError(400,'Invalid page');
  if(!isFinite(minKw)||minKw<0)throw A.httpError(400,'Invalid minimum');
  if(b.sort&&b.sort!=='capacity'&&b.sort!=='default')throw A.httpError(400,'Invalid sort');
  /* `id` opens one listing: a pin on the map names its row and nothing else. */
  var one=b.id!=null?String(b.id).slice(0,40):'';
  var rows=data.rows.filter(function(r){return one?r.id===one:(!q||[r.fullAddress,r.type,r.subtype].join(' ').toLowerCase().indexOf(q)>=0);});
  if(minKw>0)rows=rows.filter(function(r){var a=avail(r);return a!=null&&a>=minKw;});
  var tag=b.tag?String(b.tag).toLowerCase().slice(0,12):'';
  if(tag&&tag!=='comed'&&!Object.keys(MARKET_TAG).some(function(k){return MARKET_TAG[k].toLowerCase()===tag;}))throw A.httpError(400,'Invalid tag');
  if(tag)rows=rows.filter(function(r){return hasTag(r,tag);});
  /* Sorted by what is left on the circuit, county-wide, so the first page IS the shortlist; rows with no attributed circuit come last. */
  if(b.sort==='capacity')rows=rows.slice().sort(function(x,y){var a=avail(x),c=avail(y);if((a==null)!==(c==null))return a==null?1:-1;if(a!=null&&a!==c)return c-a;return x.id<y.id?-1:x.id>y.id?1:0;});
  if(b.bbox){var box=b.bbox;if(!['n','s','e','w'].every(function(k){return typeof box[k]==='number'&&isFinite(box[k]);})||box.n<=box.s||box.e<=box.w)throw A.httpError(400,'Invalid bounds');rows=rows.filter(function(r){return r.lat!=null&&r.lon!=null&&r.lat>=box.s&&r.lat<=box.n&&r.lon>=box.w&&r.lon<=box.e;});limit=250;}
  /* A catalogue the location pass has not finished under its CURRENT pass number (parcel-locate.js PASS): the page's Match button follows it. */
  var owed=!!(data.manifest&&Number(data.manifest.located||0)>0&&data.manifest.parcelsPass!==parcels.PASS);
  return {manifest:data.manifest,locationsOwed:owed,total:rows.length,page:page,limit:limit,rows:rows.slice(page*limit,(page+1)*limit).map(function(r){return Object.assign({},r,{tags:tagsOf(r)});}),hasMore:(page+1)*limit<rows.length};
}
module.exports=A.handler(async function(req,res){
  res.setHeader('Cache-Control','private, no-store');if(req.method!=='POST')throw A.httpError(405,'POST required');
  var caller=await A.authenticate(req),b=req.body||{},org=A.safeOrg(b.orgId||caller.orgId);
  if(!org)throw A.httpError(400,'Invalid workspace');if(!await A.canActInOrg(caller,org))throw A.httpError(403,'Not your workspace');
  await access(caller,org);
  /* Who may load and place a workspace's own listing snapshot: ClearSky staff, or an owner
     or administrator of that ACTIVE workspace acting in it (admin.clientAdmin; Tommy,
     2026-12-08: "i need the sites to be loaded … into this system", from a Solela login).
     The file is still validated row by row and can name no circuit, owner or score, and it
     lands in the caller's own workspace only. A plain member reads and exports, never loads. */
  var manages=caller.staff||(caller.orgId===org&&await A.clientAdmin(caller,org));
  var set;try{set=importer.setOf(b.set);}catch(e){throw A.httpError(400,e.message);}
  b=Object.assign({},b,{set:set});
  if(b.action==='import'){
    if(!manages)throw A.httpError(403,'Only a workspace owner or administrator, or ClearSky staff, may import listings');
    var incoming;try{incoming=importer.validate(b.catalog,org);}catch(e){throw A.httpError(400,e.message);}
    /* The file says which listing set it is; a request may repeat it, never contradict it. */
    var into=incoming.manifest.set||'';if(set&&set!==into)throw A.httpError(400,'The file belongs to a different listing set');
    /* `append:true` adds a file to the catalogue already published (a state's lease
       listings after its sale listings; one request carries about 4 MB). Rows already
       held keep their location and circuit; the scheduled worker picks up the new ones. */
    if(b.append===true){
      var held=await catalog(A.db(),org,into);if(!held.manifest)throw A.httpError(404,'No listing snapshot to add to; import the first file without append');
      var merged=importer.merge(held.rows.map(function(r){return JSON.parse(JSON.stringify(r));}),incoming.rows);
      if(merged.rows.length>importer.MAX_ROWS)throw A.httpError(400,'The catalogue would hold '+merged.rows.length+' listings; the most is '+importer.MAX_ROWS);
      var src=String(held.manifest.source||''),add=String(incoming.manifest.source||'');
      var appended=merged.added?await importer.publish(A.db(),org,{manifest:importer.carry(held.manifest,(src&&add&&src.indexOf(add)<0?src+' + '+add:src||add).slice(0,200)),rows:merged.rows},{keepCircuits:true}):null;
      if(appended)drop(org,into);
      return {imported:merged.added,kept:merged.kept,count:merged.rows.length,appended:true,manifest:appended?appended.manifest:held.manifest,starredSitesModified:false};
    }
    var result=await importer.publish(A.db(),org,b.catalog);drop(org,into);return result;
  }
  if(b.action==='details'){
    if(!caller.staff)throw A.httpError(403,'ClearSky staff required');
    var data=await catalog(A.db(),org,set);if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
    var rows=data.rows.map(function(r){return JSON.parse(JSON.stringify(r));}),tally;
    try{tally=importer.applyCaptures(rows,b.captures);}catch(e){throw A.httpError(400,e.message);}
    var published=tally.applied?await importer.publish(A.db(),org,{manifest:importer.carry(data.manifest),rows:rows},{keepCircuits:true}):null;
    if(tally.applied)drop(org,set);
    return {applied:tally.applied,unknown:tally.unknown,fields:tally.fields,detailed:published?published.manifest.detailed:(data.manifest.detailed||0),count:data.manifest.count,version:published?published.manifest.version:data.manifest.version};
  }
  if(b.action==='geocode'){
    if(!manages)throw A.httpError(403,'Only a workspace owner or administrator, or ClearSky staff, may match listings');
    return finishMatching(A.db(),org,b);
  }
  if(b.action==='circuits'){
    if(!caller.staff)throw A.httpError(403,'ClearSky staff required');
    return attributeCircuits(A.db(),org,b);
  }
  if(b.action==='utilities'){
    if(!caller.staff)throw A.httpError(403,'ClearSky staff required');
    return nameUtilities(A.db(),org,b);
  }
  if(b.action==='circuit')return readCircuit(A.db(),org,set,b,caller);
  if(b.action==='context')return readContext(A.db(),org,set,b,caller,req);
  if(b.action==='feasibility')return readFeasibility(A.db(),org,set,b,caller,req);
  if(b.action==='aerial')return readAerial(b);
  if(b.action==='label'){
    if(!manages)throw A.httpError(403,'Only a workspace owner or administrator, or ClearSky staff, may name the listings');
    var word=typeof b.label==='string'?b.label.trim():null;
    if(word===null||!LABEL.test(word))throw A.httpError(400,'A name of up to 40 letters, numbers and plain punctuation');
    await A.db().collection('toolData').doc(org).collection('tools').doc('sitefinderCatalogSets').set({kind:'sitefinder-catalog-sets',orgId:org,listingsLabel:word},{merge:true});
    return {listingsLabel:word};
  }
  if(b.action==='export')return exportRows(await shown(A.db(),org,set),b);
  if(b.action==='pins')return pinsAnswer(A.db(),org,set);
  if(b.action&&b.action!=='search')throw A.httpError(400,'Invalid action');
  var found=select(await shown(A.db(),org,set),b);found.canManage=!!manages;found.set=set;found.sets=await setsOf(A.db(),org,found);return found;
});
/* Match the listings to the map. Pass 1 runs the Census geocoder over rows it has not
   tried yet (a time budget, not a row count, bounds one call); once every row has been
   tried, the leftovers take an area centre derived from their matched neighbours. Pass 2
   then moves each pin off the street and onto its own parcel, by the county's record of
   the lot at that site address (api/_lib/parcel-locate.js): a street match is a point
   along the road, and a circuit read there can be the neighbour's. Each call publishes a
   new catalogue version so nothing is lost if the browser closes. `reset:true` clears the
   "attempted" marks and starts over; `reset:'parcels'` asks the counties again. */
async function finishMatching(db,org,b){
  var set=b.set||'',data=await catalog(db,org,set);if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
  var rows=data.rows.map(function(r){return JSON.parse(JSON.stringify(r));});
  if(b.reset===true)rows.forEach(function(r){if(r.lat==null)r.geocode={status:'unmatched',source:'US Census',accuracy:'unknown'};});
  if(b.reset==='parcels')rows.forEach(function(r){if(r.geocode&&!parcels.placed(r)){delete r.geocode.parcelTried;delete r.geocode.parcelErrors;delete r.geocode.parcelPass;}});
  var budget=Math.min(GEOCODE_BUDGET_MS,Math.max(5000,Number(b.budgetMs)||GEOCODE_BUDGET_MS)),started=Date.now();
  var pass=await geo.geocodeRows(rows,b._fetchJson||geo.fetchJson,{budgetMs:budget,concurrency:6});
  var approximate=0,streetDone=pass.remaining===0&&!pass.transportError;
  if(streetDone)approximate=geo.areaFallback(rows);
  /* The parcel pass takes what is left of the call's time. A listing set in
     another state has no county source under its rows, so its rows are skipped. */
  var lots={attempted:0,parcel:0,none:0,skipped:0,errors:0,lastError:null,remaining:parcels.candidates(rows).length},left=budget-(Date.now()-started);
  if(streetDone&&lots.remaining&&left>4000)lots=await parcels.locateRows(rows,b._fetchParcel||parcels.fetchJson,{budgetMs:left-2000,concurrency:6});
  var changed=pass.matched+approximate+lots.attempted+lots.errors>0||!!b.reset;
  var result=changed?await importer.publish(db,org,{manifest:importer.carry(data.manifest),rows:rows},{keepCircuits:true}):null;
  if(changed)drop(org,set);
  var m=result?result.manifest:data.manifest,unmatched=rows.filter(function(r){return r.lat==null;}).length;
  var parcelsDone=streetDone&&lots.remaining===0,done=parcelsDone;
  /* Mark the manifest so the scheduled worker stops re-reading a finished catalogue; a fresh import writes a new manifest without the marks. */
  var marks={};
  if(streetDone){marks.matchingDone=true;marks.matchedAt=data.manifest.matchedAt||new Date().toISOString();}
  if(parcelsDone){marks.parcelsDone=true;marks.parcelsPass=parcels.PASS;marks.parcelsAt=data.manifest.parcelsDone&&!changed&&data.manifest.parcelsAt||new Date().toISOString();}
  /* a pin that moved is another point: the capacity read comes back for it (due() asks only the listings whose reading no longer fits) */
  if(changed&&(pass.matched>0||approximate>0||lots.parcel>0))marks.readsDone=false;
  if(Object.keys(marks).length)await manifestRef(db,org,set).set(marks,{merge:true});
  return {attempted:pass.attempted,matched:pass.matched,approximate:approximate,transportError:pass.transportError,
    parcels:{attempted:lots.attempted,placed:lots.parcel,none:lots.none,skipped:lots.skipped,errors:lots.errors,lastError:lots.lastError,remaining:lots.remaining,onParcel:m.parcel||0,atAddressPoint:m.addressPoint||0,betweenLots:m.betweenLots||0},
    count:m.count,located:m.located,unmatched:unmatched,remainingToTry:pass.remaining,done:done,version:m.version||null};
}
/* The catalogue the scheduled worker should work on next: the first workspace whose
   catalogue is not marked finished and still has rows without a location. One pass per
   worker tick, so a 3,677-row catalogue completes on its own within the hour of an
   import without anyone pressing anything. */
/* Every catalogue there is: each workspace's first, then its listing sets. */
async function eachCatalogue(db,want,skip){
  var refs=await db.collection('toolData').listDocuments();
  for(var i=0;i<refs.length;i++){
    var sets=[''].concat((await setsOf(db,refs[i].id)).map(function(s){return s.key;}));
    for(var k=0;k<sets.length;k++){
      if(skip&&skip[refs[i].id+'|'+sets[k]])continue;
      var m=await refs[i].collection('tools').doc(importer.docId(sets[k])).get();
      if(!m.exists)continue;var d=m.data();
      if(d.kind==='sitefinder-catalog'&&want(d))return {org:refs[i].id,set:sets[k]};
    }
  }
  return null;
}
function orgOf(n){return n?n.org:null;}
function toMatch(d){
  if(!d.matchingDone&&Number(d.count)>Number(d.located||0))return true;
  /* Placed on the street, not yet asked for its parcel. */
  if(!d.parcelsDone&&Number(d.located||0)>0)return true;
  /* Finished under an earlier pass (api/_lib/parcel-locate.js PASS): the rows a register added since can place are asked again. */
  return !!(d.parcelsDone&&d.parcelsPass!==parcels.PASS&&Number(d.located||0)>0);
}
async function nextCatalogueToMatch(db){return orgOf(await eachCatalogue(db,toMatch));}
async function matchNextCatalogue(db,budgetMs){
  var n=await eachCatalogue(db,toMatch);if(!n)return null;
  var r=await finishMatching(db,n.org,{budgetMs:budgetMs||25000,set:n.set});r.orgId=n.org;if(n.set)r.set=n.set;return r;
}
/* Read each matched listing's serving circuit off ComEd's hosting-capacity service
   (api/_lib/circuit-attribution.js) and publish it onto the row, so a client can sort
   the whole catalogue by available kW without drawing the map. One bounded pass per
   call; the scheduled worker calls it until every matched row has been tried. A
   transport error stops the pass without marking anything, and is reported. */
async function attributeCircuits(db,org,b){
  var set=b.set||'',data=await catalog(db,org,set);if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
  var rows=data.rows.map(function(r){return JSON.parse(JSON.stringify(r));});
  if(b.reset)rows.forEach(function(r){delete r.circuit;});
  var budget=Math.min(GEOCODE_BUDGET_MS,Math.max(5000,Number(b.budgetMs)||GEOCODE_BUDGET_MS));
  var pass=await circ.attributeRows(rows,b._fetchJson||comed.fetchJson,{budgetMs:budget,concurrency:4});
  var changed=pass.attempted>0||!!b.reset;
  var result=changed?await importer.publish(db,org,{manifest:importer.carry(data.manifest),rows:rows},{keepCircuits:true}):null;
  if(changed)drop(org,set);
  var m=result?result.manifest:data.manifest,done=pass.remaining===0&&!pass.transportError;
  /* A publish writes a fresh manifest, so the geocoding mark is carried over; the circuits mark stops the worker re-reading a finished catalogue. */
  var marks={};
  if(result)['matchingDone','matchedAt','parcelsDone','parcelsAt','parcelsPass'].forEach(function(k){if(data.manifest[k]!==undefined)marks[k]=data.manifest[k];});
  if(done){marks.circuitsDone=true;marks.circuitsAt=new Date().toISOString();marks.circuitsLadder=circ.VERSION;}
  if(Object.keys(marks).length)await manifestRef(db,org,set).set(marks,{merge:true});
  return {attempted:pass.attempted,attributed:pass.attributed,block:pass.block,none:pass.none,transportError:pass.transportError,
    count:m.count,circuits:m.circuits||0,circuitsBlock:m.circuitsBlock||0,circuitsTried:m.circuitsTried||0,remainingToTry:pass.remaining,done:done,version:m.version||null};
}
/* The catalogue whose matched rows have not all been asked for a circuit yet. Geocoding
   comes first (matchNextCatalogue); a row placed later is picked up on the next pass
   because every publish resets the manifest's marks. */
function toAttribute(d){
  if(!d.circuitsDone&&Number(d.located||0)-Number(d.approximate||0)>Number(d.circuitsTried||0))return true;
  /* A new ladder RE-READS rows already tried (ladder 4: every attributed row, for its two sides), which is rarely one call's
     work, and each call's publish writes a fresh manifest without the done mark while every row still counts as tried. The
     manifest's own count of rows still to ask (circuitsDue, api/_lib/site-catalog.js) brings the worker back until none is left. */
  if(!d.circuitsDone&&Number(d.circuitsDue||0)>0)return true;
  /* Finished under an earlier ladder (layer 75 alone): its empty rows are asked again, down the block grains. */
  return !!(d.circuitsDone&&d.circuitsLadder!==circ.VERSION&&Number(d.located||0)>Number(d.approximate||0));
}
async function nextCatalogueToAttribute(db){return orgOf(await eachCatalogue(db,toAttribute));}
/* A set with nothing for ComEd (every listing in another state) is marked and passed in the
   same call, so fourteen state sets do not cost fourteen ticks before Illinois is reached. */
async function attributeNextCatalogue(db,budgetMs){
  var skip={},start=Date.now(),budget=budgetMs||25000,r=null;
  for(var tries=0;tries<40;tries++){
    var n=await eachCatalogue(db,toAttribute,skip);if(!n)return null;
    r=await attributeCircuits(db,n.org,{budgetMs:Math.max(5000,budget-(Date.now()-start)),set:n.set});r.orgId=n.org;if(n.set)r.set=n.set;
    if(r.attempted>0||!r.done||Date.now()-start>budget-8000)return r;
    skip[n.org+'|'+n.set]=true;r=null;   /* marked, nothing asked: the turn is not spent */
  }
  return r;
}
/* THE SAME READ, FOR EVERY LISTING, IN THE BACKGROUND (2026-12-09, Tommy: "the blue dots
   have no circuit read yet, that needs to be fixed ... to reflect the real time data"). One
   bounded pass per call over the listings listing-circuit.js says are due (a state whose
   wired utilities are all on its BULK allowlist; nothing read at this position in thirty
   days): each is asked of the national door exactly as a person's click asks it, a few at a
   time, and the answers are kept beside the catalogue, never published into it. An answer
   the utility's map did not give is never kept as an answer: the listing is only marked as
   asked, so the pass moves on and comes back to it in a day, and it still reads "not read
   yet". When the maps answer nothing at all the pass stops and marks nothing. */
var READ_FAILS=6,READ_BUDGET_MS=44000;
async function readListings(db,org,b){
  var set=b.set||'',data=await catalog(db,org,set);if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
  var H=require('./hosting-capacity')._helpers,reads=await LC.load(db,org,set),todo=LC.due(data.rows,reads,Date.now());
  var budget=Math.min(READ_BUDGET_MS,Math.max(5000,Number(b.budgetMs)||25000)),start=Date.now(),conc=Math.max(1,Math.min(8,Number(b.concurrency)||3));
  var deps=b._deps||{fetchJson:H.liveFetchJson,now:Date.now,log:function(){},db:function(){return A.isDegraded&&A.isDegraded()?null:db;}};
  /* `why` says what each failure was, for the worker's log: a pass that keeps nothing must say why
     (2026-12-09: Maryland sat at 1,960 of 3,375 for two hours and the log held nothing). One odd
     answer never throws the pass: it is a failure like any other. */
  var i=0,asked=0,read=0,none=0,failed=0,stop=false,keep={},miss={},why={};
  function fail(k){why[k]=(why[k]||0)+1;}
  async function worker(){
    while(!stop&&i<todo.length&&Date.now()-start<budget){
      var r=todo[i++],answer=null,rd=null;
      try{answer=await H.run({lat:r.lat,lng:r.lon,mode:'storage'},deps);}catch(e){answer=null;fail('threw: '+String(e&&e.message||e).slice(0,60));}
      asked++;
      try{
        if(answer&&LC.storable(answer))rd=LC.reading(answer,new Date().toISOString(),await loadBeside(H,answer,r.lat,r.lon,deps));
        else if(answer)fail(answer.coverage==='unreachable'?'unreachable':(answer.territory&&answer.territory.approximate)?'territory approximate':(answer.body&&answer.body.sideUnanswered)?'a side did not answer':'not kept ('+String(answer.coverage).slice(0,20)+')');
        if(rd&&!LC.fits(r,rd)){rd=null;fail('does not fit the row');}
      }catch(e){rd=null;fail('reading threw: '+String(e&&e.message||e).slice(0,60));}
      if(!rd){failed++;miss[r.id]=LC.missed(r.lat,r.lon,new Date().toISOString());if(failed>=READ_FAILS&&!read&&!none)stop=true;continue;}
      keep[r.id]=rd;if(rd.circuit)read++;else none++;
    }
  }
  var ws=[];for(var k=0;k<conc;k++)ws.push(worker());
  await Promise.all(ws);
  /* nothing answered at all: the maps are down, not these listings; mark none of them */
  if(read+none>0)Object.keys(miss).forEach(function(id){keep[id]=miss[id];});
  var kept=Object.keys(keep).length?await LC.saveMany(db,org,set,keep):0;
  if(kept)delete READS[keyOf(org,set)];
  var remaining=todo.length-kept,done=remaining===0;
  /* The mark stops the worker walking a finished set every tick. It lapses with the readings
     (REFRESH_DAYS), or in RETRY_DAYS while a listing's map has still to answer. */
  if(done){
    /* ... and while a listing of this pass's states holds a figure whose LOAD side has still to be read (its
       load map did not answer, or the reading was kept before that side was: listing-circuit.js unsized) */
    var inPass={},passStates=LC.bulkStates();data.rows.forEach(function(r){if(passStates.indexOf(String(r.state||'').trim().toUpperCase())>=0)inPass[r.id]=true;});
    var waits=function(id,rd){return rd.coverage==='unreachable'||(inPass[id]===true&&LC.unsized(rd));};
    var waiting=0;Object.keys(reads).forEach(function(id){if(!keep[id]&&waits(id,reads[id]))waiting++;});
    Object.keys(keep).forEach(function(id){if(waits(id,keep[id]))waiting++;});
    await manifestRef(db,org,set).set({readsDone:true,readsAt:new Date().toISOString(),readsWaiting:waiting,readsFor:LC.signature()},{merge:true});
  }
  var out={asked:asked,read:read,none:none,failed:failed,kept:kept,remainingToRead:remaining,done:done,stopped:stop,count:data.manifest.count,ms:Date.now()-start};
  if(failed)out.why=why;
  return out;
}
/* It does not wait for ComEd's pass: due() already leaves out a listing ComEd answered, and
   Illinois is not a state this pass reads (2026-12-09: the wait put every other state's
   capacity behind 13,000 Illinois listings). */
function toRead(d){
  /* marked for other states than the pass reads now (a utility joined the list since): walk it again */
  if(d.readsFor!==LC.signature())return true;
  return !d.readsDone||!(Date.parse(d.readsAt||'')>Date.now()-(d.readsWaiting>0?LC.RETRY_DAYS:LC.REFRESH_DAYS)*86400000);
}
async function nextCatalogueToRead(db){return orgOf(await eachCatalogue(db,toRead));}
/* A set with nothing due (no listing in a state this pass reads) is marked and passed in the same call. */
async function readNextCatalogue(db,budgetMs){
  var skip={},start=Date.now(),budget=budgetMs||25000,r=null,stuck=null,walked=[],broke=[];
  function told(x){if(x){if(walked.length)x.walked=walked;if(broke.length)x.broke=broke;}return x||(broke.length?{asked:0,kept:0,broke:broke,walked:walked}:null);}
  for(var tries=0;tries<40;tries++){
    var n=await eachCatalogue(db,toRead,skip);if(!n)return told(stuck);
    /* a set whose read throws is said (the worker logs it) and does not hold the sets after it */
    try{r=await readListings(db,n.org,{budgetMs:Math.max(5000,budget-(Date.now()-start)),set:n.set,concurrency:8});}
    catch(e){broke.push((n.set||'(first)')+': '+String(e&&e.message||e).slice(0,120));skip[n.org+'|'+n.set]=true;r=null;if(Date.now()-start>budget-8000)return told(stuck);continue;}
    r.orgId=n.org;if(n.set)r.set=n.set;walked.push((n.set||'(first)')+' '+r.asked+'/'+r.kept);
    /* this set's maps answered nothing at all (a utility's server is down): the other sets are not made to wait behind it */
    if(r.stopped&&!r.kept&&Date.now()-start<budget-8000){skip[n.org+'|'+n.set]=true;stuck=r;r=null;continue;}
    if(r.asked>0||!r.done||Date.now()-start>budget-8000)return told(r);
    skip[n.org+'|'+n.set]=true;r=null;   /* marked, nothing asked: the turn is not spent */
  }
  return told(r||stuck);
}
/* WHAT THE WORKER DOES NEXT (2026-12-09, Tommy: "we need the hosting capacity information
   from the utilities in the tool please asap"). The four passes ran as one chain, places
   and parcels first, so no capacity was read until 86,000 listings had been asked for their
   parcel: weeks. Now each tick has a first choice, in a rotation where capacity holds four
   turns in six (the other utilities' maps, ComEd, and again), the utility's name one and
   places and parcels one; a pass with nothing to do gives its turn to the next in its
   order, so nothing waits on anything and nothing starves. One pass a tick, as before. */
/* TWO LANES (later the same day, Tommy: "all of pjm should have that hosting capacity map
   information so that the energy cards are active and accurate"). Sharing one turn a minute
   with ComEd, names and parcels, the other utilities' capacity was going to take most of a
   day. The capacity read now has a lane of its own (`lane:'read'`, its own schedule and
   lease in api/logic-worker.js) and runs every minute, eight listings at a time; ComEd,
   the utility's name, and places and parcels keep the rotation, ComEd first on three ticks
   in six. The lanes never write the same thing: the read lane writes only its readings
   (sitefinderReads) and its own marks on the manifest (a merge), the rotation the rows. */
var PASS_ROTATION=['comed','match','comed','name','comed','match'];
var PASS_ORDER={comed:['comed','name','match'],name:['name','comed','match'],match:['match','comed','name']};
function passOrder(tick){var n=Math.floor(Number(tick)||0);return PASS_ORDER[PASS_ROTATION[((n%PASS_ROTATION.length)+PASS_ROTATION.length)%PASS_ROTATION.length]].slice();}
async function runNextPass(db,tick,passes,lane){
  passes=passes||{read:function(){return readNextCatalogue(db,44000);},comed:function(){return attributeNextCatalogue(db,25000);},
    name:function(){return nameNextCatalogue(db,25000);},match:function(){return matchNextCatalogue(db,25000);}};
  var order=lane==='read'?['read']:passOrder(tick);
  for(var i=0;i<order.length;i++){var r=await passes[order[i]]();if(r){r.pass=order[i];return r;}}
  return null;
}
/* Name the serving utility for matched rows ComEd's map had nothing for
   (api/_lib/utility-attribution.js). One bounded pass per call, published onto the rows;
   the scheduled worker calls it after the circuits are done. */
async function nameUtilities(db,org,b){
  var set=b.set||'',data=await catalog(db,org,set);if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
  var rows=data.rows.map(function(r){return JSON.parse(JSON.stringify(r));});
  if(b.reset)rows.forEach(function(r){delete r.utility;});
  var budget=Math.min(GEOCODE_BUDGET_MS,Math.max(5000,Number(b.budgetMs)||GEOCODE_BUDGET_MS));
  var pass=await util.attributeRows(rows,b._fetchJson||util.fetchJson,{budgetMs:budget,concurrency:3});
  var changed=pass.attempted>0||!!b.reset;
  var result=changed?await importer.publish(db,org,{manifest:importer.carry(data.manifest),rows:rows},{keepCircuits:true}):null;
  if(changed)drop(org,set);
  var done=pass.remaining===0&&!pass.transportError,marks={};
  /* A publish writes a fresh manifest: the earlier passes' marks are carried over. */
  if(result)['matchingDone','matchedAt','parcelsDone','parcelsAt','parcelsPass','circuitsDone','circuitsAt','circuitsLadder','readsDone','readsAt','readsWaiting'].forEach(function(k){if(data.manifest[k]!==undefined)marks[k]=data.manifest[k];});
  if(done){marks.utilitiesDone=true;marks.utilitiesAt=new Date().toISOString();marks.utilitiesLadder=util.VERSION;}
  if(Object.keys(marks).length)await manifestRef(db,org,set).set(marks,{merge:true});
  return {attempted:pass.attempted,named:pass.named,none:pass.none,transportError:pass.transportError,
    count:(result?result.manifest:data.manifest).count,remainingToTry:pass.remaining,done:done,version:(result?result.manifest:data.manifest).version||null};
}
/* Finished under an earlier version (Illinois rows only): walked again, for the listings in other states. */
function toName(d){return !!d.circuitsDone&&(!d.utilitiesDone||d.utilitiesLadder!==util.VERSION);}
async function nextCatalogueToName(db){return orgOf(await eachCatalogue(db,toName));}
async function nameNextCatalogue(db,budgetMs){
  var n=await eachCatalogue(db,toName);if(!n)return null;
  var r=await nameUtilities(db,n.org,{budgetMs:budgetMs||25000,set:n.set});r.orgId=n.org;if(n.set)r.set=n.set;return r;
}
/* The whole catalogue as a list, for a spreadsheet: every listing with its utility, its
   circuit and what is left on it, and the listing's own link. Read-only, any member of
   the workspace; `part` pages it so one answer stays well inside the response limit.
   Available kW is the published hosting capacity less the queue, as `avail` has it; a
   row with no circuit says nothing, never 0. */
/* Every placed listing as a pin, for the map: [id, lat, lon, lease 0|1, available kW or
   null, approximate 0|1, circuit 0 not asked yet | 1 asked, none published | 2 on a circuit,
   on its parcel 0|1, circuit read at the address 1 | in a block 0, read from its own utility's map 1 | ComEd's pass 0,
   … and, only where one side of the circuit is at zero and the other is not, which side still has capacity and its kW;
   and, only where the figure is the utility's load side, that it is and what the generation side publishes].
   One compact answer for the whole catalogue (a state is under a megabyte), so the map can
   show all of it at once; a pin carries no address, price or owner, and the card is read
   through the ordinary search by id. Any member of the workspace. */
function pinsOf(data){
  if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
  var pins=[],onParcel=0,atAddressPoint=0,betweenLots=0,listingPosition=0;
  data.rows.forEach(function(r){
    if(r.lat==null||r.lon==null)return;
    var has=!!(r.circuit&&r.circuit.status==='attributed'),a=has?avail(r):null,p=r.geocode&&r.geocode.precision,lot=p==='parcel'?1:p==='address'?2:p==='between'?3:(r.geocode&&r.geocode.status==='matched'&&r.geocode.source===importer.LISTING_PIN?4:0);
    if(lot===1)onParcel++;else if(lot===2)atAddressPoint++;else if(lot===3)betweenLots++;else if(lot===4)listingPosition++;
    var pin=[r.id,Math.round(r.lat*1e5)/1e5,Math.round(r.lon*1e5)/1e5,r.listed&&r.listed.forLease?1:0,a==null?null:Math.round(a),
      r.geocode&&r.geocode.status==='matched'?0:1,has?2:(r.circuit&&r.circuit.attempted?1:0),lot,has&&r.circuit.addressResolved===false?0:1,r.circuit&&r.circuit.national?1:0,
      /* [10] territory tags as bits: 1 ComEd, 2 PJM. */
      (function(t){return (t.indexOf('ComEd')>=0?1:0)+(t.indexOf('PJM')>=0?2:0);})(tagsOf(r)),
      /* [11] 1 = the figure is to VERIFY (listing-circuit.js verifyOf; ComEd's own: a circuit not resolved at the address).
         [12] where there is no circuit figure, the nearest transmission station's load limit, MW (never a circuit's kW). */
      r.circuit&&r.circuit.national?((r.circuit.verify&&r.circuit.verify.length)?1:0):(has&&r.circuit.addressResolved===false?1:0),
      !has&&r.circuit&&r.circuit.station&&typeof r.circuit.station.loadMw==='number'?r.circuit.station.loadMw:null];
    /* [13],[14] ONE SIDE AT ZERO (2026-12-23), only on a pin that has it: nothing is left for a battery that charges
       and exports, and the utility still publishes capacity on the other side. [13] 1 = the LOAD side has [14] kW
       (no generation capacity); 2 = the GENERATION side has [14] kW (no load capacity). The pin is then never the
       struck-out "0 kW" of a circuit with nothing (circuit-attribution.js standing). */
    var one=has?circ.standing(r,a):null;
    if(one)pin.push(one.side==='load'?1:2,Math.round(one.kw));
    /* [15],[16] SIZED ON THE LOAD SIDE (2026-12-29, "Use net load"), only on a pin whose figure [4] is its utility's
       load side as published: [15] 1, and [16] what the generation side publishes, kW (null: not published), so the
       pin can say which figure it shows and that a 2,810 kW circuit has no generation capacity. [13] is then 0 and
       [14] null unless a side stands at zero, which keeps a page loaded before this reading the pin as it did. */
    if(has&&onLoad(r)){if(!one)pin.push(0,null);pin.push(1,pub(r,'PV_HC_kW')!=null?Math.round(pub(r,'PV_HC_kW')):null);}
    pins.push(pin);
  });
  return {version:data.manifest.version,total:data.rows.length,placed:pins.length,unplaced:data.rows.length-pins.length,onParcel:onParcel,atAddressPoint:atAddressPoint,betweenLots:betweenLots,listingPosition:listingPosition,pins:pins};
}
/* The pins carry the workspace's listing sets too: the map draws every set, so it has to
   learn which there are in any view, not only after the listings tab has been opened. A
   workspace whose listings are all in sets has no first catalogue; that is still an
   answer (no dots, the sets named), never a 404 that would leave the map empty. */
async function pinsAnswer(db,org,set){
  var mark={},held=await shown(db,org,set),named=await setsOf(db,org,mark);
  var pinned=!held.manifest&&!set&&named.length?{version:'',total:0,placed:0,unplaced:0,onParcel:0,atAddressPoint:0,betweenLots:0,listingPosition:0,pins:[]}:pinsOf(held);
  pinned.set=set||'';pinned.sets=named;pinned.listingsLabel=mark.listingsLabel||'';return pinned;
}
var EXPORT_COLUMNS=['Address','City','State','ZIP','Property type','Listing','Asking price','Lease rate','Building SF','Acres','Utility','Circuit','Substation','Published hosting capacity kW','Queued kW','Available kW','Capacity read','Location','Latitude','Longitude','Crexi link','Listing seen',
  /* What to sort or filter a sheet by: ComEd territory, and the wholesale market the serving utility is in (tagsOf). */
  'Tags',
  /* How to reach the listing and its people. The address in one cell, the listing's own
     number on Crexi, a map link; then what the captured listing page names: the firm,
     up to three brokers, and any other number or address printed on it. These are blank
     until a listing's page has been captured (the staff bookmarklet): the list import
     carries no people, and nothing is guessed. */
  'Full address','Property subtype','Crexi listing ID','Google Maps link','Listing headline','Listed by',
  'Broker 1','Broker 1 firm','Broker 1 phone','Broker 1 email','Broker 2','Broker 2 firm','Broker 2 phone','Broker 2 email',
  'Broker 3','Broker 3 firm','Broker 3 phone','Broker 3 email','Other phone on listing','Other email on listing','Listing details captured',
  /* THE CIRCUIT AS ITS UTILITY NAMES IT, BOTH PUBLISHED SIDES AND WHICH ONE THE CAPACITY IS (2026-12-29, after
     480-484 W 16th St in Chicago Heights; Tommy: "we show the subtation and the feeder etc we are not giving accurate
     deatils"), last, so every column before keeps its place. ComEd names a circuit and its substation twice (Feeder
     and Feeder Alias, Substation and Substation Alias); the Substation column above is the key a circuit is filed
     under, which on ComEd is the ALIAS. Substation name is the one the utility's map leads with, blank where the row
     holds only the alias (a row not read again since the names were kept). A side the utility does not publish is
     blank, never 0. Capacity basis: "load" (the load side as published), "both" (the smaller side or the utility's own
     battery figure, less its queue) or "generation". */
  'Feeder alias','Substation name','Substation alias','Battery profile exists?','Load capacity kW','Generation capacity kW','Both ways kW','Capacity basis'];
var EXPORT_PART=5000;
function fullAddress(r){return r.fullAddress||[r.addr,r.city,[r.state,r.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');}
function reach(r){
  var d=r.detail||{},b=Array.isArray(d.brokers)?d.brokers:[],full=fullAddress(r),out;
  out=[full,r.subtype||'',String(r.id||'').replace(/^crexi:(lease-)?/,''),full?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(full):'',d.headline||'',d.listedBy||''];
  for(var i=0;i<3;i++)out.push(b[i]&&b[i].name||'',b[i]&&b[i].firm||'',b[i]&&b[i].phone||'',b[i]&&b[i].email||'');
  out.push(d.phone||'',d.email||'',d.capturedAt?String(d.capturedAt).slice(0,10):'');
  return out;
}
/* The last eight columns of the sheet (EXPORT_COLUMNS says what each is). ComEd's row: by ComEd's own pass (not
   national) or ComEd answering through the utility lookup. */
function circuitNames(r,has){
  if(!has)return ['','','','','','','',''];
  var p=r.published&&typeof r.published==='object'?r.published:{},nat=r.circuit&&r.circuit.national?r.circuit:null,comed=!nat||nat.utilityKey==='comed';
  function s(v){return typeof v==='string'?v.trim():'';}
  function n(k){var v=pub(r,k);return v==null?'':v;}
  var sub=comed?s(p.SS):s(r.sub),alias=comed?s(p.SS_N)||s(r.sub):'',fa=s(p.Feeder_N);
  if(alias&&alias===sub)alias='';
  if(fa&&fa===s(r.feederId))fa='';
  var basis=onLoad(r)?'load':(nat&&/^gen/.test(String(nat.basis||''))?'generation':'both');
  return [fa,sub,alias,s(p.FDR_BP),n('EV_HC_kW'),n('PV_HC_kW'),n('BESS_HC'),basis];
}
function exportRows(data,b){
  if(!data.manifest)throw A.httpError(404,'No listing snapshot imported for this workspace');
  var part=Number(b.part||0),parts=Math.max(1,Math.ceil(data.rows.length/EXPORT_PART));
  if(!Number.isInteger(part)||part<0||part>=parts)throw A.httpError(400,'Invalid part');
  var rows=data.rows.slice(part*EXPORT_PART,(part+1)*EXPORT_PART).map(function(r){
    var l=r.listed||{},a=avail(r),has=!!(r.circuit&&r.circuit.status==='attributed');
    var where=r.lat==null?'not placed':(r.geocode&&r.geocode.precision==='parcel'?'on the parcel ('+(r.geocode.county||'county')+' record'+(r.geocode.pin?' '+r.geocode.pin:'')+')':r.geocode&&r.geocode.precision==='address'?'county address point ('+(r.geocode.county||'county')+(r.geocode.pin?', parcel '+r.geocode.pin:'')+')':r.geocode&&r.geocode.precision==='between'?'between the neighbouring lots ('+(r.geocode.county||'county')+' records '+(r.geocode.pin||'')+')':r.geocode&&r.geocode.status==='matched'?(r.geocode.source===importer.LISTING_PIN?'listing position':'street match, not the parcel'):'area centre, not the parcel');
    var grain=has?(r.circuit.addressResolved===false?r.circuit.grain||'block':'at the address'):'';
    /* another utility's reading: confirmed at the address, or to VERIFY and why (listing-circuit.js verifyOf); a transmission station is named as one, never as kW */
    if(r.circuit&&r.circuit.national){var vf=r.circuit.verify||[],sn=r.circuit.station;
      if(has)grain=vf.length?'VERIFY with the utility: '+LC.verifyText(vf):'at the address, direct from the utility';
      else if(sn)grain='VERIFY: no circuit is published; nearest '+sn.utility+' transmission station '+sn.name+', '+sn.loadMw+' MW load limit, '+sn.miles+' mi (not this site\'s circuit)';}
    /* SIZED ON THE LOAD SIDE (2026-12-29): the capacity is the utility's load side as published, and the sheet says
       so where it says how the figure was read, with what the generation side has beside it. The Queued column is
       then what the utility publishes in its queue (generation waiting to connect), which is NOT taken off the
       figure: blank where it publishes none, never a 0 that reads as an empty queue. */
    var sizedLoad=has&&onLoad(r),queued=has?(sizedLoad?(pub(r,'Feeder_Q')!=null?pub(r,'Feeder_Q'):''):(r.queue||0)):'';
    if(sizedLoad){
      /* "net" is ComEd's own word for its two figures and no other utility's */
      var nat=r.circuit.national?r.circuit:null,net=!nat||nat.utilityKey==='comed'?'net ':'',g=nat&&nat.gen,both=nat&&nat.both;
      grain+=(grain?'; ':'')+net+'load capacity'+(pub(r,'PV_HC_kW')!=null?', '+net+'generation capacity '+pub(r,'PV_HC_kW')+' kW':', generation side not published');
      /* a restriction on new generation, a queue of LOAD and the utility's own battery figure, each said where it is one */
      if(g&&g.capKw!=null)grain+=' (restricted to '+g.capKw+' kW of new generation)';
      if(nat&&nat.loadQueuedKw>0)grain+='; '+nat.loadQueuedKw+' kW of load in queue, '+(nat.loadQueue==='subtract'?'taken off the capacity':'not taken off');
      if(both)grain+='; the utility\'s own battery figure, both ways, '+both.kw+' kW'+(both.other?' on '+(both.id||both.name||'another circuit'):'');
    }
    return [r.addr||'',r.city||'',r.state||'',r.zip||'',r.type||'',l.forLease?(l.forSale?'sale & lease':'for lease'):'for sale',
      l.askPrice!=null?l.askPrice:'',l.askRate||'',r.sqft!=null?r.sqft:'',r.lotAcres!=null?r.lotAcres:'',util.nameOf(r),
      has?r.feederId:'',has?(r.sub||''):'',has&&r.nameplate!=null?r.nameplate:'',queued,has&&a!=null?a:'',grain,
      where,r.lat!=null?r.lat:'',r.lon!=null?r.lon:'',l.url||'',r.observedAt||'',tagsOf(r).join('; ')].concat(reach(r),circuitNames(r,has));
  });
  return {columns:EXPORT_COLUMNS,rows:rows,part:part,parts:parts,total:data.rows.length,version:data.manifest.version,
    source:data.manifest.source,note:'Snapshot, not a live feed. A published hosting-capacity map is an estimate: a circuit that reads as having nothing left is verified with the utility before a site on it is ruled out. The last eight columns give the circuit as its utility names it (ComEd: Feeder alias, and the Substation name its map leads with beside the Substation alias the Substation column holds), both published sides, and Capacity basis: which of them the capacity is. Where a utility publishes a load side, capacity is that side as published, which a battery is sized on (ComEd: its Estimated Net Load Capacity; a range: its low end): Capacity read says "load capacity" and gives the generation side beside it; Queued kW is the generation waiting in the utility\'s queue and is not taken off that figure, and a queue of load is named in Capacity read with whether it was taken off. A row not read again since that rule (2026-12-29), and any utility that publishes generation only, still shows the published figure less its queue, with no "load capacity" in Capacity read. ComEd: the circuit is the one at the address where ComEd publishes one there, else the best circuit in the block (Capacity read says which). Any other utility: read at the listing\'s point; the rest are named only. Broker and contact columns are filled for listings whose Crexi page has been captured; the rest are blank, not unknown.'};
}
module.exports._helpers={readCircuit:readCircuit,readContext:readContext,readFeasibility:readFeasibility,readAerial:readAerial,liveVicinity:liveVicinity,passOrder:passOrder,runNextPass:runNextPass,shown:shown,readListings:readListings,nextCatalogueToRead:nextCatalogueToRead,readNextCatalogue:readNextCatalogue,setsOf:setsOf,pinsAnswer:pinsAnswer,eachCatalogue:eachCatalogue,pinsOf:pinsOf,nameUtilities:nameUtilities,nextCatalogueToName:nextCatalogueToName,nameNextCatalogue:nameNextCatalogue,exportRows:exportRows,tagsOf:tagsOf,select:select,catalog:catalog,finishMatching:finishMatching,nextCatalogueToMatch:nextCatalogueToMatch,matchNextCatalogue:matchNextCatalogue,
  attributeCircuits:attributeCircuits,nextCatalogueToAttribute:nextCatalogueToAttribute,attributeNextCatalogue:attributeNextCatalogue};
