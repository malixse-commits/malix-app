const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch();
 try{
  const p=await browser.newPage({viewport:{width:390,height:900}});
  await p.route('**/*',r=>r.abort());
  await p.route('https://fixture.invalid/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="sv"><title>Mitt hem</title><body class="calm-ready"><main></main></body></html>'}));
  await p.goto('https://fixture.invalid/');
  await p.addStyleTag({path:path.resolve('styles.css')});
  await p.evaluate(()=>{
   const d='2026-10-10', key='malix-cleaning-square-v2';
   const fixture={rooms:{Kök:{tasks:['Plocka undan','Torka bord'],priority:['Plocka undan']}},schedule:{0:'Kök',1:'Kök',2:'Kök',3:'Kök',4:'Kök',5:'Kök',6:'Kök'},done:{[d]:{'Kök::Plocka undan':true}},activityLog:{[d]:[{room:'Kök',text:'Fritext'}]},reflections:{[d]:{note:'Reflektion'}}};
   localStorage.setItem(key,JSON.stringify(fixture));localStorage.setItem('malixLocalOwnerV1','synthetic-A');window.malixAccountDataReady=()=>true;
  });
  await p.addScriptTag({path:path.resolve('cleaning-square.js')});
  await p.addScriptTag({path:path.resolve('cleaning-reflection-history-edit.js')});
  const checks=[];
  async function measure(id){
   const rows=await p.evaluate(id=>{
    const root=document.querySelector(id);
    const rgb=s=>{const a=s.match(/[\d.]+/g)?.map(Number);return a&&a.length>=3?a:null};
    const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
    const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
    const bg=e=>{for(let n=e;n;n=n.parentElement){const c=rgb(getComputedStyle(n).backgroundColor);if(c&&(c.length===3||c[3]===1))return c;}return [255,255,255]};
    const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible'&&!e.closest('[hidden]');
    const out=[];
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const n=walker.currentNode,e=n.parentElement,t=n.textContent.trim();
      if(!t||!visible(e)||e.closest('button:disabled,select,script,style'))continue;
      const s=getComputedStyle(e),c=rgb(s.color);
      if(!c)continue;
      const weight=parseInt(s.fontWeight),size=parseFloat(s.fontSize);
      // Include inherited alpha and element opacity, e.g. interval help.
      let alpha=c[3]??1;for(let a=e;a;a=a.parentElement)alpha*=Number(getComputedStyle(a).opacity);
      const b=bg(e),fg=c.slice(0,3).map((v,i)=>v*alpha+b[i]*(1-alpha));
      out.push({kind:'text',name:t.slice(0,80),ratio:ratio(fg,b),required:size>=24||(size>=18.66&&weight>=700)?3:4.5});
    }
    for(const e of root.querySelectorAll('button:not(:disabled),input:not([type=checkbox]),textarea,select')){
      if(!visible(e))continue;
      const s=getComputedStyle(e),b=bg(e),border=rgb(s.borderTopColor),outer=bg(e.parentElement);
      if(border&&parseFloat(s.borderTopWidth)>0)out.push({kind:'boundary',name:(e.textContent||e.getAttribute('placeholder')||e.tagName).trim().slice(0,80),ratio:Math.max(ratio(border,outer),ratio(b,outer)),required:3});
      if(e.matches('input,textarea')&&e.placeholder){const c=rgb(getComputedStyle(e,'::placeholder').color);if(c)out.push({kind:'placeholder',name:e.placeholder,ratio:ratio(c,b),required:4.5});}
    }
    return out;
   },id);
   checks.push(...rows.map(x=>({...x,view:id})));
  }
  await p.evaluate(()=>window.malixOpenCleaning('cleaningToday'));
  await p.locator('#cleaningToday details').evaluateAll(ds=>ds.forEach(d=>d.open=true));
  await measure('#cleaningToday');
  await p.evaluate(()=>window.malixOpenCleaning('cleaningStep'));
  await p.locator('#cleaningStep details').evaluateAll(ds=>ds.forEach(d=>d.open=true));
  await measure('#cleaningStep');
  const choices=p.locator('#cleaningStep button.choice-card');
  assert.equal(await choices.count(),9);
  // Start at the back button and reach choices through actual Tab navigation.
  await p.locator('#cleaningStep [data-clean-back]').focus();
  let seen=new Set();
  for(let i=0;i<30&&seen.size<9;i++){
   await p.keyboard.press('Tab');
   const focused=await p.evaluate(()=>{
    const e=document.activeElement;
    if(!e.matches('#cleaningStep button.choice-card'))return null;
    const s=getComputedStyle(e);
    return {index:[...document.querySelectorAll('#cleaningStep button.choice-card')].indexOf(e),style:s.outlineStyle,width:parseFloat(s.outlineWidth),color:s.outlineColor,keyboard:e.matches(':focus-visible')};
   });
   if(focused){assert.equal(focused.keyboard,true);assert.equal(focused.style,'solid');assert.ok(focused.width>=3);assert.equal(focused.color,'rgb(36, 78, 56)');seen.add(focused.index);}
  }
  assert.equal(seen.size,9,'all nine choice cards reachable by Tab');
  console.log('PASS all nine cleaningStep choice cards reachable by Tab with visible focus outline');

  await p.evaluate(()=>window.malixOpenCleaning('cleaningStructure'));
  await p.locator('#cleaningStructure [data-history-correct]').first().waitFor({state:'attached'});
  await p.locator('#cleaningStructure details').evaluateAll(ds=>ds.forEach(d=>d.open=true));
  const live=p.locator('[data-history-feedback]');
  assert.equal(await live.textContent(),'');
  assert.equal(await live.evaluate(e=>{const s=getComputedStyle(e);return s.display!=='none'&&s.visibility==='visible'&&e.getAttribute('role')==='status'&&!e.closest('[aria-hidden=true]')}),true);
  const cdp=await p.context().newCDPSession(p);
  const doc=await cdp.send('DOM.getDocument');
  const node=await cdp.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'[data-history-feedback]'});
  const ax=await cdp.send('Accessibility.getPartialAXTree',{nodeId:node.nodeId});
  assert.ok(ax.nodes.some(n=>n.role?.value==='status'&&!n.ignored),'empty live region exposed in Chromium accessibility tree');
  const remove=p.locator('[data-legacy-remove]').first();await expect(remove).toHaveAccessibleName(/Ta bort registrering/);await remove.click();
  const confirm=p.locator('[data-legacy-confirm]');await expect(confirm).toHaveAccessibleName(/Ta bort denna registrering/);
  await measure('#cleaningStructure');
  await p.locator('[data-legacy-cancel]').click();
  await p.locator('[data-history-correct]').first().click();
  await expect(live).toHaveText('Markeringen är sparad.');
  console.log('PASS empty live region present in accessibility tree, dynamic message and both visible button labels');
  const failures=checks.filter(x=>x.ratio+1e-6<x.required);
  for(const kind of ['text','boundary','placeholder']){
    const xs=checks.filter(x=>x.kind===kind);console.log('CONTRAST',kind,'count',xs.length,'minimum',Math.min(...xs.map(x=>x.ratio)).toFixed(2));
  }
  for(const x of failures)console.log('CONTRAST FAIL',JSON.stringify(x));
  assert.equal(failures.length,0,'contrast failures');
  console.log('PASS measured contrast in rendered cleaningToday, cleaningStep and cleaningStructure');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
