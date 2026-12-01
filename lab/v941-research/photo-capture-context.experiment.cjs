'use strict';
const fs=require('node:fs');const assert=require('node:assert/strict');const s=fs.readFileSync('docs/vista-perchas.js','utf8');const a=s.indexOf("  inputFoto.addEventListener('change',"),b=s.indexOf('  // ── un solo listener delegado',a);assert.ok(a>=0&&b>a);const original=s.slice(a,b);const needle="      const ok = window.OCFotos ? await window.OCFotos.guardarFoto(id, dataUrl) : false;";assert.ok(original.includes(needle));const candidate=original.replace(needle,'      if (!mismoCuaderno()) return;\n'+needle);
async function run(original,candidate){
 let checks=0;const eq=(a,b,label)=>{checks++;if(a!==b)throw Error(label+': '+String(a)+' != '+String(b));};
 async function scenario(src,switchBefore,changeDuring=false) {
  let lic='A',handler,finishResize,local=[],remote=[],alerts=[],reloaded=0;
  const inputFoto={files:[{}],value:'',addEventListener:(name,fn)=>{if(name==='change')handler=fn;}};
  const window={OCTienda:{licenciaActual:()=>lic},OCFotos:{guardarFoto:async(id,bytes)=>{local.push([lic,id,bytes]);if(changeDuring)lic='B';return true;},guardarFotoContenido:async()=> 'hash'},addEventListener:()=>{}};
  const redimensionar=(file,fn)=>{finishResize=fn;};
  const preimagenFotoDe=()=>({expectedFotoHash:null,expectedFotoRev:null});
  const fetch=async(url,opts)=>{remote.push([lic,url,opts.body]);return {ok:true,status:200};};
  new Function('window','inputFoto','redimensionar','preimagenFotoDe','fetch','alert','cargar','API','let perchaFotoPendiente="shelf",fotoCache={};\n'+src)(window,inputFoto,redimensionar,preimagenFotoDe,fetch,x=>alerts.push(x),()=>{reloaded++;},'/api');
  handler();if(switchBefore)lic='B';await finishResize('synthetic-bytes');return{local,remote,alerts,reloaded};
 }
 const red=await scenario(original,true);eq(red.local.length,1,'RED local write after switch');eq(red.local[0][0],'B','RED writes in current synthetic store');eq(red.remote.length,0,'existing pointer guard');
 const fixed=await scenario(candidate,true);eq(fixed.local.length,0,'candidate prevents local write');eq(fixed.remote.length,0,'candidate prevents remote write');
 const oldStable=await scenario(original,false),newStable=await scenario(candidate,false);eq(JSON.stringify(oldStable),JSON.stringify(newStable),'stable context complete trace');
 const during=await scenario(candidate,false,true);eq(during.local.length,1,'in-flight write remains possible');eq(during.remote.length,0,'no remote pointer after switch');
 for(let i=0;i<300;i++){const sw=i%3!==0;const x=await scenario(candidate,sw);eq(x.local.length,sw?0:1,'local write count');eq(x.remote.length,sw?0:1,'remote write count');}
 return{checks,scenarios:300,redWitnesses:1,remainingBoundary:'in-flight persistence and cached DB handle not certified'};
}
run(original,candidate).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
