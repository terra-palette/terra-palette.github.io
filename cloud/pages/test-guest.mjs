// Run the guest app with all networking intercepted and temporary browser profiles.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
const github='https://terra-palette.github.io/'
const cloud='https://terra-palette.pages.dev/'
const html=await readFile(new URL('../../docs/index.html',import.meta.url),'utf8')
assert(!/type=["']password|neon\.tech|\/tp\/v2\/|data-accounts=/.test(html))
const catalog=await readFile(new URL('../../docs/catalog.js',import.meta.url),'utf8')
const stripes=JSON.parse(catalog.split('const OPERATORS = ')[1]).find(x=>x.id==='demo_01').skins.find(x=>x.key==='demo_01_1').p
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
try{
 for(const width of [360,390,1440]){
   const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,locale:'zh-CN',serviceWorkers:'block'})
   const p=await ctx.newPage(), errors=[], calls=[]
   let online=false
   p.on('pageerror',e=>errors.push(e.name))
   p.setDefaultTimeout(10000)
   await ctx.route('**/*',async r=>{
     const q=r.request(),url=q.url().split('#')[0]
     calls.push(url)
     if(url===github&&q.method()==='GET')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
     if(url===cloud+'tp/ready'&&q.method()==='GET'&&!q.headers().cookie&&!q.headers().authorization){
       if(!online)return r.abort()
       return r.fulfill({contentType:'text/plain',headers:{'Access-Control-Allow-Origin':github.slice(0,-1)},body:'19G.1'})
     }
     errors.push('Unexpected request');return r.abort()
   })
   const click=id=>p.locator('#'+id).click()
   const stats=()=>p.waitForFunction(()=>[...document.querySelectorAll('#stats strong')].map(n=>n.firstChild.nodeValue).join()==='1,1,0')
   await p.goto(github+'#single')
   await p.waitForSelector('#save')
   assert.equal(new URL(p.url()).hash,'#encounter')
   await click('settings')
   assert.equal(await p.locator('input[type=password],#login,#register').count(),0)
   assert.equal(await p.getAttribute('#go0','href'),cloud)
   assert.deepEqual(calls,[github])
   await click('cloudCheck')
   await p.waitForFunction(()=>document.querySelector('#profileMessage').textContent.includes('暂时连不上'))
   online=true
   await click('cloudCheck')
   await p.waitForFunction(()=>document.querySelector('#profileMessage').textContent.includes('入口可达'))
   await click('pref-effects')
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
   assert.equal(await p.getAttribute('#pref-effects','aria-checked'),'false')
   await p.setInputFiles('#jsonFile',{name:'progress.json',mimeType:'application/json',buffer:bytes})
   await p.waitForSelector('#confirmImport')
   assert((await p.innerText('#profileView')).includes('新增 0'))
   await click('confirmImport');await stats()
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   await click('profileClose');await click('library')
   assert.equal(new URL(p.url()).hash,'#archive')
   await click('many');assert.equal(new URL(p.url()).hash,'#walk')
   assert.deepEqual(errors,[])
   assert.equal(calls.filter(x=>x===cloud+'tp/ready').length,2)
   console.log('PASS',width,'guest, routes, no automatic cloud calls, offline, progress, backup, deduplication')
   await ctx.close()
 }
}finally{await browser.close()}
