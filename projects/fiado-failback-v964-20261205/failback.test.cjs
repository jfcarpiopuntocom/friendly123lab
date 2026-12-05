'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createRequire}=require('node:module'),{execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'bb11ca8f84d0064fa8ecea957c9430f37bc45d98');
const {IDBFactory}=createRequire(path.join(root,'package.json'))('fake-indexeddb');
const load=n=>import(pathToFileURL(path.join(root,'src',n)).href);
const LICENSE='F123-SYNT-C21FAILBK',NS='a'.repeat(64);
for(const scenario of ['queued-202','queued-200','lost-ack','503','auth-after-uncertainty','conflict-409']){
test('customer payment custody: '+scenario,async()=>{
 const {createTypedOpsIdbStore}=await load('port2-typed-ops-idb-store.mjs');
 const {createTypedOpsReconciler}=await load('port2-typed-ops-reconciler.mjs');
 const {createVerifiedCrossDeviceFailbackCoordinator}=await load('port2-cross-device-failback.mjs');
 const {creditPaymentCommandFromDurableFact}=await load('credit-payment-command.mjs');
 const indexedDB=new IDBFactory(),opId='customer-payment:synthetic-'+scenario;
 const command=await creditPaymentCommandFromDurableFact({license:LICENSE,opId,readPersistedFacts:async()=>[{tipo:'cartera_abono',datos:{opId,clienteId:'synthetic-client',monto:2}}]});
 assert.equal(command.amountCents,200);
 let phase=0,posts=0;
 const pending={committed:false,fallbackLegacy:false,reconcileRequired:true,retryTarget:'same-do-only',retryable:true,stage:'queued-not-committed',status:202};
 const dispatch=async cmd=>{
  posts++;assert.deepEqual(cmd,command);
  if(scenario==='conflict-409')return {committed:false,quarantine:true,status:409,fallbackLegacy:false};
  if(phase===0){
   if(scenario==='lost-ack')throw Error('synthetic lost ACK');
   return {...pending,status:scenario==='queued-200'?200:scenario==='503'?503:202};
  }
  if(scenario==='auth-after-uncertainty'&&phase===1)return {committed:false,fallbackLegacy:true,stage:'auth-denied',status:403};
  return {...pending,status:200}; // still queued, NEVER invent a business ACK for customer payments
 };
 const make=()=>{
  const store=createTypedOpsIdbStore({indexedDB,namespace:NS});
  const reconciler=createTypedOpsReconciler({store,dispatch,schedule:()=>1,cancelSchedule:()=>{},isVisible:()=>true});
  const coordinator=createVerifiedCrossDeviceFailbackCoordinator({store,reconciler,isVisible:()=>true,openCatalogSession:async()=>({frozenHead:'synthetic-head',close(){},isActive:()=>true})});
  return {store,reconciler,coordinator};
 };
 let h=make();
 try{
  assert.equal((await h.coordinator.activate20()).ok,true);
  const first=await h.coordinator.submitCommercial(command);
  assert.equal(first.committed,false);assert.equal(first.fallbackLegacy,false);
  await h.coordinator.failbackToLegacy('synthetic outage');
  assert.equal(await h.coordinator.canDispatchOnLegacy(opId),false);
  assert.equal(await h.coordinator.canDispatchOnLegacy('customer-payment:fresh-12345'),true);
  h.coordinator.destroy();h=make();
  assert.equal(await h.coordinator.canDispatchOnLegacy(opId),false);
  phase=1;
  const before=posts;
  const drained=await h.coordinator.drainLatchedSameDo();
  if(scenario==='conflict-409'){assert.equal(drained.attempted,0);assert.equal(posts,before);}
  else{assert.equal(drained.attempted,1);assert.equal(drained.results[0].committed,false);assert.equal(drained.results[0].fallbackLegacy,false);}
  assert.equal(await h.coordinator.canDispatchOnLegacy(opId),false);
  assert.equal((await h.store.loadAll()).length,1);
  assert.deepEqual((await h.store.loadAll())[0].command,command);
  assert.deepEqual(await h.store.loadCommittedOpIds(),[]);
 }finally{h.coordinator.destroy();}
});
}
// Scope: production modules, synthetic transport, fake-indexeddb; not physical devices or a deployed DO.
