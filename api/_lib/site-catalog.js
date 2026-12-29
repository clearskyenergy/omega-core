/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var crypto=require('crypto'),same=require('util').isDeepStrictEqual,detail=require('./listing-detail'),circuits=require('./circuit-attribution');
/* Rows per page document. Was 100; a row that carries a captured listing page
   (detailText, up to 3,000 chars) is several times the size of a search-card
   row, and a page document has to stay well inside Firestore's 1 MB. */
var PAGE_ROWS=50;
/* The most rows one workspace's catalogue holds. Was 10,000 (one county, for sale);
   a state's sale and lease listings together are past that. 20,000 rows is 400 page
   documents, inside one Firestore batch (500 writes). */
var MAX_ROWS=20000;
/* Page documents read or written together (see publish). */
var GROUP=40;
/* A listing's page on Crexi: for sale /properties/<n>/…, for lease /lease/properties/<n>/….
   The two number their listings apart, so a lease row's id says so (crexi:lease-<n>). */
var LISTING_URL=/^https:\/\/www\.crexi\.com\/(lease\/)?properties\/(\d+)\//;
/* A workspace's catalogue is one snapshot of at most MAX_ROWS; a second market is a second
   snapshot beside it, a LISTING SET (a state of a battery network, say): its own manifest
   and pages under its own key, read, placed and exported exactly as the first is. The
   set is named by the prepared file's own manifest (`set`, with a `label` and the
   `network` it belongs to); a file that names none is the workspace's first catalogue,
   as before. `sitefinderCatalogSets` lists a workspace's sets for the picker and the worker. */
var SET=/^[a-z0-9][a-z0-9-]{0,23}$/;
function setOf(v){if(v===undefined||v===null||v==='')return '';if(typeof v!=='string'||!SET.test(v))throw Error('Invalid listing set');return v;}
function docId(set){return set?'sitefinderCatalog__'+set:'sitefinderCatalog';}
function word(v,n){return String(v==null?'':v).replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);}
/* What a re-publish carries from the manifest it read: the set and its names. */
function carry(m,source){var o={orgId:m.orgId,source:source===undefined?m.source:source};if(m.set){o.set=m.set;o.label=m.label;o.network=m.network;}return o;}
/* A position the listing itself published (the map pin on its Crexi page). It is a street
   position, said to be the listing's and never Census's. */
var LISTING_PIN='Crexi listing';
function listingOf(url){var m=LISTING_URL.exec(String(url||''));return m?{lease:!!m[1],n:m[2],id:'crexi:'+(m[1]?'lease-':'')+m[2]}:null;}
/* `opts.keepCircuits`: a server pass (circuit attribution, a re-publish after
   geocoding or a captured page) carries each row's attributed circuit through;
   a staff import never does, so an uploaded file cannot name a circuit. */
function validate(data,org,opts){
  if(!data||!data.manifest||data.manifest.orgId!==org||!Array.isArray(data.rows)||!data.rows.length||data.rows.length>MAX_ROWS)throw Error('Invalid catalog or destination');
  var ids=new Set();
  var rows=data.rows.map(function(r){
    var L=r&&r.listed?listingOf(r.listed.url):null;
    if(!r||!/^crexi:(lease-)?\d+$/.test(r.id)||ids.has(r.id)||!r.addr||!L)throw Error('Invalid or duplicate listing');
    ids.add(r.id);var placed=r.lat!==null&&r.lon!==null;
    if(r.id!==L.id)throw Error('Listing identity does not match URL');
    if(placed&&(!(typeof r.lat==='number')||!(typeof r.lon==='number')||!isFinite(r.lat)||!isFinite(r.lon)||Math.abs(r.lat)>90||Math.abs(r.lon)>180))throw Error('Invalid coordinates');
    /* A placed row carries its evidence: a Census match, or an area centre derived from
       matched neighbours (api/_lib/geocode-listings.js). Either way the card can say
       how good the pin is; a bare coordinate cannot. */
    if(placed&&(!r.geocode||(r.geocode.status!=='matched'&&!(r.geocode.status==='approximate'&&typeof r.geocode.accuracy==='string'))))throw Error('Location evidence required');
    var out={};['id','listingId','addr','city','state','zip','fullAddress','type','subtype','sqft','lotAcres','observedAt','sourceText','geocode'].forEach(function(k){if(r[k]!==undefined)out[k]=r[k];});
    /* A captured listing page: typed fields only, and the trimmed text they were read from. */
    if(r.detail&&typeof r.detail==='object'){out.detail=detail.sanitize(r.detail);if(typeof r.detailText==='string')out.detailText=detail.trimText(r.detailText);}
    out.lat=placed?r.lat:null;out.lon=placed?r.lon:null;out.photos=[];out.owner={name:''};out.feederId='';out.annualKwh=null;out.src='crexi-import';
    if(opts&&opts.keepCircuits&&placed&&r.circuit&&typeof r.circuit==='object'&&r.circuit.attempted===true){
      var c=r.circuit,st=c.status==='attributed'?'attributed':'none';
      out.circuit={attempted:true,status:st,at:String(c.at||'').slice(0,40),source:String(c.source||'').slice(0,160),service:String(c.service||'').slice(0,80)};
      /* Which ladder read it, and at which of ComEd's grains (api/_lib/circuit-attribution.js):
         layer 75 is the circuit at the address; 71-74 are the best circuit in a block. */
      if(Number.isInteger(c.ladder)&&c.ladder>0&&c.ladder<100)out.circuit.ladder=c.ladder;
      if(st==='attributed'&&Number.isInteger(c.layer)&&c.layer>=0&&c.layer<1000){out.circuit.layer=c.layer;out.circuit.addressResolved=c.addressResolved===true;out.circuit.grain=String(c.grain||'').slice(0,80);}
      /* Which published figure the row's nameplate is (circuit-attribution.js sizeOf, 2026-12-29): 'load', ComEd's
         net load capacity with nothing taken off it; 'storage', the both-ways figure less the queue, where ComEd
         leaves the load side blank. The pass's own word, carried like the circuit and never taken from an upload:
         the card, the pin and the export read it to say what the figure is. */
      if(st==='attributed'&&(c.sized==='load'||c.sized==='storage'))out.circuit.sized=c.sized;
      if(st==='attributed'){
        if(typeof r.feederId!=='string'||!r.feederId.trim()||r.feederId.length>24||typeof r.nameplate!=='number'||!isFinite(r.nameplate)||r.nameplate<0)throw Error('Invalid circuit attribution');
        out.feederId=r.feederId.trim();out.sub=String(r.sub||'').slice(0,40);out.nameplate=r.nameplate;out.queue=typeof r.queue==='number'&&isFinite(r.queue)&&r.queue>0?r.queue:0;
        /* What the utility publishes for the circuit (api/_lib/circuit-attribution.js publishedOf): its generation
           side, its load side, its battery figure and its queue, each a number or left out, never a zero for a
           blank. A server pass's answer, carried like the circuit and never taken from an upload; the card reads
           it to say which side a zero is (2026-12-23). */
        if(r.published&&typeof r.published==='object'){
          var pb={};['PV_HC_kW','EV_HC_kW','BESS_HC','Feeder_Q'].forEach(function(k){var v=r.published[k];if(typeof v==='number'&&isFinite(v)&&v>=0)pb[k]=v;});
          if(pb.PV_HC_kW!=null||pb.EV_HC_kW!=null||pb.BESS_HC!=null){pb.FEEDER=out.feederId;pb.SS_N=out.sub;
            /* ComEd's second names for the circuit and its substation, and its battery profile (2026-12-29): short strings, kept as published */
            [['Feeder_N',40],['SS',40],['FDR_BP',8]].forEach(function(k){var v=r.published[k[0]];if(typeof v==='string'&&v.trim())pb[k[0]]=v.trim().slice(0,k[1]);});
            out.published=pb;}
        }
      }
    }
    /* The serving utility named for a row with no ComEd circuit (api/_lib/utility-attribution.js):
       a server pass's answer, carried like a circuit and never taken from an upload. */
    if(opts&&opts.keepCircuits&&placed&&r.utility&&typeof r.utility==='object'&&r.utility.attempted===true){
      var u=r.utility;out.utility={attempted:true,name:String(u.name||'').slice(0,80),eiaId:String(u.eiaId||'').slice(0,12),confident:u.confident===true,others:Math.max(0,Math.min(12,Number(u.others)||0)),at:String(u.at||'').slice(0,40)};
    }
    /* Sale or lease is read off the listing's own address, never off a flag in the file. */
    out.listed={forSale:!L.lease,url:r.listed.url,askPrice:typeof r.listed.askPrice==='number'&&isFinite(r.listed.askPrice)?r.listed.askPrice:null,asOf:r.observedAt||''};
    if(L.lease){out.listed.forLease=true;if(typeof r.listed.askRate==='string'&&r.listed.askRate.trim())out.listed.askRate=r.listed.askRate.trim().slice(0,40);}
    if(Buffer.byteLength(JSON.stringify(out))>20000)throw Error('Listing too large');return out;
  });
  var set=setOf(data.manifest.set),named={};
  if(set){named.set=set;named.label=word(data.manifest.label,60)||set;named.network=word(data.manifest.network,60);}
  var pins=rows.filter(function(r){return r.lat!==null&&r.geocode.status==='matched'&&r.geocode.source===LISTING_PIN;}).length;
  if(pins)named.listingPins=pins;
  return {rows:rows,version:crypto.createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0,20),
    manifest:Object.assign({orgId:org,count:rows.length,located:rows.filter(function(r){return r.lat!==null;}).length,
      approximate:rows.filter(function(r){return r.lat!==null&&r.geocode.status==='approximate';}).length,
      /* On its own parcel by the county's record (api/_lib/parcel-locate.js), and how many that pass has asked about. */
      parcel:rows.filter(function(r){return r.lat!==null&&r.geocode.precision==='parcel';}).length,
      addressPoint:rows.filter(function(r){return r.lat!==null&&r.geocode.precision==='address';}).length,
      betweenLots:rows.filter(function(r){return r.lat!==null&&r.geocode.precision==='between';}).length,
      parcelTried:rows.filter(function(r){return r.lat!==null&&(r.geocode.precision==='parcel'||r.geocode.precision==='address'||r.geocode.precision==='between'||r.geocode.parcelTried===true);}).length,
      circuitsBlock:rows.filter(function(r){return !!(r.circuit&&r.circuit.status==='attributed'&&r.circuit.layer!=null&&r.circuit.addressResolved!==true);}).length,
      unmatched:rows.filter(function(r){return r.lat===null;}).length,
      circuits:rows.filter(function(r){return !!(r.circuit&&r.circuit.status==='attributed');}).length,
      /* Rows ComEd's pass would still ask (circuit-attribution.js candidates), counted at EVERY publish. A new ladder
         re-reads rows already tried (ladder 4: every attributed row, for its two sides), which is rarely one call's
         work; every call publishes a fresh manifest without the done mark while each row still counts as tried, so
         this is what brings the worker back until none is left. */
      circuitsDue:circuits.candidates(rows).length,
      circuitsTried:rows.filter(function(r){return !!(r.circuit&&r.circuit.attempted);}).length,
      source:String(data.manifest.source||'Imported Crexi snapshot').slice(0,200),snapshot:true},named)};
}
async function publish(db,org,input,opts){
  var data=validate(input,org,opts),set=data.manifest.set||'',base=docId(set),root=db.collection('toolData').doc(org).collection('tools'),ref=root.doc(base),old=await ref.get();
  if(old.exists&&old.data().kind!=='sitefinder-catalog')throw Error('Existing unrelated document');
  /* Pages are read and written a group at a time, never one by one: a state's catalogue
     is 200+ page documents, and reading each in turn (once to check, once to read back)
     took the import past the function's 60 seconds. Each group's writes are their own
     batch, well inside Firestore's 10 MB a commit. */
  var pages=Math.ceil(data.rows.length/PAGE_ROWS),verified=0;
  function pageRefOf(i){return root.doc(base+'_'+data.version+'_'+i);}
  function rowsOf(i){return data.rows.slice(i*PAGE_ROWS,(i+1)*PAGE_ROWS);}
  for(var g=0;g<pages;g+=GROUP){
    var idx=[];for(var i=g;i<Math.min(pages,g+GROUP);i++)idx.push(i);
    var had=await Promise.all(idx.map(function(i){return pageRefOf(i).get();})),batch=db.batch(),writes=0;
    idx.forEach(function(i,k){
      if(!had[k].exists){batch.create(pageRefOf(i),{kind:'sitefinder-catalog-page',orgId:org,version:data.version,page:i,rows:rowsOf(i)});writes++;}
      else if(!same(had[k].data().rows,rowsOf(i)))throw Error('Existing version differs');
    });
    if(writes)await batch.commit();
    var back=await Promise.all(idx.map(function(i){return pageRefOf(i).get();}));
    back.forEach(function(s){verified+=s.exists&&Array.isArray(s.data().rows)?s.data().rows.length:0;});
  }
  if(verified!==data.rows.length)throw Error('Catalog read-back failed');
  /* A server pass that rewrites the rows (ComEd's circuits, the utility's name) keeps the
     capacity read's own marks: the readings live beside the catalogue and are not touched
     by it. Without this every such write sent the read back over the whole set, and it
     never reached the next one (2026-12-09: Maryland stopped at 1,950 of 3,375 while
     ComEd's pass was writing Illinois). A staff import carries nothing. */
  var kept={};if(opts&&opts.keepCircuits&&old.exists)['readsDone','readsAt','readsWaiting','readsFor'].forEach(function(k){var v=old.data()[k];if(v!==undefined)kept[k]=v;});
  var m=Object.assign({},kept,data.manifest,{kind:'sitefinder-catalog',version:data.version,pages:pages,detailed:data.rows.filter(function(r){return !!r.detail;}).length,importedAt:new Date().toISOString(),previousVersion:old.exists?old.data().version:null});
  await db.runTransaction(async function(t){var now=await t.get(ref);if(now.exists!==old.exists||(now.exists&&now.updateTime.toMillis()!==old.updateTime.toMillis()))throw Error('Catalog changed; retry');t.set(ref,m);});
  if(set){var entry={};entry[set]={label:m.label,network:m.network||'',count:m.count,importedAt:m.importedAt};
    await root.doc('sitefinderCatalogSets').set({kind:'sitefinder-catalog-sets',orgId:org,sets:entry},{merge:true});}
  return {imported:verified,manifest:m,starredSitesModified:false};
}
/* Captured listing pages onto their rows. `captures` is what the bookmarklet
   downloads: [{listingId, url, text, capturedAt}]. A capture for a listing not
   in the catalogue is reported, never added — the catalogue is the verified
   search, and a stray page is not a listing in Cook County. Returns the rows
   (mutated copies) and the tally. Pure apart from the parser. */
function applyCaptures(rows,captures){
  if(!Array.isArray(captures)||!captures.length||captures.length>500)throw Error('Between 1 and 500 captures per import');
  var byId={};rows.forEach(function(r){byId[r.id]=r;});
  var applied=0,unknown=[],fields={};
  captures.forEach(function(c){
    if(!c||typeof c!=='object')throw Error('Invalid capture');
    var id=String(c.listingId||'').replace(/\D/g,'');
    if(!id||typeof c.text!=='string'||!c.text.trim()||c.text.length>60000)throw Error('Invalid capture');
    if(c.url&&!/^https:\/\/www\.crexi\.com\/properties\/\d+\//.test(String(c.url)))throw Error('Capture is not a Crexi listing page');
    if(c.url&&String(c.url).split('/')[4]!==id)throw Error('Capture identity does not match URL');
    var row=byId['crexi:'+id];if(!row){unknown.push(id);return;}
    var at=typeof c.capturedAt==='string'&&!isNaN(Date.parse(c.capturedAt))?new Date(c.capturedAt).toISOString():new Date().toISOString();
    var d=detail.sanitize(detail.parse(c.text,at));
    row.detail=d;row.detailText=detail.trimText(c.text);
    if(d.askPrice!=null&&row.listed)row.listed.askPrice=d.askPrice;
    if(d.sqft!=null&&row.sqft==null)row.sqft=d.sqft;
    if(d.lotAcres!=null&&row.lotAcres==null)row.lotAcres=d.lotAcres;
    Object.keys(d).forEach(function(k){if(k!=='src'&&k!=='capturedAt')fields[k]=(fields[k]||0)+1;});
    applied++;
  });
  return {rows:rows,applied:applied,unknown:unknown,fields:fields};
}
/* A second file added to the catalogue already published (a state's lease listings
   after its sale listings: one request cannot carry both). A listing already held keeps
   its row, with its location and its circuit; only listings not held are added. */
function merge(existing,incoming){
  var have={},out=(existing||[]).slice(),added=0;out.forEach(function(r){have[r.id]=1;});
  (incoming||[]).forEach(function(r){if(r&&!have[r.id]){have[r.id]=1;out.push(r);added++;}});
  return {rows:out,added:added,kept:out.length-added};
}
module.exports={setOf:setOf,docId:docId,carry:carry,LISTING_PIN:LISTING_PIN,validate:validate,publish:publish,applyCaptures:applyCaptures,merge:merge,listingOf:listingOf,PAGE_ROWS:PAGE_ROWS,MAX_ROWS:MAX_ROWS,GROUP:GROUP};
