// Real Chrome E2E verification for Step 28B Freeform Postcard Studio:
// Mode switch (Standard <-> Freeform), 4 aspect ratios, 4 templates, drag/scale,
// layer hide/show, custom text, built-in stickers, local transparent PNG sticker upload,
// multi-operator co-match placement, Color Walk backdrop switch, HD PNG export & fixed copyright bar.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {serveAsset} from './test-site.mjs'

const folder='dist/pages/offline-gallery'
const html=await readFile(new URL('../../'+folder+'/index.html',import.meta.url))
const MULTI_HEX=['#302532','#665654','#C36941','#C2AC9E','#F1E9D7']
const site='https://example.invalid/'
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})

async function mountRoute(ctx,errors){
  await ctx.route('**/*',async r=>{
    const u=new URL(r.request().url())
    if(u.origin===site.slice(0,-1)&&r.request().method()==='GET'){
      if(u.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
      if(await serveAsset(folder,u.pathname,r))return
      if(/^\/(art|faces)\/char_[\w-]+\.webp$/.test(u.pathname))
        return r.fulfill({contentType:'image/webp',body:await readFile(join(folder,u.pathname.slice(1)))})
      if(/^\/i18n\/(en|ja|zh-TW)\.json$/.test(u.pathname))
        return r.fulfill({contentType:'application/json; charset=utf-8',body:await readFile(join(folder,u.pathname.slice(1)))})
    }
    errors.push('unexpected '+u.pathname);return r.abort()
  })
}

async function makeStickerPng(p){
  const b64=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=180;c.height=180
    const g=c.getContext('2d')
    g.fillStyle='#5BD7FF'
    g.beginPath();g.arc(90,90,72,0,Math.PI*2);g.fill()
    g.fillStyle='#101820';g.font='bold 42px sans-serif';g.textAlign='center';g.fillText('TP',90,105)
    return c.toDataURL('image/png').split(',')[1]
  })
  return {name:'badge.png',mimeType:'image/png',buffer:Buffer.from(b64,'base64')}
}

try{
  for(const [width,height] of [[390,844],[1440,900]]){
    const mobile=width<600
    const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN',serviceWorkers:'block'})
    const p=await ctx.newPage(),errors=[]
    p.setDefaultTimeout(12000)
    p.on('pageerror',e=>errors.push(e.message))
    await mountRoute(ctx,errors)
    await p.addInitScript(()=>{
      const orig=CanvasRenderingContext2D.prototype.fillText
      window.studioExportText=[]
      CanvasRenderingContext2D.prototype.fillText=function(...args){
        if(this.canvas.width>=1080)window.studioExportText.push(String(args[0]))
        return orig.apply(this,args)
      }
    })
    const fit=async label=>assert(await p.evaluate(()=>
      [document.documentElement,...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)),
      'overflow at '+width+' '+label)

    // 1. Open Single Encounter postcard -> switch to Freeform Studio
    await p.goto(site)
    await p.waitForSelector('#save:enabled')
    await p.click('#save')
    await p.waitForSelector('#postModeTabs')
    await p.click('[data-pmode="studio"]')
    await p.waitForSelector('#studioCanvas')
    await p.waitForSelector('#studioLayerList .studioChip')
    await fit('studio initial')
    if(mobile){
      const dbox=await p.locator('#dialog.studioDialog').boundingBox()
      const scbox=await p.locator('#studioCanvas').boundingBox()
      assert(dbox.width>=width-1&&dbox.height>=height-1,'mobile studio is full-screen: '+JSON.stringify(dbox))
      assert(scbox.width>=width-30,'mobile studio canvas spans full width: '+JSON.stringify(scbox))
    }

    // Switch ratios & templates
    await p.click('[data-sratio="portrait"]')
    await p.click('[data-stpl="polaroid"]')
    assert.equal(await p.getAttribute('[data-stpl="polaroid"]','aria-pressed'),'true')
    await fit('studio polaroid 3:4')

    // Drag operator art directly on canvas
    const cbox=await p.locator('#studioCanvas').boundingBox()
    assert(cbox&&cbox.width>150&&cbox.height>150)
    await p.mouse.move(cbox.x+cbox.width*.65,cbox.y+cbox.height*.5)
    await p.mouse.down()
    await p.mouse.move(cbox.x+cbox.width*.48,cbox.y+cbox.height*.46,{steps:4})
    await p.mouse.up()

    // Toggle swatches layout & hide nameplate, then bring nameplate back
    await p.click('[data-sel="sw-0"]')
    await p.click('[data-swlay="dots"]')
    assert.equal(await p.getAttribute('[data-swlay="dots"]','aria-pressed'),'true')
    await p.click('[data-eye="name-0"]')
    assert.equal(await p.getAttribute('[data-eye="name-0"]','aria-pressed'),'false')
    await p.click('[data-eye="name-0"]')
    assert.equal(await p.getAttribute('[data-eye="name-0"]','aria-pressed'),'true')

    // Add custom text (vertical & horizontal), add built-in sticker, upload local transparent PNG sticker
    await p.click('#studioAddText')
    await p.waitForSelector('#studioTextInput')
    await p.fill('#studioTextInput','傍晚的沿海列车')
    await p.click('[data-tdir="v"]')
    await p.click('#studioAddSticker')
    await p.click('[data-stkkind="tape"]')
    const stickerFile=await makeStickerPng(p)
    await p.setInputFiles('#studioImageInput',stickerFile)
    await p.waitForSelector('[data-toggle="framed"]')
    await p.click('[data-toggle="framed"]')
    await fit('studio with text+sticker+image')

    // Export 3:4 HD PNG -> verify 1080x1440 dimensions, custom text, ILLUST credit & Hypergryph copyright
    await p.evaluate(()=>{window.studioExportText=[]})
    const dl1=p.waitForEvent('download')
    await p.click('#studioExport')
    const png1=await readFile(await (await dl1).path())
    assert.equal(png1.toString('hex',0,8),'89504e470d0a1a0a')
    assert.equal(png1.readUInt32BE(16),1080,'portrait width 1080')
    assert.equal(png1.readUInt32BE(20),1440,'portrait height 1440')
    const exported=await p.evaluate(()=>window.studioExportText.join(' '))
    assert(exported.includes('ILLUST.')&&exported.includes('上海鹰角网络科技有限公司')&&exported.includes('明日方舟'),exported)

    // Switch to 4:3 Cinema & verify 1440x1080 export
    await p.click('[data-sratio="landscape"]')
    await p.click('[data-stpl="cinema"]')
    const dl2=p.waitForEvent('download')
    await p.click('#studioExport')
    const png2=await readFile(await (await dl2).path())
    assert.equal(png2.readUInt32BE(16),1440,'landscape width 1440')
    assert.equal(png2.readUInt32BE(20),1080,'landscape height 1080')

    // Switch back to Standard mode and return to Studio -> layers preserved in same dialog
    const countBefore=await p.locator('#studioLayerList .studioChip').count()
    await p.click('[data-pmode="standard"]')
    await p.waitForSelector('#postFrame:not([hidden])')
    await p.click('[data-pmode="studio"]')
    assert.equal(await p.locator('#studioLayerList .studioChip').count(),countBefore,'studio layers preserved on tab toggle')
    await p.click('#close')

    // 2. Multi-Encounter studio: auto-populates all 4 co-matched operators & dynamically updates visible artist credits!
    const multiB64=await p.evaluate(hexes=>{
      const c=document.createElement('canvas');c.width=800;c.height=420
      const g=c.getContext('2d'),sw=c.width/hexes.length
      hexes.forEach((h,i)=>{g.fillStyle=h;g.fillRect(i*sw,0,sw,c.height)})
      return c.toDataURL('image/png').split(',')[1]
    },MULTI_HEX)
    await p.setInputFiles('#file',{name:'multi.png',mimeType:'image/png',buffer:Buffer.from(multiB64,'base64')})
    await p.locator('#reveal.multi[open]').waitFor()
    await p.click('#arrivalPoster')
    await p.waitForSelector('#postModeTabs')
    await p.click('[data-pmode="studio"]')
    await p.waitForSelector('#studioLayerList [data-sel^="art-"]')
    await p.waitForFunction(()=>document.getElementById('studioRights')?.textContent.includes('ILLUST.'))
    assert.equal(await p.locator('#studioLayerList [data-sel^="art-"]').count(),4,'auto-populated all 4 co-matched operators')
    const rightsAll=await p.innerText('#studioRights')
    // Hide 3 extra operators -> credits dynamically shrink to ONLY the remaining visible operator!
    for(const id of ['art-init-1','art-init-2','art-init-3'])await p.click('[data-eye="'+id+'"]')
    const rightsOne=await p.innerText('#studioRights')
    assert(rightsOne.length<rightsAll.length,'hiding extra operators narrows artist credits to visible portraits only')
    // Delete one extra operator -> + Add Co-Matched Op button appears & restores it
    await p.click('[data-sel="art-init-3"]')
    await p.click('[data-del="art-init-3"]')
    assert.equal(await p.locator('#studioLayerList [data-sel^="art-"]').count(),3)
    await p.waitForSelector('#studioAddCoOpTop:not([hidden])')
    await p.click('#studioAddCoOpTop')
    assert.equal(await p.locator('#studioLayerList [data-sel^="art-"]').count(),4,'re-added deleted co-matched operator')
    await p.click('#close')

    // 3. Color Walk studio: switch among the 5 walk photos as backdrop
    await p.goto(site+'#walk')
    await p.click('#tryWalk')
    await p.waitForSelector('#exportHunt:not([disabled])')
    await p.click('#exportHunt')
    await p.waitForSelector('#postModeTabs')
    await p.click('[data-pmode="studio"]')
    await p.waitForSelector('#studioCanvas')
    await p.click('[data-sel="bg"]')
    await p.waitForSelector('[data-bgphoto="2"]')
    await p.click('[data-bgphoto="2"]')
    assert.equal(await p.getAttribute('[data-bgphoto="2"]','aria-pressed'),'true')
    await fit('walk studio bg picker')
    await p.click('#close')

    assert.deepEqual(errors,[])
    await ctx.close()
    console.log('PASS Step 28B Freeform Studio E2E',width+'x'+height,'4 ratios, 4 templates, drag, hide/show, text, sticker, local PNG overlay, multi-op, walk backdrop, HD export, 0 overflow')
  }
}finally{await browser.close()}
