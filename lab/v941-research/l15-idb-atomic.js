/* LAB only — staging, not commercial ledger. */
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
async function open(name,scope,manifest,expected){
 if(typeof name!=="string"||!name||typeof scope!=="string"||!scope)throw Error("scope");
 const m=await manifestOf(manifest,expected),db=await connect(name);
 try{
  await transact(db,"readwrite",(tx,cut,segments,set,guard)=>{
   const r=cut.get(1);
   r.onsuccess=guard(()=>{
    const c=r.result;
    if(!c){cut.add({scope,digest:expected,cursor:0,total:m.entries.length},1);return;}
    if(c.scope!==scope||c.digest!==expected||c.total!==m.entries.length)throw Error("scope/cut mismatch");
   });
  });
 }catch(e){db.close();throw e;}
 function state(){return transact(db,"readonly",(tx,cut,segments,set,guard)=>{const r=cut.get(1);r.onsuccess=guard(()=>{const c=r.result;set({cursor:c.cursor,total:c.total,complete:c.cursor===c.total});});});}
 async function apply(index,wire,fault=""){
  const {e,raw}=await verify(m,index,wire);
  const ack=await transact(db,"readwrite",(tx,cut,segments,set,guard,fail)=>{
   const r=cut.get(1);
   r.onsuccess=guard(()=>{
    const c=r.result;
    if(c.scope!==scope||c.digest!==expected)throw Error("scope/cut mismatch");
    if(index>c.cursor)throw Error("cursor gap");
    const outcome=replay=>({ack:index,scope,digest:expected,replay,cursor:replay?c.cursor:index+1,total:c.total,complete:(replay?c.cursor:index+1)===c.total,durability:tx.durability||"unknown"});
    if(index<c.cursor){
     const prior=segments.get(index);
     prior.onsuccess=guard(()=>{const p=prior.result;if(!p||p.start!==e.start||p.count!==e.count||!equal(p.raw,raw))throw Error("replay mismatch");set(outcome(true));});
     return;
    }
    const w=segments.add({start:e.start,count:e.count,raw},index);
    w.onsuccess=guard(()=>{
     if(fault==="after-segment"){fail(Error("synthetic abort after segment"));return;}
     const u=cut.put({...c,cursor:index+1},1);
     u.onsuccess=guard(()=>{
      set(outcome(false));
      if(fault==="after-cursor"){fail(Error("synthetic abort after cursor"));return;}
     });
    });
   });
  });
  if(fault==="after-complete")throw Error("synthetic lost ACK after complete");
  return ack;
 }
 // Test/debug reader: coherent snapshot in one transaction, verification after
 // it completes. Not a production streaming read path.
 async function snapshot(){
  const s=await transact(db,"readonly",(tx,cut,segments,set,guard)=>{
   const c=cut.get(1),r=segments.getAll(),k=segments.getAllKeys();
   let remaining=3;const done=guard(()=>{if(--remaining===0)set({cut:c.result,rows:r.result,keys:k.result});});
   c.onsuccess=done;r.onsuccess=done;k.onsuccess=done;
  });
  if(s.keys.length!==s.cut.cursor||s.rows.length!==s.cut.cursor)throw Error("coverage mismatch");
  const records=[];
  for(let i=0;i<s.keys.length;i++){
   const e=m.entries[i],row=s.rows[i];
   if(s.keys[i]!==i||!e||row.start!==e.start||row.count!==e.count||row.raw.length!==e.raw||await hash(row.raw)!==e.hash)throw Error("stored segment mismatch");
   const part=JSON.parse(dec.decode(row.raw));
   if(!Array.isArray(part)||part.length!==e.count)throw Error("stored count");
   records.push(...part);
  }
  return {cursor:s.cut.cursor,total:s.cut.total,complete:s.cut.cursor===s.cut.total,records};
 }
 return {apply,state,snapshot,close:()=>db.close()};
}
window.L15IDB={open};
})();
