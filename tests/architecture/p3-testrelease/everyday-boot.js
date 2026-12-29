/* Private P3 test startup. No migration, deletion, legacy storage or production connection. */
(async()=>{
 'use strict';
 const generation='p3-everyday-runtime-v3',main=document.querySelector('main');
 const status=document.getElementById('p3EverydayStatus'),retry=document.getElementById('p3EverydayRetry'),logout=document.getElementById('p3EverydayLogout');
 const expect=(v)=>{if(!v)throw Error('test pause')};
 const same=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k]);
 const rawOK=a=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.entries(a).every(([k,v])=>k.startsWith('malix-')&&typeof v==='string');
 let proof=null,initial=null,store=null,manifest=null,loaded=false,busy=false,stopped=false,conflict=false,timer=null;
 const urls=new Map();
 function hide(message){main.hidden=true;main.inert=true;main.setAttribute('aria-hidden','true');status.textContent=message}
 function show(){if(!loaded||!proof||conflict||stopped)return;main.hidden=false;main.inert=false;main.removeAttribute('aria-hidden')}
 function pause(message){proof=null;hide(message);store?.invalidate()}
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('malix-p3-everyday-session'):null;
 if(channel)channel.onmessage=()=>{pause('Kontot kan ha ändrats. Kontrollerar igen …');void tick()};
 const endpoint=async(route,body,headers={})=>{
  const r=await fetch(route,{cache:'no-store',credentials:'same-origin',redirect:'error',headers,method:body===undefined?'GET':'POST',body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  expect(r.ok);return r.json();
 };
 async function checkSession(){
  expect(!stopped&&!conflict&&navigator.onLine&&!navigator.serviceWorker?.controller&&location.origin==='https://malix-test-p3.onrender.com');
  const s=await endpoint('/vardag/session');
  expect(s.generation===generation&&typeof s.view==='string'&&typeof s.owner==='string'&&typeof s.session==='string'&&s.foodPlan==='plus'&&!stopped&&!conflict&&navigator.onLine);
  if(initial&&(initial.owner!==s.owner||initial.session!==s.session||initial.view!==s.view)){stopped=true;throw Error('account changed')}
  initial??=s;
  proof={owner:s.owner,session:s.session,verified:true,foodPlan:s.foodPlan,expires:Math.min(s.expires,Date.now()+15000)};
  expect(proof.expires>Date.now());return s;
 }
 const current=()=>!stopped&&!conflict&&navigator.onLine&&proof&&proof.expires>Date.now()?proof:null;
 async function data(action,extra={}){
  expect(current());
  const r=await endpoint('/vardag/data',{action,...extra},{'Content-Type':'application/json','x-p3-view':initial.view,'x-p3-generation':generation});
  if(r.conflict===true)return r;
  expect(r.owner===initial.owner&&typeof r.version==='string'&&rawOK(r.raw));
  return {version:r.version,raw:r.raw};
 }
 // Deliberately conservative: accept only an unchanged side or identical
 // values. Concurrent divergent edits go to the existing conflict archive.
 const merge=(base,local,remote)=>same(local,remote)?{status:'merged',state:local}:same(base,local)?{status:'merged',state:remote}:same(base,remote)?{status:'merged',state:local}:{status:'conflict'};
 function schedule(){if(timer!==null||busy||stopped||conflict)return;timer=setTimeout(()=>{timer=null;void tick()},600)}
 async function sync(){
  const local=await store.syncView(),remote=await data('read');
  expect(local.base&&rawOK(local.base.raw));
  if(same(local.raw,remote.raw)){
   if(local.dirty||local.base.version!==remote.version)await store.settleSync(local,remote);
  }else if(local.base.version===remote.version&&same(local.base.raw,remote.raw)){
   if(local.dirty){
    const saved=await data('save',{expectedVersion:remote.version,raw:local.raw});
    if(saved.conflict){schedule();return}
    const result=await store.settleSync(local,saved);
    if(result.status==='conflict')conflict=true;
   }
  }else if(!local.dirty&&same(local.raw,local.base.raw)){
   const result=await store.settleSync(local,remote);if(result.status==='conflict')conflict=true;
  }else{
   await store.recordConflict(local,remote);conflict=true;
  }
  if(conflict){hide('Två versioner skiljer sig. Båda finns kvar. Testet är pausat.');return}
  const final=await store.syncView();
  status.textContent=final.dirty?'Lokalt sparat – väntar på synkning.':'Testuppgifter sparade och synkade.';
 }
 async function loadScript(name){
  const u=urls.get(name);expect(u);
  await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=u;s.dataset.releaseFile=name;s.onload=resolve;s.onerror=reject;document.body.appendChild(s)});
 }
 async function start(){
  manifest=await endpoint('/vardag/manifest');expect(manifest.generation===generation);
  const names=['storage-transaction.js',...manifest.modules,...manifest.imports];
  expect(names.length===new Set(names).size&&names.every(n=>/^[a-z0-9-]+\.js$/.test(n)));
  // Verify every executable file before any of the approved app modules runs.
  for(let offset=0;offset<names.length;offset+=6)await Promise.all(names.slice(offset,offset+6).map(async name=>{
   const hash=manifest.files[name];expect(/^[a-f0-9]{64}$/.test(hash));
   const url='/vardag/assets/'+generation+'/'+hash+'/'+name;
   const r=await fetch(url,{cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(10000)});expect(r.ok);
   const bytes=await r.arrayBuffer();
   const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');expect(actual===hash);
   urls.set(name,URL.createObjectURL(new Blob([bytes],{type:'text/javascript'})));
  }));
  await checkSession();
  window.MalixP3Everyday=Object.freeze({generation});
  window.MalixProfileRelease=Object.freeze({generation,ready:()=>true,url:src=>{const u=urls.get(String(src).split('?')[0]);expect(u);return u}});
  await loadScript('storage-transaction.js');
  const remote=await data('read');
  store=window.MalixTransactionalStorage.mountForP3Everyday({name:'malix-4b7-integration-p3-everyday-'+initial.owner,session:current,cloudMerge:merge,refreshFoodPlan:async()=>{
   const before=current();expect(before);
   try{await checkSession();const after=current();expect(after&&before.owner===after.owner&&before.session===after.session);return {...after}}catch(e){pause('Säker paus – testkontot kunde inte verifieras.');throw e}
  }});
  await store.resumeVerified(remote);
  window.malixAccountDataReady=()=>!!current()&&store.ready()&&!conflict&&!stopped;
  window.malixCommitFoodChanges=()=>{throw Error('unsupported-writer')};
  // This account panel has no legacy migration or destructive operations.
  for(const name of manifest.modules){expect(current());await loadScript(name)}
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('recipe barrier')),20000);document.addEventListener('malix-profile-recipe-ready',()=>{clearTimeout(timeout);resolve()},{once:true});document.dispatchEvent(new Event('malix-profile-static-ready'))});
  loaded=true;
 }
 async function tick(){
  if(busy||stopped||conflict)return;busy=true;
  try{
   await checkSession();
   if(!loaded){
    await start();
   }else if(!store.ready()){
    await store.resumeVerified(await data('read'));
   }
   await sync();
   show();
  }catch{
   if(!loaded&&store)stopped=true; // never start a second copy of app modules
   pause(stopped?'Testet stoppades. Ladda om sidan för ett nytt verifierat försök.':'Säker paus – uppgifterna finns kvar. Kontrollera anslutningen och försök igen.');
  }finally{busy=false}
 }
 document.addEventListener('malix-transactional-updated',schedule);
 window.addEventListener('offline',()=>pause('Offline – lokalt sparade testuppgifter finns kvar. Väntar på anslutning.'));
 window.addEventListener('online',()=>void tick());
 window.addEventListener('focus',()=>{hide('Kontrollerar testkontot …');void tick()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){hide('Kontrollerar testkontot …');void tick()}});
 retry.addEventListener('click',()=>{if(stopped||conflict)location.reload();else void tick()});
 logout.addEventListener('click',async()=>{pause('Loggar ut …');stopped=true;try{const r=await fetch('/logout',{method:'POST',credentials:'same-origin',redirect:'manual'});if(r.type==='opaqueredirect'||r.status===303){channel?.postMessage('logout');location.replace('/')}else throw Error('logout')}catch{hide('Utloggningen kunde inte bekräftas. Ladda om när anslutningen fungerar.')}});
 setInterval(()=>{if(!current())hide('Kontrollerar testkontot …');void tick()},5000);
 await tick();
})();
