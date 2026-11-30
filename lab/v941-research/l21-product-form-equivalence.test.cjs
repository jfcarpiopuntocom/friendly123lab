'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='src/app/app-inline-01.js',old=cp.execFileSync('git',['show','11c7647a06536d032189c78a37ee0ec946b3a41e:'+path],{encoding:'utf8'}),now=fs.readFileSync(path,'utf8');
const style='style="width:100%;padding:8px;margin-top:4px;border:2px solid var(--azul-medio);border-radius:5px;"';
function render(src,modal,env){
 const marker=modal?'async function abrirAltaProducto()':'function mostrarFormNuevoProducto(';
 const st=src.indexOf(marker),i=src.indexOf('.innerHTML = '+String.fromCharCode(96),st)+'.innerHTML = '.length;
 const close=modal?'\n    </div>'+String.fromCharCode(96):'\n  '+String.fromCharCode(96);
 const end=src.indexOf(close+';',i)+close.length;
 assert.ok(st>=0&&i>st&&end>i);
 const h=src.includes('function ocAltaTipoPrecioHtml()')?src.slice(src.indexOf('function ocAltaTipoPrecioHtml()'),src.indexOf('function mostrarFormNuevoProducto(')):'';
 return new Function('t','escHtml','preciosEntradaHtml','flechaComisionHtml','codigoEscaneado','perchasAlta','ubicacionActual','inp',h+'return '+src.slice(i,end))(...env);
}
function environment(i){
 const calls=[];
 const t=k=>{calls.push(['t',k]);return (i%2?'ES:':'EN:')+k;};
 const esc=v=>{calls.push(['esc',v]);return String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');};
 const env=[t,esc,(...a)=>{calls.push(['prices',a]);return 'PRICE';},(...a)=>{calls.push(['arrow',a]);return 'ARROW';},i%3?"a'"+i:'',Array.from({length:i%7},(_,j)=>({id:'x'+j,nombre:'<&'+j})),i%2?'x0':'x3',style];
 return {env,calls};
}
test('L21 two existing creation forms preserve exact HTML and helper call trace',()=>{
 for(let i=0;i<1000;i++)for(const modal of [false,true]){
 const a=environment(i),b=environment(i);
 assert.equal(render(now,modal,b.env),render(old,modal,a.env),'render '+i+' '+modal);
 assert.deepEqual(b.calls,a.calls,'call trace '+i+' '+modal);
 }
});
