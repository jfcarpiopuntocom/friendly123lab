'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const PL=require('../../docs/core/payout-ledger.js');
const load=s=>new Function('module','require','globalThis',s+';return module.exports')({exports:{}},()=>PL,{});
const old=load(cp.execFileSync('git',['show','309d438d837b98f62d31f5ad21b80be0db367aa0:docs/core/ledger.js'],{encoding:'utf8'})),now=load(fs.readFileSync('docs/core/ledger.js','utf8'));
function history(seed,n=30){
 let x=seed+1;const r=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 const sales=Array.from({length:n},(_,i)=>({id:'s|'+i,productoId:'p'+r(5),ubicacionId:'u',promotoraId:'a|'+r(3),cantidad:1,precioUnit:10,fecha:'2026-11-30',liquidada:r(2)===0,anulada:r(7)===0,split:{montoComisionSocio:2}}));
 const payouts=sales.filter(()=>r(2)===0).map((s,i)=>({id:'p'+i,opId:'o'+i,status:'paid',items:[{kind:'sale',sourceId:s.id,payeeId:s.promotoraId,amountCents:r(201)}]}));
 const payoutConflicts=payouts.filter(()=>r(8)===0).map(p=>({key:p.opId,records:[p,{...p,items:p.items.map(it=>({...it,amountCents:it.amountCents+1}))}]}));
 return {productId:'p'+r(6),sales,payouts,payoutConflicts,ledger:old.buildLedger({ventas:sales,payouts,payoutConflicts})};
}
test('I030 scoped identity set preserves full product projection, legacy and conflict evidence',()=>{
 for(let i=0;i<3000;i++){const input=history(i);assert.deepEqual(now.productSheet(input),old.productSheet(input),'seed '+i)}
});
test('I030 only relevant paid evidence suppresses legacy flags',()=>{
 const input=history(939);assert.deepEqual(now.productSheet(input),old.productSheet(input));
});
module.exports={old,now,history};
