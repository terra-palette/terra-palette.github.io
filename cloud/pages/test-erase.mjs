// Verify /tp/v2/erase worker paths (A + B + wrong password + partial failure) and Chrome two-step UI.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {serveAsset} from './test-site.mjs'

const folder='dist/pages/offline-worker'
const workerCode=await readFile(new URL('../../'+folder+'/_worker.js',import.meta.url))
const worker=(await import('data:text/javascript;base64,'+workerCode.toString('base64'))).default
const html=await readFile(new URL('../../'+folder+'/index.html',import.meta.url),'utf8')

const origin='https://terra-palette.pages.dev'
const uid='a'.repeat(64)
const userId='user_1234567890'
const jwt='eyJhbGciOiJFZERTQSJ9.'+Buffer.from(JSON.stringify({sub:userId,role:'authenticated'})).toString('base64url')+'.sig_ok'

function req(path,body,cookie='__Host-tp2=sess_init_token_1'){
  const headers={'Origin':origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'}
  if(cookie)headers.Cookie=cookie
  return new Request(origin+'/tp/v2/'+path,{method:'POST',headers,body:JSON.stringify(body)})
}

async function workerTests(){
  const origFetch=globalThis.fetch
  try{
    // 1. Wrong password -> 401 login, ZERO DB erasure calls, existing cookie untouched.
    {
      const calls=[]
      globalThis.fetch=async(url,init)=>{
        calls.push({url,method:init.method,cookie:init.headers?.Cookie})
        if(url.endsWith('/get-session'))
          return new Response(JSON.stringify({session:{id:'s1'},user:{id:userId,email:'u@example.com',emailVerified:true}}),
            {status:200,headers:{'Content-Type':'application/json'}})
        if(url.endsWith('/sign-in/email')){
          assert.equal(init.headers?.Cookie,undefined,'must not send old cookie to sign-in')
          return new Response(JSON.stringify({code:'INVALID_EMAIL_OR_PASSWORD'}),{status:401,headers:{'Content-Type':'application/json'}})
        }
        throw Error('unexpected upstream call: '+url)
      }
      const r=await worker.fetch(req('erase',{password:'wrong-pass'}),{})
      assert.equal(r.status,401)
      assert.equal((await r.json()).error,'login')
      assert.equal(r.headers.get('Set-Cookie'),null,'must preserve existing cookie on wrong password')
      assert.equal(calls.filter(c=>c.url.includes('tp25_erase')).length,0)
    }

    // 2. Path A: Better Auth /delete-user succeeds with zero secrets.
    {
      const calls=[]
      globalThis.fetch=async(url,init)=>{
        calls.push(url)
        if(url.endsWith('/get-session'))
          return new Response(JSON.stringify({session:{id:'s1'},user:{id:userId,email:'u@example.com',emailVerified:true}}),
            {status:200,headers:{'Content-Type':'application/json'}})
        if(url.endsWith('/sign-in/email'))
          return new Response(JSON.stringify({user:{id:userId,email:'u@example.com',emailVerified:true}}),{
            status:200,headers:{
              'Content-Type':'application/json',
              'Set-Cookie':'__Secure-neon-auth.session_token=fresh_sess_token_2; Path=/; Max-Age=3600',
              'set-auth-jwt':jwt
            }
          })
        if(url.endsWith('/rpc/tp25_erase'))
          return new Response(JSON.stringify({uid,erased:1}),{status:200,headers:{'Content-Type':'application/json'}})
        if(url.endsWith('/delete-user')){
          assert.equal(init.headers.Cookie,'__Secure-neon-auth.session_token=fresh_sess_token_2')
          return new Response(JSON.stringify({success:true,message:'User deleted'}),{status:200,headers:{'Content-Type':'application/json'}})
        }
        throw Error('unexpected upstream call: '+url)
      }
      const r=await worker.fetch(req('erase',{password:'correct-password-15'}),{})
      assert.equal(r.status,200)
      assert.deepEqual(await r.json(),{ok:true})
      assert(r.headers.get('Set-Cookie').includes('Max-Age=0'),'clears cookie')
      assert.equal(calls.filter(u=>u.endsWith('/rpc/tp25_erase')).length,2,'erases before and mops up after')
      assert(calls.some(u=>u.endsWith('/delete-user')))
    }

    // 3. Path A returns 404 (disabled) + Path B configured -> Neon Management API succeeds.
    {
      const calls=[]
      globalThis.fetch=async(url,init)=>{
        calls.push({url,method:init.method,auth:init.headers?.Authorization})
        if(url.endsWith('/get-session'))
          return new Response(JSON.stringify({session:{id:'s1'},user:{id:userId,email:'u@example.com',emailVerified:true}}),
            {status:200,headers:{'Content-Type':'application/json'}})
        if(url.endsWith('/sign-in/email'))
          return new Response(JSON.stringify({user:{id:userId,email:'u@example.com',emailVerified:true}}),{
            status:200,headers:{
              'Content-Type':'application/json',
              'Set-Cookie':'__Secure-neon-auth.session_token=fresh_sess_token_3; Path=/; Max-Age=3600',
              'set-auth-jwt':jwt
            }
          })
        if(url.endsWith('/rpc/tp25_erase'))
          return new Response(JSON.stringify({uid,erased:1}),{status:200,headers:{'Content-Type':'application/json'}})
        if(url.endsWith('/delete-user'))
          return new Response(JSON.stringify({message:'Not Found'}),{status:404,headers:{'Content-Type':'application/json'}})
        if(url==='https://console.neon.tech/api/v2/projects/proj-demo1/branches/br-main-01/auth/users/'+userId){
          assert.equal(init.method,'DELETE')
          assert.equal(init.headers.Authorization,'Bearer neon_secret_fixture')
          assert.equal(init.redirect,'manual')
          return new Response(null,{status:204})
        }
        throw Error('unexpected upstream call: '+url)
      }
      const env={NEON_API_KEY:'neon_secret_fixture',NEON_PROJECT_ID:'proj-demo1',NEON_BRANCH_ID:'br-main-01'}
      const r=await worker.fetch(req('erase',{password:'correct-password-15'}),env)
      assert.equal(r.status,200)
      assert.deepEqual(await r.json(),{ok:true})
      assert(r.headers.get('Set-Cookie').includes('Max-Age=0'))
      assert(calls.some(c=>c.url.startsWith('https://console.neon.tech/api/v2/projects/proj-demo1/')))
    }

    // 4. Path A 404 + Path B unconfigured -> 503 erase-partial (AUTH-DELOFF) & keeps fresh cookie for retry.
    {
      globalThis.fetch=async(url)=>{
        if(url.endsWith('/get-session'))
          return new Response(JSON.stringify({session:{id:'s1'},user:{id:userId,email:'u@example.com',emailVerified:true}}),
            {status:200,headers:{'Content-Type':'application/json'}})
        if(url.endsWith('/sign-in/email'))
          return new Response(JSON.stringify({user:{id:userId,email:'u@example.com',emailVerified:true}}),{
            status:200,headers:{
              'Content-Type':'application/json',
              'Set-Cookie':'__Secure-neon-auth.session_token=fresh_sess_token_4; Path=/; Max-Age=3600',
              'set-auth-jwt':jwt
            }
          })
        if(url.endsWith('/rpc/tp25_erase'))
          return new Response(JSON.stringify({uid,erased:1}),{status:200,headers:{'Content-Type':'application/json'}})
        if(url.endsWith('/delete-user'))
          return new Response('{}',{status:404,headers:{'Content-Type':'application/json'}})
        throw Error('unexpected: '+url)
      }
      const r=await worker.fetch(req('erase',{password:'correct-password-15'}),{})
      assert.equal(r.status,503)
      const data=await r.json()
      assert.equal(data.error,'erase-partial')
      assert.equal(data.code,'AUTH-DELOFF')
      assert(r.headers.get('Set-Cookie').includes('fresh_sess_token_4'),'keeps fresh session for retry')
    }

    // 5. Input validation, anonymous rejection, readiness, and retired legacy routes.
    assert.equal((await worker.fetch(req('erase',{password:''}),{})).status,400)
    assert.equal((await worker.fetch(req('erase',{password:'ok',extra:1}),{})).status,400)
    assert.equal((await worker.fetch(req('erase',{password:'ok'},''),{})).status,401)
    globalThis.fetch=async(url)=>{throw Error('retired route must not call upstream: '+url)}
    for(const dead of ['/tp/session','/tp/sync','/tp/unknown']){
      const r=await worker.fetch(new Request(origin+dead,{method:'POST',headers:{'Origin':origin,'Content-Type':'application/json'},body:'{}'}),{})
      assert.equal(r.status,404)
      assert.equal(r.headers.get('Cross-Origin-Resource-Policy'),'same-origin')
    }
    const ready=await worker.fetch(new Request(origin+'/tp/ready',{method:'GET'}),{})
    assert.equal(ready.status,200)
    assert.equal(await ready.text(),'19G.1')
    // Custom domain https://terra-palette.top is allowed, while arbitrary untrusted origins are rejected (403).
    const customReady=await worker.fetch(new Request('https://terra-palette.top/tp/ready',{method:'GET'}),{})
    assert.equal(customReady.status,200)
    assert.equal(await customReady.text(),'19G.1')
    const evilReady=await worker.fetch(new Request('https://evil.example/tp/ready',{method:'GET'}),{})
    assert.equal(evilReady.status,403)
    console.log('PASS worker erase, custom domain allowlist, retired legacy 404, readiness, validation')
  }finally{globalThis.fetch=origFetch}
}

async function browserTests(){
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
  const site='https://example.invalid/'
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'})
    const p=await ctx.newPage(), errors=[], eraseCalls=[]
    p.setDefaultTimeout(10000)
    p.on('pageerror',e=>errors.push(e.message))
    let mode='partial'
    const book={format:'terra-progress-1',library:'demo',records:[['demo_01','demo_01_1',100,200,3]],settings:{pins:true,effects:true}}
    let signedIn=true
    await ctx.route('**/*',async r=>{
      const q=r.request(), u=new URL(q.url())
      if(u.pathname==='/'&&q.method()==='GET')
        return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
      if(q.method()==='GET'&&await serveAsset(folder,u.pathname,r))return
      if(u.pathname==='/tp/v2/session'){
        return r.fulfill({contentType:'application/json',body:JSON.stringify(
          signedIn?{uid,rev:1,book,name:'u***@example.com'}:{uid:null})})
      }
      if(u.pathname==='/tp/v2/erase'){
        const body=JSON.parse(q.postData())
        eraseCalls.push(body)
        if(body.password==='wrong-pass')
          return r.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'login'})})
        if(mode==='partial'){
          mode='ok'
          return r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'erase-partial',code:'MGMT-500'})})
        }
        signedIn=false
        return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true})})
      }
      errors.push('unexpected '+u.pathname);return r.abort()
    })
    await p.addInitScript(()=>{
      if(!localStorage.getItem('terra.seeded')){
        localStorage.setItem('terra.seeded','1')
        localStorage.setItem('terra.cloud.v2','1')
        localStorage.setItem('terra.v1.demo.guest',JSON.stringify({
          book:{format:'terra-progress-1',library:'demo',records:[['demo_02','demo_02_0',50,60,1]],settings:{pins:true,effects:true}},
          dirty:{},rev:0,pending:false
        }))
      }
    })
    await p.goto(site)
    await p.click('#settings')
    await p.waitForFunction(()=>document.getElementById('profileName')?.textContent==='u***@example.com')
    // Step 1: warning + backup export, no API call yet.
    await p.click('#startErase')
    assert.equal(eraseCalls.length,0)
    assert.match(await p.innerText('#profileTitle'),/1 \/ 2/)
    assert.match(await p.innerText('#profileView'),/无法恢复/)
    assert(await p.locator('#exportProgress').isVisible())
    // Step 2: confirm button stays disabled until password entered.
    await p.click('#continueErase')
    assert.match(await p.innerText('#profileTitle'),/2 \/ 2/)
    assert(await p.locator('#confirmErase').isDisabled())
    // Wrong password keeps session and account cache intact.
    await p.fill('#erasePass','wrong-pass')
    assert(await p.locator('#confirmErase').isEnabled())
    await p.click('#confirmErase')
    await p.locator('#profileMessage').filter({hasText:'密码错误'}).waitFor()
    assert.equal(await p.innerText('#profileName'),'u***@example.com')
    // Partial failure keeps user on step 2 so they can immediately retry.
    await p.fill('#erasePass','real-secret-password')
    await p.click('#confirmErase')
    await p.locator('#profileMessage').filter({hasText:'账号注销未完成'}).waitFor()
    assert.equal(await p.innerText('#profileName'),'u***@example.com')
    // Retry succeeds -> clears account cache, keeps guest cache, reloads and shows toast.
    await p.click('#confirmErase')
    await p.locator('#toast.show').filter({hasText:'账号已注销'}).waitFor()
    const storage=await p.evaluate(id=>({
      acct:localStorage.getItem('terra.v1.demo.'+id),
      guest:JSON.parse(localStorage.getItem('terra.v1.demo.guest')||'null'),
      flag:localStorage.getItem('terra.cloud.v2'),
      sig:localStorage.getItem('terra.identity.change')
    }),uid)
    assert.equal(storage.acct,null,'account cache cleared')
    assert.equal(storage.guest.book.records.length,1,'guest progress preserved')
    assert.equal(storage.flag,null,'cloud active hint cleared')
    assert(storage.sig,'other tabs notified')
    assert.deepEqual(errors,[])
    await ctx.close()
    console.log('PASS browser erase: two-step confirm, wrong password, partial retry, cleanup, guest preservation')
  }finally{await browser.close()}
}

await workerTests()
await browserTests()
