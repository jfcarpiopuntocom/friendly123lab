'use strict';
const fs=require('node:fs');const source=fs.readFileSync('docs/idb-fotos.js','utf8');const start=source.indexOf('  async function rescatarDbPreAislamiento()'),end=source.indexOf('  /* G10b:',start);if(start<0||end<start)throw Error('boundaries');const original=source.slice(start,end);const oldCode="          const actual = await leerFotoSoloIdb(id);\n          if (!actual && await guardarFoto(id, bytes)) perchas++;",newCode="          if (await guardarFotoSiAusente(id, bytes)) perchas++;";if(original.split(oldCode).length!==2)throw Error('anchor');const candidate=original.replace(oldCode,newCode);
async function run(original,candidate){
 let checks=0;const eq=(a,b,l)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(l+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
 async function fixture(code,mode,legacy){
  const state=new Map(),evidence=new Set(),trace=[];let pending=null;
  if(mode==='already')state.set('shelf','new');
  if(mode==='race')pending='new';
  const window={AMG:{Aislamiento:{leerFotosDbPreAislamiento:async()=>({perchas:{shelf:legacy},blobs:{}})}}};
  const localStorage={setItem(){}},guardarFotoContenido=async b=>{evidence.add(b);return 'synthetic-hash';};
  const leerFotoSoloIdb=async id=>{const val=state.get(id);trace.push(['read',val??null]);if(pending){state.set(id,pending);trace.push(['concurrent-write',pending]);pending=null;}return val??null;};
  const guardarFoto=async(id,b)=>{state.set(id,b);trace.push(['write',b]);return true;};
  const guardarFotoSiAusente=async(id,b)=>{if(pending){state.set(id,pending);trace.push(['concurrent-write',pending]);pending=null;}if(state.has(id))return false;state.set(id,b);trace.push(['atomic-insert',b]);return true;};
  const fn=new Function('window','localStorage','guardarFotoContenido','leerFotoSoloIdb','guardarFoto','guardarFotoSiAusente','leerHashSoloIdb','guardarPorHash',code+';return rescatarDbPreAislamiento;')(window,localStorage,guardarFotoContenido,leerFotoSoloIdb,guardarFoto,guardarFotoSiAusente,async()=>null,async()=>true);
  const result=await fn();return{photo:state.get('shelf'),evidence:[...evidence],result,trace};
 }
 const red=await fixture(original,'race','old');eq(red.photo,'old','RED copy-only overwrites new photo');eq(red.trace,[['read',null],['concurrent-write','new'],['write','old']],'causal order');
 const green=await fixture(candidate,'race','old');eq(green.photo,'new','atomic candidate preserves new');eq(green.evidence,['old'],'old bytes preserved');
 for(let i=0;i<900;i++){
  const mode=['race','already','empty'][i%3],legacy='old-'+i;
  const a=await fixture(original,mode,legacy),b=await fixture(candidate,mode,legacy);
  eq(b.photo,mode==='empty'?legacy:'new','current photo');eq(b.evidence,[legacy],'historical bytes retained');
  if(mode!=='race'){eq(a.photo,b.photo,'stable equivalence');eq(a.result,b.result,'diagnostic parity');}
  else eq(b.result.perchas,0,'no insertion counted');
 }
 return{checks,scenarios:900,redWitnesses:1,scope:'actual rescue function with simulated ports; atomic primitive model only'};
}
run(original,candidate).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
