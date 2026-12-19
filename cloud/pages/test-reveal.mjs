// Exercise the two actual generated pages. No real sessions, uploads or network.
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const read=file=>readFile(new URL('../../'+file,import.meta.url),'utf8')
const data=JSON.parse((await read('docs/catalog.js')).split('const OPERATORS = ')[1])
const [bay,sunset]=data.find(o=>o.id==='demo_01').skins
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
const site='https://example.invalid/'
async function run(edition,width,height){
  const pageHTML=await read(edition==='cloud'?'dist/pages/offline-worker/index.html':'docs/index.html')
  const mobile=width<600, reduced=width===360
  const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',isMobile:mobile,hasTouch:mobile,
    reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'})
  const p=await context.newPage(), errors=[]
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>errors.push(e.message))
  await context.route('**/*',r=>{
    if(r.request().url().split('#')[0]===site)return r.fulfill({contentType:'text/html; charset=utf-8',body:pageHTML})
    errors.push('Unexpected network request');return r.abort()
  })
  const click=id=>p.locator('#'+id).click()
  const opened=()=>p.locator('#reveal[open]').waitFor()
  const closed=()=>p.locator('#reveal[open]').waitFor({state:'detached'})
  const generate=async palette=>{
    const base64=await p.evaluate(rows=>{
      const c=document.createElement('canvas');c.width=800;c.height=420
      const g=c.getContext('2d')
      let x=0
      for(const [hex,w] of rows){
        const n=Math.ceil(w*c.width)
        g.fillStyle=hex;g.fillRect(x,0,n,c.height);x+=n
      }
      return c.toDataURL().split(',')[1]
    },palette)
    return {name:'colours.png',mimeType:'image/png',buffer:Buffer.from(base64,'base64')}
  }
  async function check(v,grade){
    await opened()
    assert.match(await p.innerText('#arrivalTitle'),/汐灯\s*回应了/)
    const meta=await p.innerText('#arrivalMeta')
    assert(meta.includes(v.title)&&meta.includes(grade),meta)
    assert.equal(await p.locator('.arrival-palette i').count(),5)
    assert.equal(await p.locator('#reveal [data-credit]').getAttribute('data-credit'),v.key)
    const box=await p.locator('#reveal').boundingBox()
    assert(Math.abs(box.x+box.width/2-width/2)<1&&Math.abs(box.y+box.height/2-height/2)<1)
    assert(await p.locator('#reveal').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1))
    if(reduced)assert.equal(await p.locator('#reveal').evaluate(e=>e.getAnimations({subtree:true}).length),0)
  }
  async function card(){
    await click('arrivalPoster')
    await closed()
    await p.locator('#download').waitFor()
    await p.locator('#poster').evaluate(img=>img.decode())
    assert.equal(await p.locator('#poster').evaluate(e=>e.naturalWidth),1200)
    await click('close')
  }
  async function shortScreen(){
    // Stress the actual dialog without adding a private catalog to either build.
    const labels={
      '#arrivalTitle b':'星海观测站的巡航记录员',
      '.arrival-meta strong':'先锋 / 最遥远的日落码头与最后一班列车',
      '.arrival-credit small':'ILLUST. 合成画师与署名排版测试小组 · 北方星海联合创作社'
    }
    await p.setViewportSize({width:320,height:568})
    await p.locator('#reveal').evaluate((box,labels)=>{
      for(const [selector,text] of Object.entries(labels))box.querySelector(selector).textContent=text
      box.querySelector('#arrivalTitle').classList.add('long')
      box.querySelector('.arrival-callsign').firstChild.nodeValue='SyntheticTidelightObservatory'
    },labels)
    assert(await p.locator('#reveal').evaluate(box=>{
      const rect=s=>box.querySelector(s).getBoundingClientRect()
      return box.scrollWidth<=box.clientWidth+1 && box.scrollHeight<=box.clientHeight+1 &&
        rect('.arrival-credit').top>rect('#arrivalClose').bottom &&
        rect('.arrival-actions').bottom<box.getBoundingClientRect().bottom
    }))
    await p.setViewportSize({width,height})
  }
  const notice=text=>p.locator('#toast.show').filter({hasText:text}).waitFor()
  try{
    await p.goto(site+'#encounter');await p.locator('#save').waitFor()
    await closed()
    const file=await generate(sunset.p), second=await generate(bay.p)
    await p.setInputFiles('#file',await generate([['#334455',1]]))
    await p.locator('#response').filter({hasText:'尚未相遇'}).waitFor();await closed()
    await p.setInputFiles('#file',file);await check(sunset,'高度契合')
    await card()
    await p.click('.recordLink')
    assert.equal(new URL(p.url()).hash,'#op/'+sunset.key)
    assert.match(await p.innerText('#versionRecord'),/高度契合/)
    assert.match(await p.innerText('#skinTotal'),/1 \/ 2/)
    await click('return')
    await p.setInputFiles('#file',file);await notice('相遇记录已更新');await closed()
    await p.setInputFiles('#file',second);await check(bay,'高度契合')
    if(reduced)await shortScreen()
    await p.keyboard.press('Escape');await closed()
    await p.reload();await p.locator('#save').waitFor()
    await p.setInputFiles('#file',second);await notice('相遇记录已更新');await closed()
    await click('library')
    await p.click('[data-status=full]')
    assert.equal(await p.locator('.archiveCard').count(),1)
    await click('one')
    await click('settings')
    const download=p.waitForEvent('download')
    await click('exportProgress')
    const bytes=await readFile(await (await download).path())
    assert.equal(JSON.parse(bytes).records.length,2)
    await click('profileClose')
    // Isolated test origin only. The imported entries must not replay.
    await p.evaluate(()=>localStorage.clear())
    await p.reload();await click('settings')
    await p.setInputFiles('#jsonFile',{name:'records.json',mimeType:'application/json',buffer:bytes})
    await click('confirmImport');await closed();await click('profileClose')
    await p.setInputFiles('#file',file);await notice('相遇记录已更新');await closed()
    await p.evaluate(()=>localStorage.clear())
    await p.reload();await click('settings');await click('pref-effects');await click('profileClose')
    await p.setInputFiles('#file',file);await notice('相遇已记录');await closed()
    await click('settings');await click('pref-effects');await click('profileClose')
    await p.setInputFiles('#file',file);await notice('相遇记录已更新');await closed()
    await click('many')
    await p.locator('#summary').filter({hasText:'示例图'}).waitFor()
    const imgs=await Promise.all(bay.p.map(([hex],i)=>generate([[hex,.75],[bay.p[(i+1)%5][0],.25]])))
    await p.setInputFiles('#file',imgs.slice(0,4))
    await p.locator('#summary').filter({hasText:'4 / 5'}).waitFor()
    await closed()
    await p.setInputFiles('#file',imgs.slice(4))
    await check(bay,'五色共鸣');await card()
    await click('clear');await p.setInputFiles('#file',imgs)
    await notice('五色共鸣已记录');await closed()
    // The same version was already earned through resonance.
    await click('one')
    await p.setInputFiles('#file',second);await notice('相遇记录已更新');await closed()
    await click('library')
    await p.click('[data-status=walk]')
    assert.equal(await p.locator('.archiveCard .resonance').count(),1)
    await p.click('.archiveCard')
    assert.equal(new URL(p.url()).hash,'#op/'+bay.key)
    assert.match(await p.innerText('#versionRecord'),/五色共鸣/)
    assert.deepEqual(errors,[])
    console.log('PASS',edition,width,height,'first, repeat, version, dismissal, saved settings, import, five colours, both postcards')
  }finally{await context.close()}
}
try{
  for(const edition of ['guest','cloud']){
    for(const [w,h] of [[1440,900],[390,844],[360,640]])await run(edition,w,h)
  }
}finally{await browser.close()}
