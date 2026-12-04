'use strict';
// Lab only. Reproduce on exact current product, not the old Lab main checkout.
// PRODUCT_DIR=/path/to/exact/product node --test projects/fiado-id-order-v964-20261204/order.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createRequire}=require('node:module');
const root=path.resolve(process.env.PRODUCT_DIR||'.');
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'bb11ca8f84d0064fa8ecea957c9430f37bc45d98');
const localRequire=createRequire(path.join(root,'package.json'));
const {IDBFactory}=localRequire('fake-indexeddb');
const raw=fs.readFileSync(path.join(root,'src/pago-intento-idb.mjs'),'utf8');
const ui=fs.readFileSync(path.join(root,'docs/plan-pagos-ui.js'),'utf8');
const start=ui.indexOf('  function _pagoSinRecibo('),end=ui.indexOf('  function _pagoAsignacionIncompatible(',start);
assert(start>=0&&end>start);
const originalCompatible=new Function(ui.slice(start,end)+'\nreturn _pagoCompatibles;')();
const permutations=xs=>xs.length<2?[xs]:xs.flatMap((x,i)=>permutations(xs.filter((_,j)=>j!==i)).map(ys=>[x,...ys]));
const reorder=(x,keys)=>Object.fromEntries(keys.map(k=>[k,x[k]]));
const p={opId:'customer-payment:synthetic',monto:2,motivo:''};
const a={opId:'customer-allocation:synthetic',paymentOpId:p.opId,abonoId:null,monto:3,motivo:'',partes:[{cargoKey:'cargo:1',monto:1},{cargoKey:'cargo:2',monto:2}]};
const reverseKeys=x=>Object.fromEntries(Object.keys(x).reverse().map(k=>[k,x[k]]));
const rearranged={...reverseKeys(a),partes:a.partes.map(reverseKeys)};
assert.deepEqual(rearranged,a);
function replaceOnce(source,from,to){assert.equal(source.split(from).length,2,'anchor drift: '+from);return source.replace(from,to);}
// Experimental comparator for persisted JSON values only. Arrays retain order.
// Do not replace serialization used for storage keys, byte limits, or cloning.
function equalJSON(a,b){
 if(a===b)return true;
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>equalJSON(v,b[i]));
 const ak=Object.keys(a),bk=Object.keys(b);
 return ak.length===bk.length&&ak.every(k=>Object.hasOwn(b,k)&&equalJSON(a[k],b[k]));
}
let candidate=equalJSON.toString()+'\n'+raw;
candidate=replaceOnce(candidate,'JSON.stringify(existing.value)!==JSON.stringify(value)','!equalJSON(existing.value,value)');
candidate=replaceOnce(candidate,"const invariant=(x)=>JSON.stringify(Object.fromEntries(\n            Object.entries(x).filter(([k])=>k!=='abonoId')));","const invariant=(x)=>Object.fromEntries(Object.entries(x).filter(([k])=>k!=='abonoId'));");
candidate=replaceOnce(candidate,'invariant(previous)!==invariant(value)','!equalJSON(invariant(previous),invariant(value))');
candidate=replaceOnce(candidate,'JSON.stringify(pr.result.value)!==JSON.stringify(p)','!equalJSON(pr.result.value,p)');
candidate=replaceOnce(candidate,'JSON.stringify(ar.result.value)!==JSON.stringify(a)','!equalJSON(ar.result.value,a)');
async function make(mode){
 const source=mode==='base'?raw:candidate;
 const {createPaymentIntentStore}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 return createPaymentIntentStore({indexedDB:new IDBFactory(),namespace:'a'.repeat(64)});
}
const key=kind=>({clientId:'synthetic',kind});
const pk=key('payment'),ak=key('allocation');
test('UI exact source: all six permutations equivalent under independent deep equality, only one accepted by base',()=>{
 const cases=permutations(Object.keys(p)).map(keys=>reorder(p,keys));
 for(const x of cases){assert.deepEqual(x,p);assert.equal(equalJSON(p,x),true);}
 assert.equal(cases.filter(x=>originalCompatible(p,x)).length,1);
 assert.equal(originalCompatible(p,{...p,monto:3}),false);
 assert.equal(originalCompatible(p,{...p,motivo:'Abono'}),false);
});
test('candidate property controls: preserve array order, all fields and value types',()=>{
 for(const keys of permutations(Object.keys(p)))assert.equal(equalJSON(p,reorder(p,keys)),true);
 assert.equal(equalJSON(a,rearranged),true);
 for(const x of [{...p,monto:3},{...p,monto:'2'},{...p,motivo:null},{...p,opId:'different'}, {...p,extra:true}])assert.equal(equalJSON(p,x),false);
 assert.equal(equalJSON(a,{...a,partes:a.partes.slice().reverse()}),false);
 assert.equal(equalJSON(a,{...a,partes:[{...a.partes[0],monto:2},a.partes[1]]}),false);
});
for(const mode of ['base','candidate']){
 test(mode+' putIfAbsent: order-only retry vs changed amount',async()=>{
  const s=await make(mode);await s.putIfAbsent({...pk,value:p});
  const retry=s.putIfAbsent({...pk,value:reverseKeys(p)});
  if(mode==='base')await assert.rejects(retry,/conflict/i);
  else assert.equal((await retry).created,false);
  await assert.rejects(s.putIfAbsent({...pk,value:{...p,monto:3}}),/conflict/i);
  assert.deepEqual(await s.get(pk),p);
 });
 test(mode+' replaceIfOp: reordered allocation and monotonic receipt',async()=>{
  const s=await make(mode);await s.putIfAbsent({...ak,value:a});
  const next={...rearranged,abonoId:'receipt-1'};
  const retry=s.replaceIfOp({...ak,expectedOpId:a.opId,value:next});
  if(mode==='base'){await assert.rejects(retry,/conflict/i);assert.deepEqual(await s.get(ak),a);}
  else{assert.equal((await retry).updated,true);assert.deepEqual(await s.get(ak),next);
   for(const value of [{...next,abonoId:null},{...next,abonoId:'receipt-2'},{...next,monto:4},{...next,partes:next.partes.slice().reverse()}])await assert.rejects(s.replaceIfOp({...ak,expectedOpId:a.opId,value}),/conflict/i);
   assert.deepEqual(await s.get(ak),next);}
 });
 test(mode+' archive: reordered reference only, preserve payment and generation',async()=>{
  const s=await make(mode);await s.putIfAbsent({...pk,value:p});await s.putIfAbsent({...ak,value:a});
  const before=await s.observe(ak);
  const run=s.archiveIncompatibleAllocation({clientId:'synthetic',payment:reverseKeys(p),allocation:rearranged});
  if(mode==='base'){await assert.rejects(run,/changed/i);assert.deepEqual(await s.observe(ak),before);}
  else{assert.equal(await run,true);assert.deepEqual(await s.observe(ak),{value:null,generation:before.generation+1});}
  assert.deepEqual(await s.get(pk),p);
 });
 test(mode+' archive rejects real mutation without touching original',async()=>{
  const s=await make(mode);await s.putIfAbsent({...pk,value:p});await s.putIfAbsent({...ak,value:a});
  const before=await s.observe(ak);
  await assert.rejects(s.archiveIncompatibleAllocation({clientId:'synthetic',payment:p,allocation:{...a,monto:4}}),/changed/i);
  assert.deepEqual(await s.observe(ak),before);assert.deepEqual(await s.get(pk),p);
 });
}
// Scope: synthetic persisted values, fake-indexeddb, no commercial POST or sync.
// No assertion of production reachability; candidate not promoted. Native abort
// injection, two tabs, and actual legacy producers are separate required gates.
