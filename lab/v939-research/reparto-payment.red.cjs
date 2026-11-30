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

function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
test('3000 generated same-beneficiary sale splits preserve partial cash and replay',()=>{
 const r=rng();
 for(let i=0;i<3000;i++){
  const c1=1+r(10000),c2=1+r(10000),amount=1+r(c1+c2),s={id:'s',ubicacionId:'r',fecha:'2026-11-01',split:{montoComisionSocio:(c1+c2)/100,reparto:[{rol:'vendedor',promotoraId:'p',monto:c1/100},{rol:'asistente',promotoraId:'p',monto:c2/100}]}};
  const f={...fixture(s,'p'),amountCents:amount},before=JSON.stringify(f);
  const plan=R.planPayout(f);assert.ok(plan.payout);assert.equal(R.validatePayoutRecord(plan.payout),null);
  const a=R.balancesByPayee({...f,payouts:[plan.payout]})[0];
  assert.equal(a.earnedCents,c1+c2);assert.equal(a.paidCents,amount);assert.equal(a.dueCents,c1+c2-amount);
  assert.deepEqual(R.balancesByPayee({...f,payouts:[plan.payout,plan.payout]})[0],a);
  assert.equal(JSON.stringify(f),before);
  const reversal={...plan.payout,id:'reverse',opId:'reverse-op',reversalOf:plan.payout.id};
  const b=R.balancesByPayee({...f,payouts:[plan.payout,reversal]})[0];
  assert.equal(b.paidCents,0);assert.equal(b.dueCents,c1+c2);
 }
});
test('same-beneficiary sale paid and voided produces one recovery of cash actually paid',()=>{
 const s={id:'s',ubicacionId:'r',fecha:'2026-11-01',split:{montoComisionSocio:20,reparto:[{promotoraId:'p',monto:10},{promotoraId:'p',monto:10}]}};
 const f=fixture(s,'p'),p=R.planPayout(f).payout;
 const obs=R.buildObligations({...f,sales:[{...s,anulada:true,anuladaEn:'2026-11-02'}],payouts:[p]});
 assert.equal(obs.length,1);assert.equal(obs[0].kind,'void');assert.equal(obs[0].dueCents,-1000);
});
test('homogeneous negative adjustment split consumes only one credit',()=>{
 const s={id:'s',ubicacionId:'r',fecha:'2026-11-01',split:{montoComisionSocio:30},promotoraId:'p'};
 const f={...fixture(s,'p'),adjustments:[{id:'adjustment',ventaId:'s',ubicacionId:'r',fecha:'2026-11-02',reparto:[{promotoraId:'p',monto:-2},{promotoraId:'p',monto:-3}]}]};
 const plan=R.planPayout(f);assert.ok(plan.payout);assert.equal(R.validatePayoutRecord(plan.payout),null);
 const a=R.balancesByPayee({...f,payouts:[plan.payout]})[0];assert.equal(a.dueCents,1500);
 assert.ok(a.obligations.find(x=>x.kind==='adjustment').dueCents===0,'signed zero represents no outstanding credit');
});
