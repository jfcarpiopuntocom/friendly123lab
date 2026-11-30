'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const current=fs.readFileSync('docs/mock-backend.js','utf8');
const old=execFileSync('git',['show','720eeb5c47f0209ac2a47161a63cdf02a25631d5:docs/mock-backend.js'],{encoding:'utf8'});
const start='        try { localStorage.setItem("f123_rescate_v4", raw); } catch (_) {}\n',end='        }, 800);';
const oldBlocks=[];let pos=0;
for(let k=0;k<2;k++){const i=old.indexOf(start,pos);assert.ok(i>=0);pos=old.indexOf(end,i)+end.length;oldBlocks.push(old.slice(i,pos));}
const a=current.indexOf('  function rescatarEstadoLegacyCorrupto(raw) {'),b=current.indexOf('  function cargarEstadoLocal() {',a);assert.ok(a>=0&&b>a);
const helper=current.slice(a,b);
assert.equal((current.match(/rescatarEstadoLegacyCorrupto\(raw\);/g)||[]).length,2);
function run(code,{lang,fail,existing,body,raw,repeat}){
 const log=[],queue=[],nodes=new Map();
 if(existing)nodes.set('oc-estado-corrupto-aviso',{});
 const localStorage={setItem(k,v){log.push(['set',k,v]);if(fail)throw Error('synthetic quota')}};
 const parent={appendChild(n){nodes.set(n.id,n);log.push(['append',n.id,n.role,n.style.cssText,n.innerHTML]);}};
 const document={body:body?parent:null,documentElement:parent,getElementById:id=>nodes.get(id)||null,
 createElement(tag){log.push(['create',tag]);return {style:{},setAttribute(k,v){this[k]=v},addEventListener(k,f){this[k]=f},remove(){nodes.delete(this.id);log.push(['dismiss',this.id])}}}};
 const window={OCI18n:{getLang(){if(lang==='throws')throw Error('synthetic i18n');return lang}}};
 const setTimeout=(f,ms)=>{log.push(['schedule',ms]);queue.push(f)};
 const execute=new Function('localStorage','document','window','setTimeout','raw',code);
 execute(localStorage,document,window,setTimeout,raw);
 if(repeat)execute(localStorage,document,window,setTimeout,raw);
 for(const f of queue)f();
 const n=nodes.get('oc-estado-corrupto-aviso');if(n&&n.click)n.click();
 return log;
}
test('legacy invalid JSON and invalid parsed backup share exact byte rescue, timing, DOM, i18n and dismissal',()=>{
 let count=0;
 for(const lang of ['es','en','throws'])for(const fail of [true,false])for(const existing of [true,false])for(const body of [true,false])for(const raw of ['{truncated','{"invalid":true}','[]','ñ\u0000'])for(const repeat of [true,false]){
 const input={lang,fail,existing,body,raw,repeat},actual=run(helper+'\nrescatarEstadoLegacyCorrupto(raw);',input);
 for(const source of oldBlocks)assert.deepEqual(actual,run(source,input));
 assert.ok(actual.some(x=>x[0]==='set'&&x[2]===raw));
 count++;
 }
 assert.equal(count,192);
});
