// Real Chrome E2E verification for Step 28:
// Postcard personalization (dark / gallery / film themes, date/note metadata, HEX toggle across single/multi/walk)
// and zero-backend Color Challenge links, 4:5 (1080x1350) invitation cards, landing modal, banner & cross-server support.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {serveAsset} from './test-site.mjs'

const folder='dist/pages/offline-gallery'
const html=await readFile(new URL('../../'+folder+'/index.html',import.meta.url))
const catalog=JSON.parse(await readFile(new URL('../../gallery/catalog.json',import.meta.url),'utf8'))
const enPack=JSON.parse(await readFile(new URL('../../gallery/i18n/en.json',import.meta.url),'utf8'))
const skinByKey=new Map(catalog.operators.flatMap(o=>o.skins.map(s=>[s.key,{op:o,skin:s}])))
const targetSkinKey=enPack.unreleasedSkins.find(k=>skinByKey.has(k))||'char_002_amiya_sale-21'
const targetEntry=skinByKey.get(targetSkinKey)||skinByKey.get('char_002_amiya_1')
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

async function makeStripes(p,palette,name){
  const b64=await p.evaluate(rows=>{
    const c=document.createElement('canvas');c.width=800;c.height=420
    const g=c.getContext('2d')
    let x=0
    for(const [hex,w] of rows){
      const n=Math.ceil(w*c.width)
      g.fillStyle=hex;g.fillRect(x,0,n,c.height);x+=n
    }
    return c.toDataURL('image/png').split(',')[1]
  },palette)
  return {name,mimeType:'image/png',buffer:Buffer.from(b64,'base64')}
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
      window.painted=[]
      CanvasRenderingContext2D.prototype.fillText=function(...args){
        if(this.canvas.width===1200||this.canvas.width===1080)window.painted.push(String(args[0]))
        return orig.apply(this,args)
      }
      window.__copied=''
      Object.defineProperty(navigator,'clipboard',{value:{async writeText(t){window.__copied=t}},configurable:true})
    })
    const fit=async label=>assert(await p.evaluate(()=>
      [document.documentElement,...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)),
      'overflow at '+width+' '+label)

    // Helper: read top-left pixel RGB from the rendered #poster preview to confirm theme background switched
    const sampleBg=()=>p.locator('#poster').evaluate(img=>{
      const c=document.createElement('canvas');c.width=8;c.height=8
      const g=c.getContext('2d');g.drawImage(img,0,0,8,8,0,0,8,8)
      return [...g.getImageData(2,2,1,1).data.slice(0,3)]
    })

    // 1. Single postcard: 3 themes (dark / gallery / film) + date/note + HEX toggle
    await p.goto(site)
    await p.waitForSelector('#save:enabled')
    await fit('home with challenge button')
    await p.click('#save')
    await p.waitForSelector('#download[href]')
    const darkBg=await sampleBg()
    assert(darkBg[0]<40 && darkBg[1]<40 && darkBg[2]<45,'dark theme background '+darkBg)

    // Switch to Gallery Paper theme & customize date + note
    await p.evaluate(()=>{window.painted=[]})
    await p.click('[data-ptheme="gallery"]')
    await p.waitForFunction(()=>document.getElementById('download')?.getAttribute('download')?.includes('美术馆白卡'))
    const galleryBg=await sampleBg()
    assert(galleryBg[0]>225 && galleryBg[1]>220 && galleryBg[2]>210,'gallery light paper background '+galleryBg)

    await p.click('#postMetaToggle')
    await p.evaluate(()=>{window.painted=[]})
    await p.click('#postToday')
    await p.waitForSelector('#download[href]')
    await p.evaluate(()=>{window.painted=[]})
    await p.fill('#postMemo','傍晚 · 湘南海岸')
    await p.waitForFunction(()=>window.painted.some(t=>t.includes('傍晚 · 湘南海岸')))
    await p.waitForSelector('#download[href]')
    await fit('postcard gallery + meta')

    // Toggle HEX off -> verify #RRGGBB labels disappear from swatches
    await p.evaluate(()=>{window.painted=[]})
    await p.uncheck('#postHexToggle')
    await p.waitForSelector('#download[href]')
    const noHexText=await p.evaluate(()=>window.painted.slice())
    assert(!noHexText.some(t=>/^#[0-9A-F]{6}$/.test(t)),'swatch HEX labels hidden when unchecked')

    // Switch to Film Border theme and verify download PNG width 1200
    await p.click('[data-ptheme="film"]')
    await p.waitForFunction(()=>document.getElementById('download')?.getAttribute('download')?.includes('留白胶片'))
    const filmBg=await sampleBg()
    assert(filmBg[0]>235 && filmBg[1]>235 && filmBg[2]>230,'film print paper background '+filmBg)
    const dlFilm=p.waitForEvent('download')
    await p.click('#download')
    const filmPng=await readFile(await (await dlFilm).path())
    assert.equal(filmPng.readUInt32BE(16),1200)

    // Reset metadata + return to dark
    await p.click('#postClearMeta')
    await p.waitForSelector('#download[href]')
    await p.click('[data-ptheme="dark"]')
    await p.waitForSelector('#download[href]')
    await p.click('#close')

    // 1b. Settings default postcard theme: select Gallery Paper in Settings -> persists across reload & pre-selects on open,
    // while per-card switching in the postcard dialog overrides only that card without altering Settings default.
    await p.click('#settings')
    await p.waitForSelector('#posterThemeMode')
    await fit('settings with default postcard theme')
    await p.click('[data-poster-theme="gallery"]')
    assert.equal(await p.getAttribute('[data-poster-theme="gallery"]','aria-pressed'),'true')
    await p.click('#profileClose')
    await p.reload()
    await p.waitForSelector('#save:enabled')
    await p.click('#save')
    await p.waitForSelector('#download[href]')
    assert.equal(await p.getAttribute('[data-ptheme="gallery"]','aria-pressed'),'true','postcard opens with Settings default gallery')
    await p.click('[data-ptheme="film"]')
    await p.waitForFunction(()=>document.getElementById('download')?.getAttribute('download')?.includes('留白胶片'))
    await p.click('#close')
    // Re-open postcard -> still starts on Settings default (gallery), then restore default back to dark
    await p.click('#save')
    await p.waitForSelector('#download[href]')
    assert.equal(await p.getAttribute('[data-ptheme="gallery"]','aria-pressed'),'true','re-open honors Settings default')
    await p.click('#close')
    await p.click('#settings')
    await p.click('[data-poster-theme="dark"]')
    await p.click('#profileClose')

    // 2. Multi-encounter postcard with gallery theme
    const multiFile=await makeStripes(p,MULTI_HEX.map(h=>[h,.2]),'multi.png')
    await p.setInputFiles('#file',multiFile)
    await p.locator('#reveal.multi[open]').waitFor()
    await p.click('#arrivalPoster')
    await p.waitForSelector('#download[href]')
    await p.click('[data-ptheme="gallery"]')
    await p.waitForFunction(()=>document.getElementById('download')?.getAttribute('download')?.includes('美术馆白卡'))
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalWidth),1200)
    await fit('multi postcard gallery')
    await p.click('#close')

    // 3. Color Challenge share modal from Detail page: copy link + 4:5 (1080x1350) card in dark & gallery
    await p.goto(site+'#op/'+targetEntry.skin.key)
    await p.waitForSelector('#pickChallenge')
    await fit('detail with challenge button')
    await p.click('#pickChallenge')
    await p.waitForSelector('#download[href]')
    assert.equal(await p.inputValue('#challengeUrlInput'),site+'#challenge/'+targetEntry.skin.key)
    await p.click('#copyChallengeUrl')
    assert.equal(await p.evaluate(()=>window.__copied),site+'#challenge/'+targetEntry.skin.key)
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalWidth),1080,'challenge card width 1080')
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalHeight),1350,'challenge card height 1350')
    await fit('challenge share dark')
    await p.click('[data-ctheme="gallery"]')
    await p.waitForFunction(()=>document.getElementById('download')?.getAttribute('download')?.includes('美术馆白卡'))
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalWidth),1080)
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalHeight),1350)
    const dlChallenge=p.waitForEvent('download')
    await p.click('#download')
    const chPng=await readFile(await (await dlChallenge).path())
    assert.equal(chPng.readUInt32BE(16),1080)
    assert.equal(chPng.readUInt32BE(20),1350)
    await p.click('#close')

    // Color Walk challenge button entry
    await p.goto(site+'#walk')
    await p.waitForSelector('#walkChallenge')
    await fit('walk with challenge button')
    await p.click('#walkChallenge')
    await p.waitForSelector('#challengeUrlInput')
    await p.click('#close')

    assert.deepEqual(errors,[])
    await ctx.close()
    console.log('PASS Step 28 postcard & challenge share E2E',width+'x'+height,'3 themes, meta, HEX toggle, 4:5 challenge card, 0 overflow')
  }

  // 4. Static #challenge/<skinKey> landing flow in English mode (including CN-only unreleased skin!) + invalid key guard
  {
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'en-US',serviceWorkers:'block'})
    const p=await ctx.newPage(),errors=[]
    p.setDefaultTimeout(12000)
    p.on('pageerror',e=>errors.push(e.message))
    await mountRoute(ctx,errors)

    const enDone=p.waitForResponse(r=>r.url().endsWith('/i18n/en.json'))
    await p.goto(site+'#challenge/'+targetEntry.skin.key)
    await enDone
    await p.waitForSelector('#acceptChallengeSingle')
    await p.waitForFunction(()=>document.getElementById('modalTitle')?.textContent?.includes('Color Challenge'))
    // Must stay open after sample finishes decoding, and show unreleased notice for CN-only skin!
    await p.waitForTimeout(250)
    assert.equal(await p.locator('#dialog.challengeLanding[open]').count(),1,'challenge landing stays open')
    if(enPack.unreleasedSkins.includes(targetEntry.skin.key)){
      assert.equal(await p.locator('.challengeServerNote').isVisible(),true,'shows unreleased-server notice')
    }
    assert(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)),'overflow in challenge landing')

    // Accept single-photo challenge -> banner appears, hash cleans to #encounter, matching photo clears challenge!
    await p.click('#acceptChallengeSingle')
    await p.locator('#dialog[open]').waitFor({state:'detached'})
    await p.waitForFunction(()=>location.hash==='#encounter')
    assert.equal(new URL(p.url()).hash,'#encounter')
    await p.waitForSelector('#challengeBanner:not([hidden])')
    const winFile=await makeStripes(p,targetEntry.skin.p,'win-challenge.png')
    await p.setInputFiles('#file',winFile)
    await p.waitForFunction(()=>document.getElementById('challengeBanner')?.classList.contains('won'))
    assert.match(await p.innerText('#challengeBanner'),/Challenge cleared!/)
    if(await p.locator('#reveal[open]').count())await p.keyboard.press('Escape')

    // Accept Color Walk challenge directly via hash
    await p.goto(site+'#challenge/char_002_amiya_1')
    await p.waitForSelector('#acceptChallengeWalk')
    await p.click('#acceptChallengeWalk')
    await p.waitForSelector('#tiles .tile')
    assert.equal(new URL(p.url()).hash,'#walk')
    assert.equal(await p.getAttribute('#target [data-credit]','data-credit'),'char_002_amiya_1')

    // Invalid / tampered challenge key must safely fall back to home with zero errors and no modal
    await p.goto(site+'#challenge/bad_key%3Fxss=1')
    await p.waitForSelector('#save:enabled')
    assert.equal(await p.locator('#dialog[open]').count(),0,'invalid challenge key opens no modal')

    assert.deepEqual(errors,[])
    await ctx.close()
    console.log('PASS Step 28 static #challenge/<key> landing (EN + unreleased CN skin win + Color Walk + invalid guard)')
  }
}finally{await browser.close()}
