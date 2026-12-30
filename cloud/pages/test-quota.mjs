// Verify 5-minute passive refresh throttling (Neon compute quota protection) and unthrottled paths.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {serveAsset} from './test-site.mjs'

const html=await readFile(new URL('../../dist/pages/offline-worker/index.html',import.meta.url),'utf8')
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
const site='https://example.invalid/'
const uid='b'.repeat(64)

try{
  const ctx=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',serviceWorkers:'block'})
  const p=await ctx.newPage(), errors=[], calls=[]
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.clock.install({time:new Date('2026-12-29T00:00:00Z')})

  let rev=1
  const book={format:'terra-progress-1',library:'demo',records:[],settings:{pins:true,effects:true}}
  await ctx.route('**/*',async r=>{
    const q=r.request(), u=new URL(q.url())
    if(u.pathname==='/'&&q.method()==='GET')
      return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
    if(q.method()==='GET'&&await serveAsset('dist/pages/offline-worker',u.pathname,r))return
    if(u.pathname==='/tp/v2/session'){
      calls.push('session')
      return r.fulfill({contentType:'application/json',body:JSON.stringify({uid,rev,book,name:'q***@example.com'})})
    }
    if(u.pathname==='/tp/v2/sync'){
      calls.push('sync')
      const body=JSON.parse(q.postData())
      book.settings={...book.settings,...body.settings}
      rev++
      return r.fulfill({contentType:'application/json',body:JSON.stringify({uid,rev,book,conflicts:[],name:'q***@example.com'})})
    }
    errors.push('unexpected '+u.pathname);return r.abort()
  })

  await p.addInitScript(()=>{localStorage.setItem('terra.cloud.v2','1')})
  const initRes=p.waitForResponse(r=>r.url().endsWith('/tp/v2/session'))
  await p.goto(site)
  await initRes
  // Let connect() finish updating lastRead.
  await p.click('#settings')
  await p.waitForFunction(()=>document.getElementById('profileName')?.textContent==='q***@example.com')
  await p.click('#profileClose')
  assert.deepEqual(calls,['session'],'initial session restore')

  // Multiple focus + visibilitychange within 5 minutes -> 0 calls.
  await p.clock.fastForward(60_000)
  await p.evaluate(()=>{
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
  })
  await p.clock.runFor(600)
  await new Promise(r=>setTimeout(r,100))
  assert.equal(calls.length,1,'throttled within 5 minutes')

  // Advance past 5 minutes total; rapid focus + visibilitychange debounce into 1 call.
  await p.clock.fastForward(4*60_000+2000)
  const passiveRes=p.waitForResponse(r=>r.url().endsWith('/tp/v2/session'))
  await p.evaluate(()=>{
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
  })
  await p.clock.runFor(500)
  await passiveRes
  await new Promise(r=>setTimeout(r,100))
  assert.equal(calls.length,2,'debounced to exactly 1 passive refresh after 5 minutes')

  // Immediate online event -> unthrottled.
  const onlineRes=p.waitForResponse(r=>r.url().endsWith('/tp/v2/session'))
  await p.evaluate(()=>window.dispatchEvent(new Event('online')))
  await onlineRes
  assert.equal(calls.length,3,'online event bypasses passive interval')

  // Manual sync button -> unthrottled.
  await p.click('#settings')
  const manualRes=p.waitForResponse(r=>r.url().endsWith('/tp/v2/session'))
  await p.click('#syncNow')
  await manualRes
  assert.equal(calls.length,4,'manual sync bypasses passive interval')

  // Local pending change (preference toggle) -> unthrottled sync after 800ms debounce.
  const syncRes=p.waitForResponse(r=>r.url().endsWith('/tp/v2/sync'))
  await p.click('[data-reveal-mode="off"]')
  await p.clock.runFor(900)
  await syncRes
  assert.equal(calls.length,5)
  assert.equal(calls[4],'sync','pending edits sync promptly')

  assert.deepEqual(errors,[])
  await ctx.close()
  console.log('PASS quota protection: 5m passive throttle, focus/visibility debounce, online/manual/pending unthrottled')
}finally{await browser.close()}
