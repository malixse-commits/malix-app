// P1-R2-GATE: isolated, read-only snapshot + volatile review decisions.
'use strict';
const {spawnSync}=require('node:child_process'),{createHash,randomUUID}=require('node:crypto');
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
const hash=v=>createHash('sha256').update(stable(v)).digest('hex');
const eq=(a,b)=>stable(a)===stable(b);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fail=(code,status=409)=>Object.assign(Error(code),{code,status});
const need=(v,code,status)=>{if(!v)throw fail(code,status)};
const generation='idb-4b-p1-r2-gate-v1',ttl=60000;
const states={unreviewed:'EJ GRANSKAD',waiting:'AVVAKTAR ANVÄNDARE',source:'VÄNTAR PÅ KÄLLA',blocked:'BLOCKERAD',ready:'REDO FÖR SEPARAT AKTIVERINGSBESLUT'};
function gateway({api,anon,db}){
 const endpoint=new URL(api),dsn=new URL(db);
 need(endpoint.href==='http://127.0.0.1:54321/'&&['postgresql:','postgres:'].includes(dsn.protocol)&&['127.0.0.1','localhost'].includes(dsn.hostname)&&dsn.port==='54322'&&dsn.pathname==='/postgres'&&!dsn.search&&!dsn.hash&&dsn.username==='malix_p1_gate_reader'&&dsn.password,'local-only');
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));env.PGCONNECT_TIMEOUT='5';
 const records=new Map();
 async function identity(token){
  const r=await fetch(api+'/auth/v1/user',{headers:{apikey:anon,Authorization:'Bearer '+token},redirect:'error'});need(r.ok,'authentication',401);
  const u=await r.json();let c;try{c=JSON.parse(Buffer.from(token.split('.')[1],'base64url'))}catch{throw fail('authentication',401)}
  need(uuid(u.id)&&u.email_confirmed_at&&c.sub===u.id&&uuid(c.session_id)&&Number.isSafeInteger(c.exp)&&c.exp>Math.floor(Date.now()/1000),'authentication',401);
  return {owner:u.id,session:c.session_id,exp:c.exp};
 }
 function snapshot(id){
  const r=spawnSync('psql',[db,'-XAt','-v','ON_ERROR_STOP=1','-c',"select malix_p1_gate.snapshot('"+id.owner+"'::uuid,'"+id.session+"'::uuid,"+id.exp+")"],{encoding:'utf8',env,timeout:30000,maxBuffer:24*1024*1024});
  need(r.status===0,'database-command');let s;try{s=JSON.parse(r.stdout.trim())}catch{throw fail('database-response')}
  need(s.ok&&s.owner===id.owner&&s.session===id.session,'session',401);return s;
 }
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
  const s=snapshot(id),key=id.owner+':'+id.session;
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
