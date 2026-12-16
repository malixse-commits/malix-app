// 4B.3 architecture probe only. Not loaded by the application.
// Synthetic localStorage on a disposable loopback origin; no Supabase, no user data.
'use strict';
const assert=require('node:assert/strict');
const http=require('node:http');
const {chromium,firefox,webkit,devices}=require(require('node:path').join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const profile=process.env.MALIX_BROWSER||'chromium';
const config={
 chromium:[chromium,{}],firefox:[firefox,{}],webkit:[webkit,{}],
 'android-emulated':[chromium,devices['Pixel 7']],
 'ios-emulated':[webkit,devices['iPhone 13']]
}[profile];assert.ok(config);
const server=http.createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end('<!doctype html><meta charset="utf-8"><title>Synthetic lock probe</title>')});
const key='probe-global-store', name='malix-architecture-probe-v1';
function install({key,name}){
 // Model only: one combined synthetic record. The real app retains separate
 // storage keys + journal. This probe does NOT propose changing that schema.
 const read=()=>JSON.parse(localStorage.getItem(key));
 window.probeRead=read;
 window.probeCapture=()=>{const s=read();return {owner:s.owner,epoch:s.epoch,raw:localStorage.getItem(key)}};
 window.probeWrite=async ({token,kind,value,timeout=4000,noSupport=false,fail=false})=>{
  const manager=noSupport?null:navigator.locks;
  if(!isSecureContext||!manager||typeof manager.request!=='function')return {ok:false,reason:'unsupported'};
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeout);
  try{
   return await manager.request(name,{mode:'exclusive',signal:ac.signal},()=>{
    clearTimeout(timer);
    const raw=localStorage.getItem(key),s=JSON.parse(raw);
    if(token.owner!==s.owner||token.epoch!==s.epoch)return {ok:false,reason:'account'};
    if(token.raw!==raw)return {ok:false,reason:'stale'};
    if(s.locked&&['time','day','food'].includes(kind))return {ok:false,reason:'day-locked'};
    if(kind==='time')s.time.push(value);
    else if(kind==='day')s.day={...s.day,good:value};
    else if(kind==='food')s.day={...s.day,foodReflection:{note:value}};
    else if(kind==='lock')s.locked=true;
    else if(kind==='switch'){s.owner=value;s.epoch++;s.time=[];s.day={};s.locked=false}
    else if(kind==='cloud')s.time=[...s.time,value];
    else throw Error('unknown kind');
    if(fail)return {ok:false,reason:'injected-error'};
    const encoded=JSON.stringify(s);
    localStorage.setItem(key,encoded);
    if(localStorage.getItem(key)!==encoded)throw Error('readback mismatch');
    return {ok:true};
   });
  }catch(e){return {ok:false,reason:e.name==='AbortError'?'timeout':'write-error'}}finally{clearTimeout(timer)}
 };
 window.probeHold=()=>{window.held=false;window.releaseHold=null;window.holdPromise=navigator.locks.request(name,()=>new Promise(resolve=>{window.held=true;window.releaseHold=resolve}));};
}
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
 const origin='http://127.0.0.1:'+server.address().port;
 const [engine,options]=config, browser=await engine.launch();let count=0;
 const pass=s=>{count++;console.log('PASS PROBE '+profile+' '+s)};
 try{
  const c=await browser.newContext({...options,serviceWorkers:'block'});await c.addInitScript(install,{key,name});
  const pages=await Promise.all([c.newPage(),c.newPage(),c.newPage()]);const [a,b,d]=pages;
  await Promise.all(pages.map(p=>p.goto(origin)));
  const capability=await a.evaluate(()=>({secure:isSecureContext,locks:typeof navigator.locks?.request==='function',ua:navigator.userAgent}));
  console.log('CAPABILITY '+JSON.stringify({profile,...capability}));
  assert.ok(capability.secure&&capability.locks,'Web Locks missing in this tested engine');
  const seed={owner:'A',epoch:1,time:[{id:'legacy',extra:7}],day:{good:'old',foodReflection:{note:'old food'},extra:9},locked:false};
  const reset=()=>a.evaluate(({key,seed})=>localStorage.setItem(key,JSON.stringify(seed)),{key,seed});
  const capture=p=>p.evaluate(()=>window.probeCapture());
  const read=p=>p.evaluate(()=>window.probeRead());
  const write=(p,token,kind,value,extras={})=>p.evaluate(x=>window.probeWrite(x),{token,kind,value,...extras});
  const hold=async p=>{await p.evaluate(()=>window.probeHold());await p.waitForFunction(()=>window.held===true)};
  const release=p=>p.evaluate(()=>window.releaseHold());
  await reset();
  for(let i=0;i<30;i++){
   await reset();const token=await capture(a),n=i%2?3:2;
   await hold(d); // queued real lock requests, not timing luck
   const work=pages.slice(0,n).map((p,j)=>write(p,token,'time',{id:'round-'+i+'-'+j}));
   await release(d);
   const results=await Promise.all(work);assert.equal(results.filter(x=>x.ok).length,1);assert.equal(results.filter(x=>x.reason==='stale').length,n-1);
   const state=await read(a);assert.deepEqual(state.time[0],seed.time[0]);assert.equal(state.time.length,2);
   for(let j=0;j<n;j++)if(!results[j].ok)assert.ok((await write(pages[j],await capture(pages[j]),'time',{id:'round-'+i+'-'+j})).ok);
   assert.equal((await read(a)).time.length,n+1);
  }
  pass('30 deterministic contention rounds, alternating 2/3 tabs; exact preservation and explicit retry');
  for(const [k1,k2,v1,v2] of [['time','day',{id:'T'},'D'],['food','day','F','D'],['cloud','time',{id:'C'},{id:'T'}]]){
   await reset();const token=await capture(a);const r=await Promise.all([write(a,token,k1,v1),write(b,token,k2,v2)]);
   assert.equal(r.filter(x=>x.ok).length,1);
   if(!r[0].ok)assert.ok((await write(a,await capture(a),k1,v1)).ok);
   if(!r[1].ok)assert.ok((await write(b,await capture(b),k2,v2)).ok);
   const s=await read(a);assert.equal(s.day.extra,9);assert.deepEqual(s.time[0],seed.time[0]);
   if(k1==='food'){assert.equal(s.day.foodReflection.note,'F');assert.equal(s.day.good,'D')}
   if(k1==='time'){assert.ok(s.time.some(x=>x.id==='T'));assert.equal(s.day.good,'D')}
   if(k1==='cloud'){assert.ok(s.time.some(x=>x.id==='C'));assert.ok(s.time.some(x=>x.id==='T'))}
  }
  pass('cooperating time/day, food/day and cloud/time simulated mutations preserve both after explicit retry');
  await reset();let token=await capture(a);assert.ok((await write(b,token,'lock',null)).ok);
  assert.equal((await write(a,token,'time',{id:'locked'})).reason,'stale');
  assert.equal((await write(a,await capture(a),'day','locked')).reason,'day-locked');assert.equal((await read(a)).day.good,'old');
  pass('day lock rechecked at grant, stale mutation rejected');
  await reset();token=await capture(a);await hold(d);
  const switching=write(b,token,'switch','B');
  await d.waitForFunction(async name=>(await navigator.locks.query()).pending.some(x=>x.name===name),name);
  const pending=write(a,token,'day','A only');await release(d);
  assert.ok((await switching).ok);assert.equal((await pending).reason,'account');assert.deepEqual((await read(b)).day,{});
  pass('account switch ahead of queued mutation; prior owner data rejected');
  await reset();token=await capture(a);await hold(d);
  const pendingTimeout=await write(b,token,'day','not saved',{timeout:100});
  assert.equal(pendingTimeout.reason,'timeout');await release(d);assert.equal((await read(a)).day.good,'old');
  assert.ok((await write(b,await capture(b),'day','after timeout')).ok);
  pass('bounded waiting aborts queue request, later mutation succeeds');
  await reset();token=await capture(a);
  const fail=await write(a,token,'day','not saved',{fail:true});assert.equal(fail.reason,'injected-error');assert.deepEqual(await read(a),seed);
  assert.ok((await write(a,token,'day','retry')).ok);
  pass('simulated failure before write retains original data and releases lock');
  await reset();token=await capture(a);
  assert.equal((await write(a,token,'day','not saved',{noSupport:true})).reason,'unsupported');assert.deepEqual(await read(a),seed);
  pass('forced unsupported capability fails closed without write');
  await reset();const holder=await c.newPage();await holder.goto(origin);await hold(holder);
  const waiter=write(b,await capture(b),'day','after close');
  await a.waitForFunction(async name=>(await navigator.locks.query()).pending.some(x=>x.name===name),name);
  await holder.close();assert.ok((await waiter).ok);assert.equal((await read(a)).day.good,'after close');
  pass('closing lock holder releases queued operation');
  await reset();await hold(d);const waiting=write(b,await capture(b),'day','after reload');
  await a.waitForFunction(async name=>(await navigator.locks.query()).pending.some(x=>x.name===name),name);
  await d.reload();assert.ok((await waiting).ok);assert.equal((await read(a)).day.good,'after reload');
  pass('reloading lock holder releases queued operation');
  // Deliberate non-cooperating writer: Web Locks is advisory; demonstrate limitation.
  await reset();await hold(a);await b.evaluate(({key,seed})=>localStorage.setItem(key,JSON.stringify({...seed,day:{good:'uncoordinated'}})),{key,seed});
  assert.equal((await read(a)).day.good,'uncoordinated');await release(a);
  console.log('LIMITATION '+profile+' uncoordinated direct setItem bypasses Web Locks; all writers must participate');
  console.log('PROBE COMPLETE '+JSON.stringify({profile,passed:count,applicationTests:false,physicalMobile:false}));
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
