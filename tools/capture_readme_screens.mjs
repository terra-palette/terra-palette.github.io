// Capture language-matched README screenshots (zh-CN + en) from dist/pages/offline-gallery.
// Produces 7 showcases per language (14 JPEGs total, each <= 245 KB) and prints SHA-256 digests.
// Usage: node tools/capture_readme_screens.mjs
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const {chromium}=createRequire(new URL('../cloud/package.json',import.meta.url))('playwright-core')

const root=new URL('../',import.meta.url)
const folder=new URL('../dist/pages/offline-gallery/',import.meta.url)
const html=await readFile(new URL('index.html',folder))
// Intercepted 100% locally (zero live network requests); using the canonical hostname ensures
// Challenge Invitation Cards display the real public link format.
const site='https://terra-palette.pages.dev/'
const MAX_BYTES=245*1024
const MULTI_HEX=['#302532','#665654','#C36941','#C2AC9E','#F1E9D7']
const POCKET_KEY='char_1001_amiya2_2'

async function saveJpegUnderBudget(page,outPath,captureFn){
  for(const quality of [86,82,78,72,66]){
    const buf=await captureFn(quality)
    if(buf.length<=MAX_BYTES){
      await writeFile(outPath,buf)
      const sha=createHash('sha256').update(buf).digest('hex')
      return {bytes:buf.length,quality,sha}
    }
  }
  throw Error('Screenshot exceeded size budget: '+outPath)
}

async function shot(page,outPath,fullPage=true){
  return saveJpegUnderBudget(page,outPath,q=>page.screenshot({type:'jpeg',quality:q,fullPage}))
}

async function downloadBytes(page,selector){
  const dl=page.waitForEvent('download')
  await page.click(selector)
  return await readFile(await (await dl).path())
}

// Compose 2 PNG buffers side-by-side onto a crisp dark showcase canvas and encode JPEG under MAX_BYTES.
async function composePairJpeg(page,leftPng,rightPng,outPath,bg='#0e141b'){
  const l64='data:image/png;base64,'+leftPng.toString('base64')
  const r64='data:image/png;base64,'+rightPng.toString('base64')
  return saveJpegUnderBudget(page,outPath,async q=>{
    const b64=await page.evaluate(async([aSrc,bSrc,bgColor,qual])=>{
      const load=src=>new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=rej;im.src=src})
      const [a,b]=await Promise.all([load(aSrc),load(bSrc)])
      const targetH=780,pad=24,gap=22
      const aw=Math.round(a.naturalWidth*targetH/a.naturalHeight)
      const bw=Math.round(b.naturalWidth*targetH/b.naturalHeight)
      const c=document.createElement('canvas')
      c.width=pad*2+aw+gap+bw;c.height=pad*2+targetH
      const g=c.getContext('2d')
      g.imageSmoothingQuality='high'
      g.fillStyle=bgColor;g.fillRect(0,0,c.width,c.height)
      g.shadowColor='rgba(0,0,0,0.42)';g.shadowBlur=18;g.shadowOffsetY=6
      g.drawImage(a,pad,pad,aw,targetH)
      g.drawImage(b,pad+aw+gap,pad,bw,targetH)
      g.shadowColor='transparent'
      g.strokeStyle='rgba(255,255,255,0.14)';g.lineWidth=1.5
      g.strokeRect(pad+.75,pad+.75,aw-1.5,targetH-1.5)
      g.strokeRect(pad+aw+gap+.75,pad+.75,bw-1.5,targetH-1.5)
      return c.toDataURL('image/jpeg',qual/100).split(',')[1]
    },[l64,r64,bg,q])
    return Buffer.from(b64,'base64')
  })
}

async function mountOffline(ctx){
  await ctx.route('**/*',async r=>{
    const u=new URL(r.request().url())
    if(u.origin===site.slice(0,-1)&&r.request().method()==='GET'){
      if(u.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
      if(/^\/(art|faces)\/char_[\w-]+\.webp$/.test(u.pathname))
        return r.fulfill({contentType:'image/webp',body:await readFile(new URL(u.pathname.slice(1),folder))})
      if(/^\/i18n\/(en|ja|zh-TW)\.json$/.test(u.pathname))
        return r.fulfill({contentType:'application/json; charset=utf-8',body:await readFile(new URL(u.pathname.slice(1),folder))})
    }
    return r.abort()
  })
}

const manifest={}
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
try{
  for(const [lang,locale,outSub] of [
    ['zh-CN','zh-CN','guide/screens'],
    ['en','en-US','guide/screens/en']
  ]){
    const outDir=new URL(outSub+'/',root)
    await mkdir(outDir,{recursive:true})
    const ctx=await browser.newContext({
      viewport:{width:1336,height:880},
      deviceScaleFactor:1,
      locale,
      reducedMotion:'reduce',
      serviceWorkers:'block'
    })
    const page=await ctx.newPage()
    page.setDefaultTimeout(15000)
    await mountOffline(ctx)

    // 1. gallery-match.jpg (#encounter with default dusk coastal train sample)
    const waitI18n=lang!=='zh-CN'?page.waitForResponse(r=>r.url().endsWith('/i18n/'+lang+'.json')):Promise.resolve()
    await page.goto(site)
    await waitI18n
    await page.waitForSelector('#save:enabled')
    if(await page.locator('#closeTip').isVisible())await page.click('#closeTip')
    await page.evaluate(async()=>{
      for(const img of document.querySelectorAll('img'))if(img.complete&&img.naturalWidth)try{await img.decode()}catch{}
    })
    await page.waitForTimeout(150)
    const m1=await shot(page,new URL('gallery-match.jpg',outDir))
    manifest[outSub+'/gallery-match.jpg']=m1.sha
    console.log(outSub+'/gallery-match.jpg',m1.bytes+'B','q='+m1.quality,m1.sha)

    // 2. gallery-studio.jpg (Freeform Postcard Studio desktop workbench with 3:4 Polaroid, text, washi tape & dot swatches)
    await page.click('#save')
    await page.waitForSelector('#postModeTabs')
    await page.click('[data-pmode="studio"]')
    await page.waitForSelector('#studioCanvas')
    await page.click('[data-sratio="portrait"]')
    await page.click('[data-stpl="polaroid"]')
    await page.click('[data-sel="sw-0"]')
    await page.click('[data-swlay="dots"]')
    await page.click('#studioAddText')
    await page.fill('#studioTextInput',lang==='en'?'Coastal Sunset':'落日沿海列车')
    if(lang==='zh-CN'){
      await page.click('[data-tdir="v"]')
    }
    await page.click('[data-tbg="paper"]')
    await page.click('[data-scolor="#151C24"]')
    await page.click('#studioAddSticker')
    await page.click('[data-stkkind="tape"]')
    await page.waitForTimeout(200)
    const mStudio=await shot(page,new URL('gallery-studio.jpg',outDir),false)
    manifest[outSub+'/gallery-studio.jpg']=mStudio.sha
    console.log(outSub+'/gallery-studio.jpg',mStudio.bytes+'B','q='+mStudio.quality,mStudio.sha)
    await page.click('#close')

    // 3. gallery-multi.jpg (Real 4-operator Multi-Encounter 2x2 centered swipeable reveal)
    const multiB64=await page.evaluate(hexes=>{
      const c=document.createElement('canvas');c.width=800;c.height=420
      const g=c.getContext('2d'),sw=c.width/hexes.length
      hexes.forEach((h,i)=>{g.fillStyle=h;g.fillRect(i*sw,0,sw,c.height)})
      return c.toDataURL('image/png').split(',')[1]
    },MULTI_HEX)
    await page.setInputFiles('#file',{name:'sunset-multi.png',mimeType:'image/png',buffer:Buffer.from(multiB64,'base64')})
    await page.locator('#reveal.multi[open]').waitFor()
    await page.evaluate(async()=>{
      for(const img of document.querySelectorAll('#reveal img'))if(img.complete&&img.naturalWidth)try{await img.decode()}catch{}
    })
    await page.waitForTimeout(200)
    const mMulti=await shot(page,new URL('gallery-multi.jpg',outDir),false)
    manifest[outSub+'/gallery-multi.jpg']=mMulti.sha
    console.log(outSub+'/gallery-multi.jpg',mMulti.bytes+'B','q='+mMulti.quality,mMulti.sha)
    await page.click('#arrivalContinue')
    await page.locator('#reveal[open]').waitFor({state:'detached'})

    // 4. gallery-palette.jpg (#op/char_1001_amiya2_2 Guard Amiya E2 detail)
    await page.goto(site+'#op/'+POCKET_KEY)
    await page.waitForSelector('#detail .artBoard img')
    if(await page.locator('#closeTip').isVisible())await page.click('#closeTip')
    await page.evaluate(async()=>{
      for(const img of document.querySelectorAll('#detail img'))try{await img.decode()}catch{}
    })
    await page.waitForTimeout(150)
    const m2=await shot(page,new URL('gallery-palette.jpg',outDir))
    manifest[outSub+'/gallery-palette.jpg']=m2.sha
    console.log(outSub+'/gallery-palette.jpg',m2.bytes+'B','q='+m2.quality,m2.sha)

    // 5. gallery-pocket.jpg (Side-by-side 9:16 Illustrated + Minimal Swatches Pocket Cards)
    await page.click('#pickPocket')
    await page.waitForSelector('#download[href]')
    const artPocketPng=await downloadBytes(page,'#download')
    await page.click('[data-pstyle="minimal"]')
    await page.waitForFunction(()=>document.getElementById('download')?.hasAttribute('href') &&
      document.querySelector('[data-pstyle="minimal"]')?.getAttribute('aria-pressed')==='true')
    await page.waitForTimeout(150)
    const minPocketPng=await downloadBytes(page,'#download')
    await page.click('#close')
    const mPocket=await composePairJpeg(page,artPocketPng,minPocketPng,new URL('gallery-pocket.jpg',outDir))
    manifest[outSub+'/gallery-pocket.jpg']=mPocket.sha
    console.log(outSub+'/gallery-pocket.jpg',mPocket.bytes+'B','q='+mPocket.quality,mPocket.sha)

    // 6. gallery-challenge.jpg (Side-by-side 4:5 Challenge Invitation Card + Mobile Challenge Landing Modal)
    await page.click('#pickChallenge')
    await page.waitForSelector('#download[href]')
    await page.click('[data-ctheme="gallery"]')
    await page.waitForFunction(()=>document.getElementById('download')?.hasAttribute('href') &&
      document.querySelector('[data-ctheme="gallery"]')?.getAttribute('aria-pressed')==='true')
    await page.waitForTimeout(150)
    const chCardPng=await downloadBytes(page,'#download')
    await page.click('#close')
    // Capture mobile challenge landing modal in the exact same language
    const mctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale,reducedMotion:'reduce',serviceWorkers:'block'})
    const mp=await mctx.newPage()
    mp.setDefaultTimeout(15000)
    await mountOffline(mctx)
    const mI18n=lang!=='zh-CN'?mp.waitForResponse(r=>r.url().endsWith('/i18n/'+lang+'.json')):Promise.resolve()
    await mp.goto(site+'#challenge/'+POCKET_KEY)
    await mI18n
    await mp.waitForSelector('#acceptChallengeSingle')
    await mp.evaluate(async()=>{
      for(const img of document.querySelectorAll('#dialog img'))if(img.complete&&img.naturalWidth)try{await img.decode()}catch{}
    })
    await mp.waitForTimeout(200)
    const chMobilePng=await mp.screenshot({type:'png'})
    await mctx.close()
    const mCh=await composePairJpeg(page,chCardPng,chMobilePng,new URL('gallery-challenge.jpg',outDir))
    manifest[outSub+'/gallery-challenge.jpg']=mCh.sha
    console.log(outSub+'/gallery-challenge.jpg',mCh.bytes+'B','q='+mCh.quality,mCh.sha)

    // 7. gallery-walk.jpg (Amiya Guard E2 Color Walk with 5 sample scenes, 3rd slot selected)
    await page.click('#pickWalk')
    await page.waitForSelector('#tryWalk')
    await page.click('#tryWalk')
    await page.waitForSelector('#exportHunt:enabled')
    await page.click('#tiles [data-slot="2"]')
    await page.waitForSelector('#inspectPhoto img')
    await page.evaluate(async()=>{
      for(const img of document.querySelectorAll('#hunt img'))try{await img.decode()}catch{}
    })
    await page.waitForTimeout(150)
    const m3=await shot(page,new URL('gallery-walk.jpg',outDir))
    manifest[outSub+'/gallery-walk.jpg']=m3.sha
    console.log(outSub+'/gallery-walk.jpg',m3.bytes+'B','q='+m3.quality,m3.sha)

    await ctx.close()
  }
  console.log('\nREADME_SCREENSHOTS JSON:')
  console.log(JSON.stringify(manifest,null,4))
}finally{await browser.close()}
