import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import previews from './public/preview-index.mjs'
test('В каждой карточке Polaris есть полное WebP-превью',()=>{
 const packs=new Map()
 for(const r of recipes.filter(x=>x.photo)){
  const [id,from,to]=previews[r.id]
  if(!packs.has(id))packs.set(id,readFileSync(new URL('./public/preview-'+id+'.bin',import.meta.url)))
  const image=packs.get(id).subarray(from,to)
  assert.equal(image.toString('ascii',8,12),'WEBP')
  assert.equal(image.readUInt32LE(4)+8,to-from)
  assert.equal(image.length,to-from)
 }
})
import {applyOnline,validatePrices} from './public/online.mjs'
test('Телефон обновляет цены только выбранного магазина и оставляет ручные значения',()=>{
 const sample={name:'Молоко',price:7999,size:900,url:'https://magnit.ru/product/milk?shopCode=233786'}
 const code='233786',report={time:1,five:{map:{},prices:{}},magnit:{}}
 const state={data:{time:1,code},custom:{milk:{price:9500}},fivePrices:{}}
 const parsed=validatePrices({time:2,code,report,items:{milk:[sample],egg:[{...sample,url:sample.url+'1'}]},fivePrices:{milk:{...sample,time:2,url:'https://5ka.ru/product/milk/'}}},code)
 assert.deepEqual(Object.keys(parsed.items),['milk'])
 assert.ok(applyOnline(state,parsed))
 assert.equal(state.data.items.milk[0].price,7999)
 assert.equal(state.custom.milk.price,9500)
 assert.equal(state.fivePrices.milk,undefined)
 assert.equal(applyOnline(state,parsed),false)
 assert.throws(()=>validatePrices({code,report},'123456'))
})
import {diagnose} from './diagnostics.mjs'
const sampleMilk=async()=>[{name:'Молоко',size:900,price:7999}]
test('Отказ карты не маскирует успех другой сети и не подменяет цену сохранённой',async()=>{
 const api={search:sampleMilk,fiveStores:async()=>{throw Error('403')},fiveSearch:sampleMilk}
 const result=await diagnose('233786','',api)
 assert.equal(result.magnit.price,7999)
 assert.match(result.five.map.message,/403/)
 assert.equal(result.five.prices.state,'skipped')
 assert.equal((await diagnose('233786','ABC',api)).five.prices.state,'ok')
})
test('Выбор адреса на карте и обработка пустого ответа и таймаута',async()=>{
 const api={search:async()=>{throw new DOMException('timeout','TimeoutError')},
   fiveStores:async()=>[{code:'AAA',address:'Другой'},{code:'BBB',address:'Примерная, 1'}],
   fiveSearch:async code=>code==='BBB'?[]:sampleMilk()}
 const result=await diagnose('233786','',api,'Город, Примерная, 1')
 assert.match(result.magnit.message,/ожидания/)
 assert.equal(result.five.map.state,'ok')
 assert.equal(result.five.prices.state,'empty')
})
import assert from 'node:assert/strict'
import {recipes} from './public/recipes.mjs'
import {products} from './public/products.mjs'
import {calculate,calories,updateStock} from './public/calc.mjs'
import {packageSize} from './magnit.mjs'
import initial from './public/snapshot.json' with {type:'json'}
import five from './public/five-catalog.json' with {type:'json'}
import {prices,fiveOffers,parseCard,ranked} from './public/shop.mjs'
import {parseCatalog} from './public/parse.mjs'
import {parsePantry} from './public/pantry.mjs'
test('Быстрый ввод запасов, единицы измерения, повторы и неизвестные продукты',()=>{
 const list=parsePantry('картошка 1 кг, курица 400 г, яйца 3 шт, молоко 0,5 л; картофель 5 г\nмасло 5, чеснок 3 мл')
 assert.deepEqual(list.values,{potato:1000,chicken:400,egg:3,milk:500})
 assert.deepEqual(list.unknown,['картофель 5 г','масло 5','чеснок 3 мл'])
})
const linked=fiveOffers(five)
const state={data:initial,chosen:{},custom:{},preferFive:true,fivePrices:Object.fromEntries(Object.entries(linked).map(([k,v])=>[k,v[0]]))}
const catalog=prices(state,initial)
const offers={...catalog,potato:{size:1000,price:5000}}
test('Для каждого ингредиента есть товар с ценой и фасовкой',()=>{
  for(const r of recipes){
    for(const id of Object.keys(r.ingredients)){
      assert.ok(products[id]&&catalog[id]?.price>0&&catalog[id]?.size>0,id)
      const item=catalog[id]
      if(item.estimate)assert.ok(!item.url)
      else if(item.five)assert.ok(item.url.startsWith('https://5ka.ru/product/'))
      else assert.equal(new URL(item.url).searchParams.get('shopCode'),'233786')
    }
    assert.ok(calories(r)>0)
  }
  assert.equal(calories(recipes[0]),424)
})
test('Оба режима содержат более 200 разных блюд, привязанных к источникам',()=>{
 for(const air of [true,false]){
   const list=recipes.filter(x=>!!x.air===air)
   assert.ok(list.length>200)
   assert.equal(new Set(list.map(r=>r.name)).size,list.length)
   for(const r of list){
     assert.ok(r.mode&&r.steps.length>=3&&r.time>0&&r.link.startsWith('https://'),r.name)
     if(air)assert.ok(r.air[0]>=140&&r.air[0]<=205&&r.air[1]>=5,r.name)
     const plan={[r.id]:r.servings},cost=calculate(plan,catalog)
     assert.ok(cost.spent>=cost.cost&&cost.cost>0)
     const bought=updateStock({},cost.rows,true)
     const ready=calculate(plan,catalog,bought)
     assert.equal(ready.spent,0)
     assert.doesNotThrow(()=>updateStock(bought,ready.rows,false))
   }
 }
})
test('Пятёрочка, цены с сайта, фасовка и резервный магазин',()=>{
 assert.ok(five.items.length>=900)
 assert.equal(catalog.potato.five,true)
 assert.equal(catalog.potato.size,1000)
 assert.ok(catalog.chicken.url.startsWith('https://magnit.ru/'))
 assert.equal(prices({...state,preferFive:false},initial).potato.url,initial.items.potato[0].url)
 assert.equal(catalog.oats.size,500)
 assert.equal(catalog.egg.size,10)
 assert.equal(parseCard('Молоко отборное\n930 мл\nЦена\n99\n99 ₽','milk').price,99.99)
 assert.equal(parseCard('Нет в наличии\nМолоко\n900 мл\nЦена 45 ₽','milk'),null)
 const items=parseCatalog('Картофель отечественный\nЦена за 1 кг\nЦена\n49\n99 ₽\nЯйца куриные 10шт\n500 г\nЦена\n99\n99 ₽')
 assert.deepEqual(items.map(i=>[i.price,i.size]),[[4999,1000],[9999,10]])
 const complete={...recipes[0].ingredients}
 assert.equal(ranked({0:1},complete,catalog,calculate).missing.length,0)
 delete complete.garlic
 assert.equal(ranked({0:1},complete,catalog,calculate).missing[0].id,'garlic')
})
test('На две порции 400 г картофеля из 1 кг',()=>{
  const potato=calculate({0:2},offers).rows.find(r=>r.id==='potato')
  assert.equal(potato.packs,1)
  assert.equal(potato.used,2000)
  assert.equal(potato.pay,5000)
  assert.equal(potato.left,600)
})
test('Объединение блюд, покупка, приготовление и повторное использование',()=>{
  const plan={0:2,4:4}
  const stock={potato:150,egg:4}
  const first=calculate(plan,offers,stock)
  const potato=first.rows.find(r=>r.id==='potato')
  assert.equal(potato.need,1120)
  assert.equal(potato.packs,1)
  const afterPurchase=updateStock(stock,first.rows,true)
  const next=calculate(plan,offers,afterPurchase)
  assert.equal(next.spent,0)
  assert.equal(next.cost,first.cost)
  const left=updateStock(afterPurchase,next.rows,false)
  assert.equal(left.potato,30)
  assert.equal(left.egg,4)
  assert.equal(calculate({0:5},offers).rows[0].packs,1)
  assert.equal(calculate({0:6},offers).rows[0].packs,2)
  assert.throws(()=>updateStock({},first.rows,false))
})
test('Весовые продукты, дробные литры и несколько пакетиков',()=>{
  assert.equal(packageSize({name:'Гречка 5пак*80г'},'г'),400)
  assert.equal(packageSize({name:'Молоко 2.5% 0,9л'},'мл'),900)
  assert.equal(packageSize({name:'Яйцо 10шт'},'шт'),10)
  assert.equal(packageSize({name:'Молоко 930г'},'мл'),0)
  assert.equal(packageSize({weighted:{isWeighted:true,shelfWeight:2000}},'г'),2000)
})

import {parseCity} from './city-prices.mjs'
import {mergeFive,storeCode,validPromo,weekly} from './public/five-source.mjs'
import {expirePromos} from './public/online.mjs'
const cityHtml=(dates='с 29 декабря по 4 января 2027',name='Макароны Альфа, 450 г')=>
 '<h1>Каталог акций «Пятёрочка» — Тихорецк</h1>'+dates+
 '<article id="id_product_234"><div class="product__name">'+name+'</div><div class="product__price-new">76<span>99</span></div></article>'
test('Акции строго для Тихорецка с проверкой срока по Москве и размера упаковки',()=>{
 const time=Date.parse('2026-12-29T00:00:00+03:00')
 const {offers,until}=parseCity(cityHtml(),time)
 assert.equal(offers.pasta.price,7699)
 assert.equal(offers.pasta.size,450)
 assert.equal(until,Date.parse('2027-01-05T00:00:00+03:00'))
 assert.throws(()=>parseCity(cityHtml(),time-1))
 assert.throws(()=>parseCity(cityHtml(),until))
 assert.throws(()=>parseCity(cityHtml().replace('Тихорецк','Москва'),time))
 for(const name of ['Макароны Альфа, 100 г','Макароны Альфа, 450 мл','Макароны Альфа при покупке от 3 шт, 450 г']){
   assert.deepEqual(parseCity(cityHtml(undefined,name),time).offers,{})
 }
 const same={name:'Макароны Альфа 450г',size:450,price:7899,unit:'г',time:time-2000}
 assert.equal(mergeFive({pasta:same},offers,{},time).pasta.price,7699)
 assert.equal(mergeFive({pasta:{...same,size:500}},offers,{},time).pasta.price,7899)
 assert.equal(mergeFive({pasta:same},offers,{pasta:{storeCode,price:8099}},time).pasta.price,8099)
 assert.equal(mergeFive({pasta:same},offers,{},until).pasta.price,7899)
})
test('Скидка не продлевается при запуске, ручной ввод и сторонние магазины изолированы',()=>{
 const now=Date.now(),until=now+3600000,code=initial.code
 const item={city:true,five:true,name:'Макароны',sku:'promo-123',price:7699,size:450,unit:'г',url:weekly+'#id_product_123',time:now,until}
 const report={time:now,magnit:{},five:{prices:{},map:{}}}
 const input={code,report,promos:{pasta:item},fivePrices:{pasta:item,milk:{...item,city:false,unit:'мл',storeCode:'AAAA',url:'https://5ka.ru/product/test/'}}}
 const result=validatePrices(input,code)
 assert.deepEqual(Object.keys(result.five),['pasta'])
 assert.ok(validPromo(item,until-1))
 assert.equal(validPromo(item,until),false)
 assert.deepEqual(validatePrices({...input,promos:{pasta:{...item,url:'https://5ka.ru/'}}},code).five,{})
 const s={data:initial,chosen:{},preferFive:true,custom:{},fivePrices:{}}
 applyOnline(s,result)
 assert.equal(prices(s,initial).pasta.price,7699)
 s.custom.pasta=item
 assert.ok(expirePromos(s,until))
 assert.ok(!s.custom.pasta&&!s.fivePrices.pasta&&!s.promos.pasta)
 s.custom.pasta={manual:true,price:5000}
 applyOnline(s,result)
 assert.equal(prices(s,initial).pasta.price,5000)
})
test('Скидка от трёх килограммов не применяется на один килограмм',()=>{
 const card='% от 3 кг\n4,82\nКартофель отечественный\nЦена за 1 кг\nСтарая цена\n49\n99 ₽\nЦена\n44\n99 ₽'
 assert.equal(parseCatalog(card)[0].price,4999)
 assert.equal(parseCatalog(card.replace('% от 3 кг','-10%'))[0].price,4499)
})

import {collectPrices,savePrice} from './public/phone.mjs'
import {fiveSearch} from './five.mjs'
const phoneState=()=>({five:{code:''},custom:{},fivePrices:{},data:initial,chosen:{},preferFive:true})
const milkRow={name:'Молоко 2,5% 900 мл',size:900,price:8299,sku:'3956584',unit:'мл',time:Date.now(),five:true,storeCode}
test('Телефон останавливается на 403 и сохраняет уже полученное, GitHub обновляет Магнит отдельно',async()=>{
 const state=phoneState(),calls=[]
 const result=await collectPrices(state,{signal:new AbortController().signal,progress(){},delay:0,search:async(code,id,q)=>{
   calls.push(q)
   assert.equal(code,storeCode)
   if(id==='milk')return [milkRow]
   throw Error('403')
 }})
 assert.deepEqual(calls,['молоко','Картофель'])
 assert.deepEqual(result.matched,['milk'])
 assert.match(result.reason,/403/)
 assert.equal(state.fivePrices.milk.price,8299)
 applyOnline(state,{code:initial.code,time:initial.time+1,items:{milk:[{price:8000}]},five:{milk:{...milkRow,storeCode:undefined,delivery:true,time:milkRow.time+1,price:9550}}})
 assert.equal(state.data.items.milk[0].price,8000)
 assert.equal(prices(state,initial).milk.price,8299)
})
test('При 429, отмене или сбое загрузки телефон оставляет прежние цены',async()=>{
 for(const error of ['429','401','сеть','cancel']){
  const state=phoneState(),controller=new AbortController()
  state.fivePrices.milk=milkRow
  let calls=0
  const result=await collectPrices(state,{signal:controller.signal,progress(){},delay:0,search:async()=>{
    calls++
    if(error==='cancel'){controller.abort();return [{...milkRow,price:1}]}
    throw Error(error)
  }})
  assert.equal(calls,error==='сеть'?2:1)
  assert.ok(result.reason)
  assert.equal(state.fivePrices.milk.price,8299)
 }
})
test('С телефона учитываются выбранный магазин, название, единицы, артикул и ручная цена',()=>{
 const state=phoneState()
 for(const changes of [{storeCode:'OTHER'},{unit:'г'},{name:'Молоко сухое 2,5%',sku:'123'}]){
   assert.equal(savePrice(state,'milk',[{...milkRow,...changes}]),undefined)
 }
 state.custom.milk={manual:true,price:9000}
 assert.equal(savePrice(state,'milk',[milkRow]),undefined)
 state.custom.milk={five:true,sku:'3956584',size:900,price:9700}
 assert.equal(savePrice(state,'milk',[{...milkRow,size:1000}]),undefined)
 assert.equal(savePrice(state,'milk',[{...milkRow,sku:'111'}]),undefined)
 assert.equal(savePrice(state,'milk',[milkRow]).price,8299)
 assert.equal(state.custom.milk.price,8299)
})
test('Ответ поиска Пятёрочки проверяется по магазину и фасовке',async t=>{
 const item={name:'Молоко 2.5% 900мл',price:'82.99',plu:'3956584'}
 const body={store_code:storeCode,products:[item,{...item,is_available:false},{...item,store_code:'OTHER'},{...item,price:0}]}
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   assert.ok(url.includes('/stores/3A8H/search?'))
   assert.equal(options.credentials,'omit')
   return Response.json(body)
 })
 const rows=await fiveSearch(storeCode,'milk','молоко')
 assert.equal(rows.length,1)
 assert.equal(rows[0].price,8299)
 assert.equal(rows[0].size,900)
 body.store_code='OTHER'
 await assert.rejects(fiveSearch(storeCode,'milk','молоко'),/store/)
})
test('Проверка с сеансом ограничена одним запросом молока, обычный поиск остаётся гостевым',async t=>{
 const {checkMilkSession}=await import('./five.mjs')
 const calls=[]
 t.mock.method(globalThis,'fetch',async(u,o)=>{
   calls.push([new URL(u),o])
   return Response.json({products:[]})
 })
 await checkMilkSession()
 await fiveSearch(storeCode,'milk','молоко')
 assert.equal(calls.length,2)
 const [[url,options]]=calls
 assert.equal(url.origin,'https://5d.5ka.ru')
 assert.equal(url.pathname,'/api/catalog/v3/stores/3A8H/search')
 assert.equal(url.searchParams.get('q'),'молоко')
 assert.equal(options.credentials,'include')
 assert.equal(options.redirect,'error')
 assert.equal(options.referrerPolicy,'no-referrer')
 assert.equal(calls[1][1].credentials,'omit')
})
import {pinMagnit} from './public/shop.mjs'
import {priceTimes,recordCheck,checkResults} from './public/online.mjs'
test('Магнит только на Чапаева, в том числе при переходе со старых сохранений',()=>{
 assert.equal(initial.code,'233786')
 assert.match(initial.address,/Чапаева.*21/)
 assert.ok(!initial.alternate)
 const foreign={sku:'X',price:1000,size:200,url:'https://magnit.ru/product/X?shopCode=999999'}
 const s={data:{code:'999999',time:Date.now(),items:{heart:[foreign]}},chosen:{heart:'X'},
    fivePrices:{},custom:{heart:foreign,egg:{manual:true,price:100,size:1},milk:{five:true,price:7500}},stock:{milk:500}}
 pinMagnit(s,initial)
 assert.equal(s.data.code,'233786')
 assert.deepEqual(s.chosen,{})
 assert.ok(!s.custom.heart&&s.custom.egg.manual&&s.custom.milk.five)
 assert.equal(s.stock.milk,500)
 const offers=prices(s,initial)
 for(const x of Object.values(offers)){
   if(x.five||x.manual)continue
   if(x.estimate)assert.ok(!x.url)
   else assert.equal(new URL(x.url).searchParams.get('shopCode'),'233786')
 }
})
const sameFeed=()=>({code:initial.code,time:200,items:{milk:[{price:7999}]},five:{},
  report:{time:190,magnit:{state:'ok'},five:{code:storeCode,prices:{state:'error'},storeItems:0}}})
test('Успешная проверка без изменений даёт галочку. Время цен и время проверки независимы',()=>{
 const s=phoneState(),db={time:100,items:[{}]},feed=sameFeed()
 s.data={code:initial.code,items:feed.items,time:feed.time}
 assert.equal(applyOnline(s,feed),false)
 s.fivePrices={milk:{price:1,size:1,city:true,time:400},egg:{manual:true,price:99,size:10,time:500}}
 assert.deepEqual(priceTimes(s,db),{five:100,magnit:200})
 const success={code:storeCode,reason:'',matched:['milk']}
 recordCheck(s,db,checkResults(s,feed,success),500)
 assert.deepEqual(s.priceCheck,{five:{time:100,ok:true,checkedAt:500},magnit:{time:200,ok:true,checkedAt:500}})
 recordCheck(s,db,checkResults(s,feed),600)
 assert.equal(s.priceCheck.magnit.ok,true)
 assert.equal(s.priceCheck.five.ok,false)
 assert.equal(s.priceCheck.magnit.time,200)
 recordCheck(s,db,checkResults(s),700)
 recordCheck(s,db,checkResults(s,feed),feed.report.time)
 assert.equal(s.priceCheck.magnit.ok,false)
 assert.equal(s.priceCheck.magnit.time,200)
})
test('Старая копия после отказа сети, акции, другой магазин и пустой ответ не дают ложной галочки',()=>{
 const s=phoneState(),feed=sameFeed()
 const failed={five:false,magnit:false}
 assert.deepEqual(checkResults(s,{...feed,cached:true}),failed)
 assert.deepEqual(checkResults(s,{...feed,items:{}}),failed)
 assert.deepEqual(checkResults(s,{...feed,code:'999999'}),failed)
 assert.deepEqual(checkResults(s,undefined,{code:storeCode,matched:['milk'],reason:'HTTP 403'}),failed)
 assert.deepEqual(checkResults(s,undefined,{code:storeCode,matched:[]},true),{five:false,magnit:true})
 feed.report.five={code:storeCode,prices:{state:'ok'},storeItems:1}
 feed.five={milk:{delivery:true},pasta:{city:true}}
 assert.equal(checkResults(s,feed).five,false)
 feed.five.milk={storeCode}
 assert.equal(checkResults(s,feed).five,true)
 s.five.code='ZZZZ'
 assert.equal(checkResults(s,feed).five,false)
})
