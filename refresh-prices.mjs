import {writeFile} from 'node:fs/promises'
import {diagnose} from './diagnostics.mjs'
import {catalog} from './magnit.mjs'
import {fiveSearch,fiveStores} from './five.mjs'
import {products} from './public/products.mjs'
import initial from './public/snapshot.json' with {type:'json'}

const report=await diagnose(initial.code,'')
const result={report,code:initial.code,items:{},fivePrices:{}}
if(report.magnit.state==='ok'){
  const data=await catalog(initial.code)
  result.items=data.items
  result.time=data.time
  result.errors=data.errors.length
}
if(report.five.prices.state==='ok'&&report.five.shop){
  const shop=(await fiveStores()).find(x=>x.address===report.five.shop)
  if(shop)for(const [id,p] of Object.entries(products)){
    try{
      const data=await fiveSearch(shop.code,id,p.query)
      const offer=data.find(x=>p.match.test(x.name.toLowerCase().replaceAll('ё','е'))&&!p.exclude?.test(x.name.toLowerCase().replaceAll('ё','е')))
      if(offer)result.fivePrices[id]=offer
    }catch{break}
    await new Promise(resolve=>setTimeout(resolve,450))
  }
}
await writeFile('prices.json',JSON.stringify(result))
console.log('Проверено',new Date(report.time).toISOString(),'Магнит',report.magnit.message,Object.keys(result.items).length,'Пятёрочка',report.five.map.message,report.five.prices.message,Object.keys(result.fivePrices).length)
