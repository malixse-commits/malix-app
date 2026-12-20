(() => {
 const main=document.querySelector('main'),home=document.querySelector('#home');if(!main||!home)return;
 const SHOP='malix-shopping-list-v1',transactional=window.malixActiveStorage;
 const ownerKey=()=>transactional?(transactional.ready()?transactional.sessionIdentity():null):localStorage.getItem('malixLocalOwnerV1');
 const localDateFor=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const localDate=()=>localDateFor(new Date());
 window.malixLocalDateKey=window.malixLocalDateKey||localDateFor;
 window.malixMealDateKey=window.malixMealDateKey||(meal=>meal?.date?localDateFor(new Date(meal.date)):transactional?null:localDate());
 window.malixOverviewKey=window.malixOverviewKey||(()=>localDate());
 const read=(k,f)=>{try{return JSON.parse((transactional?transactional.get(k):localStorage.getItem(k))||JSON.stringify(f))}catch{return f}};
 const esc=s=>String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#39;'}[m]));
 function ensureView(id){let s=document.querySelector(`#${id}`);if(!s||!s.matches('main > .view')){s=document.createElement('section');s.id=id;s.className='view';main.appendChild(s)}return s}
 // 3H.5: in-memory navigation only; never save navigation or reuse across accounts.
 const foodViews=new Set(['foodHub','foodToday','foodHelpHub','foodLog','kitchenHub','freeShoppingList','smartKitchen','recipeBank','recipe','weekPlan','finder','everyday','leftovers','ingredient','lowEnergy','foodPlanRecipeHub','dailyOverview']);
 const parents=new Map();let kitchenReturn=null;
 const currentKitchenMode=()=>document.querySelector('#smartKitchen [data-kitchen-back]')?.dataset.navBack==='freeShoppingList'?'shopping':'stock';
 const activeView=()=>main.querySelector(':scope > .active-view');
 const account=()=>window.malixAccountDataReady?.(true)===true?ownerKey():null;
 const usable=(node,view)=>node?.isConnected&&view?.contains(node)&&!node.disabled&&node.getClientRects().length>0&&!node.closest('[hidden]');
 const labelFor=id=>({foodHub:'Mat & mitt kök',foodToday:'Min mat idag',foodLog:'Måltiden',foodHelpHub:'Inspiration',kitchenHub:'Mitt kök',smartKitchen:'Mitt förråd',freeShoppingList:'Jag ska handla',recipeBank:'Receptbanken',recipe:'Receptet',weekPlan:'Veckomat',finder:'Matförslag',everyday:'Matglädje & kunskap',leftovers:'Rädda maten',ingredient:'Råvarusökning',lowEnergy:'Enkla idéer',dailyOverview:'Dagens översikt'})[id]||'Tillbaka';
 const focusHeading=view=>{const heading=view?.querySelector('h2,h3');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}};
 const stableAttrs=['data-finder-open','data-inspiration-recipe','data-user-open','data-week-open','data-book','data-calm-open','data-kitchen-inspiration','data-kitchen-filter','data-food-history-open','data-simple-action','data-knowledge-topic','data-free-shop-check','data-free-shop-delete','id'];
 function captureOrigin(trigger){
   const view=activeView(),owner=account();if(!view||!foodViews.has(view.id)||!owner)return null;
   const node=view.contains(trigger)?trigger:view.contains(document.activeElement)?document.activeElement:null;
   const attr=node&&stableAttrs.find(a=>node.hasAttribute(a));
   return {id:view.id,owner,scroll:window.scrollY,node,attr,value:attr?node.getAttribute(attr):null,kitchenMode:view.id==='smartKitchen'?currentKitchenMode():null};
 }
 function remember(id,trigger){const origin=captureOrigin(trigger);if(!origin||id===origin.id||!foodViews.has(id))return;
   // Navigating directly to an ancestor must not form a back-navigation loop.
   let cursor=origin.id;const seen=new Set();
   while(parents.has(cursor)&&!seen.has(cursor)){seen.add(cursor);const next=parents.get(cursor).id;if(next===id){parents.delete(origin.id);return}cursor=next}
   parents.set(id,origin);
 }
 function restore(origin){
   if(!origin||origin.owner!==account())return false;
   const view=document.getElementById(origin.id);if(!view)return false;
   if(origin.id==='recipe'&&!view.querySelector('#recipeDetail .recipe-detail'))return false;
   main.querySelectorAll(':scope > .view').forEach(v=>v.classList.toggle('active-view',v===view));
   // Existing DOM keeps search, page, expanded sections and filter selection.
   // Owners already invalidate sensitive results when their source changes.
   if(origin.id==='smartKitchen')window.malixRenderSmartKitchen?.(currentKitchenMode()!==origin.kitchenMode?origin.kitchenMode:undefined);
   if(origin.id==='freeShoppingList')renderShoppingView('',true);
   let node=origin.node;
   if(!usable(node,view)&&origin.attr)node=Array.from(view.querySelectorAll('['+origin.attr+']')).find(b=>b.getAttribute(origin.attr)===origin.value&&usable(b,view));
   if(!usable(node,view))node=null;
   window.scrollTo({top:origin.scroll,behavior:'instant'});
   if(node){node.focus({preventScroll:true});const rect=node.getBoundingClientRect();if(rect.top<0||rect.bottom>innerHeight)node.scrollIntoView({block:'nearest',behavior:'instant'})}
   else{focusHeading(view);window.scrollTo({top:0,behavior:'instant'})}
   updateBack(view.id);
   return true;
 }
 function updateBack(id){const view=document.getElementById(id),back=view?.querySelector(':scope > .back');if(!back||!foodViews.has(id))return;
   if(!back.dataset.baseBackText)back.dataset.baseBackText=back.textContent;
   const origin=id==='smartKitchen'&&currentKitchenMode()==='shopping'&&kitchenReturn?kitchenReturn:parents.get(id);back.textContent=origin&&origin.owner===account()?'← '+(origin.id==='smartKitchen'&&origin.kitchenMode==='shopping'?'Automatisk PLUS-lista':labelFor(origin.id)):back.dataset.baseBackText;
 }
 function returnToStock(){const origin=kitchenReturn;kitchenReturn=null;return restore(origin)}
 function goBack(id,fallback){if(id==='smartKitchen'&&currentKitchenMode()==='shopping'&&kitchenReturn&&returnToStock())return;const origin=parents.get(id);parents.delete(id);if(restore(origin))return;show(fallback)}
 const previousRecipeOpen=window.openRecipe;
 window.openRecipe=function(id,...args){
   const origin=captureOrigin(document.activeElement);
   const result=previousRecipeOpen?.call(this,id,...args);
   if(activeView()?.id==='recipe'){
     if(origin&&origin.id!=='recipe')parents.set('recipe',origin);
     focusHeading(activeView());window.scrollTo({top:0,behavior:'instant'});updateBack('recipe');
   }
   return result;
 };
 let routeOwner=ownerKey();
 function clearRoutesOnAccount(){const owner=ownerKey();if(owner!==routeOwner||!owner){parents.clear();kitchenReturn=null;routeOwner=owner;const list=document.querySelector('#freeShoppingList');if(list){list.removeAttribute('data-list-owner');list.querySelector('#freeShoppingInput')&&(list.querySelector('#freeShoppingInput').value='');list.querySelector('#freeShoppingStatus')?.replaceChildren();list.querySelector('#freeShoppingItems')?.replaceChildren()}const search=document.querySelector('#recipeSearch');if(search){search.value='';search.dispatchEvent(new Event('input',{bubbles:true}))}for(const id of foodViews){const back=document.getElementById(id)?.querySelector(':scope > .back');if(back?.dataset.baseBackText)back.textContent=back.dataset.baseBackText}}}
 for(const event of ['malix-account-data-ready','malix-cloud-updated','malix-entitlement-changed'])document.addEventListener(event,clearRoutesOnAccount);
 window.addEventListener('storage',clearRoutesOnAccount);
 function show(id,kitchenMode='stock'){if(id==='home'){parents.clear();kitchenReturn=null}if(id==='foodHelpHub')closeBook();document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));if(id==='freeShoppingList')renderShoppingView();if(id==='recipeBank')window.MalixUserRecipes?.renderList();if(id==='smartKitchen')window.malixRenderSmartKitchen?.(kitchenMode);document.querySelector(`main > #${id}`)?.classList.add('active-view');if(id==='home'||id==='dailyOverview')setTimeout(renderOverview,0);if(id==='foodToday')setTimeout(()=>{renderFoodToday();window.malixRenderNutritionSummary?.()},0);if(id==='reflectionOverview')document.dispatchEvent(new CustomEvent('malix-reflection-overview-open'));if(['foodHub','foodToday','foodHelpHub','kitchenHub','freeShoppingList','foodLog','recipeBank','weekPlan','finder','everyday','smartKitchen','leftovers','ingredient','lowEnergy'].includes(id)){const h=document.querySelector('#'+id+' h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true})}}updateBack(id);window.scrollTo({top:0,behavior:foodViews.has(id)||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
 function backLabel(back){return back==='home'?'Hem':back==='foodHub'?'Mat & mitt kök':back==='dayHub'?'Min dag':'Tillbaka'}
 function makeHub(id,title,lead,items,back='home'){const s=ensureView(id);s.innerHTML=`<button type="button" class="back" data-nav-back="${back}">← ${backLabel(back)}</button><p class="eyebrow">En sak i taget</p><h2>${title}</h2><p class="subtitle">${lead}</p><div class="choice-grid">${items.map(x=>`<button type="button" class="choice-card" data-calm-open="${x[0]}"><span>${x[1]}</span><strong>${x[2]}</strong><small>${x[3]}</small></button>`).join('')}</div>`}
 const legacyFoodDashboard=home.querySelector('.dashboard-panel');
 const foodToday=ensureView('foodToday');
 foodToday.innerHTML=`<button type="button" class="back" data-nav-back="foodHub">← Mat & mitt kök</button><p class="eyebrow">Mat</p><h2>🍽️ Min mat idag</h2><p class="subtitle">Du kan lägga till en måltid eller bara se tillbaka på det du redan sparat.</p><section class="panel calm" style="margin-bottom:16px"><h3>🍽️ Det här har jag ätit idag</h3><div id="foodTodayMeals"></div></section><div id="foodTodayDashboardHost"></div><div class="choice-grid" style="margin-top:16px"><button type="button" class="choice-card" data-calm-open="foodLog"><span>📝</span><strong>Logga min mat</strong><small>Lägg till en måltid eller gå tillbaka till en tidigare dag.</small></button><button type="button" class="choice-card" data-food-history-open><span>📅</span><strong>Historik & Min matstund</strong><small>Se tidigare måltider eller reflektera om du vill.</small></button></div>`;
 if(legacyFoodDashboard)foodToday.querySelector('#foodTodayDashboardHost')?.appendChild(legacyFoodDashboard);else foodToday.querySelector('#foodTodayDashboardHost').innerHTML='<section class="panel calm"><p>Matöversikten laddas när matmodulen är klar.</p></section>';
 const foodHub=ensureView('foodHub');
 // Original inline illustrations, no external image requests.
 const art={
 eaten:'<ellipse cx="160" cy="90" rx="98" ry="76" fill="#fff8e9"/><ellipse cx="160" cy="90" rx="77" ry="58" fill="#f2d89e"/><path d="M101 80q38-39 76 0t45 3M103 101q35-35 70 0t46 6M120 123q35-30 65 0" fill="none" stroke="#dcaa55" stroke-width="9" stroke-linecap="round"/><g fill="#a74732"><circle cx="128" cy="68" r="13"/><circle cx="191" cy="110" r="12"/><circle cx="166" cy="77" r="10"/></g><g fill="#597c4f"><ellipse cx="202" cy="65" rx="9" ry="22" transform="rotate(35 202 65)"/><ellipse cx="143" cy="117" rx="9" ry="22" transform="rotate(-45 143 117)"/></g><path d="M37 40v38q0 12 10 12v54m-10-66h20m0-38v38q0 12-10 12M274 39v105" stroke="#82644d" stroke-width="4" fill="none" stroke-linecap="round"/>',
 inspire:'<path d="M158 26V3" stroke="#514335" stroke-width="15" stroke-linecap="round"/><ellipse cx="160" cy="99" rx="107" ry="77" fill="#51483c"/><ellipse cx="160" cy="99" rx="94" ry="64" fill="#746552"/><path d="M90 74q38-31 70 0t64 0M90 113q40-32 73 0t60 0" fill="none" stroke="#efbc66" stroke-width="19" stroke-linecap="round"/><g fill="#ad4f37"><circle cx="110" cy="96" r="13"/><circle cx="203" cy="109" r="15"/><circle cx="173" cy="61" r="11"/></g><g fill="#73925b"><path d="M124 124q-34-22-13-40 35 9 13 40M186 92q-14-32 19-33 10 22-19 33M154 105q-27-9-24-34 34 3 24 34"/></g>',
 kitchen:'<rect x="30" y="13" width="260" height="154" rx="12" fill="#a9815b"/><rect x="42" y="24" width="236" height="132" rx="6" fill="#f4e3c9"/><path d="M42 91h236" stroke="#987654" stroke-width="7"/><g stroke="#b89975" stroke-width="2"><rect x="58" y="36" width="49" height="50" rx="8" fill="#d6b071"/><rect x="118" y="44" width="47" height="42" rx="7" fill="#9ea77c"/><rect x="176" y="29" width="43" height="57" rx="7" fill="#cf9374"/><rect x="229" y="42" width="32" height="44" rx="6" fill="#ddd4a4"/></g><g fill="#725b45"><rect x="57" y="31" width="51" height="9" rx="3"/><rect x="117" y="39" width="49" height="9" rx="3"/><rect x="175" y="24" width="45" height="9" rx="3"/></g><path d="M56 128h98l-11 24H67z" fill="#bc8d57"/><g fill="#b95d41"><circle cx="78" cy="124" r="17"/><circle cx="110" cy="120" r="16"/></g><g fill="#648253"><ellipse cx="130" cy="121" rx="19" ry="15"/><path d="M190 151v-45h17v45m5 0v-32h18v32m6 0v-46h17v46"/></g>',
 shopping:'<path d="M77 72h171l-16 94H92z" fill="#b98e60" stroke="#95704a" stroke-width="3"/><path d="M105 79V54q0-34 40-34t40 34v25m-49 0V58q0-31 34-31t34 31v21" fill="none" stroke="#a27c54" stroke-width="8"/><path d="M97 103h131m-129 21h125m-121 21h119" stroke="#e1bd8d" stroke-width="3"/><path d="M111 78V31q0-16 13-16t14 16v47" fill="#d8a65f"/><g fill="#6c8c58"><path d="M166 78q-30-52-6-58 24 7 22 58M183 78q-9-52 15-55 18 27-15 55M202 79q5-40 30-45 11 25-30 45"/></g><circle cx="147" cy="68" r="18" fill="#ae4c35"/><circle cx="221" cy="71" r="18" fill="#d8a64d"/>'
 };
 const foodCard=(image,target,title,sub)=>'<button type="button" class="food-entry" data-calm-open="'+target+'"><svg viewBox="0 0 320 180" aria-hidden="true" focusable="false" class="food-art food-art-'+image+'">'+art[image]+'</svg><span class="food-entry-copy"><strong>'+title+'</strong><small>'+sub+'</small></span></button>';
 foodHub.innerHTML=`<button type="button" class="back" data-nav-back="home">← Hem</button><p class="eyebrow">En sak i taget</p><h2>Mat & mitt kök</h2><p class="subtitle">Matglädje, inspiration och lite hjälp i vardagen.</p><div class="food-entry-grid">${foodCard('eaten','foodToday','Jag har ätit','Min måltid')}${foodCard('inspire','foodHelpHub','Inspirera mig','Vad ska jag äta?')}${foodCard('kitchen','kitchenHub','Mitt kök','Det jag har hemma')}${foodCard('shopping','freeShoppingList','Jag ska handla','Min handlingslista')}</div><nav class="food-shortcuts" aria-label="Mer om mat"><button type="button" data-calm-open="recipeBank">Recept</button><button type="button" data-calm-open="weekPlan">Veckomat</button><button type="button" data-food-history-open>Historik</button><button type="button" data-calm-open="everyday">Matglädje &amp; kunskap</button></nav>`;

 const foodHelpHub=ensureView('foodHelpHub');
 // Decorative line drawings use only fixed shapes. Personal text stays in the finder.
 const berry='<circle r="8" fill="#b84e41"/><path d="M0 -7q-8 -13 -14 -6q4 7 14 6" fill="#638048"/>';
 const sprig='<path d="M0 0Q15 -15 32 -17M10 -8Q5 -25 19 -28Q23 -17 10 -8M18 -12Q27 -4 36 -10Q30 -19 18 -12" fill="#638048"/>';
 const bowl='<ellipse cx="70" cy="68" rx="43" ry="5" fill="#493127" opacity=".12"/><path d="M31 38h78Q104 63 81 66H59Q37 63 31 38" fill="#427268"/><ellipse cx="70" cy="38" rx="39" ry="9" fill="#fff7df"/>';
 const bookEntries=[
  ['frukost','Frukost','En god början','#f8e6c6',bowl+'<path d="M90 36l25 -23" stroke-width="5"/><g transform="translate(61 34)">'+berry+'</g><circle cx="76" cy="37" r="5" fill="#626085"/><circle cx="47" cy="37" r="4" fill="#626085"/>'],
  ['dinner','Lunch & middag','Hitta något gott','#e2e8cf','<ellipse cx="70" cy="45" rx="49" ry="26" fill="#fffaf0"/><ellipse cx="70" cy="45" rx="36" ry="17" fill="#edb652"/><path d="M43 40q20 -14 47 5T58 51T78 37" stroke="#fff3ca" stroke-width="4" fill="none"/><g transform="translate(69 40)">'+sprig+'</g><g transform="translate(53 42)">'+berry+'</g>'],
  ['easy','När orken är liten','Enkelt får också vara gott','#f4dacb','<path d="M99 28q24 -4 12 16l-12 3" fill="none" stroke-width="4"/><path d="M62 24h40q0 34 -12 34H74Q62 55 62 24" fill="#739790"/><ellipse cx="82" cy="24" rx="20" ry="5" fill="#995437"/><path d="M19 58l37 -25 26 25v7H19Z" fill="#c47d3e"/><path d="M19 58l37 -25 26 25Z" fill="#ffe2a0"/><path d="M75 14q-4 -4 1 -9m10 9q-4 -4 1 -9" fill="none"/>'],
  ['home','Det jag har hemma','Ta vara på det som finns','#dce9df','<g transform="translate(85 33)">'+sprig+'</g><path d="M91 32Q84 22 75 29L45 62Q46 69 60 60L94 40Z" fill="#ed9647"/><g transform="translate(51 37) scale(1.7)">'+berry+'</g><path d="M27 42h85l-8 26H35Z" fill="#d9a762"/><path d="M32 51h76M34 59h72"/>'],
  ['favorites','Mina favoriter','Gott en gång till','#f5dedd','<path d="M70 68C20 37 40 -1 70 26C101 -1 120 37 70 68Z" fill="#be544c"/><path d="M48 33q1 -10 10 -9" stroke="#ffdfc9" stroke-width="4" fill="none"/>'],
  ['new','Prova något nytt','En smak att upptäcka','#f4eabe',bowl+'<path d="M69 4Q68 25 51 25Q68 26 69 42Q72 26 88 25Q72 25 69 4M99 7L102 16L111 19L102 22L99 29L96 22L87 19L96 16Z" fill="#efb044"/>']
 ];
 foodHelpHub.innerHTML=`<button type="button" class="back" data-nav-back="foodHub">← Mat & mitt kök</button>
 <div class="book-cover"><h2>Inspirera mig</h2><p>Vad skulle smaka gott idag?</p>
 <div class="book-grid">${bookEntries.map(([key,title,sub,color,drawing])=>`
 <button type="button" data-book="${key}">
 <svg viewBox="0 0 140 80" aria-hidden="true" focusable="false" style="background:${color}" stroke="#593f31" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${drawing}</svg>
 <strong>${title}</strong><small>${sub}</small></button>`).join('')}</div>
 <div class="book-links"><button class="secondary" data-calm-open="finder">Hjälp mig välja</button>
 <button class="secondary" data-calm-open="recipeBank">Bläddra i receptbanken</button></div></div>
 <div class="book-page" hidden></div>`;
 const cover=foodHelpHub.querySelector('.book-cover'),page=foodHelpHub.querySelector('.book-page');
 function closeBook(){
   page.replaceChildren();page.hidden=true;cover.hidden=false;
 }
 function openBook(button,returnToKitchen=false){
   const entry=bookEntries.find(([id])=>id===button.dataset.book);
   if(!entry)return;
   const [key,title]=entry;
   cover.hidden=true;page.hidden=false;
   window.malixShowBookPage(page,key,title,()=>{
     closeBook();
     if(returnToKitchen){
       goBack('foodHelpHub','smartKitchen');
       document.querySelector('#smartKitchen [data-kitchen-inspiration="home"]')?.focus();
     }else button.focus();
   });
   if(returnToKitchen){const back=page.querySelector('[data-choose]');if(back)back.textContent='← Mitt förråd'}
 }
 foodHelpHub.querySelectorAll('[data-book]').forEach(button=>button.onclick=()=>openBook(button));
 for(const event of ['malix-account-data-ready','malix-cloud-updated','malix-recipe-favorites-changed','malix-user-recipes-updated','malix-smart-kitchen-updated','malix-food-preferences-changed','malix-entitlement-changed']){
   document.addEventListener(event,closeBook);
 }
 if(transactional){
  let bookSource;
  document.addEventListener('malix-transactional-updated',()=>{
   const source=transactional.ready()?JSON.stringify([transactional.sessionIdentity(),transactional.foodPlan(),
     ...['malix-meals','malix-cooked-recipes','malix-recipe-favorites-v1','malix-user-recipes-v1','malix-food-preferences-v1','malix-smart-kitchen-v1'].map(k=>transactional.get(k))]):null;
   if(source!==bookSource){closeBook();bookSource=source}
  });
 }
 window.addEventListener('storage',closeBook);
 const foodPlanRecipeHub=ensureView('foodPlanRecipeHub');
 foodPlanRecipeHub.innerHTML=`<button type="button" class="back" data-nav-back="foodHub">← Mat & mitt kök</button><p class="eyebrow">En sak i taget</p><h2>📅 Planera & recept</h2><p class="subtitle">Välj om du vill planera framåt eller leta efter något att laga.</p><section class="panel"><div class="stack-buttons"><button type="button" data-calm-open="weekPlan">📅 Min veckomat</button><button type="button" data-calm-open="recipeBank">📖 Receptbank</button></div></section>`;
 const kitchenHub=ensureView('kitchenHub');
 kitchenHub.innerHTML=`<button type="button" class="back" data-nav-back="foodHub">← Mat & mitt kök</button><h2>Mitt kök</h2><p class="subtitle">Vad finns redan hemma?</p><div class="kitchen-entry-grid">${foodCard('kitchen','smartKitchen','Kyl, frys & skafferi','Förråd, färdiglagad mat och rester · PLUS')}${foodCard('inspire','leftovers','Rädda maten','Hitta idéer till det du vill använda')}${foodCard('shopping','freeShoppingList','Jag ska handla','Manuell lista och PLUS-lista')}</div>`;
 makeHub('dayHub','🗓️ Min dag','Välj om du vill planera framåt eller se tillbaka.',[['myTime','🗓️','Kalender & min tid','Dagens fyrkanter, tider, planering och låsning av dagen.'],['reflectionOverview','🌙','Reflektion & återblick','Dagens sammanfattning, veckor och mönster att lägga märke till.']]);
 makeHub('homeHub','Mitt hem – Städa i fyrkanter','Ta hand om ditt hem utan att glömma dig själv.',[['cleaningToday','🧹','Dagens städning','Se vad som kan behöva göras och vad som kan vänta.'],['cleaningStep','🌱','En fyrkant i taget','När du behöver hjälp att börja med en liten sak.'],['cleaningStructure','⚙️','Min hemstruktur','Min städvecka, mina rum, städintervall och historik.'],['cleaningFinish','🌿','Glöm inte dig själv','Se vad du faktiskt har gjort och ge dig själv utrymme för återhämtning.']]);
 document.querySelector('#homeHub').insertAdjacentHTML('beforeend','<details class="panel" data-cleaning-depth style="margin-top:18px"><summary style="min-height:44px;cursor:pointer"><strong>Städtips och fördjupning</strong></summary><div id="cleaningTipsHost"></div><div id="cleaningMaterialHost"></div></details><div id="cleaningFarmorsHost"></div>');
 const overview=ensureView('dailyOverview');overview.innerHTML=`<button type="button" class="back" data-nav-back="home">← Hem</button><p class="eyebrow">Idag</p><h2>🌞 Dagens översikt</h2><p id="homeOverviewDate" class="subtitle"></p><div id="homeOverviewGrid" class="recipe-grid"></div><section class="panel" style="margin-top:18px"><h3>🍽️ Matöversikt</h3><div id="homeMealStatus" class="meal-status-grid"></div><p class="note">Det du sparar är ett minnesstöd, inte en bedömning av vad kroppen behöver.</p><button type="button" class="secondary" data-calm-open="everyday">Matglädje &amp; kunskap</button></section>`;
 const settingsHub=ensureView('settingsHub');settingsHub.innerHTML=`<button type="button" class="back" data-nav-back="home">← Hem</button><p class="eyebrow">En sak i taget</p><h2>⚙️ Inställningar</h2><p class="subtitle">Konto, synkning och inställningar för appen.</p><div id="settingsCloudHost"></div><div id="settingsFoodHost"></div>`;
 home.innerHTML=`<div class="hero-card"><p class="eyebrow">Malix</p><h2>En sak i taget</h2><p>Vad behöver du just nu?</p></div><div class="choice-grid calm-main-grid"><button type="button" class="choice-card" data-calm-open="foodHub"><span>🍽️</span><strong>Mat & mitt kök</strong><small>Äta, laga, planera och handla.</small></button><button type="button" class="choice-card" data-calm-open="dayHub"><span>🗓️</span><strong>Min dag</strong><small>Planera dagen eller se tillbaka på det som hänt.</small></button><button type="button" class="choice-card" data-calm-open="homeHub"><span>🧹</span><strong>Mitt hem</strong><small>Städning med så mycket stöd du behöver.</small></button><button type="button" class="choice-card" data-calm-open="careHub"><span>🌿</span><strong>Ta hand om mig</strong><small>Återhämtning, rörelse och inre kompass.</small></button></div><section class="panel calm" data-home-cleaning-plan style="margin-top:10px"><h3 style="font-size:1rem;margin-bottom:6px">Ditt planerade rum idag</h3><p id="homeCleaningPlan" aria-live="polite" style="font-weight:600;margin-bottom:10px">Dagens plan laddas.</p><button type="button" class="secondary" data-calm-open="cleaningToday" style="width:100%;min-height:44px;text-align:left">Öppna dagens städning</button></section><section class="panel calm" style="margin-top:10px"><button type="button" class="secondary" data-calm-open="dailyOverview" style="width:100%;text-align:left"><strong>Idag</strong><span style="float:right">→</span></button></section><section class="panel" style="margin-top:10px"><button type="button" class="secondary" data-calm-open="settingsHub" style="width:100%;text-align:left">⚙️ <strong>Inställningar</strong><span style="float:right">→</span></button></section>`;
 function todayMeals(){const d=localDate();try{return (transactional?transactional.read('malix-meals'):read('malix-meals',[])).filter(x=>window.malixMealDateKey(x)===d)}catch{return []}}
 function renderFoodToday(){const root=document.querySelector('#foodTodayMeals');if(!root)return;if(transactional&&!transactional.ready()){root.textContent='Matregistreringar visas när kontot är redo.';return}const meals=todayMeals();root.innerHTML=meals.length?meals.map(m=>`<article class="recipe-card"><strong>${esc(m.meal||'Måltid')}</strong><p>${esc(m.food||'Registrerad mat')}</p>${m.portion?`<small>${esc(m.portion)}</small>`:''}</article>`).join(''):'<p class="note">Ingen mat registrerad ännu idag.</p>';window.malixRenderNutritionSummary?.()}
 function renderFoodOverview(){const meals=todayMeals(),status=document.querySelector('#homeMealStatus');if(!status)return;if(transactional&&!transactional.ready()){status.textContent='Matregistreringar visas när kontot är redo.';return}status.innerHTML=meals.length?meals.map(m=>'<article class="summary-card"><span>'+esc(m.meal||'Måltid')+'</span><strong>'+esc(m.food||'Registrerad mat')+'</strong></article>').join(''):'<p class="note">Här visas måltider du väljer att spara.</p>'}
 function renderHomePlannedRoom(){
  const target=document.querySelector('#homeCleaningPlan');if(!target)return;
  let message='Dagens plan kunde inte läsas just nu.';
  try{
   const readPlan=window.malixCleaningData?.plannedToday;
   if(typeof readPlan==='function'){
    const plan=readPlan();
    message=plan.isRest?'Idag finns utrymme för vila. Du kan också välja ett rum själv.':plan.room;
   }else if(document.readyState==='loading')message='Dagens plan laddas.';
  }catch{/* Visa inte en påhittad plan om sparade uppgifter inte går att läsa. */}
  if(target.textContent!==message)target.textContent=message;
 }
 function renderOverview(){renderHomePlannedRoom();const d=localDate(),meals=todayMeals(),times=read('malix-my-time-v1',[]).filter(x=>x.type==='event'&&x.date===d),tc={red:0,yellow:0,green:0,blue:0};times.forEach(x=>tc[x.color]!==undefined&&tc[x.color]++);const raw=read('malix-inner-compass-v1',{})[d],comps=Array.isArray(raw)?raw:(raw?[raw]:[]),cc={green:0,blue:0,red:0};comps.forEach(x=>cc[x.circle]!==undefined&&cc[x.circle]++);const cs=read('malix-cleaning-square-v2',{}),clean=Object.values(cs.done?.[d]||{}).filter(Boolean).length;const date=document.querySelector('#homeOverviewDate'),grid=document.querySelector('#homeOverviewGrid');if(date)date.textContent=new Date(d+'T12:00').toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'long'});if(grid){grid.innerHTML=`<button type="button" class="recipe-card" data-overview-open="myTime"><strong>🗓️ Min tid</strong><p>🟥 ${tc.red} · 🟨 ${tc.yellow} · 🟩 ${tc.green} · 🟦 ${tc.blue}</p></button><button type="button" class="recipe-card" data-overview-open="foodHub"><strong>🍽️ Mat</strong><p>${meals.length} registrerade måltider</p></button><button type="button" class="recipe-card" data-overview-open="homeHub"><strong>🧹 Mitt hem</strong><p>${clean} markerat som gjort</p></button><button type="button" class="recipe-card" data-overview-open="compassHub"><strong>🌿 Min inre kompass</strong><p>🟢 ${cc.green} · 🔵 ${cc.blue} · 🔴 ${cc.red}</p></button>`;grid.querySelectorAll('[data-overview-open]').forEach(card=>card.onclick=e=>{e.preventDefault();e.stopPropagation();show(card.dataset.overviewOpen)})}renderFoodOverview();renderFoodToday()}
 const shopStore=transactional||window.malixFoodStorage,shopTokens=new WeakMap();let shopPending=false;
 function shopping(){return shopStore.read(SHOP)}
 function addShoppingItems(items,source='egen'){let a=shopping(),added=0;if(transactional){const owner=account();return transactional.mutateFreeShopping({action:'add',items:items.map(x=>String(x||'').trim()).filter(Boolean),source},shopStore.token(a)).then(n=>{if(owner===account()&&owner)document.dispatchEvent(new CustomEvent('malix-shopping-updated'));return n})}items.map(x=>String(x||'').trim()).filter(Boolean).forEach(text=>{const key=text.toLowerCase();if(!a.some(i=>String(i.text||'').toLowerCase()===key&&!i.done)){a.push({id:'shop-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),text,done:false,source,createdAt:new Date().toISOString()});added++}});shopStore.write(SHOP,a);document.dispatchEvent(new CustomEvent('malix-shopping-updated'));return added}
 function renderShoppingView(message='',passive=false){const s=ensureView('freeShoppingList'),owner=account(),oldInput=s.querySelector('#freeShoppingInput'),keep=passive&&!!owner&&s.dataset.listOwner===owner,prior=keep?oldInput?.value||'':'',priorStatus=keep?s.querySelector('#freeShoppingStatus')?.textContent||'':'',focused=keep&&s.contains(document.activeElement)?document.activeElement:null,focusAttr=focused&&stableAttrs.find(attr=>focused.hasAttribute(attr)),focusValue=focusAttr?focused.getAttribute(focusAttr):null,headingFocused=focused?.matches('h2');let a;try{a=shopping()}catch(e){s.innerHTML='<button type="button" class="back" data-nav-back="foodHub">← Mat &amp; mitt kök</button><h2>Jag ska handla</h2><p role="status">'+esc(e.message)+'</p>';updateBack(s.id);return}const token=shopStore.token(a);s.dataset.listOwner=owner||'';s.innerHTML=`<button type="button" class="back" data-nav-back="foodHub">← Mat & mitt kök</button><h2>Jag ska handla</h2><p class="subtitle">Skriv själv eller öppna listan från ditt kök.</p><div class="kitchen-list-links"><div class="kitchen-current"><strong>Min handlingslista</strong><small>GRATIS · Kryssa av utan att ändra förrådet.</small></div><button type="button" class="secondary" data-calm-open="smartKitchen" data-kitchen-mode="shopping"><strong>Automatisk PLUS-lista</strong><small>Inköp från köket och recept. Bekräfta mängd när du handlar.</small></button></div><h3>Min handlingslista</h3><section class="panel"><label>Vad ska du handla?<input id="freeShoppingInput" placeholder="t.ex. mjölk, bananer eller diskmedel"></label><button type="button" class="primary" id="freeShoppingAdd">Lägg till</button><p id="freeShoppingStatus" class="status" role="status">${esc(message)}</p></section><section class="panel calm" style="margin-top:16px"><h3>Min lista</h3><div id="freeShoppingItems">${a.length?a.map(i=>`<article class="recipe-card" style="display:flex;gap:10px;align-items:center;justify-content:space-between"><label style="display:flex;gap:10px;align-items:center;flex:1"><input type="checkbox" data-free-shop-check="${esc(i.id)}" ${i.done?'checked':''}><span style="${i.done?'text-decoration:line-through;opacity:.65':''}">${esc(i.text)}</span></label><button type="button" class="secondary" data-free-shop-delete="${esc(i.id)}" aria-label="Ta bort ${esc(i.text)}">Ta bort</button></article>`).join(''):'<p class="note">Listan är tom. Skriv en vara ovan för att komma igång.</p>'}</div></section>`;s.querySelectorAll('[data-free-shop-check],[data-free-shop-delete]').forEach(b=>shopTokens.set(b,token));if(keep){s.querySelector('#freeShoppingInput').value=prior;if(!message)s.querySelector('#freeShoppingStatus').textContent=priorStatus;if(focused){const next=focusAttr&&Array.from(s.querySelectorAll('['+focusAttr+']')).find(b=>b.getAttribute(focusAttr)===focusValue&&usable(b,s));if(next)next.focus({preventScroll:true});else if(headingFocused)focusHeading(s);else s.querySelector('#freeShoppingInput')?.focus({preventScroll:true})}}updateBack(s.id)}
 function addManualShopping(){const input=document.querySelector('#freeShoppingInput'),text=input?.value.trim();if(shopPending)return;if(!text){const st=document.querySelector('#freeShoppingStatus');if(st)st.textContent='Skriv vad du vill lägga till.';return}const started=account(),done=n=>{if(!transactional||started===account()&&started){renderShoppingView(n?'Tillagt på handlingslistan ✓':'Varan finns redan på listan.');document.querySelector('#freeShoppingInput')?.focus()}},fail=e=>{if(!transactional||started===account()&&started)shopStore.report(e,'#freeShoppingStatus')};try{const result=addShoppingItems([text],'egen');if(transactional){shopPending=true;document.querySelector('#freeShoppingList').inert=true;Promise.resolve(result).then(done,fail).finally(()=>{shopPending=false;document.querySelector('#freeShoppingList').inert=false})}else done(result)}catch(e){fail(e)}}
 function changeShopping(button,action){
  if(shopPending)return;const token=shopTokens.get(button);if(!shopStore.current(token)){renderShoppingView('Listan har ändrats.',true);return}
  const id=action==='delete'?button.dataset.freeShopDelete:button.dataset.freeShopCheck,started=account();
  const success=()=>{if(transactional&&started!==account())return;renderShoppingView(action==='delete'?'Borttaget.':'Listan är uppdaterad.');if(action==='delete')document.querySelector('#freeShoppingInput')?.focus();else Array.from(document.querySelectorAll('[data-free-shop-check]')).find(b=>b.dataset.freeShopCheck===id)?.focus()};
  const failure=e=>{if(!transactional||started===account())renderShoppingView(e.message,true)};
  try{if(transactional){const op={action,id,...(action==='check'?{done:button.checked}:{})};shopPending=true;document.querySelector('#freeShoppingList').inert=true;transactional.mutateFreeShopping(op,token).then(success,failure).finally(()=>{shopPending=false;document.querySelector('#freeShoppingList').inert=false})}else{const rows=shopping(),next=action==='delete'?rows.filter(i=>String(i.id)!==String(id)):rows.map(i=>String(i.id)===String(id)?{...i,done:button.checked}:i);shopStore.write(SHOP,next,token);success()}}catch(e){failure(e)}
 }
 function backTarget(viewId){if(['finder','ingredient','lowEnergy'].includes(viewId))return'foodHelpHub';if(['recipeBank','weekPlan'].includes(viewId))return'foodHub';if(['leftovers','everyday'].includes(viewId))return'foodHub';if(viewId==='smartKitchen'||viewId==='freeShoppingList')return'kitchenHub';if(viewId==='foodLog')return'foodToday';if(viewId==='foodToday')return'foodHub';if(['myTime','reflectionOverview'].includes(viewId))return'dayHub';return'home'}
 function keepCompassOffHome(){const extra=home.querySelector('[data-calm-open="compassHub"]'),care=document.querySelector('#careHub .choice-grid');if(extra&&care){if(care.querySelector('[data-calm-open="compassHub"]'))extra.remove();else care.appendChild(extra)}}
 renderOverview();renderFoodToday();renderShoppingView();
 // Städmodulen laddas efter navigeringen. Datumskifte bevakas också när startsidan är öppen.
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',renderHomePlannedRoom,{once:true});
 else renderHomePlannedRoom();
 window.addEventListener('focus',renderHomePlannedRoom);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')renderHomePlannedRoom()});
 setInterval(()=>{if(home.classList.contains('active-view'))renderHomePlannedRoom()},30000);
 window.malixShowFoodHistoryView=()=>show('foodLog');
 document.addEventListener('click',e=>{if(e.target.closest('[data-food-history-open]')){e.preventDefault();remember('foodLog',e.target.closest('[data-food-history-open]'));window.malixOpenFoodHistoryDate?.(localDate());return}const open=e.target.closest('[data-calm-open]');if(open){e.preventDefault();const id=open.dataset.calmOpen;if(id==='smartKitchen'){const mode=open.dataset.kitchenMode||'stock';if(activeView()?.id==='smartKitchen'){if(mode==='shopping'&&currentKitchenMode()==='stock'){kitchenReturn=captureOrigin(open);show(id,mode);return}if(mode==='stock'&&currentKitchenMode()==='shopping'&&kitchenReturn&&returnToStock())return}else{kitchenReturn=null}}remember(id,open);if(id==='careHub'&&window.malixOpenCare){window.malixOpenCare();return}if(['cleaningToday','cleaningStep','cleaningStructure','cleaningFinish'].includes(id)&&window.malixOpenCleaning){window.malixOpenCleaning(id);return}if(id==='foodHelpHub'&&open.dataset.kitchenInspiration==='home'){if(window.malixAccountDataReady?.(true)!==true||(transactional?transactional.foodPlan()!=='plus':window.malixEntitlement?.status!=='plus'||window.malixEntitlement.isPlus!==true))return;show(id);const entry=cover.querySelector('[data-book="home"]');if(entry)openBook(entry,true);return}show(id,open.dataset.kitchenMode||'stock');return}if(e.target.closest('#freeShoppingAdd')){e.preventDefault();addManualShopping();return}const navBack=e.target.closest('[data-nav-back]');if(navBack){e.preventDefault();goBack(navBack.closest('.view')?.id,navBack.dataset.navBack);return}const del=e.target.closest('[data-free-shop-delete]');if(del){changeShopping(del,'delete');return}const check=e.target.closest('[data-free-shop-check]');if(check){changeShopping(check,'check');return}const recipeBack=e.target.closest('#recipe .back[data-open="recipeBank"]');if(recipeBack){e.preventDefault();e.stopImmediatePropagation();goBack('recipe','recipeBank');return}const oldBack=e.target.closest('.back[data-open="home"]');if(oldBack){const view=oldBack.closest('.view');if(view){e.preventDefault();e.stopImmediatePropagation();goBack(view.id,backTarget(view.id))}}},true);
 document.addEventListener('keydown',e=>{if(e.target?.id==='freeShoppingInput'&&e.key==='Enter'){e.preventDefault();addManualShopping()}},true);
 const hb=document.querySelector('#homeButton');if(hb)hb.onclick=e=>{e.preventDefault();show('home')};
 const obs=new MutationObserver(keepCompassOffHome);obs.observe(main,{childList:true,subtree:true});setTimeout(keepCompassOffHome,300);setTimeout(keepCompassOffHome,900);
 document.addEventListener('malix-compass-updated',renderOverview);document.addEventListener('malix-cleaning-changed',renderOverview);document.addEventListener('malix-cloud-updated',()=>{renderOverview();renderFoodToday();if(document.querySelector('main > #freeShoppingList.active-view'))renderShoppingView('',true)});document.addEventListener('malix-meals-updated',()=>{renderOverview();renderFoodToday();window.malixRenderNutritionSummary?.()});document.addEventListener('malix-day-changed',()=>{renderOverview();renderFoodToday();window.malixRenderNutritionSummary?.()});window.addEventListener('storage',()=>{renderOverview();renderFoodToday();if(document.querySelector('main > #freeShoppingList.active-view'))renderShoppingView('',true)});
 if(transactional){const update=()=>{clearRoutesOnAccount();renderOverview();if(document.querySelector('main > #freeShoppingList.active-view')&&!shopPending)renderShoppingView('',true)};for(const e of ['malix-transactional-updated','malix-account-data-ready'])document.addEventListener(e,update)}
 window.malixShoppingList={add:(items,source='recept')=>{const started=account(),result=addShoppingItems(items,source),done=n=>{if((!transactional||started===account())&&document.querySelector('main > #freeShoppingList.active-view'))renderShoppingView(n?`${n} vara${n===1?'':'or'} tillagda ✓`:'Varorna finns redan på listan.');return n};return transactional?result.then(done):done(result)},render:renderShoppingView,open:()=>show('freeShoppingList')};
})();