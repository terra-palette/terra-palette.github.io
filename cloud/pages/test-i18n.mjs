// Real Chrome E2E verification for Step 25 4-language UI, lazy-loaded name tables,
// cross-language search, photo preservation across switches, overflow checks, and localized postcards.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {serveAsset} from './test-site.mjs'

const folder='dist/pages/offline-gallery'
const html=await readFile(new URL('../../'+folder+'/index.html',import.meta.url))
const catalog=JSON.parse(await readFile(new URL('../../gallery/catalog.json',import.meta.url),'utf8'))
const enPack=JSON.parse(await readFile(new URL('../../gallery/i18n/en.json',import.meta.url),'utf8'))
const jaPack=JSON.parse(await readFile(new URL('../../gallery/i18n/ja.json',import.meta.url),'utf8'))
const totalOps=catalog.operators.length
const enLiveOps=totalOps-enPack.unreleasedOps.length
const jaLiveOps=totalOps-jaPack.unreleasedOps.length
const skinByKey=new Map(catalog.operators.flatMap(o=>o.skins.map(s=>[s.key,{op:o,skin:s}])))
const sampleEnHiddenSkin=enPack.unreleasedSkins.map(k=>skinByKey.get(k)).find(x=>x&&x.skin.type==='时装')
const sampleJaHiddenSkin=jaPack.unreleasedSkins.map(k=>skinByKey.get(k)).find(x=>x&&x.skin.type==='时装')
const MULTI_HEX=['#302532','#665654','#C36941','#C2AC9E','#F1E9D7']
const site='https://example.invalid/'
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})

async function mountRoute(ctx,i18nCalls,errors){
  await ctx.route('**/*',async r=>{
    const u=new URL(r.request().url())
    if(u.origin===site.slice(0,-1)&&r.request().method()==='GET'){
      if(u.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
      if(await serveAsset(folder,u.pathname,r))return
      if(/^\/(art|faces)\/char_[\w-]+\.webp$/.test(u.pathname))
        return r.fulfill({contentType:'image/webp',body:await readFile(join(folder,u.pathname.slice(1)))})
      if(/^\/i18n\/(en|ja|zh-TW)\.json$/.test(u.pathname)){
        i18nCalls.push(u.pathname)
        return r.fulfill({contentType:'application/json; charset=utf-8',body:await readFile(join(folder,u.pathname.slice(1)))})
      }
    }
    errors.push('unexpected '+u.pathname);return r.abort()
  })
}

try{
  // 1. Browser navigator.languages auto-detection on first visit.
  for(const [locale,expectedLang,expectedHeading] of [
    ['en-US','en','Which operator matches this photo?'],
    ['ja-JP','ja','この写真は、どのオペレーターの色？'],
    ['zh-TW','zh-TW','這張照片，像哪位幹員？']
  ]){
    const ctx=await browser.newContext({viewport:{width:1280,height:800},locale,serviceWorkers:'block'})
    const p=await ctx.newPage(),calls=[],errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await mountRoute(ctx,calls,errors)
    const i18nDone=p.waitForResponse(r=>r.url().endsWith('/i18n/'+expectedLang+'.json'))
    await p.goto(site)
    await i18nDone
    await p.waitForSelector('#save:enabled')
    await p.waitForFunction(h=>document.getElementById('title')?.textContent===h,expectedHeading)
    assert.equal(await p.evaluate(()=>document.documentElement.lang),expectedLang)
    assert(calls.includes('/i18n/'+expectedLang+'.json'),'auto-loaded '+expectedLang)
    assert.deepEqual(errors,[])
    await ctx.close()
  }
  console.log('PASS browser auto-detection (en-US, ja-JP, zh-TW)')

  // 2. Full interactive flow at mobile (390x844) and desktop (1440x900).
  for(const [width,height] of [[390,844],[1440,900]]){
    const mobile=width<600
    const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'zh-CN',serviceWorkers:'block'})
    const p=await ctx.newPage(),i18nCalls=[],errors=[]
    p.setDefaultTimeout(12000)
    p.on('pageerror',e=>errors.push(e.message))
    await mountRoute(ctx,i18nCalls,errors)
    await p.addInitScript(()=>{
      const orig=CanvasRenderingContext2D.prototype.fillText
      window.painted=[]
      CanvasRenderingContext2D.prototype.fillText=function(...args){
        if(this.canvas.width===1200)window.painted.push(args[0])
        return orig.apply(this,args)
      }
    })
    const fit=async label=>assert(await p.evaluate(()=>
      [document.documentElement,...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)),
      'horizontal overflow at '+width+' '+label)

    // zh-CN baseline: ZERO /i18n/*.json fetches!
    await p.goto(site)
    await p.waitForSelector('#save:enabled')
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'zh-CN')
    assert.equal(i18nCalls.length,0,'zh-CN must not fetch any i18n JSON')
    await fit('zh-CN home')

    // Upload a real multi-encounter photo BEFORE switching language.
    const base64=await p.evaluate(hexes=>{
      const c=document.createElement('canvas');c.width=800;c.height=420
      const g=c.getContext('2d'),sw=c.width/hexes.length
      hexes.forEach((hex,i)=>{g.fillStyle=hex;g.fillRect(i*sw,0,sw,c.height)})
      return c.toDataURL().split(',')[1]
    },MULTI_HEX)
    await p.setInputFiles('#file',{name:'sunset.png',mimeType:'image/png',buffer:Buffer.from(base64,'base64')})
    await p.locator('#reveal.multi[open]').waitFor()
    await p.click('#arrivalContinue')
    await p.locator('#reveal[open]').waitFor({state:'detached'})
    assert.equal(await p.locator('#single.example').count(),0)

    // Switch to English via top-bar switcher -> lazy load en.json once, keep uploaded photo!
    await p.click('#langBtn')
    const enWait=p.waitForResponse(r=>r.url().endsWith('/i18n/en.json'))
    await p.click('#langMenu [data-lang="en"]')
    await enWait
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'en')
    assert.equal(await p.evaluate(()=>localStorage.getItem('terra.lang.v1')),'en')
    assert.equal(await p.locator('#single.example').count(),0,'uploaded photo preserved')
    assert.match(await p.innerText('#response'),/Multiple Encounters recorded/)
    await fit('en encounter')

    // Generate EN group postcard & verify 1200px PNG + English headers & copyright.
    await p.evaluate(()=>{window.painted=[]})
    await p.click('#save')
    await p.waitForSelector('#postScope')
    await p.click('[data-scope="multi"]')
    await p.waitForSelector('#download[href]')
    assert.equal(await p.locator('#poster').evaluate(e=>e.naturalWidth),1200)
    const enPainted=await p.evaluate(()=>window.painted.join(' '))
    assert(enPainted.includes('MULTIPLE ENCOUNTERS')&&enPainted.includes('ARKNIGHTS')&&enPainted.includes('Hypergryph'),enPainted)
    await fit('en postcard')
    await p.click('#close')

    // Cross-language archive search & per-server filtering in EN (live ops by default, full catalog when opted in).
    await p.click('#library')
    await p.waitForSelector('#oplist .archiveCard')
    await fit('en archive')
    assert.equal(await p.locator('#oplist .archiveCard').count(),enLiveOps,'EN hides unreleased CN operators by default')
    if(sampleEnHiddenSkin){
      await p.fill('#search',sampleEnHiddenSkin.skin.title)
      assert.equal(await p.locator('.archiveCard').count(),0,'EN hides unreleased CN skin by default')
    }
    await p.fill('#search','阿米娅')
    assert.equal(await p.locator('.archiveCard').count(),1)
    assert.match(await p.innerText('.archiveCard'),/Amiya/)
    await p.fill('#search','In A Myriad')
    assert.equal(await p.locator('.archiveCard').count(),1)
    await p.click('.archiveCard')
    await p.waitForSelector('#detail:not([hidden])')
    assert.match(await p.innerText('#detail'),/Guard · In A Myriad of Universes/)
    await fit('en detail')

    // Toggle "Show unreleased content" ON in Settings -> archive expands to full catalog and shows CN fallback skin!
    await p.click('#settings')
    await p.waitForSelector('#pref-show-all')
    assert.equal(await p.getAttribute('#pref-show-all','aria-checked'),'false')
    await fit('en settings with server filter')
    await p.click('#pref-show-all')
    assert.equal(await p.getAttribute('#pref-show-all','aria-checked'),'true')
    await p.click('#profileClose')
    await p.click('#library')
    await p.fill('#search','')
    assert.equal(await p.locator('#oplist .archiveCard').count(),totalOps,'EN opt-in shows all operators')
    if(sampleEnHiddenSkin){
      await p.fill('#search',sampleEnHiddenSkin.skin.title)
      assert((await p.locator('.archiveCard').count())>=1,'unreleased CN skin visible when opted in')
      await p.goto(site+'#op/'+sampleEnHiddenSkin.skin.key)
      await p.waitForSelector('#detail h2')
      assert(await p.innerText('#detail h2')===sampleEnHiddenSkin.skin.title,'unreleased CN skin falls back cleanly')
    }

    // Turn server filter back to default (OFF) before switching to Japanese.
    await p.click('#settings')
    await p.waitForSelector('#pref-show-all')
    await p.click('#pref-show-all')
    assert.equal(await p.getAttribute('#pref-show-all','aria-checked'),'false')
    await p.click('#profileClose')

    // Switch to Japanese via top-bar switcher -> lazy load ja.json once.
    await p.click('#langBtn')
    const jaWait=p.waitForResponse(r=>r.url().endsWith('/i18n/ja.json'))
    await p.click('#langMenu [data-lang="ja"]')
    await jaWait
    await p.waitForFunction(()=>document.documentElement.lang==='ja')
    await p.click('#library')
    await p.fill('#search','')
    assert.equal(await p.locator('#oplist .archiveCard').count(),jaLiveOps,'JA hides unreleased CN operators by default')
    if(sampleJaHiddenSkin){
      const jaOpName=jaPack.ops[sampleJaHiddenSkin.op.id]||sampleJaHiddenSkin.op.n
      await p.fill('#search',jaOpName)
      assert((await p.locator('.archiveCard').count())>=1)
      await p.locator('.archiveCard').filter({hasText:jaOpName}).first().click()
      await p.waitForSelector('#versions [data-skin]')
      assert.equal(await p.locator('#versions [data-skin="'+sampleJaHiddenSkin.skin.key+'"]').count(),0,'unreleased CN skin hidden on JA detail')
      await p.click('#library')
    }
    await p.fill('#search','アーミヤ')
    assert.equal(await p.locator('.archiveCard').count(),1)
    await p.click('.archiveCard')
    await p.waitForFunction(()=>document.querySelector('#detail h1')?.textContent==='アーミヤ')
    await fit('ja detail')

    // Switch to JA Color Walk & verify zero overflow.
    await p.click('#many')
    await p.waitForSelector('#tiles .tile')
    await fit('ja walk')

    // Verify JA single postcard export.
    await p.click('#one')
    await p.waitForSelector('#save:enabled')
    await p.evaluate(()=>{window.painted=[]})
    await p.click('#save')
    await p.waitForSelector('#download[href]')
    assert.equal(await p.locator('#poster').evaluate(e=>e.naturalWidth),1200)
    const jaPainted=await p.evaluate(()=>window.painted.join(' '))
    assert(jaPainted.includes('拾色出会い')&&jaPainted.includes('アークナイツ'),jaPainted)
    await p.click('#close')

    // Switch back to EN -> MUST hit in-memory cache (still only 1 fetch for en.json!).
    await p.click('#langBtn')
    await p.click('#langMenu [data-lang="en"]')
    assert.equal(i18nCalls.filter(x=>x==='/i18n/en.json').length,1,'en.json cached in memory')

    // Switch to zh-TW inside Settings panel & verify persistence across reload.
    await p.click('#settings')
    await p.waitForSelector('.langGrid')
    const twWait=p.waitForResponse(r=>r.url().endsWith('/i18n/zh-TW.json'))
    await p.click('.langGrid [data-set-lang="zh-TW"]')
    await twWait
    await p.waitForFunction(()=>document.documentElement.lang==='zh-TW')
    assert.match(await p.innerText('#profileTitle'),/設定與帳號/)
    await fit('zh-TW settings')
    await p.click('#profileClose')
    await p.reload()
    await p.waitForSelector('#save:enabled')
    assert.equal(await p.evaluate(()=>document.documentElement.lang),'zh-TW')
    await fit('zh-TW reloaded')

    assert.deepEqual(errors,[])
    console.log('PASS i18n E2E',width+'x'+height,'zh-CN 0-fetch, EN/JA/zh-TW lazy load & cache, cross-lang search, fallback, photo preservation, postcards, 0 overflow')
    await ctx.close()
  }
}finally{await browser.close()}
