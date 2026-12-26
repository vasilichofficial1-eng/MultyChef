import {products} from './public/products.mjs'

async function api(path,body){
  const response=await fetch('https://magnit.ru/webgate/'+path,{
    method:'POST',headers:{'content-type':'application/json','x-client-name':'magnit'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(12000)
  })
  if(!response.ok) throw Error('Магнит • HTTP '+response.status)
  return response.json()
}
export async function stores(query){
  const data=await api('v1/stores-facade/search/detail',{filters:{query},pagination:{size:100}})
  return data.data.filter(s=>s.isActive && s.externalId?.owner==='OWNER_MAGNIT' && ['MM','ME','GM','MD','MS','MK','MAGNIT'].includes(s.storeTypeV2) && /^\d+$/.test(s.externalId.storeCode))
    .map(s=>({address:s.address,code:s.externalId.storeCode}))
}
export function packageSize(item,unit) {
  if(item.weighted?.isWeighted) return unit==='г'? Number(item.weighted.shelfWeight):0
  const matches=[...item.name.toLowerCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(кг|гр|г|мл|л|шт)(?![а-яё])/gu)]
  const m=matches.at(-1)
  if(!m || ({кг:'г',гр:'г',л:'мл'}[m[2]]||m[2])!==unit)return 0
  const multi=item.name.slice(0,m.index).match(/(\d+)\s*(?:пак|шт)?\.?\s*[*хx×]\s*$/i)
  return Math.round(Number(m[1].replace(',','.'))*(['кг','л'].includes(m[2])?1000:1)*Number(multi?.[1]||1))
}
export async function search(code,id,term){
  const p=products[id]
  const result=await api('v2/goods/search',{term:term||p.query,pagination:{limit:36,offset:0},
    sort:{order:'desc',type:'popularity'},storeCode:code,storeType:'express',catalogType:'3'})
  const options=[]
  for(const item of result.items||[]){
    if(String(item.storeCode)!==code||!(item.price>0)||!(item.quantity>0)||item.isForAdults)continue
    const name=item.name.toLowerCase().replaceAll('ё','е')
    if(!term&&(!p.match.test(name)||p.exclude?.test(name)||/отварн|жарен|м кухня|фарширов|котлет|байтсы|по-деревенски|измельчен|без варки/.test(name)||id!=='soy'&&/соус/.test(name)))continue
    const size=packageSize(item,p.unit)
    if(!size)continue
    options.push({name:item.name,size,price:item.price,sku:String(item.productId),weighted:!!item.weighted?.isWeighted,
      url:'https://magnit.ru/product/'+encodeURIComponent(item.productId+'-'+item.seoCode)+'?shopCode='+code+'&shopType=express'})
  }
  return options.slice(0,8)
}
export async function catalog(code){
  const ids=Object.keys(products), items={}, errors=[]
  async function worker(){
    while(ids.length){
      const id=ids.shift()
      try{
        const rows=await search(code,id)
        if(rows.length)items[id]=rows
      }catch{errors.push(id)}
      await new Promise(resolve=>setTimeout(resolve,220))
    }
  }
  await Promise.all([worker(),worker()])
  if(!Object.keys(items).length)throw Error('Нет данных о товарах')
  return {code,items,errors,time:Date.now()}
}
