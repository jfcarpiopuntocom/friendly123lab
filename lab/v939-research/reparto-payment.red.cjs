'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../../docs/core/payout-ledger.js');
const {browser}=require('../../test/helpers/browser.cjs');
function fixture(s,payee){return {sales:[s],locations:[{id:s.ubicacionId}],payouts:[],month:s.fecha.slice(0,7),locationId:s.ubicacionId,payeeId:payee,id:'payment',opId:'intention',amountCents:1000}}
function check(f){
 const before=R.balancesByPayee(f)[0];
 assert.equal(before.dueCents,2000);
 const plan=R.planPayout(f);assert.ok(plan.payout);assert.equal(R.validatePayoutRecord(plan.payout),null);
 const after=R.balancesByPayee({...f,payouts:[plan.payout]})[0];
 assert.equal(after.paidCents,1000,'one paid receipt must not be applied to both roles');
 assert.equal(after.dueCents,1000);
}
test('F12/F26: a single payout does not settle two roles of the same person',()=>{
 const s={id:'s',ubicacionId:'r',fecha:'2026-11-01',split:{montoComisionSocio:20,reparto:[{promotoraId:'p',monto:10},{promotoraId:'p',monto:10}]}};
 check(fixture(s,'p'));
});
test('F12/F26: actual sale API accepts same seller and assistant and must preserve partial debt',async()=>{
 const app=browser();
 const p=await app.request('/api/promotoras','POST',{nombre:'Lab Same Person',comisionBase:20});
 const rack=await app.request('/api/ubicaciones','POST',{nombre:'Lab Rack',tipo:'socio'});
 await app.request('/api/ubicaciones/'+rack.id,'PUT',{promotoraId:p.id});
 const prod=await app.request('/api/productos','POST',{nombre:'Lab Product',sku:'LAB-ROLE',barcode:'LAB-ROLE',precio:100,costo:0,stockInicial:5,ubicacionId:rack.id});
 const r=await app.request('/api/productos/'+prod.id+'/venta','POST',{cantidad:1,asistenteId:p.id,asistentePct:50});
 const backup=await app.request('/api/respaldo/exportar'),s=backup.ventas.find(x=>x.id===r.ventaId);
 assert.ok(s&&s.split);
 assert.equal(s.split.reparto.length,2);
 assert.ok(s.split.reparto.every(x=>x.promotoraId===p.id));
 check(fixture(s,p.id));
});
