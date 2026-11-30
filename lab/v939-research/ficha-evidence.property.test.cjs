'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{webcrypto}=require('node:crypto');
const source=fs.readFileSync('docs/sync-realtime.js','utf8');
const start=source.indexOf('  var FICHAS_COLS = ['),end=source.indexOf('  async function publicarFichas()',start);
assert.ok(start>=0&&end>start);
const build=new Function('window','localStorage','salaIdActual','ws','crypto','TextEncoder',source.slice(start,end)+';return {registrosFichas,firmasActuales,marcarFichasRecibidas,claveFirmasFichas};');
const receipt=(id,opId,note)=>({id,opId,note,status:'paid',locationId:'lab',payeeId:'p',amountCents:100,items:[{kind:'sale',sourceId:'s',payeeId:'p',amountCents:100}]});
function fixture(initial,crypto=webcrypto){
 let state=initial;const store=new Map();
 const api=build({OCSync:{estadoParaFichas:()=>state}},{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},'lab',null,crypto,TextEncoder);
 return {api,store,set:s=>state=s,key:api.claveFirmasFichas()};
}
const data=r=>r.registro||r;
const rows=(r,list)=>Object.values(r).map(data).filter(x=>x.lista===list).map(x=>x.dato);
test('F12: distinct valid receipt contents Aa and B@ cannot share a delivery signature',async()=>{
 const a=receipt('a','x','Aa'),b=receipt('a','x','B@'),f=fixture({payouts:[a]});
 const x=await f.api.firmasActuales();f.set({payouts:[b]});const y=await f.api.firmasActuales();
 const economic=o=>Object.entries(o).filter(([k])=>k.startsWith('pay:')).map(([,v])=>v);
 assert.notDeepEqual(economic(x),economic(y));
});
test('F12: all distinct receipt variants and aliases survive ficha indexing',async()=>{
 const a=receipt('a','x','Aa'),b=receipt('a','x','B@'),c=receipt('b','x','Aa'),f=fixture({payouts:[a,b,a],payoutAliases:[c]});
 const r=await f.api.registrosFichas();assert.deepEqual(rows(r,'payouts'),[a,b]);assert.deepEqual(rows(r,'payoutAliases'),[c]);
});
test('F12: reception never marks a different local revision as delivered',async()=>{
 const a={id:'p',nombre:'before'},b={id:'p',nombre:'incoming'},c={id:'p',nombre:'local-newer'},f=fixture({productos:[a]});
 const before=await f.api.firmasActuales();f.store.set(f.key,JSON.stringify(before));f.set({productos:[c]});
 await f.api.marcarFichasRecibidas(before,{productos:[b]},f.key,()=>true);
 assert.equal(JSON.parse(f.store.get(f.key))['p:p'],before['p:p']);
});
test('F37: obsolete room guard prevents writing delivery signatures',async()=>{
 const a={id:'p',nombre:'before'},b={id:'p',nombre:'new'},f=fixture({productos:[a]});
 const before=await f.api.firmasActuales();f.store.set(f.key,JSON.stringify(before));f.set({productos:[b]});
 await f.api.marcarFichasRecibidas(before,{productos:[b]},f.key,()=>false);
 assert.equal(JSON.parse(f.store.get(f.key))['p:p'],before['p:p']);
});
test('F12: exact received revision is suppressible, while unsent local changes remain dirty',async()=>{
 const a={id:'p',nombre:'before'},b={id:'p',nombre:'incoming'},f=fixture({productos:[a]});
 const before=await f.api.firmasActuales();f.store.set(f.key,JSON.stringify(before));f.set({productos:[b]});
 await f.api.marcarFichasRecibidas(before,{productos:[b]},f.key,()=>true);
 const after=await f.api.firmasActuales();assert.equal(JSON.parse(f.store.get(f.key))['p:p'],after['p:p']);
 f.store.set(f.key,JSON.stringify(before));await f.api.marcarFichasRecibidas(after,{productos:[b]},f.key,()=>true);
 assert.equal(JSON.parse(f.store.get(f.key))['p:p'],before['p:p']);
});
test('F12: 1000 generated colliding legacy hash pairs preserve financial evidence',async()=>{
 const pairs=Array.from({length:1000},(_,i)=>[receipt('r'+i,'o'+i,'Aa'+i),receipt('r'+i,'o'+i,'B@'+i)]);
 const f=fixture({payouts:pairs.flat()});const actual=rows(await f.api.registrosFichas(),'payouts');
 assert.equal(actual.length,2000);assert.deepEqual(actual,pairs.flat());
});
test('F37: async digest completion preserves order and captured snapshot',async()=>{
 const products=Array.from({length:140},(_,i)=>({id:'p'+i,nombre:'before'}));
 products.push({id:'p0',nombre:'last'});
 const f=fixture({productos:products});
 const pending=f.api.registrosFichas();products[130].nombre='changed after snapshot';
 const r=await pending;assert.equal(data(r['p:p130']).dato.nombre,'before');assert.equal(data(r['p:p0']).dato.nombre,'last');
});
