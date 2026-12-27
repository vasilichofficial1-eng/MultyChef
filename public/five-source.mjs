export const storeCode='3A8H'
export const storeName='Тихорецк, Краснооктябрьская, 48А'
export const weekly='https://proshoper.ru/tihoreck/actions/pyaterochka/'
export function validPromo(x,now=Date.now()){
 return x?.city===true&&x.five===true&&x.url?.startsWith(weekly+'#id_product_')&&
   /^\d+$/.test(x.url.slice((weekly+'#id_product_').length))&&Number.isSafeInteger(x.until)&&
   now<x.until&&x.time<x.until&&x.until-x.time<=32*86400000
}
export function mergeFive(offers,promos,store,now=Date.now()){
 const result={...offers}
 for(const [id,p] of Object.entries(promos)){
   if(!validPromo(p,now))continue
   const other=result[id]
   if(!other||other.name===p.name&&other.size===p.size&&p.price<other.price)result[id]=p
 }
 for(const [id,x] of Object.entries(store))if(x.storeCode===storeCode)result[id]=x
 return result
}
