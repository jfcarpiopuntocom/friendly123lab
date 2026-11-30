/* LAB only — lossless sharing of byte-identical immutable segments. */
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
 return {e,raw,records};
}
function connect(name){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(name,1);
  r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore("cut");db.createObjectStore("segments");db.createObjectStore("facts");db.createObjectStore("local");db.createObjectStore("blobs");};
  r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("blocked open"));
  r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();resolve(db);};
 });
}
// No await or external async work inside the transaction. All continuation
// requests are scheduled from native IDB request callbacks.
function transact(db,mode,work){
 return new Promise((resolve,reject)=>{
  let tx;try{tx=db.transaction(["cut","segments","facts","local","blobs"],mode,mode==="readwrite"?{durability:"strict"}:undefined);}catch(e){reject(e);return;}
  let result,reason;
  const fail=e=>{reason=e;try{tx.abort();}catch(_){}};
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(reason||tx.error||Error("transaction aborted"));
  tx.onerror=()=>{}; // default action aborts; never preventDefault
  const guard=fn=>event=>{try{fn(event);}catch(e){fail(e);}};
  try{work(tx,tx.objectStore("cut"),tx.objectStore("segments"),v=>{result=v;},guard,fail);}catch(e){fail(e);}
 });
}
// Equality contract: finite JSON values, sorted object keys, preserved array
// order, literal Unicode identity, no inferred aliases or business deduplication.
function canonical(v){
 if(v===null||typeof v==="string"||typeof v==="boolean")return JSON.stringify(v);
 if(typeof v==="number"){if(!Number.isSafeInteger(v))throw Error("safe integer JSON number required");return JSON.stringify(v);}
 if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
 if(typeof v==="object")return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
 throw Error("invalid JSON");
}
function fact(v){
 if(!v||Array.isArray(v)||typeof v!=="object"||typeof v.opId!=="string"||!v.opId||v.opId.length>256)throw Error("opId required");
 return {id:v.opId,text:canonical(v)};
}
function indexBatch(records){
 const seen=new Map();
 for(const v of records){const f=fact(v);if(seen.has(f.id)&&seen.get(f.id)!==f.text)throw Error("conflicting opId");seen.set(f.id,f.text);}
 return [...seen];
}
// Sequential native callbacks, no awaits inside transactions.
function eachRequest(items,visit,done,guard){
 let i=0;function next(){if(i===items.length){done();return;}visit(items[i++],guard(next));}
 next();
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
   const {e,raw,records}=await verify(m,index,wire),batch=indexBatch(records);
   const ack=await rw((tx,cut,segments,set,guard,fail)=>{
    const r=cut.get(expected);r.onsuccess=guard(()=>{
     const c=r.result;
     if(!c||index>c.cursor)throw Error("cursor gap");
     const k=[expected,index];
     if(index<c.cursor){
      const q=segments.get(k);q.onsuccess=guard(()=>{
       const p=q.result;if(!p||p.start!==e.start||p.count!==e.count||p.hash!==e.hash)throw Error("replay mismatch");
       const b=tx.objectStore("blobs").get(e.hash);b.onsuccess=guard(()=>{if(!b.result||!equal(b.result,raw))throw Error("replay blob mismatch");set({cursor:c.cursor,replay:true});});
      });return;
     }
     const facts=tx.objectStore("facts");
     eachRequest(batch,([id,value],next)=>{
      const key=[expected,id],q=facts.get(key);
      q.onsuccess=guard(()=>{
       if(q.result!==undefined&&q.result!==value)throw Error("conflicting opId in cut");
       if(q.result===undefined){const add=facts.add(value,key);add.onsuccess=next;}
       else next();
      });
     },()=>{
     const blobs=tx.objectStore("blobs"),existing=blobs.get(e.hash);
     existing.onsuccess=guard(()=>{
      function reference(){
     const w=segments.add({start:e.start,count:e.count,hash:e.hash},k);
     w.onsuccess=guard(()=>{
      if(fault==="after-segment"){fail(Error("abort segment"));return;}
      const u=cut.put({...c,cursor:index+1},expected);
      u.onsuccess=guard(()=>{set({cursor:index+1,replay:false});if(fault==="after-cursor")fail(Error("abort cursor"));});
     });
      }
      if(existing.result!==undefined){if(!equal(existing.result,raw))throw Error("blob collision or corruption");reference();}
      else{const add=blobs.add(raw,e.hash);add.onsuccess=guard(()=>{if(fault==="after-blob"){fail(Error("abort blob"));return;}reference();});}
     });
     },guard);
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
      // Keep local intents indefinitely: no remote ACK or safe GC is inferred.
      const local=tx.objectStore("local"),facts=tx.objectStore("facts");
      const scan=local.openCursor();
      scan.onsuccess=guard(()=>{
       const row=scan.result;
       if(row){
        const q=facts.get([expected,row.key]);
        q.onsuccess=guard(()=>{
         if(q.result!==undefined&&q.result!==row.value)throw Error("local/cut conflict");
         row.continue();
        });
        return;
       }
      const next={scope,digest:expected,generation:current.generation+1,previous:current.digest};
      const w=cut.put(next,"active");w.onsuccess=guard(()=>{
       set({...next,replay:false});if(fault==="after-pointer")fail(Error("abort activation"));
      });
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
 // Append local intent durably, even if the active cut already contains it.
 // Exact retries replay; conflicts never choose a winner.
 async function appendLocal(json,fault=""){
  if(typeof json!=="string"||json.length>MAX_RAW)throw Error("local fact limit");
  const f=fact(JSON.parse(json));
  const ack=await rw((tx,cut,segments,set,guard,fail)=>{
   const local=tx.objectStore("local"),facts=tx.objectStore("facts");
   const p=cut.get("active"),q=local.get(f.id);
   let left=2;const done=guard(()=>{
    if(--left)return;
    if(q.result!==undefined&&q.result!==f.text)throw Error("local conflict");
    function commit(){
     if(q.result!==undefined){set({opId:f.id,replay:true});return;}
     const add=local.add(f.text,f.id);
     add.onsuccess=guard(()=>{set({opId:f.id,replay:false});if(fault==="after-local")fail(Error("abort local"));});
    }
    if(p.result.digest===null){commit();return;}
    const remote=facts.get([p.result.digest,f.id]);remote.onsuccess=guard(()=>{
     if(remote.result!==undefined&&remote.result!==f.text)throw Error("local/active conflict");
     commit();
    });
   });p.onsuccess=done;q.onsuccess=done;
  });
  if(fault==="after-complete")throw Error("lost local ACK");
  return ack;
 }
 // Debug oracle only: coherent identity set, NOT a chronological ledger or
 // efficient production reader. Raw segments remain intact.
 function snapshot(){return ro((tx,cut,segments,set,guard)=>{
  const p=cut.get("active");p.onsuccess=guard(()=>{
   const active=p.result,local=tx.objectStore("local"),facts=tx.objectStore("facts");
   const q=local.getAll(),r=active.digest===null?null:facts.getAll(IDBKeyRange.bound([active.digest,""],[active.digest,[]],false,true));
   let left=r?2:1;const done=guard(()=>{
    if(--left)return;
    const union=new Map();
    for(const text of [...(r?r.result:[]),...q.result]){
     const f=fact(JSON.parse(text));
     if(union.has(f.id)&&union.get(f.id)!==text)throw Error("visible conflict");
     union.set(f.id,text);
    }
    set({active,facts:[...union].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(x=>JSON.parse(x[1])),localCount:q.result.length});
   });q.onsuccess=done;if(r)r.onsuccess=done;
  });
 });}
 // Debug audit: restore every raw segment of a retained cut in order.
 // All rows and referenced blobs are read in a single consistent transaction.
 async function audit(bytes,expected){
  const m=await manifestOf(bytes,expected);
  const result=await ro((tx,cut,segments,set,guard)=>{
   const c=cut.get(expected);c.onsuccess=guard(()=>{
    if(!c.result)throw Error("unknown cut");
    const state=c.result,parts=[],blobs=tx.objectStore("blobs");
    const q=segments.openCursor(IDBKeyRange.bound([expected,0],[expected,Number.MAX_SAFE_INTEGER]));
    q.onsuccess=guard(()=>{
     const row=q.result,i=parts.length;
     if(!row){if(i!==state.cursor)throw Error("audit coverage");set({state,parts});return;}
     const e=m.entries[i],v=row.value;
     if(row.key[1]!==i||!e||v.start!==e.start||v.count!==e.count||v.hash!==e.hash)throw Error("audit reference");
     const b=blobs.get(v.hash);b.onsuccess=guard(()=>{if(!b.result)throw Error("missing blob");parts.push(b.result);row.continue();});
    });
   });
  });
  for(let i=0;i<result.parts.length;i++){const raw=result.parts[i],e=m.entries[i];if(raw.length!==e.raw||await hash(raw)!==e.hash)throw Error("audit digest");}
  return {cursor:result.state.cursor,total:result.state.total,raw:result.parts.map(b=>Array.from(b))};
 }
 // Logical raw payload bytes, not quota usage, disk size or total DB size.
 function storage(){return ro((tx,cut,segments,set,guard)=>{
  const refs=segments.getAll(),blobs=tx.objectStore("blobs").getAll(),keys=tx.objectStore("blobs").getAllKeys();
  let left=3;const done=guard(()=>{if(--left)return;
   const map=new Map(keys.result.map((k,i)=>[k,blobs.result[i].length]));
   let referenced=0;const used=new Set();
   for(const r of refs.result){if(!map.has(r.hash))throw Error("missing blob");referenced+=map.get(r.hash);used.add(r.hash);}
   if(used.size!==map.size)throw Error("orphan blob");
   set({references:refs.result.length,blobs:map.size,referencedBytes:referenced,uniqueBytes:[...map.values()].reduce((a,b)=>a+b,0)});
  });refs.onsuccess=done;blobs.onsuccess=done;keys.onsuccess=done;
 });}
 // Capture the committed prefix, then verify one immutable segment per read.
 // Safe only while cuts and referenced blobs cannot be deleted or rewritten.
 async function* auditStream(bytes,expected){
  const m=await manifestOf(bytes,expected);
  const state=await ro((tx,cut,segments,set,guard)=>{
   const q=cut.get(expected);q.onsuccess=guard(()=>{
    const c=q.result;
    if(!c||!Number.isSafeInteger(c.cursor)||c.cursor<0||c.cursor>m.entries.length||c.total!==m.entries.length)throw Error("audit cut");
    set(c);
   });
  });
  for(let i=0;i<state.cursor;i++){
   const e=m.entries[i];
   const raw=await ro((tx,cut,segments,set,guard)=>{
    const q=segments.get([expected,i]);q.onsuccess=guard(()=>{
     const v=q.result;
     if(!v||v.start!==e.start||v.count!==e.count||v.hash!==e.hash)throw Error("audit reference");
     const b=tx.objectStore("blobs").get(v.hash);b.onsuccess=guard(()=>{
      if(!(b.result instanceof Uint8Array))throw Error("missing blob");
      set(b.result);
     });
    });
   });
   if(raw.length!==e.raw||await hash(raw)!==e.hash)throw Error("audit digest");
   yield {index:i,raw};
  }
  return {cursor:state.cursor,total:state.total,complete:state.cursor===state.total};
 }
 return {stage,pointer,appendLocal,snapshot,audit,auditStream,storage,close:()=>db.close()};
}
window.L15Lossless={open};
})();
