'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{chromium,webkit}=require('playwright');
const s=fs.readFileSync('src/dashboard/dashboard-main.js','utf8'),a=s.indexOf('  function ventaEsDeCliente('),b=s.indexOf('  /* ---------------------------------------------------------------- VISTAS',a),c=s.indexOf('    clientes: {'),d=s.indexOf('    ventas: {',c);
assert.ok(a>=0&&b>a&&c>=0&&d>c);
const api=s.slice(a,b)+'\nvar view={'+s.slice(c,d)+'};window.customerView=view.clientes;';
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])test('L02 '+name+' customer rows and actual recency column in native Tabulator',async()=>{
 const browser=await engine.launch({headless:true});
 try{
 const page=await browser.newPage();await page.route('**/*',r=>r.abort());
 await page.setContent('<!doctype html><div id="table"></div>');
 await page.addScriptTag({content:fs.readFileSync('node_modules/tabulator-tables/dist/js/tabulator.min.js','utf8')});
 await page.addScriptTag({content:"var datos={};"+api});
 const rows=await page.evaluate(()=>{
 Date.now=()=>Date.UTC(2026,10,30);
 datos={clientes:[{id:'a',nombre:'Ana'},{id:'b',nombre:' ANA '},{id:'c',nombre:'C'},{id:'d',nombre:'D'},{id:'e',nombre:'E'},{id:'f',nombre:'F',recencia:7}],ventas:[{clienteNombre:'ana',fecha:'2026-11-30'},{clienteId:'a',clienteNombre:'C',fecha:'2026-11-29'},{clienteNombre:'c',fecha:'2026-11-28'},{clienteId:'d',fecha:'invalid'},{clienteId:'e',fecha:'2026-12-01'}],cobertura:{ventas:true}};
 const rows=customerView.filas();const col=customerView.cols.find(x=>x.field==='recencia');
 // Test actual formatter with explicit locale source; avoid storage on about:blank.
 Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:()=> 'es'}});
 window.table=new Tabulator('#table',{data:rows,columns:[{title:'Customer',field:'id'},col],layout:'fitColumns'});
 return rows.map(r=>r.recencia??null);
 });
 assert.deepEqual(rows,[1,null,2,'pending','pending',7]);
 await page.waitForFunction(()=>document.querySelectorAll('.tabulator-row').length===6);
 const labels=await page.locator('.tabulator-row .tabulator-cell[tabulator-field="recencia"]').allTextContents();
 assert.deepEqual(labels,['1 día','nunca','2 días','pending','pending','7 días']);
 }finally{await browser.close();}
});
