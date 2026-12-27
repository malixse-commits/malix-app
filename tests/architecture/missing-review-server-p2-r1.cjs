// Isolated P2-R1 prototype. Deliberately no application or migration route.
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{gateway}=require('./missing-review-gateway-p2-r1.cjs');
const api='http://127.0.0.1:54321',anon=process.env.MALIX_BRIDGE_ANON,db=process.env.MALIX_BRIDGE_DB;
if(!anon||!db||process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY||process.env.DB_URL)throw Error('isolated gate environment required');
const gw=gateway({api,anon,db});
const generation='idb-4b-p2-r1-review-v1',sdk=fs.readFileSync(process.env.MALIX_TEST_SDK),gate=fs.readFileSync(path.join(__dirname,'profile-missing-review.js'));
const integrity=b=>'sha256-'+createHash('sha256').update(b).digest('base64');
const config=JSON.stringify({url:api,anonKey:anon,bridge:'/bridge',generation}).replace(/</g,'\\u003c');
const page='<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Uppgiftsgranskning – isolerad prototyp</title></head><body style="font:16px system-ui;background:#f2f5ef"><main hidden inert></main><p id="malixReleaseBlocked" role="status">Appstarten stoppades om den verifierade granskningen inte kan laddas.</p>'+
 '<script src="/profile-sdk.js?v='+generation+'" data-release-file="profile-sdk.js" integrity="'+integrity(sdk)+'"></script>'+
 '<script src="/profile-missing-review.js?v='+generation+'" data-release-file="profile-missing-review.js" integrity="'+integrity(gate)+'"></script>'+
 '<script>try{window.MalixMissingReview.start('+config+');document.getElementById("malixReleaseBlocked").hidden=true}catch{}</script></body></html>';
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const need=(v,code,status)=>{if(!v)throw fail(code,status)};
let origin;
function reply(res,status,data,type='application/json'){res.writeHead(status,{'Content-Type':type});res.end(type==='application/json'?JSON.stringify(data):data)}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 try{
  need(req.headers.host===new URL(origin).host,'invalid-host',403);
  const u=new URL(req.url,origin);need(u.origin===origin,'invalid-path');
  if(u.pathname==='/bridge'){
   need(req.method==='POST'&&!u.search,'method',405);need(req.headers.origin===origin,'origin',403);
   need(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''),'content-type',415);
   const authorization=req.headers.authorization||'';need(/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization),'authentication',401);
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;need(size<=16384,'body-limit',413);chunks.push(chunk)}
   let c;try{c=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw fail('invalid-json')}
   need(c&&typeof c==='object'&&!Array.isArray(c),'invalid-action');
   return reply(res,200,await gw.dispatch(authorization.slice(7),c));
  }
  need(req.method==='GET','method',405);
  if(u.pathname==='/index.html'&&!u.search)return reply(res,200,page,'text/html; charset=utf-8');
  if(u.search==='?v='+generation){
   if(u.pathname==='/profile-sdk.js')return reply(res,200,sdk,'text/javascript');
   if(u.pathname==='/profile-missing-review.js')return reply(res,200,gate,'text/javascript');
  }
  return reply(res,404,{ok:false,code:'not-found'});
 }catch(e){if(!res.headersSent&&!res.destroyed){
  const code=typeof e.code==='string'&&/^[a-z0-9-]{1,60}$/.test(e.code)?e.code:'gate-error';
  reply(res,e.status||409,{ok:false,code});
 }}
});
server.requestTimeout=30000;server.headersTimeout=10000;
server.listen(0,'127.0.0.1',()=>{origin='http://127.0.0.1:'+server.address().port;console.log('BRIDGE_READY '+origin)});
