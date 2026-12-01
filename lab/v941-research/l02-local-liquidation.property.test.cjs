'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='src/dashboard/dashboard-main.js',before=cp.execFileSync('git',['show','0352dc1858ad321c088a50bd2c22e347b0d49a83:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
const cut=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return src.slice(i,j)};
function load(src){
 const code=cut(src,'  function cmAjustes(','  function cmFilas(mes)')+cut(src,'  function cmSaldos(filas)','  function cmSaldosPeriodo(')+cut(src,'  function cmPendienteVenta(','  function cmPendienteDe(');
 const block=cut(src,'    var liqPorPercha = ','    return {\n      productos: productos,');
 return new Function('ventas','e','_ledgerObs','_ledgerCore','_ledgerDueRackMes','_ledgerHeldRackMes','ubic','mesActual', 'function mesLocalDe(x){return String(x||"").slice(0,7)};function cmMesActual(){return mesActual};'+code+';let calls=0;const original=cmFilasDesde;cmFilasDesde=(...args)=>{calls++;return original(...args)};'+block+';return {liquidaciones,calls};');
}
const old=load(before),now=load(after);
const sale=(id,rack,extra={})=>({id,ubicacionId:rack,ubicacionNombre:'Rack '+rack,fecha:'2026-11-10',mes:'2026-11',precioUnit:35,cantidad:1,comisionPct:20,comisionAsociado:7,netoCasa:28,promotoraId:'p',...extra});
const obs=(id,rack,extra={})=>({kind:'sale',sourceId:String(id),locationId:rack,payeeId:'p',order:'2026-11-10|'+id,signedAmountCents:700,dueCents:700,paidCents:0,heldCents:0,...extra});
const run=(fn,input,ledger=true)=>fn(input.ventas,input.e,input.obligations,ledger?{money:x=>x/100}:null,input.due||{},input.held||{},input.ubic||{},'2026-11');
test('L02 local commission projection must be computed exactly once',()=>{
 const ventas=Array.from({length:100},(_,i)=>sale('s'+i,'r'+i)),obligations=ventas.map(v=>obs(v.id,v.ubicacionId)),input={ventas,obligations,e:{}};
 const r=run(now,input);assert.deepEqual(r.liquidaciones,run(old,input).liquidaciones);
 assert.equal(r.calls,1,'must compute local commission projection once');
 assert.equal(r.liquidaciones.length,100);
 assert.equal(r.liquidaciones[0].payoutBalances[0].dueCents,700);
});
test('L02 local commission: 4000 histories preserve complete liquidation including adjustments and voids',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const racks=['r1','r2','',null,0,1,'1',false],money=[0,7,12.15,-2,null];
 for(let i=0;i<4000;i++){
 const ventas=Array.from({length:rnd(25)},(_,j)=>sale('s'+j,racks[rnd(racks.length)],{comisionPct:[null,0,20,85][rnd(4)],precioUnit:rnd(100),cantidad:rnd(5)-1,comisionAsociado:money[rnd(money.length)],netoCasa:rnd(20),liquidada:rnd(2)===0,comisionCorregida:rnd(2)===0,comisionAjusteRetroIncluido:rnd(4)===0,mes:rnd(3)?'2026-11':'2026-10',noCommission:rnd(2)===0}));
 const adjustments=Array.from({length:rnd(12)},(_,j)=>({id:'a'+j,ventaId:'s'+rnd(20),ubicacionId:racks[rnd(racks.length)],fecha:rnd(3)?'2026-11-10':'2026-10-10',tipo:rnd(3)?'devolucion':'recalculo-retroactivo',montoComisionSocio:money[rnd(money.length)],montoNetoDueno:money[rnd(money.length)],montoBruto:-35,cantidad:1}));
 const obligations=ventas.map(v=>obs(v.id,v.ubicacionId,{payeeId:'p'+rnd(3),dueCents:rnd(2000)-1000,paidCents:rnd(100),heldCents:rnd(100)})).concat(adjustments.map(a=>obs(a.id,a.ubicacionId,{kind:'adjustment',dueCents:-100,signedAmountCents:-100})));
 if(rnd(2))obligations.push(obs('s0','r1',{kind:'void',order:'2026-10-01|s0',dueCents:-100}));
 const e={ajustesComision:adjustments,payoutConflicts:rnd(3)?[]:[{records:[{locationId:'r1',period:'2026-11'}]}]},input={ventas,e,obligations},saved=structuredClone(input);
 for(const ledger of [true,false]){const a=run(old,input,ledger),b=run(now,input,ledger);assert.deepEqual(b.liquidaciones,a.liquidaciones,'history '+i+' '+ledger);assert.equal(b.calls,1);}
 assert.deepEqual(input,saved);
 }
});
test('L28 local commission: dropping non-commission rows loses an obligation',()=>{
 const input={ventas:[sale('a','r1'),sale('b','r1',{comisionPct:null,noCommission:false})],obligations:[obs('a','r1'),obs('b','r1')],e:{}};
 const property=fn=>assert.equal(run(fn,input).liquidaciones[0].payoutBalances[0].dueCents,1400,'preserve pending non-commission rows');
 property(now);
 const anchor='if (_ledgerCore) {\n        var key = String(v.ubicacionId || "");';assert.equal(after.split(anchor).length,2);
 assert.throws(()=>property(load(after.replace(anchor,'if (_ledgerCore && v.comisionPct != null) {\n        var key = String(v.ubicacionId || "");'))),/preserve pending non-commission rows/);
});
if(process.env.L02_BENCH==='1')test('L02 benchmark paired complete local liquidation',()=>{
 const med=a=>a.slice().sort((a,b)=>a-b)[1];
 for(const groups of [10,100,250]){
 const ventas=Array.from({length:1000},(_,i)=>sale('s'+i,'r'+i%groups)),obligations=ventas.map(v=>obs(v.id,v.ubicacionId)),input={ventas,obligations,e:{}};
 const a=run(old,input),b=run(now,input);assert.deepEqual(b.liquidaciones,a.liquidaciones);assert.equal(b.calls,1);
 const samples=[[],[]];
 for(let i=0;i<3;i++)for(const j of i%2?[1,0]:[0,1]){global.gc?.();const t=performance.now();run(j?now:old,input);samples[j].push(performance.now()-t);}
 console.log('L02_LOCAL_BENCH',JSON.stringify({groups,n:ventas.length,before:med(samples[0]),after:med(samples[1]),callsBefore:a.calls,callsAfter:b.calls,samples}));
 }
});
