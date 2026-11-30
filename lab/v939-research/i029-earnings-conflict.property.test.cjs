'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const RM=require('../../docs/core/business-read-model.js');
const F=require('../../docs/core/finance-report.js');
const load=s=>new Function('module','require','globalThis',s+';return module.exports')({exports:{}},()=>RM,{});
const old=load(cp.execFileSync('git',['show','309d438d837b98f62d31f5ad21b80be0db367aa0:docs/core/finance-report.js'],{encoding:'utf8'}));
const sale=(id,product,price,extra={})=>({id,productoId:product,fecha:'2026-11-20',cantidad:1,precioUnit:price,costoUnit:1,noCommission:true,...extra});
const sort=rows=>[...rows].sort((a,b)=>String(a.key)<String(b.key)?-1:String(a.key)>String(b.key)?1:0);
function pending(row){assert.ok(row);for(const k of ['units','netCents','costCents','commissionCents','profitCents','marginPct','salesWithoutCost'])assert.equal(row[k],null,k);}
test('I029: conflicting copies cannot choose verified revenue by arrival order',()=>{
 const a=sale('s','a',35),b=sale('s','b',10),c=sale('other','c',20);
 const rows=F.earnings({sales:[a,b,c]});
 for(const k of [null,'a','b'])pending(rows.find(x=>x.key===k));
 assert.equal(rows.find(x=>x.key==='c').netCents,2000);
 assert.deepEqual(sort(rows),sort(F.earnings({sales:[c,b,a]})));
});
test('I029: a conflicting record outside the period cannot authorize the in-period copy',()=>{
 const a=sale('s','a',35),b=sale('s','b',10,{fecha:'2026-10-20'});
 for(const sales of [[a,b],[b,a]]){const rows=F.earnings({sales,period:{from:'2026-11-01',to:'2026-11-30'}});pending(rows[0]);pending(rows.find(x=>x.key==='a'));}
});
test('I029: generated conflict permutations isolate unrelated groups and exact replays',()=>{
 let x=939;const r=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<2000;i++){
 const a=sale('s','a',(100+r(100000))/100),b=sale('s','b',(100+r(100000))/100),c=sale('other','c',(100+r(100000))/100);
 const sales=[a,b,c,{...a}];
 for(let j=sales.length-1;j>0;j--){const k=r(j+1);[sales[j],sales[k]]=[sales[k],sales[j]]}
 const before=JSON.stringify(sales),rows=F.earnings({sales});
 for(const k of [null,'a','b'])pending(rows.find(x=>x.key===k));
 assert.deepEqual(rows.find(x=>x.key==='c'),old.earnings({sales:[c]})[1]);assert.equal(JSON.stringify(sales),before);
 assert.deepEqual(F.earnings({sales:[c,{...c}]}),old.earnings({sales:[c]}));
 }
});
test('I029: 2000 ordinary histories preserve exact full output',()=>{
 let x=123;const r=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<2000;i++){
 const sales=Array.from({length:1+r(20)},(_,j)=>sale('s'+j,'p'+r(5),r(10000)/100,{cantidad:1+r(3),costoUnit:r(5000)/100,fecha:'2026-11-'+String(1+r(28)).padStart(2,'0')}));
 if(r(2))sales.push({...sales[0]});
 const input={sales,period:{from:'2026-11-05',to:'2026-11-25'}};
 assert.deepEqual(F.earnings(input),old.earnings(input),'seed '+i);
 }
});
