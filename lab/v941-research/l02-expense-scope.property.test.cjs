'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs');
const RM=require('../../docs/core/business-read-model.js');
const load=(s,r=RM)=>new Function('module','globalThis','require',s+';return module.exports')({exports:{}},{},()=>r);
const old=load(cp.execFileSync('git',['show','dc32cd8d9e435fad1d7272c7797b6ec63481cc45:docs/core/finance-report.js'],{encoding:'utf8'})),now=load(fs.readFileSync('docs/core/finance-report.js','utf8'));
const sale=(i,key='r'+i)=>({id:'s'+i,ubicacionId:key,eventoId:'e'+i,fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:5,noCommission:true});
const expense=(id,extra={})=>({id,ubicacionId:'r1',fecha:'2026-11-01',monto:2,...extra});
const period={from:'2026-11-01',to:'2026-11-30'};
test('L02 expense scope: 5000 histories, full projection parity for racks and events',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const dates=['2026-11-01','2026-10-01',null,'invalid','2026-11-30'],locs=['r1','r2','r3','todas','',null,0,2],evs=['e1','e2',null,'',2],money=[0,1,3.51,-2,null,'invalid',90071992547409.9];
 for(let i=0;i<5000;i++){
 const expenses=Array.from({length:rnd(30)},()=>({id:rnd(5)?'g'+rnd(8):null,ubicacionId:locs[rnd(locs.length)],eventoId:evs[rnd(evs.length)],eventKey:rnd(3)?undefined:'id:e'+rnd(3),fecha:dates[rnd(dates.length)],monto:money[rnd(money.length)],categoria:rnd(4)?'general':'inventory',borrado:rnd(8)===0}));
 if(expenses.length&&rnd(2))expenses.push({...expenses[0]});
 const input={sales:[sale(1),sale(2)],expenses,period,coverage:{expenses:rnd(10)!==0}},saved=structuredClone(input);
 for(const mode of [false,true])assert.deepEqual(now.build(input,mode),old.build(input,mode),'history '+i+' '+mode);
 assert.deepEqual(input,saved);
 }
});
test('L02 expense scope: conflicting general expense quarantines all scopes; direct conflict only affected scopes',()=>{
 const sales=[sale(1),sale(2),sale(3)],a=expense('g'),b=expense('g',{ubicacionId:'r2',monto:3});
 for(const expenses of [[a,b],[a,{...b,ubicacionId:'todas'}],[a,{...b,borrado:true}],[a,{...b,fecha:'2026-10-01'}]]){
 for(const ordered of [expenses,expenses.slice().reverse()]){
 const input={sales,expenses:ordered,period},r=now.build(input,false);
 assert.deepEqual(r,old.build(input,false));
 assert.equal(r[1].result.expensesCents,null);assert.equal(r[2].result.expensesCents,expenses[1].fecha==='2026-10-01'?0:null);
 assert.equal(r[3].result.expensesCents,expenses[1].ubicacionId==='todas'?null:0);
 }
 }
});
test('L02 expense scope: general expenses counted once per row and contradictory event aliases preserved',()=>{
 const sales=[sale(1),sale(2)],expenses=[expense('general',{ubicacionId:'todas'}),expense('r',{monto:3}),expense('e',{eventoId:'e1',eventKey:'id:e2',monto:4})];
 const input={sales,expenses,period};
 for(const mode of [false,true])assert.deepEqual(now.build(input,mode),old.build(input,mode));
 const r=now.build(input,false);assert.equal(r[0].result.expensesCents,900);assert.equal(r[1].result.expensesCents,900);assert.equal(r[2].result.expensesCents,200);
});
test('L02 expense scope: adversarial cross-scope expansion falls back instead of multiplying references',()=>{
 const sales=Array.from({length:40},(_,i)=>sale(i)),expenses=Array.from({length:40},(_,i)=>expense('collision',{ubicacionId:'r'+i,monto:i}));
 let calls=0,original=0;const proxy={...RM,businessResult(input){calls++;if(input.expenses===expenses)original++;return RM.businessResult(input)}};
 const p=load(fs.readFileSync('docs/core/finance-report.js','utf8'),proxy);
 const input={sales,expenses,period};assert.deepEqual(p.build(input,false),old.build(input,false));assert.equal(calls,41);assert.equal(original,41);
});
test('L02 expense scope: exactly 2N expense entries reach core for disjoint non-general expenses',()=>{
 const n=1000,sales=Array.from({length:100},(_,i)=>sale(i)),expenses=Array.from({length:n},(_,i)=>expense('g'+i,{ubicacionId:'r'+i%100}));
 let scanned=0;const proxy={...RM,businessResult(input){scanned+=(input.expenses||[]).length;return RM.businessResult(input)}};
 const p=load(fs.readFileSync('docs/core/finance-report.js','utf8'),proxy);
 const input={sales,expenses,period};assert.deepEqual(p.build(input,false),old.build(input,false));assert.equal(scanned,2*n,'must avoid full expense scan per scope');
});
