// Run the guest app with all networking intercepted and temporary browser profiles.
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {serveAsset} from './test-site.mjs'
const site='https://example.invalid/'
const folder='dist/pages/offline-worker'
const html=await readFile(new URL('../../'+folder+'/index.html',import.meta.url),'utf8')
const assetNames=await readdir(new URL('../../'+folder+'/assets',import.meta.url))
const coreFile=assetNames.find(n=>n.startsWith('core.'))
const coreCode=await readFile(new URL('../../'+folder+'/assets/'+coreFile,import.meta.url),'utf8')
assert(html.includes('data-accounts="cloud"')&&coreCode.includes('/tp/v2/'))
assert(!/<script(?![^>]*\bsrc=)/i.test(html),'zero inline scripts')
const catalog=await readFile(new URL('../../docs/catalog.js',import.meta.url),'utf8')
const stripes=JSON.parse(catalog.split('const OPERATORS = ')[1]).find(x=>x.id==='demo_01').skins.find(x=>x.key==='demo_01_1').p
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
try{
 for(const width of [360,390,1440]){
   const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,locale:'zh-CN',serviceWorkers:'block'})
   const p=await ctx.newPage(), errors=[], calls=[]
   p.on('pageerror',e=>errors.push(e.name))
   p.setDefaultTimeout(10000)
   await ctx.route('**/*',async r=>{
     const q=r.request(),url=q.url().split('#')[0],u=new URL(url)
     calls.push(u.pathname)
     if(url===site&&q.method()==='GET')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
     if(u.origin===site.slice(0,-1)&&q.method()==='GET'&&await serveAsset(folder,u.pathname,r))return
     errors.push('Unexpected request '+u.pathname);return r.abort()
   })
   const click=id=>p.locator('#'+id).click()
   const stats=()=>p.waitForFunction(()=>[...document.querySelectorAll('#stats strong')].map(n=>n.firstChild.nodeValue).join()==='1,1,0')
   await p.goto(site+'#single')
   await p.waitForSelector('#save')
   assert.equal(new URL(p.url()).hash,'#encounter')
   await click('settings')
   await click('login')
   assert.equal(await p.locator('input[type=password]').count(),1)
   assert.equal(await p.locator('input[type=email]').count(),1)
   await click('profileClose');await click('settings')
   assert(calls.every(p=>p==='/'||/^\/assets\/(?:catalog|core)\.[a-f0-9]{16}\.js$/.test(p)),'only shell+catalog+core on initial load: '+calls)
   await p.click('[data-reveal-mode="off"]')
   await click('profileClose')
   const data=await p.evaluate(palette=>{
     const c=document.createElement('canvas');c.width=1000;c.height=500
     const g=c.getContext('2d');let x=0
     for(const [hex,v] of palette){const w=Math.round(v*1000);g.fillStyle=hex;g.fillRect(x,0,w,500);x+=w}
     return c.toDataURL().split(',')[1]
   },stripes)
   await p.setInputFiles('#file',{name:'fixture-only.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')})
   await p.waitForFunction(()=>document.querySelector('#result').innerText.includes('日落码头'))
   await click('settings');await stats()
   const download=p.waitForEvent('download')
   await click('exportProgress')
   const dl=await download
   const bytes=await readFile(await dl.path())
   const book=JSON.parse(bytes)
   assert.deepEqual(Object.keys(book).sort(),['format','library','records','settings'])
   assert.equal(book.settings.effects,false);assert.equal(book.records.length,1)
   assert(!bytes.toString().includes('fixture-only.png'))
   await p.reload();await click('settings');await stats()
   assert.equal(await p.getAttribute('[data-reveal-mode="off"]','aria-pressed'),'true')
   await p.setInputFiles('#jsonFile',{name:'progress.json',mimeType:'application/json',buffer:bytes})
   await p.waitForSelector('#confirmImport')
   assert((await p.innerText('#profileView')).includes('新增 0'))
   await click('confirmImport');await stats()
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   await click('profileClose');await click('library')
   assert.equal(new URL(p.url()).hash,'#archive')
   await click('many');assert.equal(new URL(p.url()).hash,'#walk')
   assert.deepEqual(errors,[])
   assert(calls.every(p=>p==='/'||/^\/assets\/(?:catalog|core)\.[a-f0-9]{16}\.js$/.test(p)),'lazy chunks never fetched when unused: '+calls)
   console.log('PASS',width,'guest, routes, no automatic cloud calls, offline, progress, backup, deduplication')
   await ctx.close()
 }
}finally{await browser.close()}
