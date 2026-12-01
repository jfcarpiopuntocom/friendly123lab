const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const source=fs.readFileSync("docs/core/payout-ledger.js","utf8");assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(source)+"\0").update(source).digest("hex"),"4d81fe67773cbb624f832349b6135faaf5d6c024");
// Two separate experiments: exact grouping parity and retained-evidence convergence.
// Neither changes the runtime schema.
function run(source,check){
 function load(s){const m={exports:{}};new Function("module","globalThis",s)(m,{});return m.exports;}
 const start=source.indexOf("    const groups = [];",source.indexOf("  function mergePaymentEvidence("));
 const end=source.indexOf("    const payouts=[],conflicts=[];",start);
 check(start>=0&&end>start,"source anchor");
 const replacement=[
 "    const parents=[],sizes=[],heads=[],tails=[],last=[],next=[],ids=new Map(),ops=new Map();",
 "    function root(i){while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;}",
 "    unique.forEach((p,i)=>{",
 "      const joined=[ids.get(p.id),ops.get(p.opId)].filter(x=>x!==undefined).map(root);",
 "      if(joined.length===2&&joined[0]===joined[1])joined.pop();",
 "      joined.sort((a,b)=>last[a]-last[b]);",
 "      parents[i]=i;sizes[i]=1;heads[i]=tails[i]=last[i]=i;next[i]=-1;",
 "      let r=i,tail=i;",
 "      for(const g of joined){next[tail]=heads[g];tail=tails[g];",
 "        if(sizes[r]<sizes[g]){parents[r]=g;sizes[g]+=sizes[r];r=g;}else{parents[g]=r;sizes[r]+=sizes[g];}",
 "      }",
 "      heads[r]=i;tails[r]=tail;last[r]=i;ids.set(p.id,i);ops.set(p.opId,i);",
 "    });",
 "    const groups=parents.map((p,i)=>i).filter(i=>parents[i]===i).sort((a,b)=>last[a]-last[b]).map(r=>{",
 "      const g=[];for(let i=heads[r];i!==-1;i=next[i])g.push(unique[i]);return g;",
 "    });",
 ""
 ].join("\n");
 const old=load(source),fast=load(source.slice(0,start)+replacement+source.slice(end));
 const pay=(id,opId,amountCents=1000)=>({id,opId,status:"paid",amountCents,amount:amountCents/100,locationId:"r",period:"2026-11",payeeId:null,method:"efectivo",authorRole:"dueno",items:[{kind:"sale",sourceId:"sale",payeeId:null,amountCents}]});
 const a=pay("a","x"),b=pay("a","y"),c=pay("b","y",2000);
 const full=old.mergePaymentEvidence([a,b,c]),first=old.mergePaymentEvidence([a,b]),staged=old.mergePaymentEvidence(first.payouts.concat(c),first.conflicts);
 check(full.conflicts.length===1&&staged.conflicts.length===0&&staged.payouts.length===2,"RED bridge alias lost");
 const fixture={sales:[{id:"sale",ubicacionId:"r",fecha:"2026-11-01",split:{montoComisionSocio:100}}],locations:[{id:"r"}],month:"2026-11"};
 const due=m=>old.balancesByPayee({...fixture,payouts:m.payouts,payoutConflicts:m.conflicts})[0].dueCents;
 check(due(full)===10000&&due(staged)===7000,"RED partition changes due");
 // A lossless evidence sidecar is intentionally separate from the payout projection.
 const stable=v=>v===null||typeof v!=="object"?JSON.stringify(v):Array.isArray(v)?"["+v.map(stable).join(",")+"]":"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+stable(v[k])).join(",")+"}";
 function retained(left,right){
  const evidence=[...new Map(left.concat(right).map(p=>[stable(p),p])).values()].sort((x,y)=>{const a=stable(x),b=stable(y);return a<b?-1:a>b?1:0;});
  return {evidence,...fast.mergePaymentEvidence(evidence)};
 }
 const fixed=retained(retained([a],[b]).evidence,[c]);
 check(due(fixed)===10000&&fixed.conflicts.length===1&&fixed.evidence.length===3,"GREEN bridge retained");
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 let parity=0,convergence=0,conflicts=0;
 const keys=["a","b","c","d","e","é","e\u0301","x|y","__proto__","constructor","0","p,q"];
 for(let seed=1;seed<=2000;seed++){
  let state=seed;const rand=n=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)%n;};
  const records=Array.from({length:1+rand(35)},()=>pay(keys[rand(keys.length)],keys[rand(keys.length)],100*(1+rand(5))));
  if(seed%3===0)records.push(records[0]);
  const previous=seed%4===0?[{key:"prior",records:records.slice(0,3)}]:[];
  const before=JSON.stringify([records,previous]);
  const x=old.mergePaymentEvidence(records,previous),y=fast.mergePaymentEvidence(records,previous);
  check(eq(x,y),"differential "+seed);check(JSON.stringify([records,previous])===before,"mutation");parity++;if(x.conflicts.length)conflicts++;
  const n=rand(records.length),m=n+rand(records.length-n);
  const A=records.slice(0,n),B=records.slice(n,m),C=records.slice(m);
  const all=retained([],records),left=retained(retained(A,B).evidence,C),right=retained(A,retained(C,B).evidence);
  check(eq(all,left)&&eq(all,right)&&eq(all,retained(all.evidence,all.evidence)),"ACI "+seed);convergence++;
 }
 // Count and time a workload without duplicate aliases; no client data.
 const samples={old:[],fast:[]};
 for(let i=0;i<3;i++){
  const rs=Array.from({length:5000},(_,j)=>pay("id"+j,"op"+j,100));
  for(const [name,core] of (i%2?[["fast",fast],["old",old]]:[["old",old],["fast",fast]])){
   const t=Date.now();const out=core.mergePaymentEvidence(rs);samples[name].push(Date.now()-t);check(out.payouts.length===rs.length&&out.conflicts.length===0,"bench");
  }
 }
 return {parity,convergence,conflicts,fullDue:due(full),stagedDue:due(staged),retainedDue:due(fixed),samples,deltaChars:replacement.length-(end-start)};
}
console.log(JSON.stringify(run(source,(v,m)=>assert.ok(v,m)),null,2));
