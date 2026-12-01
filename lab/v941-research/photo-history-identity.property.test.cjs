'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='docs/vista-perchas.js',before=cp.execFileSync('git',['show','ba17d77fc30b2bc88f2207ecb309c0cdc37429c0:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
const read=(src,list,legacy=[])=>{
 const a=src.indexOf('  async function historialFotosCheckpointsExacto()'),b=src.indexOf('  function photoVaultDiagnosticoHabilitado()',a);assert.ok(a>=0&&b>a);
 const window={OCTienda:{cuadernoId:()=> 'book'},OCSecure:{hashTexto:async raw=>raw}};
 const localStorage={getItem:k=>k==='f123_tienda_activa'?'tenant':JSON.stringify(k==='f123_caja_snapshots'?legacy:list)};
 return new Function('window','localStorage','let _historialFotosCheckpointsPromise=null;\n'+src.slice(a,b)+';return historialFotosCheckpointsExacto;')(window,localStorage)();
};
function packet(ubicaciones,{tenant='tenant',book='book',valid=true,confirmed=true,complete=true}={}){
 const contenido=JSON.stringify({datos:{instanceId:book,_recuperacion:{confirmado:confirmed,completo:complete,namespace:tenant,notebookId:book},ubicaciones,productos:[{id:'normal',fotoHash:'product-only'}]}});
 return {contenido,checksum:valid?contenido:'corrupt'};
}
function history(src,hist,histCheckpoints){const a=src.indexOf('historyHashes: async (id) => {'),b=src.indexOf('readPerId: async (id) => {',a);assert.ok(a>=0&&b>a);return new Function('hist','histCheckpoints','return ({'+src.slice(a,b).trim().replace(/,$/,'')+'}).historyHashes')(hist,histCheckpoints);}
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
test('checkpoint identity: a historical constructor ID cannot erase unrelated valid shelf evidence',async()=>{
 const r=await read(after,[packet([{id:'normal',fotoHash:'good'},{id:'constructor',fotoHash:'historic'}])]);
 assert.deepEqual(r.normal,['good'],'unrelated valid shelf evidence must survive inherited key');
 assert.ok(own(r,'constructor'));assert.deepEqual(r.constructor,['historic']);
});
test('history identity: absent inherited properties are not candidates, own exact keys are',async()=>{
 const ids=['constructor','__proto__','toString','hasOwnProperty','valueOf'];
 for(const id of ids){
  assert.deepEqual(await history(after,{},{})(id),[]);
  const h=Object.create({[id]:['foreign']});assert.deepEqual(await history(after,h,{})(id),[]);
  Object.defineProperty(h,id,{value:['exact','earlier'],enumerable:true});
  assert.deepEqual(await history(after,h,{[id]:['exact','check']})(id),['earlier','exact','check']);
 }
});
test('checkpoint identity: 1500 generated histories preserve exact evidence and reject foreign or corrupt snapshots',async()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const ids=['normal','s','constructor','__proto__','toString','hasOwnProperty','valueOf','0',0];
 for(let i=0;i<1500;i++){
  const lists=[],expected=new Map();
  for(let j=0;j<5;j++){
   const rows=Array.from({length:rnd(12)},()=>({id:ids[rnd(ids.length)],fotoHash:rnd(4)?'h'+rnd(9):null}));
   const kind=rnd(5),opts=kind===0?{tenant:'foreign'}:kind===1?{book:'foreign'}:kind===2?{valid:false}:kind===3?{confirmed:false}:{};
   lists.push({rows,kind,packet:packet(rows,opts)});
  }
  for(const {rows,kind} of lists.slice().reverse())if(kind===4)for(const r of rows){if(!r.fotoHash)continue;const k=String(r.id),h=String(r.fotoHash);if(!expected.has(k))expected.set(k,[]);if(!expected.get(k).includes(h))expected.get(k).push(h);}
  const got=await read(after,lists.map(x=>x.packet));
  assert.deepEqual(Object.keys(got).sort(),[...expected.keys()].sort(),'keys '+i);
  for(const [k,v] of expected){assert.ok(own(got,k));assert.deepEqual(got[k],v,'history '+i+' '+k);}
 }
});
test('checkpoint identity: 300 ordinary histories preserve historical output',async()=>{
 for(let i=0;i<300;i++){
 const p=[packet([{id:'normal',fotoHash:'h'+i},{id:'other',fotoHash:'h'+(i%3)}]),packet([{id:'normal',fotoHash:'new'+i}]),packet([{id:'normal',fotoHash:'wrong'}],{tenant:'foreign'})];
 assert.deepEqual(JSON.parse(JSON.stringify(await read(after,p))),JSON.parse(JSON.stringify(await read(before,p))));
 }
});
