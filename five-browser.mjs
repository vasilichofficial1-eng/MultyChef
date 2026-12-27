// Read public delivery cards only after the site confirms the public shop address.
import {storeName} from './public/five-source.mjs'
import {parseCatalog} from './public/parse.mjs'
import {fiveOffers} from './public/shop.mjs'
const street=/Краснооктябрьская(?: ул(?:ица)?\.?)?[,]?\s+48[аa](?![\dа-я])/i
export async function readDelivery(db){
 let browser,stage='Браузер недоступен'
 const items={}
 try{
   const {chromium}=await import('playwright-core')
   browser=await chromium.launch({channel:'chrome'})
   const page=await browser.newPage({locale:'ru-RU'})
   page.setDefaultTimeout(7500)
   stage='Сайт доставки недоступен'
   const response=await page.goto('https://5ka.ru/catalog/',{waitUntil:'domcontentloaded',timeout:20000})
   if(!response?.ok())return {items,stage:'Сайт доставки · HTTP '+response?.status()}
   const address=page.getByText(/^(Ука(зать|жите)|Выб(рать|ерите)|Добавить) адрес( доставки)?$/i).first()
   const unavailable=page.getByText(/проблемы со связью|доступ ограничен|подтвердите, что вы|проверьте подключение/i).first()
   await address.or(unavailable).first().waitFor()
   if(await unavailable.isVisible())return {items,stage}
   stage='Адрес доставки не подтверждён'
   await address.click()
   const field=page.locator('input[placeholder*="адрес" i]:visible, input[placeholder*="улиц" i]:visible').first()
   await field.fill(storeName)
   const result=page.getByText(street).filter({visible:true}).first()
   await result.click()
   if(!/Тихорецк/i.test(await page.locator('body').innerText()))return {items,stage}
   await page.getByText(/^Доставить сюда$/i).first().click()
   await field.waitFor({state:'hidden'})
   const links=page.locator('a[href*="/product/"]')
   const source=fiveOffers(db)
   const deadline=Date.now()+150000
   for(const [id,list] of Object.entries(source)){
     if(!list.length||Date.now()>deadline)continue
     const item=list[0]
     const res=await page.goto('https://5ka.ru/search/?text='+encodeURIComponent(item.name),{waitUntil:'domcontentloaded',timeout:15000})
     if(!res?.ok())break
     await links.first().waitFor()
     const header=await page.locator('body').innerText()
     if(!street.test(header)||!/Тихорецк/i.test(header))break
     stage='Точных совпадений нет'
     const card=links.evaluateAll((els,sku)=>els.find(a=>a.href.endsWith('--'+sku+'/'))?.innerText,item.sku)
     const raw=await card
     if(raw&&!/нет в наличии|по карте/i.test(raw)){
       const row=parseCatalog(raw).find(x=>x.name===item.name&&x.unit===item.unit&&x.size===item.size)
       if(row)items[id]={...item,price:row.price,time:Date.now(),web:true}
     }
     await page.waitForTimeout(1200)
   }
 }catch{}finally{await browser?.close().catch(()=>{})}
 return {items,stage:Object.keys(items).length?'Цены доставки подтверждены':stage}
}
