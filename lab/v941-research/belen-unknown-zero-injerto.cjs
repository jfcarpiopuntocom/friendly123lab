'use strict';
// Apply only to reconstructed and independently hash-checked Workshop candidate.
function amend(source){
 const anchor='  function visibleCommissionRows(view,sales){';
 const helper=String.raw`  // Visibility only: an absent agreement or invalid sale inputs are not
  // evidence of a settled zero. Do not alter the financial projection.
  function commissionZeroContextKnown(v){
    function nonnegative(x){
      return (typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x))&&Number(x)>=0&&Number(x)<=Number.MAX_SAFE_INTEGER;
    }
    return (v.noCommission===true||nonnegative(v.comisionPct))
      &&nonnegative(v.precioUnit)&&nonnegative(v.cantidad)&&Number(v.cantidad)>0;
  }
`;
 function replaceOnce(a,b){if(source.split(a).length!==2)throw Error("source anchor: "+a);source=source.replace(a,b);}
 replaceOnce(anchor,helper+anchor);
 replaceOnce('if(v.id!=null&&(v.direccionComision===','if(v.id!=null&&(!commissionZeroContextKnown(v)||v.direccionComision===');
 replaceOnce('var zero=amount===0&&!uncertain;','var zero=amount===0&&!uncertain&&commissionZeroContextKnown(v);');
 return source;
}
module.exports={amend};
if(require.main===module){
 const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict"),file=process.argv[2];
 assert(file);const s=fs.readFileSync(file,"utf8");assert.equal(crypto.createHash("sha256").update(s).digest("hex"),"9b9d2d4890cc19517a6b51a81e253d878a377cf9956ff1afa5b7296d9e51f1c2");
 fs.writeFileSync(file,amend(s));
 console.log("Visibility-only amendment applied to exact frozen candidate.");
}
