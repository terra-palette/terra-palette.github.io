'use strict'
// Launched by test_accounts.py against a fresh, ephemeral loopback service.
// Exercise the actual settings controller with synthetic nodes. No real browser profile.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const {randomBytes}=require('node:crypto')
const base=process.argv[2]
assert.match(base,/^http:\/\/127\.0\.0\.1:[0-9]+$/)
const password=randomBytes(24).toString('hex')
const library={id:'demo_01'},skin={owner:library,key:'demo_01_1',title:'test',n:'test'}
const Progress=require('../docs/progress.js')
const I18n=require('../docs/i18n.js')
I18n.setLang('zh-CN')
function client(){
  const items=new Map(),win={},net={offline:false,cookie:'',pending:0},nodes={},calls=[],timers=new Map()
  const store={getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)}
  let seq=0,mediaResets=0
  function $(id){
    return nodes[id]??={id,style:{},open:false,checked:false,value:'',innerHTML:'',textContent:'',
      setAttribute(k,v){this[k]=v},addEventListener(k,f){this['on'+k]=f},showModal(){this.open=true},
      close(){this.open=false;this.onclose?.()},closest(){return this}}
  }
  const click=id=>id==='settings'?$(id).onclick():$('profilePanel').onclick({target:$(id)})
  const context=vm.createContext({Progress,I18n,LOCAL_MODE:false,$,edition:'demo',data:[library],variants:[skin],
    byKey:new Map([[skin.key,skin]]),esc:x=>x,location:{hostname:'127.0.0.1',reload(){}},
    window:{localStorage:store,addEventListener:(k,f)=>win[k]=f},document:{documentElement:{dataset:{accounts:'on'}},addEventListener(){}},
    setTimeout:(f,d)=>{timers.set(++seq,{f,d});return seq},clearTimeout:t=>timers.delete(t),setInterval(){},AbortController,
    updateArchive(rows,owner){net.archive={rows:rows.map(r=>[...r]),owner}},
    resetProfileMedia(){mediaResets++},
    say(){},fetch:async(path,init)=>{
      assert.match(path,/^\/tp\/(register|login|session|sync|logout|erase)$/)
      if(net.offline)throw Error('offline')
      net.pending++
      try{
        if(path==='/tp/sync')assert(!/password|photo|caption|data:image|token|filename/.test(init.body))
        calls.push(path)
        const response=await fetch(base+path,{...init,headers:{...init.headers,Origin:base,Cookie:net.cookie}})
        const cookie=response.headers.get('set-cookie')
        if(cookie)net.cookie=cookie.split(';')[0]
        return response
      }finally{net.pending--}
    }})
  const profile=vm.runInContext(fs.readFileSync('docs/account.js','utf8')+'\nProfile',context)
  const flush=async()=>{
    for(let i=0;i<250;i++){
      await new Promise(r=>setTimeout(r,10))
      if(!net.pending){await new Promise(r=>setTimeout(r,20));if(!net.pending)return}
    }
    throw Error('pending requests')
  }
  async function auth(mode){
    click(mode)
    $('username').value='sync_user'
    $('pass').value=$('confirmPass').value=password
    await $('identity').onsubmit({preventDefault(){}})
    assert.equal($('profileName').textContent,'sync_user',$('profileMessage').textContent)
  }
  const cached=()=>JSON.parse([...items].find(([k])=>/^terra\.v1\.demo\.[a-f0-9]{32}$/.test(k))[1])
  return {net,calls,click,auth,$,flush,win,cached,profile,items,get mediaResets(){return mediaResets}}
}
async function run(){
  const a=client(),b=client()
  await Promise.all([a.flush(),b.flush()])
  for(const c of [a,b]){assert.equal(c.$('guestHint').hidden,false);c.click('settings')}
  a.profile.record(skin,'high')
  await a.auth('register')
  assert.equal(a.mediaResets,1)
  assert.equal(a.cached().book.records.length,0)
  assert.equal(a.net.archive.rows.length,0)
  assert.notEqual(a.net.archive.owner,'guest')
  a.click('mergeGuest');a.click('confirmImport')
  assert(a.cached().pending);await a.win.online()
  assert(!a.cached().pending)
  await b.auth('login')
  assert.equal(b.mediaResets,1)
  assert.equal(b.cached().book.records[0][4],3)
  a.net.offline=true;a.profile.toggle('effects');a.profile.record(skin,'walk')
  await a.win.online()
  assert(a.cached().pending);assert.match(a.$('accountStatus').textContent,/待同步/)
  b.profile.record({...skin,key:'demo_01_0'},'single');b.profile.toggle('pins');await b.win.focus()
  a.net.offline=false;await a.win.online();await b.win.focus()
  assert.deepEqual(a.cached(),b.cached())
  assert.deepEqual(a.net.archive,b.net.archive)
  assert.deepEqual(a.net.archive.rows,a.cached().book.records)
  assert.deepEqual(b.cached().book.settings,{effects:false,pins:false})
  assert.equal(b.cached().book.records.length,2)
  assert.equal(b.cached().book.records[1][4],7)
  assert(!JSON.stringify([...a.items]).includes(password))
  a.click('signOut');a.click('confirmExit');await a.flush()
  assert.equal(a.mediaResets,2)
  assert.equal(a.net.archive.owner,'guest')
  assert.equal(a.net.archive.rows.length,1)
  assert.equal(a.$('profileName').textContent,'本机访客')
  assert.equal(JSON.parse(a.items.get('terra.v1.demo.guest')).book.records.length,1)
  await b.win.focus()
  assert.equal(b.mediaResets,1) // normal synchronization must keep the current photos
  assert.equal(b.$('profileName').textContent,'sync_user')
  // Two-step erase via local account UI: wrong password preserves session, valid password erases.
  b.click('settings');b.click('startErase');b.click('continueErase')
  b.$('erasePass').value='wrong-password-15'
  await b.$('eraseForm').onsubmit({preventDefault(){}})
  assert.match(b.$('profileMessage').textContent,/密码/)
  assert.equal(b.$('profileName').textContent,'sync_user')
  b.$('erasePass').value=password
  await b.$('eraseForm').onsubmit({preventDefault(){}})
  assert.equal(b.$('profileName').textContent,'本机访客')
  console.log('Two JS clients + real SQLite service: opt-in import, offline changes, reconciliation, logout and erase OK')
}
run().catch(e=>{console.error(e);process.exitCode=1})
