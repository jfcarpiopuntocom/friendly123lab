'use strict';
// Modelo de protocolo: puertos de transacción serializable sobre blobs.
// NO es un adaptador IndexedDB integrado. No cambia punteros ni formato existente.
async function preserveFull(port, thumbHash, thumbnail, full, digest) {
 if (!/^[a-f0-9]{64}$/.test(thumbHash)) throw Error('invalid thumbnail hash');
 const variantDigest=await digest(full);
 if (!/^[a-f0-9]{64}$/.test(variantDigest)) throw Error('invalid full digest');
 const primary=thumbHash+'.full', variant=thumbHash+'.variant.'+variantDigest+'.full';
 return port.atomic(async tx=>{
  const old=await tx.get(primary), thumb=await tx.get(thumbHash);
  if (thumb!==undefined&&thumb!==thumbnail) throw Error('thumbnail key collision');
  if (old===undefined) await tx.put(primary,full);
  else if(old!==full){
   const prev=await tx.get(variant);
   if(prev!==undefined&&prev!==full) throw Error('full variant digest collision');
   if(prev===undefined)await tx.put(variant,full);
  }
  if(thumb===undefined)await tx.put(thumbHash,thumbnail);
  return thumbHash;
 });
}
async function readUniqueFull(port,thumbHash){
 return port.atomic(async tx=>{
  if((await tx.keys(thumbHash+'.variant.')).length)return null;
  return (await tx.get(thumbHash+'.full'))??null;
 });
}
function memoryPort(initial=[]){
 let state=new Map(initial), tail=Promise.resolve(), writes=0, fault=0;
 return {atomic(work){
   const task=tail.then(async()=>{
    const next=new Map(state);let staged=0;
    const out=await work({get:async k=>next.get(k),put:async(k,v)=>{next.set(k,v);staged++;if(fault&&staged===fault)throw Error('injected abort');},keys:async p=>[...next.keys()].filter(k=>k.startsWith(p))});
    state=next;writes+=staged;return out;
   });tail=task.catch(()=>{});return task;
  },snapshot:()=>[...state],writes:()=>writes,failAt:n=>{fault=n;}};
}
async function run(){
 let checks=0,scenarios=0;const eq=(a,b,l)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(l+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
 const rejected=async(p,l)=>{let yes=false;try{await p;}catch(_){yes=true;}eq(yes,true,l);};
 const hash='a'.repeat(64), mini='synthetic-mini', digest=async full=>Number(full.slice(5)).toString(16).padStart(64,'0');
 const primary=hash+'.full',localKeys=s=>s.filter(([k])=>k.endsWith('.full'));
 const p=memoryPort();eq(await preserveFull(p,hash,mini,'full-1',digest),hash,'first ACK');eq(await readUniqueFull(p,hash),'full-1','unique full');
 eq(await preserveFull(p,hash,mini,'full-2',digest),hash,'second ACK');eq(await readUniqueFull(p,hash),null,'ambiguous uses thumbnail');eq(p.snapshot().find(([k])=>k===primary)[1],'full-1','legacy alias preserved');
 const saved=p.snapshot(),w=p.writes();await preserveFull(p,hash,mini,'full-2',digest);eq(p.snapshot(),saved,'replay identical');eq(p.writes(),w,'replay no writes');
 const collide=async()=>await digest('full-2');await rejected(preserveFull(p,hash,mini,'full-3',collide),'forced digest collision');eq(p.snapshot(),saved,'no overwrite on digest collision');
 await rejected(preserveFull(p,hash,'different thumbnail','full-4',digest),'thumb mismatch');eq(p.snapshot(),saved,'thumbnail mismatch rollback');
 for(const failAt of [1,2]){
  const t=memoryPort();t.failAt(failAt);await rejected(preserveFull(t,hash,mini,'full-1',digest),'abort staged writes');eq(t.snapshot(),[],'atomic abort rollback');
 }
 for(let i=0;i<600;i++){
  const seq=Array.from({length:1+i%12},(_,j)=>'full-'+((i*13+j*j+3*j)%7));const distinct=[...new Set(seq)];
  const t=memoryPort(i%2?[[primary,'full-9'],[hash,mini]]:[]);if(i%2)distinct.unshift('full-9');
  const expected=[...new Set(distinct)].sort();const results=await Promise.all(seq.map(x=>preserveFull(t,hash,mini,x,digest)));
  eq(results,seq.map(()=>hash),'all pointers unchanged');
  eq([...new Set(localKeys(t.snapshot()).map(([,v])=>v))].sort(),expected,'all originals retained');
  eq(await readUniqueFull(t,hash),expected.length===1?expected[0]:null,'unique only');
  eq(t.snapshot().filter(([k])=>!k.endsWith('.full')),[[hash,mini]],'all full keys remain local suffix');
  const before=t.snapshot(),count=t.writes();await Promise.all(seq.map(x=>preserveFull(t,hash,mini,x,digest)));eq(t.snapshot(),before,'retry idempotence');eq(t.writes(),count,'retry writes');
  if(expected.length>1){t.failAt(1);await rejected(preserveFull(t,hash,mini,'full-99',digest),'variant abort');eq(t.snapshot(),before,'prior evidence preserved after abort');}
  scenarios++;
 }
 return {checks,scenarios,model:'serialized atomic in-memory port; no IDB integration',properties:['retention','idempotence','ambiguous full not selected','atomic rollback','suffix privacy contract']};
}
run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
