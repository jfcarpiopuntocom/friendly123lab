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

test('allocation addressed to a replay alias is retained without duplicating the charge',()=>{
 const a=cargo('a','charge-1',false),b=cargo('b','charge-1',true);
 const p={id:'p',tipo:'cartera_abono',ts:1790000000001,datos:{clienteId:'syn',monto:10,opId:'p1'}};
 const alloc={id:'alloc',tipo:'cartera_aplicacion',ts:1790000000002,datos:{clienteId:'syn',abonoId:'p',cargoKey:'cargo:b',monto:10,accion:'aplicar',opId:'alloc-1'}};
 for(const records of [[a,b,p,alloc],[alloc,p,b,a]]){
 const before=JSON.stringify(records),out=R.calcularSaldo(records,'syn',[]);
 assert.equal(out.saldo,-25);assert.equal(out.movimientos.filter(m=>m.tipo==='cargo').length,1);
 assert.equal(out.movimientos.find(m=>m.tipo==='cargo').pendiente,25);
 assert.equal(out.conflictosAplicacion,0);assert.equal(JSON.stringify(records),before);
 }
});
test('same fact ID used by distinct manual charge opIds remains provisional',()=>{
 const out=R.calcularSaldo([cargo('same','x',false),cargo('same','y',true)],'syn',[]);
 assert.equal(out.saldo,-70);assert.ok(out.conflictosIdentidadExperimental>0);
});
