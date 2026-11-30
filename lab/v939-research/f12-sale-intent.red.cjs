'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {browser}=require('../../test/helpers/browser.cjs');
async function shop(){
 const app=browser(),shelf=await app.request('/api/ubicaciones','POST',{nombre:'Lab F12',tipo:'propio'});
 const prod=await app.request('/api/productos','POST',{nombre:'Synthetic sale',sku:'LAB-F12',barcode:'LAB-F12',precio:35,costo:1,stockInicial:10,ubicacionId:shelf.id});
 const path='/api/productos/'+prod.id+'/venta';
 return {app,prod,path};
}
async function raw(app,path,body){const res=await app.fetch(path,{method:'POST',body:JSON.stringify(body)});return {status:res.status,body:await res.json()}}
test('F12 control: exact sale replay is acknowledged once',async()=>{
 const {app,prod,path}=await shop(),body={cantidad:1,opId:'lab-sale-intention-0001',info:{precioOverride:35,formaPago:'efectivo'}};
 const a=await raw(app,path,body),b=await raw(app,path,body);
 assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(b.body.duplicate,true);assert.equal(b.body.ventaId,a.body.ventaId);
 const data=await app.request('/api/respaldo/exportar');assert.equal(data.ventas.filter(v=>v.opId===body.opId).length,1);assert.equal(data.productos.find(p=>p.id===prod.id).stockActual,9);
});
test('F12 RED: same opId and quantity but different explicit sale price is a conflict',async()=>{
 const {app,path}=await shop(),body={cantidad:1,opId:'lab-sale-intention-0002',info:{precioOverride:35,formaPago:'efectivo'}};
 const a=await raw(app,path,body);assert.equal(a.status,200);
 const b=await raw(app,path,{...body,info:{...body.info,precioOverride:10}});
 assert.equal(b.status,409,'same intention ID with different explicit price must not return successful duplicate');
});
test('F12 RED: same opId and quantity but changed payment medium is a conflict',async()=>{
 const {app,path}=await shop(),body={cantidad:1,opId:'lab-sale-intention-0003',info:{precioOverride:35,formaPago:'efectivo'}};
 const a=await raw(app,path,body);assert.equal(a.status,200);
 const b=await raw(app,path,{...body,info:{...body.info,formaPago:'transferencia'}});
 assert.equal(b.status,409,'same intention ID with different payment medium must not return successful duplicate');
});
