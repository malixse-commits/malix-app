'use strict';
// Separate hosted test entrypoint. The pinned source package stays unchanged.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {packageEveryday}=require('./everyday-package.cjs');
const GENERATION='p3-everyday-runtime-v3';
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
 const productModel=fs.readFileSync(path.join(__dirname,'everyday-product-model.js'),'utf8');
 // Atomic, P3-only credit on a committed new registration. No new store,
 // network path or writer. Sync adoption, rebind, conflicts and recovery
 // cannot mint credit. Invalid reward data never stops the ordinary save.
 let storageWithRewards=replaceOnce(storage,"if(out.write){st.put(out.record,'active')}",`if(out.write){
      const prior=r.result,next=out.record;
      if(registration&&prior?.mode==='active'&&next?.mode==='active'&&prior.owner===next.owner&&prior.session===next.session&&prior.epoch===next.epoch&&next.dirty===true&&next.revision===prior.revision+1&&JSON.stringify(prior.base)===JSON.stringify(next.base)&&!prior.lifecycle&&!next.lifecycle&&JSON.stringify(prior.raw)!==JSON.stringify(next.raw)){
       try{next.raw=window.MalixProduct02Model.record(prior.raw,next.raw,window.MalixProduct02Model.dateKey(new Date()))}catch{}
      }
      st.put(next,'active')
     }`);
 storageWithRewards=replaceOnce(storageWithRewards,'async function run(mode,fn){','async function run(mode,fn,registration=false){');
 // Opt in only the existing dated registration commands, not lifecycle,
 // import, recovery, sync, settings, recipes, favourites or shopping writes.
 for(const name of ['commit','mutateMeal','registerFoodOperation','logRecipeMeal','saveCleaning','mutateCompass','mutatePresence','mutateCare','mutateSleep','adjustWater','saveFoodReflection']){
  const start=storageWithRewards.indexOf('function '+name+'(');
  if(start<0)throw Error('missing registration command: '+name);
  const rest=storageWithRewards.slice(start+1),endMatch=/\n (?:async )?function [a-zA-Z]/.exec(rest);
  if(!endMatch)throw Error('missing next command');
  const end=start+1+endMatch.index,block=storageWithRewards.slice(start,end);
  storageWithRewards=storageWithRewards.slice(0,start)+replaceOnce(block,"return run('readwrite',","return registerProductWrite(")+storageWithRewards.slice(end);
 }
 storageWithRewards=replaceOnce(storageWithRewards,' function ensure(){',' function registerProductWrite(fn){return run(\'readwrite\',fn,true)}\n function ensure(){');
 files.set('storage-transaction.js',Buffer.from(productModel+'\n'+replaceOnce(storageWithRewards,
 'window.MalixTransactionalStorage=Object.freeze({mountForIntegration});',
 `function mountForP3Everyday(options){
  check(location.origin==='https://malix-test-p3.onrender.com'&&location.pathname==='/vardag'&&window.MalixP3Everyday?.generation==='p3-everyday-runtime-v3'&&!window.MALIX_CLOUD&&!window.malixActiveStorage&&!window.malixFoodStorage,'p3-everyday-only');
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
 "const profileStart=window.MalixP3Everyday?.generation==='p3-everyday-runtime-v3';").replace(
 'profileStart&&window.MALIX_TRANSACTIONAL_TEST.profileRelease','profileStart')));
 // The protected HTTPS release intentionally disallows inline script.
 // Imported recipe cards must use the existing delegated recipe click path.
 for(const name of base.manifest.imports){
  const original=files.get(name).toString();
  files.set(name,Buffer.from(replaceOnce(original,
   "onclick=\"openRecipe('${esc(r.id)}')\"","data-inspiration-recipe=\"${esc(r.id)}\"")));
 }
 // Calm navigation bypasses app.show's initial recipe-bank renderer.
 // Initialize the ordinary bank once via its existing category handler.
 const nav=files.get('calm-navigation.js').toString();
 files.set('calm-navigation.js',Buffer.from(replaceOnce(nav,
  "if(id==='recipeBank')window.MalixUserRecipes?.renderList();",
  "if(id==='recipeBank'){const bank=document.querySelector('#recipeBank');if(bank&&!bank.dataset.p3BankOpened){bank.dataset.p3BankOpened='1';bank.querySelector('[data-recipe-tag=\"alla\"]')?.click()}window.MalixUserRecipes?.renderList()}")));
 // The original home is replaced by calm-navigation. Mount the existing
 // reading-only history in the reachable reflection overview instead.
 const history=files.get('diary-history.js').toString();
 files.set('diary-history.js',Buffer.from(replaceOnce(replaceOnce(replaceOnce(replaceOnce(history,
  "if(!form||document.querySelector('#mainHistoryTabs'))return;const panel=form.closest('.daily-panel')||form.parentElement,",
  "const panel=document.querySelector('#reflectionOverview');if(!panel||document.querySelector('#mainHistoryTabs'))return;const "),
  "form.addEventListener('submit',","form?.addEventListener('submit',"),
  "const data=load(REF_KEY),out=", 
  "const data={...load(REF_KEY)};for(const [date,day] of Object.entries(load('malix-my-day-v1'))){if(day&&['good','different','keep'].some(k=>typeof day[k]==='string'&&day[k].trim()))data[date]={good:day.good,different:day.different,keep:day.keep}}const out="),
  "const [room,...task]=id.split('::');return {room,task:task.join('::')}",
  "const alias=window.malixCleaningData?.describeCompletion?.(d,id);if(alias)return alias;if(id.startsWith('Dagens egna::')){const item=(d.dailyTasks?.[k]||[]).find(x=>String(x.id)===id.slice('Dagens egna::'.length));return {room:'Dagens egna',task:item?.text||'Sparad uppgift (namn saknas)'}}const [room,...task]=id.split('::');return task.length?{room,task:task.join('::')}:{room:'Städning',task:'Sparad uppgift (namn saknas)'}")));
 files.set('everyday-boot.js',fs.readFileSync(path.join(__dirname,'everyday-boot.js')));
 files.set('everyday-product-view.js',fs.readFileSync(path.join(__dirname,'everyday-product-view.js')));
 files.set('styles.css',Buffer.concat([files.get('styles.css'),Buffer.from('\n'),fs.readFileSync(path.join(__dirname,'everyday-product.css'))]));
 const template=files.get('everyday-template.txt').toString();files.delete('everyday-template.txt');
 const manifest=Object.freeze({generation:GENERATION,source:base.manifest.source,modules:Object.freeze([...base.manifest.modules,'everyday-product-view.js']),imports:base.manifest.imports,files:Object.freeze(Object.fromEntries([...files].map(([n,b])=>[n,digest(b)])))});
 const address=n=>'/vardag/assets/'+GENERATION+'/'+manifest.files[n]+'/'+n;
 const routes=new Map([...files].map(([n,b])=>[address(n),{body:b,type:n.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'}]));
 const sri=n=>'sha256-'+Buffer.from(manifest.files[n],'hex').toString('base64');
 const html=replaceOnce(replaceOnce(template,'href="styles.css"','href="'+address('styles.css')+'" integrity="'+sri('styles.css')+'"'),
 '<body>','<body><section class="panel"><p><strong>Privat testversion – endast påhittade uppgifter · PLUS (test)</strong></p><p id="p3EverydayStatus" role="status">Kontrollerar testkontot …</p><button id="p3EverydayRetry" type="button">Försök igen</button> <button id="p3EverydayLogout" type="button">Logga ut</button> <a href="/review">Granska P1/P2</a></section>')
 .replace('</body>','<script defer src="'+address('everyday-boot.js')+'" integrity="'+sri('everyday-boot.js')+'"></script></body>');
 return Object.freeze({generation:GENERATION,html,manifest,asset:route=>routes.get(route)||null});
}
module.exports={release,GENERATION};
