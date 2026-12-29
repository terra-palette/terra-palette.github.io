// Local-only PostgreSQL and signed identity fixtures. No environment or cloud credentials.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { generateKeyPair,SignJWT } from 'jose'
import { exchange,identity } from './books.js'
import { application } from './server.js'

const issuer='http://127.0.0.1:18754'
const db=new PGlite()
const {publicKey,privateKey}=await generateKeyPair('EdDSA')
const a=randomUUID(),b=randomUUID()
const token=(id,claims={})=>new SignJWT({role:'authenticated',emailVerified:true,...claims})
  .setProtectedHeader({alg:'EdDSA'}).setSubject(id).setIssuer(issuer)
  .setIssuedAt().setExpirationTime('5m').sign(privateKey)
const verify=identity(issuer,publicKey)
const owner=await verify('Bearer '+await token(a))
const other=await verify('Bearer '+await token(b))
const put=(settings={},records=[],rev=0)=>({uid:owner,library:'demo',rev,records,settings})
const row=['demo_01','demo_01_1',100,200,3]
const second=['demo_01','demo_01_0',50,300,4]
const send=data=>exchange(db,owner,'demo',data)
const read=()=>exchange(db,owner,'demo')
async function regression(){
  await db.exec(await readFile(new URL('migrate.sql',import.meta.url),'utf8'))
  await db.exec('SET ROLE tp_progress_writer')
  await assert.rejects(verify(),{status:401})
  for(const claims of [{role:'anonymous'},{emailVerified:false}]){
    await assert.rejects(verify('Bearer '+await token(a,claims)),{status:401})
  }
  await assert.rejects(identity('https://invalid.example',publicKey)('Bearer '+await token(a)),{status:401})
  const expired=await new SignJWT({role:'authenticated',emailVerified:true})
    .setProtectedHeader({alg:'EdDSA'}).setSubject(a).setIssuer(issuer)
    .setIssuedAt(100).setExpirationTime(200).sign(privateKey)
  await assert.rejects(verify('Bearer '+expired),{status:401})
  const foreign=await generateKeyPair('EdDSA')
  await assert.rejects(identity(issuer,foreign.publicKey)('Bearer '+await token(a)),{status:401})
  await assert.rejects(exchange(db,other,'demo',put()),{status:409})
  for(const bad of [put({unknown:true}),put({},[row,row]),put({},[row],999),{...put(),photo:'invalid'},
    {...put(),library:'local'},put({},[['x','y',22,1,5]])])await assert.rejects(send(bad))
  await Promise.all([send(put({pins:false},[row])),send(put({effects:false},[second]))])
  const both=await read()
  assert.equal(both.rev,2)
  assert.deepEqual(both.book.records,[second,row])
  assert.deepEqual(both.book.settings,{effects:false,pins:false})
  assert.equal((await send(put({pins:false},[row]))).rev,2)
  await send(put({pins:true},[['demo_01','demo_01_1',30,400,4]],2))
  const stale=await send(put({pins:false},[row]))
  assert.equal(stale.rev,3)
  assert.deepEqual(stale.conflicts,['pins'])
  assert.deepEqual(stale.book.records[1],['demo_01','demo_01_1',30,400,7])
  assert.equal(stale.book.settings.pins,true)
  assert.equal((await exchange(db,other,'demo')).book.records.length,0)
  assert.equal((await exchange(db,owner,'local')).book.records.length,0)
  await exchange(db,owner,'local',{...put({},[row]),library:'local'})
  assert.deepEqual(await read(),{uid:owner,book:stale.book,rev:3})
  const multiEv=[[500,3,['demo_01_0','demo_01_1','demo_02_0']]]
  const withMulti=await send({...put({},[['demo_01','demo_01_0',50,300,9]],3),multi:multiEv})
  assert.equal(withMulti.rev,4)
  assert.deepEqual(withMulti.book.multi,multiEv)
  assert.equal(withMulti.book.records[0][4],13)
  await assert.rejects(send({...put({},[],4),multi:[[0,2,['a','b']]]}))
  await assert.rejects(db.query('DELETE FROM tp_progress.books WHERE false'))
  console.log('通过 · 迁移、最小权限、身份、校验、账号与色库隔离、并发合并、重复提交、旧快照')
}

async function serve(config,run){
  const server=await application({origin:issuer,...config})
  await new Promise((resolve,reject)=>server.once('error',reject).listen(18754,'127.0.0.1',resolve))
  try{await run()}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
}
async function previewTests(mode){
  const home=await (await fetch(issuer+'/')).text()
  assert.equal(await (await fetch(issuer+'/index.html')).text(),home)
  assert(home.includes('data-accounts="'+mode+'"'))
  assert(home.includes('<script defer src="account.js">'))
  for(const name of ['reveal.js','reveal.css']){
    assert(home.includes('"'+name+'"'))
    assert.equal((await fetch(issuer+'/'+name)).status,200)
  }
  assert(!home.includes('data-build='))
  assert.equal((await fetch(issuer+'/preview.html')).status,404)
}
async function httpTests(){
  const request=async(path,body,id)=>{
    const headers={origin:issuer,'content-type':'application/json'}
    if(id)headers.authorization='Bearer '+await token(id)
    return fetch(issuer+'/tp/'+path,{method:'POST',headers,body:JSON.stringify(body)})
  }
  assert.equal((await request('session',{})).status,401)
  assert.equal((await request('sync',put())).status,401)
  assert.equal((await request('sync',put(),b)).status,409)
  assert.equal((await request('session',{uid:owner},b)).status,400)
  assert.equal((await (await request('session',{},b)).json()).book.records.length,0)
  assert.equal((await fetch(issuer+'/.env.local')).status,404)
  assert.equal((await fetch(issuer+'/migrate.sql')).status,404)
  console.log('通过 · 匿名拒绝、跨账号拒绝、服务端文件隔离')
}
try{
  await regression()
  await serve({},async()=>{
    assert.equal((await fetch(issuer+'/cloud.js')).status,404)
    await previewTests('unconfigured')
  })
  await serve({authURL:issuer+'/auth',db,keys:publicKey},async()=>{
    await previewTests('cloud')
    await httpTests()
    if(process.argv.includes('--browser'))await (await import('./browser.js')).run(issuer,token)
  })
}finally{await db.close()}
