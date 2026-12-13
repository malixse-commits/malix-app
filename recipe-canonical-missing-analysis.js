(() => {
  'use strict';
  // Compatibility API only. All quantities and identities come from the kitchen owner.
  function getRecipe(id){
    const recipe=window.MalixRecipeCookedActions?.resolveRecipe(id);
    if(!recipe)return null;
    const field=document.querySelector('#recipeKitchenServings');
    const servings=field?.dataset.recipeId===String(id)&&field.value!==''?Number(field.value):recipe.servings;
    try{return {recipeId:id,ingredients:window.malixAssessRecipe(recipe,servings).map(row=>({...row,rawText:row.raw,status:({enough:'FOUND',missing:'MISSING',short:'INSUFFICIENT',unknown:'UNRESOLVED'})[row.status]}))}}
    catch{return {recipeId:id,ingredients:[]}}
  }
  window.MalixCanonicalMissingIngredientAnalysis=Object.freeze({statuses:Object.freeze({FOUND:'FOUND',MISSING:'MISSING',INSUFFICIENT:'INSUFFICIENT',UNRESOLVED:'UNRESOLVED',INVALID_INPUT:'INVALID_INPUT'}),getRecipe,getRecipeEntries:()=> (window.MalixCombinedCanonicalRecipeCatalog?.entries||[]).map(x=>getRecipe(x.recipe.id)).filter(Boolean)});
})();
