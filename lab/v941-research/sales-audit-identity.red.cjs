'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const w={};vm.createContext(w);vm.runInContext(fs.readFileSync('docs/core/sales-audit.js','utf8'),w);
const audit=w.OCSalesAudit,core=require('../../docs/core/business-read-model.js');
const sale={id:'s',fecha:'2026-11-30T12:00:00Z',cantidad:1,precioUnit:17,costoUnit:0,formaPago:'cash',noCommission:true};
test('control: ordinary single receipt has same 1700 cents in audit and core',()=>{assert.equal(audit.report([sale]).netCents,1700);assert.equal(core.businessResult({sales:[sale]}).netCents,1700);});
test('RED F12: exact replay cannot double sales audit or cash',()=>{const sales=[sale,{...sale}];assert.equal(core.businessResult({sales}).netCents,1700);const r=audit.report(sales);assert.equal(r.netCents,1700,'audit replay must preserve net cents');assert.equal(r.cashCents,1700);});
test('RED F12: incompatible copies cannot become certified sales audit cash',()=>{for(const sales of [[sale,{...sale,precioUnit:19}],[{...sale,precioUnit:19},sale]]){const c=core.businessResult({sales});assert.equal(c.netCents,null);assert.ok(c.warnings.includes('conflicting-sale'));const r=audit.report(sales);assert.equal(r.netCents,null,'audit conflict must not become definitive revenue');assert.equal(r.cashCents,null);}});
