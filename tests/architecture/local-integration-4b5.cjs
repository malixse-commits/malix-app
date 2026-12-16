// 4B.5: test-only server integration. All HTTP/database endpoints must be loopback.
// Real Supabase auth/RLS, actual legacy app and isolated IndexedDB prototype.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {randomUUID,createHmac}=require('node:crypto'),{spawnSync}=require('node:child_process');
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const api=new URL(process.env.API_URL||'invalid'),db=new URL(process.env.DB_URL||'invalid');
assert.equal(api.origin,'http://127.0.0.1:54321');assert.ok(['127.0.0.1','localhost'].includes(db.hostname));assert.equal(db.port,'54322');
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;assert.ok(anon&&admin&&anon!==admin);
const root=path.resolve(__dirname,'../..'),sdk=fs.readFileSync(process.env.MALIX_TEST_SDK),prototype=fs.readFileSync(path.join(__dirname,'idb-prototype-4b4.js'));
const cloud=fs.readFileSync(path.join(root,'cloud-sync.js'),'utf8'),policy=cloud.slice(cloud.indexOf('  const V1_KEY_MODE='),cloud.indexOf('  async function fingerprint('));assert.ok(policy.length>1000);
const merge=new Function(policy+';return mergeSnapshotsV1')();
const tag=randomUUID(),password='Synthetic-only-'+tag,emails=['a-'+tag+'@example.invalid','b-'+tag+'@example.invalid'],TIME='malix-my-time-v1',DAY='malix-my-day-v1',date='2026-10-03';
const event=id=>({id,type:'event',date,title:'synthetic '+id,start:'09:00',end:'10:00',color:'green'});
const original={[TIME]:JSON.stringify([event('initial')]),[DAY]:JSON.stringify({[date]:{good:'original',unknown:7}}),'malix-future-test':' {invalid json'};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp'};
const oldServer=http.createServer((req,res)=>{try{
 const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);res.setHeader('Cache-Control','no-store');
 if(name==='/cloud-config.js'){res.setHeader('Content-Type',mime['.js']);return res.end('window.MALIX_CLOUD='+JSON.stringify({url:api.origin,anonKey:anon})+';')}
 const f=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!f.startsWith(root+path.sep)||name.split('/').some(v=>v.startsWith('.'))||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
}catch{res.writeHead(400);res.end()}});
const newServer=http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');
 if(req.url==='/prototype.js'){res.setHeader('Content-Type',mime['.js']);return res.end(prototype)}
 if(req.url==='/policy.js'){res.setHeader('Content-Type',mime['.js']);return res.end('(()=>{'+policy+';window.syntheticMergePolicy=mergeSnapshotsV1})()')}
 if(req.url==='/sdk.js'){res.setHeader('Content-Type',mime['.js']);return res.end(sdk)}
 res.setHeader('Content-Type',mime['.html']);res.end('<!doctype html><meta charset="utf-8"><title>4B5 isolated integration</title><script src="/sdk.js"></script><script src="/prototype.js"></script><script src="/policy.js"></script>')});
async function req(endpoint,{key=anon,token=key,method='GET',body,prefer}={}){
 const u=new URL(endpoint,api.origin);assert.equal(u.origin,api.origin);
 return fetch(u,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});
}
async function json(r,label){assert.ok(r.ok,label+' HTTP '+r.status);return r.json()}
async function create(email){return (await json(await req('/auth/v1/admin/users',{key:admin,method:'POST',body:{email,password,email_confirm:true}}),'create local user')).id}
async function loginToken(email){return (await json(await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),'local sign-in')).access_token}
async function row(table,id,token){const r=await json(await req('/rest/v1/'+table+'?user_id=eq.'+id+'&select=state,updated_at',{token}),'read row');return r[0]||null}
async function write(table,id,token,data,at){const url='/rest/v1/'+table+(at?'?user_id=eq.'+id+'&updated_at=eq.'+encodeURIComponent(at):'')+(at?'&':'?')+'select=state,updated_at';return req(url,{token,method:at?'PATCH':'POST',body:at?{state:data}:{user_id:id,state:data},prefer:'return=representation'})}
let browser,oldOrigin,newOrigin;
const listen=s=>new Promise((resolve,reject)=>s.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+s.address().port)).once('error',reject));
async function context(){const c=await browser.newContext({serviceWorkers:'block'});await c.route('**/*',async r=>{const u=new URL(r.request().url());if(u.href==='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2')return r.fulfill({status:200,contentType:mime['.js'],body:sdk});if([api.origin,oldOrigin,newOrigin].includes(u.origin))return r.continue();return r.abort()});return c}
const pass=s=>console.log('PASS 4B5 '+s);
const sameRaw=(a,b)=>assert.deepEqual(a,b);
async function oldLogin(p,email){await p.goto(oldOrigin);await expect(p.locator('#malixAuthGate')).toBeVisible();await p.locator('[data-gate-email]').fill(email);await p.locator('[data-gate-password]').fill(password);await p.locator('[data-gate-signin]').click();await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});await p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000})}
const rawOld=p=>p.evaluate(()=>Object.fromEntries(Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1').map(k=>[k,localStorage.getItem(k)])));
async function setupNew(p,email,id,raw,name){
 await p.goto(newOrigin);return p.evaluate(async ({api,anon,email,password,id,raw,name})=>{
  window.client=supabase.createClient(api,anon,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;
  const checked=await client.auth.getUser(data.session.access_token);if(checked.error||checked.data.user.id!==id)throw Error('real auth failed');
  const claims=JSON.parse(atob(data.session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  window.proof={owner:'synthetic-'+id,session:claims.session_id,verified:true};if(!proof.session)throw Error('missing session id');
  window.realOwner=id;window.actualToken=data.session.access_token;window.store=Malix4B4Synthetic.factory({name,mergePolicy:syntheticMergePolicy});
  // Explicit fixture import after authenticated export from a DIFFERENT origin.
  // Never claim that it proves old writers have stopped.
  for(const [k,v] of Object.entries(raw))localStorage.setItem(k,v);
  localStorage.setItem('malixLocalOwnerV1',proof.owner);
  const migrated=await store.migrate(proof,{quiescent:true});
  // The new origin has no old app scripts. Original source remains on old origin.
  // Remove temporary import transport bytes after exact verification.
  if(Object.keys(raw).some(k=>migrated.raw[k]!==raw[k]))throw Error('import mismatch');
  for(const k of Object.keys(raw))localStorage.removeItem(k);localStorage.removeItem('malixLocalOwnerV1');
  return migrated;
 },{api:api.origin,anon,email,password,id,raw,name});
}
const localRead=p=>p.evaluate(()=>store.read(proof));
const change=(p,t,id)=>p.evaluate(({t,id,date})=>store.mutate(proof,t,[{kind:'time-add',date,id,title:id,start:'10:00',end:'11:00',color:'green'}]),{t,id,date});
const expectReject=async(p,fn,arg,code)=>{const r=await p.evaluate(async({fn,arg})=>{try{await window.store[fn](...arg);return null}catch(e){return e.code||e.name}},{fn,arg});assert.equal(r,code)};
async function acknowledge(p,t,r){return p.evaluate(({t,r})=>store.acknowledge(proof,t,{owner:proof.owner,version:r.updated_at,raw:r.state}),{t,r})}
async function run(){
 oldOrigin=await listen(oldServer);newOrigin=await listen(newServer);browser=await chromium.launch();
 const aId=await create(emails[0]),bId=await create(emails[1]),aToken=await loginToken(emails[0]),bToken=await loginToken(emails[1]);
 const seed=await json(await write('user_app_state',aId,aToken,original),'seed legacy row');assert.equal(seed.length,1);
 const old=await context(),oldTab=await old.newPage();await oldLogin(oldTab,emails[0]);
 assert.equal((await rawOld(oldTab))[TIME],original[TIME]);
 // A genuinely older loaded app can keep writing while offline.
 await old.setOffline(true);
 await oldTab.evaluate(({TIME,record})=>{const rows=JSON.parse(localStorage.getItem(TIME));rows.push(record);localStorage.setItem(TIME,JSON.stringify(rows))},{TIME,record:event('offline-old')});
 const exported=await rawOld(oldTab);assert.ok(JSON.parse(exported[TIME]).some(x=>x.id==='offline-old'));pass('real legacy app offline write and export preserved');
 // Server-side fence, no client-provided version header. Local postgres only.
 const q=spawnSync('psql',[process.env.DB_URL,'-v','ON_ERROR_STOP=1','-c','REVOKE INSERT, UPDATE, DELETE ON public.user_app_state FROM PUBLIC, anon, authenticated;'],{encoding:'utf8'});assert.equal(q.status,0,'local-only SQL fence failed');
 const deny=await write('user_app_state',aId,aToken,exported,seed[0].updated_at);assert.ok(!deny.ok,'legacy endpoint must deny writes');
 sameRaw((await row('user_app_state',aId,aToken)).state,original);
 const n=await context(),p=await n.newPage(),v=await setupNew(p,emails[0],aId,exported,'malix-4b4-synthetic-4b5-a');
 sameRaw(v.raw,exported);
 const uploaded=(await json(await write('malix_4b5_state',aId,aToken,v.raw),'new endpoint insert'))[0];assert.ok(uploaded);let current=await acknowledge(p,v.token,uploaded);
 // Reconnect old app; test actual legacy sync handler via UI, not only REST.
 await old.setOffline(false);await oldTab.locator('[data-cloud-push]').click({force:true}).catch(()=>{});
 await oldTab.waitForTimeout(1400);sameRaw(await rawOld(oldTab),exported);
 sameRaw((await row('user_app_state',aId,aToken)).state,original);
 sameRaw((await row('malix_4b5_state',aId,aToken)).state,exported);
 pass('legacy endpoint frozen; old offline bytes retained; migrated endpoint independent');
 // New writes while offline and remote competing update with actual CAS.
 await n.setOffline(true);const v2=await change(p,current.token,'new-offline');await n.setOffline(false);
 const external={...exported,[DAY]:JSON.stringify({[date]:{good:'remote',unknown:7}})};
 const ext=(await json(await write('malix_4b5_state',aId,aToken,external,uploaded.updated_at),'external CAS'))[0];assert.ok(ext);
 const stale=await json(await write('malix_4b5_state',aId,aToken,v2.raw,uploaded.updated_at),'stale CAS');assert.equal(stale.length,0);
 const merged=merge(exported,v2.raw,ext.state);assert.equal(merged.status,'merged');
 const final=(await json(await write('malix_4b5_state',aId,aToken,merged.state,ext.updated_at),'merged CAS'))[0];assert.ok(final);
 current=await p.evaluate(({t,ext,final,base})=>store.reconcile(proof,t,{owner:proof.owner,version:final.updated_at,raw:final.state,expectedBase:base,remoteBeforeVersion:ext.updated_at,remoteBefore:ext.state}),{t:v2.token,ext,final,base:uploaded.updated_at});
 sameRaw(current.raw,final.state);assert.equal(current.dirty,false);
 assert.equal(JSON.parse(current.raw[DAY])[date].good,'remote');assert.ok(JSON.parse(current.raw[TIME]).some(x=>x.id==='new-offline'));
 pass('real Supabase CAS conflict and existing three-way merge; offline IndexedDB write retained');
 // Real RLS, not a synthetic server model.
 assert.equal(await row('malix_4b5_state',aId,bToken),null);
 const foreign=await write('malix_4b5_state',aId,bToken,{},final.updated_at);assert.ok(foreign.ok);assert.equal((await foreign.json()).length,0);
 const foreignDel=await req('/rest/v1/malix_4b5_state?user_id=eq.'+aId,{token:bToken,method:'DELETE',prefer:'return=representation'});assert.ok(foreignDel.ok);assert.equal((await foreignDel.json()).length,0);
 sameRaw((await row('malix_4b5_state',aId,aToken)).state,final.state);
 pass('RLS denies other account read/update/delete');
 // Server rejects invalid/expired access tokens. Construct a locally signed
 // expired version of a real session only if local JWT_SECRET is available.
 const invalid=await req('/rest/v1/malix_4b5_state',{token:'invalid-token'});assert.equal(invalid.status,401);
 let expiredTest=false;
 if(process.env.JWT_SECRET){const [h,b]=aToken.split('.'),header=JSON.parse(Buffer.from(h,'base64url'));if(header.alg==='HS256'){const claims=JSON.parse(Buffer.from(b,'base64url'));claims.exp=Math.floor(Date.now()/1000)-3600;claims.iat=claims.exp-3600;const payload=Buffer.from(JSON.stringify(claims)).toString('base64url'),sig=createHmac('sha256',process.env.JWT_SECRET).update(h+'.'+payload).digest('base64url');const denied=await req('/rest/v1/malix_4b5_state',{token:h+'.'+payload+'.'+sig});assert.equal(denied.status,401);expiredTest=true}}
 console.log('EXPIRED JWT '+JSON.stringify({tested:expiredTest}));pass('invalid access token rejected; expired check separately reported');
 // Later old writes become a separate conflict to recover, never active state.
 await old.setOffline(true);await oldTab.evaluate(({TIME,e})=>{const a=JSON.parse(localStorage.getItem(TIME));a.push(e);localStorage.setItem(TIME,JSON.stringify(a))},{TIME,e:event('late-old')});
 const late=await rawOld(oldTab);assert.notDeepEqual(late,exported);sameRaw((await localRead(p)).raw,current.raw);
 const join=merge(exported,current.raw,late);assert.equal(join.status,'merged');assert.ok(JSON.parse(join.state[TIME]).some(x=>x.id==='late-old'));assert.ok(JSON.parse(join.state[TIME]).some(x=>x.id==='new-offline'));
 // Both versions preserved; no automatic late import. Proposed merge needs
 // authenticated transport + independently verified base/owner.
 pass('late old-client write preserved separately; existing merge produces candidate without auto-import');
 // Actual restoration to a fresh old-format localStorage in another context.
 // This is a rollback test environment, not reactivation of old server writes.
 const latest=await change(p,current.token,'unsynced-before-rollback');
 const backup=await p.evaluate(t=>store.exportBackup(proof,t),latest.token);
 const checkpoint={token:latest.token,digest:backup.digest};
 const restoreCtx=await context(),restorePage=await restoreCtx.newPage();await restorePage.goto(newOrigin);
 const restored=await restorePage.evaluate(async ({backup,checkpoint})=>{const s={owner:backup.state.owner,session:'restored-session',verified:true};const st=Malix4B4Synthetic.factory({name:'malix-4b4-synthetic-rollback'});const v=await st.restore(s,backup,checkpoint);return v.raw},{backup,checkpoint});
 sameRaw(restored,latest.raw);
 // Build and read actual legacy format, including existing cloud fingerprint.
 // Never reload legacy app onto live endpoint after this test rollback.
 const legacyPage=await restoreCtx.newPage();await legacyPage.goto(oldOrigin+'/missing-test-page');await legacyPage.evaluate(async({raw,id,version,base})=>{
  for(const [k,v] of Object.entries(raw))localStorage.setItem(k,v);
  const entries=Object.entries(base).sort(([a],[b])=>a<b?-1:a>b?1:0),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(entries)))),b=>b.toString(16).padStart(2,'0')).join('');
  localStorage.setItem('malixLocalOwnerV1',id);localStorage.setItem('malix-cloud-meta-v2',JSON.stringify({userId:id,lastSeenRemoteAt:version,lastSyncedSnapshotHash:hash,lastSyncedSnapshot:base}));
 },{raw:restored,id:aId,version:final.updated_at,base:final.state});await legacyPage.reload();sameRaw(await rawOld(legacyPage),latest.raw);
 assert.ok(JSON.parse((await rawOld(legacyPage))[TIME]).some(x=>x.id==='unsynced-before-rollback'));pass('actual separate-context restore and legacy raw reload including unsynced post-migration record');
 await restoreCtx.close();
 // Real logout/another actual account login; unsynced logout refused first.
 const oldProof=await p.evaluate(()=>proof);
 await expectReject(p,'logout',[oldProof,latest.token,{owner:oldProof.owner,version:final.updated_at,raw:final.state}],'unsynced');
 const saved=(await json(await write('malix_4b5_state',aId,aToken,latest.raw,final.updated_at),'final sync'))[0];assert.ok(saved);const clean=await acknowledge(p,latest.token,saved);
 await p.evaluate(async({t,saved})=>{const out=await store.logout(proof,t,{owner:proof.owner,version:saved.updated_at,raw:saved.state});if(!out.ok)throw Error('logout');const x=await client.auth.signOut({scope:'local'});if(x.error)throw x.error;const q=await client.auth.getSession();if(q.data.session)throw Error('session remained')},{t:clean.token,saved});
 await expectReject(p,'read',[oldProof],'no-active-state');
 const bv=await p.evaluate(async({email,password,id})=>{const q=await client.auth.signInWithPassword({email,password});if(q.error)throw q.error;const u=await client.auth.getUser(q.data.session.access_token);if(u.error||u.data.user.id!==id)throw Error('wrong account');const claims=JSON.parse(atob(q.data.session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));window.proof={owner:'synthetic-'+id,session:claims.session_id,verified:true};return store.startEmpty(proof)},{email:emails[1],password,id:bId});sameRaw(bv.raw,{});
 await expectReject(p,'mutate',[oldProof,clean.token,[{kind:'day-patch',date,fields:{good:'stale'}}]],'account-or-session');
 const bBackup=await p.evaluate(t=>store.exportBackup(proof,t),bv.token);assert.equal(bBackup.source,null);
 pass('real auth sign-out and second-account login; previous token and source not exposed through prototype API');
 const bd=await change(p,bv.token,'B-only'),br=(await json(await write('malix_4b5_state',bId,bToken,bd.raw),'B insert'))[0];assert.ok(br);
 const del=await req('/rest/v1/malix_4b5_state?user_id=eq.'+bId+'&updated_at=eq.'+encodeURIComponent(br.updated_at),{token:bToken,method:'DELETE',prefer:'return=representation'});assert.equal((await json(del,'explicit B deletion')).length,1);assert.equal(await row('malix_4b5_state',bId,bToken),null);
 await p.evaluate(t=>store.erase(proof,t,{owner:proof.owner,deleted:true}),bd.token);await expectReject(p,'read',[await p.evaluate(()=>proof)],'no-active-state');sameRaw((await row('malix_4b5_state',aId,aToken)).state,saved.state);
 pass('real owner-scoped deletion of B remote row + active local state; A unaffected; legacy/source retention still open');
 await old.close();await n.close();
 console.log('4B5 INTEGRATION COMPLETE '+JSON.stringify({actualLocalSupabase:true,actualLegacyApp:true,expiredTest,production:false,cutoverImplemented:false,fullDeletion:false,rollbackRawRead:true}));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();oldServer.close();newServer.close()});
