// Real Chrome E2E verification for Step 27:
// Color Walk IndexedDB draft persistence & account isolation, 9:16 pocket swatch cards, and outdoor live color finder.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {serveAsset} from './test-site.mjs'

const folder='dist/pages/offline-gallery'
const html=await readFile(new URL('../../'+folder+'/index.html',import.meta.url))
const catalog=JSON.parse(await readFile(new URL('../../gallery/catalog.json',import.meta.url),'utf8'))
const amiya=catalog.operators.find(o=>o.id==='char_002_amiya').skins[0]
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

async function makePhoto(p,hex1,hex2,name){
  const b64=await p.evaluate(([a,b])=>{
    const c=document.createElement('canvas');c.width=640;c.height=480
    const g=c.getContext('2d')
    g.fillStyle=a;g.fillRect(0,0,480,480)
    g.fillStyle=b;g.fillRect(480,0,160,480)
    return c.toDataURL('image/png').split(',')[1]
  },[hex1,hex2])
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

    // Inject controllable fake getUserMedia stream using a painted canvas so live camera E2E runs deterministically headless!
    await p.addInitScript(targetHex=>{
      window.__camMode='live'
      window.__camTracks=[]
      const fakeDevices={
        async getUserMedia(){
          if(window.__camMode==='deny')throw Object.assign(new Error('Permission denied'),{name:'NotAllowedError'})
          const c=document.createElement('canvas');c.width=320;c.height=240
          const g=c.getContext('2d')
          const paint=()=>{
            g.fillStyle=targetHex;g.fillRect(0,0,260,240)
            g.fillStyle='#EAE6DF';g.fillRect(260,0,60,240)
          }
          paint()
          const stream=c.captureStream(10)
          const tracks=stream.getTracks()
          window.__camTracks=tracks
          const iv=setInterval(()=>{
            if(tracks.every(t=>t.readyState==='ended')){clearInterval(iv);return}
            paint()
            for(const t of tracks)t.requestFrame?.()
          },80)
          paint()
          for(const t of tracks)t.requestFrame?.()
          return stream
        }
      }
      Object.defineProperty(navigator,'mediaDevices',{value:fakeDevices,configurable:true})
    },amiya.p[0][0])

    const fit=async label=>assert(await p.evaluate(()=>
      [document.documentElement,...document.querySelectorAll('dialog[open]')].every(e=>e.scrollWidth<=e.clientWidth+1)),
      'overflow at '+width+' '+label)

    // 1. Color Walk IndexedDB Draft Persistence + Restore across Reload
    await p.goto(site+'#walk')
    await p.waitForSelector('#tiles .tile')
    assert.equal(await p.locator('#draftStatus').isHidden(),true,'no draft initially')
    await fit('walk empty')

    const f1=await makePhoto(p,amiya.p[0][0],amiya.p[1][0],'walk1.png')
    const f2=await makePhoto(p,amiya.p[2][0],amiya.p[3][0],'walk2.png')
    await p.setInputFiles('#file',[f1,f2])
    await p.waitForFunction(()=>document.querySelectorAll('#roll button').length===2)
    await p.waitForFunction(()=>!document.getElementById('draftStatus')?.hidden && document.getElementById('draftStatus')?.textContent.includes('2'))
    // Edit walk album caption and ensure persisted to IndexedDB before reload
    await p.click('#huntCaption')
    await p.fill('#entry','午后寻色')
    await p.click('#captionForm button')
    await p.waitForFunction(async()=>{
      const db=await new Promise(res=>{const r=indexedDB.open('terra-palette-drafts-v1',1);r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)})
      if(!db)return false
      const val=await new Promise(res=>{const tx=db.transaction('walk','readonly');const q=tx.objectStore('walk').get('demo::guest');q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})
      db.close()
      return val&&val.title==='午后寻色'&&val.photos?.length===2
    })
    await fit('walk 2 photos')

    // Full page reload -> MUST restore 2 photos and caption automatically without triggering reveal!
    await p.reload()
    await p.waitForFunction(()=>document.querySelectorAll('#roll button').length===2)
    assert.equal(await p.innerText('#albumName'),'午后寻色','walk title restored from IndexedDB')
    assert.equal(await p.locator('#reveal[open]').count(),0,'restore never triggers reveal')
    assert.match(await p.innerText('#draftStatus'),/已本机暂存 2 张/)

    // Verify account isolation directly against IndexedDB: another user ID must NOT see guest draft
    const otherLoaded=await p.evaluate(async()=>{
      const db=await new Promise(res=>{const r=indexedDB.open('terra-palette-drafts-v1',1);r.onsuccess=()=>res(r.result)})
      const val=await new Promise(res=>{const tx=db.transaction('walk','readonly');const q=tx.objectStore('walk').get('demo::other_user_id');q.onsuccess=()=>res(q.result)})
      db.close();return val||null
    })
    assert.equal(otherLoaded,null,'other account sees no guest draft')

    // 2. 9:16 Pocket Swatch Card (both art & minimal styles) from Color Walk & Detail page
    await p.click('#walkPocket')
    await p.waitForSelector('#download[href]')
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalWidth),1080,'pocket art width 1080')
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalHeight),1920,'pocket art height 1920')
    await fit('pocket card art')
    const dlArt=p.waitForEvent('download')
    await p.click('#download')
    const pngArt=await readFile(await (await dlArt).path())
    assert.equal(pngArt.readUInt32BE(16),1080)
    assert.equal(pngArt.readUInt32BE(20),1920)

    await p.click('[data-pstyle="minimal"]')
    await p.waitForFunction(()=>document.getElementById('download')?.hasAttribute('href') && document.getElementById('postNote')?.textContent.includes('极简'))
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalWidth),1080,'pocket minimal width 1080')
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalHeight),1920,'pocket minimal height 1920')
    await fit('pocket card minimal')
    await p.click('#close')

    // Detail page pocket card entry
    await p.goto(site+'#op/char_002_amiya_1')
    await p.waitForSelector('#pickPocket')
    await fit('detail with pocket button')
    await p.click('#pickPocket')
    await p.waitForSelector('#download[href]')
    assert.equal(await p.locator('#poster').evaluate(img=>img.naturalWidth),1080)
    await p.click('#close')

    // 3. Outdoor Live Color Finder (live hit detection + slot lock + snap capture + track stop cleanup)
    await p.goto(site+'#walk')
    await p.waitForSelector('#walkCamera')
    await p.click('#walkCamera')
    await p.waitForSelector('#finderSnap:enabled')
    await p.waitForFunction(()=>document.getElementById('finderDelta')?.dataset.qual==='hit')
    assert.match(await p.innerText('#finderDelta'),/达标/)
    await fit('live finder')

    // Lock slot 3 and verify indicator updates
    await p.click('[data-fslot="2"]')
    assert.equal(await p.getAttribute('[data-fslot="2"]','aria-pressed'),'true')
    assert.match(await p.innerText('#finderSlotNote'),/已锁定第 3 格/)

    // Snap frame from live video -> adds photo #3 into Color Walk!
    await p.click('#finderSnap')
    await p.waitForFunction(()=>document.querySelectorAll('#roll button').length===3)
    await p.click('#finderDone')
    await p.locator('#dialog[open]').waitFor({state:'detached'})
    await p.waitForFunction(()=>window.__camTracks.length>0 && window.__camTracks.every(t=>t.readyState==='ended'))

    // Denied camera fallback: opens gracefully with system camera button, zero errors
    await p.evaluate(()=>{window.__camMode='deny'})
    await p.click('#walkCamera')
    await p.waitForFunction(()=>document.getElementById('finderMsg')?.textContent?.includes('未获得摄像头权限'))
    assert.equal(await p.locator('#finderSysCam').isVisible(),true)
    await p.click('#close')

    // Clear walk photos -> clears IndexedDB draft completely across reload
    await p.click('#clear')
    await p.waitForFunction(()=>document.querySelectorAll('#roll button').length===0)
    await p.waitForFunction(async()=>{
      const db=await new Promise(res=>{const r=indexedDB.open('terra-palette-drafts-v1',1);r.onsuccess=()=>res(r.result);r.onerror=()=>res(null)})
      if(!db)return true
      const val=await new Promise(res=>{const tx=db.transaction('walk','readonly');const q=tx.objectStore('walk').get('demo::guest');q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})
      db.close()
      return !val
    })
    await p.reload()
    await p.waitForSelector('#tiles .tile')
    await p.waitForTimeout(250)
    assert.equal(await p.locator('#roll button').count(),0,'cleared draft does not reappear after reload')

    assert.deepEqual(errors,[])
    console.log('PASS Step 27 outdoor E2E',width+'x'+height,'IndexedDB draft persist/restore/clear/isolate, 9:16 pocket card (art+minimal), live finder hit/lock/snap/stop/fallback, 0 overflow')
    await ctx.close()
  }
}finally{await browser.close()}
