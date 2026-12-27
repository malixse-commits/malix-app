// P2-R1 only: no mutation operations or general state read.
'use strict';
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
const hash=v=>createHash('sha256').update(stable(v)).digest('hex');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const raw=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.entries(x).every(([k,v])=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1'&&typeof v==='string'&&(()=>{try{JSON.parse(v);return true}catch{return false}})());
const fail=(code,status=409)=>Object.assign(Error(code),{code,status});
const need=(v,code,status)=>{if(!v)throw fail(code,status)};
function gateway({api,anon,db}){
 const endpoint=new URL(api),dsn=new URL(db);
 need(endpoint.href==='http://127.0.0.1:54321/'&&['postgresql:','postgres:'].includes(dsn.protocol)&&['127.0.0.1','localhost'].includes(dsn.hostname)&&dsn.port==='54322'&&dsn.pathname==='/postgres'&&!dsn.search&&!dsn.hash&&dsn.username==='malix_p2_review_reader'&&dsn.password,'local-only');
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));env.PGCONNECT_TIMEOUT='5';
 async function identity(token){
  const r=await fetch(api+'/auth/v1/user',{headers:{apikey:anon,Authorization:'Bearer '+token},redirect:'error'});need(r.ok,'authentication',401);
  const u=await r.json();let c;try{c=JSON.parse(Buffer.from(token.split('.')[1],'base64url'))}catch{throw fail('authentication',401)}
  need(uuid(u.id)&&u.email_confirmed_at&&c.sub===u.id&&uuid(c.session_id)&&Number.isSafeInteger(c.exp)&&c.exp>Math.floor(Date.now()/1000),'authentication',401);
  return {owner:u.id,session:c.session_id,exp:c.exp};
 }
 function snapshot(id){
  const r=spawnSync('psql',[db,'-XAt','-v','ON_ERROR_STOP=1','-c',"select malix_p2_review.snapshot('"+id.owner+"'::uuid,'"+id.session+"'::uuid,"+id.exp+")"],{encoding:'utf8',env,timeout:30000,maxBuffer:24*1024*1024});
  need(r.status===0,'database-command');let s;try{s=JSON.parse(r.stdout.trim())}catch{throw fail('database-response')}
  need(s.ok,s.code==='session'?'session':'unverified',s.code==='session'?401:409);
  need(s.owner===id.owner&&s.session===id.session&&uuid(s.attempt)&&raw(s.legacyBase)&&raw(s.remote),'unverified');
  return s;
 }
 async function dispatch(token,c){
  const id=await identity(token);
  need(['review','check'].includes(c.action),'review-only',403);
  const allowed=c.action==='review'?['action','owner','attempt','marker']:['action','owner','attempt','marker','stamp'];
  need(Object.keys(c).length===allowed.length&&Object.keys(c).every(k=>allowed.includes(k))&&c.owner===id.owner&&uuid(c.attempt)&&digest(c.marker),'unverified',403);
  const s=snapshot(id);
  const expected=hash({owner:id.owner,marker:id.owner,journal:null,raw:s.legacyBase,base:s.legacyBase,version:s.legacyVersion});
  need(c.attempt===s.attempt&&c.marker===expected,'unverified');
  const stamp=hash({...s,marker:expected});
  if(c.action==='check'){need(c.stamp===stamp,'changed');return {ok:true,stamp}}
  return {ok:true,stamp,owner:s.owner,session:s.session,attempt:s.attempt,legacyVersion:s.legacyVersion,activatedVersion:s.activatedVersion,legacyBase:s.legacyBase,remote:s.remote,version:s.version};
 }
 return {dispatch};
}
module.exports={gateway,hash};
