// Exercise both origins in isolated browser contexts. No live network or existing storage.
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {serveAsset} from './test-site.mjs'
const old='https://terra-palette.github.io', dest='https://terra-palette.pages.dev/'
const file=p=>readFile(new URL('../../'+p,import.meta.url),'utf8')
const entry=await file('docs/index.html'),preview=await file('docs/preview.html')
const app=await file('dist/pages/offline-worker/index.html')
assert(!/localStorage|sessionStorage|indexedDB|document\.cookie/.test(entry))
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
const cases=[
  ['/',''],['/index.html#single','#encounter'],['/?key=discard#archive','#archive'],
  ['/#walk','#walk'],['/#encounter','#encounter'],['/#op/demo_01_1','#op/demo_01_1'],
  ['/#challenge/demo_01_1','#challenge/demo_01_1'],['/#challenge/demo_01_1%3Fbad=1',''],
  ['/#other',''],['/?next=https://example.invalid#//example.invalid',''],
  ['/#op/demo_01_1%3Ftoken=invalid',''],['/preview.html?drop=1#archive','#archive']
]
try {
  for(const [path,hash] of cases){
    const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:360,height:800},
      storageState:{cookies:[],origins:[{origin:old,localStorage:[{name:'terra.v1.demo.guest',value:'sentinel'}]}]}})
    const p=await ctx.newPage(),unexpected=[]
    p.setDefaultTimeout(8000)
    p.on('pageerror',e=>unexpected.push(e.name))
    await ctx.route('**/*',async r=>{
      const q=r.request(),u=new URL(q.url())
      if(u.origin===old){
        if(q.isNavigationRequest()&&['/','/index.html','/preview.html'].includes(u.pathname))
          return r.fulfill({contentType:'text/html; charset=utf-8',body:u.pathname==='/preview.html'?preview:entry})
        if(path.startsWith('/preview.html'))return r.abort()
      }
      if(q.url().split('#')[0]===dest && q.isNavigationRequest()){
        if(q.headers().referer)unexpected.push('referrer')
        return r.fulfill({contentType:'text/html; charset=utf-8',body:app})
      }
      if(u.origin===dest.slice(0,-1) && q.method()==='GET' && await serveAsset('dist/pages/offline-worker',u.pathname,r))return
      unexpected.push(q.resourceType())
      return r.abort()
    })
    await p.goto(old+path,{waitUntil:'commit'})
    await p.waitForURL(dest+hash)
    await p.waitForSelector('#settings')
    if(!hash)assert(['','#encounter'].includes(new URL(p.url()).hash))
    else assert.equal(p.url(),dest+hash)
    if(path==='/'){
      await p.click('#settings')
      await p.click('#login')
      await p.waitForSelector('input[type=email]')
    }
    const state=await ctx.storageState()
    assert.equal(state.origins.find(x=>x.origin===old).localStorage.find(k=>k.name==='terra.v1.demo.guest').value,'sentinel')
    assert.deepEqual(unexpected,[])
    await ctx.close()
    console.log('PASS entry',path,hash||'home')
  }
  const fallback=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:568}})
  const p=await fallback.newPage()
  await fallback.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:entry}))
  await p.goto(old)
  assert.equal(await p.getAttribute('#enter','href'),dest)
  assert(await p.locator('#enter').isVisible())
  await fallback.close()
  console.log('PASS no-script fallback')
  const local=await browser.newContext({serviceWorkers:'block',locale:'zh-CN'}),requests=[]
  await local.route(/^https?:/,r=>{requests.push(r.request().resourceType());return r.abort()})
  const localPage=await local.newPage()
  localPage.setDefaultTimeout(10000)
  await localPage.goto(new URL('../../docs/index.html#single',import.meta.url).href)
  assert.equal(await localPage.getAttribute('#enter','href'),'./preview.html#encounter')
  await localPage.click('#enter')
  await localPage.waitForSelector('#save')
  for(const action of ['save','exportHunt']){
    if(action==='exportHunt'){
      await localPage.click('#many')
      await localPage.click('#tryWalk')
      await localPage.locator('#summary').filter({hasText:'示例图 · 已配对 5 / 5'}).waitFor()
    }
    await localPage.click('#'+action)
    await localPage.waitForSelector('#download')
    assert.equal(await localPage.locator('#poster').evaluate(async img=>{
      await img.decode()
      return img.naturalWidth
    }),1200)
    await localPage.click('#close')
  }
  assert.deepEqual(requests,[])
  await local.close()
  console.log('PASS local entry, offline sample colours and both postcards')
}finally{await browser.close()}
