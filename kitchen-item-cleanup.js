(() => {
  const KEY='malix-smart-kitchen-v1';
  let busy=false;
  const transactional=window.malixActiveStorage;

  function cleanName(value){
    let s=String(value||'').trim();
    if(!s)return s;
    s=s.replace(/^[\s]*(?:ca\.?\s*)?(?:eventuellt\s+|gärna\s+|valfri(?:a)?\s+|lite\s+)*/i,'');
    s=s.replace(/^[\s]*(?:ca\.?\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|gr|gram|l|liter|dl|ml|cl|msk|tsk|st|styck|stycken|skiva|skivor|burk|burkar|paket|tub|tuber)\b\s*/i,'');
    s=s.replace(/\s*[–—-]\s*(?:tills|efter|för|så att|vid behov|om du vill).*$/i,'');
    s=s.replace(/\s*\([^)]*(?:ca|ungefär|valfri|efter smak|vid behov)[^)]*\)\s*$/i,'');
    s=s.replace(/\s+/g,' ').trim();
    return s||String(value||'').trim();
  }

  window.malixCleanLegacyKitchenName=cleanName;
  async function cleanState(){
    if(busy||window.malixAccountDataReady?.(true)!==true)return;
    const store=transactional||window.malixFoodStorage;
    if(transactional&&(!transactional.ready()||transactional.foodPlan()!=='plus'))return;
    let state;try{state=store.read(KEY)}catch{return}
    const {stock,shopping}=state;
    let changed=false;
    stock.forEach(x=>{if(x.kind||x.ingredientId||x.recipeId||x.identityVersion)return;const clean=cleanName(x.item);if(clean&&clean!==x.item){x.item=clean;changed=true}});
    shopping.forEach(x=>{if(x.kind||x.ingredientId||x.recipeId||x.identityVersion)return;const clean=cleanName(x.item);if(clean&&clean!==x.item){x.item=clean;changed=true}});
    if(!changed||!store.current(store.token(state)))return;
    busy=true;
    try{if(transactional)await transactional.normalizeLegacyKitchenNames(store.token(state));else store.write(KEY,state);if(!transactional||transactional.ready()&&transactional.foodPlan()==='plus')window.malixRenderSmartKitchen?.()}catch(error){console.warn('Automatisk köksrensning kunde inte sparas.',error)}finally{busy=false}
  }

  document.addEventListener('malix-smart-kitchen-updated',()=>setTimeout(cleanState,0));
  document.addEventListener('malix-account-data-ready',cleanState);
  if(transactional)for(const e of ['malix-transactional-updated','malix-entitlement-changed'])document.addEventListener(e,()=>setTimeout(cleanState,0));
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',cleanState,{once:true});else cleanState();
})();