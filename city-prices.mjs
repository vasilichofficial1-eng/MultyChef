import {products} from './public/products.mjs'
import {packageSize} from './magnit.mjs'

import {weekly as cityUrl} from './public/five-source.mjs'
const months='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ')
const text=s=>s.replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim()
export function parseCity(html,now=Date.now()){
 const top=text(html.slice(0,html.indexOf('<article')))
 if(!/Каталог акций «Пят[её]рочка» — Тихорецк/i.test(top))throw Error('wrong location')
 const match=top.match(/с (\d{1,2})(?: ([а-я]+))? по (\d{1,2}) ([а-я]+) (20\d\d)/i)
 if(!match)throw Error('no dates')
 const [,day,first,last,second,year]=match
 const endMonth=months.indexOf(second),startMonth=months.indexOf(first||second)
 const start=Date.UTC(+year-(startMonth>endMonth?1:0),startMonth,+day,-3)
 const until=Date.UTC(+year,endMonth,+last+1,-3)
 if(startMonth<0||endMonth<0||now<start||now>=until||until-start>32*86400000)throw Error('expired')
 const offers={}
 let count=0
 for(const [,sku,block] of html.matchAll(/<article\s+id="id_product_(\d+)"[^>]*>([\s\S]*?)<\/article>/g)){
   const raw=block.match(/class="product__name">\s*([^<]+)/)?.[1]
   const priceMatch=block.match(/class="product__price-new">(\d+)<span[^>]*>(\d\d)<\/span>/)
   if(!raw||!priceMatch)continue
   const name=text(raw),price=+priceMatch[1]*100+Number(priceMatch[2])
   count++
   if(!price||/по карте|за \d|при покупке|от \d|вариант|кэшбэк|второй товар/i.test(text(block)))continue
   const lower=name.toLowerCase().replaceAll('ё','е')
   const id=/^кальмар .*филе замороженн/.test(lower)?'squid':Object.keys(products).find(k=>{
     const p=products[k]
     return p.match.test(lower)&&!p.exclude?.test(lower)
   })
   if(!id||!('milk egg flour butter chicken potato beef rice onion carrot oil cream oats banana apple beet cabbage tomato mushroom sour buckwheat pasta bar sem mil cheese pel pickle squid curd kef noodle nood lav'.split(' ').includes(id))||/соус .*для|смесь |приправ|фарширов|гриль|шашлык|копчен|нарезк|конфет|пирожн|неочищ|слабосолен|в паниров|спред|фунчоз/.test(lower))continue
   const unit=products[id].unit
   const size=packageSize({name},unit)
   if(!size||size===100&&unit==='г'||size<10&&unit!=='шт'||!/[,\s]\d+(?:[,.]\d+)?\s*(?:кг|г|л|мл|шт)\.?$/i.test(name))continue
   if(offers[id]&&offers[id].price/ offers[id].size<=price/size)continue
   offers[id]={name,size,price,unit,sku:'promo-'+sku,url:cityUrl+'#id_product_'+sku,five:true,city:true,time:now,until}
 }
 return {offers,count,start,until,time:now}
}
export async function cityPrices(){
 const r=await fetch(cityUrl,{signal:AbortSignal.timeout(18000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 return parseCity(await r.text())
}
