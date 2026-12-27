export function parseCatalog(text){
 const plain=text.replaceAll('\r','').replace(/[\u00A0\u202F]/g,' ')
 const items=[]
 function add(name,measure,price,url=''){
   if(!name||name.length>210||/нет в наличии/i.test(name)||!(price>0&&price<10000000))return
   if(url&&!/^https:\/\/5ka\.ru\/product\/[a-z0-9_-]+\/?$/i.test(url))return
   const pieces=/^яйц/i.test(name)&&name.match(/(\d+)\s*шт/i)
   const m=measure.match(/(\d+(?:[.,]\d+)?)\s*(кг|г|мл|л|шт)/i)
   if(!pieces&&!m)return
   const unit=pieces?'шт':({кг:'г',л:'мл'}[m[2]]||m[2])
   const size=pieces?+pieces[1]:Math.round(+m[1].replace(',','.')*(['кг','л'].includes(m[2])?1000:1))
   if(size>0)items.push({name:name.trim(),price:Math.round(price),size,unit,url})
 }
 for(const row of plain.split('\n')){
   const [name,measure,amount,url]=row.split('\t')
   if(amount&&measure)add(name,measure,Number(amount.replace(',','.'))*100,url)
 }
 if(!items.length){
   const lines=plain.split(/\n+/).map(s=>s.trim()).filter(Boolean)
   for(let i=2;i<lines.length;i++){
     if(!/^(старая цена|цена)$/i.test(lines[i]))continue
     const amounts=lines.slice(i,i+10).join(' ')
     const vals=[...amounts.matchAll(/цена\s*(\d{1,5})(?:[,. ](\d\d))?\s*₽/gi)]
     if(!vals.length)continue
     const multi=/от \d+ (шт|кг)/i.test(lines.slice(Math.max(0,i-5),i).join(' '))
     const best=/старая/i.test(lines[i])&&vals.length>1&&!multi?vals[1]:vals[0]
     add(lines[i-2],lines[i-1],+best[1]*100+Number(best[2]||0))
   }
 }
 return items
}
