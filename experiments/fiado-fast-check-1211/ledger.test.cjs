'use strict';
// NODE_PATH points to the test-only fast-check installation.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),fc=require('fast-check');
const root=process.env.FRIENDLY123_ROOT||'/workspace/friendly-123',window={};
vm.runInNewContext(fs.readFileSync(root+'/docs/cartera.js','utf8'),{window});
test('synthetic charges and payments reconcile in cents and replay once',()=>{
 fc.assert(fc.property(fc.integer({min:1,max:100000}),fc.integer({min:1,max:100000}),
 (debt,payment)=>{
  const c={id:'c',tipo:'cartera_cargo',ts:1,datos:{clienteId:'synthetic',monto:debt/100,opId:'debt'}},
   p={id:'p',tipo:'cartera_abono',ts:2,datos:{clienteId:'synthetic',monto:payment/100,opId:'customer-payment:synthetic'}},
   replay={...p,id:'p-replayed'};
  for(const facts of [[c,p],[c,p,replay],[replay,p,c]]){
   const result=window.AMG.Cartera.calcularSaldo(facts,'synthetic',[]);
   assert.equal(Math.round(result.saldo*100),payment-debt);
  }
 }),{seed:12112026,numRuns:5000});
});
test('negative control detects a replay given a different operation id',()=>{
 const charge={id:'c',tipo:'cartera_cargo',ts:1,datos:{clienteId:'synthetic',monto:10,opId:'debt'}};
 const payment={id:'p',tipo:'cartera_abono',ts:2,datos:{clienteId:'synthetic',monto:2,opId:'customer-payment:first'}};
 const altered={...payment,id:'q',datos:{...payment.datos,opId:'customer-payment:second'}};
 assert.notEqual(window.AMG.Cartera.calcularSaldo([charge,payment,altered],'synthetic',[]).saldo,-8);
});
