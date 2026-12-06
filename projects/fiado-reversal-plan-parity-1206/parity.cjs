'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function transform(src){
 const from='if (m.tipo !== "abono") return false;';
 assert.equal(src.split(from).length,2,'projection anchor drift');
 return src.replace(from,'if (m.tipo !== "abono" || m.revertido === true) return false;');
}
module.exports={transform};
if(require.main===module){
 const root=path.resolve(process.env.PRODUCT_DIR),src=fs.readFileSync(path.join(root,'docs/plan-pagos.js'),'utf8');
 const cartera=fs.readFileSync(path.join(root,'docs/cartera.js'),'utf8');
 const t=Date.UTC(2026,11,1,12),now=Date.UTC(2026,11,4,12);
 const fact=(id,tipo,datos,ts)=>({id,tipo,datos,ts});
 const base=[fact('c','cartera_cargo',{clienteId:'c1',monto:50},t-1000),fact('plan','plan_pago_creado',{clienteId:'c1',montoTotal:50,numCuotas:5,montoCuota:10,primerVencimiento:'2026-12-02T12:00:00Z',frecuencia:'mensual'},t)];
 const payment=(id,monto,ts)=>fact(id,'cartera_abono',{clienteId:'c1',monto,opId:'payment:'+id},ts);
 const reversal=(id,p,monto,ts)=>fact(id,'cartera_reverso_abono',{clienteId:'c1',abonoId:p,monto,opId:'reversal:'+id,motivo:'Synthetic correction'},ts);
 async function run(code,hs,batch=false){
  const before=JSON.stringify(hs),window={AMG:{Hechos:{todos:async()=>hs,verificarCadenas:async()=>({ok:true}),verificarCadena:async()=>({ok:true})}}};
  const ctx={window,console,Date};vm.runInNewContext(cartera,ctx);vm.runInNewContext(code,ctx);
  const C=window.AMG.Cartera,P=window.AMG.PlanPagos;
  const c=C.calcularSaldo(hs,'c1',[]);
  const s=batch?(await P.estadosDePlanes(['c1'],now))[0]:await P.estadoDelPlan('c1',now);
  assert.equal(JSON.stringify(hs),before);
  return {c,s};
 }
 test('RED exact #163: reversed payment remains counted in plan',async()=>{
  const {c,s}=await run(src,[...base,payment('p',20,t+1000),reversal('r','p',20,t+2000)]);
  assert.equal(c.saldo,-50);assert.equal(s.abonadoDesdeElPlan,20);assert.equal(s.estado,'adelantado');
 });
 test('GREEN: full reversal removes original payment from plan without modifying facts',async()=>{
  const p=payment('p',20,t+1000),r=reversal('r','p',20,t+2000),q=payment('q',5,t+3000);
  for(const [hs,saldo,paid,estado] of [[[], -50,0,'atrasado'],[[p],-30,20,'adelantado'],[[p,r],-50,0,'atrasado'],[[p,r,q],-45,5,'atrasado'],[[p,r,{...r,id:'r-copy'}],-50,0,'atrasado']]){
   for(const reverse of [false,true])for(const batch of [false,true]){
    const facts=[...base,...hs];if(reverse)facts.reverse();
    const {c,s}=await run(transform(src),facts,batch);
    assert.equal(c.saldo,saldo);assert.equal(s.abonadoDesdeElPlan,paid);assert.equal(s.estado,estado);
   }
  }
 });
}
