'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),https=require('node:https');
const {createServer,localAuthAdapter,HOST,ORIGIN}=require('./server.cjs');
const {release}=require('./everyday-runtime.cjs');
const product=require('./everyday-product-model.js');
const api='http://127.0.0.1:54321',db='postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
function sql(cmd){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));
 const r=spawnSync('psql',[db,'-XAt','-v','ON_ERROR_STOP=1','-c',cmd],{env,encoding:'utf8',timeout:15000});
 assert.equal(r.status,0,'local database operation failed');return r.stdout.trim();
}
test('P3 everyday actual synthetic accounts and transactional app',async t=>{
 assert.equal(process.env.API_URL,api);
 const anon=process.env.ANON_KEY,admin=process.env.SERVICE_ROLE_KEY;assert.ok(anon&&admin);
 const auth=localAuthAdapter(anon),password=randomUUID()+'Aa1!';
 async function user(){
  const email=randomUUID()+'@example.invalid';
  const r=await fetch(api+'/auth/v1/admin/users',{method:'POST',headers:{apikey:admin,Authorization:'Bearer '+admin,'Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true})});
  assert.ok(r.ok);return {email,id:(await r.json()).id};
 }
 const a=await user(),b=await user(),c=await user();
 const yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const previousMonth=new Date();previousMonth.setUTCDate(1);previousMonth.setUTCMonth(previousMonth.getUTCMonth()-1);
 const month=previousMonth.toISOString().slice(0,7);
 const earned=Array.from({length:28},(_,i)=>month+'-'+String(i+1).padStart(2,'0'));
 const rawA={'malix-future-test':'synthetic A','malix-water-v1':'{}',
  [product.KEY]:JSON.stringify({dates:earned,registrations:28}),
  'malix-reflection-diary-v2':JSON.stringify({[yesterday]:{good:'Påhittad tidigare promenad',different:'Ta en paus',keep:'Lugn stund'}}),
  'malix-meals':JSON.stringify([{date:yesterday+'T12:00:00.000Z',meal:'Lunch',food:'Påhittad grönsakssoppa',portion:'1 portion',taste:'',satiety:''}])},rawB={'malix-future-test':'synthetic B','malix-water-v1':'{}'};
 sql('insert into p3_test_private.approved_testers values ('+quote(a.id)+'),('+quote(b.id)+')');
 for(const [u,raw] of [[a,rawA],[b,rawB]])sql('insert into p3_test_private.everyday_state (user_id,raw,original) values ('+quote(u.id)+','+quote(JSON.stringify(raw))+'::jsonb,'+quote(JSON.stringify(raw))+'::jsonb)');
 const read=u=>JSON.parse(sql('select raw::text from p3_test_private.everyday_state where user_id='+quote(u.id)));
 const originals=sql('select md5(string_agg(original::text,\',\' order by user_id)) from p3_test_private.everyday_state');
 const ca=await auth.login(a.email,password),cb=await auth.login(b.email,password),cc=await auth.login(c.email,password);
 const snapshot=await auth.everyday(ca.token,{action:'read'});assert.deepEqual(snapshot.raw,rawA);
 assert.deepEqual((await auth.everyday(cb.token,{action:'read'})).raw,rawB);
 await assert.rejects(auth.everyday(cc.token,{action:'read'}));
 const stale=await auth.everyday(ca.token,{action:'save',expectedVersion:randomUUID(),raw:{}});assert.equal(stale.conflict,true);assert.deepEqual(read(a),rawA);
 console.log('P3-EVERYDAY-RUNTIME PASS 01 real authorization, distinct test rows and stale-write preservation');
 const runtime=release(),server=createServer({auth,everyday:runtime});
 const certDir=fs.mkdtempSync(path.join(os.tmpdir(),'p3-everyday-cert-'));
 const cert=path.join(certDir,'cert.pem'),key=path.join(certDir,'key.pem');
 assert.equal(spawnSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN='+HOST,'-addext','subjectAltName=DNS:'+HOST,'-keyout',key,'-out',cert],{encoding:'utf8'}).status,0);
 const proxy=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(req,res)=>{req.headers['x-forwarded-proto']='https';server.emit('request',req,res)});
 await new Promise(r=>proxy.listen(0,'127.0.0.1',r));
 t.after(()=>{proxy.closeAllConnections();proxy.close();fs.rmSync(certDir,{recursive:true,force:true})});
 const {chromium,expect}=require(process.env.MALIX_TEST_TOOLS+'/node_modules/@playwright/test');
 const browser=await chromium.launch({headless:true,args:['--no-proxy-server','--host-resolver-rules=MAP '+HOST+' 127.0.0.1:'+proxy.address().port+', MAP * ~NOTFOUND']});
 t.after(()=>browser.close());
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block',viewport:{width:390,height:844},locale:'sv-SE',timezoneId:'UTC'});t.after(()=>ctx.close());
 await ctx.route('**/*',route=>new URL(route.request().url()).origin===ORIGIN?route.continue():route.abort());
 const page=await ctx.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',e=>console.log('browser error:',e.message.slice(0,200)));
 await page.goto(ORIGIN+'/vardag');assert.match(await page.locator('body').textContent(),/Säker paus/);
 async function login(u){
  await page.goto(ORIGIN);await page.locator('input[name=email]').fill(u.email);await page.locator('input[name=password]').fill(password);
  await page.getByRole('button',{name:'Logga in',exact:true}).click();
  await expect(page.locator('main')).toBeVisible({timeout:90000}).catch(async e=>{console.log('startup status',await page.locator('#p3EverydayStatus').textContent({timeout:1000}).catch(()=>null));throw e});
 }
 const snap=()=>page.evaluate(()=>window.malixActiveStorage.snapshot());
 await login(a);
 assert.deepEqual(await snap(),rawA);
 const goHome=async()=>{await page.locator('#homeButton').click();await expect(page.locator('#home')).toBeVisible()};
 const open=async(from,to)=>{await page.locator('#'+from+' [data-calm-open="'+to+'"]').click();await expect(page.locator('#'+to)).toBeVisible()};
 await goHome();await open('home','dayHub');await open('dayHub','myTime');
 await goHome();await open('home','homeHub');await open('homeHub','cleaningToday');
 await goHome();await open('home','foodHub');await open('foodHub','recipeBank');
 await goHome();await open('home','careHub');await open('careHub','compassHub');
 await goHome();await page.locator('#home [data-open-my-month]').click();await expect(page.locator('#myMonth')).toBeVisible();
 assert.deepEqual(await snap(),rawA);
 await goHome();
 await expect(page.locator('.product02-coin').first()).toContainText('0');
 await expect(page.locator('.product02-coin').last()).toContainText('4');
 await open('home','product02History');
 await page.locator('#product02History [data-period="day"]').click();
 await page.locator('#product02History input[type=date]').fill(yesterday);
 await expect(page.locator('#product02History')).toContainText('Påhittad grönsakssoppa');
 await expect(page.locator('#product02History')).toContainText('Påhittad tidigare promenad');
 await page.locator('#product02History [data-period="week"]').click();
 await expect(page.locator('#product02History')).toContainText('Bronspokal');
 await page.locator('#product02History [data-period="month"]').click();
 await expect(page.locator('#product02History .product02-trophy')).toHaveCount(4);
 assert.deepEqual(await snap(),rawA);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 console.log('PRODUKT-02 PASS history day/week/month, 4 archived trophies, read-only view and mobile width');
 console.log('P3-EVERYDAY-RUNTIME PASS 02 protected actual mobile everyday app and recipe import');
 // Regression: deliver the normal refresh notification while Min historia
 // is active, then leave via its own navigation. No data is simulated or
 // modified by the notification; subsequent registrations use the real UI.
 await page.evaluate(()=>document.dispatchEvent(new CustomEvent('malix-transactional-updated')));
 await expect(page.locator('#product02History')).toBeVisible();
 assert.deepEqual(await snap(),rawA);
 await page.locator('#product02History [data-calm-open="home"]').click();
 await expect(page.locator('#home')).toBeVisible();
 await expect(page.locator('#product02History')).toBeHidden();
 async function water(){
  await goHome();await open('home','foodHub');await open('foodHub','foodToday');
  const host=page.locator('#waterHost');if(!await host.evaluate(el=>el.open))await host.locator('summary').click();
 }
 await water();await expect(page.locator('#waterSummary')).toHaveText('0 ml idag');
 await page.locator('#quickWaterButton').click();await expect(page.locator('#waterSummary')).toHaveText('200 ml idag');
 await expect(page.locator('.product02-applause')).toContainText('👏');
 await expect(page.locator('.product02-coin').first().locator('strong')).toHaveText('🪙 1');
 await expect.poll(()=>Object.values(JSON.parse(read(a)['malix-water-v1']))[0],{timeout:30000}).toBe(200);
 assert.deepEqual(read(b),rawB);assert.equal(originals,sql('select md5(string_agg(original::text,\',\' order by user_id)) from p3_test_private.everyday_state'));
 await expect.poll(()=>product.rewards(read(a),new Date().toISOString().slice(0,10)).coins,{timeout:30000}).toBe(1);
 console.log('PRODUKT-02 PASS first real registration credits one coin and announces applause');
 console.log('P3-EVERYDAY-RUNTIME PASS 03 actual water write, cloud durability, original unchanged');
 // Check the visible home balance and wait for the first applause to expire,
 // so the second save must cause a genuinely new acknowledgement.
 await goHome();
 await expect(page.locator('.product02-coin').first().locator('strong')).toHaveText('🪙 1');
 await expect(page.locator('.product02-applause')).toHaveText('',{timeout:10000});
 await water();
 // Simulate network interruption while a locally committed write is pending.
 await page.route('**/vardag/data',route=>route.abort());
 await page.locator('#quickWaterButton').click();
 await expect(page.locator('.product02-applause')).toContainText('👏');
 await expect(page.locator('.product02-coin').first().locator('strong')).toHaveText('🪙 1');
 await expect.poll(async()=>page.evaluate(()=>{try{return Object.values(JSON.parse(window.malixActiveStorage.snapshot()['malix-water-v1']))[0]}catch{return null}}),{timeout:5000}).toBe(400);
 await ctx.setOffline(true);await expect(page.locator('main')).toBeHidden();
 assert.equal(Object.values(JSON.parse(read(a)['malix-water-v1']))[0],200);
 await page.unroute('**/vardag/data');await ctx.setOffline(false);
 await expect(page.locator('main')).toBeVisible({timeout:30000});
 await expect.poll(()=>Object.values(JSON.parse(read(a)['malix-water-v1']))[0],{timeout:30000}).toBe(400);
 assert.equal(product.ledger(read(a)).registrations,30);
 assert.equal(product.rewards(read(a),new Date().toISOString().slice(0,10)).coins,1);
 await goHome();
 await expect(page.locator('.product02-coin').first().locator('strong')).toHaveText('🪙 1');
 console.log('PRODUKT-02 PASS history refreshed while open, exit to home, two real registrations announce separate applause, one visible daily coin before and after reconnect');
 console.log('PRODUKT-02 PASS second registration same day, offline preserved, no double coin');
 console.log('P3-EVERYDAY-RUNTIME PASS 04 offline pause and pending local change preserved on reconnect');
 // Exercise the existing UI, not direct calls to the underlying write API.
 const persisted=async(key,value)=>expect.poll(()=>read(a)[key]||'',{timeout:30000}).toContain(value);
 assert.equal(await page.evaluate(()=>window.malixActiveStorage.foodPlan()),'plus');
 await goHome();await open('home','dayHub');await open('dayHub','myTime');
 await page.locator('#myTime #title').fill('P3 prov – läsa en bok');
 await page.locator('#myTime #start').fill('10:00');await page.locator('#myTime #end').fill('10:30');
 await page.locator('#myTime [data-col="green"]').click();await page.locator('#myTime #save').click();
 await persisted('malix-my-time-v1','P3 prov – läsa en bok');
 await expect(page.locator('#myTime #dayList')).toContainText('P3 prov – läsa en bok');
 console.log('PRODUKT-01 PASS time registration and visible daily list');
 await goHome();await open('home','homeHub');await open('homeHub','cleaningToday');
 await page.locator('#todayCleaningTask').fill('P3 prov – vattna blomma');await page.locator('#addTodayCleaningTask').click();
 await persisted('malix-cleaning-square-v2','P3 prov – vattna blomma');
 await page.locator('[data-daily-clean-check]').first().check();
 await expect.poll(()=>Object.values(JSON.parse(read(a)['malix-cleaning-square-v2']).done||{}).some(x=>Object.values(x).includes(true)),{timeout:30000}).toBe(true);
 console.log('PRODUKT-01 PASS cleaning registration and completion');
 await goHome();await open('home','foodHub');await open('foodHub','foodToday');await open('foodToday','foodLog');
 await page.locator('[data-simple-meal="Lunch"]').click();await page.locator('[data-simple-action="other"]').click();
 await page.locator('#manualMealText').fill('P3 prov – tomatsoppa');await page.locator('#saveManualMeal').click();
 await page.locator('#mealForm > button[type="submit"]').click();await persisted('malix-meals','P3 prov – tomatsoppa');
 await expect(page.locator('#mealHistory')).toContainText('P3 prov – tomatsoppa');
 console.log('PRODUKT-01 PASS manual PLUS meal and visible meal history');
 // Other approved food flows must be usable with the same verified store.
 await goHome();await open('home','foodHub');await open('foodHub','kitchenHub');await open('kitchenHub','smartKitchen');
 await page.locator('[data-plus-stock-form-toggle]').click();
 const stock=page.locator('#plusStockForm');
 await stock.locator('[name="item"]').fill('P3 prov – potatis');
 await stock.locator('[name="kind"]').selectOption('raw');await stock.locator('[name="place"]').selectOption('Skafferi');
 await stock.locator('[name="amount"]').fill('1 kg');await stock.locator('button[type="submit"],button:not([type])').click();
 await persisted('malix-smart-kitchen-v1','P3 prov – potatis');await expect(page.locator('#plusStockList')).toContainText('P3 prov – potatis');
 await goHome();await open('home','foodHub');await open('foodHub','freeShoppingList');
 await page.locator('#freeShoppingInput').fill('P3 prov – havregryn');await page.locator('#freeShoppingAdd').click();
 await persisted('malix-shopping-list-v1','P3 prov – havregryn');await expect(page.locator('#freeShoppingItems')).toContainText('P3 prov – havregryn');
 await goHome();await open('home','foodHub');await open('foodHub','weekPlan');
 await page.locator('[data-week-add]').first().click();await page.locator('[data-week-form] [name="name"]').fill('P3 prov – ugnsgrönsaker');
 await page.locator('[data-week-form] button[type="submit"]').click();await persisted('malix-week-plan-v1','P3 prov – ugnsgrönsaker');
 await expect(page.locator('#smartWeekGrid')).toContainText('P3 prov – ugnsgrönsaker');
 await goHome();await open('home','foodHub');await open('foodHub','recipeBank');
 await page.locator('#recipeBankResults [data-inspiration-recipe]').first().click();await expect(page.locator('#recipe')).toBeVisible();
 const favorite=page.locator('#recipe [data-recipe-favorite]').first(),recipeId=await favorite.getAttribute('data-recipe-favorite');
 await favorite.click();await persisted('malix-recipe-favorites-v1',recipeId);await expect(favorite).toHaveAttribute('aria-pressed','true');
 await goHome();await open('home','foodHub');await open('foodHub','recipeBank');
 await page.locator('#recipeBankResults [data-imported-recipe-card] [data-inspiration-recipe]').first().click();
 await expect(page.locator('#recipe')).toBeVisible();await expect(page.locator('#recipe [data-recipe-favorite]').first()).toBeVisible();

 await goHome();await open('home','foodHub');await open('foodHub','recipeBank');
 await page.locator('[data-user-new]').click();const recipeForm=page.locator('#userRecipeForm');
 await recipeForm.locator('[name="name"]').fill('P3 prov – egen soppa');await recipeForm.locator('[name="servings"]').fill('2');
 await recipeForm.locator('[name="tags"]').fill('middag, soppa');await recipeForm.locator('[name="ingredients"]').fill('2 potatisar');
 await recipeForm.locator('[name="steps"]').fill('Koka potatisen.');
 await recipeForm.locator('button[type="submit"]').click();await persisted('malix-user-recipes-v1','P3 prov – egen soppa');
 console.log('PRODUKT-01 PASS stock, shopping, week plan, recipe favorite and own recipe');
 await goHome();await open('home','foodHub');await open('foodHub','foodToday');await page.locator('#foodToday [data-food-history-open]').click();
 const foodReflect=page.locator('[data-food-reflection-form]');
 await foodReflect.locator('textarea').first().fill('P3 prov – fin matstund');
 await foodReflect.locator('button[type="submit"]').click();await persisted('malix-my-day-v1','P3 prov – fin matstund');
 await expect(foodReflect.locator('textarea').first()).toHaveValue('P3 prov – fin matstund');
 console.log('PRODUKT-01 PASS food reflection');

 await goHome();await open('home','dayHub');await open('dayHub','reflectionOverview');
 const history=page.locator('#mainHistoryTabs');await expect(history).toBeVisible();
 await expect(history).toContainText('Påhittad tidigare promenad');
 await page.locator('#dayGood').fill('P3 prov – en lugn dag');await page.locator('#saveMyDay').click();
 await persisted('malix-my-day-v1','P3 prov – en lugn dag');await expect(history).toContainText('P3 prov – en lugn dag');
 await history.locator('[data-history-tab="cleaning"]').click();
 await expect(history.locator('[data-history-panel="cleaning"]')).toContainText('P3 prov – vattna blomma');
 await history.locator('[data-history-tab="food"]').click();await expect(history.locator('[data-history-panel="food"]')).toBeVisible();
 console.log('PRODUKT-01 PASS previous and new reflections in reachable shared history');
 await goHome();await open('home','careHub');await open('careHub','compassHub');
 await page.locator('[data-compass-open="compassReflect"]').click();await page.locator('#compassWhy').fill('P3 prov – stannade upp');
 await page.locator('#compassCircle').selectOption('green');await page.locator('#saveCompass').click();
 await persisted('malix-inner-compass-v1','P3 prov – stannade upp');
 await goHome();await open('home','careHub');await page.locator('#careHub [data-care="careRecoverHub"]').click();
 await page.locator('#careRecoverHub [data-care="carePresence"]').click();await page.locator('#carePresence [data-presence]').first().click();
 await page.locator('#presenceNotice').fill('P3 prov – en stilla stund');await page.locator('#savePresence').click();
 await persisted('malix-presence-reflections-v1','P3 prov – en stilla stund');
 await expect(page.locator('#presenceHistory')).toContainText('P3 prov – en stilla stund');
 console.log('PRODUKT-01 PASS compass and presence');
 await goHome();await page.locator('#home [data-open-my-month]').click();await page.locator('#monthKeep').fill('P3 prov – små steg');
 await page.locator('#saveMonthDirection').click();await persisted('malix-month-direction-v1','P3 prov – små steg');
 const savedAll=read(a);await page.reload();await expect(page.locator('main')).toBeVisible({timeout:90000});assert.deepEqual(await snap(),savedAll);
 await goHome();await page.locator('#home [data-open-my-month]').click();await expect(page.locator('#monthKeep')).toHaveValue('P3 prov – små steg');
 console.log('PRODUKT-01 PASS monthly direction and reload preserves all saved data');

 await page.locator('#p3EverydayLogout').click();await expect(page.locator('input[name=email]')).toBeVisible();
 await login(b);assert.deepEqual(await snap(),rawB);
 await goHome();await expect(page.locator('.product02-coin').first()).toContainText('0');
 await open('home','product02History');await expect(page.locator('#product02History .product02-trophy')).toHaveCount(0);
 await expect(page.locator('#product02History')).not.toContainText('Påhittad grönsakssoppa');
 console.log('PRODUKT-02 PASS other synthetic account has no earned dates, trophies or history from A');
 await page.locator('#p3EverydayLogout').click();await expect(page.locator('input[name=email]')).toBeVisible();
 await login(a);assert.deepEqual(await snap(),read(a));
 await goHome();await expect(page.locator('.product02-coin').first()).toContainText('1');
 await open('home','product02History');await expect(page.locator('#product02History .product02-trophy')).toHaveCount(4);
 console.log('PRODUKT-02 PASS earned single coin and archived trophies after logout and return');
 assert.equal(Object.values(JSON.parse((await snap())['malix-water-v1']))[0],400);
 assert.deepEqual(read(b),rawB);
 assert.equal(originals,sql('select md5(string_agg(original::text,\',\' order by user_id)) from p3_test_private.everyday_state'));
 console.log('P3-EVERYDAY-RUNTIME PASS 05 logout, account switch, return and preserved originals');
 sql('delete from auth.sessions where user_id='+quote(a.id));await expect(page.locator('main')).toBeHidden({timeout:20000});
 console.log('P3-EVERYDAY-RUNTIME PASS 06 revoked current session pauses app');
});
