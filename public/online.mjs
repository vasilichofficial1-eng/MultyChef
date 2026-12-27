import {products} from './products.mjs'

const feed='https://raw.githubusercontent.com/vasilichofficial1-eng/MultyChef/main/prices.json'
export async function onlinePrices(code){
  const res=await fetch(feed+'?t='+Date.now(),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  return validatePrices(await res.json(),code)
}
export function validatePrices(data,code){
  if(data.code!==code||!data.report?.time||!data.report.five?.prices||!data.report.magnit)throw Error('format')
  const valid=(id,x,host)=>Object.hasOwn(products,id)&&typeof x.name==='string'&&Number.isSafeInteger(x.price)&&x.price>0&&
    Number.isFinite(x.size)&&x.size>0&&x.url?.startsWith(host)
  const items={},five={}
  for(const [id,list] of Object.entries(data.items||{})){
    if(!Array.isArray(list))continue
    const rows=list.filter(x=>valid(id,x,'https://magnit.ru/product/')&&new URL(x.url).searchParams.get('shopCode')===code)
    if(rows.length)items[id]=rows
  }
  for(const [id,item] of Object.entries(data.fivePrices||{}))if(valid(id,item,'https://5ka.ru/product/'))five[id]=item
  return {report:data.report,code,time:data.time,items,five}
}
export function applyOnline(state,result){
  const {code,time,items,five}=result
  if(code!==state.data.code)return false
  let update=false
  if(time>state.data.time&&Object.keys(items).length){
    state.data={code,time,items,address:state.data.address}
    update=true
  }
  for(const [id,x] of Object.entries(five)){
    if(state.custom[id]||state.fivePrices[id]?.manual||state.fivePrices[id]?.pasted||!(x.time>(state.fivePrices[id]?.time||0)))continue
    state.fivePrices[id]={...x,online:true}
    update=true
  }
  return update
}
