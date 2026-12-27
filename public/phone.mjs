import {products} from './products.mjs'
import skus from './sku.mjs'
import {storeCode} from './five-source.mjs'

// A product picked by hand can only be refreshed as the same article.
function pinned(state,id){
  const item=state.custom[id]
  if(item)return item.five&&!item.manual&&!item.pasted&&!item.city&&item.sku?item.sku:false
  const old=state.fivePrices[id]
  if(old?.manual||old?.pasted)return false
  return null
}
export function matchPrice(state,id,rows){
  const p=products[id],sku=pinned(state,id)
  if(sku===false)return
  const source=state.five?.code||storeCode
  const list=rows.filter(x=>x.storeCode===source&&x.unit===p.unit&&x.size>0&&x.price>0)
  if(sku)return list.find(x=>x.sku===sku&&x.size===state.custom[id].size)
  const known=skus[id]||[]
  const old=state.fivePrices[id]
  for(const key of [old?.sku,...known]){
    const offer=list.find(x=>x.sku===key)
    if(offer)return offer
  }
  return list.find(x=>{
    const name=x.name.toLowerCase().replaceAll('ё','е')
    return p.match.test(name)&&!p.exclude?.test(name)&&
      !/приправ|чипсы|жарен|готовое блюдо|маринад|фарширов|котлет|начинк|для кош|для собак|пюре|смесь |мороженое|десерт|в паниров/.test(name)
  })
}
export function savePrice(state,id,rows){
  const hit=matchPrice(state,id,rows)
  if(!hit||hit.time<(state.fivePrices[id]?.time||0))return
  const offer={...hit,phone:true,online:true}
  state.fivePrices[id]=offer
  if(state.custom[id])state.custom[id]=offer
  return offer
}
export async function collectPrices(state,{search,signal,progress,delay=650}){
  const code=state.five?.code||storeCode
  const queue=['milk',...Object.keys(products).filter(id=>id!=='milk')].filter(id=>pinned(state,id)!==false)
  const result={code,total:queue.length,checked:0,matched:[],reason:'',time:Date.now()}
  let errors=0
  for(const id of queue){
    if(signal.aborted||(state.five?.code||storeCode)!==code){result.reason='Остановлено';break}
    progress(result,id)
    let rows
    try{
      rows=await search(code,id,id==='milk'?'молоко':products[id].query,signal)
      errors=0
    }catch(e){
      if(signal.aborted){result.reason='Остановлено';break}
      if(/^(401|403|429)$/.test(e.message)){result.reason='HTTP '+e.message+' · магазин отклонил запрос';break}
      if(e.message==='store'){result.reason='В ответе другой магазин';break}
      if(++errors>=2){result.reason='Не удалось получить цены магазина';break}
    }
    if(signal.aborted||(state.five?.code||storeCode)!==code){result.reason='Остановлено';break}
    result.checked++
    const hit=rows&&savePrice(state,id,rows)
    if(hit)result.matched.push(id)
    if(result.checked%5===0||hit)progress(result,null)
    if(delay&&result.checked<queue.length)await new Promise(resolve=>setTimeout(resolve,delay))
  }
  result.time=Date.now()
  return result
}
