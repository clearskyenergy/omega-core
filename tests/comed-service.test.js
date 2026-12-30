/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var test=require('node:test'),assert=require('node:assert/strict');
var S=require('../api/_lib/comed-service');
test('only the service root, a layer and a layer query are reachable through the proxy',function(){
  assert.equal(S.safePath(''),'');assert.equal(S.safePath('/75/query/'),'75/query');assert.equal(S.safePath('75'),'75');
  ['../x','75/applyEdits','75/query/extra','abc','75/addFeatures','info'].forEach(function(p){assert.equal(S.safePath(p),null,p);});
  assert.throws(function(){S.url('75/applyEdits',{});},/not allowed/);
});
test('the proxied URL names the current service, keeps the caller\'s query, drops the path key and forces JSON',function(){
  var u=S.url('75/query',{path:'75/query',where:'1=1',geometry:'-87.78,42.04'});
  assert.ok(u.indexOf(S.SERVICE+'/75/query?')===0);assert.ok(/where=1%3D1/.test(u));assert.ok(/geometry=-87\.78%2C42\.04/.test(u));assert.ok(/(\?|&)f=json/.test(u));assert.ok(!/path=/.test(u));
  assert.equal(S.url('',{f:'pjson'}),S.SERVICE+'?f=pjson');
  assert.ok(/Hosting_Capacity_[A-Z]{3}20\d\d\/FeatureServer$/.test(S.SERVICE),'the service constant names a monthly publication');
});
test('a point query asks the attribution layer within the 46 m rule for the capacity fields',function(){
  var u=S.pointQueryUrl(42.04,-87.78);
  assert.ok(u.indexOf(S.SERVICE+'/75/query?')===0);assert.ok(/geometry=-87\.78%2C42\.04/.test(u));assert.ok(/distance=46/.test(u));assert.ok(/units=esriSRUnit_Meter/.test(u));
  /* EVERY FIELD COMED'S OWN POPUP PRINTS (2026-12-29; its web map 919f8bb40bd94641af9261fd7191879b, layer 75): Feeder (FDR),
     Feeder Alias (FDR_N), Substation (SS), Substation Alias (SS_N), Estimated Net Generation Capacity (PV_HC_kW), Estimated Net
     Load Capacity (EV_HC_kW), Feeder DER in Queue (FDR_Q), Battery Profile exists? (FDR_BP), Queue Report Refresh Date
     (Queue_RD); and BESS_HC, which no popup prints: it is the map's colour, the smaller of the two capacities. The reader asked
     for SS_N alone, so the alias was shown as "Substation" and the battery profile was never read. */
  assert.ok(/outFields=FDR%2CFDR_N%2CSS%2CSS_N%2CBESS_HC%2CPV_HC_kW%2CEV_HC_kW%2CFDR_Q%2CFDR_BP%2CQueue_RD(&|$)/.test(u),'asked under the names ComEd publishes now');assert.ok(/returnGeometry=false/.test(u));
  ['FDR','FDR_N','SS','SS_N','PV_HC_kW','EV_HC_kW','FDR_Q','FDR_BP','Queue_RD','BESS_HC'].forEach(function(f){assert.ok(new RegExp('(=|%2C)'+f+'(%2C|&|$)').test(u),f+' is asked for');});
  assert.ok(/ComEd_BESS_Hosting_Capacity_DEC2026\/FeatureServer$/.test(S.SERVICE),'the December 2026 publication, unchanged');
  var h=S.headers();assert.ok(/^https:\/\/experience\.arcgis\.com\/experience\/[0-9a-f]{32}$/.test(h.Referer),'the Referer is ComEd\'s own map app');assert.equal(h.Origin,'https://experience.arcgis.com');
});
test('ComEd\'s renamed fields (December 2026): a query goes out under the new names and a reply reads under the old',function(){
  var u=S.url('75/query',{where:"Feeder='W650' AND Feeder_Q>0",outFields:'OBJECTID,Feeder,SS_N,Feeder_Q',orderByFields:'Feeder_N',geometry:'Feeder'});
  assert.ok(/where=FDR%3D'W650'%20AND%20FDR_Q%3E0/.test(u));assert.ok(/outFields=OBJECTID%2CFDR%2CSS_N%2CFDR_Q/.test(u));assert.ok(/orderByFields=FDR_N/.test(u));assert.ok(/geometry=Feeder/.test(u),'only the field parameters are rewritten');
  var j=S.legacy({features:[{attributes:{FDR:'W650',FDR_N:'F2023',FDR_Q:160,BESS_HC:1014.47}},{attributes:{Feeder:'OLD',FDR:'NEW'}},{attributes:{FDR_Q:0}}]});
  assert.deepEqual([j.features[0].attributes.Feeder,j.features[0].attributes.Feeder_N,j.features[0].attributes.Feeder_Q],['W650','F2023',160]);
  assert.equal(j.features[1].attributes.Feeder,'OLD','a name already there is kept');assert.equal(j.features[2].attributes.Feeder_Q,0,'a zero queue stays zero');assert.equal(j.features[2].attributes.Feeder,undefined);
  assert.deepEqual(S.legacy({error:{code:403}}),{error:{code:403}});assert.equal(S.legacy(null),null);
  /* F575 at 480-484 W 16th St, Chicago Heights, as the service answered on 2026-12-29: every figure and name reaches the
     reader whole. Only the three renamed fields gain an old name; nothing is stripped, renamed away or defaulted. */
  var f=S.legacy({features:[{attributes:{FDR:'F575',FDR_N:'F3563',SS:'TDC457',SS_N:'S0589',BESS_HC:0,PV_HC_kW:0,EV_HC_kW:790,FDR_Q:0,FDR_BP:'Yes',Queue_RD:'11/24/2026'}}]}).features[0].attributes;
  assert.deepEqual(f,{FDR:'F575',FDR_N:'F3563',SS:'TDC457',SS_N:'S0589',BESS_HC:0,PV_HC_kW:0,EV_HC_kW:790,FDR_Q:0,FDR_BP:'Yes',Queue_RD:'11/24/2026',Feeder:'F575',Feeder_N:'F3563',Feeder_Q:0});
});
