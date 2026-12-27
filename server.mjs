import {createServer} from 'node:http'
import {readFile,writeFile,rename} from 'node:fs/promises'
import {extname} from 'node:path'
import {stores,catalog,search} from './magnit.mjs'
import {products} from './public/products.mjs'
import {spawn} from 'node:child_process'
import {fiveStores,fiveSearch} from './five.mjs'
import {diagnose} from './diagnostics.mjs'

const port=4317, origin='http://127.0.0.1:'+port
const types={'.bin':'application/octet-stream','.webmanifest':'application/manifest+json','.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'}
const settings=await readFile(new URL('./local.json',import.meta.url),'utf8').then(JSON.parse).catch(()=>({}))
const pending=new Map()
function getCatalog(code){
  if(!pending.has(code))pending.set(code,catalog(code).finally(()=>pending.delete(code)))
  return pending.get(code)
}
const server=createServer(async(req,res)=>{
  const send=(status,body,type=types['.json'])=>{
    res.writeHead(status,{'Content-Type':type,'Cache-Control':type.startsWith('image/')?'private, max-age=3600':'no-store',
      'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; connect-src 'self' https://raw.githubusercontent.com/vasilichofficial1-eng/MultyChef/main/prices.json https://api.github.com/repos/vasilichofficial1-eng/MultyChef/contents/prices.json; img-src 'self' blob: https://api.polaris.ru; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
    res.end(body)
  }
  if(req.headers.host!=='127.0.0.1:'+port||
    (req.headers.origin&&req.headers.origin!==origin))return send(403,'{}')
  const {pathname,searchParams}=new URL(req.url,origin)
  if(req.method==='POST'&&pathname==='/api/five-import'&&req.headers.origin===origin&&req.headers['x-multichef']==='1'){
    try{
      let raw=''
      req.setEncoding('utf8')
      for await(const part of req){raw+=part;if(raw.length>900000)return send(413,'{}')}
      const batch=JSON.parse(raw)
      if(!Array.isArray(batch)||!batch.length||batch.length>2500)return send(400,'{}')
      const file=new URL('./public/five-catalog.json',import.meta.url),tmp=new URL('./public/five-catalog.tmp',import.meta.url)
      const key=x=>x.name.toLowerCase().trim()+'|'+x.size+x.unit
      const db=new Map(JSON.parse(await readFile(file,'utf8')).items.map(x=>[key(x),x]))
      const time=Date.now()
      for(const {name,unit,size,price,url} of batch){
        if(typeof name!=='string'||!name.trim()||name.length>210||!['г','мл','шт'].includes(unit)||!Number.isInteger(size)||size<=0||size>100000||!Number.isInteger(price)||price<=0||price>10000000||typeof url!=='string'||url&&!/^https:\/\/5ka\.ru\/product\/[a-z0-9_-]+\/?$/i.test(url))return send(400,'{}')
        const index=key({name,unit,size})
        db.set(index,{name,size,unit,price,url:url||db.get(index)?.url||'',time})
      }
      const body=JSON.stringify({time,items:[...db.values()]})
      await writeFile(tmp,body)
      await rename(tmp,file)
      return send(200,body)
    }catch{return send(400,'{}')}
  }
  if(req.method!=='GET')return send(405,'{}')
  if(pathname.startsWith('/api/')){
    if(req.headers['x-multichef']!=='1')return send(403,'{}')
    const q=(searchParams.get('q')||'').trim().slice(0,100)
    const code=searchParams.get('code'), id=searchParams.get('id')
    try{
      if(pathname==='/api/local')return send(200,JSON.stringify({address:settings.address}))
      if(pathname==='/api/diagnostics'){
        const fiveCode=searchParams.get('five')||''
        if(!/^\d{4,12}$/.test(code||'')||fiveCode&&!/^[A-Z0-9]{3,8}$/.test(fiveCode))return send(400,'{}')
        return send(200,JSON.stringify(await diagnose(code,fiveCode,undefined,settings.address)))
      }
      if(pathname==='/api/five')return send(200,JSON.stringify(await fiveStores()))
      if(pathname==='/api/five-search'&&/^[A-Z0-9]{3,8}$/.test(code||'')&&q&&Object.hasOwn(products,id))
        return send(200,JSON.stringify(await fiveSearch(code,id,q)))
      if(pathname==='/api/stores'&&q.length>=3)return send(200,JSON.stringify(await stores(q)))
      if(/^\d{4,12}$/.test(code)){
        if(pathname==='/api/catalog')return send(200,JSON.stringify(await getCatalog(code)))
        if(pathname==='/api/search'&&q&&Object.hasOwn(products,id))
          return send(200,JSON.stringify(await search(code,id,q)))
      }
      return send(400,'{}')
    }catch(e){return send(502,JSON.stringify({blocked:e.message==='403'}))}
  }
  const file=pathname==='/'?'index.html':pathname.slice(1)
  if(!/^[a-zA-Z0-9.-]+$/.test(file)||!types[extname(file)])return send(404,'{}')
  try{return send(200,await readFile(new URL('./public/'+file,import.meta.url)),types[extname(file)])}
  catch{return send(404,'{}')}
})
const launch=()=>{
  if(process.argv.includes('--open'))spawn('explorer.exe',[origin],{detached:true,stdio:'ignore'}).unref()
}
server.on('error',async(e)=>{
  if(e.code==='EADDRINUSE'&&await fetch(origin).then(r=>r.text()).then(s=>s.includes('Мультишеф')).catch(()=>false))return launch()
  throw e
})
server.listen(port,'127.0.0.1',()=>{console.log('Мультишеф • '+origin+'\nДля остановки нажмите Ctrl+C'); launch()})
