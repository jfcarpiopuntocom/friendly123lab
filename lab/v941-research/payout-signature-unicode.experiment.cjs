const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const source=fs.readFileSync(process.argv[2]||"docs/core/payout-ledger.js","utf8");assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(source)+"\0").update(source).digest("hex"),"4d81fe67773cbb624f832349b6135faaf5d6c024");
function run(source,check){
 const load=s=>{const m={exports:{}};new Function("module","globalThis",s)(m,{});return m.exports;};
 const anchor="stableJSON(a).localeCompare(stableJSON(b))";
 // Only change item sorting in requestSignature, not receipt representative policy.
 const start=source.indexOf("  function requestSignature("),end=source.indexOf("  // A canonical transport representative",start);
 const part=source.slice(start,end);check(part.split(anchor).length===2,"anchor drift");
 const candidate=load(source.slice(0,start)+part.replace(anchor,"(stableJSON(a)<stableJSON(b)?-1:stableJSON(a)>stableJSON(b)?1:0)")+source.slice(end));
 const original=load(source);
 const keys=["é","e\u0301","Å","A\u030a","a","b","中","a|b","constructor","__proto__"];
 const item=(sourceId,n=100)=>({kind:"sale",sourceId,payeeId:null,amountCents:n});
 const receipt=items=>({id:"p",opId:"o",status:"paid",locationId:"r",period:"2026-11",payeeId:null,amountCents:items.reduce((n,x)=>n+x.amountCents,0),items});
 const a=receipt([item(keys[0]),item(keys[1])]),b=receipt(a.items.slice().reverse());
 check(original.validatePayoutRecord(a)===null&&original.validatePayoutRecord(b)===null,"valid receipts");
 check(original.mergePaymentEvidence([a,b]).conflicts.length===1,"RED false conflict");
 check(candidate.mergePaymentEvidence([a,b]).conflicts.length===0,"GREEN equivalent item multiset");
 let permutations=0,mutations=0,oldFalse=0;
 for(let seed=1;seed<=1000;seed++){
  let x=seed;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n;};
  const items=keys.slice(0,2).map(k=>item(k)).concat(Array.from({length:rnd(12)},()=>item(keys[rnd(keys.length)],100*(1+rnd(4)))));
  const p=receipt(items),shuffled=items.slice();for(let i=shuffled.length-1;i>0;i--){const j=rnd(i+1);[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
  const q=receipt(shuffled),before=JSON.stringify([p,q]);
  check(candidate.mergePaymentEvidence([p,q]).conflicts.length===0,"permutation invariant");
  if(original.mergePaymentEvidence([p,q]).conflicts.length)oldFalse++;
  check(JSON.stringify([p,q])===before,"immutable");
  permutations++;
  // Change an exact source identity without changing amount; must remain a conflict.
  const bad=receipt(shuffled.map((it,i)=>i===0?{...it,sourceId:it.sourceId+"#changed"}:it));
  check(candidate.mergePaymentEvidence([p,bad]).conflicts.length===1,"identity mutation detected");mutations++;
 }
 return {permutations,mutations,oldFalse,red:true,green:true};
}
console.log(JSON.stringify(run(source,(v,m)=>assert.ok(v,m)),null,2));
