// Test the real build and release driver without a Cloudflare account, credentials or HTTP.
import {inspect,publish} from './release.mjs'
import {mkdtempSync,cpSync,writeFileSync,rmSync,readFileSync,unlinkSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const tmp=mkdtempSync(join(tmpdir(),'terra-publish-'))
let passed=0
const pass=label=>{console.log('PASS',label);passed++}
const offline=resolve('dist/pages/offline-gallery'),dir=join(tmp,'dist/pages/cloudflare')
const page=readFileSync(join(offline,'index.html'))
const digest=createHash('sha256').update(page).digest('hex')
try{
  // Fresh, explicit inputs only. Do not use the real deployment folder, origins or credentials.
  for(const name of [
    ...['preview.html','logo.svg','style.css','account.css','reveal.css','i18n.js','colors.js','encounter.js',
      'catalog.js','emblems.js','progress.js','drafts.js','camera.js','app.js','reveal.js','poster.js','studio.js'].map(p=>'docs/'+p),
    ...['dusk','bloom','bay','metro','forest'].map(p=>'docs/examples/'+p+'.svg'),
    ...['gallery.cjs','build.cjs','account.js','_headers','_routes.json','og-card.jpg','robots.txt','worker.mjs','sw.js'].map(p=>'cloud/pages/'+p)
  ])cpSync(name,join(tmp,name))
  cpSync('gallery',join(tmp,'gallery'),{recursive:true})
  const nodeEnv={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:tmp,TMP:tmp,
    NODE_PATH:resolve('cloud/node_modules'),
    TP_AUTH_ORIGIN:'https://ep-test.neonauth.ap-southeast-1.aws.neon.tech'}
  const run=(overrides={},args=['--production'])=>spawnSync(process.execPath,[join(tmp,'cloud/pages/build.cjs'),...args],
    {cwd:tmp,env:{...nodeEnv,...overrides},encoding:'utf8'})
  assert.equal(run().status,0,'Build in isolated folder')
  assert.equal(inspect(dir,offline),digest)
  pass('seven top-level files, hashed assets, Service Worker, verified WebP images, og-card.jpg and CSP')
  const swPath=join(dir,'sw.js'), savedSw=readFileSync(swPath)
  writeFileSync(swPath,'tampered')
  assert.throws(()=>inspect(dir,offline),/difference/)
  writeFileSync(swPath,savedSw)
  const extraAsset=join(dir,'assets','rogue.0123456789abcdef.js')
  writeFileSync(extraAsset,'bad')
  assert.throws(()=>inspect(dir,offline),/assets/)
  unlinkSync(extraAsset)
  const ogCard=join(dir,'og-card.jpg'), savedOg=readFileSync(ogCard)
  writeFileSync(ogCard,'tampered')
  assert.throws(()=>inspect(dir,offline),/og-card\.jpg/)
  writeFileSync(ogCard,savedOg)
  const sample=join(dir,'art','char_002_amiya_1.webp')
  const saved=readFileSync(sample)
  writeFileSync(sample,'broken')
  assert.throws(()=>inspect(dir,offline),/gallery/)
  writeFileSync(sample,saved)
  const unexpected=join(dir,'faces','private.webp')
  writeFileSync(unexpected,'unlisted')
  assert.throws(()=>inspect(dir,offline),/gallery/)
  unlinkSync(unexpected)
  const badI18n=join(dir,'i18n','en.json'), savedI18n=readFileSync(badI18n)
  writeFileSync(badI18n,'{"lang":"en","ops":{},"skins":{}}')
  assert.throws(()=>inspect(dir,offline),/gallery/)
  writeFileSync(badI18n,savedI18n)
  const extraI18n=join(dir,'i18n','extra.json')
  writeFileSync(extraI18n,'{}')
  assert.throws(()=>inspect(dir,offline),/gallery/)
  unlinkSync(extraI18n)
  pass('corrupt images, tampered i18n tables and unlisted files rejected')
  for(const t of ['',nodeEnv.TP_AUTH_ORIGIN+'/',nodeEnv.TP_AUTH_ORIGIN+'?private=redaction-sentinel','https://example.invalid']){
    const result=run({TP_AUTH_ORIGIN:t})
    assert.notEqual(result.status,0)
    assert(!result.stderr.includes('redaction-sentinel'))
  }
  assert.notEqual(run({},['--production','--target=invalid']).status,0)
  assert.notEqual(run({},['--write-guest']).status,0)
  pass('missing or invalid origins, conflicting modes and retired flags')
  assert.throws(()=>inspect(offline,offline),/Worker/)
  writeFileSync(join(dir,'extra.txt'),'extra')
  assert.throws(()=>inspect(dir,offline),/Unexpected/)
  assert.notEqual(run().status,0)
  unlinkSync(join(dir,'extra.txt'))
  writeFileSync(join(dir,'index.html'),'stale')
  assert.throws(()=>inspect(dir,offline),/difference/)
  pass('offline placeholders, unexpected files and mismatched HTML rejected')
}finally{rmSync(tmp,{recursive:true,force:true})}

const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'terra-palette/terra-palette.github.io',
  GITHUB_REF:'refs/heads/main',GITHUB_SHA:'a'.repeat(40),GITHUB_EVENT_NAME:'push',AUTO_ENABLED:'true',
  CLOUDFLARE_ACCOUNT_ID:'f'.repeat(32),CLOUDFLARE_API_TOKEN:'fixture-cf',GH_READ_TOKEN:'fixture-gh'}
function fixture(options={}){
  const state={reads:0,uploads:0,checks:0,hd:0},branch='production-from-project'
  const request=async(url,{headers,redirect})=>{
    state.reads++
    assert.equal(redirect,'error')
    const u=new URL(url)
    if(u.hostname==='api.github.com'){
      assert.equal(headers.Authorization,'Bearer fixture-gh')
      assert.equal(u.pathname,'/repos/'+env.GITHUB_REPOSITORY+'/commits/main')
      return Response.json({sha:options.old?'b'.repeat(40):env.GITHUB_SHA})
    }
    if(u.hostname==='api.cloudflare.com'){
      assert.equal(headers.Authorization,'Bearer fixture-cf')
      assert.equal(u.pathname,'/client/v4/accounts/'+env.CLOUDFLARE_ACCOUNT_ID+'/pages/projects/terra-palette')
      if(options.denied)return new Response('',{status:403})
      if(state.uploads)state.checks++
      return Response.json({success:true,result:{name:'terra-palette',subdomain:'terra-palette.pages.dev',
        production_branch:branch,...options.project,canonical_deployment:{
          environment:'production',deployment_trigger:{metadata:{commit_hash:options.lag>=state.checks?'old':env.GITHUB_SHA}}
        }}})
    }
    assert.equal(u.origin,'https://terra-palette.pages.dev')
    assert.equal(headers.Authorization,undefined)
    assert.equal(state.uploads,1)
    if(u.pathname==='/tp/ready')return new Response(options.badWorker?'bad':'19G.1')
    if(u.pathname==='/tp/art/v1/char_002_amiya_1.png'){
      state.hd++
      if(options.badHD||state.hd<=options.hdLag)return new Response('{}',{status:502})
      const bytes=Buffer.alloc(574451)
      bytes.write('89504e470d0a1a0a0000000d49484452',0,'hex')
      bytes.writeUInt32BE(options.wrongSize?355:646,16)
      bytes.writeUInt32BE(1305,20)
      return new Response(bytes,{headers:{'Content-Type':'image/png'}})
    }
    assert.equal(u.pathname,'/')
    return new Response(options.badPage?'bad':page)
  }
  const send=args=>{
    state.uploads++
    assert.deepEqual(args.slice(0,3),['pages','deploy','dist/pages/cloudflare'])
    for(const arg of ['--branch='+branch,'--project-name=terra-palette','--commit-hash='+env.GITHUB_SHA,'--no-bundle'])
      assert(args.includes(arg))
    if(options.uploadError)throw Error('fixture failure')
  }
  return {state,go:(override={})=>publish({env:{...env,...override},request,send,sleep:async()=>{},check:()=>digest})}
}
for(const [label,override] of Object.entries({
  fork:{GITHUB_REPOSITORY:'example/fork'},pr:{GITHUB_EVENT_NAME:'pull_request'},
  branch:{GITHUB_REF:'refs/heads/development'},disabled:{AUTO_ENABLED:'false'},
  unchecked:{GITHUB_EVENT_NAME:'workflow_dispatch',PUBLISH_CONFIRMED:'false'},
  credentials:{CLOUDFLARE_API_TOKEN:''},local:{GITHUB_ACTIONS:'false'}
})){
  const test=fixture()
  await assert.rejects(test.go(override),/closed|credentials/)
  assert.equal(test.state.reads,0);assert.equal(test.state.uploads,0);pass(label)
}
for(const [label,opt] of Object.entries({stale:{old:true},denied:{denied:true},
  domain:{project:{subdomain:'different.pages.dev'}},branchMissing:{project:{production_branch:''}},
  wrongProject:{project:{name:'other'}},gitIntegrated:{project:{source:{type:'github'}}}})){
  const test=fixture(opt)
  await assert.rejects(test.go(),/Superseded|HTTP 403|Direct Upload/)
  assert.equal(test.state.uploads,0);pass(label)
}
for(const [label,opt] of Object.entries({badWorker:{badWorker:true},badPage:{badPage:true},staleLive:{lag:50},uploadError:{uploadError:true}})){
  const test=fixture(opt)
  await assert.rejects(test.go(),/already be live|fixture failure/)
  assert.equal(test.state.uploads,1);pass(label)
}
for(const option of ['badHD','wrongSize']){
  const test=fixture({[option]:true})
  await assert.rejects(test.go(),/HD verification failed/)
  assert.equal(test.state.uploads,1)
  assert.equal(test.state.hd,10)
  pass(option)
}
{
  const test=fixture({hdLag:1})
  await test.go()
  assert.equal(test.state.uploads,1)
  assert.equal(test.state.hd,2)
  pass('HD retry without redeploying')
}
for(const manual of [true,false]){
  const test=fixture({lag:2})
  await test.go(manual?{GITHUB_EVENT_NAME:'workflow_dispatch',PUBLISH_CONFIRMED:'true',AUTO_ENABLED:'false'}:{})
  assert.equal(test.state.uploads,1);assert.equal(test.state.checks,3);assert.equal(test.state.hd,1)
  pass(manual?'explicit publish':'automatic publish')
}
console.log(passed+' release checks passed')
