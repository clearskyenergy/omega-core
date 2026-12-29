/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var test=require('node:test'),assert=require('node:assert/strict');
var CA=require('../api/_lib/circuit-attribution');
function row(n,lat,status,extra){return Object.assign({id:'crexi:'+n,lat:lat,lon:-87.7,geocode:{status:status||'matched'}},extra||{});}
function feature(feeder,np,q,sub){return {attributes:{Feeder:feeder,Feeder_N:feeder?'F'+feeder:'',SS_N:sub||'S1',BESS_HC:np,Feeder_Q:q,PV_HC_kW:0,EV_HC_kW:0}};}
test('only matched positions not yet tried are asked; the most available circuit wins; a miss is recorded once',async function(){
  var rows=[row(1,42.04),row(2,42.05,'approximate'),row(3,null),row(4,42.06,'matched',{circuit:{attempted:true,status:'none',ladder:CA.VERSION}}),row(5,42.07)];
  var asked=[];
  async function fetchJson(u){asked.push(u);if(/42\.04/.test(u))return {features:[feature('C1',500,100),feature('C2',900,600),feature('',9999,0)]};return {features:[]};}
  var r=await CA.attributeRows(rows,fetchJson,{now:function(){return 'T';}});
  assert.deepEqual(asked.length,4,'one request finds the circuit at the address; a point with nothing at the address, in its finest block or in its township is outside the territory: three requests, not five');
  assert.deepEqual(asked.slice(1).map(function(u){return /\/(\d+)\/query/.exec(u)[1];}),['75','74','71'],'the township is asked before the layers between');
  assert.equal(r.attempted,2);assert.equal(r.attributed,1);assert.equal(r.block,0);assert.equal(r.none,1);assert.equal(r.remaining,0);assert.equal(r.transportError,null);
  assert.equal(rows[0].feederId,'C1','500-100 beats 900-600; a feature without an id is ignored');assert.equal(rows[0].nameplate,500);assert.equal(rows[0].queue,100);assert.equal(rows[0].sub,'S1');
  assert.deepEqual(rows[0].circuit,{attempted:true,status:'attributed',at:'T',source:CA.SOURCE,service:CA.SERVICE_NAME,ladder:CA.VERSION,layer:75,addressResolved:true,grain:CA.LADDER[0].grain});
  assert.equal(rows[4].feederId,'');assert.equal(rows[4].nameplate,null);assert.equal(rows[4].circuit.status,'none');assert.equal(rows[4].circuit.ladder,CA.VERSION);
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
  /* a row the first ladder (layer 75 alone) left empty is asked again; one it attributed is not */
  var old=[row(2,41.9713,'matched',{circuit:{attempted:true,status:'none'}}),row(3,41.9713,'matched',{circuit:{attempted:true,status:'attributed'},feederId:'X1',nameplate:10})];
  assert.deepEqual(CA.candidates(old).map(function(x){return x.id;}),['crexi:2']);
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
test('a transport or service error stops the pass without marking rows, and the budget bounds it',async function(){
  var rows=[row(1,42.04),row(2,42.05),row(3,42.06)],n=0;
  var r=await CA.attributeRows(rows,async function(){n++;if(n===1)return {features:[feature('C1',100,0)]};throw Error('socket hang up');},{concurrency:1});
  assert.equal(r.attempted,1);assert.equal(r.transportError,'socket hang up');assert.equal(r.remaining,2);assert.equal(rows[1].circuit,undefined);
  var r2=await CA.attributeRows([row(9,42.0)],async function(){return {error:{code:403,message:'Access denied'}};});
  assert.equal(r2.attempted,0);assert.match(r2.transportError,/403/);
  var slow=await CA.attributeRows([row(1,42.04),row(2,42.05)],async function(){await new Promise(function(ok){setTimeout(ok,30);});return {features:[]};},{budgetMs:1,concurrency:1});
  assert.equal(slow.attempted,1,'one request is in flight when the budget expires; the next is not started');assert.equal(slow.remaining,1);
});
