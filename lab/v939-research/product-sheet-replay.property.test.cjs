'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../../docs/core/ledger.js');
const sale=(id,p='p',price=10)=>({id,productoId:p,precioUnit:price,cantidad:1});
const sheet=sales=>R.productSheet({productId:'p',sales});
test('I025 exact replay cannot duplicate product units or gross',()=>{
 const s=sale('s');assert.deepEqual(sheet([s,s]),sheet([s]));
});
test('I025 conflicting sale copies use the same canonical winner across product sheets',()=>{
 const a=sale('s','p'),b=sale('s','q');
 const expected=JSON.stringify(a)<JSON.stringify(b)?a:b;
 assert.deepEqual(sheet([a,b]),sheet([expected]));
 assert.deepEqual(sheet([b,a]),sheet([expected]));
});
test('I025 3000 generated replay histories preserve full sheet projection',()=>{
 let x=939;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<3000;i++){
 const sales=Array.from({length:1+rnd(30)},(_,j)=>({...sale('s'+j,rnd(3)?'p':'q',rnd(10000)/100),anulada:!rnd(5)}));
 const repeated=sales.flatMap(s=>Array.from({length:1+rnd(4)},()=>({...s})));
 assert.deepEqual(sheet(repeated),sheet(sales),'seed '+i);
 }
});
