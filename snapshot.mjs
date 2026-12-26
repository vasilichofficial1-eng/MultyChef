import {catalog,stores} from './magnit.mjs'
import {products} from './public/products.mjs'
import {writeFile} from 'node:fs/promises'
const [query,code]=process.argv.slice(2)
const shops=await stores(query)
console.log(shops.slice(0,14))
if(code){
  const shop=shops.find(x=>x.code===code)
  if(!shop)throw Error('Уточните код магазина')
  const data=await catalog(code)
  data.address=shop.address
  for (const id of Object.keys(products))console.log(id, data.items[id]?.slice(0,2).map(i=>i.name+' '+i.size+' за '+i.price/100))
  await writeFile('public/snapshot.json',JSON.stringify(data,null,2))
}
