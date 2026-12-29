// Real SDK with in-memory Auth responses, real loopback API + PostgreSQL.
// Generate all inputs at runtime. No mail, screenshots, storage dumps or traces.
import { chromium } from 'playwright-core'
import { randomUUID,randomInt } from 'node:crypto'
import assert from 'node:assert/strict'

const click=(p,id)=>p.locator('#'+id).click()
const visible=(p,id)=>p.locator('#'+id).waitFor({state:'visible'})
const status=(p,text)=>p.waitForFunction(t=>document.getElementById('accountStatus').textContent.includes(t),text)
const confirmed=p=>status(p,'云端已确认')
const counts=(p,expected)=>p.waitForFunction(x=>[...document.querySelectorAll('#stats strong')]
  .map(n=>n.firstChild.nodeValue).join()===x,expected)
const effects=(p,on)=>p.waitForFunction(x=>document.querySelector(x?'[data-reveal-mode="first"]':'[data-reveal-mode="off"]')?.getAttribute('aria-pressed')==='true',on)
const open=async p=>{await click(p,'settings');await visible(p,'pref-pins')}
const close=p=>click(p,'profileClose')
async function layout(p){
  assert.ok(await p.evaluate(()=>{
    const el=document.getElementById('profilePanel')
    return document.documentElement.scrollWidth<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().bottom<=innerHeight+1
  }))
}
async function fixture(browser,origin,token,width,id){
  const context=await browser.newContext({viewport:{width,height:width===1440?1000:width===390?844:800},
    isMobile:width<500,hasTouch:width<500,serviceWorkers:'block',locale:'zh-CN'})
  const p=await context.newPage()
  p.setDefaultTimeout(6500)
  const state={id,logged:false,fail:0,deny:false,errors:0,posts:0,requests:0,code:0,registrations:0}
  p.on('pageerror',()=>state.errors++)
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin){state.errors++;return route.abort()}
    const path=url.pathname
    if(path.startsWith('/tp/')){
      state.requests++
      if(path==='/tp/sync')state.posts++
      if(state.dropAck&&path==='/tp/sync'){
        state.dropAck=false
        await route.fetch()
        return route.abort()
      }
      if(state.fail){state.fail--;return route.fulfill({status:503,json:{}})}
      return route.continue()
    }
    if(!path.startsWith('/auth/'))return route.continue()
    const reply=(json,status=200)=>route.fulfill({status,json})
    const user={id:state.id,email:state.id+'@example.invalid',emailVerified:true,name:'Fixture'}
    const session={id:randomUUID(),userId:user.id,token:randomUUID(),expiresAt:new Date(Date.now()+600000).toISOString()}
    if(state.down)return route.abort()
    if(state.delay)await new Promise(r=>setTimeout(r,200))
    switch(path.slice(6)){
      case 'get-session':return reply(state.logged?{session,user}:null)
      case 'token':return state.logged?reply({token:await token(state.id)}):reply({},401)
      case 'sign-up/email':state.registrations++;return reply({user:{...user,emailVerified:false},token:null})
      case 'email-otp/verify-email':
        if(state.code){state.code--;return reply({code:'OTP_EXPIRED',message:'Expired'},400)}
        state.logged=true;return reply({user,token:session.token,status:true})
      case 'sign-in/email':
        if(state.rate)return reply({code:'TOO_MANY_REQUESTS'},429)
        state.logged=!state.deny;return reply({user,token:session.token})
      case 'email-otp/request-password-reset':
      case 'email-otp/check-verification-otp':
      case 'email-otp/send-verification-otp':
      case 'email-otp/reset-password':return reply({success:true})
      case 'sign-out':state.logged=false;return reply({success:true})
      default:state.errors++;return reply({},404)
    }
  })
  return {p,state}
}
const fill=async(p,id)=>{
  await p.fill('#email',id+'@example.invalid')
  await p.fill('#pass',randomUUID())
}
const code=p=>p.fill('#otp',String(randomInt(100000,1000000)))
async function newPass(p){
  const value=randomUUID()
  await p.fill('#pass',value);await p.fill('#confirmPass',value)
}
async function login(p,id){
  await click(p,'login');await fill(p,id);await click(p,'authSubmit');await visible(p,'syncNow');await confirmed(p)
}
async function photo(p,index,reveal=true){
  // Generate synthetic stripes from the public DEMO palette.
  const bytes=await p.evaluate(i=>{
    const c=document.createElement('canvas')
    c.width=1000;c.height=500
    const ctx=c.getContext('2d')
    let x=0
    for(const {hex,w} of byKey.get('demo_01_'+i).p){
      ctx.fillStyle=hex
      ctx.fillRect(x,0,Math.round(1000*w),500);x+=Math.round(1000*w)
    }
    return c.toDataURL().split(',')[1]
  },index)
  await p.setInputFiles('#file',{name:'demo.png',mimeType:'image/png',buffer:Buffer.from(bytes,'base64')})
  await p.waitForFunction(i=>current?.userPhoto&&outcome.earned&&results[0].op.key==='demo_01_'+i,index)
  if(reveal){await visible(p,'arrivalContinue');await click(p,'arrivalContinue')}
  else assert.equal(await p.locator('#reveal[open]').count(),0)
}
async function walk(p){
  await click(p,'seek')
  const images=await p.evaluate(()=>goal.p.map(({hex},i)=>{
    const c=document.createElement('canvas')
    c.width=c.height=400
    const ctx=c.getContext('2d')
    ctx.fillStyle=hex;ctx.fillRect(0,0,400,400)
    ctx.fillStyle=goal.p[(i+1)%5].hex;ctx.fillRect(0,0,100,400)
    return c.toDataURL().split(',')[1]
  }))
  await p.setInputFiles('#file',images.map((data,i)=>({
    name:'sample-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')
  })))
  await p.waitForFunction(()=>document.querySelector('#summary').textContent.includes('五色共鸣'))
  await click(p,'one')
}
async function archiveCounts(p,expected){
  await close(p);await click(p,'library')
  await p.waitForFunction(x=>[...document.querySelectorAll('#archiveStats strong')].map(n=>n.firstChild.nodeValue).join()===x,expected)
  assert.equal(await p.locator('.archiveCard:not([data-state=new])').count(),Number(expected.split(',')[0]))
  await click(p,'one');await open(p)
}
async function sync(p){
  await p.waitForFunction(()=>!document.querySelector('#accountStatus').textContent.includes('正在同步'))
  await Promise.all([p.waitForResponse(r=>r.url().includes('/tp/')),click(p,'syncNow')])
  await confirmed(p)
}
async function round(browsers,origin,token,width){
  const user=randomUUID()
  const [{p,state:a},{p:q,state:b}]=await Promise.all(browsers.map(browser=>fixture(browser,origin,token,width,user)))
  console.log(width,'初始化')
  await Promise.all([p.goto(origin),q.goto(origin)])
  for(const client of [p,q]){
    await visible(client,'guestHint');await open(client);await layout(client)
  }
  console.log(width,'邮箱注册、验证码与重复提交')
  await click(p,'register');await p.fill('#email',user+'@example.invalid');await newPass(p);await layout(p)
  a.delay=true
  await p.evaluate(()=>{const el=document.querySelector('#authSubmit');el.click();el.click()})
  await visible(p,'otp');assert.equal(a.registrations,1);await click(p,'resend')
  await p.waitForFunction(()=>document.querySelector('#profileMessage').textContent.includes('秒后重发'))
  a.code=1
  await code(p);await click(p,'authSubmit')
  await p.waitForFunction(()=>document.querySelector('#profileMessage').textContent.includes('失效'))
  await code(p);await click(p,'authSubmit');await confirmed(p);a.delay=false
  await counts(p,'0,0,0')
  console.log(width,'相遇、偏好、登录恢复')
  await close(p);await photo(p,1);await open(p);await p.click('[data-reveal-mode="off"]');await confirmed(p)
  await counts(p,'1,1,0')
  await close(p);await walk(p);await open(p);await counts(p,'1,1,1');await confirmed(p)
  await close(q);await photo(q,0);await open(q);await counts(q,'1,1,0')
  await click(q,'login');await click(q,'forgot');await q.fill('#email',user+'@example.invalid')
  await click(q,'authSubmit');await code(q);await newPass(q);await click(q,'authSubmit')
  await q.waitForFunction(()=>document.querySelector('#profileMessage').textContent.includes('重置'))
  b.rate=true;await fill(q,user);await click(q,'authSubmit')
  await q.waitForFunction(()=>document.querySelector('#profileMessage').textContent.includes('频繁'))
  b.rate=false;b.deny=true;await click(q,'authSubmit')
  await q.waitForFunction(()=>document.querySelector('#profileMessage').textContent.includes('Cookie'))
  b.deny=false;await fill(q,user);await click(q,'authSubmit');await confirmed(q)
  await counts(q,'1,1,1');await effects(q,false);await archiveCounts(q,'1,1,1')
  b.fail=1
  await click(q,'syncNow');await status(q,'读写失败');await counts(q,'1,1,1')
  await sync(q)
  await click(q,'mergeGuest');await visible(q,'confirmImport');await click(q,'cancel')
  await counts(q,'1,1,1')
  await layout(q);await q.reload();await q.waitForFunction(()=>Profile.owner!=='guest');await open(q)
  await effects(q,false)
  await layout(q)
  console.log(width,'离线双端并发、第二版本与失败重试')
  await p.context().setOffline(true)
  await click(p,'pref-pins');await close(p);await photo(p,1,false)
  await p.waitForFunction(()=>document.getElementById('toast').textContent.includes('记录已更新'))
  await open(p);await status(p,'待同步')
  await q.click('[data-reveal-mode="first"]');await close(q);await photo(q,0);await open(q);await confirmed(q)
  await counts(q,'1,2,1')
  a.fail=1
  await p.context().setOffline(false)
  await status(p,'读写失败');await confirmed(p)
  await effects(p,true);await counts(p,'1,2,1');await sync(q);await archiveCounts(p,'1,2,1')
  await q.waitForFunction(()=>document.querySelector('#pref-pins').getAttribute('aria-checked')==='false')
  console.log(width,'重复导入、过期清理、换号退出')
  const when=Date.now()
  const book={format:'terra-progress-1',library:'demo',settings:{pins:true,effects:true},
    records:[['demo_01','demo_01_1',when,when,4]]}
  a.dropAck=true
  for(let i=0;i<2;i++){
    await p.setInputFiles('#jsonFile',{name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(book))})
    await click(p,'confirmImport');await confirmed(p);await counts(p,'1,2,1')
  }
  assert.equal(a.dropAck,false)
  await sync(q);await counts(q,'1,2,1')
  await close(p);await click(p,'caption');await p.fill('#entry','DEMO');await p.click('#captionForm button')
  await open(p);a.logged=false;await click(p,'pref-pins');await click(p,'syncNow')
  await visible(p,'login');await counts(p,'0,0,0')
  await p.waitForFunction(()=>current&&!current.userPhoto&&current.title!=='DEMO')
  a.id=randomUUID();await login(p,a.id);await counts(p,'0,0,0')
  await sync(p);await counts(p,'0,0,0');await archiveCounts(p,'0,0,0')
  await click(p,'signOut');await click(p,'confirmExit');await visible(p,'guestHint')
  a.id=user;await open(p);await login(p,user);await confirmed(p)
  await counts(p,'1,2,1')
  await sync(q)
  await q.waitForFunction(()=>document.querySelector('#pref-pins').getAttribute('aria-checked')==='true')
  await click(p,'signOut');await click(p,'confirmExit');await visible(p,'guestHint')
  a.down=true;await p.reload();await visible(p,'save');await photo(p,1)
  await open(p);await counts(p,'1,1,0');await archiveCounts(p,'1,1,0')
  await visible(p,'retrySession')
  await p.click('[data-reveal-mode="off"]');await effects(p,false)
  await close(p);await click(p,'save');await p.waitForFunction(()=>document.querySelector('#poster')?.naturalWidth===1200)
  assert.equal(a.errors+b.errors,0)
  console.log(width,'双浏览器通过')
  await Promise.all([p.context().close(),q.context().close()])
}

export async function run(origin,token){
  const browsers=[]
  try{
    for(const channel of ['chrome','msedge']){
      const browser=await chromium.launch({channel,headless:true})
      browsers.push(browser);console.log(channel,browser.version())
    }
    for(const w of [1440,390,360])await round(browsers,origin,token,w)
  }catch(e){
    for(const browser of browsers)for(const ctx of browser.contexts())for(const page of ctx.pages()){
      console.log(await page.evaluate(()=>['profileTitle','accountStatus','profileMessage'].map(k=>document.getElementById(k)?.textContent.replace(/[^\u4e00-\u9fa5]/g,''))))
    }
    // Playwright errors may contain input values. Only expose line numbers.
    console.error('浏览器回归失败',e.name,e.stack?.match(/browser\.js:\d+/g))
    process.exitCode=1
  }finally{for(const browser of browsers)await browser.close()}
}
