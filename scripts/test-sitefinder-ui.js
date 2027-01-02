/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential.
   Browser smoke test with explicit fixtures. No production calls or writes.
   Run with the optional Playwright installation in scripts/site-agent. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
/* The optional install in scripts/site-agent, or any playwright(-core) named
   by PLAYWRIGHT_MODULE; SITEFINDER_BROWSER=bundled runs Playwright's own
   Chromium instead of the Chrome channel. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || './site-agent/node_modules/playwright');
const launchOpts = { headless: true };
/* Whether the listing snapshot has a listing inside the searched area (the bbox search). */
let areaListing = false;
const areaSets = [];
if (process.env.SITEFINDER_BROWSER !== 'bundled') launchOpts.channel = 'chrome';
const root = path.resolve(__dirname, '..');
const rows = [
  { id: 'fixture-a', addr: '100 Test Warehouse', city: 'Test city', state: 'IL', zip: '00000', lat: 41.85, lon: -87.71, type: 'Warehouse', sqft: 80000, lotAcres: 5, annualKwh: { value: 2000000, src: 'metered' }, feederId: 'TEST-A', nameplate: 1500, queue: 100, owner: { name: 'Test Owner LLC' }, photos: [], src: 'test' },
  { id: 'fixture-b', addr: '200 Test Factory', city: 'Test city', state: 'IL', zip: '00000', lat: 41.851, lon: -87.711, type: 'Industrial', sqft: 60000, lotAcres: 3, annualKwh: { value: 1000000, src: 'modelled' }, feederId: 'TEST-B', nameplate: 600, queue: 100, owner: { name: 'Test Owner Two LLC' }, photos: [], src: 'test' },
  { id: 'fixture-c', addr: '300 Unknown Site', city: 'Test city', state: 'IL', zip: '00000', lat: 41.852, lon: -87.712, type: 'Industrial', sqft: null, lotAcres: 2, annualKwh: null, feederId: '', nameplate: null, owner: { name: '' }, photos: [], src: 'test' }
];
/* The site tracker's door for real, in this process: its sign-in is answered here (admin.js needs the Admin SDK), its Firestore is
   the double, and the only host it calls, Monday's, is the stand-in board (scripts/_lib/monday-double.js). */
const FSD = require('./_lib/firestore-double.js'), MD = require('./_lib/monday-double.js'), FBD = require('./_lib/firebase-double.js');
/* The scoring engine for real (api/site-score.js scoreAll, pure), for the case that proves what a score card is fed. It is
   read here, before the tracker's door is given its stand-ins, and everything that read loaded is dropped again, so the
   door below still meets only the stand-ins. */
const SCORE = (function () {
  const before = new Set(Object.keys(require.cache));
  const out = { all: require('../api/site-score')._helpers.scoreAll, weights: require('../api/_lib/site-score').mergeWeights };
  Object.keys(require.cache).forEach(k => { if (!before.has(k)) delete require.cache[k]; });
  return out;
})();
const TRK = { page: null, db: null, mon: null, admins: ['u1'], calls: [], creates: [], auth: { uid: 'u1', email: 'olive@example.com', orgId: 'example.com', staff: false, claims: { name: 'Olive Owner', email_verified: true } } };
FSD.mock('../api/_lib/admin.js', { handler: fn => fn, httpError: (st, m) => { const e = new Error(m); e.status = st; return e; }, authenticate: () => Promise.resolve(JSON.parse(JSON.stringify(TRK.auth))), db: () => TRK.db,
  safeOrg: v => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(String(v || '')) ? String(v) : '', canActInOrg: (c, org) => Promise.resolve(!!c.staff || c.orgId === org), clientAdmin: c => Promise.resolve(TRK.admins.indexOf(c.uid) >= 0) });
FSD.mock('../api/site-score.js', { _helpers: { entitle: () => Promise.resolve(true) } });
FSD.mock('../api/_lib/embed.js', { rateLimit() {} });
const trackerDoor = require('../api/site-tracker.js');
const realFetch = global.fetch;
global.fetch = (u, init) => /^https:\/\/api\.monday\.com\//.test(String(u)) && TRK.mon ? TRK.mon.fetch(u, init) : realFetch(u, init);
/* the stand-in battery site of scripts/_lib/bess-fixtures.js, as the list shows it, and two neighbours */
const standins = [
  { id: 'standin-a', addr: '1 Sample Way', city: 'Elburn', state: 'IL', zip: '60119', lat: 41.9, lon: -88.4, type: 'Industrial', sqft: 42000, lotAcres: 2.75, annualKwh: { value: 1800000, src: 'metered' }, feederId: 'W4512', sub: 'Stand-in TSS', nameplate: 3500, queue: 400, owner: { name: 'Stand-in Farms LLC' }, photos: [], src: 'test' },
  { id: 'standin-b', addr: '200 Sample Parkway', city: 'Elburn', state: 'IL', zip: '60119', lat: 41.903, lon: -88.396, type: 'Warehouse', sqft: 30000, lotAcres: 1.9, annualKwh: { value: 900000, src: 'modelled' }, feederId: 'W4513', sub: 'Stand-in TSS', nameplate: 900, queue: 300, owner: { name: 'Stand-in Storage LLC' }, photos: [], src: 'test' },
  { id: 'standin-c', addr: '350 Sample Road', city: 'Elburn', state: 'IL', zip: '60119', lat: 41.897, lon: -88.405, type: 'Vacant Land', sqft: null, lotAcres: 4.2, annualKwh: null, feederId: '', nameplate: null, owner: { name: '' }, photos: [], src: 'test' }
];
(async function () {
  const browser = await chromium.launch(launchOpts);
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error('Browser error:', e.stack || e.message); });
    await page.addInitScript(() => {
      window._currentUser = { uid: 'test-only', email: 'test@example.com', getIdToken: () => Promise.resolve('fixture-token') };
      window.firebase = { auth: () => ({ currentUser: window._currentUser }) };
      localStorage.setItem('cs.repName', 'Test Rep');
    });
    const opened=[];   /* listing ids asked of the Ohio set by a dot on the map */
    const areaAsks=[];      /* the list outside ComEd: the listings in view, asked a set at a time */
    const utilityAsks=[];   /* listings whose own utility was asked when their card opened */
    const layerAsks=[];     /* the other utilities' published maps, drawn for the view (omega-hosting-layers.js) */
    const feasAsks=[];
    let njPrices=null;       /* the New Jersey case's price questions, when it is on */
    let natCase=null;        /* what the utility answers for a searched point, when a case sets it */
    let natHold=null;        /* ... and a promise it waits on first, when a case holds the answer back */
    let comedCase=null;      /* what ComEd's own service answers at a point, when a case sets it: the records on its address-resolved layer */
    const comedAsks=[];
    const geoAsks=[];       /* what the address search asked the public geocoders */
    const scoreAsks={};     /* what the scoring service was sent for each site: the row and its circuit */
    let realScore=false;    /* answer the score with the server's own engine (api/site-score.js), not the fixture */
    const contextAsks=[];   /* fiber and water, asked a part at a time when a card opens */
    const serve = async route => {
      const url = new URL(route.request().url());
      if (url.hostname === 'cdnjs.cloudflare.com' && url.pathname.includes('/leaflet/')) {
        /* LEAFLET_DIR serves a local copy where the sandbox has no CDN access. */
        const local = process.env.LEAFLET_DIR && path.join(process.env.LEAFLET_DIR, path.basename(url.pathname));
        if (local && fs.existsSync(local)) { await route.fulfill({ body: fs.readFileSync(local), contentType: local.endsWith('.css') ? 'text/css' : 'application/javascript' }); return; }
        await route.continue(); return;
      }
      /* The public geocoders, as the bug met them: nothing for the address as typed (the town is short), a
         Chicago point for anything that says Illinois, the building once the state and ZIP are set out. */
      if (url.hostname === 'geocoding.geo.census.gov') {
        const q=url.searchParams.get('address')||''; geoAsks.push(q);
        /* two Illinois addresses of their own (2026-12-23): one west of the page's rough ComEd box, where the server is asked, and one inside it */
        const hit=/bunker hill/i.test(q)?{matchedAddress:'939 BUNKER HILL RD, ALBANY, IL, 61230',coordinates:{x:-90.22748,y:41.77198}}
          :/feeder rd/i.test(q)?{matchedAddress:'100 FEEDER RD, ROCKFORD, IL, 61101',coordinates:{x:-89.094,y:42.2711}}
          /* a point inside the area ComEd draws for F575 (the test's own; the real address is not geocoded here) */
          :/jersey test ave/i.test(q)?{matchedAddress:'110 JERSEY TEST AVE, EDISON, NJ, 08837',coordinates:{x:-74.3532,y:40.5104}}
          :/w 16th st/i.test(q)?{matchedAddress:'484 W 16TH ST, CHICAGO HEIGHTS, IL, 60411',coordinates:{x:-87.647,y:41.5024}}
          :/\bIL\b/.test(q)?{matchedAddress:'3048 E 112TH ST, CHICAGO, IL, 60617',coordinates:{x:-87.5357,y:41.6924}}
          :/^3048 valley rd, NJ 07920$/i.test(q)?{matchedAddress:'3048 VALLEY RD, BASKING RIDGE, NJ, 07920',coordinates:{x:-74.5391,y:40.6925}}
          :/^77 quiet ln, NJ 07920$/i.test(q)?{matchedAddress:'77 QUIET LN, BASKING RIDGE, NJ, 07920',coordinates:{x:-74.55,y:40.7}}:null;
        /* Census answers a browser only as a script callback (it sends no cross-origin header). */
        const cbn=url.searchParams.get('callback'); assert.ok(cbn&&url.searchParams.get('format')==='jsonp','Census is asked by script callback');
        await route.fulfill({contentType:'application/javascript',body:'/**/'+cbn+'('+JSON.stringify({result:{addressMatches:hit?[hit]:[]}})+')'}); return;
      }
      if (url.hostname === 'nominatim.openstreetmap.org') {
        const q=url.searchParams.get('q')||''; geoAsks.push('osm:'+q);
        if (/^500 broad st$/i.test(q)) { geoAsks.push('near:'+(url.searchParams.get('viewbox')||''));
          await route.fulfill({json:[{lat:'40.7357',lon:'-74.1724',class:'building',display_name:'500 Broad St, Newark, New Jersey',address:{house_number:'500',state:'New Jersey','ISO3166-2-lvl4':'US-NJ'}}]}); return; }
        await route.fulfill({json:/\bIL\b/.test(q)?[{lat:'41.6924',lon:'-87.5357',class:'place',display_name:'Chicago, Illinois',address:{state:'Illinois','ISO3166-2-lvl4':'US-IL'}}]:[]}); return;
      }
      /* A NEW starred site is made through Firestore's own REST door (create only: omega-site-saves.js createOnly). Answered from the
         page's store, which is where its listener then finds it. */
      if (url.hostname === 'firestore.googleapis.com' && TRK.page) {
        const cors={'access-control-allow-origin':'*'}, id=url.searchParams.get('documentId'), sent=route.request().postDataJSON()||{};
        const plain=v=>'nullValue' in v?null:'stringValue' in v?v.stringValue:'booleanValue' in v?v.booleanValue:'doubleValue' in v?v.doubleValue:'arrayValue' in v?(v.arrayValue.values||[]).map(plain):Object.fromEntries(Object.entries((v.mapValue||{}).fields||{}).map(([k,x])=>[k,plain(x)]));
        if (route.request().method()!=='POST' || !/\/projects\/demo-sitefinder\/databases\/\(default\)\/documents\/sites$/.test(decodeURIComponent(url.pathname)) || !id || !/^Bearer double-token-/.test(route.request().headers().authorization||'')) { await route.fulfill({status:400,headers:cors,json:{error:{message:'not the create the page makes'}}}); return; }
        const made=await TRK.page.evaluate(([docId,data])=>{const ref=window.firebase.firestore().collection('sites').doc(docId);return ref.get().then(snap=>snap.exists?false:ref.set(data).then(()=>true));},[id,plain({mapValue:{fields:sent.fields||{}}})]);
        TRK.creates.push(id);
        await route.fulfill(made?{headers:cors,json:{}}:{status:409,headers:cors,json:{error:{message:'Document already exists'}}}); return;
      }
      if (url.hostname !== 'sitefinder.test') { await route.fulfill({ status: 200, body: '', contentType: 'application/javascript' }); return; }
      if (url.pathname === '/api/site-score') {
        const body = route.request().postDataJSON();
        (body.rows || []).forEach(r => { scoreAsks[r.id] = { row: r, circuit: (body.circuits || {})[r.id] || null }; });
        /* the score card as the server makes it (api/site-score.js scoreAll on the default weights), for a case that
           has to prove what the card is scored on */
        if (realScore) { await route.fulfill({ json: { scored: SCORE.all(body.rows || [], body.circuits, 'bess', {}, SCORE.weights(null), [], {}), weightsSource: 'default', asOf: '2026-12-29' } }); return; }
        const scored = (body.rows || []).map(r => {
          const capacity = body.circuits[r.id];
          const kw = r.id === 'fixture-a' ? 300 : r.id === 'fixture-b' ? 200 : r.id === 'standin-a' ? 2000 : r.id === 'standin-b' ? 500 : null;
          return { id: r.id, score: r.id === 'fixture-a' ? 85 : r.id === 'fixture-b' ? 55 : r.id === 'standin-a' ? 88 : r.id === 'standin-b' ? 61 : 10,
            loadScore: 50, kw, kwh: kw == null ? null : kw * 4, hours: 4, peakKw: 2000,
            loadCeiling: kw, circuitCeiling: capacity && capacity.known ? capacity.sellable : null,
            circuitLimited: false, binds: 'load', basis: { loadFactor: 0.5 } };
        });
        await route.fulfill({ json: { scored, weightsSource: 'test fixture', asOf: '2026-09-21' } }); return;
      }
      if (url.pathname === '/api/hosting-layer') {
        const q=Object.fromEntries(url.searchParams); layerAsks.push(q);
        const s0=+q.s,w0=+q.w,n0=+q.n,e0=+q.e,my=(s0+n0)/2,mx=(w0+e0)/2;
        await route.fulfill({json:+q.z<12?{zoom:true,sources:[],rows:[]}:{zoom:false,sources:[{key:'aep-ohio',utility:'AEP Ohio',outcome:'ok',count:2,truncated:false,queueNetted:false,viewerUrl:'https://example.com/aep'},{key:'x',utility:'Test Edison',outcome:'timeout',count:0}],
          rows:[{t:'g',c:[[[my,mx],[my+0.004,mx],[my+0.004,mx+0.004],[my,mx+0.004]]],kw:1930,id:'0001009',sub:'Bexley',u:0},{t:'l',c:[[[my,mx],[my-0.004,mx-0.004]]],kw:300,u:0}]}}); return;
      }
      if (url.pathname === '/api/site-catalog') {
        const cb=route.request().postDataJSON()||{};
        const sets=[{key:'voltus-oh',label:'Ohio',network:'Voltus Battery Network',count:2}];
        /* The Ohio set's own pins: positions the listings give, read by no circuit (ComEd is Illinois only). */
        if (cb.action==='pins'&&cb.set==='voltus-oh') { await route.fulfill({json:{sets,listingsLabel:'PJM Listings',set:'voltus-oh',version:'v1-oh',total:2,placed:2,unplaced:0,onParcel:0,atAddressPoint:0,betweenLots:0,listingPosition:2,pins:[
          ['crexi:9901',39.96,-82.99,0,null,0,0,4,1],['crexi:lease-9902',39.76,-84.19,1,null,0,0,4,1]]}}); return; }
        /* A listing outside ComEd is read from its own utility when it opens: the server asks the national door and keeps the answer. */
        /* the Feasibility 0 study, and the Feasibility 1 deck: the real composer, deck and PowerPoint writer, on fixed readings */
        if (cb.action==='feasibility'&&cb.scope==='bess') { feasAsks.push(cb);
          const BX=require('./_lib/bess-fixtures.js'),SPm=require('../api/_lib/portfolio/assess-space.js'),lot=BX.ring(),flat=x=>JSON.parse(JSON.stringify(x));
          const bessStudy=require('../api/_lib/feasibility.js').compose({level:0,scope:'bess',now:'2026-12-27T12:00:00Z',card:Object.assign({},cb.card,{lat:cb.lat,lon:cb.lng}),screen:BX.screen(),water:BX.water(),parcel:BX.parcel(),
            zoningData:require('../data/zoning/measures.json'),ring:lot,space:flat(SPm.measure(lot,{ok:true,list:[],source:'test'},{})),spaceStatute:flat(SPm.measure(lot,{ok:true,list:[],source:'test'},{setbackFt:50})),
            vicinity:BX.vicinity(),atlas:{radiusKm:25,substations:[],lines:[],pipelines:[]}});
          await route.fulfill({json:{study:bessStudy}}); return; }
        if (cb.action==='feasibility') { feasAsks.push(cb);
          const feasStudy=require('../api/_lib/feasibility.js').compose({level:cb.level===1?1:0,now:'2026-12-10T12:00:00Z',card:Object.assign({},cb.card,{lat:cb.lat,lon:cb.lng}),
            screen:{power:{substation:'Test Sub',kv:138,distanceMi:1.1},utility:{name:'Test Power',basis:'territory'},market:{iso:'PJM',label:'PJM',words:'capacity market'},hosting:{coverage:'read',loadKw:900,storageKw:1200,circuit:'F12'},
              fiber:{verdict:'likely',carriers:['Carrier A'],carriersRead:true,route:{operator:'Route Co',mi:0.4},lateralMi:0.4},errors:[]},
            water:{system:{status:'read',name:'Test Water'},flood:{status:'read',zone:'X',sfha:false,words:'outside the mapped floodplain'},surface:{status:'read',name:'Test Creek',distanceM:900}},
            parcel:{ok:true,apn:'010-1',acres:2.5,zoning:'M-1',county:'Test County',source:'county'}});
          if (cb.level===1) { const fd=require('../api/_lib/feasibility-deck.js').slides(feasStudy,{brand:cb.brand,preparedFor:cb.preparedFor}); const ff=await require('../api/_lib/pptx.js').build(fd);
            await route.fulfill({json:{study:feasStudy,deck:{name:'Feasibility 1 - test.pptx',slides:fd.slides.length,base64:ff.toString('base64')}}}); return; }
          await route.fulfill({json:{study:feasStudy}}); return; }
        if (cb.action==='context') { contextAsks.push(cb.part+':'+(cb.id||'point'));
          await route.fulfill({json:cb.part==='water'
            ? {part:'water',cached:false,stored:true,value:{at:'2026-12-09T10:00:00.000Z',system:{status:'read',name:'Columbus Public Water System',pwsid:'OH2504412',population:1305946,connections:284610,others:[],reportUrl:'https://echo.epa.gov/detailed-facility-report?fid=OH2504412&sys=SDWIS'},
                flood:{status:'read',zone:'X',words:'outside the mapped floodplain (minimal hazard)',sfha:false},surface:{status:'read',name:'Scioto River',kind:'stream or river',distanceM:1206,withinM:2000}}}
            : {part:'fiber',cached:false,stored:true,value:{at:'2026-12-09T10:00:00.000Z',carriers:['AT&T','Spectrum'],carriersRead:true,carriersStatus:'read',symmetric1g:true,symmetricCount:1,
                route:{operator:'Example Fiber',mi:0.42,status:'existing'},lateralMi:0.42,lateralTo:'published fiber layer (Example Fiber)',carrierHotel:'Cologix COL1',carrierHotelMi:3.1,verdict:'likely'}}}); return; }
        if (cb.action==='circuit' && cb.lat!=null && natCase) { utilityAsks.push(cb); const held=natCase; if(natHold) await natHold; await route.fulfill({json:held}); return; }
        if (cb.action==='circuit') { utilityAsks.push(cb); await route.fulfill({json:{stored:true,reading:{},
          answer:{coverage:'read',utility:{key:'test',display:'Test Power',eiaId:1},source:{addressResolved:true},territory:{candidates:[{display:'Test Power',eiaId:1}],confident:true},
            circuits:[{id:'F12',substation:'Sub A',publishedKw:2600,queuedKw:200,queueNetted:false}],best:0,verdict:{circuit:{netKw:2400}},
            note:'Test Power publishes hosting capacity; this is its figure for the nearest feeder, 12 m from the point.',verify:{viewerUrl:'https://example.com/map',label:'Test Power\'s map'}},
          fields:{feederId:'test:F12',sub:'Sub A',nameplate:2600,queue:200,utility:{attempted:true,name:'Test Power',confident:true,others:0},
            published:{FEEDER:'F12',SS_N:'Sub A',BESS_HC:2600,PV_HC_kW:3100,Feeder_Q:200,BUFF_DIST:39},
            circuit:{attempted:true,national:true,status:'attributed',coverage:'read',utility:'Test Power',verifyUrl:'https://example.com/map',verifyLabel:'Test Power\'s map',id:'F12',addressResolved:true,grain:'the nearest feeder',service:'Test Power\'s published hosting capacity',basis:'storage',queuedKw:200,queueNetted:false,distanceM:12,refreshed:'2026-11-30'}}}}); return; }
        if (cb.set==='voltus-oh'&&cb.bbox) areaAsks.push(cb);
        if (cb.set==='voltus-oh'&&cb.id) opened.push(cb.id);
        /* Search this area asks every listing set the map draws; the Ohio set holds nothing in a Chicago view. */
        if (cb.bbox) areaSets.push(cb.set||'');
        if (cb.bbox&&cb.set==='voltus-oh') { await route.fulfill({json:{total:0,hasMore:false,set:'voltus-oh',sets,manifest:{count:2,located:2},rows:[]}}); return; }
        if (cb.set==='voltus-oh') { await route.fulfill({json:{total:2,hasMore:false,set:'voltus-oh',sets,manifest:{count:2,located:2,approximate:0,unmatched:0,listingPins:2,set:'voltus-oh',label:'Ohio',network:'Voltus Battery Network'},rows:[
          {id:'crexi:9901',addr:'9 Ohio Warehouse',city:'Columbus',state:'OH',zip:'43004',type:'Industrial',sqft:20000,lat:39.96,lon:-82.99,src:'crexi-import',listed:{forSale:true,url:'https://www.crexi.com/properties/9901/test',askPrice:900000},geocode:{status:'matched',source:'Crexi listing',accuracy:'listing position'},photos:[]},
          {id:'crexi:lease-9902',addr:'10 Ohio Flex',city:'Dayton',state:'OH',zip:'45402',type:'Industrial',sqft:8000,lat:39.76,lon:-84.19,src:'crexi-import',listed:{forSale:false,forLease:true,url:'https://www.crexi.com/lease/properties/9902/test',askRate:'$9.00/SF/YR'},geocode:{status:'matched',source:'Crexi listing',accuracy:'listing position'},photos:[]}]}}); return; }
        /* The whole snapshot as bare pins: one on its parcel with a circuit at the address, one street match rated from its block, one ZIP centre with no circuit. */
        if (cb.bbox) { assert.equal(cb.sort,'capacity');assert.ok(cb.bbox.n>cb.bbox.s&&cb.bbox.e>cb.bbox.w);
          await route.fulfill({json:{total:areaListing?1:0,hasMore:false,manifest:{count:5,located:4},rows:areaListing?[
            {id:'crexi:910',addr:'910 Area Search Ave',city:'Chicago',state:'IL',zip:'60623',type:'Industrial',sqft:30000,lat:41.8509,lon:-87.7101,src:'crexi-import',
              feederId:'L910',nameplate:500,queue:50,sub:'S9',tags:['ComEd','PJM'],observedAt:'2026-12-01T00:00:00Z',listed:{forSale:true,url:'https://www.crexi.com/properties/910/test',askPrice:450000},
              geocode:{status:'matched',precision:'address',source:'Test County address point',accuracy:'at the address point of the Test County address register: 910 AREA SEARCH AVE',county:'Test County',pin:'',parcelTried:true},
              circuit:{attempted:true,status:'attributed',ladder:3,layer:75,addressResolved:true,grain:'the buffered circuit, within 46 m',service:'Hosting_Capacity_TEST'}}]:[]}}); return; }
        if (cb.action==='pins') { await route.fulfill({json:{sets,set:'',version:'v1',total:5,placed:4,unplaced:1,onParcel:1,atAddressPoint:0,pins:[
          ['crexi:900',41.8504,-87.7092,0,700,0,2,1,1],['crexi:901',41.8516,-87.7128,1,302,0,2,0,0],['crexi:902',41.8492,-87.7118,0,null,1,1,0,1]]}}); return; }
        if (cb.id==='crexi:900'||cb.id==='crexi:901') { const lot=cb.id==='crexi:900'; await route.fulfill({json:{total:1,hasMore:false,manifest:{count:5,located:4},rows:[
          {id:cb.id,addr:lot?'900 Parcel Placed Way':'901 Street Match Road',city:'Chicago',state:'IL',zip:'60623',type:'Industrial',sqft:40000,lat:lot?41.8504:41.8516,lon:lot?-87.7092:-87.7128,src:'crexi-import',
            feederId:lot?'L900':'B7570',nameplate:lot?900:302,queue:lot?200:0,sub:lot?'S9':'S0559',observedAt:'2026-12-01T00:00:00Z',
            listed:{forSale:true,url:'https://www.crexi.com/properties/'+cb.id.slice(6)+'/test',askPrice:900000},
            geocode:lot?{status:'matched',precision:'parcel',source:'Test County parcel record',accuracy:'on the parcel: Test County record 12-34-567, site address 900 PARCEL PLACED WAY',county:'Test County',pin:'12-34-567',movedMetres:140,parcelTried:true}
              :{status:'matched',source:'US Census',accuracy:'street-interpolated, not rooftop',precision:'street',parcelTried:true},
            circuit:lot?{attempted:true,status:'attributed',ladder:2,layer:75,addressResolved:true,grain:'the buffered circuit, within 46 m',service:'Hosting_Capacity_TEST'}
              :{attempted:true,status:'attributed',ladder:2,layer:73,addressResolved:false,grain:'quarter-section block, best circuit in the block',service:'Hosting_Capacity_TEST'}}]}}); return; }
        await route.fulfill({json:{sets,total:4,hasMore:false,manifest:{count:4,located:3,approximate:1,unmatched:1,detailed:1},rows:[
          {id:'crexi:123',addr:'1 Listed Warehouse',city:'Chicago',state:'IL',zip:'60601',type:'Industrial',sqft:50000,lat:41.8,lon:-87.7,src:'crexi-import',listed:{forSale:true,url:'https://www.crexi.com/properties/123/test',askPrice:100000},geocode:{status:'matched',accuracy:'street-interpolated'},photos:[]},
          {id:'crexi:126',addr:'5730 W Dempster St',city:'Morton Grove',state:'IL',zip:'60053',type:'Industrial',subtype:'Retail | Pharmacy/Drug',sqft:44000,lat:42.04,lon:-87.78,src:'crexi-import',listed:{forSale:true,url:'https://www.crexi.com/properties/126/test',askPrice:null},geocode:{status:'matched',accuracy:'street-interpolated'},photos:[],
            detail:{unpriced:true,daysOnMarket:1,updated:'Updated 1 day ago',headline:'Walgreens - Morton Grove, IL',noi:375435,occupancy:100,leaseType:'NN',leaseExpiration:'07/31/2028',yearBuilt:2001,listedBy:'JLL',brokers:[{name:'Alex Geanakos',firm:'JLL'},{name:'Mohsin Mirza',firm:'JLL',phone:'(312) 555-0142'}],capturedAt:'2026-09-22T12:00:00Z',src:'crexi-page'}},
          {id:'crexi:124',addr:'2 Unplaced Listing',city:'Chicago',state:'IL',zip:'60601',type:'Office',sqft:null,lat:null,lon:null,src:'crexi-import',listed:{forSale:true,url:'https://www.crexi.com/properties/124/test'},photos:[]},
          {id:'crexi:125',addr:'Lot 3 Area Centre Listing',city:'Chicago',state:'IL',zip:'60601',type:'Vacant Land',sqft:null,lotAcres:2,lat:41.81,lon:-87.71,src:'crexi-import',listed:{forSale:true,url:'https://www.crexi.com/properties/125/test',askPrice:250000},geocode:{status:'approximate',source:'derived',accuracy:'area centre of 12 matched listings in ZIP 60601; not the parcel',area:'ZIP 60601'},photos:[]}
        ]}});return;
      }
      if (url.pathname === '/api/site-lease') {
        const b=route.request().postDataJSON();
        assert.equal(b.site.id,'fixture-a','the lease is priced for the open site');
        assert.ok(b.kw>0&&b.kwh>0,'the lease is priced against the sized battery');
        const offer=require('../api/_lib/site-lease').offer({kw:b.kw,kwh:b.kwh,acres:b.acres,termYears:b.termYears});
        delete offer.components;
        await route.fulfill({json:{build:'site-lease/1',offer,site:b.site,brand:{name:'Example Energy'},disclaimer:'Indicative host lease, not a binding offer.'}});return;
      }
      if (url.pathname === '/api/project-cost') {
        const b=route.request().postDataJSON();
        assert.equal(b.site.id,'fixture-a','the project is costed for the open site');
        assert.equal(b.askPrice,2450000,'the asking price typed on the card is the purchase route');
        assert.equal(b.termYears,20,'the lease term the rep chose is the lease route');
        const SL=require('../api/_lib/site-lease'),PC=require('../api/_lib/project-cost');
        const kw=Number(b.kw),kwh=kw*Number(b.hours||4),base=kwh*250;
        const est={total:{base,lo:base*0.9,hi:base*1.2},kw,kwh,hours:Number(b.hours||4),estimateClass:'Class 5',estimateClassPlain:'Screening estimate',assumedSize:!!b.assumedSize,accuracy:{rangeLowUsd:base*0.7,rangeHighUsd:base*1.5},financial:{incentives:{total:base*0.3},netCostUsd:base*0.7}};
        const offer=SL.offer({kw,kwh,acres:b.acres,termYears:b.termYears});const result=PC.compose({capex:est,lease:offer,askPrice:b.askPrice,sqft:b.sqft});delete offer.components;
        await route.fulfill({json:{build:'project-cost/1',result,estimate:{total:est.total},offer,disclaimer:'An internal deployment cost, not a bid.'}});return;
      }
      /* the real price, on the repository's own book, while the New Jersey case is on */
      if (url.pathname === '/api/price-site' && njPrices) {
        const b=route.request().postDataJSON(); njPrices.push(b);
        await route.fulfill({json:require('../api/price-site')._helpers.finish({staff:false},'example.com',b,{rates:null,installer:null,supplier:null})}); return;
      }
      if (url.pathname === '/api/price-site' && process.env.SITEFINDER_WALKTHROUGH) {
        const result=require('../api/price-site')._helpers.finish({staff:false},'example.com',route.request().postDataJSON(),{rates:null,installer:null,supplier:null,note:'Illustrative walkthrough using generic model rates, not a supplier quote.'});
        fs.writeFileSync(path.join(process.env.SITEFINDER_WALKTHROUGH,'example-estimate.json'),JSON.stringify(result,null,2));
        await route.fulfill({json:result});return;
      }
      /* the site tracker: the REAL door (api/site-tracker.js) on the Firestore double, the stand-in Monday behind it. The page's own
         starred sites live in its browser store, so each call carries them to the door and brings back what the door wrote on them. */
      if (url.pathname === '/api/site-tracker' && TRK.page) {
        const rq=route.request(), method=rq.method(), sent=method==='POST'?(rq.postDataJSON()||{}):{};
        const docs=await TRK.page.evaluate(()=>window.firebase.firestore().collection('sites').get().then(snap=>{const o={};snap.forEach(d=>{o[d.id]=JSON.parse(JSON.stringify(d.data()));});return o;}));
        const before={}; Object.keys(docs).forEach(id=>{TRK.db.seed('sites/'+id,docs[id]);before[id]=JSON.stringify(docs[id]);});
        let out,status=200;
        try { out=await trackerDoor({method,headers:rq.headers(),body:sent,query:Object.fromEntries(url.searchParams)},{}); } catch(e) { status=e.status||500; out={error:e.message}; if(!e.status) console.error(e); }
        const wrote={}; Object.keys(before).forEach(id=>{const now=TRK.db.data.get('sites/'+id); if(now&&JSON.stringify(now)!==before[id]) wrote[id]={tracker:now.tracker,activity:now.activity,updatedAt:now.updatedAt};});
        if(Object.keys(wrote).length) await TRK.page.evaluate(w=>Promise.all(Object.keys(w).map(id=>window.firebase.firestore().collection('sites').doc(id).update(w[id]))),JSON.parse(JSON.stringify(wrote)));
        TRK.calls.push({action:method==='GET'?'status':sent.action,status,body:sent});
        await route.fulfill({status,json:out}); return;
      }
      /* ComEd's own service as the same-origin proxy hands it to the page (api/comed-proxy.js: comed-service.js legacy() gives the
         old field names back beside ComEd's December 2026 ones). Answered only while a case sets it, and only to a point probe. */
      if (url.pathname === '/comed-proxy' || url.pathname.startsWith('/comed-proxy/')) {
        comedAsks.push(url.pathname + url.search);
        if (!comedCase) { await route.fulfill({ status: 404, body: '' }); return; }
        const lay=/^\/comed-proxy\/(\d+)\/query$/.exec(url.pathname), probe=url.searchParams.get('resultRecordCount')==='25'&&url.searchParams.get('geometryType')==='esriGeometryEnvelope';
        await route.fulfill({json:lay?require('../api/_lib/comed-service').legacy({features:lay[1]==='75'&&probe?comedCase.map(a=>({attributes:Object.assign({},a)})):[]})
          :{layers:[{id:75,minScale:36112,maxScale:0},{id:74,minScale:72224,maxScale:36112},{id:73},{id:72},{id:71}]}}); return;
      }
      if (url.pathname.startsWith('/api/')) { await route.fulfill({ status: 503, json: { error: 'Deliberate test service failure' } }); return; }
      const file = path.join(root, decodeURIComponent(url.pathname));
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        await route.fulfill({ status: 404, body: '' }); return;
      }
      let body = fs.readFileSync(file);
      if (url.pathname === '/clearsky-sitefinder.html') {
        body = body.toString().replace('  connect();', '').replace('  setTimeout(function () { run(true); }, 200);', '')
          .replace(/\}\)\(\);\s*<\/script>\s*<script src="\/omega-grid-atlas-client.js">/,
            'window.__siteTest={ST:ST,ingest:ingest,render:render,showViability:showViability,syncSavedView:syncSavedView,map:map,select:select};})();\n</script>\n<script src="/omega-grid-atlas-client.js">');
      }
      await route.fulfill({ body, contentType: file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'application/javascript' : file.endsWith('.json') ? 'application/json' : 'application/octet-stream' });
    };
    await page.route('**/*', serve);
    /* the tools the Site Finder frames are other pages with their own checks: a blank stands in for each here */
    await page.route(/\/(portfolio|grid-atlas)\.html(\?.*)?$/, r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>framed tool</title>' }));
    await page.goto('http://sitefinder.test/clearsky-sitefinder.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__siteTest);
    await page.evaluate(rows => {
      window.__realParcelAt = window.OmegaListings.parcelAt; window.OmegaListings.parcelAt = (lat, lon, cb) => cb(null, null);
      window.__realProbePoint = window.OmegaComEdLayers.probePoint;   /* the page's own reader, for the case that lets ComEd answer */
      window.OmegaComEdLayers.probePoint = (lat, lon, cb) => cb(null, { rows: [], serviceFailed: true });
      window.OmegaSiteSaves.init('example.com', window._currentUser, function () {});
      window.OmegaSiteSaves.onChange(window.__siteTest.syncSavedView);
      window.__siteTest.ingest(rows); window.__siteTest.render();
    }, rows);
    await page.waitForFunction(() => window.__siteTest.ST.rows.every(r => r.scoreState === 'ready'));
    if (process.env.SITEFINDER_WALKTHROUGH) {
      const out=process.env.SITEFINDER_WALKTHROUGH;
      await page.evaluate(()=>{const r=window.__siteTest.ST.rows.find(r=>r.id==='fixture-a');r.addr='Illustrative warehouse';window.__siteTest.render();});
      await page.locator('#fHost').fill('1000');
      await page.locator('#top').screenshot({path:path.join(out,'navigation.png')});
      await page.locator('#filters').screenshot({path:path.join(out,'filters.png')});
      await page.locator('.card[data-id="fixture-a"]').screenshot({path:path.join(out,'site-card.png')});
      await page.locator('.card[data-id="fixture-a"] .siteMetrics').click();
      await page.locator('#szKwN').fill('250');await page.locator('#szKwN').press('Tab');
      await page.locator('#siteBattery').screenshot({path:path.join(out,'battery.png')});
      await page.locator('#costSite').scrollIntoViewIfNeeded();
      const priceButtons=page.getByRole('button',{name:'Price this site',exact:true});
      console.log('Pricing buttons',await priceButtons.allTextContents());
      await priceButtons.first().click();
      await page.waitForFunction(()=>/Estimated installed cost/i.test(document.getElementById('costBack').innerText));
      await page.locator('#costBack').screenshot({path:path.join(out,'cost.png')});
      await page.locator('.card[data-id="fixture-a"]').screenshot({path:path.join(out,'priced-card.png')});
      console.log('Walkthrough screenshots complete');return;
    }
    assert.equal(await page.locator('.card').count(), 3);
    /* The imported listings on the map: the same bubble as any other site, rated, and a click opens the card in place. */
    await page.locator('#lyListings').uncheck(); await page.locator('#lyListings').check();
    const tab900=page.locator('.mkb[title*="700 kW left on the circuit"]');
    await tab900.waitFor();
    assert.equal((await tab900.innerText()).trim(),'700 kW','a listing pin reads what is left on its circuit');
    assert.match(await tab900.getAttribute('title'),/Pin is on the parcel, by the county's record of this address\. For sale\./);
    const tab901=page.locator('.mkb[title*="302 kW left on the circuit"]');
    assert.match(await tab901.getAttribute('title'),/the best circuit in this block; no feeder is mapped within reach of the address\)\. Pin is a street position, not the lot\. For lease\./);
    const tab902=page.locator('.mkd.area');
    assert.equal((await tab902.innerText()).trim(),'','a listing with no published circuit is a quiet dot: no figure, and no pill saying there is none');
    assert.equal(await page.locator('.mkb').evaluateAll(els=>els.filter(e=>!/\d kW$/.test(e.textContent.trim())).length),0,'every pill on the map reads a kW figure');
    assert.equal(await tab900.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(0, 127, 122)','the pill is the phone app\'s teal');
    assert.match(await tab902.getAttribute('title'),/No ComEd circuit is published here: verify with ComEd\. Pin is the centre of the ZIP, not the lot/);
    await tab900.dispatchEvent('click');
    await page.locator('.card[data-id="crexi:900"]').waitFor();
    assert.equal(await page.locator('.card').count(),4,'the listing joins the list the rep is working; it does not replace it');
    assert.equal(await page.evaluate(()=>document.body.className),'v-split','the view did not change');
    assert.equal(await page.locator('.card').first().getAttribute('data-id'),'crexi:900','and it is at the head of the list');
    assert.match(await page.locator('.card[data-id="crexi:900"]').innerText(),/Pin is on the parcel · Test County record 12-34-567 · 140 m from the street match/);
    /* The card reads as the phone app's: the address, what is left on the circuit beside it, then three tiles. */
    assert.equal((await page.locator('.card[data-id="crexi:900"] .siteHead .kwPill').innerText()).trim(),'700 kW free');
    assert.match((await page.locator('.card[data-id="crexi:900"] .siteMetrics.three').innerText()).replace(/\s+/g,' '),/Energy score (?:\d+|\u2014) ?\/100 Battery 700 kW For sale \$900,000/);
    assert.equal(await page.locator('.card[data-id="crexi:900"] .energyLead').count(),0);
    await page.locator('#dClose').waitFor();
    assert.equal((await page.locator('#dPill .kwPill').innerText()).trim(),'700 kW available on L900','the drawer header says it the long way, as the app\'s site page does');
    assert.match((await page.locator('#siteEnergy .hero .big').innerText()).replace(/\s+/g,' '),/^700 kW/,'with no load on file the screening size is the circuit\'s ceiling, not a dash');
    assert.match(await page.locator('#drawer').innerText(),/On its parcel/,'the drawer opened on the listing, and says where the pin came from');
    assert.match(await page.locator('#drawer').innerText(),/At the address · ComEd layer 75, within 46 m/);
    await page.waitForFunction(()=>document.querySelectorAll('.mkb[title*="700 kW left on the circuit"]').length===0);
    assert.equal(await page.evaluate(()=>{const r=window.__siteTest.ST.byId['crexi:900'];return r.circ.known&&r.circ.sellable;}),700,'the card rates the listing from the same circuit figures');
    await tab901.dispatchEvent('click');
    await page.locator('.card[data-id="crexi:901"]').waitFor();
    const blockCard=await page.locator('.card[data-id="crexi:901"]').innerText();
    assert.match(blockCard,/Capacity is the best circuit in this quarter-section block on ComEd’s hosting map; no feeder is mapped within reach of the address/);
    assert.match(blockCard,/Pin is a street position \(US Census\), a point along the road at this address, not the lot · no county record matched this address/);
    assert.match(await page.locator('#drawer').innerText(),/Block, not the address · quarter-section block, best circuit in the block/);
    assert.equal(await page.locator('.card').count(),4,'the next pin takes the place of the last one');
    await page.locator('#dClose').click();
    await page.evaluate(()=>{window.__siteTest.ST.current=null;window.__siteTest.render();});
    assert.equal(await page.locator('.card').count(), 3);
    /* Search this area returns the imported listings in it as sites like any other, with "Imported listings" switched OFF in the map key. */
    await page.locator('#lyListings').uncheck();
    areaListing=true;areaSets.length=0;
    await page.locator('#run').click();
    await page.locator('.card[data-id="crexi:910"]').waitFor();
    assert.deepEqual(areaSets.slice().sort(),['','voltus-oh'],'every listing set the map draws is asked for the area');
    assert.equal(await page.locator('#lyListings').isChecked(),false);
    assert.equal(await page.locator('.card').count(),4,'the listing is in the results beside the property records');
    assert.equal((await page.locator('.card[data-id="crexi:910"] .siteHead .kwPill').innerText()).trim(),'450 kW free','rated from the circuit the server read for it');
    assert.match(await page.locator('.card[data-id="crexi:910"]').innerText(),/Pin is the Test County address point for this address/);
    const pill910=page.locator('.mkb[title^="910 Area Search Ave"]');
    assert.equal((await pill910.innerText()).trim(),'450 kW','and on the map as the same pill every other site wears');
    assert.match(await page.locator('#resS').innerText(),/1 is an imported listing\./);
    await pill910.dispatchEvent('click');
    await page.locator('#dClose').waitFor();
    assert.equal(await page.locator('#dAddr').innerText(),'910 Area Search Ave','its pin opens its card like any other');
    await page.locator('#dClose').click();
    /* Export: every site in the list with how to reach it: the address in one cell, the Crexi listing, a map link, and who to call. */
    /* Territory tags: the chips on the card, and a filter that keeps what is tagged. */
    assert.equal((await page.locator('.card[data-id="crexi:910"] .tagRow').innerText()).replace(/\s+/g,' ').trim(),'ComEd PJM');
    assert.equal(await page.locator('.card[data-id="fixture-c"] .tagRow').count(),0,'a site with no circuit read is not tagged');
    await page.locator('#fTerr').selectOption('PJM');
    assert.equal(await page.locator('.card').count(),3,'the territory filter keeps what is tagged');
    assert.equal(await page.locator('.card[data-id="fixture-c"]').count(),0);
    assert.equal(await page.locator('.card[data-id="crexi:910"]').count(),1);
    await page.locator('#fTerr').selectOption('');
    assert.equal(await page.locator('.card').count(),4);
    const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#expCsv').click()]);
    const csv=fs.readFileSync(await dl.path(),'utf8').split('\n').map(line=>{const out=[];let cur='',q=false;for(let i=0;i<line.length;i++){const ch=line[i];if(q){if(ch==='"'&&line[i+1]==='"'){cur+='"';i++;}else if(ch==='"')q=false;else cur+=ch;}else if(ch==='"')q=true;else if(ch===','){out.push(cur);cur='';}else cur+=ch;}out.push(cur);return out;});
    const xc=n=>csv[0].indexOf(n);
    for(const n of ['full_address','crexi_link','crexi_listing_id','google_maps_link','owner_phone','owner_mailing_address','contact_1_role','contact_1_name','contact_1_phone','contact_3_email'])assert.ok(xc(n)>0,'export column '+n);
    assert.ok(csv.every(r=>r.length===csv[0].length),'a cell for every column on every row');
    const x910=csv.find(r=>r[xc('address')]==='910 Area Search Ave');
    assert.ok(x910,'the listing the search brought back is in the export');
    assert.equal(x910[xc('full_address')],'910 Area Search Ave, Chicago, IL 60623');assert.equal(x910[xc('crexi_link')],'https://www.crexi.com/properties/910/test');assert.equal(x910[xc('crexi_listing_id')],'910');
    assert.equal(x910[xc('google_maps_link')],'https://www.google.com/maps/search/?api=1&query=910%20Area%20Search%20Ave%2C%20Chicago%2C%20IL%2060623');
    assert.equal(x910[xc('on_market')],'for sale');assert.equal(x910[xc('asking_price')],'450000');assert.equal(x910[xc('sellable_kw')],'450');assert.equal(x910[xc('tags')],'ComEd; PJM');assert.equal(x910[xc('contact_1_name')],'','nobody on file is nobody, not a guess');
    const xa=csv.find(r=>r[xc('address')]==='100 Test Warehouse');
    assert.equal(xa[xc('contact_1_role')],'Owner');assert.equal(xa[xc('contact_1_name')],'Test Owner LLC');assert.equal(xa[xc('crexi_link')],'');
    areaListing=false;
    await page.locator('#run').click();
    await page.waitForFunction(()=>!document.querySelector('.card[data-id="crexi:910"]'));
    assert.equal(await page.locator('.card').count(),3,'a search with no listing in it brings none back');
    assert.doesNotMatch(await page.locator('#resS').innerText(),/imported listing/);
    await page.locator('#lyListings').check();
    await page.locator('#fHost').fill('1000');
    assert.equal(await page.locator('.card').count(), 1);
    await page.locator('#clearFilters').click();
    await page.locator('#fScore').fill('80');
    assert.equal(await page.locator('.card').count(), 1);
    await page.locator('.card[data-id="fixture-a"] .siteMetrics').click();
    await page.locator('#siteBattery').waitFor();
    assert.equal(await page.locator('#szKwN').inputValue(), '300');
    await page.locator('#szKwN').fill('250'); await page.locator('#szKwN').press('Tab');
    assert.equal(await page.locator('#rKw').inputValue(), '250');
    await page.locator('#dSaveRow').click();
    assert.ok(await page.locator('#dSaveRow').innerText());
    await page.locator('#dClose').click();
    await page.locator('#fHost').fill('2000');
    assert.equal(await page.locator('.card').count(), 1, 'saved site stays visible under energy filters');
    await page.locator('#clearFilters').click();
    await page.locator('.card[data-id="fixture-c"] .siteMetrics').click();
    assert.equal(await page.locator('#rSave').count(), 0, 'unknown feeder cannot be held');
    assert.equal(await page.locator('#siteMarket').count(), 1, 'contacts remain available without feeder');
    assert.equal(await page.locator('#costSite').count(), 1, 'estimator remains available without feeder');
    await page.evaluate(() => { document.getElementById('filters').scrollLeft = 0; document.getElementById('dBody').scrollTop = 0; });
    await page.screenshot({ path: '/tmp/sitefinder-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: '/tmp/sitefinder-mobile.png', fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.locator('#dClose').click();
    for (const width of [1920,1440,1024,768,390]) {
      await page.setViewportSize({width,height:900});
      for (const expanded of [false,true]) {
        const toggle=page.locator('#moreFilters');
        if ((await toggle.getAttribute('aria-expanded')) !== String(expanded)) await toggle.click();
        await page.waitForFunction(() => Math.abs(document.getElementById('stage').getBoundingClientRect().top-document.getElementById('filters').getBoundingClientRect().bottom)<2);
        const fit=await page.evaluate(() => ['top','filters'].map(id=>{const e=document.getElementById(id);return {id,overflow:e.scrollWidth>e.clientWidth+1};}));
        assert.ok(fit.every(x=>!x.overflow),'controls fit without horizontal scrolling at '+width);
        assert.equal(await page.locator('#fScore').isVisible(),true);
        assert.equal(await page.locator('#fKw').isVisible(),expanded);
      }
    }
    await page.locator('#fKw').fill('125');
    await page.locator('#moreFilters').click();
    assert.match(await page.locator('#moreFilters').innerText(),/active/);
    await page.locator('#moreFilters').click();
    assert.equal(await page.locator('#fKw').inputValue(),'125','collapsing preserves filter values');
    await page.locator('#clearFilters').click();
    await page.locator('#moreFilters').click();
    await page.screenshot({path:'/tmp/sitefinder-controls-mobile.png',fullPage:true});
    await page.setViewportSize({width:1440,height:1000});
    await page.screenshot({path:'/tmp/sitefinder-controls-desktop.png',fullPage:true});
    await page.evaluate(() => { window.__siteTest.ST.rows = []; window.__siteTest.ST.current = null; });
    await page.locator('[data-view="saved"]').click();
    assert.equal(await page.locator('.card').count(), 1, 'saved view works before any fresh search');
    await page.locator('[data-view="catalog"]').click();
    await page.locator('.card[data-id="crexi:124"]').waitFor();
    assert.equal(await page.locator('.card').count(),4,'located, detailed, unplaced and area-centre listings all render');
    const walgreens=await page.locator('.card[data-id="crexi:126"] .facts').innerText();
    assert.match(walgreens,/Unpriced · call for offers/); assert.match(walgreens,/Days on market\s+1 · updated 1 day ago/); assert.match(walgreens,/NOI\s+\$375,435\/yr/);
    assert.match(walgreens,/Walgreens - Morton Grove, IL · 100% occupied · NN lease · expires 07\/31\/2028/); assert.match(walgreens,/Built\s+2001/);
    assert.match(walgreens,/Alex Geanakos, JLL\nMohsin Mirza, JLL · \(312\) 555-0142/,'brokers from the captured page are the contact');
    assert.equal((walgreens.match(/pending API integration/g)||[]).length,3,'value, last sale and owner still say why they are missing');
    assert.match(await page.locator('#catalogStatus').innerText(),/2 of 4 have Census street positions, 1 sit at the centre of their ZIP, 1 still need a location/);
    /* Listing sets: the server's list is the picker; choosing one reads that set and nothing else. */
    assert.equal(await page.locator('#catalogSetBox').isVisible(),true,'the picker shows once the workspace holds a listing set');
    assert.equal(await page.locator('#catalogSet optgroup').getAttribute('label'),'Voltus Battery Network');
    assert.equal(await page.locator('#catalogSet optgroup option').innerText(),'Ohio (2)');
    await page.selectOption('#catalogSet','voltus-oh');
    await page.waitForFunction(()=>/Voltus Battery Network · Ohio: 2 listings/.test(document.getElementById('catalogStatus').textContent));
    assert.match(await page.locator('#catalogStatus').innerText(),/2 of 2 sit at the position their listing gives\. Every listing is on the map\./);
    assert.match(await page.locator('#cards').innerText(),/9 Ohio Warehouse/);
    assert.doesNotMatch(await page.locator('#cards').innerText(),/1 Listed Warehouse/,'the first catalogue is not mixed into a set');
    await page.selectOption('#catalogSet','');
    await page.waitForFunction(()=>/^4 listings/.test(document.getElementById('catalogStatus').textContent));
    /* The map draws every listing set at once (Tommy, 2026-12-09: "i want the map to show everything … the crexi
       listing tab is just a way to filter"): the workspace's three placed listings and Ohio's two, whichever set the tab is on. */
    assert.equal(await page.locator('#legendSetBox').isVisible(),true,'the map has its own picker');
    assert.equal(await page.locator('#legendSet').inputValue(),'*','and it starts on every listing set');
    await page.waitForFunction(()=>document.getElementById('cListings').textContent==='5');
    assert.match(await page.locator('#cListings').getAttribute('title'),/5 of 7 listings are on the map; 2 have no location yet\..* From 2 listing sets\./);
    assert.equal(await page.locator('#catalogSet').inputValue(),'','the tab is on the workspace\'s listings and Ohio is still drawn');
    /* Narrowing the map to one set draws only it and goes there; the tab's set is not changed. */
    await page.selectOption('#legendSet','voltus-oh');
    await page.waitForFunction(()=>document.getElementById('cListings').textContent==='2');
    await page.waitForFunction(()=>{const c=window.__siteTest.map.getCenter();return Math.abs(c.lat-39.86)<0.3&&Math.abs(c.lng+83.59)<0.8;});
    assert.equal(await page.locator('#catalogSet').inputValue(),'','narrowing the map leaves the tab where it was');
    /* A dot is opened from the set that holds it, not from the set the tab is on. */
    const ohioDot=page.locator('.mkd[title*="Pin is the position the listing itself gives (Crexi)"]').first();
    await ohioDot.waitFor();
    await ohioDot.dispatchEvent('click');
    await page.waitForFunction(()=>document.getElementById('dAddr').textContent==='9 Ohio Warehouse');
    assert.deepEqual(opened,['crexi:9901'],'the Ohio listing was asked of the Ohio set, and its page opened');
    /* Ohio is not ComEd's: the card asks the listing's own utility, once, and everything on it follows the answer. */
    await page.waitForFunction(()=>/confirmed by Test Power/.test(document.getElementById('dBody').innerText));
    assert.equal(utilityAsks.length,1);assert.equal(utilityAsks[0].id,'crexi:9901');assert.equal(utilityAsks[0].set,'voltus-oh','asked by its id in its own set, so the server keeps the answer with the listing');
    /* ONE FORM: the Ohio card is drawn by the blocks a ComEd card is drawn by, with the utility's name where ComEd's would be. */
    assert.match(await page.locator('#dPill').innerText(),/2,400 kW available on F12/,'the pill, as a ComEd card says it');
    const utilityCard=await page.locator('#dBody').innerText();
    assert.match(utilityCard,/VERIFIED AGAINST SOURCE/i);assert.match(utilityCard,/Circuit F12 confirmed by Test Power, address-resolved\./);
    assert.match(utilityCard,/CIRCUIT F12 · SUB A/i,'the circuit block names the circuit as its utility does');
    assert.match(utilityCard,/Hosting capacity\s*2,600 kW/);assert.match(utilityCard,/Other developers in queue\s*200 kW/);assert.match(utilityCard,/Left to sell\s*2,400 kW/);
    assert.match(utilityCard,/TEST POWER[’']S PUBLISHED RECORD/i);assert.match(utilityCard,/Estimated Hosting Capacity, battery\s*2600/);assert.match(utilityCard,/Estimated Generation Capacity\s*3100/);
    /* 2026-12-23: a battery figure is never headed "net load capacity". That is the LOAD side (ComEd's EV_HC_kW), which Test Power does not publish. */
    assert.doesNotMatch(utilityCard,/Net Load Capacity\s*2,?600/i);
    assert.match(utilityCard,/Feeder DER in Queue\s*200/);assert.match(utilityCard,/Distance to the circuit \(ft\)\s*39/,'what the door lays in that place is how far the point is from the circuit, never a buffer');
    assert.match(utilityCard,/Generation capacity · discharging\s*3,100 kW/);assert.match(utilityCard,/Load capacity · charging\s*Not published/,'a side the utility does not publish says so, never a zero');assert.match(utilityCard,/Battery, both ways\s*2,600 kW/);
    assert.doesNotMatch(utilityCard,/Battery, both ways · the smaller/,'a battery figure of the utility\'s own is not called the smaller of two sides');
    /* 2026-12-10: the card says which side a utility's figure is, so it can be set beside ComEd's battery figure */
    assert.match(utilityCard,/Test Power publishes a battery figure of its own for F12\./);
    assert.match(utilityCard,/Test Power queue on this feeder\s*200 kW/);assert.match(utilityCard,/Queue refreshed\s*2026-11-30/);assert.match(utilityCard,/Distance to the circuit\s*39 ft/);assert.doesNotMatch(utilityCard,/Buffer distance/);
    assert.doesNotMatch(utilityCard,/ComEd/,'nothing on an Ohio card speaks of ComEd');
    assert.equal(await page.locator('#gaUtility[href="https://example.com/map"]').innerText(),'Open the Test Power map here');
    await page.locator('.mkb[title*="9 Ohio Warehouse · 2,400 kW available on F12"]').first().waitFor({state:'attached'});
    /* Fiber and water on the same card: asked a part at a time, by the listing's id, drawn as the server said it. */
    await page.waitForFunction(()=>/Scioto River/.test(document.getElementById('siteContext').innerText)&&/Example Fiber/.test(document.getElementById('siteContext').innerText));
    assert.ok(contextAsks.includes('water:crexi:9901')&&contextAsks.includes('fiber:crexi:9901'));
    const ctxCard=await page.locator('#siteContext').innerText();
    assert.match(ctxCard,/Fiber outlook\s*Likely/);assert.match(ctxCard,/Carriers reporting fiber here\s*AT&T, Spectrum/);assert.match(ctxCard,/1 Gbps symmetric\s*Reported by 1 carrier/);
    assert.match(ctxCard,/Nearest mapped fiber route\s*Example Fiber · 0\.42 mi \(existing\)/);assert.match(ctxCard,/Nearest carrier hotel\s*Cologix COL1 · 3\.1 mi/);
    assert.match(ctxCard,/Water supplier\s*Columbus Public Water System\s*OH2504412/);assert.match(ctxCard,/It serves\s*1,305,946 people · 284,610 connections/);
    assert.match(ctxCard,/Flood zone\s*X · outside the mapped floodplain/);assert.match(ctxCard,/Nearest surface water\s*Scioto River · 0\.7 mi/);assert.match(ctxCard,/Reported and mapped, not confirmed/);
    assert.equal(await page.locator('#siteContext a[href^="https://echo.epa.gov/"]').count(),1);
    assert.match(await page.locator('#siteContext a.btnLink').getAttribute('href'),/^\/grid-atlas\.html\?q=9%20Ohio%20Warehouse/);
    const before=contextAsks.length;await page.locator('#ctxRefresh').click();
    await page.waitForTimeout(400);
    assert.equal(contextAsks.length,before+2,'Read again asks both parts again');
    if (process.env.SITEFINDER_UTILITY_SHOT) { await page.locator('#siteContext').scrollIntoViewIfNeeded(); await page.locator('#drawer').screenshot({path:process.env.SITEFINDER_UTILITY_SHOT.replace(/\.png$/,'-context.png')}); }
    if (process.env.SITEFINDER_UTILITY_SHOT) { await page.locator('#siteCircuit').scrollIntoViewIfNeeded(); await page.locator('#drawer').screenshot({path:process.env.SITEFINDER_UTILITY_SHOT}); }
    /* Outside ComEd the list is the workspace's listings in view, most capacity first: never "Search failed" over a map of dots. */
    await page.locator('#dClose').click();
    await page.locator('[data-view="split"]').click();
    await page.locator('#run').click();
    await page.waitForFunction(()=>/Your listings in this view/.test(document.getElementById('resS').textContent));
    assert.ok(areaAsks.some(a=>a.sort==='capacity'&&a.page===0&&a.bbox&&a.bbox.n>a.bbox.s&&a.bbox.e>a.bbox.w),'the Ohio set was asked for the listings inside the view');
    assert.doesNotMatch(await page.locator('#resN').innerText(),/Search failed/);
    /* The other utilities' published maps are drawn under the pins there, as ComEd's is in Illinois, and the legend says whose. */
    await page.evaluate(()=>{var m=window.OmegaHostingLayers.map();m.setView(m.getCenter(),14,{animate:false});window.OmegaHostingLayers.poke();});
    await page.waitForFunction(()=>/AEP Ohio: generation hosting capacity/.test(document.getElementById('lgNat').textContent));
    assert.ok(layerAsks.some(q=>+q.z>=12&&+q.n>+q.s&&+q.e>+q.w),'the layer was asked for the view');
    assert.match(await page.locator('#lgNat').innerText(),/Test Edison: the utility.s map did not answer/);
    assert.equal(await page.evaluate(()=>window.OmegaHostingLayers.state().n),2);
    assert.ok(await page.evaluate(()=>!!document.querySelector('.leaflet-cap-pane canvas, .leaflet-cap-pane path')),'its shapes are on the map, under the pins');
    assert.ok(+(await page.locator('#cHost').innerText()).replace(/\D/g,'')>=2,'the count is what is drawn');
    await page.locator('#lyHost').uncheck();
    assert.equal(await page.evaluate(()=>window.OmegaHostingLayers.state().n),0,'the one checkbox turns it off');
    await page.locator('#lyHost').check();
    await page.locator('.card[data-id="crexi:9901"]').waitFor();
    assert.match(await page.locator('.card[data-id="crexi:9901"]').innerText(),/9 Ohio Warehouse/);
    await page.locator('[data-view="catalog"]').click();
    await page.locator('.card[data-id="crexi:124"]').waitFor();
    assert.equal(await page.locator('#lyListingsName').innerText(),'PJM Listings','the workspace\'s own word for its listings');
    await page.selectOption('#legendSet','*');
    await page.waitForFunction(()=>document.getElementById('cListings').textContent==='5');
    await page.evaluate(()=>{const d=document.getElementById('catalogDetails');d.hidden=false;d.open=true;});
    assert.match(await page.locator('#captureBookmarklet').getAttribute('href'),/^javascript:\(function crexiCaptureBookmarklet\(\)/,'the bookmarklet is built from the page\'s own function');
    assert.doesNotMatch(await page.locator('#captureBookmarklet').getAttribute('href'),/\/\/ /,'no line comments inside a javascript: URL');
    await page.locator('#catalogLinks').click();
    const queue=JSON.parse(await page.locator('#catalogLinksOut').inputValue());
    assert.equal(queue.kind,'crexi-capture-queue');
    assert.deepEqual(queue.urls,['https://www.crexi.com/properties/123/test','https://www.crexi.com/properties/124/test','https://www.crexi.com/properties/125/test'],'the list is every listing on the page without captured details');
    assert.match(await page.locator('#catalogStatus').innerText(),/1 carry listing page details/);
    assert.equal(await page.locator('a[href="https://www.crexi.com/properties/123/test"]').count(),1);
    const facts=await page.locator('.card[data-id="crexi:123"] .facts').innerText();
    assert.match(facts,/Asking\s+\$100,000/,'the snapshot\'s asking price is on the card');
    assert.equal((facts.match(/pending API integration/g)||[]).length,5,'value, last sale, days on market, owner and contact say why they are missing');
    assert.match(await page.locator('.card[data-id="crexi:125"]').innerText(),/centre of ZIP 60601, not the parcel/,'an area-centre pin says so on the card');
    assert.equal(await page.evaluate(()=>{const r=window.__siteTest.ST.byId['crexi:125'];return r.approx&&r.approxKind;}),'area centre','an approximate listing carries the approximate-pin flags');
    await page.locator('.card[data-id="crexi:124"] .siteMetrics').click();
    assert.equal(await page.locator('#rSave').count(),0,'unplaced listings cannot hold capacity');
    assert.match(await page.locator('#dVerify').innerText(),/Location not verified/i);
    await page.locator('#dClose').click();
    /* An Illinois listing no circuit has been read for asks on open too (it only said to zoom or search): by its id, so the listing keeps the answer. */
    const asksBefore=utilityAsks.length;
    await page.locator('.card[data-id="crexi:123"] .siteMetrics').click();
    await page.waitForFunction(()=>/2,400 kW available on F12/.test(document.getElementById('dPill').innerText));
    assert.equal(utilityAsks.length,asksBefore+1);assert.equal(utilityAsks[utilityAsks.length-1].id,'crexi:123','the Illinois listing was asked by its id');
    assert.doesNotMatch(await page.locator('#dBody').innerText(),/No circuit is attributed to this site yet/);
    await page.locator('#dClose').click();
    /* The host lease offer, from the sized fixture: priced server-side, opened as a document. */
    await page.locator('[data-view="saved"]').click();
    await page.locator('.card[data-id="fixture-a"] [data-lease-id]').waitFor();
    await page.locator('.card[data-id="fixture-a"] .siteMetrics').click();
    await page.locator('#siteLease').waitFor();
    assert.equal(await page.locator('#leaseTerm').inputValue(),'15');
    await page.locator('#leaseTerm').fill('20');
    await page.locator('#leaseQuote').click();
    await page.locator('#leaseOpen').waitFor();
    const leaseText=await page.locator('#siteLease').innerText();
    assert.match(leaseText,/per month, year one/); assert.match(leaseText,/over 20 years/,'the term the rep typed is the term priced');
    const [popup]=await Promise.all([page.waitForEvent('popup'),page.locator('#leaseOpen').click()]);
    await popup.waitForLoadState();
    const doc=await popup.content();
    assert.match(doc,/Your land\.<br>Our battery\./); assert.match(doc,/Test Owner LLC/,'the owner on the card is the host on the proposal');
    assert.match(doc,/Example Energy/,'the workspace brand is on the proposal'); assert.match(doc,/receive rent for 20 years/);
    await popup.close();
    /* Cost to us: the build plus buy-the-building or lease-the-pad, on the same card. */
    await page.locator('#siteProject').waitFor();
    assert.equal(await page.locator('#projectAsk').inputValue(),'','no listed price: the purchase route is pending until one is typed');
    await page.locator('#projectAsk').fill('2450000');
    await page.locator('#projectQuote').click();
    await page.locator('#siteProject .pcVerdict').waitFor();
    const projText=await page.locator('#siteProject').innerText();
    assert.match(projText,/to build [\d,]+ kW/); assert.match(projText,/buy the building · \$2,450,000 asking \+ build/); assert.match(projText,/lease the pad · \$[\d,]+ rent over 20 yrs \+ build/);
    assert.match(projText,/(Leasing|Buying) costs \$[\d,]+ less than (buying|leasing) over 20 years/,'the verdict names the cheaper route');
    assert.match(projText,/not a bid/);
    await page.locator('#szKwN').fill('200'); await page.locator('#szKwN').press('Tab');
    assert.match(await page.locator('#siteLease').innerText(),/changed since this offer was priced/,'a resize marks the offer stale');
    assert.match(await page.locator('#siteProject').innerText(),/changed since this was costed/,'and the deployment cost too');
    /* Call the owner: who, what to say, and the log on the site's notes. */
    const call=await page.locator('#siteCall').innerText();
    assert.match(call,/Owner\s+Test Owner LLC/); assert.match(call,/number is not on file/);
    const script=await page.locator('#callScript').inputValue();
    assert.match(script,/Hi Test, this is Test Rep/); assert.match(script,/100 Test Warehouse/); assert.match(script,/\$[\d,]+ a month, rising 2\.5% a year, for 20 years/,'the priced lease offer is in the talk track');
    await page.locator('#callOwnerPhone').fill('(312) 555-0199'); await page.locator('#callOwnerSave').click();
    await page.locator('#siteCall a[href="tel:3125550199"]').waitFor();
    await page.locator('#callOutcome').selectOption('Spoke — interested'); await page.locator('#callNote').fill('Walk the site Tuesday');
    await page.locator('#callLogSave').click();
    await page.locator('.callLog li').waitFor();
    assert.match(await page.locator('.callLog li').first().innerText(),/Call · Spoke — interested · Test Owner LLC · Walk the site Tuesday/);
    assert.equal(await page.evaluate(()=>window.OmegaSiteSaves.get('fixture-a').ownerPhone),'(312) 555-0199','the found number is saved on the site');
    /* Pipeline: the CRM on a starred site. Whose it is, the steps in order, the stage, the log. */
    const pipe=page.locator('#sitePipeline');
    assert.match(await pipe.innerText(),/Nobody has this site yet/); assert.match(await pipe.innerText(),/1 of 13 steps done · next: Owner contacted/,"the size picked in the sizer already counts");
    assert.match(await pipe.locator('.pipeLog').innerText(),/Call · Spoke — interested/,'the call log is in the activity');
    const repBefore=await page.evaluate(()=>window.OmegaSiteSaves.get('fixture-a').repEmail);
    await pipe.locator('#pipeTake').click();
    await pipe.getByText('This site is yours.').waitFor();
    await pipe.locator('[data-pipe-step="ownerContacted"]').check();
    await pipe.locator('.pipeStep.done',{hasText:'Owner contacted'}).waitFor();
    await pipe.locator('#pipeKw').fill('150'); await pipe.locator('#pipeKwh').fill('600'); await pipe.locator('#pipeSizeSave').click();
    await page.locator('#sitePipeline .pipeStep.done',{hasText:'Battery size set — 150 kW / 600 kWh'}).waitFor();
    await page.locator('#sitePipeline #pipeStage').selectOption('dev');
    await page.locator('#sitePipeline .pipeStage.here',{hasText:'Development'}).waitFor();
    await page.locator('#sitePipeline #pipeNote').fill('LOA goes out Monday'); await page.locator('#sitePipeline #pipeNoteSave').click();
    await page.locator('#sitePipeline .pipeLog li',{hasText:'LOA goes out Monday'}).waitFor();
    const tracked=await page.evaluate(()=>{const r=window.OmegaSiteSaves.get('fixture-a'),me=window.OmegaSiteSaves.me();return {rep:r.repEmail,to:r.assignedTo.email,me:me.email,stage:r.crm.stage,step:r.crm.steps.ownerContacted.by,kwh:r.size.kwh,log:r.activity.map(a=>a.kind+':'+a.by)};});
    assert.equal(tracked.rep,repBefore,'assigning never moves the rep who found the site'); assert.equal(tracked.to,tracked.me); assert.equal(tracked.stage,'dev'); assert.equal(tracked.step,tracked.me); assert.equal(tracked.kwh,600);
    assert.deepEqual(tracked.log.slice(-5),['assign','step','size','stage','note'].map(k=>k+':'+tracked.me),'one log row per change, under the person who made it');
    assert.ok(tracked.log.length>5&&tracked.log[0]==='size:'+tracked.me,'the size picked in the sizer earlier was logged too');
    if(process.env.SITEFINDER_SHOTS){await page.waitForTimeout(1500);await page.evaluate(()=>document.getElementById('sitePipeline').scrollIntoView());await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'pipeline-panel.png')});}
    await page.locator('#dClose').click();
    await page.locator('[data-view="saved"]').click();
    await page.locator('#pipeBar [data-pipe-who="mine"]').waitFor();
    const line=await page.locator('.card[data-id="fixture-a"] .pipeLine').innerText();
    assert.match(line,/Development/); assert.match(line,/Yours/); assert.match(line,/Next: LOA sent to the utility · 2\/13/);
    /* measured with the list at its top: the bar is sticky, so cards scrolled under it are not a bar drawn over them */
    assert.equal(await page.evaluate(()=>{document.getElementById('listPane').scrollTop=0;const b=document.getElementById('pipeBar').getBoundingClientRect(),c=document.getElementById('cards').getBoundingClientRect();return b.height>20&&b.bottom<=c.top+1;}),true,'the filter bar sits above the cards');
    if(process.env.SITEFINDER_SHOTS){await page.evaluate(()=>document.getElementById('pipeBar').scrollIntoView({block:'center'}));await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'pipeline-starred.png')});}
    const csvText=await page.evaluate(()=>new Promise(res=>{const orig=URL.createObjectURL;URL.createObjectURL=function(b){b.text().then(res);URL.createObjectURL=orig;return 'blob:test';};document.getElementById('expCsv').click();}));
    const csvRows=csvText.split('\n').map(l=>{const out=[];let cur='',q=false;for(let k=0;k<l.length;k++){const ch=l[k];if(q){if(ch==='"'&&l[k+1]==='"'){cur+='"';k++;}else if(ch==='"')q=false;else cur+=ch;}else if(ch==='"')q=true;else if(ch===','){out.push(cur);cur='';}else cur+=ch;}out.push(cur);return out;});
    const cHead=csvRows[0],cRow=csvRows.find(x=>x[1]==='100 Test Warehouse'),col=k=>cRow[cHead.indexOf(k)];
    assert.ok(csvRows.every(x=>x.length===cHead.length),'every export row has the header\'s columns');
    assert.equal(col('stage'),'Development'); assert.equal(col('assigned_to'),tracked.me); assert.equal(col('steps_done'),'2/13'); assert.equal(col('next_step'),'LOA sent to the utility');
    assert.equal(col('battery_kw'),'150'); assert.equal(col('battery_kwh'),'600'); assert.equal(col('last_activity'),'LOA goes out Monday'); assert.match(col('step_ownerContacted'),/^\d{4}-\d\d-\d\d$/); assert.equal(col('step_loaSent'),'');
    await page.locator('#pipeBar [data-pipe-who="unassigned"]').click();
    assert.equal(await page.locator('.card[data-id="fixture-a"]').count(),0,'Unassigned leaves out a site that is somebody\'s');
    await page.locator('#pipeBar [data-pipe-who="mine"]').click();
    await page.locator('.card[data-id="fixture-a"]').waitFor();
    await page.locator('#pipeStageFilter').selectOption('ntp');
    assert.match(await page.locator('#cards').innerText(),/in this filter/,'a stage with nothing in it says so');
    await page.locator('#pipeStageFilter').selectOption(''); await page.locator('#pipeBar [data-pipe-who="all"]').click();
    /* The CRM tab's other two views of the same sites: a board by stage and a sheet. */
    assert.match(await page.locator('[data-view="saved"]').innerText(),/^CRM \(\d+\)$/,'the tab is the CRM');
    await page.locator('#pipeBar [data-pipe-view="table"]').click();
    const trow=page.locator('.pvTable tr[data-open-id="fixture-a"]'); await trow.waitFor();
    assert.equal(await page.locator('.pvTable thead th').count(),12+13,'a column for each fact and each step');
    assert.equal(await trow.locator('[data-pt-stage]').inputValue(),'dev'); assert.equal(await trow.locator('[data-pt-assign]').inputValue(),tracked.me);
    assert.equal(await trow.locator('[data-pt-step="ownerContacted"]').isChecked(),true); assert.equal(await trow.locator('[data-pt-step="loaSent"]').isChecked(),false);
    await trow.locator('[data-pt-step="loaSent"]').check();
    await page.waitForFunction(()=>{const r=window.OmegaSiteSaves.get('fixture-a');return r.crm.steps.loaSent&&r.crm.steps.loaSent.at>0;});
    await page.locator('.pvTable tr[data-open-id="fixture-a"] [data-pt-step="loaSent"]:checked').waitFor();
    assert.equal(await page.locator('#drawer.open').count(),0,'ticking a cell does not open the site');
    await page.locator('.pvTable tr[data-open-id="fixture-a"] [data-pt-assign]').selectOption('');
    await page.waitForFunction(()=>!window.OmegaSiteSaves.get('fixture-a').assignedTo);
    await page.locator('.pvTable tr[data-open-id="fixture-a"] [data-pt-assign]').selectOption(tracked.me);
    await page.waitForFunction(()=>!!window.OmegaSiteSaves.get('fixture-a').assignedTo);
    assert.equal(await page.evaluate(()=>{const w=document.querySelector('.pvTableWrap').getBoundingClientRect();return w.right<=window.innerWidth+1;}),true,'the sheet scrolls inside itself, never the page');
    if(process.env.SITEFINDER_SHOTS) await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'crm-table.png')});
    await page.locator('.pvTable tr[data-open-id="fixture-a"] td.site').click(); await page.locator('#drawer.open #sitePipeline').waitFor(); await page.locator('#dClose').click();
    await page.locator('#pipeBar [data-pipe-view="board"]').click();
    await page.locator('.pvCol[data-drop-stage="dev"] .pvCard[data-open-id="fixture-a"]').waitFor();
    assert.equal(await page.locator('.pvCol').count(),6,'a column a stage');
    assert.match(await page.locator('.pvCard[data-open-id="fixture-a"]').innerText(),/100 Test Warehouse[\s\S]*Yours[\s\S]*Next: Power confirmed with the utility · 3\/13/);
    await page.locator('.pvCard[data-open-id="fixture-a"]').dragTo(page.locator('.pvCol[data-drop-stage="interconnection"]'));
    await page.locator('.pvCol[data-drop-stage="interconnection"] .pvCard[data-open-id="fixture-a"]').waitFor();
    assert.equal(await page.evaluate(()=>{const r=window.OmegaSiteSaves.get('fixture-a');return r.crm.stage+'|'+r.activity[r.activity.length-1].t;}),'interconnection|Moved from Development to Interconnection','dragging a card moves its stage, logged');
    if(process.env.SITEFINDER_SHOTS) await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'crm-board.png')});
    await page.locator('.pvCard[data-open-id="fixture-a"] [data-pt-stage]').selectOption('dev');
    await page.locator('.pvCol[data-drop-stage="dev"] .pvCard[data-open-id="fixture-a"]').waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('cs.crmView')),'board','the view chosen is remembered by this browser');
    /* A site sent from the portfolio has no circuit and was never a listing: it still lists, opens and tracks. */
    await page.evaluate(()=>new Promise((res,rej)=>window.OmegaSiteSaves.save({id:'pf-s1',addr:'3203 Ogden Ave, Aurora, IL 60504',siteName:'Aurora Depot',city:'Aurora',state:'IL',lat:41.75,lon:-88.25},e=>e&&e.code!=='LOCAL_ONLY'?rej(e):res())));
    await page.locator('#pipeBar [data-pipe-view="table"]').click();
    await page.locator('.pvTable tr[data-open-id="pf-s1"]').waitFor();
    await page.locator('.pvTable tr[data-open-id="pf-s1"] td.site').click(); await page.locator('#drawer.open #sitePipeline').waitFor(); await page.locator('#dClose').click();
    await page.locator('.pvTable tr[data-open-id="pf-s1"] [data-pt-step="ownerContacted"]').check();
    await page.waitForFunction(()=>{const r=window.OmegaSiteSaves.get('pf-s1');return r.crm&&r.crm.steps&&r.crm.steps.ownerContacted;});
    assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('legend')).display),'none','the map layers panel is not drawn over the CRM');
    assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('pipeBar')).position),'sticky','the CRM bar stays in reach');
    await page.evaluate(()=>window.OmegaSiteSaves.remove&&new Promise(res=>window.OmegaSiteSaves.remove('pf-s1',()=>res())));
    /* The map layers panel: moved by its bar, folded, closed and reopened; kept by this browser. */
    await page.locator('[data-view="split"]').click(); await page.locator('#legend').waitFor();
    const lg0=await page.locator('#legend').boundingBox();
    await page.mouse.move(lg0.x+40,lg0.y+12); await page.mouse.down(); await page.mouse.move(lg0.x-260,lg0.y-90,{steps:4}); await page.mouse.up();
    const lg1=await page.locator('#legend').boundingBox();
    assert.ok(Math.abs(lg1.x-(lg0.x-300))<3&&Math.abs(lg1.y-(lg0.y-102))<3,'the panel moves with its bar: '+JSON.stringify([lg0.x,lg0.y,lg1.x,lg1.y]));
    await page.locator('#legendMin').click();
    assert.ok((await page.locator('#legend').boundingBox()).height<50,'folded to its bar'); assert.equal(await page.locator('#baseSwitch').isVisible(),false);
    await page.locator('#legendMin').click(); assert.equal(await page.locator('#baseSwitch').isVisible(),true,'unfolded');
    await page.locator('#legendClose').click(); assert.equal(await page.locator('#legend').isVisible(),false,'closed');
    await page.locator('#legendOpen').click(); assert.equal(await page.locator('#legend').isVisible(),true,'reopened'); assert.equal(await page.locator('#legendOpen').isVisible(),false);
    assert.ok(/"x":/.test(await page.evaluate(()=>localStorage.getItem('cs.legendPanel'))),'where it was left is kept');
    if(process.env.SITEFINDER_SHOTS) await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'legend-moved.png')});
    await page.locator('#legendBar').dblclick({position:{x:40,y:8}});
    /* The list as a sheet, sale or lease said, the place from the air where there is no photo, and the tools as tabs. */
    await page.locator('[data-view="list"]').click();
    assert.ok(await page.locator('.card .ph .airImg, .card .ph.noAir').count()>0,'a card with no photo shows where it is');
    await page.locator('#listBar [data-list-view="table"]').click(); await page.locator('.ltTable tbody tr').first().waitFor();
    assert.equal(await page.locator('.ltTable thead th').count(),15);
    assert.ok((await page.locator('.ltTable td.deal').allInnerTexts()).some(t=>/^(For sale|For lease|Sale or lease)$/.test(t)),'the sheet says sale or lease');
    await page.locator('.ltTable th[data-lt-sort="price"]').click(); await page.locator('.ltTable th[data-lt-sort="price"]:has-text("\u25b2")').waitFor();
    await page.locator('.ltTable tbody tr td.site').first().click(); await page.locator('#drawer.open').waitFor(); await page.locator('#dClose').click();
    if(process.env.SITEFINDER_SHOTS) await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'list-table.png')});
    await page.locator('#listBar [data-list-view="cards"]').click(); await page.locator('.card').first().waitFor();
    if(process.env.SITEFINDER_SHOTS) await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'list-cards.png')});
    /* the Feasibility 0 study: a button on the card, a deck to print with the workspace's name on its cover; a go / no-go for a battery (the primary case), compute, and the two together */
    const feasBtn=page.locator('.card [data-feas-id]').first(); assert.match(await feasBtn.innerText(),/Feasibility 0 study/);
    const [study]=await Promise.all([page.context().waitForEvent('page'),feasBtn.click()]);
    await study.locator('.dec').waitFor({timeout:15000});
    const studyText=await study.locator('body').innerText();
    assert.match(studyText,/Feasibility 0/i); assert.match(studyText,/Prepared for/i); assert.match(studyText,/December 10, 2026/); assert.match(studyText,/Private and Confidential/);
    assert.match(studyText,/Battery storage[\s\S]*Go to Feasibility 1, with conditions/i); assert.match(studyText,/Compute[\s\S]*500 kW of IT/i); assert.match(studyText,/Voltus program/);
    assert.equal(await study.locator('.dec .dc').count(),3,'a battery, compute, and the two together'); assert.match(await study.locator('.dec .dc').nth(2).innerText(),/Battery and compute together/i);
    for(const h of ['Executive Summary','Objective & Background','Go / No-go','Site Review','Site Review: Utilities','Indicative Site Test Fit','Regional Perspective','Data Gaps','Feasibility Disclaimer']) assert.ok(studyText.toLowerCase().includes(h.toLowerCase()),'the study has '+h);
    assert.match(studyText,/Test Water/); assert.match(studyText,/Carrier A/); assert.match(studyText,/\$900,000/);
    assert.equal(feasAsks.length,1); assert.equal(feasAsks[0].level,0); assert.equal(feasAsks[0].card.costs[0].label,'For sale');
    assert.ok((await study.locator('.cv .br').first().innerText()).trim().length>0,'the cover carries the workspace\'s own name');
    assert.ok(!/blackbird/i.test(await study.content()),'no other firm\'s name is on the study');
    assert.equal(await study.locator('.sl').count(),12); assert.equal(await study.locator('.map svg').count(),2,'the two aerials carry their marks');
    assert.equal(await study.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'the study does not scroll sideways');
    if(process.env.SITEFINDER_SHOTS){ await study.setViewportSize({width:1320,height:800}); await study.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'feasibility-top.png')}); await study.pdf({path:path.join(process.env.SITEFINDER_SHOTS,'feasibility.pdf'),width:'13.333in',height:'7.5in',printBackground:true}).catch(()=>{}); }
    await study.close(); await page.locator('.card [data-feas-id]:not([disabled])').first().waitFor();
    /* the Feasibility 1 study: the second button downloads a PowerPoint file; no window is opened */
    const feas1=page.locator('.card [data-feas1-id]').first(); assert.match(await feas1.innerText(),/Feasibility 1 study \(PowerPoint\)/);
    const [feasDl]=await Promise.all([page.waitForEvent('download',{timeout:20000}),feas1.click()]);
    assert.match(feasDl.suggestedFilename(),/^Feasibility 1 - .*\.pptx$/); assert.equal(feasAsks.length,2); assert.equal(feasAsks[1].level,1); assert.ok(feasAsks[1].brand,'the deck is asked for under the workspace\'s name');
    const pptxPath=await feasDl.path(); assert.equal(fs.readFileSync(pptxPath).slice(0,2).toString(),'PK','the download is a zip package');
    await page.locator('.card [data-feas1-id]:not([disabled])').first().waitFor(); assert.match(await page.locator('#feasNote').innerText(),/deck is downloaded/);
    assert.match(await page.locator('.card [data-feasb-id]').first().innerText(),/Battery Feasibility 0 \(the three gates\)/,'the battery\'s own study is a third button on the card');
    assert.equal(await page.locator('.card [data-mon-send]').count(),0,'nothing offers a send before a battery study has run');
    await page.locator('[data-view="portfolio"]').click();
    assert.match(await page.locator('#toolPortfolio').getAttribute('src'),/^\/portfolio\.html$/); assert.equal(await page.locator('#toolPortfolio').isVisible(),true,'the portfolio opens inside the Site Finder');
    assert.equal(await page.locator('#stage').isVisible(),false);
    await page.locator('[data-view="atlas"]').click();
    assert.match(await page.locator('#toolAtlas').getAttribute('src'),/^\/grid-atlas\.html(\?q=.+)?$/); assert.equal(await page.locator('#toolAtlas').isVisible(),true,'Grid Atlas opens inside the Site Finder');
    await page.locator('[data-view="split"]').click(); assert.equal(await page.locator('#stage').isVisible(),true); assert.equal(await page.locator('#toolPane').isVisible(),false);
    await page.locator('[data-view="saved"]').click(); await page.locator('#pipeBar [data-pipe-view="board"]').click();
    await page.locator('#pipeBar [data-pipe-view="cards"]').click();
    await page.locator('.card[data-id="fixture-a"]').click(); await page.locator('#sitePipeline').waitFor();
    await page.locator('#dClose').click();
    await page.locator('[data-view="catalog"]').click();
    await page.locator('.card[data-id="crexi:126"] [data-call-id]').click();
    await page.locator('#siteCall').waitFor();
    const brokerCall=await page.locator('#siteCall').innerText();
    assert.match(brokerCall,/Listing broker\s+Alex Geanakos, JLL number masked/); assert.match(brokerCall,/Mohsin Mirza, JLL · \(312\) 555-0142/);
    assert.match(await page.locator('#callScript').inputValue(),/Hi Alex,[\s\S]*I know the property is listed/,'a broker gets the broker version of the script');
    await page.locator('#dClose').click();
    /* AN ADDRESS GOES WHERE IT SAYS (2026-12-10: a New Jersey address landed in Chicago under ComEd because the
       search added ", IL" to it). The map goes to New Jersey, the row says NJ, and the utility is the point's own. */
    await page.locator('[data-view="split"]').click();
    await page.evaluate(()=>{ window.OmegaComEdLayers.probePoint=(lat,lon,cb)=>cb(null,{rows:[],errors:[],tried:[]}); });
    const njBefore=utilityAsks.length;
    await page.fill('#q','3048 valley rd basking new jersey 07920'); await page.locator('#qGo').click();
    await page.locator('.card[data-id="site:40.69250,-74.53910"]').waitFor();
    assert.ok(geoAsks.length>0,'the geocoders were asked');
    assert.ok(geoAsks.every(q=>!/\bIL\b|Illinois/i.test(q)),'Illinois is never added to an address that names another state: '+geoAsks.join(' | '));
    assert.ok(geoAsks.includes('3048 valley rd, NJ 07920'),'the street with its own state and ZIP is asked');
    await page.waitForFunction(n=>document.querySelector('#drawer')&&/Test Power/.test(document.querySelector('#drawer').innerText),njBefore);
    const njAsk=utilityAsks.slice(njBefore).find(a=>a.lat!=null);
    assert.ok(njAsk&&Math.abs(njAsk.lat-40.6925)<1e-4&&Math.abs(njAsk.lng+74.5391)<1e-4,'the utility is asked for the New Jersey point');
    const njDrawer=(await page.locator('#drawer').innerText()).replace(/\s+/g,' '), njCard=(await page.locator('.card[data-id="site:40.69250,-74.53910"]').innerText()).replace(/\s+/g,' ');
    assert.match(njDrawer,/NJ 07920 · Checked address/); assert.doesNotMatch(njDrawer,/IL[ 0-9]*· Checked address/);
    assert.match(njDrawer,/Utility Test Power/); assert.doesNotMatch(njCard,/ComEd/,'the card does not wear ComEd outside ComEd');
    assert.doesNotMatch(njDrawer,/Utility ComEd/);
    /* THE CARD NAMES THE UTILITY AND THE ADDRESS THE PIN IS ON (2026-12-10: "it is only saying PJM but not saying on
       the card the utility"; the card wore what was typed). */
    assert.match(njCard,/3048 Valley Rd/); assert.match(njCard,/Basking Ridge, NJ/,'the card carries the matched town and state');
    assert.match(njDrawer,/Basking Ridge, NJ 07920/);
    assert.equal(await page.locator('.card[data-id="site:40.69250,-74.53910"] .tagChip').first().innerText(),'Test Power','the card names the serving utility');
    /* A zero the utility publishes on the nearest point, not confirmed at the address, is to verify: never "Not this one". */
    const natU={attempted:true,name:'Test Power',confident:true,others:0};
    natCase={stored:false,reading:{},answer:{coverage:'read',utility:{key:'test',display:'Test Power'},source:{addressResolved:false},territory:{candidates:[{display:'Test Power'}],confident:true},
        circuits:[{name:'nearest transformer point',publishedKw:0}],best:0,verdict:{circuit:{netKw:0}},note:''},
      fields:{feederId:'test:tp1',sub:'',nameplate:0,queue:0,utility:natU,published:null,
        circuit:{attempted:true,national:true,status:'attributed',coverage:'read',utility:'Test Power',id:'',name:'nearest transformer point',addressResolved:false,basis:'storage',queuedKw:null,queueNetted:false,verify:['feeder']}}};
    await page.locator('#dClose').click();
    await page.fill('#q','3048 Valley Rd, Basking Ridge, NJ 07920'); await page.locator('#qGo').click();
    await page.waitForFunction(()=>/0 kW published/.test((document.querySelector('.card[data-id="site:40.69250,-74.53910"]')||{}).innerText||''));
    const zeroCard=(await page.locator('.card[data-id="site:40.69250,-74.53910"]').innerText()).replace(/\s+/g,' ');
    assert.match(zeroCard,/Verify capacity/); assert.match(zeroCard,/Test Power/); assert.doesNotMatch(zeroCard,/Not this one|No capacity/,'an unconfirmed zero is not a hard no');
    assert.match((await page.locator('#dPill').innerText()).replace(/\s+/g,' '),/0 kW published on the nearest transformer point · Verify/);
    /* The utility's map did not answer: the card says who was asked and offers to try again, never "reading" for ever. */
    natCase={stored:false,reading:{},fields:null,answer:{coverage:'unreachable',utility:{key:'a',display:'Alpha Power'},territory:{candidates:[{display:'Alpha Power'},{display:'Beta Electric'}],confident:false},
      circuits:[],best:null,note:'Alpha Power\'s hosting capacity service did not answer.'}};
    await page.locator('#dClose').click();
    await page.fill('#q','77 quiet ln, NJ 07920'); await page.locator('#qGo').click();
    await page.waitForFunction(()=>/did not answer for this address/.test((document.querySelector('#drawer')||{}).innerText||''));
    const missDrawer=(await page.locator('#drawer').innerText()).replace(/\s+/g,' ');
    assert.match(missDrawer,/Verify with Alpha Power or Beta Electric/); assert.match(missDrawer,/Try again/); assert.doesNotMatch(missDrawer,/Reading the utility at this address now/);
    natCase=null; const retryBefore=utilityAsks.length;
    await page.locator('#natRetry').click();
    await page.waitForFunction(()=>/Utility Test Power/.test(((document.querySelector('#drawer')||{}).innerText||'').replace(/\s+/g,' ')));
    assert.ok(utilityAsks.length>retryBefore,'Try again asks the utility again');
    const njView=await page.evaluate(()=>{ const m=window.__sitefinderMap||null; return m?[m.getCenter().lat,m.getCenter().lng]:null; });
    if(njView) assert.ok(Math.abs(njView[0]-40.6925)<0.05&&Math.abs(njView[1]+74.5391)<0.05,'the map is in New Jersey');
    /* No state and no ZIP, with the map in New Jersey: looked for where the map is, never in Illinois. */
    geoAsks.length=0; await page.fill('#q','500 broad st'); await page.locator('#qGo').click();
    await page.locator('.card[data-id="site:40.73570,-74.17240"]').waitFor();
    assert.ok(geoAsks.every(q=>!/\bIL\b/.test(q)),'Illinois is not added while the map is in another state: '+geoAsks.join(' | '));
    const nearBox=(geoAsks.find(q=>/^near:/.test(q))||'').slice(5).split(',').map(Number);
    assert.ok(nearBox.length===4&&nearBox[0]<-74.5&&nearBox[2]>-74.5&&nearBox[3]<40.69&&nearBox[1]>40.69,'the geocoder is told where the map is');
    await page.waitForFunction(()=>/NJ · Checked address/.test(document.querySelector('#drawer').innerText));
    await page.evaluate(()=>{ document.querySelector('#fFollow').checked=false; });
    /* An address with no state and no ZIP is still looked for at home. */
    await page.fill('#q','233 S Wacker Dr, Chicago, IL 60606'); await page.locator('#qGo').click();
    await page.locator('.card[data-id="site:41.69240,-87.53570"]').waitFor();
    geoAsks.length=0; await page.fill('#q','3048 E 112th St'); await page.locator('#qGo').click();
    await page.locator('.card[data-id="site:41.69240,-87.53570"]').waitFor();
    for(let t=0;t<50&&!geoAsks.includes('3048 E 112th St, IL, USA');t++) await page.waitForTimeout(100);
    assert.ok(geoAsks.includes('3048 E 112th St, IL, USA'),'at home, Illinois is still the default: '+geoAsks.join(' | '));
    await page.locator('#dClose').click();
    /* COMED'S BATTERY IS SIZED ON ITS NET LOAD CAPACITY. 2026-12-23, Tommy, of 939 Bunker Hill Rd in Albany: "we need
       to properly reflect the net load capcity for bess". For circuit H321 ComEd's own map prints Estimated Net
       Generation Capacity 0 kW and Estimated Net Load Capacity 2,810 kW; the card read "No capacity", "the circuit is
       full" and nothing else, then (that day) "No generation capacity on H321" with no battery sized. 2026-12-29,
       asked which figure a battery should be sized on: "Use net load". So the card reads 2,810 kW, sizes the battery
       there, and says what the generation side has as one line and one note. The address is west of the page's rough
       ComEd box, so the SERVER is asked: here the real national door and the catalogue door's own laying
       (api/site-catalog.js readCircuit) answer, on the record as ComEd's December 2026 service gave it. */
    const H321={FDR:'H321',FDR_N:'F3863',FDR_Q:34.18,SS:'TSS132',FDR_BP:'No',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,SS_N:'S0662',Queue_RD:'11/24/2026',BUFF_DIST:150};
    async function comedThroughTheDoor(lat,lng,attrs){
      const HC=require('../api/hosting-capacity')._helpers,LC=require('../api/_lib/listing-circuit'),CSV=require('../api/_lib/comed-service');
      const answer=await HC.run({lat,lng,mode:'storage'},{now:Date.now,log(){},db(){return null;},fetchJson:async u=>/Electricity_Rates_H3_Res5/.test(u)
        ?{features:[{attributes:{NAME:'COMMONWEALTH EDISON CO',Utility_ID:'4110',TYPE:'INVESTOR OWNED',STATE:'IL',HOLDING_CO:'COMMONWEALTH EDISON CO',Total_Customer_Count_2024:4130749,Shape__Area:6.1e10}}]}
        :u.indexOf(CSV.SERVICE)===0?{features:[{attributes:Object.assign({},attrs)}]}:{features:[]}});
      const rd=LC.reading(answer,new Date().toISOString()),laid=LC.applyTo({id:'',lat,lon:lng},rd);
      return {answer,reading:rd,stored:false,fields:{feederId:laid.feederId,sub:laid.sub,nameplate:laid.nameplate,queue:laid.queue,circuit:laid.circuit,utility:laid.utility,published:laid.published||null}};
    }
    natCase=await comedThroughTheDoor(41.77198,-90.22748,H321);
    assert.equal(natCase.answer.utility.display,'ComEd'); assert.equal(natCase.fields.published.EV_HC_kW,2810);
    /* 2026-12-29, "Use net load": the door's own laying sizes ComEd's battery on the load side, and takes no queue off it */
    assert.equal(natCase.fields.nameplate,2810,'the server lays H321 at its net load capacity (it laid 0)'); assert.equal(natCase.fields.queue,0); assert.equal(natCase.fields.circuit.sized,'load'); assert.equal(natCase.fields.published.BESS_HC,0);
    /* The utility answers AFTER the search has redrawn the list, as it does on the live site (the search puts its
       own line back 40 ms on; a lookup takes a second or more). An answer that lands inside those 40 ms took another
       road through the page, and the line above the list read "1 site" on the live site while this passed. So the
       answer is held here until the page shows the wait. */
    let letUtilityAnswer; natHold=new Promise(r=>{ letUtilityAnswer=r; });
    await page.fill('#q','939 Bunker Hill Rd, Albany, IL 61230'); await page.locator('#qGo').click();
    const albany='.card[data-id="site:41.77198,-90.22748"]';
    await page.locator(albany).waitFor();
    /* until it answers, the line above the list is the wait, not a verdict */
    await page.waitForFunction(()=>document.getElementById('resN').textContent==='The serving utility is read on the card');
    assert.doesNotMatch(await page.locator('#resS').innerText(),/No capacity|claimed/,'while the utility is being asked, nothing is said of the circuit');
    letUtilityAnswer(); natHold=null;
    await page.waitForFunction(()=>/H321/.test((document.querySelector('#dPill')||{}).innerText||''));
    const sideCase=async(sel,how)=>{
      const pill=page.locator('#dPill .kwPill'),card=(await page.locator(sel).innerText()).replace(/\s+/g,' '),drawer=(await page.locator('#drawer').innerText()).replace(/\s+/g,' ');
      /* the pill: the battery's figure, named as the load side; green, a site to work */
      assert.equal(await pill.innerText(),'2,810 kW of net load capacity on H321',how);
      assert.match(await pill.getAttribute('class'),/\bopen\b/,how+': green'); assert.doesNotMatch(await pill.getAttribute('class'),/\bblocked\b|\bpartial\b/);
      /* the card */
      assert.match(card,/Circuit open 939 Bunker Hill Rd|Circuit open 100 Feeder Rd/,how+': the badge');
      assert.match(card,/2,810 kW free/); assert.match(card,/Battery 2,810 kW/,how+': a battery is sized, on the load side');
      /* what the generation side has: one line under the tiles, in amber, with ComEd's queue (generation waiting to connect) */
      const gz=page.locator(sel+' .kwsub.gz');
      assert.equal(await gz.count(),1,how); assert.equal((await gz.innerText()).trim(),'Net generation capacity 0 kW \u00b7 34 kW in queue',how+': the generation side under the tiles');
      assert.equal(await gz.evaluate(e=>getComputedStyle(e).color),'rgb(163, 101, 20)',how+': in amber');
      assert.match(card,/2,810 kW load side 2,810 kW free/,how+': the meter says which side its figure is');
      assert.equal(await page.locator(sel+' .seg').count(),0,how+': no queue is drawn against the load side');
      assert.doesNotMatch(card,/Not this one|Not for a battery|the circuit is full|No capacity|Circuit taken|No generation capacity on|Nothing to do here/i,how+': a circuit with 2,810 kW of net load capacity is a site to work');
      /* the pin on the map: the plain figure, and its tooltip says which side it is and that generation has none */
      const pin=page.locator('.mkb[title*="2,810 kW of net load capacity on H321 \u00b7 no net generation capacity"]');
      assert.equal(await pin.count(),1,how+': the site\'s pin');
      assert.equal((await pin.innerText()).trim(),'2,810 kW',how+': the pin reads the battery\'s figure');
      assert.doesNotMatch(await pin.getAttribute('class'),/\bsided\b|\bblocked\b/,how);
      assert.equal(await pin.evaluate(e=>getComputedStyle(e).textDecorationLine),'none',how+': not struck out');
      /* the report card: ComEd's three figures in its own words, the one the battery is sized on marked, and the queue as generation */
      assert.match(drawer,/2,810 kW Battery screening size \u2014 limited by the circuit\u2019s net load capacity/,how);
      assert.match(drawer,/Utility ComEd Circuit H321 \u00b7 alias F3863 Substation TSS132 \u00b7 alias S0662 Battery profile exists\? No Net generation capacity \u00b7 discharging 0 kW Net load capacity \u00b7 charging \u00b7 sizes the battery 2,810 kW Both ways \u00b7 the smaller of the two 0 kW ComEd queue on this feeder 34 kW \u00b7 generation, not taken off the load side/,how+': ComEd\'s three figures and its queue');
      assert.match(drawer,/Sized on net load capacity\. ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321\. The battery here is sized on the load side: what it can charge at\. With none on the generation side, ask ComEd what discharging to the grid on H321 would take before a design relies on export\. Its queue on this feeder is 34 kW of generation waiting to connect; that is not taken off the load side\./,how+': the note');
      assert.match(drawer,/Left to sell 2,810 kW Ceiling from the wire 2,810 kW/,how+': the ledger holds the load side');
      assert.match(drawer,/Capped at 2,810 kW \u2014 what is still sellable on H321: its net load capacity, less filed projects and your team\u2019s holds\./,how+': the sizer says what its cap is');
      assert.doesNotMatch(drawer,/so no battery figure|No generation capacity on H321|the smaller side sets/,how+': nothing left of the two-way rule');
      /* ComEd's record, in the order its own map prints it (the heading is drawn in capitals) */
      const rec=drawer.slice(drawer.search(/published record/i));
      assert.match(rec,/^published record .*Estimated Net Generation Capacity 0 Estimated Net Load Capacity 2810 Estimated Hosting Capacity, both ways \(map colour\) 0 Feeder DER in Queue 34/i,how+': net load is ComEd\'s load figure, and the figure its map is coloured by is not called the battery\'s');
      assert.doesNotMatch(drawer,/Estimated Net Load Capacity 0\b/);
      assert.doesNotMatch(drawer,/outside ComEd|Outside ComEd|Read from the utility/,how+': a card ComEd answered for never says it is outside ComEd');
      return {card,drawer,rec};
    };
    const viaDoor=await sideCase(albany,'ComEd through the utility lookup');
    if(process.env.SITEFINDER_SHOTS){ await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'albany-h321.png')});
      await page.evaluate(()=>{ const e=[].slice.call(document.querySelectorAll('#drawer .lab')).find(x=>/Net load capacity/.test(x.textContent)); if(e) e.scrollIntoView({block:'center'}); });
      await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'albany-h321-report.png')}); }
    assert.deepEqual(await page.locator('#dPill .tagChip').allInnerTexts(),['ComEd','PJM'],'the utility is named once on the card (it read "ComEd · ComEd · PJM")');
    assert.deepEqual(await page.locator(albany+' .tagChip').allInnerTexts(),['ComEd','PJM']);
    /* the line above the list said "The serving utility is read on the card"; once ComEd has answered it says what ComEd publishes */
    await page.waitForFunction(()=>/H321/.test(document.getElementById('resN').textContent));
    assert.equal(await page.locator('#resN').innerText(),'2,810 kW of net load capacity on H321');
    assert.equal(await page.locator('#resS').innerText(),'ComEd publishes 2,810 kW of net load capacity and 0 kW of net generation capacity on H321. The battery is sized on the load side; ask ComEd what discharging to the grid there would take.');
    assert.match(viaDoor.drawer,/Queue refreshed 2026-11-24 Distance to the circuit 0 ft/,'the door\'s distance to the circuit, not ComEd\'s 150 ft buffer');
    assert.match(viaDoor.drawer,/Direct utility feed\. ComEd\u2019s own published figure for H321, resolved at this address\./);
    assert.match(viaDoor.drawer,/What ComEd publishes for the circuit at this point.*ComEd\u2019s own map prints the net generation and net load figures and colours the circuit by the smaller of the two; a battery here is sized on the net load figure\./);
    assert.doesNotMatch(viaDoor.drawer,/Every field ComEd returned/,'the lookup\'s own fields are not called ComEd\'s unmodified record');
    natCase=null; await page.locator('#dClose').click();
    /* NEW JERSEY (2027-01-01): the same card, from PSE&G's own map through the real door, with the lot off the platform's
       parcel door (the state's tax list) and a price that is never Illinois's */
    {
      const HC=require('../api/hosting-capacity')._helpers,LC=require('../api/_lib/listing-circuit'),at={lat:40.5104,lng:-74.3532};
      const answer=await HC.run({lat:at.lat,lng:at.lng,mode:'storage'},{now:Date.now,log(){},db(){return null;},fetchJson:async u=>/Electricity_Rates_H3_Res5/.test(u)
        ?{features:[{attributes:{NAME:'PUBLIC SERVICE ELEC & GAS CO',Utility_ID:'15477',TYPE:'INVESTOR OWNED',STATE:'NJ',HOLDING_CO:'PUBLIC SERVICE ENTERPRISE GROUP',Total_Customer_Count_2024:2300000,Shape__Area:6e9}}]}
        :/outFields=voltage%2Ccapacity_remaining/.test(u)?{features:[{attributes:{voltage:'13',capacity_remaining:600},geometry:{x:at.lng,y:at.lat}}]}
        :/TotalAvailabilitySymbol/.test(u)?{features:[{attributes:{VVT_VOLTAGE:'13',circuitavailability:0,stationavailability:0,TotalAvailabilitySymbol:0,PendingSolar:2734},geometry:{x:at.lng,y:at.lat}}]}:{features:[]}});
      const rd=LC.reading(answer,new Date().toISOString()),laid=LC.applyTo({id:'',lat:at.lat,lon:at.lng},rd);
      natCase={answer,reading:rd,stored:false,fields:{feederId:laid.feederId,sub:laid.sub,nameplate:laid.nameplate,queue:laid.queue,circuit:laid.circuit,utility:laid.utility,published:laid.published||null}};
      const parcelAsks=[];
      await page.route('**/api/parcel',async r=>{ parcelAsks.push(r.request().postDataJSON()); await r.fulfill({json:{ok:true,apn:'1205_1_1',owner:null,acres:9.81,zoning:null,county:'MIDDLESEX',source:'nj',address:'1 TEST AVE',town:'EDISON TWP',useClass:'4B',use:'Industrial',yearBuilt:1978,
        ownerNote:'New Jersey\u2019s public parcel layer withholds the owner\u2019s name.',ring:[[40.5100,-74.3538],[40.5100,-74.3526],[40.5109,-74.3526],[40.5109,-74.3538]]}}); });
      await page.evaluate(()=>{ window.__heldParcelAt=window.OmegaListings.parcelAt; window.OmegaListings.parcelAt=window.__realParcelAt; });
      await page.fill('#q','110 Jersey Test Ave, Edison, NJ 08837'); await page.locator('#qGo').click();
      await page.waitForFunction(()=>/PSE&G/.test((document.querySelector('#drawer')||{}).innerText||'')&&/1205_1_1/.test(document.querySelector('#drawer').innerText));
      const nj=(await page.locator('#drawer').innerText()).replace(/\s+/g,' ');
      assert.match(nj,/Edison, NJ 08837 · Middlesex parcel/,'the lot is the state layer\'s, its county said as a name');
      assert.match(nj,/600 kW of load capacity on the nearest service point/,'an unnamed point reads as one in a sentence');
      assert.match(nj,/Generation capacity · discharging 0 kW Load capacity · charging · sizes the battery 600 kW/); assert.match(nj,/PSE&G queue on this feeder 2,734 kW · generation, already out of the generation figure/);
      assert.match(nj,/Direct utility feed\. PSE&G’s own published figure/); assert.match(nj,/withholds the owner/,'who names the owner, where the state does not'); assert.match(nj,/1978/);
      assert.doesNotMatch(nj,/outside ComEd|ComEd|Illinois|on nearest service point|\bnet load\b/i,'nothing of Illinois on a New Jersey card');
      assert.match(nj,/Estimated Generation Capacity 0 Estimated Load Capacity 600 Estimated Hosting Capacity, both ways 0/,'its published record, in no word that is ComEd\'s own'); assert.match(nj,/names no circuit here: quote the address/);
      assert.deepEqual(parcelAsks[0],{lat:at.lat,lng:at.lng,near:true,publicOnly:true},'the lot is asked of the public layers only');
      /* WHAT NEW JERSEY PAYS A BATTERY (2027-01-01, the Garden State Energy Storage Program): two questions on the card decide it,
         the price is asked again on each answer, and the payment is counted only when it fits */
      njPrices=[];
      const pays=()=>page.locator('#statePays').innerText().then(t=>t.replace(/\s+/g,' ')), priced=n=>page.waitForFunction(k=>{const e=document.querySelector('#statePays .spHead');return !!e&&e.className.indexOf('sp-'+k)>=0;},n);
      assert.match(await pays(),/Price this site to see which of the state.s programmes would pay this battery/);
      const njCard='.card[data-id="site:40.51040,-74.35320"]';
      await page.locator(njCard+' [data-cost-id]').click();
      await priced('depends'); assert.match(await pays(),/Could pay this battery about \$[\d,]+ a year for 10 years, if it sits behind the meter of a customer under 500 kW of peak load\. Still needed: which side of the meter/);
      assert.equal(njPrices[0].site.state,'NJ'); assert.equal(njPrices[0].site.meter,''); assert.equal(njPrices[0].site.hostPeakKw,null);
      await page.selectOption('#spMeter','BTM'); await page.waitForFunction(()=>/Still needed: the host/.test((document.querySelector('#statePays')||{}).innerText||''));
      await page.fill('#spPeak','320'); await page.locator('#spPeak').press('Tab'); await priced('eligible');
      assert.match(await pays(),/This battery fits Block 1: about \$[\d,]+ a year for 10 years\. Enrollment is not open yet\. That counts 320 of its 600 kW/); assert.match(await pays(),/Not law/); assert.match(await pays(),/Awarded out/);
      const last=njPrices[njPrices.length-1]; assert.equal(last.site.meter,'BTM'); assert.equal(last.site.hostPeakKw,320); assert.equal(last.site.utility,'PSE&G');
      const njP=(await page.locator('#drawer').innerText()).replace(/\s+/g,' ');
      assert.match(njP,/Garden State storage payment \(Block 1\)/,'the value stack counts it'); assert.match(njP,/cannot also be paid by PJM/); assert.doesNotMatch(njP,/Illinois|ComEd/);
      assert.match((await page.locator(njCard).innerText()).replace(/\s+/g,' '),/New Jersey pays \$[\d,.kK]+\/yr for 10 years, counted below; not open yet/);
      assert.equal(await page.locator('#spPeak').inputValue(),'320'); assert.equal(await page.locator('#spMeter').inputValue(),'BTM');
      assert.equal(await page.evaluate(()=>{const b=document.getElementById('dBody');return b.scrollWidth<=b.clientWidth+1;}),true,'the section does not push the card sideways');
      if(process.env.SITEFINDER_SHOTS){ await page.evaluate(()=>document.getElementById('statePays').scrollIntoView({block:'start'})); await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'nj-state-pays.png')}); }
      const njFeas=feasAsks.length, [njStudy]=await Promise.all([page.context().waitForEvent('page'),page.locator(njCard+' [data-feas-id]').click()]);
      await njStudy.locator('.dec').waitFor({timeout:15000});
      assert.equal(feasAsks[njFeas].card.meter,'BTM'); assert.equal(feasAsks[njFeas].card.hostPeakKw,320);
      const njs=(await njStudy.locator('body').innerText()).replace(/\s+/g,' '); assert.match(njs,/New Jersey storage incentives/i); assert.match(njs,/Assembly bill A1072/); assert.match(njs,/Garden State C-PACE/);
      assert.equal(await njStudy.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
      if(process.env.SITEFINDER_SHOTS){ await njStudy.setViewportSize({width:1320,height:800}); await njStudy.locator('h2:has-text("New Jersey storage incentives")').scrollIntoViewIfNeeded(); await njStudy.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'nj-study.png')}); }
      await njStudy.close(); feasAsks.length=njFeas; njPrices=null;
      await page.evaluate(()=>{ window.OmegaListings.parcelAt=window.__heldParcelAt; });
      natCase=null; await page.locator('#dClose').click();
    }
    /* Inside the box the page reads ComEd itself, through the same-origin proxy: its own reader, on the same record
       (ComEd's December 2026 names, with the old names the proxy hands back beside them). */
    comedCase=[H321]; const probesBefore=comedAsks.length, doorBefore=utilityAsks.length;
    await page.evaluate(()=>{ window.OmegaComEdLayers.probePoint=window.__realProbePoint; });
    await page.fill('#q','100 Feeder Rd, Rockford, IL 61101'); await page.locator('#qGo').click();
    const rockford='.card[data-id="site:42.27110,-89.09400"]';
    await page.locator(rockford).waitFor();
    await page.waitForFunction(()=>/H321/.test((document.querySelector('#dPill')||{}).innerText||''));
    const direct=await sideCase(rockford,'ComEd read by the page itself');
    if(process.env.SITEFINDER_SHOTS) await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'comed-direct-h321.png')});
    assert.ok(comedAsks.slice(probesBefore).some(u=>/^\/comed-proxy\/75\/query\?/.test(u)&&/returnGeometry=true/.test(u)&&/geometryType=esriGeometryEnvelope/.test(u)),'the page asked ComEd\'s address-resolved layer for the point');
    assert.equal(utilityAsks.length,doorBefore,'and the utility lookup was not asked: ComEd\'s own map answered');
    assert.match(direct.drawer,/Queue refreshed 11\/24\/2026 Buffer distance 150 ft/,'ComEd\'s own queue report date (Queue_RD) and its buffer');
    assert.match(direct.drawer,/Every field ComEd returned for the circuit covering this point, unmodified and in ComEd\u2019s own wording\. Its map prints the net generation and net load figures and colours the circuit by the smaller of the two; a battery here is sized on the net load figure\./);
    /* ComEd's record block: its popup's order, and one line where the proxy hands a renamed field back under both names */
    assert.match(direct.rec,/^published record Feeder H321 Feeder Alias F3863 Estimated Net Generation Capacity 0 Estimated Net Load Capacity 2810 Estimated Hosting Capacity, both ways \(map colour\) 0 Feeder DER in Queue 34\.18 Battery Profile exists\? No Substation TSS132 Substation Alias S0662 Queue Report Refresh Date 11\/24\/2026 Buffer distance 150 /i);
    /* through the door the record carries ComEd's second names too (2026-12-29): Feeder Alias, Substation beside its alias, Battery Profile */
    assert.match(viaDoor.rec,/^published record Feeder H321 Feeder Alias F3863 Estimated Net Generation Capacity 0 Estimated Net Load Capacity 2810 Estimated Hosting Capacity, both ways \(map colour\) 0 Feeder DER in Queue 34 Battery Profile exists\? No Substation TSS132 Substation Alias S0662 Distance to the circuit \(ft\) 0 /i);
    assert.deepEqual(await page.locator('#dPill .tagChip').allInnerTexts(),['ComEd','PJM']);
    comedCase=null; await page.evaluate(()=>{ window.OmegaComEdLayers.probePoint=(lat,lon,cb)=>cb(null,{rows:[],errors:[],tried:[]}); });
    await page.locator('#dClose').click();
    /* LISTINGS ARE SIZED THE SAME WAY, whoever sized them. One the server's pass sized on the load side (ladder 4:
       its figure, its word, ComEd's sides beside it). One it has not read again yet, carrying ComEd's sides under
       the 0 kW it was given, on a circuit THIS BROWSER kept at 0 kW from before the rule: sized again from its own
       record, and the kept figure replaced, with no re-read. One with generation capacity and no load capacity: a
       battery has nothing to charge from, said as that. Each is a row as catalogRow() hands it to the list, in the
       view the map is on (the list shows what is in view). */
    await page.evaluate(()=>{
      const T=window.__siteTest, base={city:'Rockford',state:'IL',zip:'61101',type:'Industrial',sqft:40000,lotAcres:3,annualKwh:null,owner:{name:''},photos:[],src:'crexi-import',
        listed:{forSale:true,url:'https://www.crexi.com/properties/939/test',askPrice:500000},geocode:{status:'matched',precision:'parcel',source:'Test County parcel record'},addressResolved:true};
      window.OmegaLedger.setFeeder('K555',{nameplate:0,queue:12,sub:'S5'});
      T.ST.current=null;
      T.ingest([
        Object.assign({},base,{id:'crexi:939',addr:'939 Sized By The Server Rd',lat:42.2713,lon:-89.0943,feederId:'J321',sub:'S0662',nameplate:2810,queue:0,
          comed:{FEEDER:'J321',SS_N:'S0662',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18},circuit:{attempted:true,status:'attributed',ladder:4,layer:75,addressResolved:true,sized:'load'}}),
        Object.assign({},base,{id:'crexi:941',addr:'941 Not Read Again Yet Rd',lat:42.2716,lon:-89.0947,feederId:'K555',sub:'S5',nameplate:0,queue:12,
          comed:{FEEDER:'K555',SS_N:'S5',PV_HC_kW:0,EV_HC_kW:1900,BESS_HC:0,Feeder_Q:12},circuit:{attempted:true,status:'attributed',ladder:3,layer:75,addressResolved:true}}),
        Object.assign({},base,{id:'crexi:940',addr:'940 Nothing To Charge From Rd',lat:42.2708,lon:-89.0936,feederId:'W777',sub:'S7',nameplate:0,queue:0,
          comed:{FEEDER:'W777',SS_N:'S7',PV_HC_kW:232.2,EV_HC_kW:0,BESS_HC:232.2,Feeder_Q:0},circuit:{attempted:true,status:'attributed',ladder:4,layer:75,addressResolved:true,sized:'load'}})]);
      T.render();
    });
    const pillOf=id=>page.locator('.card[data-id="'+id+'"] .siteHead .kwPill');
    await page.locator('.card[data-id="crexi:939"]').waitFor();
    assert.equal((await pillOf('crexi:939').innerText()).trim(),'2,810 kW free','a listing the server sized on the load side');
    assert.equal((await page.locator('.card[data-id="crexi:939"] .kwsub.gz').innerText()).trim(),'Net generation capacity 0 kW \u00b7 34 kW in queue');
    assert.match((await page.locator('.card[data-id="crexi:939"]').innerText()).replace(/\s+/g,' '),/2,810 kW load side 2,810 kW free/);
    assert.equal((await pillOf('crexi:941').innerText()).trim(),'1,900 kW free','a listing not read again yet is sized from the sides it carries, over the 0 kW this browser had kept');
    assert.deepEqual(await page.evaluate(()=>{const r=window.__siteTest.ST.byId['crexi:941'],f=window.OmegaLedger.getFeeder('K555');return [r.nameplate,r.queue,r.sized,r.circ.sellable,r.circ.basis,f.nameplate,f.queue,f.basis];}),[1900,0,'load',1900,'load',1900,0,'load']);
    assert.equal((await page.locator('.card[data-id="crexi:941"] .kwsub.gz').innerText()).trim(),'Net generation capacity 0 kW \u00b7 12 kW in queue');
    assert.equal((await pillOf('crexi:940').innerText()).trim(),'No load \u00b7 232 kW generation','no load capacity: said as that, with what generation still has');
    assert.match(await pillOf('crexi:940').getAttribute('class'),/\bpartial\b/); assert.equal(await page.locator('.card[data-id="crexi:940"] .kwsub.gz').count(),0);
    const card940=(await page.locator('.card[data-id="crexi:940"]').innerText()).replace(/\s+/g,' ');
    assert.match(card940,/No load capacity 940 Nothing To Charge From Rd/);
    /* NEVER A NO-GO FROM HOSTING CAPACITY ALONE (2026-12-29): it read "Not for a battery \u2014 no load capacity on W777, so it
       cannot charge". Under review, with ComEd's own map to check it on, and nothing that rules the site out. */
    assert.match(card940,/Under review \u2014 ComEd publishes 0 kW of net load capacity on W777/);
    /* the task's third case on the card: nothing on the load side needs ComEd's pre-application report and manual verification */
    assert.match(card940,/Storage verdict: Needs ComEd pre-application and manual verification ComEd publishes 0 kW of net load capacity on W777 and 232 kW of net generation capacity\./);
    assert.equal(await page.locator('.card[data-id="crexi:940"] .dcnFit').getAttribute('data-fit'),'verify'); assert.match(await page.locator('.card[data-id="crexi:940"] .dcnFit').getAttribute('class'),/\bdcnFit-amber\b/); assert.doesNotMatch(card940,/Not for a battery|Not this one|circuit is full|Nothing to do here/);
    assert.match(card940,/Next: Check W777 on ComEd\u2019s own map, then ask ComEd what charging there would take before ruling a battery out\. Its 232 kW of net generation capacity still fits solar\./);
    assert.equal((await page.locator('.card[data-id="crexi:940"] .dcnVerify a.vfMap').innerText()).trim(),'Verify on ComEd map');
    assert.equal(await page.locator('.card[data-id="crexi:940"] .dcn.dcn-maybe').count(),1,'amber'); assert.equal(await page.locator('.card[data-id="crexi:940"] .dcn.dcn-no').count(),0,'never the red verdict on a published figure');
    assert.match(card940,/Net load capacity 0 kW \u00b7 net generation capacity 232 kW/); assert.match(card940,/0 kW load side 0 kW free \u00b7 232 kW generation side/);
    const pin940=page.locator('.mkb[title*="no load capacity on W777 \u00b7 232 kW of net generation capacity"]');
    assert.equal((await pin940.innerText()).trim(),'Gen 232 kW'); assert.match(await pin940.getAttribute('class'),/\bsided\b/);
    assert.equal((await page.locator('.mkb[title*="2,810 kW of net load capacity on J321 \u00b7 no net generation capacity"]').innerText()).trim(),'2,810 kW');
    assert.equal((await page.locator('.mkb[title*="1,900 kW of net load capacity on K555 \u00b7 no net generation capacity"]').innerText()).trim(),'1,900 kW');
    if(process.env.SITEFINDER_SHOTS) await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'comed-listings-load-side.png')});
    /* 480-484 W 16TH ST, CHICAGO HEIGHTS: THE REGRESSION FIXTURE (2026-12-29, Tommy, with ComEd's map beside the card:
       "we need to make sure the details of net load capacity is correct and we show the subtation and the feeder etc
       we are not giving accurate deatils and this is a huge issue", and of the card: "we need to make sure we are
       putting in the score card the right data to select if we can put a battery on that site and what size").
       ComEd publishes for F575, read live that day: Feeder Alias F3563, Estimated Net Generation Capacity 0 kW,
       Estimated Net Load Capacity 790 kW, Feeder DER in Queue 0 kW, Battery Profile exists? Yes, Substation TDC457,
       Substation Alias S0589. The card read "No capacity", 0 kW, energy score 3, no battery, "Not this one \u2014 no
       capacity left on this circuit", "Nothing to do here \u2014 the circuit is full", "F575 \u00b7 S0589" and
       "Substation S0589" (the alias, called the substation). ComEd's map shows two circuits at that point; the second
       here is F573 of the same substation as ComEd publishes it (which one it is at the real address was not read). */
    const F575={FDR:'F575',FDR_N:'F3563',FDR_Q:0,SS:'TDC457',FDR_BP:'Yes',PV_HC_kW:0,EV_HC_kW:790,BESS_HC:0,SS_N:'S0589',Queue_RD:'11/24/2026',BUFF_DIST:150,ORIG_FID:2167};
    const F573={FDR:'F573',FDR_N:'F3561',FDR_Q:11610.16,SS:'TDC457',FDR_BP:'Yes',PV_HC_kW:0,EV_HC_kW:610,BESS_HC:0,SS_N:'S0589',Queue_RD:'11/24/2026',BUFF_DIST:150,ORIG_FID:2165};
    comedCase=[F573,F575]; realScore=true;
    await page.evaluate(()=>{ window.OmegaComEdLayers.probePoint=window.__realProbePoint; });
    await page.fill('#q','484 W 16th St, Chicago Heights, IL 60411'); await page.locator('#qGo').click();
    const heightsId='site:41.50240,-87.64700', heights='.card[data-id="'+heightsId+'"]';
    await page.locator(heights).waitFor();
    await page.waitForFunction(()=>/F575/.test((document.querySelector('#dPill')||{}).innerText||''));
    await page.waitForFunction(id=>{const r=window.__siteTest.ST.byId[id];return !!(r&&r.score!=null&&r.sz&&r.sz.kw!=null);},heightsId);
    {
      const pill=page.locator('#dPill .kwPill'),card=(await page.locator(heights).innerText()).replace(/\s+/g,' '),drawer=(await page.locator('#drawer').innerText()).replace(/\s+/g,' ');
      if(process.env.SITEFINDER_PRINT){ console.log('F575 CARD  :',card); console.log('F575 DRAWER:',drawer); }
      /* the figure: ComEd's Estimated Net Load Capacity, never the both-ways 0 */
      assert.equal(await pill.innerText(),'790 kW of net load capacity on F575');
      assert.match(await pill.getAttribute('class'),/\bopen\b/,'green: a site to work'); assert.doesNotMatch(await pill.getAttribute('class'),/\bblocked\b/);
      assert.match(card,/790 kW free/); assert.match(card,/Battery 790 kW/,'a battery is sized, on the net load capacity');
      /* THE SCORE CARD: what the scoring service was sent for this site's circuit, and what the server's own engine made of it */
      const asked=scoreAsks[heightsId]; assert.ok(asked&&asked.circuit,'the score was asked for this site with its circuit');
      assert.deepEqual([asked.circuit.known,asked.circuit.feederId,asked.circuit.nameplate,asked.circuit.queue,asked.circuit.sellable],[true,'F575',790,0,790],'the score card is fed ComEd\'s net load capacity (it was fed 0 kW)');
      const scored=await page.evaluate(id=>{const r=window.__siteTest.ST.byId[id];return {score:r.score,kw:r.sz.kw,kwh:r.sz.kwh,ceiling:r.sz.circuitCeiling,limited:r.sz.circuitLimited};},heightsId);
      assert.equal(scored.kw,790,'the battery the server sized'); assert.equal(scored.ceiling,790); assert.ok(scored.score>3,'the energy score is the server\'s on 790 kW, not the 3 of a dead circuit: '+scored.score);
      assert.match(card,new RegExp('Energy score '+scored.score+' ?/100 Battery 790 kW'));
      /* the verdict: a site to work, with the generation side as one open item; never a No-Go */
      assert.doesNotMatch(card+' '+drawer,/Not this one|Not for a battery|the circuit is full|No capacity|Nothing to do here|Circuit taken/i,'no No-Go from hosting capacity');
      assert.match(card,/Worth a look|Early days/,'the verdict is a site to work');
      const gz=page.locator(heights+' .kwsub.gz');
      assert.equal(await gz.count(),1); assert.match((await gz.innerText()).trim(),/^Net generation capacity 0 kW/,'the generation side, in amber, under the tiles');
      /* ... with ComEd's own map to verify the figure on */
      const vf=page.locator(heights+' .dcnVerify a.vfMap');
      assert.equal(await vf.count(),1); assert.equal((await vf.innerText()).trim(),'Verify on ComEd map');
      assert.equal(await vf.getAttribute('href'),'https://experience.arcgis.com/experience/00681790435241dea4bc44922e57151c'); assert.equal(await vf.getAttribute('target'),'_blank');
      /* THE STORAGE VERDICT, the task's second case (load above zero, generation zero): "Non-export / limited-export BTM
         BESS: up to load capacity; export needs a ComEd study", in amber, never a no-go */
      const fit=page.locator(heights+' .dcnFit');
      assert.equal(await fit.count(),1); assert.equal(await fit.getAttribute('data-fit'),'nonexport'); assert.match(await fit.getAttribute('class'),/\bdcnFit-amber\b/);
      assert.equal((await fit.innerText()).replace(/\s+/g,' ').trim(),'Storage verdict: Non-export or limited-export battery behind the meter: up to 790 kW 790 kW of net load capacity and 0 kW of net generation capacity on F575. Export needs a ComEd study.');
      assert.equal(await fit.evaluate(e=>getComputedStyle(e).color),'rgb(111, 74, 5)','amber ink'); assert.notEqual(await fit.evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
      /* FEEDER AND SUBSTATION AS COMED'S MAP NAMES THEM: the substation TDC457 with its alias S0589 beside it, the feeder with its alias */
      assert.match(card,/F575 \u00b7 TDC457 \u00b7 score/,'the card\'s line names the substation ComEd names (it read "F575 \u00b7 S0589")');
      assert.match(drawer,/Circuit F575 \u00b7 TDC457 /i,'the drawer\'s heading (drawn in capitals)');
      assert.match(drawer,/Utility ComEd Circuit F575 \u00b7 alias F3563 Substation TDC457 \u00b7 alias S0589 Battery profile exists\? Yes Net generation capacity \u00b7 discharging 0 kW Net load capacity \u00b7 charging \u00b7 sizes the battery 790 kW Both ways \u00b7 the smaller of the two 0 kW/,'the report card: feeder, alias, substation, alias, battery profile, and ComEd\'s figures');
      assert.doesNotMatch(card+' '+drawer,/Substation S0589|F575 \u00b7 S0589/,'the alias is never called the substation');
      const rec=drawer.slice(drawer.search(/published record/i));
      assert.match(rec,/^published record Feeder F575 Feeder Alias F3563 Estimated Net Generation Capacity 0 Estimated Net Load Capacity 790 Estimated Hosting Capacity, both ways \(map colour\) 0 Feeder DER in Queue 0 Battery Profile exists\? Yes Substation TDC457 Substation Alias S0589 Queue Report Refresh Date 11\/24\/2026 Buffer distance 150 /i,'ComEd\'s record in its popup\'s own words and order');
      assert.doesNotMatch(rec.slice(0,400),/ORIG_FID|Estimated Net Load Capacity 0\b/,'no internal join id, and the both-ways 0 is never headed Net Load Capacity');
      /* both circuits ComEd draws over the point, each with its substation; the headline is the one with the most net load capacity */
      assert.match(drawer,/2 circuits cover this point; this is the one with the most headroom\. The other, as ComEd publishes it: F573 \u00b7 alias F3561 \u00b7 TDC457 Net load 610 kW \u00b7 net generation 0 kW \u00b7 11,610 kW in queue/,'the other circuit ComEd draws over the point is named, with its figures (the card said only "2 circuits")');
      /* the pin: the battery's figure, not struck out */
      const pin=page.locator('.mkb[title*="790 kW of net load capacity on F575"]');
      assert.equal(await pin.count(),1); assert.equal((await pin.innerText()).trim(),'790 kW'); assert.doesNotMatch(await pin.getAttribute('class'),/\bblocked\b|\bsided\b/);
      if(process.env.SITEFINDER_SHOTS){ await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'chicago-heights-f575.png')});
        await page.evaluate(()=>{ const e=[].slice.call(document.querySelectorAll('#drawer .lab')).find(x=>/Net load capacity/.test(x.textContent)); if(e) e.scrollIntoView({block:'center'}); });
        await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'chicago-heights-f575-report.png')});
        await page.evaluate(()=>{ const e=[].slice.call(document.querySelectorAll('#drawer h4')).find(x=>/published record/i.test(x.textContent)); if(e) e.scrollIntoView({block:'start'}); });
        await page.screenshot({path:path.join(process.env.SITEFINDER_SHOTS,'chicago-heights-f575-record.png')}); }
    }
    realScore=false;
    comedCase=null; await page.evaluate(()=>{ window.OmegaComEdLayers.probePoint=(lat,lon,cb)=>cb(null,{rows:[],errors:[],tried:[]}); });
    await page.locator('#dClose').click();
    /* ── THE BATTERY'S OWN STUDY, THE THREE GATES, AND THE APPROVED SITE ON THE BOARD ─────────────────────────────────
       A second page, signed in to a workspace whose starred sites are shared (the Firebase double), so a starred site
       is a record the tracker's door can find. The study is the real judge on the stand-in battery site; the door is
       the real one; Monday is the stand-in board. SITEFINDER_SHOTS keeps a picture of each step. */
    {
      const shots=process.env.SITEFINDER_SHOTS, shot=async(pg,name,o)=>{ if(shots) await pg.screenshot(Object.assign({path:path.join(shots,name+'.png')},o||{})); };
      const page2=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',deviceScaleFactor:shots?2:1});
      const errors2=[],dialogs2=[];
      page2.on('pageerror',e=>{errors2.push(e.message);console.error('Browser error (battery flow):',e.stack||e.message);});
      page2.on('dialog',d=>{dialogs2.push(d.message());d.dismiss().catch(()=>{});});
      page2.context().on('page',pg=>{pg.on('dialog',d=>{dialogs2.push(d.message());d.dismiss().catch(()=>{});});pg.on('pageerror',e=>{errors2.push('study window: '+e.message);});});
      await page2.addInitScript({content:FBD.source()});
      await page2.addInitScript(()=>{ window.FirebaseDouble.install(window,{user:{uid:'u1',email:'olive@example.com',displayName:'Olive Owner'},docs:{},latency:2});
        window.__firebaseDouble.db.app={name:'[DEFAULT]',options:{projectId:'demo-sitefinder'}}; localStorage.setItem('cs.repName','Olive Owner'); });
      await page2.route('**/*',serve);
      await page2.route(/\/(portfolio|grid-atlas)\.html(\?.*)?$/,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>framed tool</title>'}));
      TRK.page=page2; TRK.db=new FSD.DB(); TRK.mon=MD.Monday(); TRK.calls.length=0;
      /* a board that lacks two of the pipeline's columns and one of its groups: Set up the board adds them */
      MD.templateBoard(TRK.mon,{omit:['PJM zone','G1: Fire truck access']});
      const board=TRK.mon.boards[MD.BOARD_ID], lostGroup=board.groups.pop(), allColumns=board.columns.length+2;
      TRK.db.seed('omega_orgs/example.com',{status:'active',domains:['sitefinder.test']});
      await page2.goto('http://sitefinder.test/clearsky-sitefinder.html?org=example.com',{waitUntil:'domcontentloaded'});
      await page2.waitForFunction(()=>window.__siteTest);
      await page2.evaluate(rows=>new Promise(done=>{
        window.OmegaListings.parcelAt=(lat,lon,cb)=>cb(null,null);
        window.OmegaComEdLayers.probePoint=(lat,lon,cb)=>cb(null,{rows:[],serviceFailed:true});
        window.OmegaSiteSaves.init('example.com',window.firebase.auth().currentUser,function(){done();},window.firebase.firestore());
        window.OmegaSiteSaves.onChange(window.__siteTest.syncSavedView);
        /* the list shows what is in the map's view: look at the stand-in site's town */
        document.getElementById('fFollow').checked=false; window.__siteTest.map.setView([41.9,-88.4],14,{animate:false});
        window.__siteTest.ingest(rows); window.__siteTest.render();
      }),standins);
      assert.equal(await page2.evaluate(()=>window.OmegaSiteSaves.state().mode),'shared','the starred sites are the workspace\'s shared records');
      await page2.waitForFunction(()=>window.__siteTest.ST.rows.every(r=>r.scoreState==='ready'));
      /* 1. find a site, 2. see what its circuit has */
      await page2.locator('[data-view="split"]').click();
      const card=page2.locator('.card[data-id="standin-a"]'); await card.waitFor();
      await shot(page2,'bess-01-find-a-site');
      await card.click(); await page2.locator('#drawer.open').waitFor(); await page2.locator('#siteCircuit').scrollIntoViewIfNeeded();
      await shot(page2,'bess-02-capacity');
      await page2.locator('#dClose').click();
      await page2.locator('[data-view="list"]').click(); await card.waitFor();
      /* the List view hides the map: a later redraw still shows what was in view (it once emptied the list) */
      await page2.waitForFunction(()=>window.__siteTest.map.getSize().x===0); await page2.evaluate(()=>window.__siteTest.render());
      assert.equal(await page2.locator('#cards .card').count(),3,'a redraw in the List view keeps the sites that were in view');
      /* 3. the battery's own study: the three gates */
      const bbtn=card.locator('[data-feasb-id]'); assert.match(await bbtn.innerText(),/Battery Feasibility 0 \(the three gates\)/);
      assert.equal(await card.locator('[data-mon-send]').count(),0);
      await shot(page2,'bess-03-run-the-study');
      const asked=feasAsks.length;
      const [study]=await Promise.all([page2.context().waitForEvent('page'),bbtn.click()]);
      await study.locator('.dc').first().waitFor({timeout:15000});
      const bt=await study.locator('body').innerText();
      assert.equal(feasAsks.length,asked+1); assert.equal(feasAsks[asked].scope,'bess','the battery\'s own study is asked for by its scope'); assert.equal(feasAsks[asked].level,0);
      assert.match(bt,/Battery Feasibility 0 study/i); assert.match(bt,/Battery storage site qualification/i); assert.match(bt,/Prepared for/i);
      assert.equal(await study.locator('.dc').count(),1,'one verdict: the battery\'s'); assert.match(await study.locator('.dc .v').innerText(),/^Conditional Go$/);
      assert.equal(await study.locator('table.gk').count(),3,'Gate 1, Gate 2 and the Final Gate');
      assert.equal(await study.locator('table.gk').nth(0).locator('tr').count(),16,'Gate 1 has its fifteen checks');
      assert.equal(await study.locator('table.gk').nth(1).locator('tr').count(),3,'Gate 2 has its two'); assert.equal(await study.locator('table.gk').nth(2).locator('tr').count(),6,'the Final Gate has its five');
      { const pn=await study.locator('.sl .ftr span:last-child').evaluateAll(a=>a.map(x=>Number((x.textContent.match(/(\d+)\s*$/)||[])[1]))); assert.deepEqual(pn,pn.map((x,i)=>i+1),'the pages are numbered in the order they print'); }
      for(const h of ['Site Qualification: Conditional Go','Gate 1: Lead & Site Qualification','Gate 2: Analyst Site Design & ZPD Review','Final Gate: Post-Lease Diligence & Utility Application',
        'Data Gaps: What a Person Still Produces','The Rules the Gates Are Read Against','Next steps','On the board','Feasibility Disclaimer']) assert.ok(bt.toLowerCase().includes(h.toLowerCase()),'the battery study has '+h);
      for(const k of ['Utility capacity maps check','Space: a battery within the setbacks','Proximity to a fire hydrant','Fire truck access','Zoning requirements','Confirm property ownership','Geotechnical study available','Negotiate rent and site host terms','Nearmap site review','Pro forma','Apply to the utility and pay the first fee']) assert.ok(bt.includes(k),'the gates name '+k);
      assert.doesNotMatch(bt,/Compute basis of design/); assert.doesNotMatch(bt,/Battery and compute together/i,'the battery\'s own study judges the battery alone');
      assert.ok((await study.locator('table.gk .pill').allInnerTexts()).every(t=>/^(Pass|Conditional|Fail|Evidence needed|Not read)$/i.test(t.trim())),'every check wears one of the five words');
      assert.equal(await study.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'the battery study does not scroll sideways');
      assert.match(await study.locator('#sfSend').innerText(),/^Approve and send to Monday$/); assert.equal(await study.locator('#sfSend').isDisabled(),false);
      await card.locator('[data-mon-send]').waitFor(); assert.match(await card.locator('[data-mon-send]').innerText(),/^Approve and send to Monday$/);
      /* each gate is a page of its own, under its own title */
      const slideOf=t=>study.locator('.sl',{has:study.locator('h2',{hasText:t})});
      for(const t of ['Site Qualification: Conditional Go','Gate 1: Lead & Site Qualification','Gate 2: Analyst Site Design & ZPD Review','Final Gate: Post-Lease Diligence & Utility Application','Appendix: The Rules the Gates Are Read Against']) assert.equal(await slideOf(t).count(),1,'one page titled '+t);
      assert.equal(await slideOf('Gate 1: Lead & Site Qualification').locator('table.gk thead th').count(),5,'a gate\'s table carries its header as a header, so a printed second page repeats it');
      /* OpenStreetMap's credit rides with its facts: under the gate that prints them and with the study's other notices,
         the address written out for the printed page and a link on screen (api/_lib/osm.js is the one record) */
      const cred=await slideOf('Gate 1: Lead & Site Qualification').locator('p.cred').innerText();
      assert.match(cred,/map data © OpenStreetMap contributors, available under the Open Database License: https:\/\/www\.openstreetmap\.org\/copyright\./,'Gate 1 credits the map its hydrant, road and corridor readings came from');
      assert.equal(await slideOf('Gate 1: Lead & Site Qualification').locator('p.cred a').getAttribute('href'),'https://www.openstreetmap.org/copyright');
      assert.match(await slideOf('Feasibility Disclaimer').locator('p.cred').innerText(),/^Data credits\. .*OpenStreetMap contributors.*openstreetmap\.org\/copyright\. OpenStreetMap is mapped by volunteers/,'and the closing page carries it with the caveat');
      assert.ok(await slideOf('Executive Summary').evaluate(el=>el.getBoundingClientRect().height<=721*(parseFloat(getComputedStyle(document.querySelector('.deck')).zoom)||1)),'the executive summary stays one page');
      if(shots){ await study.setViewportSize({width:1320,height:800}); await study.evaluate(()=>window.scrollTo(0,0)); await shot(study,'bess-04-study-window');
        await study.evaluate(()=>{document.querySelector('.bar').style.display='none';});
        await slideOf('Site Qualification: Conditional Go').screenshot({path:path.join(shots,'bess-04-verdict.png')});
        await slideOf('Gate 1: Lead & Site Qualification').screenshot({path:path.join(shots,'bess-05-gate-1.png')});
        await slideOf('Gate 2: Analyst Site Design & ZPD Review').screenshot({path:path.join(shots,'bess-06-gate-2.png')});
        await slideOf('Final Gate: Post-Lease Diligence & Utility Application').screenshot({path:path.join(shots,'bess-06-final-gate.png')});
        await study.pdf({path:path.join(shots,'bess-study.pdf'),width:'13.333in',height:'7.5in',printBackground:true}).catch(()=>{});
        await study.evaluate(()=>{document.querySelector('.bar').style.display='';window.scrollTo(0,0);}); }
      /* the study's row for the board, as a sheet */
      const [csvDl]=await Promise.all([study.waitForEvent('download',{timeout:15000}),study.locator('#sfCsv').click()]);
      assert.match(csvDl.suggestedFilename(),/^1 Sample Way, Elburn - board row\.csv$/);
      const csv=fs.readFileSync(await csvDl.path(),'utf8').replace(/^\ufeff/,'');
      assert.match(csv,/^Group,/); assert.match(csv,/Gate 1: Lead & Site Qualification|Gate 1/); assert.match(csv,/1 Sample Way, Elburn/); assert.match(csv,/Conditional Go/);
      /* 4. approve: no board is connected yet, and this person may connect one */
      await study.locator('#sfSend').click(); await study.locator('#trkBoard').waitFor();
      assert.match(await study.locator('#trkTitle').innerText(),/Connect a Monday board/);
      await study.locator('#trkFoot .p').click(); assert.match(await study.locator('#trkMsg').innerText(),/board.s address or its number/);
      await study.fill('#trkBoard','https://acme.monday.com/boards/'+MD.BOARD_ID);
      assert.equal(await study.locator('#trkMsg').count(),0,'a refusal goes once the field it was about is typed in again');
      await study.fill('#trkToken',MD.TOKEN);
      await shot(study,'bess-07-connect');
      await study.locator('#trkFoot .p').click(); await study.locator('.trk .m.warn').waitFor({timeout:15000});
      assert.match(await study.locator('.trk .m.warn').innerText(),/lacks 1 group and 2 columns/);
      assert.match((await study.locator('#trkBody').innerText()).replace(/\s+/g,' '),/Board Site Pipeline Account acme Connected/);
      assert.ok(!(await study.content()).includes(MD.TOKEN),'the token is not on the page once it is sent');
      assert.ok(!JSON.stringify(TRK.db.data.get('sites/example.com__standin-a')||{}).includes(MD.TOKEN));
      await study.locator('#trkFoot button',{hasText:'Set up the board'}).click();
      await study.locator('.trk .m.ok',{hasText:'every group and column'}).first().waitFor({timeout:30000});
      assert.equal(board.columns.length,allColumns,'the two missing columns are added'); assert.ok(board.groups.some(g=>g.title===lostGroup.title),'and the missing group');
      await shot(study,'bess-08-board-ready');
      await study.locator('#trkFoot button',{hasText:'Continue'}).click(); await study.locator('#trkGo').waitFor({timeout:15000});
      const pv=await study.locator('#trkBody').innerText();
      assert.equal(await study.locator('#trkName').inputValue(),'1 Sample Way, Elburn'); assert.match(pv,/not starred yet\. Approving stars it/); assert.match(pv,/Writes \d+ columns/); assert.match(pv,/Conditional Go/i);
      assert.match(pv,/Gate 1/); assert.doesNotMatch(pv,/Not on the board, left out/);
      assert.equal(TRK.mon.live(MD.BOARD_ID).length,0,'looking writes nothing'); assert.equal(await page2.evaluate(()=>!!window.OmegaSiteSaves.get('standin-a')),false,'and does not star the site');
      await shot(study,'bess-09-approve');
      await study.locator('#trkGo').click(); await study.locator('#trkTitle',{hasText:'Sent to Monday'}).waitFor({timeout:20000});
      const items=TRK.mon.live(MD.BOARD_ID); assert.equal(items.length,1,'one item for the site'); const it=items[0];
      assert.equal(it.name,'1 Sample Way, Elburn'); assert.equal(it.group,'g_g1','in the Gate 1 group');
      assert.deepEqual(TRK.mon.cell(it,'Go/No-Go status'),{label:'Conditional Go'}); assert.equal(TRK.mon.cell(it,'City'),'Elburn'); assert.equal(TRK.mon.updates.length,1,'the reading is on the item\'s thread');
      assert.match(TRK.mon.updates[0].body,/Map data © OpenStreetMap contributors, available under the Open Database License: https:\/\/www\.openstreetmap\.org\/copyright<\/p>$/,'and the thread carries the map\'s credit, in the door\'s own words');
      assert.match(TRK.mon.cell(it,'Site Folder / ClearSky Link').url,/^https:\/\/sitefinder\.test\/clearsky-sitefinder\.html#crm=standin-a$/,'the item links back to the site here');
      assert.match(await study.locator('#trkFoot a.p').getAttribute('href'),new RegExp('^https://acme\\.monday\\.com/boards/'+MD.BOARD_ID+'/pulses/'+it.id+'$'));
      assert.match(await study.locator('#sfSend').innerText(),/^Send the latest study to Monday$/);
      await shot(study,'bess-10-sent');
      const kept=await page2.evaluate(()=>window.OmegaSiteSaves.get('standin-a'));
      assert.ok(kept&&kept.starred,'approving starred the site'); assert.deepEqual(TRK.creates,['example.com__standin-a'],'the star is one new record, made once'); assert.equal(kept.tracker.itemId,it.id); assert.equal(kept.tracker.status,'Conditional Go');
      await study.locator('#trkX').click(); assert.equal(await study.locator('.trkBg').count(),0);
      /* 5. tracked: the chip on the starred card, the panel, the log */
      await page2.bringToFront(); await page2.locator('[data-view="saved"]').click();
      const chip=page2.locator('.card[data-id="standin-a"] .monChip'); await chip.waitFor();
      assert.match((await chip.innerText()).replace(/\s+/g,' '),/On Monday: Conditional Go ?Open/); assert.match(await chip.locator('a').getAttribute('href'),/^https:\/\/acme\.monday\.com\/boards\//);
      await shot(page2,'bess-11-tracked');
      await page2.locator('#pipeBar [data-pipe-view="table"]').click(); await page2.locator('.pvTable tbody tr').first().waitFor();
      assert.equal(await page2.locator('.pvTable thead th').count(),12+13+1,'the sheet gains the board\'s column once a site is on a board');
      assert.match(await page2.locator('.pvTable tbody tr[data-open-id="standin-a"]').innerText(),/Conditional Go/,'the sheet has the board\'s status');
      assert.match(await page2.locator('.pvTable tbody tr[data-open-id="standin-a"] a[target="_blank"]').getAttribute('href'),/^https:\/\/acme\.monday\.com\/boards\//);
      await page2.locator('#pipeBar [data-pipe-view="cards"]').click();
      await page2.locator('.card[data-id="standin-a"]').click(); await page2.locator('#sitePipeline .monBox').waitFor();
      const box=(await page2.locator('#sitePipeline .monBox').innerText()).replace(/\s+/g,' ');
      assert.match(box,/Battery Feasibility 0: Conditional Go/); assert.match(box,/On the board Site Pipeline as 1 Sample Way, Elburn, status Conditional Go/); assert.match(box,/Send the latest study to Monday/);
      assert.match((await page2.locator('#sitePipeline').innerText()).replace(/\s+/g,' '),/Approved and sent to Monday: "1 Sample Way, Elburn"/,'the site\'s log says who sent it');
      /* The panel is drawn three times in the first 60 ms after a starred card opens (the card, then the saved site's
         snapshot, then its score landing: measured, and the same on main), so a box found by the test can be replaced
         before it is scrolled. The scroll is done inside the page, where nothing can redraw between the two. */
      await page2.waitForFunction(id=>{const r=window.__siteTest.ST.byId[id];return !!(r&&r.scoreState==='ready'&&document.querySelector('#sitePipeline .monBox'));},'standin-a');
      await page2.evaluate(()=>{ const e=document.querySelector('#sitePipeline .monBox'); if(e) e.scrollIntoView({block:'center'}); }); await shot(page2,'bess-12-panel');
      /* a later send never undoes a person: a column changed on the board stays as it was left */
      const cityCol=TRK.mon.col(MD.BOARD_ID,'City'); it.cells[cityCol.id]={raw:'Changed by a person',text:'Changed by a person'};
      await page2.locator('#sitePipeline [data-mon-send]').click(); await page2.locator('#trkGo').waitFor({timeout:15000});
      const again=(await page2.locator('#trkBody').innerText()).replace(/\s+/g,' ');
      assert.match(again,/already on the board as .1 Sample Way, Elburn/); assert.match(again,/leaves 1 that someone has changed/); assert.match(again,/an item already on the board is never moved/);
      assert.equal(await page2.locator('#trkName').count(),0,'an item on the board keeps the name it has');
      await page2.locator('#trkGo').click(); await page2.locator('#trkTitle',{hasText:'Sent to Monday'}).waitFor({timeout:20000});
      assert.equal(TRK.mon.live(MD.BOARD_ID).length,1,'still one item'); assert.equal(TRK.mon.cell(it,'City'),'Changed by a person'); assert.equal(TRK.mon.updates.length,2);
      await page2.keyboard.press('Escape'); assert.equal(await page2.locator('.trkBg').count(),0,'Escape closes the dialog');
      assert.equal(await page2.locator('#drawer.open').count(),1,'and only the dialog: the site\'s panel under it stays open');
      await page2.locator('#dClose').click();
      /* Settings: the board, and who may change it */
      await page2.locator('#setOpen').click(); await page2.locator('#setMonBoard').click(); await page2.locator('.trk dl').waitFor({timeout:15000});
      await page2.locator('.trk .m.ok').waitFor({timeout:15000});
      const bv=(await page2.locator('.trk').innerText()).replace(/\s+/g,' ');
      assert.match(bv,/Board Site Pipeline/); assert.match(bv,/Account acme/); assert.match(bv,/every group and column/); assert.equal(await page2.locator('#trkFoot button',{hasText:'Disconnect'}).count(),1);
      await shot(page2,'bess-13-board');
      await page2.locator('#trkFoot button',{hasText:'Disconnect'}).click(); assert.match(await page2.locator('#trkBody').innerText(),/Disconnect this board\?/);
      await page2.locator('#trkFoot button',{hasText:'Keep it connected'}).click(); assert.equal(await page2.locator('#trkFoot button',{hasText:'Disconnect'}).count(),1);
      await page2.locator('#trkX').click();
      TRK.admins=[];
      await page2.locator('#setOpen').click(); await page2.locator('#setMonBoard').click(); await page2.locator('.trk dl').waitFor({timeout:15000});
      assert.match(await page2.locator('#trkBody').innerText(),/A workspace owner or administrator connects, sets up or disconnects the board/);
      assert.equal(await page2.locator('#trkFoot button',{hasText:'Disconnect'}).count(),0,'a member is not offered Disconnect'); assert.equal(await page2.locator('#trkFoot button',{hasText:'Set up'}).count(),0);
      await page2.locator('#trkX').click(); TRK.admins=['u1'];
      assert.ok(TRK.calls.every(c=>c.status===200),'every call to the door was answered: '+JSON.stringify(TRK.calls.filter(c=>c.status!==200).map(c=>[c.action,c.status])));
      assert.deepEqual(dialogs2,[],'no browser dialog is ever used'); assert.deepEqual(errors2,[]);
      await study.close(); TRK.page=null; await page2.close();
    }
    /* THE MAP DOES NOT JUMP (2026-12-31): a trackpad flick is a level or a few, never five states; a site far
       away is a trip that can be followed; a drag or a wheel during the trip is the person's, and wins. */
    {
      const page3=await browser.newPage({viewport:{width:1440,height:900}}), errors3=[];
      page3.on('pageerror',e=>errors3.push(e.message));
      await page3.addInitScript(()=>{ window._currentUser={uid:'test-only',email:'test@example.com',getIdToken:()=>Promise.resolve('fixture-token')};
        window.firebase={auth:()=>({currentUser:window._currentUser})}; localStorage.setItem('cs.repName','Test Rep'); });
      await page3.route('**/*',serve);
      await page3.goto('http://sitefinder.test/clearsky-sitefinder.html',{waitUntil:'domcontentloaded'});
      await page3.waitForFunction(()=>window.__siteTest);
      const mb=await page3.locator('#map').boundingBox(), mx=mb.x+mb.width*0.6, my=mb.y+mb.height*0.4;
      const zoom=()=>page3.evaluate(()=>window.__siteTest.map.getZoom());
      const home=async()=>{ await page3.evaluate(()=>{document.getElementById('fFollow').checked=false;window.__siteTest.map.setView([41.85,-87.71],14,{animate:false});}); await page3.waitForTimeout(400); await page3.mouse.move(mx,my); };
      const flick=async(sign,peak)=>{ for(let i=0;i<50;i++){ await page3.mouse.wheel(0,sign*Math.max(1,peak*Math.exp(-i/14))); await page3.waitForTimeout(14); } await page3.waitForTimeout(450); };
      await home(); await flick(-1,14); assert.equal(await zoom(),15,'a gentle flick is one level');
      await home(); await flick(1,40); const far=await zoom(); assert.ok(far<=13&&far>=10,'a hard flick is a few levels, not nine: '+far);
      await home(); await page3.mouse.wheel(0,-120); await page3.waitForTimeout(450); assert.equal(await zoom(),15,'a click of a mouse wheel is one level');
      /* a card forty miles away */
      const away=Object.assign({},rows[0],{id:'fixture-far',addr:'900 Far Rd',lat:42.44,lon:-87.75});
      const start=async()=>{ await home(); await page3.evaluate(r=>{ const T=window.__siteTest; T.ingest([r]); T.render(); const m=T.map; window.__trip=[];
          m.off('move',window.__seen); window.__seen=()=>window.__trip.push(m.getCenter().lat); m.on('move',window.__seen); T.select(r.id); },away); };
      await start(); await page3.waitForTimeout(2200);
      const trip=await page3.evaluate(()=>({steps:window.__trip.length,lat:window.__siteTest.map.getCenter().lat,z:window.__siteTest.map.getZoom()}));
      assert.ok(trip.steps>=10,'the map travels there, it does not cut: '+trip.steps+' steps'); assert.ok(Math.abs(trip.lat-42.44)<0.001,'and arrives: '+trip.lat); assert.equal(trip.z,16);
      await start(); await page3.waitForTimeout(400); await page3.mouse.move(mx,my); await page3.mouse.down(); await page3.mouse.move(mx-80,my,{steps:4}); await page3.mouse.up(); await page3.waitForTimeout(2000);
      const taken=await page3.evaluate(()=>({lat:window.__siteTest.map.getCenter().lat,z:window.__siteTest.map.getZoom()}));
      assert.ok(Math.abs(taken.lat-42.44)>0.01,'a drag stops the trip'); assert.equal(taken.z,Math.round(taken.z),'on a whole zoom level');
      await page3.mouse.wheel(0,-120); await page3.waitForTimeout(500); assert.equal(await zoom(),taken.z+1,'and the wheel still works after it');
      assert.deepEqual(errors3,[]); await page3.close();
    }
    assert.deepEqual(errors, []);
    console.log('Site Finder browser workflow passed: score/hosting filters, saved visibility, sizing/hold consistency, unknown feeder, mobile layout, catalogue coverage and area-centre pins, listing pins as rated bubbles that open their card in place, listings in an area search with the map key off, territory tags and filter, export reach columns, property facts, host lease proposal, and the battery study through its three gates to an approved site on the board.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
