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
 const code='233786',report={time:1,five:{prices:{}},magnit:{}}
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
      else assert.ok(item.url.includes('shopCode='+(item.reserve?'992314':initial.code)))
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
