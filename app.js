
/* Food storage: exact read version and verified owner; never replace unreadable data. */
const appIDB=window.malixActiveStorage;
if(!appIDB)window.malixFoodStorage=(()=>{
 const versions=new WeakMap(),obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),rows=x=>Array.isArray(x)&&x.every(obj);
 const shapes={'malix-meals':rows,'malix-cooked-recipes':rows,'malix-user-recipes-v1':rows,'malix-recipe-favorites-v1':rows,'malix-week-plan-v1':rows,'malix-shopping-list-v1':rows,'malix-inventory-v1':rows,'malix-smart-kitchen-v1':x=>obj(x)&&(!Object.hasOwn(x,'stock')||rows(x.stock))&&(!Object.hasOwn(x,'shopping')||rows(x.shopping)),'malix-food-day-locks-v1':obj,'malix-my-day-v1':x=>obj(x)&&Object.values(x).every(obj),'malix-my-time-v1':rows,'malix-time-day-locks-v1':obj};
 const message='Sparade matuppgifter kunde inte läsas säkert. Inga uppgifter har ändrats.';
 const stale='Uppgifterna har ändrats eller kontot är inte redo. Öppna vyn igen.';
 const capture=k=>({key:k,raw:localStorage.getItem(k),owner:localStorage.getItem('malixLocalOwnerV1')});
 const current=t=>!!t?.owner&&window.malixAccountDataReady?.(true)===true&&t.owner===localStorage.getItem('malixLocalOwnerV1')&&t.raw===localStorage.getItem(t.key);
 function read(k){const t=capture(k),shape=shapes[k];let v;try{v=t.raw===null?(k==='malix-smart-kitchen-v1'?{stock:[],shopping:[]}:['malix-food-day-locks-v1','malix-my-day-v1','malix-time-day-locks-v1'].includes(k)?{}:[]):JSON.parse(t.raw);if(!shape||!shape(v))throw Error();}catch{throw Error(message)}
 if(k==='malix-smart-kitchen-v1'){if(!Object.hasOwn(v,'stock'))v.stock=[];if(!Object.hasOwn(v,'shopping'))v.shopping=[]}
 versions.set(v,t);return v}
 function write(k,v,t=versions.get(v)){if(t?.key!==k||!current(t))throw Error(stale);if(!shapes[k]?.(v))throw Error(message);const encoded=JSON.stringify(v);if(!current(t))throw Error(stale);try{localStorage.setItem(k,encoded)}catch{throw Error('Uppgifterna kunde inte sparas. Försök igen.')}return true}
 const token=v=>versions.get(v);
 const requireCurrent=t=>{if(!current(t))throw Error(stale)};
 const report=(e,target)=>{const el=typeof target==='string'?document.querySelector(target):target;if(el)el.textContent=e?.message||'Uppgifterna kunde inte sparas.';else window.alert(e?.message||'Uppgifterna kunde inte sparas.')};
 function commit(values){
   const changes=values.map(([k,v])=>{const t=versions.get(v);if(t?.key!==k||!current(t)||!shapes[k]?.(v))throw Error(stale);return {...t,encoded:JSON.stringify(v)}});
   if(typeof window.malixCommitFoodChanges!=='function')throw Error('Säker sparning är inte tillgänglig.');
   return window.malixCommitFoodChanges(changes);
 }
 return Object.freeze({read,write,commit,capture,current,token,requireCurrent,report});
})();
const foodEscape=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const state={time:null,budget:'any',tag:null}; const $=s=>document.querySelector(s); const $$=s=>[...document.querySelectorAll(s)];

const INVENTORY_KEY='malix-inventory-v1';
const INVENTORY_UNITS=['g','kg','ml','dl','l','tsk','msk','st','skiva','bit','portion'];
const optionalWords=/^(eventuellt|gärna|valfri|valfria|rikligt|lite)\b/i;
const appFoodStore=()=>appIDB||window.malixFoodStorage;
const appFoodReady=()=>appIDB?appIDB.ready():window.malixAccountDataReady?.()===true;
function loadInventory(){return appFoodStore().read(INVENTORY_KEY)}
function saveInventory(items){window.malixFoodStorage.write(INVENTORY_KEY,items);renderInventory()}
function cleanName(s=''){return String(s).toLowerCase().replace(/^(eventuellt|gärna|valfri|valfria|rikligt|lite)\s+/,'').replace(/\beller\b.*$/,'').replace(/[^a-zåäö0-9 ]/g,' ').replace(/\s+/g,' ').trim()}
function canonicalName(s=''){let n=cleanName(s);const aliases=[[/vitlöksklyft.*/,'vitlök'],[/^gul lök$/,'lök'],[/^morötter$/,'morot'],[/^kycklingdelar$/,'kyckling'],[/^grötris$/,'ris'],[/^turkisk yoghurt$/,'turkisk yoghurt'],[/^fil eller yoghurt$/,'yoghurt'],[/^mjölk eller annan bas$/,'mjölk'],[/^grädde eller valfri bas$/,'grädde']];aliases.forEach(([r,v])=>{if(r.test(n))n=v});return n}
function normalizeUnit(unit=''){unit=String(unit).toLowerCase();const aliases={skivor:'skiva',styck:'st',stycken:'st',bitar:'bit',portioner:'portion'};return aliases[unit]||unit}
function parseIngredient(text){const original=String(text).trim();if(optionalWords.test(original))return {optional:true,name:canonicalName(original),amount:null,unit:null,original};let m=original.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|l|dl|ml|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner)\s+(.+)$/i);if(m)return {optional:false,amount:Number(m[1].replace(',','.')),unit:normalizeUnit(m[2]),name:canonicalName(m[3]),original};m=original.match(/^(\d+(?:[.,]\d+)?)\s+(.+)$/i);if(m)return {optional:false,amount:Number(m[1].replace(',','.')),unit:'st',name:canonicalName(m[2]),original};return {optional:false,amount:null,unit:null,name:canonicalName(original),original}}
function toBase(amount,unit){unit=normalizeUnit(unit);if(unit==='kg')return {value:amount*1000,kind:'mass'};if(unit==='g')return {value:amount,kind:'mass'};if(unit==='l')return {value:amount*1000,kind:'volume'};if(unit==='dl')return {value:amount*100,kind:'volume'};if(unit==='ml')return {value:amount,kind:'volume'};if(unit==='msk')return {value:amount*15,kind:'volume'};if(unit==='tsk')return {value:amount*5,kind:'volume'};return {value:amount,kind:`count:${unit||'st'}`}}
function fromBase(value,unit){unit=normalizeUnit(unit);if(unit==='kg')return value/1000;if(unit==='g')return value;if(unit==='l')return value/1000;if(unit==='dl')return value/100;if(unit==='ml')return value;if(unit==='msk')return value/15;if(unit==='tsk')return value/5;return value}
function sameFood(a,b){a=canonicalName(a);b=canonicalName(b);if(!a||!b)return false;return a===b||a.includes(b)||b.includes(a)||(a==='yoghurt'&&b.includes('yoghurt'))||(b==='yoghurt'&&a.includes('yoghurt'))}
function findInventoryItem(items,name){return items.find(x=>sameFood(x.name,name))}
function inventoryUnitsFor(name){const item=window.MalixFoodBank?.getItem?.(name);const units=item?.quantity?.units||[];return units.length?[...new Set(units.map(normalizeUnit))]:INVENTORY_UNITS}
function setInventoryUnitOptions(select,name,keepValue=true){if(!select)return;const current=keepValue?select.value:'';const units=inventoryUnitsFor(name);select.innerHTML=units.map(u=>`<option value="${u}">${u}</option>`).join('');if(current&&units.includes(current))select.value=current;else{const preferred=window.MalixFoodBank?.getItem?.(name)?.quantity?.unit;if(preferred&&units.includes(normalizeUnit(preferred)))select.value=normalizeUnit(preferred)}}
function injectInventoryUI(){const grid=document.querySelector('#home .choice-grid');if(grid&&!appIDB&&!document.querySelector('[data-open="inventory"]'))grid.insertAdjacentHTML('beforeend','<button class="choice-card" data-open="inventory"><span>🧺</span><strong>Kyl, skafferi & frys</strong><small>Håll koll på vad som finns hemma och låt lagade recept minska lagret.</small></button>');const main=document.querySelector('main');if(main&&!document.querySelector('#inventory'))main.insertAdjacentHTML('beforeend',`<section id="inventory" class="view"><button class="back" data-open="home">← Tillbaka</button><h2>🧺 Kyl, skafferi & frys</h2><p class="note">Lägg in det du vill hålla koll på. Enheterna följer samma matmodell som matloggen. När du trycker ”Jag lagade detta” i ett recept minskar lagret när mängderna kan matchas.</p><form id="inventoryForm" class="panel record-form"><label>Råvara<input name="name" required placeholder="t.ex. turkisk yoghurt"></label><label>Mängd<input name="quantity" type="number" min="0" step="0.01" required></label><label>Enhet<select name="unit">${INVENTORY_UNITS.map(u=>`<option>${u}</option>`).join('')}</select></label><label>Förvaring<select name="location"><option>Kylskåp</option><option>Skafferi</option><option>Frys</option></select></label><button type="submit">Spara i lagret</button></form><p id="inventoryStatus" class="status"></p><div id="inventoryList" class="recipe-grid"></div></section>`);const f=document.querySelector('#inventoryForm');if(f){const nameInput=f.querySelector('[name="name"]'),unitSelect=f.querySelector('[name="unit"]');const refreshUnits=()=>setInventoryUnitOptions(unitSelect,nameInput.value,true);nameInput.addEventListener('change',refreshUnits);nameInput.addEventListener('blur',refreshUnits);f.addEventListener('submit',e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f).entries());if(appIDB)return saveInventoryAction({action:'add',name:v.name,quantity:Number(v.quantity),unit:normalizeUnit(v.unit),location:v.location},inventoryVersion);const items=loadInventory();const existing=findInventoryItem(items,v.name);if(existing&&existing.unit===v.unit&&existing.location===v.location)existing.quantity=Number(existing.quantity||0)+Number(v.quantity||0);else items.unshift({id:Date.now().toString(),name:v.name.trim(),quantity:Number(v.quantity||0),unit:normalizeUnit(v.unit),location:v.location});saveInventory(items);f.reset();setInventoryUnitOptions(unitSelect,'',false);document.querySelector('#inventoryStatus').textContent='Sparat ✓'})}renderInventory()}
let inventoryVersion=null,inventoryOwner=null,inventoryPending=false;
const inventoryAccess=()=>appIDB?.ready()&&appIDB.foodPlan()==='plus';
async function saveInventoryAction(op,version){
 const owner=inventoryOwner;
 if(inventoryPending||!inventoryAccess()||!version||owner!==appIDB.sessionIdentity())return;
 const form=document.querySelector('#inventoryForm'),status=document.querySelector('#inventoryStatus');
 inventoryPending=true;form.inert=true;status.textContent='';
 try{
  await appIDB.mutateLegacyInventory(op,version);
  if(owner!==appIDB.sessionIdentity()||!inventoryAccess())return;
  if(op.action==='add'){form.reset();setInventoryUnitOptions(form.elements.unit,'',false)}
  status.textContent=op.action==='add'?'Sparat ✓':'Borttaget ✓';
 }catch(e){if(owner===appIDB.sessionIdentity())appIDB.report(e,status)}
 finally{inventoryPending=false;renderInventory()}
}
function renderInventory(){
 const el=document.querySelector('#inventoryList');if(!el)return;
 let items;
 if(appIDB){
  const form=document.querySelector('#inventoryForm'),owner=inventoryAccess()?appIDB.sessionIdentity():null;
  inventoryVersion=null;el.replaceChildren();form.inert=true;
  if(inventoryOwner!==owner){form.reset();document.querySelector('#inventoryStatus').textContent='';inventoryOwner=owner}
  if(!owner)return;
  try{items=loadInventory();inventoryVersion=appIDB.token(items)}
  catch(e){appIDB.report(e,el);return}
  form.inert=inventoryPending;
 }else items=loadInventory();
 el.innerHTML=items.length?items.map((x,i)=>`<article class="recipe-card"><h3>${x.location==='Kylskåp'?'❄️':x.location==='Frys'?'🧊':'🥫'} ${foodEscape(x.name)}</h3><p><strong>${Number(x.quantity||0).toLocaleString('sv-SE')} ${foodEscape(x.unit)}</strong> · ${foodEscape(x.location)}</p><button class="secondary" type="button" ${appIDB?'data-remove-inventory="'+i+'"':'onclick="removeInventoryItem('+i+')"'}>Ta bort</button></article>`).join(''):'<div class="empty">Lagret är tomt ännu.</div>';
 if(appIDB){
  const version=inventoryVersion;
  for(const button of el.querySelectorAll('[data-remove-inventory]')){
   button.disabled=inventoryPending;
   button.onclick=()=>saveInventoryAction({action:'delete',index:Number(button.dataset.removeInventory)},version);
  }
 }
}
if(appIDB)document.addEventListener('malix-transactional-updated',renderInventory);
if(!appIDB)window.removeInventoryItem=i=>{const items=loadInventory();items.splice(i,1);saveInventory(items)};
function promptUsedInInventoryUnit(ingredient,item){const answer=prompt(`Receptet anger ${ingredient.original}, men lagret är registrerat i ${item.unit}. Hur mycket ${item.name} använde du i ${item.unit}?`,'');if(answer===null||answer.trim()==='')return null;const n=Number(answer.replace(',','.'));if(!Number.isFinite(n)||n<0)return null;const have=toBase(Number(item.quantity||0),item.unit),need=toBase(n,item.unit);return {neededBase:need.value,haveBase:have.value,kind:need.kind}}
function usedAmountFor(ingredient,item){if(ingredient.amount!=null){const need=toBase(ingredient.amount,ingredient.unit),have=toBase(Number(item.quantity||0),item.unit);if(need.kind!==have.kind)return promptUsedInInventoryUnit(ingredient,item);return {neededBase:need.value,haveBase:have.value,kind:need.kind}}const answer=prompt(`Hur mycket ${item.name} använde du? Ange mängd i ${item.unit}.`,'');if(answer===null||answer.trim()==='')return null;const n=Number(answer.replace(',','.'));if(!Number.isFinite(n)||n<0)return null;const need=toBase(n,item.unit),have=toBase(Number(item.quantity||0),item.unit);return {neededBase:need.value,haveBase:have.value,kind:need.kind}}
if(!appIDB)window.markRecipeCooked=id=>{if(window.malixFoodDayLocked?.(window.malixLocalDateKey?.(new Date())))return false;const r=recipes.find(x=>x.id===id);if(!r)return false;const cooked=window.malixFoodStorage.read('malix-cooked-recipes');cooked.unshift({recipeId:r.id,name:r.name,date:new Date().toISOString()});window.malixFoodStorage.write('malix-cooked-recipes',cooked);const s=document.querySelector('#recipeCookStatus');if(s)s.textContent='Lagat ✓ Receptet registrerades.';return true}

function standardizeOvenChicken(){const r=recipes.find(x=>x.id==='kyckling-ugn');if(!r)return;Object.assign(r,{time:55,servings:4,prepTime:15,cookTime:40,oven:'225 °C över-/undervärme',equipment:['skärbräda','kniv','stor ugnsplåt eller långpanna','stor skål','mått'],ingredients:['800 g kycklingdelar','800 g potatis','300 g morötter','1 st gul lök','2 msk rapsolja','1 tsk torkad rosmarin','2 st vitlöksklyftor','1 tsk salt','0,25 tsk svartpeppar'],leftovers:['potatis','morot','kyckling'],tip:'Allt på samma plåt betyder mindre disk. Skär potatis och morötter i ungefär lika stora bitar så blir de klara samtidigt.',steps:['Sätt ugnen på 225 °C över-/undervärme. Ta fram en stor plåt eller långpanna.','Skölj eller skala potatis och morötter. Skär potatisen i cirka 3 cm stora bitar och morötterna i något mindre bitar. Skala löken och skär den i klyftor.','Lägg potatis, morötter och lök i en stor skål. Tillsätt rapsolja, rosmarin, pressad eller finhackad vitlök, salt och svartpeppar. Blanda så att allt täcks lätt av olja och kryddor.','Fördela rotfrukterna i ett jämnt lager på plåten. Lägg kycklingdelarna ovanpå med lite mellanrum. Tvätta händer, redskap och ytor som varit i kontakt med rå kyckling.','Tillaga mitt i ugnen cirka 35–45 minuter. Vänd gärna rotfrukterna en gång efter ungefär halva tiden.','Kontrollera den största kycklingdelen. Kycklingen ska vara helt genomlagad. Med termometer ska den tjockaste delen nå minst 72 °C utan att termometern ligger mot ben. Rotfrukterna ska vara mjuka och ha fått färg.'],doneness:'Kycklingen ska vara helt genomlagad. Med termometer: minst 72 °C i den tjockaste delen utan kontakt med ben. Potatis och morötter ska vara mjuka.',recipeStandard:2})}
standardizeOvenChicken();
injectInventoryUI();
function show(id){$$('.view').forEach(v=>v.classList.toggle('active-view',v.id===id));if(id==='recipeBank')renderBank();if(id==='foodLog')renderMeals();if(id==='inventory')renderInventory();window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
$$('[data-open]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.open))); $('#homeButton').addEventListener('click',()=>show('home'));
$$('[data-filter]').forEach(b=>b.addEventListener('click',()=>{state[b.dataset.filter]=b.dataset.value;$$(`[data-filter="${b.dataset.filter}"]`).forEach(x=>x.classList.toggle('active',x===b))}));
// Read-only unified recipe index; legacy records retain their original source.
window.malixInspirationRecipes=()=>{
 const map=new Map(recipes.map(r=>[String(r.id),r]));
 for(const entry of window.MalixCombinedCanonicalRecipeCatalog?.entries||[])if(entry.recipe&&!map.has(String(entry.recipe.id)))map.set(String(entry.recipe.id),entry.recipe);
 if(appFoodReady())for(const r of window.MalixUserRecipes?.list?.()||[])if(!map.has(String(r.id)))map.set(String(r.id),r);
 return [...map.values()];
};
window.malixRecipeMinutes=r=>typeof r.time==='number'?r.time:Number.isFinite(r.time?.total)?r.time.total:null;
// Only explicitly recorded active time is evidence of active time; preparation is not total effort.
window.malixRecipeActiveMinutes=r=>{
 const n=r.activeTime??r.activeMinutes??r.time?.active;
 return typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;
};
window.malixPreviouslyCookedIds=()=>{
 if(!appFoodReady())return new Set();
 const store=appFoodStore();
 return new Set([...store.read('malix-cooked-recipes'),...store.read('malix-meals')].map(m=>String(m.recipeId||'')).filter(Boolean));
};
function structuralRecipeIssues(r){
 const issues=[];
 if(!Number.isSafeInteger(r.servings)||r.servings<=0)issues.push('Portionsantal saknas eller är oklart');
 if(!Array.isArray(r.ingredients)||!r.ingredients.length)issues.push('Ingredienser saknas');
 else if(!window.malixRecipeNeeds||window.malixRecipeNeeds(r).some(x=>x.ticks===null))issues.push('En eller flera ingrediensmängder är oklara');
 if(!Array.isArray(r.steps)||!r.steps.length||r.steps.some(x=>typeof x!=='string'||!x.trim()))issues.push('Tillagningssteg saknas eller är oklara');
 return issues;
}
window.malixRecipeQualityReport=r=>{
 const source=window.malixOriginalRecipeRecord?.(r.id),effectiveIssues=structuralRecipeIssues(r);
 const sourceIssues=source?structuralRecipeIssues(source):null;
 const changedFields=source?[...new Set([...Object.keys(source),...Object.keys(r)])].filter(k=>JSON.stringify(source[k])!==JSON.stringify(r[k])).sort():[];
 return {id:r.id,name:r.name,effectiveIssues,sourceIssues,changedFields,activeKnown:window.malixRecipeActiveMinutes(r)!==null};
};
window.malixRecipeQuality=r=>{
 const q=window.malixRecipeQualityReport(r),issues=[...q.effectiveIssues];
 if(q.sourceIssues?.length&&q.changedFields.length)issues.push('Ursprungsreceptet har oklara uppgifter; receptspecifika kompletteringar finns. Kontrollera mängder och portionsantal.');
 else if(q.changedFields.some(k=>['servings','ingredients','steps','prepTime','cookTime','time','activeTime','activeMinutes','oven'].includes(k)))issues.push('Receptspecifika kompletteringar finns. Kontrollera uppgifterna innan tillagning.');
 return issues;
};
window.malixRecipeMealCategory=(r,meal)=>{
 const tags=(r.tags||[]).map(x=>String(x).toLocaleLowerCase('sv-SE'));
 if(meal==='alla')return true;
 if(tags.includes(meal))return true;
 if(['lunch','middag'].includes(meal))return tags.some(t=>['familj','gryta','soppa','fisk','kyckling','köttfärs','korv','pasta','vegetariskt','slowcooker'].includes(t))&&!tags.some(t=>['frukost','dessert','bakning','tillbehör'].includes(t));
 return false;
};
window.malixAppreciatedMeals=()=>{
 if(!appFoodReady())return [];
 return appFoodStore().read('malix-meals').filter(m=>m.taste==='😋 Väldigt gott');
};
function card(r){const minutes=window.malixRecipeMinutes(r),issues=window.malixRecipeQuality(r);return `<article class="recipe-card"><h3>${foodEscape(r.name)}</h3>${minutes!==null?`<p>${foodEscape(minutes)} min</p>`:''}<p>${foodEscape(r.tip||'')}</p>${issues.length?`<p class="note">${foodEscape(issues.join(' · '))}</p>`:''}<button class="primary" type="button" data-inspiration-recipe="${foodEscape(r.id)}" aria-label="Öppna recept: ${foodEscape(r.name)}">Öppna recept</button></article>`}
function renderCards(target,list,empty='Inga träffar ännu.'){const e=$(target);if(e)e.innerHTML=list.length?list.filter(Boolean).map(card).join(''):`<div class="empty">${empty}</div>`}
function renderBank(list=recipes){renderCards('#recipeBankResults',list)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-inspiration-recipe]');if(b)window.openRecipe?.(b.dataset.inspirationRecipe)});
$('#recipeSearch')?.addEventListener('input',e=>{const q=e.target.value.toLowerCase();renderBank(recipes.filter(r=>(r.name+' '+r.ingredients.join(' ')+' '+r.tags.join(' ')).toLowerCase().includes(q)))});
$$('[data-recipe-tag]').forEach(b=>b.addEventListener('click',()=>{const t=b.dataset.recipeTag;renderBank(t==='alla'?recipes:recipes.filter(r=>['frukost','lunch','middag','mellanmål'].includes(t)?window.malixRecipeMealCategory(r,t):r.tags.includes(t)))}));
function budgetOk(r){return state.budget==='any'||!state.budget||r.budget===state.budget} function timeOk(r){return !state.time||r.time<=Number(state.time)} function tagOk(r){return !state.tag||state.tag==='överraska'||r.tags.includes(state.tag)}
$('#showSuggestions')?.addEventListener('click',()=>renderCards('#suggestions',recipes.filter(r=>budgetOk(r)&&timeOk(r)&&tagOk(r)).sort(()=>Math.random()-.5).slice(0,3)));
function textMatch(r,q){q=q.toLowerCase().trim();return (r.name+' '+r.ingredients.join(' ')+' '+r.leftovers.join(' ')).toLowerCase().includes(q)}
function rescueTerms(q){return [...new Set(String(q||'').split(',').map(x=>canonicalName(x)).filter(Boolean))]}
function rescueFoodMatch(food,term){
  food=canonicalName(food);term=canonicalName(term);
  if(!food||!term)return false;
  if(food===term)return true;
  const words=food.split(' ');
  return words.includes(term);
}
function rescueNameMatch(name,term){
  name=canonicalName(name);term=canonicalName(term);
  if(!name||!term)return false;
  return name.split(' ').some(word=>word===term||word.startsWith(term));
}
function rescueTermStrength(r,term){
  const ingredients=(r.ingredients||[]).map(x=>parseIngredient(x).name).filter(Boolean);
  if(ingredients[0]&&rescueFoodMatch(ingredients[0],term))return 6;
  if(rescueNameMatch(r.name||'',term))return 5;
  return 0;
}
function rescueScore(r,terms){
  const strengths=terms.map(term=>rescueTermStrength(r,term));
  return {strongMatched:strengths.filter(Boolean).length,totalStrength:strengths.reduce((sum,x)=>sum+x,0)};
}
if(appIDB){
 let priorOwner,priorStock;
 document.addEventListener('malix-transactional-updated',()=>{
  const owner=appIDB.ready()?appIDB.sessionIdentity():null;
  const stock=inventoryAccess()?appIDB.get('malix-smart-kitchen-v1'):null;
  if(owner!==priorOwner||stock!==priorStock){
   for(const id of ['#ingredientResults','#leftoverResults'])$(id)?.replaceChildren();
   if(owner!==priorOwner||stock===null)for(const id of ['#ingredientInput','#leftoverInput'])if($(id))$(id).value='';
   priorOwner=owner;priorStock=stock;
  }
 });
}
function searchKitchenRecipes(input,target,rescue=false){
 if(appIDB&&(!appFoodReady()||(rescue&&!inventoryAccess()))){$(target)?.replaceChildren();return}
 const terms=[...new Set(String($(input).value||'').split(',').map(x=>window.malixKitchenIdentityName(x)).filter(Boolean))];
 if(!terms.length){renderCards(target,[],'Skriv en vara först.');return}
 const stock=window.malixGetKitchenStock(),ready=stock.filter(x=>['prepared','leftover'].includes(x.kind)&&terms.includes(window.malixKitchenIdentityName(x.item)));
 const rawTerms=terms.filter(t=>!ready.some(x=>window.malixKitchenIdentityName(x.item)===t)||stock.some(x=>!['prepared','leftover'].includes(x.kind)&&window.malixKitchenIdentityName(x.item)===t));
 const ranked=recipes.map(r=>{const rows=window.malixAssessRecipeSnapshot(r,stock);return {r,rows,hits:rows.filter(x=>rawTerms.includes(window.malixKitchenIdentityName(x.food))).length,enough:rows.filter(x=>x.status==='enough').length}}).filter(x=>x.hits>0).sort((a,b)=>b.hits-a.hits||b.enough-a.enough).slice(0,12);
 const root=$(target);root.replaceChildren();
 for(const row of ready){const box=document.createElement('article');box.className='recipe-card';box.textContent=row.item+' · '+window.malixKitchenKindLabel(row)+' · '+row.place+' · '+row.amount+' (registrerad mängd; kontrollera själv om maten kan användas)';root.append(box)}
 for(const x of ranked){const box=document.createElement('article'),title=document.createElement('h3'),note=document.createElement('p'),button=document.createElement('button');box.className='recipe-card';title.textContent=x.r.name;note.textContent=window.malixRecipeAvailabilityText(x.rows);button.type='button';button.className='primary';button.textContent='Öppna recept';button.onclick=()=>window.openRecipe(x.r.id);box.append(title,note,button);root.append(box)}
 if(!root.childNodes.length)root.textContent='Inget recept med exakt matchande råvara hittades.';
}
$('#ingredientSearch')?.addEventListener('click',()=>searchKitchenRecipes('#ingredientInput','#ingredientResults'));
$('#leftoverSearch')?.addEventListener('click',()=>searchKitchenRecipes('#leftoverInput','#leftoverResults',true));
const lowEnergy={none:['macka','fil'],five:['macka','fil','fetaostkram'],simple:['potatissoppa','potatisbullar','fiskpanetter']};$$('[data-energy]').forEach(b=>b.addEventListener('click',()=>renderCards('#lowEnergyResults',lowEnergy[b.dataset.energy].map(id=>recipes.find(r=>r.id===id)))));
window.openRecipe=id=>{const r=recipes.find(x=>x.id===id);if(!r)return;const facts=[r.servings?`🍽️ ${r.servings} portioner`:null,r.prepTime!=null?`🔪 Förberedelse ${r.prepTime} min`:null,r.cookTime!=null?`🔥 Tillagning ${r.cookTime} min`:null,r.time?`⏱️ Totalt cirka ${r.time} min`:null,r.oven?`🌡️ Ugn ${r.oven}`:null,r.heat?`🔥 ${r.heat}`:null].filter(Boolean);const before=facts.length||r.equipment?.length||r.timeNote?`<section class="panel calm"><h3>Innan du börjar</h3>${facts.length?`<p>${facts.join(' · ')}</p>`:''}${r.timeNote?`<p>${r.timeNote}</p>`:''}${r.equipment?.length?`<p><strong>Ta fram:</strong> ${r.equipment.join(', ')}.</p>`:''}</section>`:'';const doneness=r.doneness?`<section class="panel calm"><h3>✓ Hur vet jag att det är klart?</h3><p>${r.doneness}</p></section>`:'';const draft=!r.recipeStandard?`<div class="note"><strong>Receptet håller på att förtydligas.</strong> Det finns i receptbanken, men mängder och steg är ännu inte genomgångna enligt den nya receptstandarden.</div>`:'';$('#recipeDetail').innerHTML=`<article class="recipe-detail"><div class="meta"><span class="badge">${r.emoji}</span><span class="badge">⏱️ ${r.time} min</span><span class="badge">${r.budget==='low'?'💰 Billigt':'💰💰 Mellan'}</span></div><h2>${r.name}</h2>${draft}${before}<h3>Det här behöver du</h3><ul class="ingredient-list">${r.ingredients.map(x=>`<li>${x}</li>`).join('')}</ul><h3>En sak i taget</h3><ol class="steps">${r.steps.map(x=>`<li>${x}</li>`).join('')}</ol>${r.tip?`<div class="panel calm"><strong>Malix tips</strong><p>${r.tip}</p></div>`:''}${doneness}<div class="panel calm"><h3>När maten är lagad</h3><p>Öppna receptet påverkar inte lagret. Tryck först när du faktiskt har lagat maten.</p><button class="primary" type="button" onclick="markRecipeCooked('${r.id}')">✓ Jag lagade detta</button><p id="recipeCookStatus" class="status" aria-live="polite"></p></div><button type="button" class="secondary" data-calm-open="everyday">Matglädje &amp; kunskap</button></article>`;show('recipe')};
if(!appIDB)$('#mealForm')?.addEventListener('submit',e=>{e.preventDefault();if(window.malixFoodDayLocked?.(window.malixSelectedDateKey||window.malixLocalDateKey?.(new Date())))return;const v=Object.fromEntries(new FormData(e.currentTarget).entries());const items=typeof window.malixMealDraftGet==='function'?window.malixMealDraftGet(e.currentTarget):[];const a=window.malixFoodStorage.read('malix-meals');a.unshift({...v,items,date:new Date().toISOString()});window.malixFoodStorage.write('malix-meals',a);e.currentTarget.reset();$('#mealSaved').textContent='Måltiden är sparad ✓';renderMeals()});
function renderMeals(){const a=appIDB?(appIDB.ready()?appIDB.read('malix-meals'):[]):JSON.parse(localStorage.getItem('malix-meals')||'[]');const el=$('#mealHistory');if(el)el.innerHTML=a.slice(0,10).map(m=>`<article class="recipe-card"><h3>${foodEscape(m.meal)}</h3><p>${foodEscape(m.food)}</p><small>${foodEscape(m.portion)} ${foodEscape(m.taste)} ${foodEscape(m.satiety)}</small></article>`).join('')}
// Compatibility form is detached by calm navigation. If mounted, bind its draft to the original owner and date.
if(!appIDB)for(const type of ['focusin','input'])$('#dailyReflection')?.addEventListener(type,e=>{const f=e.currentTarget;if(!f._malixDayOrigin){try{f._malixDayOrigin=window.malixDayReflectionOrigin?.()}catch{}}});
if(!appIDB)$('#dailyReflection')?.addEventListener('submit',e=>{e.preventDefault();const st=$('#reflectionSaved');try{if(typeof window.malixSaveFoodReflection!=='function')throw new Error('Reflektionen är inte redo att sparas. Försök igen.');const form=e.currentTarget;if(form.isConnected===false)throw Error('Den gamla reflektionens formulär är inte längre öppet.');const origin=form.isConnected===true?form._malixDayOrigin:null;if(form.isConnected===true&&!origin)throw Error('Öppna reflektionen igen innan du sparar.');const v=Object.fromEntries(new FormData(form).entries());window.malixSaveFoodReflection(v,origin);if(origin)form._malixDayOrigin=window.malixDayReflectionOrigin?.();if(st)st.textContent='Sparat för idag ✓'}catch(error){if(st)st.textContent=error?.message||'Reflektionen kunde inte sparas. Försök igen.'}});
