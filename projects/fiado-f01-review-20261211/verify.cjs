'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto');
const root=process.argv[2];
if(!root)throw Error('Usage: node verify.cjs /path/to/product-at-5d2e199');
function read(name,expected){
 const s=fs.readFileSync(path.join(root,'docs',name),'utf8');
 const blob=crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
 assert.equal(blob,expected);return s;
}
const core=read('plan-pagos.js','611813e60d8fbc8bdfe1b80ee2bc63e89c216894');
const ui=read('plan-pagos-ui.js','d06bc1cacbb56fdaf95bfbeb5d198894bef5acb3');
const start=ui.indexOf('    function resumir() {'),end=ui.indexOf('\n    ["pp-monto", "pp-cuotas", "pp-frec"]',start);
assert(start>=0&&end>start);
const summary=ui.slice(start,end);
const needle=': n + " payments " + cada + ". Regular amount: " + fmt(cuota) + "; final payment: " + fmt(ultima) + ".";';
const replacement=': n + " payments " + cada + ". " + (Math.round(cuota * 100) * (n - 1) > Math.round(totalPlan * 100) ? "Total: " + fmt(totalPlan) + "; payments vary by rounding." : "Regular amount: " + fmt(cuota) + "; final payment: " + fmt(ultima) + ".");';
assert.equal(summary.split(needle).length,2);
const fixed=summary.replace(needle,replacement);
function render(s,cents,n){
 const fields={'pp-monto':{value:cents/100},'pp-cuotas':{value:n},'pp-frec':{value:'mensual'},'pp-resumen':{}};
 vm.runInNewContext(s+'\nresumir();',{$:id=>fields[id],fmt:x=>'$'+Number(x).toFixed(2)});
 return fields['pp-resumen'].textContent;
}
(async()=>{
 const window={};vm.runInNewContext(core,{window});
 let tests=0,red=0,green=0,mutation=0,invariants=0;
 for(let cents=1;cents<=100;cents++)for(let n=2;n<=20;n++){
  const total=cents/100,plan={id:'p',tipo:'plan_pago_creado',ts:1,datos:{clienteId:'s',montoTotal:total,montoCuota:+(total/n).toFixed(2),numCuotas:n,primerVencimiento:new Date(2027,0,1).toISOString(),frecuencia:'mensual',diaAncla:1}};
  let prev=0,parts=[];
  for(let i=0;i<n;i++){
   const x=await window.AMG.PlanPagos.estadoDelPlan('s',new Date(2027,i,1),{todos:[plan]});
   const c=Math.round(x.esperadoAHoy*100);parts.push(c-prev);prev=c;
  }
  if(prev===cents&&parts.every(x=>x>=0))invariants++;
  function matches(s){
   const m=s.match(/Regular amount: \$(\d+\.\d+); final payment: \$(\d+\.\d+)/);
   if(m)return Math.round(Number(m[1])*100)*(n-1)+Math.round(Number(m[2])*100)===cents&&parts.slice(0,-1).every(v=>v===Math.round(Number(m[1])*100));
   return s.includes('Total: $'+total.toFixed(2)+'; payments vary by rounding.');
  }
  tests++;red+=Number(matches(render(summary,cents,n)));green+=Number(matches(render(fixed,cents,n)));mutation+=Number(matches(render(fixed.replace(replacement,needle),cents,n)));
 }
 assert.equal(invariants,1900);assert.equal(red,1653);assert.equal(green,1900);assert.equal(mutation,red);
 assert.equal(render(fixed,10000,3),'3 payments a month. Regular amount: $33.33; final payment: $33.34.');
 console.log(JSON.stringify({tests,red,green,mutation,invariants}));
})().catch(e=>{console.error(e);process.exitCode=1});
