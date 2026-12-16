// Real app modules + shared IndexedDB adapter; not the ordinary app bootstrap.
// No legacy app writers are loaded in this isolated integration page.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium,firefox,webkit,devices,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const profile=process.env.MALIX_BROWSER||'chromium',config={chromium:[chromium,{}],firefox:[firefox,{}],webkit:[webkit,{}],'android-emulated':[chromium,devices['Pixel 7']],'ios-emulated':[webkit,devices['iPhone 13']]}[profile];assert.ok(config);
const root=path.resolve(__dirname,'../..'),allowed=new Set(['storage-transaction.js','my-time-mobile.js','my-day-summary.js']);
const server=http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');const n=new URL(req.url,'http://127.0.0.1').pathname.slice(1);if(allowed.has(n)){res.setHeader('Content-Type','text/javascript');return fs.createReadStream(path.join(root,n)).pipe(res)}res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>Malix actual module integration</title><main><section id="home"></section><section id="dayHub"></section></main><script src="/storage-transaction.js"></script>')});
const A={owner:'synthetic-A',session:'session-A',verified:true},B={owner:'synthetic-B',session:'session-B',verified:true},TIME='malix-my-time-v1',DAY='malix-my-day-v1',LK='malix-time-day-locks-v1',FL='malix-food-day-locks-v1';
const d='2026-10-03',other='2026-10-02';
const event=(id,title=id)=>({id,type:'event',title,date:d,start:'09:00',end:'10:00',color:'green',unknown:{keep:7}});
const fixture={[TIME]:JSON.stringify([event('legacy')]),[DAY]:JSON.stringify({[d]:{good:'Tidigare',unknown:7},[other]:{good:'Annan dag',extra:'bevara'}}),[LK]:'{}',[FL]:'{}','malix-future-test':' {invalid json \n '};
let origin,browser,seq=0;
const read=p=>p.evaluate(()=>malixActiveStorage.snapshot());
const refresh=p=>p.evaluate(async()=>{await malixActiveStorage.refresh();document.dispatchEvent(new CustomEvent('malix-transactional-updated'))});
const ready=async(p)=>{await expect(p.locator('#myTime #save')).toBeVisible();await expect(p.locator('#reflectionPickDay')).toBeVisible()};
async function page(c,name,{seed=false,raw=fixture,noIDB=false,noBC=false}={}){
 const p=await c.newPage();await p.goto(origin);
 await p.evaluate(async({A,name,seed,raw,noIDB,noBC})=>{
  if(noBC)window.BroadcastChannel=undefined;
  window.session=A;const opts={name,session:()=>window.session};if(noIDB)opts.idb=null;
  window.store=MalixTransactionalStorage.mountForIntegration(opts);if(seed)await store.bootstrap(raw);else if(!noIDB)await store.refresh();
 },{A,name,seed,raw,noIDB,noBC});
 await p.addScriptTag({url:origin+'/my-time-mobile.js'});await p.addScriptTag({url:origin+'/my-day-summary.js'});await ready(p);return p;
}
async function withContext(fn,{raw=fixture,pages=1}={}){
 const c=await browser.newContext({...config[1],serviceWorkers:'block'}),name='malix-4b7-integration-'+(++seq);
 try{const a=await page(c,name,{seed:true,raw}),ps=[a];for(let i=1;i<pages;i++)ps.push(await page(c,name));await fn({c,name,a,ps})}finally{await c.close()}
}
const timePick=async p=>{await p.locator('#myTime #pickDay').fill(d);await p.locator('#myTime #pickDay').dispatchEvent('change')};
const dayPick=async p=>{await p.locator('#reflectionPickDay').fill(d);await p.locator('#reflectionPickDay').dispatchEvent('change')};
async function fillTime(p,title,color='green'){await timePick(p);await p.locator('#myTime #title').fill(title);await p.locator('#myTime #start').fill('11:00');await p.locator('#myTime #end').fill('12:00');await p.locator('#myTime [data-col="'+color+'"]').click()}
const saveTime=p=>p.locator('#myTime #save').click();
const saveDay=p=>p.locator('#saveMyDay').click();
const noLegacy=async p=>assert.equal(await p.evaluate(()=>localStorage.length),0);
async function hold(p,name){
 await p.evaluate(name=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('records','readwrite'),st=tx.objectStore('records');window.releaseHold=false;window.holderDone=new Promise((res,rej)=>{tx.oncomplete=()=>{db.close();res()};tx.onabort=()=>{db.close();rej(tx.error)}});let ready=false;function loop(){const q=st.get('active');q.onsuccess=()=>{if(!ready){ready=true;resolve()}if(!window.releaseHold)loop()}}loop()}}),name)
}
const release=p=>p.evaluate(()=>{window.releaseHold=true;return window.holderDone});
async function observeQueue(p){
 await p.evaluate(()=>{if(window.__observeTransaction)return;const orig=IDBDatabase.prototype.transaction;window.__queuedWrites=0;IDBDatabase.prototype.transaction=function(names,mode,...args){const tx=orig.call(this,names,mode,...args);if(mode==='readwrite'&&this.name.startsWith('malix-4b7-integration-'))window.__queuedWrites++;return tx};window.__observeTransaction=true});
 return p.evaluate(()=>window.__queuedWrites)
}
const waitQueue=(p,n)=>p.waitForFunction(n=>window.__queuedWrites>n,n);
async function competing(p,k,edit){
 return p.evaluate(async({k,edit,d})=>{await store.refresh();const t=store.capture(k),l=store.capture('malix-time-day-locks-v1');const data=JSON.parse(t.raw||'{}');
 if(edit==='time')data.push({id:'intervening',type:'event',title:'Mellanliggande skrivning',date:d,start:'10:00',end:'11:00',color:'yellow',unknown:7});
 if(edit==='day')data['2026-10-02']={...data['2026-10-02'],extra:'Mellanliggande skrivning'};
 await store.writeDay(k,data,t,[l],d,edit==='time'?'time':'day')},{k,edit,d});
}
const groups={
 async normal(){
  await withContext(async({a})=>{
   await fillTime(a,' Exakt <text> & 😀 ','red');await saveTime(a);await expect(a.locator('#myTime #status')).toContainText('Sparat');
   let v=await read(a),row=JSON.parse(v[TIME]).find(x=>x.title===' Exakt <text> & 😀 ');assert.ok(row);
   await a.locator('#myTime [data-b="15"]').click();await expect(a.locator('#myTime #fs')).toContainText('tillagd');
   v=await read(a);assert.ok(JSON.parse(v[TIME]).some(x=>x.followFor===String(row.id)));
   await a.locator('#myTime [data-ed="legacy"]').click();await a.locator('#myTime #title').fill('Ändrad');await saveTime(a);await expect(a.locator('#myTime #status')).toContainText('sparad');
   v=await read(a);assert.deepEqual(JSON.parse(v[TIME]).find(x=>x.id==='legacy').unknown,{keep:7});
   await a.locator('#myTime [data-del="legacy"]').click();await expect(a.locator('#myTime [data-del="legacy"]')).toHaveCount(0);
   await dayPick(a);await a.locator('#dayGood').fill('\n Ny reflektion <&> \n 😀 ');await a.locator('#dayNeed').fill('Behov utan krav');await saveDay(a);await expect(a.locator('#myDayStatus')).toContainText('✓');
   v=await read(a);const r=JSON.parse(v[DAY]);assert.equal(r[d].good,'\n Ny reflektion <&> \n 😀 ');await expect(a.locator('#dayGood')).toHaveValue('\n Ny reflektion <&> \n 😀 ');assert.equal(r[d].unknown,7);assert.equal(r[other].extra,'bevara');assert.equal(v['malix-future-test'],fixture['malix-future-test']);
   await a.locator('#myTime #lock').click();await expect(a.locator('#myTime #lock')).toBeDisabled();assert.ok(JSON.parse((await read(a))[LK])[d]);await noLegacy(a);
  })
 },
 async boundary(){
  await withContext(async({a,ps,name})=>{
   const b=ps[1];await fillTime(a,'Utkast vid skrivgränsen');
   // A real transaction owns the write lock before the form enters its
   // commit. It writes the newer revision before the form's queued get.
   const started=await b.evaluate(({name,TIME,d})=>new Promise((resolve,reject)=>{
    const r=indexedDB.open(name,1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('records','readwrite'),st=tx.objectStore('records');window.boundaryRelease=false;window.boundaryDone=new Promise((res,rej)=>{tx.oncomplete=()=>{db.close();res()};tx.onabort=()=>{db.close();rej(tx.error)}});let once=false;function loop(){const q=st.get('active');q.onsuccess=()=>{if(!once){once=true;resolve(true)}if(!window.boundaryRelease){loop();return}const v=q.result,a=JSON.parse(v.raw[TIME]);a.push({id:'boundary-winner',type:'event',title:'Mellanliggande skrivning',date:d,start:'13:00',end:'14:00',color:'blue'});v.raw[TIME]=JSON.stringify(a);v.revision++;st.put(v,'active')}}loop()}}),{name,TIME,d});assert.equal(started,true);
   const queued=await observeQueue(a);const pending=saveTime(a);await waitQueue(a,queued);await a.waitForFunction(()=>document.querySelector('#myTime').inert===true);
   assert.ok(!(await a.locator('#myTime #status').textContent()).includes('Sparat.'));
   await b.evaluate(()=>{window.boundaryRelease=true;return window.boundaryDone});await pending;await a.waitForFunction(()=>document.querySelector('#myTime').inert===false);
   await expect(a.locator('#myTime #title')).toHaveValue('Utkast vid skrivgränsen');await expect(a.locator('#myTime #status')).not.toContainText('Sparat.');
   await refresh(a);const rows=JSON.parse((await read(a))[TIME]);assert.equal(rows.filter(x=>x.id==='boundary-winner').length,1);assert.ok(!rows.some(x=>x.title==='Utkast vid skrivgränsen'));await noLegacy(a);
  },{pages:2})
 },
 async reflectionBoundary(){
  await withContext(async({a,ps,name})=>{
   const b=ps[1];await dayPick(a);await a.locator('#dayGood').fill('Reflektionsutkast');
   await b.evaluate(({name,DAY})=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('records','readwrite'),st=tx.objectStore('records');window.boundaryRelease=false;window.boundaryDone=new Promise((res,rej)=>{tx.oncomplete=()=>{db.close();res()};tx.onabort=()=>{db.close();rej(tx.error)}});let once=false;function loop(){const q=st.get('active');q.onsuccess=()=>{if(!once){once=true;resolve()}if(!window.boundaryRelease){loop();return}const v=q.result,a=JSON.parse(v.raw[DAY]);a['2026-10-02'].extra='Mellanliggande skrivning';v.raw[DAY]=JSON.stringify(a);v.revision++;st.put(v,'active')}}loop()}}),{name,DAY});
   const queued=await observeQueue(a);const pending=saveDay(a);await waitQueue(a,queued);await expect(a.locator('#saveMyDay')).toBeDisabled();await expect(a.locator('#myDayStatus')).not.toContainText('✓');
   await b.evaluate(()=>{window.boundaryRelease=true;return window.boundaryDone});await pending;await expect(a.locator('#saveMyDay')).toBeEnabled();
   await expect(a.locator('#dayGood')).toHaveValue('Reflektionsutkast');await expect(a.locator('#myDayStatus')).not.toContainText('✓');
   await refresh(a);const day=JSON.parse((await read(a))[DAY]);assert.equal(day[other].extra,'Mellanliggande skrivning');assert.equal(day[d].good,'Tidigare');await noLegacy(a);
  },{pages:2})
 },
 async tabs(){
  await withContext(async({a,ps,name})=>{
   const [x,y,z]=ps;
   for(let i=0;i<12;i++){
    const writers=i%2?[x,y,z]:[x,y];for(const p of writers){await refresh(p);await fillTime(p,'round-'+i+'-'+writers.indexOf(p))}
    const q=await Promise.all(writers.map(observeQueue));await hold(z,name);
    const pending=writers.map(saveTime);await Promise.all(writers.map((p,j)=>waitQueue(p,q[j])));await release(z);await Promise.all(pending);await Promise.all(writers.map(p=>p.waitForFunction(()=>document.querySelector('#myTime').inert===false)));
    await refresh(a);const rows=JSON.parse((await read(a))[TIME]).filter(r=>r.title.startsWith('round-'+i+'-'));assert.equal(rows.length,1);
    for(let j=0;j<writers.length;j++){const p=writers[j];if(rows[0].title==='round-'+i+'-'+j)continue;await expect(p.locator('#myTime #title')).toHaveValue('round-'+i+'-'+j);await refresh(p);await p.getByRole('button',{name:'Kontrollera aktuella uppgifter'}).first().click();await saveTime(p);await expect(p.locator('#myTime #status')).toContainText('Sparat')}
    await refresh(a);assert.equal(JSON.parse((await read(a))[TIME]).filter(r=>r.title.startsWith('round-'+i+'-')).length,writers.length);
   }
   await noLegacy(a)
  },{pages:3})
 },
 async lockRace(){
  await withContext(async({a,ps,name})=>{
   const b=ps[1];await fillTime(a,'Lås-race');await timePick(b);
   await hold(b,name);
   const qb=await observeQueue(b),qa=await observeQueue(a);const lock=b.locator('#myTime #lock').click();await waitQueue(b,qb);
   const pending=saveTime(a);await waitQueue(a,qa);
   await release(b);await Promise.all([lock,pending]);await refresh(a);const v=await read(a);assert.ok(JSON.parse(v[LK])[d]);assert.ok(!JSON.parse(v[TIME]).some(x=>x.title==='Lås-race'));await noLegacy(a)
  },{pages:2})
 },
 async sessionRace(){
  await withContext(async({a,ps,name})=>{
   const b=ps[1];await fillTime(a,'A draft');await hold(b,name);const qa=await observeQueue(a);const pending=saveTime(a);await waitQueue(a,qa);
   await a.evaluate(B=>{window.session=B},B);await release(b);await pending;await refresh(b);assert.deepEqual(await read(b),fixture);assert.equal(await a.evaluate(()=>store.ready()),false);
   await a.evaluate(A=>{window.session={...A,session:'new-session-A'}},A);assert.equal(await a.evaluate(()=>store.ready()),false);await noLegacy(a)
  },{pages:2})
 },
 async missedNotification(){
  await withContext(async({a,c,name})=>{
   const b=await page(c,name,{noBC:true});
   await timePick(b);
   await b.evaluate(()=>{window.refreshHits=0;document.addEventListener('malix-transactional-updated',()=>window.refreshHits++)});
   await fillTime(a,'Missed channel update');await saveTime(a);await expect(a.locator('#myTime #status')).toContainText('Sparat');
   // No BroadcastChannel receiver: the projection stays stale until a
   // visibility/focus refresh. Explicitly dispatch the wake-up event.
   const before=await read(b);
   assert.ok(!JSON.parse(before[TIME]).some(x=>x.title==='Missed channel update'));
   await b.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await b.waitForFunction(()=>window.refreshHits>0);
   await expect(b.locator('#myTime #dayList')).toContainText('Missed channel update');
   assert.ok(JSON.parse((await read(b))[TIME]).some(x=>x.title==='Missed channel update'));
   await noLegacy(b)
  })
 },
 async dependencyGuard(){
  await withContext(async({a})=>{
   const codes=await a.evaluate(async({TIME,DAY,LK,d,other})=>{
    const v=store.version(),time=store.capture(TIME),lock=store.capture(LK),day=store.capture(DAY);
    const wrongDay=JSON.parse(day.raw);wrongDay[other].extra='not authorized';
    const raw=store.captureMany([DAY,TIME,LK,'malix-food-day-locks-v1','malix-day-finalized-'+d]);
    const absent=async x=>{try{await store.commit(x);return 'incorrect-success'}catch(e){return e.code}};
    return [
     await absent({version:v,expected:[[TIME,time.raw]],changes:[[TIME,time.raw]],date:d,lockPolicy:'time'}),
     await absent({version:v,expected:raw.raw,changes:[[DAY,JSON.stringify(wrongDay)]],date:d,lockPolicy:'day'}),
     await absent({version:v,expected:[[TIME,time.raw],[LK,lock.raw]],changes:[[TIME,time.raw]],date:'2026-02-31',lockPolicy:'time'})
    ]
   },{TIME,DAY,LK,d,other});
   assert.deepEqual(codes,['missing-dependency','outside-date','invalid-date']);assert.deepEqual(await read(a),fixture);await noLegacy(a)
  })
 },
 async abort(){
  await withContext(async({a,ps,name})=>{
   const b=ps[1];await fillTime(a,'Utkast efter transaktionsfel');
   // Real IDB abort after the request is queued. Intercept put in the
   // current app realm and abort its own transaction before oncomplete.
   await a.evaluate(()=>{const original=IDBObjectStore.prototype.put;window.__abortHits=0;window.restorePut=()=>IDBObjectStore.prototype.put=original;IDBObjectStore.prototype.put=function(...args){const r=original.apply(this,args);if(this.name==='records'&&args[1]==='active'){window.__abortHits++;this.transaction.abort()}return r}});
   await saveTime(a);await a.waitForFunction(()=>window.__abortHits===1&&!document.querySelector('#myTime').inert);await expect(a.locator('#myTime #status')).toContainText('kunde inte sparas');await expect(a.locator('#myTime #title')).toHaveValue('Utkast efter transaktionsfel');await expect(a.locator('#myTime #status')).not.toContainText('Sparat.');
   await a.evaluate(()=>restorePut());await refresh(b);assert.deepEqual(await read(b),fixture);await saveTime(a);await expect(a.locator('#myTime #status')).toContainText('Sparat');await noLegacy(a)
  },{pages:2})
 }
};
async function run(){
 await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));origin='http://127.0.0.1:'+server.address().port;browser=await config[0].launch();
 const passed=[],failed=[];for(const [n,fn] of Object.entries(groups)){try{await fn();passed.push(n);console.log('GROUP PASS '+profile+' '+n)}catch(e){failed.push(n);console.error('GROUP FAIL '+profile+' '+n,e)}}
 console.log('4B7 MODULES '+JSON.stringify({profile,passed,failed,actualModules:['my-time-mobile.js','my-day-summary.js'],fullApp:false,realAuth:false}));assert.equal(failed.length,0);
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
