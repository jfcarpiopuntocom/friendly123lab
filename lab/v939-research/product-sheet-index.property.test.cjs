'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const P=require('../../docs/core/payout-ledger.js'),R=require('../../docs/core/ledger.js');
const old=new Function('module','globalThis','require',cp.execFileSync('git',['show','2966d5fa6fe30ea5ad610e4177062b4aaf570e9f:docs/core/ledger.js'],{encoding:'utf8'})+';return module.exports;')({exports:{}},{},()=>P);
function fixture(n,sep=false){return {productId:'p',sales:Array.from({length:n},(_,i)=>({id:(sep?'s|':'s')+i,productoId:'p',precioUnit:10,cantidad:1})),ledger:{entries:Array.from({length:n},(_,i)=>({id:'v'+i,factKind:'venta',factId:(sep?'s|':'s')+i,lines:[{account:'2000',personId:'a',productId:'p',creditCents:100,debitCents:0}]}))}}}
test('delimiter in sale and beneficiary IDs must not erase earned cents',()=>{
 const d=fixture(1,true);d.ledger.entries[0].lines[0].personId='a|b';
 const r=R.productSheet(d);assert.equal(r.totals.earnedCents,100);assert.equal(r.people[0].personId,'a|b');
});
test('2000 generated ordinary product histories preserve full projection',()=>{
 let x=939;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<2000;i++){const d=fixture(1+rnd(40));for(const [j,e] of d.ledger.entries.entries()){e.lines[0].personId='a'+rnd(5);e.lines[0].creditCents=rnd(1000);d.sales[j].liquidada=!!rnd(2);d.sales[j].anulada=!rnd(5);if(rnd(2))e.lines.push({...e.lines[0],personId:'b'+rnd(5),creditCents:rnd(1000)});}
 assert.deepEqual(R.productSheet(d),old.productSheet(d),'seed '+i);}
});
test('distinct delimiter pairs remain separate even with payment evidence',()=>{
 const d=fixture(2);d.sales[0].id='s|a';d.sales[1].id='s';d.ledger.entries[0].factId='s|a';d.ledger.entries[1].factId='s';d.ledger.entries[0].lines[0].personId='b';d.ledger.entries[1].lines[0].personId='a|b';d.ledger.entries[1].lines[0].creditCents=200;
 d.payouts=[{id:'p1',opId:'op1',status:'paid',locationId:'r',payeeId:'b',amountCents:50,items:[{kind:'sale',sourceId:'s|a',payeeId:'b',amountCents:50}]}];
 const r=R.productSheet(d);assert.equal(r.totals.earnedCents,300);assert.equal(r.totals.paidCents,50);assert.equal(r.totals.dueCents,250);assert.equal(r.people.find(p=>p.personId==='a|b').paidCents,0);
});
