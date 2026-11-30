// Generalizes regression examples in test/business-read-model.test.js.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../../docs/core/business-read-model.js');
test('500 deterministic histories: cents, duplicate IDs, unknown cost, return day',()=>{
  for(let i=1;i<=500;i++){
    const q=1+i%20,p=1+(i*73)%10000,c=(i*29)%10000;
    const v={id:'s'+i,fecha:'2026-10-13',cantidad:q,precioUnit:p/100,costoUnit:c/100};
    const d=R.daily([v],'2026-10-13');
    assert.equal(Math.round(d.entra*100),p*q);
    assert.equal(Math.round(d.sale*100),c*q);
    assert.deepEqual(R.daily([v,v,v],'2026-10-13'),d);
    const absent=R.daily([{...v,costoUnit:null}],'2026-10-13');
    assert.equal(absent.sale,null);
    assert.equal(absent.gananciaHoy,null);
    const ret={...v,devuelta:true,fechaDevolucion:'2026-10-14'};
    const d1=R.daily([ret],'2026-10-13'),d2=R.daily([ret],'2026-10-14');
    assert.equal(Math.round(d1.entra*100),p*q);
    assert.equal(Math.round(d2.entra*100),-p*q);
    assert.equal(Math.round(d2.gananciaHoy*100),-(p-c)*q);
  }
});
