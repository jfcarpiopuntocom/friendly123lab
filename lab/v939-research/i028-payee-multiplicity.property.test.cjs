const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const root=process.env.F123_I028_ROOT||path.resolve(__dirname,"../..");
const L=require(path.join(root,"docs/core/payout-ledger.js"));
const G=require(path.join(root,"docs/core/ledger.js"));
const {browser}=require(path.join(root,"test/helpers/browser.cjs"));
const v={id:"s",fecha:"2026-11-30",ubicacionId:"u",productoId:"p",precioUnit:100,cantidad:1,split:{reparto:[{promotoraId:"x",monto:10},{promotoraId:"x",monto:10}]}};
const rec=(amountCents=1000,kind="sale",sourceId="s",id="p",extra={})=>({id,opId:"op-"+id,status:"paid",payeeId:"x",locationId:"u",amountCents,method:"efectivo",items:[{kind,sourceId,payeeId:"x",amountCents}],...extra});
const totals=(input)=>{const x=L.balancesByPayee(input).find(x=>x.payeeId==="x");return [x.earnedCents,x.paidCents,x.dueCents]};
test("same beneficiary, partial receipt counted once and second payment possible",()=>{
 const p=rec();assert.equal(L.validatePayoutRecord(p),null);
 const input={sales:[v],payouts:[p]};
 assert.deepEqual(totals(input),[2000,1000,1000]);
 const n=L.planPayout({...input,payeeId:"x",locationId:"u",id:"p2",opId:"op2",amountCents:1000,method:"efectivo"});
 assert.equal(n.payout.amountCents,1000);
 assert.equal(L.validatePayoutRecord(n.payout),null);
 assert.deepEqual(totals({...input,payouts:[p,n.payout]}),[2000,2000,0]);
 const ledger=G.buildLedger({ventas:[v],payouts:[p]});
 assert.equal(ledger.balances.byPerson.x,1000);
 const sheet=G.productSheet({productId:"p",sales:[v],payouts:[p],ledger});
 assert.deepEqual(sheet.totals,{earnedCents:2000,paidCents:1000,dueCents:1000});
});
test("void and reversal recover only actual cash; legacy fully paid remains paid",()=>{
 const p=rec();
 assert.equal(totals({sales:[{...v,anulada:true}],payouts:[p]})[2],-1000);
 assert.deepEqual(totals({sales:[v],payouts:[p,rec(1000,"sale","s","r",{reversalOf:"p"})]}),[2000,0,2000]);
 assert.deepEqual(totals({sales:[{...v,liquidada:true}]}),[2000,2000,0]);
 assert.deepEqual(totals({sales:[{...v,liquidada:true}],payouts:[p]}),[2000,1000,1000]);
});
test("partial negative adjustment consumes credit once",()=>{
 const a={id:"a",fecha:"2026-11-30",ubicacionId:"u",reparto:[{promotoraId:"x",monto:-10},{promotoraId:"x",monto:-10}]};
 const positive={...v,id:"q",split:{reparto:[{promotoraId:"x",monto:30}]}};
 const p=rec(1000,"sale","q","p",{amountCents:1000,items:[{kind:"sale",sourceId:"q",payeeId:"x",amountCents:1500},{kind:"adjustment",sourceId:"a",payeeId:"x",amountCents:500,offset:true}]});
 assert.equal(L.validatePayoutRecord(p),null);
 const rows=L.buildObligations({sales:[positive],adjustments:[a],payouts:[p]});
 assert.equal(rows.filter(o=>o.kind==="adjustment").reduce((s,o)=>s+o.paidCents,0),500);
 assert.equal(rows.reduce((s,o)=>s+o.dueCents,0),0);
});
test("independent integer oracle, 3000 seeded homogeneous split histories",()=>{
 let state=12345789;const r=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state>>>8)%n};
 for(let i=0;i<3000;i++){
   const parts=Array.from({length:2+r(6)},()=>1+r(10000));
   const total=parts.reduce((s,x)=>s+BigInt(x),0n),paid=1+r(Number(total));
   const sale={...v,split:{reparto:parts.map(x=>({promotoraId:"x",monto:x/100}))}};
   const p=rec(paid);const input={sales:[sale],payouts:[p,p]};
   const expected=[Number(total),paid,Number(total-BigInt(paid))];
   assert.deepEqual(totals(input),expected,"seed step "+i);
   assert.deepEqual(totals({...input,sales:[{...sale,split:{reparto:[...sale.split.reparto].reverse()}}]}),expected);
 }
});
test("distinct payees and mixed-sign group retain legacy row shape",()=>{
 const sale={...v,split:{reparto:[{promotoraId:"x",monto:10},{promotoraId:"y",monto:7}]}};
 const rows=L.buildObligations({sales:[sale],payouts:[rec(300)]});
 assert.deepEqual(rows.map(o=>[o.payeeId,o.amountCents,o.paidCents,o.dueCents,o.order]),[["x",1000,300,700,"2026-11-30|0000"],["y",700,0,700,"2026-11-30|0001"]]);
 const mixed={...v,split:{reparto:[{promotoraId:"x",monto:10},{promotoraId:"x",monto:-5}]}};
 assert.deepEqual(L.buildObligations({sales:[mixed]}).map(o=>o.amountCents),[1000,-500]);
});
test("actual mock backend VM permits same seller and assistant, payment and replay",async()=>{
 const app=browser();app.OCAuth={rolActual:()=> "dueno"};
 const a=await app.request("/api/promotoras","POST",{nombre:"I028 synthetic",comisionBase:40});
 const u=await app.request("/api/ubicaciones","POST",{nombre:"I028 rack",tipo:"socio"});
 await app.request("/api/ubicaciones/"+u.id,"PUT",{promotoraId:a.id});
 const product=await app.request("/api/productos","POST",{nombre:"I028 product",sku:"I028",barcode:"I028",precio:100,costo:20,stockInicial:5,ubicacionId:u.id});
 const sale=await app.request("/api/productos/"+product.id+"/venta","POST",{cantidad:1,modoComision:"associate",promotoraId:a.id,asistenteId:a.id,asistentePct:50});
 const snapshot=await app.request("/api/respaldo/exportar");
 const fact=snapshot.ventas.find(x=>x.id===sale.ventaId);
 assert.ok(fact);assert.equal(fact.split.reparto.length,2);
 assert.ok(fact.split.reparto.every(x=>x.promotoraId===a.id));
 const amount=Math.round(fact.split.montoComisionSocio*100/2);
 const body={ubicacionId:u.id,payeeId:a.id,amountCents:amount,medioPago:"efectivo",opId:"i028-partial"};
 await app.request("/api/payouts","POST",body);
 await app.request("/api/payouts","POST",body);
 const after=await app.request("/api/respaldo/exportar");
 assert.equal(after.payouts.filter(p=>p.opId===body.opId).length,1);
 const row=(await app.request("/api/liquidaciones")).find(x=>x.ubicacionId===u.id);
 assert.equal(Math.round(row.stillDue*100),Math.round(fact.split.montoComisionSocio*100)-amount);
 assert.equal(after.ventas.find(x=>x.id===fact.id).liquidada,false);
 assert.deepEqual(after.ventas.find(x=>x.id===fact.id).split,fact.split);
});
