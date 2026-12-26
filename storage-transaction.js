/* Malix shared transactional local storage, 4B.7.
 * First integration slice. The ordinary app must NOT activate this until
 * every writer and auth/cloud lifecycle are integrated and reviewed.
 * No localStorage fallback or shadow copy. A memory projection is read-only,
 * refreshed from the authoritative IndexedDB record; all writes validate there.
 */
(()=>{
'use strict';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),copy=x=>structuredClone(x);
const keyOK=k=>typeof k==='string'&&k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1';
const rawOK=x=>obj(x)&&Object.entries(x).every(([k,v])=>keyOK(k)&&typeof v==='string');
const message='Uppgifterna har ändrats eller kontot är inte redo. Din text finns kvar.';
const error=(code,msg=message)=>Object.assign(new Error(msg),{code});
const check=(x,c,m)=>{if(!x)throw error(c,m)};
const ownerOK=s=>obj(s)&&typeof s.owner==='string'&&s.owner.length>0&&typeof s.session==='string'&&s.session.length>0&&s.verified===true&&(s.expires===undefined||Number.isFinite(s.expires)&&Date.now()<s.expires);
const token=r=>({owner:r.owner,session:r.session,epoch:r.epoch,revision:r.revision});
const sameToken=(a,b)=>a&&b&&a.owner===b.owner&&a.session===b.session&&a.epoch===b.epoch&&a.revision===b.revision;
const sameAccount=(s,r)=>ownerOK(s)&&s.owner===r?.owner&&s.session===r?.session;
const value=(raw,k)=>own(raw,k)?raw[k]:null;
const exact=(a,b)=>rawOK(a)&&rawOK(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k]);
const KITCHEN='malix-smart-kitchen-v1';
const LK='malix-time-day-locks-v1',FL='malix-food-day-locks-v1',DAY='malix-my-day-v1',TIME='malix-my-time-v1';
const SNAPSHOTS='malix-reflection-snapshots-v1';
const WATER='malix-water-v1',DIRECTION='malix-month-direction-v1';
const shapes={
 [SNAPSHOTS]:obj,[WATER]:obj,[DIRECTION]:obj,
 [TIME]:x=>Array.isArray(x)&&x.every(obj),
 [DAY]:x=>obj(x)&&Object.values(x).every(obj),
 [LK]:obj,[FL]:obj,
 [KITCHEN]:x=>obj(x)&&(!own(x,'stock')||Array.isArray(x.stock)&&x.stock.every(obj))&&(!own(x,'shopping')||Array.isArray(x.shopping)&&x.shopping.every(obj)),
 'malix-meals':x=>Array.isArray(x)&&x.every(obj),
 'malix-cooked-recipes':x=>Array.isArray(x)&&x.every(obj),
 'malix-user-recipes-v1':x=>Array.isArray(x)&&x.every(obj),
 'malix-recipe-favorites-v1':x=>Array.isArray(x)&&x.every(obj),
 'malix-week-plan-v1':x=>Array.isArray(x)&&x.every(obj),
 'malix-shopping-list-v1':x=>Array.isArray(x)&&x.every(obj),
 'malix-food-preferences-v1':obj,
 'malix-inventory-v1':x=>Array.isArray(x)&&x.every(obj)
};
const dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
function parse(raw,k,def){let v;try{v=value(raw,k)===null?copy(def):JSON.parse(raw[k])}catch{throw error('invalid-raw','Sparade uppgifter kunde inte läsas säkert. Inga uppgifter ändrades.')}check(shapes[k]?.(v),'invalid-shape','Sparade uppgifter kunde inte läsas säkert. Inga uppgifter ändrades.');return v}
function locked(raw,d,kind){
 check(dateOK(d),'invalid-date');const t=parse(raw,LK,{});
 if(kind==='time')return !!t[d];
 const f=parse(raw,FL,{}),entry=f[d];
 return !!t[d]||(entry?.locked===false?false:value(raw,'malix-day-finalized-'+d)==='true'||!!entry);
}
function ensureChangeScope(raw,k,parsed,d){
 const before=parse(raw,k,[DAY,LK,FL].includes(k)?{}:[]);
 if(k===TIME){
  const outside=a=>a.filter(x=>x.type!=='event'||x.date!==d);
  check(JSON.stringify(outside(before))===JSON.stringify(outside(parsed)),'outside-date');
  const ids=new Set();
  for(const x of parsed.filter(x=>x.type==='event'&&x.date===d)){
   check((typeof x.id==='string'&&x.id.length>0)||(typeof x.id==='number'&&Number.isFinite(x.id)),'invalid-id');
   check(!ids.has(String(x.id)),'duplicate-id');ids.add(String(x.id));
  }
 }else{
  const outside=o=>Object.fromEntries(Object.entries(o).filter(([key])=>key!==d));
  check(JSON.stringify(outside(before))===JSON.stringify(outside(parsed)),'outside-date');
  if(k===LK)check(!before[d]&&obj(parsed[d])&&typeof parsed[d].lockedAt==='string','invalid-lock');
  if(k===DAY){
   const old=before[d]||{},next=parsed[d];
   check(obj(next),'invalid-shape');
   for(const [key,v] of Object.entries(old)){
    if(!['good','different','need','keep','diary','saved','migrated'].includes(key))
     check(own(next,key)&&JSON.stringify(next[key])===JSON.stringify(v),'unknown-field');
   }
  }
 }
}
function create({name,session,idb=globalThis.indexedDB,cloudMerge=null,refreshFoodPlan=null}){
 check(typeof session==='function'&&typeof name==='string'&&name.startsWith('malix-4b7-integration-'),'integration-only');
 let db=null,opening=null,projection=null,closed=false;
 const versions=new WeakMap();
 let channel=null;
 try{channel=typeof BroadcastChannel==='function'?new BroadcastChannel(name):null}catch{}
 function open(){
  check(!closed,'closed');if(db)return Promise.resolve(db);if(opening)return opening;
  if(!idb||typeof idb.open!=='function')return Promise.reject(error('unavailable','Säker lagring är inte tillgänglig. Inga uppgifter sparades.'));
  opening=new Promise((res,rej)=>{
   let r,done=false;const fail=e=>{if(done)return;done=true;clearTimeout(timer);rej(e)},timer=setTimeout(()=>fail(error('open-timeout')),4000);
   try{r=idb.open(name,1)}catch(e){fail(error('open-failed',e.message));return}
   r.onupgradeneeded=()=>{if(done){r.transaction.abort();return}r.result.createObjectStore('records')};
   r.onblocked=()=>fail(error('open-blocked'));r.onerror=()=>fail(error('open-failed',r.error?.message));
   r.onsuccess=()=>{if(done||closed){r.result.close();fail(error('closed'));return}done=true;clearTimeout(timer);db=r.result;db.onversionchange=()=>{db?.close();db=null;projection=null};db.onclose=()=>{db=null;projection=null};res(db)};
  }).finally(()=>{opening=null});return opening;
 }
 function authorized(r,s){check(sameAccount(s,r)&&sameAccount(session(),r),'account-or-session');check(r.mode==='active'&&!r.lifecycle&&rawOK(r.raw),'invalid-state');return r}
 function project(r){
  if(!sameAccount(session(),r)){projection=null;return}
  // A stale read completion must not regress a newer local projection.
  if(projection&&projection.epoch===r.epoch&&projection.revision>r.revision)return;
  projection=copy(r);
 }
 async function run(mode,fn){
  const s=copy(session());check(ownerOK(s),'unverified-session');const conn=await open();
  return new Promise((resolve,reject)=>{
   let tx,st,result,committed,cause;
   try{tx=conn.transaction('records',mode);st=tx.objectStore('records')}catch(e){reject(error('transaction-open',e.message));return}
   tx.onerror=e=>{const x=e.target?.error||tx.error;cause=cause||error(x?.name==='QuotaExceededError'?'quota':'transaction-error','Uppgifterna kunde inte sparas. Försök igen.')};
   tx.onabort=()=>reject(cause||error(tx.error?.name==='QuotaExceededError'?'quota':'abort','Uppgifterna kunde inte sparas. Din text finns kvar.'));
   tx.oncomplete=()=>{
    if(!sameAccount(session(),committed)){
     projection=null;
     // A committed write is not a failed write. Return only its original
     // receipt, never another account's data, and do not publish its view.
     if(mode==='readwrite'&&committed){try{channel?.postMessage({revision:committed.revision,epoch:committed.epoch})}catch{}resolve(result);return}
     reject(error('account-or-session'));return
    }
    project(committed);
    if(mode==='readwrite'){
     try{channel?.postMessage({revision:committed.revision,epoch:committed.epoch})}catch{}
     // BroadcastChannel does not notify its own sender. Other modules in
     // this same document must also refresh their committed read projection.
     document.dispatchEvent(new CustomEvent('malix-transactional-updated'));
    }
    resolve(result);
   };
   const r=st.get('active');r.onsuccess=()=>{
    try{
     check(sameAccount(session(),s),'account-or-session');
     const out=fn(r.result,s);committed=out.record;result=out.result;
     if(out.write){st.put(out.record,'active')}
    }catch(e){cause=e;try{tx.abort()}catch{}}
   };
  });
 }
 function ensure(){check(projection&&projection.mode==='active'&&!projection.lifecycle&&sameAccount(session(),projection),'account-or-session');return projection}
 function bootstrap(raw){
  check(rawOK(raw),'invalid-source');
  return run('readwrite',(r,s)=>{
   if(r){authorized(r,s);check(exact(r.raw,raw),'existing-authority');return{record:r,result:token(r),write:false}}
   const next={mode:'active',owner:s.owner,session:s.session,epoch:crypto.randomUUID(),revision:1,raw:copy(raw),base:null,dirty:true};
   return {record:next,result:token(next),write:true};
  });
 }
 function refresh(){return run('readonly',(r,s)=>{authorized(r,s);return{record:r,result:token(r)}})}
 // Called only by the authenticated cloud coordinator in the isolated mount.
 // Rebinding cannot adopt a different owner's record, including dirty data.
 function resumeVerified(remote){
  check(remote&&rawOK(remote.raw)&&typeof remote.version==='string','invalid-remote');
  const v=copy(remote);
  return run('readwrite',(r,s)=>{
   if(r&&r.mode!=='empty'){
    check(r.owner===s.owner&&['active','prepared'].includes(r.mode)&&rawOK(r.raw),'foreign-local-state');
    if(r.mode==='prepared'){
     check(exact(r.raw,v.raw),'prepared-diverged');
     const next={...r,mode:'active',session:s.session,revision:r.revision+1,base:v,dirty:false};
     return{record:next,result:token(next),write:true}
    }
    if(r.lifecycle)check(r.lifecycle.kind==='logout'&&r.session!==s.session&&!r.dirty,'lifecycle-pending');
    if(r.session===s.session)return{record:r,result:token(r),write:false};
    const next={...r,session:s.session,revision:r.revision+1,lifecycle:null};
    return{record:next,result:token(next),write:true}
   }
   const next={mode:'active',owner:s.owner,session:s.session,epoch:crypto.randomUUID(),revision:1,raw:v.raw,base:v,dirty:false};
   return{record:next,result:token(next),write:true}
  })
 }
 // A missing legacy source is not an empty profile or a retirement.
 // Inspect only an existing, activated record for this authenticated owner.
 function reviewMissingOriginal(attempt){
  check(typeof attempt==='string','missing-original-attempt');
  return run('readonly',(r,s)=>{
   check(r?.owner===s.owner&&r.mode==='active'&&r.attempt===attempt&&!r.lifecycle&&rawOK(r.raw)&&r.base&&rawOK(r.base.raw)&&typeof r.base.version==='string'&&typeof r.dirty==='boolean','missing-original-local');
   return{record:{owner:s.owner,session:s.session,mode:'empty'},result:copy(r),write:false}
  })
 }
 function acceptMissingOriginal(review,evidence,explicit){
  const a=copy(review),b=copy(evidence);
  return run('readwrite',(r,s)=>{
   check(r?.owner===s.owner&&r.mode==='active'&&r.attempt===b.attempt&&!r.lifecycle&&JSON.stringify(r)===JSON.stringify(a),'missing-original-changed');
   check(b.owner===s.owner&&typeof b.digest==='string'&&/^[a-f0-9]{64}$/.test(b.digest)&&typeof b.legacyVersion==='string'&&rawOK(b.remote.raw)&&typeof b.remote.version==='string','missing-original-evidence');
   // A previous receipt proves a historical acceptance, not current
   // agreement. Enforce the same clean/version check on every reuse.
   check(!r.dirty&&exact(r.raw,r.base.raw)&&exact(r.raw,b.remote.raw)&&r.base.version===b.remote.version&&b.recovery===null,'missing-original-diverged');
   const prior=r.missingOriginal;
   if(prior){
    check(prior.owner===s.owner&&prior.attempt===b.attempt&&prior.digest===b.digest&&prior.legacyVersion===b.legacyVersion,'missing-original-receipt');
    if(r.session===s.session)return{record:r,result:token(r),write:false}
   }else{
    check(explicit===true,'missing-original-confirmation');
   }
   const next={...r,session:s.session,revision:r.revision+1,missingOriginal:prior||{owner:s.owner,attempt:b.attempt,digest:b.digest,legacyVersion:b.legacyVersion,acceptedVersion:b.remote.version,acceptedAt:new Date().toISOString()}};
   return{record:next,result:token(next),write:true}
  })
 }
 function prepareVerified(raw,attempt){
  check(rawOK(raw)&&typeof attempt==='string','invalid-source');const source=copy(raw);
  return run('readwrite',(r,s)=>{
   if(r&&r.mode!=='empty'){check(!r.lifecycle&&r.owner===s.owner&&r.mode==='prepared'&&r.attempt===attempt&&exact(r.raw,source),'existing-authority')}
   const next={mode:'prepared',owner:s.owner,session:s.session,epoch:r?.mode==='prepared'?r.epoch:crypto.randomUUID(),revision:(r?.revision||0)+1,raw:source,attempt,base:null,dirty:true};
   return{record:next,result:{token:token(next),raw:copy(next.raw)},write:true}
  })
 }
 // Conflict copies are part of the same authoritative record, not a second
 // active data source. Preserve exact historical versions, even if remote
 // changes later. Only an authenticated matching owner/session may read them.
 function recordConflict(start,remote){
  check(rawOK(start?.raw)&&rawOK(start?.base?.raw)&&rawOK(remote?.raw)&&typeof remote.version==='string','invalid-conflict');
  const a=copy(start),b=copy(remote);
  return run('readwrite',(r,s)=>{
   authorized(r,s);check(a.token.owner===r.owner&&a.token.session===r.session&&a.token.epoch===r.epoch&&a.receivedRecovery?.id===r.receivedRecovery?.id,'stale-receipt');
   const entries=r.conflicts||[],same=entries.find(x=>exact(x.local,a.raw)&&exact(x.remote,b.raw)&&exact(x.base,a.base.raw)&&x.remoteVersion===b.version);
   if(same)return{record:r,result:{id:same.id},write:false};
   const entry={id:crypto.randomUUID(),owner:r.owner,local:a.raw,remote:b.raw,base:a.base.raw,remoteVersion:b.version,createdAt:new Date().toISOString()};
   const next={...r,revision:r.revision+1,conflicts:[...entries,entry]};
   return{record:next,result:{id:entry.id},write:true}
  })
 }
 function listConflicts(){return run('readonly',(r,s)=>{authorized(r,s);return{record:r,result:copy(r.conflicts||[])}})}
 // Restore an explicitly chosen archive version into a durable recovery
 // copy, NOT the active snapshot. Current app data, locks and the sync base
 // remain untouched. Reopening or applying such a copy is a separate step.
 function restoreConflictCopy(id,choice,expected){
  check(typeof id==='string'&&['local','remote','base'].includes(choice),'invalid-recovery');
  const version=copy(expected);
  return run('readwrite',(r,s)=>{
   authorized(r,s);check(sameToken(version,token(r)),'stale');
   const entry=(r.conflicts||[]).find(x=>x.id===id&&x.owner===s.owner);
   check(entry&&rawOK(entry[choice]),'archive-not-found');
   const recovery={id:crypto.randomUUID(),sourceId:id,choice,owner:s.owner,raw:copy(entry[choice]),createdAt:new Date().toISOString()};
   const next={...r,revision:r.revision+1,recoveries:[...(r.recoveries||[]),recovery]};
   return{record:next,result:{id:recovery.id,token:token(next)},write:true};
  });
 }
 function recoveryCopies(){return run('readonly',(r,s)=>{authorized(r,s);return{record:r,result:copy(r.recoveries||[])}})}
 function lifecycleView(){
  return run('readonly',(r,s)=>{
   const hidden={owner:s.owner,session:s.session,mode:'empty'};
   if(!r)return{record:hidden,result:null};
   if(r.mode==='empty')return{record:hidden,result:r.owner===s.owner&&r.session===s.session?copy(r.lifecycle||null):null};
   check(r.owner===s.owner,'foreign-local-state');
   return{record:hidden,result:r.lifecycle?.kind==='logout'&&r.session!==s.session?null:copy(r.lifecycle||null)}
  })
 }
 function beginLifecycle(kind){
  check(['erase','logout'].includes(kind),'invalid-lifecycle');
  return run('readwrite',(r,s)=>{
   check(r?.owner===s.owner&&['active','prepared'].includes(r.mode)&&r.session===s.session,'account-or-session');
   if(r.lifecycle){check(r.lifecycle.kind===kind,'lifecycle-pending');return{record:r,result:r.lifecycle,write:false}}
   if(kind==='logout')check(!r.missingOriginal&&r.mode==='active'&&!r.dirty&&r.base&&exact(r.raw,r.base.raw)&&!(r.conflicts||[]).length&&!(r.receivedRecovery&&(r.recoveries||[]).length),'unsynced-or-conflict');
   const next={...r,revision:r.revision+1,lifecycle:{kind,id:crypto.randomUUID()}};
   return{record:next,result:next.lifecycle,write:true}
  })
 }
 function syncView(){return run('readonly',(r,s)=>{authorized(r,s);return{record:r,result:{token:token(r),raw:copy(r.raw),base:copy(r.base),dirty:r.dirty,...(r.missingOriginal?{missingOriginal:copy(r.missingOriginal)}:{}),...(r.receivedRecovery?{receivedRecovery:copy(r.receivedRecovery)}:{})}}})}
 // Exact local reception, only via the authenticated isolated coordinator.
 // Both the backup and new authoritative data live in the same IDB record.
 function receiveRecovery(start,evidence){
  check(rawOK(start?.raw)&&rawOK(evidence?.raw)&&typeof evidence.id==='string'&&typeof evidence.preparationId==='string'&&typeof evidence.version==='string'&&evidence.owner===session()?.owner,'invalid-recovery-result');
  const a=copy(start),b=copy(evidence);
  // Advanced reception records the historical receipt without applying its
  // raw snapshot. The explicitly reviewed current server revision is the base.
  check(!b.current||(rawOK(b.current.raw)&&typeof b.current.version==='string'&&b.current.version!==b.version),'invalid-recovery-result');
  const current=b.current||{version:b.version,raw:b.raw};
  return run('readwrite',(r,s)=>{
   authorized(r,s);check(b.owner===s.owner&&a.token?.owner===r.owner&&a.token?.session===r.session&&a.token?.epoch===r.epoch,'account-or-session');
   if(r.receivedRecovery?.id===b.id){
    check(r.receivedRecovery.version===b.version&&r.receivedRecovery.preparationId===b.preparationId,'invalid-recovery-result');
    return{record:r,result:{status:'already-received',token:token(r)},write:false}
   }
   // The authenticated result must be the immediate successor of the
   // locally received result. Never replay a historical or skipped generation.
   check((r.receivedRecovery?.id??null)===(b.previousResultId??null)&&
     (a.receivedRecovery?.id??null)===(r.receivedRecovery?.id??null),'recovery-generation');
   check(sameToken(a.token,token(r))&&exact(a.raw,r.raw)&&JSON.stringify(a.base)===JSON.stringify(r.base),'recovery-local-conflict','Lokala uppgifter ändrades. Återställningen väntar; alla uppgifter finns kvar.');
   const backup={id:crypto.randomUUID(),sourceId:b.id,choice:'local',owner:r.owner,raw:copy(r.raw),base:copy(r.base),dirty:r.dirty,createdAt:new Date().toISOString(),kind:'before-server-recovery',...(r.receivedRecovery?{previousRecovery:copy(r.receivedRecovery)}:{}),...(b.current?{historicalResult:{id:b.id,version:b.version,raw:copy(b.raw)}}:{})};
   const marker={id:b.id,preparationId:b.preparationId,version:b.version,backupId:backup.id,...(b.current?{receptionVersion:current.version}:{})};
   const next={...r,revision:r.revision+1,raw:copy(current.raw),base:{version:current.version,raw:copy(current.raw)},dirty:false,receivedRecovery:marker,recoveries:[...(r.recoveries||[]),backup]};
   return{record:next,result:{status:'received',token:token(next),receipt:copy(marker)},write:true};
  })
 }
 function settleSync(start,remote){
  check(typeof cloudMerge==='function'&&rawOK(start?.raw)&&rawOK(remote?.raw)&&typeof remote.version==='string','invalid-sync');
  const a=copy(start),b=copy(remote);
  return run('readwrite',(r,s)=>{
   authorized(r,s);check(a.token.owner===r.owner&&a.token.session===r.session&&a.token.epoch===r.epoch&&a.receivedRecovery?.id===r.receivedRecovery?.id,'stale-receipt');
   check(JSON.stringify(r.base)===JSON.stringify(a.base),'stale-receipt');
   if(r.base&&b.version===r.base.version)check(exact(b.raw,r.base.raw),'stale-receipt');
   // The remote result corresponds to the captured snapshot. Any new local
   // changes are merged against that exact snapshot, never overwritten.
   const merged=cloudMerge(a.raw,r.raw,b.raw);
   if(merged.status!=='merged'){
    const entry={id:crypto.randomUUID(),owner:r.owner,local:copy(r.raw),remote:b.raw,base:a.raw,remoteVersion:b.version,createdAt:new Date().toISOString()};
    const next={...r,revision:r.revision+1,conflicts:[...(r.conflicts||[]),entry]};
    return{record:next,result:{status:'conflict'},write:true}
   }
   check(rawOK(merged.state),'invalid-remote');
   const next={...r,revision:r.revision+1,raw:merged.state,base:b,dirty:!exact(merged.state,b.raw)};
   return{record:next,result:{status:next.dirty?'local-pending':'synced',token:token(next)},write:true}
  })
 }
 function releaseClean(){
  return run('readwrite',(r,s)=>{
   check(r?.owner===s.owner&&r.session===s.session&&['active','empty'].includes(r.mode)&&(!r.lifecycle||r.lifecycle.kind==='logout'),'account-or-session');
   if(r.mode==='empty')return{record:r,result:{released:true},write:false};check(!r.missingOriginal&&!r.dirty&&r.base&&exact(r.raw,r.base.raw)&&!(r.conflicts||[]).length&&!(r.receivedRecovery&&(r.recoveries||[]).length),'unsynced');
   // An owner-free tombstone has no app data. It is not a second store.
   const next={mode:'empty',owner:s.owner,session:s.session,epoch:r.epoch,revision:r.revision+1,raw:{},base:null,dirty:false,lifecycle:r.lifecycle||null};
   return{record:next,result:{released:true},write:true}
  }).then(x=>{projection=null;return x})
 }
 function clearDeleted(receipt){
  check(receipt?.phase==='deleted'&&receipt.owner===session()?.owner,'invalid-delete-receipt');
  return run('readwrite',(r,s)=>{
   check(!r||r.owner===s.owner&&['active','prepared','empty'].includes(r.mode),'foreign-local-state');const next={mode:'empty',owner:s.owner,session:s.session,epoch:r?.epoch||crypto.randomUUID(),revision:(r?.revision||0)+1,raw:{},base:null,dirty:false};
   return{record:next,result:{released:true},write:true}
  }).then(x=>{projection=null;return x})
 }
 function get(k){if(k==='malixLocalOwnerV1')return ensure().owner;check(keyOK(k),'invalid-key');return value(ensure().raw,k)}
 function capture(k){const r=ensure();check(keyOK(k),'invalid-key');return {key:k,raw:value(r.raw,k),owner:r.owner,version:token(r)}}
 function captureMany(keys){const r=ensure();return {owner:r.owner,version:token(r),raw:keys.map(k=>{check(keyOK(k),'invalid-key');return[k,value(r.raw,k)]})}}
 function current(t){try{return !!t&&sameToken(t.version,token(ensure()))&&t.owner===ensure().owner&&get(t.key)===t.raw}catch{return false}}
 function requireCurrent(t){check(current(t),'stale')}
 function read(k){const t=capture(k),v=parse(ensure().raw,k,[DAY,LK,FL,SNAPSHOTS,WATER,DIRECTION,KITCHEN,'malix-food-preferences-v1'].includes(k)?{}:[]);if(k===KITCHEN){v.stock??=[];v.shopping??=[]}versions.set(v,t);return v}
 function commit({version,expected,changes,date,lockPolicy}){
  check(Array.isArray(expected)&&Array.isArray(changes)&&changes.length>0,'invalid-operation');
  const frozen=copy({version,expected,changes,date,lockPolicy});
  // Every changed key must also have an exact expected raw value. A whole
  // record revision protects unrelated writers and the account/lock boundary.
  return run('readwrite',(r,s)=>{
   authorized(r,s);check(sameToken(frozen.version,token(r)),'stale');
   const expectedMap=new Map(frozen.expected);
   check(expectedMap.size===frozen.expected.length&&frozen.expected.every(([k,v])=>keyOK(k)&&value(r.raw,k)===v),'stale');
   check(frozen.lockPolicy==='time'||frozen.lockPolicy==='day','invalid-policy');
   const required=frozen.lockPolicy==='time'?[TIME,LK]:[DAY,TIME,LK,FL,'malix-day-finalized-'+frozen.date];
   check(required.every(k=>expectedMap.has(k)),'missing-dependency');
   check(!locked(r.raw,frozen.date,frozen.lockPolicy),'day-locked','Dagen är låst. Inga uppgifter ändrades.');
   const next={...r,revision:r.revision+1,dirty:true,raw:copy(r.raw)},seen=new Set();
   for(const [k,v] of frozen.changes){
    check(keyOK(k)&&expectedMap.has(k)&&!seen.has(k)&&typeof v==='string','invalid-change');seen.add(k);
    // Initial integration intentionally authorizes only the real day module
    // write paths. Other modules are not activated in this isolated mount.
    check(frozen.lockPolicy==='time'?[TIME,LK].includes(k):k===DAY,'unsupported-writer');
    let parsed;try{parsed=JSON.parse(v)}catch{throw error('invalid-raw')}
    check(shapes[k]?.(parsed),'invalid-shape');ensureChangeScope(r.raw,k,parsed,frozen.date);next.raw[k]=v;
   }
   return {record:next,result:token(next),write:true};
  });
 }
 // The favorite command writes only its own key. Do not expose a caller-
 // supplied replacement array or make the generic day writer accept it.
 function toggleRecipeFavorite(id,expected){
  const k='malix-recipe-favorites-v1';
  check(typeof id==='string'&&id.trim().length>0,'invalid-id');
  const t=copy(expected);check(t?.key===k,'invalid-change');
  return run('readwrite',(r,s)=>{
   authorized(r,s);check(t.owner===r.owner&&sameToken(t.version,token(r))&&t.raw===value(r.raw,k),'stale');
   const list=parse(r.raw,k,[]),selected=list.some(x=>String(x.recipeId)===id);
   const rows=selected?list.filter(x=>String(x.recipeId)!==id):[...list,{recipeId:id,createdAt:new Date().toISOString()}];
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[k]:JSON.stringify(rows)}};
   return {record:next,result:!selected,write:true};
  });
 }
 // Narrow food commands, not a generic replacement of the meals/day arrays.
 const MEALS='malix-meals',foodFields=['liked','pleasant','again','easier'];
 const mealFields=['meal','food','portion','taste','satiety'];
 const mealDate=m=>{if(typeof m?.date!=='string')return null;const d=new Date(m.date);if(!Number.isFinite(d.getTime()))return null;return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
 function foodDateLocked(d){try{return locked(ensure().raw,d,'day')}catch{return true}}
 function foodExpected(r,t,k,d){
  check(t?.key===k&&t.owner===r.owner&&sameToken(t.version,token(r))&&t.raw===value(r.raw,k),'stale');
  check(!locked(r.raw,d,'day'),'day-locked','Dagen är låst. Inga uppgifter ändrades.');
 }
 function nutritionAdded(items,previous=[]){
  return (items||[]).some(x=>['nutritionRef','nutritionGrams'].some(k=>own(x,k)&&x[k]!=null&&!previous.some(old=>old.id===x.id&&own(old,k)&&JSON.stringify(old[k])===JSON.stringify(x[k]))));
 }
 async function mutateMeal(operation,expected){
  const op=copy(operation),t=copy(expected);check(obj(op)&&['add','edit','delete'].includes(op.action)&&dateOK(op.date),'invalid-operation');
  const prior=op.action==='edit'&&t?.raw?JSON.parse(t.raw)[op.index]?.items||[]:[];
  const needsNutrition=op.action!=='delete'&&Array.isArray(op.items)&&nutritionAdded(op.items,prior);
  const verified=(op.action==='add'||needsNutrition)&&typeof refreshFoodPlan==='function'?await refreshFoodPlan():null;
  return run('readwrite',(r,s)=>{
   authorized(r,s);foodExpected(r,t,MEALS,op.date);
   const rows=parse(r.raw,MEALS,[]);
   if(op.action!=='delete'&&Array.isArray(op.items)&&nutritionAdded(op.items,op.action==='edit'?rows[op.index]?.items||[]:[]))check(op.action==='edit'&&verified?.foodPlan==='plus'&&s.foodPlan==='plus'&&session()?.foodPlan==='plus'&&sameAccount(verified,r),'food-entitlement','PLUS-behörigheten har ändrats. Inget har sparats.');
   if(op.action!=='add')check(Number.isInteger(op.index)&&op.index>=0&&op.index<rows.length&&mealDate(rows[op.index])===op.date,'invalid-meal');
   if(op.action==='delete')rows.splice(op.index,1);
   else{
    check(obj(op.values)&&Object.keys(op.values).length===mealFields.length&&mealFields.every(k=>typeof op.values[k]==='string')&&op.values.food.trim()&&['Frukost','Lunch','Middag','Mellanmål','Kvällsmål'].includes(op.values.meal),'invalid-meal');
    check(Array.isArray(op.items)&&op.items.every(obj),'invalid-meal');
    if(op.action==='add'){
     // No creation in PLUS or unverified entitlement: that flow may change
     // stock and shopping even for manually entered food.
     check(s.foodPlan==='free'&&session()?.foodPlan==='free'&&(!verified||verified.foodPlan==='free'&&verified.owner===r.owner&&verified.session===r.session),'food-dependency','Måltidens lagerkoppling är inte integrerad. Inget har sparats.');
     check(op.items.every(x=>x.source!=='smart-kitchen-stock'&&!own(x,'stockId')&&!own(x,'stockAmountAtSelection')),'food-dependency');
     const date=new Date(op.date+'T12:00:00').toISOString();
     rows.unshift({...op.values,items:op.items,date,stockEffects:[]});
    }else{
     // Historical corrections describe what happened; never replay a debit.
     const previous=rows[op.index];rows[op.index]={...previous,...op.values,items:op.items,date:previous.date};
    }
   }
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[MEALS]:JSON.stringify(rows)}};
   return {record:next,result:token(next),write:true};
  });
 }
 // The caller stages user confirmations; the actual deductions are replayed
 // exactly once on the authoritative record, with the established unit engine.
 const COOKED='malix-cooked-recipes';
 const mealTypes=['Frukost','Lunch','Middag','Mellanmål','Kvällsmål'];
 const effectsEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function replayFoodEffects(stock,effects,items,recipe,servings){
  check(Array.isArray(effects)&&effects.every(obj),'invalid-effects');
  const staged=copy(stock);staged.stock??=[];staged.shopping??=[];
  let offset=0;
  if(items){
   const linked=window.malixStageMealStock(staged,items).results;
   check(effectsEqual(effects.slice(0,linked.length),linked),'invalid-effects');
   offset=linked.length;
  }
  // Recipe deductions must correspond to complete confirmed ingredient
  // allocations from the exact original stock and selected serving count.
  const allowed=recipe?window.malixAssessRecipeSnapshot(recipe,stock.stock||[],servings).filter(x=>x.status==='enough').map(x=>x.allocation):null;
  if(allowed){
   const used=effects.filter(x=>['updated','emptied'].includes(x.status));
   let cursor=0;
   for(const allocation of allowed){
    if(allocation.every((part,i)=>used[cursor+i]?.stockId===part.id&&used[cursor+i]?.requestedAmount===part.quantity))cursor+=allocation.length;
   }
   check(cursor===used.length,'invalid-recipe-deduction');
  }
  for(const effect of effects.slice(offset)){
   if(['updated','emptied'].includes(effect.status)){
    check(typeof effect.stockId==='string'&&effect.stockId,'invalid-effects');
    const before=staged.stock.find(x=>String(x.id)===effect.stockId);
    check(before&&before.item===effect.item,'invalid-effects');
    const result=effect.requestedAmount?window.malixStageKitchenDeduction(staged,effect.stockId,effect.requestedAmount,effect.currentAmount):(!recipe&&effect.status==='emptied'?window.malixStageMealEmpty(staged,effect.stockId):null);
    check(result&&effectsEqual(result.results[0],effect),'invalid-effects');
   }else if(effect.shoppingAction==='added'){
    check(!recipe&&effect.status==='no_match'&&typeof effect.item==='string'&&window.malixStageMealShopping(staged,effect.item),'invalid-effects');
   }else check(['no_match','multiple_matches','invalid_amount','incompatible_unit','insufficient_stock','skipped_unstructured','user_left_unchanged','missing','short','unknown'].includes(effect.status),'invalid-effects');
  }
  return staged;
 }
 async function registerFoodOperation(operation,expected){
  const op=copy(operation),t=copy(expected);
  check(obj(op)&&['meal','cook'].includes(op.kind)&&dateOK(op.date)&&typeof op.id==='string'&&op.id.length>0&&obj(t),'invalid-operation');
  check(typeof refreshFoodPlan==='function','food-dependency');
  const verified=await refreshFoodPlan();
  check(['free','plus'].includes(verified?.foodPlan),'food-entitlement');
  return run('readwrite',(r,s)=>{
   authorized(r,s);foodExpected(r,t.meals,MEALS,op.date);
   const plus=verified.foodPlan==='plus';
   check(s.foodPlan===verified.foodPlan&&session()?.foodPlan===verified.foodPlan&&verified.owner===r.owner&&verified.session===r.session&&op.plus===plus,'food-entitlement','Behörigheten har ändrats. Inget har sparats.');
   const meals=parse(r.raw,MEALS,[]),isCook=op.kind==='cook',effects=op.effects;
   check(Array.isArray(effects)&&effects.every(obj)&&!meals.some(x=>x.operationId===op.id),'duplicate-operation');
   let stock,cooked,record;
   if(!isCook)check(Array.isArray(op.items)&&op.items.every(obj)&&op.items.filter(x=>x.source==='smart-kitchen-stock').every(x=>typeof x.stockAmountAtSelection==='string'&&x.stockAmountAtSelection&&typeof x.stockId==='string'&&x.stockId),'invalid-meal');
   if(plus){
    foodExpected(r,t.kitchen,KITCHEN,op.date);
    const original=parse(r.raw,KITCHEN,{stock:[],shopping:[]});
    check(typeof window.malixStageMealStock==='function'&&typeof window.malixStageKitchenDeduction==='function','food-dependency');
    stock=replayFoodEffects(original,effects,isCook?null:op.items,isCook?op.recipe:null,op.servings);
   }else check(effects.length===0,'food-entitlement');
   if(isCook){
    foodExpected(r,t.cooked,COOKED,op.date);
    cooked=parse(r.raw,COOKED,[]);
    const recipe=op.recipe,servings=op.servings,portions=op.portions,now=new Date(op.at);
    check(obj(recipe)&&typeof recipe.id==='string'&&recipe.id&&typeof recipe.name==='string'&&recipe.name.trim()&&mealTypes.includes(op.meal)&&mealDate({date:op.at})===op.date,'invalid-recipe');
    check(servings===null||Number.isSafeInteger(servings)&&servings>0,'invalid-portions');
    check(Number.isFinite(portions)&&portions>=0&&(plus||portions===0)&&(servings===null||portions<=Math.max(0,servings-1)),'invalid-portions');
    check(!cooked.some(x=>x.operationId===op.id)&&!meals.some(x=>String(x.recipeId||'')===recipe.id&&x.meal===op.meal&&x.date&&Math.abs(now.getTime()-new Date(x.date).getTime())<2000),'duplicate-operation');
    if(portions>0){
     const amount=op.portionText+' portion',parsed=window.malixParseStrictKitchenAmount(amount);
     check(parsed&&Number(op.portionText.replace(',','.'))===portions&&['Kyl','Frys'].includes(op.place),'invalid-portions');
     const id='leftover-'+op.id;check(!stock.stock.some(x=>x.id===id),'duplicate-operation');
     stock.stock.push({id,item:recipe.name,place:op.place,amount,kind:'leftover',recipeId:recipe.id,cookedOperationId:op.id});
    }
    cooked.unshift({recipeId:recipe.id,name:recipe.name,date:op.at,operationId:op.id,leftoverPortions:portions,servings});
    record={meal:op.meal,food:recipe.name,portion:'1 portion',taste:'',satiety:'',recipeId:recipe.id,source:'receptbank',date:op.at,operationId:op.id,stockEffects:effects};
   }else{
    check(obj(op.values)&&Object.keys(op.values).length===mealFields.length&&mealFields.every(k=>typeof op.values[k]==='string')&&op.values.food.trim()&&mealTypes.includes(op.values.meal)&&Array.isArray(op.items)&&op.items.every(obj),'invalid-meal');
    if(!plus)check(!nutritionAdded(op.items)&&op.items.every(x=>x.source!=='smart-kitchen-stock'&&!own(x,'stockId')&&!own(x,'stockAmountAtSelection')),'food-dependency');
    record={...op.values,items:op.items,date:new Date(op.date+'T12:00:00').toISOString(),operationId:op.id,stockEffects:effects};
   }
   meals.unshift(record);
   const raw={...r.raw,[MEALS]:JSON.stringify(meals)};
   if(cooked)raw[COOKED]=JSON.stringify(cooked);
   if(stock){const before=parse(r.raw,KITCHEN,{stock:[],shopping:[]});before.stock??=[];before.shopping??=[];if(!effectsEqual(stock,before))raw[KITCHEN]=JSON.stringify(stock)}
   const next={...r,revision:r.revision+1,dirty:true,raw};
   return {record:next,result:token(next),write:true};
  });
 }
 // Manual kitchen and PLUS shopping changes are one key/one durable write.
 // This command is not exposed as a general storage writer; meal/cooking
 // creation still needs its separate cross-key integration.
 async function saveManualKitchen(staged,expected){
  const v=copy(staged),t=copy(expected);check(t?.key===KITCHEN&&shapes[KITCHEN](v)&&Array.isArray(v.stock)&&Array.isArray(v.shopping),'invalid-change');
  check(typeof refreshFoodPlan==='function','food-dependency');
  const verified=await refreshFoodPlan();
  check(verified?.foodPlan==='plus','food-entitlement','PLUS-behörigheten är inte redo. Inget har sparats.');
  return run('readwrite',(r,s)=>{
   authorized(r,s);check(t.owner===r.owner&&sameToken(t.version,token(r))&&t.raw===value(r.raw,KITCHEN),'stale');
   check(s.foodPlan==='plus'&&session()?.foodPlan==='plus'&&verified.owner===r.owner&&verified.session===r.session,'food-entitlement');
   const old=parse(r.raw,KITCHEN,{});
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   for(const [k,val] of Object.entries(old))if(!['stock','shopping'].includes(k))check(own(v,k)&&same(val,v[k]),'unknown-field');
   for(const [k,val] of Object.entries(v))if(!['stock','shopping'].includes(k))check(own(old,k)&&same(val,old[k]),'unknown-field');
   for(const key of ['stock','shopping']){
    const prior=old[key]||[],next=v[key],ids=new Set();
    for(const row of next){
     const id=String(row.id??'');check(id&&!ids.has(id),'invalid-id');ids.add(id);
     const matches=prior.filter(x=>String(x.id??'')===id);check(matches.length<=1,'invalid-id');
     if(key==='stock'&&(!matches.length||matches[0].amount!==row.amount))check(!!window.malixParseStrictKitchenAmount?.(row.amount),'invalid-amount');
     if(key==='stock'&&(!matches.length||matches[0].place!==row.place))check(['Kyl','Frys','Skafferi'].includes(row.place),'invalid-place');
     if(key==='shopping'&&row.requestedAmount&&(!matches.length||matches[0].requestedAmount!==row.requestedAmount))check(!!window.malixParseStrictKitchenAmount?.(row.requestedAmount),'invalid-amount');

     if(matches.length){
      const mutable=key==='stock'?['amount','place','stockBatchId']:['requestedAmount'];
      for(const [field,val] of Object.entries(matches[0]))if(!mutable.includes(field))check(own(row,field)&&same(val,row[field]),'unknown-field');
     }
    }
   }
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[KITCHEN]:JSON.stringify(v)}};
   return {record:next,result:token(next),write:true};
  });
 }
 // 4B.7c.4: narrowly scoped planning and own-recipe commands. Planning is
 // not a historical food registration and must never debit stock or meals.
 const WEEK='malix-week-plan-v1',OWN_RECIPE='malix-user-recipes-v1';
 function expectedKey(r,t,k){check(t?.key===k&&t.owner===r.owner&&sameToken(t.version,token(r))&&t.raw===value(r.raw,k),'stale')}
 // 4B.7c.5: separate narrow commands for the remaining food writers.
 const SHOP='malix-shopping-list-v1',PREF='malix-food-preferences-v1';
 // Compatibility stock remains separate from smart kitchen, including on sync.
 const INVENTORY='malix-inventory-v1';
 async function mutateLegacyInventory(operation,expected){
  const op=copy(operation),t=copy(expected);
  check(obj(op)&&['add','delete'].includes(op.action),'invalid-operation');
  const verified=await refreshFoodPlan?.();
  check(verified?.foodPlan==='plus','food-entitlement','Förrådet kräver verifierad PLUS-behörighet.');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,INVENTORY);
   check(s.foodPlan==='plus'&&session()?.foodPlan==='plus'&&sameAccount(verified,r),'food-entitlement');
   const rows=parse(r.raw,INVENTORY,[]);
   if(op.action==='delete'){
    check(Number.isSafeInteger(op.index)&&op.index>=0&&op.index<rows.length,'invalid-operation');
    rows.splice(op.index,1);
   }else{
    check(typeof op.name==='string'&&op.name.trim()&&typeof op.unit==='string'&&op.unit&&
     window.inventoryUnitsFor?.(op.name)?.includes(op.unit)&&['Kylskåp','Skafferi','Frys'].includes(op.location)&&
     Number.isFinite(op.quantity)&&op.quantity>=0,'invalid-operation');
    check(typeof window.findInventoryItem==='function','food-dependency');
    const item=window.findInventoryItem(rows,op.name);
    if(item&&item.unit===op.unit&&item.location===op.location){
     const n=Number(item.quantity||0)+op.quantity;
     check(Number.isFinite(n)&&n>=0,'invalid-amount');item.quantity=n;
    }else rows.unshift({id:crypto.randomUUID(),name:op.name.trim(),quantity:op.quantity,unit:op.unit,location:op.location});
   }
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[INVENTORY]:JSON.stringify(rows)}};
   return {record:next,result:token(next),write:true};
  });
 }
 // Existing explicit meal-log action. It neither cooks nor deducts stock.
 function logRecipeMeal(operation,expected){
  const op=copy(operation),t=copy(expected);
  check(obj(op)&&dateOK(op.date)&&typeof op.name==='string'&&op.name.trim()&&typeof op.recipeId==='string'&&
   ['Frukost','Lunch','Middag','Mellanmål','Kvällsmål'].includes(op.meal),'invalid-meal');
  return run('readwrite',(r,s)=>{
   authorized(r,s);foodExpected(r,t,MEALS,op.date);
   const rows=parse(r.raw,MEALS,[]);
   if(rows.some(m=>mealDate(m)===op.date&&m.meal===op.meal&&m.food===op.name))return {record:r,result:false,write:false};
   rows.unshift({meal:op.meal,food:op.name,portion:'1 portion',taste:'',satiety:'',recipeId:op.recipeId||undefined,
    source:'receptbank',date:new Date(op.date+'T12:00:00').toISOString()});
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[MEALS]:JSON.stringify(rows)}};
   return {record:next,result:true,write:true};
  });
 }
 function mutateFreeShopping(operation,expected){
  const op=copy(operation),t=copy(expected);check(obj(op)&&['add','check','delete'].includes(op.action),'invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,SHOP);
   const rows=parse(r.raw,SHOP,[]);let result;
   if(op.action==='add'){
    check(Array.isArray(op.items)&&op.items.every(x=>typeof x==='string'&&x.trim())&&typeof op.source==='string','invalid-operation');
    result=0;
    for(const text of op.items.map(x=>x.trim())){
     if(!rows.some(i=>String(i.text||'').toLowerCase()===text.toLowerCase()&&!i.done)){
      rows.push({id:'shop-'+crypto.randomUUID(),text,done:false,source:op.source,createdAt:new Date().toISOString()});result++;
     }
    }
    if(!result)return {record:r,result,write:false};
   }else{
    check(typeof op.id==='string'&&op.id,'invalid-id');const hits=rows.map((x,i)=>String(x.id)===op.id?i:-1).filter(i=>i>=0);check(hits.length===1,'invalid-id');
    if(op.action==='delete')rows.splice(hits[0],1);else{check(typeof op.done==='boolean','invalid-operation');rows[hits[0]]={...rows[hits[0]],done:op.done}}result=true;
   }
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[SHOP]:JSON.stringify(rows)}};
   return {record:next,result,write:true};
  });
 }
 function foodOwnDateLocked(d){try{check(dateOK(d),'invalid-date');const raw=ensure().raw,entry=parse(raw,FL,{})[d];return entry?.locked===false?false:value(raw,'malix-day-finalized-'+d)==='true'||!!entry}catch{return true}}
 function setFoodDayLock(d,lockedValue,expected,legacyExpected){
  const t=copy(expected),l=copy(legacyExpected);check(dateOK(d)&&typeof lockedValue==='boolean','invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,FL);expectedKey(r,l,'malix-day-finalized-'+d);
   const rows=parse(r.raw,FL,{}),old=rows[d],fields=obj(old)?old:{};
   const wasLocked=old?.locked===false?false:l.raw==='true'||!!old;check(wasLocked!==lockedValue,'stale');
   if(lockedValue)rows[d]={...fields,locked:true,lockedAt:new Date().toISOString()};
   else if(l.raw==='true'||Object.keys(fields).some(k=>!['locked','lockedAt'].includes(k)))rows[d]={...fields,locked:false};
   else delete rows[d];
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[FL]:JSON.stringify(rows)}};
   return {record:next,result:token(next),write:true};
  });
 }
 async function normalizeLegacyKitchenNames(expected){
  const t=copy(expected);const verified=await refreshFoodPlan?.();
  check(verified?.foodPlan==='plus','food-entitlement');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,KITCHEN);
   check(s.foodPlan==='plus'&&session()?.foodPlan==='plus'&&sameAccount(verified,r),'food-entitlement');
   const v=parse(r.raw,KITCHEN,{}),clean=window.malixCleanLegacyKitchenName;check(typeof clean==='function','food-dependency');
   let count=0;
   for(const rows of [v.stock||[],v.shopping||[]])for(const x of rows){
    if(x.kind||x.ingredientId||x.recipeId||x.identityVersion)continue;
    const name=clean(x.item);if(name&&name!==x.item){x.item=name;count++}
   }
   if(!count)return {record:r,result:0,write:false};
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[KITCHEN]:JSON.stringify(v)}};
   return {record:next,result:count,write:true};
  });
 }
 // Apply each delta to the latest committed amount, including other tabs.
 // A different session or a replacement of the active record cancels the command.
 // Cleaning has one authoritative record. Compare the exact version and
 // keep the entire unmodified portion, including unknown historical fields.
 async function saveCleaning(encoded,expected,scope,date){
  const key='malix-cleaning-square-v2',t=copy(expected);
  check(typeof encoded==='string'&&['daily','structure','history'].includes(scope),'invalid-operation');
  const next=JSON.parse(encoded);check(obj(next),'invalid-shape');
  const structure=['rooms','schedule','taskSettings','taskAliases'],dated=['done','dailyTasks','reflections','activityLog'];
  const allowed=[...structure,...dated];
  for(const k of allowed)if(own(next,k))check(obj(next[k]),'invalid-shape');
  const plus=scope!=='daily';
  const verified=plus?await refreshFoodPlan?.():null;
  if(plus)check(verified?.foodPlan==='plus','food-entitlement','Hemstruktur och historik kräver verifierad PLUS-behörighet.');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,key);
   if(plus)check(s.foodPlan==='plus'&&session()?.foodPlan==='plus'&&sameAccount(verified,r),'food-entitlement');
   const prior=t.raw===null?{}:JSON.parse(t.raw);check(obj(prior),'invalid-shape');
   for(const k of new Set([...Object.keys(prior),...Object.keys(next)])){
    if(JSON.stringify(prior[k])===JSON.stringify(next[k]))continue;
    check(allowed.includes(k),'invalid-change');
    if(scope==='structure')check(structure.includes(k),'invalid-change');
    else if(scope==='history')check(dated.includes(k),'invalid-change');
    else{
     check(dated.includes(k)&&dateOK(date),'invalid-change');
     const now=new Date(),today=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
     check(date===today,'stale');
     const a=prior[k]||{},b=next[k]||{};
     for(const d of new Set([...Object.keys(a),...Object.keys(b)]))
      if(d!==date)check(JSON.stringify(a[d])===JSON.stringify(b[d]),'invalid-change');
    }
   }
   const record={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[key]:encoded}};
   return {record,result:token(record),write:true};
  });
 }
 // The compass is FREE and independent of the time/meal day locks.
 // Only the requested action on today's exact record can be committed.
 function mutateCompass(date,command,expected){
  const op=copy(command),t=copy(expected),key=op.action==='daily'?'malix-daily-compass-v2':'malix-inner-compass-v1';
  const fields=['circle','why','notice','need','compassion','takeaway'];
  check(dateOK(date)&&['add','edit','deepen','delete','daily'].includes(op.action),'invalid-operation');
  if(['add','edit'].includes(op.action))check(obj(op.fields)&&Object.keys(op.fields).length===fields.length&&fields.every(k=>typeof op.fields[k]==='string')&&['','green','blue','red'].includes(op.fields.circle)&&Object.values(op.fields).some(Boolean),'invalid-operation');
  if(op.action==='daily')check(typeof op.noticedToday==='string'&&typeof op.takeWithMe==='string','invalid-operation');
  if(op.action==='deepen')check(typeof op.deeper==='string','invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,key);
   const now=new Date(),current=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
   check(date===current,'stale');
   const all=t.raw===null?{}:JSON.parse(t.raw);check(obj(all),'invalid-shape');
   const old=all[date],stamp=now.toISOString();
   if(op.action==='daily'){
    check(old===undefined||obj(old),'invalid-shape');
    all[date]={...old,noticedToday:op.noticedToday,takeWithMe:op.takeWithMe,updatedAt:stamp};
   }else{
    check(old===undefined||obj(old)||Array.isArray(old)&&old.every(obj),'invalid-shape');
    const entries=old===undefined?[]:Array.isArray(old)?old:[{...old,id:old.id||'legacy-'+date,savedAt:old.savedAt||new Date(date+'T12:00:00').toISOString()}];
    const ids=entries.map(x=>x.id);
    check(ids.every(x=>typeof x==='string'&&x.length>0)&&new Set(ids).size===ids.length,'invalid-shape');
    if(op.action==='add')entries.push({...op.fields,id:'compass-'+crypto.randomUUID(),savedAt:stamp,systemReflection:{}});
    else{
     const index=entries.findIndex(x=>x.id===op.id);check(index>=0,'stale');
     const row=entries[index];
     if(op.action==='edit')entries[index]={...row,...op.fields,editedAt:stamp};
     else if(op.action==='deepen'){
      check(row.systemReflection===undefined||obj(row.systemReflection),'invalid-shape');
      entries[index]={...row,systemReflection:{...row.systemReflection,deeper:op.deeper,answeredAt:stamp}};
     }else entries.splice(index,1);
    }
    all[date]=entries;
   }
   const record={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[key]:JSON.stringify(all)}};
   return {record,result:token(record),write:true};
  });
 }
 // Presence uses two existing keys: selections (last 100) and optional
 // reflections. Additions commute within a verified session; deleting from
 // an index-based legacy history requires its exact rendered version.
 function mutatePresence(command,expected){
  const op=copy(command),t=copy(expected),key=op.action==='done'?'malix-presence-done-v1':'malix-presence-reflections-v1';
  const names=['Känn steget','Känn kroppen','Tre andetag','Vad hör du?','Ute en minut','Här är jag'];
  check(['done','add','delete'].includes(op.action)&&t?.key===key,'invalid-operation');
  if(op.action!=='delete')check(names.includes(op.exercise),'invalid-operation');
  if(op.action==='add')check(['','Lugnare','Annorlunda','Ungefär samma','Mer orolig','Vet inte'].includes(op.feel)&&typeof op.notice==='string'&&typeof op.feeling==='string','invalid-operation');
  if(op.action==='delete')check(Number.isInteger(op.index)&&op.index>=0,'invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);
   if(op.action==='delete')expectedKey(r,t,key);
   else check(t.owner===r.owner&&t.version?.owner===r.owner&&t.version?.session===r.session&&t.version?.epoch===r.epoch,'stale');
   const raw=value(r.raw,key),list=raw===null?[]:JSON.parse(raw);
   check(Array.isArray(list)&&list.every(obj),'invalid-shape');
   const now=new Date(),date=now.toISOString();
   if(op.action==='done'){
    const localDate=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
    list.unshift({date,localDate,exercise:op.exercise});list.splice(100);
   }else if(op.action==='add')list.unshift({id:'presence-'+crypto.randomUUID(),date,exercise:op.exercise,feel:op.feel,notice:op.notice,feeling:op.feeling});
   else{check(op.index<list.length,'stale');list.splice(op.index,1)}
   const record={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[key]:JSON.stringify(list)}};
   return {record,result:token(record),write:true};
  });
 }
 function mutateCare(command,expected){
  const op=copy(command),t=copy(expected),key='malix-self-care-v1';
  const types=['🏃 Träning','🚶 Vardagsrörelse','🌤️ Frisk luft','🧘 Stilla stund','💚 Mjuka tankar','🌙 Reflektion'];
  check(['add','edit','delete'].includes(op.action)&&t?.key===key,'invalid-operation');
  if(op.action!=='delete'){
   check(types.includes(op.type)&&typeof op.text==='string'&&typeof op.extra==='string','invalid-operation');
   if(op.type==='🏃 Träning')check(Number.isInteger(op.minutes)&&op.minutes>0&&op.minutes<=1499&&(op.distance===''||Number.isFinite(op.distance)&&op.distance>=0)&&typeof op.unit==='string'&&typeof op.feeling==='string'&&!!op.text,'invalid-operation');
   else check(op.action==='add'&&(!!op.text||!!op.extra),'invalid-operation');
  }
  if(op.action!=='add')check(typeof op.id==='string'&&op.id.length>0,'invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);
   if(op.action!=='add')expectedKey(r,t,key);
   else check(t.owner===r.owner&&t.version?.owner===r.owner&&t.version?.session===r.session&&t.version?.epoch===r.epoch,'stale');
   const raw=value(r.raw,key),list=raw===null?[]:JSON.parse(raw);
   check(Array.isArray(list)&&list.every(obj),'invalid-shape');
   if(op.action==='add'){
    const entry={id:'care-'+crypto.randomUUID(),date:new Date().toISOString(),type:op.type,text:op.text,extra:op.extra};
    if(op.type==='🏃 Träning')Object.assign(entry,{minutes:op.minutes,distance:op.distance,unit:op.unit,feeling:op.feeling});
    list.unshift(entry);
   }else{
    const matches=list.map((x,i)=>String(x.id)===op.id&&x.id!==null&&x.id!==undefined?i:-1).filter(i=>i>=0);
    check(matches.length===1,'stale');
    const i=matches[0];
    if(op.action==='delete')list.splice(i,1);
    else{check(op.type==='🏃 Träning'&&list[i].type===op.type,'invalid-operation');list[i]={...list[i],text:op.text,minutes:op.minutes,distance:op.distance,unit:op.unit,feeling:op.feeling}}
   }
   const record={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[key]:JSON.stringify(list)}};
   return {record,result:token(record),write:true};
  });
 }
 function mutateSleep(command,expected){
  const op=copy(command),t=copy(expected),key='malix-sleep-reflection-v1';
  const localDay=d=>{const x=new Date(d);return Number.isNaN(x.getTime())?'':x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
  check(['add','delete'].includes(op.action)&&t?.key===key,'invalid-operation');
  if(op.action==='add'){
   check(['','Utvilad','Okej','Trött','Väldigt trött'].includes(op.wake)&&['','Lugn','Orolig','Vaknade flera gånger','Svårt att somna','Vet inte'].includes(op.night)&&['','Ja','Lite grann','Nej'].includes(op.dream),'invalid-operation');
   check(['body','dreamText','need'].every(k=>typeof op[k]==='string'),'invalid-operation');
  }else check(Number.isInteger(op.index)&&op.index>=0&&op.index<7,'invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);
   if(op.action==='delete')expectedKey(r,t,key);
   else check(t.owner===r.owner&&t.version?.owner===r.owner&&t.version?.session===r.session&&t.version?.epoch===r.epoch,'stale');
   const raw=value(r.raw,key),list=raw===null?[]:JSON.parse(raw);
   check(Array.isArray(list)&&list.every(obj),'invalid-shape');
   if(op.action==='add'){
    const now=new Date(),date=now.toISOString(),day=localDay(now);
    check(!list.some(x=>localDay(x.date)===day),'duplicate-sleep-day','Dagens morgonreflektion är redan sparad. Ta bort den nedan om du vill göra om den.');
    list.unshift({date,wake:op.wake,night:op.night,dream:op.dream,body:op.body,dreamText:op.dreamText,need:op.need});
   }else{check(op.index<list.length,'stale');list.splice(op.index,1)}
   const record={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[key]:JSON.stringify(list)}};
   return {record,result:token(record),write:true};
  });
 }
 function adjustWater(date,delta){
  check(dateOK(date)&&Number.isSafeInteger(delta)&&(delta>0||delta===-200),'invalid-operation');
  const start=token(ensure());
  return run('readwrite',(r,s)=>{
   authorized(r,s);check(start.epoch===r.epoch&&start.owner===r.owner&&start.session===r.session,'stale');
   const data=parse(r.raw,WATER,{}),previous=own(data,date)?data[date]:0;
   check(Number.isSafeInteger(previous)&&previous>=0,'invalid-amount');
   const amount=Math.max(0,previous+delta);check(Number.isSafeInteger(amount),'invalid-amount');
   data[date]=amount;
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[WATER]:JSON.stringify(data)}};
   return {record:next,result:amount,write:true};
  });
 }
 function saveReflectionSnapshot(group,period,data,expected){
  const item=copy(data),t=copy(expected);
  check(obj(item)&&typeof period==='string'&&(
    group==='weeks'&&dateOK(period)&&item.periodStart===period||
    group==='months'&&dateOK(period+'-01')&&item.period===period
  ),'invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,SNAPSHOTS);
   const all=parse(r.raw,SNAPSHOTS,{weeks:{},months:{}});
   check(Object.keys(all).every(k=>k==='weeks'||k==='months')&&
     [all.weeks,all.months].every(map=>obj(map)&&Object.values(map).every(obj)),'invalid-shape');
   all[group][period]=item;
   const encoded=JSON.stringify(all);
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[SNAPSHOTS]:encoded}};
   return {record:next,result:JSON.parse(encoded)[group][period],write:true};
  });
 }
 function saveMonthDirection(period,fields,expected){
  const values=copy(fields),t=copy(expected),keys=['keep','less','more','try'];
  check(dateOK(period+'-01')&&obj(values)&&Object.keys(values).length===4&&keys.every(k=>typeof values[k]==='string'),'invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,DIRECTION);
   const all=parse(r.raw,DIRECTION,{});check(!own(all,period)||obj(all[period]),'invalid-shape');
   all[period]={...all[period],...values,savedAt:new Date().toISOString()};
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[DIRECTION]:JSON.stringify(all)}};
   return {record:next,result:token(next),write:true};
  });
 }
 function setFoodPreferences(values,expected){
  const v=copy(values),t=copy(expected);check(obj(v)&&Object.keys(v).length===2&&typeof v.glutenFree==='boolean'&&typeof v.lactoseFree==='boolean','invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,PREF);const prior=parse(r.raw,PREF,{});
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[PREF]:JSON.stringify({...prior,...v})}};
   return {record:next,result:token(next),write:true};
  });
 }
 function uniqueRows(rows){const ids=new Set();for(const x of rows){check(typeof x.id==='string'&&x.id&&!ids.has(x.id),'invalid-id');ids.add(x.id)}return rows}
 const sameData=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function unchangedFields(old,next,mutable){
  for(const [k,v] of Object.entries(old))if(!mutable.includes(k))check(own(next,k)&&sameData(next[k],v),'unknown-field');
  for(const [k,v] of Object.entries(next))if(!mutable.includes(k))check(own(old,k)&&sameData(old[k],v),'unknown-field');
 }
 async function mutateWeekPlan(operation,expected){
  const op=copy(operation),t=copy(expected);check(obj(op)&&['add','edit','delete'].includes(op.action)&&typeof op.id==='string'&&op.id,'invalid-operation');
  const needsPlus=op.action!=='delete'&&op.row?.kind==='leftover';
  const verified=needsPlus?await refreshFoodPlan?.():null;
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,WEEK);
   if(needsPlus)check(verified?.foodPlan==='plus'&&s.foodPlan==='plus'&&session()?.foodPlan==='plus'&&sameAccount(verified,r),'food-entitlement');
   const rows=uniqueRows(parse(r.raw,WEEK,[])),i=rows.findIndex(x=>x.id===op.id);
   check(op.action==='add'?i===-1:i>=0,'invalid-id');
   if(op.action==='delete')rows.splice(i,1);
   else{
    const x=op.row;check(obj(x)&&x.id===op.id&&dateOK(x.date)&&mealTypes.includes(x.meal)&&['text','recipe','leftover'].includes(x.kind)&&typeof x.name==='string'&&x.name.trim(),'invalid-plan');
    const mutable=['date','meal','kind','name','recipeId','servings','stockId'];
    if(i>=0)unchangedFields(rows[i],x,mutable);else check(Object.keys(x).every(k=>k==='id'||mutable.includes(k)),'invalid-plan');
    if(x.kind==='recipe'){
     check(typeof x.recipeId==='string'&&x.recipeId&&!own(x,'stockId')&&(x.servings===null||Number.isSafeInteger(x.servings)&&x.servings>0),'invalid-plan');
     const ownRecipe=parse(r.raw,OWN_RECIPE,[]).find(y=>y.id===x.recipeId);
     const recipe=ownRecipe||(!x.recipeId.startsWith('user-recipe-')&&window.MalixRecipeCookedActions?.resolveRecipe(x.recipeId));
     check(recipe&&recipe.name===x.name,'missing-recipe');
    }else if(x.kind==='leftover'){
     const kitchen=parse(r.raw,KITCHEN,{}),stock=(kitchen.stock||[]).find(y=>String(y.id)===x.stockId&&['leftover','prepared'].includes(y.kind));
     check(stock&&stock.item===x.name&&!own(x,'recipeId')&&!own(x,'servings'),'missing-stock');
    }else check(!['recipeId','servings','stockId'].some(k=>own(x,k)),'invalid-plan');
    if(i>=0)rows[i]=x;else rows.push(x);
   }
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[WEEK]:JSON.stringify(rows)}};
   return {record:next,result:token(next),write:true};
  });
 }
 async function mutateUserRecipe(operation,expected){
  const op=copy(operation),t=copy(expected);check(obj(op)&&['add','edit','delete','nutrition'].includes(op.action)&&typeof op.id==='string'&&op.id,'invalid-operation');
  const nutrition=op.action==='nutrition',verified=nutrition?await refreshFoodPlan?.():null;
  return run('readwrite',(r,s)=>{
   authorized(r,s);expectedKey(r,t,OWN_RECIPE);
   if(nutrition)check(verified?.foodPlan==='plus'&&s.foodPlan==='plus'&&session()?.foodPlan==='plus'&&sameAccount(verified,r),'food-entitlement');
   const rows=uniqueRows(parse(r.raw,OWN_RECIPE,[])),i=rows.findIndex(x=>x.id===op.id);
   check(op.action==='add'?i===-1:i>=0,'invalid-id');
   if(op.action==='delete')rows.splice(i,1);
   else{
    const x=op.recipe,validation=window.MalixRecipeSchema?.validateRecipe(x);
    check(obj(x)&&x.id===op.id&&validation?.status!=='INVALID'&&validation?.persistenceEligibility==='PRODUCTION_ALLOWED','invalid-recipe');
    if(i>=0){
     const prior=rows[i];
     if(nutrition){
      unchangedFields(prior,x,['ingredients','updatedAt']);
      check(Array.isArray(prior.ingredients)&&Array.isArray(x.ingredients)&&x.ingredients.length===prior.ingredients.length&&Number.isInteger(op.index)&&op.index>=0&&op.index<x.ingredients.length,'invalid-ingredient');
      for(let j=0;j<x.ingredients.length;j++){
       if(j===op.index)unchangedFields(prior.ingredients[j],x.ingredients[j],['nutritionRef','nutritionGrams']);
       else check(sameData(prior.ingredients[j],x.ingredients[j]),'invalid-ingredient');
      }
     }else unchangedFields(prior,x,['schemaVersion','name','language','tags','ingredients','steps','servings','updatedAt',...(!own(prior,'createdAt')?['createdAt']:[])]);
     rows[i]=x;
    }else{
     check(x.id.startsWith('user-recipe-')&&x.source?.kind==='user-created','invalid-recipe');rows.unshift(x);
    }
   }
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[OWN_RECIPE]:JSON.stringify(rows)}};
   return {record:next,result:token(next),write:true};
  });
 }
 function foodPlan(){return ensure().owner===session()?.owner?session()?.foodPlan:null}
 function saveFoodReflection(d,fields,remove,expected){
  const t=copy(expected),v=copy(fields);check(dateOK(d)&&typeof remove==='boolean'&&obj(v)&&Object.keys(v).length===foodFields.length&&foodFields.every(k=>typeof v[k]==='string'),'invalid-operation');
  return run('readwrite',(r,s)=>{
   authorized(r,s);foodExpected(r,t,DAY,d);
   const days=parse(r.raw,DAY,{}),day={...(days[d]||{})},old=day.foodReflection;
   check(old===undefined||obj(old),'invalid-shape');
   if(remove)delete day.foodReflection;else day.foodReflection={...old,...v};
   days[d]=day;
   const next={...r,revision:r.revision+1,dirty:true,raw:{...r.raw,[DAY]:JSON.stringify(days)}};
   return {record:next,result:token(next),write:true};
  });
 }
 function report(e,target){const el=typeof target==='string'?document.querySelector(target):target;if(el)el.textContent=e?.message||message;else window.alert(e?.message||message)}
 function writeDay(k,v,t,dependencies,date,lockPolicy){
  requireCurrent(t);check(t.key===k&&shapes[k]?.(v),'invalid-change');
  for(const d of dependencies)requireCurrent(d);
  return commit({version:t.version,expected:[t,...dependencies.filter(d=>d.key!==k)].map(d=>[d.key,d.raw]),changes:[[k,JSON.stringify(v)]],date,lockPolicy});
 }
 const api=Object.freeze({bootstrap,refresh,resumeVerified,reviewMissingOriginal,acceptMissingOriginal,prepareVerified,syncView,receiveRecovery,settleSync,recordConflict,listConflicts,restoreConflictCopy,recoveryCopies,lifecycleView,beginLifecycle,releaseClean,clearDeleted,invalidate(){projection=null},get,capture,captureMany,current,requireCurrent,read,token:v=>versions.get(v),commit,writeDay,adjustWater,mutateCompass,mutatePresence,mutateCare,mutateSleep,saveCleaning,saveMonthDirection,saveReflectionSnapshot,toggleRecipeFavorite,mutateMeal,registerFoodOperation,saveFoodReflection,saveManualKitchen,mutateWeekPlan,mutateUserRecipe,mutateFreeShopping,mutateLegacyInventory,logRecipeMeal,setFoodDayLock,foodOwnDateLocked,normalizeLegacyKitchenNames,setFoodPreferences,foodPlan,foodDateLocked,report,owner:()=>{const s=session();return ownerOK(s)?s.owner:null},sessionIdentity:()=>{const s=session();return ownerOK(s)?s.owner+':'+s.session:null},ready:()=>{try{ensure();return true}catch{return false}},snapshot:()=>copy(ensure().raw),version:()=>token(ensure()),close(){closed=true;projection=null;channel?.close();db?.close();db=null}});
 let readGeneration=0;
 const refreshVisible=()=>{if(closed||!ownerOK(session()))return;const generation=++readGeneration;refresh().then(()=>{if(generation===readGeneration)document.dispatchEvent(new CustomEvent('malix-transactional-updated'))}).catch(()=>{if(generation===readGeneration){projection=null;document.dispatchEvent(new CustomEvent('malix-transactional-updated'))}})};
 if(channel)channel.onmessage=refreshVisible;
 window.addEventListener('focus',refreshVisible);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshVisible()});
 return api;
}
// Explicit integration mount only, disallowed alongside the ordinary legacy
// cloud/app initialization. No production boot/config activates it.
function mountForIntegration(options){
 check(['127.0.0.1','localhost','[::1]'].includes(location.hostname)&&!window.MALIX_CLOUD&&!window.malixFoodStorage&&!window.malixActiveStorage,'integration-only');
 // The test runner must supply data through bootstrap from a verified fixture;
 // it must not leave a second active localStorage copy.
 if(options.profileMigration===true)check(location.hostname==='127.0.0.1'&&window.MALIX_TRANSACTIONAL_TEST?.profileMigration===true,'integration-only');
 else for(let i=0;i<localStorage.length;i++)check(!keyOK(localStorage.key(i)),'legacy-active');
 const api=create(options);Object.defineProperty(window,'malixActiveStorage',{value:api,writable:false,configurable:false});return api;
}
window.MalixTransactionalStorage=Object.freeze({mountForIntegration});
})();

