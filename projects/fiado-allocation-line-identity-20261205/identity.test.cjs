'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'3f4fded6821d013560d8a178318ab253fe3c6256');
assert.equal(execFileSync('git',['rev-parse','HEAD:docs/cartera.js'],{cwd:root,encoding:'utf8'}).trim(),'1edf3ac00d07a471977c2f27a83a3bd8727b10c1');
const source=fs.readFileSync(path.join(root,'docs/cartera.js'),'utf8');
// Scope: canonical comparison ONLY for already valid unique {cargoKey,monto} lines.
// Preserve old exact serialization for other shapes, not silently coerce invalid inputs.
function signature(parts){
 if(!Array.isArray(parts)||!parts.length)return JSON.stringify(["raw",parts]);
 const seen=new Set(),rows=[];
 for(const p of parts){
  if(!p||Object.keys(p).length!==2||!Object.prototype.hasOwnProperty.call(p,"cargoKey")||!Object.prototype.hasOwnProperty.call(p,"monto")||typeof p.cargoKey!=="string"||!p.cargoKey||typeof p.monto!=="number"||seen.has(p.cargoKey))return JSON.stringify(["raw",parts]);
  const cents=Math.round(p.monto*100);
  if(!Number.isSafeInteger(cents)||cents<=0||p.monto!==cents/100)return JSON.stringify(["raw",parts]);
  seen.add(p.cargoKey);rows.push([p.cargoKey,cents]);
 }
 rows.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 return JSON.stringify(["canonical",rows]);
}
function candidateFor(s){
 for(const [a,b] of [
 ['  function _mismaAplicacion(',signature.toString()+'\n  function _mismaAplicacion('],
 ['JSON.stringify(prev) === JSON.stringify(partes)','signature(prev) === signature(partes)'],
 ['JSON.stringify([ab, _partesAplicacion(d)])','JSON.stringify([ab, signature(_partesAplicacion(d))])'],
 ['JSON.stringify([ab, partes])','JSON.stringify([ab, signature(partes)])']
 ]){assert.equal(s.split(a).length,2,'anchor drift '+a);s=s.replace(a,b);}
 return s;
}
const fixed=candidateFor(source);
function load(s,hs=[]){
 const writes=[];
 const window={AMG:{Hechos:{todos:async()=>hs,registrar:async(...args)=>{writes.push(args);throw Error('unexpected write');}}}};
 const anchor='global.AMG.Cartera = {';
 assert.equal(s.split(anchor).length,2);
 new Function('window',s.replace(anchor,'global.__probe={same:_mismaAplicacion,apply:_aplicaciones}; '+anchor))(window);
 return {...window.__probe,C:window.AMG.Cartera,writes};
}
const parts=[{cargoKey:'cargo:a',monto:5},{cargoKey:'cargo:b',monto:5}];
const h={id:'allocation',tipo:'cartera_aplicacion',ts:100,datos:{clienteId:'c',abonoId:'p',accion:'aplicar',opId:'synthetic-op',partes:parts}};
const moves=[{id:'a',tipo:'cargo',monto:5},{id:'b',tipo:'cargo',monto:5},{id:'p',tipo:'abono',monto:10}];
const fact=(id,tipo,monto,ts)=>({id,tipo,ts,datos:{clienteId:'c',monto,opId:'synthetic-'+id}});
const ledger=[fact('a','cartera_cargo',5,1),fact('b','cartera_cargo',5,2),fact('p','cartera_abono',10,3),h];
const replay=ps=>({...h,id:'replay',ts:101,datos:{...h.datos,partes:ps}});
test('RED: exact baseline falsely rejects equivalent retries at API and projection',async()=>{
 const b=load(source,ledger),ps=parts.slice().reverse();
 assert.equal(b.same(h,'c','p',ps),false);
 await assert.rejects(b.C.aplicarAbono('c','p',ps,[],'synthetic-op'),e=>e.status===409);
 assert.equal(b.writes.length,0);
 const r=b.apply([h,replay(ps)],'c',moves);
 assert.equal(r.conflictos,1);assert.equal(r.aceptadas.length,1);
});
test('GREEN: permutations of lines and object fields preserve receipt and one effect',async()=>{
 for(const reverse of [false,true])for(const keys of [false,true]){
  const ps=parts.map(p=>keys?{monto:p.monto,cargoKey:p.cargoKey}:{...p});if(reverse)ps.reverse();
  const b=load(fixed,ledger),before=JSON.stringify(ledger);
  assert.equal(b.same(h,'c','p',ps),true);
  assert.equal(await b.C.aplicarAbono('c','p',ps,[],'synthetic-op'),h);assert.equal(b.writes.length,0);
  const r=b.apply([h,replay(ps)],'c',moves);
  assert.equal(r.conflictos,0);assert.equal(r.aceptadas.length,2);
  assert.deepEqual(Object.values(r.vigente).sort(),[500,500]);
  assert.equal(JSON.stringify(ledger),before);
 }
});
test('GREEN: no relaxed identity for changed amount, duplicate, type, extra field, customer, receipt',async()=>{
 const b=load(fixed,ledger);
 for(const ps of [[{...parts[0],monto:4},parts[1]],[parts[0],parts[0]],[{...parts[0],monto:'5'},parts[1]],[{...parts[0],extra:1},parts[1]]]){
  assert.equal(b.same(h,'c','p',ps),false);
  await assert.rejects(b.C.aplicarAbono('c','p',ps,[],'synthetic-op'),e=>e.status===409);
 }
 assert.equal(b.same(h,'other','p',parts),false);assert.equal(b.same(h,'c','other',parts),false);assert.equal(b.writes.length,0);
});
test('price-change policy deliberately unchanged; no invented reallocation',()=>{
 const reduced=moves.map(x=>x.id==='b'?{...x,monto:3}:x);
 const a=load(source).apply([h],'c',reduced),b=load(fixed).apply([h],'c',reduced);
 assert.deepEqual(a,b);assert.equal(b.conflictos,1);assert.equal(Object.keys(b.vigente).length,0);
});
module.exports={candidateFor};
