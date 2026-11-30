'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const R=require('../../docs/core/business-read-model.js');
const O=new Function('module','globalThis',cp.execFileSync('git',['show','dc32cd8d9e435fad1d7272c7797b6ec63481cc45:docs/core/business-read-model.js'],{encoding:'utf8'})+';return module.exports')({exports:{}},{});
const M=Number.MAX_SAFE_INTEGER;
const a={id:'a',fecha:'2026-11-01',cantidad:1,precioUnit:90071992547409.9,costoUnit:0,noCommission:true,ubicacionId:'r'};
const ret=i=>({id:'b',fecha:'2026-10-01',cantidad:1,precioUnit:0,costoUnit:i/100,noCommission:true,devuelta:true,fechaDevolucion:'2026-11-02',ubicacionId:'r'});
const exp=i=>({id:'g',fecha:'2026-11-01',monto:i/100,ubicacionId:'r'});
const run=(sales,expenses,extra={})=>R.businessResult({sales,expenses,month:'2026-11',scope:{locationId:'r'},...extra});
test('F27 derived: intermediate overflow must not erase representable contribution',()=>{
 assert.equal(R.saleAmounts(a).houseCents,M);
 for(let i=1;i<=1000;i++)for(const sales of [[a,ret(i)],[ret(i),a]]){
 const r=run(sales,[exp(i)]);
 assert.equal(r.costCents,-i);assert.equal(r.directExpensesCents,i);
 assert.equal(r.contributionCents,M,'exact final contribution must survive intermediate overflow');
 assert.equal(r.houseAfterExpensesCents,M);assert.doesNotThrow(()=>JSON.stringify(r));
 }
});
test('F27 derived: genuinely unrepresentable results and unknown evidence stay unknown',()=>{
 assert.equal(run([a,ret(100)],[exp(99)]).contributionCents,null);
 assert.equal(run([a,ret(100)],[exp(101)]).contributionCents,M-1);
 assert.equal(run([a,ret(100)],[{...exp(100),monto:null}]).contributionCents,null);
 assert.equal(run([a,ret(100)],[exp(100)],{coverage:{coherent:false}}).contributionCents,null);
 assert.equal(run([a,ret(100)],[{...exp(100),categoria:'inventory'}]).houseAfterExpensesCents,null);
});
test('F27 derived: 3000 ordinary complete projections preserve previous output',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<3000;i++){
 const sales=Array.from({length:rnd(30)},()=>({...a,id:'s'+rnd(24),cantidad:1+rnd(3),precioUnit:rnd(2000)/100,costoUnit:rnd(3)?rnd(500)/100:null,fecha:rnd(2)?'2026-11-01':'2026-10-01',devuelta:rnd(3)===0,fechaDevolucion:rnd(3)?'2026-11-10':null}));
 const expenses=Array.from({length:rnd(15)},(_,j)=>({id:'g'+j,fecha:rnd(3)?'2026-11-01':null,monto:rnd(4)?rnd(1000)/100:null,ubicacionId:rnd(3)?'r':'todas',categoria:rnd(5)?'general':'inventory'}));
 const input={sales,expenses,month:'2026-11',scope:rnd(2)?{locationId:'r'}:{},coverage:{coherent:rnd(10)!==0}},saved=structuredClone(input);
 assert.deepEqual(R.businessResult(input),O.businessResult(input),'history '+i);assert.deepEqual(input,saved);
 }
});
