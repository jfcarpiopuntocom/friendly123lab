'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs');
const source=fs.readFileSync('docs/core/finance-report.js','utf8');
const core=cp.execFileSync('git',['show','0494415101c9eaf6c426aa6ff910f2035b8541f9:docs/core/business-read-model.js'],{encoding:'utf8'});
const loadCore=s=>new Function('module','globalThis',s+';return module.exports')({exports:{}},{});
const load=(s,r=loadCore(core))=>new Function('module','globalThis','require',s+';return module.exports')({exports:{}},{},()=>r);
const edit=(s,a,b)=>{assert.equal(s.split(a).length,2,'mutation anchor');return s.replace(a,b);};
const sale=(id,loc)=>({id,ubicacionId:loc,fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:0,noCommission:true});
const exp=(id,loc,monto)=>({id,ubicacionId:loc,fecha:'2026-11-01',monto});
const sales=[sale('a','r1'),sale('b','r2'),sale('c','r3')];
const conflicted={sales,expenses:[exp('conflict','r1',2),exp('conflict','todas',3)]};
const normal={sales,expenses:[exp('general','todas',2),exp('direct','r1',3)]};
const hi={sales:[{...sale('a','r1'),precioUnit:90071992547409.9},{...sale('b','r1'),fecha:'2026-10-01',precioUnit:0,costoUnit:1,devuelta:true,fechaDevolucion:'2026-11-02'}],expenses:[exp('g','r1',1)],month:'2026-11'};
function conflictProperty(R){assert.ok(R.build(conflicted,false).slice(1).every(r=>r.result.expensesCents===null),'L28 expense conflicting copies');}
function generalProperty(R){assert.deepEqual(R.build(normal,false).slice(1).map(r=>r.result.expensesCents),[500,200,200],'L28 general expense evidence');}
function exactProperty(R){assert.equal(R.businessResult(hi).contributionCents,Number.MAX_SAFE_INTEGER,'L28 exact derived contribution');}
test('positive control: actual source satisfies all three properties',()=>{conflictProperty(load(source));generalProperty(load(source));exactProperty(loadCore(core));});
test('mutant dropping conflicting direct copies is killed',()=>{
 const s=edit(source,'if(keys.has(ALL)){put(ALL,g.repeats);continue;}','if(keys.has(ALL)){put(ALL,g.repeats.filter(v=>scopeKey(v)===ALL));continue;}');
 assert.throws(()=>conflictProperty(load(s)),/L28 expense conflicting copies/);
});
test('mutant dropping all general expenses is killed',()=>{
 const s=edit(source,'general.concat(expensesByScope.get(key)||[])','(expensesByScope.get(key)||[])');
 assert.throws(()=>generalProperty(load(s)),/L28 general expense evidence/);
});
test('mutant restoring early range check on derived total is killed',()=>{
 const s=edit(core,'out.contributionCents=out.inventoryExpenseUnclassified?null:sumCents([','out.contributionCents=out.inventoryExpenseUnclassified?null:sum([');
 assert.throws(()=>exactProperty(loadCore(s)),/L28 exact derived contribution/);
});
