// Isolated production-shaped HTTP boundary; loopback only, no admin fixture key.
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{gateway}=require('./transition-gateway-4b6.cjs');
const root=path.resolve(__dirname,'../..');
const api='http://127.0.0.1:54321',anon=process.env.MALIX_BRIDGE_ANON,db=process.env.MALIX_BRIDGE_DB;
if(!anon||!db||process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY||process.env.DB_URL)throw Error('isolated bridge environment required');
const cloud=fs.readFileSync(path.join(root,'cloud-sync.js'),'utf8'),policy=cloud.slice(cloud.indexOf('  const V1_KEY_MODE='),cloud.indexOf('  async function fingerprint('));
const merge=new Function(policy+';return mergeSnapshotsV1')(),gw=gateway({api,anon,db,merge,restricted:true});
const manifest=JSON.parse(fs.readFileSync(path.join(root,'profile-release-manifest.json'),'utf8'));
const sdk=fs.readFileSync(process.env.MALIX_TEST_SDK),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const loader=fs.readFileSync(path.join(root,'profile-release.js'));
const index=fs.readFileSync(path.join(root,'index.html'),'utf8'),tags=[...index.matchAll(/<script src="([^"]+)"><\/script>/g)];
const modules=tags.map(x=>x[1]).filter(x=>!x.startsWith('http')).map(x=>x.split('?')[0]).filter(x=>!['cloud-config.js','cloud-sync.js'].includes(x));
if(JSON.stringify(modules)!==JSON.stringify(manifest.modules))throw Error('release mismatch');
for(const [file,digest] of Object.entries(manifest.files))if(sha(fs.readFileSync(path.join(root,file)))!==digest)throw Error('release mismatch');
const config={url:api,anonKey:anon,bridge:'/bridge',name:'malix-4b7-integration-auth',manualTest:false,profileMigration:true,missingOriginalRecovery:process.env.MALIX_RECOVERY_4B0408==='1',foodMeals:true,foodKitchen:true};
const sdkSpec={name:'profile-sdk.js',sha256:sha(sdk)},integrity='sha256-'+createHash('sha256').update(loader).digest('base64');
const markup='<section id="malixReleaseBlocked" role="status">Kontrollerar programversionen.</section>'+
 '<script>document.querySelector("main").hidden=true;document.querySelector("main").inert=true;</script>'+
 '<script src="/profile-release.js?v='+manifest.generation+'" integrity="'+integrity+'"></script>'+
 '<script>if(window.MalixProfileRelease){window.MalixProfileRelease.start('+JSON.stringify(manifest)+','+JSON.stringify(config)+','+JSON.stringify(sdkSpec)+')}else document.getElementById("malixReleaseBlocked").textContent="Appstarten stoppades. Ladda om sidan.";</script>';
let document=index;for(const tag of tags.slice(1))document=document.replace(tag[0],'');document=document.replace(tags[0][0],()=>markup);
const staticFiles=new Set(Object.keys(manifest.files));
const fail=(code,status=400)=>Object.assign(Error(code),{code,status});
const need=(v,code,status)=>{if(!v)throw fail(code,status)};
const fields={status:[],initialize:[],prepare:['exported','attempt'],activate:['prepared','readback'],'profile-import':['exported','attempt'],read:[],'missing-original-review':[],'read-recovery-reception':[],save:['expected','state','receivedRecovery'],erase:[],'delete-identity':[],'import-conflicts':[],'save-import-copy':['attempt','digest','choice'],'list-import-copies':[],'prepare-recovery':['selection'],'latest-recovery-preparation':[],'read-recovery-preparation':['id'],'cancel-recovery-preparation':['id'],'renew-recovery':['id','selection','receivedRecovery'],'start-next-recovery':['id','selection','receivedRecovery'],'confirm-recovery-apply':['id','expected','copyHash','confirm'],'apply-recovery':['id','expected','copyHash','confirm','confirmationId'],'read-recovery-result':['id']};
async function dispatch(token,c){
 const id=await gw.identity(token);
 switch(c.action){
  case 'status':return gw.status(token);
  case 'initialize':return gw.initialize(token);
  case 'prepare':return {ok:true,...await gw.prepare(token,c.exported,c.attempt)};
  case 'activate':
   need(c.readback?.token?.owner===id.uid&&c.readback.token.session===id.sid,'foreign-readback',403);
   return gw.activate(token,c.prepared,{...c.readback,token:{...c.readback.token,owner:'synthetic-'+id.uid}});
  case 'profile-import':return gw.importLegacy(token,await gw.issueImport(token,c.exported,c.attempt));
  case 'read':return gw.syncRead(token);
  case 'missing-original-review':return gw.missingOriginalReview(token);
  case 'read-recovery-reception':return gw.readRecoveryReception(token);
  case 'save':return gw.save(token,c.expected,c.state,c.receivedRecovery);
  case 'erase':return gw.erase(token);
  case 'delete-identity':return gw.deleteIdentity(token);
  case 'import-conflicts':return {ok:true,entries:await gw.importConflicts(token)};
  case 'save-import-copy':return gw.saveImportCopy(token,c.attempt,c.digest,c.choice);
  case 'list-import-copies':return {ok:true,copies:await gw.listImportCopies(token)};
  case 'prepare-recovery':return gw.prepareRecovery(token,c.selection);
  case 'latest-recovery-preparation':return gw.latestRecoveryPreparation(token);
  case 'read-recovery-preparation':return gw.readRecoveryPreparation(token,c.id);
  case 'cancel-recovery-preparation':return gw.cancelRecoveryPreparation(token,c.id);
  case 'renew-recovery':return gw.renewRecovery(token,c.id,c.selection,c.receivedRecovery);
  case 'start-next-recovery':return gw.startNextRecovery(token,c.id,c.selection,c.receivedRecovery);
  case 'confirm-recovery-apply':return gw.confirmRecoveryApply(token,c.id,c);
  case 'apply-recovery':return gw.applyRecovery(token,c.id,c);
  case 'read-recovery-result':return gw.readRecoveryResult(token,c.id);
  default:throw fail('unknown-action');
 }
}
let origin;
function reply(res,status,data,type='application/json'){res.writeHead(status,{'Content-Type':type});res.end(type==='application/json'?JSON.stringify(data):data)}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 try{
  need(req.headers.host===new URL(origin).host,'invalid-host',403);
  const u=new URL(req.url,origin),name=u.pathname.slice(1);
  need(u.origin===origin,'invalid-path',400);
  if(u.pathname==='/bridge'){
   need(req.method==='POST'&&!u.search,'method',405);
   need(req.headers.origin===origin,'origin',403);
   need(/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']||''),'content-type',415);
   const authorization=req.headers.authorization||'';
   need(/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization),'authentication',401);
   const chunks=[];let size=0;
   for await(const chunk of req){size+=chunk.length;need(size<=12*1024*1024,'body-limit',413);chunks.push(chunk)}
   let c;try{c=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw fail('invalid-json')}
   need(c&&typeof c==='object'&&!Array.isArray(c)&&Object.hasOwn(fields,c.action)&&Object.keys(c).every(k=>k==='action'||fields[c.action].includes(k)),'invalid-action');
   return reply(res,200,await dispatch(authorization.slice(7),c));
  }
  need(req.method==='GET','method',405);
  if(u.pathname==='/index.html'&&!u.search)return reply(res,200,document,'text/html; charset=utf-8');
  if(name==='styles.css')return reply(res,200,fs.readFileSync(path.join(root,name)),'text/css');
  if(u.search==='?v='+manifest.generation){
   if(name==='profile-release.js')return reply(res,200,loader,'text/javascript');
   if(name==='profile-sdk.js')return reply(res,200,sdk,'text/javascript');
   if(staticFiles.has(name))return reply(res,200,fs.readFileSync(path.join(root,name)),'text/javascript');
  }
  return reply(res,404,{ok:false,code:'not-found'});
 }catch(e){if(!res.headersSent&&!res.destroyed){
  const code=typeof e.code==='string'&&/^[a-z0-9-]{1,60}$/.test(e.code)?e.code:'bridge-error';
  reply(res,e.status|| (code==='authentication'||code==='session'?401:409),{ok:false,code});
 }}
});
server.requestTimeout=30000;server.headersTimeout=10000;
server.listen(0,'127.0.0.1',()=>{origin='http://127.0.0.1:'+server.address().port;console.log('BRIDGE_READY '+origin)});
