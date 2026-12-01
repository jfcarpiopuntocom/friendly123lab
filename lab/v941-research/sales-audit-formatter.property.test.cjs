'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='docs/sales-audit-ui.js',before=cp.execFileSync('git',['show','d300f0fdc57f74461c0f02fbb0a29868754001a5:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function probe(source,sales,lang,edit=true){
 let constructs=0;const calls=[],els=new Map(),Native=Intl.NumberFormat;
 const root={};new Function('window',fs.readFileSync('docs/core/sales-audit.js','utf8').replace('})(globalThis);','})(window);'))(root);
 const intl={NumberFormat:function(...a){constructs++;return new Native(...a);}};
 function el(k){if(!els.has(k))els.set(k,{innerHTML:'',value:'',handlers:{},addEventListener(event,fn){this.handlers[event]=fn;},getAttribute(){return 's0';}});return els.get(k);}
 const host={innerHTML:'',querySelector:el,querySelectorAll(){return [el('edit')];}};
 new Function('window','Intl',source)(root,intl);
 const mount=(lang)=>root.OCSalesAuditUI.mount(host,sales,{lang,timeZone:'America/Guayaquil',...(edit?{onEdit:id=>calls.push(['edit',id]),onFilter:(ids,on)=>calls.push(['filter',ids,on])}:{})});
 function snapshot(){return [host.innerHTML,el('[data-audit-results]').innerHTML,host._salesAuditReport];}
 mount(lang);const a=snapshot();if(edit)el('edit').handlers.click();
 el('[data-audit-query]').handlers.input({target:{value:'Tea'}});const b=snapshot();
 el('[data-audit-reset]').handlers.click();const c=snapshot();
 mount(lang==='es'?'en':'es');const d=snapshot();
 return {views:[a,b,c,d],calls,constructs};
}
const sale=(i,extra={})=>({id:'s'+i,fecha:'2026-11-30T12:00:00Z',cantidad:1,precioUnit:17,productoNombre:'Tea',ubicacionId:'r1',formaPago:'cash',...extra});
test('audit currency formatter causal construction count is one per mount, not per amount or paint',()=>{
 const sales=Array.from({length:1000},(_,i)=>sale(i));
 const r=probe(after,sales,'es');
 assert.equal(r.constructs,2,'must reuse currency formatter across paints');
 assert.deepEqual(r.views,probe(before,sales,'es').views);
});
test('audit currency formatter: 300 generated histories, exact HTML and callbacks across language changes and filtering',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<300;i++){const sales=Array.from({length:rnd(30)},(_,j)=>sale(j,{precioUnit:[0,0.1,17,19.99,1000.05,90071992547409.9,null][rnd(7)],cantidad:[0,1,2,0.5][rnd(4)],productoNombre:['Tea','<&"','Other'][rnd(3)],formaPago:['cash','fiado','card',null][rnd(4)],devuelta:rnd(3)===0,anulada:rnd(7)===0,fecha:rnd(9)?'2026-11-30T12:00:00Z':'invalid',ubicacionId:'r'+rnd(5)}));const saved=structuredClone(sales);
 const a=probe(before,sales,i%2?'es':'en',i%3!==0),b=probe(after,sales,i%2?'es':'en',i%3!==0);
 assert.deepEqual(b.views,a.views,'history '+i);assert.deepEqual(b.calls,a.calls);assert.deepEqual(sales,saved);assert.equal(b.constructs,2);}
});
module.exports={probe,sale};
