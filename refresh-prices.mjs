import {writeFile} from 'node:fs/promises'
import {diagnose} from './diagnostics.mjs'
import {catalog} from './magnit.mjs'
import {fiveSearch} from './five.mjs'
import {products} from './public/products.mjs'
import {readDelivery} from './five-browser.mjs'
import {cityPrices} from './city-prices.mjs'
import {mergeFive,storeCode,validPromo} from './public/five-source.mjs'
import {fiveOffers} from './public/shop.mjs'
import delivery from './public/five-catalog.json' with {type:'json'}
import previous from './prices.json' with {type:'json'}
import initial from './public/snapshot.json' with {type:'json'}

const [report,city]=await Promise.all([diagnose(initial.code,storeCode),cityPrices().catch(()=>null)])
import codes from './public/sku.mjs'
const fiveOffersBySku=Object.fromEntries(Object.entries(codes).map(([id,v])=>[id,new Set(v)]))
const store={}
const website=report.five.prices.state==='ok'?null:readDelivery(delivery)
const catalogPrices=Object.fromEntries(Object.entries(fiveOffers(delivery)).filter(([,xs])=>xs.length).map(([id,xs])=>[id,xs[0]]))
const promos=city?.offers||Object.fromEntries(Object.entries(previous.promos||{}).filter(([,x])=>validPromo(x)))
const result={report,code:initial.code,items:{},promos}
report.five.delivery={time:delivery.time,total:delivery.items.length,count:Object.keys(catalogPrices).length,latest:Object.values(catalogPrices).filter(x=>x.time===delivery.time).length}
report.five.promotions={ok:!!city,count:Object.keys(promos).length,total:city?.count||0,time:city?.time,until:city?.until}
if(report.magnit.state==='ok'){
  try{
    const data=await catalog(initial.code)
    result.items=data.items
    result.time=data.time
    result.errors=data.errors.length
  }catch{report.magnit={state:'error',message:'Не удалось получить каталог'}}
}
if(!result.time&&previous.code===initial.code&&previous.time){
  result.time=previous.time
  result.items=previous.items
  result.cached=true
}
if(report.five.prices.state==='ok'){
  for(const [id,p] of Object.entries(products)){
    try{
      const data=await fiveSearch(storeCode,id,p.query)
      const offer=data.find(x=>fiveOffersBySku[id]?.has(x.sku))
      if(offer)store[id]={...offer,storeCode,unit:p.unit}
    }catch{break}
    await new Promise(resolve=>setTimeout(resolve,450))
  }
}
const web=await website
if(web)report.five.website={message:web.stage,count:Object.keys(web.items).length}
for(const [id,x] of Object.entries(previous.fivePrices||{})){
  if((x.web||x.storeCode===storeCode)&&(!catalogPrices[id]||catalogPrices[id].time<x.time))catalogPrices[id]=x
}
Object.assign(catalogPrices,web?.items||{})
result.fivePrices=mergeFive(catalogPrices,promos,store)
report.five.storeItems=Object.keys(store).length
await writeFile('prices.json',JSON.stringify(result))
console.log('Доставка',report.five.website,'Акции',report.five.promotions)
console.log('Проверено',new Date(report.time).toISOString(),'Магнит',report.magnit.message,Object.keys(result.items).length,'Пятёрочка',report.five.map.message,report.five.prices.message,Object.keys(result.fivePrices).length)
