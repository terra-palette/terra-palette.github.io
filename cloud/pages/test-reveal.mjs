import vm from 'node:vm'
import {serve} from './test-site.mjs'
// Exercise the local preview and the Cloudflare build. No real sessions, uploads or network.
import {chromium} from 'playwright-core'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const read=file=>readFile(new URL('../../'+file,import.meta.url),'utf8')
const data=JSON.parse((await read('docs/catalog.js')).split('const OPERATORS = ')[1])
const [bay,sunset]=data.find(o=>o.id==='demo_01').skins
const plan=vm.runInNewContext(await read('docs/poster.js')+'\nphotoLayout')
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
const site='https://example.invalid/'
async function run(edition,width,height){
  const mobile=width<600, reduced=width===360
  const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',isMobile:mobile,hasTouch:mobile,
    reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'})
  const p=await context.newPage(), errors=[]
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>errors.push(e.message))
  await serve(context,edition,errors)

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
    await p.reload();await click('settings');await p.click('[data-reveal-mode="off"]');await click('profileClose')
    await p.setInputFiles('#file',file);await notice('相遇已记录');await closed()
    await click('settings');await p.click('[data-reveal-mode="first"]');await click('profileClose')
    await p.setInputFiles('#file',file);await notice('相遇记录已更新');await closed()
    // 3-way reveal "always" mode: repeat encounter opens reveal card with "记录更新 / RECORD UPDATED".
    await click('settings');await p.click('[data-reveal-mode="always"]');await click('profileClose')
    await p.setInputFiles('#file',file);await check(sunset,'高度契合')
    assert.match(await p.innerText('#reveal .arrival-kicker'),/记录更新[\s\S]*RECORD UPDATED/)
    await p.keyboard.press('Escape');await closed()
    await click('settings');await p.click('[data-reveal-mode="first"]');await click('profileClose')
    await click('many')
    await click('tryWalk')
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
// Distinct corner colours verify the decoded PNG as well as the geometry.
// Read only the synthetic fixture and the public application under test.
async function mobileCards(edition,width,height){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600,locale:'zh-CN',serviceWorkers:'block'})
  const errors=[]
  await serve(ctx,edition,errors)
  const p=await ctx.newPage()
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>errors.push(e.message))
  const click=s=>p.locator(s).click()
  const fits=async()=>assert(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)))
  const download=async()=>{
    await p.waitForSelector('#download[href]')
    const pending=p.waitForEvent('download')
    await click('#download')
    const file=await pending
    const png=await readFile(await file.path())
    assert.equal(png.readUInt32BE(16),1200)
    assert(png.readUInt32BE(20)<6500)
    await fits()
    return file.suggestedFilename()
  }
  try{
    await p.goto(site)
    await p.waitForSelector('#save:enabled')
    await fits()
    const items=await p.evaluate(()=>{
      const ratios=[[16,9],[4,3],[1,1],[3,4],[9,16]]
      return ratios.map(([a,b],i)=>{
        const c=document.createElement('canvas'),g=c.getContext('2d')
        const w=c.width=a*48*Math.ceil(8/a),h=c.height=b*w/a
        g.fillStyle=['#2D3045','#AE555F','#3478AF','#E59D48','#FAEDD4'][i]
        g.fillRect(0,0,w,h)
        for(const [j,color] of ['#ff0000','#00ff00','#0000ff','#ffff00'].entries()){
          g.fillStyle=color;g.fillRect(j%2*.9*w,(j>>1)*.9*h,.1*w,.1*h)
        }
        return c.toDataURL().split(',')[1]
      })
    })
    const files=items.map((s,i)=>({name:i+'.png',mimeType:'image/png',buffer:Buffer.from(s,'base64')}))
    await click('#settings');await click('[data-reveal-mode="off"]');await click('#profileClose')
    for(let i=0;i<files.length;i++){
      await p.setInputFiles('#file',files[i])
      await p.locator('#ratio').filter({hasText:['16:9','4:3','1:1','3:4','9:16'][i]}).waitFor()
      await fits()
      assert(await p.evaluate(()=>{
        const img=document.getElementById('photo'),box=document.getElementById('pins').getBoundingClientRect()
        const k=Math.min(img.clientWidth/img.naturalWidth,img.clientHeight/img.naturalHeight)
        return Math.abs(box.width-k*img.naturalWidth)<1&&Math.abs(box.height-k*img.naturalHeight)<1
      }))
    }
    await p.locator('#picture').click({position:{x:8,y:8}});await p.waitForSelector('.enlarged img');await click('#close')
    const stored=await p.evaluate(()=>localStorage.getItem('terra.v1.demo.guest'))
    const swatches=()=>p.locator('#picked button').allTextContents()
    const before=await swatches(),names=new Set()
    for(let i=0;i<3;i++){
      await p.locator('.rank').nth(i).click()
      assert.deepEqual(await swatches(),before)
      const name=await p.innerText('#result h2')
      await click('#picked [data-pair="0"]')
      const cells=await p.locator('.colourDetail strong').allTextContents()
      assert.deepEqual(cells,[before[0],await p.innerText('#result [data-pair="0"]')])
      await click('#fullCompare')
      assert.deepEqual(await p.locator('.chosen button').allTextContents(),cells)
      await click('#close')
      await click('#save')
      const file=await download()
      assert(file.includes(name));names.add(file)
      await click('#close')
    }
    assert.equal(names.size,3)
    await click('#result .artOpen')
    await click('#body [data-outfit]')
    await click('.choices [aria-pressed=false]')
    const outfit=await p.innerText('.choices [aria-pressed=true] b')
    await click('#useMatch')
    assert.equal(await p.innerText('#result .opname b'),outfit)
    assert.equal(await p.evaluate(()=>localStorage.getItem('terra.v1.demo.guest')),stored)
    await click('#seek')
    await click('[data-slot="3"]')
    assert.equal(await p.innerText('#guidance [data-hex]'),await p.innerText('[data-slot="3"] .sampleColor'))
    // Observe the importer synchronously, before even a fast decode can finish.
    await p.locator('#file').evaluate(input=>{
      input.addEventListener('change',()=>{
        const demo=document.getElementById('tryWalk')
        input.dataset.demoLocked=String(demo.disabled)
        demo.click()
      },{once:true})
    })
    await p.setInputFiles('#file',files.slice(0,4))
    assert.equal(await p.getAttribute('#file','data-demo-locked'),'true')
    await p.locator('#summary').filter({hasText:'已配图 4 / 5'}).waitFor()
    assert(await p.locator('#exportHunt').isDisabled())
    await p.setInputFiles('#file',files.slice(4))
    await p.waitForSelector('#exportHunt:enabled')
    assert.match(await p.innerText('#summary'),/达标 [0-4] \/ 5/)
    await click('[data-slot="1"]');await click('#inspectPhoto');await click('#close')
    const inputs=await p.locator('.tilephoto img').evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{
      await img.decode();return {w:img.naturalWidth,h:img.naturalHeight}
    })))
    const targets=await p.locator('.tile .sampleColor').allTextContents()
    const inspect=async(mode,hero)=>{
      const {boxes,strip}=plan(inputs,mode,hero)
      const file=await download()
      const checks=await p.locator('#poster').evaluate((img,{boxes,strip,targets})=>{
        const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true})
        c.width=img.naturalWidth;c.height=img.naturalHeight;g.drawImage(img,0,0)
        const rgb=(x,y)=>Array.from(g.getImageData(x,y,1,1).data).slice(0,3)
        return boxes.every(({x,y,w,h,slot})=>{
          const bar=rgb(x+w/2,y+h+strip/2)
          const expected=targets[slot].slice(1).match(/../g).map(n=>parseInt(n,16))
          if(bar.some((v,j)=>Math.abs(v-expected[j])>1))return false
          return [[255,0,0],[0,255,0],[0,0,255],[255,255,0]].every((corner,j)=>
            rgb(x+w*(j%2?.95:.05),y+h*(j>1?.95:.05)).every((v,k)=>Math.abs(v-corner[k])<32))
        })
      },{boxes,strip,targets})
      assert(checks,'Cropped image or detached colour strip in '+file)
      return file
    }
    await click('#exportHunt')
    assert.match(await inspect('auto',0),/自适应拼图/)
    await click('#layoutToggle');await click('[data-layout="hero"]')
    await click('[data-hero="2"]')
    assert.match(await inspect('hero',2),/突出主图-3/)
    await click('[data-layout="long"]')
    assert.match(await inspect('long',0),/大图长卡/)
    await click('#zoomCard')
    assert(await p.locator('#postFrame').evaluate(e=>e.scrollHeight>e.clientHeight))
    await p.evaluate(()=>{for(const m of ['hero','long','auto'])document.querySelector('[data-layout="'+m+'"]').click()})
    await p.waitForSelector('#download[href]')
    assert.match(await p.getAttribute('#download','download'),/自适应拼图/)
    await click('#close')
    assert.deepEqual(errors,[])
    console.log('PASS',edition,width,height,'ratios, candidates, outfits, linked colours, PNG corners, target strips and layout races')
  }finally{await ctx.close()}
}
try{
  for(const edition of ['local','cloud']){
    for(const [w,h] of [[320,568],[390,844],[1440,900]])await mobileCards(edition,w,h)
    for(const [w,h] of [[1440,900],[390,844],[360,640]])await run(edition,w,h)
  }
}finally{await browser.close()}
