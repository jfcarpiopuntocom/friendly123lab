'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const load=s=>new Function('module','globalThis',s+';return module.exports;')({exports:{}},{});
const old=load(cp.execFileSync('git',['show','a13081799ff4377b94cc9947d12fd901781034ca:docs/core/business-read-model.js'],{encoding:'utf8'}));
const now=load(fs.readFileSync('docs/core/business-read-model.js','utf8'));
test('monthly report: deleted overwritten calculations preserve full output and immutable inputs',()=>{
 let x=941;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 const dates=['2026-11-01','2026-10-31T23:01:00Z','2026-11-30T23:59:00Z','2026-12-01','',null,'invalid'];
 const prices=[0,1,2.15,35,null,-1,'2.5',undefined];
 for(let i=0;i<5000;i++){
 const sales=Array.from({length:rnd(35)},()=>({id:rnd(7)?'s'+rnd(20):null,productoId:'p'+rnd(5),cantidad:prices[rnd(prices.length)],precioUnit:prices[rnd(prices.length)],costoUnit:prices[rnd(prices.length)],fecha:dates[rnd(dates.length)],devuelta:rnd(3)===0,fechaDevolucion:dates[rnd(dates.length)],anulada:rnd(7)===0,borrado:rnd(8)===0}));
 const expenses=Array.from({length:rnd(12)},()=>({id:rnd(3)?'g'+rnd(5):null,monto:prices[rnd(prices.length)],fecha:dates[rnd(dates.length)],categoria:rnd(3)?'general':'inventory',borrado:rnd(7)===0}));
 const z=['America/Guayaquil','UTC','Europe/Madrid'][rnd(3)],before=structuredClone([sales,expenses]);
 assert.deepEqual(now.monthly(sales,expenses,'2026-11',z),old.monthly(sales,expenses,'2026-11',z),'history '+i);
 assert.deepEqual([sales,expenses],before);
 }
});
test('monthly report: tax, frozen split, return and unknown expenses preserve full projection',()=>{
 for(const modo of ['incluido','agregado'])for(const fechaDevolucion of ['2026-11-15','2026-12-15',null])for(const monto of [1,null,'bad']){
 const sales=[{id:'s',cantidad:1,precioUnit:35,costoUnit:10,fecha:'2026-11-01',devuelta:true,fechaDevolucion,impuesto:{modo,monto:3.75,tasa:12},split:{montoBruto:35,montoComisionSocio:5,montoNetoDueno:30}}];
 const expenses=[{id:'g',fecha:'2026-11-12',monto,categoria:'inventory'}];
 assert.deepEqual(now.monthly(sales,expenses,'2026-11','America/Guayaquil'),old.monthly(sales,expenses,'2026-11','America/Guayaquil'));
 }
});
