'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'e45f6c7cb44ae4a24f67cdad5c8b5e9c9888e899');
const LG=require(path.join(root,'docs/core/ledger.js'));
const RM=require(path.join(root,'docs/core/business-read-model.js'));
const sale={id:'synthetic-sale',precioUnit:50,cantidad:1,fiado:true,fecha:'2026-12-05',noCommission:true};
const pay={id:'synthetic-pay',opId:'synthetic-pay',clienteId:'c1',tipo:'abono',monto:20,fecha:'2026-12-05'};
const rev={id:'synthetic-rev',opId:'synthetic-rev',clienteId:'c1',tipo:'reverso_abono',abonoId:pay.id,monto:20,fecha:'2026-12-06'};
test('RED witness: v966 accounting consumer has no reversal entry',()=>{
 const book=LG.buildLedger({ventas:[sale],cartera:[pay,rev]});
 assert.equal(book.balances.accounts['1000'].balanceCents,2000);
 assert.equal(book.balances.accounts['1100'].balanceCents,3000);
 assert.equal(book.errors.length,1);assert.match(book.errors[0].motivo,/reverso_abono/);
 // Target for a validated complete reversal is 0 cash and 5000 receivable,
 // preserving original payment and posting an opposite entry at reversal date.
});
const dash=fs.readFileSync(path.join(root,'src/dashboard/dashboard-main.js'),'utf8');
const start=dash.indexOf('function resumenFinancieroMesDashboard()'),end=dash.indexOf('function pintarHubFinanzas',start);
assert.ok(start>=0&&end>start);
const raw=(r)=>({id:r.id,tipo:'cartera_'+r.tipo,ts:Date.parse(r.fecha+'T17:00:00Z'),datos:{clienteId:r.clienteId,opId:r.opId,monto:r.monto,...(r.abonoId?{abonoId:r.abonoId}:{})}});
function readDashboard(facts,now='2026-12-06T17:00:00Z'){
 const c={datos:{ventas:[],gastos:[],ajustesComision:[],hechosFinancieros:facts,cobertura:{ventas:true,gastos:true,ajustesComision:true,finanzasCoherentes:true,hechosFinancieros:true}},window:{OCBusinessReadModel:RM,OCSalesAudit:{dayOf:()=>{throw Error('unexpected sale');}}},Date:class extends Date{constructor(v){super(v===undefined?now:v);}}};
 vm.createContext(c);vm.runInContext(dash.slice(start,end),c);return vm.runInContext('resumenFinancieroMesDashboard()',c);
}
test('RED witness: Dashboard counts payment even when full reversal fact is present',()=>{
 const facts=[raw(pay),raw(rev)],before=JSON.stringify(facts);
 assert.equal(readDashboard([facts[0]]).recibidoMes,20);
 assert.equal(readDashboard(facts).recibidoMes,20);
 assert.equal(readDashboard(facts.slice().reverse()).recibidoMes,20);
 assert.equal(JSON.stringify(facts),before);
});
test('RED witness: distinct reversal month has no opposite amount in current projection',()=>{
 const p=raw({...pay,fecha:'2026-11-30'}),r=raw(rev);
 assert.equal(readDashboard([p,r],'2026-11-30T17:00:00Z').recibidoMes,20);
 assert.equal(readDashboard([p,r]).recibidoMes,0);
 // A future net-cash projection must distinguish gross receipts vs reversal
 // and keep both dated facts, not silently rewrite the previous period.
});
// These are deliberately passing reproduction assertions, NOT a fix.
// No claim that ledger.js is called by a live UI; dashboard function is exact
// but synthetic input, and DEV ABONO is not published in v966.
