import {products} from './products.mjs'
import {estimates} from './extra.mjs'
import {storeCode,validPromo} from './five-source.mjs'
import skuList from './sku.mjs'
export function fiveOffers(db){
 const result={}
 for(const [id,p] of Object.entries(products)){
   const wanted=skuList[id]||[]
   const matches=[]
   for(const item of db.items){
     const sku=item.url.match(/--(\d+)\/?$/)?.[1]
     if(!wanted.includes(sku))continue
     const offer=asOffer(item,id)
     if(offer)matches.push(offer)
   }
   result[id]=matches.sort((a,b)=>(b.time||0)-(a.time||0)||wanted.indexOf(a.sku)-wanted.indexOf(b.sku))
 }
 return result
}
export function asOffer(item,id){
 const unit=products[id].unit
 const sku=item.url.match(/--(\d+)\/?$/)?.[1]||item.name
 let size=item.size
 if(item.unit!==unit){
   const measure=item.name.toLowerCase().match(unit==='г'?/(\d+(?:[.,]\d+)?)\s*(кг|г)(?![а-яё])/:unit==='мл'?/(\d+(?:[.,]\d+)?)\s*(мл|л)(?![а-яё])/:/(\d+)\s*(шт)/)
   if(!measure)return null
   size=Math.round(+measure[1].replace(',','.')*(['кг','л'].includes(measure[2])?1000:1))
 }
 if(skuList.spin.includes(sku))size=75
 return size>0?{...item,sku,unit,size,five:true,delivery:true}:null
}
// Old installations could keep another branch, including individually picked offers.
export function pinMagnit(state,initial){
 const belongs=item=>item?.url?.match(/[?&]shopCode=([^&]+)/)?.[1]===initial.code
 const other=state.data.code!==initial.code
 if(other||state.data.time<=initial.time||Object.values(state.data.items).some(list=>list.some(x=>!belongs(x)))){
   state.data=initial
   if(other)state.chosen={}
 }else{
   state.data.address=initial.address
   delete state.data.alternate
 }
 for(const [id,x] of Object.entries(state.custom)){
   if(!x.five&&!x.manual&&!x.pasted&&!belongs(x))delete state.custom[id]
 }
 if(other&&state.priceCheck)delete state.priceCheck.magnit
}
export function prices(state,initial){
 const result={}
 for(const id of Object.keys(products)){
   const list=state.data.items[id]||[]
   const base=list.find(x=>x.sku===state.chosen[id])||list[0]
   const eligible=x=>x?.city&&!validPromo(x)?null:x
   result[id]=eligible(state.custom[id])||
      (state.preferFive&&!state.chosen[id]&&eligible(state.fivePrices[id]))||
      base||(initial.items[id]?.length?{...initial.items[id][0],reserve:'Чапаева, 21',time:initial.time}:estimates[id])
 }
 return result
}
export function origin(o){
 if(o.city)return 'Пятёрочка · акция в Тихорецке до '+new Date(o.until-1).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})
 if(o.storeCode)return 'Пятёрочка · '+(o.storeCode===storeCode?'Краснооктябрьская, 48А':o.storeCode)
 if(o.estimate)return 'Ориентир без магазина'
 if(o.reserve)return 'Магнит · '+o.reserve+' · сохранённая цена'
 if(o.reference)return 'Пятёрочка · адрес не подтверждён'
 if(o.five)return 'Пятёрочка'+(o.manual?' · вручную':o.pasted?' · из карточки':o.delivery?' · доставка':'')
 return o.manual?'Магнит · вручную':'Магнит'
}
export function parseCard(text,id){
 const normalized=text.replace(/[\u00a0\u202f]/g,' ').replace(/\r/g,'')
 const part=normalized.split(/пищевая ценность|в корзину/i)[0]
 if(/нет в наличии/i.test(part))return null
 const prices=[...part.matchAll(/(?:цена\s*[:—]?\s*)?(\d{1,5})(?:[.,\s]+(\d{2}))?\s*(?:₽|руб)/ig)]
 const m=/от \d+ (шт|кг)/i.test(part)?prices[0]:prices.at(-1)
 if(!m)return null
 const before=part.slice(0,prices[0].index).replace(/(старая )?цена\s*$/i,'').replace(/старая\s*$/i,'').trim()
 const sizes=[...before.toLowerCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(кг|мл|шт|г|л)(?![а-яё])/g)]
 const size=sizes.reverse().find(x=>({кг:'г',л:'мл'}[x[2]]||x[2])===products[id].unit)
 const name=before.split('\n').map(s=>s.trim()).reverse().find(x=>/[а-яё]{3,}/i.test(x)&&x.length>6&&!/оценок|войти/i.test(x))
 const price=+m[1]+Number(m[2]||0)/100
 return {name:name?.slice(0,160)||products[id].name,price:+price.toFixed(2),size:size?Math.round(+size[1].replace(',','.')*(['кг','л'].includes(size[2])?1000:1)):''}
}
export function ranked(plan,stock,offers,calculate){
 const c=calculate(plan,offers,stock),missing=c.rows.filter(r=>r.packs)
 return {missing,spent:c.spent,has:c.rows.some(r=>r.have>0)}
}
