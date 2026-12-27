import {packageSize} from './magnit.mjs'
import {products} from './public/products.mjs'
const base='https://5d.5ka.ru/api'
async function read(endpoint,abort,session=false){
  const timeout=AbortSignal.timeout(12000)
  const signal=abort&&AbortSignal.any?AbortSignal.any([abort,timeout]):timeout
  const options={signal,credentials:'omit',cache:'no-store'}
  if(session)Object.assign(options,{credentials:'include',mode:'cors',redirect:'error',referrerPolicy:'no-referrer'})
  const r=await fetch(base+endpoint,options)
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
export function fiveSearch(code,id,q,abort){
  return searchCatalog(code,id,q,abort,false)
}
// Only an explicit user action can request this one read-only product search.
export function checkMilkSession(){
  return searchCatalog('3A8H','milk','молоко',undefined,true)
}
async function searchCatalog(code,id,q,abort,session){
  const d=await read('/catalog/v3/stores/'+code+'/search?'+new URLSearchParams({q,mode:'store',offset:0,limit:25,include_restrict:true}),abort,session)
  const list=d?.products||d?.items||d?.data?.products
  if(!Array.isArray(list))throw Error('format')
  const source=d.store_code||d.sap_code||d.store?.sap_code
  if(source&&String(source)!==code)throw Error('store')
  const unit=products[id].unit
  return list.filter(i=>i&&i.is_available!==false&&i.in_stock!==false).map(i=>{
    const shop=i.store_code||i.sap_code||i.store?.sap_code
    if(shop&&String(shop)!==code)return null
    const name=String(i.name||i.title||'').trim(),sku=String(i.plu||i.id)
    const raw=i.price?.value??i.price??i.prices?.discount??i.prices?.regular
    const price=Math.round(Number(String(raw).replace(',','.'))*100)
    const label=String(i.property_clarification||'')
    const measure=s=>packageSize({name:String(s||'')},unit)
    const size=/за\s+\d/i.test(label)&&unit!=='шт'?measure(label):measure(name)||measure(i.size)||measure(label)||measure(i.unit)
    return {name,price,size,sku,unit,storeCode:code,five:true,time:Date.now(),url:'https://5ka.ru/product/'+sku+'/'}
  }).filter(x=>x&&x.name&&x.name.length<=220&&Number.isSafeInteger(x.size)&&x.size>0&&Number.isSafeInteger(x.price)&&x.price>0&&/^\d+$/.test(x.sku))
}
