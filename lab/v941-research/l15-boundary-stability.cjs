'use strict';
// Experimental record-level content-defined boundaries. No change of order,
// identity or record contents. Hash for boundaries is NOT a security digest.
const {createHash}=require("node:crypto");
const sha=b=>createHash("sha256").update(b).digest("hex");
function boundary(bytes){let h=2166136261;for(const v of bytes)h=Math.imul(h^v,16777619);return h>>>0;}
function* segment(source,mode="fixed",{target=256,min=64,max=1024,maxRaw=8*1024*1024}={}){
 if(!["fixed","content"].includes(mode)||!Number.isSafeInteger(target)||target<2||target>4096||(target&(target-1))!==0||!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<1||min>target||max<target||max>4096||!Number.isSafeInteger(maxRaw)||maxRaw<2||maxRaw>8*1024*1024)throw Error("invalid limits");
 let parts=[],size=2;
 function flush(){const raw=Buffer.from("["+parts.join(",")+"]");if(raw.length!==size)throw Error("byte accounting");parts=[];size=2;return {raw,hash:sha(raw),count:JSON.parse(raw).length};}
 for(const v of source){
  const json=JSON.stringify(v);if(typeof json!=="string")throw Error("not JSON");
  const bytes=Buffer.from(json);if(bytes.length+2>maxRaw)throw Error("record too large");
  if(parts.length&&size+1+bytes.length>maxRaw)yield flush();
  size+=bytes.length+(parts.length?1:0);parts.push(json);
  const n=parts.length;
  if(mode==="fixed"?n===target:n===max||(n>=min&&(boundary(bytes)&(target-1))===0))yield flush();
 }
 if(parts.length)yield flush();
}
module.exports={segment,boundary};
