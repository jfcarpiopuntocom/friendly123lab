/* LAB only — immutable staged cuts and atomic active pointer. */
(() => {
"use strict";
const MAX_RAW=8*1024*1024,MAX_WIRE=MAX_RAW+65536,MAX_MANIFEST=4*1024*1024;
const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
async function manifestOf(bytes,expected){
 if(!(bytes instanceof Uint8Array)||bytes.length>MAX_MANIFEST||await hash(bytes)!==expected)throw Error("manifest digest/limit");
 const m=JSON.parse(dec.decode(bytes));
 if(m.version!==1||typeof m.compressed!=="boolean"||!Number.isSafeInteger(m.count)||m.count<0||!Array.isArray(m.entries))throw Error("manifest shape");
 let next=0;
 for(const e of m.entries){
  if(e.start!==next||!Number.isSafeInteger(e.count)||e.count<1||e.count>4096||!Number.isSafeInteger(e.raw)||e.raw<2||e.raw>MAX_RAW||!Number.isSafeInteger(e.wire)||e.wire<1||e.wire>MAX_WIRE||typeof e.hash!=="string"||!/^[0-9a-f]{64}$/.test(e.hash))throw Error("segment shape");
  next+=e.count;if(!Number.isSafeInteger(next))throw Error("count");
 }
 if(next!==m.count)throw Error("manifest count");
 return m;
}
async function verify(m,index,wire){
 const e=m.entries[index];
 if(!Number.isSafeInteger(index)||index<0||!e||!(wire instanceof Uint8Array)||wire.length!==e.wire)throw Error("segment boundary");
 let raw=wire.slice();
 if(m.compressed){
  const reader=new Blob([wire]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  raw=new Uint8Array(e.raw);let offset=0;
  try{
   while(true){const {done,value}=await reader.read();if(done)break;
    if(value.length>raw.length-offset)throw Error("decompression limit");
    raw.set(value,offset);offset+=value.length;
   }
   if(offset!==raw.length)throw Error("raw size");
  }catch(err){try{await reader.cancel();}catch(_){}throw err;}finally{reader.releaseLock();}
 }
 if(raw.length!==e.raw||await hash(raw)!==e.hash)throw Error("segment digest");
 const records=JSON.parse(dec.decode(raw));
 if(!Array.isArray(records)||records.length!==e.count)throw Error("segment count");
 return {e,raw};
}
function connect(name){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(name,1);
  r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore("cut");db.createObjectStore("segments");};
  r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("blocked open"));
  r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();resolve(db);};
 });
}
// No await or external async work inside the transaction. All continuation
// requests are scheduled from native IDB request callbacks.
function transact(db,mode,work){
 return new Promise((resolve,reject)=>{
  let tx;try{tx=db.transaction(["cut","segments"],mode,mode==="readwrite"?{durability:"strict"}:undefined);}catch(e){reject(e);return;}
  let result,reason;
  const fail=e=>{reason=e;try{tx.abort();}catch(_){}};
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(reason||tx.error||Error("transaction aborted"));
  tx.onerror=()=>{}; // default action aborts; never preventDefault
  const guard=fn=>event=>{try{fn(event);}catch(e){fail(e);}};
  try{work(tx,tx.objectStore("cut"),tx.objectStore("segments"),v=>{result=v;},guard,fail);}catch(e){fail(e);}
 });
}
async function open(name,scope){
 if(typeof name!=="string"||!name||typeof scope!=="string"||!scope)throw Error("scope");
 const db=await connect(name);
 function rw(fn){return transact(db,"readwrite",fn);}
 function ro(fn){return transact(db,"readonly",fn);}
 try{
  await rw((tx,cut,segments,set,guard)=>{
   const r=cut.get("active");r.onsuccess=guard(()=>{
    const p=r.result;
    if(!p){cut.add({scope,digest:null,generation:0},"active");return;}
    if(p.scope!==scope)throw Error("scope mismatch");
   });
  });
 }catch(e){db.close();throw e;}
 async function stage(bytes,expected){
  const m=await manifestOf(bytes,expected);
  await rw((tx,cut,segments,set,guard)=>{
   const r=cut.get(expected);r.onsuccess=guard(()=>{
    if(!r.result)cut.add({cursor:0,total:m.entries.length},expected);
    else if(r.result.total!==m.entries.length)throw Error("cut mismatch");
   });
  });
  async function apply(index,wire,fault=""){
   const {e,raw}=await verify(m,index,wire);
   const ack=await rw((tx,cut,segments,set,guard,fail)=>{
    const r=cut.get(expected);r.onsuccess=guard(()=>{
     const c=r.result;
     if(!c||index>c.cursor)throw Error("cursor gap");
     const k=[expected,index];
     if(index<c.cursor){
      const q=segments.get(k);q.onsuccess=guard(()=>{
       const p=q.result;if(!p||p.start!==e.start||p.count!==e.count||!equal(p.raw,raw))throw Error("replay mismatch");
       set({cursor:c.cursor,replay:true});
      });return;
     }
     const w=segments.add({start:e.start,count:e.count,raw},k);
     w.onsuccess=guard(()=>{
      if(fault==="after-segment"){fail(Error("abort segment"));return;}
      const u=cut.put({...c,cursor:index+1},expected);
      u.onsuccess=guard(()=>{set({cursor:index+1,replay:false});if(fault==="after-cursor")fail(Error("abort cursor"));});
     });
    });
   });
   if(fault==="after-complete")throw Error("lost segment ACK");
   return ack;
  }
  // caller authorizes the new generation against a previously observed pointer;
  // the digest is independently trusted, NOT taken from the incoming stream.
  async function activate(prior,fault=""){
   if(!prior||!Number.isSafeInteger(prior.generation)||prior.generation<0||!(prior.digest===null||/^[0-9a-f]{64}$/.test(prior.digest)))throw Error("invalid prior");
   const ack=await rw((tx,cut,segments,set,guard,fail)=>{
    const p=cut.get("active"),r=cut.get(expected);
    let left=2;const done=guard(()=>{
     if(--left)return;
     const current=p.result,c=r.result;
     if(!current||current.scope!==scope||!c||c.cursor!==c.total||c.total!==m.entries.length)throw Error("incomplete cut");
     // The exact same authorized transition may be replayed after lost ACK.
     if(current.digest===expected&&current.generation===prior.generation+1&&current.previous===prior.digest){
      set({...current,replay:true});return;
     }
     if(current.digest!==prior.digest||current.generation!==prior.generation)throw Error("stale activation");
     if(current.digest===expected)throw Error("already active");
     if(!Number.isSafeInteger(current.generation+1))throw Error("generation overflow");
     // Verify coverage by keys inside the same transaction; rows were verified
     // on insertion and are immutable under this API. External DB tampering
     // is out of this proof's scope.
     const q=segments.getAllKeys(IDBKeyRange.bound([expected,0],[expected,Number.MAX_SAFE_INTEGER]));
     q.onsuccess=guard(()=>{
      if(q.result.length!==c.total||q.result.some((k,i)=>k[0]!==expected||k[1]!==i))throw Error("coverage mismatch");
      const next={scope,digest:expected,generation:current.generation+1,previous:current.digest};
      const w=cut.put(next,"active");w.onsuccess=guard(()=>{
       set({...next,replay:false});if(fault==="after-pointer")fail(Error("abort activation"));
      });
     });
    });
    p.onsuccess=done;r.onsuccess=done;
   });
   if(fault==="after-complete")throw Error("lost activation ACK");
   return ack;
  }
  return {apply,activate};
 }
 function pointer(){return ro((tx,cut,segments,set,guard)=>{const p=cut.get("active");p.onsuccess=guard(()=>set(p.result));});}
 // Debug-only coherent read: capture pointer and rows in one readonly tx.
 function snapshot(){return ro((tx,cut,segments,set,guard)=>{
  const p=cut.get("active");p.onsuccess=guard(()=>{
   const active=p.result;if(active.digest===null){set({active,records:[]});return;}
   const c=cut.get(active.digest),q=segments.getAll(IDBKeyRange.bound([active.digest,0],[active.digest,Number.MAX_SAFE_INTEGER]));
   let left=2;const done=guard(()=>{
    if(--left)return;
    if(!c.result||c.result.cursor!==c.result.total||q.result.length!==c.result.total)throw Error("active coverage");
    const records=[];for(const row of q.result)records.push(...JSON.parse(dec.decode(row.raw)));
    set({active,records});
   });c.onsuccess=done;q.onsuccess=done;
  });
 });}
 return {stage,pointer,snapshot,close:()=>db.close()};
}
window.L15Activation={open};
})();
