const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
function pinned(path,sha){const s=fs.readFileSync(path,"utf8");assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex"),sha);return s;}
pinned("docs/core/payout-ledger.js","4d81fe67773cbb624f832349b6135faaf5d6c024");
const core=require("../../docs/core/payout-ledger.js");
function run(core,source,check) {
 const start=source.indexOf("  function _registrarPayout("),end=source.indexOf("  /* Compatibility for the historical rack-wide endpoint.",start);
 check(start>=0&&end>start,"source drift");
 const original=source.slice(start,end),anchor="    if(core.balancesByPayee(base).some",filter="const rows = core.balancesByPayee(base).filter";
 check(original.split(anchor).length===2&&original.split(filter).length===2,"anchor drift");
 const candidate=original.replace(anchor,"    const balances = core.balancesByPayee(base);\n    if(balances.some").replace(filter,"const rows = balances.filter");
 function invoke(s,input,body,role="dueno") {
   let calls=0;
   const wrapped={...core,balancesByPayee:f=>{calls++;return core.balancesByPayee(f)}};
   return new Function("core","input","body","role","getCalls",[
     "const _payoutCore=()=>core,_rolLocal=()=>role,payouts=input.payouts||[],payoutConflicts=input.payoutConflicts||[],ubicaciones=input.locations;",
     "const mesValido=x=>x,_payoutInput=()=>({...input}),_payoutMismaPeticion=()=>{throw Error('not part of this experiment')},uuid=()=> 'new',_payeeName=p=>p||'',_payeeType=()=> 'associate';",
     s,
     "return {result:_registrarPayout('r',body,'2026-11',{dryRun:true}),calls:getCalls()};"
   ].join("\n"))(wrapped,input,body,role,()=>calls);
 }
 let histories=0,successful=0,causal=0;
 for(let i=1;i<=1000;i++){
   const sales=Array.from({length:i%15},(_,j)=>({id:"s"+j,fecha:"2026-11-01",ubicacionId:"r",promotoraId:j%2?"p":"q",split:{montoComisionSocio:1+(i+j)%19}}));
   const input={sales,adjustments:[],locations:[{id:"r",nombre:"Rack"}],month:"2026-11",period:"2026-11",locationId:"r"};
   const body={opId:"new-op",paidAt:"2026-11-30T12:00:00Z",amountCents:i%3===0?1:undefined,...(i%4===0?{}:{payeeId:i%2?"p":"q"}),...(i%5===0?{sourceIds:["s0","s1"]}:{})};
   const before=JSON.stringify(input),a=invoke(original,input,body),b=invoke(candidate,input,body);
   check(JSON.stringify(a.result)===JSON.stringify(b.result),"full response parity "+i);
   check(JSON.stringify(input)===before,"input unchanged");
   check(b.calls===Math.min(a.calls,1),"call bound");
   if(a.calls===2){check(b.calls===1,"causal RED/GREEN");causal++;}
   if(b.result.ok){check(core.validatePayoutRecord(b.result.plan)===null,"valid plan");successful++;}
   histories++;
 }
 const n=1500,input={sales:Array.from({length:n},(_,i)=>({id:"s"+i,fecha:"2026-11-01",ubicacionId:"r",promotoraId:"p",split:{montoComisionSocio:2}})),locations:[{id:"r",nombre:"Rack"}],month:"2026-11",period:"2026-11",locationId:"r"};
 const body={payeeId:"p",opId:"new-op",paidAt:"2026-11-30T12:00:00Z",amountCents:100};
 const samples={baseline:[],candidate:[]};
 for(let i=0;i<7;i++)for(const [name,s] of (i%2?[["candidate",candidate],["baseline",original]]:[["baseline",original],["candidate",candidate]])){
   const t=Date.now(),r=invoke(s,input,body);samples[name].push(Date.now()-t);check(r.result.ok,"benchmark");
 }
 return {histories,successful,causal,samples,deltaCharacters:candidate.length-original.length};
}
console.log(JSON.stringify(run(core,pinned("docs/mock-backend.js","1f28f0bd0bcd987ef9eb6d85d3f37dd2a7b55ab6"),(v,m)=>assert.ok(v,m)),null,2));
