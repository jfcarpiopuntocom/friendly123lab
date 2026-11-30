/* LAB: read-only integrity diagnosis; never repairs or deletes. */
(() => {
"use strict";
const stores=["cut","segments","facts","local","blobs"];
const dec=new TextDecoder("utf-8",{fatal:true});
const enc=new TextEncoder();
const hex=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),v=>v.toString(16).padStart(2,"0")).join("");
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
function canonical(v){
 if(v===null||typeof v==="string"||typeof v==="boolean")return JSON.stringify(v);
 if(typeof v==="number"&&Number.isSafeInteger(v))return JSON.stringify(v);
 if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";
 if(v&&typeof v==="object")return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";
 throw Error("invalid canonical value");
}
function identity(v){
 if(!v||Array.isArray(v)||typeof v!=="object"||typeof v.opId!=="string"||!v.opId||v.opId.length>256)throw Error("invalid opId");
 return [v.opId,canonical(v)];
}
function capture(db){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(stores,"readonly"),out={};
  tx.onabort=()=>reject(tx.error||Error("scrub aborted"));
  tx.onerror=()=>{};
  tx.oncomplete=()=>resolve(out);
  for(const name of stores){
   const rows=[];out[name]=rows;
   const r=tx.objectStore(name).openCursor();
   r.onsuccess=()=>{const c=r.result;if(c){rows.push([c.key,c.value]);c.continue();}};
  }
 });
}
async function inspect(db,scope,expected){
 // expected is supplied by independent trusted caller, not reconstructed from DB.
 // Limits of this prototype: all data captured in RAM; never a production startup path.
 const errors=[],issue=(code,where)=>errors.push({code,where});
 const manifests=new Map();
 for(const [key,bytes] of expected){
  try{
   if(!digest(key)||!(bytes instanceof Uint8Array)||bytes.length>4194304||await hex(bytes)!==key)throw Error("digest");
   const m=JSON.parse(dec.decode(bytes));
   if(m.version!==1||typeof m.compressed!=="boolean"||!integer(m.count)||!Array.isArray(m.entries))throw Error("shape");
   let start=0;
   for(const e of m.entries){
    if(e.start!==start||!integer(e.count)||e.count<1||e.count>4096||!integer(e.raw)||e.raw<2||e.raw>8388608||!integer(e.wire)||e.wire<1||e.wire>8454144||!digest(e.hash))throw Error("entry");
    start+=e.count;if(!integer(start))throw Error("overflow");
   }
   if(start!==m.count||manifests.has(key))throw Error("count");
   manifests.set(key,m);
  }catch(_){issue("UNTRUSTED_MANIFEST",String(key));}
 }
 const s=await capture(db),cuts=new Map(s.cut),blobs=new Map(s.blobs),parsed=new Map(),used=new Set(),byCut=new Map(),derived=new Map(),actual=new Map();
 const active=cuts.get("active");
 if(!active||active.scope!==scope||!integer(active.generation)||!(active.digest===null||digest(active.digest))||(active.digest===null)!==(active.generation===0))issue("ACTIVE_POINTER","active");
 for(const [key,b] of blobs){
  try{
   if(!digest(key)||!(b instanceof Uint8Array)||b.length>8388608||await hex(b)!==key)throw Error("blob");
   const records=JSON.parse(dec.decode(b));
   if(!Array.isArray(records))throw Error("records");
   parsed.set(key,records);
  }catch(_){issue("BLOB_CORRUPT",String(key));}
 }
 for(const [key,v] of s.segments){
  if(!Array.isArray(key)||key.length!==2||!digest(key[0])||!integer(key[1])||!v||!digest(v.hash)){issue("REFERENCE_SHAPE",JSON.stringify(key));continue;}
  const [cut,i]=key;used.add(v.hash);
  if(!cuts.has(cut))issue("REFERENCE_WITHOUT_CUT",cut);
  const map=byCut.get(cut)||new Map();map.set(i,v);byCut.set(cut,map);
  if(!blobs.has(v.hash))issue("MISSING_BLOB",v.hash);
 }
 for(const [key] of blobs)if(!used.has(key))issue("ORPHAN_BLOB",String(key));
 for(const [key,c] of cuts){
  if(key==="active")continue;
  const m=manifests.get(key),refs=byCut.get(key)||new Map(),index=new Map();
  derived.set(key,index);
  if(!m){issue("MISSING_TRUSTED_MANIFEST",String(key));continue;}
  if(!c||!integer(c.cursor)||!integer(c.total)||c.cursor>c.total||c.total!==m.entries.length){issue("CUT_STATE",key);continue;}
  if(refs.size!==c.cursor)issue("COVERAGE",key);
  for(const [i] of refs)if(i>=c.cursor)issue("REFERENCE_OUTSIDE_PREFIX",key+":"+i);
  for(let i=0;i<c.cursor;i++){
   const v=refs.get(i),e=m.entries[i];
   if(!v||v.start!==e.start||v.count!==e.count||v.hash!==e.hash){issue("REFERENCE_MISMATCH",key+":"+i);continue;}
   const records=parsed.get(v.hash),raw=blobs.get(v.hash);
   if(!records||raw.length!==e.raw||records.length!==e.count){issue("SEGMENT_PAYLOAD",key+":"+i);continue;}
   for(const record of records){
    try{
     const [id,text]=identity(record);
     if(index.has(id)&&index.get(id)!==text)issue("SEGMENT_FACT_CONFLICT",key+":"+id);
     index.set(id,text);
    }catch(_){issue("SEGMENT_FACT_INVALID",key+":"+i);}
   }
  }
 }
 if(active&&active.digest!==null){
  const c=cuts.get(active.digest);
  if(!c||!manifests.has(active.digest)||c.cursor!==c.total)issue("ACTIVE_INCOMPLETE","active");
 }
 for(const [key,text] of s.facts){
  if(!Array.isArray(key)||key.length!==2||!digest(key[0])||typeof key[1]!=="string"){issue("FACT_KEY",JSON.stringify(key));continue;}
  const [cut,id]=key,map=actual.get(cut)||new Map();map.set(id,text);actual.set(cut,map);
  if(!derived.has(cut))issue("FACT_WITHOUT_CUT",cut);
  else if(derived.get(cut).get(id)!==text)issue("FACT_INDEX_MISMATCH",cut+":"+id);
 }
 for(const [cut,index] of derived)for(const [id,text] of index)if(actual.get(cut)?.get(id)!==text)issue("FACT_INDEX_MISSING",cut+":"+id);
 for(const [id,text] of s.local){
  try{
   const [key,value]=identity(JSON.parse(text));
   if(key!==id||value!==text)throw Error("local");
   const remote=derived.get(active?.digest)?.get(id);
   if(remote!==undefined&&remote!==text)issue("LOCAL_ACTIVE_CONFLICT",id);
  }catch(_){issue("LOCAL_INVALID",String(id));}
 }
 return {ok:errors.length===0,errors,counts:Object.fromEntries(stores.map(k=>[k,s[k].length]))};
}
window.L15Scrub={inspect};
})();
