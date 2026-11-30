'use strict';
// L01/L23: fixed-volume density and restoration ablation, exact v941 sources.
// Synthetic data only. No mutation of runtime files; no network or storage.
const assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),crypto=require('node:crypto');
const before=cp.execFileSync('git',['show','86c387228d19d231de6bf0ba5c5626efb15077b7:docs/cartera.js'],{encoding:'utf8'});
const after=fs.readFileSync('docs/cartera.js','utf8');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,b);};
const oldConcat='      if (an.length && pl.length) out = out.concat(an.length >= pl.length ? an : pl);\n      else out = out.concat(g);';
const newConcat='      var kept = an.length && pl.length ? (an.length >= pl.length ? an : pl) : g;\n      for (var i = 0; i < kept.length; i++) out.push(kept[i]);';
const oldResolver=before.slice(before.indexOf('  // Sigue la cadena anulada'),before.indexOf('  function _centavosVenta'));
const newResolver=after.slice(after.indexOf('    // Cache only within'),after.indexOf('    // Workshop: known direct sale'));
function addRestoration(s){
 s=replace(s,oldResolver,'');
 s=replace(s,'    // Workshop: known direct sale',newResolver+'    // Workshop: known direct sale');
 return s.replace(/_ventaEfectiva\(v,\s*restauradaDe,\s*\{\}\)/g,'ventaEfectiva(v)');
}
const variants={base:before,A:replace(before,oldConcat,newConcat),B:addRestoration(before),AB:addRestoration(replace(before,oldConcat,newConcat)),integrated:after};
const load=s=>new Function('window',s+';return window.AMG.Cartera;')({});
const fact=(i,g,nested)=>({id:'c'+i,tipo:'cartera_cargo',ts:2001*g,datos:nested?{payload:{clienteId:'synthetic',monto:1,motivo:'group'+g}}:{clienteId:'synthetic',monto:1,motivo:'group'+g}});
function corpus(n,density,chainLength, mixed){
 const facts=Array.from({length:n},(_,i)=>fact(i,Math.floor(i/density),mixed&&i%2===0));
 const sales=Array.from({length:chainLength},(_,i)=>({id:'s'+i,clienteId:'synthetic',fecha:'2026-11-25',cantidad:1,precioUnit:10,anulada:i<chainLength-1,restauracionDe:i?'s'+(i-1):undefined,info:{formaPago:'fiado',fiadoAtomico:true}}));
 return {facts,sales};
}
function digest(v){return crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex')}
const med=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
function calc(r,c){return r.calcularSaldo(c.facts,'synthetic',c.sales)}
if(process.argv[2]==='rss'){
 const [name,n,d,k,m]=process.argv.slice(3),r=load(variants[name]),c=corpus(+n,+d,+k,m==='true');
 if(global.gc)global.gc();
 const v=calc(r,c);console.log(JSON.stringify({digest:digest(v),peakRSSKiB:process.resourceUsage().maxRSS}));process.exit(0);
}
const cases=[...[1,4,32,256].map(d=>[16384,d,0,true]),[16384,1,0,false],[4096,4,1500,true],[4096,256,1500,true]];
for(const [n,d,k,m] of cases){
 const c=corpus(n,d,k,m),names=Object.keys(variants),r=Object.fromEntries(names.map(name=>[name,load(variants[name])]));
 const expected=calc(r.base,c),fingerprint=digest(expected);
 const expectedCharges=m&&d>1?n/2:n;
 assert.equal(expected.saldo,-expectedCharges-(k?10:0),'independent expected balance');
 for(const name of names)assert.deepEqual(calc(r[name],c),expected,name+' parity');
 for(const name of names)calc(r[name],c);
 const t=Object.fromEntries(names.map(name=>[name,[]]));
 for(let i=0;i<5;i++){
  const order=names.slice(i%names.length).concat(names.slice(0,i%names.length));
  for(const name of order){if(global.gc)global.gc();const start=performance.now();const out=calc(r[name],c);t[name].push(performance.now()-start);assert.equal(digest(out),fingerprint);}
 }
 const rss={};for(const name of names){const samples=[];for(let i=0;i<3;i++){
  const out=JSON.parse(cp.execFileSync(process.execPath,['--expose-gc',__filename,'rss',name,String(n),String(d),String(k),String(m)],{encoding:'utf8'}));assert.equal(out.digest,fingerprint);samples.push(out.peakRSSKiB);
 }rss[name]=samples;}
 console.log('L01_L23',JSON.stringify({n,density:d,chain:k,mixed:m,expectedBalance:expected.saldo,digest:fingerprint,medianMs:Object.fromEntries(names.map(name=>[name,med(t[name])])),samples:t,medianRSSKiB:Object.fromEntries(names.map(name=>[name,med(rss[name])])),rss}));
}
