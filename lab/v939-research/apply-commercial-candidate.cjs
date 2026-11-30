'use strict';
// Apply to the isolated lab worktree only, fail if any anchor changes.
const fs=require('node:fs'),assert=require('node:assert/strict');
const edit=(p,pairs)=>{let s=fs.readFileSync(p,'utf8');for(const [a,b] of pairs){assert.equal(s.split(a).length,2,p+': '+a);s=s.replace(a,b)}fs.writeFileSync(p,s)};
fs.copyFileSync('lab/v939-research/business-read-model-candidate.js','docs/core/business-read-model.js');
fs.unlinkSync('lab/v939-research/business-read-model-candidate.js');
edit('docs/mock-backend.js',[['ventasCount: vh.length }, resumenSemana:', 'ventasCount: dailyProjection ? dailyProjection.ventasCount : vh.length }, resumenSemana:']]);
edit('src/app/app-inline-01.js',[
 ['monto: fmtMoneyPend(data.resumenDia.gananciaHoy), n: data.resumenDia.ventasCount }','monto: fmtMoneyPend(data.resumenDia.gananciaHoy), n: data.resumenDia.ventasCount ?? "—" }'],
 ['n: data.resumenDia.ventasCount });','n: data.resumenDia.ventasCount ?? "—" });'],
 ['textContent = data.resumenDia.ventasCount;','textContent = data.resumenDia.ventasCount ?? "—";'],
 ['data.resumenDia.entra === undefined ? null : (data.resumenDia.ventasCount','data.resumenDia.entra === undefined || data.resumenDia.ventasCount == null ? null : (data.resumenDia.ventasCount'],
 ['in ${rd.ventasCount || 0} sale(s).`\n    :','in ${rd.ventasCount ?? "—"} sale(s).`\n    :'],
 ['rd.ventasCount || 0','rd.ventasCount ?? "—"']
]);
edit('src/dashboard/dashboard-main.js',[
 ['nVentas: sinVentas ? null : Number(d.ventasCount) || 0','nVentas: sinVentas || d.ventasCount == null ? null : Number(d.ventasCount) || 0'],
 ['d.ventasCount===null ?','d.ventasCount==null ?']
]);
edit('test/p0-sw-document-affinity.test.cjs',[[
 "const legacy=execFileSync('git',['show','89551cc07db38e0eaa8c8f690f17720c3097ab1f:docs/sw.js'],{encoding:'utf8'});",
 "const historicalFixture='lab/v939-research/fixtures/sw-89551cc07db38e0eaa8c8f690f17720c3097ab1f.js';\nassert.equal(execFileSync('git',['hash-object',historicalFixture],{encoding:'utf8'}).trim(),'0602cabe41e4a5bb87fc15ce41c8a52469520b2b');\nconst legacy=fs.readFileSync(historicalFixture,'utf8');"
]]);
