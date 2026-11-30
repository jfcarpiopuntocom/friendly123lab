'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const RM=require('../../docs/core/business-read-model.js');
const source=fs.readFileSync('docs/core/finance-report.js','utf8');
const load=(s,r=RM)=>new Function('module','globalThis','require',s+';return module.exports')({exports:{}},{},()=>r);
const old=load(cp.execFileSync('git',['show','81e668c36dc90d6ee28e0ef650d6a959b881d76d:docs/core/finance-report.js'],{encoding:'utf8'})),now=load(source);
const sale=(id,loc,extra={})=>({id,ubicacionId:loc,eventoId:loc,fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:5,noCommission:true,...extra});
const adj=(id,ventaId,extra={})=>({id,ventaId,fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1,...extra});
const period={from:'2026-11-01',to:'2026-11-30'};
test('L02 adjustment scope: 6000 histories preserve every field in both modes',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const ids=['a','b','c','d',null,'',0,'0',[],2,'__proto__'],loc=['r1','r2','r3',null,'',0,[],2,'2','todas'],dates=['2026-11-01','2026-10-01',null,'bad','2026-11-30'],money=[0,1,3.51,-2,null,'invalid',90071992547409.9];
 for(let i=0;i<6000;i++){
 const sales=Array.from({length:rnd(22)},()=>({id:ids[rnd(ids.length)],ubicacionId:loc[rnd(loc.length)],eventoId:loc[rnd(loc.length)],fecha:dates[rnd(dates.length)],cantidad:1,precioUnit:rnd(50),costoUnit:rnd(10),noCommission:true,borrado:rnd(8)===0,anulada:rnd(8)===0,devuelta:rnd(4)===0,fechaDevolucion:dates[rnd(dates.length)]}));
 sales.push(sale('known1','r1'),sale('known2','r2'));
 const adjustments=Array.from({length:rnd(24)},()=>({id:ids[rnd(ids.length)],ventaId:[...ids,'known1','known2','missing'][rnd(ids.length+3)],fecha:dates[rnd(dates.length)],montoComisionSocio:money[rnd(money.length)],montoNetoDueno:money[rnd(money.length)],tipo:['devolucion','recalculo-retroactivo','normal',undefined][rnd(4)],borrado:rnd(8)===0}));
 if(adjustments.length&&rnd(2))adjustments.push({...adjustments[0]});
 const expenses=Array.from({length:rnd(10)},(_,j)=>({id:'g'+j,ubicacionId:loc[rnd(loc.length)],eventoId:loc[rnd(loc.length)],fecha:dates[rnd(dates.length)],monto:money[rnd(money.length)]}));
 const input={sales,adjustments,expenses,period,coverage:{adjustments:rnd(10)!==0},zone:['America/Guayaquil','UTC',undefined][rnd(3)]},saved=structuredClone(input);
 for(const mode of [false,true])assert.deepEqual(now.build(input,mode),old.build(input,mode),'seed '+i+' '+mode);
 assert.deepEqual(input,saved);
 }
});
test('L02 adjustment scope: linked historical sale and cross-scope adjustment conflicts survive',()=>{
 const sales=[sale('old','a',{fecha:'2026-10-01'}),sale('new','b'),sale('c','c')];
 const adjustments=[adj('same','old'),adj('same','new',{montoNetoDueno:-2}),adj('orphan','missing')];
 for(const mode of [false,true])for(const a of [adjustments,adjustments.slice().reverse()]){
 const input={sales,adjustments:a,period},r=now.build(input,mode);assert.deepEqual(r,old.build(input,mode));
 assert.equal(r[1].result.houseShareCents,null);assert.equal(r[2].result.houseShareCents,null);assert.equal(r[3].result.houseShareCents,3500);
 }
 const input={sales,adjustments:[adj('legitimate','old')],period};
 const r=now.build(input,false);assert.equal(r[1].result.houseAdjustmentsCents,-100);assert.deepEqual(r,old.build(input,false));
});
test('L02 adjustment scope: cap bounds adversarial expansion even for singleton adjustment',()=>{
 const sales=Array.from({length:40},(_,i)=>sale('same','r'+i)),adjustments=[adj('one','same')];
 // Existing sales index already falls back on this adversarial input.
 const input={sales,adjustments,period};assert.deepEqual(now.build(input,false),old.build(input,false));
 // A single conflicting sale ID touches two scopes; sales index remains bounded,
 // but adjustment index would expand a singleton past a zero remaining budget.
 const narrow={sales:[sale('x','a'),sale('x','b'),sale('y','c'),sale('z','d')],adjustments:[adj('same','x'),adj('same','y')],period};
 let original=0;const p=load(source,{...RM,businessResult(i){if(i.adjustments===narrow.adjustments)original++;return RM.businessResult(i)}});
 assert.deepEqual(p.build(narrow,false),old.build(narrow,false));assert.equal(original,5);
});
test('L02 adjustment scope: causal scan count is 2N for disjoint references',()=>{
 const n=1000,sales=Array.from({length:n},(_,i)=>sale('s'+i,'r'+i%100)),adjustments=Array.from({length:n},(_,i)=>adj('a'+i,'s'+i));
 let scanned=0;const p=load(source,{...RM,businessResult(i){scanned+=(i.adjustments||[]).length;return RM.businessResult(i)}});
 const input={sales,adjustments,period};assert.deepEqual(p.build(input,false),old.build(input,false));
 assert.equal(scanned,2*n,'must avoid full adjustment scan per scope');
 assert.equal(p.build(input,false)[0].result.houseAdjustmentsCents,-100*n);
});
test('L28 mutant that drops the other adjustment copy loses cross-scope conflict',()=>{
 const input={sales:[sale('x','a'),sale('y','b')],adjustments:[adj('same','x'),adj('same','y',{montoNetoDueno:-2})],period};
 const property=p=>assert.ok(p.build(input,false).slice(1).every(r=>r.result.warnings.includes('conflicting-adjustment')),'all affected adjustment scopes must quarantine');
 property(now);
 const anchor='adjustmentsByScope=recordsByScope(input.adjustments,a=>scopes.get(String(a.ventaId||\'\'))||[],true);';
 assert.equal(source.split(anchor).length,2);
 const mutant=load(source.replace(anchor,"adjustmentsByScope=recordsByScope(input.adjustments.filter((a,i,all)=>all.findIndex(b=>b.id===a.id)===i),a=>scopes.get(String(a.ventaId||''))||[],true);"));
 assert.throws(()=>property(mutant),/all affected adjustment scopes must quarantine/);
});
