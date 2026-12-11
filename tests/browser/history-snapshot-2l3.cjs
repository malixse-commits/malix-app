const {chromium}=require('@playwright/test');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch();
 try{
  for(const mode of ['initial','pagination','confirmation','correction']){
   const p=await browser.newPage();
   await p.route('**/*',r=>r.abort());
   await p.route('https://fixture.invalid/',r=>r.fulfill({contentType:'text/html',body:'<main><div id="cleanHistory"></div></main>'}));
   await p.goto('https://fixture.invalid/');
   await p.evaluate(mode=>{
    const d='2026-10-10',old='2026-01-01',key='malix-cleaning-square-v2';
    const state={rooms:{Kök:{tasks:['Disk'],priority:[]}},schedule:{0:'Kök',1:'Kök',2:'Kök',3:'Kök',4:'Kök',5:'Kök',6:'Kök'},done:{[d]:{'Kök::Disk':true}},activityLog:{[d]:[{text:'First',extra:1},{text:'Second',extra:2}],[old]:[{text:'Old first',extra:1},{text:'Old second',extra:2}]},unknown:{keep:true}};
    if(mode==='pagination')for(let i=1;i<=15;i++)state.activityLog['2026-09-'+String(i).padStart(2,'0')]=[{text:'Filler'}];
    localStorage.setItem(key,JSON.stringify(state));localStorage.setItem('malixLocalOwnerV1','A');
    window.malixAccountDataReady=()=>true;window.writes=0;
    const versions=new WeakMap();
    window.malixCleaningData={raw:()=>localStorage.getItem(key),read:()=>{const raw=localStorage.getItem(key),s=JSON.parse(raw);versions.set(s,raw);return s},sourceOf:s=>versions.get(s),save:()=>{window.writes++},describeCompletion:()=>null,takeawayLines:()=>[],hasReflectionContent:()=>false,hasLegacyReflection:()=>false};
    window.reorder=()=>{const s=JSON.parse(localStorage.getItem(key));s.activityLog[mode==='pagination'?old:d].reverse();localStorage.setItem(key,JSON.stringify(s));window.changed=localStorage.getItem(key)};
    window.inject=()=>{const el=document.querySelector('#cleanHistory'),desc=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');Object.defineProperty(el,'innerHTML',{configurable:true,get(){return desc.get.call(this)},set(html){desc.set.call(this,html);delete this.innerHTML;window.reorder()}})};
    if(mode==='initial'||mode==='correction')window.inject();
   },mode);
   await p.addScriptTag({path:path.resolve('cleaning-reflection-history-edit.js')});
   await p.locator('[data-history-correct]').first().waitFor();
   await p.locator('[data-clean-other-history] summary').click();
   if(mode==='pagination'){
    await p.evaluate(()=>{const original=Element.prototype.insertAdjacentHTML;Element.prototype.insertAdjacentHTML=function(pos,html){original.call(this,pos,html);if(this.closest('[data-history-page="legacy"]')){Element.prototype.insertAdjacentHTML=original;window.reorder()}}});
    await p.locator('[data-history-page="legacy"] [data-history-more]').click();
   }
   if(mode==='correction'){
    await p.locator('[data-history-correct]').first().click();
    assert.match(await p.locator('[data-correction-status]').first().textContent(),/ändrats/);
   }else{
    const date=mode==='pagination'?'2026-01-01':'2026-10-10';
    const row=p.locator('[data-clean-legacy-history] [data-history-date="'+date+'"] [data-legacy-entry]').first();
    assert.match(await row.textContent(),mode==='pagination'?/Old first/:/First/);
    await row.locator('[data-legacy-remove]').click();
    if(mode==='confirmation'){
     await p.evaluate(()=>window.reorder());await row.locator('[data-legacy-confirm]').click();
    }else assert.equal(await row.locator('[data-legacy-confirm]').count(),0);
    assert.match(await row.locator('[data-legacy-status]').textContent(),/ändrats/);
   }
   assert.deepEqual(await p.evaluate(()=>({writes:window.writes,unchanged:localStorage.getItem('malix-cleaning-square-v2')===window.changed})),{writes:0,unchanged:true});
   console.log('PASS',mode,'reordered storage retained byte-for-byte, no save calls');
   await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
