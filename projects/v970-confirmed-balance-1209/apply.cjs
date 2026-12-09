'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.argv[2],mode=process.argv[3];
function edit(file,changes){const p=path.join(root,file);let s=fs.readFileSync(p,'utf8');for(const [a,b] of changes){assert.equal(s.split(a).length,2,'unique anchor '+a);s=s.replace(a,()=>b)}fs.writeFileSync(p,s)}
if(mode==='fixture'){
 edit('test/p0-belen-idb-live-browser.test.cjs',[
 ['function fixture(){','function fixture({receiptDebt=null,projection="verified"}={}){'],
 [' const receipts=new Map(),allocations=new Map(),requests=[];',' const receipts=new Map(),allocations=new Map(),requests=[];\n const balance=client=>-receiptDebt+[...receipts.values()].filter(x=>x.client===client).reduce((s,x)=>s+x.monto,0);\n const evidence=client=>receiptDebt===null||projection==="missing"?{}:{saldo:balance(client),saldoProvisional:projection==="provisional"};'],
 ['    saldo:paid?0:-5,','    saldo:receiptDebt===null?(paid?0:-5):balance(client),'],
 ['{opId:body.opId,movimientoId:receipts.get(body.opId).movimientoId}','{opId:body.opId,movimientoId:receipts.get(body.opId).movimientoId,...evidence(client)}'],
 ['{opId:body.opId,aplicacionId:allocations.get(aKey).aplicacionId}','{opId:body.opId,aplicacionId:allocations.get(aKey).aplicacionId,...evidence(client)}']
 ]);
}else if(mode==='fix'){
 edit('docs/plan-pagos-ui.js',[
 ['    var saldoAntesDeAbonar = null;\n',''],
 ['        saldoAntesDeAbonar = debe;\n',''],
 ['      function finalizar() {\n        var montoFinal = monto;\n        var saldoRest = saldoAntesDeAbonar != null ? Math.max(0, +(saldoAntesDeAbonar - montoFinal).toFixed(2)) : null;',
  '      function finalizar(resultado) {\n        var montoFinal = monto;\n        // ACK already includes the post-operation balance, also on replay.\n        // An absent or provisional projection is not a verified zero.\n        var saldoRest = resultado && !resultado.saldoProvisional && Number.isFinite(resultado.saldo) ? Math.max(0, -resultado.saldo) : null;']
 ]);
 edit('test/p0-commerce-integrity.test.cjs',[
 ["code.indexOf('\\n      function finalizar()', a)","code.indexOf('\\n      function finalizar(', a)"]
 ]);
}else throw Error('unknown mode');
