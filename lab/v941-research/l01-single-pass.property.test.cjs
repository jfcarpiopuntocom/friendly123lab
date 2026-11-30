'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const load=s=>new Function('window',s+';return window.AMG.Cartera;')({});
const before=load(cp.execFileSync('git',['show','7f24a556b81878b08763e886982796093460e908:docs/cartera.js'],{encoding:'utf8'})),after=load(fs.readFileSync('docs/cartera.js','utf8'));
test('L01 single-pass legacy partition preserves full projection and multiplicities',()=>{
 let x=941;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<4000;i++){
 const facts=Array.from({length:rnd(65)},(_,j)=>{const g=rnd(10),p={clienteId:'syn',monto:1+g,motivo:'g'+g};return {id:'h'+j,tipo:rnd(2)?'cartera_cargo':'cartera_abono',ts:g*2001,datos:rnd(2)?p:{payload:p}}});
 const saved=structuredClone(facts);assert.deepEqual(after.calcularSaldo(facts,'syn',[]),before.calcularSaldo(facts,'syn',[]),'seed '+i);assert.deepEqual(facts,saved);
 }
});
test('L01 mixed legacy group retains greater multiplicity and nested tie winner',()=>{
 for(let an=0;an<=16;an++)for(let pl=0;pl<=16;pl++){
 const p={clienteId:'syn',monto:2,motivo:'same'};
 const facts=Array.from({length:an+pl},(_,i)=>({id:'h'+i,tipo:'cartera_cargo',ts:1,datos:i<an?{payload:p}:p}));
 const v=after.calcularSaldo(facts,'syn',[]);
 assert.equal(v.saldo,-2*Math.max(an,pl)||0);assert.deepEqual(v,before.calcularSaldo(facts,'syn',[]));
 }
});
