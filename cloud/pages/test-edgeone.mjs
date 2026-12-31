// Verify EdgeOne Pages build output, edgeone.json headers/CSP parity, and edge-functions/tp/[[default]].js runtime behavior.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

const run=spawnSync(process.execPath,['cloud/pages/build.cjs','--edgeone'],{encoding:'utf8'})
assert.equal(run.status,0,run.stderr)

const eoDir='dist/pages/edgeone'
assert.deepEqual(readdirSync(eoDir).sort(),['art','assets','faces','i18n','index.html','og-card.jpg','robots.txt','sw.js'])
assert(!existsSync(eoDir+'/_worker.js')&&!existsSync(eoDir+'/_headers')&&!existsSync(eoDir+'/_routes.json'))

const eoCfg=JSON.parse(readFileSync('edgeone.json','utf8'))
assert.equal(eoCfg.outputDirectory,'./dist/pages/edgeone')
assert.equal(eoCfg.buildCommand,'node cloud/pages/build.cjs --edgeone')
const headerMap=new Map(eoCfg.headers.map(r=>[r.source,Object.fromEntries(r.headers.map(h=>[h.key.toLowerCase(),h.value]))]))
assert.equal(headerMap.get('/sw.js')['cache-control'],'public, max-age=0, must-revalidate')
assert.equal(headerMap.get('/assets/*')['cache-control'],'public, max-age=31536000, immutable')
assert.equal(headerMap.get('/art/*')['cache-control'],'public, max-age=2592000, stale-while-revalidate=604800')
assert.equal(headerMap.get('/faces/*')['cache-control'],'public, max-age=2592000, stale-while-revalidate=604800')
assert(headerMap.get('/*')['content-security-policy'].includes("script-src 'self'")&&
  headerMap.get('/*')['content-security-policy'].includes("worker-src 'self'"))

// Load the real EdgeOne Edge Function module and verify named + default exports, runtime TP_AUTH_ORIGIN, HD proxy & 403 guard.
const fnCode=readFileSync('edge-functions/tp/[[default]].js')
assert(!/ep-[a-z0-9-]+\.(?:neonauth|apirest)\./.test(fnCode.toString('utf8')),'no hardcoded Neon origin in committed EdgeOne function')
const mod=await import('data:text/javascript;base64,'+fnCode.toString('base64'))
assert.equal(typeof mod.onRequest,'function')
assert.equal(mod.default,mod.onRequest)

const origFetch=globalThis.fetch
try{
  // 1. /tp/ready on https://terra-palette.top -> 200 19G.1; untrusted origin -> 403
  const ready=await mod.onRequest({request:new Request('https://terra-palette.top/tp/ready'),env:{}})
  assert.equal(ready.status,200)
  assert.equal(await ready.text(),'19G.1')
  const evil=await mod.onRequest({request:new Request('https://evil.example/tp/ready'),env:{}})
  assert.equal(evil.status,403)

  // 2. /tp/v2/session anonymous -> 200 {uid:null}, including runtimes where req.body lacks getReader()
  const anon=await mod.onRequest({
    request:new Request('https://terra-palette.top/tp/v2/session',{
      method:'POST',headers:{Origin:'https://terra-palette.top','Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},body:'{}'
    }),
    env:{}
  })
  assert.equal(anon.status,200)
  assert.deepEqual(await anon.json(),{uid:null})
  const textOnlyReq={
    url:'https://terra-palette.top/tp/v2/session',method:'POST',
    headers:new Headers({Origin:'https://terra-palette.top','Sec-Fetch-Site':'same-origin','Content-Type':'application/json'}),
    body:null,async text(){return '{}'}
  }
  const anonText=await mod.onRequest({request:textOnlyReq,env:{}})
  assert.equal(anonText.status,200)
  assert.deepEqual(await anonText.json(),{uid:null})
  const tooBig=await mod.onRequest({
    request:new Request('https://terra-palette.top/tp/v2/session',{
      method:'POST',headers:{Origin:'https://terra-palette.top','Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},
      body:'{"pad":"'+'x'.repeat(5000)+'"}'
    }),
    env:{}
  })
  assert.equal(tooBig.status,413)

  // 3. Runtime TP_AUTH_ORIGIN validation & routing for authenticated /tp/v2/session
  const seen=[]
  const uid='c'.repeat(64)
  const jwt='eyJhbGciOiJFZERTQSJ9.eyJzdWIiOiJ1MSJ9.sig_ok'
  globalThis.fetch=async(url,init)=>{
    seen.push({url,origin:init.headers?.Origin})
    if(url==='https://ep-demo1.neonauth.ap-southeast-1.aws.neon.tech/neondb/auth/get-session')
      return new Response(JSON.stringify({session:{id:'s1'},user:{id:'u1',email:'doc@example.com',emailVerified:true}}),
        {status:200,headers:{'Content-Type':'application/json','set-auth-jwt':jwt}})
    if(url==='https://ep-demo1.apirest.ap-southeast-1.aws.neon.tech/neondb/rest/v1/rpc/tp19_book')
      return new Response(JSON.stringify({uid,rev:1,book:{format:'terra-progress-1',library:'demo',records:[],settings:{effects:true,pins:true}},conflicts:[]}),
        {status:200,headers:{'Content-Type':'application/json'}})
    if(url.endsWith('/skin/char_002_amiya_1b.png'))
      return new Response('png-fixture',{status:200,headers:{'Content-Type':'image/png'}})
    throw Error('unexpected fetch: '+url)
  }
  const validEnv={TP_AUTH_ORIGIN:'https://ep-demo1.neonauth.ap-southeast-1.aws.neon.tech'}
  const sess=await mod.onRequest({
    request:new Request('https://terra-palette.top/tp/v2/session',{
      method:'POST',
      headers:{Origin:'https://terra-palette.top','Sec-Fetch-Site':'same-origin','Content-Type':'application/json',Cookie:'__Host-tp2=tok_12345678'},
      body:'{}'
    }),
    env:validEnv
  })
  assert.equal(sess.status,200)
  const body=await sess.json()
  assert.equal(body.uid,uid)
  assert.equal(seen[0].origin,'https://terra-palette.top')

  // 4. Malicious / non-Neon TP_AUTH_ORIGIN is ignored (never contacted!)
  let badCalled=false
  globalThis.fetch=async(url)=>{if(url.includes('attacker.example'))badCalled=true;throw Error('net')}
  const badRes=await mod.onRequest({
    request:new Request('https://terra-palette.top/tp/v2/session',{
      method:'POST',
      headers:{Origin:'https://terra-palette.top','Sec-Fetch-Site':'same-origin','Content-Type':'application/json',Cookie:'__Host-tp2=tok_12345678'},
      body:'{}'
    }),
    env:{TP_AUTH_ORIGIN:'https://attacker.example'}
  })
  assert.equal(badRes.status,503)
  assert.equal(badCalled,false,'must never fetch non-Neon TP_AUTH_ORIGIN')

  // 5. HD artwork proxy on https://terra-palette.top
  globalThis.fetch=async(url)=>new Response('png-ok',{status:200,headers:{'Content-Type':'image/png'}})
  const art=await mod.onRequest({request:new Request('https://terra-palette.top/tp/art/v1/char_002_amiya_1.png'),env:{}})
  assert.equal(art.status,200)
  assert.equal(await art.text(),'png-ok')

  console.log('PASS EdgeOne Pages: build output, edgeone.json headers/CSP, onRequest/default, runtime TP_AUTH_ORIGIN validation, HD proxy & 403 guard')
}finally{globalThis.fetch=origFetch}
