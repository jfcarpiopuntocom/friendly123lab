'use strict';
// Only test dependencies. Use NODE_PATH for fast-check 4.11 and dinero.js 2.0.2.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const fc=require('fast-check');
const {dinero,USD,multiply,add,toSnapshot}=require('dinero.js');
const src=fs.readFileSync(path.join(process.argv[2],'docs/plan-pagos-ui.js'),'utf8');
const start=src.indexOf('    function importeValido('),end=src.indexOf('    ["pp-monto", "pp-cuotas"',start);
assert(start>=0&&end>start);
const fields={'pp-monto':{},'pp-cuotas':{},'pp-resumen':{},'pp-frec':{value:'mensual'}};
const render=vm.runInNewContext(src.slice(start,end)+'\nresumir',{apertura:null,es:true,$:id=>fields[id],fmt:x=>'$'+x.toFixed(2)});
const usd=amount=>dinero({amount,currency:USD});
fc.assert(fc.property(fc.integer({min:1,max:10000000}),fc.integer({min:2,max:1200}),(amount,count)=>{
 fields['pp-monto'].value=amount/100;
 fields['pp-cuotas'].value=count;
 render();
 const summary=fields['pp-resumen'].textContent;
 let total=usd(0),n=0;
 for(const [,size,value] of summary.matchAll(/(\d+) × \$(\d+\.\d{2})/g)){
   n+=Number(size);
   total=add(total,multiply(usd(Math.round(Number(value)*100)),Number(size)));
 }
 assert.equal(n,count);
 assert.equal(toSnapshot(total).amount,amount);
}),{numRuns:10000,seed:Number(process.argv[3])});
console.log('10000 schedules reconciled in integer cents, seed',process.argv[3]);
