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
  function card(recipe,availability=''){
    const minutes=window.malixRecipeMinutes(recipe),active=window.malixRecipeActiveMinutes(recipe),issues=window.malixRecipeQuality(recipe);
    return '<article class="recipe-card"><h3>'+escape(recipe.name)+'</h3>'+(minutes!==null?'<p>Total tid: '+minutes+' min</p>':'')+(active!==null?'<p>Angiven aktiv tid: '+active+' min</p>':'<p class="note">Aktiv tid är inte angiven.</p>')+(availability?'<p>'+escape(availability)+'</p>':'')+(issues.length?'<p class="note">'+escape(issues.join(' · '))+'</p>':'')+'<button type="button" class="primary" data-finder-open="'+escape(recipe.id)+'">Öppna recept</button></article>';
  }
  function showSuggestions(){
    const root=finder.querySelector('#suggestions'),message=finder.querySelector('#suggestionMessage');if(!root)return;
    lastMode=mode;
    try{
      let list=window.malixInspirationRecipes(),result=[],extra='';
      if(mode==='favorites'){const ids=new Set(window.malixRecipeFavorites().map(x=>String(x.recipeId)));list=list.filter(r=>ids.has(String(r.id)))}
      else if(mode==='appreciated'){
        const meals=window.malixAppreciatedMeals(),ids=new Set(meals.map(m=>String(m.recipeId||'')));
        list=list.filter(r=>ids.has(String(r.id)));
        const names=[...new Set(meals.filter(m=>!m.recipeId).map(m=>String(m.food||'').trim()).filter(Boolean))].slice(0,8);
        extra=names.map(n=>'<article class="recipe-card"><h3>'+escape(n)+'</h3><p>Du har tidigare beskrivit detta som väldigt gott.</p></article>').join('');
      }else if(mode==='home'){
        const stock=window.malixFoodStorage.read('malix-smart-kitchen-v1').stock;
        result=list.map(r=>({r,rows:window.malixAssessRecipeSnapshot(r,stock)})).filter(x=>x.rows.some(y=>y.status==='enough'||y.status==='short')).sort((a,b)=>Number(b.rows.every(y=>y.status==='enough'))-Number(a.rows.every(y=>y.status==='enough'))).slice(0,6);
        extra=stock.filter(x=>['prepared','leftover'].includes(x.kind)).map(x=>'<article class="recipe-card"><h3>'+escape(x.item)+'</h3><p>'+escape(x.place+' · '+x.amount+' · '+window.malixKitchenKindLabel(x))+'</p><p>Kontrollera själv om maten kan användas.</p></article>').join('');
      }else if(mode==='easy'){
        const active=list.filter(r=>window.malixRecipeActiveMinutes(r)!==null&&window.malixRecipeActiveMinutes(r)<=15).sort((a,b)=>window.malixRecipeActiveMinutes(a)-window.malixRecipeActiveMinutes(b));
        const quick=list.filter(r=>window.malixRecipeActiveMinutes(r)===null&&window.malixRecipeMinutes(r)!==null&&window.malixRecipeMinutes(r)<=20).sort((a,b)=>window.malixRecipeMinutes(a)-window.malixRecipeMinutes(b));
        list=[...active,...quick];extra='<p class="note">Kort total tid är inte samma sak som liten arbetsinsats. Aktiv tid visas bara när den finns angiven.</p>';
      }
      else if(mode==='new'){const known=window.malixPreviouslyCookedIds(),untried=list.filter(r=>!known.has(String(r.id)));list=[...untried].sort(()=>Math.random()-.5);if(!list.length)extra='<p class="note">Alla tillgängliga recept har tidigare registrerats. Välj gärna en annan kategori.</p>'}
      else if(mode!=='alla')list=list.filter(r=>window.malixRecipeMealCategory(r,mode));
      else {const exact=list.filter(r=>exactMatch({...r,time:window.malixRecipeMinutes(r)??Infinity}));list=exact.length?exact:state.energy==='any'?list:[]}
      if(mode!=='home')result=list.slice(0,6).map(r=>({r,rows:null}));
      root.innerHTML=extra+result.map(x=>card(x.r,x.rows?window.malixRecipeAvailabilityText(x.rows):'')).join('')||'<p class="note">Inga förslag här ännu. Du kan välja en annan kategori eller bläddra i receptbanken.</p>';
      root.querySelectorAll('[data-finder-open]').forEach(b=>b.onclick=()=>window.openRecipe?.(b.dataset.finderOpen));
      if(message)message.textContent='Förslag att välja bland – inget du måste göra.';
    }catch(e){root.textContent='Förslagen kan inte hämtas just nu.'}
  }
  choices.querySelectorAll('[data-inspiration-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.inspirationMode;choices.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));showSuggestions()});
  for(const event of ['malix-smart-kitchen-updated','malix-food-preferences-changed','malix-recipe-favorites-changed','malix-user-recipes-updated','malix-cloud-updated','malix-account-data-ready'])document.addEventListener(event,()=>{if(lastMode&&finder.classList.contains('active-view'))showSuggestions()});
  function reset(){
    mode='alla';lastMode=null;state.time=null;state.budget='any';state.tag=null;state.energy='any';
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