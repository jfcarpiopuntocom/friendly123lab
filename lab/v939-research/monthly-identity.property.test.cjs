'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const R=require('../../docs/core/business-read-model.js');
const old=new Function('module','globalThis',execFileSync('git',['show','a8840b6297588a1559322e6676fcb8aac698cfd2:docs/core/business-read-model.js'],{encoding:'utf8'})+';return module.exports;')({exports:{}},{});
const v={id:0,productoId:'p',fechaLocal:'2026-11-12',cantidad:1,precioUnit:10,costoUnit:2,noCommission:true};
const g={id:'e',fecha:'2026-11-12',monto:3};
const month='2026-11';
function check(r){
 assert.equal(r.rows.filter(x=>!x.returned).reduce((n,x)=>n+x.amountCents,0),r.salesCents);
 assert.equal(r.rows.reduce((n,x)=>n+x.amountCents,0),r.netCents);
 assert.equal(r.expenses.reduce((n,x)=>n+Math.round(x.monto*100),0),r.expensesCents);
}
test('monthly receipt identity: numeric zero duplicate rows must reconcile to shared totals',()=>{
 const r=R.monthly([v,{...v}],[],month);assert.equal(r.salesCents,1000);assert.equal(r.rows.length,1);check(r);
});
test('monthly expense identity: replay must not duplicate visible expenses',()=>{
 const r=R.monthly([], [g,{...g}],month);assert.equal(r.expensesCents,300);assert.equal(r.expenses.length,1);check(r);
});
function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
test('2000 monthly histories: receipt replays, absent IDs, returns and expense rows conserve displayed totals',()=>{
 const rnd=rng();
 for(let i=0;i<2000;i++){
 const sales=Array.from({length:1+rnd(15)},(_,j)=>({...v,id:j===0?0:'s'+j,precioUnit:(1+rnd(10000))/100,cantidad:1+rnd(4),devuelta:rnd(3)===0,fechaDevolucion:'2026-11-13'}));
 const expenses=Array.from({length:rnd(10)},(_,j)=>({...g,id:j===0?0:'e'+j,monto:(1+rnd(10000))/100}));
 if(rnd(2)){sales.push({...v,id:null},{...v,id:''});expenses.push({...g,id:null},{...g,id:''});}
 const replay=a=>a.flatMap(x=>x.id==null||x.id===''?[x]:rnd(2)?[x,{...x}]:[x]);
 const baseline=R.monthly(sales,expenses,month),result=R.monthly(replay(sales),replay(expenses),month);
 assert.deepEqual(result,baseline,'seed '+i);check(result);
 }
});
test('1000 ordinary histories: no receipt duplication preserves full report including invalid and undated evidence',()=>{
 const rnd=rng();
 for(let i=0;i<1000;i++){
 const sales=Array.from({length:rnd(20)},(_,j)=>({...v,id:'s'+j,fechaLocal:['2026-11-12','2026-10-01','invalid'][rnd(3)],precioUnit:[null,0,1.23,35][rnd(4)],devuelta:rnd(3)===0,fechaDevolucion:[null,'2026-11-13','2026-10-01'][rnd(3)]}));
 const expenses=Array.from({length:rnd(10)},(_,j)=>({...g,id:'e'+j,fecha:['2026-11-12','2026-10-01','invalid'][rnd(3)],monto:[null,0,1.23,35][rnd(4)]}));
 assert.deepEqual(R.monthly(sales,expenses,month),old.monthly(sales,expenses,month),'seed '+i);
 }
});
test('contradictory duplicate evidence remains unknown rather than counted or silently resolved',()=>{
 const r=R.monthly([v,{...v,precioUnit:12}],[g,{...g,monto:9}],month);
 assert.equal(r.salesCents,null);assert.equal(r.expensesCents,null);assert.equal(r.rows.length,0);assert.equal(r.expenses.length,0);
});
