'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR);
const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
assert.ok(['bb11ca8f84d0064fa8ecea957c9430f37bc45d98','988e444bfad1b6875b79d930fee63653bea36c8b'].includes(sha),'unpinned product');
const read=f=>fs.readFileSync(path.join(root,'docs',f),'utf8');
const cartera=read('cartera.js'),plan=read('plan-pagos.js');
// Small experiment: reuse the canonical read projection rather than implement another deduper.
function candidateFor(src){
 const edits=[
 [".then(function (s) { return s.saldo; });",";"],
 ["    var hoy = aDia(ahora || Date.now());\n    return planActivo(clienteId, contexto)","    var hoy = aDia(ahora || Date.now());\n    var H = global.AMG && global.AMG.Hechos, C = global.AMG && global.AMG.Cartera;\n    if (!contexto && H && H.todos && C && C.saldoDesdeHechos) {\n      return H.todos().then(function(todos) {\n        return estadoDelPlan(clienteId, hoy, {todos:todos});\n      }).catch(function(e) { console.error('plan-pagos: no se pudieron leer los hechos',e); return {hayPlan:false,estado:'sin_plan'}; });\n    }\n    return planActivo(clienteId, contexto)"],
 ["return saldoActual(clienteId, contexto).then(function (saldo) {","return saldoActual(clienteId, contexto).then(function (cartera) {\n        var saldo = cartera ? cartera.saldo : null;"],
 [`        return hechosDe(clienteId, contexto).then(function (hs) {
        var abonado = hs.filter(function (h) {
          return h.tipo === "cartera_abono" && fechaDe(h) >= plan.creadoEn;
        }).reduce(function (a, h) { return a + (Number(_d(h).monto) || 0); }, 0);`,`        var lecturaAbonos = cartera && Array.isArray(cartera.movimientos)
          ? Promise.resolve(cartera.movimientos.filter(function (m) {
              return m.tipo === "abono" && Number(m.fecha) >= plan.creadoEn;
            }).reduce(function (a, m) { return a + Math.round(m.monto * 100); }, 0) / 100)
          : hechosDe(clienteId, contexto).then(function (hs) {
              return hs.filter(function (h) {
                return h.tipo === "cartera_abono" && fechaDe(h) >= plan.creadoEn;
              }).reduce(function (a, h) { return a + (Number(_d(h).monto) || 0); }, 0);
            });
        return lecturaAbonos.then(function (abonado) {`]];
 for(const [from,to] of edits){assert.equal(src.split(from).length,2,'anchor drift: '+from);src=src.replace(from,to);}
 return src;
}
const candidate=candidateFor(plan);
const t=Date.UTC(2026,11,1,12),now=Date.UTC(2026,11,3,12);
const fact=(id,tipo,datos,ts=t)=>({id,tipo,ts,datos});
const charge=fact('charge','cartera_cargo',{clienteId:'c1',monto:35,motivo:'Fiado'},t-1000);
const schedule=fact('plan','plan_pago_creado',{clienteId:'c1',montoTotal:35,numCuotas:1,montoCuota:35,primerVencimiento:'2026-12-02T12:00:00Z',frecuencia:'mensual'});
const payment=(id,opId,monto=10,nested=false,ts=t+1000,clienteId='c1')=>{
 const d={clienteId,monto,motivo:'Abono',opId};
 return fact(id,'cartera_abono',nested?{payload:d}:d,ts);
};
const a=payment('a-2','customer-payment:synthetic001'),b=payment('b-2','customer-payment:synthetic001');
const different=payment('b-2','customer-payment:synthetic002',10,true);
async function probe(src,hs,{batch=false}={}){
 let reads=0,checks=0;
 const window={AMG:{Hechos:{todos:async()=>{reads++;return hs;},verificarCadenas:async()=>{checks++;return {ok:true};}}}};
 const ctx={window,console,Date};vm.runInNewContext(cartera,ctx);vm.runInNewContext(src,ctx);
 const P=window.AMG.PlanPagos,C=window.AMG.Cartera;
 const status=batch?(await P.estadosDePlanes(['c1'],now))[0]:await P.estadoDelPlan('c1',now);
 return {status,reads,checks,saldo:C.calcularSaldo(hs,'c1',[]).saldo};
}
test('exact-source RED: replay overstates plan while distinct flat/nested payments understate it',async()=>{
 for(const [pays,paid,saldo] of [[[a,b],20,-25],[[a,different],10,-15]]){
  const r=await probe(plan,[charge,schedule,...pays]);assert.equal(r.saldo,saldo);assert.equal(r.status.abonadoDesdeElPlan,paid);assert.equal(r.reads,3);
 }
});
test('candidate GREEN: shared projection, same or distinct opId, independent expected cents and one snapshot',async()=>{
 const cases=[
  [[a],10,-25],[[a,b],10,-25],[[a,different],20,-15],
  [[a,payment('b-2','customer-payment:synthetic002')],20,-15],
  [[a,payment('other','customer-payment:synthetic003',10,false,t+1000,'c2')],10,-25],
  [[payment('early','customer-payment:early0001',5,false,t-100),a],10,-20],
  [[payment('one','customer-payment:cent0001',0.1),payment('two','customer-payment:cent0002',0.2)],0.3,-34.7]
 ];
 for(const [pays,paid,saldo] of cases)for(const reverse of [false,true])for(const batch of [false,true]){
  const hs=[charge,schedule,...pays];if(reverse)hs.reverse();
  const before=JSON.stringify(hs),r=await probe(candidate,hs,{batch});
  assert.equal(r.saldo,saldo);assert.equal(r.status.abonadoDesdeElPlan,paid);assert.equal(r.status.diferencia,Math.round((paid-35)*100)/100);
  assert.equal(r.reads,1);assert.equal(r.checks,1);assert.equal(JSON.stringify(hs),before);
 }
});
test('preserve approved fulfilled and no-plan behavior',async()=>{
 const r=await probe(candidate,[charge,schedule,payment('full','customer-payment:full0001',35)]);
 assert.equal(r.status.estado,'cumplido');assert.equal(r.status.proximoVencimiento,null);
 const none=await probe(candidate,[charge,a]);assert.equal(none.status.hayPlan,false);
});
test('preserve the existing final-installment rounding contract on each pinned base',async()=>{
 const p={...schedule,datos:{...schedule.datos,montoTotal:10,numCuotas:3,montoCuota:3.33,primerVencimiento:'2026-09-02T12:00:00Z'}};
 const hs=[charge,p,a],base=await probe(plan,hs),fixed=await probe(candidate,hs);
 assert.equal(fixed.status.esperadoAHoy,base.status.esperadoAHoy);
 assert.equal(fixed.status.esperadoAHoy,sha==='988e444bfad1b6875b79d930fee63653bea36c8b'?10:9.99);
});
// Export only the test transform for a subsequent native Workshop gate.
module.exports={candidateFor};
// Scope: valid timestamped facts; existing conflict/provisional UI and alias pairs straddling
// plan creation remain separate gates. No persisted data changed and no deployment.
