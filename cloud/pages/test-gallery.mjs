// Exercise the real illustrated build in disposable browsers without uploading anything.
import {chromium} from 'playwright-core'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import gallery from './gallery.cjs'
import {serveAsset} from './test-site.mjs'
const folder='dist/pages/offline-gallery'
gallery.images(folder)
const catalog=JSON.parse(await readFile('gallery/catalog.json','utf8'))
const authors=new Map(catalog.operators.flatMap(o=>o.skins.map(s=>[s.key,s.by])))
// Exercise the actual generated allowlist and pinned path with a fake upstream.
const workerCode=await readFile(join(folder,'_worker.js'))
const worker=(await import('data:text/javascript;base64,'+workerCode.toString('base64'))).default
const sourceFetch=globalThis.fetch
const hdPath='/tp/art/v1/'
const request=(path,options)=>worker.fetch(new Request('https://terra-palette.pages.dev'+hdPath+path,options),{})
try{
  const seen=[]
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.redirect,'manual')
    seen.push(url)
    assert(!options.headers)
    return new Response('fixture',{headers:{'Content-Type':'image/png','Set-Cookie':'test=x'}})
  }
  for(const path of ['char_fake.png','char_002_amiya_2.png?url=other','char_002_amiya_2.jpg'])
    assert((await request(path)).status>=400)
  assert.equal((await request('char_002_amiya_2.png',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403)
  assert.equal((await request('char_002_amiya_2.png',{method:'POST'})).status,400)
  assert.equal(seen.length,0)
  assert.deepEqual(gallery.hdKeys().sort(),[...authors.keys()].sort())
  for(const [key,file] of [['char_4203_kichi_epoque-61','char_4203_kichi_epoque%2361b.png'],
      ['char_002_amiya_1plus','char_002_amiya_1%2Bb.png'],['char_1001_amiya2_sale-16_sp','char_1001_amiya2_sale%2316_spb.png']]){
    const res=await request(key+'.png',{headers:{Cookie:'fixture=x'}})
    assert.equal(res.status,200)
    assert.equal(res.headers.get('Set-Cookie'),null)
    assert(seen.pop().endsWith('/skin/'+file))
  }
  const customArt=await worker.fetch(new Request('https://terra-palette.top'+hdPath+'char_002_amiya_1.png'),{})
  assert.equal(customArt.status,200)
  assert(seen.pop().endsWith('/skin/char_002_amiya_1b.png'))
  const evilArt=await worker.fetch(new Request('https://evil.example'+hdPath+'char_002_amiya_1.png'),{})
  assert.equal(evilArt.status,403)
  globalThis.fetch=async()=>new Response('redirect',{status:302,headers:{
    'Content-Type':'image/png','Location':'https://example.invalid/redirect'}})
  assert.equal((await request('char_002_amiya_1.png')).status,502)
  globalThis.fetch=async()=>new Response('bad',{headers:{'Content-Type':'text/html'}})
  assert.equal((await request('char_002_amiya_1.png')).status,502)
}finally{globalThis.fetch=sourceFetch}
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
const site='https://example.invalid/'
const html=await readFile(join(folder,'index.html'))
try{
 for(const width of [360,390,1440]){
   const ctx=await browser.newContext({viewport:{width,height:850},locale:'zh-CN',serviceWorkers:'block',isMobile:width<600,hasTouch:width<600})
   const p=await ctx.newPage(),errors=[],hdRequests=[]
   let sampleHD
   p.setDefaultTimeout(10500)
   await ctx.route('**/*',async r=>{
     const u=new URL(r.request().url())
     if(u.origin===site.slice(0,-1)&&r.request().method()==='GET'){
       if(u.pathname.startsWith(hdPath)){
         hdRequests.push(u.pathname)
         if(!sampleHD)return r.fulfill({status:502,body:''})
         return r.fulfill({contentType:'image/png',body:sampleHD})
       }
       if(u.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
       if(await serveAsset(folder,u.pathname,r))return
       if(/^\/(art|faces)\/char_[\w-]+\.webp$/.test(u.pathname))return r.fulfill({contentType:'image/webp',body:await readFile(join(folder,u.pathname.slice(1)))})
     }
     errors.push(u.pathname);return r.abort()
   })
   p.on('pageerror',err=>errors.push(err.message))
   await p.addInitScript(()=>{
     const orig=CanvasRenderingContext2D.prototype.fillText
     window.painted=[]
     CanvasRenderingContext2D.prototype.fillText=function(...args){
       if(this.canvas.width===1200)window.painted.push(args[0])
       return orig.apply(this,args)
     }
   })
   const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   async function card(btn,key){
     await p.evaluate(()=>{window.painted=[]})
     await p.click(btn)
     await p.waitForSelector('#postControls:not([hidden])')
     await p.locator('#poster').evaluate(img=>img.decode())
     assert.equal(await p.locator('#poster').evaluate(img=>img.naturalWidth),1200)
     const lines=await p.evaluate(()=>window.painted.join(' '))
     for(const s of ['明日方舟','非商业','非官方','上海鹰角网络科技有限公司',authors.get(key)]){
       assert(s&&lines.includes(s),JSON.stringify(lines))
     }
     assert(lines.includes('游戏美术 © 上海鹰角网络科技有限公司')&&!lines.includes('及相关权利人'))
     const notice=await p.textContent('.postRights')
     assert(notice.includes(authors.get(key))&&notice.includes('及相关权利人'))
     const sizes=await p.evaluate(()=>['#postControls .row b','#postNote','.postRights'].map(sel=>
       parseFloat(getComputedStyle(document.querySelector(sel)).fontSize)))
     assert(sizes[0]>=sizes[1] && sizes[1]>sizes[2] && sizes[2]>=13, JSON.stringify(sizes))
     await fit()
     const dl=p.waitForEvent('download')
     await p.click('#download')
     const png=await readFile(await (await dl).path())
     assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a')
     assert(png.length>20000)
     if(process.env.TP_CAPTURE&&width===390)await writeFile(join(process.env.TP_CAPTURE,btn.slice(1)+'.png'),png)
     await fit()
     await p.click('#close')
   }
   await p.goto(site)
   await p.waitForSelector('#result [data-credit]')
   await p.locator('#result .artOpen img').evaluate(e=>e.decode())
   const key=await p.getAttribute('#result [data-credit]','data-credit')
   assert((await p.textContent('#result [data-credit]')).includes(authors.get(key)))
   assert((await p.getAttribute('#result .artOpen img','src'))==='art/'+key+'.webp')
   await fit()
   if(process.env.TP_CAPTURE)await p.screenshot({path:join(process.env.TP_CAPTURE,width+'.png'),fullPage:true})
   await card('#save',key)
   await p.click('footer [data-sources]')
   for(const s of ['ArknightsGameResource','ArknightsGameData','非商业','上海鹰角','逐图署名','版权反馈'])assert((await p.innerText('.rights')).includes(s))
   if(process.env.TP_CAPTURE&&width===390)await p.screenshot({path:join(process.env.TP_CAPTURE,'rights.png')})
   await p.click('#close')
   await p.click('#library')
   assert.equal(await p.locator('.archiveCard').count(),catalog.operators.length)
   await p.fill('#search','阿米娅')
   await p.locator('.archiveCard').first().click()
   const k='char_1037_amiya3_sale-13'
   await p.click('[data-skin="'+k+'"]')
   await p.waitForSelector('#detail [data-credit="'+k+'"]')
   assert((await p.innerText('#detail')).includes(authors.get(k)))
   await fit()
   assert.equal(hdRequests.length,0)
   await p.locator('#detail [data-enlarge="'+k+'"]').first().click()
   await p.locator('.loadArt').waitFor({state:'visible'})
   assert.equal(hdRequests[0],hdPath+k+'.png')
   await p.locator('.enlarged img').evaluate(e=>e.decode())
   assert.equal(await p.getAttribute('.enlarged img','src'),'art/'+k+'.webp')
   sampleHD=Buffer.from(await p.evaluate(()=>{
     const canvas=document.createElement('canvas')
     canvas.width=1250;canvas.height=1450
     return canvas.toDataURL().split(',')[1]
   }),'base64')
   await p.click('.loadArt')
   await p.waitForFunction(()=>document.querySelector('.enlarged img')?.naturalWidth===1250)
   await p.click('[data-zoom="2"]')
   assert.equal(await p.getAttribute('[data-zoom="2"]','aria-pressed'),'true')
   await p.click('[data-zoom="1"]')
   await fit()
   assert((await p.innerText('#body')).includes(authors.get(k)))
   await p.click('#close')
   await p.click('#return')
   await p.fill('#search','吉星')
   await p.locator('.archiveCard').first().click()
   const dream=catalog.operators.find(o=>o.n==='吉星').skins.find(s=>s.title==='幻梦奇境')
   await p.click('[data-skin="'+dream.key+'"]')
   const colors=dream.p.map(c=>c[0])
   assert.equal(dream.accents.length,2)
   assert.deepEqual(await p.locator('#detail .colors [data-hex]').allTextContents(),colors)
   assert.deepEqual(await p.locator('#detail .weights small').allTextContents(),
     colors.map((_,i)=>dream.accents.includes(i)?'点缀':'主色'))
   await fit()
   await p.click('#pickWalk')
   assert.deepEqual(await p.locator('#tiles .sampleColor').allTextContents(),colors)
   await p.click('#tryWalk')
   await p.waitForSelector('#exportHunt:not([disabled])')
   const walkKey=await p.getAttribute('#hunt [data-credit]','data-credit')
   await card('#exportHunt',walkKey)
   await p.click('#settings')
   await p.click('#login')
   await p.waitForSelector('input[type=email]')
   assert.deepEqual(errors,[])
   await ctx.close()
   console.log('PASS',width,catalog.operators.length+' operators, official art, credits, source notice, outfit change, zoom, PNG x 2 and login view')
 }
}finally{await browser.close()}
