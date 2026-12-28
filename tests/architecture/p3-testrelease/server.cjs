'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {createHash,randomBytes} = require('node:crypto');
const HOST = 'malix-test-p3.onrender.com';
const ORIGIN = 'https://' + HOST;
const API = 'https://sixegwjzwzhxdlalqtno.supabase.co';
const GENERATION = 'p3-testrelease-review-v3';
const {gateway: gateGateway}=require('./gate.cjs');
const {gateway: conflictGateway}=require('./conflict.cjs');
const COOKIE = '__Host-malix_p3';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function assets(dir=__dirname) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
  if (manifest.generation !== GENERATION || Object.keys(manifest.files).sort().join(',') !== 'evidence.js,review.html,review.js') throw Error('invalid manifest');
  const files = {};
  for (const name of ['evidence.js','review.html','review.js']) {
    const bytes=fs.readFileSync(path.join(dir,name));
    if (sha(bytes)!==manifest.files[name]) throw Error('asset integrity');
    files[name]=bytes;
  }
  const digest=manifest.files['review.js'];
  const scriptUrl='/assets/'+GENERATION+'/'+digest+'/review.js';
  const evidenceDigest=manifest.files['evidence.js'];
  const evidenceUrl='/assets/'+GENERATION+'/'+evidenceDigest+'/evidence.js';
  const html=files['review.html'].toString('utf8').replace('__SCRIPT_URL__',scriptUrl).replace('__SCRIPT_SRI__','sha256-'+Buffer.from(digest,'hex').toString('base64')).replace('__EVIDENCE_URL__',evidenceUrl).replace('__EVIDENCE_SRI__','sha256-'+Buffer.from(evidenceDigest,'hex').toString('base64'));
  return {html,script:files['review.js'],scriptUrl,evidence:files['evidence.js'],evidenceUrl,manifest};
}
function authAdapter(key, request=fetch) {
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key||'')) throw Error('test publishable key required');
  return buildAuth(API,key,request);
}
// Explicitly loopback-only adapter for disposable CI, never used by the entrypoint.
function localAuthAdapter(key,request=fetch){return buildAuth('http://127.0.0.1:54321',key,request)}
function buildAuth(api,key,request){
  async function call(route, token, body) {
    const headers={apikey:key,'Cache-Control':'no-store'};
    if(token) headers.Authorization='Bearer '+token;
    if(body!==undefined) headers['Content-Type']='application/json';
    const result=await request(api+route,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!result.ok) throw Error('test authentication unavailable');
    return result.json();
  }
  const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
  async function identity(token) {
    const user=await call('/auth/v1/user',token);
    let claims;try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'))}catch{return false}
    if(!uuid(user.id)||!user.email_confirmed_at||claims.sub!==user.id||!uuid(claims.session_id)||!Number.isSafeInteger(claims.exp)||claims.exp<=Date.now()/1000)return false;
    if((await call('/rest/v1/rpc/p3_test_access_v1',token,{}))!==true)return false;
    return {owner:user.id,session:claims.session_id};
  }
  return {
    async login(email,password) {
      const session=await call('/auth/v1/token?grant_type=password',null,{email,password});
      if(typeof session.access_token!=='string'||!Number.isSafeInteger(session.expires_in)||session.expires_in<=0) throw Error('invalid session');
      return {token:session.access_token,expires:Date.now()+Math.min(session.expires_in,1800)*1000};
    },
    async allowed(token) {return !!await identity(token)},
    identity,
    async everyday(token,command) {
      if(command.action==='read')return call('/rest/v1/rpc/p3_everyday_snapshot_v1',token,{});
      if(command.action==='save')return call('/rest/v1/rpc/p3_everyday_save_v1',token,{expected_version:command.expectedVersion,next_raw:command.raw});
      throw Error('invalid everyday operation');
    },
    async snapshot(token,kind) {
      if(!['p1','p2'].includes(kind))throw Error('invalid review');
      return call('/rest/v1/rpc/p3_test_review_snapshot_v2',token,{kind});
    }
  };
}
const loginPage='<!doctype html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>P3 testmiljö</title><h1>En sak i taget – testmiljö</h1><p>Endast godkända syntetiska testkonton. Använd inte ditt ordinarie konto.</p><form method="post" action="/login"><label>Testkonto <input name="email" type="email" required autocomplete="username"></label><label> Lösenord <input name="password" type="password" required autocomplete="current-password"></label><button>Logga in</button></form>';
function createServer({auth, release=assets(), now=Date.now, everyday=null}){
  const sessions=new Map();
  const identity=async token=>{const i=await auth.identity(token);if(!i)throw Error('authentication');return i};
  const gate=gateGateway({identity,snapshot:(token)=>auth.snapshot(token,'p1')});
  const conflict=conflictGateway({identity,snapshot:(token)=>auth.snapshot(token,'p2')});
  let attempts=0, windowStart=0;
  const clear=COOKIE+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
  function reply(res,code,body='',type='text/plain; charset=utf-8',extra={}){
    res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store, private, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Strict-Transport-Security':'max-age=31536000','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",...extra});
    res.end(body);
  }
  const html='text/html; charset=utf-8',json='application/json; charset=utf-8';
  const cookieId=req=>{
    const matched=(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
    return matched.length===1?matched[0].slice(COOKIE.length+1):null;
  };
  async function authorized(req){
    const id=cookieId(req), s=sessions.get(id);
    if(!s||s.expires<=now()){sessions.delete(id);return false;}
    if(!await auth.allowed(s.token)){sessions.delete(id);return false;}
    return sessions.get(id)===s && s.expires>now()?s:false;
  }
  return http.createServer(async(req,res)=>{
    try{
      if(req.headers.host!==HOST||req.headers['x-forwarded-proto']!=='https') return reply(res,421,'Säker paus');
      if(req.headers.origin&&req.headers.origin!==ORIGIN)return reply(res,403,'Säker paus');
      const route=req.url;
      // Shared links may reach only the public sign-in document, never a protected route.
      const publicLogin=req.method==='GET'&&(route==='/'||
        (route.startsWith('/?')&&route.length<=2048&&
          [...new URLSearchParams(route.slice(2)).keys()].every(k=>['utm_source','utm_medium','utm_campaign','utm_term','utm_content','utm_id'].includes(k))));
      const crossSite=req.headers['sec-fetch-site']==='cross-site';
      if(crossSite&&!(publicLogin&&req.headers['sec-fetch-mode']==='navigate'&&req.headers['sec-fetch-dest']==='document'))return reply(res,403,'Säker paus');
      if(publicLogin)return reply(res,200,loginPage,html);
      if(req.method==='POST'&&(route==='/login'||route==='/logout')){
        if(req.headers.origin!==ORIGIN)return reply(res,403,'Säker paus');
        if(route==='/logout'){sessions.delete(cookieId(req));return reply(res,303,'',html,{'Set-Cookie':clear,Location:'/'});}
        // Bound in-memory sessions and login attempts; no credentials or tokens logged.
        if(now()-windowStart>=60000){windowStart=now();attempts=0;}
        if(++attempts>30)return reply(res,429,'För många försök. Vänta en stund.');
        if(req.headers['content-type']!=='application/x-www-form-urlencoded')return reply(res,400,'Säker paus');
        let body=''; for await(const part of req){body+=part;if(Buffer.byteLength(body)>4096)return reply(res,413,'Säker paus');}
        const p=new URLSearchParams(body);
        if(p.size!==2||p.getAll('email').length!==1||p.getAll('password').length!==1||!p.get('email')||!p.get('password'))return reply(res,400,'Säker paus');
        sessions.delete(cookieId(req));
        for(const [id,s] of sessions)if(s.expires<=now())sessions.delete(id);
        if(sessions.size>=100)return reply(res,503,'Säker paus');
        const s=await auth.login(p.get('email'),p.get('password'));
        if(!await auth.allowed(s.token)||s.expires<=now())return reply(res,403,'Säker paus',undefined,{'Set-Cookie':clear});
        const id=randomBytes(32).toString('hex');
        sessions.set(id,{...s,view:randomBytes(24).toString('hex')});
        return reply(res,303,'',html,{'Set-Cookie':COOKIE+'='+id+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+Math.floor((s.expires-now())/1000),Location:everyday?'/vardag':'/review'});
      }
      // Separate manual release only. The existing review-only entrypoint
      // does not activate this branch and retains its exact old routes.
      if(everyday&&route.startsWith('/vardag')){
        const asset=everyday.asset(route);
        const get=req.method==='GET'&&(asset||['/vardag','/vardag/session','/vardag/manifest'].includes(route));
        const post=req.method==='POST'&&route==='/vardag/data';
        if(!get&&!post)return reply(res,404,'Säker paus');
        const current=await authorized(req);
        if(!current)return reply(res,401,'Säker paus');
        const still=()=>sessions.get(cookieId(req))===current&&current.expires>now();
        const id=await identity(current.token);
        if(!still())return reply(res,401,'Säker paus');
        if(post){
          if(req.headers.origin!==ORIGIN||req.headers['x-p3-view']!==current.view||req.headers['x-p3-generation']!==everyday.generation||req.headers['content-type']!=='application/json')return reply(res,403,'Säker paus');
          let body='';for await(const part of req){body+=part;if(Buffer.byteLength(body)>600000)return reply(res,413,'Säker paus')}
          let c;try{c=JSON.parse(body)}catch{return reply(res,400,'Säker paus')}
          const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
          const read=obj(c)&&c.action==='read'&&Object.keys(c).length===1;
          const save=obj(c)&&c.action==='save'&&Object.keys(c).length===3&&typeof c.expectedVersion==='string'&&/^[a-f0-9-]{36}$/i.test(c.expectedVersion)&&obj(c.raw)&&Object.entries(c.raw).every(([k,v])=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1'&&typeof v==='string');
          if(!read&&!save)return reply(res,400,'Säker paus');
          if(!still()||!await auth.allowed(current.token)||!still())return reply(res,401,'Säker paus');
          const result=await auth.everyday(current.token,c);
          if(!still()||!await auth.allowed(current.token)||!still())return reply(res,401,'Säker paus');
          if(result?.conflict!==true&&result?.owner!==id.owner)return reply(res,503,'Säker paus');
          return reply(res,200,JSON.stringify(result),json);
        }
        if(route==='/vardag/session'){
          // This route is exclusive to the synthetic everyday release. The
          // authorized test identity receives test PLUS, never a real subscription.
          if(!still()||!await auth.allowed(current.token)||!still())return reply(res,401,'Säker paus');
          return reply(res,200,JSON.stringify({...id,view:current.view,generation:everyday.generation,expires:current.expires,foodPlan:'plus'}),json);
        }
        if(route==='/vardag/manifest')return reply(res,200,JSON.stringify(everyday.manifest),json);
        if(asset)return reply(res,200,asset.body,asset.type);
        return reply(res,200,everyday.html,html,{'Content-Security-Policy':"default-src 'none'; script-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});
      }
      const routes=['/review','/session','/manifest.json',release.scriptUrl,release.evidenceUrl];
      const reviewPost=req.method==='POST'&&['/p1','/p2'].includes(route);
      if(!reviewPost&&(req.method!=='GET'||!routes.includes(route)))return reply(res,404,'Säker paus');
      const current=await authorized(req);
      if(!current)return reply(res,401,'Säker paus');
      const stillCurrent=()=>sessions.get(cookieId(req))===current&&current.expires>now();
      if(reviewPost){
        if(req.headers.origin!==ORIGIN||req.headers['x-p3-view']!==current.view||req.headers['x-p3-generation']!==GENERATION||req.headers['content-type']!=='application/json')return reply(res,403,'Säker paus');
        let body='';for await(const part of req){body+=part;if(Buffer.byteLength(body)>8192)return reply(res,413,'Säker paus');}
        let command;try{command=JSON.parse(body)}catch{return reply(res,400,'Säker paus')}
        if(!command||typeof command!=='object'||Array.isArray(command))return reply(res,400,'Säker paus');
        const result=await (route==='/p1'?gate:conflict).dispatch(current.token,command);
        if(!stillCurrent()||!await auth.allowed(current.token)||!stillCurrent())return reply(res,401,'Säker paus');
        return reply(res,200,JSON.stringify(result),json);
      }
      if(route==='/review')return reply(res,200,release.html,html);
      if(route==='/session'){
        const id=await identity(current.token);
        if(!stillCurrent())return reply(res,401,'Säker paus');
        return reply(res,200,JSON.stringify({ok:true,generation:GENERATION,view:current.view,...id}),json);
      }
      if(route==='/manifest.json')return reply(res,200,JSON.stringify(release.manifest),json);
      return reply(res,200,route===release.evidenceUrl?release.evidence:release.script,'text/javascript; charset=utf-8');
    }catch{if(!res.headersSent)reply(res,503,'Säker paus. Försök igen senare.');else res.end();}
  });
}
if(require.main===module){
  if(process.env.P3_TEST_PROJECT!=='sixegwjzwzhxdlalqtno')throw Error('test project required');
  const server=createServer({auth:authAdapter(process.env.P3_TEST_PUBLISHABLE_KEY)});
  server.requestTimeout=15000;
  server.listen(Number(process.env.PORT)||10000,'0.0.0.0');
}
module.exports={createServer,authAdapter,localAuthAdapter,assets,HOST,ORIGIN,API,GENERATION};

