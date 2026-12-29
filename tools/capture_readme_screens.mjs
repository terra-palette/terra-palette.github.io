// Capture language-matched README screenshots (zh-CN + en) from dist/pages/offline-gallery.
// Usage: node tools/capture_readme_screens.mjs
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const {chromium}=createRequire(new URL('../cloud/package.json',import.meta.url))('playwright-core')

const root=new URL('../',import.meta.url)
const folder=new URL('../dist/pages/offline-gallery/',import.meta.url)
const html=await readFile(new URL('index.html',folder))
const site='https://example.invalid/'
const MAX_BYTES=250*1024

async function shot(page,outPath){
  for(const quality of [88,84,80,74]){
    const buf=await page.screenshot({type:'jpeg',quality,fullPage:true})
    if(buf.length<=MAX_BYTES){
      await writeFile(outPath,buf)
      const sha=createHash('sha256').update(buf).digest('hex')
      return {bytes:buf.length,quality,sha}
    }
  }
  throw Error('Screenshot exceeded size budget: '+outPath)
}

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
    page.setDefaultTimeout(12000)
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
    const topMatch=await page.innerText('#result .opname')
    const m1=await shot(page,new URL('gallery-match.jpg',outDir))
    console.log(outSub+'/gallery-match.jpg',m1.bytes+'B','q='+m1.quality,m1.sha,'| top:',topMatch.replace(/\s+/g,' '))

    // 2. gallery-palette.jpg (#op/char_1001_amiya2_2 Guard Amiya E2)
    await page.goto(site+'#op/char_1001_amiya2_2')
    await page.waitForSelector('#detail .artBoard img')
    if(await page.locator('#closeTip').isVisible())await page.click('#closeTip')
    await page.evaluate(async()=>{
      for(const img of document.querySelectorAll('#detail img'))try{await img.decode()}catch{}
    })
    await page.waitForTimeout(150)
    const m2=await shot(page,new URL('gallery-palette.jpg',outDir))
    console.log(outSub+'/gallery-palette.jpg',m2.bytes+'B','q='+m2.quality,m2.sha)

    // 3. gallery-walk.jpg (Amiya Guard E2 Color Walk with 5 sample scenes, 3rd slot selected)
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
    console.log(outSub+'/gallery-walk.jpg',m3.bytes+'B','q='+m3.quality,m3.sha)

    await ctx.close()
  }
}finally{await browser.close()}
