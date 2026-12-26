import {packageSize} from './magnit.mjs'
import {products} from './public/products.mjs'
const base='https://5d.5ka.ru/api'
async function read(endpoint){
  const r=await fetch(base+endpoint,{signal:AbortSignal.timeout(12000)})
  if(!r.ok)throw Error(String(r.status))
  return r.json()
}
export async function fiveStores(){
  const d=await read('/cita/v1/stores/map?top_latitude=45.89&bottom_latitude=45.82&left_longitude=40.07&right_longitude=40.17')
  const list=Array.isArray(d)?d:d?.stores||d?.items||d?.data
  if(!Array.isArray(list))throw Error('format')
  return list.map(i=>({code:String(i.sap_code||i.sapCode||i.code||''),address:i.address?.full_address||i.address||i.full_address}))
    .filter(s=>typeof s.address==='string'&&/^[A-Z0-9]{3,8}$/.test(s.code))
    .sort((a,b)=>Number(/краснооктябр/i.test(b.address))-Number(/краснооктябр/i.test(a.address)))
}
export async function fiveSearch(code,id,q){
  const d=await read('/catalog/v3/stores/'+code+'/search?'+new URLSearchParams({q,mode:'store',offset:0,limit:25,include_restrict:true}))
  const list=d?.products||d?.items||d?.data?.products
  if(!Array.isArray(list))throw Error('format')
  return list.filter(i=>i.is_available!==false).map(i=>{
    const name=i.name||i.title||'',sku=String(i.plu||i.id)
    const price=Math.round(Number(i.price||i.prices?.discount||i.prices?.regular)*100)
    const size=packageSize({name},products[id].unit)||packageSize({name:String(i.size||i.property_clarification||i.unit||'')},products[id].unit)
    return {name,price,size,sku,five:true,time:Date.now(),url:'https://5ka.ru/product/'+encodeURIComponent(sku)+'/'}
  }).filter(x=>x.size>0&&x.price>0&&/^\d+$/.test(x.sku))
}
