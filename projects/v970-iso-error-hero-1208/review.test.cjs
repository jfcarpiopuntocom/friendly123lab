'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test'),{execFileSync}=require('node:child_process');
function replace(s,a,b){assert.equal(s.split(a).length,2,'anchor '+a);return s.replace(a,b);}
function transformLedger(s){
  const anchor='const date=d=>typeof d==="string"&&/^\\d{4}-\\d{2}-\\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;';
  const day=String.raw`const day=d=>{
    if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(d))return null;
    const ymd=d.slice(0,10), ms=Date.parse(ymd);
    if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==ymd||!Number.isFinite(Date.parse(d)))return null;
    if(d.length>10&&(+d.slice(11,13)>23||+d.slice(14,16)>59||+d.slice(17,19)>59))return null;
    return ymd;
  };
  const date=d=>day(d)!==null;`;
  return replace(replace(s,anchor,day),'c.fecha<p.c.fecha','day(c.fecha)<day(p.c.fecha)||(c.fecha.length>10&&p.c.fecha.length>10&&Date.parse(c.fecha)<Date.parse(p.c.fecha))');
}
function transformApp(s){return replace(s,'if (hero) hero.className = "hero-semaforo tag-card";','if (hero) hero.className = "hero-semaforo tag-card hoy-unavailable";');}
function transformCss(s){
  const anchor='  .hero-semaforo.rojo h2,.hero-semaforo.rojo p{color:var(--ink);-webkit-text-fill-color:var(--ink);}';
  return replace(s,anchor,anchor+'\n  .hero-semaforo.hoy-unavailable{background-color:var(--blanco-calido);--tc-bg:var(--blanco-calido);color:var(--ink);}\n  .hero-semaforo.hoy-unavailable h2,.hero-semaforo.hoy-unavailable p{color:var(--ink);-webkit-text-fill-color:var(--ink);}');
}
module.exports={transformLedger,transformApp,transformCss};
if(require.main===module){
  const root=path.resolve(process.env.PRODUCT_DIR);
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'4eb5178d7a6306d14426b9aeb1b29527b7503a13');
  const src=fs.readFileSync(path.join(root,'docs/core/ledger.js'),'utf8'), pl=fs.readFileSync(path.join(root,'docs/core/payout-ledger.js'),'utf8');
  const sale={id:'s',precioUnit:50,cantidad:1,fiado:true,fecha:'2026-12-05'},pay={id:'p',opId:'p-op',clienteId:'c',tipo:'abono',monto:20,fecha:'2026-12-05T10:00:00.000Z'},rev={id:'r',opId:'r-op',clienteId:'c',tipo:'reverso_abono',abonoId:'p',monto:20,fecha:'2026-12-05'};
  function check(code,p,r){
    const root={};new Function('globalThis',pl)(root);new Function('globalThis',code)(root);
    const hs=[p,r],before=JSON.stringify(hs),result=root.OCLedger.buildLedger({ventas:[sale],cartera:hs});
    assert.equal(JSON.stringify(hs),before);
    return [result.balances.accounts['1000'].balanceCents,result.balances.accounts['1100'].balanceCents,result.errors.length];
  }
  test('RED timestamp abono wrongly rejects valid reversal',()=>assert.deepEqual(check(src,pay,rev),[2000,3000,1]));
  test('GREEN date-only and ISO timestamps, original dates preserved',()=>{
    const c=transformLedger(src);
    for(const d of ['2026-12-05','2026-12-05T11:00:00Z','2026-12-05T06:00:00-05:00','2026-12-06T11:00:00.123Z'])assert.deepEqual(check(c,pay,{...rev,fecha:d}),[0,5000,0]);
    assert.deepEqual(check(c,{...pay,fecha:'2026-12-05'},rev),[0,5000,0]);
  });
  test('GREEN invalid calendar, time and earlier reversal fail closed',()=>{
    const c=transformLedger(src);
    for(const d of ['2026-12-05T09:00:00Z','2026-02-30T12:00:00Z','2026-12-04','2026-12-05T24:00:00Z','2026-12-05T11:60:00Z','2026-12-05T11:00:00','2026-12-06T00:00:00+23:59'])assert.deepEqual(check(c,pay,{...rev,fecha:d}),[2000,3000,1]);
  });
  test('GREEN unavailable hero distinct from commercial state',()=>{
    const app=fs.readFileSync(path.join(root,'src/app/app-inline-01.js'),'utf8'),css=fs.readFileSync(path.join(root,'src/app/app-style-02.css'),'utf8');
    assert.ok(transformApp(app).includes('if (hero) hero.className = "hero-semaforo tag-card hoy-unavailable";'));
    assert.ok(transformApp(app).includes('hero.className = "hero-semaforo tag-card " + data.semaforoGeneral;'));
    assert.ok(transformCss(css).includes('.hero-semaforo.hoy-unavailable h2,.hero-semaforo.hoy-unavailable p{color:var(--ink);-webkit-text-fill-color:var(--ink);}'));
  });
}
