'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const load=s=>new Function('module','globalThis',s+';return module.exports;')({exports:{}},{});
const old=load(cp.execFileSync('git',['show','9d8288e2fae9bb7431fcef370dfddee4981cc391:docs/core/business-read-model.js'],{encoding:'utf8'}));
const R=load(fs.readFileSync('docs/core/business-read-model.js','utf8'));
const sale=(id,price,extra={})=>({id,fecha:'2026-11-01',cantidad:1,precioUnit:price,costoUnit:0,...extra});
test('F27 exact signed accumulation: 1000 boundary histories preserve net across permutations',()=>{
 for(let i=1;i<=1000;i++){
 const a=sale('a',90071992547409.9,{devuelta:true,fechaDevolucion:'2026-11-02'}),b=sale('b',i/100);
 const M=R.saleAmounts(a).revenueCents;assert.equal(M,Number.MAX_SAFE_INTEGER);
 for(const sales of [[a,b],[b,a]]){
 const v=R.businessResult({sales,month:'2026-11'});
 assert.equal(v.netCents,i);assert.equal(v.customerGrossCents,i);assert.equal(v.salesCents,null);
 assert.equal(v.returnedCents,M);assert.doesNotThrow(()=>JSON.stringify(v));
 assert.equal(R.monthly(sales,[],'2026-11').netCents,i);
 }
 }
});
test('F27 unknown is not an overflow accumulator and never becomes zero',()=>{
 const a=sale('a',90071992547409.9,{devuelta:true,fechaDevolucion:'2026-11-02'}),b=sale('b',.02);
 for(const extra of [{id:'bad',fecha:'2026-11-01',cantidad:1,precioUnit:null},{...sale('bad',1),devuelta:true,fechaDevolucion:null}]){
 for(const sales of [[a,b,extra],[extra,b,a]])assert.equal(R.businessResult({sales,month:'2026-11'}).netCents,null);
 }
 assert.equal(R.businessResult({sales:[a,b],month:'2026-11',coverage:{sales:false}}).netCents,null);
});
test('F27 3000 ordinary histories preserve full result, no input mutation',()=>{
 let x=941;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<3000;i++){
 const sales=Array.from({length:rnd(30)},()=>({id:'s'+rnd(25),fecha:'2026-11-'+String(1+rnd(28)).padStart(2,'0'),cantidad:1+rnd(4),precioUnit:rnd(1000)/100,costoUnit:rnd(5)?rnd(500)/100:null,devuelta:rnd(3)===0,fechaDevolucion:rnd(4)?'2026-11-29':null,anulada:rnd(10)===0}));
 const input={sales,month:'2026-11',expenses:[{id:'g',fecha:'2026-11-12',monto:rnd(1000)/100}],coverage:{coherent:rnd(10)!==0}},before=structuredClone(input);
 assert.deepEqual(R.businessResult(input),old.businessResult(input),'history '+i);assert.deepEqual(input,before);
 }
});
