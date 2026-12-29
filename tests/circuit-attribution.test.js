/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var test=require('node:test'),assert=require('node:assert/strict');
var CA=require('../api/_lib/circuit-attribution');
function row(n,lat,status,extra){return Object.assign({id:'crexi:'+n,lat:lat,lon:-87.7,geocode:{status:status||'matched'}},extra||{});}
/* a circuit as ComEd publishes it: a load side, a generation side (the same figure unless given), the smaller of the two, and its queue */
function feature(feeder,load,q,sub,gen){if(gen===undefined)gen=load;return {attributes:{Feeder:feeder,Feeder_N:feeder?'F'+feeder:'',SS_N:sub||'S1',BESS_HC:Math.min(load,gen),Feeder_Q:q,PV_HC_kW:gen,EV_HC_kW:load}};}
test('only matched positions not yet tried are asked; the circuit with the most load capacity wins; a miss is recorded once',async function(){
  var rows=[row(1,42.04),row(2,42.05,'approximate'),row(3,null),row(4,42.06,'matched',{circuit:{attempted:true,status:'none',ladder:CA.VERSION}}),row(5,42.07)];
  var asked=[];
  async function fetchJson(u){asked.push(u);if(/42\.04/.test(u))return {features:[feature('C1',500,100),feature('C2',900,600),feature('',9999,0)]};return {features:[]};}
  var r=await CA.attributeRows(rows,fetchJson,{now:function(){return 'T';}});
  assert.deepEqual(asked.length,4,'one request finds the circuit at the address; a point with nothing at the address, in its finest block or in its township is outside the territory: three requests, not five');
  assert.deepEqual(asked.slice(1).map(function(u){return /\/(\d+)\/query/.exec(u)[1];}),['75','74','71'],'the township is asked before the layers between');
  assert.equal(r.attempted,2);assert.equal(r.attributed,1);assert.equal(r.block,0);assert.equal(r.none,1);assert.equal(r.remaining,0);assert.equal(r.transportError,null);
  /* THE LOAD SIDE SIZES THE BATTERY (2026-12-29, "Use net load"): the queue is generation waiting to connect and
     is not taken off it, so 900 kW of load beats 500 kW whatever each circuit's queue is. It was 500-100 over 900-600. */
  assert.equal(rows[0].feederId,'C2','900 kW of load capacity beats 500 kW; the queue no longer decides; a feature without an id is ignored');assert.equal(rows[0].nameplate,900);assert.equal(rows[0].queue,0,'nothing is taken off the load side');assert.equal(rows[0].sub,'S1');
  assert.deepEqual(rows[0].circuit,{attempted:true,status:'attributed',at:'T',source:CA.SOURCE,service:CA.SERVICE_NAME,ladder:CA.VERSION,layer:75,addressResolved:true,grain:CA.LADDER[0].grain,sized:'load'});
  /* the row keeps what ComEd publishes for the circuit, both sides, the both-ways figure and the queue; a miss keeps nothing */
  assert.deepEqual(rows[0].published,{FEEDER:'C2',Feeder_N:'FC2',SS_N:'S1',PV_HC_kW:900,EV_HC_kW:900,BESS_HC:900,Feeder_Q:600},'the queue is still on the record, for the generation side; and ComEd\'s second name for the feeder (its alias) rides with it');
  assert.equal(rows[4].feederId,'');assert.equal(rows[4].nameplate,null);assert.equal(rows[4].circuit.status,'none');assert.equal(rows[4].circuit.ladder,CA.VERSION);assert.equal(rows[4].published,undefined);
  assert.equal(rows[1].circuit,undefined,'an area pin is never attributed');assert.equal(rows[3].feederId,undefined,'a tried row is left alone');
  assert.ok(/Hosting_Capacity_[A-Z]{3}20\d\d/.test(CA.SERVICE_NAME));
});
test('the ladder: no circuit within reach of the address reads the finest block that names one, and says which grain',async function(){
  /* 62 Rich Road, DeKalb: nothing on layer 75 within 46 m, a sixteenth-section block ComEd joined to no feeder, and the quarter-section's best circuit */
  var layers=[];
  async function fetchJson(u){var l=Number(/\/(\d+)\/query/.exec(u)[1]);layers.push(l+(/distance=/.test(u)?' buffered':' in'));
    if(l===75)return {features:[]};if(l===74)return {features:[{attributes:{Feeder:null,Feeder_N:null,BESS_HC:0,Feeder_Q:null,SS_N:null}}]};
    if(l===73)return {features:[feature('B7570',302.11,0,'S0559')]};throw Error('layer '+l+' should not be asked');}
  var rows=[row(1,41.9713,'matched',{utility:{attempted:true,name:'ComEd'}})];
  var r=await CA.attributeRows(rows,fetchJson,{now:function(){return 'T';}});
  assert.deepEqual(layers,['75 buffered','74 in','73 in'],'the address layer with the 46 m rule, then each block the point is IN');
  assert.equal(r.attributed,1);assert.equal(r.block,1);assert.equal(rows[0].feederId,'B7570');assert.equal(rows[0].nameplate,302.11);assert.equal(rows[0].sub,'S0559');
  assert.equal(rows[0].circuit.layer,73);assert.equal(rows[0].circuit.addressResolved,false);assert.match(rows[0].circuit.grain,/quarter-section/);assert.match(rows[0].circuit.source,/layer 73/);
  assert.equal(rows[0].utility,undefined,'a row on a ComEd circuit no longer carries the utility pass\'s "no circuit here"');
  /* A row an earlier ladder read is read again, whatever it found: one it left empty may sit in a block this ladder
     asks, and one it ATTRIBUTED carries the both-ways figure less the queue (and, before ladder 4, neither of its two
     sides), where this ladder sizes the battery on the load side. So a row that already has its sides but was sized
     the old way (X2: 10 kW both ways beside 900 kW of load) is read again too. A row this ladder read is done
     whatever ComEd left blank; and a row another utility's reading was laid over is never ComEd's to re-read. */
  var old=[row(2,41.9713,'matched',{circuit:{attempted:true,status:'none'}}),row(3,41.9713,'matched',{circuit:{attempted:true,status:'attributed'},feederId:'X1',nameplate:10}),
    row(6,41.9713,'matched',{circuit:{attempted:true,status:'attributed',ladder:3},feederId:'X2',nameplate:10,published:{FEEDER:'X2',PV_HC_kW:10,EV_HC_kW:900,BESS_HC:10}}),
    row(7,41.9713,'matched',{circuit:{attempted:true,status:'attributed',ladder:CA.VERSION},feederId:'X3',nameplate:0,published:{FEEDER:'X3',SS_N:''}}),
    row(8,41.9713,'matched',{circuit:{attempted:true,national:true,status:'attributed'},feederId:'pepco:14859',nameplate:3130})];
  assert.deepEqual(CA.candidates(old).map(function(x){return x.id;}),['crexi:2','crexi:3','crexi:6']);
  assert.equal(CA.sided(old[2]),true);assert.equal(CA.sided(old[1]),false);assert.equal(CA.sided(old[3]),false,'a feeder name alone is not a side');
  /* 3510 W Belden Ave, Chicago: the finest block layer has a HOLE there (no feature at all), the township does not, and the quarter-section names the circuit */
  var hole=[row(5,41.9231)],seen=[];
  await CA.attributeRows(hole,async function(u){var l=Number(/\/(\d+)\/query/.exec(u)[1]);seen.push(l);
    if(l===75||l===74)return {features:[]};if(l===71)return {features:[feature('X3142',1320,0,'S0694')]};if(l===73)return {features:[feature('X3258',350.96,260,'S0695')]};throw Error('layer '+l+' should not be asked');},{now:function(){return 'T';}});
  assert.deepEqual(seen,[75,74,71,73],'an empty finest block is not "outside ComEd": the township says the point is in the territory, and the ladder goes on');
  assert.equal(hole[0].feederId,'X3258','the finer block that names a circuit wins over the township');assert.equal(hole[0].circuit.layer,73);assert.equal(hole[0].circuit.addressResolved,false);
  /* every block layer empty of a named circuit: no rating, and the row says the whole ladder was read */
  var none=[row(4,41.9)];await CA.attributeRows(none,async function(u){return /\/75\//.test(u)?{features:[]}:{features:[{attributes:{Feeder:null}}]};},{now:function(){return 'T';}});
  assert.equal(none[0].circuit.status,'none');assert.match(none[0].circuit.source,/75, 74, 73, 72, 71/);assert.equal(none[0].nameplate,null);
});
test('both sides: the row keeps ComEd\'s net generation, net load and both-ways figures, the battery is sized on the load side, a blank is never a zero, and an older row is read again',async function(){
  /* H321 at 939 Bunker Hill Rd, Albany IL, as ComEd's December 2026 service answered on 2026-12-23 (its own field names):
     no net generation capacity, 2,810 kW of net load capacity, so a both-ways figure of 0. The card read "No capacity",
     then (2026-12-23) "No generation capacity", with no battery. Since 2026-12-29 ("Use net load") the row's figure is
     the 2,810 kW ComEd's own map prints as Estimated Net Load Capacity, and its queue is not taken off it. */
  var h321={attributes:{FDR:'H321',FDR_N:'F3863',FDR_Q:34.18,SS:'TSS132',FDR_BP:'No',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,SS_N:'S0662',Queue_RD:'11/24/2026',BUFF_DIST:150}};
  var rows=[row(1,41.7885)];
  var r=await CA.attributeRows(rows,async function(){return {features:[JSON.parse(JSON.stringify(h321))]};},{now:function(){return 'T';}});
  assert.equal(r.attributed,1);assert.equal(rows[0].feederId,'H321');assert.equal(rows[0].sub,'S0662');assert.equal(rows[0].nameplate,2810,'the net load capacity, as ComEd\'s map prints it');assert.equal(rows[0].queue,0,'the queue is generation: not taken off the load side');
  assert.equal(rows[0].circuit.sized,'load','the row says which published figure its nameplate is');
  /* ... and the names ComEd's popup prints beside them (2026-12-29): Feeder Alias, Substation (SS; the row's `sub` is the
     ALIAS, SS_N, and was printed as "Substation"), and Battery Profile exists? */
  assert.deepEqual(rows[0].published,{FEEDER:'H321',Feeder_N:'F3863',SS:'TSS132',SS_N:'S0662',FDR_BP:'No',PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18},'under the names the Site Finder\'s one set of blocks reads');
  assert.equal(rows[0].circuit.ladder,CA.VERSION);assert.equal(CA.candidates(rows).length,0,'read once');
  /* a figure ComEd leaves blank is left off the row; it never becomes a 0 kW side. With no load side published the
     figure before the rule stands, and says so: the both-ways figure, less the queue */
  var p=CA.pick([{attributes:{Feeder:'B1',SS_N:'S9',BESS_HC:5,PV_HC_kW:null,EV_HC_kW:'',Feeder_Q:null}}]);
  assert.deepEqual(p.published,{FEEDER:'B1',SS_N:'S9',BESS_HC:5});assert.equal(p.nameplate,5);assert.equal(p.queue,0);assert.equal(p.sized,'storage');
  var pq=CA.pick([{attributes:{Feeder:'B2',SS_N:'S9',BESS_HC:400,PV_HC_kW:400,EV_HC_kW:null,Feeder_Q:150}}]);
  assert.equal(pq.nameplate,400);assert.equal(pq.queue,150,'the both-ways figure still loses its queue');assert.equal(pq.sized,'storage');
  assert.deepEqual(CA.publishedOf({PV_HC_kW:-1,EV_HC_kW:'abc',BESS_HC:'12.5',SS_N:' S1 '},'X'),{FEEDER:'X',SS_N:'S1',BESS_HC:12.5},'nothing that is not a figure');
  /* a name ComEd leaves blank is left off; an alias that only repeats the feeder is not a second name; nothing is invented */
  assert.deepEqual(CA.publishedOf({Feeder_N:' X ',SS:'  ',FDR_BP:'',SS_N:'S1',EV_HC_kW:5},'X'),{FEEDER:'X',SS_N:'S1',EV_HC_kW:5});
  assert.deepEqual(CA.publishedOf({Feeder_N:'F1',SS:'TSS1',FDR_BP:'Yes',SS_N:'S1'},'X'),{FEEDER:'X',Feeder_N:'F1',SS:'TSS1',SS_N:'S1',FDR_BP:'Yes'});
  /* a row attributed before the sides were kept: asked again, and it comes back with them; a circuit that has gone keeps nothing stale */
  var before=[row(2,41.7885,'matched',{circuit:{attempted:true,status:'attributed',ladder:3,layer:75,addressResolved:true},feederId:'H321',sub:'S0662',nameplate:0,queue:34.18}),
    row(3,41.9,'matched',{circuit:{attempted:true,status:'attributed',ladder:3,layer:75,addressResolved:true},feederId:'GONE',nameplate:50,queue:0,published:null})];
  assert.equal(CA.candidates(before).length,2);
  var again=await CA.attributeRows(before,async function(u){return /41\.7885/.test(u)?{features:[JSON.parse(JSON.stringify(h321))]}:{features:[]};},{now:function(){return 'T2';}});
  assert.equal(again.attempted,2);assert.equal(again.remaining,0);
  assert.equal(before[0].published.EV_HC_kW,2810);assert.equal(before[0].published.PV_HC_kW,0);assert.equal(before[0].circuit.at,'T2');
  assert.equal(before[0].nameplate,2810,'and its figure moves to the load side: it was 0');assert.equal(before[0].queue,0);assert.equal(before[0].circuit.sized,'load');assert.equal(before[0].circuit.ladder,CA.VERSION);
  assert.equal(before[1].circuit.status,'none');assert.equal(before[1].feederId,'');assert.equal(before[1].nameplate,null);assert.equal('published' in before[1],false);
});
test('F575 at 480-484 W 16th St, Chicago Heights (2026-12-29): 790 kW of net load capacity beside 0 kW of net generation is a 790 kW circuit, under both of ComEd\'s names for the feeder and the substation',async function(){
  /* ComEd's own record, read 2026-12-29 by feeder id: FDR F575, FDR_N F3563, SS TDC457, SS_N S0589, PV_HC_kW 0, EV_HC_kW 790,
     BESS_HC 0, FDR_Q 0, FDR_BP Yes. The Site Finder read this circuit as 0 kW and "No capacity", and the site was called a no-go. */
  var f575={attributes:{FDR:'F575',FDR_N:'F3563',FDR_Q:0,SS:'TDC457',SS_N:'S0589',FDR_BP:'Yes',PV_HC_kW:0,EV_HC_kW:790,BESS_HC:0,Queue_RD:'11/24/2026'}};
  var rows=[row(1,41.5)];
  var r=await CA.attributeRows(rows,async function(){return {features:[JSON.parse(JSON.stringify(f575))]};},{now:function(){return 'T';}});
  assert.equal(r.attributed,1);assert.equal(rows[0].feederId,'F575');assert.equal(rows[0].nameplate,790,'ComEd\'s Estimated Net Load Capacity: it was 0, the both-ways figure');assert.equal(rows[0].queue,0);assert.equal(rows[0].circuit.sized,'load');
  assert.equal(rows[0].sub,'S0589','the row\'s `sub` stays ComEd\'s alias, the key the ledger and the exports already hold');
  assert.deepEqual(rows[0].published,{FEEDER:'F575',Feeder_N:'F3563',SS:'TDC457',SS_N:'S0589',FDR_BP:'Yes',PV_HC_kW:0,EV_HC_kW:790,BESS_HC:0,Feeder_Q:0},'both sides, the both-ways figure, a zero queue as a zero, and every name ComEd\'s map prints');
  assert.deepEqual(CA.sizeOf(rows[0].published),{nameplate:790,queue:0,sized:'load'});
  assert.equal(CA.standing(rows[0],790),null,'an ordinary pin with 790 kW on it, never a one-sided or closed one');
  /* the same circuit read with the names from before December 2026 gives the same row */
  var old=[row(2,41.5)];
  await CA.attributeRows(old,async function(){return {features:[{attributes:{Feeder:'F575',Feeder_N:'F3563',Feeder_Q:0,SS:'TDC457',SS_N:'S0589',FDR_BP:'Yes',PV_HC_kW:0,EV_HC_kW:790,BESS_HC:0}}]};},{now:function(){return 'T';}});
  assert.deepEqual(old[0].published,rows[0].published);assert.equal(old[0].nameplate,790);
});
test('the rule itself: load side where ComEd publishes one, nothing taken off it; else the both-ways figure less the queue; and the pin\'s standing follows',function(){
  assert.deepEqual(CA.sizeOf({EV_HC_kW:2810,PV_HC_kW:0,BESS_HC:0,Feeder_Q:34.18}),{nameplate:2810,queue:0,sized:'load'},'H321');
  assert.deepEqual(CA.sizeOf({EV_HC_kW:0,PV_HC_kW:232.2,BESS_HC:232.2,Feeder_Q:0}),{nameplate:0,queue:0,sized:'load'},'W109: no load capacity is no battery, whatever the both-ways figure says');
  assert.deepEqual(CA.sizeOf({EV_HC_kW:1500,PV_HC_kW:4000,BESS_HC:1500,Feeder_Q:3900}),{nameplate:1500,queue:0,sized:'load'},'a queue that nearly empties the generation side takes nothing off the load side');
  assert.deepEqual(CA.sizeOf({EV_HC_kW:'',PV_HC_kW:600,BESS_HC:600,Feeder_Q:100}),{nameplate:600,queue:100,sized:'storage'},'no load side published: as before');
  assert.deepEqual(CA.sizeOf({EV_HC_kW:null,BESS_HC:null}),{nameplate:null,queue:0,sized:'storage'},'nothing published is no figure, never a zero');
  assert.deepEqual(CA.sizeOf({EV_HC_kW:'2810'}),{nameplate:2810,queue:0,sized:'load'},'a figure sent as text is still the figure');
  assert.equal(CA.sizeOf({EV_HC_kW:-5,BESS_HC:70,Feeder_Q:0}).sized,'storage','a negative is not a figure');
  /* a circuit ComEd names and publishes no figure for is passed by: it is never read as a 0 kW circuit */
  assert.equal(CA.pick([{attributes:{Feeder:'N1',SS_N:'S9',BESS_HC:null,EV_HC_kW:null,PV_HC_kW:null}}]),null);
  assert.equal(CA.pick([{attributes:{Feeder:'N1',SS_N:'S9',BESS_HC:'',EV_HC_kW:''}},{attributes:{Feeder:'N2',SS_N:'S9',BESS_HC:0,EV_HC_kW:0,PV_HC_kW:0}}]).feederId,'N2','a published zero is a figure; a blank is not');
  /* the map's pin: a load-sized row with nothing left has it only on the generation side; with load capacity it is the plain figure */
  function sized(pub){return {circuit:{status:'attributed',sized:'load'},published:pub};}
  assert.equal(CA.standing(sized({PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0,Feeder_Q:34.18}),2810),null,'H321 has capacity: an ordinary pin');
  assert.deepEqual(CA.standing(sized({PV_HC_kW:232.2,EV_HC_kW:0,BESS_HC:232.2}),0),{side:'gen',kw:232.2},'W109: nothing to charge on, generation still has room');
  assert.equal(CA.standing(sized({PV_HC_kW:0,EV_HC_kW:0,BESS_HC:0}),0),null,'nothing on either side is no capacity');
  assert.equal(CA.standing(sized({PV_HC_kW:900,EV_HC_kW:2810,BESS_HC:900}),0),null,'the load side taken by our own claims is not a side at zero');
  /* a row sized the old way (another utility's reading, or ComEd with no load side) keeps the 2026-12-23 rule */
  assert.deepEqual(CA.standing({circuit:{status:'attributed'},published:{PV_HC_kW:0,EV_HC_kW:2810,BESS_HC:0}},0),{side:'load',kw:2810});
});
test('a transport or service error stops the pass without marking rows, and the budget bounds it',async function(){
  var rows=[row(1,42.04),row(2,42.05),row(3,42.06)],n=0;
  var r=await CA.attributeRows(rows,async function(){n++;if(n===1)return {features:[feature('C1',100,0)]};throw Error('socket hang up');},{concurrency:1});
  assert.equal(r.attempted,1);assert.equal(r.transportError,'socket hang up');assert.equal(r.remaining,2);assert.equal(rows[1].circuit,undefined);
  var r2=await CA.attributeRows([row(9,42.0)],async function(){return {error:{code:403,message:'Access denied'}};});
  assert.equal(r2.attempted,0);assert.match(r2.transportError,/403/);
  var slow=await CA.attributeRows([row(1,42.04),row(2,42.05)],async function(){await new Promise(function(ok){setTimeout(ok,30);});return {features:[]};},{budgetMs:1,concurrency:1});
  assert.equal(slow.attempted,1,'one request is in flight when the budget expires; the next is not started');assert.equal(slow.remaining,1);
});
