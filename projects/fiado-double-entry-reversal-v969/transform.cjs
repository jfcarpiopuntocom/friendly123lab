'use strict';
const assert=require('node:assert/strict');
function reversalEntries(rows,errors,out) {
  const receipts=new Map(), aliases=new Map(), reversed=new Map(), invalid=new Set();
  const fail=c=>errors.push({factKind:"cobro",factId:str(c.id||c.opId),motivo:"reverso de abono no verificable"});
  const amount=c=>typeof c.monto==="number"&&Number.isSafeInteger(Math.round(c.monto*100))&&c.monto>0&&c.monto===Math.round(c.monto*100)/100?Math.round(c.monto*100):null;
  const date=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  for(const c of rows) {
    if(!c||c.tipo!=="abono")continue;
    const k=str(c.opId||c.id),id=str(c.id),m=amount(c);
    const sig=JSON.stringify([str(c.clienteId),m,str(c.fecha),str(c.metodoPago),str(c.motivo)]);
    if(!k||!id||!str(c.clienteId)||m===null||!date(c.fecha)){invalid.add(k);continue;}
    if(receipts.has(k)&&receipts.get(k).sig!==sig)invalid.add(k);
    if(aliases.has(id)&&aliases.get(id)!==k){invalid.add(k);invalid.add(aliases.get(id));}
    aliases.set(id,k);receipts.set(k,{c,sig,m});
  }
  const byOp=new Map(),bad=new Set(),revIds=new Map(),reversalOps=new Map();
  for(const c of rows) {
    if(!c||c.tipo!=="reverso_abono")continue;
    const k=aliases.get(str(c.abonoId)),p=receipts.get(k),op=str(c.opId),id=str(c.id),m=amount(c);
    const sig=JSON.stringify([k,m,c.fecha,str(c.clienteId),str(c.motivo),str(c.metodoPago)]);
    if(op&&reversalOps.has(op)&&reversalOps.get(op).sig!==sig){bad.add(k);bad.add(reversalOps.get(op).k);fail(c);}
    if(op)reversalOps.set(op,{k,sig});
    if(id&&revIds.has(id)&&revIds.get(id).sig!==sig){bad.add(k);bad.add(revIds.get(id).k);fail(c);}
    if(id)revIds.set(id,{k,sig});
    if(!op||!id||!p||invalid.has(k)||receipts.has(op)||aliases.has(id)||m!==p.m||str(c.clienteId)!==str(p.c.clienteId)||!date(c.fecha)||c.fecha<p.c.fecha||(c.metodoPago&&p.c.metodoPago&&c.metodoPago!==p.c.metodoPago)||/\[(for|exp):/.test(str(p.c.motivo))){fail(c);if(k)bad.add(k);continue;}
    if(reversed.has(k)&&reversed.get(k)!==op){bad.add(k);fail(c);continue;}
    reversed.set(k,op);
    if(!byOp.has(op)||id<str(byOp.get(op).c.id))byOp.set(op,{k,sig,c,m});
  }
  for(const [op,r] of byOp) {
    if(bad.has(r.k))continue;
    const lines=[];addLine(lines,"1000",-r.m);addLine(lines,"1100",r.m);
    out.push(mkEntry("cobro",op,"reverso",r.c.fecha,lines));
  }
}
function transform(src){
 const a='  function buildLedger(input) {',b='    cartera.forEach((c) => { if (str(c.id || c.opId)) entriesForCollection(c, errors, raw); });';
 assert.equal(src.split(a).length,2);assert.equal(src.split(b).length,2);
 return src.replace(a,reversalEntries.toString()+'\n'+a).replace(b,'    cartera.forEach((c) => { if (c.tipo !== "reverso_abono" && str(c.id || c.opId)) entriesForCollection(c, errors, raw); });\n    reversalEntries(Array.isArray(inp.cartera)?inp.cartera:[],errors,raw);');
}
module.exports={transform};
