'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'bb11ca8f84d0064fa8ecea957c9430f37bc45d98');
const {IDBFactory}=createRequire(path.join(root,'package.json'))('fake-indexeddb');
const load=n=>import(pathToFileURL(path.join(root,'src',n)).href);
const src=fs.readFileSync(path.join(root,'docs/sync-yjs.js'),'utf8');
const i=src.indexOf('  function publicarOpLocal(op) {'),j=src.indexOf('  var _tOps =',i);
assert(i>=0&&j>i);
const bind=API=>new Function('API',src.slice(i,j)+'\nreturn publicarOpLocal;')(API);
const NS='a'.repeat(64),LICENSE='F123-SYNT-C21FAILBK';
const command={license:LICENSE,opId:'customer-payment:cross-store-001',kind:'credit.customer.payment.record',clienteId:'synthetic-client',amountCents:200};
const op={opId:command.opId,tipo:'abono',deviceId:'synthetic-A',payload:{clienteId:command.clienteId,monto:2,amountCents:200,opId:command.opId}};
test('scope counterexample: independent device cannot infer A custody from empty local store',async()=>{
 const {createTypedOpsIdbStore}=await load('port2-typed-ops-idb-store.mjs');
 const {createTypedOpsReconciler}=await load('port2-typed-ops-reconciler.mjs');
 const {createVerifiedCrossDeviceFailbackCoordinator}=await load('port2-cross-device-failback.mjs');
 const inbox=new Map(),attempts=[];
 const make=(indexedDB,label)=>{
  const store=createTypedOpsIdbStore({indexedDB,namespace:NS});
  const reconciler=createTypedOpsReconciler({store,isVisible:()=>true,schedule:()=>1,cancelSchedule:()=>{},dispatch:async cmd=>{
   attempts.push(label);const prior=inbox.get(cmd.opId);if(prior)assert.deepEqual(cmd,prior);else inbox.set(cmd.opId,cmd);
   return {committed:false,duplicate:!!prior,fallbackLegacy:false,reconcileRequired:true,retryTarget:'same-do-only',stage:'queued-not-committed',status:prior?200:202};
  }});
  const coordinator=createVerifiedCrossDeviceFailbackCoordinator({store,reconciler,isVisible:()=>true,openCatalogSession:async()=>({frozenHead:'synthetic-head',close(){},isActive:()=>true})});
  const API={opsMap:new Map(),modoCorte20Activo:false,coordinadorCorte20:coordinator,__port2DurableFenceAvailable:true};
  return {store,coordinator,API,publish:bind(API)};
 };
 const dbA=new IDBFactory(),dbB=new IDBFactory();
 let a=make(dbA,'A'),b=make(dbB,'B');
 try{
  assert.equal((await a.coordinator.activate20()).ok,true);
  assert.equal((await a.coordinator.submitCommercial(command)).committed,false);
  await a.coordinator.failbackToLegacy('test outage');
  assert.equal(inbox.size,1);
  assert.equal(await a.coordinator.canDispatchOnLegacy(op.opId),false);
  assert.equal(await b.coordinator.canDispatchOnLegacy(op.opId),true);
  // Inject same previously issued operation to both publishers: not evidence
  // that the product currently hands off/replays such an operation to B.
  a.publish(op);b.publish(op);
  await new Promise(resolve=>setImmediate(resolve));
  // Wait for the actual asynchronous IDB reads, without sleeps or new sends.
  for(let k=0;k<100&&b.API.opsMap.size===0;k++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(a.API.opsMap.size,0);
  assert.deepEqual(b.API.opsMap.get(op.opId),op);
  assert.equal((await b.store.loadAll()).length,0);
  // If B instead reaches the SAME inbox, duplicate reception is idempotent.
  assert.equal((await b.coordinator.activate20()).ok,true);
  const replay=await b.coordinator.submitCommercial(command);
  assert.equal(replay.committed,false);assert.equal(replay.duplicate,true);
  assert.equal(inbox.size,1);assert.deepEqual(attempts,['A','B']);
  await b.coordinator.failbackToLegacy('B handoff');
  assert.equal(await b.coordinator.canDispatchOnLegacy(op.opId),false);
  a.coordinator.destroy();a=make(dbA,'A-reopened');
  assert.equal(await a.coordinator.canDispatchOnLegacy(op.opId),false);
  assert.equal((await a.store.loadAll()).length,1);
 }finally{a.coordinator.destroy();b.coordinator.destroy();}
});
// Explicit counterexample to GLOBAL fence claims; not a regression assertion
// that product must permit B publishing A's op. No actual legacy ledger or
// economic effect executed; reachability via legitimate handoff unproven.
