'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const R=require('../../docs/core/business-read-model.js'),F=require('../../docs/core/finance-report.js');
const load=(p,r)=>new Function('module','globalThis','require',cp.execFileSync('git',['show','11c7647a06536d032189c78a37ee0ec946b3a41e:'+p],{encoding:'utf8'})+';return module.exports')({exports:{}},{},()=>r);
const old=load('docs/core/finance-report.js',load('docs/core/business-read-model.js'));
const sale={id:'s',fecha:'2026-11-01T04:59:00Z',relojDesfaseMs:120000,cantidad:1,precioUnit:35,costoUnit:10,noCommission:true,productoId:'p'};
test('F27 corrected business day must agree with core at midnight',()=>{
 const input={sales:[sale],period:{from:'2026-11-01',to:'2026-11-01'},zone:'America/Guayaquil'};
 assert.equal(R.businessResult(input).netCents,3500);
 assert.equal(F.earnings(input)[0].netCents,3500,'corrected business day must include sale');
});
test('1000 midnight clock corrections and frozen business days agree with core',()=>{
 for(let i=0;i<1000;i++){
 const offset=(i%121-60)*60000,fecha=new Date(Date.UTC(2026,10,1,5,0)+(i%17-8)*60000).toISOString();
 const v={...sale,fecha,relojDesfaseMs:offset,fechaLocal:i%4===0?'2026-10-31':i%4===1?'2026-11-01':undefined};
 for(const date of ['2026-10-31','2026-11-01']){
 const input={sales:[v],period:{from:date,to:date},zone:'America/Guayaquil'};
 assert.equal(F.earnings(input)[0].netCents,R.businessResult(input).netCents,'case '+i);
 }
 }
});
test('1500 ordinary histories preserve all hour, weekday and product output',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<1500;i++){
 const sales=Array.from({length:rnd(25)},(_,j)=>({...sale,id:'s'+j,fecha:new Date(Date.UTC(2026,10,1+rnd(30),rnd(24),rnd(60))).toISOString(),relojDesfaseMs:0,precioUnit:rnd(1000)/100,fechaLocal:rnd(3)?'':'2026-11-01'}));
 const input={sales,period:{from:'2026-11-01',to:'2026-11-30'},zone:['America/Guayaquil','UTC','Europe/Madrid'][rnd(3)]},before=structuredClone(input);
 for(const by of ['hour','weekday','product'])assert.deepEqual(F.earnings(input,by),old.earnings(input,by),'case '+i+' '+by);
 assert.deepEqual(input,before);
 }
});
test('hour cache is scoped to projection and preserves invalid timestamp behavior',()=>{
 for(const zone of ['America/Guayaquil','UTC','Europe/Madrid','America/Guayaquil']){
 const input={sales:[{...sale,relojDesfaseMs:0,fechaLocal:'2026-11-01',fecha:'invalid'},{...sale,id:'other',relojDesfaseMs:0}],zone};
 assert.deepEqual(F.earnings(input,'hour'),old.earnings(input,'hour'));
 }
});
