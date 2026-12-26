import {products} from './products.mjs'

const aliases={
 potato:'картошка|картошки|картофеля|картоху',chicken:'курица|курицы|грудка|куриная грудка|куриное филе|филе курицы|куриного филе',egg:'яйцо|яйца|яиц|яйца куриные',
 milk:'молоко|молока',sour:'сметана|сметаны',cream:'сливки|сливок',curd:'творог|творога',butter:'сливочное масло',oil:'растительное масло|подсолнечное масло',
 cheese:'сыр|сыра|твердый сыр',onion:'лук|лука|репчатый лук',carrot:'морковка|моркови',garlic:'чеснока',
 rice:'рис|риса',oats:'овсянка|геркулес|овсяные хлопья',sem:'манка',bar:'перловка',pasta:'паста|спагетти|макарон',nood:'лапша',
 mushroom:'грибы|шампиньон|шампиньонов|грибов',pep:'перец|болгарский перец|сладкий перец',tomato:'томат|томаты|помидор|помидоров',cabbage:'капуста',z:'кабачки|цукини',
 tur:'индейка|индейки',thigh:'бедро|бедра',leg:'голени|голень|ножки',wing:'крылья|крылышки',cm:'куриный фарш',mince:'говяжий фарш',
 fish:'минтай',salmon:'семга',cod:'треска',shrimp:'креветки',buckwheat:'греча|гречневая крупа|гречки',apple:'яблоко|яблок',banana:'банан',
 flour:'мука|муки',sugar:'сахара',bread:'хлеб',kef:'кефира',yog:'йогурт',beans:'фасоль',corn:'кукуруза',peas:'горошек'
}
const normalize=s=>s.toLowerCase().replaceAll('ё','е').trim().replace(/\s+/g,' ')
const exact=new Map()
export const keywords={}
for(const [id,p] of Object.entries(products)){
 const terms=[normalize(p.name),...(aliases[id]||'').split('|').filter(Boolean)]
 for(const term of terms)exact.set(term,id)
 keywords[id]=terms.join(' ')
}

export function parsePantry(text){
 const values={},unknown=[]
 for(const raw of text.split(/[\n;]+|,(?!\d)/)){
   const part=normalize(raw)
   if(!part)continue
   const m=part.match(/^(.+?)\s*[:—-]?\s*(\d+(?:[.,]\d+)?)\s*(кг|г|гр|л|мл|шт)?\.?$/)
   const id=m&&exact.get(m[1].trim())
   if(!id){unknown.push(raw.trim());continue}
   const unit=m[3]||products[id].unit
   const base=({кг:'г',гр:'г',л:'мл'})[unit]||unit
   const n=Math.round(+m[2].replace(',','.')*(['кг','л'].includes(unit)?1000:1)*1000)/1000
   if(base!==products[id].unit||n<=0||n>100000||id in values)unknown.push(raw.trim())
   else values[id]=n
 }
 return {values,unknown}
}
