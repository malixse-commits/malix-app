// Adapted from missing-review-gateway-p2-r1.cjs at f4b0082; decision logic retained, transport injected.
// P2-R1 only: no mutation operations or general state read.
'use strict';
const {createHash}=require('node:crypto');
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
const hash=v=>createHash('sha256').update(stable(v)).digest('hex');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const raw=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.entries(x).every(([k,v])=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1'&&typeof v==='string'&&(()=>{try{JSON.parse(v);return true}catch{return false}})());
const fail=(code,status=409)=>Object.assign(Error(code),{code,status});
const need=(v,code,status)=>{if(!v)throw fail(code,status)};
function gateway({identity,snapshot}){
 async function dispatch(token,c){
  const id=await identity(token);
  need(['review','check'].includes(c.action),'review-only',403);
  const allowed=c.action==='review'?['action','owner','attempt','marker']:['action','owner','attempt','marker','stamp'];
  need(Object.keys(c).length===allowed.length&&Object.keys(c).every(k=>allowed.includes(k))&&c.owner===id.owner&&uuid(c.attempt)&&digest(c.marker),'unverified',403);
  const s=await snapshot(token,id);
  need(s.ok&&s.owner===id.owner&&s.session===id.session&&uuid(s.attempt)&&raw(s.legacyBase)&&raw(s.remote),'unverified');
  const expected=hash({owner:id.owner,marker:id.owner,journal:null,raw:s.legacyBase,base:s.legacyBase,version:s.legacyVersion});
  need(c.attempt===s.attempt&&c.marker===expected,'unverified');
  const stamp=hash({...s,marker:expected});
  if(c.action==='check'){need(c.stamp===stamp,'changed');return {ok:true,stamp}}
  return {ok:true,stamp,owner:s.owner,session:s.session,attempt:s.attempt,legacyVersion:s.legacyVersion,activatedVersion:s.activatedVersion,legacyBase:s.legacyBase,remote:s.remote,version:s.version};
 }
 return {dispatch};
}
module.exports={gateway,hash};

