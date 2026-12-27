import {local,delivery,readCatalog} from './platform.mjs'
import {collectPrices,savePrice} from './phone.mjs'
import {storeCode,validPromo,weekly} from './five-source.mjs'
import {onlinePrices,applyOnline,expirePromos} from './online.mjs'
import {manual} from './sources.mjs'
import {products} from './products.mjs'
import {keywords,parsePantry} from './pantry.mjs'
import {recipes,originals} from './recipes.mjs'
import {calories,calculate,updateStock} from './calc.mjs'
import {fiveOffers,asOffer,prices,origin,parseCard,ranked} from './shop.mjs'
import icons from './icons.mjs'

const $=s=>document.querySelector(s)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=(name,size=20)=>`<svg class="icon i${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`
const rub=(n,short=false)=>(n/100).toLocaleString('ru-RU',{maximumFractionDigits:short?0:2})+' ₽'
const qty=(id,n)=>n.toLocaleString('ru-RU')+' '+products[id].unit
const portions=n=>n+' '+(n===1?'порция':n<=4?'порции':'порций')
const duration=n=>n<60?n+' мин':Math.floor(n/60)+' ч'+(n%60?' '+n%60+' мин':'')
const stamp=t=>new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
const initial=await fetch('snapshot.json').then(r=>r.json())
let db=await readCatalog().catch(()=>({time:0,items:[]}))
let linked=fiveOffers(db)
const key='multichef.v1'
const state={air:false,edits:{},rated:{},cooked:{},fivePrices:{},preferFive:true,plan:{},favorites:[],stock:{},custom:{},chosen:{},data:initial,five:{address:delivery,code:''},...JSON.parse(localStorage.getItem(key)||'{}')}
if(state.data.code===initial.code&&state.data.time<=initial.time)state.data=initial
for(const [id,edit] of Object.entries(state.edits))if(recipes[id])Object.assign(recipes[id],edit)
function attachPrices(){
  expirePromos(state)
  for(const id in products){
    const previous=state.fivePrices[id]
    if(previous?.storeCode&&previous.storeCode!==(state.five.code||storeCode))delete state.fivePrices[id]
    else if(previous?.storeCode||previous?.manual||previous?.pasted||previous?.online&&previous.time>(linked[id][0]?.time||0))continue
    if(state.custom[id]?.reference)delete state.custom[id]
    const saved=state.custom[id]?.delivery&&previous?.delivery&&db.items.find(x=>previous.url?x.url===previous.url:x.name===previous.name&&x.size===previous.size)
    const latest=(saved&&asOffer(saved,id))||linked[id][0]
    if(!state.five.code&&latest)state.fivePrices[id]=latest
    else if(previous?.reference||previous?.delivery)delete state.fivePrices[id]
    if(state.custom[id]?.delivery&&latest?.sku===state.custom[id].sku)state.custom[id]=latest
  }
  for(const [id,x] of Object.entries(state.custom))if(x.five)state.fivePrices[id]=x
}
attachPrices()
function choices(id,five){
 if(!five)return state.data.items[id]||[]
 const first=state.fivePrices[id]
 const promo=(!state.five.code||state.five.code===storeCode)&&state.promos?.[id]
 return [promo,first,...(state.five.code?[]:linked[id])].filter((x,i,all)=>x&&(!x.city||validPromo(x))&&all.findIndex(y=>y?.sku===x.sku)===i)
}
const ids=Object.keys(products).sort((a,b)=>products[a].name.localeCompare(products[b].name,'ru'))
let limit=24,recommend=false,serves=2,personal='all',onlyHome=false
let tab=0,group=0,query='',sort=0,filters={},view=null,historyStack=[],timer,shops=[],busy=false,status='',undo
const modal=$('#modal')
const nav=[['Рецепты','BookOpen'],['Избранное','Heart'],['Запасы','Refrigerator']]
const groups=[['Все блюда','LayoutGrid'],['Завтраки','Coffee'],['Первые блюда','Soup'],['Вторые блюда','CookingPot'],['Гарниры','Salad'],['Десерты','CakeSlice'],['Закуски','Utensils']]
const sorts=['По умолчанию','Сначала дешевле','Сначала быстрее','Меньше калорий','Меньше докупить','По моей оценке']
const isFav=id=>state.favorites.includes(id)
const offers=()=>prices(state,initial)
const calc=plan=>calculate(plan,offers(),state.stock)
const tag=id=>origin(offers()[id])
const fallback=id=>{const x=offers()[id];return !!(x.reserve||x.estimate||x.reference)}
const approx=c=>c.rows.some(({offer:o})=>o.estimate||o.reserve||o.reference)
const plural=n=>n%10===1&&n%100!==11?'рецепт':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?'рецепта':'рецептов'
const productOptions=id=>ids.map(k=>`<option value="${k}" ${k===id?'selected':''}>${products[k].name} (${products[k].unit})</option>`).join('')
const personalOptions=['Все рецепты','Готовил','Не готовил','С оценкой','Мои изменения']
const resetList=()=>{group=0;limit=24;query='';filters={};sort=0;personal='all';recommend=false;onlyHome=false}
const save=()=>{localStorage.setItem(key,JSON.stringify(state));render()}
function toast(msg,canUndo=false){
  const el=$('#toast')
  el.innerHTML=esc(msg)+(canUndo?' <button data-do="undo">Отменить</button>':'')
  if(modal.open)modal.append(el)
  else document.body.append(el)
  el.hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>{el.hidden=true},canUndo?7500:3200)
}
function storeLine(){
  return 'Пятёрочка · '+esc(state.five.address)+' · Магнит · '+esc(shortAddress(state.data.address))
}
function render(){
  const count=Object.keys(state.plan).length
  $('#bar').innerHTML=`<button class="logo" data-do="tab" data-id="0"><img src="logo.svg" alt="">Мультишеф</button>
    <nav>${nav.map(([name,ico],i)=>`<button data-do="tab" data-id="${i}" class="${tab===i?'active':''}">${icon(ico,19)}${name}</button>`).join('')}</nav>
    <div class="tools"><button class="shop" aria-label="Магазины" data-do="store" title="${esc(state.data.address)}">
    <span class="marks"><span class="magnit">М</span><span class="five">5</span></span><span><b>Магазины</b><small>${state.preferFive?'Сначала Пятёрочка':esc(shortAddress(state.data.address))}</small></span>${icon('ChevronDown',15)}</button>
    <button class="primary cart" data-do="cart" aria-label="Корзина, блюд ${count}">${icon('ShoppingBasket',21)}<span>Корзина</span>${count?'<b>'+count+'</b>':''}</button></div>`
  if(tab===2)return pantry()
  $('#main').innerHTML=`<section class="heading"><div class="catalog-title"><h1>${tab?'Избранное':recommend?'Из запасов':'Рецепты'}</h1>
    <div class="appliances">${['Мультиварка','Аэрогриль'].map((name,i)=>`<button data-do="appliance" data-id="${i}" aria-pressed="${state.air===!!i}">${icon(i?'Flame':'CookingPot',18)}${name}</button>`).join('')}</div></div>
    <div class="searchline"><label class="search">${icon('Search',21)}<input type="search" id="query" aria-label="Поиск" placeholder="Найти блюдо или ингредиент" value="${esc(query)}"></label>
    <button data-do="filter" class="filter ${Object.keys(filters).length?'on':''}" aria-label="Фильтры" title="Фильтры">${icon('SlidersHorizontal')}</button></div></section>
    <section class="controls"><div class="groups">${groups.map(([name,ico],i)=>state.air&&i===2?'':`<button class="chip ${i===group?'selected':''}" data-do="group" data-id="${i}">${icon(ico,18)}${name}</button>`).join('')}</div>
    <label class="sort">${icon('ArrowUpDown',17)}<span>${sorts[sort]}</span>${icon('ChevronDown',15)}<select aria-label="Сортировка" id="sort">${sorts.map((s,i)=>`<option value="${i}" ${i===sort?'selected':''}>${s}</option>`).join('')}</select></label></section>
    <div class="toolbar"><b id="found"></b>
    <div class="compact"><select id="personal" aria-label="Статус рецепта">${personalOptions.map((x,i)=>`<option value="${i||'all'}" ${personal===String(i||'all')?'selected':''}>${x}</option>`).join('')}</select>
    ${!tab?`<button class="${recommend?'enabled':''}" data-do="recommend">${icon('Refrigerator',16)} Из запасов</button>`:''}</div></div>
    ${recommend?`<div class="recommend"><div>Что приготовить дома<p>Сначала блюда, для которых нужно докупить меньше продуктов. При равном количестве сравниваем сумму на кассе.</p></div>${stepper('persons',serves)}<label><input id="onlyHome" type="checkbox" ${onlyHome?'checked':''}> Всё есть</label><button data-do="tab" data-id="2" class="link">Изменить запасы</button></div>`:''}
    <div class="grid" id="cards"></div><div id="more"></div><footer><button data-do="store">${icon('MapPin',16)}${storeLine()}</button>Стоимость и калории указаны на порцию</footer>`
  cards()
}
import webp from './photos.mjs'
import previews from './preview-index.mjs'
const packs=new Map(),thumbnails=new Map()
function loadPreview(id){
  const [pack,start,end]=previews[id]
  const key=pack+'-'+start
  if(thumbnails.has(key))return Promise.resolve(thumbnails.get(key))
  if(!packs.has(pack)){
    packs.set(pack,fetch('preview-'+pack+'.bin',{signal:AbortSignal.timeout(14000)})
      .then(res=>{if(!res.ok)throw Error('preview');return res.blob()})
      .catch(e=>{packs.delete(pack);throw e}))
  }
  return packs.get(pack).then(bytes=>{
    if(bytes.size<end)throw Error('preview')
    if(!thumbnails.has(key))thumbnails.set(key,URL.createObjectURL(bytes.slice(start,end,'image/webp')))
    return thumbnails.get(key)
  })
}
let queued=false
function preparePhotos(){
  queued=false
  for(const img of document.querySelectorAll('img[data-preview]')){
    const fallback=img.dataset.preview
    delete img.dataset.preview
    loadPreview(img.dataset.recipe).then(url=>{img.src=url}).catch(()=>{img.src=fallback})
  }
}
function photo(r){
  if(!r.photo)return `<div class="photo p${r.id}" style="--x:${r.id%3*50}%;--y:${Math.floor(r.id/3)*50}%" role="img" aria-label="${esc(r.name)}"></div>`
  const alternate=webp[r.photo.split('/iblock/')[1]]
  const src=alternate?'https://api.polaris.ru/upload/webp/'+alternate:r.photo
  if(!queued){queued=true;queueMicrotask(preparePhotos)}
  return `<div class="remote photo">${icon('ChefHat',40)}<img data-preview="${esc(src)}" data-recipe="${r.id}" alt="${esc(r.name)}" width="960" height="640" decoding="async" referrerpolicy="no-referrer"></div>`
}
const heart=id=>`<button data-do="fav" data-id="${id}" class="heart ${isFav(id)?'liked':''}" aria-label="${isFav(id)?'Убрать из избранного':'В избранное'}" aria-pressed="${isFav(id)}">${icon('Heart',21)}</button>`
const meta=r=>`<div class="meta"><span>${icon('Flame',18)}${calories(r)} ккал</span><i></i><span>${icon('Clock',17)}${duration(r.time)}</span></div>`
const lower=s=>s.toLowerCase().replaceAll('ё','е')
function cards(){
  const list=[],current=offers()
  const words=lower(query).trim().split(/\s+/)
  for(const r of recipes){
    if(!!r.air!==state.air||tab===1&&!isFav(r.id)||group&&groups[group][0]!==r.group)continue
    if(personal==='1'&&!state.cooked[r.id]||personal==='2'&&state.cooked[r.id]||personal==='3'&&!state.rated[r.id]||personal==='4'&&!state.edits[r.id])continue
    const haystack=lower([r.name,r.mode,...Object.keys(r.ingredients).map(id=>keywords[id])].join(' '))
    if(!words.every(part=>haystack.includes(part)))continue
    const c=calculate({[r.id]:1},current,state.stock)
    const {missing,spent,has}=ranked({[r.id]:recommend?serves:r.servings},state.stock,current,calculate)
    const cost=c.cost
    if(recommend&&(!has||onlyHome&&spent)||filters.onlyFive&&c.rows.some(x=>!x.offer.five))continue
    if(filters.price&&cost>filters.price*100||filters.kcal&&calories(r)>filters.kcal||filters.time&&r.time>filters.time||filters.stock&&spent)continue
    list.push({r,cost,spent,missing,estimate:approx(c),kcal:calories(r)})
  }
  list.sort((a,b)=>recommend&&sort===0?a.missing.length-b.missing.length||a.spent-b.spent:
    [a.r.id-b.r.id,a.cost-b.cost,a.r.time-b.r.time,a.kcal-b.kcal,a.spent-b.spent,(state.rated[b.r.id]||0)-(state.rated[a.r.id]||0)][sort])
  $('#found').textContent=list.length+' '+plural(list.length)
  $('#more').innerHTML=list.length>limit?`<button class="soft" data-do="more">Показать ещё ${Math.min(24,list.length-limit)} · ${limit} из ${list.length}</button>`:''
  const html=[]
  let last=''
  for(const {r,cost,spent,missing,estimate} of list.slice(0,limit)){
    const label=missing.length===0?'Всё есть дома':missing.length===1?'Докупить один продукт':'Докупить несколько продуктов'
    if(recommend&&!sort&&label!==last){html.push('<h2 class="row-title">'+label+'</h2>');last=label}
    const rating=state.rated[r.id],cooked=state.cooked[r.id]
    html.push(`<article>
    <div class="cover">${photo(r)}${heart(r.id)}
    <button class="badge ${cooked?'cooked':''}" data-do="review" data-id="${r.id}">${cooked?'✓ Готовил':'Не готовил'}${rating?' · ★ '+rating+'/10':''}</button></div>
    <div class="cardbody"><h2><button data-do="recipe" data-id="${r.id}">${esc(r.name)}</button></h2>
    ${meta(r)}
    ${recommend?`<p class="missing">${spent?'Докупить на '+(estimate?'≈ ':'')+rub(spent)+' · '+missing.map(x=>products[x.id].name).join(', '):'Все продукты есть на '+portions(serves)}</p>`:''}
    <div class="bottom"><div class="price"><strong>${estimate?'≈ ':''}${rub(cost,true)}</strong> / порция</div>
    <button class="add ${state.plan[r.id]?'added':''}" data-do="quick" data-id="${r.id}" aria-label="${state.plan[r.id]?'Открыть корзину':'Добавить в корзину'} — ${esc(r.name)}">${icon(state.plan[r.id]?'Check':'Plus',23)}</button></div></div>
    </article>`)
  }
  $('#cards').innerHTML=html.join('')||`<div class="empty">${icon(recommend?'Refrigerator':tab?'Heart':'Search',38)}<h2>${recommend?'Нет подходящих блюд':tab&&!state.favorites.length?'Пока нет избранных блюд':'Ничего не нашлось'}</h2><p>${recommend?'Добавьте продукты или измените фильтры.':'Попробуйте другое название или сбросьте фильтры.'}</p><button class="primary" data-do="tab" data-id="${recommend?2:0}">${recommend?'Мои запасы':'Все рецепты'}</button></div>`
}
function pantry(){
  const keys=Object.keys(state.stock)
  $('#main').innerHTML=`<section class="heading"><h1>Мои запасы</h1><button class="primary" data-do="suggest">${icon('ChefHat')}Подобрать рецепты</button></section>
  <div class="store-actions"><button class="soft" data-do="bulk">${icon('Plus')}Добавить несколько</button>
  <button class="link" data-do="stock">Добавить продукт</button><button class="link" data-do="market">Товары и цены</button></div>
  <p>Укажите, сколько продуктов есть дома. При расчёте покупок учтём все запасы.</p>
  ${keys.length?`<div class="inventory">${keys.map(id=>`<button data-do="stock" data-id="${id}">${products[id].name}<b>${qty(id,state.stock[id])}</b>${icon('Pencil',17)}</button>`).join('')}</div>`:`<div class="empty">${icon('Refrigerator',44)}<h2>Какие продукты есть дома?</h2><p>Введите количество сразу для нескольких продуктов.</p><button class="primary" data-do="bulk">Заполнить запасы</button></div>`}`
}
function show(type,fields={},back=true){
  if(view&&back)historyStack.push({...view,scroll:modal.scrollTop})
  else if(!back)historyStack=[]
  view={type,...fields}
  status=''
  paint()
  if(!modal.open)modal.showModal()
  document.body.classList.add('locked')
  modal.scrollTop=0
}
function close(){
  if($('#toast')){document.body.append($('#toast'));$('#toast').hidden=true}
  modal.close()
  document.body.classList.remove('locked')
  view=null
  historyStack=[]
}
function back(){
  if(!historyStack.length)return close()
  view=historyStack.pop()
  status=''
  paint()
  modal.scrollTop=view.scroll||0
}
function paint(){
  if($('#toast'))document.body.append($('#toast'))
  modal.className=view.type
  modal.innerHTML=`<div class="top">${historyStack.length?`<button class="circle" aria-label="Назад" data-do="back">${icon('ArrowLeft')}</button>`:''}
    <button class="circle" aria-label="Закрыть" data-do="close">${icon('X')}</button></div>`+({recipe,cart,store,filter,stock,product,edit,review,bulk,market})[view.type]()
  if(view.type==='market')filterProducts(view.query||'')
}
const title=s=>`<h2 id="dialog-title">${esc(s)}</h2>`
function stepper(id,count){
  return `<div class="stepper"><button aria-label="Уменьшить" data-do="minus" data-id="${id}" ${count<=1?'disabled':''}>${icon('Minus',16)}</button><b>${portions(count)}</b><button aria-label="Увеличить" data-do="plus" data-id="${id}" ${count>=12?'disabled':''}>${icon('Plus',16)}</button></div>`
}
function ingredient(row,shopping=false){
  const {id,offer,have,need,left,packs,used,pay}=row
  return `<button class="ingredient" data-do="product" data-id="${id}">
    <span><b>${products[id].name} · ${qty(id,need)}</b><small>${esc(offer.name)} · ${qty(id,offer.size)} за ${rub(offer.price)}${fallback(id)||offer.manual||offer.five?' · '+tag(id):' · Магнит'}</small>
    <small>${have?'Дома '+qty(id,have)+' · ':''}${packs?'Купить '+packs+' уп.':'Хватит запасов'} · Останется ${qty(id,left)}</small></span>
    <strong>${rub(shopping?pay:used)}</strong>${icon('ChevronRight',16)}</button>`
}
function summary(c){
  const uncertain=c.rows.some(x=>x.offer.reference),est=c.rows.some(x=>x.offer.estimate)
  const amounts=new Map()
  for(const {offer,pay} of c.rows)if(pay){
    const shop=offer.estimate||offer.reserve?origin(offer):offer.five?'Пятёрочка':'Магнит'
    amounts.set(shop,(amounts.get(shop)||0)+pay)
  }
  return `<div class="summary"><div>На блюд${view.type==='cart'?'а':'о'}<b>${rub(c.cost)}</b></div><div>На кассе<b>${rub(c.spent)}</b></div></div>
    ${amounts.size?'<p>'+[...amounts].map(([shop,total])=>esc(shop)+' · '+rub(total)).join(' &nbsp; ')+'</p>':''}
    ${approx(c)?'<p class="warning">Сумма ориентировочная. '+(uncertain?'У цены с сайта «Пятёрочки» не подтверждён адрес. ':'')+(est?'Часть цен оценена без магазина. ':'')+'Источник указан у каждого продукта.</p>':''}`
}
function recipe(){
  const {id,count}=view,r=recipes[id],c=calc({[id]:count})
  return `<div class="hero">${photo(r)}${heart(id)}</div><section class="pad">
    ${title(r.name)}${meta(r)}
    <div class="store-actions"><button class="link" data-do="review" data-id="${id}">${state.cooked[id]?'✓ Готовил':'Не готовил'} · ${state.rated[id]?'★ '+state.rated[id]+'/10':'Оценить'}</button>
    <button class="link" data-do="edit" data-id="${id}">${icon('Pencil',15)}Изменить рецепт</button></div>
    <div class="between"><b>${rub(c.cost/count)} за порцию</b>${stepper(id,count)}</div>
    ${summary(c)}<h3>Ингредиенты</h3><p>Справа — стоимость использованной части. Нажмите на продукт, чтобы сменить товар или фасовку.</p>
    ${c.rows.map(x=>ingredient(x)).join('')}
    <p>${storeLine()}</p>
    <h3>Как приготовить</h3><div class="modes"><b>${r.air?'Аэрогриль':'Polaris PMC 5017 Wi-Fi'}</b><br>${esc(r.mode)}</div>
    <p>${r.air?'Готовьте небольшими партиями. Сверьте температуру с инструкцией аэрогриля.':'Жарьте с открытой крышкой. Не превышайте отметку максимума в чаше.'}</p><ol>${r.steps.map(s=>'<li>'+esc(s)+'</li>').join('')}</ol>
    <p>Время ориентировочное и зависит от модели прибора и объёма. Для большой порции готовьте в несколько заходов. Вода, соль, специи и украшения в расчёт не входят. Калорийность примерная.</p>
    <div class="refs"><a href="${esc(r.link)}" target="_blank" rel="noopener">${r.photo?'Идея и фото · Polaris':'Вариант рецепта'} ↗</a>${r.air?'':`<a href="${manual}#page=45" target="_blank" rel="noopener">Инструкция Polaris ↗</a>`}</div>
    </section><div class="sticky"><button class="primary wide" data-do="add">${icon('ShoppingBasket')}${state.plan[id]?'Обновить корзину':'Добавить в корзину'} · ${portions(count)}</button></div>`
}
function cart(){
  const entries=Object.entries(state.plan)
  if(!entries.length)return `<section class="pad">${title('Корзина')}<div class="empty">${icon('ShoppingBasket',42)}<h3>Корзина пока пуста</h3><p>Добавьте блюда, чтобы собрать общий список покупок.</p><button class="primary" data-do="tab" data-id="0">Выбрать рецепты</button></div></section>`
  const c=calc(state.plan)
  return `<section class="pad">${title('Корзина')}
    ${entries.map(([id,n])=>`<div class="meal"><button data-do="recipe" data-id="${id}">${photo(recipes[id])}${esc(recipes[id].name)}</button>${stepper(id,n)}<button aria-label="Удалить" data-do="remove" data-id="${id}">${icon('Trash2',18)}</button></div>`).join('')}
    ${summary(c)}<div class="between"><h3>Список покупок</h3><button class="link" data-do="copy">${icon('Copy',16)} Копировать</button></div>
    <p>Справа — сумма за целые упаковки с учётом запасов. Нажмите на продукт, чтобы изменить выбор.</p>
    ${c.rows.map(x=>ingredient(x,true)).join('')}
    <p>${storeLine()}. Весовые товары рассчитаны по фасовке каталога. Итоговая цена в магазине может отличаться.</p>
    <button class="link" data-do="store">Выбрать магазин и обновить цены</button>
    <p>${c.spent?'После покупки полные упаковки попадут в запасы. Заказ в магазин не отправляется.':'Всё есть дома. После готовки спишем ингредиенты из запасов и очистим корзину.'}</p></section>
    <div class="sticky"><button class="primary wide" data-do="${c.spent?'buy':'cook'}">${icon('CheckCheck')}${c.spent?'Куплено на '+rub(c.spent):'Приготовлено'}</button></div>`
}
function shortAddress(s){
  return s.replace(/^.*?край, /,'').replace(/^г /,'').replace(', ул ', ', ').replace(', д ', ', ')
}
function field(label,name,value,min=0,max=100000,step=1,required=true){
  return `<label class="field">${label}<input type="number" name="${name}" min="${min}" max="${max}" step="${step}" value="${value??''}" ${required?'required':''}></label>`
}
const submit=(label,ico='Check')=>`<button class="primary wide" type="submit">${icon(ico,18)}${label}</button>`
function filter(){
  return `<form class="pad" id="filters">${title('Фильтры')}
    ${field('Цена за порцию до, ₽','price',filters.price,1,99999,1,false)}
    ${field('Калорийность до, ккал','kcal',filters.kcal,1,9999,1,false)}
    ${field('Время до, мин','time',filters.time,1,1440,1,false)}
    <label class="check"><input name="stock" type="checkbox" ${filters.stock?'checked':''}> Хватит моих запасов</label>
    <label class="check"><input name="onlyFive" type="checkbox" ${filters.onlyFive?'checked':''}> Все цены из «Пятёрочки»</label>
    ${submit('Показать рецепты')}<button type="button" class="wide link" data-do="reset">Сбросить фильтры</button></form>`
}
function stock(){
  const id=view.id||'potato'
  return `<form class="pad" id="stock">${title('Запасы дома')}
    <label class="field">Продукт<select id="stock-id" name="product">${Object.keys(products).sort((a,b)=>products[a].name.localeCompare(products[b].name,'ru')).map(k=>`<option value="${k}" ${k===id?'selected':''}>${products[k].name}</option>`).join('')}</select></label>
    <label class="field">Всего дома, ${products[id].unit}<input name="amount" type="number" inputmode="decimal" min="0" max="100000" step="0.001" required value="${state.stock[id]||0}"></label>
    <p>Укажите ноль, чтобы убрать продукт из запасов.</p>${submit('Сохранить')}${state.stock[id]?'<button type="button" class="link wide" data-do="remove-stock">Убрать из запасов</button>':''}</form>`
}
const note=()=>`<div class="status" role="status">${busy?icon('LoaderCircle',16):''}${esc(status)}</div>`
const findForm=(id,value)=>`<form id="${id}" class="find"><input name="q" aria-label="Поиск по каталогу" minlength="3" maxlength="100" required value="${esc(value)}"><button class="primary" aria-label="Найти">${icon('Search',18)}</button></form>`
const checksKey='multichef.apiChecks'
let checks=JSON.parse(localStorage.getItem(checksKey)||'[]'),checking=false,checkError=''
let phoneRun=null,sessionStatus=''
async function testSession(){
  if(checking||phoneRun||local)return
  checking=true
  sessionStatus='Запрашиваем цену молока…'
  paint()
  try{
    const {checkMilkSession}=await import('../five.mjs')
    const rows=await checkMilkSession()
    const sample=savePrice(state,'milk',rows)
    const item=sample||rows[0]
    sessionStatus=item?`Ответ получен · ${item.name} · ${qty('milk',item.size)} · ${rub(item.price)}. ${sample?'Цена сохранена.':'Выбранная цена оставлена без изменений.'} Использование сеанса не подтверждено.`:'Магазин ответил. Подходящих цен нет.'
    if(sample)save()
  }catch(e){
    sessionStatus=/^\d{3}$/.test(e.message)?'Магазин ответил HTTP '+e.message+'. Цены не изменились.':
      e.name==='TimeoutError'?'Время ожидания истекло.':'Браузер не получил доступ к ответу магазина. Код HTTP неизвестен. Цены не изменились.'
  }finally{
    checking=false
    if(view?.type==='store')paint()
  }
}
function phonePanel(){
  if(local)return ''
  const report=phoneRun?phoneRun.report:state.lastPhone
  const recent=Object.values(state.fivePrices).filter(x=>x.phone&&x.storeCode===storeCode)
  const status=report?`<small>${phoneRun?'Проверяю · '+esc(phoneRun.name):stamp(report.time)} · проверено ${report.checked} из ${report.total} · обновлено ${report.matched.length}</small>`:''
  return `<div class="phone-prices">
    <b>Пятёрочка · Краснооктябрьская, 48А</b>
    <small>Прямой запрос с телефона по ингредиентам. Оставьте приложение открытым на время загрузки.</small>
    ${phoneRun?`<progress value="${report?.checked||0}" max="${report?.total||ids.length}"></progress>
      <button class="soft wide" data-do="stop-phone">Остановить</button>`:
      `<button class="primary wide" data-do="load-phone" ${checking?'disabled':''}>${icon('RefreshCw',17)}Загрузить цены Пятёрочки</button>`}
    <div role="status">${status}
      ${report?.reason?`<small class="phone-error">${esc(report.reason)}. Ранее сохранённые цены остаются в приложении.</small>`:''}
      ${recent.length?`<small>С телефона сохранено · ${recent.length}. Последняя цена · ${stamp(Math.max(...recent.map(x=>x.time)))}</small>`:''}
    </div>
    <details ${sessionStatus?'open':''}>
      <summary>Проверка после входа на 5ka.ru</summary>
      <small>Войдите на <a href="https://5ka.ru/" target="_blank" rel="noopener noreferrer">5ka.ru</a> в этом браузере. Для одного запроса «молоко» браузер сможет использовать сеанс магазина, если это разрешено. Данные входа в GitHub не отправляются.</small>
      <button class="soft wide" data-do="session-test" ${checking||phoneRun?'disabled':''}>Проверить цену после входа</button>
      <small role="status">${esc(sessionStatus)}</small>
    </details>
  </div>`
}
async function loadPhone(){
  if(local||phoneRun||checking)return
  const run=phoneRun={controller:new AbortController(),name:'Подключение'}
  const update=()=>{if($('#phone-panel'))$('#phone-panel').innerHTML=phonePanel()}
  update()
  if($('#api-check'))$('#api-check').innerHTML=checkPanel()
  try{
    const {fiveSearch}=await import('../five.mjs')
    const result=await collectPrices(state,{search:fiveSearch,signal:run.controller.signal,
      progress(report,id){
        run.report=report
        if(id)run.name=products[id].name
        else{
          state.lastPhone={...report,reason:'Обновление прервано'}
          localStorage.setItem(key,JSON.stringify(state))
        }
        update()
      }})
    state.lastPhone=result
    if(view?.type!=='store')toast(result.reason||'Цены Пятёрочки обновлены · '+result.matched.length)
  }catch{
    state.lastPhone={time:Date.now(),checked:0,total:ids.length,matched:[],...run.report,reason:'Не удалось завершить загрузку'}
  }finally{
    phoneRun=null
    save()
    if(modal.open&&['store','recipe','cart'].includes(view?.type))paint()
  }
}
async function phoneLookup(){
  if(phoneRun||checking||local||busy){toast('Дождитесь окончания загрузки');return}
  const page=view,query=$('#offers input').value.trim()
  if(query.length<3){toast('Введите хотя бы три буквы');return}
  busy=true
  page.q=query
  status='Запрашиваем цены магазина…'
  paint()
  try{
    const {fiveSearch}=await import('../five.mjs')
    const rows=await fiveSearch(storeCode,page.id,query)
    if(view!==page)return
    page.options=rows.map(x=>({...x,phone:true,online:true}))
    status=rows.length?'Цены магазина · выберите товар и фасовку':'Нет товаров с подходящей фасовкой'
  }catch(e){
    if(view===page)status=/^\d{3}$/.test(e.message)?'Магазин ответил HTTP '+e.message+'. Цены сохранены.':'Не удалось получить цены магазина.'
  }finally{
    busy=false
    if(view===page)paint()
  }
}
function checkReport(record){
  const {five,magnit,time,address}=record
  const row=(name,result)=>`<div class="api-row"><b>${name}</b>
    <span class="${esc(result.state)}">${esc(result.message)}</span>
    ${result.product?'<small>'+esc(result.product)+' · '+result.size+' мл · '+rub(result.price)+'</small>':''}</div>`
  return `<small>${esc(new Date(time).toLocaleString('ru-RU'))}</small>
    ${row('Пятёрочка · карта',five.map)}
    ${row('Пятёрочка · API магазина',five.prices)}
    ${five.shop?'<small>Запрошен магазин · '+esc(five.shop)+'</small>':''}
    ${row('Магнит · цены',magnit)}<small>${esc(address)}</small>`
}
function sourceStatus(five){
 const d=five.delivery,p=five.promotions,w=five.website
 return `<p>Пятёрочка · запрос с GitHub<br>${five.storeItems?'Получено цен — '+five.storeItems:esc(five.prices.message)}</p>
  ${d?`<p>Сохранённые цены доставки · ${Number(d.count)} из ${ids.length}<br><small>Последний импорт · ${stamp(d.time)} · обновлено ${Number(d.latest)}</small></p>`:''}
  ${w?`<small>Проверка доставки · ${esc(w.message)}${w.count?' · '+Number(w.count):''}</small>`:''}
  ${p?`<p>Акции Тихорецка · ${p.ok?(p.until>Date.now()?'подходит '+Number(p.count)+' из '+Number(p.total):'срок истёк'):'нет свежих данных'}</p>`:''}`
}
function showReport(record){
  if(!record.mobile)return checkReport(record)
  return `<b>Онлайн-загрузка · ${esc(new Date(record.checked).toLocaleTimeString('ru-RU'))}</b>
    <p>${esc(record.message)}</p>
    ${record.direct?`<p><b>Пятёрочка · с телефона</b><br>${record.direct.five.prices.state==='ok'?'Есть ответ на запрос «молоко». '+(record.sample?'Цена сохранена для рецептов.':'Проверьте товар и фасовку.'):esc(record.direct.five.prices.message)+'. Сохранённые цены остаются в приложении.'}</p>`:'<small>Нет результата прямой проверки.</small>'}
    ${record.cloud?'<b>GitHub · '+stamp(record.cloud.time)+'</b>'+sourceStatus(record.cloud.five)+'<details><summary>Ответы API магазинов</summary>'+checkReport(record.cloud)+'</details>':''}
    ${record.direct?'<details><summary>Прямой запрос с телефона</summary>'+checkReport(record.direct)+'<small>Это пробный поиск молока. Цены «Магнита» загружаются отдельно через GitHub.</small></details>':''}`
}
function checkPanel(){
  return `<button class="soft wide" data-do="diagnose" ${checking||phoneRun?'disabled':''}>${icon(checking?'LoaderCircle':'RefreshCw',17)}${checking?'Проверяем API…':'Проверить API'}</button>
    <div role="status">${checkError?'<p class="warning">'+esc(checkError)+'</p>':''}
    ${checks.length?'<div class="api-result">'+showReport(checks[0])+'</div>':''}</div>
    ${checks[1]?'<details><summary>Предыдущая проверка</summary>'+showReport(checks[1])+'</details>':''}
    <small>${local?'Проверяем поиск молока без изменения цен. Для сравнения повторите проверку с VPN и без него на этом компьютере. Ошибка 403 сама по себе не указывает причину отказа.':'Загружаем сводку GitHub и проверяем поиск молока с телефона. Подходящую цену молока сохраняем. GitHub опрашивает магазины каждые 6 часов. Ручные цены остаются в приоритете.'}</small>`
}
async function checkPhone(address){
  const record={mobile:true,checked:Date.now(),message:'Нет связи со сводкой цен. Используем сохранённые данные.'}
  const direct=import('../diagnostics.mjs').then(({probePhone})=>probePhone(state.data.code,state.five.code||storeCode)).catch(()=>null)
  try{
    const result=await onlinePrices(state.data.code)
    record.cloud={...result.report,address}
    const mag=Object.keys(result.items).length,five=Object.keys(result.five).length
    applyOnline(state,result)
    state.lastSync=Date.now()
    record.message='Сводка загружена. Магнит · '+mag+(result.cached?' (сохранено)':'')+'. Пятёрочка · '+five+' с учётом сохранённых цен.'
    save()
  }catch{}
  const probe=await direct
  if(probe){
    record.direct={...probe.report,address}
    record.sample=!!savePrice(state,'milk',probe.rows)
    if(record.sample)save()
  }
  checks=[record,...checks].slice(0,2)
  localStorage.setItem(checksKey,JSON.stringify(checks))
}
async function checkApi(){
  if(checking||phoneRun)return
  const update=()=>{if($('#api-check'))$('#api-check').innerHTML=checkPanel()}
  checking=true;checkError='';update()
  if($('#phone-panel'))$('#phone-panel').innerHTML=phonePanel()
  const address=shortAddress(state.data.address)
  try{
    if(!local)return await checkPhone(address)
    const params=new URLSearchParams({code:state.data.code,five:state.five.code||storeCode})
    const response=await fetch('/api/diagnostics?'+params,{headers:{'X-Multichef':'1'},signal:AbortSignal.timeout(30000)})
    if(!response.ok)throw Error()
    const report=await response.json()
    checks=[{...report,address},...checks].slice(0,2)
    localStorage.setItem(checksKey,JSON.stringify(checks))
  }catch{checkError='Проверка не завершена. Проверьте, запущена ли последняя версия локального сервера.'}
  finally{checking=false;if(view?.type==='store')paint();else update()}
}
function promoPanel(){
 const rows=Object.entries(state.promos||{}).filter(([,p])=>validPromo(p))
 if(!rows.length||state.five.code&&state.five.code!==storeCode)return ''
 const end=new Date(Math.min(...rows.map(([,p])=>p.until))-1).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'})
 return `<details><summary>Акции Тихорецка · ${rows.length} до ${end}</summary>
   <p>Проверьте наличие в магазине. Нажмите на продукт, чтобы выбрать упаковку для расчёта.</p>
   ${rows.map(([id,x])=>`<button class="choice" data-do="five-price" data-id="${id}"><span>${esc(x.name)}<small>${qty(id,x.size)}${offers()[id]?.sku===x.sku?' · в расчёте':''}</small></span><strong>${rub(x.price)}</strong>${icon('ChevronRight',18)}</button>`).join('')}
   <a class="link" href="${weekly}" target="_blank" rel="noopener">Каталог акций на Прошопер ↗</a></details>`
}
function store(){
  return `<section class="pad">${title('Мои магазины')}
    <div id="phone-panel">${phonePanel()}</div>
    <div id="api-check">${checkPanel()}</div>
    ${state.lastSync?`<small>Последняя загрузка с GitHub · ${stamp(state.lastSync)}</small>`:''}
    ${promoPanel()}
    <h3><span class="five">5</span> Пятёрочка</h3><b>${esc(state.five.address)}</b>
    <p>${db.items.length} товаров с ценами доставки. Последний импорт — ${stamp(db.time)}. Дата каждой цены указана в каталоге. В магазине стоимость и наличие могут отличаться.</p>
    <a class="link" href="./market.html" ${local?'target="_blank" rel="noopener"':''}>Каталог и обновление цен ↗</a>
    <button class="soft wide" data-do="market">${icon('ShoppingBasket')}Товары и цены · ${ids.length}</button>
    <label class="check"><input type="checkbox" id="prefer" ${state.preferFive?'checked':''}> Сначала брать цены «Пятёрочки»</label>
    <p>Если для товара нет цены «Пятёрочки», используем «Магнит» или помеченный ориентир. Явно выбранные товары сохраняются.</p>
    <h3><span class="magnit">М</span> Магнит</h3>
    <b>${esc(shortAddress(state.data.address))}</b>
    <p>Каталог на ${stamp(state.data.time)}. Найдено ${Object.keys(state.data.items).length} из ${Object.keys(products).length} продуктов. Цена на полке может отличаться.</p>
    ${local?`<button class="soft wide" data-do="refresh">${icon('RefreshCw',17)} Обновить цены</button>
    <details ${shops.length?'open':''}><summary>Другой «Магнит»</summary>${findForm('stores','Тихорецк')}
    ${shops.map((s,i)=>`<button class="choice" data-do="choose" data-id="${i}">${esc(shortAddress(s.address))}${icon('ChevronRight',17)}</button>`).join('')}</details>
    <details ${view.fiveList?'open':''}><summary>Выбрать «Пятёрочку» на карте сети</summary>
    <p>Каталог выше работает с сохранёнными ценами доставки. Поиск через API сети может быть недоступен.</p>
    <button class="soft wide" data-do="five">${icon('MapPin',17)} Найти в Тихорецке</button>
    ${(view.fiveList||[]).map((s,i)=>`<button class="choice" data-do="choose-five" data-id="${i}">${esc(s.address)}${icon('ChevronRight',17)}</button>`).join('')}
    </details>` : ''}
    ${note()}
    <p>Откройте «Товары и цены», выберите продукт и вставьте текст его карточки с 5ka.ru. Перед сохранением проверьте магазин и фасовку.</p>
    <a class="link" href="https://5ka.ru/" target="_blank" rel="noopener">Открыть «Пятёрочку» ↗</a>
    </section>`
}
function product(){
  const id=view.id,p=products[id],o=offers()[id],five=view.five
  const list=view.options||choices(id,five)
  view.displayed=list
  const selected=!!o.five===five
  return `<section class="pad">${title(p.name)}
    <div class="between"><span>Дома · ${qty(id,state.stock[id]||0)}</span><button class="link" data-do="stock" data-id="${id}">Изменить</button></div>
    <div class="modes"><b>${tag(id)} · ${esc(o.name)}</b><br>${qty(id,o.size)} за ${rub(o.price)} ${o.url?`<a href="${esc(o.url)}" target="_blank" rel="noopener">Карточка ↗</a>`:''}
    <small>${o.reference?'Цена с сайта без выбранного адреса':o.estimate?'Введите цену с ценника':stamp(o.time||(fallback(id)?initial:state.data).time)}</small></div>
    <div class="tabs">${['Магнит','Пятёрочка'].map((name,i)=>`<button data-do="chain" data-id="${i}" class="${five===!!i?'selected':''}">${name}</button>`).join('')}</div>
    <p>${esc(five?state.five.address:shortAddress(state.data.address))}</p>
    ${five?`<details><summary>Вставить цену с сайта</summary><p><a target="_blank" rel="noopener" href="https://5ka.ru/search/?text=${encodeURIComponent(p.query)}">Найти на 5ka.ru ↗</a> · Скопируйте текст страницы товара целиком и вставьте ниже. Адрес магазина проверьте на сайте.</p>
    <textarea id="paste" maxlength="80000" placeholder="Вставьте текст карточки с названием, весом и ценой" aria-label="Карточка Пятёрочки"></textarea><p id="parsed"></p></details>`:''}
    ${findForm('offers',view.q||p.query)}
    ${five&&!local?`<button class="soft wide" data-do="phone-lookup" ${busy?'disabled':''}>Найти на Краснооктябрьской, 48А</button>`:''}
    ${five&&!state.five.code?`<small>Поиск среди ${db.items.length} товаров с подходящей единицей измерения. Проверьте, подходит ли продукт для рецепта.</small>`:''}
    ${note()}
    ${list.map((item,i)=>`<button class="choice" data-do="pick" data-id="${i}"><span>${esc(item.name)}<small>${item.city||item.storeCode?esc(origin(item))+' · ':item.reference?'Без подтверждённого адреса · ':''}${qty(id,item.size)} · ${rub(item.price*(p.unit==='шт'?1:100)/item.size)} за ${p.unit==='шт'?'штуку':'100 '+p.unit}</small></span><strong>${rub(item.price)}</strong>${icon(selected&&item.sku===o.sku?'CircleCheck':'ChevronRight',18)}</button>`).join('')}
    <details ${!list.length?'open':''}><summary>Указать цену вручную</summary>
    <form id="manual"><label class="field">Название товара<input name="label" maxlength="160" value="${esc(selected?o.name:p.name)}" required></label>${field('В упаковке, '+p.unit,'size',selected?o.size:'',1)}
    ${field('Цена упаковки, ₽','price',selected?o.price/100:'',0.01,100000,0.01)}
    <p id="comparison"></p>
    ${submit('Сохранить цену')}</form></details>
    <p>Выбор применится ко всем блюдам. Для весового товара укажите вес, который планируете купить, и цену за этот вес.</p>
    </section>`
}
async function request(path,params,loading,done){
  if(busy)return
  const original=view
  busy=true
  status=loading
  paint()
  $('.status')?.scrollIntoView({block:'nearest'})
  try{
    const res=await fetch('/api/'+path+'?'+new URLSearchParams(params),{headers:{'X-Multichef':'1'}})
    const data=await res.json()
    if(!res.ok)throw Error(data.blocked?'blocked':'failed')
    if(original===view){status='';done(data)}
  }catch(e){
    if(original===view)status=e.message==='blocked'?'Сеть отклонила запрос (403). Доступен ручной ввод цен.':'Не удалось получить данные. Сохранённые цены не изменились.'
  }finally{
    busy=false
    if(view===original){paint();$('.status')?.scrollIntoView({block:'nearest'})}
  }
}
function refresh(shop){
  request('catalog',{code:shop.code},'Проверяем цены в «Магните»…',data=>{
    if(shop.code!==state.data.code){
      state.chosen={}
      state.custom=Object.fromEntries(Object.entries(state.custom).filter(([,x])=>x.five))
    }
    state.data={...data,address:shop.address}
    shops=[]
    status='Цены обновлены. Ручные цены и товары «Пятёрочки» сохранены.'
    save()
  })
}
function review(){
  const id=view.id
  return `<section class="pad">${title(recipes[id].name)}
    <div class="tabs">${['Не готовил','Готовил'].map((t,n)=>`<button data-do="cooked" data-id="${n}" class="${!!state.cooked[id]===!!n?'selected':''}">${t}</button>`).join('')}</div>
    <h3>Моя оценка</h3><div class="rating">${Array.from({length:10},(_,i)=>`<button data-do="rate" data-id="${i+1}" class="${state.rated[id]===i+1?'picked':''}">${i+1}</button>`).join('')}</div>
    <button class="link wide" data-do="rate" data-id="0">Снять оценку</button>
    <button class="primary wide" data-do="back">Готово</button></section>`
}
function ingredientInput(id='potato',value=''){
  return `<div class="ingredient-edit"><select aria-label="Ингредиент">${productOptions(id)}</select><input aria-label="Количество" type="number" step="0.001" min="0.001" max="50000" value="${value}" required>
    <button type="button" aria-label="Убрать ингредиент" data-do="drop">${icon('Trash2',17)}</button></div>`
}
function edit(){
 const r=recipes[view.id]
 return `<form id="edit" class="pad">${title('Изменить рецепт')}
 <label class="field">Название<input name="name" maxlength="95" required value="${esc(r.name)}"></label>
 <div class="duo">${field('Порций','servings',r.servings,1,12)}${field('Всего минут','time',r.time,1,1440)}</div>
 <label class="field">Программа, температура и время<input name="mode" maxlength="220" required value="${esc(r.mode)}"></label>
 <h3>На одну порцию</h3><p>Объём блюда в корзине пересчитается автоматически.</p>
 <div id="rows">${Object.entries(r.ingredients).map(([k,v])=>ingredientInput(k,v)).join('')}</div>
 <button type="button" class="link" data-do="row">+ Добавить ингредиент</button>
 <label class="field">Каждый шаг с новой строки<textarea rows="9" name="steps" maxlength="12000" required>${esc(r.steps.join('\n'))}</textarea></label>
 <p class="warning" id="issue"></p>${submit('Сохранить изменения')}
 ${state.edits[r.id]?'<button type="button" data-do="restore" class="wide link">Восстановить оригинал</button>':''}</form>`
}
function bulk(){
 return `<form id="bulk" class="pad">${title('Запасы дома')}
 <details><summary>Ввести продукты одной строкой</summary>
 <p>Укажите название и количество через пробел. Каждое значение заменит прежний остаток продукта.</p>
 <textarea id="pantry-text" rows="2" maxlength="4000" aria-label="Продукты и количество" placeholder="Картошка 1 кг, курица 400 г, яйца 3 шт, молоко 0,5 л"></textarea>
 <button class="soft" type="button" data-do="read-stock">Заполнить список</button>
 <p role="status" id="pantry-result"></p></details>
 <p>Введите общее количество в граммах, миллилитрах или штуках. Ноль уберёт продукт. Поиск сохраняет введённые значения.</p>
 <input id="lookup" type="search" placeholder="Найти продукт" aria-label="Найти продукт">
 <div class="shelf">${ids.map(id=>`<label class="stockline" data-key="${id}">${products[id].name}<input aria-label="${products[id].name}" name="${id}" type="number" min="0" max="100000" step="0.001" value="${state.stock[id]||''}" placeholder="0"> ${products[id].unit}</label>`).join('')}</div>
 ${submit('Сохранить запасы')}</form>`
}
function market(){
 const current=offers()
 return `<section class="pad">${title('Товары и цены')}<a class="link" href="./market.html" ${local?'target="_blank" rel="noopener"':''}>Все товары «Пятёрочки» · ${db.items.length} ↗</a>
 <p>Нажмите на продукт, чтобы добавить цену или выбрать упаковку. Галочка отмечает, какая цена участвует в расчёте.</p>
 <input id="lookup" type="search" placeholder="Найти продукт" value="${esc(view.query||'')}" aria-label="Найти продукт">
 <div class="price-row"><b>Продукт</b><b>Пятёрочка</b><b>Магнит</b></div>
 <div class="shelf">${ids.map(id=>{
 const five=state.fivePrices[id],mag=state.custom[id]&&!state.custom[id].five?state.custom[id]:state.data.items[id]?.find(v=>v.sku===state.chosen[id])||state.data.items[id]?.[0]
 const cell=(o,selected)=>o?`<span>${selected?'✓ ':''}${rub(o.price)}<small>${qty(id,o.size)}${o.phone?' · магазин':o.city?' · акция':o.reference?' · без адреса':''}</small></span>`:'<span class="link">+ Цена</span>'
 return `<div class="price-row" data-key="${id}"><b>${products[id].name}</b><button data-do="five-price" data-id="${id}">${cell(five,current[id].five)}</button><button data-do="mag-price" data-id="${id}">${cell(mag,!current[id].five)}</button></div>`
 }).join('')}</div></section>`
}
function filterProducts(value){
 const terms=lower(value.trim()).split(/\s+/)
 for(const el of modal.querySelectorAll('[data-key]'))el.hidden=!terms.every(word=>keywords[el.dataset.key].includes(word))
}
function finishShopping(buy){
  undo=structuredClone({plan:state.plan,stock:state.stock,cooked:state.cooked})
  state.stock=updateStock(state.stock,calc(state.plan).rows,buy)
  if(!buy){for(const id in state.plan)state.cooked[id]=true;state.plan={}}
  close()
  tab=2
  save()
  window.scrollTo(0,0)
  toast(buy?'Покупки добавлены в запасы':'Готово! Остатки сохранены',true)
}
document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-do]')
  if(!button)return
  const action=button.dataset.do,k=button.dataset.id,id=Number(k)
  if(busy&&!['close','back'].includes(action)&&modal.open)return
  switch(action){
    case 'appliance':state.air=!!id;group=0;limit=24;save();break
    case 'more':limit+=24;cards();break
    case 'bulk':case 'market':show(action);break
    case 'read-stock':{
      const {values,unknown}=parsePantry($('#pantry-text').value)
      const rows=Object.entries(values)
      for(const [key,n] of rows)$('#bulk').elements[key].value=n
      $('#lookup').value=''
      filterProducts('')
      $('#pantry-result').textContent=(rows.length?'Проверьте и сохраните — '+rows.map(([key,n])=>products[key].name+' '+qty(key,n)).join(', ')+'. ':'')+
        (unknown.length?'Не внесены — '+unknown.join(', ')+'. Проверьте название, единицы и повторы.':'')
      break
    }
    case 'suggest':case 'recommend':{
      const turnOn=action==='suggest'||!recommend
      if(turnOn&&!Object.keys(state.stock).length)return show('bulk',{suggest:true})
      resetList();tab=0;recommend=turnOn;render();window.scrollTo(0,0);break
    }
    case 'edit':case 'review':show(action,{id});break
    case 'cooked':state.cooked[view.id]=!!id;save();paint();break
    case 'rate':if(id)state.rated[view.id]=id;else delete state.rated[view.id];save();paint();break
    case 'drop':button.parentElement.remove();break
    case 'row':$('#rows').insertAdjacentHTML('beforeend',ingredientInput());$('#rows').lastElementChild.querySelector('select').focus();break
    case 'restore':
      if(!confirm('Сбросить ваши изменения этого рецепта?'))break
      delete state.edits[view.id];recipes[view.id]=structuredClone(originals[view.id]);save();back();break
    case 'five-price':case 'mag-price':show('product',{id:k,five:action==='five-price'});break
    case 'tab':close();tab=id;resetList();render();window.scrollTo(0,0);break
    case 'group':group=id;limit=24;render();$('.chip.selected').scrollIntoView({block:'nearest',inline:'nearest'});break
    case 'recipe':show('recipe',{id,count:state.plan[id]||(recommend?serves:recipes[id].servings)});break
    case 'fav':
      if(isFav(id))state.favorites=state.favorites.filter(i=>i!==id)
      else state.favorites.push(id)
      save();if(view)paint();break
    case 'quick':
      if(state.plan[id])return show('cart')
      state.plan[id]=recommend?serves:recipes[id].servings
      save();toast(recipes[id].name+' · '+portions(state.plan[id])+' в корзине');break
    case 'add':state.plan[view.id]=view.count;save();show('cart',{},false);break
    case 'remove':delete state.plan[id];save();paint();break
    case 'plus':case 'minus':{
      const delta=action==='plus'?1:-1
      if(k==='persons'){serves+=delta;limit=24;render();break}
      if(view.type==='recipe')view.count+=delta
      else {state.plan[id]+=delta;save()}
      paint();break
    }
    case 'buy':case 'cook':finishShopping(action==='buy');break
    case 'undo':if(undo){Object.assign(state,undo);undo=null;save();$('#toast').hidden=true;show('cart')}break
    case 'copy':{
      const c=calc(state.plan)
      const text=c.rows.filter(x=>x.packs).map(r=>tag(r.id)+' · '+r.offer.name+' — '+r.packs+' × '+qty(r.id,r.offer.size)+' · '+rub(r.pay)).join('\n')+'\nИтого '+rub(c.spent)
      try{await navigator.clipboard.writeText(text);toast('Список скопирован')}catch{window.prompt('Скопируйте список',text)}
      break
    }
    case 'store':case 'filter':case 'cart':show(action);break
    case 'retry-photo':{
      const img=button.parentElement.querySelector('img')
      img.hidden=false
      img.src=recipes[img.dataset.recipe].photo
      button.remove()
      break
    }
    case 'remove-stock':{
      const form=$('#stock')
      form.elements.amount.value='0'
      form.requestSubmit()
      break
    }
    case 'stock':show('stock',{id:k});break
    case 'reset':filters={};render();close();break
    case 'product':show('product',{id:k,five:state.preferFive||!!offers()[k].five});break
    case 'chain':view.five=!!id;view.pasted=false;view.options=null;view.q='';status='';paint();break
    case 'pick':{
      const key=view.id,item=(view.options||view.displayed||choices(key,view.five))[id]
      if(!item||item.city&&!validPromo(item)){attachPrices();paint();toast('Предложение уже недоступно');break}
      if(view.five)state.fivePrices[key]=item
      if(view.five||!state.data.items[key]?.some(i=>i.sku===item.sku))
        state.custom[key]={...item,time:item.time||Date.now()}
      else {state.chosen[key]=item.sku;delete state.custom[key]}
      save();back();break
    }
    case 'refresh':refresh(state.data);break
    case 'diagnose':checkApi();break
    case 'session-test':testSession();break
    case 'load-phone':loadPhone();break
    case 'stop-phone':phoneRun?.controller.abort();break
    case 'phone-lookup':phoneLookup();break
    case 'choose':refresh(shops[id]);break
    case 'five':request('five',{},'Запрашиваем карту «Пятёрочки»…',list=>{
      view.fiveList=list;status=list.length?'Выберите адрес':'Магазины не найдены'
    });break
    case 'choose-five':
      if(state.five.code!==view.fiveList[id].code){
        state.custom=Object.fromEntries(Object.entries(state.custom).filter(([,x])=>!x.five||(!state.five.code&&x.manual)))
      }
      if(state.five.code&&state.five.code!==view.fiveList[id].code)state.fivePrices={}
      state.five=view.fiveList[id];attachPrices();view.fiveList=[];status='Магазин выбран';save();paint();break
    case 'close':close();break
    case 'back':back();break
  }
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  if(busy)return
  const data=Object.fromEntries(new FormData(e.target))
  switch(e.target.getAttribute('id')){
    case 'edit':{
      const ingredients={},issue=$('#issue')
      for(const row of modal.querySelectorAll('.ingredient-edit')){
        const id=row.querySelector('select').value
        if(ingredients[id])return issue.textContent='Уберите повтор продукта «'+products[id].name+'».'
        ingredients[id]=+row.querySelector('input').value
      }
      const steps=data.steps.split('\n').map(s=>s.trim()).filter(Boolean)
      if(!Object.keys(ingredients).length||!steps.length||!data.mode.trim()||!data.name.trim())return issue.textContent='Заполните название, режим, продукты и шаги.'
      const record={name:data.name.trim(),mode:data.mode.trim(),steps,ingredients,time:+data.time,servings:+data.servings}
      state.edits[view.id]=record;Object.assign(recipes[view.id],record)
      if(historyStack.at(-1)?.type==='recipe'&&!state.plan[view.id])historyStack.at(-1).count=record.servings
      save();back();break
    }
    case 'bulk':{
      const suggest=view.suggest
      state.stock=Object.fromEntries(Object.entries(data).filter(([,n])=>+n>0).map(([id,n])=>[id,+n]))
      if(suggest){resetList();tab=0;recommend=!!Object.keys(state.stock).length}
      close();save();toast('Запасы сохранены');break
    }
    case 'filters':limit=24;filters=Object.fromEntries(Object.entries(data).filter(([,v])=>v));render();close();break
    case 'stores':request('stores',{q:data.q},'Ищем магазины…',list=>{
      shops=list;status=list.length?'Выберите адрес':'Ничего не найдено. Укажите город и улицу.'
    });break
    case 'offers':
      view.q=data.q
      if(!local&&!view.five){
        const terms=lower(data.q.trim()).split(/\s+/)
        view.options=(state.data.items[view.id]||[]).filter(x=>terms.every(t=>lower(x.name).includes(t)))
        status=view.options.length?'Найдено в сохранённых ценах · '+view.options.length:'Среди сохранённых товаров совпадений нет.'
        paint();break
      }
      if(view.five&&!state.five.code){
        const terms=lower(data.q.trim()).split(/\s+/)
        view.options=db.items.filter(x=>terms.every(t=>lower(x.name).includes(t))).map(x=>asOffer(x,view.id)).filter(Boolean)
        status=view.options.length?'Найдено · '+view.options.length:'Совпадений нет. Попробуйте часть названия или вставьте цену с сайта.'
        paint();break
      }
      request(view.five?'five-search':'search',{q:data.q,id:view.id,code:(view.five?state.five:state.data).code},'Ищем товары…',list=>{
        view.options=list;status=list.length?'Проверьте название и фасовку':'Товаров с подходящей единицей измерения нет.'
      });break
    case 'manual':
      state.custom[view.id]={name:data.label.trim()||products[view.id].name,size:+data.size,price:Math.round(data.price*100),manual:!view.pasted,pasted:view.pasted,five:view.five,time:Date.now()}
      if(view.five)state.fivePrices[view.id]=state.custom[view.id]
      save();back();break
    case 'stock':
      if(!Object.hasOwn(products,data.product))break
      if(+data.amount>0)state.stock[data.product]=+data.amount
      else delete state.stock[data.product]
      save();back();toast(+data.amount?'Запасы сохранены':'Продукт убран из запасов');break
  }
})
document.addEventListener('input',e=>{
  if(e.target.id==='query'){query=e.target.value;limit=24;cards()}
  if(e.target.id==='lookup'){view.query=e.target.value;filterProducts(view.query)}
  if(e.target.id==='paste'){
    const result=parseCard(e.target.value,view.id)
    if(!result){$('#parsed').textContent='Цена не распознана. Вставьте текст, включая знак ₽, или введите цену ниже.';return}
    const form=$('#manual')
    form.parentElement.open=true
    for(const [name,value] of Object.entries({label:result.name,price:result.price,size:result.size}))form.elements[name].value=value
    view.pasted=true
    $('#parsed').textContent='Проверьте название, цену и фасовку ниже, затем нажмите «Сохранить цену».'
    form.elements.price.dispatchEvent(new Event('input',{bubbles:true}))
  }
  if(e.target.form?.id==='manual'){
    const form=e.target.form, compare=$('#comparison')
    compare.textContent=''
    if(!form.checkValidity())return
    const {price,size}=Object.fromEntries(new FormData(form))
    const current=offers()[view.id]
    const unit=products[view.id].unit==='шт'?1:100
    const amount=price*100*unit/size
    const diff=amount-current.price*unit/current.size
    compare.textContent=rub(amount)+' за '+qty(view.id,unit)+(Math.abs(diff)<0.5?' · такая же цена':' · на '+rub(Math.abs(diff))+(diff<0?' дешевле':' дороже')+' выбранного товара')
  }
})
document.addEventListener('change',e=>{
  if(e.target.id==='sort'){sort=+e.target.value;limit=24;render()}
  if(e.target.id==='personal'){personal=e.target.value;limit=24;cards()}
  if(e.target.id==='onlyHome'){onlyHome=e.target.checked;limit=24;cards()}
  if(e.target.id==='prefer'){state.preferFive=e.target.checked;save();paint()}
  if(e.target.id==='stock-id'){view.id=e.target.value;paint()}
})
document.addEventListener('error',e=>{
  const img=e.target
  if(!img.matches?.('.remote img'))return
  const src=recipes[img.dataset.recipe].photo
  const original=src.replace('/resize_cache/iblock/','/iblock/').replace('/960_640_1/','/')
  if(img.src!==src&&img.src!==original){img.src=src;return}
  if(img.src===src&&original!==src){img.src=original;return}
  img.hidden=true
  if(!img.parentElement.querySelector('.retry-photo'))img.insertAdjacentHTML('afterend','<button class="retry-photo" data-do="retry-photo">Загрузить фото</button>')
},true)
modal.addEventListener('cancel',e=>{e.preventDefault();back()})
window.addEventListener('pageshow',e=>{
  if(e.persisted&&!local&&Number(localStorage.getItem('multichef.fiveImport'))>db.time)location.reload()
})
window.addEventListener('storage',async e=>{
  if(e.key!=='multichef.fiveImport')return
  try{
    db=await readCatalog()
    linked=fiveOffers(db)
    attachPrices()
    render()
    if(modal.open&&['store','market','recipe','cart'].includes(view?.type))paint()
    toast('Каталог «Пятёрочки» обновлён')
  }catch{toast('Обновите страницу для загрузки новых цен')}
})
modal.addEventListener('click',e=>{
  const b=modal.getBoundingClientRect()
  if(e.target===modal&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))close()
})
let syncPending=false
async function syncCatalog(){
  if(syncPending||checking||phoneRun||state.data.code!==initial.code)return
  syncPending=true
  try{
    const result=await onlinePrices(state.data.code)
    if(state.data.code!==result.code)return
    const changed=applyOnline(state,result)
    state.lastSync=Date.now()
    localStorage.setItem(key,JSON.stringify(state))
    if(changed&&tab!==2)cards()
    if(modal.open&&['store','recipe','cart'].includes(view?.type)&&!checking)paint()
  }catch{}finally{syncPending=false}
}
function checkFreshness(){
  if(document.hidden)return
  if(expirePromos(state)){attachPrices();save();if(modal.open&&['store','recipe','cart','market'].includes(view?.type))paint()}
  if(Date.now()-(state.lastSync||0)>3600000)syncCatalog()
}
document.addEventListener('visibilitychange',checkFreshness)
setInterval(checkFreshness,60000)
render()
syncCatalog()
