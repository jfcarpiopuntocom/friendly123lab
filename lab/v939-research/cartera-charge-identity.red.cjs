'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const R=new Function('window',fs.readFileSync('docs/cartera.js','utf8')+';return window.AMG.Cartera;')({});
function cargo(id,op,nested,amount=35){
 const d={clienteId:'syn',monto:amount,motivo:'manual',opId:op};
 return {id,tipo:'cartera_cargo',ts:1790000000000,datos:nested?{payload:d}:d};
}
test('independent manual charge opIds never collapse across legacy encodings',()=>{
 for(const n of [1,2,35,99.99])for(const pair of [[false,true],[true,false],[false,false],[true,true]]){
  const h=[cargo('a','charge-1',pair[0],n),cargo('b','charge-2',pair[1],n)];
  assert.equal(R.calcularSaldo(h,'syn',[]).saldo,-Math.round(n*200)/100,'independent charge opIds');
 }
});
test('replayed manual charge opId counts once, irrespective of receipt IDs or encoding',()=>{
 for(const n of [1,2,35,99.99])for(const pair of [[false,true],[true,false],[false,false],[true,true]]){
  const h=[cargo('a','charge-1',pair[0],n),cargo('b','charge-1',pair[1],n)];
  assert.equal(R.calcularSaldo(h,'syn',[]).saldo,-n,'replayed charge opId');
 }
});
