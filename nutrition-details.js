// 3H.4: replaced the personal detail cards with one general, read-only knowledge view.
(() => {
 const root=document.querySelector('#foodKnowledge');if(!root)return;
 const base='https://www.livsmedelsverket.se/livsmedel-och-innehall/naringsamne/';
 const topics=[
 ['vitamins','Vitaminer och mineraler','Små ämnen med olika uppgifter','🍊',[
 ['C-vitamin','Medverkar till att bygga upp brosk och ben och underlättar upptaget av järn.','Paprika, apelsin och brysselkål.','vitaminer-och-antioxidanter/c-vitamin/'],
 ['D-vitamin','Hjälper kroppen att ta upp kalcium.','Lax, ägg och D-vitaminberikade produkter.','vitaminer-och-antioxidanter/d-vitamin/'],
 ['B12','Behövs bland annat för nervsystemet och blodbildningen.','Fisk, ägg, mjölk och B12-berikade produkter.','vitaminer-och-antioxidanter/vitamin-b12'],
 ['Folat','Medverkar när nya celler bildas.','Bönor, linser och gröna bladgrönsaker.','vitaminer-och-antioxidanter/folat'],
 ['Järn','Ingår i blodets transport av syre.','Kött, bönor, linser och fullkorn.','salt-och-mineraler1/jarn/'],
 ['Kalcium','Ingår i skelett och tänder och har uppgifter i kroppens celler.','Mjölk, ost och kalciumberikade växtdrycker.','salt-och-mineraler1/kalcium']]],
 ['protein','Protein','En av kroppens byggstenar','🥚',[['Protein','Kroppen använder protein för att bygga och förnya vävnader.','Ägg, bönor, fisk, tofu, yoghurt och kyckling.','protein/']]],
 ['fiber','Fibrer','Kunskap om magen','🌾',[['Fibrer','Fibrer passerar till stor del vidare till tjocktarmen och hjälper tarmen att fungera.','Havregryn, fullkornsbröd, frukt, grönsaker och linser.','fibrer']]],
 ['carbs','Kolhydrater','En del av kroppens energi','🥔',[['Kolhydrater','Kolhydrater i maten ger kroppen energi. Stärkelse och socker är olika former.','Potatis, bröd, ris, pasta och frukt.','kolhydrater/']]],
 ['fat','Fett','Smak och viktiga uppgifter','🫒',[['Fett','Fett ger energi, ingår i cellerna och hjälper kroppen att ta upp vissa vitaminer.','Rapsolja, olivolja, nötter, frön, fisk och smör.','fett/']]],
 ['joy','Matglädje, variation och närvaro','En stund för dig','☕',[
 ['Smak och konsistens','Om du vill kan du lägga märke till doften, smaken eller konsistensen. Du behöver inte göra någon övning.','',''],
 ['Variation','Olika livsmedel bidrar med olika näringsämnen och smaker. Bekant mat och nya smaker får båda plats.','',''],
 ['En matstund','En enkel måltid, en favorit eller en stund tillsammans kan också ge matglädje.','','']]]
 ];
 const colors=['#f5e1ca','#e9dfc4','#e4e9d4','#f4e3bf','#e3e8d2','#eedad0'];
 root.innerHTML='<p class="note">Här kan du läsa av nyfikenhet. Du behöver inte registrera mat. Kunskapen är allmän; det du sparar i appen säger inte vad kroppen behöver.</p><div class="knowledge-cover"></div><section class="knowledge-page" hidden></section>';
 const cover=root.querySelector('.knowledge-cover'),page=root.querySelector('.knowledge-page');
 const close=()=>{page.hidden=true;page.replaceChildren();cover.hidden=false};
 cover.innerHTML=topics.map(([id,title,sub,icon],i)=>'<button type="button" class="knowledge-card" data-knowledge-topic="'+id+'"><span class="knowledge-art" aria-hidden="true" style="background:'+colors[i]+'">'+icon+'</span><strong>'+title+'</strong><small>'+sub+'</small></button>').join('');
 cover.querySelectorAll('button').forEach(button=>button.onclick=()=>{
  const entry=topics.find(x=>x[0]===button.dataset.knowledgeTopic);if(!entry)return;
  const [id,title,sub,icon,items]=entry;cover.hidden=true;page.hidden=false;
  page.innerHTML='<button type="button" class="secondary" data-knowledge-back>← Välj annat ämne</button><h3 tabindex="-1">'+title+'</h3><p>'+sub+'</p><div class="knowledge-lessons">'+items.map(([name,body,examples,url])=>'<article class="recipe-card"><h4>'+name+'</h4><p>'+body+'</p><details><summary>'+(url?'Exempel och källa':'En stund till')+'</summary>'+(examples?'<p>'+examples+'</p>':'<p>Du kan välja det som känns bra för stunden.</p>')+(url?'<p><a href="'+base+url+'" target="_blank" rel="noopener noreferrer">Livsmedelsverket – '+name+'</a></p>':'')+'</details></article>').join('')+'</div>';
  page.querySelector('[data-knowledge-back]').onclick=()=>{close();button.focus()};page.querySelector('h3').focus();
 });
})();
