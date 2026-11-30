const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
const {performance} = require("node:perf_hooks");
function load(file) {
  const p = require(path.join(path.dirname(file),"payout-ledger.js"));
  const original = p.buildObligations;
  let calls = 0;
  p.buildObligations = (...args) => { calls++; return original(...args); };
  return {ledger:require(file), validate:p.validatePayoutRecord, reset(){calls=0;}, calls(){return calls;}};
}
const base=load(path.resolve(process.env.F123_BASE_LEDGER));
const next=load(path.resolve(__dirname,"../../docs/core/ledger.js"));
let seed=918273;
function r(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;}
const v0={productoId:"p",ubicacionId:"u0",precioUnit:10,cantidad:1,fecha:"2026-11-30"};
function fixture(n,l){
  const ubicaciones=Array.from({length:l},(_,j)=>({id:"u"+j,promotoraId:"x"+j}));
  const ventas=Array.from({length:n},(_,j)=>({...v0,id:"s"+j,ubicacionId:"u"+(j%Math.max(l,1)),split:{reparto:[{promotoraId:"x",monto:2},{promotoraId:"y",monto:1}]} }));
  return {ubicaciones,ventas};
}
function freeze(x){if(x&&typeof x==="object"&&!Object.isFrozen(x)){Object.freeze(x);Object.values(x).forEach(freeze);}return x;}
function receipt(id,opId,sourceId,amountCents,reversalOf){
  return {id,opId,status:"paid",amountCents,payeeId:"x",locationId:"u0",paidAt:"2026-11-30",method:"efectivo",items:[{kind:"sale",sourceId,payeeId:"x",amountCents}],...(reversalOf?{reversalOf}:{})};
}
test("original split, signed reversal and paid legacy remain intact",()=>{
  const x=freeze({ventas:[{...v0,id:"s",split:{reparto:[{promotoraId:"x",monto:2},{promotoraId:"y",monto:1}]},anulada:true,anuladaEn:"2026-12-01",liquidada:true}]});
  const y=next.ledger.buildLedger(x);
  assert.deepEqual(y,base.ledger.buildLedger(x));
  const orig=y.entries.find(e=>e.id==="venta:s"), rev=y.entries.find(e=>e.id==="venta:s:rev");
  assert.deepEqual(orig.lines.filter(l=>l.account==="2000").map(l=>[l.personId,l.creditCents]),[["x",200],["y",100]]);
  assert.deepEqual(rev.lines.filter(l=>l.account==="2000").map(l=>[l.personId,l.debitCents]),[["x",200],["y",100]]);
  assert.equal(y.entries.filter(e=>e.factKind==="pago-legacy").length,2);
});
test("4000 differential histories, including payouts, adjustments, duplicates and fallback",()=>{
  for(let i=0;i<4000;i++){
    let {ventas,ubicaciones}=fixture(r(20),r(10));
    ventas=ventas.map(v=>({...v,id:r(19)?v.id:(r(2)?0:""),ubicacionId:r(10)?v.ubicacionId:undefined,
      split:r(4)?(r(2)?{reparto:[{promotoraId:r(2)?"x":"__proto__",monto:(r(200)-100)/100},null,{promotoraId:"y",monto:r(200)/100}]}:{montoComisionSocio:r(200)/100}):null,
      anulada:!r(5),devuelta:!r(6),liquidada:!!r(2),direccionComision:r(2)?"asociadoPaga":"casaPaga",precioUnit:(r(1000)-100)/100,
      impuesto:r(3)?null:{monto:r(500)/100,modo:r(2)?"incluido":"agregado"}}));
    if(!r(3))ubicaciones.push({id:undefined,promotoraId:"legacy"});
    if(ubicaciones.length&&!r(3))ubicaciones.push({...ubicaciones[0],promotoraId:"last"});
    if(ventas.length&&!r(3))ventas.push({...ventas[0]});
    const ajustes=ventas.filter(v=>v.id&&v.devuelta).map((v,j)=>({id:"a"+j,ventaId:v.id,tipo:"devolucion",fecha:"2026-12-01",ubicacionId:v.ubicacionId,reparto:[{promotoraId:"x",monto:-1}]}));
    const paid=ventas.find(v=>typeof v.id==="string"&&v.id);
    let payouts=[],payoutConflicts=[];
    if(paid&&r(2)){const a=receipt("pay","op",paid.id,20);payouts=[a];if(r(2))payouts.push(receipt("rev","oprev",paid.id,20,"pay"));
      if(!r(3))payouts.push({...a});for(const p of payouts)assert.equal(next.validate(p),null);if(!r(4))payoutConflicts=[{records:[{...a,amountCents:30,items:[{...a.items[0],amountCents:30}]}]}];}
    const inp=freeze({ventas,ubicaciones,ajustes,payouts,payoutConflicts,gastos:[{id:"g",monto:3,fecha:v0.fecha}]});
    assert.deepEqual(next.ledger.buildLedger(inp),base.ledger.buildLedger(inp),"seed step "+i);
  }
});
test("causal projection count: one batch plus two existing settlement passes",()=>{
  const x=fixture(200,30);
  base.reset();next.reset();
  assert.deepEqual(next.ledger.buildLedger(x),base.ledger.buildLedger(x));
  assert.equal(base.calls(),202);
  assert.equal(next.calls(),3);
  for (const [n, expected] of [[255,3],[256,3],[257,4],[600,5]]) {
    const large = fixture(n,30);
    base.reset();next.reset();
    assert.deepEqual(next.ledger.buildLedger(large),base.ledger.buildLedger(large));
    assert.equal(base.calls(),n+2);
    assert.equal(next.calls(),expected);
  }
  const own=fixture(600,30);own.ventas.forEach(v=>delete v.split);
  base.reset();next.reset();
  assert.deepEqual(next.ledger.buildLedger(own),base.ledger.buildLedger(own));
  assert.equal(base.calls(),2);
  assert.equal(next.calls(),2);
});
test("paired benchmark, identical output, 7 measured pairs after 2 warmups",()=>{
  const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
  for(const [n,l] of [[100,1],[5000,1],[5000,100],[10000,500]]){
    const x=fixture(n,l);base.reset();next.reset();
    assert.deepEqual(next.ledger.buildLedger(x),base.ledger.buildLedger(x));
    const calls=[base.calls(),next.calls()];
    const a=[],b=[];
    for(let i=0;i<9;i++)for(const [o,t] of i%2?[[next,b],[base,a]]:[[base,a],[next,b]]){
      const start=performance.now();o.ledger.buildLedger(x);if(i>=2)t.push(performance.now()-start);
    }
    console.log("I027",JSON.stringify({n,l,calls,base:a,next:b,median:[median(a),median(b)],speedup:median(a)/median(b)}));
  }
});
