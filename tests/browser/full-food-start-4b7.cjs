// Runs in the existing ephemeral local Supabase job after the isolated cases.
// No production config is served. Both documents are built from the checked-out index.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
module.exports=async function fullFoodStart({sessionExists,root,origin,documents,api,anon,sdk,browser,expect,newFixture,grant,revoke,call,durable,row,password,autoLogin,migrateWhenIdle,login,holdProfileResponse,waitHeld,release,recoveryTestFault,recoveryTestCounts,recoveryTestExpire}){
 assert.equal(api.origin,'http://127.0.0.1:54321');assert.equal(new URL(origin).hostname,'127.0.0.1');
 const index=fs.readFileSync(path.join(root,'index.html'),'utf8'),tags=[...index.matchAll(/<script src="([^"]+)"><\/script>/g)];
 const cdn='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',fileOf=url=>new URL(url,origin).pathname.slice(1);
 const sources=tags.map(x=>x[1]),files=sources.filter(x=>x!==cdn).map(fileOf);
 assert.equal(sources.length,new Set(sources).size);assert.ok(sources.includes(cdn));assert.ok(!files.includes('food-monthly.js'));
 assert.ok(files.every(x=>/^[a-z0-9-]+\.js$/.test(x)));assert.ok(files.includes('cloud-config.js')&&files.includes('cloud-sync.js'));
 const imports=['recipe-wikibooks-pilot.js','recipe-wikibooks-batch2.js','recipe-breakfast-expansion.js'];
 const config={url:api.origin,anonKey:anon,bridge:'/bridge',name:'malix-4b7-integration-auth',manualTest:false,traceAvailability:true,foodMeals:true,foodKitchen:true};
 // The coordinator must mount first because modules capture their adapter on load.
 // Preserve the actual order of all other scripts and do not trim the DOM.
 let target=index;
 for(const tag of tags)if(tag[1]===cdn||['cloud-config.js','cloud-sync.js'].includes(fileOf(tag[1])))target=target.replace(tag[0],'');
 target=target.replace(tags[0][0],()=>'<script src="/storage-transaction.js"></script><script src="'+cdn+'"></script><script>window.MALIX_TRANSACTIONAL_TEST='+JSON.stringify(config)+'</script><script src="/cloud-sync.js"></script>'+tags[0][0]);
 const mk='malix-meals',ck='malix-cooked-recipes',rk='malix-user-recipes-v1',fk='malix-recipe-favorites-v1',wk='malix-week-plan-v1',kk='malix-smart-kitchen-v1',sk='malix-shopping-list-v1',day='malix-my-day-v1',water='malix-water-v1',clean='malix-cleaning-square-v2',compass='malix-inner-compass-v1',compassDaily='malix-daily-compass-v2',presence='malix-presence-reflections-v1',presenceDone='malix-presence-done-v1',care='malix-self-care-v1',sleep='malix-sleep-reflection-v1';
 const today=new Date().toISOString().slice(0,10),past='2020-03-05',old={meal:'Lunch',food:'Äldre testmåltid',date:past+'T12:00:00Z',unknown:29};
 const oldClean={rooms:{'Kök':{tasks:['Torka bord','Diska'],priority:['Torka bord'],unknown:9}},schedule:{[new Date().getUTCDay()]:'Kök'},done:{[past]:{'Kök::Torka bord':true,'osäker post':true}},dailyTasks:{[past]:[{id:'old-daily',text:'Äldre uppgift',extra:12}]},reflections:{[past]:{managed:'Äldre text',note:'Bevara',extraUnknown:22}},activityLog:{[past]:[{room:'Kök',text:'Äldre fri registrering',createdAt:1,extra:3}]},futureField:{v:17}};
 const oldCompass={circle:'red',why:'Äldre kompassreflektion',notice:'Äldre upplevelse',unknown:29,systemReflection:{noticed:'Äldre fördjupning',extra:12}};
 const oldCompassToday={circle:'green',why:'Syntetisk tidigare avstämning',unknown:17,systemReflection:{extra:31}};
 const oldDailyCompass={noticedToday:'Äldre daglig kompass',takeWithMe:'Äldre text',unknown:42};
 const oldPresence={date:past+'T12:00:00Z',exercise:'Känn kroppen',feel:'Annorlunda',notice:'Äldre närvarotext',feeling:'Äldre känsla',unknown:37};
 const removePresence={id:'presence-old-remove',date:past+'T13:00:00Z',exercise:'Tre andetag',notice:'Äldre separat post',extra:12};
 const oldPresenceDone={date:past+'T11:00:00Z',localDate:past,exercise:'Vad hör du?',extra:63};
 const oldTraining={id:16001,date:'2020-04-05T12:00:00Z',type:'🏃 Träning',text:'Syntetisk äldre träning',extra:'35 min · 2 km · Skönt',unknown:91};
 const oldCare={date:'2020-04-04T12:00:00Z',type:'🌙 Reflektion',text:'Äldre egenomsorg',extra:'Äldre ord',unknown:92};
 const removeCare={id:16002,date:'2020-04-03T12:00:00Z',type:'💚 Mjuka tankar',text:'Äldre separat tanke',extra:'Test',unknown:93};
 const oldSleep=Array.from({length:8},(_,i)=>({date:'2020-05-0'+(8-i)+'T06:00:00Z',wake:i===0?'Trött':'Okej',night:'Lugn',dream:i===0?'Ja':'Nej',body:'Äldre kropp '+i,dreamText:'Äldre dröm '+i,need:'Äldre sömnbehov '+i,unknown:{v:i}}));
 const source={[sleep]:JSON.stringify(oldSleep),[care]:JSON.stringify([oldTraining,oldCare,removeCare]),[presence]:JSON.stringify([removePresence,oldPresence]),[presenceDone]:JSON.stringify([oldPresenceDone]),[compass]:JSON.stringify({[past]:oldCompass,[today]:oldCompassToday}),[compassDaily]:JSON.stringify({[past]:oldDailyCompass,[today]:{unknown:77}}),[clean]:JSON.stringify(oldClean),[mk]:JSON.stringify([old]),[day]:JSON.stringify({[past]:{good:'Tidigare dag',foodReflection:{liked:'Äldre matstund',extra:42}}}),
  [kk]:JSON.stringify({stock:[],shopping:[],extra:7}),[wk]:'[]',[sk]:'[]',[ck]:'[]',[fk]:'[]',[rk]:'[]',
  'malix-reflection-snapshots-v1':JSON.stringify({weeks:{},months:{'2020-03':{period:'2020-03',summary:{mealsCount:7}}}}),
  [water]:JSON.stringify({[today]:350,[past]:175}),'malix-my-time-v1':'[]','malix-future-test':' {"v":23} '};
 const a=await newFixture('whole-plus',source),b=await newFixture('whole-free',{[mk]:'[]',[sk]:'[]',[kk]:JSON.stringify({stock:[{id:'held',item:'Bevarad vara',amount:'1 kg',kind:'raw',place:'Kyl'}],shopping:[]})});

 const pass=label=>console.log('4B7 FULL PASS '+label);
 let localOnlyRecovery=null;
 const errors=[],network=[],reads=new Set(),writes=[];
 async function boot(idb,profile=false,profileDocument=null){
  documents.set('/index.html',profileDocument||(idb?target:index));
  const c=await browser.newContext({serviceWorkers:'block',timezoneId:'UTC',locale:'sv-SE',reducedMotion:'reduce'});
  const p=await c.newPage();p.setDefaultTimeout(12000);
  p.on('console',m=>{if(m.text().startsWith('4B7 availability '))console.log('4B7 FULL '+m.text())});
  p.on('pageerror',e=>{errors.push(e.message);console.error('4B7 FULL browser error',e.stack?.slice(0,450))});
  p.on('response',r=>{if(r.request().resourceType()==='script'&&r.status()!==200)errors.push('script '+fileOf(r.url())+' '+r.status())});
  if(idb){
   await c.exposeFunction('recordLegacyAccess',(action,key,probe)=>{if(action==='getItem')reads.add(key);else writes.push([action,key,probe])});
   await c.addInitScript(()=>{
    // Observe actual calls, without returning substituted values or dropping writes.
    const audit=window.foodStartAudit={writes:[],reads:[],receipts:[]};
    for(const action of ['getItem','setItem','removeItem','clear']){
     const original=Storage.prototype[action];
     Storage.prototype[action]=function(...args){
      if(this===localStorage){
       const key=String(args[0]??'*');
       const probe=action!=='getItem'&&key.startsWith('lswt-')&&new Error().stack.includes('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');
       if(action==='getItem')audit.reads.push(key);else audit.writes.push([action,key,probe]);
       window.recordLegacyAccess(action,key,probe).catch(()=>{});
      }
      return original.apply(this,args);
     };
    }
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
     const result=put.apply(this,arguments);
     if(this.name==='records'&&key==='active'&&value.mode==='active'&&value.dirty){
      const revision=value.revision;
      this.transaction.addEventListener('complete',()=>audit.receipts.push(revision),{once:true});
     }
     return result;
    };
   });
  }
  await c.route('**/*',route=>{
   const u=new URL(route.request().url()),file=u.pathname.slice(1);
   if(u.href===cdn||file==='profile-sdk.js')return route.fulfill({contentType:'text/javascript',body:sdk});
   if(u.origin===api.origin){
    if(idb&&u.pathname==='/rest/v1/user_app_state')network.push('legacy table');
    return route.continue();
   }
   if(u.origin!==origin)return route.abort('blockedbyclient');
   if(u.pathname==='/bridge'&&(idb||profile))return route.continue();
   if(u.pathname==='/index.html')return route.continue();
   if(file==='cloud-config.js'&&!idb)return route.fulfill({contentType:'text/javascript',body:'window.MALIX_CLOUD='+JSON.stringify({url:api.origin,anonKey:anon,profileMigrationTest:profile})+';'});
   if(file==='profile-release.js'||file==='styles.css'||imports.includes(file)||(files.includes(file)&&file!=='cloud-config.js')||((idb||profile)&&file==='storage-transaction.js'))
    return route.fulfill({path:path.join(root,file),contentType:file.endsWith('.css')?'text/css':'text/javascript'});
   return route.fulfill({status:404,body:''});
  });
  p.on('requestfailed',r=>{if(new URL(r.url()).origin===api.origin)console.log('4B7 FULL transport',new URL(r.url()).pathname,r.failure()?.errorText)});
  p.on('response',r=>{if(r.url().startsWith(api.origin)&&!r.ok())console.log('4B7 FULL local status',new URL(r.url()).pathname,r.status())});
  await p.goto(origin+'/index.html');await expect(p.locator('#malixAuthGate')).toBeVisible();await expect(p.locator('main')).toBeHidden();
  if(profileDocument)return {c,p};
  await p.waitForFunction(()=>window.MalixCombinedCanonicalRecipeCatalog?.info?.breakfastExpansion>0);
  const expected=idb?['storage-transaction.js',cdn,'cloud-sync.js',...sources.filter(x=>x!==cdn&&!['cloud-config.js','cloud-sync.js'].includes(fileOf(x))).map(fileOf)]:sources.map(x=>x===cdn?cdn:fileOf(x));
  assert.deepEqual(await p.evaluate(()=>Array.from(document.scripts).filter(x=>x.src).map(x=>x.src.startsWith(location.origin+'/')?new URL(x.src).pathname.slice(1):x.src)),[...imports,...expected]);
  assert.equal(await p.evaluate(()=>typeof window.malixOpenFoodMonth),'undefined');
  assert.ok(await p.evaluate(()=>window.MalixCombinedCanonicalRecipeCatalog?.info?.breakfastExpansion>0));
  assert.deepEqual(errors,[]);
  return {c,p};
 }
 const menu=async p=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await expect(p.locator('#foodHub')).toBeVisible()};
 const go=async(p,id)=>{await menu(p);await p.locator('#foodHub [data-calm-open="'+id+'"]').click();await expect(p.locator('#'+id)).toBeVisible()};
 const list=async(p,text)=>{await go(p,'freeShoppingList');await p.locator('#freeShoppingInput').fill(text);await p.locator('#freeShoppingAdd').click();await expect(p.locator('#freeShoppingItems')).toContainText(text)};
 const history=async(p,d)=>{
  await go(p,'foodToday');await p.locator('#foodToday [data-food-history-open]').click();const field=p.locator('input[type=date][data-history-date]');
  await field.fill(d);await field.dispatchEvent('change');await expect(field).toHaveValue(d);
 };
 const checkOld=async p=>{
  await history(p,past);await expect(p.locator('#calendarDayDetail')).toContainText(old.food);
  await expect(p.locator('[data-food-reflection-form] [name=liked]')).toHaveValue('Äldre matstund');
 };
 let sourceError;
 const from=await boot(false);
 try{
  const {p,c}=from;
  await p.locator('[data-gate-email]').fill(a.email);await p.locator('[data-gate-password]').fill(password);await p.locator('[data-gate-signin]').click();
  await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
  await p.waitForFunction(()=>window.malixAccountDataReady?.(true),null,{timeout:20000});
  await p.waitForFunction(()=>window.malixEntitlement?.status==='free');
  assert.ok(await p.evaluate(()=>!!window.malixFoodStorage&&!window.malixActiveStorage&&window.MALIX_CLOUD.url==='http://127.0.0.1:54321'));
  await checkOld(p);await c.setOffline(true);await list(p,'Osynkad före flytt');
  const exported=await p.evaluate(()=>{
   const meta=JSON.parse(localStorage.getItem('malix-cloud-meta-v2')),raw={};
   for(const k of Object.keys(localStorage))if(k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1')raw[k]=localStorage.getItem(k);
   return {owner:meta.userId,marker:localStorage.getItem('malixLocalOwnerV1'),journal:localStorage.getItem('malixSnapshotJournalV1'),raw,base:meta.lastSyncedSnapshot,version:meta.lastSeenRemoteAt};
  });
  assert.equal(exported.owner,a.id);assert.equal(exported.marker,a.id);assert.equal(exported.journal,null);
  assert.deepEqual(exported.base,source);assert.deepEqual({...exported.raw,[sk]:source[sk]},source);
  assert.equal(JSON.parse(exported.raw[sk])[0].text,'Osynkad före flytt');
  assert.deepEqual((await row('user_app_state',a.id,a.token)).state,source);a.exported=exported;
  assert.deepEqual(errors,[]);pass('ordinary index, local authentication, older history and real offline FREE change captured before closing source');
 }catch(e){
  console.error('4B7 FULL source failed',e.message.slice(0,400),await from.p.evaluate(()=>({status:window.malixEntitlement?.status,ready:window.malixAccountDataReady?.(true),gate:document.querySelector('#malixAuthGate')?.innerText.slice(-190),keys:Object.keys(localStorage).filter(k=>k.startsWith('malix-'))})));
  // Continue with the seeded fixture to diagnose the target separately. Always fail the job for a source error.
  sourceError=e;
 }finally{await from.c.close()}
 await grant(a.id);
 const {c,p}=await boot(true);
 const raw=async()=> (await durable(p)).raw;
 // The SDK probes storage availability once per document. Require exact matched
 // set/remove pairs, an SDK call site, and no retained keys. No app key is exempt.
 const verifyProbes=ops=>{
  assert.equal(ops.length%2,0,JSON.stringify(ops));
  for(let i=0;i<ops.length;i+=2){
   const key=ops[i][1];assert.match(key,/^lswt-0\.\d+0\.\d+$/);
   assert.deepEqual(ops.slice(i,i+2),[['setItem',key,true],['removeItem',key,true]]);
  }
 };
 const checked=async()=>{
  const audit=await p.evaluate(()=>({writes:foodStartAudit.writes,keys:Object.keys(localStorage),reads:foodStartAudit.reads.filter(k=>/^malix-(?:meals|cooked-recipes|user-recipes-v1|recipe-favorites-v1|week-plan-v1|smart-kitchen-v1|shopping-list-v1|inventory-v1|cleaning-square-v2|inner-compass-v1|daily-compass-v2|presence-reflections-v1|presence-done-v1|self-care-v1|sleep-reflection-v1|food-)/.test(k))}));
  verifyProbes(audit.writes);assert.deepEqual(audit.keys,[]);assert.deepEqual(audit.reads,[]);verifyProbes(writes);assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 };
 const receipt=async(label,action)=>{
  const before=await durable(p),start=await p.evaluate(()=>foodStartAudit.receipts.length);
  await action();
  await expect.poll(async()=> (await durable(p)).revision,{message:label}).toBe(before.revision+1);
  await expect.poll(()=>p.evaluate(()=>foodStartAudit.receipts.length)).toBe(start+1);
  const after=await durable(p);assert.equal(after.revision,before.revision+1,label);assert.equal(after.dirty,true);return after.raw;
 };
 // Test-only fault seam: abort the next real dirty cleaning record write.
 const abortCleaning=async page=>page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;window.cleanAborted=0;
  IDBObjectStore.prototype.put=function(value,key){
   const result=put.apply(this,arguments);
   if(this.name==='records'&&key==='active'&&value.dirty){
    IDBObjectStore.prototype.put=put;window.cleanAborted++;this.transaction.abort();
   }
   return result;
  };
 });
 const failedCleaning=async(action,status,field,value)=>{
  const before=await durable(p),start=await p.evaluate(()=>foodStartAudit.receipts.length);
  await abortCleaning(p);await action();
  await expect(status).toContainText('kunde inte sparas');
  await expect(field).toHaveValue(value);
  assert.equal(await p.evaluate(()=>window.cleanAborted),1);
  assert.deepEqual(await durable(p),before);assert.equal(await p.evaluate(()=>foodStartAudit.receipts.length),start);
 };
 const answers=[];
 p.on('dialog',dlg=>{if(dlg.type()==='prompt'){const answer=answers.shift();if(!answer){errors.push('unexpected prompt');return dlg.dismiss()}return dlg.accept(answer)}if(dlg.type()==='alert')console.log('4B7 FULL alert',dlg.message().slice(0,140));return dlg.accept()});
 try{
  await autoLogin(p,a);await expect(p.locator('main')).toBeHidden();
  assert.equal(await migrateWhenIdle(p,a),'active');await expect(p.locator('main')).toBeVisible();
  assert.deepEqual(await raw(),a.exported.raw);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,a.exported.raw);
  assert.ok(await p.evaluate(()=>malixActiveStorage.ready()&&malixActiveStorage.foodPlan()==='plus'&&!window.malixFoodStorage&&!window.MALIX_CLOUD));
  await checkOld(p);await history(p,today);await go(p,'freeShoppingList');if(!sourceError)await expect(p.locator('#freeShoppingItems')).toContainText('Osynkad före flytt');
  await checked();if(!sourceError)pass('full DOM, all application modules, explicit migration to fresh IDB, exact local and cloud readback and history');
  await c.setOffline(true);await p.waitForFunction(()=>!navigator.onLine);
  const name='Syntetisk testgryta';
  await go(p,'kitchenHub');await p.locator('#kitchenHub [data-calm-open=smartKitchen]').click();
  await p.locator('#smartKitchen [data-plus-stock-form-toggle]').click();const sf=p.locator('#plusStockForm');
  await sf.locator('[name=item]').fill('Mjölk');await sf.locator('[name=kind]').selectOption('raw');await sf.locator('[name=place]').selectOption('Kyl');await sf.locator('[name=amount]').fill('1 l');
  const stocked=await receipt('stock',()=>sf.locator('button.primary').click());assert.equal(JSON.parse(stocked[kk]).stock.length,1);
  await go(p,'recipeBank');await p.locator('#recipeBank [data-user-new]').click();const form=p.locator('#userRecipeForm');
  await form.locator('[name=name]').fill(name);await form.locator('[name=ingredients]').fill('1 l mjölk');await form.locator('[name=steps]').fill('Blanda.');await form.locator('[name=servings]').fill('4');
  const created=await receipt('recipe',()=>form.locator('button[type=submit]').click()),id=JSON.parse(created[rk])[0].id;
  await p.locator('[data-user-open="'+id+'"]').click();const detail=p.locator('#recipeDetail');
  await expect(detail.locator('[data-recipe-cooked-actions]')).toHaveCount(1);
  const liked=await receipt('favorite',()=>detail.getByRole('button',{name:'Spara som favorit',exact:true}).click());
  assert.deepEqual(JSON.parse(liked[fk]).map(x=>x.recipeId),[id]);
  await go(p,'foodHelpHub');await p.locator('#foodHelpHub [data-book=favorites]').click();await expect(p.locator('#foodHelpHub .book-results')).toContainText(name);
  await go(p,'weekPlan');await p.locator('[data-week-add]').first().click();const plan=p.locator('[data-week-form]');
  await plan.locator('[name=kind]').selectOption('recipe');await plan.locator('[name=recipeId]').selectOption(id);await plan.locator('[name=servings]').fill('4');
  const planned=await receipt('plan',()=>plan.locator('button[type=submit]').click()),plans=JSON.parse(planned[wk]);
  assert.equal(plans.length,1);assert.equal(plans[0].recipeId,id);assert.equal(planned[kk],stocked[kk]);assert.equal(planned[mk],source[mk]);
  await checked();pass('PLUS stock, own recipe, favorite, inspiration and week plan in one offline session without consumption');
  await p.locator('[data-week-open="'+plans[0].id+'"]').click();answers.push('Lunch','2','Kyl');
  const cooked=await receipt('cook',()=>detail.locator('[data-recipe-cooked-actions] button.primary').click());
  const cooking=JSON.parse(cooked[ck]),meals=JSON.parse(cooked[mk]),stock=JSON.parse(cooked[kk]).stock;
  assert.equal(cooking.length,1);assert.equal(meals.length,2);assert.equal(meals[0].operationId,cooking[0].operationId);assert.deepEqual(meals[1],old);
  assert.equal(stock.length,1);const rest=stock[0];assert.equal(rest.kind,'leftover');assert.equal(rest.amount,'2 portion');assert.equal(rest.cookedOperationId,cooking[0].operationId);
  await go(p,'foodToday');await expect(p.locator('#foodTodayMeals')).toContainText(name);
  await p.locator('#foodToday [data-calm-open=foodLog]').click();await p.locator('[data-simple-meal=Middag]').click();await p.locator('#simpleFoodSearch').fill(name);
  answers.push('1 portion');await p.locator('[data-kitchen-stock-id="'+rest.id+'"]').click();
  const eaten=await receipt('meal',()=>p.locator('#mealForm button[type=submit]').click());
  assert.equal(JSON.parse(eaten[mk]).length,3);assert.equal(JSON.parse(eaten[kk]).stock[0].amount,'1 portion');assert.equal(eaten[ck],cooked[ck]);
  await history(p,today);await expect(p.locator('#calendarDayDetail')).toContainText(name);
  const ref=p.locator('[data-food-reflection-form]');await ref.locator('[name=liked]').fill('Matstund i helheten');
  let final=await receipt('reflection',()=>ref.locator('button[type=submit]').click());
  assert.equal(JSON.parse(final[day])[today].foodReflection.liked,'Matstund i helheten');assert.deepEqual(JSON.parse(final[day])[past],JSON.parse(source[day])[past]);
  assert.equal(final[wk],planned[wk]);assert.equal(final[sk],a.exported.raw[sk]);assert.equal(final[water],source[water]);assert.equal(final['malix-future-test'],source['malix-future-test']);assert.deepEqual(answers,[]);
  await checked();pass('one durable commit per action across cooking, leftover meal, overview and reflection; preserved history and untouched fields');
  await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);await checked();
  await p.reload();await p.waitForFunction(()=>window.malixActiveStorage?.ready());await expect(p.locator('main')).toBeVisible();
  assert.deepEqual(await raw(),final);await checkOld(p);await history(p,today);await expect(ref.locator('[name=liked]')).toHaveValue('Matstund i helheten');
  await go(p,'foodToday');await expect(p.locator('#foodTodayMeals article')).toHaveCount(2);await checked();
  pass('reconnect, automatic cloud receipt, full reload and current and historical navigation');
  console.log('4B7 FULL SDK probe pairs',writes.length/2);
  console.log('4B7 FULL observed legacy reads during food',JSON.stringify([...reads].sort()));
  const month=await p.evaluate(period=>window.malixMonthSnapshotBuilder.buildMonthSnapshot(period).summary.mealsCount,today.slice(0,7));
  assert.equal(month,2);
  const openMonth=async()=>{
   await p.locator('#homeButton').click();await p.locator('#home [data-open-my-month]').click();
   await expect(p.locator('#myMonth')).toBeVisible();
  };
  const count=p.locator('#myMonth .summary-card').filter({hasText:'🍽️ Mat'}).first().locator('strong');
  await openMonth();await expect(count).toHaveText('2');
  await p.locator('#myMonthSelect').selectOption('2020-03');await expect(count).toHaveText('1');
  await expect(p.locator('#savedMonthSnapshotBody')).toContainText('7');
  assert.deepEqual(await raw(),final);await checked();
  pass('G4B7-05 two actual meals, one historical meal, frozen snapshot unchanged');
  const openWater=async page=>{
   await go(page,'foodToday');const host=page.locator('#waterHost');
   if(!await host.evaluate(el=>el.open))await host.locator('summary').click();
   await expect(page.locator('#waterSummary')).toHaveText('350 ml idag');
  };
  await openWater(p);
  const popup=p.waitForEvent('popup');await p.evaluate(()=>{window.open(location.href,'_blank')});
  const tab=await popup;await tab.waitForFunction(()=>window.malixActiveStorage?.ready());await openWater(tab);
  await p.bringToFront();
  await Promise.all([p,tab].map(page=>page.waitForLoadState('networkidle')));
  await c.setOffline(true);await Promise.all([p,tab].map(page=>page.waitForFunction(()=>!navigator.onLine)));
  const before=await durable(p);
  await Promise.all([p,tab].map(page=>page.locator('#quickWaterButton').click()));
  await Promise.all([p,tab].map(page=>expect(page.locator('#waterSummary')).toHaveText('750 ml idag')));
  const concurrent=await durable(p);assert.equal(concurrent.revision,before.revision+2);assert.equal(concurrent.dirty,true);
  await p.bringToFront();
  await expect(p.locator('main')).toBeVisible();
  await expect(p.locator('#waterHost')).toBeVisible();
  if(!await p.locator('#waterHost').evaluate(el=>el.open))await p.locator('#waterHost summary').click();
  await p.locator('#waterOpen').click();
  await receipt('correction',()=>p.locator('[data-water="-200"]').click());
  await expect(p.locator('#waterSummary')).toHaveText('550 ml idag');
  await p.locator('#waterCustom input').fill('125');
  const added=await receipt('custom amount',()=>p.locator('#waterCustom button').click());
  await expect(p.locator('#waterCustomStatus')).toContainText('Mängden är sparad');
  assert.deepEqual(JSON.parse(added[water]),{[today]:675,[past]:175});assert.deepEqual({...added,[water]:final[water]},final);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);final=added;
  await expect(tab.locator('#waterSummary')).toHaveText('675 ml idag');
  // Check continuous availability on the remaining page, including a
  // periodic background-check boundary, before permitting reconnect.
  await p.evaluate(()=>{window.fullOfflineEvents=[];for(const e of ['focus','online','offline','visibilitychange'])window.addEventListener(e,()=>fullOfflineEvents.push([e,navigator.onLine]))});
  await tab.close();
  assert.deepEqual((await durable(p)).raw,final);
  const stateAfterClose=await p.evaluate(()=>({
   ready:malixActiveStorage.ready(),online:navigator.onLine,
   summary:document.querySelector('#waterSummary')?.textContent,
   events:fullOfflineEvents
  }));
  console.log('4B7 FULL offline tab closure observation',JSON.stringify(stateAfterClose));
  await expect(p.locator('main')).toBeVisible();
  await expect(p.locator('#waterSummary')).toHaveText('675 ml idag');
  assert.ok(await p.evaluate(()=>malixAccountDataReady()&&malixActiveStorage.ready()));
  await openMonth();await expect(count).toHaveText('2');
  await go(p,'foodToday');await expect(p.locator('#foodTodayMeals article')).toHaveCount(2);
  await history(p,past);await expect(p.locator('#calendarDayDetail')).toContainText(old.food);
  await p.waitForTimeout(5500);
  assert.ok(await p.evaluate(()=>malixAccountDataReady()&&malixActiveStorage.ready()));
  assert.deepEqual(await raw(),final);
  assert.equal((await durable(p)).dirty,true);
  assert.notDeepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  pass('G4B7-06 continuous offline availability after popup closure for water, month, meals and history');
  await c.setOffline(false);
  await p.waitForFunction(()=>window.malixActiveStorage?.ready(),null,{timeout:30000});
  await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  await p.reload();await p.waitForFunction(()=>window.malixActiveStorage?.ready());
  await expect(p.locator('#waterSummary')).toHaveText('675 ml idag');await checked();
  assert.deepEqual(await raw(),final);
  pass('G4B7-06 350 ml, two concurrent offline tabs, correction, custom amount, old day, sync and reload 675 ml');
  await openMonth();await expect(count).toHaveText('2');
  await c.setOffline(true);await p.waitForFunction(()=>!navigator.onLine);
  await p.locator('#monthKeep').fill('Syntetisk riktning');
  const directed=await receipt('month direction',()=>p.locator('#saveMonthDirection').click());
  await expect(p.locator('#monthDirectionStatus')).toContainText('Din riktning är sparad');
  const period=today.slice(0,7),direction='malix-month-direction-v1',snapshots='malix-reflection-snapshots-v1';
  assert.equal(JSON.parse(directed[direction])[period].keep,'Syntetisk riktning');
  assert.deepEqual({...directed,[direction]:undefined},{...final,[direction]:undefined});
  await receipt('week snapshot',()=>p.evaluate(async()=>{
   const saved=await malixReflectionSnapshots.setWeek('2020-03-02',{periodStart:'2020-03-02',days:[],extra:45});
   if(saved.extra!==45)throw Error('week receipt');
  }));
  const frozen=await receipt('month snapshot',()=>p.evaluate(async period=>{
   const saved=await malixReflectionSnapshots.setMonth(period,malixMonthSnapshotBuilder.buildMonthSnapshot(period));
   if(saved.summary.mealsCount!==2)throw Error('month receipt');
  },period));
  assert.deepEqual({...frozen,[snapshots]:directed[snapshots]},directed);
  assert.deepEqual(JSON.parse(frozen[snapshots]).months['2020-03'],JSON.parse(source[snapshots]).months['2020-03']);
  final=frozen;
  await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  await p.reload();await p.waitForFunction(()=>window.malixActiveStorage?.ready());await openMonth();
  await expect(p.locator('#monthKeep')).toHaveValue('Syntetisk riktning');
  assert.deepEqual(await p.evaluate(()=>malixReflectionSnapshots.readAll()),JSON.parse(final[snapshots]));
  assert.equal(await p.evaluate(()=>malixReflectionSnapshots.getWeek('2020-03-02').extra),45);
  await expect(p.locator('#savedMonthSnapshotBody .summary-card').filter({hasText:'🍽️ Mat'}).locator('strong')).toHaveText('2');
  await checked();
  pass('shared week and month snapshots, historical preservation, month direction, offline save and confirmed reload');
  const openClean=async(page,id)=>{await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=homeHub]').click();await page.locator('#homeHub [data-calm-open="'+id+'"]').click();await expect(page.locator('#'+id)).toBeVisible()};
  await openClean(p,'cleaningStructure');
  await p.locator('#cleaningStructure summary').filter({hasText:'Mina rum och listor'}).click();
  await c.setOffline(true);
  await p.locator('#newRoomName').fill('Syntetiskt rum');
  await failedCleaning(()=>p.locator('#addRoom').click(),p.locator('#cleaningStructure [data-clean-safe-status]'),p.locator('#newRoomName'),'Syntetiskt rum');
  let cleanRaw=await receipt('clean room',()=>p.locator('#addRoom').click());
  assert.ok(JSON.parse(cleanRaw[clean]).rooms['Syntetiskt rum']);
  await expect(p.locator('#cleaningStructure')).toContainText('Syntetiskt rum');
  await openClean(p,'cleaningToday');
  await p.locator('#todayCleaningTask').fill('Syntetisk dagsuppgift');
  await failedCleaning(()=>p.locator('#addTodayCleaningTask').click(),p.locator('#cleaningToday [data-clean-safe-status]'),p.locator('#todayCleaningTask'),'Syntetisk dagsuppgift');
  cleanRaw=await receipt('clean daily task',()=>p.locator('#addTodayCleaningTask').click());
  assert.equal(JSON.parse(cleanRaw[clean]).dailyTasks[today][0].text,'Syntetisk dagsuppgift');
  await expect(p.locator('#cleaningToday')).toContainText('Syntetisk dagsuppgift');
  cleanRaw=await receipt('clean daily done',()=>p.locator('[data-daily-clean-check]').first().check());
  await openClean(p,'cleaningStep');await p.locator('[data-support-room="K%C3%B6k"]').click();
  cleanRaw=await receipt('clean step',()=>p.locator('[data-step-done]').click());
  await expect(p.locator('#cleaningStep')).toContainText('Hur är det nu?');
  const currentClean=JSON.parse(cleanRaw[clean]);
  assert.equal(currentClean.done[today]['Kök::Torka bord'],true);
  for(const field of ['done','dailyTasks','reflections','activityLog'])assert.deepEqual(currentClean[field][past],oldClean[field][past]);
  assert.deepEqual(currentClean.futureField,oldClean.futureField);assert.deepEqual(currentClean.rooms['Kök'],oldClean.rooms['Kök']);
  await openClean(p,'cleaningStructure');
  await p.locator('#cleaningStructure summary').filter({hasText:'Min städhistorik'}).click();
  await expect(p.locator('#cleanHistory')).toContainText('Äldre fri registrering');
  await expect(p.locator('#cleanHistory')).toContainText('Äldre text');
  await p.locator('#cleanHistory [data-clean-other-history] summary').first().click();
  await p.locator('#cleanHistory [data-clean-history-edit="'+past+'"][data-clean-history-kind="legacy"]').click();
  const cleaningEdit=p.locator('#cleanHistory [data-clean-history-edit-form]');
  await cleaningEdit.locator('[name=note]').fill('Korrigerad historisk text');
  await failedCleaning(()=>cleaningEdit.locator('button[type=submit]').click(),cleaningEdit.locator('[data-clean-history-status]'),cleaningEdit.locator('[name=note]'),'Korrigerad historisk text');
  cleanRaw=await receipt('clean historical reflection',()=>cleaningEdit.locator('button[type=submit]').click());
  assert.equal(JSON.parse(cleanRaw[clean]).reflections[past].note,'Korrigerad historisk text');
  assert.equal(JSON.parse(cleanRaw[clean]).reflections[past].extraUnknown,22);
  await checked();
  final=cleanRaw;
  await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  await p.reload();await p.waitForFunction(()=>window.malixActiveStorage?.ready());await openClean(p,'cleaningToday');
  await expect(p.locator('#cleaningToday')).toContainText('Syntetisk dagsuppgift');
  await expect(p.locator('[data-daily-clean-check]').first()).toBeChecked();
  pass('cleaning PLUS structure and FREE daily and step, historical categories and unknown fields, offline receipts, synced reload');
  assert.equal(JSON.parse((await raw())[clean]).reflections[past].note,'Korrigerad historisk text');
  assert.equal(JSON.parse((await raw())[clean]).dailyTasks[today].filter(x=>x.text==='Syntetisk dagsuppgift').length,1);
  pass('CLEAN-IDB-01 real aborted writes in room, daily and historical UI, exact rollback, retained drafts, one retry each, synchronized reload');
  const cleanPopup=p.waitForEvent('popup');await p.evaluate(()=>window.open(location.href,'_blank'));const cleanTab=await cleanPopup;
  await cleanTab.waitForFunction(()=>window.malixActiveStorage?.ready());await openClean(cleanTab,'cleaningToday');
  await Promise.all([p,cleanTab].map(page=>page.waitForLoadState('networkidle')));
  await c.setOffline(true);
  await Promise.all([p,cleanTab].map((page,i)=>page.evaluate(({key,date,i})=>{
    const token=malixActiveStorage.capture(key),next=JSON.parse(token.raw);
    next.dailyTasks[date].push({id:'simultaneous-'+i,text:'Samtidig städuppgift '+i});
    window.cleanCommand={token,encoded:JSON.stringify(next),date,key};
  },{key:clean,date:today,i})));
  const concurrentClean=await Promise.all([p,cleanTab].map(page=>page.evaluate(async()=>{
    const command=window.cleanCommand;delete window.cleanCommand;
    try{await malixActiveStorage.saveCleaning(command.encoded,command.token,'daily',command.date);return 'saved'}catch(e){return e.code}
  })));
  assert.equal(concurrentClean.filter(x=>x==='saved').length,1);assert.equal(concurrentClean.filter(x=>x==='stale').length,1);
  await expect.poll(async()=>JSON.parse((await raw())[clean]).dailyTasks[today].length).toBe(2);
  await cleanTab.close();await expect(p.locator('#cleaningToday')).toContainText('Samtidig städuppgift');
  final=await raw();await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  pass('cleaning two tabs offline reject stale whole record, preserve winning entry and active account after tab closure');
  // Revoke PLUS on the server while the genuine structure editor holds a draft.
  await openClean(p,'cleaningStructure');
  await p.locator('#cleaningStructure summary').filter({hasText:'Mina rum och listor'}).click();
  await p.locator('#newRoomName').fill('Inte tillåtet rum');
  const beforeRevoke=await raw();
  await revoke(a.id);await p.locator('#addRoom').click();
  await expect(p.locator('#cleaningStructure')).toContainText('kräver PLUS');
  assert.deepEqual(await raw(),beforeRevoke);
  await expect.poll(()=>p.evaluate(()=>malixActiveStorage.foodPlan())).toBe('free');
  await c.setOffline(true);await openClean(p,'cleaningToday');
  await p.locator('#todayCleaningTask').fill('FREE under avslutad PLUS');
  final=await receipt('FREE during revoked PLUS',()=>p.locator('#addTodayCleaningTask').click());
  assert.deepEqual(JSON.parse(final[clean]).rooms,JSON.parse(beforeRevoke[clean]).rooms);
  await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  await grant(a.id);await call(p,'refreshKitchenPlan');
  await openClean(p,'cleaningStructure');await expect(p.locator('#cleaningStructure')).toContainText('Syntetiskt rum');
  assert.ok(!JSON.parse((await raw())[clean]).rooms['Inte tillåtet rum']);
  pass('CLEAN-IDB-02 real server entitlement revoked during structure draft, exact unchanged storage, FREE write, reactivated PLUS retains rooms');
  // A distinct browser context, different real session, same synthetic account.
  const secondDevice=await boot(true);
  try{
   const dp=secondDevice.p,dc=secondDevice.c;
   await autoLogin(dp,a);await dp.waitForFunction(()=>window.malixActiveStorage?.ready());
   const deviceBase=await raw();assert.deepEqual((await durable(dp)).raw,deviceBase);
   const idA=await p.evaluate(()=>malixTransactionalCloud.identity()),idB=await dp.evaluate(()=>malixTransactionalCloud.identity());
   assert.equal(idA.owner,idB.owner);assert.notEqual(idA.session,idB.session);
   await Promise.all([p,dp].map(page=>openClean(page,'cleaningToday')));
   await Promise.all([c,dc].map(ctx=>ctx.setOffline(true)));
   for(const [page,label] of [[p,'Enhet A städning'],[dp,'Enhet B städning']]){
    await page.locator('#todayCleaningTask').fill(label);await page.locator('#addTodayCleaningTask').click();await expect(page.locator('#cleaningToday')).toContainText(label);
   }
   await expect.poll(async()=>JSON.parse((await durable(dp)).raw[clean]).dailyTasks[today].some(x=>x.text==='Enhet B städning')).toBe(true);
   const firstData=await raw(),secondData=(await durable(dp)).raw;
   assert.notEqual(firstData[clean],secondData[clean]);
   await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
   assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,firstData);
   await dc.setOffline(false);
   const savedConflict=()=>call(dp,'conflicts');
   await expect.poll(async()=> (await savedConflict()).some(x=>x.local[clean]===secondData[clean]&&x.remote[clean]===firstData[clean]&&x.base[clean]===deviceBase[clean]),{timeout:20000}).toBe(true);
   const archives=await savedConflict();assert.deepEqual((await durable(dp)).raw,secondData);
   await dp.reload();await dp.waitForFunction(()=>window.malixActiveStorage?.ready());
   assert.ok((await savedConflict()).some(x=>archives.some(y=>y.id===x.id)));
   assert.deepEqual((await durable(dp)).raw,secondData);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,firstData);
   final=firstData;
   pass('CLEAN-IDB-03 separate browser contexts with independent sessions preserve exact divergent cleaning versions and durable conflict archive after reload');
  }finally{await secondDevice.c.close()}

  const openCompass=async page=>{
   await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=careHub]').click();
   await page.locator('#careHub [data-calm-open=compassHub]').click();
   await page.locator('#compassHub [data-compass-open=compassReflect]').click();
   await expect(page.locator('#compassReflect')).toBeVisible();
  };
  const compassList=page=>page.locator('#compassTodayList');
  const expandCompass=async page=>{
   const details=page.locator('#compassReflect details.panel').filter({has:page.locator('#compassTodayList')}).first();
   if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
  };
  await openCompass(p);await expandCompass(p);
  await expect(compassList(p)).toContainText('Syntetisk tidigare avstämning');
  await c.setOffline(true);
  await p.locator('#compassWhy').fill('Syntetisk blå avstämning');await p.locator('#compassCircle').selectOption('blue');
  const beforeCompassAbort=await durable(p),beforeCompassReceipts=await p.evaluate(()=>foodStartAudit.receipts.length);
  await abortCleaning(p);await p.locator('#saveCompass').click();
  await expect(p.locator('#compassStatus')).toContainText('kunde inte sparas');await expect(p.locator('#compassWhy')).toHaveValue('Syntetisk blå avstämning');
  assert.equal(await p.evaluate(()=>window.cleanAborted),1);assert.deepEqual(await durable(p),beforeCompassAbort);
  assert.equal(await p.evaluate(()=>foodStartAudit.receipts.length),beforeCompassReceipts);
  let compassRaw=await receipt('compass retry',()=>p.locator('#saveCompass').click());
  await expect(compassList(p)).toContainText('Syntetisk blå avstämning');
  for(const [color,label] of [['red','Syntetisk röd avstämning'],['','Syntetisk utan färg']]){
   await p.locator('#compassWhy').fill(label);await p.locator('#compassCircle').selectOption(color);
   compassRaw=await receipt('compass '+color,()=>p.locator('#saveCompass').click());
   await expect(compassList(p)).toContainText(label);
  }
  let entries=JSON.parse(compassRaw[compass])[today];
  assert.deepEqual(entries.map(x=>x.circle),['green','blue','red','']);
  const legacy=entries[0].id,blue=entries[1].id,unselected=entries[3].id;
  assert.equal(entries[0].unknown,17);assert.equal(entries[0].systemReflection.extra,31);
  const entryCard=(page,id)=>compassList(page).locator('details').filter({has:page.locator('[data-compass-edit="'+id+'"]')});
  await entryCard(p,legacy).locator('summary').click();await p.locator('[data-compass-edit="'+legacy+'"]').click();
  await p.locator('#compassNeed').fill('Syntetiskt behov');
  compassRaw=await receipt('compass edit',()=>p.locator('#saveCompass').click());
  assert.equal(JSON.parse(compassRaw[compass])[today][0].unknown,17);
  await entryCard(p,legacy).locator('summary').click();await p.locator('[data-compass-deepen="'+legacy+'"]').click();
  await p.locator('#compassDeeper').fill('Syntetisk fördjupning');
  compassRaw=await receipt('compass depth',()=>p.locator('#saveCompassDepth').click());
  assert.equal(JSON.parse(compassRaw[compass])[today][0].systemReflection.extra,31);
  await p.locator('#dailyCompassNoticedToday').fill('Dagens syntetiska iakttagelse');
  await p.locator('#dailyCompassTakeWithMe').fill('Dagens syntetiska text');
  compassRaw=await receipt('compass daily',()=>p.locator('#saveDailyCompassReflection').click());
  assert.equal(JSON.parse(compassRaw[compassDaily])[today].unknown,77);
  await entryCard(p,unselected).locator('summary').click();
  compassRaw=await receipt('compass remove',()=>p.locator('[data-compass-delete="'+unselected+'"]').click());
  entries=JSON.parse(compassRaw[compass])[today];assert.equal(entries.length,3);assert.ok(entries.some(x=>x.id===blue));
  assert.deepEqual(JSON.parse(compassRaw[compass])[past],oldCompass);
  assert.deepEqual(JSON.parse(compassRaw[compassDaily])[past],oldDailyCompass);
  assert.deepEqual(await p.evaluate(date=>malixWeekSnapshotBuilder.buildWeekSnapshot(date).days.find(x=>x.date===date).compassCounts,today),{green:1,blue:1,red:1});
  await checked();
  final=compassRaw;await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  await p.reload();await p.waitForFunction(()=>window.malixActiveStorage?.ready());await openCompass(p);await expandCompass(p);
  await expect(compassList(p)).toContainText('Syntetisk fördjupning');
  await expect(p.locator('#dailyCompassTakeWithMe')).toHaveValue('Dagens syntetiska text');
  pass('COMPASS-IDB-01 real UI, optional circle, three colors, edit/deepen/delete, daily reflection, aborted write and retained text, historical fields, offline receipts and synced reload');
  // Historical reflection UI is already an authoritative reader.
  await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=dayHub]').click();await p.locator('#dayHub [data-calm-open=reflectionOverview]').click();
  await p.locator('#reflectionPickDay').fill(past);await p.locator('#reflectionPickDay').dispatchEvent('change');
  await expect(p.locator('#reflectionDay')).toContainText('Äldre kompassreflektion');
  await openMonth();await p.locator('#myMonthSelect').selectOption('2020-03');
  await expect(p.locator('#myMonth .summary-card').filter({hasText:'🧭 Kompassen'}).first().locator('strong')).toHaveText('1');
  await openCompass(p);await expandCompass(p);
  const compassPopup=p.waitForEvent('popup');await p.evaluate(()=>window.open(location.href,'_blank'));const compassTab=await compassPopup;
  await compassTab.waitForFunction(()=>window.malixActiveStorage?.ready());await openCompass(compassTab);
  await Promise.all([p,compassTab].map(page=>page.waitForLoadState('networkidle')));
  await c.setOffline(true);
  await compassTab.locator('#compassWhy').fill('Osparad andra fliken');
  await p.locator('#compassWhy').fill('Samtidig första fliken');
  final=await receipt('compass first tab',()=>p.locator('#saveCompass').click());
  await expect(compassTab.locator('#compassStatus')).toContainText('har ändrats');
  await compassTab.locator('#saveCompass').click();await expect(compassTab.locator('#compassWhy')).toHaveValue('Osparad andra fliken');
  assert.deepEqual((await durable(compassTab)).raw,final);
  await compassTab.close();await expect(compassList(p)).toContainText('Samtidig första fliken');
  await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  pass('COMPASS-IDB-02 authoritative day/month history and stale tab draft retained without overwrite, offline tab closure and sync');
  // True separate contexts with distinct verified sessions. Same entry
  // edited differently: use the existing durable conflict archive.
  const compassDevice=await boot(true);
  try{
   const dp=compassDevice.p,dc=compassDevice.c;await autoLogin(dp,a);await dp.waitForFunction(()=>window.malixActiveStorage?.ready());
   const base=await raw();assert.deepEqual((await durable(dp)).raw,base);
   assert.notEqual(await p.evaluate(()=>malixTransactionalCloud.identity().session),await dp.evaluate(()=>malixTransactionalCloud.identity().session));
   await Promise.all([p,dp].map(page=>openCompass(page)));await Promise.all([p,dp].map(page=>expandCompass(page)));
   await Promise.all([c,dc].map(ctx=>ctx.setOffline(true)));
   for(const [page,label] of [[p,'Kompass enhet A'],[dp,'Kompass enhet B']]){
    await entryCard(page,blue).locator('summary').click();await page.locator('[data-compass-edit="'+blue+'"]').click();
    await page.locator('#compassWhy').fill(label);await page.locator('#saveCompass').click();await expect(compassList(page)).toContainText(label);
   }
   const first=await raw(),second=(await durable(dp)).raw;assert.notEqual(first[compass],second[compass]);
   await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
   await dc.setOffline(false);
   const archives=()=>call(dp,'conflicts');
   await expect.poll(async()=> (await archives()).some(x=>x.local[compass]===second[compass]&&x.remote[compass]===first[compass]&&x.base[compass]===base[compass]),{timeout:20000}).toBe(true);
   assert.deepEqual((await durable(dp)).raw,second);
   await dp.reload();await dp.waitForFunction(()=>window.malixActiveStorage?.ready());
   assert.ok((await archives()).some(x=>x.local[compass]===second[compass]&&x.remote[compass]===first[compass]));
   assert.deepEqual((await durable(dp)).raw,second);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,first);
   await openCompass(dp);await dp.locator('#compassWhy').fill('Osparad kompass i inaktiv session');
   await call(dp,'suspend');await expect(dp.locator('#compassWhy')).toHaveValue('');await expect(compassList(dp)).toBeEmpty();
   final=first;
  }finally{await compassDevice.c.close()}
  await openCompass(p);await p.locator('#compassWhy').fill('Osparad privat kompasstext');
  pass('COMPASS-IDB-03 independent same-account sessions preserve competing compass edit versions and conflict after reload');
  const openPresence=async page=>{
   await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=careHub]').click();
   await page.locator('#careHub [data-care=careRecoverHub]').click();
   await page.locator('#careRecoverHub [data-care=carePresence]').click();await expect(page.locator('#carePresence')).toBeVisible();
  };
  const names=['Känn steget','Känn kroppen','Tre andetag','Vad hör du?','Ute en minut','Här är jag'];
  const choice=(page,index)=>page.locator('#carePresence [data-presence="'+index+'"]');
  const historyBox=page=>page.locator('#presenceHistory');
  const priorPresence=await raw();
  await openPresence(p);await expect(historyBox(p)).toContainText('Äldre närvarotext');
  assert.deepEqual(await raw(),priorPresence);
  await c.setOffline(true);
  const beforeFailedDone=await durable(p);
  await abortCleaning(p);await choice(p,0).click();
  await expect(p.locator('#presenceStatus')).toContainText('Övningen kunde inte registreras');
  await expect(p.locator('#savePresence')).toBeEnabled();
  assert.equal(await p.evaluate(()=>window.cleanAborted),1);assert.deepEqual(await durable(p),beforeFailedDone);
  for(let i=0;i<names.length;i++){
   const selected=await receipt('presence selection '+i,()=>choice(p,i).click());
   await expect(p.locator('#presenceExercise h3').first()).toHaveText(names[i]);
   await expect(p.locator('#savePresence')).toBeEnabled();
   const done=JSON.parse(selected[presenceDone]);
   assert.equal(done[0].exercise,names[i]);assert.equal(done.length,i+2);
   assert.deepEqual(done.at(-1),oldPresenceDone);assert.equal(selected[presence],priorPresence[presence]);
  }
  await p.locator('#presenceNotice').fill('Syntetisk närvaro');await p.locator('#presenceFeeling').fill('Syntetisk känsla');
  await p.locator('#presenceExercise [data-feel="Ungefär samma"]').click();
  await failedCleaning(()=>p.locator('#savePresence').click(),p.locator('#presenceStatus'),p.locator('#presenceNotice'),'Syntetisk närvaro');
  await expect(p.locator('#presenceFeeling')).toHaveValue('Syntetisk känsla');
  let presenceRaw=await receipt('presence retry',()=>p.locator('#savePresence').click());
  await expect(p.locator('#presenceStatus')).toContainText('Reflektionen är sparad');
  await expect(p.locator('#savePresence')).toBeDisabled();
  const addedPresence=JSON.parse(presenceRaw[presence])[0];
  assert.equal(addedPresence.exercise,'Här är jag');assert.equal(addedPresence.feel,'Ungefär samma');assert.equal(addedPresence.feeling,'Syntetisk känsla');
  assert.deepEqual(JSON.parse(presenceRaw[presence]).slice(1),[removePresence,oldPresence]);
  assert.equal(JSON.parse(presenceRaw[presenceDone]).length,7);
  // A completely optional reflection may be saved without any answer.
  await receipt('presence optional selection',()=>choice(p,0).click());await expect(p.locator('#savePresence')).toBeEnabled();
  presenceRaw=await receipt('presence blank reflection',()=>p.locator('#savePresence').click());
  assert.deepEqual(Object.fromEntries(['feel','notice','feeling'].map(k=>[k,JSON.parse(presenceRaw[presence])[0][k]])),{feel:'',notice:'',feeling:''});
  await expect(p.locator('#savePresence')).toBeDisabled();
  await p.locator('#presenceHistoryMonth').selectOption('2020-03');
  const deleteOld=p.locator('#presenceHistory > div').filter({hasText:'Äldre separat post'}).locator('[data-presence-delete-index]');
  const beforeDelete=await durable(p),beforeDeleteReceipts=await p.evaluate(()=>foodStartAudit.receipts.length);
  await abortCleaning(p);await deleteOld.click();
  await expect(p.locator('[data-presence-history-status]')).toContainText('kunde inte sparas');
  assert.equal(await p.evaluate(()=>window.cleanAborted),1);assert.deepEqual(await durable(p),beforeDelete);assert.equal(await p.evaluate(()=>foodStartAudit.receipts.length),beforeDeleteReceipts);
  presenceRaw=await receipt('presence historical deletion retry',()=>deleteOld.click());
  assert.deepEqual(JSON.parse(presenceRaw[presence]).filter(x=>x.date.startsWith(past)),[oldPresence]);
  assert.equal(presenceRaw[presenceDone],beforeDelete.raw[presenceDone]);
  assert.equal(await p.evaluate(date=>malixWeekSnapshotBuilder.buildWeekSnapshot(date).days.find(x=>x.date===date).presenceCount,today),6);
  await checked();
  final=presenceRaw;await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  await p.reload();await p.waitForFunction(()=>window.malixActiveStorage?.ready());await openPresence(p);
  await expect(historyBox(p)).toContainText('Syntetisk närvaro');
  await p.locator('#presenceHistoryMonth').selectOption('2020-03');await expect(historyBox(p)).toContainText('Äldre närvarotext');await expect(historyBox(p)).not.toContainText('Äldre separat post');
  await openMonth();await p.locator('#myMonthSelect').selectOption('2020-03');
  await expect(p.locator('#myMonth .summary-card').filter({hasText:'🌿 Omsorg'}).first().locator('strong')).toHaveText('1');
  pass('PRESENCE-IDB-01 all six actual exercises and distinct selection/reflection writes, optional blank, real aborted add/delete, retained text, exact historical fields, offline sync and reload');
  // Simultaneous appends commute in the same verified session.
  await openPresence(p);
  const presenceEvent=p.waitForEvent('popup');await p.evaluate(()=>window.open(location.href,'_blank'));const presenceTab=await presenceEvent;
  await presenceTab.waitForFunction(()=>window.malixActiveStorage?.ready());await openPresence(presenceTab);
  await Promise.all([p,presenceTab].map(page=>page.waitForLoadState('networkidle')));
  await c.setOffline(true);
  let tabBefore=await durable(p);
  await Promise.all([p,presenceTab].map((page,i)=>choice(page,i+1).click()));
  await Promise.all([p,presenceTab].map(page=>expect(page.locator('#savePresence')).toBeEnabled()));
  await expect.poll(async()=> (await durable(p)).revision).toBe(tabBefore.revision+2);
  assert.equal(JSON.parse((await raw())[presenceDone]).length,JSON.parse(tabBefore.raw[presenceDone]).length+2);
  await Promise.all([p,presenceTab].map((page,i)=>page.locator('#presenceNotice').fill('Samtidig närvaro '+i)));
  tabBefore=await durable(p);
  await Promise.all([p,presenceTab].map(page=>page.locator('#savePresence').click()));
  await Promise.all([p,presenceTab].map(page=>expect(page.locator('#presenceStatus')).toContainText('Reflektionen är sparad')));
  await expect.poll(async()=> (await durable(p)).revision).toBe(tabBefore.revision+2);
  final=await raw();const both=JSON.parse(final[presence]);assert.ok(both.some(x=>x.notice==='Samtidig närvaro 0')&&both.some(x=>x.notice==='Samtidig närvaro 1'));
  assert.equal(both.length,JSON.parse(tabBefore.raw[presence]).length+2);
  await presenceTab.close();
  await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  pass('PRESENCE-IDB-02 concurrent actual selections and reflection appends from two tabs, exact two receipts each, no lost entries');
  // Both independent contexts change the selection and reflection keys.
  const presenceDevice=await boot(true);
  try{
   const dp=presenceDevice.p,dc=presenceDevice.c;await autoLogin(dp,a);await dp.waitForFunction(()=>window.malixActiveStorage?.ready());
   const base=await raw();assert.deepEqual((await durable(dp)).raw,base);
   assert.notEqual(await p.evaluate(()=>malixTransactionalCloud.identity().session),await dp.evaluate(()=>malixTransactionalCloud.identity().session));
   await Promise.all([p,dp].map(page=>openPresence(page)));
   await Promise.all([c,dc].map(ctx=>ctx.setOffline(true)));
   for(const [page,i,label] of [[p,3,'Närvaro enhet A'],[dp,4,'Närvaro enhet B']]){
    await choice(page,i).click();await expect(page.locator('#savePresence')).toBeEnabled();
    await page.locator('#presenceNotice').fill(label);await page.locator('#savePresence').click();
    await expect(page.locator('#presenceStatus')).toContainText('Reflektionen är sparad');
   }
   const first=await raw(),second=(await durable(dp)).raw;
   assert.notEqual(first[presence],second[presence]);assert.notEqual(first[presenceDone],second[presenceDone]);
   await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
   await dc.setOffline(false);
   const archive=()=>call(dp,'conflicts'),matches=x=>[presence,presenceDone].every(k=>x.local[k]===second[k]&&x.remote[k]===first[k]&&x.base[k]===base[k]);
   await expect.poll(async()=> (await archive()).some(matches),{timeout:20000}).toBe(true);
   assert.deepEqual((await durable(dp)).raw,second);
   await dp.reload();await dp.waitForFunction(()=>window.malixActiveStorage?.ready());assert.ok((await archive()).some(matches));
   assert.deepEqual((await durable(dp)).raw,second);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,first);
   final=first;
   await openPresence(dp);await call(dp,'suspend');await expect(historyBox(dp)).not.toContainText('Närvaro enhet B');await expect(dp.locator('#presenceNotice')).toHaveCount(0);
  }finally{await presenceDevice.c.close()}
  pass('PRESENCE-IDB-03 independent browser sessions preserve both exact divergent presence keys and durable conflict after reload and suspension');
  const openCare=async(page,id)=>{
   const parent=['careTraining','careEveryday'].includes(id)?'careMoveHub':['careAir','careQuiet'].includes(id)?'careRecoverHub':'careMindHub';
   await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=careHub]').click();
   await page.locator('#careHub [data-care='+parent+']').click();await page.locator('#'+parent+' [data-care='+id+']').click();await expect(page.locator('#'+id)).toBeVisible();
  };
  const careStatus=(page,id)=>page.locator('#'+id+' [data-care-status]');
  const careSave=(page,id)=>page.locator('#'+id+' [data-save-activity]');
  const careInput=(page,id)=>page.locator('#'+id+'Other');
  const careList=async page=>JSON.parse((await durable(page)).raw[care]||'[]');
  await c.setOffline(true);
  for(const [id,label] of [['careEveryday','Syntetisk vardagsrörelse'],['careAir','Syntetisk frisk luft'],['careQuiet','Syntetisk stilla stund']]){
   await openCare(p,id);await careInput(p,id).fill(label);
   if(id==='careEveryday')await failedCleaning(()=>careSave(p,id).click(),careStatus(p,id),careInput(p,id),label);
   await receipt('care '+id,()=>careSave(p,id).click());await expect(careStatus(p,id)).toContainText('Sparat');await expect(careInput(p,id)).toHaveValue('');
   assert.equal((await careList(p))[0].text,label);
  }
  await openCare(p,'careKind');await expect(p.locator('#kindHistory')).toContainText('Äldre separat tanke');
  await p.locator('#kindFriend').fill('Syntetiska ord till en vän');await p.locator('#kindMe').fill('Syntetisk mjuk tanke');
  await failedCleaning(()=>p.locator('#saveKind').click(),careStatus(p,'careKind'),p.locator('#kindMe'),'Syntetisk mjuk tanke');
  await expect(p.locator('#kindFriend')).toHaveValue('Syntetiska ord till en vän');
  await receipt('kind retry',()=>p.locator('#saveKind').click());await expect(p.locator('#kindHistory')).toContainText('Syntetisk mjuk tanke');
  await openCare(p,'careReflection');await p.locator('#careTake').fill('Syntetiskt eget ord');
  await failedCleaning(()=>p.locator('#saveCareReflection').click(),careStatus(p,'careReflection'),p.locator('#careTake'),'Syntetiskt eget ord');
  await receipt('optional care reflection',()=>p.locator('#saveCareReflection').click());
  await expect(careStatus(p,'careReflection')).toContainText('Reflektionen är sparad');
  assert.equal((await careList(p))[0].text,'');assert.equal((await careList(p))[0].extra,' · Syntetiskt eget ord');
  await openCare(p,'careTraining');await p.locator('#careTrainingOther').fill('Syntetisk ny träning');await p.locator('#trainingHours').fill('1');await p.locator('#trainingMinutes').fill('15');
  await p.locator('#trainingDistance').fill('2.5');await p.locator('#trainingUnit').selectOption('km');
  await failedCleaning(()=>p.locator('#saveTraining').click(),careStatus(p,'careTraining'),p.locator('#careTrainingOther'),'Syntetisk ny träning');
  await receipt('training retry',()=>p.locator('#saveTraining').click());await expect(careStatus(p,'careTraining')).toContainText('Sparat');
  assert.equal((await careList(p))[0].minutes,75);assert.equal((await careList(p))[0].distance,2.5);assert.equal((await careList(p))[0].feeling,'');
  await p.locator('#trainingHistoryDetails summary').click();await p.locator('#trainingHistory [data-training-edit="16001"]').click();
  await expect(p.locator('#trainingMinutes')).toHaveValue('35');await expect(p.locator('#trainingDistance')).toHaveValue('2');await expect(p.locator('#trainingFeeling')).toHaveValue('Skönt');
  await p.locator('#careTrainingOther').fill('Syntetisk ändrad äldre träning');
  await failedCleaning(()=>p.locator('#saveTraining').click(),careStatus(p,'careTraining'),p.locator('#careTrainingOther'),'Syntetisk ändrad äldre träning');
  await receipt('historical training edit retry',()=>p.locator('#saveTraining').click());await expect(careStatus(p,'careTraining')).toContainText('Ändringen är sparad');
  assert.deepEqual((await careList(p)).find(x=>x.id===16001),{...oldTraining,text:'Syntetisk ändrad äldre träning',minutes:35,distance:2,unit:'km',feeling:'Skönt'});
  await openCare(p,'careKind');const careDelete=p.locator('#kindHistory [data-kind-delete="16002"]');
  const beforeCareDelete=await durable(p);await abortCleaning(p);await careDelete.click();await expect(careStatus(p,'careKind')).toContainText('kunde inte sparas');assert.deepEqual(await durable(p),beforeCareDelete);
  await receipt('kind deletion retry',()=>careDelete.click());await expect(careDelete).toHaveCount(0);
  assert.deepEqual((await careList(p)).find(x=>x.text===oldCare.text),oldCare);
  await checked();
  final=await raw();await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  await p.reload();await p.waitForFunction(()=>window.malixActiveStorage?.ready());await openCare(p,'careReflection');await expect(p.locator('#careHistory')).toContainText('Syntetiskt eget ord');await expect(p.locator('#careHistory')).toContainText(oldCare.text);
  await openMonth();await p.locator('#myMonthSelect').selectOption('2020-04');await expect(p.locator('#myMonth .summary-card').filter({hasText:'🌿 Omsorg'}).first().locator('strong')).toHaveText('2');
  pass('CARE-IDB-01 all actual care forms, optional answers, aborted add/edit/delete, exact legacy date and fields, offline sync, reload and month history');
  await openCare(p,'careQuiet');
  const carePopup=p.waitForEvent('popup');await p.evaluate(()=>window.open(location.href,'_blank'));const careTab=await carePopup;
  await careTab.waitForFunction(()=>window.malixActiveStorage?.ready());await openCare(careTab,'careQuiet');
  await Promise.all([p,careTab].map(page=>page.waitForLoadState('networkidle')));
  await c.setOffline(true);
  const careTabBase=await durable(p);
  await Promise.all([p,careTab].map((page,i)=>careInput(page,'careQuiet').fill('Samtidig egenomsorg '+i)));
  await Promise.all([p,careTab].map(page=>careSave(page,'careQuiet').click()));
  await Promise.all([p,careTab].map(page=>expect(careStatus(page,'careQuiet')).toContainText('Sparat')));
  await expect.poll(async()=> (await durable(p)).revision).toBe(careTabBase.revision+2);
  assert.equal((await careList(p)).length,JSON.parse(careTabBase.raw[care]).length+2);
  assert.ok([0,1].every(i=>JSON.parse((careTabBase.raw[care])).every(x=>x.text!=='Samtidig egenomsorg '+i)));
  assert.equal((await careList(p)).filter(x=>x.text.startsWith('Samtidig egenomsorg ')).length,2);
  await openCare(p,'careTraining');await p.locator('#trainingHistoryDetails summary').click();await p.locator('#trainingHistory [data-training-edit="16001"]').click();await p.locator('#careTrainingOther').fill('Inaktuell egenomsorg');
  await openCare(careTab,'careTraining');await careTab.locator('#trainingHistoryDetails summary').click();await careTab.locator('#trainingHistory [data-training-edit="16001"]').click();await careTab.locator('#careTrainingOther').fill('Vinnande egenomsorg');await careTab.locator('#saveTraining').click();await expect(careStatus(careTab,'careTraining')).toContainText('Ändringen är sparad');
  await expect.poll(async()=> (await careList(p)).find(x=>x.id===16001).text).toBe('Vinnande egenomsorg');
  const staleCare=await durable(p);await p.locator('#saveTraining').click();await expect(careStatus(p,'careTraining')).toContainText('ändrats');await expect(p.locator('#careTrainingOther')).toHaveValue('Inaktuell egenomsorg');assert.deepEqual(await durable(p),staleCare);
  await careTab.close();await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);final=await raw();
  pass('CARE-IDB-02 concurrent actual append from two tabs, exact two receipts and stale edit retains draft without overwrite');
  const careDevice=await boot(true);
  try{
   const dp=careDevice.p,dc=careDevice.c;await autoLogin(dp,a);await dp.waitForFunction(()=>window.malixActiveStorage?.ready());
   const base=await raw();assert.deepEqual((await durable(dp)).raw,base);assert.notEqual(await p.evaluate(()=>malixTransactionalCloud.identity().session),await dp.evaluate(()=>malixTransactionalCloud.identity().session));
   await Promise.all([p,dp].map(page=>openCare(page,'careTraining')));
   if(!await p.locator('#trainingHistoryDetails').evaluate(el=>el.open))await p.locator('#trainingHistoryDetails summary').click();
   await dp.locator('#trainingHistoryDetails summary').click();
   await Promise.all([p,dp].map(page=>page.locator('#trainingHistory [data-training-edit="16001"]').click()));
   await Promise.all([c,dc].map(ctx=>ctx.setOffline(true)));
   for(const [page,label] of [[p,'Egenomsorg enhet A'],[dp,'Egenomsorg enhet B']]){
    await page.locator('#careTrainingOther').fill(label);await page.locator('#saveTraining').click();await expect(careStatus(page,'careTraining')).toContainText('Ändringen är sparad');
   }
   const first=await raw(),second=(await durable(dp)).raw;assert.notEqual(first[care],second[care]);
   await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
   await dc.setOffline(false);
   const archive=()=>call(dp,'conflicts'),matches=x=>x.local[care]===second[care]&&x.remote[care]===first[care]&&x.base[care]===base[care];
   await expect.poll(async()=> (await archive()).some(matches),{timeout:20000}).toBe(true);
   await dp.reload();await dp.waitForFunction(()=>window.malixActiveStorage?.ready());assert.ok((await archive()).some(matches));assert.deepEqual((await durable(dp)).raw,second);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,first);
   final=first;await openCare(dp,'careTraining');await call(dp,'suspend');await expect(dp.locator('#trainingHistory')).not.toContainText('Egenomsorg enhet B');
  }finally{await careDevice.c.close()}
  pass('CARE-IDB-03 independent same-account training edits retain exact competing versions and durable conflict archive after reload');
  const openSleep=async page=>{
   await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=careHub]').click();
   await page.locator('#careHub [data-care=careRecoverHub]').click();await page.locator('#careRecoverHub [data-care=careSleep]').click();await expect(page.locator('#careSleep')).toBeVisible();
  };
  const sleepStatus=page=>page.locator('#sleepStatus'),sleepSave=page=>page.locator('#saveSleep'),sleepHistory=page=>page.locator('#sleepHistory');
  const sleepList=async page=>JSON.parse((await durable(page)).raw[sleep]||'[]');
  const sleepDelete=(page,i)=>sleepHistory(page).locator('[data-sleep-delete="'+i+'"]');
  const sleepChoice=(page,group,label)=>page.locator('#careSleep [data-sleep-group="'+group+'"] button').filter({hasText:new RegExp('^'+label+'$')});
  await openSleep(p);await expect(sleepHistory(p).locator('article')).toHaveCount(7);await expect(sleepHistory(p)).toContainText('Äldre sömnbehov 0');await expect(sleepHistory(p)).not.toContainText('Äldre sömnbehov 7');
  assert.deepEqual(await sleepList(p),oldSleep);
  await c.setOffline(true);
  await receipt('optional blank sleep reflection',()=>sleepSave(p).click());await expect(sleepStatus(p)).toContainText('Sparat för idag');await expect(sleepSave(p)).toBeDisabled();
  const blankSleep=(await sleepList(p))[0];assert.deepEqual(Object.fromEntries(['wake','night','dream','body','dreamText','need'].map(k=>[k,blankSleep[k]])),{wake:'',night:'',dream:'',body:'',dreamText:'',need:''});
  await receipt('sleep delete today to redo',()=>sleepDelete(p,0).click());await expect(sleepSave(p)).toBeEnabled();assert.deepEqual(await sleepList(p),oldSleep);
  for(const [group,labels] of [['wake',['Utvilad','Okej','Trött','Väldigt trött']],['night',['Lugn','Orolig','Vaknade flera gånger','Svårt att somna','Vet inte']],['dream',['Ja','Lite grann','Nej']]]){
   for(const label of labels){const b=sleepChoice(p,group,label);await b.click();await expect(b).toHaveAttribute('aria-pressed','true');await expect(p.locator('#careSleep [data-sleep-group="'+group+'"] button.selected')).toHaveCount(1)}
  }
  await expect(p.locator('#dreamWords')).toBeHidden();await sleepChoice(p,'dream','Lite grann').click();await expect(p.locator('#dreamWords')).toBeVisible();
  await expect(p.locator('#dreamWords .dream-material-link')).toHaveAttribute('href','https://malix.se/samtal-online/compassionfokuserad-terapi-cft/dromreflektion-med-compassion/');
  await p.locator('#sleepBody').fill('Syntetisk kropp');await p.locator('#sleepDream').fill('Syntetisk dröm');await p.locator('#sleepNeed').fill('Syntetiskt eget sömnbehov');
  await failedCleaning(()=>sleepSave(p).click(),sleepStatus(p),p.locator('#sleepNeed'),'Syntetiskt eget sömnbehov');
  await expect(p.locator('#sleepBody')).toHaveValue('Syntetisk kropp');await expect(p.locator('#sleepDream')).toHaveValue('Syntetisk dröm');await expect(sleepChoice(p,'dream','Lite grann')).toHaveAttribute('aria-pressed','true');
  await receipt('sleep reflection retry',()=>sleepSave(p).click());await expect(sleepStatus(p)).toContainText('Sparat för idag');
  const addedSleep=(await sleepList(p))[0];assert.deepEqual({...addedSleep,date:''},{date:'',wake:'Väldigt trött',night:'Vet inte',dream:'Lite grann',body:'Syntetisk kropp',dreamText:'Syntetisk dröm',need:'Syntetiskt eget sömnbehov'});
  assert.deepEqual((await sleepList(p)).slice(1),oldSleep);
  const oldSleepBeforeDelete=await durable(p),oldSleepReceipts=await p.evaluate(()=>foodStartAudit.receipts.length);
  await abortCleaning(p);await sleepDelete(p,1).click();await expect(sleepStatus(p)).toContainText('kunde inte sparas');assert.equal(await p.evaluate(()=>window.cleanAborted),1);assert.deepEqual(await durable(p),oldSleepBeforeDelete);assert.equal(await p.evaluate(()=>foodStartAudit.receipts.length),oldSleepReceipts);
  await receipt('historical sleep deletion retry',()=>sleepDelete(p,1).click());await expect(sleepStatus(p)).toContainText('borttagen');assert.deepEqual(await sleepList(p),[addedSleep,...oldSleep.slice(1)]);
  await checked();
  final=await raw();await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  await p.reload();await p.waitForFunction(()=>window.malixActiveStorage?.ready());await openSleep(p);await expect(sleepHistory(p)).toContainText('Syntetiskt eget sömnbehov');await expect(sleepSave(p)).toBeDisabled();assert.deepEqual(await sleepList(p),[addedSleep,...oldSleep.slice(1)]);
  await openMonth();await p.locator('#myMonthSelect').selectOption('2020-05');await expect(p.locator('#myMonth .summary-card').filter({hasText:'😴 Sömn'}).first().locator('strong')).toHaveText('7');
  pass('SLEEP-IDB-01 all existing choices and dream link, optional blank, real aborted add/delete, retained own words, exact historical fields and seven visible rows, offline sync, reload and month history');
  await openSleep(p);await c.setOffline(true);await receipt('clear current sleep before competing writes',()=>sleepDelete(p,0).click());await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  const sleepPopup=p.waitForEvent('popup');await p.evaluate(()=>window.open(location.href,'_blank'));const sleepTab=await sleepPopup;
  await sleepTab.waitForFunction(()=>window.malixActiveStorage?.ready());await openSleep(sleepTab);
  await Promise.all([p,sleepTab].map(page=>page.waitForLoadState('networkidle')));
  await c.setOffline(true);
  const sleepTabBase=await durable(p);
  await Promise.all([p,sleepTab].map((page,i)=>page.locator('#sleepNeed').fill('Samtidig sömn '+i)));
  // Both actual buttons are invoked while enabled. IDB serializes the day check.
  const clickAt=Date.now()+500;
  const dispatched=await Promise.all([p,sleepTab].map(page=>page.evaluate(at=>new Promise(resolve=>setTimeout(()=>{const b=document.querySelector('#saveSleep');if(b.disabled)return resolve(false);b.click();resolve(true)},Math.max(0,at-Date.now()))),clickAt)));
  assert.deepEqual(dispatched,[true,true]);
  await Promise.all([p,sleepTab].map(page=>expect(sleepSave(page)).toBeDisabled()));
  await expect.poll(async()=> (await durable(p)).revision).toBe(sleepTabBase.revision+1);
  await Promise.all([p,sleepTab].map(page=>expect(sleepStatus(page)).toContainText(/Sparat för idag|redan sparad/)));
  const texts=await Promise.all([p,sleepTab].map(page=>sleepStatus(page).textContent()));
  assert.equal(texts.filter(x=>x.includes('Sparat för idag')).length,1);assert.equal(texts.filter(x=>x.includes('redan sparad')).length,1);
  const winningSleep=(await sleepList(p))[0];assert.ok(['Samtidig sömn 0','Samtidig sömn 1'].includes(winningSleep.need));assert.deepEqual((await sleepList(p)).slice(1),oldSleep.slice(1));
  assert.equal(await (winningSleep.need.endsWith('0')?sleepTab:p).locator('#sleepNeed').inputValue(),winningSleep.need.endsWith('0')?'Samtidig sömn 1':'Samtidig sömn 0');
  await sleepTab.close();await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  pass('SLEEP-IDB-02 concurrent actual same-day saves from two tabs commit exactly once and preserve losing form text');
  await c.setOffline(true);await receipt('clear current sleep before independent session conflict',()=>sleepDelete(p,0).click());await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  const sleepDevice=await boot(true);
  try{
   const dp=sleepDevice.p,dc=sleepDevice.c;await autoLogin(dp,a);await dp.waitForFunction(()=>window.malixActiveStorage?.ready());
   const base=await raw();assert.deepEqual((await durable(dp)).raw,base);assert.notEqual(await p.evaluate(()=>malixTransactionalCloud.identity().session),await dp.evaluate(()=>malixTransactionalCloud.identity().session));
   await Promise.all([p,dp].map(page=>openSleep(page)));await Promise.all([c,dc].map(ctx=>ctx.setOffline(true)));
   for(const [page,label] of [[p,'Sömn enhet A'],[dp,'Sömn enhet B']]){await page.locator('#sleepNeed').fill(label);await sleepSave(page).click();await expect(sleepStatus(page)).toContainText('Sparat för idag')}
   const first=await raw(),second=(await durable(dp)).raw;assert.notEqual(first[sleep],second[sleep]);
   await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);await dc.setOffline(false);
   const archive=()=>call(dp,'conflicts'),matches=x=>x.local[sleep]===second[sleep]&&x.remote[sleep]===first[sleep]&&x.base[sleep]===base[sleep];
   await expect.poll(async()=> (await archive()).some(matches),{timeout:20000}).toBe(true);
   await dp.reload();await dp.waitForFunction(()=>window.malixActiveStorage?.ready());assert.ok((await archive()).some(matches));assert.deepEqual((await durable(dp)).raw,second);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,first);
   final=first;await openSleep(dp);await dp.locator('#sleepBody').fill('Osparat utkast enhet B');await call(dp,'suspend');await expect(sleepHistory(dp)).not.toContainText('Sömn enhet B');await expect(dp.locator('#sleepBody')).toHaveValue('');
  }finally{await sleepDevice.c.close()}
  pass('SLEEP-IDB-03 independent same-account sessions preserve competing daily sleep reflections in durable conflict archive after reload and suspension');
  await openSleep(p);await p.locator('#sleepBody').fill('Osparad privat sömntext');await sleepChoice(p,'dream','Ja').click();await p.locator('#sleepDream').fill('Osparad privat drömtext');
  await openCare(p,'careReflection');await p.locator('#careDid').fill('Osparad privat egenomsorg');
  // Complete a new selection, then leave uncommitted text to test logout.
  await openPresence(p);await choice(p,5).click();await expect(p.locator('#savePresence')).toBeEnabled();
  await p.locator('#presenceNotice').fill('Osparad privat närvarotext');
  await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);final=await raw();
  await openCompass(p);await p.locator('#compassWhy').fill('Osparad privat kompasstext');
  // Reopen views after the additional cleaning reload so the existing sign-out
  // assertions still verify real populated DOM rather than unmounted elements.
  await openMonth();await expect(count).toHaveText('2');
  await go(p,'foodToday');await expect(p.locator('#waterSummary')).toHaveText('675 ml idag');
  await openClean(p,'cleaningStructure');await expect(p.locator('#cleaningStructure')).toContainText('Syntetiskt rum');
  const identity=await p.evaluate(()=>malixTransactionalCloud.identity());
  assert.equal(identity.owner,a.id);assert.ok(sessionExists(identity));
  const requests=[],sessionAtRequest=[];
  await p.route(api.origin+'/auth/v1/logout*',route=>{
   if(route.request().method()==='POST')sessionAtRequest.push(sessionExists(identity));
   return route.continue();
  });
  p.on('response',r=>{if(new URL(r.url()).pathname==='/auth/v1/logout'&&r.request().method()==='POST')requests.push(r)});
  const logout=async()=>{try{return await call(p,'signOut')}catch(e){if(!/logout-state/.test(e.message))throw e;return 'busy'}};
  await expect.poll(logout,{timeout:15000}).toBe('signed-out');await expect(p.locator('main')).toBeHidden();
  const statuses=requests.map(r=>r.status());
  console.log('4B7 FULL logout HTTP',statuses,'server session before each POST',sessionAtRequest);
  assert.deepEqual(sessionAtRequest,statuses.map((_,i)=>i===0));
  assert.equal(sessionExists(identity),false);
  assert.ok(statuses[0]>=200&&statuses[0]<300);
  assert.ok(statuses.length===1||statuses.length===2&&[200,204,403].includes(statuses[1]));
  if(statuses[1]===403){
   const reply=await requests[1].json();
   const code=requests[1].headers()['x-sb-error-code']||reply.error_code||reply.code;
   console.log('4B7 FULL SDK second response',String(code).slice(0,55),'session absent',!sessionAtRequest[1]);
   assert.equal(sessionAtRequest[1],false);
  }
  assert.ok(await p.evaluate(()=>!malixActiveStorage.ready()&&!malixTransactionalCloud.identity()&&!Object.keys(sessionStorage).some(k=>/^sb-.*-auth-token$/.test(k))));
  await expect(p.locator('#myMonth')).toBeEmpty();
  await expect(p.locator('#compassWhy')).toHaveValue('');
  await expect(p.locator('#compassTodayList')).toBeEmpty();
  await expect(p.locator('#presenceNotice')).toHaveCount(0);
  await expect(p.locator('#careDid')).toHaveValue('');await expect(p.locator('#trainingHistory')).not.toContainText('Egenomsorg enhet A');
  await expect(p.locator('#sleepBody')).toHaveValue('');await expect(p.locator('#sleepDream')).toHaveValue('');await expect(sleepHistory(p)).not.toContainText('Sömn enhet A');await expect(p.locator('#careSleep button.selected')).toHaveCount(0);
  await expect(historyBox(p)).not.toContainText('Närvaro enhet A');
  await expect(p.locator('#cleaningToday')).not.toContainText('Syntetisk dagsuppgift');
  await expect(p.locator('#cleaningStructure')).not.toContainText('Syntetiskt rum');
  await expect(p.locator('#waterSummary')).toContainText('Ingen översikt');
  assert.equal(await p.evaluate(period=>{try{malixMonthSnapshotBuilder.buildMonthSnapshot(period);return false}catch{return true}},today.slice(0,7)),true);
  await expect(p.locator('#malixAuthGate')).toBeVisible();await expect(p.locator('main')).toBeHidden();
  pass('G4B7-07 confirmed server logout before SDK cleanup, no active session or stale month and water after logout');
  await autoLogin(p,b);assert.equal(await migrateWhenIdle(p,b),'active');await expect(p.locator('main')).toBeVisible();
  assert.equal(await p.evaluate(()=>malixActiveStorage.foodPlan()),'free');assert.deepEqual(await raw(),b.exported.raw);
  await go(p,'foodToday');await expect(p.locator('#foodTodayMeals')).not.toContainText(name);await expect(p.locator('#foodTodayMeals article')).toHaveCount(0);
  await go(p,'recipeBank');await expect(p.locator('#userRecipeResults')).not.toContainText(name);
  await go(p,'foodHelpHub');await p.locator('#foodHelpHub [data-book=home]').click();await expect(p.locator('.book-results')).toContainText('Skriv en råvara');
  assert.deepEqual(await p.evaluate(()=>malixGetKitchenStock()),[]);
  await openMonth();await expect(count).toHaveText('0');await expect(p.locator('#myMonthSelect option[value="2020-03"]')).toHaveCount(0);
  await expect(p.locator('#monthKeep')).toHaveValue('');
  assert.deepEqual(await p.evaluate(()=>malixReflectionSnapshots.readAll()),{weeks:{},months:{}});
  await openClean(p,'cleaningToday');await expect(p.locator('#cleaningToday')).not.toContainText('Syntetisk dagsuppgift');
  await p.locator('#todayCleaningTask').fill('FREE egen uppgift');
  await p.locator('#addTodayCleaningTask').click();await expect(p.locator('#cleaningToday')).toContainText('FREE egen uppgift');
  await openClean(p,'cleaningStep');await p.locator('[data-support-room="K%C3%B6k"]').click();await expect(p.locator('[data-step-done]')).toBeVisible();
  assert.equal(await p.evaluate(async()=>{const store=malixActiveStorage,t=store.capture('malix-cleaning-square-v2');try{await store.saveCleaning(JSON.stringify({...JSON.parse(t.raw),rooms:{'Otillåtet':{tasks:[]}}}),t,'structure');return false}catch{return true}}),true);
  await openCompass(p);await expect(compassList(p)).not.toContainText('Kompass enhet A');
  await expect(p.locator('#compassWhy')).toHaveValue('');
  await p.locator('#compassWhy').fill('FREE kompass');await p.locator('#compassCircle').selectOption('red');await p.locator('#saveCompass').click();
  await expect(compassList(p)).toContainText('FREE kompass');
  pass('COMPASS-IDB-04 logout clears previous saved and unsaved compass text, distinct FREE account can register');
  await openPresence(p);await expect(historyBox(p)).not.toContainText('Närvaro enhet A');
  await choice(p,2).click();await expect(p.locator('#savePresence')).toBeEnabled();
  await p.locator('#presenceNotice').fill('FREE närvaro');await p.locator('#savePresence').click();
  await expect(p.locator('#presenceStatus')).toContainText('Reflektionen är sparad');
  await expect(historyBox(p)).toContainText('FREE närvaro');
  pass('PRESENCE-IDB-04 logout clears previous presence and drafts; distinct FREE account uses selection and reflection');
  await openCare(p,'careReflection');await expect(p.locator('#careHistory')).not.toContainText('Syntetiskt eget ord');await expect(p.locator('#careDid')).toHaveValue('');
  await openCare(p,'careAir');await careInput(p,'careAir').fill('FREE egenomsorg');await careSave(p,'careAir').click();await expect(careStatus(p,'careAir')).toContainText('Sparat');
  await openCare(p,'careReflection');await expect(p.locator('#careHistory')).toContainText('FREE egenomsorg');
  pass('CARE-IDB-04 logout clears previous care drafts and histories; new FREE account uses actual care form');
  await openSleep(p);await expect(sleepHistory(p)).not.toContainText('Sömn enhet A');await expect(p.locator('#sleepBody')).toHaveValue('');await expect(sleepSave(p)).toBeEnabled();
  await p.locator('#sleepNeed').fill('FREE sömn');await sleepSave(p).click();await expect(sleepStatus(p)).toContainText('Sparat för idag');await expect(sleepHistory(p)).toContainText('FREE sömn');
  pass('SLEEP-IDB-04 logout clears sleep history, draft and choices; distinct FREE account saves actual reflection');
  await go(p,'foodToday');await expect(p.locator('#waterSummary')).toHaveText('0 ml idag');
  await p.locator('#waterHost summary').click();await p.locator('#quickWaterButton').click();await expect(p.locator('#waterSummary')).toHaveText('200 ml idag');
  await list(p,'Endast FREE');await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  const second=await raw();assert.deepEqual(JSON.parse(second[sk]).map(x=>x.text),['Endast FREE']);assert.equal(second[kk],b.exported.raw[kk]);assert.deepEqual(JSON.parse(second[water]),{[today]:200});
  assert.deepEqual((await row('malix_4b5_state',b.id,b.token)).state,second);assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,final);
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);verifyProbes(writes);assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage)),[]);
  pass('same full page logout and FREE login, empty history, independent list, retained PLUS data, no parallel local or legacy cloud writes in the journey');
  // Whole-app cross-account continuation. Refresh only these synthetic
  // inspection sessions so the short local test-token lifetime is not a limit.
  const verifyA=await login(a.email),verifyB=await login(b.email);
  const oldServer=await row('user_app_state',a.id,verifyA);
  await c.setOffline(true);
  await receipt('whole FREE offline shopping',()=>list(p,'FREE offline helhet'));
  await openCare(p,'careAir');await careInput(p,'careAir').fill('FREE offline omsorg');
  await receipt('whole FREE offline care',()=>careSave(p,'careAir').click());await expect(careStatus(p,'careAir')).toContainText('Sparat');
  await go(p,'foodToday');if(!await p.locator('#waterHost').evaluate(el=>el.open))await p.locator('#waterHost summary').click();
  await receipt('whole FREE offline water',()=>p.locator('#quickWaterButton').click());await expect(p.locator('#waterSummary')).toHaveText('400 ml idag');
  const freeFinal=await raw();
  assert.equal((await durable(p)).dirty,true);
  assert.deepEqual(Object.fromEntries(Object.entries(freeFinal).filter(([k])=>![sk,care,water].includes(k))),Object.fromEntries(Object.entries(second).filter(([k])=>![sk,care,water].includes(k))));
  assert.deepEqual(JSON.parse(freeFinal[sk]).map(x=>x.text).sort(),['Endast FREE','FREE offline helhet'].sort());
  assert.deepEqual(JSON.parse(freeFinal[care]).slice(1),JSON.parse(second[care]));
  assert.equal(JSON.parse(freeFinal[care])[0].text,'FREE offline omsorg');
  assert.deepEqual(JSON.parse(freeFinal[water]),{[today]:400});
  assert.deepEqual((await row('malix_4b5_state',b.id,verifyB)).state,second);
  assert.deepEqual((await row('malix_4b5_state',a.id,verifyA)).state,final);
  await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  assert.deepEqual((await row('malix_4b5_state',b.id,verifyB)).state,freeFinal);
  await expect.poll(logout,{timeout:15000}).toBe('signed-out');await expect(p.locator('main')).toBeHidden();
  await expect(p.locator('#careDid')).toHaveValue('');await expect(sleepHistory(p)).not.toContainText('FREE sömn');
  assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false);
  // Actual normal gate sign-in, now to an already migrated account. No
  // explicit migrate call is made again on this account.
  await autoLogin(p,a);await p.waitForFunction(()=>malixActiveStorage.ready());await expect(p.locator('main')).toBeVisible();
  assert.equal(await p.evaluate(()=>malixActiveStorage.foodPlan()),'plus');
  assert.deepEqual(await raw(),final);assert.deepEqual((await row('malix_4b5_state',a.id,verifyA)).state,final);
  assert.deepEqual((await row('malix_4b5_state',b.id,verifyB)).state,freeFinal);
  assert.equal(final['malix-future-test'],source['malix-future-test']);
  assert.deepEqual(JSON.parse(final[day])[past].foodReflection,JSON.parse(source[day])[past].foodReflection);
  assert.deepEqual(JSON.parse(final[clean]).futureField,oldClean.futureField);
  assert.deepEqual(JSON.parse(final[care]).find(x=>x.text===oldCare.text),oldCare);
  assert.ok(JSON.parse(final[sleep]).some(x=>JSON.stringify(x)===JSON.stringify(oldSleep.at(-1))));
  await checkOld(p);await openMonth();await expect(count).toHaveText('2');
  await go(p,'foodToday');await expect(p.locator('#waterSummary')).toHaveText('675 ml idag');
  await openSleep(p);await expect(sleepHistory(p)).toContainText('Sömn enhet A');await expect(sleepHistory(p)).not.toContainText('FREE sömn');
  await openCare(p,'careReflection');await expect(p.locator('#careHistory')).not.toContainText('FREE offline omsorg');
  pass('WHOLE-4B-01 verified FREE offline multi-module writes, exact isolated cloud states through sync, logout and normal return to existing PLUS account without migration, retained history and unknown fields');
  // Exercise representative navigation at mobile viewport, not a physical
  // device or a substitute for an actual mobile browser/OS acceptance test.
  await p.setViewportSize({width:390,height:844});await openSleep(p);await expect(sleepHistory(p)).toContainText('Sömn enhet A');
  await openMonth();await expect(count).toHaveText('2');await go(p,'foodToday');await expect(p.locator('#waterSummary')).toHaveText('675 ml idag');
  await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=settingsHub]').click();await expect(p.locator('#settingsHub')).toBeVisible();
  // Observe, rather than mark the production account UI as approved. The
  // integration coordinator does not mount the ordinary account panel.
  console.log('4B WHOLE START LIMIT '+JSON.stringify(await p.evaluate(()=>({accountPanel:!!document.querySelector('#malixCloudPanel'),logoutControl:!!document.querySelector('[data-cloud-logout]'),viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth}))));
  await p.setViewportSize({width:1280,height:720});
  pass('WHOLE-4B-02 representative entire-index navigation and history with 390px viewport, account UI limitations logged separately');
  // Normal unmodified old application, separate context, same synthetic
  // account and local backend. Do not copy local keys or invoke a hidden
  // write API: use the existing shopping form and normal synchronization.
  const legacyWhole=await boot(false);
  try{
   documents.set('/index.html',target);
   assert.equal(await legacyWhole.p.evaluate(()=>!!window.malixActiveStorage),false);
   await legacyWhole.p.locator('[data-gate-email]').fill(a.email);await legacyWhole.p.locator('[data-gate-password]').fill(password);await legacyWhole.p.locator('[data-gate-signin]').click();
   await expect(legacyWhole.p.locator('#malixAuthGate')).toBeHidden({timeout:30000});await legacyWhole.p.waitForFunction(()=>window.malixAccountDataReady?.(true),null,{timeout:20000});
   const blocked=legacyWhole.p.waitForResponse(r=>new URL(r.url()).origin===api.origin&&new URL(r.url()).pathname==='/rest/v1/user_app_state'&&['POST','PATCH','PUT'].includes(r.request().method()),{timeout:20000});
   await list(legacyWhole.p,'Äldre lokal registrering efter övergång');
   const rejection=await blocked;assert.equal(rejection.ok(),false);assert.equal(rejection.status(),403);
   assert.ok(await legacyWhole.p.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]').some(x=>x.text==='Äldre lokal registrering efter övergång'),sk));
   assert.deepEqual(await row('user_app_state',a.id,verifyA),oldServer);
   assert.deepEqual((await row('malix_4b5_state',a.id,verifyA)).state,final);assert.deepEqual(await raw(),final);
   console.log('4B WHOLE LEGACY UI LIMIT old page accepted local data, local test fence rejected server update; production legacy-client handoff still required');
  }finally{documents.set('/index.html',target);await legacyWhole.c.close()}
  await checked();
  // Check all observed app-key reads, not just the previously selected keys,
  // across every instrumented IDB context in this journey.
  const applicationReads=[...reads].filter(k=>/^malix(?:-|[A-Z])/.test(k)||k==='en-sak-i-taget-mat-reflections').sort();
  assert.deepEqual(applicationReads,[]);assert.deepEqual(await raw(),final);
  assert.deepEqual((await row('malix_4b5_state',b.id,verifyB)).state,freeFinal);
  pass('WHOLE-4B-03 ordinary old page normal write rejected by local server fence, both cloud states and active IDB unchanged, no observed legacy app-key reads or writes on all IDB pages');

 }finally{await c.close()}
 if(sourceError)throw sourceError;

 // A separate isolated candidate start, not a modification of index.html.
 // Real legacy UI populates TWO browser profiles before either migrates.
 const profileConfig={...config,profileMigration:true,profileModules:sources.filter(x=>x!==cdn&&!['cloud-config.js','cloud-sync.js'].includes(fileOf(x)))};
 let profileTarget=index;
 for(const tag of tags.slice(1))profileTarget=profileTarget.replace(tag[0],'');
 profileTarget=profileTarget.replace(tags[0][0],()=>'<script src="/storage-transaction.js"></script><script src="'+cdn+'"></script><script>window.MALIX_TRANSACTIONAL_TEST='+JSON.stringify(profileConfig)+'</script><script src="/cloud-sync.js"></script>');
 // New release path remains a separate test document. The checked-in
 // ordinary index and all existing isolated tests keep their startup.
 const releaseManifest=JSON.parse(fs.readFileSync(path.join(root,'profile-release-manifest.json'),'utf8'));
 const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
 assert.deepEqual(releaseManifest.modules,profileConfig.profileModules.map(fileOf));
 assert.deepEqual(releaseManifest.imports,imports);
 for(const [name,digest] of Object.entries(releaseManifest.files))
  assert.equal(hash(fs.readFileSync(path.join(root,name))),digest,'release manifest '+name);
 const loaderIntegrity='sha256-'+require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'profile-release.js'))).digest('base64');
 const sdkSpec={name:'profile-sdk.js',sha256:hash(sdk)};
 const releaseMarkup='<section id="malixReleaseBlocked" role="status">Kontrollerar programversionen. Om appen inte startar, ladda om sidan.</section>'+
  '<script>document.querySelector("main").hidden=true;document.querySelector("main").inert=true;</script>'+
  '<script src="/profile-release.js?v='+releaseManifest.generation+'" integrity="'+loaderIntegrity+'"></script>'+
  '<script>if(window.MalixProfileRelease){window.MalixProfileRelease.start('+JSON.stringify(releaseManifest)+','+JSON.stringify(profileConfig)+','+JSON.stringify(sdkSpec)+')}else document.getElementById("malixReleaseBlocked").textContent="Appstarten stoppades. Programversionen kunde inte verifieras. Ladda om sidan.";</script>';
 let versionedTarget=index;
 for(const tag of tags.slice(1))versionedTarget=versionedTarget.replace(tag[0],'');
 versionedTarget=versionedTarget.replace(tags[0][0],()=>releaseMarkup);
 const f=await newFixture('profile-upgrade',source),one=await boot(false,true),late=await boot(false,true);
 async function loginForm(page,account,secret=password){
  await page.locator('[data-gate-email]').fill(account.email);
  await page.locator('[data-gate-password]').fill(secret);
  await page.locator('[data-gate-signin]').click();
 }
 const sourceMap=page=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1').map(k=>[k,localStorage[k]])));
 const profileOpen=async page=>{await page.goto(origin+'/index.html');await expect(page.locator('#malixAuthGate')).toBeVisible();await expect(page.locator('main')).toBeHidden()};
 const loaded=async page=>{await expect(page.locator('#malixAuthGate')).toBeHidden({timeout:45000});await page.waitForFunction(()=>malixAccountDataReady()&&window.MalixCombinedCanonicalRecipeCatalog?.info?.breakfastExpansion>0);await expect(page.locator('main')).toBeVisible()};
 const notLoaded=page=>page.evaluate(()=>!window.malixAccountDataReady()&&!window.malixActiveStorage.ready()&&!document.querySelector('script[src*="app.js"]'));
 try{
  for(const entry of [one,late]){
   await loginForm(entry.p,f);await expect(entry.p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
   await entry.p.waitForFunction(()=>window.malixAccountDataReady?.(true));
   await entry.c.setOffline(true);
   await list(entry.p,entry===one?'Profil A osynkad före flytt':'Profil B osynkad före flytt');
  }
  const oldA=await sourceMap(one.p),oldB=await sourceMap(late.p);
  assert.deepEqual({...oldA,[sk]:source[sk]},source);assert.deepEqual({...oldB,[sk]:source[sk]},source);
  await one.p.goto('about:blank');await one.c.setOffline(false);
  documents.set('/index.html',profileTarget);
  await profileOpen(one.p);assert.equal(await notLoaded(one.p),true);
  holdProfileResponse('prepare');await loginForm(one.p,f);await waitHeld();
  assert.equal(await notLoaded(one.p),true);assert.deepEqual(await sourceMap(one.p),oldA);
  // Acknowledge neither the preparation nor activation in the first
  // document. Session storage persists in this tab across navigation.
  await one.p.goto('about:blank');release();
  holdProfileResponse('activate');await profileOpen(one.p);await waitHeld();
  assert.equal(await notLoaded(one.p),true);assert.deepEqual(await sourceMap(one.p),oldA);
  await one.p.goto('about:blank');release();
  await profileOpen(one.p);await loaded(one.p);
  const aToken=await login(f.email);
  assert.deepEqual((await durable(one.p)).raw,oldA);
  assert.deepEqual((await row('malix_4b5_state',f.id,aToken)).state,oldA);
  assert.deepEqual(await sourceMap(one.p),oldA);
  const marker=await one.p.evaluate(()=>JSON.parse(localStorage.getItem('malixProfileMigrationV1')));
  assert.equal(marker.state,'verified');assert.equal(marker.owner,f.id);
  await checkOld(one.p);
  assert.equal(await one.p.evaluate(key=>localStorage.getItem(key),sk),null);
  assert.equal(await one.p.evaluate(key=>{try{localStorage.setItem(key,'[]');return false}catch{return true}},sk),true);
  assert.deepEqual(await sourceMap(one.p),oldA);
  pass('START-4B-01 real same-profile migration keeps original raw history, unknown fields and unsynced data; modules delayed until authority; resumes after lost prepare and activate receipts');
  // A still-offline second profile has no shared marker. Its ordinary
  // legacy save after reconnect is refused and the updated test UI reports
  // the retained unsynced data explicitly, not a successful cloud receipt.
  await late.c.setOffline(false);
  await late.p.locator('#homeButton').click();await late.p.locator('#home [data-calm-open=settingsHub]').click();
  if(!await late.p.locator('#malixCloudPanel details').first().evaluate(x=>x.open))await late.p.locator('#malixCloudPanel summary').first().click();
  const status=late.p.locator('#malixCloudPanel [data-cloud-status]');
  await late.p.locator('[data-cloud-push]').click();
  await expect(status).toContainText('Synkningen är stoppad.',{timeout:20000});
  await expect(late.p.locator('#malixCloudPanel [data-cloud-summary-status]')).toHaveText('Pausad');
  assert.deepEqual(await sourceMap(late.p),oldB);
  assert.deepEqual((await row('malix_4b5_state',f.id,aToken)).state,oldA);
  console.log('START-4B-02 CHECK old sync rejected, visible paused status, exact source and authority retained');
  // This device now uses the same isolated profile migration start. The
  // server verifies the old common base and applies its existing import.
  await late.p.goto('about:blank');await profileOpen(late.p);await loginForm(late.p,f);await loaded(late.p);
  const merged=(await durable(late.p)).raw;
  const texts=JSON.parse(merged[sk]).map(x=>x.text);
  assert.ok(texts.includes('Profil A osynkad före flytt')&&texts.includes('Profil B osynkad före flytt'));
  assert.equal(texts.length,2);assert.deepEqual({...merged,[sk]:source[sk]},source);
  assert.deepEqual(await sourceMap(late.p),oldB);
  assert.deepEqual((await row('malix_4b5_state',f.id,await login(f.email))).state,merged);
  pass('START-4B-02 second old offline device reports rejected sync, retains exact source, and verified import merges both independent entries');
  // Real settings-panel logout, gate and re-login with retained source:
  // a completed import must not replay old local changes.
  await late.p.locator('#homeButton').click();await late.p.locator('#home [data-calm-open=settingsHub]').click();
  await late.p.locator('#malixCloudPanel > details > summary').click();await late.p.locator('[data-cloud-logout]').click();
  await expect(late.p.locator('#malixAuthGate')).toBeVisible({timeout:20000});await expect(late.p.locator('main')).toBeHidden();
  await expect(late.p.locator('#malixCloudPanel [data-cloud-logout]')).toHaveCount(0);
  await loginForm(late.p,b);await expect(late.p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.');
  assert.equal(await late.p.evaluate(()=>malixActiveStorage.ready()),false);await expect(late.p.locator('main')).toBeHidden();
  assert.deepEqual(await sourceMap(late.p),oldB);
  await loginForm(late.p,f);await loaded(late.p);assert.deepEqual((await durable(late.p)).raw,merged);
  assert.deepEqual(await sourceMap(late.p),oldB);
  pass('START-4B-03 actual account panel logout/relogin keeps archived source inaccessible to app reads and does not replay imported changes');
  // Retained source is not an implicit authorization to erase it.
  const panel=async page=>{
   await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=settingsHub]').click();
   const details=page.locator('#malixCloudPanel > details');
   if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
   return page.locator('#malixCloudPanel');
  };
  const lp=await panel(late.p);
  await lp.locator('summary').filter({hasText:'Hantera appuppgifter'}).click();
  late.p.once('dialog',d=>d.accept());await lp.locator('[data-cloud-delete]').click();
  await expect(lp.locator('[data-cloud-status]')).toContainText('Radering stoppad');
  assert.deepEqual(await sourceMap(late.p),oldB);assert.deepEqual((await durable(late.p)).raw,merged);
  assert.deepEqual((await row('malix_4b5_state',f.id,await login(f.email))).state,merged);
  pass('ACCOUNT-4B-01 verified retained original blocks erasure; neither active nor legacy data changed');

  // ORIGINAL-4B-01: an owner with a successfully imported, retained source.
  // Both destructive account choices must leave the source and authority intact.
  const originalBefore=await durable(late.p),originalCloud=await row('malix_4b5_state',f.id,await login(f.email));
  late.p.once('dialog',d=>d.accept());await lp.locator('[data-profile-delete-identity]').click();
  await expect(lp.locator('[data-cloud-status]')).toContainText('Radering stoppad');
  assert.equal(await late.p.locator('[data-profile-finish-identity]').count(),0);
  assert.deepEqual(await sourceMap(late.p),oldB);
  assert.deepEqual(await durable(late.p),originalBefore);
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),originalCloud);
  pass('ORIGINAL-4B-01 permanent account deletion refuses retained original, account and both stores preserved');

  // ORIGINAL-4B-02: ordinary user read-only review of the verified original,
  // not its merged replacement or an unrelated conflict copy.
  const originalReview=async page=>{
   const account=await panel(page);
   const button=account.locator('[data-profile-originals]');
   await expect(button,'retained verified original needs its own review control').toHaveCount(1);
   const details=account.locator('details:has(> [data-profile-originals])');
   if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
   await button.click();
   const preview=account.locator('[data-profile-original-preview]');
   await expect(preview.locator('pre')).toBeVisible();
   assert.deepEqual(JSON.parse(await preview.locator('pre').textContent()),oldB);
   await expect(preview).toContainText('Endast granskning');
   await expect(preview.locator('button')).toHaveCount(0);
  };
  await originalReview(late.p);
  // A damaged receipt in this disposable fixture must fail closed even
  // after a valid owner has already opened the preview. Restore the exact
  // receipt in finally; neither saved original nor authority is modified.
  const receiptKey='malixProfileMigrationV1';
  const originalReceipt=await late.p.evaluate(key=>localStorage.getItem(key),receiptKey);
  assert.equal(JSON.parse(originalReceipt).state,'verified');
  try{
   await late.p.evaluate(key=>{
    const receipt=JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key,JSON.stringify({...receipt,digest:'invalid-test-receipt'}));
   },receiptKey);
   await lp.locator('[data-profile-originals]').click();
   const refused=lp.locator('[data-profile-original-preview]');
   await expect(refused).toContainText('Originalet kunde inte verifieras.');
   await expect(refused.locator('pre')).toHaveCount(0);
   assert.deepEqual(await durable(late.p),originalBefore);
   assert.deepEqual(await sourceMap(late.p),oldB);
   assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),originalCloud);
  }finally{
   await late.p.evaluate(({key,value})=>localStorage.setItem(key,value),{key:receiptKey,value:originalReceipt});
  }
  await originalReview(late.p);
  pass('ORIGINAL-4B-03 damaged retained-source receipt refuses review, original and authority unchanged');
  assert.deepEqual(await durable(late.p),originalBefore);
  assert.deepEqual(await sourceMap(late.p),oldB);
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),originalCloud);
  await late.p.reload();await loaded(late.p);await originalReview(late.p);
  assert.deepEqual((await durable(late.p)).raw,merged);
  const previewPanel=await panel(late.p);await previewPanel.locator('[data-cloud-logout]').click();
  await expect(late.p.locator('#malixAuthGate')).toBeVisible({timeout:20000});
  await expect(late.p.locator('[data-profile-original-preview]')).toHaveCount(0);
  await loginForm(late.p,b);await expect(late.p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.');
  await expect(late.p.locator('[data-profile-original-preview]')).toHaveCount(0);
  assert.deepEqual(await sourceMap(late.p),oldB);
  await loginForm(late.p,f);await loaded(late.p);await originalReview(late.p);
  assert.deepEqual((await durable(late.p)).raw,merged);
  assert.deepEqual(await sourceMap(late.p),oldB);
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),originalCloud);
  pass('ORIGINAL-4B-02 exact retained original accessible only in verified owner review, read-only after reload and account switch');
  // The merged authority has additional records not present in this older
  // source. This narrower deletion path must not infer that it is safe.
  const deleteFromMerged=await panel(late.p);
  await deleteFromMerged.locator('[data-profile-delete-original]').click();
  await expect(deleteFromMerged.locator('[data-profile-retirement-status]')).toContainText('Raderingen kunde inte bekräftas');
  assert.deepEqual(await sourceMap(late.p),oldB);
  assert.deepEqual((await durable(late.p)).raw,merged);
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),originalCloud);
  pass('ORIGINAL-4B-04c nonidentical merged authority keeps original deletion blocked');


  // Two real profile contexts create a conflicting daily sleep record.
  // Recovery UI must copy the selected version without replacing active data.
  await expect.poll(async()=> (await durable(one.p)).raw,{timeout:20000}).toEqual(merged);
  const openSleepProfile=async page=>{
   await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=careHub]').click();
   await page.locator('#careHub [data-care=careRecoverHub]').click();await page.locator('#careRecoverHub [data-care=careSleep]').click();
   await expect(page.locator('#careSleep')).toBeVisible();
  };
  await Promise.all([one.p,late.p].map(openSleepProfile));
  await one.c.setOffline(true);await late.c.setOffline(true);
  for(const [page,text] of [[one.p,'Profilkonflikt A'],[late.p,'Profilkonflikt B <egen text>']]){
   await page.locator('#sleepNeed').fill(text);await page.locator('#saveSleep').click();
   await expect(page.locator('#sleepStatus')).toContainText('Sparat för idag');
  }
  const first=(await durable(one.p)).raw,second=(await durable(late.p)).raw;
  await one.c.setOffline(false);await expect.poll(async()=> (await durable(one.p)).dirty,{timeout:20000}).toBe(false);
  await late.c.setOffline(false);
  await expect.poll(async()=> (await call(late.p,'conflicts')).length,{timeout:20000}).toBeGreaterThan(0);
  const activeBefore=(await durable(late.p)),archives=await call(late.p,'conflicts');
  assert.ok(archives.some(x=>x.local[sleep]===second[sleep]&&x.remote[sleep]===first[sleep]));
  const cp=await panel(late.p);
  await cp.locator('summary').filter({hasText:'Konflikter och återställningskopior'}).click();
  await cp.locator('[data-profile-conflicts]').click();
  const conflictDetail=cp.locator('[data-profile-archives] > details').first();
  await conflictDetail.locator(':scope > summary').click();
  const variant=conflictDetail.locator(':scope > details').first();await variant.locator(':scope > summary').click();
  await expect(variant.locator('pre')).toContainText('Profilkonflikt B <egen text>');
  await variant.locator('[data-profile-restore]').click();
  await expect(cp.locator('[data-cloud-status]')).toContainText('Återställningskopia sparad');
  const current=await durable(late.p);assert.deepEqual(current.raw,activeBefore.raw);assert.deepEqual(current.base,activeBefore.base);
  assert.deepEqual(current.conflicts,activeBefore.conflicts);assert.deepEqual(current.recoveries.at(-1).raw,second);
  await late.p.reload();await loaded(late.p);
  const reloaded=await durable(late.p);assert.deepEqual(reloaded.recoveries, current.recoveries);
  assert.deepEqual(reloaded.raw,current.raw);
  pass('ACCOUNT-4B-02 actual two-device conflict, safe text display, chosen durable recovery copy, original versions unchanged after reload');
  // Read-only choice of a previously saved local copy, not a new archive write.
  const recoveryPanel=await panel(late.p);
  await recoveryPanel.locator('summary').filter({hasText:'Konflikter och återställningskopior'}).click();
  const cloudBefore=await row('malix_4b5_state',f.id,await login(f.email));
  await recoveryPanel.locator('[data-profile-conflicts]').click();
  const savedCopies=recoveryPanel.locator('[data-saved-recovery-copies]');
  await expect(savedCopies.locator('[data-recovery-select]')).toHaveCount(reloaded.recoveries.length);
  assert.ok(reloaded.recoveries.every(x=>x.owner===f.id));
  localOnlyRecovery=structuredClone(reloaded.recoveries.at(-1));
  await savedCopies.locator('[data-recovery-select]').last().click();
  const preview=savedCopies.locator('[data-recovery-selection]');
  await expect(preview).toContainText('Vald kopia (endast förhandsvisning)');
  assert.deepEqual(JSON.parse(await preview.locator('pre').textContent()),second);
  assert.deepEqual(await durable(late.p),reloaded);
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),cloudBefore);
  await expect(savedCopies.locator('[data-recovery-selection]')).toContainText('Endast lokal kopia');
  await expect(savedCopies.locator('[data-recovery-prepare]')).toHaveCount(0);
  pass('RECOVERY-VIEW-01 saved local copy selected read-only, exact history and active revision unchanged after reload');

 }finally{documents.set('/index.html',target);await one.c.close();await late.c.close()}

 // Local mail catcher only. Never print codes or fetch externally.
 async function mailCode(email,subject){
  const base='http://127.0.0.1:54324';
  for(let i=0;i<80;i++){
   try{
    const response=await fetch(base+'/api/v1/messages');
    if(response.ok){
     const result=await response.json(),message=(result.messages||[]).find(m=>m.Subject===subject&&m.To?.some(t=>t.Address===email));
     if(message){
      const detail=await (await fetch(base+'/api/v1/message/'+encodeURIComponent(message.ID))).json();
      const code=String(detail.Text||'')+' '+String(detail.HTML||'');
      const match=code.match(/Malix testkod:\s*(\d{6,10})/);if(match)return match[1];
     }
    }else{
     // Older disposable Inbucket API, also on loopback.
     const path='/api/v1/mailbox/'+encodeURIComponent(email.split('@')[0]),list=await fetch(base+path);
     if(list.ok){const messages=await list.json(),message=messages.find(m=>m.subject===subject);if(message){
      const detail=await (await fetch(base+path+'/'+encodeURIComponent(message.id))).json();
      const match=JSON.stringify(detail.body||{}).match(/Malix testkod:\s*(\d{6,10})/);if(match)return match[1];
     }}
    }
   }catch{}
   await new Promise(r=>setTimeout(r,250))
  }
  throw Error('local confirmation/recovery mail not received');
 }
 const registered={email:'account-'+require('node:crypto').randomUUID()+'@example.invalid'};
 const fresh=await boot(false,true,profileTarget);
 const panel=async page=>{
  await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=settingsHub]').click();
  const details=page.locator('#malixCloudPanel > details');
  if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
  return page.locator('#malixCloudPanel');
 };
 const logout=async page=>{
  const p=await panel(page);await p.locator('[data-cloud-logout]').click();await expect(page.locator('#malixAuthGate')).toBeVisible({timeout:20000});await expect(page.locator('main')).toBeHidden()
 };
 try{
  const {p,c}=fresh;
  await p.locator('[data-gate-email]').fill(registered.email);await p.locator('[data-gate-password]').fill(password);await p.locator('[data-gate-signup]').click();
  await expect(p.locator('[data-profile-code]')).toBeVisible({timeout:20000});assert.equal(await notLoaded(p),true);
  const code=await mailCode(registered.email,'Malix bekräftelse');
  // Incorrect code must not activate a session or app modules.
  const wrong=code.slice(0,-1)+String((Number(code.at(-1))+1)%10);
  await p.locator('[data-profile-code]').fill(wrong);await p.locator('[data-profile-verify]').click();
  await expect(p.locator('[data-gate-status]')).toContainText('kunde inte verifieras');
  assert.equal(await notLoaded(p),true);
  await p.locator('[data-profile-code]').fill(code);await p.locator('[data-profile-verify]').click();await loaded(p);
  const identity=await call(p,'identity');registered.id=identity.owner;
  const token=await login(registered.email);
  assert.deepEqual((await row('malix_4b5_state',registered.id,token)).state,{});
  assert.equal(await row('user_app_state',registered.id,token),null);
  const plan=()=>p.locator('#malixCloudPanel [data-profile-plan]');
  await panel(p);await expect(plan()).toHaveText('FREE – verifierad behörighet');
  await c.setOffline(true);await list(p,'Bevarad egen kontotext');await panel(p);
  await expect(p.locator('#malixCloudPanel [data-cloud-status]')).toContainText('Offline');
  await c.setOffline(false);await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  const saved=(await durable(p)).raw;assert.equal(JSON.parse(saved[sk])[0].text,'Bevarad egen kontotext');
  pass('ACCOUNT-4B-03 real email-confirmed signup, wrong code refused, empty authority, actual FREE offline write and durable sync');
  await grant(registered.id);await call(p,'refreshKitchenPlan');await expect(plan()).toHaveText('PLUS – verifierad behörighet');
  await logout(p);await loginForm(p,b);await loaded(p);assert.notEqual((await call(p,'identity')).owner,registered.id);
  assert.ok(!(await durable(p)).raw[sk]?.includes('Bevarad egen kontotext'));
  await panel(p);await expect(plan()).toHaveText('FREE – verifierad behörighet');
  await logout(p);await loginForm(p,registered);await loaded(p);await panel(p);await expect(plan()).toHaveText('PLUS – verifierad behörighet');
  assert.deepEqual((await durable(p)).raw,saved);await revoke(registered.id);await call(p,'refreshKitchenPlan');await expect(plan()).toHaveText('FREE – verifierad behörighet');
  pass('ACCOUNT-4B-04 verified FREE/PLUS, account switch and relogin with isolation and retained text');
  // TIMEOUT-01: hold actual SDK sign-out completion after SIGNED_OUT
  // has notified the app but before the coordinator's finally unlocks.
  // No artificial timer, repeat click, fabricated session or mocked auth.
  async function logoutRecoveryBoundary(iteration){
   await p.evaluate(({url,key})=>{
    const probe=window.supabase.createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'malix-timeout01-probe'}});
    const proto=Object.getPrototypeOf(probe.auth),original=proto.signOut;
    if(typeof original!=='function')throw Error('TIMEOUT-01 SDK seam unavailable');
    let release;
    const barrier=new Promise(resolve=>{release=resolve});
    const test=window.timeout01Logout={entered:false,release:()=>release()};
    proto.signOut=async function(...args){
     const result=await original.apply(this,args);
     if(this!==probe.auth&&args[0]?.scope==='local'){
      proto.signOut=original;test.entered=true;await barrier;
     }
     return result;
    };
   },{url:api.origin,key:anon});
   try{
    await logout(p);
    await p.waitForFunction(()=>window.timeout01Logout?.entered===true);
    assert.equal(await call(p,'identity'),null);
    assert.equal(await p.evaluate(()=>malixAccountDataReady()),false);
    assert.equal(await p.locator('main').isHidden(),true);
    const forgot=p.locator('[data-gate-forgot]');
    await expect(forgot).toBeVisible();
    if(await forgot.isEnabled()){
     await forgot.click();
     const opened=await p.locator('[data-reset-email]').isVisible();
     console.log('TIMEOUT-01 REPRO '+JSON.stringify({iteration,visible:true,enabled:true,opened,identity:await call(p,'identity')}));
     assert.fail('TIMEOUT-01 visible password recovery was actionable before logout finished; clicked once, form opened='+opened);
    }
    await expect(forgot).toBeDisabled();
    await expect(p.locator('[data-gate-status]')).toContainText('Utloggningen slutförs');
   }finally{await p.evaluate(()=>window.timeout01Logout?.release())}
   const forgot=p.locator('[data-gate-forgot]');await expect(forgot).toBeEnabled();
   await forgot.click();await expect(p.locator('[data-reset-email]')).toBeVisible();
   assert.equal(await call(p,'identity'),null);
   assert.equal(await p.evaluate(()=>malixAccountDataReady()),false);
   await expect(p.locator('main')).toBeHidden();
   pass('TIMEOUT-01 iteration '+iteration+' actual logout completion held, visible control disabled, one click after release opens reset without account data');
  }
  for(let iteration=1;iteration<=3;iteration++){
   await logoutRecoveryBoundary(iteration);
   if(iteration<3){await p.locator('[data-reset-back]').click();await loginForm(p,registered);await loaded(p);assert.deepEqual((await durable(p)).raw,saved)}
  }
  await p.locator('[data-reset-email]').fill(registered.email);await p.locator('[data-reset-send]').click();
  await expect(p.locator('[data-profile-code]')).toBeVisible({timeout:20000});
  const resetCode=await mailCode(registered.email,'Malix återställning'),newPassword=password+'-changed';
  await p.locator('[data-profile-code]').fill(resetCode);await p.locator('[data-profile-new]').fill(newPassword);await p.locator('[data-profile-again]').fill(newPassword);
  await p.locator('[data-profile-verify]').click();await expect(p.locator('[data-gate-status]')).toContainText('Lösenordet är ändrat.',{timeout:20000});
  assert.equal(await p.evaluate(()=>malixAccountDataReady()),false);
  await loginForm(p,registered);await expect(p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.');
  await loginForm(p,registered,newPassword);await loaded(p);assert.deepEqual((await durable(p)).raw,saved);
  pass('ACCOUNT-4B-05 real password recovery mail, no app session until fresh sign-in, old password refused and history preserved');
  const ap=await panel(p);await ap.locator('summary').filter({hasText:'Hantera appuppgifter'}).click();
  holdProfileResponse('erase');p.once('dialog',d=>d.accept());await ap.locator('[data-cloud-delete]').click();await waitHeld();
  await expect(p.locator('main')).toBeHidden();await p.goto('about:blank');release();
  await profileOpen(p);await expect.poll(async()=> (await durable(p)).mode,{timeout:20000}).toBe('empty');
  const afterToken=await login(registered.email,newPassword);
  assert.equal(await row('malix_4b5_state',registered.id,afterToken),null);
  assert.equal(await row('user_app_state',registered.id,afterToken),null);
  assert.deepEqual((await durable(p)).raw,{});
  await loginForm(p,registered,newPassword);await expect(p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.');
  assert.equal(await p.evaluate(()=>malixAccountDataReady()),false);
  pass('ACCOUNT-4B-06 explicit app-data erasure, lost receipt, durable tombstone and no resurrection; authentication account remains');
 }finally{documents.set('/index.html',target);await fresh.c.close()}

 // Full identity deletion in a fresh profile with no retained legacy sources.
 const doomed=await boot(false,true,profileTarget);
 try{
  const {p}=doomed;const otherBefore=(await row('malix_4b5_state',f.id,await login(f.email))).state;
  await loginForm(p,b);await loaded(p);
  const identity=await call(p,'identity');assert.equal(identity.owner,b.id);
  const ap=await panel(p);await ap.locator('summary').filter({hasText:'Hantera appuppgifter'}).click();
  p.once('dialog',d=>d.dismiss());await ap.locator('[data-profile-delete-identity]').click();
  assert.ok(await row('malix_4b5_state',b.id,await login(b.email)));
  p.once('dialog',d=>d.accept());await ap.locator('[data-profile-delete-identity]').click();
  await expect(p.locator('[data-profile-finish-identity]')).toBeVisible({timeout:20000});
  assert.equal((await durable(p)).mode,'empty');await expect(p.locator('main')).toBeHidden();
  // Interrupt after app-data removal, before final identity deletion.
  await p.reload();await expect(p.locator('[data-profile-finish-identity]')).toBeVisible({timeout:20000});
  await p.locator('[data-profile-finish-identity]').click();
  await expect(p.locator('[data-gate-status]')).toContainText('Inloggningskontot och verifierade appuppgifter är raderade.',{timeout:20000});
  await assert.rejects(()=>login(b.email));
  assert.equal(sessionExists(identity),false);
  assert.deepEqual((await durable(p)).raw,{});
  assert.deepEqual((await row('malix_4b5_state',f.id,await login(f.email))).state,otherBefore);
  await loginForm(p,b);await expect(p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.');
  pass('FINAL-4B-01 confirmed local identity deletion after interrupted data removal, failed old login and other account unchanged');
 }finally{documents.set('/index.html',target);await doomed.c.close()}

 // RETIRE-4B-01: an already open legacy tab shares the migrating profile.
 // Exercise only ordinary form, account panel and reload flows.
 const retirementAccount=await newFixture('legacy-retirement-same-profile',source);
 const retirement=await boot(false,true);
 try{
  const {p,c}=retirement;
  await loginForm(p,retirementAccount);
  await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
  await p.waitForFunction(()=>window.malixAccountDataReady?.(true));
  const peer=await c.newPage();peer.setDefaultTimeout(12000);
  await peer.goto(origin+'/index.html');
  await expect(peer.locator('#malixAuthGate')).toBeHidden({timeout:30000});
  await peer.waitForFunction(()=>window.malixAccountDataReady?.(true));
  await go(peer,'freeShoppingList');
  await peer.locator('#freeShoppingInput').fill('Äldre öppen fliks utkast');
  const originalSource=await sourceMap(peer);
  await p.goto('about:blank');
  documents.set('/index.html',profileTarget);
  await profileOpen(p);await loginForm(p,retirementAccount);await loaded(p);
  assert.deepEqual(await sourceMap(p),originalSource);
  // A normal new-authority write must not touch the retained legacy source.
  await list(p,'Ny verifierad registrering');
  const authority=(await durable(p)).raw;
  const access=await login(retirementAccount.email);
  await expect.poll(async()=> (await row('malix_4b5_state',retirementAccount.id,access)).state,{timeout:20000}).toEqual(authority);
  const oldServer=await row('user_app_state',retirementAccount.id,access);
  assert.deepEqual(await sourceMap(peer),originalSource);
  // Already open legacy tab must visibly refuse a new save.
  await peer.locator('#freeShoppingAdd').click();
  await expect(peer.locator('#freeShoppingStatus')).not.toBeEmpty();
  await expect(peer.locator('#freeShoppingStatus')).not.toContainText('Tillagt');
  await expect(peer.locator('#freeShoppingItems')).not.toContainText('Äldre öppen fliks utkast');
  assert.deepEqual(await sourceMap(peer),originalSource);
  const oldPanel=await panel(peer);
  await oldPanel.locator('[data-cloud-push]').click();
  await expect(oldPanel.locator('[data-cloud-status]')).toContainText('Synkningen är stoppad.');
  await expect(oldPanel.locator('[data-cloud-summary-status]')).toHaveText('Pausad');
  assert.deepEqual(await row('user_app_state',retirementAccount.id,access),oldServer);
  assert.deepEqual((await row('malix_4b5_state',retirementAccount.id,access)).state,authority);
  assert.deepEqual((await durable(p)).raw,authority);
  // Reload the old app document, keeping the browser's persisted source.
  documents.set('/index.html',index);
  await peer.reload();
  await expect(peer.locator('#malixAuthGate')).toBeHidden({timeout:30000});
  const reloadedPanel=await panel(peer);
  await expect(reloadedPanel.locator('[data-cloud-summary-status]')).toHaveText('Pausad');
  await reloadedPanel.locator('[data-cloud-push]').click();
  await expect(reloadedPanel.locator('[data-cloud-status]')).toContainText('Synkningen är stoppad.');
  assert.deepEqual(await sourceMap(peer),originalSource);
  assert.deepEqual(await row('user_app_state',retirementAccount.id,access),oldServer);
  assert.deepEqual((await row('malix_4b5_state',retirementAccount.id,access)).state,authority);
  assert.deepEqual((await durable(p)).raw,authority);
  pass('RETIRE-4B-01 already open legacy tab and legacy reload pause writes and sync, retained source and new authority unchanged');
 }finally{documents.set('/index.html',target);await retirement.c.close()}

 // ORIGINAL-4B-04: isolated, independent account with a fully synchronized
 // retained original. Inject only synthetic transport/storage failures.
 const originalDeleteAccount=await newFixture('profile-original-retirement',source);
 const originalDelete=await boot(false,true);
 try{
  const {p,c}=originalDelete,receiptKey='malixProfileMigrationV1',journalKey='malixOriginalRetirementV1';
  await loginForm(p,originalDeleteAccount);
  await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
  await p.waitForFunction(()=>window.malixAccountDataReady?.(true));
  const old=await sourceMap(p),meta=await p.evaluate(()=>localStorage['malix-cloud-meta-v2']);
  const access=await login(originalDeleteAccount.email);
  const oldServer=await row('user_app_state',originalDeleteAccount.id,access);
  const other=await row('malix_4b5_state',f.id,await login(f.email));
  await c.addInitScript(()=>{
   const remove=Storage.prototype.removeItem;let count=0;
   Storage.prototype.removeItem=function(key){
    if(this===localStorage&&window.originalRetirementTestFault&&String(key).startsWith('malix-')&&++count===2)throw Error('synthetic interrupted removal');
    return remove.call(this,key);
   };
  });
  await p.goto('about:blank');documents.set('/index.html',profileTarget);
  await profileOpen(p);await loginForm(p,originalDeleteAccount);await loaded(p);
  const authority=(await durable(p)).raw;
  assert.deepEqual(authority,old);
  await expect.poll(async()=> (await row('malix_4b5_state',originalDeleteAccount.id,access)).state).toEqual(authority);
  const authoritativeCloud=await row('malix_4b5_state',originalDeleteAccount.id,access);
  const originalReceipt=await p.evaluate(k=>localStorage[k],receiptKey);
  const getControls=async()=>{
   const account=await panel(p);
   const details=account.locator('details:has(> [data-profile-originals])');
   if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
   return {button:account.locator('[data-profile-delete-original]'),status:account.locator('[data-profile-retirement-status]'),account};
  };
  const unchanged=async()=>{
   assert.deepEqual(await sourceMap(p),old);
   assert.equal(await p.evaluate(k=>localStorage[k]??null,journalKey),null);
   assert.deepEqual((await durable(p)).raw,authority);
   assert.deepEqual(await row('malix_4b5_state',originalDeleteAccount.id,access),authoritativeCloud);
  };
  let ui=await getControls();
  // The actual IDB writer marks this account dirty even when two opposite
  // operations restore the exact original bytes. Click before automatic sync
  // can settle the revision, so no other preflight condition masks dirty.
  const dirtyState=await p.evaluate(async date=>{
   await malixActiveStorage.adjustWater(date,200);
   await malixActiveStorage.adjustWater(date,-200);
   const v=await malixActiveStorage.syncView();
   document.querySelector('[data-profile-delete-original]').click();
   return v;
  },today);
  assert.equal(dirtyState.dirty,true);assert.deepEqual(dirtyState.raw,authority);
  await expect(ui.status).toContainText('Raderingen kunde inte bekräftas');
  await unchanged();
  await expect.poll(async()=> (await durable(p)).dirty,{timeout:20000}).toBe(false);
  await unchanged();
  pass('ORIGINAL-4B-05a dirty IDB revision with exact original and cloud data refuses original retirement before confirmation');
  // Invalid receipt and unrelated old backup refuse even before confirmation.
  await p.evaluate(k=>localStorage[k]=JSON.stringify({...JSON.parse(localStorage[k]),digest:'invalid-test'}),receiptKey);
  await ui.button.click();await expect(ui.status).toContainText('Raderingen kunde inte bekräftas');
  await unchanged();
  await p.evaluate(({k,v})=>localStorage[k]=v,{k:receiptKey,v:originalReceipt});
  await p.evaluate(()=>localStorage['malixRecoveryBackupV1']='syntetisk separat kopia');
  await ui.button.click();await expect(ui.status).toContainText('Raderingen kunde inte bekräftas');
  assert.equal(await p.evaluate(()=>localStorage['malixRecoveryBackupV1']),'syntetisk separat kopia');
  await p.evaluate(()=>delete localStorage['malixRecoveryBackupV1']);await unchanged();
  // TRANSITION-4B-01: seed exact legacy account-key format and realistic
  // serialized archive bytes (including a foreign owner and damaged data).
  const legacyRecoveryKey=id=>'malixRecoveryBackupV1:'+encodeURIComponent(id);
  const legacyRecoveryBytes=(id,label)=>{
   const recoveryId='transition-4b-01-'+label,createdAt='2026-01-01T00:00:00.000Z';
   return JSON.stringify({version:1,recoveryId,userId:id,createdAt,backups:['LOCAL','REMOTE'].map(source=>({recoveryId,userId:id,createdAt,source,snapshot:{'malix-transition-test':label},remoteUpdatedAt:oldServer.updated_at}))});
  };
  const legacyArchives=[
   [legacyRecoveryKey(originalDeleteAccount.id),legacyRecoveryBytes(originalDeleteAccount.id,'own-archive')],
   [legacyRecoveryKey(f.id),legacyRecoveryBytes(f.id,'foreign-archive')],
   ['malixRecoveryBackupV1:', '{damaged-archive'],
   [legacyRecoveryKey('unknown/owner'),'']
  ];
  const seedArchive=async([k,v])=>p.evaluate(({k,v})=>localStorage[k]=v,{k,v});
  const removeArchive=async([k])=>p.evaluate(k=>delete localStorage[k],k);
  const exactArchive=async([k,v])=>assert.equal(await p.evaluate(k=>localStorage[k],k),v);
  const fencedArchive=async([k])=>assert.deepEqual(await p.evaluate(k=>{
   const read=localStorage.getItem(k);let write=false,remove=false;
   try{localStorage.setItem(k,'must-not-replace')}catch(e){write=e.message==='profile-legacy-fenced'}
   try{localStorage.removeItem(k)}catch(e){remove=e.message==='profile-legacy-fenced'}
   return {read,write,remove};
  },k),{read:null,write:true,remove:true});
  for(const archive of legacyArchives){
   await seedArchive(archive);
   let confirmed=false;const unexpected=async d=>{confirmed=true;await d.dismiss()};
   p.on('dialog',unexpected);
   try{await ui.button.click();await expect(ui.status).toContainText('Raderingen kunde inte bekräftas')}finally{p.off('dialog',unexpected)}
   assert.equal(confirmed,false);await fencedArchive(archive);await exactArchive(archive);await unchanged();
   await removeArchive(archive);
  }
  pass('TRANSITION-4B-01-01 scoped own, foreign, malformed and empty unknown legacy archives independently block original removal and normal storage access');
  // A foreign archive must not become part of the current original or IDB.
  for(const a of legacyArchives)await seedArchive(a);
  await p.reload();await loaded(p);ui=await getControls();
  await ui.account.locator('[data-profile-originals]').click();
  await expect(ui.account.locator('[data-profile-original-preview]')).toContainText('Endast granskning');
  await expect(ui.account.locator('[data-profile-original-preview]')).not.toContainText('foreign-archive');
  await expect(ui.account.locator('[data-profile-original-preview]')).not.toContainText('own-archive');
  await unchanged();
  for(const a of legacyArchives){await fencedArchive(a);await exactArchive(a)}
  await ui.account.locator('[data-cloud-logout]').click();
  await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:20000});
  await loginForm(p,f);await expect(p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.');
  for(const a of legacyArchives)await exactArchive(a);
  await loginForm(p,originalDeleteAccount);await loaded(p);ui=await getControls();
  await unchanged();
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),other);
  for(const a of legacyArchives){await exactArchive(a);await removeArchive(a)}
  pass('TRANSITION-4B-01-02 reload and refused foreign-account transition preserve exact archive bytes and both authorities');
  p.once('dialog',async dialog=>{holdProfileResponse('read');await dialog.accept()});
  await ui.button.click();await waitHeld();
  try{await seedArchive(legacyArchives[0])}finally{release()}
  await expect(ui.status).toContainText('Raderingen kunde inte bekräftas');
  await exactArchive(legacyArchives[0]);await unchanged();
  await removeArchive(legacyArchives[0]);
  pass('TRANSITION-4B-01-03 legacy archive appearing after confirmation stops original retirement before removal');
  // A lost preflight response has no destructive side effects.
  let lost=false;
  await c.route('**/bridge',async route=>{
   if(!lost&&route.request().postDataJSON()?.action==='import-conflicts'){lost=true;return route.abort('failed')}
   return route.fallback();
  });
  await ui.button.click();await expect(ui.status).toContainText('Raderingen kunde inte bekräftas');
  assert.equal(lost,true);await unchanged();
  await c.unroute('**/bridge');
  let dialogText='';
  p.once('dialog',async dialog=>{dialogText=dialog.message();await dialog.dismiss()});
  await ui.button.click();await expect(ui.status).toContainText('Raderingen avbröts');
  assert.ok(dialogText.includes('inte att återställa från den här enheten'));
  assert.ok(dialogText.includes(sk));await unchanged();
  // A receipt changes while the second, post-confirmation authority read
  // is outstanding. The earlier confirmation cannot authorize that change.
  p.once('dialog',async dialog=>{holdProfileResponse('read');await dialog.accept()});
  await ui.button.click();await waitHeld();
  try{
   await p.evaluate(k=>localStorage[k]=JSON.stringify({...JSON.parse(localStorage[k]),digest:'changed-after-confirmation'}),receiptKey);
  }finally{release()}
  await expect(ui.status).toContainText('Raderingen kunde inte bekräftas');
  await p.evaluate(({k,v})=>localStorage[k]=v,{k:receiptKey,v:originalReceipt});await unchanged();
  pass('ORIGINAL-4B-04a damaged or changed receipt, unrelated backup, lost response and cancelled confirmation preserve original and authority');
  // Interrupt after a real first removal: the verified complete copy must
  // survive and neither normal reload nor another account may consume it.
  await p.evaluate(()=>window.originalRetirementTestFault=true);
  p.once('dialog',d=>d.accept());await ui.button.click();
  await expect(ui.status).toContainText('Raderingen kunde inte slutföras');
  const journal=await p.evaluate(k=>localStorage[k],journalKey),saved=JSON.parse(journal);
  assert.equal(saved.owner,originalDeleteAccount.id);
  assert.equal(saved.entries['malix-cloud-meta-v2'],meta);
  assert.deepEqual(Object.fromEntries(Object.entries(saved.entries).filter(([k])=>k in old)),old);
  assert.ok(Object.keys(await sourceMap(p)).length<Object.keys(old).length);
  assert.equal(JSON.parse(await p.evaluate(k=>localStorage[k],receiptKey)).state,'retiring');
  assert.deepEqual((await durable(p)).raw,authority);
  await p.reload();await loaded(p);
  assert.equal(await p.evaluate(k=>localStorage[k],journalKey),journal);
  assert.deepEqual((await durable(p)).raw,authority);
  ui=await getControls();
  // A new page must not report deletion complete while a full original
  // remains in the journal. Both broader deletion paths must still refuse.
  await expect(ui.status).not.toContainText('Äldre original på den här enheten är raderade.');
  await ui.account.locator('summary').filter({hasText:'Hantera appuppgifter'}).click();
  for(const selector of ['[data-cloud-delete]','[data-profile-delete-identity]']){
   p.once('dialog',d=>d.accept());await ui.account.locator(selector).click();
   await expect(ui.account.locator('[data-cloud-status]')).toContainText('Radering stoppad');
   await expect(p.locator('[data-profile-finish-identity]')).toHaveCount(0);
   assert.equal(await p.evaluate(k=>localStorage[k],journalKey),journal);
   assert.deepEqual((await durable(p)).raw,authority);
   assert.deepEqual(await row('malix_4b5_state',originalDeleteAccount.id,access),authoritativeCloud);
  }
  pass('ORIGINAL-4B-05d interrupted retirement after reload never reports complete and blocks both broader erasure choices with journal intact');
  await ui.account.locator('[data-cloud-logout]').click();
  await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:20000});
  await loginForm(p,f);await expect(p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.');
  assert.equal(await p.evaluate(k=>localStorage[k],journalKey),journal);
  await loginForm(p,originalDeleteAccount);await loaded(p);
  ui=await getControls();
  p.once('dialog',d=>d.accept());await ui.button.click();
  await expect(ui.status).toContainText('Äldre original på den här enheten är raderade.');
  assert.deepEqual(await sourceMap(p),{});
  assert.equal(await p.evaluate(k=>localStorage[k]??null,journalKey),null);
  assert.equal(await p.evaluate(()=>localStorage['malix-cloud-meta-v2']??null),null);
  assert.equal(await p.evaluate(()=>localStorage['malixLocalOwnerV1']??null),null);
  assert.equal(JSON.parse(await p.evaluate(k=>localStorage[k],receiptKey)).state,'retired');
  assert.deepEqual((await durable(p)).raw,authority);
  assert.deepEqual(await row('malix_4b5_state',originalDeleteAccount.id,access),authoritativeCloud);
  assert.deepEqual(await row('user_app_state',originalDeleteAccount.id,access),oldServer);
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),other);
  await p.reload();await loaded(p);ui=await getControls();
  await ui.button.click();await expect(ui.status).toContainText('Inga äldre original finns');
  assert.deepEqual(await sourceMap(p),{});
  assert.deepEqual((await durable(p)).raw,authority);
  // A retired profile is not a new local legacy owner, nor a new import.
  const legacy=await c.newPage();legacy.setDefaultTimeout(12000);
  documents.set('/index.html',index);await legacy.goto(origin+'/index.html');
  await expect(legacy.locator('#malixAuthGate')).toBeVisible();
  assert.deepEqual(await sourceMap(legacy),{});
  assert.equal(await legacy.evaluate(()=>localStorage['malixLocalOwnerV1']??null),null);
  assert.equal(JSON.parse(await legacy.evaluate(k=>localStorage[k],receiptKey)).state,'retired');
  await legacy.close();
  pass('ORIGINAL-4B-04b interrupted removal preserves complete journal, foreign account refused, explicit retry retires only original, reload does not import it');
  // Only after separately retiring the original may the existing app-data
  // deletion operate. Cancel first, then confirm; login identity must remain.
  ui=await getControls();
  const management=ui.account.locator('details:has(> [data-cloud-delete])');
  if(!await management.evaluate(x=>x.open))await management.locator(':scope > summary').click();
  // With no remaining original, each archive by itself must block both
  // destructive account controls; no other preflight condition masks it.
  for(const archive of [['malixRecoveryBackupV1','bare-archive'],...legacyArchives]){
   await seedArchive(archive);
   for(const selector of ['[data-cloud-delete]','[data-profile-delete-identity]']){
    p.once('dialog',d=>d.accept());await ui.account.locator(selector).click();
    await expect(ui.account.locator('[data-cloud-status]')).toContainText('Radering stoppad');
    assert.deepEqual((await durable(p)).raw,authority);
    assert.deepEqual(await row('malix_4b5_state',originalDeleteAccount.id,access),authoritativeCloud);
    assert.deepEqual(await row('user_app_state',originalDeleteAccount.id,access),oldServer);
    assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),other);
    await expect(p.locator('[data-profile-finish-identity]')).toHaveCount(0);
    await login(originalDeleteAccount.email);
    await exactArchive(archive);
   }
   await fencedArchive(archive);await exactArchive(archive);await removeArchive(archive);
  }
  pass('TRANSITION-4B-01-04 bare and scoped archives independently block app-data and permanent identity deletion after original retirement');
  p.once('dialog',d=>d.dismiss());await ui.account.locator('[data-cloud-delete]').click();
  assert.deepEqual(await row('malix_4b5_state',originalDeleteAccount.id,access),authoritativeCloud);
  assert.deepEqual((await durable(p)).raw,authority);
  p.once('dialog',d=>d.accept());await ui.account.locator('[data-cloud-delete]').click();
  await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:20000});
  await expect.poll(async()=> (await durable(p)).mode,{timeout:20000}).toBe('empty');
  const remainingLogin=await login(originalDeleteAccount.email);
  assert.equal(await row('malix_4b5_state',originalDeleteAccount.id,remainingLogin),null);
  assert.equal(await row('user_app_state',originalDeleteAccount.id,remainingLogin),null);
  assert.deepEqual(await sourceMap(p),{});
  assert.equal(JSON.parse(await p.evaluate(k=>localStorage[k],receiptKey)).state,'retired');
  assert.equal(await p.evaluate(k=>localStorage[k]??null,journalKey),null);
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),other);
  await loginForm(p,originalDeleteAccount);await expect(p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.');
  pass('ORIGINAL-4B-05e separately confirmed app-data deletion after original retirement preserves login identity, other owner and retirement fence');
 }finally{documents.set('/index.html',target);await originalDelete.c.close()}

 // ORIGINAL-4B-05: independent synthetic migrated accounts. Create a
 // durable local conflict without changing matching current data, and verify
 // the separate permanent-identity path after a fresh original retirement.
 for(const purpose of ['dirty','local-conflict','identity']){
  const fixture=await newFixture('profile-original-05-'+purpose,source);
  const entry=await boot(false,true);
  try{
   const {p}=entry,receiptKey='malixProfileMigrationV1',journalKey='malixOriginalRetirementV1';
   await loginForm(p,fixture);await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
   await p.waitForFunction(()=>window.malixAccountDataReady?.(true));
   const original=await sourceMap(p),token=await login(fixture.email);
   await p.goto('about:blank');documents.set('/index.html',profileTarget);
   await profileOpen(p);await loginForm(p,fixture);await loaded(p);
   const before=await row('malix_4b5_state',fixture.id,token),oldServer=await row('user_app_state',fixture.id,token);
   const otherBefore=await row('malix_4b5_state',f.id,await login(f.email));
   let account=await panel(p);
   const details=account.locator('details:has(> [data-profile-originals])');
   if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
   const button=account.locator('[data-profile-delete-original]'),status=account.locator('[data-profile-retirement-status]');
   assert.deepEqual((await durable(p)).raw,original);
   assert.deepEqual(before.state,original);
   if(purpose==='dirty'){
    // A real user entry made offline remains unsynced after reconnect:
    // block only outbound sync saves, not the read-only deletion preflight.
    let refusedSaves=0,preflights=0;
    await entry.c.route('**/bridge',async route=>{
     if(route.request().postDataJSON()?.action==='save'){refusedSaves++;return route.abort('failed')}
     if(route.request().postDataJSON()?.action==='import-conflicts')preflights++;
     return route.fallback();
    });
    await entry.c.setOffline(true);
    await list(p,'Osynkad uppgift före originalradering');
    const pending=await durable(p);assert.equal(pending.dirty,true);
    assert.ok(pending.raw[sk].includes('Osynkad uppgift före originalradering'));
    account=await panel(p);
    if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
    await button.click();await expect(status).toContainText('Raderingen kunde inte bekräftas');
    await entry.c.setOffline(false);
    await expect.poll(()=>refusedSaves,{timeout:20000}).toBeGreaterThan(0);
    await expect(account.locator('[data-cloud-status]')).toContainText('Synkningen är inte klar');
    await button.click();await expect.poll(()=>preflights,{timeout:10000}).toBeGreaterThan(0);
    await expect(button).toBeEnabled();await expect(status).toContainText('Raderingen kunde inte bekräftas');
    assert.deepEqual((await durable(p)).raw,pending.raw);assert.equal((await durable(p)).dirty,true);
    assert.deepEqual(await sourceMap(p),original);
    assert.equal(await p.evaluate(k=>localStorage[k]??null,journalKey),null);
    assert.deepEqual(await row('malix_4b5_state',fixture.id,token),before);
    assert.deepEqual(await row('user_app_state',fixture.id,token),oldServer);
    pass('ORIGINAL-4B-05a2 actual unsynced user entry blocks original retirement offline and online after failed sync, all stores preserved');
   }else if(purpose==='local-conflict'){
    // Create a real durable archive through the existing IDB conflict API,
    // with an independent synthetic candidate; no fake app/server response.
    const archive=await p.evaluate(async({version,key})=>{
     const start=await malixActiveStorage.syncView();
     await malixActiveStorage.recordConflict(start,{version,raw:{...start.raw,[key]:'{"synthetic":"conflicting candidate"}'}});
     return {start:await malixActiveStorage.syncView(),conflicts:await malixActiveStorage.listConflicts()};
    },{version:before.updated_at,key:'malix-future-test'});
    assert.equal(archive.start.dirty,false);
    assert.deepEqual(archive.start.raw,original);assert.equal(archive.conflicts.length,1);
    await button.click();await expect(status).toContainText('Raderingen kunde inte bekräftas');
    assert.deepEqual(await sourceMap(p),original);
    assert.deepEqual((await durable(p)).conflicts,archive.conflicts);
    assert.deepEqual((await durable(p)).raw,original);
    assert.equal(await p.evaluate(k=>localStorage[k]??null,journalKey),null);
    assert.deepEqual(await row('malix_4b5_state',fixture.id,token),before);
    assert.deepEqual(await row('user_app_state',fixture.id,token),oldServer);
    pass('ORIGINAL-4B-05b clean matching authority with a durable unresolved local conflict refuses original retirement and preserves archive');
   }else{
    p.once('dialog',d=>d.accept());await button.click();
    await expect(status).toContainText('Äldre original på den här enheten är raderade.');
    assert.deepEqual(await sourceMap(p),{});assert.deepEqual((await durable(p)).raw,original);
    assert.deepEqual(await row('malix_4b5_state',fixture.id,token),before);
    const identity=await call(p,'identity'),management=account.locator('details:has(> [data-cloud-delete])');
    if(!await management.evaluate(x=>x.open))await management.locator(':scope > summary').click();
    p.once('dialog',d=>d.dismiss());await account.locator('[data-profile-delete-identity]').click();
    assert.deepEqual(await row('malix_4b5_state',fixture.id,token),before);
    p.once('dialog',d=>d.accept());await account.locator('[data-profile-delete-identity]').click();
    await expect(p.locator('[data-profile-finish-identity]')).toBeVisible({timeout:20000});
    assert.equal((await durable(p)).mode,'empty');
    // First confirmation did not remove the identity; re-login is still possible.
    const pendingToken=await login(fixture.email);
    assert.equal(await row('malix_4b5_state',fixture.id,pendingToken),null);
    assert.equal(await row('user_app_state',fixture.id,pendingToken),null);
    await p.reload();await expect(p.locator('[data-profile-finish-identity]')).toBeVisible({timeout:20000});
    await p.locator('[data-profile-finish-identity]').click();
    await expect(p.locator('[data-gate-status]')).toContainText('Inloggningskontot och verifierade appuppgifter är raderade.',{timeout:20000});
    await assert.rejects(()=>login(fixture.email));assert.equal(sessionExists(identity),false);
    assert.deepEqual((await durable(p)).raw,{});assert.deepEqual(await sourceMap(p),{});
    assert.equal(JSON.parse(await p.evaluate(k=>localStorage[k],receiptKey)).state,'retired');
    assert.equal(await p.evaluate(k=>localStorage[k]??null,journalKey),null);
    assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),otherBefore);
    pass('ORIGINAL-4B-05f separately confirmed permanent identity deletion after original retirement, no resurrection or other-owner change');
   }
  }finally{documents.set('/index.html',target);await entry.c.close()}
 }

 // LEGACY-SLEEP-01: actual legacy form, no direct storage writes.
 // Report a product regression separately; keep the independent import fixture intact.
 const legacySleepAccount=await newFixture('legacy-sleep-regression',source);
 const legacySleep=await boot(false,true);
 try{
  const {p,c}=legacySleep;
  await loginForm(p,legacySleepAccount);
  await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
  await p.waitForFunction(()=>window.malixAccountDataReady?.(true));
  const open=async()=>{
   await p.locator('#homeButton').click();
   await p.locator('#home [data-calm-open=careHub]').click();
   await p.locator('#careHub [data-care=careRecoverHub]').click();
   await p.locator('#careRecoverHub [data-care=careSleep]').click();
   await expect(p.locator('#careSleep')).toBeVisible();
  };
  await c.setOffline(true);
  await open();
  const expected='Syntetiskt äldre sömnbehov: åäö, egen text.';
  const before=JSON.parse((await sourceMap(p))[sleep]);
  await expect(p.locator('#saveSleep')).toBeEnabled();
  await p.locator('#sleepNeed').fill(expected);
  await expect(p.locator('#sleepNeed')).toHaveValue(expected);
  console.log('LEGACY-SLEEP-01 input '+JSON.stringify({expected,actual:await p.locator('#sleepNeed').inputValue()}));
  // Cross the legacy delayed-initialization window before saving offline.
  await p.waitForTimeout(150);
  await expect(p.locator('#sleepNeed')).toHaveValue(expected);
  await p.locator('#saveSleep').click();
  await expect(p.locator('#sleepStatus')).toContainText('Sparat för idag');
  const saved=JSON.parse((await sourceMap(p))[sleep]);
  console.log('LEGACY-SLEEP-01 persisted '+JSON.stringify({expected,actual:saved[0]?.need}));
  assert.equal(saved.length,before.length+1);
  assert.deepEqual(saved.slice(1),before);
  assert.equal(saved[0].need,expected,'LEGACY-SLEEP-01 product regression: saved need differs from actual input');
  // The actual save and readback above were offline; reconnect for navigation.
  await c.setOffline(false);
  await p.reload();
  await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
  await p.waitForFunction(()=>window.malixAccountDataReady?.(true));
  const reloaded=JSON.parse((await sourceMap(p))[sleep]);
  console.log('LEGACY-SLEEP-01 reloaded '+JSON.stringify({expected,actual:reloaded[0]?.need}));
  assert.equal(reloaded[0]?.need,expected,'LEGACY-SLEEP-01 exact need after reload');
  assert.deepEqual(reloaded,saved,'LEGACY-SLEEP-01 persisted history changed after reload');
  pass('LEGACY-SLEEP-01 actual legacy need input, save and reload preserve exact text');
 }finally{await legacySleep.c.close()}

 // Two independent old profiles change the same historical data before transition.
 const conflictAccount=await newFixture('legacy-import-conflict',source);
 const olderA=await boot(false,true),olderB=await boot(false,true);
 try{
  for(const entry of [olderA,olderB]){
   await loginForm(entry.p,conflictAccount);await expect(entry.p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
   await entry.p.waitForFunction(()=>window.malixAccountDataReady?.(true));
   await entry.c.setOffline(true);
   // Synthetic pre-existing offline records: the import test must start
   // from exact known persisted source text, rather than relying on legacy
   // form behavior (the first run found empty need text in that old form).
   const ownText=entry===olderA?'Äldre konflikt A':'Äldre konflikt B';
   await entry.p.evaluate(({key,ownText})=>{
    const rows=JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key,JSON.stringify([{date:new Date().toISOString(),need:ownText,unknown:{preserve:true}},...rows]));
   },{key:sleep,ownText});
   assert.equal(JSON.parse((await sourceMap(entry.p))[sleep])[0].need,ownText);
  }
  const origA=await sourceMap(olderA.p),origB=await sourceMap(olderB.p);
  for(const entry of [olderA,olderB]){await entry.p.goto('about:blank');await entry.c.setOffline(false)}
  documents.set('/index.html',profileTarget);
  await profileOpen(olderA.p);await loginForm(olderA.p,conflictAccount);await loaded(olderA.p);
  await profileOpen(olderB.p);await loginForm(olderB.p,conflictAccount);
  const host=olderB.p.locator('#malixAuthGate');
  await expect(host).toContainText('Övergången är pausad',{timeout:20000});
  await expect(olderB.p.locator('main')).toBeHidden();assert.deepEqual(await sourceMap(olderB.p),origB);
  const detail=host.locator('[data-import-entries] > details').first();await detail.locator(':scope > summary').click();
  const local=detail.locator(':scope > details').first();await local.locator(':scope > summary').click();
  await expect(local.locator('pre')).toContainText('Äldre konflikt B');
  await local.locator('[data-import-copy]').click();await expect(host.locator('[data-gate-status]')).toContainText('Separat återställningskopia sparad.');
  assert.deepEqual((await row('malix_4b5_state',conflictAccount.id,await login(conflictAccount.email))).state,origA);
  await olderB.p.reload();await expect(host).toContainText('Övergången är pausad',{timeout:20000});
  assert.deepEqual(await sourceMap(olderB.p),origB);await expect(olderB.p.locator('main')).toBeHidden();
  pass('FINAL-4B-02 older-client import conflict shows alternatives and saves separate verified copy, source and cloud remain unchanged after reload');
  // The paused source has no destructive UI. The already migrated sibling
  // has an exact verified source matching authority, but the live account
  // import conflict must also block its attempt.
  await expect(olderB.p.locator('[data-profile-delete-original]')).toHaveCount(0);
  const importDeleteControls=async()=>{
   const account=await panel(olderA.p),details=account.locator('details:has(> [data-profile-originals])');
   if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
   return {button:account.locator('[data-profile-delete-original]'),status:account.locator('[data-profile-retirement-status]')};
  };
  const importDelete=await importDeleteControls(),importProof=await login(conflictAccount.email);
  const originalAuthority=await row('malix_4b5_state',conflictAccount.id,importProof);
  assert.deepEqual((await durable(olderA.p)).raw,origA);
  assert.equal((await durable(olderA.p)).dirty,false);
  assert.deepEqual(originalAuthority.state,origA);
  await importDelete.button.click();await expect(importDelete.status).toContainText('Raderingen kunde inte bekräftas');
  assert.deepEqual(await sourceMap(olderA.p),origA);assert.deepEqual(await sourceMap(olderB.p),origB);
  assert.equal(await olderA.p.evaluate(()=>localStorage['malixOriginalRetirementV1']??null),null);
  assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,importProof),originalAuthority);
  pass('ORIGINAL-4B-05c1 unresolved real server import conflict blocks original retirement in matching active profile and paused sibling');
  const savedImports=host.locator('[data-saved-recovery-copies]');
  await expect(savedImports.locator('[data-recovery-select]')).toHaveCount(1);
  const ownerToken=await login(conflictAccount.email);
  const activeRead=await row('malix_4b5_state',conflictAccount.id,ownerToken);
  await savedImports.locator('[data-recovery-select]').click();
  await expect(savedImports.locator('[data-recovery-selection]')).toContainText('Vald kopia (endast förhandsvisning)');
  assert.deepEqual(JSON.parse(await savedImports.locator('[data-recovery-selection] pre').textContent()),origB);
  const variants=host.locator('[data-import-entries] > details > details pre');
  assert.deepEqual(JSON.parse(await variants.nth(0).textContent()),origB);
  assert.deepEqual(JSON.parse(await variants.nth(1).textContent()),origA);
  assert.deepEqual(await sourceMap(olderB.p),origB);
  assert.deepEqual(await sourceMap(olderA.p),origA);
  assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,ownerToken),activeRead);
  await expect(host.locator('[data-recovery-select]')).toHaveCount(1);
  pass('RECOVERY-VIEW-02 saved import copy selected after reload, both originals and active cloud revision unchanged');

  // A fresh profile can read the owner's saved server copy, then switch to
  // a different verified account. No previous preview or selection survives.
  const viewer=await boot(false,true,profileTarget);
  try{
   const {p}=viewer;
   await loginForm(p,conflictAccount);await loaded(p);
   assert.equal((await call(p,'identity')).owner,conflictAccount.id);
   let ap=await panel(p);
   await ap.locator('summary').filter({hasText:'Konflikter och återställningskopior'}).click();
   await ap.locator('[data-profile-conflicts]').click();
   await expect(ap.locator('[data-recovery-select]')).toHaveCount(1);
   await ap.locator('[data-recovery-select]').click();
   await expect(ap.locator('[data-recovery-selection]')).toContainText('Vald kopia (endast förhandsvisning)');
   assert.deepEqual(JSON.parse(await ap.locator('[data-recovery-selection] pre').textContent()),origB);
   await logout(p);
   await expect(p.locator('[data-recovery-selection]')).toHaveCount(0);
   await loginForm(p,f);await loaded(p);
   assert.equal((await call(p,'identity')).owner,f.id);
   const otherBefore=await durable(p);
   const otherCloud=await row('malix_4b5_state',f.id,await login(f.email));
   ap=await panel(p);
   await ap.locator('summary').filter({hasText:'Konflikter och återställningskopior'}).click();
   await ap.locator('[data-profile-conflicts]').click();
   await expect(ap.locator('[data-saved-recovery-copies]')).toContainText('Inga sparade återställningskopior för det här kontot.');
   await expect(ap.locator('[data-recovery-select]')).toHaveCount(0);
   await expect(ap.locator('[data-profile-archives]')).not.toContainText('Äldre konflikt B');
   assert.deepEqual(await durable(p),otherBefore);
   assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),otherCloud);
   assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,ownerToken),activeRead);
   assert.deepEqual(await sourceMap(olderB.p),origB);
   pass('RECOVERY-VIEW-03 distinct verified accounts, logout clears preview, other owner cannot view or select saved import copy');
  }finally{await viewer.c.close()}

  // Server-only preparation against the actual saved import copy. The test
  // orchestrator sends only identity, preview hash and expected server version.
  const {hash}=require('../architecture/transition-gateway-4b6.cjs');
  async function preparationRequest(token,action,args={},signal){
   const response=await fetch(origin+'/bridge',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...args}),signal});
   return {status:response.status,body:await response.json()};
  }
  async function preparedRequest(token,action,args={}){
   const r=await preparationRequest(token,action,args);assert.equal(r.status,200);assert.equal(r.body.ok,true);return r.body;
  }
  async function refusedPreparation(token,action,args,code){
   const r=await preparationRequest(token,action,args);assert.equal(r.status,409);assert.equal(r.body.code,code);assert.equal(r.body.receipt,undefined);
  }
  const prepToken=await login(conflictAccount.email),otherToken=await login(f.email);
  const copies0=(await preparedRequest(prepToken,'list-import-copies')).copies;
  assert.equal(copies0.length,1);const chosen=copies0[0];assert.equal(chosen.owner,conflictAccount.id);assert.deepEqual(chosen.raw,origB);
  const {attempt,digest,choice}=chosen;
  // Create an independent second saved variant as test fixture only, before
  // taking the preservation baseline. Preparation must not create copies.
  await preparedRequest(prepToken,'save-import-copy',{attempt,digest,choice:'remote'});
  const copiesBefore=(await preparedRequest(prepToken,'list-import-copies')).copies;
  assert.equal(copiesBefore.length,2);
  const conflictsBefore=(await preparedRequest(prepToken,'import-conflicts')).entries;
  const serverBefore=await row('malix_4b5_state',conflictAccount.id,prepToken),legacyBefore=await row('user_app_state',conflictAccount.id,prepToken);
  const otherBefore=await row('malix_4b5_state',f.id,otherToken);
  const selection={attempt,digest,choice,copyHash:hash(chosen.raw),expected:serverBefore.updated_at};
  await refusedPreparation(prepToken,'prepare-recovery',{selection:{...selection,copyHash:'0'.repeat(64)}},'copy-mismatch');
  await refusedPreparation(prepToken,'prepare-recovery',{selection:{...selection,expected:new Date(Date.parse(selection.expected)-60000).toISOString()}},'stale');
  await refusedPreparation(otherToken,'prepare-recovery',{selection},'archive-not-found');
  // Drop the transport response after the real DB commit. Retry the original
  // request twice; both must return the same durable receipt.
  const controller=new AbortController();
  holdProfileResponse('prepare-recovery');
  const lost=preparationRequest(prepToken,'prepare-recovery',{selection},controller.signal).then(()=>false,()=>true);
  await waitHeld();controller.abort();release();assert.equal(await lost,true);
  const [receiptA,receiptB]=await Promise.all([preparedRequest(prepToken,'prepare-recovery',{selection}),preparedRequest(prepToken,'prepare-recovery',{selection})]);
  assert.deepEqual(receiptA,receiptB);assert.equal(receiptA.current,true);
  assert.equal(receiptA.receipt.user_id,conflictAccount.id);assert.equal(receiptA.receipt.attempt,attempt);assert.equal(receiptA.receipt.digest,digest);assert.equal(receiptA.receipt.choice,choice);
  assert.equal(receiptA.receipt.copy_hash,selection.copyHash);assert.equal(Date.parse(receiptA.receipt.server_version),Date.parse(selection.expected));assert.deepEqual(receiptA.receipt.raw,origB);
  pass('RECOVERY-PREP-01 lost response after commit, repeat returns same durable exact receipt');
  // The server preparation is genuinely current and the preflight must
  // remain blocked; recovery necessarily retains its originating conflict.
  assert.equal(receiptA.current,true);
  assert.equal((await durable(olderA.p)).dirty,false);
  const currentRecoveryDelete=await importDeleteControls();
  await currentRecoveryDelete.button.click();await expect(currentRecoveryDelete.status).toContainText('Raderingen kunde inte bekräftas');
  const stillPrepared=await preparedRequest(prepToken,'latest-recovery-preparation');
  assert.equal(stillPrepared.current,true);assert.deepEqual(stillPrepared.receipt,receiptA.receipt);
  assert.equal(Date.parse(stillPrepared.version),Date.parse(serverBefore.updated_at));
  assert.deepEqual(await sourceMap(olderA.p),origA);assert.deepEqual(await sourceMap(olderB.p),origB);
  assert.equal(await olderA.p.evaluate(()=>localStorage['malixOriginalRetirementV1']??null),null);
  assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,prepToken),serverBefore);
  pass('ORIGINAL-4B-05c2 live verified server recovery preparation plus unresolved import conflict blocks original retirement');
  const remoteChoice=copiesBefore.find(x=>x.choice==='remote');assert.ok(remoteChoice);
  await refusedPreparation(prepToken,'prepare-recovery',{selection:{...selection,choice:'remote',copyHash:hash(remoteChoice.raw)}},'preparation-conflict');
  await refusedPreparation(otherToken,'read-recovery-preparation',{id:receiptA.receipt.id},'preparation-not-found');
  const logoutReply=await fetch(api.origin+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:anon,Authorization:'Bearer '+prepToken}});assert.ok(logoutReply.ok);
  const denied=await preparationRequest(prepToken,'read-recovery-preparation',{id:receiptA.receipt.id});assert.equal(denied.status,409);assert.ok(['authentication','session'].includes(denied.body.code));
  const renewed=await login(conflictAccount.email);
  assert.deepEqual(await preparedRequest(renewed,'read-recovery-preparation',{id:receiptA.receipt.id}),receiptA);
  pass('RECOVERY-PREP-02 invalid copy, stale version, competing selection, foreign owner and revoked session refused; fresh owner session reads receipt');
  assert.deepEqual((await preparedRequest(renewed,'list-import-copies')).copies,copiesBefore);
  assert.deepEqual((await preparedRequest(renewed,'import-conflicts')).entries,conflictsBefore);
  assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,renewed),serverBefore);
  assert.deepEqual(await row('user_app_state',conflictAccount.id,renewed),legacyBefore);
  assert.deepEqual(await row('malix_4b5_state',f.id,otherToken),otherBefore);
  assert.deepEqual(await sourceMap(olderA.p),origA);assert.deepEqual(await sourceMap(olderB.p),origB);
  pass('RECOVERY-PREP-03 both active accounts, source profiles, existing copies and conflict originals unchanged by preparation');

  const rootId=receiptA.receipt.id,otherSelection={...selection,choice:'remote',copyHash:hash(remoteChoice.raw)};
  const secondSession=await login(conflictAccount.email);
  await refusedPreparation(otherToken,'cancel-recovery-preparation',{id:rootId},'preparation-not-found');
  await refusedPreparation(otherToken,'renew-recovery',{id:rootId,selection},'archive-not-found');
  await refusedPreparation(renewed,'renew-recovery',{id:rootId,selection:otherSelection},'preparation-not-cancelled');
  // Delay a previously successful response across cancellation. The old
  // response can describe history, but cannot change the durable state.
  holdProfileResponse('prepare-recovery');
  const lateRoot=preparedRequest(renewed,'prepare-recovery',{selection});
  await waitHeld();
  const stopped=await preparedRequest(secondSession,'cancel-recovery-preparation',{id:rootId});
  assert.equal(stopped.receipt.status,'cancelled');assert.equal(stopped.current,false);assert.ok(stopped.receipt.cancelled_at);
  release();assert.deepEqual(await lateRoot,receiptA);
  assert.deepEqual(await preparedRequest(renewed,'read-recovery-preparation',{id:rootId}),stopped);
  assert.deepEqual(await preparedRequest(renewed,'prepare-recovery',{selection}),stopped);
  assert.deepEqual(await preparedRequest(renewed,'cancel-recovery-preparation',{id:rootId}),stopped);
  assert.deepEqual(stopped.receipt.raw,origB);
  pass('RECOVERY-CANCEL-01 delayed preparation response and repeated cancel cannot reactivate cancelled receipt; exact copy retained');

  const returnSession=await login(conflictAccount.email);
  assert.deepEqual(await preparedRequest(returnSession,'read-recovery-preparation',{id:rootId}),stopped);
  await refusedPreparation(returnSession,'renew-recovery',{id:rootId,selection:{...otherSelection,copyHash:'0'.repeat(64)}},'copy-mismatch');
  await refusedPreparation(returnSession,'renew-recovery',{id:rootId,selection:{...otherSelection,expected:new Date(Date.parse(selection.expected)-60000).toISOString()}},'stale');
  // Lose the renewal response after commit. Independent owner sessions
  // retry the same selection; a competing selection cannot create a child.
  const lostRenewController=new AbortController();
  holdProfileResponse('renew-recovery');
  const lostRenew=preparationRequest(returnSession,'renew-recovery',{id:rootId,selection:otherSelection},lostRenewController.signal).then(()=>false,()=>true);
  await waitHeld();lostRenewController.abort();release();assert.equal(await lostRenew,true);
  const [child,childAgain]=await Promise.all([preparedRequest(returnSession,'renew-recovery',{id:rootId,selection:otherSelection}),preparedRequest(secondSession,'renew-recovery',{id:rootId,selection:otherSelection})]);
  assert.deepEqual(child,childAgain);assert.equal(child.receipt.status,'prepared');assert.equal(child.current,true);assert.equal(child.receipt.predecessor,rootId);assert.notEqual(child.receipt.id,rootId);
  assert.deepEqual(child.receipt.raw,origA);
  await refusedPreparation(returnSession,'renew-recovery',{id:rootId,selection},'preparation-conflict');
  assert.deepEqual(await preparedRequest(returnSession,'read-recovery-preparation',{id:rootId}),stopped);
  await refusedPreparation(otherToken,'read-recovery-preparation',{id:child.receipt.id},'preparation-not-found');
  assert.ok(localOnlyRecovery&&localOnlyRecovery.owner===f.id);
  // A real locally saved copy has no authenticated server import identity.
  await refusedPreparation(otherToken,'prepare-recovery',{selection:localOnlyRecovery},'invalid-preparation');
  await refusedPreparation(otherToken,'prepare-recovery',{selection:{attempt:localOnlyRecovery.id,digest:hash(localOnlyRecovery.raw),choice:'local',copyHash:hash(localOnlyRecovery.raw),expected:otherBefore.updated_at}},'archive-not-found');
  pass('RECOVERY-CANCEL-02 fresh owner session, lost renewal response, concurrent retries and foreign/local-only copies checked; predecessor stays cancelled');

  // Lose cancellation acknowledgment while another verified session starts
  // the next generation. A fresh read must retain the actual cancellation.
  const childId=child.receipt.id,cancelController=new AbortController();
  holdProfileResponse('cancel-recovery-preparation');
  const lostCancel=preparationRequest(returnSession,'cancel-recovery-preparation',{id:childId},cancelController.signal).then(()=>false,()=>true);
  await waitHeld();
  const [stoppedChild,grandchild]=await Promise.all([
   preparedRequest(secondSession,'cancel-recovery-preparation',{id:childId}),
   preparedRequest(secondSession,'renew-recovery',{id:childId,selection})
  ]);
  cancelController.abort();release();assert.equal(await lostCancel,true);
  assert.equal(stoppedChild.receipt.status,'cancelled');assert.equal(grandchild.receipt.predecessor,childId);assert.equal(grandchild.current,true);
  assert.deepEqual(await preparedRequest(returnSession,'renew-recovery',{id:rootId,selection:otherSelection}),stoppedChild);
  assert.deepEqual(await preparedRequest(returnSession,'read-recovery-preparation',{id:childId}),stoppedChild);
  assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,returnSession),serverBefore);
  assert.deepEqual((await preparedRequest(returnSession,'list-import-copies')).copies,copiesBefore);
  assert.deepEqual((await preparedRequest(returnSession,'import-conflicts')).entries,conflictsBefore);
  // Synthetic independent ordinary write, NOT a restoration, to exercise
  // the real server-version race. Either the renewal wins first and becomes
  // stale, or it loses and is refused. No preparation may overwrite the write.
  await preparedRequest(returnSession,'cancel-recovery-preparation',{id:grandchild.receipt.id});
  const ordinary={...serverBefore.state,'malix-recovery-2b-test':'{"ordinary":"newer synthetic data"}'};
  const [saveResult,race]=await Promise.all([
   preparedRequest(secondSession,'save',{expected:selection.expected,state:ordinary}),
   preparationRequest(returnSession,'renew-recovery',{id:grandchild.receipt.id,selection:otherSelection})
  ]);
  assert.deepEqual(saveResult.state,ordinary);
  let renewalBaseId=grandchild.receipt.id;
  if(race.status===200){
   assert.equal(race.body.receipt.predecessor,grandchild.receipt.id);
   renewalBaseId=race.body.receipt.id;
   const staleRead=await preparedRequest(returnSession,'read-recovery-preparation',{id:race.body.receipt.id});
   assert.equal(staleRead.current,false);
   await preparedRequest(returnSession,'cancel-recovery-preparation',{id:race.body.receipt.id});
  }else{assert.equal(race.status,409);assert.equal(race.body.code,'stale')}
  await refusedPreparation(returnSession,'renew-recovery',{id:grandchild.receipt.id,selection:otherSelection},'stale');
  const freshVersion=await preparedRequest(returnSession,'renew-recovery',{id:renewalBaseId,selection:{...otherSelection,expected:saveResult.version}});
  assert.equal(freshVersion.current,true);assert.equal(freshVersion.receipt.status,'prepared');assert.equal(freshVersion.receipt.predecessor,renewalBaseId);assert.deepEqual(freshVersion.receipt.raw,origA);
  assert.deepEqual((await row('malix_4b5_state',conflictAccount.id,returnSession)).state,ordinary);
  assert.deepEqual(await row('user_app_state',conflictAccount.id,returnSession),legacyBefore);
  assert.deepEqual(await row('malix_4b5_state',f.id,otherToken),otherBefore);
  assert.deepEqual((await preparedRequest(returnSession,'list-import-copies')).copies,copiesBefore);
  assert.deepEqual((await preparedRequest(returnSession,'import-conflicts')).entries,conflictsBefore);
  assert.deepEqual(await sourceMap(olderA.p),origA);assert.deepEqual(await sourceMap(olderB.p),origB);
  pass('RECOVERY-CANCEL-03 lost cancellation reply, concurrent cancellation and renewal, ordinary server-version race, original copies and other account unchanged');
  // 2C real browser controls; the server-only 2A/2B checks above remain intact.
  await olderB.p.reload();await expect(host).toContainText('Övergången är pausad',{timeout:30000});
  const ui=host.locator('[data-saved-recovery-copies]'),statusUI=ui.locator('[data-recovery-preparation-status]');
  await expect(statusUI).toContainText('Förberedd (senast verifierad');
  await expect(statusUI).toContainText(freshVersion.receipt.id);
  await ui.locator('[data-recovery-cancel]').click();
  await expect(statusUI).toContainText('Avbruten förberedelse');
  await ui.locator('[data-recovery-select]').filter({hasText:'Äldre enhet'}).click();
  await expect(ui.locator('[data-recovery-selection] pre')).toContainText('Äldre konflikt B');
  await expect(ui.locator('[data-recovery-prepare]')).toBeVisible();
  holdProfileResponse('renew-recovery');
  await ui.locator('[data-recovery-prepare]').click();await waitHeld();
  const uiReceipt=await preparedRequest(returnSession,'latest-recovery-preparation');
  assert.equal(uiReceipt.receipt.predecessor,freshVersion.receipt.id);assert.deepEqual(uiReceipt.receipt.raw,origB);
  await preparedRequest(returnSession,'cancel-recovery-preparation',{id:uiReceipt.receipt.id});
  release();
  await expect(statusUI).toContainText('Avbruten förberedelse');
  await expect(statusUI).not.toContainText('Förberedd (senast verifierad');
  await olderB.p.reload();await expect(statusUI).toContainText('Avbruten förberedelse',{timeout:30000});
  await expect(statusUI).toContainText(uiReceipt.receipt.id);
  assert.deepEqual((await row('malix_4b5_state',conflictAccount.id,returnSession)).state,ordinary);
  assert.deepEqual(await sourceMap(olderB.p),origB);
  assert.deepEqual((await preparedRequest(returnSession,'list-import-copies')).copies,copiesBefore);
  pass('RECOVERY-UI-01 actual cancellation and renewal, delayed response rechecked, cancelled status after reload, exact originals unchanged');
  // A different session can independently advance the server revision after
  // the user selects a copy. The UI must refuse the now stale selection.
  await ui.locator('[data-recovery-select]').filter({hasText:'Molnets version'}).click();
  await expect(ui.locator('[data-recovery-prepare]')).toBeVisible();
  const normalNext={...ordinary,'malix-recovery-2c-test':'{"ordinary":"newer synthetic data"}'};
  const latestBefore=await preparedRequest(returnSession,'latest-recovery-preparation');
  const normalSaved=await preparedRequest(returnSession,'save',{expected:latestBefore.version,state:normalNext});
  await ui.locator('[data-recovery-prepare]').click();
  await expect(statusUI).toContainText('Åtgärden kunde inte verifieras');
  await expect(ui.locator('[data-recovery-prepare]')).toHaveCount(0);
  await ui.locator('[data-recovery-preparation-refresh]').click();
  await expect(statusUI).toContainText('Avbruten förberedelse');
  const latestAfter=await preparedRequest(returnSession,'latest-recovery-preparation');
  assert.deepEqual(latestAfter.receipt,uiReceipt.receipt.status==='cancelled'?uiReceipt.receipt:(await preparedRequest(returnSession,'read-recovery-preparation',{id:uiReceipt.receipt.id})).receipt);
  assert.equal(latestAfter.version,normalSaved.version);
  assert.deepEqual((await row('malix_4b5_state',conflictAccount.id,returnSession)).state,normalNext);
  assert.deepEqual(await sourceMap(olderB.p),origB);
  pass('RECOVERY-UI-02 stale browser choice blocked after independent ordinary save; no restoration');

  // 2D begins only after unchanged prior 2A–2C checks. No browser applies
  // a recovery and participating original profiles stay offline.
  await olderA.c.setOffline(true);await olderB.c.setOffline(true);
  const immutableLocalA=await sourceMap(olderA.p),immutableLocalB=await sourceMap(olderB.p);
  // Real IDB dirty state and an existing archive, created without server writes.
  await olderA.p.evaluate(async({d,remote})=>{
   await malixActiveStorage.adjustWater(d,125);
   const start=await malixActiveStorage.syncView();
   await malixActiveStorage.recordConflict(start,remote);
  },{d:today,remote:{version:normalSaved.version,raw:normalNext}});
  const localBeforeServerApply=await durable(olderA.p);assert.equal(localBeforeServerApply.dirty,true);assert.ok(localBeforeServerApply.conflicts.length);
  const intent=r=>({id:r.id,copyHash:r.copy_hash,expected:r.server_version,confirm:true});
  async function nextPrep(priorId,version,token=returnSession){
   return (await preparedRequest(token,'renew-recovery',{id:priorId,selection:{...selection,expected:version}})).receipt;
  }
  async function confirm(r,token=returnSession){return (await preparedRequest(token,'confirm-recovery-apply',intent(r))).confirmation}
  const applyArgs=(r,c)=>({...intent(r),confirmationId:c.id});
  const zero={originals:0,results:0};
  await refusedPreparation(returnSession,'confirm-recovery-apply',intent(latestAfter.receipt),'preparation-not-current');
  let restorePrep=await nextPrep(latestAfter.receipt.id,latestAfter.version);
  await refusedPreparation(returnSession,'confirm-recovery-apply',{...intent(restorePrep),confirm:false},'invalid-confirmation');
  await refusedPreparation(returnSession,'confirm-recovery-apply',{...intent(restorePrep),copyHash:'0'.repeat(64)},'confirmation-mismatch');
  await refusedPreparation(otherToken,'confirm-recovery-apply',intent(restorePrep),'preparation-not-found');
  await refusedPreparation(returnSession,'apply-recovery',{...intent(restorePrep),confirmationId:require('node:crypto').randomUUID()},'confirmation-mismatch');
  const expired=await confirm(restorePrep);
  assert.deepEqual(await confirm(restorePrep),expired);
  assert.equal(recoveryTestExpire(restorePrep.id),1);
  await refusedPreparation(returnSession,'confirm-recovery-apply',intent(restorePrep),'confirmation-expired');
  await refusedPreparation(returnSession,'apply-recovery',applyArgs(restorePrep,expired),'confirmation-expired');
  assert.deepEqual(recoveryTestCounts(restorePrep.id),zero);
  await preparedRequest(returnSession,'cancel-recovery-preparation',{id:restorePrep.id});
  // A new session cannot inherit a revoked session's explicit confirmation.
  restorePrep=await nextPrep(restorePrep.id,latestAfter.version);
  const temporary=await login(conflictAccount.email),revokedIntent=await confirm(restorePrep,temporary);
  await refusedPreparation(secondSession,'apply-recovery',applyArgs(restorePrep,revokedIntent),'confirmation-mismatch');
  const logout2D=await fetch(api.origin+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:anon,Authorization:'Bearer '+temporary}});assert.ok(logout2D.ok);
  const invalidSession=await preparationRequest(temporary,'apply-recovery',applyArgs(restorePrep,revokedIntent));
  assert.equal(invalidSession.status,409);assert.ok(['authentication','session'].includes(invalidSession.body.code));
  await preparedRequest(returnSession,'cancel-recovery-preparation',{id:restorePrep.id});
  await refusedPreparation(returnSession,'apply-recovery',applyArgs(restorePrep,revokedIntent),'preparation-not-current');
  assert.deepEqual(recoveryTestCounts(restorePrep.id),zero);
  assert.deepEqual((await row('malix_4b5_state',conflictAccount.id,returnSession)).state,normalNext);
  pass('RECOVERY-APPLY-01 explicit exact confirmation, expired and revoked sessions, wrong account, cancellation and no writes');

  restorePrep=await nextPrep(restorePrep.id,latestAfter.version);
  const staleIntent=await confirm(restorePrep);
  const newer={...normalNext,'malix-recovery-2d-test':'{"ordinary":"newer independent version"}'};
  const newerSave=await preparedRequest(secondSession,'save',{expected:latestAfter.version,state:newer});
  await refusedPreparation(returnSession,'apply-recovery',applyArgs(restorePrep,staleIntent),'stale');
  assert.deepEqual(recoveryTestCounts(restorePrep.id),zero);
  assert.deepEqual((await row('malix_4b5_state',conflictAccount.id,returnSession)).state,newer);
  await preparedRequest(returnSession,'cancel-recovery-preparation',{id:restorePrep.id});
  restorePrep=await nextPrep(restorePrep.id,newerSave.version);
  const finalIntent=await confirm(restorePrep);
  const finalArgs=applyArgs(restorePrep,finalIntent);
  await refusedPreparation(otherToken,'apply-recovery',finalArgs,'preparation-not-found');
  await refusedPreparation(secondSession,'apply-recovery',finalArgs,'confirmation-mismatch');
  const beforeFault=await row('malix_4b5_state',conflictAccount.id,returnSession);
  // Failure is injected by the trusted local test runner precisely at result
  // insertion, AFTER original insert, active replacement and status update.
  assert.equal(recoveryTestFault(true),true);
  try{await refusedPreparation(returnSession,'apply-recovery',finalArgs,'database-command')}
  finally{assert.equal(recoveryTestFault(false),true)}
  assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,returnSession),beforeFault);
  assert.deepEqual(recoveryTestCounts(restorePrep.id),zero);
  assert.equal((await preparedRequest(returnSession,'read-recovery-preparation',{id:restorePrep.id})).receipt.status,'prepared');
  await refusedPreparation(returnSession,'read-recovery-result',{id:restorePrep.id},'result-not-found');
  pass('RECOVERY-APPLY-02 independent newer version refused; result insertion failure rolls back active data, original and preparation status');

  // Lose the response AFTER commit. Independent ordinary writer was using
  // the previous version; its in-flight request must be refused, as must
  // conflicting cancellation. Repeated apply returns the original receipt.
  holdProfileResponse('apply-recovery');
  const interrupted=new AbortController();
  const lostApply=preparationRequest(returnSession,'apply-recovery',finalArgs,interrupted.signal).then(()=>false,()=>true);
  await waitHeld();
  const exact=await preparedRequest(secondSession,'read-recovery-result',{id:restorePrep.id});
  assert.deepEqual(exact.result.raw,origB);
  assert.deepEqual(exact.backup.raw,newer);
  assert.equal(exact.backup.server_version,restorePrep.server_version);
  assert.equal(exact.result.backup_id,exact.backup.id);
  assert.equal(exact.result.confirmation_id,finalIntent.id);
  const afterApply=await row('malix_4b5_state',conflictAccount.id,returnSession);
  assert.deepEqual(afterApply.state,origB);
  assert.equal(Date.parse(afterApply.updated_at),Date.parse(exact.result.applied_version));
  assert.notEqual(afterApply.updated_at,beforeFault.updated_at);
  const [replayA,replayB,concurrentSave,concurrentCancel]=await Promise.all([
   preparedRequest(returnSession,'apply-recovery',finalArgs),
   preparedRequest(returnSession,'apply-recovery',finalArgs),
   preparationRequest(secondSession,'save',{expected:restorePrep.server_version,state:normalNext}),
   preparationRequest(secondSession,'cancel-recovery-preparation',{id:restorePrep.id})
  ]);
  assert.deepEqual(replayA,exact);assert.deepEqual(replayB,exact);
  assert.equal(concurrentSave.status,409);assert.equal(concurrentSave.body.code,'stale');
  assert.equal(concurrentCancel.status,409);assert.equal(concurrentCancel.body.code,'already-applied');
  interrupted.abort();release();assert.equal(await lostApply,true);
  assert.deepEqual(recoveryTestCounts(restorePrep.id),{originals:1,results:1});
  assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,returnSession),afterApply);
  assert.equal((await preparedRequest(returnSession,'read-recovery-preparation',{id:restorePrep.id})).receipt.status,'applied');
  await refusedPreparation(otherToken,'read-recovery-result',{id:restorePrep.id},'preparation-not-found');
  await refusedPreparation(returnSession,'confirm-recovery-apply',intent(restorePrep),'preparation-not-current');
  const freshReader=await login(conflictAccount.email);
  assert.deepEqual(await preparedRequest(freshReader,'read-recovery-result',{id:restorePrep.id}),exact);
  await refusedPreparation(freshReader,'apply-recovery',finalArgs,'confirmation-mismatch');
  assert.deepEqual(await row('user_app_state',conflictAccount.id,returnSession),legacyBefore);
  assert.deepEqual(await row('malix_4b5_state',f.id,otherToken),otherBefore);
  assert.deepEqual((await preparedRequest(returnSession,'list-import-copies')).copies,copiesBefore);
  assert.deepEqual((await preparedRequest(returnSession,'import-conflicts')).entries,conflictsBefore);
  assert.deepEqual(await sourceMap(olderA.p),immutableLocalA);assert.deepEqual(await sourceMap(olderB.p),immutableLocalB);
  pass('RECOVERY-APPLY-03 lost application response, exact replacement and original, concurrent old write and cancel rejected, idempotent result, account isolation');

  // 2E: the preparation-only UI has no apply/receive button. Exercise the
  // explicit isolated coordinator entry while ordinary auto-sync is active.
  await refusedPreparation(secondSession,'save',{expected:exact.result.applied_version,state:normalNext},'recovery-reception-required');
  await olderA.c.setOffline(false);
  async function localAction(page,fn){
   for(let i=0;i<60;i++){
    const r=await page.evaluate(async fn=>{try{return {ok:true,value:await malixTransactionalCloud[fn]()}}catch(e){return {ok:false,code:e.code||e.message}}},fn);
    if(!['sync-state','recovery-state'].includes(r.code))return r;
    await new Promise(resolve=>setTimeout(resolve,100));
   }throw Error('recovery operation did not become idle');
  }
  assert.deepEqual(await localAction(olderA.p,'synchronize'),{ok:true,value:'conflict'});
  assert.deepEqual((await durable(olderA.p)).raw,localBeforeServerApply.raw);
  assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,returnSession),afterApply);
  const localTab=await olderA.c.newPage();
  const authStorage=await olderA.p.evaluate(()=>Object.fromEntries(Object.entries(sessionStorage).filter(([k])=>/^sb-.*-auth-token$/.test(k))));
  await localTab.addInitScript(values=>{for(const [k,v] of Object.entries(values))sessionStorage.setItem(k,v)},authStorage);
  await localTab.goto(origin+'/index.html');await loaded(localTab);
  try{
   assert.deepEqual(await call(localTab,'identity'),await call(olderA.p,'identity'));
   holdProfileResponse('read-recovery-reception');
   const underway=localAction(olderA.p,'receiveRecoveryResult');await waitHeld();
   await localTab.evaluate(async d=>{await malixActiveStorage.adjustWater(d,200)},today);
   const changedLocal=await durable(localTab);release();
   assert.deepEqual(await underway,{ok:false,code:'recovery-local-conflict'});
   assert.deepEqual(await durable(olderA.p),changedLocal);
   assert.ok(await call(olderA.p,'conflict'));
   assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,returnSession),afterApply);
   pass('RECOVERY-RECEIVE-01 automatic sync fenced, independent local tab change stops reception and preserves unsynced data');

   // Lost read reply and reload: never settle a stale receipt in the old page.
   holdProfileResponse('read-recovery-reception');
   const lostRead=localAction(olderA.p,'receiveRecoveryResult').catch(()=>null);
   await waitHeld();await olderA.p.goto('about:blank');release();await lostRead;
   await olderA.p.goto(origin+'/index.html');await loaded(olderA.p);
   assert.deepEqual((await durable(olderA.p)).raw,changedLocal.raw);
   assert.equal((await durable(olderA.p)).receivedRecovery,undefined);
   // Abort the actual IDB write after its put was queued. The original,
   // marker, base and active state must all roll back.
   await olderA.p.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
     const result=put.apply(this,arguments);
     if(this.name==='records'&&key==='active'&&value.receivedRecovery){IDBObjectStore.prototype.put=put;this.transaction.abort()}
     return result;
    };
   });
   const beforeAbort=await durable(olderA.p),aborted=await localAction(olderA.p,'receiveRecoveryResult');
   assert.equal(aborted.ok,false);assert.ok(['abort','transaction-error'].includes(aborted.code),aborted.code);
   assert.deepEqual(await durable(olderA.p),beforeAbort);
   pass('RECOVERY-RECEIVE-02 lost response and reload, injected IDB transaction abort retains complete original record');

   const delivered=await localAction(olderA.p,'receiveRecoveryResult');assert.equal(delivered.ok,true);assert.equal(delivered.value.status,'received');
   const received=await durable(olderA.p);
   assert.deepEqual(received.raw,origB);assert.equal(received.dirty,false);
   assert.deepEqual(received.base,{version:exact.result.applied_version,raw:origB});
   assert.deepEqual(received.conflicts,beforeAbort.conflicts);
   assert.deepEqual(received.recoveries.slice(0,-1),beforeAbort.recoveries||[]);
   const localBackup=received.recoveries.at(-1);assert.equal(localBackup.kind,'before-server-recovery');
   assert.deepEqual(localBackup.raw,beforeAbort.raw);assert.deepEqual(localBackup.base,beforeAbort.base);assert.equal(localBackup.dirty,true);
   assert.equal(received.receivedRecovery.id,exact.result.id);assert.equal(received.receivedRecovery.backupId,localBackup.id);
   assert.equal((await localAction(olderA.p,'receiveRecoveryResult')).value.status,'already-received');
   assert.deepEqual(await durable(olderA.p),received);
   await olderA.p.reload();await loaded(olderA.p);
   assert.deepEqual(await durable(olderA.p),received);
   assert.equal((await localAction(olderA.p,'receiveRecoveryResult')).value.status,'already-received');
   assert.deepEqual(await durable(olderA.p),received);
   assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,returnSession),afterApply);
   pass('RECOVERY-RECEIVE-03 exact atomic local receipt, original unsynced data and old conflicts preserved, retry and reload do not duplicate backups');
  }finally{await localTab.close()}


  // A legitimate later save is not undone by a delayed duplicate apply.
  const subsequent={...origB,'malix-recovery-2d-after':'{"new":"post restoration"}'};
  const subsequentSaved=await preparedRequest(secondSession,'save',{expected:exact.result.applied_version,state:subsequent,receivedRecovery:exact.result.id}); // explicit server-only receipt evidence for previous 2D regression
  assert.deepEqual(await preparedRequest(returnSession,'apply-recovery',finalArgs),exact);
  const lastActive=await row('malix_4b5_state',conflictAccount.id,returnSession);
  assert.deepEqual(lastActive.state,subsequent);assert.equal(Date.parse(lastActive.updated_at),Date.parse(subsequentSaved.version));
  assert.deepEqual(await preparedRequest(freshReader,'read-recovery-result',{id:restorePrep.id}),exact);
  assert.deepEqual(recoveryTestCounts(restorePrep.id),{originals:1,results:1});
  pass('RECOVERY-APPLY-04 retry after newer ordinary save returns historical receipt without overwriting newer active data');
  // A subsequent ordinary server version must not be undone by reception
  // retries. An independent profile that never received the result is blocked.
  assert.equal((await localAction(olderA.p,'receiveRecoveryResult')).value.status,'already-received');
  assert.deepEqual((await row('malix_4b5_state',conflictAccount.id,returnSession)).state,subsequent);
  const independent=await boot(false,true,profileTarget);
  try{
   await loginForm(independent.p,conflictAccount);await loaded(independent.p);
   const beforeHistorical=await durable(independent.p);
   assert.deepEqual(await localAction(independent.p,'receiveRecoveryResult'),{ok:false,code:'recovery-server-advanced'});
   assert.deepEqual(await durable(independent.p),beforeHistorical);
   // The old generic receive entry remains fenced. The new path reviews
   // exact current server data and current local data, and requires its own
   // confirmation. It is local-only, never an apply or save request.
   const advancedToken=await login(conflictAccount.email),advancedOtherToken=await login(f.email);
   const advancedPanel=await panel(independent.p);
   await advancedPanel.locator('summary').filter({hasText:'Konflikter och återställningskopior'}).click();
   await advancedPanel.locator('[data-profile-conflicts]').click();
   const advancedStatus=advancedPanel.locator('[data-recovery-preparation-status]');
   const advancedClick=selector=>advancedPanel.locator(selector).click();
   const refreshAdvanced=async()=>{
    await advancedClick('[data-recovery-preparation-refresh]');
    await expect(advancedPanel.locator('[data-recovery-advanced-review]')).toBeVisible();
   };
   const reviewAdvanced=async()=>{
    await advancedClick('[data-recovery-advanced-review]');
    await expect(advancedPanel.locator('[data-recovery-advanced-confirm]')).toBeVisible();
   };
   const confirmAdvanced=()=>advancedClick('[data-recovery-advanced-confirm]');
   await expect(advancedStatus).toContainText('Serveråterställningen är verifierad.');
   await expect(advancedStatus).toContainText('Återställningen är ofullständig på denna enhet.');
   await expect(advancedStatus).toContainText('Serverversionen har ändrats. Ingen äldre kopia tillämpas.');
   await expect(advancedPanel.locator('[data-recovery-receive],[data-recovery-apply]')).toHaveCount(0);
   await expect(advancedPanel.locator('[data-recovery-advanced-review]')).toBeVisible();
   await independent.p.evaluate(async d=>{await malixActiveStorage.adjustWater(d,100)},today);
   const dirty=await durable(independent.p);assert.equal(dirty.dirty,true);assert.notDeepEqual(dirty.raw,beforeHistorical.raw);
   await reviewAdvanced();
   assert.deepEqual(JSON.parse(await advancedStatus.locator('pre').nth(0).textContent()),exact.result.raw);
   assert.deepEqual(JSON.parse(await advancedStatus.locator('pre').nth(1).textContent()),lastActive.state);
   assert.deepEqual(JSON.parse(await advancedStatus.locator('pre').nth(2).textContent()),dirty.raw);
   await advancedClick('[data-recovery-advanced-back]');
   await expect(advancedPanel.locator('[data-recovery-advanced-confirm]')).toHaveCount(0);
   assert.deepEqual(await durable(independent.p),dirty);
   assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,advancedToken),lastActive);
   await reviewAdvanced();
   await independent.c.setOffline(true);
   await expect(advancedPanel.locator('[data-recovery-advanced-confirm]')).toHaveCount(0);
   await independent.c.setOffline(false);await refreshAdvanced();
   await expect(advancedPanel.locator('[data-recovery-advanced-confirm]')).toHaveCount(0);
   assert.deepEqual(await durable(independent.p),dirty);
   pass('RECOVERY-ADVANCED-4B-01 verified historical/current/local snapshots, separate confirmation; cancellation and offline preserve unsynced data');

   // Actual already-received device saves an ordinary newer user entry
   // while the first device's reviewed reception response is held.
   await reviewAdvanced();
   holdProfileResponse('read-recovery-reception');
   await confirmAdvanced();await waitHeld();
   await olderA.p.evaluate(async d=>{await malixActiveStorage.adjustWater(d,200)},today);
   const writerDraft=await durable(olderA.p);
   for(let i=0;i<20;i++){
    const result=await localAction(olderA.p,'synchronize');
    if(result.ok&&result.value==='synced')break;
    assert.ok(result.ok&&result.value==='local-pending',JSON.stringify(result));
    await new Promise(resolve=>setTimeout(resolve,100));
   }
   const newer=await row('malix_4b5_state',conflictAccount.id,advancedToken);
   assert.notEqual(newer.updated_at,lastActive.updated_at);
   assert.equal(newer.state['malix-water-v1'],writerDraft.raw['malix-water-v1']);
   assert.equal(newer.state['malix-recovery-2d-after'],lastActive.state['malix-recovery-2d-after']);
   release();
   await expect(advancedStatus).toContainText('Mottagningen kunde inte verifieras');
   assert.deepEqual(await durable(independent.p),dirty);
   assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,advancedToken),newer);
   pass('RECOVERY-ADVANCED-4B-02 verified second device saves during reception; stale reviewed server version rejected, both devices retained');

   // Local concurrent write after the user confirmed, followed by a lost
   // read/reload and injected real IDB put abort. All retries need new review.
   const concurrent=await independent.c.newPage();
   const advancedSession=await independent.p.evaluate(()=>Object.fromEntries(Object.entries(sessionStorage).filter(([k])=>/^sb-.*-auth-token$/.test(k))));
   await concurrent.addInitScript(values=>{for(const [k,v] of Object.entries(values))sessionStorage.setItem(k,v)},advancedSession);
   await concurrent.goto(origin+'/index.html');await loaded(concurrent);
   let changed;
   try{
    await independent.p.bringToFront();await refreshAdvanced();await reviewAdvanced();
    holdProfileResponse('read-recovery-reception');await confirmAdvanced();await waitHeld();
    await concurrent.evaluate(async d=>{await malixActiveStorage.adjustWater(d,125)},today);
    changed=await durable(concurrent);release();
    await expect(advancedStatus).toContainText('Mottagningen kunde inte verifieras');
    assert.deepEqual(await durable(independent.p),changed);
   }finally{await concurrent.close()}
   await refreshAdvanced();await reviewAdvanced();
   holdProfileResponse('read-recovery-reception');await confirmAdvanced();await waitHeld();
   await independent.p.goto('about:blank');release();
   await independent.p.goto(origin+'/index.html');await loaded(independent.p);
   // Locators re-resolve against the new document, but the panel must be open.
   const reopened=await panel(independent.p);
   await reopened.locator('summary').filter({hasText:'Konflikter och återställningskopior'}).click();
   await reopened.locator('[data-profile-conflicts]').click();
   await expect(advancedPanel.locator('[data-recovery-advanced-review]')).toBeVisible();
   await expect(advancedPanel.locator('[data-recovery-advanced-confirm]')).toHaveCount(0);
   assert.deepEqual(await durable(independent.p),changed);
   await reviewAdvanced();
   await independent.p.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
     const result=put.apply(this,arguments);
     if(this.name==='records'&&key==='active'&&value.receivedRecovery?.receptionVersion){IDBObjectStore.prototype.put=put;this.transaction.abort()}
     return result;
    };
   });
   await confirmAdvanced();await expect(advancedStatus).toContainText('Mottagningen kunde inte verifieras');
   assert.deepEqual(await durable(independent.p),changed);
   assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,advancedToken),newer);
   pass('RECOVERY-ADVANCED-4B-03 concurrent local tab, lost reply, reload and atomic IDB abort preserve complete record and require new review');

   await refreshAdvanced();await reviewAdvanced();await confirmAdvanced();
   await expect(advancedStatus).toContainText('Mottagningen av nyare serveruppgifter är genomförd på denna enhet',{timeout:20000});
   const received=await durable(independent.p);
   assert.deepEqual(received.raw,newer.state);assert.equal(received.dirty,false);
   assert.deepEqual(received.base.raw,newer.state);assert.equal(Date.parse(received.base.version),Date.parse(newer.updated_at));
   assert.equal(received.receivedRecovery.id,exact.result.id);
   assert.equal(received.receivedRecovery.version,exact.result.applied_version);
   assert.equal(Date.parse(received.receivedRecovery.receptionVersion),Date.parse(newer.updated_at));
   assert.deepEqual(received.conflicts,changed.conflicts);
   assert.deepEqual(received.recoveries.slice(0,-1),changed.recoveries||[]);
   const archived=received.recoveries.at(-1);
   assert.deepEqual(archived.raw,changed.raw);assert.deepEqual(archived.base,changed.base);assert.equal(archived.dirty,true);
   assert.deepEqual(archived.historicalResult,{id:exact.result.id,version:exact.result.applied_version,raw:exact.result.raw});
   assert.deepEqual(await row('malix_4b5_state',conflictAccount.id,advancedToken),newer);
   assert.deepEqual(await preparedRequest(advancedToken,'read-recovery-result',{id:restorePrep.id}),exact);
   assert.deepEqual(await sourceMap(olderA.p),origA);assert.deepEqual(await sourceMap(olderB.p),origB);
   assert.equal((await localAction(independent.p,'receiveRecoveryResult')).value.status,'already-received');
   assert.deepEqual(await durable(independent.p),received);
   await independent.p.reload();await loaded(independent.p);
   assert.deepEqual(await durable(independent.p),received);
   const locked=await durable(independent.p);await call(independent.p,'suspend');
   const wrong=await independent.p.evaluate(async({email,password})=>{try{await malixTransactionalCloud.signIn(email,password);return 'incorrect-success'}catch(e){return e.code}}, {email:f.email,password});
   assert.ok(['foreign-local-state','profile-owner-or-journal'].includes(wrong),wrong);
   assert.deepEqual(await durable(independent.p),locked);
   assert.deepEqual(await row('malix_4b5_state',f.id,advancedOtherToken),otherBefore);
   pass('RECOVERY-ADVANCED-4B-04 exact current reception, historical receipt and local copy retained, retry and reload idempotent, foreign owner rejected');
  }finally{await independent.c.close()}
  // Lock, do not erase, the received owner's local backup. Another account
  // must not adopt the same profile or see that archived state.
  const ownerLocal=await durable(olderA.p);
  await call(olderA.p,'suspend');
  const foreign=await olderA.p.evaluate(async({email,password})=>{try{await malixTransactionalCloud.signIn(email,password);return 'incorrect-success'}catch(e){return e.code}}, {email:f.email,password});
  assert.ok(['foreign-local-state','profile-owner-or-journal'].includes(foreign),foreign);
  assert.equal(await call(olderA.p,'identity'),null);
  assert.equal(await olderA.p.evaluate(()=>malixActiveStorage.ready()),false);
  assert.deepEqual(await durable(olderA.p),ownerLocal);
  assert.deepEqual(await row('malix_4b5_state',f.id,await login(f.email)),otherBefore);
  pass('RECOVERY-RECEIVE-04 historical server result refused in unreceived profile, delayed retry harmless, account switch locked with local backups retained');



 }finally{documents.set('/index.html',target);await olderA.c.close();await olderB.c.close()}

 // Fresh account exercises the first preparation through the actual UI,
 // without changing the prior server-only test sequence.
 const initialAccount=await newFixture('recovery-ui-initial',source);
 const initialA=await boot(false,true),initialB=await boot(false,true);
 try{
  for(const entry of [initialA,initialB]){
   await loginForm(entry.p,initialAccount);await expect(entry.p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
   await entry.p.waitForFunction(()=>window.malixAccountDataReady?.(true));
   await entry.c.setOffline(true);
   await entry.p.evaluate(({sleep,need})=>{const rows=JSON.parse(localStorage.getItem(sleep));localStorage.setItem(sleep,JSON.stringify([{date:new Date().toISOString(),need,unknown:{keep:true}},...rows]))},{sleep,need:entry===initialA?'UI original A':'UI original B'});
  }
  const originalA=await sourceMap(initialA.p),originalB=await sourceMap(initialB.p);
  for(const entry of [initialA,initialB]){await entry.p.goto('about:blank');await entry.c.setOffline(false)}
  documents.set('/index.html',profileTarget);
  await profileOpen(initialA.p);await loginForm(initialA.p,initialAccount);await loaded(initialA.p);
  await profileOpen(initialB.p);await loginForm(initialB.p,initialAccount);
  const gateUI=initialB.p.locator('#malixAuthGate');await expect(gateUI).toContainText('Övergången är pausad',{timeout:30000});
  const detail=gateUI.locator('[data-import-entries] > details').first();await detail.locator(':scope > summary').click();
  const local=detail.locator(':scope > details').first();await local.locator(':scope > summary').click();
  await local.locator('[data-import-copy]').click();await expect(gateUI.locator('[data-gate-status]')).toContainText('Separat återställningskopia sparad.');
  const ui=gateUI.locator('[data-saved-recovery-copies]'),state=ui.locator('[data-recovery-preparation-status]');
  await expect(state).toContainText('Ingen förberedelse finns på servern');
  await ui.locator('[data-recovery-select]').click();await expect(ui.locator('[data-recovery-selection] pre')).toContainText('UI original B');
  const ownerToken=await login(initialAccount.email),before=await row('malix_4b5_state',initialAccount.id,ownerToken);
  await ui.locator('[data-recovery-prepare]').click();await expect(state).toContainText('Förberedd (senast verifierad');
  await expect(state).toContainText('Ingen faktisk återställning har skett.');
  await initialB.c.setOffline(true);await expect(state).toContainText('Offline');
  await expect(ui.locator('[data-recovery-cancel]')).toHaveCount(0);
  await initialB.c.setOffline(false);await ui.locator('[data-recovery-preparation-refresh]').click();
  await expect(state).toContainText('Förberedd (senast verifierad');
  await gateUI.locator('[data-import-exit]').click();
  await expect(initialB.p.locator('[data-recovery-preparation-status]')).toHaveCount(0);
  // A clean browser profile is used for a different verified account.
  const viewer=await boot(false,true,profileTarget);
  try{
   await loginForm(viewer.p,f);await loaded(viewer.p);
   const ap=await panel(viewer.p);await ap.locator('summary').filter({hasText:'Konflikter och återställningskopior'}).click();await ap.locator('[data-profile-conflicts]').click();
   await expect(ap.locator('[data-recovery-preparation-status]')).toContainText('Ingen förberedelse finns på servern');
   await expect(ap.locator('[data-recovery-prepare],[data-recovery-cancel]')).toHaveCount(0);
   await expect(ap.locator('[data-profile-archives]')).not.toContainText('UI original B');
  }finally{await viewer.c.close()}
  assert.deepEqual(await row('malix_4b5_state',initialAccount.id,ownerToken),before);
  assert.deepEqual(await sourceMap(initialA.p),originalA);assert.deepEqual(await sourceMap(initialB.p),originalB);
  pass('RECOVERY-UI-03 initial preparation by browser, offline controls disabled, logout and different owner isolated, active and original data retained');

  // 2F: real account-panel controls in the already migrated first profile.
  // The paused source profile may prepare but cannot apply.
  async function recoveryPanel(page){
   await page.locator('#homeButton').click();await page.locator('#home [data-calm-open=settingsHub]').click();
   const panel=page.locator('#malixCloudPanel'),details=panel.locator(':scope > details');
   if(!await details.evaluate(x=>x.open))await details.locator(':scope > summary').click();
   const archive=panel.locator('summary').filter({hasText:'Konflikter och återställningskopior'});
   if(!await archive.evaluate(x=>x.parentElement.open))await archive.click();
   await panel.locator('[data-profile-conflicts]').click();
   return panel.locator('[data-saved-recovery-copies]');
  }
  const action=async (page,selector)=>page.locator('[data-saved-recovery-copies] '+selector).click();
  const status=page=>page.locator('[data-recovery-preparation-status]');
  const ownerPage=initialA.p;
  let activeUI=await recoveryPanel(ownerPage);
  await expect(status(ownerPage)).toContainText('Förberedd (senast verifierad');
  const preparedId=(await status(ownerPage).textContent()).match(/Kvitto: ([0-9a-f-]{36})/)?.[1];assert.ok(preparedId);
  const localOriginal=await durable(ownerPage),beforeApply=await row('malix_4b5_state',initialAccount.id,ownerToken);
  await action(ownerPage,'[data-recovery-review]');await expect(status(ownerPage)).toContainText('UI original B');
  await expect(status(ownerPage)).toContainText('Aktiva serveruppgifter som ersätts:');
  await expect(status(ownerPage)).toContainText('Aktiva lokala uppgifter som ersätts');
  assert.deepEqual(JSON.parse(await status(ownerPage).locator('pre').nth(0).textContent()),originalB);
  assert.deepEqual(JSON.parse(await status(ownerPage).locator('pre').nth(1).textContent()),beforeApply.state);
  assert.deepEqual(JSON.parse(await status(ownerPage).locator('pre').nth(2).textContent()),localOriginal.raw);
  await action(ownerPage,'[data-recovery-review-back]');await expect(status(ownerPage)).toContainText('Ingen faktisk återställning har skett.');
  assert.deepEqual(await row('malix_4b5_state',initialAccount.id,ownerToken),beforeApply);
  await action(ownerPage,'[data-recovery-review]');await expect(activeUI.locator('[data-recovery-apply]')).toBeVisible();
  await initialA.c.setOffline(true);await expect(activeUI.locator('[data-recovery-apply]')).toHaveCount(0);
  assert.deepEqual((await durable(ownerPage)).raw,localOriginal.raw);
  assert.deepEqual((await durable(ownerPage)).recoveries,localOriginal.recoveries);
  await initialA.c.setOffline(false);await action(ownerPage,'[data-recovery-preparation-refresh]');
  await expect(status(ownerPage)).toContainText('Förberedd (senast verifierad');
  await expect(activeUI.locator('[data-recovery-apply]')).toHaveCount(0);
  await expect(ownerPage.locator('[data-cloud-status]')).not.toContainText('Synkroniserar');
  pass('RECOVERY-FLOW-01 real review shows exact copy and replaced versions, separate confirmation and offline invalidation, no writes before confirmation');

  // Lose the apply response after the real server transaction. No new
  // application is invoked after reload. The durable server receipt is found.
  await action(ownerPage,'[data-recovery-review]');await expect(activeUI.locator('[data-recovery-apply]')).toBeVisible();
  holdProfileResponse('apply-recovery');
  await action(ownerPage,'[data-recovery-apply]');await waitHeld();
  assert.deepEqual((await row('malix_4b5_state',initialAccount.id,ownerToken)).state,originalB);
  assert.deepEqual(recoveryTestCounts(preparedId),{originals:1,results:1});
  await expect(status(ownerPage)).not.toContainText('Återställningen är genomförd');
  assert.deepEqual((await durable(ownerPage)).raw,localOriginal.raw);
  await ownerPage.goto('about:blank');release();
  await ownerPage.goto(origin+'/index.html');await loaded(ownerPage);
  activeUI=await recoveryPanel(ownerPage);
  await expect(status(ownerPage)).toContainText('Återställningen är ofullständig');
  await expect(activeUI.locator('[data-recovery-apply]')).toHaveCount(0);
  await expect(activeUI.locator('[data-recovery-receive]')).toBeVisible();
  const historical=await row('malix_4b5_state',initialAccount.id,ownerToken);
  assert.equal((await durable(ownerPage)).receivedRecovery,undefined);
  pass('RECOVERY-FLOW-02 actual confirmation, lost application response, reload finds one durable server result and no false completion');

  // Independent local tab writes while the user attempts reception. The
  // established atomic IDB path must refuse and keep the new local draft.
  const second=await initialA.c.newPage();
  const authStorage=await ownerPage.evaluate(()=>Object.fromEntries(Object.entries(sessionStorage).filter(([k])=>/^sb-.*-auth-token$/.test(k))));
  await second.addInitScript(values=>{for(const [k,v] of Object.entries(values))sessionStorage.setItem(k,v)},authStorage);
  await second.goto(origin+'/index.html');await loaded(second);
  try{
   assert.deepEqual(await call(second,'identity'),await call(ownerPage,'identity'));
   await ownerPage.bringToFront();
   await action(ownerPage,'[data-recovery-preparation-refresh]');
   await expect(activeUI.locator('[data-recovery-receive]')).toBeVisible();
   holdProfileResponse('read-recovery-reception');
   await action(ownerPage,'[data-recovery-receive]');await waitHeld();
   await second.evaluate(async date=>{await malixActiveStorage.adjustWater(date,200)},today);
   const changed=await durable(second);release();
   await expect(status(ownerPage)).toContainText('Återställningen är ofullständig');
   assert.deepEqual(await durable(ownerPage),changed);
   assert.deepEqual(await row('malix_4b5_state',initialAccount.id,ownerToken),historical);
   await expect(status(ownerPage)).not.toContainText('Återställningen är genomförd');
   pass('RECOVERY-FLOW-03 actual reception control rejects concurrent local tab write, preserves local data and shows incomplete status');

   await action(ownerPage,'[data-recovery-preparation-refresh]');
   await expect(activeUI.locator('[data-recovery-receive]')).toBeVisible();
   await action(ownerPage,'[data-recovery-receive]');
   await expect(status(ownerPage)).toContainText('Återställningen är genomförd på denna enhet',{timeout:20000});
   const received=await durable(ownerPage);
   assert.deepEqual(received.raw,originalB);
   assert.deepEqual(received.conflicts,changed.conflicts);
   assert.deepEqual(received.recoveries.slice(0,-1),changed.recoveries||[]);
   assert.deepEqual(received.recoveries.at(-1).raw,changed.raw);
   assert.equal(received.recoveries.at(-1).dirty,true);
   assert.deepEqual(recoveryTestCounts(preparedId),{originals:1,results:1});
   await ownerPage.reload();await loaded(ownerPage);activeUI=await recoveryPanel(ownerPage);
   await expect(status(ownerPage)).toContainText('Återställningen är genomförd på denna enhet');
   await expect(activeUI.locator('[data-recovery-apply],[data-recovery-receive]')).toHaveCount(0);
   const afterReload=await durable(ownerPage);
   for(const key of ['raw','receivedRecovery','recoveries','conflicts'])assert.deepEqual(afterReload[key],received[key]);
   assert.deepEqual(await sourceMap(initialA.p),originalA);assert.deepEqual(await sourceMap(initialB.p),originalB);
   pass('RECOVERY-FLOW-04 successful explicit reception, exact active content, unsynced backup, original archives and durable completion after reload');
  }finally{await second.close()}
  // RECOVERY-GEN2-4B: the same verified profile, after the first
  // completed reception. Preserve both generations and both source maps.
  {
   const advancedPeer=await boot(false,true,profileTarget);
   try{
   const request=async (action,args={},token=ownerToken,code=null)=>{
    const response=await fetch(origin+'/bridge',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...args})});
    const body=await response.json();assert.equal(response.status,code?409:200);
    if(code)assert.equal(body.code,code);else assert.equal(body.ok,true);
    return body;
   };
   const firstCopies=(await request('list-import-copies')).copies;
   assert.equal(firstCopies.length,1);
   const {attempt,digest}=firstCopies[0];
   await request('save-import-copy',{attempt,digest,choice:'remote'});
   const copies=(await request('list-import-copies')).copies;
   assert.equal(copies.length,2);
   assert.deepEqual(copies.find(x=>x.choice==='remote').raw,originalA);
   const firstResult=await request('read-recovery-result',{id:preparedId});
   const before=await durable(ownerPage),beforeServer=await row('malix_4b5_state',initialAccount.id,ownerToken);
   assert.equal(before.receivedRecovery.id,firstResult.result.id);
   await loginForm(advancedPeer.p,initialAccount);await loaded(advancedPeer.p);
   let peerUI=await recoveryPanel(advancedPeer.p);
   await expect(peerUI.locator('[data-recovery-receive]')).toBeVisible();
   await action(advancedPeer.p,'[data-recovery-receive]');
   await expect(status(advancedPeer.p)).toContainText('Återställningen är genomförd på denna enhet');
   const peerFirst=await durable(advancedPeer.p);
   assert.equal(peerFirst.receivedRecovery.id,firstResult.result.id);

   const selection={attempt,digest,choice:'remote',copyHash:require('../architecture/transition-gateway-4b6.cjs').hash(originalA),expected:beforeServer.updated_at};
   await request('start-next-recovery',{id:preparedId,selection,receivedRecovery:require('node:crypto').randomUUID()},ownerToken,'recovery-generation');
   activeUI=await recoveryPanel(ownerPage);
   await expect(status(ownerPage)).toContainText('Återställningen är genomförd på denna enhet');
   await activeUI.locator('[data-recovery-select]').filter({hasText:'Molnets version'}).click();
   await expect(activeUI.locator('[data-recovery-selection] pre')).toBeVisible();
   assert.deepEqual(JSON.parse(await activeUI.locator('[data-recovery-selection] pre').textContent()),originalA);
   await expect(activeUI.locator('[data-recovery-prepare]')).toBeVisible();
   assert.deepEqual(await durable(ownerPage),before);
   assert.deepEqual(await row('malix_4b5_state',initialAccount.id,ownerToken),beforeServer);
   holdProfileResponse('start-next-recovery');
   await action(ownerPage,'[data-recovery-prepare]');await waitHeld();
   const pending=(await request('latest-recovery-preparation')).receipt;
   assert.notEqual(pending.id,preparedId);assert.equal(pending.prior_result_id,firstResult.result.id);
   assert.equal(pending.predecessor,preparedId);assert.deepEqual(pending.raw,originalA);
   const repeated=(await request('start-next-recovery',{id:preparedId,selection,receivedRecovery:before.receivedRecovery.id})).receipt;
   assert.deepEqual(repeated,pending);release();
   await expect(status(ownerPage)).toContainText('Ingen ny återställning har skett.');
   await action(ownerPage,'[data-recovery-review]');await expect(activeUI.locator('[data-recovery-apply]')).toBeVisible();
   assert.deepEqual(JSON.parse(await status(ownerPage).locator('pre').nth(1).textContent()),beforeServer.state);
   assert.deepEqual(JSON.parse(await status(ownerPage).locator('pre').nth(2).textContent()),before.raw);
   await action(ownerPage,'[data-recovery-review-back]');
   await expect(activeUI.locator('[data-recovery-apply]')).toHaveCount(0);
   await action(ownerPage,'[data-recovery-cancel]');
   await expect(status(ownerPage)).toContainText('Avbruten förberedelse');
   assert.deepEqual(recoveryTestCounts(pending.id),{originals:0,results:0});
   assert.deepEqual(await durable(ownerPage),before);
   assert.deepEqual(await row('malix_4b5_state',initialAccount.id,ownerToken),beforeServer);
   assert.deepEqual(await request('read-recovery-result',{id:preparedId}),firstResult);
   pass('RECOVERY-GEN2-4B-01 separate preparation, invalid predecessor rejected, retry idempotent, review and cancellation preserve first generation');
   await activeUI.locator('[data-recovery-select]').filter({hasText:'Molnets version'}).click();
   await expect(activeUI.locator('[data-recovery-prepare]')).toBeVisible();
   await action(ownerPage,'[data-recovery-prepare]');
   await expect(status(ownerPage)).toContainText('Ingen ny återställning har skett.');
   const next=(await request('latest-recovery-preparation')).receipt;
   assert.notEqual(next.id,pending.id);assert.equal(next.predecessor,pending.id);assert.equal(next.prior_result_id,firstResult.result.id);
   await action(ownerPage,'[data-recovery-review]');await expect(activeUI.locator('[data-recovery-apply]')).toBeVisible();
   await initialA.c.setOffline(true);await expect(activeUI.locator('[data-recovery-apply]')).toHaveCount(0);
   await initialA.c.setOffline(false);await action(ownerPage,'[data-recovery-preparation-refresh]');
   await expect(status(ownerPage)).toContainText('Ingen ny återställning har skett.');
   await expect(activeUI.locator('[data-recovery-apply]')).toHaveCount(0);
   assert.deepEqual(await durable(ownerPage),before);
   assert.deepEqual(await row('malix_4b5_state',initialAccount.id,ownerToken),beforeServer);
   await action(ownerPage,'[data-recovery-review]');await expect(activeUI.locator('[data-recovery-apply]')).toBeVisible();
   holdProfileResponse('apply-recovery');
   await action(ownerPage,'[data-recovery-apply]');await waitHeld();
   assert.deepEqual(recoveryTestCounts(next.id),{originals:1,results:1});
   assert.deepEqual((await row('malix_4b5_state',initialAccount.id,ownerToken)).state,originalA);
   assert.deepEqual(await durable(ownerPage),before);
   await ownerPage.goto('about:blank');release();
   await ownerPage.goto(origin+'/index.html');await loaded(ownerPage);
   activeUI=await recoveryPanel(ownerPage);
   await expect(status(ownerPage)).toContainText('Återställningen är ofullständig');
   await expect(activeUI.locator('[data-recovery-apply]')).toHaveCount(0);
   await expect(activeUI.locator('[data-recovery-receive]')).toBeVisible();
   const secondResult=await request('read-recovery-result',{id:next.id});
   assert.notEqual(secondResult.result.id,firstResult.result.id);assert.deepEqual(secondResult.backup.raw,beforeServer.state);
   assert.deepEqual(await request('read-recovery-result',{id:preparedId}),firstResult);
   const waiting=await durable(ownerPage);
   for(const key of ['raw','receivedRecovery','recoveries','conflicts'])assert.deepEqual(waiting[key],before[key]);
   pass('RECOVERY-GEN2-4B-02 renewed review and explicit confirmation, offline invalidation, lost second application reply and reload do not replay');
   await action(ownerPage,'[data-recovery-receive]');
   await expect(status(ownerPage)).toContainText('Återställningen är genomförd på denna enhet',{timeout:20000});
   const received=await durable(ownerPage);
   assert.deepEqual(received.raw,originalA);
   assert.equal(received.receivedRecovery.id,secondResult.result.id);
   assert.deepEqual(received.recoveries.slice(0,-1),before.recoveries);
   assert.deepEqual(received.recoveries.at(-1).raw,before.raw);
   assert.deepEqual(received.recoveries.at(-1).previousRecovery,before.receivedRecovery);
   assert.deepEqual(received.conflicts,before.conflicts);
   assert.deepEqual(await request('read-recovery-result',{id:preparedId}),firstResult);
   assert.deepEqual(await request('list-import-copies'),{ok:true,copies});
   assert.deepEqual(await sourceMap(initialA.p),originalA);assert.deepEqual(await sourceMap(initialB.p),originalB);
   const latest=await request('read');
   assert.equal(latest.recovery.id,secondResult.result.id);
   await request('save',{expected:latest.version,state:originalB,receivedRecovery:firstResult.result.id},ownerToken,'recovery-reception-required');
   await request('start-next-recovery',{id:preparedId,selection:{...selection,expected:latest.version},receivedRecovery:firstResult.result.id},ownerToken,'recovery-generation');
   await ownerPage.reload();await loaded(ownerPage);activeUI=await recoveryPanel(ownerPage);
   await expect(status(ownerPage)).toContainText('Återställningen är genomförd på denna enhet');
   await expect(activeUI.locator('[data-recovery-apply],[data-recovery-receive]')).toHaveCount(0);
   const afterReload=await durable(ownerPage);
   for(const key of ['raw','receivedRecovery','recoveries','conflicts'])assert.deepEqual(afterReload[key],received[key]);
   assert.deepEqual(recoveryTestCounts(preparedId),{originals:1,results:1});
   assert.deepEqual(recoveryTestCounts(next.id),{originals:1,results:1});
   assert.deepEqual(await request('read-recovery-result',{id:next.id}),secondResult);
   const browserToken=await ownerPage.evaluate(()=>JSON.parse(Object.entries(sessionStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).access_token);
   const oldRetry=await request('apply-recovery',{id:preparedId,confirmationId:firstResult.result.confirmation_id,expected:firstResult.backup.server_version,copyHash:require('../architecture/transition-gateway-4b6.cjs').hash(firstResult.result.raw),confirm:true},browserToken);
   assert.deepEqual(oldRetry,firstResult);
   assert.deepEqual(await request('read'),latest);
   const foreignToken=await login(f.email);
   await request('read-recovery-result',{id:next.id},foreignToken,'preparation-not-found');
   pass('RECOVERY-GEN2-4B-03 second receipt and separate backups preserved, historical save and preparation rejected, reload and foreign owner isolated');
   // The peer still has generation one. The owner has received generation
   // two and now makes a real ordinary save before the peer can receive it.
   const advancedOwnerToken=await login(initialAccount.email);
   await ownerPage.evaluate(async d=>{await malixActiveStorage.adjustWater(d,200)},today);
   const writerDraft=await durable(ownerPage);
   let peerLatest;
   for(let i=0;i<60;i++){
    peerLatest=await row('malix_4b5_state',initialAccount.id,advancedOwnerToken);
    if(peerLatest.state['malix-water-v1']===writerDraft.raw['malix-water-v1']&&Date.parse(peerLatest.updated_at)!==Date.parse(secondResult.result.applied_version))break;
    await new Promise(resolve=>setTimeout(resolve,200));
   }
   assert.equal(peerLatest.state['malix-water-v1'],writerDraft.raw['malix-water-v1']);
   assert.notEqual(peerLatest.state['malix-water-v1'],originalA['malix-water-v1']);
   await advancedPeer.p.evaluate(async d=>{await malixActiveStorage.adjustWater(d,100)},today);
   const peerBefore=await durable(advancedPeer.p);
   assert.equal(peerBefore.dirty,true);assert.equal(peerBefore.receivedRecovery.id,peerFirst.receivedRecovery.id);
   peerUI=await recoveryPanel(advancedPeer.p);
   await expect(peerUI.locator('[data-recovery-advanced-review]')).toBeVisible();
   await action(advancedPeer.p,'[data-recovery-advanced-review]');
   await expect(peerUI.locator('[data-recovery-advanced-confirm]')).toBeVisible();
   await action(advancedPeer.p,'[data-recovery-advanced-confirm]');
   await expect(status(advancedPeer.p)).toContainText('Mottagningen av nyare serveruppgifter är genomförd på denna enhet',{timeout:20000});
   const receivedAdvanced=await durable(advancedPeer.p);
   assert.deepEqual(receivedAdvanced.raw,peerLatest.state);
   assert.equal(receivedAdvanced.receivedRecovery.id,secondResult.result.id);
   assert.deepEqual(receivedAdvanced.recoveries.slice(0,-1),peerBefore.recoveries);
   assert.deepEqual(receivedAdvanced.recoveries.at(-1).previousRecovery,peerBefore.receivedRecovery);
   assert.deepEqual(receivedAdvanced.recoveries.at(-1).raw,peerBefore.raw);
   assert.deepEqual(receivedAdvanced.recoveries.at(-1).historicalResult.raw,secondResult.result.raw);
   assert.deepEqual(await request('read-recovery-result',{id:preparedId},advancedOwnerToken),firstResult);
   assert.deepEqual(await request('read-recovery-result',{id:next.id},advancedOwnerToken),secondResult);
   assert.deepEqual(await row('malix_4b5_state',initialAccount.id,advancedOwnerToken),peerLatest);
   pass('RECOVERY-ADVANCED-4B-05 advanced second-generation reception on independent verified device retains first-generation receipt, both copies and current server data');
   }finally{await advancedPeer.c.close()}

  }
  // Other account must not get an applied receipt or any action for this copy.
  const foreign=await boot(false,true,profileTarget);
  try{
   const token=await login(f.email),otherBefore=await row('malix_4b5_state',f.id,token);
   await loginForm(foreign.p,f);await loaded(foreign.p);
   const foreignUI=await recoveryPanel(foreign.p);
   await expect(status(foreign.p)).toContainText('Ingen förberedelse finns på servern');
   await expect(foreignUI.locator('[data-recovery-review],[data-recovery-apply],[data-recovery-receive]')).toHaveCount(0);
   await expect(foreignUI).not.toContainText('UI original B');
   assert.deepEqual(await row('malix_4b5_state',f.id,token),otherBefore);
   const beforeLock=await durable(ownerPage);await call(ownerPage,'suspend');
   await expect(ownerPage.locator('#malixCloudPanel [data-saved-recovery-copies]')).toHaveCount(0);
   assert.deepEqual(await durable(ownerPage),beforeLock);
   pass('RECOVERY-FLOW-05 other account cannot access applied receipt, owner lock clears controls and preserves local backups');
   const switched=await ownerPage.evaluate(async({email,password})=>{try{await malixTransactionalCloud.signIn(email,password);return 'incorrect-success'}catch(e){return e.code}}, {email:f.email,password});
   assert.ok(['foreign-local-state','profile-owner-or-journal'].includes(switched),switched);
   assert.equal(await call(ownerPage,'identity'),null);
   assert.equal(await ownerPage.evaluate(()=>malixActiveStorage.ready()),false);
   assert.deepEqual(await durable(ownerPage),beforeLock);
   assert.deepEqual(await row('malix_4b5_state',f.id,token),otherBefore);
   pass('RECOVERY-GEN2-4B-04 actual account-switch attempt rejects foreign ownership and preserves both local generations');
  }finally{await foreign.c.close()}

 }finally{documents.set('/index.html',target);await initialA.c.close();await initialB.c.close()}

 // TRANSITION-4B-02: actual new loader with full pinned module and import
 // chain. Use a disposable account, not any production storage.
 const releaseAccount=await newFixture('profile-release-4b02',source);
 const releasePage=await boot(false,true);
 try{
  const {p,c}=releasePage,token=await login(releaseAccount.email);
  await loginForm(p,releaseAccount);await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
  await p.waitForFunction(()=>window.malixAccountDataReady?.(true));
  const original=await sourceMap(p),legacy=await row('user_app_state',releaseAccount.id,token);
  await p.goto('about:blank');documents.set('/index.html',versionedTarget);
  await profileOpen(p);await loginForm(p,releaseAccount);await loaded(p);
  assert.equal(await p.evaluate(()=>window.MalixProfileRelease.generation),releaseManifest.generation);
  assert.equal(await p.evaluate(()=>Array.from(document.scripts).filter(s=>s.src.startsWith('blob:')).length),releaseManifest.modules.length+releaseManifest.imports.length+3);
  assert.deepEqual(await sourceMap(p),original);
  assert.deepEqual(await row('user_app_state',releaseAccount.id,token),legacy);
  pass('TRANSITION-4B-02-01 verified generation loads real coordinator, modules and dynamic recipe imports; original stays intact');
  // Open a stale source route only after the healthy page is running.
  // Existing healthy page keeps its already verified immutable scripts.
  await c.setOffline(true);
  await list(p,'Osynkad uppgift före versionsfel');
  const pending=await durable(p);assert.equal(pending.dirty,true);
  await p.evaluate(()=>localStorage['malixRecoveryBackupV1:unknown']='{exact legacy archive');
  const saved=await p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage[k]])));
  // A new document must not mount the coordinator or fall back on any
  // damaged/missing byte, even though its session and local data exist.
  await p.goto('about:blank');await c.setOffline(false);
  const cloudBefore=await row('malix_4b5_state',releaseAccount.id,token);
  for(const [file,kind] of [['cloud-sync.js','old'],['self-care.js','old'],['recipe-breakfast-expansion.js','missing'],['storage-transaction.js','abort']]){
   const pattern='**/'+file+'?v='+releaseManifest.generation;
   const bad=route=>kind==='abort'?route.abort('failed'):route.fulfill({status:kind==='missing'?404:200,contentType:'text/javascript',body:'window.staleExecuted=true;localStorage.setItem("malix-synthetic","old-write");'});
   await c.route(pattern,bad);
   await p.goto(origin+'/index.html');
   await expect(p.locator('#malixReleaseBlocked')).toContainText('Appstarten stoppades',{timeout:35000});
   await expect(p.locator('main')).toBeHidden();
   assert.equal(await p.evaluate(()=>!!window.malixTransactionalCloud||!!window.staleExecuted||!!window.MALIX_TRANSACTIONAL_TEST),false);
   assert.deepEqual(await p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage[k]]))),saved);
   assert.deepEqual(await row('malix_4b5_state',releaseAccount.id,token),cloudBefore);
   await c.unroute(pattern,bad);
  }
  pass('TRANSITION-4B-02-02 stale coordinator/module, missing dynamic import and aborted storage script stop before any execution, no original or cloud changes');
  await p.addInitScript(()=>Object.defineProperty(navigator,'onLine',{get:()=>false}));
  await p.goto(origin+'/index.html');
  await expect(p.locator('#malixReleaseBlocked')).toContainText('Appstarten stoppades');
  assert.equal(await p.evaluate(()=>!!window.malixTransactionalCloud),false);
  assert.deepEqual(await p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage[k]]))),saved);
  // Read the durable database without booting any application JS.
  const current=await durable(p);
  assert.deepEqual(current,pending);
  assert.deepEqual(await row('malix_4b5_state',releaseAccount.id,token),cloudBefore);
  pass('TRANSITION-4B-02-03 offline restart refuses mixed or partial startup; unsynced IDB, original, backup and receipt preserved');
 }finally{documents.set('/index.html',target);await releasePage.c.close()}
};
