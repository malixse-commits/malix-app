/* Shared existing recipe favorite control. The isolated transaction mount
 * is selected explicitly; it can never fall back to legacy storage. */
(()=>{
'use strict';
const KEY='malix-recipe-favorites-v1';
const storage=()=>window.malixActiveStorage||window.malixFoodStorage;
const ready=(write=false)=>window.malixAccountDataReady?.(write)===true;
const identity=()=>window.malixActiveStorage?.sessionIdentity()??null;
window.malixRecipeFavorites=()=>ready()?storage().read(KEY):[];
window.malixToggleRecipeFavorite=(id,token)=>{
 const store=storage(),key=String(id),session=identity();
 store.requireCurrent(token);
 const notify=()=>document.dispatchEvent(new CustomEvent('malix-recipe-favorites-changed'));
 if(window.malixActiveStorage){
  return store.toggleRecipeFavorite(key,token).then(selected=>{
   if(ready()&&identity()===session)notify();
   return selected;
  });
 }
 // Existing callers rely on synchronous return and synchronous rejection
 // in the legacy app. The shared UI awaits either kind of return value.
 const list=window.malixRecipeFavorites(),existing=list.some(x=>String(x.recipeId)===key);
 const next=existing?list.filter(x=>String(x.recipeId)!==key):[...list,{recipeId:key,createdAt:new Date().toISOString()}];
 store.write(KEY,next,token);notify();return !existing;
};
window.malixBindRecipeFavorite=(button,status,id)=>{
 let token,session,busy=false;
 const update=()=>{
  try{
   if(!ready())throw Error('Kontot är inte redo.');
   const rows=window.malixRecipeFavorites();token=storage().capture(KEY);session=identity();
   const selected=rows.some(x=>String(x.recipeId)===String(id));
   button.textContent=selected?'Ta bort från mina favoriter':'Spara som favorit';
   button.setAttribute('aria-pressed',String(selected));button.disabled=busy||!ready(true);
  }catch{token=null;button.textContent='Spara som favorit';button.setAttribute('aria-pressed','false');button.disabled=true}
 };
 update();
 button.onclick=async()=>{
  if(busy||!token||!ready(true))return;
  const expected=token,started=session;busy=true;button.disabled=true;
  try{await window.malixToggleRecipeFavorite(id,expected);if(ready()&&identity()===started)status.textContent=''}
  catch(e){if(ready()&&identity()===started)status.textContent=e.message}
  finally{busy=false;update()}
 };
 // An account change must remove an old selection even when the recipe
 // detail remains mounted in an isolated test document.
 if(window.malixActiveStorage){
  const refresh=()=>{if(!button.isConnected){document.removeEventListener('malix-transactional-updated',refresh);return}if(!busy||!ready()||identity()!==session)update()};
  document.addEventListener('malix-transactional-updated',refresh);
 }
};
})();
