// Real application builds, isolated browser storage and synthetic backups only.
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const site='https://example.invalid/'
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
const row=(n,skin,flag)=>['demo_0'+n,'demo_0'+n+'_'+skin,1735646400000,1767268800000,flag]
const book=records=>({format:'terra-progress-1',library:'demo',settings:{pins:true,effects:true},records})
async function run(mode,width,height){
  const mobile=width<600,errors=[]
  const html=await readFile(new URL('../../'+(mode==='guest'?'docs/index.html':'dist/pages/offline-worker/index.html'),import.meta.url),'utf8')
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
  ctx.setDefaultTimeout(9000)
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
  await ctx.route('**/*',r=>{
    if(r.request().url().split('#')[0]===site)return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
    errors.push('Unexpected HTTP request');return r.abort()
  })
  const p=await ctx.newPage()
  const count=()=>p.locator('.archiveCard').count()
  const totals=()=>p.locator('#archiveStats strong').evaluateAll(ns=>ns.map(n=>Number(n.firstChild.nodeValue)))
  const filter=async (value,n)=>{
    await p.click('[data-status='+value+']')
    assert.equal(await count(),n,value)
    assert.equal(await p.getAttribute('[data-status='+value+']','aria-pressed'),'true')
  }
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  async function restore(page,records){
    await page.click('#settings')
    await page.setInputFiles('#jsonFile',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(book(records)))})
    await page.click('#confirmImport');await page.click('#profileClose')
    assert.equal(await page.locator('#reveal[open]').count(),0)
  }
  try{
    await p.goto(site+'#archive')
    await p.waitForSelector('#archiveStats strong')
    assert.deepEqual(await totals(),[0,0,0])
    await filter('new',8);await filter('met',0);await p.click('#resetList')
    assert.equal(await count(),8)
    await restore(p,[row(1,1,3),row(2,0,4),row(2,1,7),row(4,0,1),
      ['obsolete','absent',1,2,1],['other','demo_03_0',1,2,1]])
    await fit()
    assert.deepEqual(await totals(),[3,4,2])
    await filter('new',5);await filter('full',1);await filter('walk',1)
    assert.equal(await p.locator('.resonance').count(),1)
    await filter('met',3)
    assert.deepEqual(await totals(),[3,4,2])
    await p.click('[data-job="先锋"]')
    await p.fill('#search','日落')
    assert.equal(await count(),1)
    assert.match(await p.innerText('.archiveCard'),/已相遇\s*1\s*\/\s*2/)
    await p.click('.archiveCard')
    assert.equal(new URL(p.url()).hash,'#op/demo_01_1')
    assert.match(await p.innerText('#versionRecord'),/高度契合.*首次.*最近/s)
    await p.click('[data-skin="demo_01_0"]')
    assert.match(await p.innerText('#versionRecord'),/尚未/)
    await fit()
    await p.click('#return')
    assert.equal(await p.inputValue('#search'),'日落')
    assert.equal(await count(),1)
    assert.equal(await p.getAttribute('[data-status=met]','aria-pressed'),'true')
    assert.equal(await p.getAttribute('[data-job="先锋"]','aria-pressed'),'true')
    await p.fill('#search','白隼')
    await p.click('#resetList')
    assert.equal(await count(),8)
    await p.fill('#search','tp01')
    assert.equal(await count(),1)
    await p.click('#clearFilters')
    await filter('walk',1);await p.click('.archiveCard')
    assert.match(await p.innerText('#versionRecord'),/五色共鸣/)
    await p.click('[data-skin="demo_02_1"]')
    assert.match(await p.innerText('#versionRecord'),/高度契合.*五色共鸣/s)
    await p.click('#return')
    await filter('met',3);await p.click('.archiveCard[data-details^=demo_01_]')
    await p.click('[data-skin="demo_01_0"]')
    const q=await ctx.newPage()
    await q.goto(site+'#archive')
    await restore(q,[row(1,0,4)])
    await p.waitForFunction(()=>document.querySelector('#versionRecord').textContent.includes('五色共鸣'))
    assert.equal(await p.locator('#reveal[open]').count(),0)
    await p.click('#return')
    await filter('full',2)
    await restore(q,[row(3,1,1),row(3,0,1)])
    await p.waitForFunction(()=>document.querySelectorAll('.archiveCard').length===3)
    assert.deepEqual(await totals(),[4,7,3])
    await p.reload()
    await p.waitForSelector('#oplist .archiveCard')
    assert.deepEqual(await totals(),[4,7,3])
    assert.equal(await p.locator('#reveal[open]').count(),0)
    await fit()
    assert.deepEqual(errors,[])
    console.log('PASS',mode,width,height,'counts, filters, detail, old saves, two tabs, restoration')
  }finally{await ctx.close()}
}
try{
  for(const mode of ['guest','cloud'])for(const [w,h] of [[1440,900],[390,844],[360,640]])await run(mode,w,h)
}finally{await browser.close()}
