'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const P=require('../../docs/core/payout-ledger.js');
const O=new Function('module','globalThis',cp.execFileSync('git',['show','c6c7f6618464424867c1faa06d52a410a17ec65c:docs/core/payout-ledger.js'],{encoding:'utf8'})+';return module.exports;')({exports:{}},{});
const item=(id,n=1,offset)=>({kind:'sale',sourceId:id,payeeId:'p',amountCents:n,...(offset===undefined?{}:{offset})});
const receipt=(items)=>({id:'r',opId:'o',status:'paid',locationId:'l',payeeId:'p',amountCents:items.reduce((s,it)=>s+(it.offset===true?-1:1)*it.amountCents,0),items});
test('F12 Unicode: equivalent multisets of distinct code-unit IDs do not become false conflicts',()=>{
 const p=receipt([item('é'),item('e\u0301')]),q={...p,items:[...p.items].reverse()};
 assert.equal(P.validatePayoutRecord(p),null);assert.equal(P.validatePayoutRecord(q),null);
 assert.equal(P.mergePaymentEvidence([p,q]).conflicts.length,0);
 assert.equal(P.verifiedPayouts([q,p]).length,1);
});
test('F12 Unicode: 4000 generated permutations preserve multiset but distinguish changes',()=>{
 let x=939;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 const ids=['é','e\u0301','Å','A\u030a','가','\u1100\u1161','😀','|','x\u0000','x"','𐀀'];
 for(let i=0;i<4000;i++){
 const items=Array.from({length:2+rnd(20)},()=>item(ids[rnd(ids.length)],1+rnd(50),rnd(2)?false:undefined));
 const p=receipt(items),q={...p,items:[...items]};
 for(let j=q.items.length-1;j>0;j--){const k=rnd(j+1);[q.items[j],q.items[k]]=[q.items[k],q.items[j]]}
 assert.equal(P.validatePayoutRecord(p),null);assert.equal(P.validatePayoutRecord(q),null);
 assert.equal(P.mergePaymentEvidence([p,q]).conflicts.length,0,'seed '+i);
 const changed={...q,items:q.items.map((it,j)=>j?it:{...it,sourceId:'changed-only'})};
 assert.equal(P.mergePaymentEvidence([p,changed]).conflicts.length,1,'changed '+i);
 }
});
test('F12 Unicode: 2000 ordinary histories preserve full legacy projection',()=>{
 let x=17;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<2000;i++){
 const p=receipt(Array.from({length:1+rnd(20)},()=>item('s'+rnd(100),1+rnd(100))));
 const q={...p,id:rnd(2)?p.id:'alias',items:[...p.items].reverse()};
 if(rnd(2))q.items[0]={...q.items[0],sourceId:'different'};
 assert.deepEqual(P.mergePaymentEvidence([p,q]),O.mergePaymentEvidence([p,q]));
 }
});
