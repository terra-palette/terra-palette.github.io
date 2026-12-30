// Real Chrome E2E verification for Layer 1 performance & Service Worker offline app-shell:
// - Tiny zero-inline-script HTML shell + split hashed catalog/core chunks
// - Lazy loading of poster, studio, reveal JS/CSS only on user interaction
// - Strict Cache-Control headers (/assets/* immutable 1y, /art/* & /faces/* 30d, /sw.js max-age=0)
// - Service Worker registration, 100% offline repeat open (zero server hits!), and strict /tp/* bypass.
import assert from 'node:assert/strict'
import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {join,extname} from 'node:path'
import {chromium} from 'playwright-core'

const folder='dist/pages/offline-gallery'
const headersText=await readFile(join(folder,'_headers'),'utf8')

// Verify _headers rules match expected production caching strategy.
function parseHeaders(text){
  const rules=[]
  let cur=null
  for(const raw of text.split(/\r?\n/)){
    const line=raw.trim()
    if(!line||line.startsWith('#'))continue
    if(!raw.startsWith(' ')&&!raw.startsWith('\t')){
      cur={pattern:line,headers:{}};rules.push(cur)
    }else if(cur){
      const idx=line.indexOf(':')
      if(idx>0)cur.headers[line.slice(0,idx).trim().toLowerCase()]=line.slice(idx+1).trim()
    }
  }
  return rules
}
const headerRules=parseHeaders(headersText)
function headersFor(pathname){
  const out={}
  for(const rule of headerRules){
    const re=new RegExp('^'+rule.pattern.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'.*')+'$')
    if(re.test(pathname)){
      for(const [k,v] of Object.entries(rule.headers)){
        // Emulate Cloudflare Pages _headers append semantics so duplicate Cache-Control directives fail loudly.
        out[k]=out[k]?out[k]+', '+v:v
      }
    }
  }
  return out
}
for(const [path,expected] of [
  ['/','public, max-age=180, stale-while-revalidate=300'],
  ['/index.html','public, max-age=180, stale-while-revalidate=300'],
  ['/sw.js','public, max-age=0, must-revalidate'],
  ['/assets/core.0123456789abcdef.js','public, max-age=31536000, immutable'],
  ['/art/char_002_amiya_1.webp','public, max-age=2592000, stale-while-revalidate=604800'],
  ['/faces/char_002_amiya.webp','public, max-age=2592000, stale-while-revalidate=604800'],
  ['/i18n/en.json','public, max-age=86400, stale-while-revalidate=604800']
]){
  const cc=headersFor(path)['cache-control']
  assert.equal(cc,expected,'exact single Cache-Control for '+path+': '+cc)
}

const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.webp':'image/webp','.json':'application/json; charset=utf-8'}
const hits=[]
let serverOnline=true, tpHits=0
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1')
  hits.push(req.method+' '+u.pathname)
  if(u.pathname.startsWith('/tp/')){
    tpHits++
    res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'})
    res.end('tp-live-'+tpHits)
    return
  }
  if(!serverOnline){
    res.writeHead(503,{'Content-Type':'text/plain'})
    res.end('offline')
    return
  }
  const rel=u.pathname==='/'?'index.html':u.pathname.slice(1)
  if(rel.includes('..')||!/^(?:index\.html|sw\.js|(?:assets|art|faces|i18n)\/[\w.-]+)$/.test(rel)){
    res.writeHead(404);res.end('not found');return
  }
  try{
    const data=await readFile(join(folder,rel))
    const h=headersFor(u.pathname)
    h['content-type']=MIME[extname(rel)]||'application/octet-stream'
    res.writeHead(200,h)
    res.end(data)
  }catch{res.writeHead(404);res.end('missing')}
})

await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const port=server.address().port
const origin=`http://127.0.0.1:${port}`
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})

try{
  // 1. Lazy-loading audit (with SW blocked so only on-demand network fetches occur).
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'zh-CN',serviceWorkers:'block'})
    const p=await ctx.newPage(), errors=[], reqs=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('request',r=>reqs.push(new URL(r.url()).pathname))
    p.setDefaultTimeout(12000)

    await p.goto(origin+'/')
    await p.waitForSelector('#save:enabled')
    const initialAssets=reqs.filter(x=>x.startsWith('/assets/'))
    assert.equal(initialAssets.length,2,'initial load fetches only catalog + core: '+initialAssets)
    assert(initialAssets.some(x=>x.startsWith('/assets/catalog.')),'catalog loaded')
    assert(initialAssets.some(x=>x.startsWith('/assets/core.')),'core loaded')
    assert(!initialAssets.some(x=>/poster|studio|reveal/.test(x)),'no heavy feature chunks on initial paint')

    // Click Generate Postcard -> lazy loads poster chunk ONLY (still no studio or reveal).
    await p.click('#save')
    await p.waitForSelector('#download[href]')
    assert(reqs.some(x=>x.startsWith('/assets/poster.')),'poster chunk lazy-loaded on demand')
    assert(!reqs.some(x=>x.startsWith('/assets/studio.')),'studio chunk still deferred until tab click')

    // Switch to Freeform Studio -> lazy loads studio chunk on demand.
    await p.click('[data-pmode="studio"]')
    await p.waitForSelector('#studioCanvas')
    assert(reqs.some(x=>x.startsWith('/assets/studio.')),'studio chunk lazy-loaded on tab click')
    await p.click('#close')

    // Upload a matching photo -> lazy loads reveal JS + CSS on demand and opens reveal dialog cleanly.
    const b64=await p.evaluate(()=>{
      const c=document.createElement('canvas');c.width=800;c.height=420
      const g=c.getContext('2d'),hexes=['#302532','#665654','#C36941','#C2AC9E','#F1E9D7']
      hexes.forEach((h,i)=>{g.fillStyle=h;g.fillRect(i*160,0,160,420)})
      return c.toDataURL('image/png').split(',')[1]
    })
    await p.setInputFiles('#file',{name:'match.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')})
    await p.locator('#reveal[open]').waitFor()
    assert(reqs.some(x=>/^\/assets\/reveal\.[a-f0-9]{16}\.js$/.test(x)),'reveal JS lazy-loaded')
    assert(reqs.some(x=>/^\/assets\/reveal\.[a-f0-9]{16}\.css$/.test(x)),'reveal CSS lazy-loaded')
    await p.keyboard.press('Escape')
    assert.deepEqual(errors,[])
    await ctx.close()
    console.log('PASS lazy loading: initial load fetches only shell + catalog + core; poster, studio & reveal load on demand')
  }

  // 2. Real Service Worker registration, instant offline repeat open & strict /tp/* bypass.
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'zh-CN',serviceWorkers:'allow'})
    const p=await ctx.newPage(), errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(12000)

    await p.goto(origin+'/',{waitUntil:'load'})
    await p.waitForSelector('#save:enabled')
    await p.locator('#result .artOpen img').evaluate(img=>img.decode())

    // Wait for SW install + activate + controller claim.
    await p.waitForFunction(async()=>{
      const reg=await navigator.serviceWorker.ready
      return Boolean(reg.active&&navigator.serviceWorker.controller)
    })

    // Confirm /tp/* ALWAYS bypasses SW cache and hits origin server directly.
    const tp1=await p.evaluate(()=>fetch('/tp/ready').then(r=>r.text()))
    const tp2=await p.evaluate(()=>fetch('/tp/ready').then(r=>r.text()))
    assert.equal(tp1,'tp-live-1')
    assert.equal(tp2,'tp-live-2')

    // Prime media cache with the hero portrait & faces via active SW controller, then take server OFFLINE!
    await p.reload({waitUntil:'load'})
    await p.waitForSelector('#save:enabled')
    await p.locator('#result .artOpen img').evaluate(img=>img.decode())

    // Cut off static server completely and reload -> MUST open instantaneously 100% from Service Worker cache!
    const hitsBefore=hits.length
    serverOnline=false
    const t0=Date.now()
    await p.reload({waitUntil:'load'})
    await p.waitForSelector('#save:enabled')
    await p.locator('#result .artOpen img').evaluate(img=>img.decode())
    const offlineMs=Date.now()-t0

    // Verify zero static/asset/art requests fell through to the dead server (ignoring browser's own sw.js update check).
    const newHits=hits.slice(hitsBefore).filter(h=>!h.endsWith(' /sw.js'))
    assert.deepEqual(newHits,[],'offline reload served 100% from Service Worker cache: '+newHits)

    // Verify postcards & Freeform Studio STILL work 100% offline from precached SW assets!
    await p.click('#save')
    await p.waitForSelector('#download[href]')
    await p.click('[data-pmode="studio"]')
    await p.waitForSelector('#studioCanvas')
    await p.click('#close')

    assert.deepEqual(errors,[])
    await ctx.close()
    console.log('PASS Service Worker: precache, /tp/* strict bypass, 100% offline repeat open + studio in '+offlineMs+'ms')
  }
}finally{
  await browser.close()
  server.close()
}
