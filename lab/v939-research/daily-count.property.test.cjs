'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const R=require('../../docs/core/business-read-model.js');
const day='2026-11-29',prev='2026-11-28';
const sale={id:'same',fechaLocal:day,cantidad:1,precioUnit:10,costoUnit:2,noCommission:true};
const perm=(a,r)=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=r(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n}}
test('daily uncertainty and duplicate ID zero are not false count or false cash',()=>{
 const a=[sale,{...sale,fechaLocal:prev}];
 for(const records of [a,a.slice().reverse()])assert.deepEqual(R.daily(records,day),{entra:null,sale:null,gananciaHoy:null,ventasCount:null});
 const zero={...sale,id:0};assert.deepEqual(R.daily([zero,{...zero}],day),{entra:10,sale:2,gananciaHoy:8,ventasCount:1});
 assert.equal(R.daily([{...sale,fechaLocal:'invalid'}],day).ventasCount,null);
 assert.equal(R.daily([{...sale,fechaLocal:prev,devuelta:true,fechaDevolucion:day}],day).ventasCount,0);
 assert.equal(R.daily([{...sale,costoUnit:null}],day).ventasCount,1);
 assert.equal(R.daily([sale], 'invalid').ventasCount,null);
 assert.equal(R.daily([{...sale,id:null},{...sale,id:null}],day).ventasCount,2);
 assert.equal(R.daily([{...sale,id:''},{...sale,id:''}],day).ventasCount,2);
 assert.equal(R.daily([{...sale,fechaLocal:prev},{...sale,fechaLocal:prev,precioUnit:11}],day).ventasCount,0);
});
test('1000 generated histories: replay and permutation preserve daily count and amounts',()=>{
 const r=rng();
 for(let i=0;i<1000;i++){
 const list=Array.from({length:r(20)},(_,j)=>({...sale,id:String(j),fechaLocal:r(2)?day:prev,cantidad:1+r(5),precioUnit:r(100)/10,costoUnit:r(30)/10,devuelta:r(4)===0,fechaDevolucion:day,borrado:r(9)===0,anulada:r(9)===0}));
 const copies=list.flatMap(v=>r(2)?[v,{...v}]:[v]);const before=R.daily(list,day);
 assert.deepEqual(R.daily(perm(copies,r),day),before,'seed history '+i);
 const conflicting=[...copies,sale,{...sale,fechaLocal:prev}];assert.deepEqual(R.daily(perm(conflicting,r),day),R.daily(conflicting,day),'conflict '+i);assert.equal(R.daily(conflicting,day).ventasCount,null);
 }
});
test('2500 generated monthly histories retain all legacy fields after deleting overwritten arithmetic',()=>{
 const source=execFileSync('git',['show','9d45dd77b9530982e54fa27cb7ed85cabcc57cc3:docs/core/business-read-model.js'],{encoding:'utf8'});
 const old=new Function('module','globalThis',source+';return module.exports;')({exports:{}},{});
 const r=rng(),pick=a=>a[r(a.length)];
 for(let i=0;i<2500;i++){
 const sales=Array.from({length:r(30)},(_,j)=>({id:r(5)?String(j):null,fechaLocal:pick(['2026-10-01','2026-11-29','2026-10-31','invalid']),cantidad:pick([1,2,0,null]),precioUnit:pick([0,2.57,null,10]),costoUnit:pick([null,1,0]),devuelta:r(4)===0,fechaDevolucion:pick(['2026-10-15','2026-11-29',null]),noCommission:true}));
 const expenses=Array.from({length:r(8)},(_,j)=>({id:'e'+j,fecha:pick(['invalid','2026-10-01','2026-11-29']),monto:pick([0,2.57,null])}));
 assert.deepEqual(R.monthly(sales,expenses,'2026-10'),old.monthly(sales,expenses,'2026-10'),'monthly seed '+i);
 }
});
