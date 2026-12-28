'use strict';
// Local fixture only. No external URL, project or production credentials accepted.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {randomUUID}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {createServer,localAuthAdapter,HOST,ORIGIN,GENERATION}=require('./server.cjs');
const {hash}=require('./gate.cjs');
const api='http://127.0.0.1:54321';
const db='postgresql://postgres:postgres@127.0.0.1:54322/postgres';
function sql(cmd){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));
 const r=spawnSync('psql',[db,'-XAt','-v','ON_ERROR_STOP=1','-c',cmd],{env,encoding:'utf8',timeout:15000});
 assert.equal(r.status,0,'local database operation failed');return r.stdout.trim();
}
const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
async function rpc(path,key,token,body){
 const r=await fetch(api+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error'});
 return {status:r.status,data:await r.json().catch(()=>null)};
}
test('P3-TR-09 actual isolated Supabase Auth, permissions, P1/P2, stale session',async t=>{
 assert.equal(process.env.API_URL,api);
 const anon=process.env.ANON_KEY,admin=process.env.SERVICE_ROLE_KEY;assert.ok(anon&&admin);
 const auth=localAuthAdapter(anon);
 const password=randomUUID()+'Aa1!';
 async function user(){
  const email=randomUUID()+'@example.invalid';
  const r=await rpc('/auth/v1/admin/users',admin,admin,{email,password,email_confirm:true});
  assert.ok([200,201].includes(r.status));assert.match(r.data.id,/^[a-f0-9-]{36}$/);
  return {email,id:r.data.id};
 }
 const a=await user(),b=await user(),c=await user();
 const version='2026-01-01T00:00:00Z',attempt=randomUUID(),raw={'malix-test':JSON.stringify('synthetic baseline')},remote={'malix-test':JSON.stringify('synthetic server')};
 const localBytes={malixLocalOwnerV1:a.id,'malix-test':raw['malix-test'],'malix-cloud-meta-v2':JSON.stringify({userId:a.id,lastSeenRemoteAt:version,lastSyncedSnapshot:raw,lastSyncedSnapshotHash:hash(Object.entries(raw))})};
 const evidence={owner:a.id,generation:'idb-4b-p1-r2-gate-v1',digest:hash(localBytes),clean:true};
 const p1={phase:'legacy',newVersion:null,version,raw,complete:true,sources:[{id:randomUUID(),owner:a.id,reachable:true,checked:true,dirty:false,conflict:false,preserved:true,digest:evidence.digest,version,raw}]};
 const p2={attempt,legacyVersion:version,activatedVersion:version,legacyBase:raw,remote,version:'2026-01-02T00:00:00Z'};
 const marker=hash({owner:a.id,marker:a.id,journal:null,raw,base:raw,version});
 sql("insert into p3_test_private.approved_testers values ("+quote(a.id)+"),("+quote(b.id)+")");
 for(const [kind,obj] of [['p1',p1],['p2',p2]])sql("insert into p3_test_private.review_fixtures values ("+quote(a.id)+","+quote(kind)+","+quote(JSON.stringify(obj))+"::jsonb)");
 const before=sql("select md5(string_agg(payload::text,',' order by kind)) from p3_test_private.review_fixtures");
 // Real JWT from GoTrue; role cannot read/write private fixture table or see another account.
 const sa=await auth.login(a.email,password),sb=await auth.login(b.email,password),sc=await auth.login(c.email,password);
 assert.equal(await auth.allowed(sa.token),true);assert.equal(await auth.allowed(sc.token),false);
 assert.equal((await auth.snapshot(sb.token,'p2')).ok,false);
 assert.equal((await auth.snapshot(sc.token,'p2')).ok,false);
 const unauth=await rpc('/rest/v1/rpc/p3_test_review_snapshot_v2',anon,anon,{kind:'p2'});assert.ok(unauth.status>=400);
 const table=await fetch(api+'/rest/v1/review_fixtures',{headers:{apikey:anon,Authorization:'Bearer '+sa.token,'Accept-Profile':'p3_test_private'}});assert.ok(table.status>=400);
 console.log('P3-TR-09a real Auth and isolated role checks passed');
 const server=createServer({auth});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 function req(url,method='GET',headers={},body){
  return new Promise((resolve,reject)=>{
   const q=http.request({hostname:'127.0.0.1',port:server.address().port,path:url,method,headers:{host:HOST,'x-forwarded-proto':'https',...headers}},r=>{
    let text='';r.on('data',x=>text+=x);r.on('end',()=>{let data;try{data=JSON.parse(text)}catch{}resolve({status:r.statusCode,headers:r.headers,data})});
   });q.on('error',reject);q.end(body);
  });
 }
 async function login(u,oldCookie){
  return req('/login','POST',{origin:ORIGIN,'content-type':'application/x-www-form-urlencoded',...(oldCookie?{cookie:oldCookie}:{})},new URLSearchParams({email:u.email,password}).toString());
 }
 assert.equal((await login(c)).status,403);
 const ar=await login(a);assert.equal(ar.status,303);
 const cookie=ar.headers['set-cookie'][0].split(';')[0];
 const identity=(await req('/session','GET',{cookie})).data;
 assert.equal(identity.owner,a.id);
 const headers={cookie,origin:ORIGIN,'content-type':'application/json','x-p3-view':identity.view,'x-p3-generation':GENERATION};
 const post=(route,body,h=headers)=>req(route,'POST',h,JSON.stringify(body));
 const review=await post('/p1',{action:'gate-review',evidence});assert.equal(review.status,200);assert.equal(review.data.reason,'verified-fixture');
 const ready=await post('/p1',{action:'gate-decision',evidence,review:review.data.review,choice:'approve'});assert.equal(ready.data.activationAllowed,false);assert.equal(ready.data.reason,'approved-fixture');
 const conflict=await post('/p2',{action:'review',owner:a.id,attempt,marker});assert.equal(conflict.status,200);assert.deepEqual(conflict.data.remote,remote);
 assert.equal((await post('/p2',{action:'check',owner:a.id,attempt,marker,stamp:conflict.data.stamp})).status,200);
 assert.equal((await post('/p2',{action:'review',owner:b.id,attempt,marker})).status>=400,true);
 assert.equal((await post('/p1',{action:'activate'})).status>=400,true);
 assert.equal((await post('/p1',{action:'gate-review',evidence},{...headers,'x-p3-generation':'old'})).status,403);
 assert.equal(before,sql("select md5(string_agg(payload::text,',' order by kind)) from p3_test_private.review_fixtures"));
 console.log('P3-TR-09b actual P1 and P2 criteria and no fixture mutation passed');
 // Local HTTPS reverse proxy using a disposable self-signed certificate.
 // Chromium DNS maps the exact test host to loopback; all other hosts blocked.
 const {chromium}=require(process.env.MALIX_TEST_TOOLS+'/node_modules/@playwright/test');
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),https=require('node:https');
 const certDir=fs.mkdtempSync(path.join(os.tmpdir(),'p3-cert-'));
 const cert=path.join(certDir,'cert.pem'),key=path.join(certDir,'key.pem');
 const openssl=spawnSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN='+HOST,'-addext','subjectAltName=DNS:'+HOST,'-keyout',key,'-out',cert],{encoding:'utf8'});
 assert.equal(openssl.status,0);
 const proxy=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(req,res)=>{
  req.headers['x-forwarded-proto']='https';
  if(req.url==='/login')res.once('finish',()=>console.log('browser login status',res.statusCode,'origin',req.headers.origin===ORIGIN?'expected':req.headers.origin==='null'?'null':'other-or-missing','content-type',req.headers['content-type']==='application/x-www-form-urlencoded'?'expected':'other'));
  server.emit('request',req,res);
 });
 await new Promise(r=>proxy.listen(0,'127.0.0.1',r));
 t.after(()=>{proxy.closeAllConnections();proxy.close();fs.rmSync(certDir,{recursive:true,force:true})});
 const browser=await chromium.launch({headless:true,args:['--no-proxy-server','--host-resolver-rules=MAP '+HOST+' 127.0.0.1:'+proxy.address().port+', MAP * ~NOTFOUND']});
 t.after(()=>browser.close());
 const context=await browser.newContext({ignoreHTTPSErrors:true});t.after(()=>context.close());
 await context.route('**/*',route=>new URL(route.request().url()).origin===ORIGIN?route.continue():route.abort());
 const page=await context.newPage();await page.goto(ORIGIN);
 await page.evaluate(bytes=>{for(const [k,v] of Object.entries(bytes))localStorage.setItem(k,v)},localBytes);
 await page.locator('input[name=email]').fill(a.email);await page.locator('input[name=password]').fill(password);
 await page.getByRole('button',{name:'Logga in',exact:true}).click();
 await page.locator('#content').waitFor({state:'visible'}).catch(async e=>{console.log('browser start diagnostic',new URL(page.url()).pathname,await page.locator('#status').textContent({timeout:1000}).catch(()=>null));throw e});
 await page.locator('#p1review').click();await page.waitForFunction(()=>document.querySelector('#p1status').textContent==='AVVAKTAR ANVÄNDARE');
 await page.locator('#p1approve').click();await page.waitForFunction(()=>document.querySelector('#p1status').textContent==='REDO FÖR SEPARAT AKTIVERINGSBESLUT');
 assert.deepEqual(await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage))),localBytes);
 console.log('P3-TR-09d browser P1 review verified, no local mutation');
 await page.evaluate(({owner,attempt,marker,version,raw,recordId})=>new Promise((resolve,reject)=>{
  localStorage.clear();localStorage.setItem('malixProfileMigrationV1',JSON.stringify({owner,state:'verified',digest:marker}));localStorage.setItem('malix-explicit-logout-v1','1');
  const req=indexedDB.open('malix-4b7-integration-auth',1);req.onupgradeneeded=()=>req.result.createObjectStore('records');
  req.onerror=reject;req.onsuccess=()=>{const db=req.result,tx=db.transaction('records','readwrite');tx.objectStore('records').put({owner,mode:'active',attempt,epoch:recordId,session:recordId,revision:1,raw:{'malix-test':JSON.stringify('synthetic local')},base:{version,raw},dirty:true},'active');tx.oncomplete=()=>{db.close();resolve()};tx.onerror=reject};
 }),{owner:a.id,attempt,marker,version,raw,recordId:randomUUID()});
 await page.reload();await page.locator('#content').waitFor({state:'visible'});
 await page.locator('#p2review').click();await page.waitForFunction(()=>document.querySelector('#versions').children.length===3);
 assert.match(await page.locator('#versions').textContent(),/synthetic local/);
 await context.setOffline(true);await page.locator('#content').waitFor({state:'hidden'});assert.equal(await page.locator('#versions').count(),1);assert.equal(await page.locator('#versions details').count(),0);
 await context.setOffline(false);await page.locator('#content').waitFor({state:'visible'});
 await page.locator('#p2review').click();await page.waitForFunction(()=>document.querySelector('#versions').children.length===3);
 await page.locator('#p2wait').click();assert.equal(await page.locator('#versions details').count(),0);
 console.log('P3-TR-09e browser P2 versions, offline invalidation and wait passed');
 await context.close();
 const br=await login(b,cookie);assert.equal(br.status,303);const bc=br.headers['set-cookie'][0].split(';')[0];
 assert.equal((await req('/session','GET',{cookie})).status,401);
 assert.equal((await post('/p1',{action:'gate-review',evidence},{...headers,cookie:bc})).status,403);
 const bi=(await req('/session','GET',{cookie:bc})).data;assert.equal(bi.owner,b.id);
 sql('delete from auth.sessions where id='+quote(bi.session));
 assert.ok((await req('/session','GET',{cookie:bc})).status>=400);
 sql('delete from p3_test_private.approved_testers where user_id='+quote(a.id));
 assert.equal(await auth.allowed(sa.token),false);
 console.log('P3-TR-09c account switch, old tab generation and real session/permission revocation passed');
});
