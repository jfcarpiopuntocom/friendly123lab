// I-025 / F12 / F26: exact replay and projection identity.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const L = require(process.env.F123_LEDGER_MODULE || path.resolve(__dirname,"../../docs/core/ledger.js"));
const sale = {id:"s",productoId:"p",ubicacionId:"l",precioUnit:10,cantidad:1,fecha:"2026-11-30",split:{reparto:[{promotoraId:"x",monto:2}]}};
function project(sales, productId="p"){
  const ledger=L.buildLedger({ventas:sales});
  return {ledger,sheet:L.productSheet({productId,sales,ledger})};
}
test("exact replay cannot duplicate units, gross or commission",()=>{
  const x=project([sale,{...sale}]);
  assert.equal(x.sheet.units,1);
  assert.equal(x.sheet.grossCents,1000);
  assert.equal(x.sheet.totals.earnedCents,200);
  assert.equal(x.sheet.people[0].bySale.length,1);
});
test("a sale ID ending in :rev is not a reversal; legacy payment remains paid",()=>{
  const x=project([{...sale,id:"s:rev",liquidada:true}]);
  assert.equal(x.sheet.totals.paidCents,200);
  assert.equal(x.sheet.totals.dueCents,0);
  const rev=project([{...sale,id:"s:rev",liquidada:true,anulada:true,anuladaEn:"2026-12-01"}]);
  assert.equal(rev.sheet.totals.earnedCents,0);
  assert.equal(rev.sheet.totals.paidCents,200);
  assert.equal(rev.sheet.totals.dueCents,-200);
});
test("an anonymous fact cannot hide a real ID matching the old sentinel",()=>{
  const id="\u0000sin-id-0";
  const x=project([{...sale,id:""},{...sale,id}]);
  assert.ok(x.ledger.entries.some(e=>e.factKind==="venta"&&e.factId===id));
  assert.equal(x.ledger.errors.filter(e=>e.motivo==="hecho sin id").length,1);
});
test("conflicting product copies use the existing book representative before filtering",()=>{
  const sales=[sale,{...sale,productoId:"q"}];
  for(const input of [sales,[...sales].reverse()]){
    const p=project(input,"p"),q=project(input,"q");
    assert.equal(p.sheet.units+q.sheet.units,1);
    assert.equal(p.sheet.grossCents+q.sheet.grossCents,1000);
    assert.equal(p.sheet.totals.earnedCents+q.sheet.totals.earnedCents,200);
  }
});
test("3000 seeded histories: exact replay invariance and economic marginal permutation invariance",()=>{
  let rng=123456789;
  function r(n){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return (rng>>>8)%n;}
  for(let i=0;i<3000;i++){
    const sales=Array.from({length:1+r(12)},(_,j)=>({...sale,id:"s"+j,productoId:r(3)?"p":"q",cantidad:1+r(5),precioUnit:(1+r(900))/100,liquidada:!!r(2),anulada:!r(5),split:{reparto:[{promotoraId:"x"+r(3),monto:r(30)/100}]}}));
    const one=project(sales);
    const copies=sales.flatMap(s=>Array.from({length:1+r(4)},()=>({...s})));
    assert.deepEqual(project(copies),one,"replay "+i);
    const z=project([...copies].reverse()).sheet;
    assert.deepEqual(z.totals,one.sheet.totals,"totals "+i);
    for(const k of ["units","grossCents","returnsCents"])assert.equal(z[k],one.sheet[k],k+" "+i);
  }
});
