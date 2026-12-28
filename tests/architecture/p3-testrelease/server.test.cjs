'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createServer,authAdapter,assets,HOST,ORIGIN,API}=require('./server.cjs');
async function setup(t){
 let allowed=true, online=true, calls=0;
 const auth={async login(){return {token:'synthetic-token',expires:Date.now()+60000}},async allowed(){calls++;if(!online)throw Error('offline');return allowed},async identity(){return allowed?{owner:'owner',session:'session'}:false}};
 const server=createServer({auth});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 function req(url, opt={}){
  return new Promise((resolve,reject)=>{
   const q=http.request({hostname:'127.0.0.1',port:server.address().port,path:url,method:opt.method||'GET',headers:{host:HOST,'x-forwarded-proto':'https',...opt.headers}},r=>{
    let body='';r.on('data',x=>body+=x);r.on('end',()=>resolve({code:r.statusCode,headers:r.headers,body}));
   });q.on('error',reject);q.end(opt.body);
  });
 }
 async function login(){return req('/login',{method:'POST',headers:{origin:ORIGIN,'content-type':'application/x-www-form-urlencoded'},body:'email=test%40example.invalid&password=synthetic'});}
 return {req,login,deny:()=>allowed=false,offline:()=>online=false,calls:()=>calls};
}
test('P3-TR-01 public login only, protected assets and manifest denied',async t=>{
 const s=await setup(t);const login=await s.req('/');assert.equal(login.code,200);assert.equal(login.headers['referrer-policy'],'same-origin');
 for(const p of ['/review','/session','/manifest.json',assets().scriptUrl])assert.equal((await s.req(p)).code,401);
 assert.equal((await s.req('/server.cjs')).code,404);
});
test('P3-TR-02 authenticated but not approved cannot obtain cookie',async t=>{
 const s=await setup(t);s.deny();const r=await s.login();assert.equal(r.code,403);assert.match(r.headers['set-cookie'][0],/Max-Age=0/);
});
test('P3-TR-03 approved session and coherent version, no-store',async t=>{
 const s=await setup(t);const r=await s.login();assert.equal(r.code,303);
 const raw=r.headers['set-cookie'][0];assert.match(raw,/Secure; HttpOnly; SameSite=Strict/);assert.doesNotMatch(raw,/synthetic-token/);
 const headers={cookie:raw.split(';')[0]};
 for(const p of ['/review','/session','/manifest.json',assets().scriptUrl]){
  const a=await s.req(p,{headers});assert.equal(a.code,200);assert.match(a.headers['cache-control'],/no-store/);
 }
 assert.equal(s.calls(),5);
 assert.match((await s.req('/review',{headers})).body,/integrity="sha256-/);
});
test('P3-TR-04 revocation, logout and failed service stop access',async t=>{
 const s=await setup(t);const r=await s.login();const headers={cookie:r.headers['set-cookie'][0].split(';')[0]};
 s.offline();assert.equal((await s.req('/review',{headers})).code,503);
 assert.equal((await s.req('/logout',{method:'POST',headers:{...headers,origin:ORIGIN}})).code,303);
 assert.equal((await s.req('/review',{headers})).code,401);
});
test('P3-TR-05 revoked approval stops all protected requests',async t=>{
 const s=await setup(t);const r=await s.login();const headers={cookie:r.headers['set-cookie'][0].split(';')[0]};s.deny();
 for(const p of ['/review','/session','/manifest.json',assets().scriptUrl])assert.equal((await s.req(p,{headers})).code,401);
});
test('P3-TR-06 fixed origin and no app-data operations',async t=>{
 const s=await setup(t);assert.equal((await s.req('/',{headers:{host:'other.invalid'}})).code,421);
 assert.equal((await s.req('/',{headers:{'x-forwarded-proto':'http'}})).code,421);
 assert.equal((await s.req('/login',{method:'POST',headers:{origin:'https://other.invalid'}})).code,403);
 const r=await s.login();const headers={cookie:r.headers['set-cookie'][0].split(';')[0],origin:ORIGIN};
 for(const p of ['/prepare','/activate','/restore','/import','/initialize','/review.js','/assets/old/review.js'])assert.equal((await s.req(p,{method:'POST',headers})).code,404);
 assert.equal((await s.req('/review.js',{headers})).code,404);
});
test('P3-TR-07 missing or changed release file prevents startup',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'p3-manifest-'));
 try{for(const n of ['manifest.json','evidence.js','review.html','review.js'])fs.copyFileSync(path.join(__dirname,n),path.join(dir,n));
 assets(dir);fs.appendFileSync(path.join(dir,'review.js'),'\n//changed');assert.throws(()=>assets(dir),/integrity/);
 fs.unlinkSync(path.join(dir,'review.js'));assert.throws(()=>assets(dir));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('P3-TR-08 auth adapter restricted to test origin and publishable key',async()=>{
 const paths=[];const a=authAdapter('sb_publishable_fake',async (url,options)=>{
  paths.push(url);assert.equal(options.redirect,'error');
  return {ok:true,json:async()=>url.endsWith('/user')?{id:'00000000-0000-0000-0000-000000000001',email_confirmed_at:'confirmed'}:url.includes('/rpc/')?true:{access_token:'x.'+Buffer.from(JSON.stringify({sub:'00000000-0000-0000-0000-000000000001',session_id:'00000000-0000-0000-0000-000000000002',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x',expires_in:3600}};
 });
 const s=await a.login('test@example.invalid','synthetic');assert.equal(await a.allowed(s.token),true);
 assert.equal(paths.length,3);assert.ok(paths.every(x=>x.startsWith(API+'/')));
 assert.throws(()=>authAdapter('sb_secret_fake'),/publishable/);
});

test('P3-TR-10 shared navigation displays only the public sign-in page',async t=>{
 const s=await setup(t);
 const headers={'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate','sec-fetch-dest':'document'};
 const plain=await s.req('/');
 const shared=await s.req('/?utm_source=chatgpt.com',{headers});
 assert.equal(shared.code,200);assert.equal(shared.body,plain.body);
 assert.match(shared.headers['cache-control'],/no-store/);
 assert.equal(shared.headers['set-cookie'],undefined);
 assert.equal(s.calls(),0);
 assert.equal((await s.req('/?utm_source=chatgpt.com')).code,200);
 assert.equal((await s.req('/review',{headers})).code,403);
 assert.equal((await s.req('/?other=value',{headers})).code,403);
 assert.equal((await s.req('/',{headers:{'sec-fetch-site':'cross-site'}})).code,403);
});
test('P3-TR-11 synthetic fixture inputs remain separate from served assets',async t=>{
 const {syntheticInputs}=require('./fixture-inputs.cjs');
 const {hash}=require('./gate.cjs');
 const owner='00000000-0000-0000-0000-000000000001',attempt='00000000-0000-0000-0000-000000000002',recordId='00000000-0000-0000-0000-000000000003';
 const f=syntheticInputs(owner,attempt,recordId);
 assert.equal(f.evidence.digest,hash(f.localBytes));
 assert.equal(f.record.owner,owner);assert.equal(f.record.attempt,attempt);
 assert.equal(JSON.parse(f.p2Bytes.malixProfileMigrationV1).digest,f.marker);
 assert.throws(()=>syntheticInputs('not-a-uuid',attempt,recordId));
 const s=await setup(t);const r=await s.login();
 assert.equal((await s.req('/fixture-inputs.cjs',{headers:{cookie:r.headers['set-cookie'][0].split(';')[0]}})).code,404);
});
