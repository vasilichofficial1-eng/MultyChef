export const local=location.hostname==='127.0.0.1'&&location.port==='4317'
export const settings=local?await fetch('api/local',{headers:{'X-Multichef':'1'}}).then(r=>r.ok?r.json():{}).catch(()=>({})):{}
export const delivery=settings.address||'Тихорецк'
export async function readCatalog(){
 const custom=!local&&localStorage.getItem('multichef.catalog')
 if(custom)return JSON.parse(custom)
 return fetch('five-catalog.json').then(r=>r.json())
}
export function mergeCatalog(db,batch){
 const key=x=>x.name.trim().toLowerCase()+'|'+x.size+x.unit
 const items=new Map(db.items.map(x=>[key(x),x]))
 const time=Date.now()
 for(const x of batch)items.set(key(x),{...x,url:x.url||items.get(key(x))?.url||'',time})
 return {time,items:[...items.values()]}
}
if(!local&&'serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>{})
