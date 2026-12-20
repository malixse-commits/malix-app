(() => {
  const finder=document.querySelector('#finder');
  if(!finder||finder.dataset.finderV2Ready==='1')return;
  finder.dataset.finderV2Ready='1';

  const state={time:null,budget:'any',tag:null,energy:'any'};
  const allRecipes=()=>typeof recipes!=='undefined'&&Array.isArray(recipes)?recipes:[];
  const stepOrder=['energy','time','budget','tag'];
  const panel=finder.querySelector('.panel.filters');
  const stepFields=Object.fromEntries(stepOrder.map(key=>[key,panel?.querySelector(`[data-finder="${key}"]`)?.closest('fieldset')]).filter(([,field])=>field));
  const showButton=finder.querySelector('#showSuggestionsV2');
  const resetButton=finder.querySelector('#resetSuggestionsV2');

  function showStep(key){
    stepOrder.forEach(name=>{if(stepFields[name])stepFields[name].hidden=name!==key});
    if(showButton)showButton.hidden=!!key;
  }

  function nextStep(key){
    const index=stepOrder.indexOf(key);
    showStep(index>=0&&index<stepOrder.length-1?stepOrder[index+1]:null);
  }

  function activate(button){
    const key=button.dataset.finder;
    state[key]=button.dataset.value;
    finder.querySelectorAll(`[data-finder="${key}"]`).forEach(b=>b.classList.toggle('active',b===button));
    nextStep(key);
  }

  function exactMatch(recipe){
    if(state.time&&Number(recipe.time)>Number(state.time))return false;
    if(state.budget!=='any'&&recipe.budget!==state.budget)return false;
    if(state.tag&&state.tag!=='överraska'&&!recipe.tags?.includes(state.tag))return false;
    if(state.energy==='low'&&(window.malixRecipeActiveMinutes(recipe)===null||window.malixRecipeActiveMinutes(recipe)>15))return false;
    if(state.energy==='normal'&&(window.malixRecipeActiveMinutes(recipe)===null||window.malixRecipeActiveMinutes(recipe)>30))return false;
    return true;
  }

  function score(recipe){
    let value=0;
    if(state.tag&&state.tag!=='överraska')value+=recipe.tags?.includes(state.tag)?12:-10;
    if(state.time){
      const max=Number(state.time),diff=Number(recipe.time)-max;
      value+=diff<=0?6:Math.max(-6,-Math.ceil(diff/10));
    }
    if(state.budget!=='any')value+=recipe.budget===state.budget?5:-3;
    if(state.energy==='low')value+=Number(recipe.time)<=15?7:Number(recipe.time)<=30?4:-5;
    if(state.energy==='normal')value+=Number(recipe.time)<=60?2:-3;
    return value;
  }

  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let mode='alla',lastMode=null;
  const options=[['alla','Alla måltider'],['frukost','Frukost'],['lunch','Lunch'],['middag','Middag'],['mellanmål','Mellanmål'],['favorites','Mina favoriter'],['appreciated','Tidigare uppskattat'],['home','Det jag har hemma'],['easy','Något enkelt'],['new','Prova något nytt']];
  const choices=document.createElement('section');choices.className='panel calm';choices.innerHTML='<h3>Vad skulle passa idag?</h3><p>Välj om du vill. Du behöver inte ha sparat något tidigare.</p><div class="chips">'+options.map(([id,label])=>'<button type="button" class="secondary" data-inspiration-mode="'+id+'">'+label+'</button>').join('')+'</div>';
  finder.querySelector('.panel.filters')?.before(choices);
  // Ranking is an internal presentation aid, not a nutritional score.
  const quality=r=>window.malixRecipeQualityReport(r).effectiveIssues.length;
  const preferComplete=list=>list.map(r=>({r,q:quality(r)})).sort((a,b)=>a.q-b.q).map(x=>x.r);
  const pantry=/^(?:vatten|(?:havssalt|flingsalt|salt)|(?:svart|vit|krydd)?peppar|pepparblandning|(?:paprika|chili|curry|vitlök|lök|ingefära)pulver|paprikapulver|chiliflakes|oregano|basilika|timjan|rosmarin|kanel|kardemumma|spiskummin|kummin|gurkmeja|muskot(?:nöt)?|lagerblad|kryddor|(?:mat|raps|oliv|solros)?olja)$/u;
  const mainRow=row=>!!row.food&&!pantry.test(window.malixKitchenIdentityName(row.food));
  const names=rows=>{
    const all=[...new Set(rows.map(x=>x.food||'Okänd ingrediens'))];
    return all.slice(0,3).join(', ')+(all.length>3?' och '+(all.length-3)+' till':'');
  };
  function stockSummary(rows){
    if(!rows)return '';
    const have=rows.filter(x=>x.status==='enough'),lack=rows.filter(x=>x.status==='missing'||x.status==='short'),unknown=rows.filter(x=>x.status==='unknown');
    return '<div class="idea-stock">'+(have.length?'<p><strong>Finns hemma:</strong> '+escape(names(have))+'</p>':'')+
      (lack.length?'<p><strong>Saknas eller behövs mer:</strong> '+escape(names(lack))+'</p>':'')+
      (unknown.length?'<p><strong>Behöver kontrolleras:</strong> '+escape(names(unknown))+'</p>':'')+'</div>';
  }
  function card(recipe,rows=null){
    const minutes=window.malixRecipeMinutes(recipe),active=window.malixRecipeActiveMinutes(recipe),issues=window.malixRecipeQuality(recipe);
    const description=breakfast(recipe)?'Något gott till frukost.':window.malixRecipeMealCategory(recipe,'mellanmål')?'En idé till mellanmålet.':window.malixRecipeMealCategory(recipe,'middag')?'Kanske något för dagens matstund.':'En smak att upptäcka.';
    const label='Öppna recept: '+recipe.name;
    return '<article class="recipe-card idea-card"><h3>'+escape(recipe.name)+'</h3>'+
      (Number.isFinite(minutes)&&minutes>0?'<p class="idea-time">'+escape(minutes)+' minuter enligt receptet</p>':'')+
      '<p>'+escape(description)+'</p>'+stockSummary(rows)+
      (issues.length?'<p class="idea-warning">Vissa receptuppgifter behöver kontrolleras.</p>':'')+
      '<details><summary>Mer om receptet</summary><p>'+ (active!==null?'Angiven aktiv tid: '+escape(active)+' min':'Aktiv tid är inte angiven.')+'</p>'+
      (issues.length?'<ul>'+issues.map(x=>'<li>'+escape(x)+'</li>').join('')+'</ul>':'')+
      (rows?'<p>'+escape(window.malixRecipeAvailabilityText(rows))+'</p><ul>'+rows.map(x=>'<li>'+escape((x.food||'Okänd ingrediens')+' · '+(x.quantity||'Mängd okänd')+(x.missingQuantity?' · saknas '+x.missingQuantity:''))+'</li>').join('')+'</ul>':'')+
      '</details><button type="button" class="primary" aria-label="'+escape(label)+'" data-finder-open="'+escape(recipe.id)+'">Öppna recept</button></article>';
  }
  function renderIdea({r,rows,item,name}){
    if(item)return '<article class="recipe-card idea-card"><h3>'+escape(item.item)+'</h3><p>Redan färdigt hemma</p><p>'+escape(item.place+' · '+item.amount)+'</p><p>Kontrollera att maten går att använda.</p></article>';
    if(name)return '<article class="recipe-card idea-card"><h3>'+escape(name)+'</h3><p>Du har tidigare beskrivit detta som väldigt gott.</p></article>';
    return card(r,rows);
  }
  function bindRecipeButtons(root,valid){
    for(const b of root.querySelectorAll('[data-finder-open]'))b.onclick=()=>{
      if(valid()&&b.isConnected&&b.closest('.active-view'))window.openRecipe?.(b.dataset.finderOpen);
    };
  }
  const transactional=window.malixActiveStorage;
  const ownerKey=()=>transactional?(transactional.ready()?transactional.sessionIdentity():null):localStorage.getItem('malixLocalOwnerV1');
  const canReadStock=()=>transactional?transactional.ready()&&transactional.foodPlan()==='plus':window.malixAccountDataReady?.(true)===true&&window.malixEntitlement?.status==='plus'&&window.malixEntitlement.isPlus===true;
  const breakfast=r=>window.malixRecipeMealCategory(r,'frukost')||['smoothie-banan','overnight-oats','kvarg-bär'].includes(r.id);
  function byEffort(list){
    const active=window.malixRecipeActiveMinutes,total=window.malixRecipeMinutes;
    return [
      ...list.filter(r=>active(r)!==null&&active(r)<=15).sort((a,b)=>active(a)-active(b)),
      ...list.filter(r=>active(r)===null&&total(r)!==null&&total(r)<=20).sort((a,b)=>total(a)-total(b))
    ];
  }
  function stockIdeas(list,stock){
    return list.map(r=>{
      const rows=window.malixAssessRecipeSnapshot(r,stock),main=rows.filter(mainRow);
      const enough=main.filter(x=>x.status==='enough').length;
      const partial=main.filter(x=>x.status==='short'&&x.allocation?.length).length;
      return {r,rows,enough,partial,coverage:main.length?(enough+partial*.25)/main.length:0,q:quality(r)};
    }).filter(x=>x.enough>0||x.partial>0)
      .sort((a,b)=>Number(b.rows.every(y=>y.status==='enough'))-Number(a.rows.every(y=>y.status==='enough'))||b.coverage-a.coverage||b.enough-a.enough||a.q-b.q);
  }
  function bookIdeas(key,query){
    let list=window.malixInspirationRecipes();
    if(key==='frukost')list=list.filter(breakfast);
    if(key==='dinner')list=list.filter(r=>!breakfast(r)&&['lunch','middag'].some(m=>window.malixRecipeMealCategory(r,m)));
    if(key==='easy')list=byEffort(list);
    if(key==='favorites'){
      const ids=new Set(window.malixRecipeFavorites().map(x=>String(x.recipeId)));
      list=list.filter(r=>ids.has(String(r.id)));
    }
    if(key==='new'){
      const known=window.malixPreviouslyCookedIds();
      list=list.filter(r=>!known.has(String(r.id)));
      for(let i=list.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [list[i],list[j]]=[list[j],list[i]];
      }
    }
    if(key==='home'){
      if(query){
        const name=window.malixKitchenIdentityName(query);
        list=list.filter(r=>name&&window.malixRecipeNeeds(r).some(x=>window.malixKitchenIdentityName(x.food).includes(name)));
      }else{
        if(!canReadStock())return [];
        const stock=(transactional||window.malixFoodStorage).read('malix-smart-kitchen-v1').stock;
        const ready=stock.filter(x=>['leftover','prepared'].includes(x.kind)).map(item=>({item}));
        return [...ready,...stockIdeas(list,stock)];
      }
    }
    return preferComplete(list).map(r=>({r}));
  }
  window.malixShowBookPage=(page,key,title,back)=>{
    page.innerHTML='<button class="secondary" type="button" data-choose>← Välj igen</button><h3 tabindex="-1">'+escape(title)+'</h3>';
    page.querySelector('[data-choose]').onclick=back;
    const owner=ownerKey();
    const valid=()=>!!owner&&window.malixAccountDataReady?.(true)===true&&owner===ownerKey();
    const plus=canReadStock();
    const lines={frukost:'Något varmt, svalt eller knaprigt?',dinner:'Kanske något att dela, eller en stund för dig själv.',easy:'Lite aktiv tid eller kort tid totalt. Välj det som passar dig.',home:plus?'Här är idéer från ditt kök. Du kan också söka på en råvara.':'Vilken råvara vill du använda?',favorites:'Recept du har sparat med hjärtat.',new:'Här är några recept att upptäcka.'};
    page.insertAdjacentHTML('beforeend','<p>'+lines[key]+'</p>');
    if(key==='home')page.insertAdjacentHTML('beforeend','<form class="book-search"><label>Råvara<input type="search" placeholder="Till exempel potatis" autocomplete="off"></label><button class="primary">Sök recept</button></form>');
    page.insertAdjacentHTML('beforeend','<div class="book-results" tabindex="-1" aria-live="polite"></div><div class="book-links"><button class="secondary" data-more hidden>Visa fler</button><button class="secondary" data-calm-open="recipeBank">Receptbanken</button></div>');
    if(key==='easy'||key==='home'){
      const link=document.createElement('button');link.type='button';link.className='secondary';
      link.dataset.calmOpen=key==='easy'?'lowEnergy':'ingredient';
      link.textContent=key==='easy'?'Fler enkla idéer':'Sök på flera råvaror';
      page.querySelector('.book-links').append(link);
    }
    const root=page.querySelector('.book-results'),more=page.querySelector('[data-more]');
    let ideas=[],offset=0;
    function draw(){
      if(!valid()||(key==='home'&&plus!==canReadStock())){back();return}
      root.innerHTML=ideas.slice(offset,offset+3).map(renderIdea).join('');
      bindRecipeButtons(root,valid);
      more.hidden=ideas.length<=3;
      more.textContent=offset+3>=ideas.length?'Visa de första igen':'Visa fler';
    }
    function load(query=''){
      more.hidden=true;root.replaceChildren();offset=0;
      if(!valid()){root.textContent='Vänta tills ditt konto är klart.';return}
      try{
        ideas=bookIdeas(key,query);draw();
        if(!ideas.length)root.textContent=key==='favorites'?'Här hamnar dina sparade recept. Öppna receptbanken för att hitta en favorit.':
          key==='home'&&!query?(plus?'Inga relevanta förrådsförslag just nu. Du kan söka på en råvara.':'Skriv en råvara och välj Sök recept.'):'Inga förslag just nu. Prova gärna något annat.';
      }catch{root.textContent='Det gick inte att hämta förslagen. Försök igen om en stund.'}
    }
    more.onclick=()=>{offset=offset+3>=ideas.length?0:offset+3;draw();root.focus()};
    const search=page.querySelector('form');
    if(search)search.onsubmit=e=>{e.preventDefault();load(search.querySelector('input').value.trim());root.focus()};
    load();page.querySelector('h3')?.focus();
  };
  const legacyRoot=finder.querySelector('#suggestions'),legacyMore=document.createElement('button');
  legacyMore.type='button';legacyMore.className='secondary';legacyMore.hidden=true;
  legacyRoot?.after(legacyMore);
  if(legacyRoot){legacyRoot.tabIndex=-1;legacyRoot.setAttribute('aria-live','polite')}
  let legacyIdeas=[],legacyOffset=0,legacyOwner=null,legacyPlus=false;
  const legacyValid=()=>!!legacyOwner&&window.malixAccountDataReady?.(true)===true&&ownerKey()===legacyOwner&&(mode!=='home'||canReadStock()===legacyPlus);
  function clearLegacy(){
    legacyIdeas=[];legacyOffset=0;legacyOwner=null;legacyMore.hidden=true;
    legacyRoot?.replaceChildren();
    const message=finder.querySelector('#suggestionMessage');if(message)message.textContent='';
  }
  function drawLegacy(){
    if(!legacyValid()){clearLegacy();return}
    legacyRoot.innerHTML=legacyIdeas.slice(legacyOffset,legacyOffset+3).map(renderIdea).join('')||'<p class="note">Inga förslag här ännu. Du kan välja en annan kategori eller bläddra i receptbanken.</p>';
    bindRecipeButtons(legacyRoot,legacyValid);
    legacyMore.hidden=legacyIdeas.length<=3;
    legacyMore.textContent=legacyOffset+3>=legacyIdeas.length?'Visa de första igen':'Visa fler';
  }
  legacyMore.onclick=()=>{legacyOffset=legacyOffset+3>=legacyIdeas.length?0:legacyOffset+3;drawLegacy();legacyRoot?.focus()};
  function showSuggestions(){
    const root=legacyRoot,message=finder.querySelector('#suggestionMessage');if(!root)return;
    clearLegacy();lastMode=mode;legacyOwner=ownerKey();legacyPlus=canReadStock();
    if(!legacyValid()){root.textContent='Vänta tills ditt konto är klart.';return}
    try{
      let list=window.malixInspirationRecipes(),extra=[];
      if(mode==='favorites'){const ids=new Set(window.malixRecipeFavorites().map(x=>String(x.recipeId)));list=list.filter(r=>ids.has(String(r.id)))}
      else if(mode==='appreciated'){
        const meals=window.malixAppreciatedMeals(),ids=new Set(meals.map(m=>String(m.recipeId||'')));
        list=list.filter(r=>ids.has(String(r.id)));
        extra=[...new Set(meals.filter(m=>!m.recipeId).map(m=>String(m.food||'').trim()).filter(Boolean))].map(name=>({name}));
      }else if(mode==='home'){
        if(!legacyPlus){root.textContent='Sparat förråd ingår i PLUS. Du kan söka på en råvara i Inspirera mig.';return}
        legacyIdeas=bookIdeas('home','');
      }else if(mode==='easy'){
        list=byEffort(list);
      }else if(mode==='new'){
        const known=window.malixPreviouslyCookedIds();list=list.filter(r=>!known.has(String(r.id))).sort(()=>Math.random()-.5);
      }else if(mode!=='alla')list=list.filter(r=>window.malixRecipeMealCategory(r,mode));
      else {const exact=list.filter(r=>exactMatch({...r,time:window.malixRecipeMinutes(r)??Infinity}));list=exact.length?exact:state.energy==='any'?list:[]}
      if(mode!=='home')legacyIdeas=[...extra,...preferComplete(list).map(r=>({r}))];
      drawLegacy();
      if(message)message.textContent=mode==='easy'?'Kort total tid är inte alltid liten arbetsinsats. Välj det som passar dig.':'Förslag att välja bland – inget du måste göra.';
    }catch(e){clearLegacy();root.textContent='Förslagen kan inte hämtas just nu.'}
  }
  choices.querySelectorAll('[data-inspiration-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.inspirationMode;choices.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));showSuggestions()});
  for(const event of ['malix-smart-kitchen-updated','malix-food-preferences-changed','malix-recipe-favorites-changed','malix-user-recipes-updated','malix-cloud-updated','malix-account-data-ready','malix-entitlement-changed','malix-transactional-updated'])document.addEventListener(event,()=>{if(lastMode&&finder.classList.contains('active-view')&&legacyValid())showSuggestions();else clearLegacy()});
  window.addEventListener('storage',clearLegacy);
  function reset(){
    clearLegacy();choices.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed','false'));mode='alla';lastMode=null;state.time=null;state.budget='any';state.tag=null;state.energy='any';
    finder.querySelectorAll('[data-finder]').forEach(b=>b.classList.remove('active'));
    const root=finder.querySelector('#suggestions'),message=finder.querySelector('#suggestionMessage');
    if(root)root.innerHTML='';
    if(message)message.textContent='';
    showStep('energy');
  }

  finder.querySelectorAll('[data-finder]').forEach(b=>b.addEventListener('click',()=>activate(b)));
  showButton?.addEventListener('click',showSuggestions);
  resetButton?.addEventListener('click',reset);
  showStep('energy');
})();