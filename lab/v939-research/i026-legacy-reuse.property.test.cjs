'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const PL=require('../../docs/core/payout-ledger.js');
const load=s=>new Function('module','require','globalThis',s+';return module.exports')({exports:{}},()=>PL,{});
const old=load(cp.execFileSync('git',['show','4e69948f9405f1effb96e7b1411f118e20c180e7:docs/core/ledger.js'],{encoding:'utf8'}));
const now=load(fs.readFileSync('docs/core/ledger.js','utf8'));
test('I026: reuse only when cancellation projection is identical; full legacy parity',()=>{
 let x=939;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<4000;i++){
 const ventas=Array.from({length:1+rnd(20)},(_,j)=>({id:'s'+j,productoId:'p',ubicacionId:'u',cantidad:1,precioUnit:10,fecha:'2026-11-30',split:{montoBruto:10,montoComisionSocio:2,montoNetoDueno:8},liquidada:rnd(2)===0,anulada:i%2===0&&rnd(5)===0,devuelta:rnd(5)===0}));
 const input={ventas,ubicaciones:[{id:'u',tipo:'socio',socioId:'a'}]};
 const snapshot=JSON.stringify(input);assert.deepEqual(now.buildLedger(input),old.buildLedger(input),'seed '+i);assert.equal(JSON.stringify(input),snapshot);
 }
});
test('I026: empty and anonymous sales do not change projection',()=>{
 for(const ventas of [[],[{cantidad:1,precioUnit:10}], [{anulada:true,precioUnit:10}]])assert.deepEqual(now.buildLedger({ventas}),old.buildLedger({ventas}));
});
