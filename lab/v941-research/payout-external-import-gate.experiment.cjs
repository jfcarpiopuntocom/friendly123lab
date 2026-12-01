// Lab-only handler experiment. Storage/auth/application are synthetic.
const fs=require("node:fs"),crypto=require("node:crypto"),assert=require("node:assert/strict");
function pinned(path,sha){const s=fs.readFileSync(path,"utf8");assert.equal(crypto.createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex"),sha);return s;}
pinned("docs/core/payout-ledger.js","4d81fe67773cbb624f832349b6135faaf5d6c024");const core=require("../../docs/core/payout-ledger.js");
async function run(core,source,check) {
 function cut(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+a.length);check(i>=0&&j>i,"source drift");return source.slice(i,j);}
 const validate=cut("  function esTextoCorto(","  /* (JFC 2026-10-28) true si el Y.Doc");
 const route=cut('      if (path === "/api/respaldo/importar") {','      if (path === "/api/liquidaciones")');
 const anchor="          if (error) return J({ error }, 400);";
 check(route.split(anchor).length===2,"guard anchor drift");
 const candidate=route.replace(anchor,anchor+"\n          const review = assessExternalBackup(body);\n          if (review.length) return J({error:'Payment evidence requires review before import.',review},409);");
 const boot={productos:[],ubicaciones:[{id:"r",nombre:"Rack"}],payouts:[],configuracion:{}};
 const valid={id:"p",opId:"op",status:"paid",amountCents:100,amount:1,locationId:"r",payeeId:null,authorRole:"dueno",items:[{kind:"sale",sourceId:"s",payeeId:null,amountCents:100}]};
 async function invoke(src,body,options={}){
  const execute=new Function("core","boot","body","options",[
    validate,
    "const _payoutCore=()=>core,_actividadUnir=(a,b)=>a.concat(b);",
    "const assessExternalBackup=b=>{const issues=[];for(const field of ['payouts','payoutConflicts','payoutQuarantine'])if(b[field]!=null&&!Array.isArray(b[field]))issues.push({field,reason:'invalid envelope'});if(issues.length)return issues;for(const p of (b.payouts||[]).concat((b.payoutConflicts||[]).flatMap(c=>c.records))){const reason=core.validatePayoutRecord(p);if(reason)issues.push({id:p.id,reason});}return issues;};",
    "let current=JSON.parse(JSON.stringify(boot)),applied=0,saved=0,broadcast=0,debePersistir=true,actividadCompartida=[],payouts=[],instanceId='',nombreNegocioTs=0,nombreNegocioRev=0,ajusteImpuesto,ajusteMoneda,ajusteLealtad,ajusteRetencion,_retencionConfirmando=false,_retencionPendiente=null;",
    "const _rolLocal=()=>options.role||'dueno',_cuadernoConDatosTrasArranque=async()=>!!options.existing,estadoActualExportable=()=>JSON.parse(JSON.stringify(current)),aplicarRespaldo=b=>{applied++;current=JSON.parse(JSON.stringify(b));},_CAT_BASE_CUSTOM='c',_CAT_BASE_OCULTAS='o',_catKey=x=>x,OC_STATE_KEY='test',localStorage={getItem:()=>null,setItem:()=>{},removeItem:()=>{}},guardarEstadoLocal=async()=>{saved++;return options.save!==false},_avisarCatalogoConfirmado=()=>{broadcast++},_drenarCatalogosPendientes=()=>{},J=(body,status=200)=>({body,status});",
    "async function handle(){const path='/api/respaldo/importar';",src,"}",
    "return handle().then(response=>({response,current,applied,saved,broadcast,fence:_retencionConfirmando}));"
  ].join("\n"));
  return await execute(core,boot,body,options);
 }
 const bad={...boot,payouts:[{...valid,amountCents:200,amount:2}]};
 const red=await invoke(route,bad),green=await invoke(candidate,bad);
 check(red.response.status===200&&red.saved===1&&red.broadcast===1,"RED actual route body commits mismatch in harness");
 check(green.response.status===409&&green.applied===0&&green.saved===0&&green.broadcast===0,"GREEN preflight before any application");
 const credit={...boot,payouts:[{...valid,type:"credit-settlement",amountCents:0,amount:0,method:null,items:[{...valid.items[0],kind:"adjustment",offset:true}]}]};
 const review=await invoke(candidate,credit);check(review.response.status===409&&review.applied===0,"historical credit needs separate recovery path");
 let scenarios=0;
 for(let i=1;i<=100;i++){
  const p={...valid,amountCents:i,amount:i/100,items:[{...valid.items[0],amountCents:i}]};
  const body={...boot,payouts:[p]},before=JSON.stringify(body);
  for(const opts of [{},{save:false},{existing:true},{role:"empleado"}]){
   const a=await invoke(route,body,opts),b=await invoke(candidate,body,opts);
   check(JSON.stringify(a)===JSON.stringify(b),"route parity");
   check(!b.fence,"fence released");
   if(opts.save===false)check(b.response.status===507&&b.broadcast===0&&JSON.stringify(b.current)===JSON.stringify(boot),"rollback");
   if(opts.existing||opts.role)check(b.applied===0&&b.saved===0,"pre-mutation rejection");
   check(JSON.stringify(body)===before,"immutable");scenarios++;
  }
 }
 return {scenarios,redStatus:red.response.status,greenStatus:green.response.status,greenWrites:green.saved,creditStatus:review.response.status,scope:"extracted actual handler; stubbed storage, auth, apply and broadcast"};
}
run(core,pinned("docs/mock-backend.js","1f28f0bd0bcd987ef9eb6d85d3f37dd2a7b55ab6"),(v,m)=>assert.ok(v,m)).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e);process.exitCode=1});
