'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const load=s=>new Function('window',s+';return window.AMG.Cartera;')({});
const old=load(execFileSync('git',['show','86c387228d19d231de6bf0ba5c5626efb15077b7:docs/cartera.js'],{encoding:'utf8'}));
const R=load(require('fs').readFileSync('docs/cartera.js','utf8'));
const sale=(id,parent,anulada,precio=10)=>({id,clienteId:'syn',fecha:'2026-11-25',cantidad:1,precioUnit:precio,anulada,restauracionDe:parent,info:{formaPago:'fiado',fiadoAtomico:true}});
const chain=n=>Array.from({length:n},(_,i)=>sale('s'+i,i?'s'+(i-1):undefined,i<n-1));
function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
test('historical undo debt: 2000 generated graphs preserve full projection and immutable input',()=>{
 const r=rng();
 for(let i=0;i<2000;i++){
  const n=1+r(50),sales=Array.from({length:n},(_,j)=>({...sale('s'+j,r(3)===0?'s'+r(n):undefined,r(2)===0,1+r(50)),clienteId:r(7)?'syn':'other',devuelta:r(8)===0}));
  const facts=Array.from({length:r(n)},(_,j)=>({id:'f'+j,tipo:r(3)?'cartera_cargo':'cartera_abono',ts:j,datos:{clienteId:'syn',monto:1+r(50),ventaId:'s'+r(n),opId:'o'+j}}));
  const before=JSON.stringify([facts,sales]);
  assert.deepEqual(R.calcularSaldo(facts,'syn',sales),old.calcularSaldo(facts,'syn',sales),'seed '+i);
  assert.equal(JSON.stringify([facts,sales]),before);
 }
});
test('inherited property names are ordinary restoration IDs, not visited nodes',()=>{
 for(const id of Object.getOwnPropertyNames(Object.prototype)){
  if(id==='__proto__'){} // valid ordinary string identity as well
  const facts=[{id:'c',tipo:'cartera_cargo',ts:1,datos:{clienteId:'syn',monto:10,ventaId:id}}];
  const sales=[sale(id,undefined,true),sale('active',id,false,17)];
  sales.forEach(v=>v.info.fiadoAtomico=false);
  assert.equal(R.calcularSaldo(facts,'syn',sales).saldo,-17,id);
 }
});
test('12000 undo links preserve exactly one effective debt without recursion overflow',()=>{
 const sales=chain(12000);
 const out=R.calcularSaldo([],'syn',sales);
 assert.equal(out.saldo,-10);
 assert.equal(out.conflictosIdentidadExperimental,0);
 assert.equal(out.movimientos.length,1);
 assert.equal(out.movimientos[0].ventaId,'s11999');
});
test('historical partial payment on restored sale follows effective price without duplicate debt',()=>{
 const r=rng();
 for(let i=0;i<500;i++){
  const price=1+r(1000),payment=1+r(price),n=2+r(30),sales=chain(n);
  sales[n-1].precioUnit=price;
  const facts=[{id:'c',tipo:'cartera_cargo',ts:1,datos:{clienteId:'syn',monto:10,ventaId:'s0',opId:'sale'}},{id:'p',tipo:'cartera_abono',ts:2,datos:{clienteId:'syn',monto:payment,opId:'pay'}}];
  const result=R.calcularSaldo(facts,'syn',sales);
  assert.equal(result.saldo,payment-price);
  assert.equal(result.movimientos.filter(m=>m.tipo==='cargo').length,1);
  assert.equal(result.conflictosIdentidadExperimental,0);
 }
});
