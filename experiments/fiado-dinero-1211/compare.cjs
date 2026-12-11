'use strict';
// Run with NODE_PATH pointing to a test-only installation of dinero.js 2.0.2.
const assert = require('node:assert/strict');
const {dinero, allocate, toSnapshot, USD} = require('dinero.js');
let cases = 0, different = 0;
for (let cents = 1; cents <= 10000; cents += 37) {
  for (let n = 1; n <= 24; n++) {
    const source = dinero({amount:cents,currency:USD});
    const parts = allocate(source, Array(n).fill(1)).map(x => toSnapshot(x).amount);
    assert.equal(parts.reduce((a,b)=>a+b,0),cents);
    assert(parts.every(Number.isSafeInteger));
    const total=cents/100, regular=+(total/n).toFixed(2);
    let previous=0;
    const current=Array.from({length:n},(_,i)=>{
      const next=i===n-1?total:Math.min(total,+((i+1)*regular).toFixed(2));
      const value=Math.round((next-previous)*100); previous=next; return value;
    });
    assert.equal(current.reduce((a,b)=>a+b,0),cents);
    if (parts.some((v,i)=>v!==current[i])) different++;
    cases++;
  }
}
const sample=allocate(dinero({amount:10000,currency:USD}),[1,1,1]).map(x=>toSnapshot(x).amount);
assert.deepEqual(sample,[3334,3333,3333]);
console.log(JSON.stringify({cases,different,sampleDinero:sample,current:[3333,3333,3334]}));
