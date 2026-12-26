import {parseCatalog} from './parse.mjs'
const $=q=>document.querySelector(q)
import {local,delivery,readCatalog,mergeCatalog} from './platform.mjs'
$('#delivery').textContent=delivery
if(local)$('#storage-info').textContent='Данные сохраняются на этом компьютере для всех браузеров.'
let db=await readCatalog(),pending=null
function draw(){
 const fragment=document.createDocumentFragment(),q=$('#lookup').value.trim().toLowerCase().replaceAll('ё','е')
 const rows=(pending||db.items).filter(x=>x.name.toLowerCase().replaceAll('ё','е').includes(q))
 $('#totals').textContent=(pending?'На проверке':'Товаров')+' · '+rows.length
 for(const x of rows){
   const el=document.createElement('div')
   el.className='line'
   const name=document.createElement(x.url?'a':'span')
   name.textContent=x.name
   if(x.url){name.href=x.url;name.target='_blank';name.rel='noopener'}
   const desc=document.createElement('small')
   desc.textContent=x.size+' '+x.unit+(x.time?' · '+new Date(x.time).toLocaleDateString('ru-RU'):'')
   const money=document.createElement('strong')
   money.textContent=(x.price/100).toLocaleString('ru-RU')+' ₽'
   name.append(desc);el.append(name,money);fragment.append(el)
 }
 $('#list').replaceChildren(fragment)
}
$('#lookup').oninput=draw
$('#source').oninput=e=>{
 pending=parseCatalog(e.target.value)
 $('#info').textContent=pending.length?'Проверьте список ниже.':'Пока не найдено ни одного товара с ценой и фасовкой.'
 $('#lookup').value=''
 $('#save').disabled=!pending.length
 draw()
}
$('#cancel').onclick=()=>location.reload()
$('#save').onclick=async()=>{
 $('#save').disabled=true
 try{
   if(local){
   const r=await fetch('/api/five-import',{method:'POST',headers:{'X-Multichef':'1','Content-Type':'application/json'},body:JSON.stringify(pending)})
   if(!r.ok)throw Error()
   db=await r.json()
   }else{
     const updated=mergeCatalog(db,pending)
     localStorage.setItem('multichef.catalog',JSON.stringify(updated))
     db=updated
   }
   localStorage.setItem('multichef.fiveImport',String(db.time))
   $('#info').textContent='Цены сохранены · '+pending.length
   pending=null;$('#source').value='';$('#import').open=false
   draw()
 }catch{$('#info').textContent='Не удалось сохранить. Проверьте данные и запустите последнюю версию сервера.';$('#save').disabled=false}
}
draw()
