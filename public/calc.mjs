import {products} from './products.mjs'
import {recipes} from './recipes.mjs'

export function calories(recipe){
  return Math.round(Object.entries(recipe.ingredients).reduce((sum,[id,amount])=>{
    const p=products[id]
    return sum+p.kcal*amount/(p.unit==='шт'?1:100)
  },0))
}

// Все цены и суммы в копейках. Объединяем блюда до округления до упаковок.
export function calculate(plan,offers,stock={}){
  const amounts={}
  for(const [index,count] of Object.entries(plan)){
    for(const [id,portion] of Object.entries(recipes[index].ingredients))
      amounts[id]=(amounts[id]||0)+portion*count
  }
  let spent=0,cost=0
  const rows=Object.entries(amounts).map(([id,need])=>{
    const offer=offers[id], have=stock[id]||0
    need=Number(need.toFixed(3))
    const deficit=Math.max(0,need-have)
    const packs=deficit?Math.ceil(deficit/offer.size):0
    const pay=packs*offer.price, used=Math.round(need*offer.price/offer.size)
    cost+=used
    spent+=pay
    return {id,offer,have,need,packs,pay,used,left:have+packs*offer.size-need}
  })
  return {rows,cost,spent}
}

export function updateStock(stock,rows,buy){
  const result={...stock}
  for(const r of rows){
    const n=Number(((result[r.id]||0)+(buy?r.packs*r.offer.size:-r.need)).toFixed(3))
    if(n<0)throw Error('Недостаточно продуктов')
    if(n)result[r.id]=n
    else delete result[r.id]
  }
  return result
}
