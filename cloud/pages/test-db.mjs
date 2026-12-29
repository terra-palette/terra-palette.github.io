import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {randomUUID,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export const issuer='https://identity.example.invalid'
export const hash=sub=>createHash('sha256').update(issuer+'\0'+sub).digest('hex')
export async function init(db) {
 await db.exec(await readFile(new URL('../migrate.sql',import.meta.url),'utf8'))
 await db.exec('CREATE ROLE anonymous NOLOGIN; CREATE ROLE authenticated NOLOGIN;')
 await db.exec('begin;'+await readFile(new URL('exchange.sql',import.meta.url),'utf8')+'commit;')
}
export const call=(db,claims,d=null)=>db.transaction(async tx=>{
 await tx.exec('SET LOCAL ROLE authenticated')
 await tx.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)])
 return (await tx.query('SELECT public.tp19_book($1::jsonb) r',[d===null?null:JSON.stringify(d)])).rows[0].r
})
export const erase=(db,claims)=>db.transaction(async tx=>{
 await tx.exec('SET LOCAL ROLE authenticated')
 await tx.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)])
 return (await tx.query('SELECT public.tp25_erase() r')).rows[0].r
})
function identityBlock(sql,fnName){
 const part=sql.split('FUNCTION public.'+fnName)[1]
 const match=part.match(/IF \(subject IS NOT NULL[\s\S]*?encode\(sha256[\s\S]*?;/)
 assert(match,'missing identity block in '+fnName)
 return match[0].replace(/\s+/g,' ').trim()
}
if(import.meta.main){
 const exchangeSql=await readFile(new URL('exchange.sql',import.meta.url),'utf8')
 const migrateSql=await readFile(new URL('migrate-25.sql',import.meta.url),'utf8')
 // Guarantee identical identity checks between book sync and erasure functions.
 assert.equal(identityBlock(exchangeSql,'tp19_book'),identityBlock(exchangeSql,'tp25_erase'))
 assert.equal(identityBlock(migrateSql,'tp19_book'),identityBlock(migrateSql,'tp25_erase'))
 assert.equal(identityBlock(exchangeSql,'tp19_book'),identityBlock(migrateSql,'tp19_book'))

 const db=new PGlite()
 try{
  await init(db)
  // Also exercise migrate-25.sql idempotently on an already-initialized database.
  await db.exec(migrateSql)
  const claims={iss:issuer,sub:randomUUID(),role:'authenticated',emailVerified:true,exp:Math.floor(Date.now()/1000)+600,iat:Math.floor(Date.now()/1000)}
  const b={...claims,sub:randomUUID()},uid=hash(claims.sub),uidB=hash(b.sub)
  for(const invalid of [{},{emailVerified:false},{exp:1},{iss:'other'},{sub:''},{role:'anonymous'},{emailVerified:null}]){
   const x=Object.keys(invalid).length?{...claims,...invalid}:{}
   assert.equal((await call(db,x)).failure,'identity')
   assert.equal((await erase(db,x)).failure,'identity')
  }
  const read=await call(db,claims)
  assert.equal(read.uid,uid);assert.equal(read.rev,0)
  assert.deepEqual(Object.keys(read.book).sort(),['format','library','records','settings'])
  assert.equal((await db.query('select count(*)::int n from tp_progress.books')).rows[0].n,0)
  const data=(records,settings={},rev=0,extra={})=>({records,settings,rev,uid,library:'demo',...extra})
  const a1=['demo_01','demo_01_1',100,280,1],a2=['demo_01','demo_01_0',200,400,3]
  const first=await call(db,claims,data([a1],{effects:false}))
  assert.equal(first.rev,1)
  assert.equal('multi' in first.book,false)
  const overlap=await call(db,claims,data([a2],{pins:false,effects:true}))
  assert.deepEqual(overlap.book.settings,{effects:false,pins:false})
  assert.deepEqual(overlap.book.records,[a2,a1])
  assert.deepEqual(overlap.conflicts,['effects'])
  assert.equal(overlap.rev,2)
  assert.equal((await call(db,claims,data([a2],{pins:false},2))).rev,2)
  assert.equal((await call(db,b,data([a1]))).failure,'conflict')
  assert.equal((await call(db,b)).rev,0)
  const m=await call(db,claims,data([['demo_01','demo_01_1',60,500,4]],{effects:true},2))
  assert.deepEqual(m.book.records[1],['demo_01','demo_01_1',60,500,5])
  assert.equal(m.book.settings.effects,true)
  // Valid flags matrix: 1,3,4,5,7,9,11,13,15 accepted; 0,2,6,8,10,12,14,16 rejected.
  const flagRows=[1,3,4,5,7,9,11,13,15].map((f,i)=>['op_'+i,'sk_'+i,10,20,f])
  const withFlags=await call(db,claims,data(flagRows,{},3))
  assert.equal(withFlags.rev,4)
  for(const badFlag of [0,2,6,8,10,12,14,16,-1,1.5]){
   assert.equal((await call(db,claims,data([['op_x','sk_x',10,20,badFlag]],{},4))).failure,'input')
  }
  // Multi-encounter log merge, dedup, ordering and 64-item cap.
  const e1=[1000,2,['demo_01_0','demo_02_0']]
  const e2=[2000,5,['demo_03_0','demo_01_0','demo_02_0']]
  const m1=await call(db,claims,data([],{},4,{multi:[e1,e2,e1]}))
  assert.equal(m1.rev,5)
  assert.deepEqual(m1.book.multi,[e2,e1])
  // Idempotent when identical multi is resent.
  assert.equal((await call(db,claims,data([],{},5,{multi:[e1]}))).rev,5)
  // Cap at 64 most recent events across merges.
  const many=Array.from({length:64},(_,i)=>[10000+i,3,['demo_01_0','demo_02_0','demo_03_0']])
  const capped=await call(db,claims,data([],{},5,{multi:many}))
  assert.equal(capped.book.multi.length,64)
  assert.equal(capped.book.multi[0][0],10063)
  assert.equal(capped.book.multi[63][0],10000)
  // Invalid inputs (records and multi).
  for(const t of [
   data([a1,a1]),data([a1],{other:false}),data([a1],{pins:1}),data([a1],{},-1),
   {...data([]),library:'local'},data([['?',1,1,1,1]]),data([['a','b',100,90,1]]),
   data([null]),data([['a','b',1,2,6]]),data([['a','b',null,2,1]]),{...data([]),photo:'extra'},
   data(Array(4097).fill(a1)),
   data([],{},6,{multi:'bad'}),
   data([],{},6,{multi:[[0,2,['a','b']]]}),
   data([],{},6,{multi:[[100,1,['a','b']]]}),
   data([],{},6,{multi:[[100,2,['a']]]}),
   data([],{},6,{multi:[[100,2,['a','b','c']]]}),
   data([],{},6,{multi:[[100,2,['a','a']]]}),
   data([],{},6,{multi:[[100,2,['a','bad/key']]]}),
   data([],{},6,{multi:Array.from({length:65},(_,i)=>[i+1,2,['a','b']])})
  ])assert.equal((await call(db,claims,t)).failure,'input')
  assert.equal((await call(db,claims)).rev,6)

  // Seed user B and an extra local row for user A to verify erasure isolation and completeness.
  assert.equal((await call(db,b,{records:[a1],settings:{},rev:0,uid:uidB,library:'demo'})).rev,1)
  await db.query(
    `INSERT INTO tp_progress.books(owner_hash,library,rev,pins_rev,effects_rev,book)
     VALUES ($1,'local',1,0,0,'{"format":"terra-progress-1","library":"local","records":[],"settings":{"pins":true,"effects":true}}'::jsonb)`,
    [uid])
  const er1=await erase(db,claims)
  assert.deepEqual(er1,{uid,erased:2})
  // Idempotent second call.
  const er2=await erase(db,claims)
  assert.deepEqual(er2,{uid,erased:0})
  // User A sees empty save; User B is completely untouched.
  assert.equal((await call(db,claims)).rev,0)
  assert.equal((await call(db,claims)).book.records.length,0)
  assert.equal((await call(db,b)).rev,1)
  assert.equal((await call(db,b)).book.records.length,1)

  // Least-privilege assertions for both owners and anonymous/authenticated roles.
  const priv=await db.query(`SELECT
    has_schema_privilege('tp19_book_owner','public','create') c1,
    has_schema_privilege('tp25_erase_owner','public','create') c2,
    has_table_privilege('tp19_book_owner','tp_progress.books','delete') book_del,
    has_table_privilege('tp25_erase_owner','tp_progress.books','delete') erase_del,
    has_table_privilege('tp25_erase_owner','tp_progress.books','insert') erase_ins,
    has_table_privilege('tp25_erase_owner','tp_progress.books','update') erase_upd,
    has_function_privilege('anonymous','public.tp19_book(jsonb)','execute') a1,
    has_function_privilege('anonymous','public.tp25_erase()','execute') a2,
    has_table_privilege('authenticated','tp_progress.books','select') d`)
  assert.deepEqual(priv.rows[0],{
    c1:false,c2:false,book_del:false,erase_del:true,erase_ins:false,erase_upd:false,a1:false,a2:false,d:false
  })
  console.log('PASS: identity parity, migrate-25, flags 1..15, multi merge/cap, tp25_erase isolation/idempotence, least privilege')
 }finally{await db.close()}
}
