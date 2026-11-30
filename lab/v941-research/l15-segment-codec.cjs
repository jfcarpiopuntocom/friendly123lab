'use strict';
// Experimental transport only. Manifest digest must be obtained independently;
// hashes prove byte integrity, not origin, authorization or ledger completeness.
const {createHash}=require("node:crypto");
const {gzipSync,gunzipSync}=require("node:zlib");
const MAX_RAW=8*1024*1024, MAX_WIRE=MAX_RAW+65536;
const sha=b=>createHash("sha256").update(b).digest("hex");
function encodeTo(records,size,emit,compressed=true){
 if(!records||typeof records[Symbol.iterator]!=="function"||!Number.isSafeInteger(size)||size<1||size>4096)throw Error("invalid batch");
 const entries=[];let batch=[],count=0;
 function flush(){
  const raw=Buffer.from(JSON.stringify(batch));
  if(raw.length>MAX_RAW)throw Error("raw size limit");
  const wire=compressed?gzipSync(raw,{level:6}):raw;
  if(wire.length>MAX_WIRE)throw Error("wire size limit");
  const next=count+batch.length;
  if(!Number.isSafeInteger(next))throw Error("count");
  emit(wire);
  entries.push({start:count,count:batch.length,raw:raw.length,wire:wire.length,hash:sha(raw)});
  count=next;batch=[];
 }
 for(const record of records){batch.push(record);if(batch.length===size)flush();}
 if(batch.length)flush();
 const manifest=Buffer.from(JSON.stringify({version:1,compressed,count,entries}));
 return {manifest,digest:sha(manifest)};
}
function encode(records,size,compressed=true){
 const buffers=[];
 return {...encodeTo(records,size,wire=>buffers.push(wire),compressed),body:Buffer.concat(buffers)};
}
function validate(manifest,digest){
 if(sha(manifest)!==digest)throw Error("manifest digest");
 const m=JSON.parse(manifest.toString("utf8"));
 if(m.version!==1||typeof m.compressed!=="boolean"||!Number.isSafeInteger(m.count)||m.count<0||!Array.isArray(m.entries))throw Error("manifest shape");
 let next=0;
 for(const e of m.entries){
  if(e.start!==next||!Number.isSafeInteger(e.count)||e.count<1||e.count>4096||!Number.isSafeInteger(e.raw)||e.raw<2||e.raw>MAX_RAW||!Number.isSafeInteger(e.wire)||e.wire<1||e.wire>MAX_WIRE||typeof e.hash!=="string"||!/^[0-9a-f]{64}$/.test(e.hash))throw Error("segment shape");
  next+=e.count;if(!Number.isSafeInteger(next))throw Error("count");
 }
 if(next!==m.count)throw Error("manifest count");
 return m;
}
// Each segment is verified in isolation before yield. The final complete
// marker requires all declared segments and no trailing bytes.
function* readFrom(manifest,digest,take){
 const m=validate(manifest,digest);
 let count=0;
 for(const e of m.entries){
  const wire=take(e.wire);
  if(!Buffer.isBuffer(wire)||wire.length!==e.wire)return {complete:false,count,reason:"truncated"};
  let raw,records;
  try{
   raw=m.compressed?gunzipSync(wire,{maxOutputLength:e.raw}):wire;
   if(raw.length!==e.raw||sha(raw)!==e.hash)throw Error("digest");
   records=JSON.parse(raw.toString("utf8"));
   if(!Array.isArray(records)||records.length!==e.count)throw Error("count");
  }catch(_){return {complete:false,count,reason:"invalid-segment"};}
  count+=e.count;yield records;
 }
 const extra=take(1);
 if(!Buffer.isBuffer(extra))throw Error("invalid reader");
 const complete=extra.length===0;
 return {complete,count,reason:complete?null:"trailing-data"};
}
function* read(manifest,digest,body){
 let offset=0;
 return yield* readFrom(manifest,digest,n=>{
  const bytes=body.subarray(offset,offset+n);offset+=bytes.length;return bytes;
 });
}
function decode(manifest,digest,body){
 const it=read(manifest,digest,body),records=[];
 let p;while(!(p=it.next()).done)for(const x of p.value)records.push(x);
 return {...p.value,records};
}
module.exports={encode,encodeTo,read,readFrom,decode,validateManifest:validate,MAX_RAW,MAX_WIRE};
