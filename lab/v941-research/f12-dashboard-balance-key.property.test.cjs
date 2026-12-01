'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='src/dashboard/dashboard-main.js',before=cp.execFileSync('git',['show','5af909615fcc6c0e8f00c4f2b2ba88423a448b77:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function cut(src,a,b){const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return src.slice(i,j)}
function load(src){return new Function(cut(src,'  function cmPendienteVenta(','  function cmPendienteDe(')+cut(src,'  function cmSaldos(filas)','  function cmSaldosPeriodo(')+';return cmSaldos')();}
const old=load(before),now=load(after),row=(r,p,n)=>({mes:'2026-11',ubicacionId:r,_obligations:[{payeeId:p,dueCents:n,paidCents:n+1,heldCents:n+2,signedAmountCents:1000}]});
test('F12 dashboard: delimiter collisions must not merge different settlement identities',()=>{
 const rows=[row('a|b','c',100),row('a','b|c',200)];
 for(const input of [rows,rows.slice().reverse()]){
 const result=now(input);
 assert.equal(result.length,2,'distinct rack/payee tuples must not merge');
 for(const v of input){const o=v._obligations[0],r=result.find(x=>x.ubicacionId===v.ubicacionId&&x.payeeId===o.payeeId);assert.equal(r.dueCents,o.dueCents);assert.equal(r.paidCents,o.paidCents);assert.equal(r.heldCents,o.heldCents);}
 }
});
test('F12 dashboard: 3000 ordinary histories preserve full output and order',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<3000;i++){
 const rows=Array.from({length:rnd(35)},()=>({mes:['2026-11','2026-10',null][rnd(3)],ubicacionId:['r1','r2',1,'1',null,0][rnd(6)],ubicacionNombre:['a','b',''][rnd(3)],comisionPendiente:rnd(100),comisionPct:rnd(2)?20:null,_obligations:Array.from({length:rnd(4)},()=>({payeeId:['p1','p2',1,'1',null,''][rnd(6)],dueCents:rnd(1000)-500,paidCents:rnd(1000),heldCents:rnd(1000),signedAmountCents:rnd(1000)-500}))}));
 const saved=structuredClone(rows);assert.deepEqual(now(rows),old(rows),'history '+i);assert.deepEqual(rows,saved);
 }
});
test('F12 dashboard: 1000 generated colliding pairs remain separate in both orders',()=>{
 for(let i=0;i<1000;i++){const x='r'+i,y='x'+i,z='p'+i,rows=[row(x+'|'+y,z,100),row(x,y+'|'+z,200)];
 for(const input of [rows,rows.slice().reverse()]){const r=now(input);assert.equal(r.length,2);for(const v of input)assert.equal(r.find(o=>o.ubicacionId===v.ubicacionId&&o.payeeId===v._obligations[0].payeeId).dueCents,v._obligations[0].dueCents);}
 }
});
test('L28 restored delimiter key is killed by the collision witness',()=>{
 const anchor='JSON.stringify([v.mes || "", v.ubicacionId || v.ubicacionNombre || "", o.payeeId || ""].map(String))';assert.equal(after.split(anchor).length,2);
 const mutant=load(after.replace(anchor,'[v.mes || "", v.ubicacionId || v.ubicacionNombre || "", o.payeeId || ""].join("|")'));
 const property=fn=>assert.equal(fn([row('a|b','c',100),row('a','b|c',200)]).length,2,'distinct tuples');
 property(now);assert.throws(()=>property(mutant),/distinct tuples/);
});
