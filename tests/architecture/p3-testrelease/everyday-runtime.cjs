'use strict';
// Separate hosted test entrypoint. The pinned source package stays unchanged.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {packageEveryday}=require('./everyday-package.cjs');
const GENERATION='p3-everyday-runtime-v1';
const digest=b=>createHash('sha256').update(b).digest('hex');
function replaceOnce(text,old,replacement){
 if(text.split(old).length!==2)throw Error('unexpected approved source');
 return text.replace(old,replacement);
}
function release(root=path.resolve(__dirname,'../../..')){
 const base=packageEveryday(root),files=new Map();
 for(const name of Object.keys(base.manifest.files))files.set(name,base.read(name));
 // A separate, explicitly named entry point in a derived test-only copy.
 // The original loopback guard and source file are NOT modified.
 const storage=files.get('storage-transaction.js').toString();
 files.set('storage-transaction.js',Buffer.from(replaceOnce(storage,
 'window.MalixTransactionalStorage=Object.freeze({mountForIntegration});',
 `function mountForP3Everyday(options){
  check(location.origin==='https://malix-test-p3.onrender.com'&&location.pathname==='/vardag'&&window.MalixP3Everyday?.generation==='p3-everyday-runtime-v1'&&!window.MALIX_CLOUD&&!window.malixActiveStorage&&!window.malixFoodStorage,'p3-everyday-only');
  const owner=options.session()?.owner;
  check(typeof owner==='string'&&/^[a-f0-9-]{36}$/i.test(owner)&&options.name==='malix-4b7-integration-p3-everyday-'+owner&&ownerOK(options.session()),'p3-everyday-owner');
  const api=create(options);Object.defineProperty(window,'malixActiveStorage',{value:api,writable:false,configurable:false});return api;
 }
 window.MalixTransactionalStorage=Object.freeze({mountForP3Everyday});`)));
 // The existing recipe catalogue's static-ready barrier is also used by
 // P3; only the startup predicate and asset resolver are adapted.
 const recipe=files.get('recipe-catalog.js').toString();
 files.set('recipe-catalog.js',Buffer.from(replaceOnce(recipe,
 "const profileStart=location.hostname==='127.0.0.1'&&window.MALIX_TRANSACTIONAL_TEST?.profileMigration===true;",
 "const profileStart=window.MalixP3Everyday?.generation==='p3-everyday-runtime-v1';").replace(
 'profileStart&&window.MALIX_TRANSACTIONAL_TEST.profileRelease','profileStart')));
 files.set('everyday-boot.js',fs.readFileSync(path.join(__dirname,'everyday-boot.js')));
 const template=files.get('everyday-template.txt').toString();files.delete('everyday-template.txt');
 const manifest=Object.freeze({generation:GENERATION,source:base.manifest.source,modules:base.manifest.modules,imports:base.manifest.imports,files:Object.freeze(Object.fromEntries([...files].map(([n,b])=>[n,digest(b)])))});
 const address=n=>'/vardag/assets/'+GENERATION+'/'+manifest.files[n]+'/'+n;
 const routes=new Map([...files].map(([n,b])=>[address(n),{body:b,type:n.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'}]));
 const sri=n=>'sha256-'+Buffer.from(manifest.files[n],'hex').toString('base64');
 const html=replaceOnce(replaceOnce(template,'href="styles.css"','href="'+address('styles.css')+'" integrity="'+sri('styles.css')+'"'),
 '<body>','<body><section class="panel"><p><strong>Privat testversion – endast påhittade uppgifter</strong></p><p id="p3EverydayStatus" role="status">Kontrollerar testkontot …</p><button id="p3EverydayRetry" type="button">Försök igen</button> <button id="p3EverydayLogout" type="button">Logga ut</button> <a href="/review">Granska P1/P2</a></section>')
 .replace('</body>','<script defer src="'+address('everyday-boot.js')+'" integrity="'+sri('everyday-boot.js')+'"></script></body>');
 return Object.freeze({generation:GENERATION,html,manifest,asset:route=>routes.get(route)||null});
}
module.exports={release,GENERATION};
