import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {randomUUID,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export const issuer='https://identity.example.invalid'
export const hash=sub=>createHash('sha256').update(issuer+'\0'+sub).digest('hex')
export async function init(db) {
 await db.exec(await readFile(new URL('../migrate.sql',import.meta.url),'utf8'))
 await db.exec(`CREATE ROLE anonymous NOLOGIN; CREATE ROLE authenticated NOLOGIN;
`)
 await db.exec('begin;'+await readFile(new URL('exchange.sql',import.meta.url),'utf8')+'commit;')
}
export const call=(db,claims,d=null)=>db.transaction(async tx=>{
 await tx.exec('SET LOCAL ROLE authenticated')
 await tx.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)])
 return (await tx.query('SELECT public.tp19_book($1::jsonb) r',[d===null?null:JSON.stringify(d)])).rows[0].r
})
if(import.meta.main){
 const db=new PGlite()
 try{
 await init(db)
 const claims={iss:issuer,sub:randomUUID(),role:'authenticated',emailVerified:true,exp:Math.floor(Date.now()/1000)+600,iat:Math.floor(Date.now()/1000)}
 const b={...claims,sub:randomUUID()},uid=hash(claims.sub)
 for(const invalid of [{},{emailVerified:false},{exp:1},{iss:'other'},{sub:''},{role:'anonymous'},{emailVerified:null}]){
  const x=Object.keys(invalid).length?{...claims,...invalid}:{}
  assert.equal((await call(db,x)).failure,'identity')
 }
 const read=await call(db,claims)
 assert.equal(read.uid,uid);assert.equal(read.rev,0)
 assert.equal((await db.query('select count(*)::int n from tp_progress.books')).rows[0].n,0)
 const data=(records,settings={},rev=0)=>({records,settings,rev,uid,library:'demo'})
 const a1=['demo_01','demo_01_1',100,280,1],a2=['demo_01','demo_01_0',200,400,3]
 const first=await call(db,claims,data([a1],{effects:false}))
 assert.equal(first.rev,1)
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
 for(const t of [data([a1,a1]),data([a1],{other:false}),data([a1],{pins:1}),data([a1],{},-1),{...data([]),library:'local'},data([['?',1,1,1,1]]),data([['a','b',100,90,1]]),data([null]),data([['a','b',1,2,6]]),data([['a','b',null,2,1]]),{...data([]),photo:'extra'},data(Array(4097).fill(a1))])assert.equal((await call(db,claims,t)).failure,'input')
 assert.equal((await call(db,claims)).rev,3)
 const priv=await db.query("SELECT has_schema_privilege('tp19_book_owner','public','create') c,has_function_privilege('anonymous','public.tp19_book(jsonb)','execute') a,has_table_privilege('authenticated','tp_progress.books','select') d")
 assert.deepEqual(priv.rows[0],{c:false,a:false,d:false})
 console.log('PASS: identity, hash, read-only new user, merge, stale prefs, idempotence, cross-user isolation, invalid input, privileges')
 }finally{await db.close()}
}
