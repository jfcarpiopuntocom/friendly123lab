'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='src/app/app-inline-01.js',before=cp.execFileSync('git',['show','0841d258348609fbd4a934dfb4bb67ad4966bc19:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function extract(s){
 const a=s.indexOf('function _comisionFilaHtml('),b=s.indexOf('function renderPerchaCard(',a),c=s.indexOf('async function abrirEditorComisionista(id, pr)'),d=s.indexOf('/* Ir a la tarjeta de un cliente',c);
 assert.ok(a>=0&&b>a&&c>b&&d>c);return s.slice(a,b)+'\n'+s.slice(c,d);
}
async function probe(s,i,person,invalid){
 const trace=[],elements=new Map();
 const rows=[{dataset:{ocListo:'1'},querySelector(k){return {value:k==='.oc-com-hasta'?(invalid?'0':'125'):'27'};}}];
 function element(id){
 if(!elements.has(id)){const handlers={};elements.set(id,{id,handlers,style:{},value:id==='oc-com-base'?'25':id==='oc-com-casa'?'75':'5',checked:i%2===0,innerHTML:'',
 addEventListener(k,fn){trace.push(['bind',id,k]);handlers[k]=fn;},
 querySelector(k){return element(k);},querySelectorAll(k){return k==='.oc-com-fila'?rows:[];},
 insertAdjacentHTML(pos,html){trace.push(['insert',id,pos,html]);}});}
 return elements.get(id);
 }
 const window={t(k){trace.push(['t',k]);return (i%2?'ES:':'EN:')+k;},tf(k,v){trace.push(['tf',k,v]);return k+JSON.stringify(v);},OCI18n:{locale:()=>i%2?'es':'en'},OCPromotorasCache:[{id:'p',nombre:'<&artist',comisionBase:12}]};
 const document={getElementById:element},escHtml=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 const fetch=async(url,options)=>{trace.push(['fetch',url,options]);return {ok:true,json:async()=>({})};};
 const refresh=()=>trace.push(['refresh']);
 const api=new Function('window','document','escHtml','fetch','API','cargarPerchas','cargarComisiones','renderGestionPromotoras',extract(s)+';return {abrirEditorComision,abrirEditorComisionista};')(window,document,escHtml,fetch,'/synthetic',refresh,refresh,refresh);
 const v={nombre:'<&" '+i,promotoraId:i%3?'p':null,usarComisionPropia:i%4===0,comisionSocio:i%101,comisionBase:i%101,metaMensual:i,contribFija:i%9,minimoGarantizado:i%11,baseComision:['bruto','margen',null][i%3],rebajaEdad:{activa:i%2===0,pasos:[{dias:30,pct:10}]},escalasComision:Array.from({length:i%7},(_,j)=>({hasta:j*100+50,comision:j*10})),telefono:'<&',notas:'<&'};
 await (person?api.abrirEditorComisionista:api.abrirEditorComision)('id',v);
 const html=element('oc-comision-caja').innerHTML;
 for(let j=0;j<3;j++)element('oc-com-agregar').handlers.click();
 await element('oc-com-guardar').handlers.click();
 return {html,trace,msg:element('oc-com-msg').textContent,display:element('oc-comision-overlay').style.display};
}
test('L21 commission editors: 1000 generated inputs x2 editors preserve HTML, binding, insertion and simulated save trace',async()=>{
 for(let i=0;i<1000;i++)for(const person of [false,true]){
 const invalid=i%3===0;const a=await probe(before,i,person,invalid),b=await probe(after,i,person,invalid);
 assert.deepEqual(b,a,'editor '+i+' '+person);
 assert.equal(b.trace.filter(x=>x[0]==='insert').length,3);
 const calls=b.trace.filter(x=>x[0]==='fetch');assert.equal(calls.length,invalid?0:1);
 if(calls.length)assert.equal(calls[0][1],person?'/synthetic/promotoras/id':'/synthetic/ubicaciones/id');
 }
});
