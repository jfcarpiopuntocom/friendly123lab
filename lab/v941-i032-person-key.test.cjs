const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const L=require(path.resolve(process.env.TARGET_LEDGER||"docs/core/ledger.js"));
const base=process.env.BASE_LEDGER?require(path.resolve(process.env.BASE_LEDGER)):null;
const sale=(id,k,monto)=>({id,productoId:"p",ubicacionId:"u",precioUnit:100,cantidad:1,fecha:"2026-11-30",split:{reparto:[{promotoraId:k,monto}]}});
const keys=["__proto__","constructor","toString","hasOwnProperty","valueOf","__defineGetter__","isPrototypeOf","propertyIsEnumerable","ordinary","0","a:b","é","e\u0301"];
test("every reserved beneficiary is an own finite numeric balance",()=>{
 for(const k of keys){const b=L.buildLedger({ventas:[sale("s",k,2)]}).balances.byPerson;
 assert.equal(Object.hasOwn(b,k),true,k);assert.equal(b[k],200,k);assert.equal(Object.getPrototypeOf(b),Object.prototype);
 assert.equal(JSON.parse(JSON.stringify(b))[k],200,k);}
});
test("seeded independent cents oracle, cancellation and replay",()=>{
 let seed=4291;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>8)%n;};
 for(let i=0;i<2000;i++){const expected=new Map(),ventas=[];
 for(let j=0,n=1+rand(25);j<n;j++){const k=keys[rand(keys.length)],c=1+rand(500),v=sale("s"+j,k,c/100);if(!rand(4))v.anulada=true;ventas.push(v);if(!rand(4))ventas.push({...v});expected.set(k,(expected.get(k)||0)+(v.anulada?0:c));}
 const b=L.buildLedger({ventas}).balances.byPerson;assert.deepEqual(b,Object.fromEntries(expected),"seed step "+i);assert.deepEqual(JSON.parse(JSON.stringify(b)),b);}
});
test("ordinary IDs retain exact historical outputs",()=>{
 if(!base)return;
 for(let i=0;i<100;i++){const ventas=Array.from({length:i},(_,j)=>sale("s"+j,"p"+j%11,(j+1)/100));assert.deepEqual(L.buildLedger({ventas}),base.buildLedger({ventas}));}
});
