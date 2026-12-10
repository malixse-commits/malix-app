(() => {
  const KEY='malix-smart-kitchen-v1';
  let busy=false;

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

  function cleanState(){
    if(busy||window.malixAccountDataReady?.(true)!==true)return;
    const raw=localStorage.getItem(KEY);
    let state;try{state=JSON.parse(raw||'{}')}catch{return}
    if(!state||typeof state!=='object')return;
    const stock=Array.isArray(state.stock)?state.stock:[];
    const shopping=Array.isArray(state.shopping)?state.shopping:[];
    let changed=false;
    stock.forEach(x=>{const clean=cleanName(x.item);if(clean&&clean!==x.item){x.item=clean;changed=true}});
    shopping.forEach(x=>{const clean=cleanName(x.item);if(clean&&clean!==x.item){x.item=clean;changed=true}});
    if(!changed||window.malixAccountDataReady?.(true)!==true||localStorage.getItem(KEY)!==raw)return;
    busy=true;
    try{localStorage.setItem(KEY,JSON.stringify({...state,stock,shopping}));window.malixRenderSmartKitchen?.()}catch(error){console.warn('Automatisk köksrensning kunde inte sparas.',error)}finally{busy=false}
  }

  document.addEventListener('malix-smart-kitchen-updated',()=>setTimeout(cleanState,0));
  document.addEventListener('malix-account-data-ready',cleanState);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',cleanState,{once:true});else cleanState();
})();