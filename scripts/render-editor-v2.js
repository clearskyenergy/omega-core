/* © 2025–2026 ClearSky Energy Solutions LLC. Proprietary and Confidential. */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
var root = path.resolve(__dirname, '..'), chromium = require('playwright').chromium;
var out = process.env.EDITOR_V2_SHOTS || '/tmp/codex-editor-v2-review';
var server = http.createServer(function(req,res) {
  var file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', ({'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
(async function() {
  var browser;
  try {
    await new Promise(function(resolve) { server.listen(0,'127.0.0.1',resolve); });
    var base = 'http://127.0.0.1:' + server.address().port;
    browser = await chromium.launch({headless:true, args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    var page = await browser.newPage({viewport:{width:1440,height:1000}}), errors=[];
    var runServer = require('./_lib/editor-v2-server.js').create({zip:'85042'}), parcelPosts = 0, buildPosts = [];
    page.on('pageerror', function(e) { errors.push(e.message); });
    var stored = {};
    function decoded(v) { if(v.mapValue)return unpack(v.mapValue.fields);if(v.arrayValue)return(v.arrayValue.values||[]).map(decoded);if('nullValue'in v)return null;return v.stringValue!==undefined?v.stringValue:v.doubleValue!==undefined?v.doubleValue:v.booleanValue; }
    function unpack(v) {var o={};Object.keys(v).forEach(function(k){o[k]=decoded(v[k]);});return o;}
    await page.route('**/*', function(route) {
      var url = route.request().url();
      if(url.includes('/__workspace-fixture')) {
        var q=new URL(url).searchParams, id=q.get('id');
        return route.fulfill({json:id?(stored['projects/'+id]||null):stored});
      }
      if(url.includes('firestore.googleapis.com')) {
        var w=route.request().postDataJSON().writes[0], key=w.update.name.split('/documents/')[1];
        if(stored[key])return route.fulfill({status:409,json:{error:'exists'}});
        stored[key]=unpack(w.update.fields);return route.fulfill({json:{writeResults:[{}]}});
      }
      if(url.startsWith(base) && !url.includes('/api/')) return route.continue();
      if(url.includes('/api/editor-v2-component-cost')) return route.fulfill({json:require('../api/_lib/editor-v2-component-cost')(route.request().postDataJSON())});
      if(url.includes('/api/editor-v2-3d-config')) return route.fulfill({json:{photorealistic:false}});
      /* Run: the real cost engine and the real value-stack handler */
      if(url.includes('/api/cost-rollup')||url.includes('/api/value-stack')) return runServer.answer(url,route.request().postDataJSON()).then(function(r){return route.fulfill({status:r.status,json:r.json});});
      /* Parcel lines: no Regrid on this server; the parcel under a point is a
         100 ft lot around it, in /api/parcel's own shape */
      /* the eight guided builds: the REAL planner (api/_lib/guided-build.js) */
      if(url.includes('/api/guided-build')) { var gq=route.request().postDataJSON()||{}; buildPosts.push(gq.builder); return route.fulfill({json:require('../api/_lib/guided-build').plan(String(gq.builder||''),gq.input||{})}); }
      if(url.includes('/api/parcel-tiles')) return route.fulfill({json:{ok:false,reason:'not-configured'}});
      /* FEMA's building footprints: one 40 ft building in the middle of the lot asked about, 6.1 m tall */
      if(url.includes('USA_Structures_View')) { var gq=new URL(url).searchParams.get('geometry').split(',').map(Number), cx=(gq[0]+gq[2])/2, cy=(gq[1]+gq[3])/2, hl=20/364000, hg=hl/Math.cos(cy*Math.PI/180);
        return route.fulfill({json:{features:[{attributes:{BUILD_ID:77,OCC_CLS:'Commercial',PRIM_OCC:'Retail',HEIGHT:6.1,SQFEET:1600,SOURCE:'NGA',PROD_DATE:1412467200000},geometry:{rings:[[[cx-hg,cy-hl],[cx+hg,cy-hl],[cx+hg,cy+hl],[cx-hg,cy+hl],[cx-hg,cy-hl]]]}}]}}); }
      if(url.includes('/api/parcel')) { parcelPosts++; var q=route.request().postDataJSON(), dl=100/364000/2, dg=dl/Math.cos(q.lat*Math.PI/180);
        return route.fulfill({json:{ok:true,ring:[[q.lat-dl,q.lng-dg],[q.lat-dl,q.lng+dg],[q.lat+dl,q.lng+dg],[q.lat+dl,q.lng-dg]],apn:'TEST-1',owner:'Not shown',acres:0.23,county:'Maricopa County, AZ',source:'maricopa'}}); }
      return route.abort();
    });
    await page.goto(base+'/editor-v2.html');
    await page.waitForFunction(function() { return !!window.OmegaEditorV2View3D; });
    /* the OMEGA mark holds the page until it is known (at most 4 s); nothing
       is clickable under it, so wait for it rather than for a slow screenshot */
    await page.waitForFunction(function(){return !document.documentElement.classList.contains('omega-loading');},null,{timeout:20000});
    fs.mkdirSync(out,{recursive:true});
    await page.screenshot({path:path.join(out,'plan.png')});
    /* Handoff A1: the drawing stays through every section and a cancelled
       build. Inked canvas pixels, before and after. */
    var inked=function(){var c=document.getElementById('cv'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,n=0;for(var i=3;i<d.length;i+=16)if(d[i]>0)n++;return n;};
    var ink0=await page.evaluate(inked);assert(ink0>500,'the sample site is drawn: '+ink0);
    /* Read straight after each step, with no wait for a frame: the drawing
       must never be blank in between. */
    var still=async function(step){var n=await page.evaluate(inked);assert(n>=ink0*0.9,'the drawing is still on the canvas after '+step+': '+ink0+' → '+n);};
    for (var st of ['site','analyze','outputs','funding','design']) {
      await page.click('#stages [data-stage="'+st+'"]');
      assert.strictEqual(await page.evaluate(function(){return document.getElementById('app').getAttribute('data-section');}),st,'the '+st+' tab opens');
      if (st==='outputs') assert(await page.evaluate(function(){return !document.getElementById('side-outputs').hidden&&!!document.getElementById('btn-permit');}),'the Outputs tab opens its panel');
      await still('the '+st+' tab');
    }
    await page.click('[data-build="bess"]');await page.waitForFunction(function(){return document.getElementById('dlg-build').open;});await still('opening a build');
    await page.click('#build-cancel');await page.waitForFunction(function(){return !document.getElementById('dlg-build').open;});await still('Cancel on a build');
    await page.click('[data-build="bess"]');await page.waitForFunction(function(){return document.getElementById('dlg-build').open;});
    await page.keyboard.press('Escape');await page.waitForFunction(function(){return !document.getElementById('dlg-build').open;});await still('Escape on a build');
    await page.click('#btn-outputs');await still('the Outputs button');await page.click('#outputs-close');await still('closing Outputs');
    await page.evaluate(function(){OmegaEditorV2Auth.idToken=function(){return Promise.resolve('offline-test-token');};});
    /* Run prices the drawing and runs the value stack on the server, and
       Analyze shows what came back, labelled as screening. */
    await page.click('#btn-run');
    await page.waitForFunction(function(){var h=document.getElementById('run-head');return h&&/^Run on /.test(h.textContent);},null,{timeout:30000});
    var analyzed=await page.evaluate(function(){return {body:document.getElementById('analyze-body').innerText,status:document.getElementById('status').textContent,doc:{cost:OmegaEditorV2Analyze.factsFrom?null:null}};});
    assert(/Cost estimate/.test(analyzed.body)&&/\$[\d,]{5,}/.test(analyzed.body),'Analyze shows the installed estimate from the cost engine');
    assert(/Demand charges avoided/.test(analyzed.body)&&/computed|planning/.test(analyzed.body),'Analyze shows the value-stack streams with their tier');
    assert(/\d+\.\d%/.test(analyzed.body)&&/Bankable case/.test(analyzed.body)||/No IRR[\s\S]*no IRR is shown/.test(analyzed.body),'Analyze shows the IRR with the bankable case, or says why there is none');
    assert(/screening estimate, not a quote/i.test(analyzed.body)&&/Screening, not a quote/.test(analyzed.status),'every figure is labelled screening');
    assert(/solar design did not answer/i.test(analyzed.body),'the solar run that could not answer says so');
    assert.deepStrictEqual(runServer.calls.map(function(c){return c.path;}),['/api/cost-rollup','/api/value-stack'],'Run asks the cost engine and the value stack once each');
    await page.screenshot({path:path.join(out,'run.png')});
    await page.click('#stages [data-stage="design"]');
    await page.click('#btn-3d');
    await page.waitForFunction(function(){return OmegaEditorV2View3D.isOpen();});
    await page.waitForFunction(function(){return OmegaEditorV2View3D.debug().triangles > 0;});
    var first = await page.evaluate(function(){return OmegaEditorV2View3D.debug();});
    assert(first.triangles > 0);
    await page.getByText('BESS',{exact:true}).last().click();
    await page.waitForFunction(function(){return document.body.innerText.indexOf('Screening cost: $430,500')>=0;});
    await page.screenshot({path:path.join(out,'3d.png')});
    await page.evaluate(function(){OmegaEditorV2View3D.close();});
    assert(await page.evaluate(function(){return !OmegaEditorV2View3D.isOpen();}));
    await page.click('#btn-3d');
    await page.waitForFunction(function(){return OmegaEditorV2View3D.isOpen();});
    await page.evaluate(function(){OmegaEditorV2View3D.close();});
    await page.evaluate(function(){
      var u={uid:'review-user',email:'review@example.com',getIdToken:function(){return Promise.resolve('test-token');},getIdTokenResult:function(){return Promise.resolve({claims:{orgId:'example.com'}});}};
      var db={collection:function(){return {doc:function(id){return {get:function(){return fetch('/__workspace-fixture?id='+encodeURIComponent(id)).then(function(r){return r.json();}).then(function(d){return {exists:!!d,id:id,data:function(){return d;}};});}};},where:function(){return {get:function(){return fetch('/__workspace-fixture').then(function(r){return r.json();}).then(function(all){return {forEach:function(fn){Object.keys(all).forEach(function(k){fn({id:k.split('/')[1],data:function(){return all[k];}});});}};});}};}};}};
      window.firebase={auth:function(){return {currentUser:u};},firestore:function(){return db;}};
      OmegaEditorV2Auth.whenReady=function(){return Promise.resolve(u);};
    });
    await page.click('#btn-save');
    await page.waitForFunction(function(){return document.getElementById('save-state').textContent==='Saved to workspace';});
    var ids=Object.keys(stored);assert.strictEqual(ids.length,1);assert.strictEqual(stored[ids[0]].editor,'v2');
    await page.click('#btn-open');
    await page.getByRole('button',{name:'Open from workspace',exact:true}).click();
    await page.locator('#open-list button').filter({hasText:'Sample industrial site'}).first().click();
    await page.waitForFunction(function(){return !document.getElementById('dlg-open').open;});
    await page.click('#btn-outputs');await page.click('#btn-permit');
    await page.waitForFunction(function(){return document.getElementById('dlg-outputs').open;});
    await page.screenshot({path:path.join(out,'outputs.png')});
    await page.evaluate(function(){OmegaEditorV2Outputs.close();OmegaEditorV2App.applyGuidedBuild(OmegaEditorV2Guided.examples.bess());OmegaEditorV2App.openOutputs();});
    await page.getByText('Electrical and sheet details',{exact:true}).click();
    await page.getByLabel('Utility',{exact:true}).fill('Customer trial test utility');
    await page.getByRole('button',{name:'Apply details',exact:true}).click();
    await page.getByText('Electrical and sheet details',{exact:true}).click();
    assert.strictEqual(await page.getByLabel('Utility',{exact:true}).inputValue(),'Customer trial test utility');
    var downloaded=page.waitForEvent('download');
    await page.click('#out-permit-pdf');
    var pdf=await downloaded; var pdfPath=await pdf.path();
    assert(fs.readFileSync(pdfPath).subarray(0,4).toString()==='%PDF','permit output is a real PDF');
    /* The 10% design set: its own row, its own details, a real PDF, and a
       preview that opens on the cover. What was typed is what is printed. */
    assert(await page.locator('#out-tenpct h3').textContent()==='10% design','Outputs offers the 10% design');
    await page.getByText('10% design details',{exact:true}).click();
    await page.getByLabel('Developer',{exact:true}).fill('Customer trial developer');
    await page.getByRole('button',{name:'Apply 10% details',exact:true}).click();
    await page.getByText('10% design details',{exact:true}).click();
    assert.strictEqual(await page.getByLabel('Developer',{exact:true}).inputValue(),'Customer trial developer','the 10% details are kept on the drawing');
    var tenDown=page.waitForEvent('download');
    await page.click('#out-tenpct-pdf');
    var ten=await tenDown; var tenBytes=fs.readFileSync(await ten.path());
    assert(tenBytes.subarray(0,4).toString()==='%PDF','the 10% design is a real PDF');
    assert(/-10pct-design-/.test(ten.suggestedFilename()),'and is named as the 10% design');
    assert(tenBytes.toString('latin1').indexOf('(CUSTOMER TRIAL DEVELOPER)')>=0,'the developer typed is the developer printed');
    await page.click('#btn-tenpct');
    await page.waitForFunction(function(){return document.getElementById('dlg-outputs').open;});
    assert(/CO 0\.0\s+COVER SHEET/.test(await page.locator('#out-body .out-bar strong').textContent()),'the 10% preview opens on its cover');
    assert(await page.evaluate(function(){return document.querySelector('#out-body .out-preview svg text[transform]')!==null;}),'the title block is lettered up the sheet');
    await page.screenshot({path:path.join(out,'outputs-10pct.png')});
    await page.evaluate(function(){OmegaEditorV2Outputs.close();});
    await page.evaluate(function(){OmegaEditorV2Outputs.close();});
    /* A typed address is found on the FIRST click of Find address (the blur
       that saves the field used to rebuild the panel under the click), and
       on Enter. Coordinates need no network. */
    await page.click('#stages [data-stage="design"]');
    await page.fill('#site-address','33.41541, -111.83264');
    await page.click('#site-find');
    await page.waitForFunction(function(){return /Anchor set/.test(document.getElementById('status').textContent);},null,{timeout:5000});
    assert(await page.evaluate(function(){var e=document.getElementById('site-address');return !!e;}),'the address field is still there after Find address');
    await page.fill('#site-address','33.30600, -112.07400');
    await page.press('#site-address','Enter');
    await page.waitForFunction(function(){return document.getElementById('site-address').value==='33.30600, -112.07400'&&/Anchor set/.test(document.getElementById('status').textContent);},null,{timeout:5000});
    assert.strictEqual(await page.evaluate(function(){return document.title;}),'Omega Maximus','the page is Omega Maximus');
    /* the address is the first thing on the Site tab, Enter or one click */
    await page.click('#stages [data-stage="site"]');
    await page.fill('#site-address-go','33.41541, -111.83264');
    await page.click('#site-address-find');
    await page.waitForFunction(function(){return /Anchor set/.test(document.getElementById('status').textContent)&&document.getElementById('site-address').value==='33.41541, -111.83264';},null,{timeout:5000});
    await page.fill('#site-address-go','33.30600, -112.07400');
    await page.press('#site-address-go','Enter');
    await page.waitForFunction(function(){return document.getElementById('site-address').value==='33.30600, -112.07400';},null,{timeout:5000});
    await page.click('#stages [data-stage="design"]');
    /* Parcel lines: the layer comes on over the photo, the parcel under the
       site point is looked up once, and Use as site boundary makes it the
       drawing's lot line. */
    await page.click('#layer-parcels-toggle');
    await page.waitForFunction(function(){var c=document.getElementById('parcel-detail');return c&&!c.hidden&&/APN TEST-1/.test(c.innerText);},null,{timeout:10000}).catch(async function(e){
      var d=await page.evaluate(function(){var c=document.getElementById('parcel-detail');return {hidden:c&&c.hidden,text:c&&c.innerText,status:document.getElementById('status').textContent,on:OmegaEditorV2Parcels.enabled(),last:OmegaEditorV2Parcels.status()};});
      throw new Error('parcel card: '+JSON.stringify(d)+' posts='+parcelPosts);
    });
    var parcelText=await page.locator('#parcel-detail').innerText();
    assert(/Maricopa County, AZ/.test(parcelText)&&/tax map, not a survey/.test(parcelText)&&parcelText.indexOf('Not shown')<0,'the card names the county layer, says reference only, and never the owner');
    assert(await page.evaluate(function(){return getComputedStyle(document.getElementById('map-parcels')).display==='block'&&document.querySelectorAll('#map-parcels .pt').length>0;}),'the county lines are laid over the photo');
    await page.click('#parcel-use');
    await page.waitForFunction(function(){return /lot line now \(APN TEST-1\)/.test(document.getElementById('status').textContent)&&document.getElementById('parcel-use').hidden;},null,{timeout:5000});
    assert.strictEqual(parcelPosts,1,'the parcel under the site point is looked up once');
    await page.screenshot({path:path.join(out,'parcels.png')});
    /* The stage never scrolls. The photo's and the county's tiles reach past
       it, so a piece of it scrolled into view (a keyboard focus, text
       selected and dragged past the edge, a tool that centres a button
       before it clicks it) used to slide the drawing, the photo and the
       cards out of place until a reload. */
    var slid=await page.evaluate(function(){
      var s=document.getElementById('stage'),c=document.getElementById('cv');
      document.getElementById('parcel-here').scrollIntoView({block:'center',inline:'center'}); s.scrollLeft=200; s.scrollTop=150;
      var r=c.getBoundingClientRect(),q=s.getBoundingClientRect();
      return {left:s.scrollLeft,top:s.scrollTop,dx:Math.round(r.left-q.left),dy:Math.round(r.top-q.top)};
    });
    assert(slid.left===0&&slid.top===0&&slid.dx===0&&slid.dy===0,'a button centred in view does not slide the drawing: '+JSON.stringify(slid));
    /* and where a browser has no overflow:clip, the editor puts a scroll back */
    var moved=await page.evaluate(function(){var s=document.getElementById('stage');s.style.overflow='hidden';s.scrollLeft=200;s.scrollTop=150;return s.scrollLeft>0||s.scrollTop>0;});
    assert(moved,'under overflow:hidden the stage can be scrolled (its tiles reach past it), which is what clip prevents');
    await page.waitForFunction(function(){var s=document.getElementById('stage');return s.scrollLeft===0&&s.scrollTop===0;},null,{timeout:3000});
    await page.evaluate(function(){document.getElementById('stage').style.overflow='';});
    await page.click('#layer-parcels-toggle');
    assert(await page.evaluate(function(){return document.getElementById('parcel-detail').hidden&&getComputedStyle(document.getElementById('map-parcels')).display==='none';}),'off, the lines and the card go');
    /* The eight guided builds, end to end (Tommy, 2026-10-20: "make sure the
       guided builds work"): each opens its dialog, asks the real planner and
       comes back IN HAND on the clear spot found for it (Tommy, 2026-10-21:
       "it is just auto placing it, it should work almost identical to how
       the other function does"); Enter puts it down there, selected. An
       Auto layout array is its lot's and goes straight down. */
    var builds=['der','autolayout','bess','topology','l2','dcfc','compute','engineering'];
    var heldOf=function(){return page.evaluate(function(){return OmegaEditorV2App.debug().held;});};
    buildPosts.length=0;
    for (var bi=0; bi<builds.length; bi++) {
      var bid=builds[bi];
      await page.click('#stages [data-stage="design"]');
      await page.click('[data-build="'+bid+'"]');
      await page.waitForFunction(function(){return document.getElementById('dlg-build').open;},null,{timeout:5000});
      var n0=await page.evaluate(function(){return OmegaEditorV2App.debug().entities;});
      await page.click('#build-place');
      await page.waitForFunction(function(){return !document.getElementById('dlg-build').open||!!document.getElementById('build-error').textContent;},null,{timeout:10000});
      var heldState=await page.evaluate(function(){return {open:document.getElementById('dlg-build').open,err:document.getElementById('build-error').textContent,status:document.getElementById('status').textContent,held:OmegaEditorV2App.debug().held,n:OmegaEditorV2App.debug().entities};});
      assert(!heldState.open&&!heldState.err,bid+' comes back from the planner: '+JSON.stringify(heldState));
      if (bid!=='autolayout') {
        assert(heldState.held&&heldState.held.units>0&&heldState.n===n0,bid+' is in hand and nothing is drawn yet: '+JSON.stringify(heldState));
        assert(/click to put it down/.test(heldState.status),bid+' says how to put it down: '+heldState.status);
        if (bid==='bess') await page.screenshot({path:path.join(out,'build-held.png')});
        await page.keyboard.press('Enter');
      }
      var placedState=await page.evaluate(function(){return {status:document.getElementById('status').textContent,held:OmegaEditorV2App.debug().held,n:OmegaEditorV2App.debug().entities,sel:OmegaEditorV2App.debug().selection};});
      assert(!placedState.held&&placedState.n>n0&&placedState.sel>0,bid+' is put down, selected: '+JSON.stringify(placedState));
      assert(/It is selected: drag to move it\./.test(placedState.status),bid+' says where it is: '+placedState.status);
      if (bid==='bess') await page.screenshot({path:path.join(out,'build-bess.png')});
    }
    assert.deepStrictEqual(buildPosts,builds,'each build asked the planner once: '+buildPosts.join());
    /* By hand: it follows the pointer, R turns it a quarter, a click puts it
       down under the pointer; Esc puts one away and nothing is drawn. */
    var cvBox=await page.locator('#cv').boundingBox();
    var held=async function(){
      await page.click('[data-build="bess"]');
      await page.waitForFunction(function(){return document.getElementById('dlg-build').open;},null,{timeout:5000});
      await page.click('#build-place');
      await page.waitForFunction(function(){return !document.getElementById('dlg-build').open&&!!OmegaEditorV2App.debug().held;},null,{timeout:10000});
    };
    await held();
    var nHeld=await page.evaluate(function(){return OmegaEditorV2App.debug().entities;});
    await page.keyboard.press('Escape');
    var away=await page.evaluate(function(){return {held:OmegaEditorV2App.debug().held,n:OmegaEditorV2App.debug().entities,status:document.getElementById('status').textContent};});
    assert(!away.held&&away.n===nHeld&&/Put away\. Nothing was drawn/.test(away.status),'Esc puts it away and draws nothing: '+JSON.stringify(away));
    await held();
    var px=cvBox.x+cvBox.width*0.3, py=cvBox.y+cvBox.height*0.35;
    await page.mouse.move(px-40,py-30); await page.mouse.move(px,py,{steps:4});
    var h1=await heldOf();
    await page.keyboard.press('r');
    var h2=await heldOf();
    assert(h1&&h2&&(h1.dx||h1.dy)&&h2.turns===1&&h2.dx===h1.dx&&h2.dy===h1.dy,'it follows the pointer, and R turns it where it is: '+JSON.stringify([h1,h2]));
    await page.click('#cv',{button:'right',position:{x:px-cvBox.x,y:py-cvBox.y}});
    var h3=await heldOf();
    assert(h3&&h3.turns===2,'a right-click turns it again: '+JSON.stringify(h3));
    await page.keyboard.press('r'); await page.keyboard.press('r'); await page.keyboard.press('r');
    var where=await page.evaluate(function(a){var d=OmegaEditorV2App.debug(),v=d.view;return {x:v.cx+(a.x-v.w/2)/v.pxPerFt,y:v.cy+(v.h/2-a.y)/v.pxPerFt};},{x:px-cvBox.x,y:py-cvBox.y});
    await page.mouse.click(px,py);
    var down=await page.evaluate(function(){var d=OmegaEditorV2App.debug();return {held:d.held,sel:d.selection,status:document.getElementById('status').textContent,view:d.view};});
    assert(!down.held&&down.sel>0&&/It is selected/.test(down.status),'a click puts it down: '+JSON.stringify(down));
    var gear=await page.evaluate(function(){var d=OmegaEditorV2App.debug();return d.placed;});
    assert(gear&&Math.abs(gear.cx-where.x)<=5.01&&Math.abs(gear.cy-where.y)<=5.01&&gear.rot.every(function(r){return r===90;}),'it went down under the pointer, on the grid, turned a quarter: '+JSON.stringify({gear:gear,pointer:where}));
    await page.screenshot({path:path.join(out,'build-by-hand.png')});
    /* The ribbon is longer than the window: a mouse wheel rolls along it to
       View and its Icons switch, and back */
    var rolled=await page.evaluate(function(){
      var rb=document.getElementById('ribbon-main'),ic=document.querySelector('[data-act="icons"]');
      function seen(){var a=ic.getBoundingClientRect(),b=rb.getBoundingClientRect();return a.left>=b.left&&a.right<=b.right;}
      rb.scrollLeft=0;
      var out={longer:rb.scrollWidth>rb.clientWidth,before:seen()};
      for(var i=0;i<12;i++)rb.dispatchEvent(new WheelEvent('wheel',{deltaY:240,bubbles:true,cancelable:true}));
      out.after=seen();out.at=rb.scrollLeft;
      for(i=0;i<12;i++)rb.dispatchEvent(new WheelEvent('wheel',{deltaY:-240,bubbles:true,cancelable:true}));
      out.back=rb.scrollLeft;
      return out;
    });
    assert(rolled.longer&&!rolled.before&&rolled.after&&rolled.at>0&&rolled.back===0,'the wheel rolls the ribbon to Icons and back: '+JSON.stringify(rolled));
    /* The Edit bar (Tommy, 2026-10-21: "an edit bar here for deleting things
       and undoing and re doing"): Copy and Paste the build just placed,
       Delete it, Undo and Redo, all from the ribbon on any tab */
    var ed=async function(act){await page.click('[data-act="'+act+'"]');await page.waitForTimeout(80);return page.evaluate(function(){var d=OmegaEditorV2App.debug();return {n:d.entities,sel:d.selection,said:document.getElementById('status').textContent};});};
    var e0=await page.evaluate(function(){var d=OmegaEditorV2App.debug();return {n:d.entities,sel:d.selection};});
    assert(e0.sel>0,'the last build is selected: '+JSON.stringify(e0));
    await ed('copy'); var e1=await ed('paste');
    assert(e1.n===e0.n+e0.sel&&e1.sel===e0.sel,'Paste adds the copy and selects it: '+JSON.stringify([e0,e1]));
    assert(/pasted, 10 ft over\. They are selected/.test(e1.said),'Paste says what it did: '+e1.said);
    var e2=await ed('delete');
    assert(e2.n===e0.n&&e2.sel===0&&e2.said==='Erased.','Delete takes away what is selected: '+JSON.stringify(e2));
    var e3=await ed('undo'), e4=await ed('redo');
    assert(e3.n===e1.n&&e4.n===e0.n,'Undo brings it back, Redo takes it away again: '+JSON.stringify([e3,e4]));
    /* the status bar never keeps saying "Erased." over what Undo brought back */
    assert(/^Undone\./.test(e3.said)&&/^Redone\./.test(e4.said),'Undo and Redo each say what they did: '+JSON.stringify([e3.said,e4.said]));
    /* Send to funding asks on the page (a browser popup is answered "no",
       unseen, by an embedded browser); Cancel submits nothing. */
    var dialogs=[]; page.on('dialog',function(d){dialogs.push(d.message());d.dismiss();});
    await page.click('#stages [data-stage="funding"]');
    await page.click('#btn-funding-send');
    await page.waitForFunction(function(){return document.getElementById('dlg-market').open;},null,{timeout:5000});
    await page.click('#dlg-market button[value="cancel"]');
    await page.waitForFunction(function(){return !document.getElementById('dlg-market').open;});
    assert(!/Submitting|Submitted/.test(await page.evaluate(function(){return document.getElementById('status').textContent;})),'Cancel submits nothing');
    assert.deepStrictEqual(dialogs,[],'no browser popup is raised');
    /* View › Icons: each piece drawn as what it is, the switch remembered;
       off again, the plain boxes come back */
    var canvasSum=function(){var c=document.getElementById('cv'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,h=0;for(var i=0;i<d.length;i+=7)h=(h*31+d[i])>>>0;return h;};
    await page.click('#stages [data-stage="site"]');
    var plainSum=await page.evaluate(canvasSum);
    await page.click('[data-act="icons"]');
    await page.waitForTimeout(150);
    var iconState=await page.evaluate(function(){return {on:OmegaEditorV2App.debug().icons,pressed:document.querySelector('[data-act="icons"]').getAttribute('aria-pressed'),kept:localStorage.getItem('omegaMaximusIcons')};});
    assert.deepStrictEqual(iconState,{on:true,pressed:'true',kept:'1'},'Icons turns on and this browser keeps it: '+JSON.stringify(iconState));
    assert.notStrictEqual(await page.evaluate(canvasSum),plainSum,'with Icons on the equipment is drawn differently');
    await page.click('[data-act="icons"]');
    await page.waitForTimeout(150);
    assert.strictEqual(await page.evaluate(canvasSum),plainSum,'off again, the drawing is exactly as it was');
    /* A new project: Find on the map opens on the block around the point
       (it opened on one roof, 280 ft across), the photo is laid at that
       scale (past 24 tiles it used to go blank), the Site tab's own switch
       shows the parcel lines, and Use as site boundary zooms to the lot. */
    await page.click('#btn-new');
    await page.waitForFunction(function(){return document.getElementById('dlg-confirm').open||document.getElementById('app').getAttribute('data-section')==='site';});
    if (await page.evaluate(function(){return document.getElementById('dlg-confirm').open;})) await page.click('#dlg-confirm button[value="discard"]');
    await page.waitForFunction(function(){return document.getElementById('app').getAttribute('data-section')==='site'&&document.activeElement&&document.activeElement.id==='site-address-go';});
    await page.fill('#site-address-go','33.45000, -112.07000');
    await page.click('#site-address-find');
    await page.waitForFunction(function(){return /Anchor set/.test(document.getElementById('status').textContent);},null,{timeout:5000});
    var framed=await page.evaluate(function(){return OmegaEditorV2App.debug();});
    var across=framed.view.w/framed.view.pxPerFt;
    assert(across>=600&&across<=800&&Math.abs(framed.view.cx)<1&&Math.abs(framed.view.cy)<1,'Find opens about 700 ft across, centred on the point: '+JSON.stringify(framed.view));
    assert(framed.map&&framed.map.tiles>24&&framed.map.z>=12&&framed.map.z<=19,'the photo is laid at that scale, past the old 24-tile cap: '+JSON.stringify(framed.map));
    /* Google's satellite cannot load on this offline server: the editor says
       why and keeps Esri's tiles, with no error */
    var sat=await page.evaluate(function(){return {state:OmegaEditorV2Satellite.state(),reason:OmegaEditorV2Satellite.reason(),source:OmegaEditorV2App.debug().map.source,shown:getComputedStyle(document.getElementById('gsat')).display};});
    assert(sat.state==='failed'&&/Esri/.test(sat.reason)&&sat.source==='esri'&&sat.shown==='none','offline, Google steps aside and the photo is Esri\'s: '+JSON.stringify(sat));
    assert.strictEqual(await page.evaluate(function(){return getComputedStyle(document.getElementById('map')).display;}),'block','the photo layer is shown');
    assert.strictEqual(await page.innerText('#site-parcels'),'Show parcel lines','the Site tab offers the parcel lines');
    await page.click('#site-parcels');
    await page.waitForFunction(function(){var c=document.getElementById('parcel-detail');return c&&!c.hidden&&/APN TEST-1/.test(c.innerText)&&!document.getElementById('parcel-use').hidden;},null,{timeout:10000});
    assert.strictEqual(await page.innerText('#site-parcels'),'Hide parcel lines','the switch says what it will do next');
    await page.click('#parcel-use');
    await page.waitForFunction(function(){return /lot line now/.test(document.getElementById('status').textContent);},null,{timeout:5000});
    /* the buildings already on the lot come with it, from FEMA's footprints, at their height */
    await page.waitForFunction(function(){return /Found 1 building on the lot \(FEMA USA Structures, 2014\): commercial · retail, 20 ft tall\./.test(document.getElementById('status').textContent);},null,{timeout:10000});
    assert(/lot line now/.test(await page.evaluate(function(){return document.getElementById('status').textContent;})),'the lot line is still said first');
    assert.deepStrictEqual(await page.evaluate(function(){return OmegaEditorV2App.debug().buildings;}),[{heightFt:20,source:'FEMA USA Structures (NGA)',use:'Commercial · Retail'}],'the building is an obstruction with its height, its source and its use');
    await page.click('#site-buildings');
    await page.waitForFunction(function(){return /already drawn/.test(document.getElementById('status').textContent);},null,{timeout:10000});
    assert.strictEqual(await page.evaluate(function(){return OmegaEditorV2App.debug().buildings.length;}),1,'Find buildings again adds nothing twice');
    var lot=await page.evaluate(function(){var d=OmegaEditorV2App.debug();return {view:d.view};});
    var lotAcross=lot.view.w/lot.view.pxPerFt;
    assert(lotAcross<400&&Math.abs(lot.view.cx)<20&&Math.abs(lot.view.cy)<20,'Use as site boundary zooms to the 100 ft lot: '+JSON.stringify(lot.view));
    /* on a site with nothing built, "Start with a guided build" is never
       painted over a build in hand, and comes back when it is put away */
    var promptShown=function(){return page.evaluate(function(){return !document.getElementById('build-prompt').hidden;});};
    assert(await promptShown(),'a lot with nothing built asks for a guided build');
    await page.click('[data-build="bess"]');
    await page.waitForFunction(function(){return document.getElementById('dlg-build').open;},null,{timeout:5000});
    await page.click('#build-place');
    await page.waitForFunction(function(){return !document.getElementById('dlg-build').open&&!!OmegaEditorV2App.debug().held;},null,{timeout:10000});
    assert(!(await promptShown()),'the prompt steps aside for the build in hand');
    await page.keyboard.press('Escape');
    assert(await promptShown()&&!(await page.evaluate(function(){return OmegaEditorV2App.debug().held;})),'put away, the prompt is back');
    await page.click('#stages [data-stage="site"]');
    await page.click('#site-parcels');
    assert.strictEqual(await page.innerText('#site-parcels'),'Show parcel lines','and the switch turns them off again');
    assert.deepStrictEqual(errors,[]);
    /* Omega Maximus is a module: a signed-in workspace that has not bought it
       sees the price and Opt in; one that has sees the editor. The sign-in
       is stood in for before the page's scripts run. */
    async function lockPage(answer){
      var p2=await browser.newPage({viewport:{width:1280,height:800}}), errs=[];
      p2.on('pageerror',function(e){errs.push(e.message);});
      await p2.addInitScript(function(){var held;Object.defineProperty(window,'OmegaEditorV2Auth',{configurable:true,get:function(){return held;},set:function(v){if(v)v.idToken=function(){return Promise.resolve('lock-test-token');};held=v;}});});
      await p2.route('**/*',function(route){var url=route.request().url();
        if(url.includes('/api/maximus-access')) return route.fulfill({json:answer});
        if(url.startsWith(base)&&!url.includes('/api/')) return route.continue();
        return route.abort();});
      await p2.goto(base+'/editor-v2.html');
      await p2.waitForFunction(function(){return !!window.OmegaEditorV2App;});
      /* the splash holds the page until it is known (at most 4 s) */
      await p2.waitForFunction(function(){return !document.documentElement.classList.contains('omega-loading');},null,{timeout:8000});
      await p2.waitForTimeout(200);
      return {page:p2,errs:errs};
    }
    var locked=await lockPage({held:false,reason:"Omega Maximus is not on this workspace's plan. Opt in on the Modules page.",price:'$1,299/month',optIn:'/workspace#module-maximus'});
    await locked.page.waitForFunction(function(){return !document.getElementById('maximus-lock').hidden;},null,{timeout:5000});
    var lockText=await locked.page.locator('#maximus-lock').innerText();
    assert(/Omega Maximus is \$1,299\/month\./.test(lockText)&&/not on this workspace's plan/.test(lockText),'a workspace without it sees the price and why: '+lockText);
    assert.strictEqual(await locked.page.getAttribute('#maximus-lock-optin','href'),'/workspace#module-maximus','Opt in goes to the module on the Modules page');
    await locked.page.screenshot({path:path.join(out,'lock.png')});
    assert.deepStrictEqual(locked.errs,[]); await locked.page.close();
    var open=await lockPage({held:true});
    assert(await open.page.evaluate(function(){return document.getElementById('maximus-lock').hidden;}),'a workspace that holds it sees the editor');
    assert.deepStrictEqual(open.errs,[]); await open.page.close();
    /* ── Site protection and the buildable area (2026-12-29, Tommy: "when I
       place a battery down it needs to allow me to modify the size of the
       security perimeter"; "we need to be able to edit the concrete pad";
       "the parcel mapping and buildable area needs to work perfectly").
       Driven through the page's own controls, on a fresh page. The ground is
       a stand-in for USGS 3DEP: flat, then rising 9% over the east third. */
    var prot=await lockPage({held:true}), pp=prot.page;
    await pp.route('**/elevation.nationalmap.gov/**',function(route){
      var geo=JSON.parse(decodeURIComponent(/geometry=([^&]+)/.exec(route.request().postData())[1])), pts=geo.points, w=pts[0][0], e=pts[pts.length-1][0];
      var widthFt=(e-w)*364000*Math.cos(pts[0][1]*Math.PI/180);
      return route.fulfill({json:{samples:pts.map(function(q){var t=(q[0]-w)/(e-w);return {location:{x:q[0],y:q[1]},value:String(350+(t>0.66?(t-0.66)*widthFt*0.09:0)/3.28084)};}).reverse()}});
    });
    var cvb=await pp.locator('#cv').boundingBox();
    var at=function(q){return pp.evaluate(function(a){var v=OmegaEditorV2App.debug().view;return {x:v.w/2+(a.x-v.cx)*v.pxPerFt,y:v.h/2-(a.y-v.cy)*v.pxPerFt};},q);};
    var battery=function(){return pp.evaluate(function(){var d=OmegaEditorV2App.debug();return {u:d.units.filter(function(x){return x.key==='bess';})[0],prot:d.protection,n:d.selection,status:document.getElementById('status').textContent};});};
    var type=async function(sel,v){await pp.fill(sel,v);await pp.keyboard.press('Tab');await pp.waitForTimeout(120);};
    var b0=(await battery()).u, sp=await at({x:b0.x+b0.w/2-3,y:b0.y+b0.h/2-2});
    assert(b0&&!b0.pad&&!b0.fence,'the sample battery starts with no pad and no fence');
    await pp.mouse.click(cvb.x+sp.x,cvb.y+sp.y);
    await pp.waitForSelector('#prot-pad');
    await pp.check('#prot-pad'); await pp.waitForTimeout(120);
    var b1=await battery();
    assert.deepStrictEqual(b1.u.pad,{w:b0.w+4,h:b0.h+4,custom:false},'Concrete pad: the unit with 2 ft of margin');
    assert.strictEqual(await pp.inputValue('#prot-pad-margin'),'2');
    await type('#prot-pad-margin','1');
    assert.deepStrictEqual((await battery()).u.pad,{w:b0.w+2,h:b0.h+2,custom:false},'the margin is typed');
    await type('#prot-pad-w','40');
    assert.deepStrictEqual((await battery()).u.pad,{w:40,h:b0.h+2,custom:true},'and so is its size');
    assert(/sized by hand/.test(await pp.textContent('#prot-pad-note')),'the panel says the pad is sized by hand');
    await pp.check('#prot-fence'); await pp.waitForTimeout(120);
    var b2=await battery();
    assert(b2.u.fence&&b2.u.fence.clearFt===10.5&&b2.n===1,'Security fence: 10.5 ft clear, and the battery is still selected');
    await type('#prot-fence-clear','20');
    var b3=await battery(), fx=b3.u.fence.pts.map(function(q){return q.x;}), fy=b3.u.fence.pts.map(function(q){return q.y;});
    assert.deepStrictEqual([Math.min.apply(null,fx),Math.max.apply(null,fx),Math.min.apply(null,fy),Math.max.apply(null,fy)],[b0.x-20-20,b0.x+20+20,b0.y-(b0.h+2)/2-20,b0.y+(b0.h+2)/2+20],'the security perimeter is the size typed: 20 ft clear of the pad');
    await type('#prot-fence-clear','-5');
    assert(/needs a number from 0 to 200/.test((await battery()).status)&&(await battery()).u.fence.clearFt===20,'a clearance that is not a distance is refused and the fence stays');
    await pp.check('#prot-bollards'); await pp.waitForTimeout(120);
    assert((await battery()).prot.bollards>20,'Bollards go round the pad');
    await pp.screenshot({path:path.join(out,'protect.png')});
    /* the fence follows the battery, and a click inside the yard is not the fence */
    await pp.mouse.move(cvb.x+sp.x,cvb.y+sp.y); await pp.mouse.down(); await pp.mouse.move(cvb.x+sp.x+66,cvb.y+sp.y-44,{steps:6}); await pp.mouse.up(); await pp.waitForTimeout(150);
    var b4=await battery(), gx=b4.u.fence.pts.map(function(q){return q.x;}), gy=b4.u.fence.pts.map(function(q){return q.y;});
    assert(b4.u.x!==b0.x&&Math.abs((Math.min.apply(null,gx)+Math.max.apply(null,gx))/2-b4.u.x)<0.11&&Math.abs((Math.min.apply(null,gy)+Math.max.apply(null,gy))/2-b4.u.y)<0.11,'dragged, the battery takes its fence with it');
    var inYard=await at({x:b4.u.x+b4.u.pad.w/2+12,y:b4.u.y+b4.u.pad.h/2+12});
    await pp.keyboard.press('Escape'); await pp.mouse.click(cvb.x+inYard.x,cvb.y+inYard.y); await pp.waitForTimeout(120);
    assert.deepStrictEqual(await pp.evaluate(function(){return OmegaEditorV2App.debug().selected;}).then(function(l){return l.indexOf('BESS');}),-1,'a click in the yard does not pick the battery');
    assert(!(await pp.$('#prot-fence-clear')),'nor the fence: a fence is picked by its line');
    await pp.click('#btn-3d'); await pp.waitForFunction(function(){return OmegaEditorV2View3D.isOpen();}); await pp.waitForTimeout(900);
    await pp.screenshot({path:path.join(out,'protect-3d.png')});
    /* the presentation image (omega-editor-v2-render.js): this view goes to the
       render service as the control image, with words read off the drawing;
       the stand-in service hands the view back, as an image edit that changed
       nothing would */
    var renders=[], refuse=0;
    await pp.route('**/api/render',function(route){
      var rq=route.request(), q=JSON.parse(rq.postData()||'{}');
      renders.push({auth:rq.headers().authorization||'',prompt:q.prompt,style:q.style,aspect:q.aspectRatio,image:String(q.image||'').slice(0,23),source:q.source});
      if(refuse) return route.fulfill({status:refuse,json:{error:refuse===403?'This module is not in your package':'Sign in to render.'}});
      return route.fulfill({json:{image:q.image,model:'stand-in'}});
    });
    await pp.click('#v3d-present'); await pp.waitForSelector('#v2r');
    assert(/1 battery on a pad/.test(await pp.textContent('#v2r-facts'))&&/fenced/.test(await pp.textContent('#v2r-facts'))&&/bollards/.test(await pp.textContent('#v2r-facts')),'the dialog says what it read off the drawing: '+await pp.textContent('#v2r-facts'));
    assert((await pp.evaluate(function(){return document.getElementById('v2r-src').naturalWidth;}))>300,'it shows the view that will be sent before anything is spent');
    await pp.click('.v2r-go');
    await pp.waitForFunction(function(){return document.querySelector('.v2r-msg').textContent==='Done.';},null,{timeout:15000});
    assert.strictEqual(renders.length,1,'one call for one picture');
    assert(renders[0].auth==='Bearer lock-test-token'&&renders[0].image==='data:image/jpeg;base64,'&&renders[0].source==='maximus','it is sent signed, as a JPEG of the view');
    assert(/each on a low concrete pad exactly the size the view shows/.test(renders[0].prompt)&&/Security fencing/.test(renders[0].prompt)&&/bollards/.test(renders[0].prompt),'the words are the drawing\'s: pad, fence, bollards');
    assert.strictEqual(await pp.getAttribute('#v2r-out-dl','download'),'sample-industrial-site-render.png','the picture is named for the site');
    assert((await pp.getAttribute('#v2r-out-img','src')).indexOf('data:image/png;base64,')===0,'and is stamped into a PNG (ARTIST\'S IMPRESSION is in the picture)');
    await pp.selectOption('#v2r-look','dusk'); await pp.click('.v2r-go');
    await pp.waitForFunction(function(){return document.querySelectorAll('#v2r-history button').length===2;},null,{timeout:15000});
    assert.strictEqual(await pp.getAttribute('#v2r-out-dl','download'),'sample-industrial-site-render-dusk.png');
    await pp.click('#v2r-history button:nth-child(2)');
    assert.strictEqual(await pp.getAttribute('#v2r-out-dl','download'),'sample-industrial-site-render.png','the first picture is still there to compare and download');
    await pp.click('.v2r-alt');
    await pp.waitForFunction(function(){return document.querySelectorAll('#v2r-history button').length===3;},null,{timeout:15000});
    assert.strictEqual(renders.length,2,'Grade this view sends nothing');
    await pp.evaluate(function(){document.querySelector('.v2r-card').scrollTop=9999;});
    await pp.screenshot({path:path.join(out,'presentation.png')});
    refuse=403; await pp.click('.v2r-go');
    await pp.waitForFunction(function(){return document.querySelector('.v2r-msg').getAttribute('data-bad')==='1';});
    assert(/Omega Maximus or Omega Plans/.test(await pp.textContent('.v2r-msg')),'a package without it is told what carries it');
    assert.strictEqual(await pp.evaluate(function(){return document.querySelectorAll('#v2r-history button').length;}),3,'a refused call takes no picture away');
    refuse=0;
    await pp.keyboard.press('Escape'); await pp.waitForTimeout(120);
    assert(await pp.evaluate(function(){return !document.getElementById('v2r')&&OmegaEditorV2View3D.isOpen();}),'Escape closes the dialog and leaves the 3D view open');
    await pp.click('#v3d-present'); await pp.waitForSelector('#v2r-history');
    assert.strictEqual(await pp.evaluate(function(){return document.querySelectorAll('#v2r-history button').length;}),3,'reopened, the session\'s pictures are still there');
    await pp.keyboard.press('Escape');
    await pp.evaluate(function(){OmegaEditorV2View3D.close();});
    /* the buildable area, on the Site tab */
    await pp.click('#stages button[data-stage="site"]'); await pp.waitForTimeout(150);
    var rows=function(){return pp.evaluate(function(){return [].map.call(document.querySelectorAll('#buildable-kv > *'),function(x){return x.textContent;});});};
    var r0=await rows();
    assert(r0[0]==='Lot (2.70 ac)'&&r0[1]==='117,600 sq ft'&&r0[2]==='Setback, none drawn','the lot and that no setback is drawn: '+r0.join(' | '));
    await type('#buildable-setback','25');
    var r1=await rows();
    assert(r1[2]==='Setback, 25 ft'&&r1[3]==='\u2212 32,500 sq ft','25 ft off a 420 x 280 lot is 32,500 sq ft: '+r1.join(' | '));
    assert(r1[4]==='Obstruction'&&r1[5]==='\u2212 6,750 sq ft','the existing building is taken off');
    assert.strictEqual(await pp.textContent('#buildable-net'),'78,350 sq ft','117,600 - 32,500 - 6,750');
    assert(/Slope is not taken off until the ground is read/.test(await pp.textContent('#buildable-note')),'slope is never assumed');
    await pp.click('#buildable-read');
    await pp.waitForFunction(function(){return /USGS 3DEP/.test(document.getElementById('buildable-note').textContent);},null,{timeout:8000});
    var r2=await rows(), steepAt=r2.indexOf('Ground over 5%');
    assert(steepAt>0&&/^\u2212 [\d,]+ sq ft$/.test(r2[steepAt+1]),'ground over the limit is taken off once it is read: '+r2.join(' | '));
    var net2=+(await pp.textContent('#buildable-net')).replace(/[^\d]/g,'');
    assert(net2<78350&&net2>40000,'and the buildable area is smaller for it: '+net2);
    await type('#buildable-slope','12');
    assert.strictEqual(await pp.textContent('#buildable-net'),'78,350 sq ft','a 12% limit keeps 9% ground');
    await type('#buildable-slope','5');
    await pp.screenshot({path:path.join(out,'buildable.png')});
    await type('#buildable-setback','0');
    assert.strictEqual((await rows())[2],'Setback, none drawn','a setback of zero takes it off');
    assert.deepStrictEqual(prot.errs,[]); await pp.close();
    console.log(JSON.stringify({passed:true,mode:first.mode,triangles:first.triangles,shots:out,externalServices:'offline: fallback verified'}));
  } finally {if(browser) await browser.close(); server.close();}
})().catch(function(e){console.error(e);process.exitCode=1;});
