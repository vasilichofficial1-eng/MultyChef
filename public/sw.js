const prefix='multichef-'+self.registration.scope+'-'
const version=prefix+'1'
const files=['./','index.html','market.html','market.mjs','parse.mjs','platform.mjs','catalog.css','style.css',
 'manifest.webmanifest','logo.svg','icon-192.png','icon-512.png','apple-touch-icon.png',
 'dishes.png','manrope-cyrillic-wght-normal.woff2','manrope-latin-wght-normal.woff2',
 'app.mjs','calc.mjs','catalog.mjs','extra.mjs','icons.mjs','methods.mjs','pantry.mjs','products.mjs','recipes.mjs',
 'shop.mjs','sku.mjs','sources.mjs','snapshot.json','five-catalog.json']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||!url.href.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
   const cache=await caches.open(version)
   try{
     const response=await fetch(e.request)
     if(response.ok&&files.some(f=>new URL(f,self.registration.scope).href===url.href))await cache.put(e.request,response.clone())
     return response
   }catch{
     return await cache.match(e.request,{ignoreSearch:true})||Response.error()
   }
 })())
})
