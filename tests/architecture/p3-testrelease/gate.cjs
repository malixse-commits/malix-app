// Adapted from readiness-gateway-p1-r2.cjs at f4b0082; decision logic retained, transport injected.
// P1-R2-GATE: isolated, read-only snapshot + volatile review decisions.
'use strict';
const {createHash,randomUUID}=require('node:crypto');
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
const hash=v=>createHash('sha256').update(stable(v)).digest('hex');
const eq=(a,b)=>stable(a)===stable(b);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fail=(code,status=409)=>Object.assign(Error(code),{code,status});
const need=(v,code,status)=>{if(!v)throw fail(code,status)};
const generation='idb-4b-p1-r2-gate-v1',ttl=60000;
const states={unreviewed:'EJ GRANSKAD',waiting:'AVVAKTAR ANVÄNDARE',source:'VÄNTAR PÅ KÄLLA',blocked:'BLOCKERAD',ready:'REDO FÖR SEPARAT AKTIVERINGSBESLUT'};
function gateway({identity,snapshot}){
 const records=new Map();
 function evaluate(s,e){
  if(!e||e.generation!==generation||e.owner!==s.owner||!digest(e.digest)||e.clean!==true)return [states.blocked,'local-evidence'];
  if(s.phase!=='legacy'||s.newVersion!==null||typeof s.version!=='string'||!s.raw)return [states.blocked,'server-phase'];
  if(s.complete!==true||!Array.isArray(s.sources)||!s.sources.length)return [states.blocked,'inventory-incomplete'];
  const ids=new Set();
  for(const x of s.sources){
   if(!x||!uuid(x.id)||ids.has(x.id)||x.owner!==s.owner)return [states.blocked,'inventory-invalid'];
   ids.add(x.id);
  }
  if(s.sources.some(x=>x.reachable===false))return [states.source,'source-offline'];
  if(s.sources.some(x=>x.reachable!==true||x.checked!==true||x.dirty!==false||x.conflict!==false||x.preserved!==true||!digest(x.digest)||x.version!==s.version||!eq(x.raw,s.raw)))return [states.blocked,'source-unverified'];
  if(!s.sources.some(x=>x.digest===e.digest))return [states.blocked,'current-source-unverified'];
  return [states.waiting,'verified-fixture'];
 }
 function envelope(s,e){return hash({generation,owner:s.owner,session:s.session,phase:s.phase,version:s.version,newVersion:s.newVersion,raw:s.raw,complete:s.complete,sources:s.sources,e})}
 function reply(status,reason,extra={}){return {ok:true,status,reason,activationAllowed:false,...extra}}
 async function dispatch(token,c){
  const id=await identity(token);
  // There is no migration command handler even for a READY session.
  need(['gate-status','gate-review','gate-decision','gate-check'].includes(c.action),'gate-non-activating',403);
  const fields={ 'gate-status':[], 'gate-review':['evidence'], 'gate-decision':['evidence','review','choice'], 'gate-check':['evidence','review']};
  need(Object.keys(c).every(k=>k==='action'||fields[c.action].includes(k)),'invalid-action',400);
  const s=await snapshot(token,id),key=id.owner+':'+id.session;
  need(s.ok&&s.owner===id.owner&&s.session===id.session,'session',401);
  for(const [k,v] of records)if(v.until<=Date.now())records.delete(k);
  if(c.action==='gate-status')return reply(states.unreviewed,'review-required');
  const e=c.evidence;
  need(e&&Object.keys(e).length===4&&['owner','generation','digest','clean'].every(k=>Object.hasOwn(e,k))&&e.owner===id.owner,'foreign-evidence',403);
  const [status,reason]=evaluate(s,e),stamp=envelope(s,e);
  const summary=status===states.waiting?{verifiedSources:s.sources.length,serverVersion:s.version}:null;
  if(c.action==='gate-review'){
   const review=randomUUID();records.set(key,{review,stamp,status,reason,until:Date.now()+ttl});
   return reply(status,reason,{review,summary});
  }
  const old=records.get(key);
  if(!old||old.review!==c.review||old.stamp!==stamp){records.delete(key);return reply(states.blocked,'review-changed')}
  if(c.action==='gate-decision'){
   need(['approve','decline'].includes(c.choice),'invalid-choice',400);
   if(c.choice==='decline'){old.status=states.waiting;old.reason='declined';return reply(old.status,old.reason,{review:old.review})}
   if(old.reason==='declined')return reply(states.waiting,'new-review-required',{review:old.review});
   if(status!==states.waiting)return reply(status,reason,{review:old.review});
   old.status=states.ready;old.reason='approved-fixture';
  }
  return reply(old.status,old.reason,{review:old.review,summary});
 }
 return {dispatch};
}
module.exports={gateway,stable,hash};

