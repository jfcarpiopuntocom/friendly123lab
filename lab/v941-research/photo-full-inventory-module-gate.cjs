'use strict';
const fs=require('node:fs');
const source=fs.readFileSync('docs/idb-fotos.js','utf8');
const minified=fs.readFileSync('docs/idb-fotos.min.js','utf8');
function candidate(code,minified){
 const before=minified?'console.error("[idb-fotos] hashesGuardados:",err),hashesLegado()':'console.error("[idb-fotos] hashesGuardados:", err); return hashesLegado();';
 const after=before.replace('hashesLegado()','hashesLegado().filter((k) => !k.endsWith(".full"))');
 if(code.split(before).length!==2)throw Error('expected exactly one inventory catch anchor');
 return code.replace(before,after);
}
async function run(source,minified){
 let checks=0,scenarios=0;
 const eq=(a,b,label)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
 async function fixture(code,entries,mode){
  const data=new Map(entries),log=[],writes=[];let opens=0;
  const storage={get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>{writes.push(k);data.set(k,v);}};
  const indexedDB={open(){opens++;throw Error('synthetic IDB open failure');}};
  const window={addEventListener(){}};if(mode==='failed-open')window.indexedDB=indexedDB;
  new Function('window','indexedDB','localStorage','console','setTimeout','clearTimeout',code)(window,indexedDB,storage,{error:(...x)=>log.push(x),warn(){}},()=>0,()=>{});
  const inv=await window.OCFotos.hashesGuardados(),exported=await window.OCFotos.leerTodosPorHash();
  return {inv,exported,opens,errors:log.length,writes,unchanged:JSON.stringify([...data])===JSON.stringify(entries)};
 }
 for(const [code,isMin] of [[source,false],[minified,true]]){
  const fixed=candidate(code,isMin);
  for(let i=0;i<200;i++){
   const items=[],exportExpected={},keys=[];
   for(let j=0;j<1+i%13;j++){
    const hash=(i*13+j).toString(16).padStart(64,'0');
    for(const suffix of ['', '.full']){
     const k=hash+suffix,v='data:image/jpeg;base64,'+String(j)+suffix;
     items.push(['f123_fotoblob_'+k,v]);exportExpected[k]=v;if(!suffix)keys.push(k);
    }
   }
   items.push(['unrelated','keep']);
   const old=await fixture(code,items,'failed-open'),fresh=await fixture(fixed,items,'failed-open'),unsupported=await fixture(fixed,items,'unsupported');
   eq(old.inv,Object.keys(exportExpected),'RED actual complete module');
   for(const result of [fresh,unsupported]){
    eq(result.inv,keys,'no full keys in sync inventory');eq(result.exported,exportExpected,'full export intact');eq(result.writes,[],'read only');eq(result.unchanged,true,'no mutation');
   }
   eq(fresh.opens,2,'both IDB failures exercised');eq(fresh.errors,2,'both fallback paths exercised');eq(unsupported.opens,0,'unsupported mode');scenarios++;
  }
 }
 return{checks,scenarios,sourceDelta:candidate(source,false).length-source.length,minifiedDelta:candidate(minified,true).length-minified.length,scope:'full source and served bundle, simulated open failure and localStorage, no file modifications'};
}
run(source,minified).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
