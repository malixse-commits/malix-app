/* 4B.4 isolated research prototype. Never loaded by Malix.
 * Only disposable loopback origins and explicitly named synthetic databases.
 * Auth proofs and cloud receipts below are models, not production authentication.
 */
(()=>{
'use strict';
const TIME='malix-my-time-v1',DAY='malix-my-day-v1',TL='malix-time-day-locks-v1',FL='malix-food-day-locks-v1',
 OWNER='malixLocalOwnerV1',META='malix-cloud-meta-v2',JOURNAL='malixSnapshotJournalV1',OLD='en-sak-i-taget-mat-reflections',LOGOUT='malix-explicit-logout-v1';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),
 copy=x=>structuredClone(x),dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d),
 appKey=k=>typeof k==='string'&&k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!==LOGOUT,
 rawMap=x=>obj(x)&&Object.entries(x).every(([k,v])=>appKey(k)&&typeof v==='string'),
 same=(a,b)=>{if(!obj(a)||!obj(b))return false;const ks=Object.keys(a).sort(),ls=Object.keys(b).sort();return ks.length===ls.length&&ks.every((k,i)=>k===ls[i]&&a[k]===b[k])},
 err=(code,msg=code)=>Object.assign(new Error(msg),{code}),
 check=(ok,code)=>{if(!ok)throw err(code)},
 sessionOK=s=>obj(s)&&typeof s.owner==='string'&&s.owner.startsWith('synthetic-')&&typeof s.session==='string'&&s.session.length>0&&s.verified===true,
 sameSession=(s,r)=>sessionOK(s)&&s.owner===r.owner&&s.session===r.session,
 tokenOf=r=>({owner:r.owner,session:r.session,epoch:r.epoch,revision:r.revision}),
 tokenEqual=(a,b)=>!!a&&a.owner===b.owner&&a.session===b.session&&a.epoch===b.epoch&&a.revision===b.revision,
 epoch=()=>crypto.randomUUID();
function parse(raw,k,def,shape){let v;try{v=own(raw,k)?JSON.parse(raw[k]):copy(def)}catch{throw err('invalid-raw')}check(shape(v),'invalid-shape');return v}
const rows=x=>Array.isArray(x)&&x.every(obj),dayMap=x=>obj(x)&&Object.values(x).every(obj);
function set(raw,k,v){raw[k]=JSON.stringify(v)}
function locks(raw,d,kind){
 const tl=parse(raw,TL,{},obj);if(kind==='time')return !!tl[d];const fl=parse(raw,FL,{},obj);
 const food=fl[d]?.locked===false?false:raw['malix-day-finalized-'+d]==='true'||!!fl[d];
 return !!tl[d]||food;
}
function legacySnapshot(storage=localStorage){
 const raw={};for(let i=0;i<storage.length;i++){const k=storage.key(i);if(appKey(k))raw[k]=storage.getItem(k)}
 return {raw,owner:storage.getItem(OWNER),meta:storage.getItem(META),journal:storage.getItem(JOURNAL),ownerless:storage.getItem(OLD),logout:storage.getItem(LOGOUT)};
}
const sameLegacy=(a,b)=>same(a.raw,b.raw)&&['owner','meta','journal','ownerless','logout'].every(k=>a[k]===b[k]);
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':obj(v)?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
async function checksum(v){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(v)))),b=>b.toString(16).padStart(2,'0')).join('')}
const sourceCopy=src=>{const {ownerless,...rest}=src;return copy(rest)};
const sameSource=(a,b)=>same(a.raw,b.raw)&&['owner','meta','journal','logout'].every(k=>a[k]===b[k]);
function sourceOwned(source,s){try{if(!source)return false;verifiedLegacy(s,source);return true}catch{return false}}
function verifiedLegacy(s,src){
 check(sessionOK(s),'unverified-session');check(rawMap(src.raw),'invalid-source');
 check(src.journal===null,'legacy-journal-pending');
 let meta=null;if(src.meta!==null){try{meta=JSON.parse(src.meta)}catch{throw err('legacy-meta-invalid')}check(obj(meta),'legacy-meta-invalid');if(own(meta,'userId'))check(typeof meta.userId==='string'&&!!meta.userId,'legacy-meta-invalid')}
 const owners=[src.owner,meta?.userId].filter(x=>x!=null);
 check(owners.length>0&&owners.every(o=>o===s.owner),'legacy-owner-unverified');
 // Ownerless historical reflection is not imported. A matching verified account
 // marker is NOT proof that that separately stored historical reflection belongs to it.
 return meta;
}
function factory({name,idb=globalThis.indexedDB,timeout=3000,version=1,onBegin=null,mergePolicy=null}={}){
 check(['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&name?.startsWith('malix-4b4-synthetic-'),'prototype-only');
 let db=null,opening=null;
 const open=()=>{if(db)return Promise.resolve(db);if(opening)return opening;
  if(!idb||typeof idb.open!=='function')return Promise.reject(err('idb-unavailable'));
  opening=new Promise((resolve,reject)=>{
   let req,settled=false;
   const fail=e=>{if(settled)return;settled=true;clearTimeout(timer);reject(e)};
   const timer=setTimeout(()=>fail(err('open-timeout')),timeout);
   try{req=idb.open(name,version)}catch(e){fail(err('open-error',e.message));return}
   req.onupgradeneeded=()=>{if(settled){req.transaction.abort();return}if(!req.result.objectStoreNames.contains('records'))req.result.createObjectStore('records')};
   req.onblocked=()=>fail(err('open-blocked'));
   req.onerror=()=>fail(err('open-error',req.error?.message));
   req.onsuccess=()=>{const result=req.result;if(settled){result.close();return}settled=true;clearTimeout(timer);db=result;
    result.onversionchange=()=>{result.close();if(db===result)db=null};result.onclose=()=>{if(db===result)db=null};resolve(result)};
  }).finally(()=>{opening=null});return opening;
 };
 function close(){db?.close();db=null}
 // Read and mutation happen in the same real IDB transaction. All callbacks
 // must be synchronous; no await/network/cryptographic promises inside.
 async function run(mode,fn,{fault=null}={}){
  const conn=await open();
  return new Promise((resolve,reject)=>{
   let tx,store,failure=null,result,completed=false;
   try{tx=conn.transaction('records',mode);store=tx.objectStore('records');onBegin?.(mode)}catch(e){reject(err('transaction-open',e.message));return}
   const stop=e=>{failure=e;try{tx.abort()}catch{}};
   tx.oncomplete=()=>{completed=true;resolve(result)};
   tx.onabort=()=>reject(failure||err(tx.error?.name==='QuotaExceededError'?'quota':'transaction-abort',tx.error?.message));
   tx.onerror=e=>{const cause=e.target?.error||tx.error;if(!failure)failure=err(cause?.name==='QuotaExceededError'?'quota':'transaction-error',cause?.message)};
   const a=store.get('active'),b=store.get('source');
   b.onsuccess=()=>{try{
    const out=fn(a.result,b.result);check(!out?.then,'async-transaction-callback');
    result=out.result;
    let last=null;
    if(out.active!==undefined)last=store.put(out.active,'active');
    if(out.source!==undefined)last=store.put(out.source,'source');
    if(out.removeSource)last=store.delete('source');
    if(fault){
     check(mode==='readwrite'&&last,'fault-not-reached');
     last.onsuccess=()=>{if(fault==='quota')stop(err('quota','Injected quota failure after request success, before commit'));
      else if(fault==='abort')stop(err('injected-abort'));
      else if(fault==='request-error'){try{store.add({invalid:true},'active')}catch(e){stop(e)}}
      else stop(err('unknown-fault'))};
    }
   }catch(e){stop(e)}};
  });
 }
 function auth(r,s,t=null){check(r?.mode==='active','no-active-state');check(sameSession(s,r),'account-or-session');if(t)check(tokenEqual(t,tokenOf(r)),'stale');check(rawMap(r.raw),'invalid-active');return r}
 function requireToken(r,s,t){auth(r,s);check(tokenEqual(t,tokenOf(r)),'stale');return r}
 function view(r){return {token:tokenOf(r),raw:copy(r.raw),base:copy(r.base),dirty:r.dirty}}
 function next(r){return {...r,revision:r.revision+1}}
 async function migrate(s,{quiescent=false,fault=null}={}){
  check(quiescent===true,'legacy-writers-not-fenced');
  const src=legacySnapshot(),meta=verifiedLegacy(s,src);
  return run('readwrite',(r,source)=>{
   // This is a conservative check, NOT a proof of fencing an old app process.
   check(sameLegacy(src,legacySnapshot()),'legacy-changed');
   if(r){auth(r,s);check(sourceOwned(source,s)&&sameSource(source,src),'legacy-diverged');return {result:{...view(r),already:true}}}
   check(!source,'unexpected-source');
   const active={mode:'active',owner:s.owner,session:s.session,epoch:epoch(),revision:1,raw:copy(src.raw),base:meta?{legacyMeta:src.meta}:null,dirty:true};
   return {active,source:sourceCopy(src),result:{...view(active),already:false}};
  },{fault});
 }
 function read(s){return run('readonly',r=>({result:view(auth(r,s))}))}
 function apply(raw,op){
  check(obj(op)&&dateOK(op.date),'bad-operation');const d=op.date;
  if(op.kind==='time-add'||op.kind==='time-edit'||op.kind==='time-delete'){
   check(!locks(raw,d,'time'),'day-locked');const a=parse(raw,TIME,[],rows);
   check(typeof op.id==='string'&&!!op.id,'bad-id');const matches=a.filter(x=>String(x.id)===op.id);
   if(op.kind==='time-add'){check(matches.length===0,'duplicate');check(typeof op.title==='string','bad-text');check(/^\d\d:\d\d$/.test(op.start)&&/^\d\d:\d\d$/.test(op.end)&&op.start<op.end,'bad-time');check(['red','yellow','green','blue'].includes(op.color),'bad-color');a.push({id:op.id,type:'event',date:d,title:op.title,start:op.start,end:op.end,color:op.color})}
   else{check(matches.length===1&&matches[0].type==='event'&&matches[0].date===d,'unknown-event');const i=a.indexOf(matches[0]);if(op.kind==='time-delete')a.splice(i,1);else{check(typeof op.title==='string','bad-text');a[i]={...a[i],title:op.title}}}
   set(raw,TIME,a);return;
  }
  if(op.kind==='day-patch'||op.kind==='food-patch'){
   check(!locks(raw,d,'day'),'day-locked');const all=parse(raw,DAY,{},dayMap),old=all[d]||{};
   check(obj(op.fields)&&Object.values(op.fields).every(v=>typeof v==='string'),'bad-fields');
   const allowed=op.kind==='day-patch'?['good','different','need','keep','diary']:['note','good','different','keep'];
   check(Object.keys(op.fields).every(k=>allowed.includes(k)),'bad-fields');
   if(op.kind==='food-patch'){check(!own(old,'foodReflection')||obj(old.foodReflection),'invalid-shape');all[d]={...old,foodReflection:{...old.foodReflection,...op.fields}}}
   else all[d]={...old,...op.fields};
   set(raw,DAY,all);return;
  }
  if(op.kind==='time-lock'){
   const all=parse(raw,TL,{},obj);check(!all[d],'day-locked');all[d]={lockedAt:'synthetic'};set(raw,TL,all);return;
  }
  if(op.kind==='food-lock'){
   const all=parse(raw,FL,{},obj),old=all[d];check(old==null||obj(old),'invalid-shape');check(typeof op.locked==='boolean','bad-lock');
   if(op.locked)all[d]={...old,locked:true,lockedAt:'synthetic'};
   else if(raw['malix-day-finalized-'+d]==='true'||Object.keys(old||{}).some(k=>!['locked','lockedAt'].includes(k)))all[d]={...old,locked:false};
   else delete all[d];set(raw,FL,all);return;
  }
  throw err('unsupported-operation');
 }
 function mutate(s,t,ops,options={}){
  check(Array.isArray(ops)&&ops.length>0,'bad-operation');
  return run('readwrite',r=>{requireToken(r,s,t);const a=next(r);a.raw=copy(r.raw);for(const op of ops)apply(a.raw,op);a.dirty=true;return {active:a,result:view(a)}},options)
 }
 // Receipts are test-model inputs. The real adapter must independently verify
 // server owner/version and merge decisions before this local transaction.
 function reconcile(s,t,receipt){
  return run('readwrite',r=>{
   requireToken(r,s,t);check(typeof mergePolicy==='function','merge-unavailable');
   check(receipt?.owner===r.owner&&typeof receipt.version==='string'&&typeof receipt.remoteBeforeVersion==='string'&&receipt.expectedBase===r.base?.version&&rawMap(r.base?.raw)&&rawMap(receipt.remoteBefore)&&rawMap(receipt.raw),'bad-remote-receipt');
   const merged=mergePolicy(r.base.raw,r.raw,receipt.remoteBefore);
   check(merged?.status==='merged','local-conflict');check(same(merged.state,receipt.raw),'bad-merge-receipt');
   const a={...next(r),raw:copy(receipt.raw),base:{version:receipt.version,raw:copy(receipt.raw)},dirty:false};return {active:a,result:view(a)};
  })
 }
 function acknowledge(s,t,receipt){
  return run('readwrite',r=>{requireToken(r,s,t);check(receipt?.owner===r.owner&&typeof receipt.version==='string'&&same(receipt.raw,r.raw),'bad-remote-receipt');const a={...next(r),base:{version:receipt.version,raw:copy(receipt.raw)},dirty:false};return {active:a,result:view(a)}})
 }
 function applyRemote(s,t,receipt){
  return run('readwrite',r=>{requireToken(r,s,t);check(receipt?.owner===r.owner&&typeof receipt.version==='string'&&rawMap(receipt.raw),'bad-remote-receipt');check(!r.dirty,'local-conflict');check(receipt.expectedBase===r.base?.version,'stale-remote-base');const a={...next(r),raw:copy(receipt.raw),base:{version:receipt.version,raw:copy(receipt.raw)},dirty:false};return {active:a,result:view(a)}})
 }
 async function exportBackup(s,t){
  const bundle=await run('readonly',(r,source)=>{requireToken(r,s,t);return {result:{format:'malix-4b4-synthetic-v1',state:copy(r),source:sourceOwned(source,s)?copy(source):null}}});
  return {...bundle,digest:await checksum(bundle)};
 }
 function rollbackPlan(s,t,{quiescent=false}={}){
  check(quiescent,'legacy-writers-not-fenced');
  return run('readonly',(r,source)=>{requireToken(r,s,t);check(sourceOwned(source,s)&&sameSource(source,legacySnapshot()),'legacy-diverged');return {result:{requiresExternalFence:true,activatesLegacy:false,latest:copy(r.raw),owner:r.owner,token:tokenOf(r),base:copy(r.base),original:copy(source.raw)}}})
 }
 async function restore(s,bundle,expected){
  check(sessionOK(s)&&bundle?.format==='malix-4b4-synthetic-v1','bad-backup');
  const saved=bundle.state;check(saved?.mode==='active'&&saved.owner===s.owner&&rawMap(saved.raw)&&tokenEqual(expected?.token,tokenOf(saved)),'bad-backup');
  const {digest,...payload}=bundle;check(typeof digest==='string'&&expected.digest===digest&&await checksum(payload)===digest,'bad-backup');
  check(bundle.source===null||sourceOwned(bundle.source,s)&&rawMap(bundle.source.raw)&&!own(bundle.source,'ownerless'),'bad-backup');
  return run('readwrite',(r,source)=>{check(!r&&!source,'restore-target-not-empty');
   const a={...copy(saved),session:s.session,epoch:epoch(),revision:1};return {active:a,...(bundle.source?{source:copy(bundle.source)}:{}),result:view(a)}});
 }
 function logout(s,t,receipt){
  return run('readwrite',r=>{requireToken(r,s,t);check(!r.dirty&&receipt?.owner===r.owner&&receipt.version===r.base?.version&&same(receipt.raw,r.raw),'unsynced');return {active:{mode:'logged-out',epoch:epoch(),revision:r.revision+1},result:{ok:true}}})
 }
 function startEmpty(s){
  check(sessionOK(s),'unverified-session');return run('readwrite',r=>{check(r?.mode==='logged-out','not-logged-out');const a={mode:'active',owner:s.owner,session:s.session,epoch:epoch(),revision:1,raw:{},base:null,dirty:false};return {active:a,result:view(a)}})
 }
 // Only model the new active DB deletion after an independently verified
 // remote-delete receipt. Never erase original localStorage in this prototype.
 function erase(s,t,receipt){
  return run('readwrite',(r,source)=>{requireToken(r,s,t);check(receipt?.owner===r.owner&&receipt.deleted===true,'bad-delete-receipt');return {active:{mode:'logged-out',epoch:epoch(),revision:r.revision+1},removeSource:sourceOwned(source,s),result:{ok:true,legacyRetained:true}}})
 }
 return Object.freeze({migrate,read,mutate,acknowledge,applyRemote,reconcile,exportBackup,rollbackPlan,restore,logout,startEmpty,erase,close});
}
window.Malix4B4Synthetic=Object.freeze({factory,legacySnapshot,keys:{TIME,DAY,TL,FL,OWNER,META,JOURNAL,OLD,LOGOUT}});
})();