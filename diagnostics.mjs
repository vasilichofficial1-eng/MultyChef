import {fiveStores,fiveSearch} from './five.mjs'
import {search} from './magnit.mjs'
import {storeCode,storeName} from './public/five-source.mjs'

export function failure(e){
  if(e.message==='store')return {state:'error',message:'В ответе другой магазин'}
  const code=e.cause?.code||e.code
  const http=String(e.message).match(/(?:^|HTTP )([45]\d\d)$/)?.[1]
  if(http){
    const reason={'401':'нужна авторизация','403':'сервер отказал в доступе','404':'адрес запроса не найден','429':'слишком много запросов'}
    return {state:'error',message:'HTTP '+http+' · '+(reason[http]||(+http>=500?'ошибка сервиса':'запрос отклонён'))}
  }
  if(e.name==='TimeoutError'||['ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT'].includes(code))return {state:'error',message:'Время ожидания истекло'}
  if(['ENOTFOUND','EAI_AGAIN'].includes(code))return {state:'error',message:'DNS не нашёл адрес сервиса'}
  if(e.name==='SyntaxError'||e.message==='format')return {state:'error',message:'Неподдерживаемый формат ответа'}
  return {state:'error',message:'Не удалось подключиться'}
}
async function prices(run){
  try{
    const rows=await run()
    const hit=rows.find(x=>Number.isSafeInteger(x.price)&&x.price>0&&x.size>0&&x.name)
    return hit?{state:'ok',message:'Цены доступны',product:hit.name,price:hit.price,size:hit.size}
      :{state:'empty',message:'Сервис ответил, подходящей цены на молоко нет'}
  }catch(e){return failure(e)}
}
async function checkFive(code,services,address){
  let map,store
  const requested=code&&prices(()=>services.fiveSearch(code,'milk','молоко'))
  try{
    const list=await services.fiveStores()
    map=list.length?{state:'ok',message:'Магазинов на карте — '+list.length}:{state:'empty',message:'Карта не вернула магазины'}
    store=code?list.find(x=>x.code===code):list.find(x=>address&&x.address.includes(address.split(', ').slice(1).join(', ')))||list[0]
  }catch(e){map=failure(e)}
  const target=code||store?.code
  const result=requested?await requested:target?await prices(()=>services.fiveSearch(target,'milk','молоко'))
    :{state:'skipped',message:'Цены не проверены без кода магазина'}
  return {map,shop:store?.address||(code===storeCode?storeName:code),code:target,prices:result}
}
export async function probePhone(magnitCode,fiveCode){
  let rows=[]
  const report=await diagnose(magnitCode,fiveCode,{search,fiveStores,
    async fiveSearch(...args){rows=await fiveSearch(...args);return rows}
  })
  return {report,rows}
}
export async function diagnose(magnitCode,fiveCode,services={search,fiveSearch,fiveStores},address){
  const [five,magnit]=await Promise.all([
    checkFive(fiveCode,services,address),prices(()=>services.search(magnitCode,'milk'))
  ])
  return {time:Date.now(),five,magnit}
}
