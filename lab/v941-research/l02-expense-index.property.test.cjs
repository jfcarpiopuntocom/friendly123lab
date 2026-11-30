'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const RM=require('../../docs/core/business-read-model.js'),F=require('../../docs/core/finance-report.js');
const old=new Function('module','globalThis','require',cp.execFileSync('git',['show','dc32cd8d9e435fad1d7272c7797b6ec63481cc45:docs/core/finance-report.js'],{encoding:'utf8'})+';return module.exports')({exports:{}},{},()=>RM);
test('L02 expenses preserve full scoped projection across 5000 histories and both scope types',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<5000;i++){
 const sales=Array.from({length:rnd(20)},()=>({id:'s'+rnd(15),fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:10,noCommission:true,ubicacionId:'r'+rnd(5),eventoId:'e'+rnd(5)}));
 const expenses=Array.from({length:rnd(30)},()=>({id:rnd(5)?'g'+rnd(20):null,fecha:['2026-11-01','2026-10-01','bad'][rnd(3)],monto:rnd(100),ubicacionId:[null,'todas','r0','r1','r2','r3'][rnd(6)],eventoId:[null,'e0','e1','e2'][rnd(4)],categoria:rnd(5)?'general':'inventory',borrado:rnd(7)===0}));
 const input={sales,expenses,period:{from:'2026-11-01',to:'2026-11-30'}},before=structuredClone(input);
 for(const events of [false,true])assert.deepEqual(F.build(input,events),old.build(input,events),'history '+i+' '+events);
 assert.deepEqual(input,before);
 }
});
test('cross-scope conflict, general expense, anonymous expense and bounded adversarial fallback',()=>{
 const sales=Array.from({length:50},(_,i)=>({id:'s'+i,fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:10,noCommission:true,ubicacionId:'r'+i,eventoId:'e'+i}));
 const g={id:'g',fecha:'2026-11-01',monto:10,ubicacionId:'r0',eventoId:'e0'};
 for(const expenses of [[g,{...g,ubicacionId:'r1',eventoId:'e1',monto:20}],[g,{...g,ubicacionId:'todas',eventoId:null}],[{...g,id:null},{...g,id:null,ubicacionId:'todas',eventoId:null}],sales.map((v,i)=>({...g,ubicacionId:v.ubicacionId,eventoId:v.eventoId,monto:i}))]){
 const input={sales,expenses,period:{from:'2026-11-01',to:'2026-11-30'}};
 for(const events of [false,true])assert.deepEqual(F.build(input,events),old.build(input,events));
 }
});
