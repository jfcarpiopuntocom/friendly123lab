'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const RM=require('../../docs/core/business-read-model.js');
const source=fs.readFileSync('docs/core/finance-report.js','utf8');
const load=(s,rm=RM)=>new Function('module','globalThis','require',s+';return module.exports')({exports:{}},{},()=>rm);
const old=load(cp.execFileSync('git',['show','066a2da3ec7674b7eeb64d26ac57f3817a46b19f:docs/core/finance-report.js'],{encoding:'utf8'})),now=load(source);
const period={from:'2026-11-01',to:'2026-11-30'};
const sale=(id,loc,extra={})=>({id,ubicacionId:loc,eventoId:loc,fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:10,noCommission:true,...extra});
const adj=(id,ventaId,extra={})=>({id,ventaId,fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1,...extra});
test('L02 adjustment index preserves old-sale reference, conflicts and missing sale evidence',()=>{
 const sales=[sale('old','a',{fecha:'2026-10-01'}),sale('new','b'),sale('conflict','a'),sale('conflict','b',{precioUnit:99}),sale(null,'c')];
 const adjustments=[adj('historical','old'),adj('quarantine','conflict'),adj('orphan','missing'),adj('same','new'),adj('same','old',{montoNetoDueno:-2})];
 for(const records of [sales,sales.slice().reverse()])for(const events of [false,true]){
 const input={sales:records,adjustments,period};
 assert.deepEqual(now.build(input,events),old.build(input,events));
 assert.equal(now.build(input,events)[0].result.houseShareCents,null);
 }
});
test('L02 5000 adjustment histories preserve complete projection across rack/event grouping',()=>{
 let seed=942;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const ids=['a','b','c','d',null,0,'0','__proto__','',[]],loc=['r1','r2',0,'0',null,'todas',1,'1',[]],dates=['2026-11-01','2026-10-01','2026-11-01T04:59:00Z',null,'invalid'];
 for(let i=0;i<5000;i++){
 const sales=Array.from({length:rnd(30)},()=>({id:ids[rnd(i%5===0?ids.length:8)],ubicacionId:loc[rnd(loc.length)],eventoId:rnd(2)?'e'+rnd(5):null,eventoNombre:'event'+rnd(4),eventoFecha:dates[rnd(dates.length)],fecha:dates[rnd(dates.length)],cantidad:1+rnd(4),precioUnit:rnd(100),costoUnit:rnd(3)?rnd(10):null,noCommission:true,borrado:rnd(6)===0,anulada:rnd(7)===0,devuelta:rnd(3)===0,fechaDevolucion:dates[rnd(dates.length)],comisionAjusteRetroIncluido:rnd(4)===0,direccionComision:rnd(2)?'asociadoPaga':'casaPaga'}));
 if(sales.length&&rnd(2))sales.push(sales[rnd(sales.length)]);
 const adjustments=Array.from({length:1+rnd(15)},()=>({id:ids[rnd(ids.length)],ventaId:ids[rnd(ids.length)],fecha:dates[rnd(dates.length)],montoComisionSocio:rnd(3)?1:null,montoNetoDueno:-1,borrado:rnd(7)===0,tipo:['ajuste','devolucion','recalculo-retroactivo'][rnd(3)]}));
 const input={sales,adjustments,period,coverage:{coherent:rnd(10)!==0}},before=structuredClone(input);
 for(const events of [false,true])assert.deepEqual(now.build(input,events),old.build(input,events),'history '+i+' '+events);
 assert.deepEqual(input,before);
 }
});
test('L02 historical adjustment path sends only two copies of unique sales to core',()=>{
 const sales=Array.from({length:10000},(_,i)=>sale('s'+i,'r'+i%100,{fecha:i%2?'2026-10-01':'2026-11-01'}));
 const adjustments=Array.from({length:100},(_,i)=>adj('a'+i,'s'+(i*2+1)));
 const input={sales,adjustments,period};let count=0;
 const instrumented=load(source,{...RM,businessResult(x){count+=x.sales.length;return RM.businessResult(x);}});
 assert.deepEqual(instrumented.build(input,false),old.build(input,false));assert.equal(count,20000);
});
test('L02 ambiguous empty-string sale identities preserve full original adjustment path',()=>{
 for(const id of ['',[]]){
 const sales=[sale(id,'a'),sale('','b'),sale('other','c')],input={sales,adjustments:[adj('x','')],period};
 let count=0;const instrumented=load(source,{...RM,businessResult(x){count+=x.sales.length;return RM.businessResult(x);}});
 assert.deepEqual(instrumented.build(input,false),old.build(input,false));assert.equal(count,12);
 }
});
