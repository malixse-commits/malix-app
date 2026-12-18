(() => {
  const MEALS_KEY='malix-meals';
  const COOKED_KEY='malix-cooked-recipes';
  const transactional=window.malixActiveStorage,kitchenKey='malix-smart-kitchen-v1';
  const activeStore=()=>transactional||window.malixFoodStorage;
  const localDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const dayLocked=d=>transactional?transactional.foodDateLocked(d):window.malixFoodDayLocked?.(d);
  const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();

  function legacyRecipeById(id){
    return typeof recipes!=='undefined'&&Array.isArray(recipes)
      ? recipes.find(r=>String(r?.id||'')===String(id))||null
      : null;
  }

  function canonicalRecipeById(id){
    const entries=window.MalixCombinedCanonicalRecipeCatalog?.entries;
    if(!Array.isArray(entries))return null;
    const entry=entries.find(row=>String(row?.recipe?.id||'')===String(id));
    return entry?.recipe||null;
  }

  function resolveRecipe(id){
    return legacyRecipeById(id)||window.MalixUserRecipes?.getById?.(id)||canonicalRecipeById(id);
  }

  function ingredientTexts(recipe){
    return (recipe?.ingredients||[]).map(value=>{
      if(typeof value==='string')return value;
      if(value&&typeof value==='object')return String(value.rawText||'').trim();
      return '';
    }).filter(Boolean);
  }

  function recipeKitchenItems(recipe,servings){return window.malixRecipeNeeds(recipe,servings)}
  function sharedCookedPanel(recipeId){
    const panel=document.createElement('div');
    panel.className='panel calm';
    panel.setAttribute('data-recipe-cooked-actions','true');

    const heading=document.createElement('h3');
    heading.textContent='När maten är lagad';
    const note=document.createElement('p');
    note.textContent='Öppna receptet påverkar inte lagret. Tryck först när du faktiskt har lagat maten.';
    const button=document.createElement('button');
    button.className='primary';
    button.type='button';
    button.textContent='✓ Jag lagade detta';
    const panelSession=transactional?.sessionIdentity();
    button.addEventListener('click',()=>{if(transactional&&panelSession!==transactional.sessionIdentity())return;window.markRecipeCooked?.(recipeId)});
    const status=document.createElement('p');
    status.id='recipeCookStatus';
    status.className='status';
    status.setAttribute('aria-live','polite');
    const recipe=resolveRecipe(recipeId),label=document.createElement('label'),servings=document.createElement('input'),availability=document.createElement('p'),shopping=document.createElement('button');
    label.textContent='Antal portioner';servings.type='number';servings.min='1';servings.step='1';servings.value=Number.isSafeInteger(recipe?.servings)&&recipe.servings>0?String(recipe.servings):'';servings.id='recipeKitchenServings';servings.dataset.recipeId=String(recipeId);label.append(servings);
    availability.setAttribute('role','status');availability.dataset.recipeAvailability='1';shopping.type='button';shopping.className='secondary';shopping.textContent='Lägg saknade ingredienser på PLUS-listan';
    const chosen=()=>servings.value===''?recipe.servings:Number(servings.value);
    const refresh=()=>{try{
      const selected=chosen(),root=document.querySelector('#recipeDetail .recipe-detail');
      const list=root?.querySelector('.ingredient-list');
      if(list){const rows=window.malixRecipeNeeds(recipe,selected,{includeOptional:true});list.replaceChildren(...rows.map(row=>{const li=document.createElement('li');li.textContent=(row.quantity?row.quantity+' '+row.food:row.raw+' (mängden kan inte räknas om säkert)')+(row.optional?' · valfritt':'');return li}))}
      const plus=window.malixHasKitchenAccess?.()===true;availability.hidden=!plus;note.textContent=plus?'Öppna receptet påverkar inte lagret. Tryck först när du faktiskt har lagat maten.':'Du kan registrera att du lagat maten utan PLUS. Förrådet ändras inte.';if(!plus){availability.textContent='';shopping.hidden=true;return}const rows=window.malixAssessRecipe(recipe,selected);availability.textContent=window.malixRecipeAvailabilityText(rows);shopping.hidden=!rows.some(x=>x.missingQuantity)}catch(e){availability.textContent='Lagret kan inte bedömas just nu.';shopping.hidden=true}};
    servings.addEventListener('input',refresh);shopping.addEventListener('click',async()=>{if(shopping.disabled||transactional&&panelSession!==transactional.sessionIdentity())return;shopping.disabled=true;try{const value=window.malixAddRecipeMissingToPlusShopping(recipe,chosen()),n=transactional?await value:value;if(transactional&&panelSession!==transactional.sessionIdentity())return;status.textContent=n?n+' ingredienser lades på PLUS-listan.':'Inga nya inköpsposter.';refresh()}catch(e){if(!transactional||panelSession===transactional.sessionIdentity())activeStore().report(e,'#recipeCookStatus')}finally{shopping.disabled=false}});
    panel.append(heading,note,label,availability,shopping,button,status);panel.refreshKitchenAvailability=refresh;refresh();
    return panel;
  }

  function mountCookedActions(recipeId){
    if(!resolveRecipe(recipeId))return false;
    const root=document.querySelector('#recipeDetail .recipe-detail');
    if(!root)return false;

    root.querySelectorAll('[data-recipe-cooked-actions]').forEach(node=>node.remove());
    for(const panel of root.querySelectorAll('.panel.calm')){
      const heading=panel.querySelector('h3');
      if(heading?.textContent?.trim()==='När maten är lagad')panel.remove();
    }

    const panel=sharedCookedPanel(recipeId);
    const recipe=resolveRecipe(recipeId),issues=window.malixRecipeQuality?.(recipe)||[];
    if(issues.length){const note=document.createElement('p');note.className='note';note.dataset.recipeQuality='1';note.textContent=issues.join(' · ')+'. Kontrollera uppgifterna själv innan du lagar maten.';panel.prepend(note)}
    const favorite=document.createElement('button');favorite.type='button';favorite.className='secondary';favorite.dataset.recipeFavorite=String(recipeId);
    const favoriteStatus=document.createElement('p');favoriteStatus.setAttribute('role','status');
    window.malixBindRecipeFavorite(favorite,favoriteStatus,recipeId);
    panel.prepend(favorite,favoriteStatus);
    const legacyNutrition=[...root.querySelectorAll('h3')].find(h=>h.textContent?.trim()==='Vad får jag med mig?');
    const provenance=root.querySelector('[data-recipe-source-license]');
    const anchor=legacyNutrition||provenance;
    if(anchor)root.insertBefore(panel,anchor);
    else root.appendChild(panel);
    return true;
  }

  function wrapOpenRecipe(fn){
    if(typeof fn!=='function')return fn;
    if(fn.__malixCanonicalCookedBridge)return fn;
    const wrapped=function(id,...args){
      const result=fn.call(this,id,...args);
      queueMicrotask(()=>mountCookedActions(id));
      return result;
    };
    wrapped.__malixCanonicalCookedBridge=true;
    wrapped.__malixWrappedOpenRecipe=fn;
    return wrapped;
  }

  function installOpenRecipeBridge(){
    const descriptor=Object.getOwnPropertyDescriptor(window,'openRecipe');
    let current=wrapOpenRecipe(window.openRecipe);
    if(descriptor&&!descriptor.configurable){
      window.openRecipe=current;
      return false;
    }
    Object.defineProperty(window,'openRecipe',{
      configurable:true,
      enumerable:true,
      get(){return current;},
      set(value){current=wrapOpenRecipe(value);}
    });
    return true;
  }

  window.MalixRecipeCookedActions=Object.freeze({
    resolveRecipe,
    ingredientTexts,
    mountCookedActions
  });

  installOpenRecipeBridge();
  const refreshOpenRecipe=()=>document.querySelector('#recipeDetail [data-recipe-cooked-actions]')?.refreshKitchenAvailability?.();
  for(const name of ['malix-smart-kitchen-updated','malix-cloud-updated','malix-account-data-ready','malix-recipe-cooked','malix-meals-updated','malix-food-preferences-changed','malix-entitlement-changed'])document.addEventListener(name,refreshOpenRecipe);
  window.addEventListener('storage',e=>{if(e.key==='malix-smart-kitchen-v1')refreshOpenRecipe()});
  if(transactional){let visibleSession=transactional.sessionIdentity();document.addEventListener('malix-transactional-updated',()=>{const current=transactional.sessionIdentity();if(current!==visibleSession){visibleSession=current;document.querySelector('#recipeDetail [data-recipe-cooked-actions]')?.remove()}else refreshOpenRecipe()})}

  function mealTypeNow(){const h=new Date().getHours();if(h<10)return'Frukost';if(h<14)return'Lunch';if(h<17)return'Mellanmål';if(h<21)return'Middag';return'Kvällsmål'}
  function chooseMealType(){
    const remembered=transactional?null:sessionStorage.getItem('malix-selected-meal-type');
    if(['Frukost','Lunch','Middag','Mellanmål','Kvällsmål'].includes(remembered))return remembered;
    const choices=['Frukost','Lunch','Middag','Mellanmål','Kvällsmål'];
    const numbers={'1':'Frukost','2':'Lunch','3':'Middag','4':'Mellanmål','5':'Kvällsmål'};
    const names={frukost:'Frukost',lunch:'Lunch',middag:'Middag',mellanmal:'Mellanmål',kvallsmal:'Kvällsmål'};
    while(true){
      const answer=window.prompt('Vilken måltid gäller receptet?\n1 Frukost\n2 Lunch\n3 Middag\n4 Mellanmål\n5 Kvällsmål',mealTypeNow());
      if(answer===null)return null;
      const clean=norm(answer),chosen=numbers[clean]||names[clean]||choices.find(x=>norm(x)===clean);
      if(chosen)return chosen;
      window.alert('Välj Frukost, Lunch, Middag, Mellanmål eller Kvällsmål.');
    }
  }

  function storedMeals(){return activeStore().read(MEALS_KEY)}
  function isImmediateDuplicate(id,mealType,now=new Date()){
    return storedMeals().some(m=>String(m.recipeId||'')===String(id)&&String(m.meal||'')===String(mealType)&&m.date&&Math.abs(now.getTime()-new Date(m.date).getTime())<2000);
  }

  function registerCookedRecipe(recipe){
    if(!recipe)return false;
    const cooked=window.malixFoodStorage.read(COOKED_KEY);
    if(!Array.isArray(cooked))throw Error('Historiken kan inte läsas säkert.');
    cooked.unshift({recipeId:recipe.id,name:recipe.name,date:new Date().toISOString()});
    window.malixFoodStorage.write(COOKED_KEY,cooked);
    const status=document.querySelector('#recipeCookStatus');
    if(status)status.textContent='Lagat ✓ Receptet registrerades.';
    return true;
  }

  function saveCookedRecipeToMeals(recipe,mealType){
    if(!recipe)return false;
    const meals=window.malixFoodStorage.read(MEALS_KEY);
    if(!Array.isArray(meals))throw Error('Måltidshistoriken kan inte läsas säkert.');
    const now=new Date(),immediateDuplicate=meals.some(m=>String(m.recipeId||'')===String(recipe.id)&&String(m.meal||'')===String(mealType)&&m.date&&Math.abs(now.getTime()-new Date(m.date).getTime())<2000);
    if(immediateDuplicate)return false;
    meals.unshift({meal:mealType,food:recipe.name,portion:'1 portion',taste:'',satiety:'',recipeId:recipe.id,source:'receptbank',date:now.toISOString()});
    window.malixFoodStorage.write(MEALS_KEY,meals);
    document.dispatchEvent(new CustomEvent('malix-meals-updated'));document.dispatchEvent(new CustomEvent('malix-day-changed'));window.renderMeals?.();return true;
  }

  const kitchenEnvelope=()=>({updated:0,emptied:0,results:[]});
  function mergeKitchenResult(target,part){
    target.updated+=Number(part?.updated||0);
    target.emptied+=Number(part?.emptied||0);
    if(Array.isArray(part?.results))target.results.push(...part.results);
    return target;
  }
  function pushKitchenResult(target,item,status,extra={}){
    target.results.push({item:String(item||''),status,...extra});
    return target;
  }
  function exactStockCandidates(food){
    const wanted=norm(food);
    if(!wanted||typeof window.malixGetKitchenStock!=='function')return [];
    return window.malixGetKitchenStock().filter(item=>norm(item?.item)===wanted);
  }
  function chooseInsufficientAction(row,item){
    const requested=String(row?.requestedAmount||'').trim()||'den loggade mängden';
    const available=String(row?.currentAmount||item?.amount||'').trim()||'den registrerade mängden';
    return window.confirm(`Lagret visar ${available} ${item.item}, men receptet använder ${requested}.\n\nOK: Sätt lagret till 0 och lägg varan på PLUS-listan.\nAvbryt: Lämna lagret oförändrat.`);
  }
  function deductRecipeFromPlus(recipe){
    const result=kitchenEnvelope();
    if(typeof window.malixDeductKitchenStockById!=='function'||typeof window.malixEmptyKitchenStockById!=='function'||typeof window.malixGetKitchenStock!=='function'){
      result.unavailable=true;
      return result;
    }
    for(const entry of recipeKitchenItems(recipe)){
      const candidates=exactStockCandidates(entry.food);
      if(!candidates.length){pushKitchenResult(result,entry.food,'no_match',{requestedAmount:entry.quantity});continue}
      if(candidates.length!==1){pushKitchenResult(result,entry.food,'multiple_matches',{requestedAmount:entry.quantity});continue}
      const stockItem=candidates[0];
      const part=window.malixDeductKitchenStockById(stockItem.id,entry.quantity);
      const row=part?.results?.[0];
      if(row?.status==='insufficient_stock'){
        if(chooseInsufficientAction(row,stockItem)){
          mergeKitchenResult(result,window.malixEmptyKitchenStockById(stockItem.id,'Tog slut när du lagade mat'));
        }else{
          pushKitchenResult(result,stockItem.item,'user_left_unchanged',{stockId:stockItem.id,requestedAmount:row.requestedAmount,currentAmount:row.currentAmount,reason:'insufficient_stock'});
        }
        continue;
      }
      mergeKitchenResult(result,part);
    }
    return result;
  }
  function recipeStatus(mealType,result){
    const status=document.querySelector('#recipeCookStatus');if(!status)return;
    const parts=[`Lagat ✓ Receptet sparades som ${String(mealType).toLowerCase()}.`];
    if(result?.unavailable){parts.push('PLUS-lagret kunde inte uppdateras just nu.');status.textContent=parts.join(' ');return}
    if(result?.updated)parts.push(`Lagret uppdaterades för ${result.updated} ingrediens${result.updated===1?'':'er'}.`);
    if(result?.emptied)parts.push(`${result.emptied} vara${result.emptied===1?'':'or'} tog slut och lades på PLUS-listan.`);
    const unresolved=(result?.results||[]).filter(row=>!['updated','emptied'].includes(row.status)).length;
    if(unresolved)parts.push(`${unresolved} ingrediens${unresolved===1?'':'er'} kunde inte uppdateras säkert och lämnades oförändrade.`);
    status.textContent=parts.join(' ');
  }

  function openFoodToday(){const trigger=document.querySelector('[data-calm-open="foodToday"]');if(trigger){trigger.click();return}const target=document.querySelector('#foodToday')||document.querySelector('#foodLog');if(!target)return;document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));target.classList.add('active-view');window.scrollTo({top:0,behavior:'smooth'})}

  let cooking=false;
  window.markRecipeCooked=async id=>{
    if(cooking)return;
    cooking=true;
    const store=activeStore(),started=transactional?.sessionIdentity();
    const panel=document.querySelector('#recipeDetail [data-recipe-cooked-actions]');
    if(transactional&&panel){panel.inert=true;const status=panel.querySelector('#recipeCookStatus');if(status)status.textContent=''}
    try{
      const recipe=resolveRecipe(id);if(!recipe)return;
      const field=document.querySelector('#recipeKitchenServings'),servings=field?.dataset.recipeId===String(id)&&field.value!==''?Number(field.value):recipe.servings;
      if(servings!=null&&(!Number.isSafeInteger(servings)||servings<=0))throw Error('Ange ett giltigt antal portioner.');
      const plus=window.malixHasKitchenAccess?.()===true;
      const meals=store.read(MEALS_KEY),cooked=store.read(COOKED_KEY),stock=plus?store.read('malix-smart-kitchen-v1'):null;
      const day=transactional?localDay(new Date()):window.malixLocalDateKey?.(new Date());
      const expected=transactional?{meals:store.token(meals),cooked:store.token(cooked),...(plus?{kitchen:store.token(stock)}:{})}:null;
      if(dayLocked(day))throw Error('Dagen är låst.');
      const mealType=chooseMealType();if(!mealType)return;
      if(isImmediateDuplicate(id,mealType))return;
      const raw=plus?window.prompt('Hur många portioner blev över? Skriv 0 om inga rester ska sparas.','0'):'0';
      if(raw===null)return;
      if(!/^\d+(?:[.,]\d{1,6})?$/.test(raw.trim()))throw Error('Ange antal portioner som blev över.');
      const portions=Number(raw.replace(',','.'));if(!Number.isFinite(portions)||portions<0||(portions>0&&!window.malixParseStrictKitchenAmount(raw.trim()+' portion'))||(servings!=null&&portions>Math.max(0,servings-1)))throw Error('Restmängden måste vara giltig och rymmas inom antalet tillagade portioner efter den registrerade måltiden.');
      let place='Kyl';
      if(portions>0){const chosen=window.prompt('Var sparar du resterna? Kyl eller Frys.','Kyl');if(chosen===null)return;place=({kyl:'Kyl',frys:'Frys'})[norm(chosen)];if(!place)throw Error('Välj Kyl eller Frys.')}
      const result=kitchenEnvelope(),now=new Date(),operationId=crypto.randomUUID();
      for(const entry of plus?window.malixAssessRecipeSnapshot(recipe,stock.stock,servings):[]){
        if(entry.status!=='enough'){pushKitchenResult(result,entry.food,entry.status);continue}
        const plan=entry.allocation;
        if(!window.confirm('Dra av följande mängder?\n'+plan.map(p=>p.quantity+' '+p.item+' · '+p.place).join('\n'))){pushKitchenResult(result,entry.food,'user_left_unchanged');continue}
        for(const part of plan){const item=stock.stock.find(x=>x.id===part.id);if(!item)throw Error('Lagerposten har ändrats.');mergeKitchenResult(result,window.malixStageKitchenDeduction(stock,item.id,part.quantity,item.amount))}
      }
      if(portions>0)stock.stock.push({id:'leftover-'+operationId,item:recipe.name,place,amount:raw.trim()+' portion',kind:'leftover',recipeId:recipe.id,cookedOperationId:operationId});
      cooked.unshift({recipeId:recipe.id,name:recipe.name,date:now.toISOString(),operationId,leftoverPortions:portions,servings:servings??null});
      meals.unshift({meal:mealType,food:recipe.name,portion:'1 portion',taste:'',satiety:'',recipeId:recipe.id,source:'receptbank',date:now.toISOString(),operationId,stockEffects:result.results});
      if(dayLocked(day))throw Error('Dagen är låst.');
      if(plus&&window.malixHasKitchenAccess?.()!==true)throw Error('PLUS-behörigheten har ändrats. Inget har sparats.');
      if(transactional){
        await store.registerFoodOperation({kind:'cook',id:operationId,date:day,at:now.toISOString(),plus,recipe,servings:servings??null,portions,portionText:raw.trim(),place,meal:mealType,effects:result.results},expected);
        if(started!==store.sessionIdentity()||!store.ready())return;
      }else{const changes=[[MEALS_KEY,meals],[COOKED_KEY,cooked]];if(plus)changes.push([kitchenKey,stock]);store.commit(changes)}
      sessionStorage.removeItem('malix-selected-meal-type');
      recipeStatus(mealType,result);window.renderMeals?.();window.malixRenderSmartKitchen?.();
      document.dispatchEvent(new CustomEvent('malix-meals-updated'));document.dispatchEvent(new CustomEvent('malix-day-changed'));
      document.dispatchEvent(new CustomEvent('malix-recipe-cooked',{detail:{recipe,mealType,kitchenResult:result}}));
      openFoodToday();
    }catch(e){if(!transactional||started===store.sessionIdentity()&&store.ready())store.report(e,'#recipeCookStatus')}finally{cooking=false;if(transactional&&panel)panel.inert=false}
  };
})();

