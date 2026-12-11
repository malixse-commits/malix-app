// 2K.3a: verify restored synthetic data through actual local Supabase Auth and PostgREST.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const api=new URL(process.env.API_URL||'invalid');
assert.equal(api.origin,'http://127.0.0.1:54321');
assert.equal(api.pathname,'/');
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY;
const admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;
assert.ok(anon&&admin&&anon!==admin);
let f;
async function req(endpoint,{key=anon,token=key,method='GET',body}={}){
 const u=new URL(endpoint,api.origin);assert.equal(u.origin,api.origin);
 return fetch(u,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});
}
async function json(r){assert.ok(r.ok,'HTTP operation failed');return r.json()}
async function login(email){return json(await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password:f.password}}))}
async function row(id,access){const data=await json(await req('/rest/v1/user_app_state?user_id=eq.'+id+'&select=state,updated_at',{token:access}));return data[0]||null}
async function run(){
 if(process.argv[2]==='seed'){
  const {randomUUID}=require('node:crypto');
  const tag=randomUUID(),password='Synthetic-'+tag,emails=['a-'+tag+'@example.invalid','b-'+tag+'@example.invalid'],ids=[],states=[];
  f={password,emails,ids,states};
  for(let n=0;n<2;n++){
   const u=await json(await req('/auth/v1/admin/users',{key:admin,method:'POST',body:{email:emails[n],password,email_confirm:true}}));
   ids.push(u.id);
   const session=await login(emails[n]);
   const state={'malix-2k3b-test':JSON.stringify({entry:n,marker:'synthetic'})};
   assert.ok((await req('/rest/v1/user_app_state',{token:session.access_token,method:'POST',body:{user_id:u.id,state}})).ok);
   states.push(await row(u.id,session.access_token));
  }
  fs.writeFileSync(process.env.MALIX_FIXTURE,JSON.stringify(f),{mode:0o600});
  assert.ok((await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:f.ids[0],valid_until:null}})).ok);
  console.log('PASS synthetic active entitlement created');return;
 }
 assert.equal(process.argv[2],'verify');
 f=JSON.parse(fs.readFileSync(process.env.MALIX_FIXTURE,'utf8'));
 const sessions=await Promise.all(f.emails.map(login));
 for(let n=0;n<2;n++){
  assert.equal(sessions[n].user.id,f.ids[n]);
  assert.deepEqual(await row(f.ids[n],sessions[n].access_token),f.states[n]);
  assert.equal(await row(f.ids[1-n],sessions[n].access_token),null);
 }
 console.log('PASS both original account identities, credentials, registrations and timestamps restored');
 const [a,b]=sessions.map(x=>x.access_token);
 const stateA=await row(f.ids[0],a);
 const foreign=await req('/rest/v1/user_app_state?user_id=eq.'+f.ids[0],{token:b,method:'PATCH',body:{state:{'malix-test':'forbidden'}}});
 assert.ok(foreign.ok||foreign.status===403);
 assert.deepEqual(await row(f.ids[0],a),stateA);
 const ent=await json(await req('/rest/v1/user_plus_entitlements?select=user_id,valid_until',{token:a}));
 assert.deepEqual(ent,[{user_id:f.ids[0],valid_until:null}]);
 assert.deepEqual(await json(await req('/rest/v1/user_plus_entitlements?select=user_id,valid_until',{token:b})),[]);
 const denied=await req('/rest/v1/user_plus_entitlements',{token:b,method:'POST',body:{user_id:f.ids[1],valid_until:null}});
 assert.ok(!denied.ok);
 console.log('PASS restored account isolation and entitlement restrictions');
 const newer={...stateA.state,'malix-2k3a-after-backup':'synthetic-newer'};
 assert.ok((await req('/rest/v1/user_app_state?user_id=eq.'+f.ids[0],{token:a,method:'PATCH',body:{state:newer}})).ok);
 const saved=await row(f.ids[0],a);
 assert.deepEqual(saved.state,newer);
 assert.ok(Date.parse(saved.updated_at)>Date.parse(stateA.updated_at));
 console.log('PASS restored database accepts new authenticated registration; no second data restore attempted');
}
run().catch(()=>{console.error('FAIL local synthetic database verification');process.exitCode=1});
