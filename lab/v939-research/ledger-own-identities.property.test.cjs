'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('../../docs/core/ledger.js');
test('all beneficiary identifiers retain their own exact balance',()=>{
 for(const id of [...Object.getOwnPropertyNames(Object.prototype),'normal','a|b']){
 const v={id:'s',productoId:'p',ubicacionId:'r',fecha:'2026-11-29',cantidad:1,precioUnit:10,split:{montoComisionSocio:2,montoNetoDueno:8,personaId:id},promotoraId:id};
 const x=L.buildLedger({ventas:[v],ubicaciones:[{id:'r',promotoraId:id}]});
 assert.equal(x.errors.length,0);assert.equal(Object.hasOwn(x.balances.byPerson,id),true,id);
 assert.equal(x.balances.byPerson[id],200,id);
 assert.equal(JSON.parse(JSON.stringify(x.balances.byPerson))[id],200,id);
 assert.equal(Object.getPrototypeOf(x.balances.byPerson),Object.prototype);
 }
});
