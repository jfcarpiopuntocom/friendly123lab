// Lab only: source-extracted validators and merge, no HTTP, IDB or network.
const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
function pinned(path,sha){const s=fs.readFileSync(path,"utf8");assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex"),sha);return s;}
pinned("docs/core/payout-ledger.js","4d81fe67773cbb624f832349b6135faaf5d6c024");const core=require("../../docs/core/payout-ledger.js");
function run(core,source,check) {
 function cut(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);check(i>=0&&j>i,"source drift");return source.slice(i,j);}
 const validate=cut("  function esTextoCorto(","  /* (JFC 2026-10-28) true si el Y.Doc");
 const merge=cut("  function _mergePayoutEvidence(","  function _serializarMergeCanonico(");
 const harness=new Function("core",[validate,merge,
 "const payouts=[],payoutConflicts=[],payoutQuarantine=[];",
 "const _payoutCore=()=>core,clonar=x=>JSON.parse(JSON.stringify(x)),_observarRev=()=>{},_actividadUnir=(a,b)=>a.concat(b);",
 "return {backup:validarRespaldo,receive(body){payouts.length=0;payoutConflicts.length=0;payoutQuarantine.length=0;_mergePayoutEvidence(body,'dueno');return clonar({payouts,payoutConflicts,payoutQuarantine});}};"
 ].join("\n"))(core);
 const base={productos:[],ubicaciones:[{id:"r",nombre:"Rack"}],ventas:[{id:"s",fecha:"2026-11-01",ubicacionId:"r",promotoraId:"p",split:{montoComisionSocio:100}}],ajustesComision:[]};
 const receipt={id:"pay",opId:"op",status:"paid",locationId:"r",period:"2026-11",payeeId:"p",authorRole:"dueno",amountCents:1000,amount:10,method:"efectivo",items:[{kind:"sale",sourceId:"s",payeeId:"p",amountCents:1000}]};
 const cases=[
 ["total-mismatch",{...receipt,amountCents:2000,amount:20}],
 ["payee-mismatch",{...receipt,items:[{...receipt.items[0],payeeId:"q"}]}],
 ["invalid-role",{...receipt,authorRole:"empleado"}],
 ["invalid-method",{...receipt,method:"unknown"}],
 ["missing-location",{...receipt,locationId:""}],
 ["numeric-string",{...receipt,amountCents:"1000",items:[{...receipt.items[0],amountCents:"1000"}]}],
 ["unsafe-integer",{...receipt,amountCents:9007199254740992,amount:undefined,items:[{...receipt.items[0],amountCents:9007199254740992}]}],
 ["id-type",{...receipt,id:123}],
 ["source-type",{...receipt,items:[{...receipt.items[0],sourceId:123}]}],
 ["credit-settlement",{...receipt,type:"credit-settlement",amountCents:0,amount:0,method:null,items:[{kind:"adjustment",sourceId:"a",payeeId:"p",amountCents:1000,offset:true}]}]
 ];
 const due=(snapshot,payouts)=>core.balancesByPayee({sales:snapshot.ventas,adjustments:snapshot.ajustesComision,locations:snapshot.ubicaciones,payouts,month:"2026-11"}).map(r=>[r.payeeId,r.dueCents]);
 const evidence=[];
 for(const [name,p] of cases){
  const body=JSON.parse(JSON.stringify({...base,payouts:[p]})),before=JSON.stringify(body);
  check(harness.backup(body)==="","RED backup accepts "+name);
  const received=harness.receive(body);
  check(received.payouts.length===0&&received.payoutQuarantine.length===1,"RED replica rejects "+name);
  check(JSON.stringify(body)===before,"input intact");
  evidence.push({name,reason:received.payoutQuarantine[0].reason,local:due(body,body.payouts),peer:due(body,received.payouts)});
 }
 function importAssessment(body){
  const shape=harness.backup(body);
  if(shape)return {state:"invalid-backup",reason:shape};
  if(body.payouts!=null&&!Array.isArray(body.payouts))return {state:"invalid-backup",reason:"invalid payouts envelope"};
  const all=(body.payouts||[]).concat((body.payoutConflicts||[]).flatMap(c=>c.records));
  const issues=all.flatMap(p=>{const reason=core.validatePayoutRecord(p);return reason?[{id:p.id,reason}]:[]});
  return {state:issues.length?"review-required":"compatible",issues};
 }
 let ordinary=0,rejected=0;
 for(let n=1;n<=500;n++){
  const p={...receipt,amountCents:n,amount:n/100,items:[{...receipt.items[0],amountCents:n}]};
  const body={...base,payouts:[p]},before=JSON.stringify(body);
  check(importAssessment(body).state==="compatible","valid backup");
  check(harness.receive(body).payouts.length===1,"valid sync");ordinary++;
  for(const invalid of [{...p,amountCents:n+1,amount:(n+1)/100},{...p,authorRole:"empleado"},{...p,items:[{...p.items[0],payeeId:"q"}]}]){
   const snapshot={...base,payouts:[invalid]},raw=JSON.stringify(snapshot);
   check(importAssessment(snapshot).state==="review-required","preflight review");
   check(JSON.stringify(snapshot)===raw,"no loss of evidence");rejected++;
  }
  check(JSON.stringify(body)===before,"valid immutable");
 }
 check(importAssessment({...base,payouts:[cases.at(-1)[1]]}).state==="review-required","credit not silently removed");
 for(const v of [false,0,""]){check(harness.backup({...base,payouts:v})==="","RED malformed falsy envelope");check(importAssessment({...base,payouts:v}).state==="invalid-backup","GREEN malformed envelope");}
 return {evidence,ordinary,rejected,malformedFalsyEnvelopes:3};
}
console.log(JSON.stringify(run(core,pinned("docs/mock-backend.js","1f28f0bd0bcd987ef9eb6d85d3f37dd2a7b55ab6"),(v,m)=>assert.ok(v,m)),null,2));
