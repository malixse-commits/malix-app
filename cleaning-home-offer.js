(() => {
  const WORKBOOK_URL='https://buy.stripe.com/fZudRafps94he51acuaEE08';
  // Arbetsmaterialet är fristående från appens ännu inte beslutade betalmodell.
  function run(){
    const host=document.querySelector('#cleaningMaterialHost');
    if(!host||host.querySelector('#cleaningOfferInfo'))return;
    const info=document.createElement('section');
    info.id='cleaningOfferInfo';
    info.style.marginTop='16px';
    info.innerHTML=`
      <h3>Arbetsmaterial – Städa i fyrkanter</h3>
      <p>Vill du arbeta med metoden på papper finns arbetsmaterialet med 23 arbetsblad.</p>
      <a class="secondary" href="${WORKBOOK_URL}" target="_blank" rel="noopener noreferrer">Köp arbetsmaterialet – 79 kr</a>`;
    host.appendChild(info);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
  document.addEventListener('malix-cloud-updated',run);
})();
