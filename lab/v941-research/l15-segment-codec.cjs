'use strict';
// Experimental transport only. Manifest digest must be obtained independently;
// hashes prove byte integrity, not origin, authorization or ledger completeness.
const {createHash}=require("node:crypto");
const {gzipSync,gunzipSync}=require("node:zlib");
const MAX_RAW=8*1024*1024, MAX_WIRE=MAX_RAW+65536;
const sha=b=>createHash("sha256").update(b).digest("hex");
function encode(records,size,compressed=true){
 if(!Array.isArray(records)||!Number.isSafeInteger(size)||size<1||size>4096)throw Error("invalid batch");
 const entries=[],buffers=[];
 for(let i=0;i<records.length;i+=size){
  const raw=Buffer.from(JSON.stringify(records.slice(i,i+size)));
  if(raw.length>MAX_RAW)throw Error("raw size limit");
  const wire=compressed?gzipSync(raw,{level:6}):raw;
  if(wire.length>MAX_WIRE)throw Error("wire size limit");
  entries.push({start:i,count:Math.min(size,records.length-i),raw:raw.length,wire:wire.length,hash:sha(raw)});
  buffers.push(wire);
 }
 const manifest=Buffer.from(JSON.stringify({version:1,compressed,count:records.length,entries}));
 return {manifest,digest:sha(manifest),body:Buffer.concat(buffers)};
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
function* read(manifest,digest,body){
 const m=validate(manifest,digest);
 let offset=0,count=0;
 for(const e of m.entries){
  if(body.length-offset<e.wire)return {complete:false,count,reason:"truncated"};
  const wire=body.subarray(offset,offset+e.wire);
  let raw,records;
  try{
   raw=m.compressed?gunzipSync(wire,{maxOutputLength:e.raw}):wire;
   if(raw.length!==e.raw||sha(raw)!==e.hash)throw Error("digest");
   records=JSON.parse(raw.toString("utf8"));
   if(!Array.isArray(records)||records.length!==e.count)throw Error("count");
  }catch(_){return {complete:false,count,reason:"invalid-segment"};}
  offset+=e.wire;count+=e.count;yield records;
 }
 return {complete:offset===body.length,count,reason:offset===body.length?null:"trailing-data"};
}
function decode(manifest,digest,body){
 const it=read(manifest,digest,body),records=[];
 let p;while(!(p=it.next()).done)for(const x of p.value)records.push(x);
 return {...p.value,records};
}
module.exports={encode,read,decode,MAX_RAW,MAX_WIRE};
