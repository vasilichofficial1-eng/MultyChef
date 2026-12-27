const prefix='multichef-'+self.registration.scope+'-'
const version=prefix+'5'
const files=['./','index.html','market.html','market.mjs','parse.mjs','platform.mjs','catalog.css','style.css',
 'manifest.webmanifest','logo.svg','icon-192.png','icon-512.png','apple-touch-icon.png',
 'dishes.png','manrope-cyrillic-wght-normal.woff2','manrope-latin-wght-normal.woff2',
 'app.mjs','app.mjs?v=5','phone.mjs','five-source.mjs','preview-index.mjs',...Array.from({length:13},(_,i)=>'preview-'+i+'.bin'),'photos.mjs','online.mjs','calc.mjs','catalog.mjs','extra.mjs','icons.mjs','methods.mjs','pantry.mjs','products.mjs','recipes.mjs',
 'shop.mjs','sku.mjs','sources.mjs','snapshot.json','five-catalog.json']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET')return
 if(url.origin==='https://api.polaris.ru'&&e.request.destination==='image'){
   e.respondWith((async()=>{
     const cache=await caches.open(version)
     const hit=await cache.match(e.request)
     if(hit)return hit
     const result=await fetch(e.request)
     if(result.ok||result.type==='opaque'){
       try{
         const keys=(await cache.keys()).filter(x=>x.url.startsWith('https://api.polaris.ru/'))
         if(keys.length>=48)await cache.delete(keys[0])
         await cache.put(e.request,result.clone())
       }catch{}
     }
     return result
   })())
   return
 }
 if(!url.href.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
   const cache=await caches.open(version)
   if(url.pathname.endsWith('.bin')){
     const hit=await cache.match(e.request)
     if(hit)return hit
   }
   try{
     const response=await fetch(e.request)
     if(response.ok&&files.some(f=>new URL(f,self.registration.scope).href===url.href))await cache.put(e.request,response.clone())
     return response
   }catch{
     return await cache.match(e.request,{ignoreSearch:true})||Response.error()
   }
 })())
})
