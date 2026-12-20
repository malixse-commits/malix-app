(() => {
  const esc=s=>String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));

  const transactional=window.malixActiveStorage;
  const ownerKey=()=>transactional?(transactional.ready()?transactional.sessionIdentity():null):localStorage.getItem('malixLocalOwnerV1');
  function stock(){return typeof window.malixGetKitchenStock==='function'?window.malixGetKitchenStock():[]}

  function appendChoice(input,item){
    const parts=input.value.split(',').map(x=>x.trim()).filter(Boolean);
    if(!parts.some(x=>x.toLocaleLowerCase('sv-SE')===item.toLocaleLowerCase('sv-SE')))parts.push(item);
    input.value=parts.join(', ');
    input.dispatchEvent(new Event('input',{bubbles:true}));
    if(input.id==='leftoverInput')document.querySelector('#leftoverSearch')?.click();
    input.focus();
  }

  function renderStockChooser({viewSelector,inputSelector,marker,title,note,groupByPlace=false,placeIcons=false,mirrorSelection=false}){
    const view=document.querySelector(viewSelector),input=document.querySelector(inputSelector);if(!view||!input)return;
    let box=view.querySelector(`[${marker}]`);
    if(!box){box=document.createElement('section');box.className='panel calm';box.setAttribute(marker,'1');view.querySelector('.panel')?.insertAdjacentElement('beforebegin',box)}
    const owner=ownerKey();const allowed=()=>!!owner&&owner===ownerKey()&&window.malixHasKitchenAccess?.()===true;
    if(!allowed()){box.replaceChildren();box.hidden=true;return}box.hidden=false;const items=stock();
    if(groupByPlace&&items.length){
      const places=['Kyl','Frys','Skafferi'],icons={Kyl:'🧊',Frys:'❄️',Skafferi:'🥫'};
      box.innerHTML=`<h3>${title}</h3><p class="note">${note}</p><div class="chips">${places.map(place=>`<button type="button" class="secondary" data-stock-place="${place}">${placeIcons?(icons[place]+' '):''}${place}</button>`).join('')}</div><div data-stock-place-items></div>${mirrorSelection?'<p class="note" data-selected-stock style="margin-top:12px"><strong>Valt:</strong> inget ännu</p>':''}`;
      const result=box.querySelector('[data-stock-place-items]');
      const updateSelected=()=>{const selected=box.querySelector('[data-selected-stock]');if(selected)selected.innerHTML=`<strong>Valt:</strong> ${esc(input.value.trim()||'inget ännu')}`};
      if(mirrorSelection&&input.dataset.stockSelectionMirror!=='1'){
        input.dataset.stockSelectionMirror='1';
        input.addEventListener('input',()=>{const current=view.querySelector(`[${marker}] [data-selected-stock]`);if(current)current.innerHTML=`<strong>Valt:</strong> ${esc(input.value.trim()||'inget ännu')}`});
      }
      updateSelected();
      box.querySelectorAll('[data-stock-place]').forEach(button=>button.addEventListener('click',()=>{
        if(!allowed())return;const place=button.dataset.stockPlace;
        const matches=items.filter(x=>String(x.place||'').toLocaleLowerCase('sv-SE')===place.toLocaleLowerCase('sv-SE'));
        result.innerHTML=matches.length?`<div class="chips" style="margin-top:12px">${matches.map(x=>`<button type="button" class="secondary" data-stock-choice="${esc(x.item)}">${esc(x.item)} <small>${esc(window.malixKitchenKindLabel(x))} · ${esc(x.amount||'')}</small></button>`).join('')}</div>`:`<p class="empty" style="margin-top:12px">Inget registrerat i ${place.toLocaleLowerCase('sv-SE')}.</p>`;
        result.querySelectorAll('[data-stock-choice]').forEach(b=>b.addEventListener('click',()=>{if(allowed())appendChoice(input,b.dataset.stockChoice)}));
      }));
      return;
    }
    box.innerHTML=`<p class="eyebrow">PLUS</p><h3>${title}</h3><p class="note">${note}</p>${items.length?`<div class="chips">${items.slice(0,40).map(x=>`<button type="button" class="secondary" data-stock-choice="${esc(x.item)}">${esc(x.item)} <small>${esc(x.place||'')} · ${esc(x.amount||'')}</small></button>`).join('')}</div>`:'<p class="empty">Det finns inget registrerat i Kyl, frys & skafferi ännu.</p>'}`;
    box.querySelectorAll('[data-stock-choice]').forEach(b=>b.addEventListener('click',()=>{if(allowed())appendChoice(input,b.dataset.stockChoice)}));
  }

  function enhanceKitchenSearches(){
    renderStockChooser({viewSelector:'#ingredient',inputSelector:'#ingredientInput',marker:'data-plus-home-stock',title:'🧊 Välj bland det jag har hemma',note:'Välj Kyl, Frys eller Skafferi och därefter en eller flera varor. Du kan också skriva själv nedanför.',groupByPlace:true,placeIcons:true,mirrorSelection:true});
    renderStockChooser({viewSelector:'#leftovers',inputSelector:'#leftoverInput',marker:'data-plus-rescue-stock',title:'♻️ Vad behöver användas först?',note:'Välj Kyl, Frys eller Skafferi och därefter det du vill använda.',groupByPlace:true});
  }

  document.addEventListener('malix-smart-kitchen-updated',enhanceKitchenSearches);
  document.addEventListener('malix-plus-view-ready',enhanceKitchenSearches);
  for(const name of ['malix-account-data-ready','malix-cloud-updated','malix-entitlement-changed','malix-transactional-updated'])document.addEventListener(name,enhanceKitchenSearches);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',enhanceKitchenSearches,{once:true});else enhanceKitchenSearches();
})();