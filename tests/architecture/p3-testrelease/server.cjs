'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {createHash,randomBytes} = require('node:crypto');
const HOST = 'malix-test-p3.onrender.com';
const ORIGIN = 'https://' + HOST;
const API = 'https://sixegwjzwzhxdlalqtno.supabase.co';
const GENERATION = 'p3-testrelease-access-v1';
const COOKIE = '__Host-malix_p3';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function assets(dir=__dirname) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
  if (manifest.generation !== GENERATION || Object.keys(manifest.files).sort().join(',') !== 'review.html,review.js') throw Error('invalid manifest');
  const files = {};
  for (const name of ['review.html','review.js']) {
    const bytes=fs.readFileSync(path.join(dir,name));
    if (sha(bytes)!==manifest.files[name]) throw Error('asset integrity');
    files[name]=bytes;
  }
  const digest=manifest.files['review.js'];
  const scriptUrl='/assets/'+GENERATION+'/'+digest+'/review.js';
  const html=files['review.html'].toString('utf8').replace('__SCRIPT_URL__',scriptUrl).replace('__SCRIPT_SRI__','sha256-'+Buffer.from(digest,'hex').toString('base64'));
  return {html,script:files['review.js'],scriptUrl,manifest};
}
function authAdapter(key, request=fetch) {
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key||'')) throw Error('test publishable key required');
  async function call(route, token, body) {
    const headers={apikey:key,'Cache-Control':'no-store'};
    if(token) headers.Authorization='Bearer '+token;
    if(body!==undefined) headers['Content-Type']='application/json';
    const result=await request(API+route,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!result.ok) throw Error('test authentication unavailable');
    return result.json();
  }
  return {
    async login(email,password) {
      const session=await call('/auth/v1/token?grant_type=password',null,{email,password});
      if(typeof session.access_token!=='string'||!Number.isSafeInteger(session.expires_in)||session.expires_in<=0) throw Error('invalid session');
      return {token:session.access_token,expires:Date.now()+Math.min(session.expires_in,1800)*1000};
    },
    async allowed(token) {
      const user=await call('/auth/v1/user',token);
      if(!user.id||!user.email_confirmed_at) return false;
      return (await call('/rest/v1/rpc/p3_test_access_v1',token,{}))===true;
    }
  };
}
const loginPage='<!doctype html><html lang="sv"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>P3 testmiljö</title><h1>En sak i taget – testmiljö</h1><p>Endast godkända syntetiska testkonton. Använd inte ditt ordinarie konto.</p><form method="post" action="/login"><label>Testkonto <input name="email" type="email" required autocomplete="username"></label><label> Lösenord <input name="password" type="password" required autocomplete="current-password"></label><button>Logga in</button></form>';
function createServer({auth, release=assets(), now=Date.now}){
  const sessions=new Map();
  let attempts=0, windowStart=0;
  const clear=COOKIE+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
  function reply(res,code,body='',type='text/plain; charset=utf-8',extra={}){
    res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store, private, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Strict-Transport-Security':'max-age=31536000','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",...extra});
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
    return sessions.get(id)===s && s.expires>now();
  }
  return http.createServer(async(req,res)=>{
    try{
      if(req.headers.host!==HOST||req.headers['x-forwarded-proto']!=='https') return reply(res,421,'Säker paus');
      if(req.headers.origin&&req.headers.origin!==ORIGIN)return reply(res,403,'Säker paus');
      if(req.headers['sec-fetch-site']==='cross-site')return reply(res,403,'Säker paus');
      const route=req.url;
      if(req.method==='GET'&&route==='/')return reply(res,200,loginPage,html);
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
        sessions.set(id,s);
        return reply(res,303,'',html,{'Set-Cookie':COOKIE+'='+id+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+Math.floor((s.expires-now())/1000),Location:'/review'});
      }
      const routes=['/review','/session','/manifest.json',release.scriptUrl];
      if(req.method!=='GET'||!routes.includes(route))return reply(res,404,'Säker paus');
      if(!await authorized(req))return reply(res,401,'Säker paus');
      if(route==='/review')return reply(res,200,release.html,html);
      if(route==='/session')return reply(res,200,JSON.stringify({ok:true,generation:GENERATION}),json);
      if(route==='/manifest.json')return reply(res,200,JSON.stringify(release.manifest),json);
      return reply(res,200,release.script,'text/javascript; charset=utf-8');
    }catch{if(!res.headersSent)reply(res,503,'Säker paus. Försök igen senare.');else res.end();}
  });
}
if(require.main===module){
  if(process.env.P3_TEST_PROJECT!=='sixegwjzwzhxdlalqtno')throw Error('test project required');
  const server=createServer({auth:authAdapter(process.env.P3_TEST_PUBLISHABLE_KEY)});
  server.requestTimeout=15000;
  server.listen(Number(process.env.PORT)||10000,'0.0.0.0');
}
module.exports={createServer,authAdapter,assets,HOST,ORIGIN,API};
