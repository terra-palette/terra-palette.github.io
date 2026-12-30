// E2E verification for Step 24B multi-encounter on the real 441-operator / 1,392-skin gallery build.
// Covers: 4-operator encounter trigger, swipeable overview/single reveal carousel, keyboard nav,
// repeat toast, scrollable ranking lineup, multi-operator postcard (3 layouts + 2..6 cap + credits),
// archive multi badge & filter, and L2 detail page companion log navigation.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {serveAsset} from './test-site.mjs'

const folder='dist/pages/offline-gallery'
const html=await readFile(new URL('../../'+folder+'/index.html',import.meta.url))
const catalog=JSON.parse(await readFile(new URL('../../gallery/catalog.json',import.meta.url),'utf8'))
const authors=new Map(catalog.operators.flatMap(o=>o.skins.map(s=>[s.key,s.by])))
// Warm sunset 5-color swatch -> triggers 4-operator 多重相遇 under Option 2B (<= 0.10 + hue consistency).
const MULTI_HEX=['#302532','#665654','#C36941','#C2AC9E','#F1E9D7']
// Green+lavender swatch that previously allowed warm-brown/grey Lunacub & pure-grey Lappland to sneak in.
const HUE_GUARD_HEX=['#102B1B','#435D53','#7B825E','#A7909C','#D0D2E9']
const site='https://example.invalid/'
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})

try{
  for(const [width,height,reduced] of [[390,844,true],[1440,900,false]]){
    const mobile=width<600
    const ctx=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
      locale:'zh-CN',reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'})
    const p=await ctx.newPage(), errors=[]
    p.setDefaultTimeout(12000)
    p.on('pageerror',e=>errors.push(e.message))
    await ctx.route('**/*',async r=>{
      const u=new URL(r.request().url())
      if(u.origin===site.slice(0,-1)&&r.request().method()==='GET'){
        if(u.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
        if(await serveAsset(folder,u.pathname,r))return
        if(/^\/(art|faces)\/char_[\w-]+\.webp$/.test(u.pathname))
          return r.fulfill({contentType:'image/webp',body:await readFile(join(folder,u.pathname.slice(1)))})
      }
      errors.push('unexpected '+u.pathname);return r.abort()
    })
    await p.addInitScript(()=>{
      const orig=CanvasRenderingContext2D.prototype.fillText
      window.painted=[]
      CanvasRenderingContext2D.prototype.fillText=function(...args){
        if(this.canvas.width===1200)window.painted.push(args[0])
        return orig.apply(this,args)
      }
    })
    const fit=async()=>assert(await p.evaluate(()=>
      [document.documentElement,...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)))

    await p.goto(site)
    await p.waitForSelector('#save:enabled')
    const base64=await p.evaluate(hexes=>{
      const c=document.createElement('canvas');c.width=800;c.height=420
      const g=c.getContext('2d'),sw=c.width/hexes.length
      hexes.forEach((hex,i)=>{g.fillStyle=hex;g.fillRect(i*sw,0,sw,c.height)})
      return c.toDataURL().split(',')[1]
    },MULTI_HEX)
    const imgFile={name:'multi5.png',mimeType:'image/png',buffer:Buffer.from(base64,'base64')}

    // 1. Trigger 4-operator 多重相遇 and verify swipeable reveal carousel.
    await p.setInputFiles('#file',imgFile)
    await p.locator('#reveal.multi[open]').waitFor()
    assert.match(await p.innerText('#arrivalTitle'),/多重相遇/)
    assert.match(await p.innerText('#arrivalTitle'),/共 4 位/)
    assert.match(await p.innerText('#arrivalMeta'),/不止一位干员回应了你的色彩/)
    assert.equal(await p.locator('.multi-chip.is-new').count(),4)
    assert.equal(await p.locator('.sa-cell').count(),4)
    assert.equal(await p.innerText('#revealPage'),'1 / 5')
    await fit()
    if(reduced)assert.equal(await p.locator('#reveal').evaluate(e=>e.getAnimations({subtree:true}).length),0)

    // Click portrait tile directly to jump to individual card, then arrow navigate and return.
    await p.locator('.sa-cell').nth(1).click()
    await p.waitForFunction(()=>document.getElementById('revealPage')?.textContent==='3 / 5')
    await p.keyboard.press('ArrowLeft')
    await p.waitForFunction(()=>document.getElementById('revealPage')?.textContent==='2 / 5')
    await p.click('[data-slide-dot="0"]')
    await p.waitForFunction(()=>document.getElementById('revealPage')?.textContent==='1 / 5')

    // 2. Open multi-operator postcard directly from overview and test all 3 layouts + single switch.
    await p.evaluate(()=>{window.painted=[]})
    await p.click('#arrivalPoster')
    await p.locator('#reveal[open]').waitFor({state:'detached'})
    await p.waitForSelector('#postControls:not([hidden])')
    assert.equal(await p.getAttribute('[data-scope="multi"]','aria-pressed'),'true')
    assert.equal(await p.locator('#poster').evaluate(e=>e.naturalWidth),1200)
    const painted=await p.evaluate(()=>window.painted.join(' '))
    assert(painted.includes('多重相遇')&&painted.includes('明日方舟')&&painted.includes('上海鹰角网络科技有限公司'),painted)
    // Verify all 4 matched operators' illustrators are credited in the multi-operator postcard.
    const matchedKeys=await p.evaluate(()=>{
      const saved=JSON.parse(localStorage.getItem('terra.v1.demo.guest'))
      return saved.book.multi[0][2]
    })
    assert.equal(matchedKeys.length,4)
    for(const k of matchedKeys)assert(painted.includes(authors.get(k)),'missing credit for '+k)
    await fit()

    // Switch layouts: row -> hero (and swap lead) -> grid.
    await p.click('#layoutToggle')
    for(const mode of ['row','hero','grid']){
      await p.click('[data-layout="'+mode+'"]')
      await p.waitForSelector('#download[href]')
      if(mode==='hero'){
        await p.click('#heroList [data-hero="1"]')
        await p.waitForSelector('#download[href]')
      }
    }
    const dl=p.waitForEvent('download')
    await p.click('#download')
    const dlFile=await dl
    assert.match(dlFile.suggestedFilename(),/多重相遇/)
    const png=await readFile(await dlFile.path())
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a')

    // Toggle member selection down to 2 operators and verify min-2 guard.
    await p.click('#memberList [data-member="3"]')
    await p.waitForSelector('#download[href]')
    await p.click('#memberList [data-member="2"]')
    await p.waitForSelector('#download[href]')
    assert.match(await p.innerText('#memberHint'),/已选 2/)
    await p.click('#memberList [data-member="1"]') // should refuse (< 2)
    await p.locator('#toast.show').filter({hasText:'至少选择 2 位'}).waitFor()

    // Switch to single postcard mode inside the same dialog.
    await p.click('[data-scope="single"]')
    await p.waitForSelector('#download[href]')
    await p.click('#close')

    // 3. Verify scrollable ranking lineup retains all 4 matched operators.
    assert(await p.locator('.ranks.scrollable').isVisible())
    assert.equal(await p.locator('.ranks .rank').count(),4)
    assert.equal(await p.locator('.ranks .rank.coMatch').count(),3)
    await p.locator('.ranks .rank').nth(2).click()
    assert.match(await p.innerText('#response'),/多重相遇已记录（共 4 位）/)
    assert.doesNotMatch(await p.innerText('#result .overline'),/仅对比/)
    await fit()

    // 4. Repeat upload -> all 4 already recorded -> lightweight toast only, no modal.
    await p.setInputFiles('#file',imgFile)
    await p.locator('#toast.show').filter({hasText:'多重相遇 · 记录已更新'}).waitFor()
    assert.equal(await p.locator('#reveal[open]').count(),0)

    // 5. Archive multi badge, filter, and L2 detail page companion navigation.
    await p.click('#library')
    await p.click('[data-status="multi"]')
    assert.equal(await p.locator('.archiveCard').count(),4)
    assert.equal(await p.locator('.archiveCard .multiBadge').count(),4)
    await fit()
    await p.locator('.archiveCard').first().click()
    assert.match(await p.innerText('#versionRecord'),/多重相遇/)
    assert(await p.locator('#multiHistory').isVisible())
    assert.match(await p.innerText('#multiHistory'),/多重相遇记录（2 次）/)
    assert.equal(await p.locator('#multiHistory .multiLogRow').count(),2)
    assert.equal(await p.locator('#multiHistory .multiLogRow').first().locator('.companionLink').count(),3)
    await fit()
    const peerKey=await p.locator('#multiHistory .companionLink').first().getAttribute('data-details')
    await p.locator('#multiHistory .companionLink').first().click()
    assert.equal(new URL(p.url()).hash,'#op/'+peerKey)
    assert.match(await p.innerText('#multiHistory'),/多重相遇（共 4 位）/)

    // 6. Hue-consistency guard regression: green+lavender photo must never co-match off-hue Lunacub or greyscale Lappland.
    await p.click('#one')
    const guardB64=await p.evaluate(hexes=>{
      const c=document.createElement('canvas');c.width=800;c.height=420
      const g=c.getContext('2d'),sw=c.width/hexes.length
      hexes.forEach((hex,i)=>{g.fillStyle=hex;g.fillRect(i*sw,0,sw,c.height)})
      return c.toDataURL().split(',')[1]
    },HUE_GUARD_HEX)
    await p.setInputFiles('#file',{name:'hueguard.png',mimeType:'image/png',buffer:Buffer.from(guardB64,'base64')})
    await p.waitForFunction(()=>document.getElementById('reading').hidden===true)
    if(await p.locator('#reveal[open]').count())await p.keyboard.press('Escape')
    const recordedKeys=await p.evaluate(()=>JSON.parse(localStorage.getItem('terra.v1.demo.guest')).book.records.map(r=>r[1]))
    assert(!recordedKeys.includes('char_4014_lunacu_1'),'Lunacub E0 must not pass hue gate')
    assert(!recordedKeys.includes('char_140_whitew_2'),'Greyscale Lappland E2 must not pass hue gate')

    assert.deepEqual(errors,[])
    await ctx.close()
    console.log('PASS multi-encounter E2E',width,height,'4-op centered grid carousel, hue guard, 3 postcard layouts, scrollable lineup, repeat toast, badge/filter & L2 companion log')
  }
}finally{await browser.close()}
