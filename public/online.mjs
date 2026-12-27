import {products} from './products.mjs'

import {storeCode,validPromo,weekly} from './five-source.mjs'

const feed='https://raw.githubusercontent.com/vasilichofficial1-eng/MultyChef/main/prices.json'
export async function onlinePrices(code){
  const fallback='https://api.github.com/repos/vasilichofficial1-eng/MultyChef/contents/prices.json'
  for(const url of [feed,fallback]){
    try{
      const res=await fetch(url+'?t='+Date.now(),{cache:'no-store',credentials:'omit',
        headers:{Accept:url===feed?'application/json':'application/vnd.github.raw+json'},signal:AbortSignal.timeout(8500)})
      if(res.ok)return validatePrices(await res.json(),code)
    }catch{}
  }
  throw Error('Нет доступа к сводке GitHub')
}
export function validatePrices(data,code){
  if(data.code!==code||!data.report?.time||!data.report.five?.map||!data.report.five?.prices||!data.report.magnit)throw Error('format')
  const valid=(id,x,host)=>Object.hasOwn(products,id)&&typeof x?.name==='string'&&typeof x.url==='string'&&Number.isSafeInteger(x.price)&&x.price>0&&
    Number.isFinite(x.size)&&x.size>0&&x.url?.startsWith(host)
  const items={},five={},promos={}
  for(const [id,list] of Object.entries(data.items||{})){
    if(!Array.isArray(list))continue
    const rows=list.filter(x=>valid(id,x,'https://magnit.ru/product/')&&new URL(x.url).searchParams.get('shopCode')===code)
    if(rows.length)items[id]=rows
  }
  for(const [id,x] of Object.entries(data.promos||{})){
    if(valid(id,x,weekly)&&validPromo(x)&&x.unit===products[id].unit)promos[id]=x
  }
  for(const [id,x] of Object.entries(data.fivePrices||{})){
    if(x?.city){
      if(promos[id]&&promos[id].url===x.url)five[id]=promos[id]
    }else if(valid(id,x,'https://5ka.ru/product/')&&x.five&&x.unit===products[id].unit&&
      (x.storeCode===storeCode||!x.storeCode&&x.delivery)&&Number.isSafeInteger(x.time))five[id]=x
  }
  return {report:data.report,code,time:data.time,items,five,promos,cached:!!data.cached}
}
export function expirePromos(state,now=Date.now()){
  let changed=false
  for(const group of [state.promos,state.fivePrices,state.custom]){
    for(const [id,x] of Object.entries(group||{})){
      if(x?.city&&!validPromo(x,now)){delete group[id];changed=true}
    }
  }
  return changed
}
export function applyOnline(state,result){
  const {code,time,items,five}=result
  if(code!==state.data.code)return false
  let update=expirePromos(state)
  const selected=state.five?.code
  if(result.promos&&result.report.time>(state.promoCheck||0)&&(!selected||selected===storeCode)){
    state.promos=result.promos
    state.promoCheck=result.report.time
    update=true
  }
  if(time>state.data.time&&Object.keys(items).length){
    state.data={code,time,items,address:state.data.address}
    update=true
  }
  for(const [id,x] of Object.entries(five)){
    if(selected&&selected!==x.storeCode||x.city&&!validPromo(x))continue
    const old=state.fivePrices[id]
    if(state.custom[id]||old?.manual||old?.pasted)continue
    if(!x.storeCode&&old?.storeCode||!(x.time>(old?.time||0)))continue
    state.fivePrices[id]={...x,online:true}
    update=true
  }
  return update
}

// A check, a manual edit or a city promotion is not a new store price.
export function priceTimes(state,db){
  const code=state.five?.code
  let five=!code&&db?.items?.length?db.time||0:0
  for(const x of Object.values(state.fivePrices)){
    if(!x||x.city||x.manual||x.pasted||x.reference||!x.price||!x.size)continue
    if(x.storeCode?x.storeCode!==(code||storeCode):code||!x.delivery)continue
    if(Number.isSafeInteger(x.time))five=Math.max(five,x.time)
  }
  const magnit=Object.values(state.data.items).some(list=>list.length)?state.data.time:0
  return {five,magnit}
}
// Check the source's response independently of changes in the price or timestamp.
export function checkResults(state,feed,directFive,localMagnit=false){
  const cloud=feed?.code===state.data.code?feed:null
  const branch=state.five?.code||storeCode
  const shop=cloud?.report.five
  const storeOK=shop?.code===branch&&shop.prices.state==='ok'&&shop.storeItems>0&&
    Object.values(cloud.five).some(x=>x.storeCode===branch)
  const phoneOK=directFive?.code===branch&&!directFive.reason&&directFive.matched.length>0
  const magnitOK=cloud&&!cloud.cached&&cloud.report.magnit.state==='ok'&&
    cloud.time>0&&Object.keys(cloud.items).length>0
  return {five:!!(phoneOK||storeOK),magnit:!!(localMagnit||magnitOK)}
}
export function recordCheck(state,db,results,checkedAt=Date.now()){
  const times=priceTimes(state,db)
  const checks=state.priceCheck||={}
  for(const name of ['five','magnit']){
    if(checkedAt>=(checks[name]?.checkedAt||0)){
      checks[name]={time:times[name],ok:results[name],checkedAt}
    }
  }
  return checks
}
