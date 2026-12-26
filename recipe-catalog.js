(() => {
  if (typeof recipes === 'undefined' || !Array.isArray(recipes)) return;

  // En enda samlingspunkt för hela receptbanken medan gamla receptfiler
  // successivt flyttas hit. Ingen receptdata ändras i detta steg.
  const byId = new Map();
  const duplicates = [];

  recipes.forEach((recipe, index) => {
    const id = String(recipe?.id || '').trim();
    if (!id) return;
    if (byId.has(id)) duplicates.push({ id, firstIndex: byId.get(id).index, duplicateIndex: index });
    else byId.set(id, { recipe, index });
  });

  const catalog = [...byId.values()].map(entry => entry.recipe);
  const categories = {};
  catalog.forEach(recipe => {
    (Array.isArray(recipe.tags) ? recipe.tags : []).forEach(tag => {
      categories[tag] = (categories[tag] || 0) + 1;
    });
  });

  window.malixRecipeCatalog = catalog;
  window.malixRecipeCatalogInfo = {
    totalLoaded: recipes.length,
    uniqueRecipes: catalog.length,
    duplicateIds: duplicates,
    categories
  };

  // Receptbanken arbetar vidare med samma array så befintliga funktioner
  // fortsätter fungera. Om dubbletter finns behålls den första förekomsten.
  if (duplicates.length) {
    const seen = new Set();
    for (let i = 0; i < recipes.length; i++) {
      const id = String(recipes[i]?.id || '').trim();
      if (!id) continue;
      if (seen.has(id)) { recipes.splice(i, 1); i--; }
      else seen.add(id);
    }
  }

  document.dispatchEvent(new CustomEvent('malix-recipe-catalog-ready', {
    detail: window.malixRecipeCatalogInfo
  }));

  // The explicitly isolated authenticated startup loads static modules
  // after DOMContentLoaded. Wait for its actual script barrier, rather
  // than starting the import chain before the canonical catalogue exists.
  const profileStart=location.hostname==='127.0.0.1'&&window.MALIX_TRANSACTIONAL_TEST?.profileMigration===true;
  const profileScript = src => profileStart&&window.MALIX_TRANSACTIONAL_TEST.profileRelease
    ? window.MalixProfileRelease.url(src) : src;
  const loadBreakfastExpansion = () => {
    if (document.querySelector('script[data-breakfast-expansion]')) return;
    const breakfast = document.createElement('script');
    breakfast.src = profileScript('recipe-breakfast-expansion.js?v=20261007-1105');
    breakfast.dataset.breakfastExpansion = 'true';
    if(profileStart)breakfast.addEventListener('load',()=>{
      if(window.MalixCombinedCanonicalRecipeCatalog?.info?.breakfastExpansion>0)
        document.dispatchEvent(new Event('malix-profile-recipe-ready'));
    },{once:true});
    document.head.appendChild(breakfast);
  };

  const loadWikibooksBatch2 = () => {
    const existingBatch2 = document.querySelector('script[data-wikibooks-batch2]');
    if (existingBatch2) {
      if (window.MalixImportedRecipeBatch2Catalog) loadBreakfastExpansion();
      else existingBatch2.addEventListener('load', loadBreakfastExpansion, { once: true });
      return;
    }
    const batch = document.createElement('script');
    batch.src = profileScript('recipe-wikibooks-batch2.js?v=20261007-0635');
    batch.dataset.wikibooksBatch2 = 'true';
    batch.addEventListener('load', loadBreakfastExpansion, { once: true });
    document.head.appendChild(batch);
  };

  // Starta den befintliga importkedjan först när alla statiska skript är klara.
  // Då bygger pilot och batch 2 sin kombinerade katalog direkt, före nästa onload.
  const loadWikibooksPilot = () => {
    const existingPilot = document.querySelector('script[data-wikibooks-pilot]');
    if (existingPilot) {
      if (window.MalixImportedRecipeCatalog) loadWikibooksBatch2();
      else existingPilot.addEventListener('load', loadWikibooksBatch2, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = profileScript('recipe-wikibooks-pilot.js?v=20261006-1005');
      script.dataset.wikibooksPilot = 'true';
      script.addEventListener('load', loadWikibooksBatch2, { once: true });
      document.head.appendChild(script);
    }
  };
  if(profileStart){
    document.addEventListener('malix-profile-static-ready',loadWikibooksPilot,{once:true});
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadWikibooksPilot, { once: true });
  } else {
    loadWikibooksPilot();
  }
})();
